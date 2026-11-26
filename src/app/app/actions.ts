"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { parse } from "@/lib/form";
import { PROPERTY_COOKIE, getContext } from "@/lib/session";

/** Remembers which property the user is working on. Only a property the user can see is accepted. */
export async function switchProperty(formData: FormData) {
  const { property_id } = parse(z.object({ property_id: z.uuid("invalid") }), formData, "/app");
  const ctx = await getContext();
  if (!ctx.properties.some((p) => p.id === property_id)) redirect("/app?error=forbidden");
  (await cookies()).set(PROPERTY_COOKIE, property_id, { path: "/", httpOnly: true, sameSite: "lax", maxAge: 60 * 60 * 24 * 365 });
  redirect("/app");
}
