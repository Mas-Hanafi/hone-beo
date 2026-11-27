"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { backTo, date, dbError, done, fail, id, optionalText, parse, text } from "@/lib/form";
import { EVENT_STATUSES } from "@/lib/labels";
import { getContext, requireProperty } from "@/lib/session";

const BACK = "/app/event";

const event = z
  .object({
    customer_id: z.uuid("customer"),
    name: text(),
    start_date: date,
    end_date: date,
    status: z.enum(EVENT_STATUSES, "invalid"),
  })
  .refine((e) => e.end_date >= e.start_date, "dateOrder");

async function editorContext(back: string) {
  const ctx = await getContext();
  if (!ctx.canEdit) fail(back, "forbidden");
  return { ctx, property: requireProperty(ctx) };
}

export async function addEvent(formData: FormData) {
  const { ctx, property } = await editorContext(BACK);
  const input = parse(event, formData, BACK);
  const { data, error } = await ctx.supabase
    .from("events")
    .insert({ ...input, organization_id: ctx.organizationId, property_id: property.id })
    .select("id")
    .single();
  if (error || !data) fail(BACK, error ? dbError(error) : "generic");
  done(`${BACK}/${data.id}`, "created");
}

export async function updateEvent(formData: FormData) {
  const back = backTo(formData, "id", BACK);
  const { ctx, property } = await editorContext(back);
  const { id: eventId, ...values } = parse(z.intersection(event, z.object({ id })), formData, back);
  const { data, error } = await ctx.supabase
    .from("events")
    .update(values)
    .eq("id", eventId)
    .eq("property_id", property.id)
    .select("id");
  if (error) fail(back, dbError(error));
  if (!data?.length) fail(back, "forbidden");
  done(back, "saved");
}

/**
 * New BEO for an event: the BEO row, a version-1 draft pre-filled from the event and its customer,
 * and an empty financials row. The number comes later, when the BEO is first issued (M3).
 */
export async function createBeo(formData: FormData) {
  const back = backTo(formData, "event_id", BACK);
  const { ctx, property } = await editorContext(back);
  const { event_id, title } = parse(z.object({ event_id: id, title: optionalText }), formData, back);

  const { data: ev } = await ctx.supabase
    .from("events")
    .select("start_date, end_date, customers (company, contact_name, address, phone)")
    .eq("id", event_id)
    .eq("property_id", property.id)
    .maybeSingle();
  if (!ev) fail(back, "missing");
  const c = (Array.isArray(ev.customers) ? ev.customers[0] : ev.customers) as
    | { company: string | null; contact_name: string; address: string | null; phone: string | null }
    | null;

  const beoId = crypto.randomUUID();
  const versionId = crypto.randomUUID();
  const scope = { organization_id: ctx.organizationId, property_id: property.id };
  const { error: beoError } = await ctx.supabase.from("beos").insert({ id: beoId, ...scope, event_id, title });
  if (beoError) fail(back, dbError(beoError));
  const { error: versionError } = await ctx.supabase.from("beo_versions").insert({
    id: versionId,
    ...scope,
    beo_id: beoId,
    version_no: 1,
    prepared_by_name: ctx.displayName,
    guest_contact: c?.contact_name ?? null,
    event_company: c?.company ?? null,
    address: c?.address ?? null,
    phone: c?.phone ?? null,
    event_start: ev.start_date,
    event_end: ev.end_date,
  });
  if (versionError) {
    await ctx.supabase.from("beos").delete().eq("id", beoId); // no BEO without a version
    fail(back, dbError(versionError));
  }
  if (ctx.canEditMoney) {
    await ctx.supabase.from("beo_version_financials").insert({ version_id: versionId, ...scope });
  }
  redirect(`/app/beo/${beoId}?ok=beoCreated`);
}
