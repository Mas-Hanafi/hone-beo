"use server";

import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkbox, dbError, done, fail, id, optionalId, parse, text } from "@/lib/form";
import { DEPARTMENT_ROLES, PROPERTY_ROLES, getContext, requireProperty, type Role } from "@/lib/session";

const BACK = "/app/anggota";
const role = z.enum(PROPERTY_ROLES as [Role, ...Role[]], "invalid");

/** Department roles need a department; other roles must not carry one (the database checks too). */
function withDepartment<T extends { role: Role; department_id: string | null }>(input: T): T {
  const needs = DEPARTMENT_ROLES.includes(input.role);
  if (needs && !input.department_id) fail(BACK, "department");
  return { ...input, department_id: needs ? input.department_id : null };
}

const newMember = z.object({
  display_name: text(),
  email: z.email("email").transform((e) => e.toLowerCase()),
  password: z.string().min(8, "password"),
  role,
  department_id: optionalId,
});

export async function addMember(formData: FormData) {
  const ctx = await getContext();
  if (!ctx.isAdmin) fail(BACK, "forbidden"); // checked before the service-role client is touched
  const property = requireProperty(ctx);
  const input = withDepartment(parse(newMember, formData, BACK));

  // Someone already in this organisation (e.g. at another property) keeps their login.
  const { data: existing } = await ctx.supabase
    .from("members")
    .select("user_id")
    .eq("organization_id", ctx.organizationId)
    .eq("email", input.email)
    .limit(1);
  let userId = existing?.[0]?.user_id as string | undefined;
  let createdHere = false;

  if (!userId) {
    const admin = createAdminClient();
    if (!admin) fail(BACK, "noServiceKey");
    const { data: created, error: authError } = await admin.auth.admin.createUser({
      email: input.email,
      password: input.password,
      email_confirm: true,
      user_metadata: { display_name: input.display_name },
    });
    if (authError || !created.user) fail(BACK, authError?.code === "email_exists" ? "emailTaken" : "generic");
    userId = created.user.id;
    createdHere = true;
  }

  // The membership goes through the admin's own session, so RLS decides.
  const { error } = await ctx.supabase.from("members").insert({
    organization_id: ctx.organizationId,
    property_id: property.id,
    department_id: input.department_id,
    user_id: userId,
    role: input.role,
    display_name: input.display_name,
    email: input.email,
  });
  if (error) {
    if (createdHere) await createAdminClient()?.auth.admin.deleteUser(userId); // no orphan login without access
    fail(BACK, dbError(error));
  }
  done(BACK, "created");
}

const memberUpdate = z.object({ id, role, department_id: optionalId, active: checkbox });

export async function updateMember(formData: FormData) {
  const ctx = await getContext();
  if (!ctx.isAdmin) fail(BACK, "forbidden");
  const property = requireProperty(ctx);
  const { id: memberId, ...values } = withDepartment(parse(memberUpdate, formData, BACK));
  const { data, error } = await ctx.supabase
    .from("members")
    .update(values)
    .eq("id", memberId)
    .eq("property_id", property.id)
    .neq("user_id", ctx.userId) // nobody demotes or deactivates themselves by accident
    .select("id");
  if (error) fail(BACK, dbError(error));
  if (!data?.length) fail(BACK, "forbidden");
  done(BACK, "saved");
}
