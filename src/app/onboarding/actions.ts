"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { dbError, fail, parse, text } from "@/lib/form";
import { requireUser } from "@/lib/session";

const schema = z.object({
  organization_name: text(),
  property_name: text(),
  property_code: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{2,8}$/, "propertyCode"),
  display_name: text(),
});

export async function createOrganization(formData: FormData) {
  const input = parse(schema, formData, "/onboarding");
  const { supabase } = await requireUser();
  const { error } = await supabase.rpc("create_organization", {
    p_name: input.organization_name,
    p_property_name: input.property_name,
    p_property_code: input.property_code,
    p_display_name: input.display_name,
  });
  if (error) fail("/onboarding", dbError(error));
  redirect("/app");
}
