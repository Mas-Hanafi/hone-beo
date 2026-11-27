"use server";

import { z } from "zod";
import { dbError, done, fail, id, ids, optionalDate, optionalText, parse, quantity, rpcError, rupiah } from "@/lib/form";
import { getContext, requireProperty, type AppContext } from "@/lib/session";

const back = (beoId: string) => `/app/beo/${beoId}`;

/** The draft version of this BEO at the current property, or back with an error. */
async function draft(ctx: AppContext, beoId: string) {
  const property = requireProperty(ctx);
  const { data } = await ctx.supabase
    .from("beo_versions")
    .select("id, status")
    .eq("beo_id", beoId)
    .eq("property_id", property.id)
    .order("version_no", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!data) fail("/app/event", "missing");
  if (data.status !== "draft") fail(back(beoId), "issued");
  return { versionId: data.id as string, scope: { organization_id: ctx.organizationId, property_id: property.id } };
}

const beoIdOf = (formData: FormData) => {
  const parsed = id.safeParse(formData.get("beo_id"));
  if (!parsed.success) fail("/app/event", "invalid");
  return parsed.data;
};

// ── event & customer, event details ──
const info = z
  .object({
    prepared_by_name: optionalText,
    guest_contact: optionalText,
    event_company: optionalText,
    address: optionalText,
    phone: optionalText,
    event_start: optionalDate,
    event_end: optionalDate,
    package: optionalText,
    venue: optionalText,
    setup: optionalText,
    time_text: optionalText,
    guaranteed_pax: z.union([z.literal(""), z.coerce.number("pax").int("pax").positive("pax")]).transform((v) => (v === "" ? null : v)),
    change_note: optionalText,
  })
  .refine((v) => !v.event_start || !v.event_end || v.event_end >= v.event_start, "dateOrder");

export async function saveInfo(formData: FormData) {
  const beoId = beoIdOf(formData);
  const ctx = await getContext();
  if (!ctx.canEdit) fail(back(beoId), "forbidden");
  const { versionId } = await draft(ctx, beoId);
  const values = parse(info, formData, `${back(beoId)}#info`);
  const { error } = await ctx.supabase.from("beo_versions").update(values).eq("id", versionId);
  if (error) fail(back(beoId), dbError(error));
  done(`${back(beoId)}#info`, "saved");
}

// ── department jobs: one textarea per department; an empty one removes that department's row ──
export async function saveJobs(formData: FormData) {
  const beoId = beoIdOf(formData);
  const ctx = await getContext();
  if (!ctx.canEdit) fail(back(beoId), "forbidden");
  const { versionId, scope } = await draft(ctx, beoId);

  const filled: { department_id: string; instructions: string }[] = [];
  const empty: string[] = [];
  for (const [key, raw] of formData.entries()) {
    if (!key.startsWith("job_") || typeof raw !== "string") continue;
    const deptId = id.safeParse(key.slice(4));
    if (!deptId.success) fail(back(beoId), "invalid");
    const text = raw.trim();
    if (text) filled.push({ department_id: deptId.data, instructions: text });
    else empty.push(deptId.data);
  }

  if (filled.length) {
    const { error } = await ctx.supabase
      .from("beo_version_jobs")
      .upsert(filled.map((j) => ({ ...j, ...scope, version_id: versionId })), { onConflict: "version_id,department_id" });
    if (error) fail(back(beoId), dbError(error));
  }
  if (empty.length) {
    const { error } = await ctx.supabase.from("beo_version_jobs").delete().eq("version_id", versionId).in("department_id", empty);
    if (error) fail(back(beoId), dbError(error));
  }
  done(`${back(beoId)}#jobs`, "saved");
}

// ── FA: line items, down payment, note. Amounts and the total are computed by the database. ──
const NEW_LINES = 3;
const line = z.object({ description: z.string().trim().min(1, "invalid"), qty: quantity, unit_price: rupiah });

export async function saveFinancials(formData: FormData) {
  const beoId = beoIdOf(formData);
  const ctx = await getContext();
  if (!ctx.canEditMoney) fail(back(beoId), "forbidden");
  const { versionId, scope } = await draft(ctx, beoId);
  const backFa = `${back(beoId)}#fa`;
  const get = (k: string) => String(formData.get(k) ?? "");

  const head = parse(z.object({ down_payment: rupiah, payment_note: optionalText }), formData, backFa);
  const { error: headError } = await ctx.supabase
    .from("beo_version_financials")
    .upsert({ version_id: versionId, ...scope, ...head }, { onConflict: "version_id" });
  if (headError) fail(backFa, dbError(headError));

  // Existing lines: removed, or updated in place.
  const existing = formData.getAll("line_id").map(String);
  const removed: string[] = [];
  for (const lineId of existing) {
    if (!id.safeParse(lineId).success) fail(backFa, "invalid");
    if (formData.get(`remove_${lineId}`) === "on") {
      removed.push(lineId);
      continue;
    }
    const values = line.safeParse({ description: get(`desc_${lineId}`), qty: get(`qty_${lineId}`), unit_price: get(`price_${lineId}`) });
    if (!values.success) fail(backFa, (values.error.issues[0]?.message as "qty" | "price") ?? "invalid");
    const { error } = await ctx.supabase.from("beo_version_financial_lines").update(values.data).eq("id", lineId).eq("version_id", versionId);
    if (error) fail(backFa, dbError(error));
  }
  if (removed.length) {
    const { error } = await ctx.supabase.from("beo_version_financial_lines").delete().eq("version_id", versionId).in("id", removed);
    if (error) fail(backFa, dbError(error));
  }

  // New lines: blank rows are ignored.
  const added = [];
  for (let i = 1; i <= NEW_LINES; i++) {
    if (!get(`new_desc_${i}`).trim()) continue;
    const values = line.safeParse({ description: get(`new_desc_${i}`), qty: get(`new_qty_${i}`), unit_price: get(`new_price_${i}`) });
    if (!values.success) fail(backFa, (values.error.issues[0]?.message as "qty" | "price") ?? "invalid");
    added.push({ ...values.data, ...scope, version_id: versionId, sort: (existing.length + i) * 10 });
  }
  if (added.length) {
    const { error } = await ctx.supabase.from("beo_version_financial_lines").insert(added);
    if (error) fail(backFa, dbError(error));
  }
  done(backFa, "saved");
}

// ── issue, revise, sign, acknowledge: thin wrappers around the database RPCs, which check access ──
export async function issueBeo(formData: FormData) {
  const beoId = beoIdOf(formData);
  const ctx = await getContext();
  if (!ctx.canEdit) fail(back(beoId), "forbidden");
  const { versionId } = await draft(ctx, beoId);
  const notify = ids.safeParse(formData.getAll("notify").map(String));
  if (!notify.success) fail(back(beoId), "invalid");
  const { error } = await ctx.supabase.rpc("issue_beo", { p_version: versionId, p_notify: notify.data });
  if (error) fail(back(beoId), rpcError(error));
  done(back(beoId), "beoIssued");
}

export async function reviseBeo(formData: FormData) {
  const beoId = beoIdOf(formData);
  const ctx = await getContext();
  if (!ctx.canEdit) fail(back(beoId), "forbidden");
  const { error } = await ctx.supabase.rpc("revise_beo", { p_beo: beoId });
  if (error) fail(back(beoId), rpcError(error));
  done(back(beoId), "revised");
}

const versionAndPosition = z.object({ version_id: id, position: z.coerce.number("invalid").int("invalid").min(2, "invalid").max(6, "invalid") });

export async function signBeo(formData: FormData) {
  const beoId = beoIdOf(formData);
  const ctx = await getContext();
  const input = parse(versionAndPosition, formData, `${back(beoId)}#tanda-tangan`);
  const { error } = await ctx.supabase.rpc("approve_beo", { p_version: input.version_id, p_position: input.position });
  if (error) fail(`${back(beoId)}#tanda-tangan`, rpcError(error));
  done(`${back(beoId)}#tanda-tangan`, "signed");
}

export async function acknowledgeBeo(formData: FormData) {
  const beoId = beoIdOf(formData);
  const ctx = await getContext();
  const input = parse(z.object({ version_id: id, department_id: id }), formData, `${back(beoId)}#konfirmasi`);
  const { error } = await ctx.supabase.rpc("acknowledge_beo", { p_version: input.version_id, p_department: input.department_id });
  if (error) fail(`${back(beoId)}#konfirmasi`, rpcError(error));
  done(`${back(beoId)}#konfirmasi`, "acknowledged");
}
