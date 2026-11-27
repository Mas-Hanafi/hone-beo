import "server-only";
import type { AppContext } from "./session";

export type BeoVersion = {
  id: string; version_no: number; status: "draft" | "issued"; issue_date: string | null;
  prepared_by_name: string | null; guest_contact: string | null; event_company: string | null;
  address: string | null; phone: string | null; event_start: string | null; event_end: string | null;
  package: string | null; venue: string | null; setup: string | null; time_text: string | null;
  guaranteed_pax: number | null; change_note: string | null;
};
export type Job = { department_id: string; department_code: string; department_name: string; sort: number; instructions: string };
export type Financials = { total: string; down_payment: string; outstanding: string; payment_note: string | null; currency_code: string };
export type Line = { id: string; sort: number; description: string; qty: string; unit_price: string; amount: string };
export type Signature = {
  position: number; label: string; role: string | null; department_id: string | null;
  signer_name: string | null; signed_at: string | null;
};
export type Acknowledgement = { department_id: string; acknowledged_name: string | null; acknowledged_at: string | null; departments: { name: string } | null };
export type VersionSummary = { id: string; version_no: number; status: "draft" | "issued"; issue_date: string | null; issued_at: string | null; change_note: string | null };

/**
 * Everything the builder and the print view need for one version of a BEO (the latest unless
 * `versionNo` is given), read as the signed-in user. Financials come back null when RLS hides them.
 */
export async function loadBeo(ctx: AppContext, beoId: string, versionNo?: number) {
  const { supabase } = ctx;
  const { data: beo } = await supabase
    .from("beos")
    .select("id, property_id, event_id, title, number, events (name, customer_id)")
    .eq("id", beoId)
    .maybeSingle();
  if (!beo) return null;

  const { data: versionRows } = await supabase
    .from("beo_versions")
    .select("id, version_no, status, issue_date, issued_at, change_note")
    .eq("beo_id", beoId)
    .order("version_no", { ascending: false });
  const versions = (versionRows ?? []) as VersionSummary[];
  const wanted = versionNo ? versions.find((x) => x.version_no === versionNo) : versions[0];
  if (!wanted) return null;
  const { data: version } = await supabase
    .from("beo_versions")
    .select("id, version_no, status, issue_date, prepared_by_name, guest_contact, event_company, address, phone, event_start, event_end, package, venue, setup, time_text, guaranteed_pax, change_note")
    .eq("id", wanted.id)
    .single();
  if (!version) return null;
  const v = version as BeoVersion;
  // Superseded = an issued version with a newer issued version after it.
  const latestIssued = versions.find((x) => x.status === "issued")?.version_no ?? 0;
  const superseded = v.status === "issued" && v.version_no < latestIssued;

  const [jobs, financials, lines, signatures, slots, property, acks] = await Promise.all([
    supabase.from("beo_version_jobs").select("department_id, department_code, department_name, sort, instructions").eq("version_id", v.id).order("sort"),
    supabase.from("beo_version_financials").select("total, down_payment, outstanding, payment_note, currency_code").eq("version_id", v.id).maybeSingle(),
    supabase.from("beo_version_financial_lines").select("id, sort, description, qty, unit_price, amount").eq("version_id", v.id).order("sort"),
    supabase.from("beo_signatures").select("position, label, role, department_id, signer_name, signed_at").eq("version_id", v.id).order("position"),
    supabase.from("signature_slots").select("position, label, role, department_id").eq("property_id", beo.property_id).order("position"),
    supabase.from("properties").select("name, code, address, phone, email, website, legal_line, logo_path").eq("id", beo.property_id).single(),
    supabase.from("beo_acknowledgements").select("department_id, acknowledged_name, acknowledged_at, departments (name)").eq("version_id", v.id),
  ]);

  // An issued version prints the signatures it was issued with; a draft shows the property's current slots, unsigned.
  const sigs: Signature[] = signatures.data?.length
    ? (signatures.data as Signature[])
    : ((slots.data ?? []) as Omit<Signature, "signer_name" | "signed_at">[]).map((s) => ({ ...s, signer_name: null, signed_at: null }));

  const ev = (Array.isArray(beo.events) ? beo.events[0] : beo.events) as { name: string; customer_id: string } | null;
  return {
    beo: { id: beo.id as string, title: beo.title as string | null, number: beo.number as string | null, eventId: beo.event_id as string, eventName: ev?.name ?? "" },
    version: v,
    versions,
    superseded,
    acknowledgements: (acks.data ?? []) as unknown as Acknowledgement[],
    jobs: (jobs.data ?? []) as Job[],
    financials: (financials.data ?? null) as Financials | null,
    lines: (lines.data ?? []) as Line[],
    signatures: sigs,
    property: property.data as {
      name: string; code: string; address: string | null; phone: string | null; email: string | null;
      website: string | null; legal_line: string | null; logo_path: string | null;
    },
  };
}

export type LoadedBeo = NonNullable<Awaited<ReturnType<typeof loadBeo>>>;
