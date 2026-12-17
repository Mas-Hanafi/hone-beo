import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "./supabase/server";

export const ROLES = [
  "owner", "property_admin", "sales", "coordinator", "finance", "dept_head", "dept_staff", "gm",
] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABEL: Record<Role, string> = {
  owner: "Pemilik",
  property_admin: "Admin properti",
  sales: "Sales",
  coordinator: "Koordinator event",
  finance: "Finance",
  dept_head: "Kepala departemen",
  dept_staff: "Staf departemen",
  gm: "General Manager",
};

/** Roles a property admin can hand out (owner is organisation-wide and added only by the owner). */
export const PROPERTY_ROLES = ROLES.filter((r) => r !== "owner");
export const DEPARTMENT_ROLES: readonly Role[] = ["dept_head", "dept_staff"];

export const PROPERTY_COOKIE = "beo_property";
/** The Main BEO prints at most six signatures so it stays one page (database check agrees). */
export const MAX_SIGNATURE_SLOTS = 6;

type MemberRow = { organization_id: string; property_id: string | null; role: Role; display_name: string };
type PropertyRow = { id: string; code: string; name: string };

/** Signed-in user or redirect to /login. getClaims() verifies the JWT, unlike getSession(). */
export const requireUser = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) redirect("/login");
  return {
    supabase,
    userId: data.claims.sub,
    email: typeof data.claims.email === "string" ? data.claims.email : "",
    metaName: String((data.claims.user_metadata as { display_name?: string } | undefined)?.display_name ?? ""),
  };
});

/**
 * User + organisation + the property being worked on, or redirect to /onboarding when the user
 * belongs to no organisation yet. The current property comes from a cookie, falling back to the first
 * one the user can see. Roles are what the user holds at that property (owner holds every property).
 */
export const getContext = cache(async () => {
  const { supabase, userId } = await requireUser();
  const { data, error } = await supabase
    .from("members")
    .select("organization_id, property_id, role, display_name")
    .eq("user_id", userId)
    .eq("active", true);
  if (error) throw new Error(`members: ${error.message}`);
  const rows = (data ?? []) as MemberRow[];
  if (rows.length === 0) redirect("/onboarding");

  // ponytail: the UI works in the first organisation only; the schema already supports several.
  const organizationId = rows[0].organization_id;
  const mine = rows.filter((r) => r.organization_id === organizationId);

  const [{ data: org }, { data: props }] = await Promise.all([
    supabase.from("organizations").select("name").eq("id", organizationId).single(),
    supabase.from("properties").select("id, code, name").eq("organization_id", organizationId).order("created_at"),
  ]);
  const properties = (props ?? []) as PropertyRow[];
  const wanted = (await cookies()).get(PROPERTY_COOKIE)?.value;
  // Oldest property is the default: it is the one the organisation signed up with, not whichever name sorts first.
  const property = properties.find((p) => p.id === wanted) ?? properties[0] ?? null;

  const isOwner = mine.some((r) => r.role === "owner");
  const roles = new Set<Role>(
    mine.filter((r) => r.role === "owner" || (property && r.property_id === property.id)).map((r) => r.role),
  );
  const has = (...wanted: Role[]) => wanted.some((r) => roles.has(r));

  return {
    supabase,
    userId,
    organizationId,
    organizationName: (org?.name as string | undefined) ?? "",
    properties,
    property,
    roles,
    isOwner,
    /** Owner or property admin of the current property. */
    isAdmin: has("owner", "property_admin"),
    /** May create and edit customers, events and BEO drafts. */
    canEdit: has("owner", "property_admin", "sales", "coordinator"),
    /** May read BEO money (the database hides it from department roles anyway). */
    canSeeMoney: has("owner", "property_admin", "sales", "coordinator", "finance", "gm"),
    /** May edit FA line items and down payment on drafts. */
    canEditMoney: has("owner", "property_admin", "sales", "coordinator", "finance"),
    displayName: mine[0].display_name,
  };
});

export type AppContext = Awaited<ReturnType<typeof getContext>>;

/** The current property, or back to the dashboard when the organisation has none the user can see. */
export function requireProperty(ctx: AppContext) {
  if (!ctx.property) redirect("/app");
  return ctx.property;
}

/** Highest role at the current property, for the header. */
export function mainRole(roles: Set<Role>): Role | null {
  return ROLES.find((r) => roles.has(r)) ?? null;
}
