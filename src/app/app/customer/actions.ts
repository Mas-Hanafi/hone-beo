"use server";

import { z } from "zod";
import { backTo, dbError, done, fail, id, optionalText, parse, text } from "@/lib/form";
import { getContext, requireProperty } from "@/lib/session";

const BACK = "/app/customer";

const customer = z.object({
  company: optionalText,
  contact_name: text("contact"),
  address: optionalText,
  phone: optionalText,
  email: z.union([z.literal(""), z.email("email")]).optional().transform((v) => v || null),
  notes: optionalText,
});

async function editorContext(back: string) {
  const ctx = await getContext();
  if (!ctx.canEdit) fail(back, "forbidden");
  return { ctx, property: requireProperty(ctx) };
}

export async function addCustomer(formData: FormData) {
  const { ctx, property } = await editorContext(BACK);
  const input = parse(customer, formData, `${BACK}?tambah=1`);
  const { data, error } = await ctx.supabase
    .from("customers")
    .insert({ ...input, organization_id: ctx.organizationId, property_id: property.id })
    .select("id")
    .single();
  if (error || !data) fail(BACK, error ? dbError(error) : "generic");
  done(`${BACK}/${data.id}`, "created");
}

export async function updateCustomer(formData: FormData) {
  const back = backTo(formData, "id", BACK);
  const { ctx, property } = await editorContext(back);
  const { id: customerId, ...values } = parse(customer.extend({ id }), formData, back);
  const { data, error } = await ctx.supabase
    .from("customers")
    .update(values)
    .eq("id", customerId)
    .eq("property_id", property.id)
    .select("id");
  if (error) fail(back, dbError(error));
  if (!data?.length) fail(back, "forbidden");
  done(back, "saved");
}
