"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ATTACHMENT_CATEGORIES, ATTACHMENT_MAX_BYTES, ATTACHMENT_TYPES, VISIBILITIES } from "@/lib/attachments";
import { dbError, done, fail, id, ids, parse, text } from "@/lib/form";
import { getContext, requireProperty } from "@/lib/session";

const back = (beoId: string) => `/app/beo/${beoId}#lampiran`;

const meta = z
  .object({
    name: text(),
    category: z.enum(ATTACHMENT_CATEGORIES, "invalid"),
    visibility: z.enum(VISIBILITIES, "invalid"),
    department_ids: ids,
  })
  .refine((m) => (m.visibility === "departments") === (m.department_ids.length > 0), "attachmentDepartments");

const newAttachment = z.intersection(
  meta,
  z.object({
    beo_id: id,
    attachment_id: id,
    storage_path: z.string().min(1),
    file_name: z.string().min(1).max(200),
    mime_type: z.string().refine((t) => t in ATTACHMENT_TYPES, "attachmentType"),
    size_bytes: z.number().int().min(1).max(ATTACHMENT_MAX_BYTES, "attachmentSize"),
    replaces_id: id.nullable(),
  }),
);
export type NewAttachment = z.input<typeof newAttachment>;

/**
 * Records a file the browser has just uploaded to storage. Called from the upload form with plain
 * values (not FormData); returns an error key instead of redirecting so the form can show it.
 */
export async function recordAttachment(input: NewAttachment): Promise<{ error?: string }> {
  const parsed = newAttachment.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "invalid" };
  const a = parsed.data;
  const ctx = await getContext();
  if (!ctx.canEdit) return { error: "forbidden" };
  const property = requireProperty(ctx);
  // The path the browser used must be the one this attachment owns: <property>/<attachment>/<file>.
  if (!a.storage_path.startsWith(`${property.id}/${a.attachment_id}/`)) return { error: "invalid" };

  const { data: latest } = await ctx.supabase
    .from("beo_versions")
    .select("id")
    .eq("beo_id", a.beo_id)
    .eq("property_id", property.id)
    .order("version_no", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!latest) return { error: "missing" };

  const { data: last } = await ctx.supabase
    .from("beo_attachments")
    .select("sort")
    .eq("beo_id", a.beo_id)
    .order("sort", { ascending: false })
    .limit(1)
    .maybeSingle();
  let sort = (last?.sort ?? 0) + 10;
  if (a.replaces_id) {
    // A replacement takes the old file's place in the order.
    const { data: old } = await ctx.supabase.from("beo_attachments").select("sort").eq("id", a.replaces_id).maybeSingle();
    if (!old) return { error: "missing" };
    sort = old.sort;
  }

  const { error } = await ctx.supabase.from("beo_attachments").insert({
    id: a.attachment_id,
    organization_id: ctx.organizationId,
    property_id: property.id,
    beo_id: a.beo_id,
    version_id: latest.id,
    category: a.category,
    name: a.name,
    file_name: a.file_name,
    mime_type: a.mime_type,
    size_bytes: a.size_bytes,
    storage_path: a.storage_path,
    sort,
    visibility: a.visibility,
    department_ids: a.visibility === "departments" ? a.department_ids : [],
    replaces_id: a.replaces_id,
    uploaded_by: ctx.userId,
  });
  if (error) return { error: dbError(error) };
  revalidatePath(`/app/beo/${a.beo_id}`);
  return {};
}

async function editor(beoId: string) {
  const ctx = await getContext();
  if (!ctx.canEdit) fail(back(beoId), "forbidden");
  return { ctx, property: requireProperty(ctx) };
}

const beoIdOf = (formData: FormData) => {
  const parsed = id.safeParse(formData.get("beo_id"));
  if (!parsed.success) fail("/app/event", "invalid");
  return parsed.data;
};

export async function updateAttachment(formData: FormData) {
  const beoId = beoIdOf(formData);
  const { ctx, property } = await editor(beoId);
  const { id: attId, ...m } = parse(z.intersection(meta, z.object({ id })), formData, back(beoId));
  const { data, error } = await ctx.supabase
    .from("beo_attachments")
    .update({ ...m, department_ids: m.visibility === "departments" ? m.department_ids : [] })
    .eq("id", attId)
    .eq("property_id", property.id)
    .select("id");
  if (error) fail(back(beoId), dbError(error));
  if (!data?.length) fail(back(beoId), "forbidden");
  done(back(beoId), "saved");
}

/** Swaps the order with the neighbour above or below. */
export async function moveAttachment(formData: FormData) {
  const beoId = beoIdOf(formData);
  const { ctx } = await editor(beoId);
  const { id: attId, direction } = parse(z.object({ id, direction: z.enum(["up", "down"]) }), formData, back(beoId));
  const { data } = await ctx.supabase
    .from("beo_attachments")
    .select("id, sort, replaces_id")
    .eq("beo_id", beoId)
    .is("removed_at", null)
    .order("sort");
  // Only current files take part: a replaced file has a row whose replaces_id points at it.
  const replaced = new Set((data ?? []).map((r) => r.replaces_id).filter(Boolean));
  const list = (data ?? []).filter((r) => !replaced.has(r.id));
  const i = list.findIndex((r) => r.id === attId);
  const j = direction === "up" ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= list.length) done(back(beoId), "saved");
  const [a, b] = [list[i], list[j]];
  const sortA = a.sort === b.sort ? b.sort + (direction === "up" ? -1 : 1) : b.sort;
  const r1 = await ctx.supabase.from("beo_attachments").update({ sort: sortA }).eq("id", a.id);
  const r2 = await ctx.supabase.from("beo_attachments").update({ sort: a.sort }).eq("id", b.id);
  if (r1.error || r2.error) fail(back(beoId), dbError((r1.error ?? r2.error)!));
  done(back(beoId), "saved");
}

/** Hides the file. The row and the stored file stay: nothing is ever deleted. */
export async function removeAttachment(formData: FormData) {
  const beoId = beoIdOf(formData);
  const { ctx, property } = await editor(beoId);
  const { id: attId } = parse(z.object({ id }), formData, back(beoId));
  const { data, error } = await ctx.supabase
    .from("beo_attachments")
    .update({ removed_at: new Date().toISOString(), removed_by: ctx.userId })
    .eq("id", attId)
    .eq("property_id", property.id)
    .select("id");
  if (error) fail(back(beoId), dbError(error));
  if (!data?.length) fail(back(beoId), "forbidden");
  done(back(beoId), "attachmentRemoved");
}
