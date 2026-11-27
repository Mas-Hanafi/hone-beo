import { notFound } from "next/navigation";
import { Wordmark } from "@/components/brand";
import { loadBeo } from "@/lib/beo";
import { eventDates, plainAmount, shortDate } from "@/lib/format";
import { getContext } from "@/lib/session";
import { isPrintable } from "@/lib/attachments";
import { AttachmentPages, type PrintableAttachment } from "./attachment-pages";
import { PrintTools } from "./print-tools";
import "./print.css";

export const metadata = { title: "Cetak BEO" };

const num = (v: string | number) => String(Number(v)).replace(".", ",");

/** The Main BEO: one A4 portrait page, layout from docs/wireframes/main-beo.html. */
export default async function PrintBeo({ params, searchParams }: PageProps<"/print/beo/[id]">) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const sp = await searchParams;
  const versionNo = typeof sp.v === "string" && /^\d{1,4}$/.test(sp.v) ? Number(sp.v) : undefined;
  const ctx = await getContext();
  const data = await loadBeo(ctx, id, versionNo);
  if (!data) notFound();
  const { beo, version: v, jobs, financials, lines, signatures, superseded, property: p } = data;

  const logoUrl = p.logo_path
    ? (await ctx.supabase.storage.from("property-logos").createSignedUrl(p.logo_path, 600)).data?.signedUrl
    : null;
  const isDraft = v.status === "draft";

  // Export "Main BEO + attachments": current PDF/image attachments this user may see, in their order.
  let attachments: PrintableAttachment[] = [];
  if (sp.lampiran === "1") {
    const { data: rows } = await ctx.supabase
      .from("beo_attachments")
      .select("id, name, mime_type, storage_path, replaces_id")
      .eq("beo_id", beo.id)
      .is("removed_at", null)
      .order("sort")
      .order("created_at");
    const all = rows ?? [];
    const replaced = new Set(all.map((r) => r.replaces_id).filter(Boolean));
    const current = all.filter((r) => !replaced.has(r.id) && isPrintable(r.mime_type));
    const { data: signed } = current.length
      ? await ctx.supabase.storage.from("beo-attachments").createSignedUrls(current.map((r) => r.storage_path), 600)
      : { data: [] };
    attachments = current
      .map((r, i) => ({ id: r.id as string, name: r.name as string, mime: r.mime_type as string, url: signed?.[i]?.signedUrl ?? "" }))
      .filter((a) => a.url);
  }
  const faJob = jobs.find((j) => j.department_code === "FA"); // the seeded finance department
  const otherJobs = jobs.filter((j) => j !== faJob);
  // The FA row always prints when there is money to show, even without FA instructions.
  const faSort = faJob?.sort ?? 40;
  const rows = [...otherJobs.map((j) => ({ kind: "job" as const, ...j })), { kind: "fa" as const, sort: faSort }].sort((a, b) => a.sort - b.sort);
  const footerLine = [p.address, p.phone && `Telp. ${p.phone}`, p.email && `Email ${p.email}`, p.website].filter(Boolean).join(" · ");

  return (
    <main className="print-page">
      <PrintTools />
      <article className="sheet">
        {(isDraft || superseded) && <div className="watermark" aria-hidden>{isDraft ? "DRAFT" : "SUPERSEDED"}</div>}
        <header>
          {logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- signed URL from private storage
            <img className="prop-logo" src={logoUrl} alt={`Logo ${p.name}`} />
          ) : (
            <div className="prop-logo prop-logo-empty">{p.name}</div>
          )}
          <p className="doc-title">BANQUET EVENT ORDER</p>
          <p className="doc-id">
            <span>BEO No. : <b>{beo.number ?? "—"}</b>{v.version_no > 1 && ` Rev. ${v.version_no}`}</span>
            <span>Date of Issue : <b>{isDraft ? "—" : shortDate(v.issue_date)}</b></span>
            {isDraft && <span className="status">DRAFT</span>}
            {superseded && <span className="status">SUPERSEDED</span>}
          </p>
        </header>

        <p className="prepared"><b>Prepared by</b>: {v.prepared_by_name}</p>

        <table className="info">
          <tbody>
            <tr>
              <td>
                <table className="kv">
                  <tbody>
                    <tr><th>GUEST CONTACT</th><td>{v.guest_contact}</td></tr>
                    <tr><th>EVENT COMPANY</th><td>{v.event_company}</td></tr>
                    <tr><th>ADDRESS</th><td>{v.address}</td></tr>
                    <tr><th>PHONE</th><td>{v.phone}</td></tr>
                  </tbody>
                </table>
              </td>
              <td>
                <table className="kv">
                  <tbody>
                    <tr><th>DAY / DATE OF EVENT</th><td>{eventDates(v.event_start, v.event_end)}</td></tr>
                    <tr><th>PACKAGE</th><td>{v.package}</td></tr>
                    <tr><th>VENUE</th><td>{v.venue}</td></tr>
                    <tr><th>SET UP</th><td>{v.setup}</td></tr>
                    <tr><th>TIME OF EVENT</th><td>{v.time_text}</td></tr>
                    <tr><th>GUARANTEED PAX</th><td>{v.guaranteed_pax ? `${v.guaranteed_pax} pax` : ""}</td></tr>
                  </tbody>
                </table>
              </td>
            </tr>
          </tbody>
        </table>

        <section className="jobs">
          <h2>DEPARTMENT JOBS</h2>
          <dl>
            {rows.map((r, i) =>
              r.kind === "job" ? (
                <div key={r.department_id} className={`job${i === 0 ? " grow" : ""}`}>
                  <dt>{r.department_name.toUpperCase()}</dt>
                  <dd className="text">{r.instructions}</dd>
                </div>
              ) : (
                <div key="fa" className="job">
                  <dt>FA</dt>
                  <dd>
                    {faJob && <p className="text fa-note">{faJob.instructions}</p>}
                    {financials ? (
                      <table className="money">
                        <tbody>
                          {lines.map((l) => (
                            <tr key={l.id}>
                              <td>{l.description}</td>
                              <td className="n qty">{num(l.qty)}</td>
                              <td className="x">×</td>
                              <td className="n unit">{plainAmount(l.unit_price)}</td>
                              <td className="n amt">{plainAmount(l.amount)}</td>
                            </tr>
                          ))}
                          <tr className="sum"><td colSpan={4}>TOTAL</td><td className="n amt">Rp {plainAmount(financials.total)}</td></tr>
                          <tr className="sum"><td colSpan={4}>DOWN PAYMENT</td><td className="n amt">Rp {plainAmount(financials.down_payment)}</td></tr>
                          <tr className="sum"><td colSpan={4}>OUTSTANDING</td><td className="n amt">Rp {plainAmount(financials.outstanding)}</td></tr>
                          {financials.payment_note && <tr><td colSpan={5} className="note">{financials.payment_note}</td></tr>}
                        </tbody>
                      </table>
                    ) : (
                      <p className="text muted">Financial details are restricted to Sales, Finance and GM.</p>
                    )}
                  </dd>
                </div>
              ),
            )}
          </dl>
        </section>

        <div className="signs" style={{ gridTemplateColumns: `repeat(${Math.max(signatures.length, 1)}, 1fr)` }}>
          {signatures.map((s) => (
            <span key={`l${s.position}`} className="lbl">{s.position === 1 ? "Prepared by" : "Approved by"}</span>
          ))}
          {signatures.map((s) => <span key={`g${s.position}`} />)}
          {signatures.map((s) => <span key={`n${s.position}`} className="name">{s.signer_name ?? " "}</span>)}
          {signatures.map((s) => <span key={`r${s.position}`} className="role">{s.label}</span>)}
        </div>

        <footer>
          <div className="prop-info">
            <b>{p.name.toUpperCase()}</b>
            <span>{footerLine}</span>
            {p.legal_line && <small>{p.legal_line}</small>}
          </div>
          <div className="made-with">
            <small>Generated by</small>
            <span className="lockup"><Wordmark className="wordmark" /><span>BEO</span></span>
          </div>
        </footer>
      </article>
      {attachments.length > 0 && <AttachmentPages attachments={attachments} />}
    </main>
  );
}
