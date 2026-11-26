"use server";

import { z } from "zod";
import { checkbox, dbError, done, fail, id, optionalId, optionalText, parse, text } from "@/lib/form";
import { DEPARTMENT_ROLES, MAX_SIGNATURE_SLOTS, PROPERTY_ROLES, getContext, requireProperty, type Role } from "@/lib/session";

const BACK = "/app/properti";
const LOGO_TYPES: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };
const LOGO_MAX_BYTES = 800 * 1024; // server actions accept 1 MB by default

/** Owner or property admin of the current property, or back with "forbidden". RLS checks again. */
async function adminContext() {
  const ctx = await getContext();
  if (!ctx.isAdmin) fail(BACK, "forbidden");
  return { ctx, property: requireProperty(ctx) };
}

const code = z.string().trim().toUpperCase().regex(/^[A-Z0-9]{2,8}$/, "propertyCode");

const propertyInfo = z.object({
  name: text(),
  code,
  address: optionalText,
  phone: optionalText,
  email: z.union([z.literal(""), z.email("email")]).transform((v) => v || null),
  website: optionalText,
  legal_line: optionalText,
});

export async function updateProperty(formData: FormData) {
  const { ctx, property } = await adminContext();
  const input = parse(propertyInfo, formData, `${BACK}#info`);
  const { error } = await ctx.supabase.from("properties").update(input).eq("id", property.id);
  if (error) fail(BACK, dbError(error));
  done(BACK, "saved");
}

export async function uploadLogo(formData: FormData) {
  const { ctx, property } = await adminContext();
  const file = formData.get("logo");
  if (!(file instanceof File) || file.size === 0 || !(file.type in LOGO_TYPES)) fail(`${BACK}#logo`, "logoType");
  if (file.size > LOGO_MAX_BYTES) fail(`${BACK}#logo`, "logoSize");

  // A new name each time: storage objects are never overwritten, and the old logo stays for issued BEOs.
  const path = `${property.id}/logo-${crypto.randomUUID()}.${LOGO_TYPES[file.type]}`;
  const { error: uploadError } = await ctx.supabase.storage
    .from("property-logos")
    .upload(path, file, { contentType: file.type, upsert: false });
  if (uploadError) fail(`${BACK}#logo`, "generic");
  const { error } = await ctx.supabase.from("properties").update({ logo_path: path }).eq("id", property.id);
  if (error) fail(`${BACK}#logo`, dbError(error));
  done(BACK, "saved");
}

export async function addProperty(formData: FormData) {
  const ctx = await getContext();
  if (!ctx.isOwner) fail(BACK, "forbidden");
  const input = parse(z.object({ name: text(), code }), formData, `${BACK}#tambah`);
  const { error } = await ctx.supabase.from("properties").insert({ ...input, organization_id: ctx.organizationId });
  if (error) fail(`${BACK}#tambah`, dbError(error));
  done(BACK, "created");
}

// ── departments ──
const deptCode = z.string().trim().min(1, "deptCode").max(12, "deptCode");
const sort = z.coerce.number("invalid").int("invalid");

export async function addDepartment(formData: FormData) {
  const { ctx, property } = await adminContext();
  const input = parse(z.object({ code: deptCode, name: text(), sort }), formData, `${BACK}#departemen`);
  const { error } = await ctx.supabase
    .from("departments")
    .insert({ ...input, organization_id: ctx.organizationId, property_id: property.id });
  if (error) fail(`${BACK}#departemen`, dbError(error));
  done(BACK, "created");
}

export async function updateDepartment(formData: FormData) {
  const { ctx, property } = await adminContext();
  const { id: deptId, ...values } = parse(
    z.object({ id, code: deptCode, name: text(), sort, active: checkbox }),
    formData,
    `${BACK}#departemen`,
  );
  const { error } = await ctx.supabase.from("departments").update(values).eq("id", deptId).eq("property_id", property.id);
  if (error) fail(`${BACK}#departemen`, dbError(error));
  done(BACK, "saved");
}

// ── signature slots ──
const slotRole = z.enum(PROPERTY_ROLES as [Role, ...Role[]], "invalid");

/** The form always shows six rows; rows without a title are dropped and the rest close ranks. */
export async function saveSignatureSlots(formData: FormData) {
  const { ctx, property } = await adminContext();
  const back = `${BACK}#penanda-tangan`;
  const rows: { label: string; role: Role; department_id: string | null }[] = [];
  for (let i = 1; i <= MAX_SIGNATURE_SLOTS; i++) {
    const label = String(formData.get(`label_${i}`) ?? "").trim();
    if (!label) continue;
    const role = slotRole.safeParse(i === 1 ? "sales" : formData.get(`role_${i}`));
    const dept = optionalId.safeParse(formData.get(`department_${i}`) ?? "");
    if (!role.success || !dept.success) fail(back, "invalid");
    const needsDept = DEPARTMENT_ROLES.includes(role.data);
    if (needsDept && !dept.data) fail(back, "department");
    rows.push({ label, role: role.data, department_id: needsDept ? dept.data : null });
  }
  if (rows.length === 0 || rows[0].role !== "sales") fail(back, "slots");
  const { error } = await ctx.supabase.rpc("set_signature_slots", { p_property: property.id, p_slots: rows });
  if (error) fail(back, dbError(error));
  done(BACK, "saved");
}
