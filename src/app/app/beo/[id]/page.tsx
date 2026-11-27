import { notFound } from "next/navigation";
import { Printer } from "lucide-react";
import { ButtonLink, Card, Field, Notice, PageHeader, StatusChip, TextArea, flash } from "@/components/ui";
import { Submit } from "@/components/submit-button";
import { loadBeo } from "@/lib/beo";
import { plainAmount, rupiah } from "@/lib/format";
import { getContext, requireProperty } from "@/lib/session";
import { saveFinancials, saveInfo, saveJobs } from "../actions";
import { Attachments } from "./attachments";
import { BeoWorkflow } from "./beo-workflow";

export const metadata = { title: "BEO" };

const NEW_LINES = [1, 2, 3];

export default async function BeoPage({ params, searchParams }: PageProps<"/app/beo/[id]">) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const ctx = await getContext();
  const property = requireProperty(ctx);
  const { error, ok } = await flash(searchParams);
  const data = await loadBeo(ctx, id);
  if (!data) notFound();
  const { beo, version: v, jobs, financials, lines } = data;

  const [{ data: deptRows }, { data: mineRows }] = await Promise.all([
    ctx.supabase.from("departments").select("id, name, active").eq("property_id", property.id).order("sort"),
    // The user's own roles at this property, to show only the sign / acknowledge buttons that will work.
    ctx.supabase.from("members").select("role, department_id").eq("user_id", ctx.userId).eq("property_id", property.id).eq("active", true),
  ]);
  const jobByDept = new Map(jobs.map((j) => [j.department_id, j.instructions]));
  const departments = (deptRows ?? []).filter((d) => d.active || jobByDept.has(d.id));

  const isDraft = v.status === "draft";
  const editable = isDraft && ctx.canEdit;
  const moneyEditable = isDraft && ctx.canEditMoney;

  return (
    <>
      <PageHeader
        title={beo.title ?? beo.eventName}
        description={`${beo.number ? `${beo.number} · ` : ""}Rev. ${v.version_no} · Event: ${beo.eventName}`}
      >
        <ButtonLink href={`/app/event/${beo.eventId}`} look="outlined">Event</ButtonLink>
        <ButtonLink href={`/print/beo/${beo.id}`} target="_blank" rel="noopener">
          <Printer className="size-5" aria-hidden /> Cetak / PDF
        </ButtonLink>
      </PageHeader>
      <Notice error={error} ok={ok} />
      <p className="-mt-2 mb-6 flex flex-wrap items-center gap-2 text-sm text-on-surface-variant">
        <StatusChip tone={isDraft ? "secondary" : "primary"}>{isDraft ? "Draft" : "Terbit"}</StatusChip>
        {isDraft
          ? "Draft bisa diubah dan dicetak dengan tanda DRAFT."
          : "Versi ini sudah terbit dan tidak bisa diubah. Perubahan lewat revisi."}
      </p>

      <div className="grid gap-6">
        <BeoWorkflow
          data={data}
          mine={mineRows ?? []}
          canEdit={ctx.canEdit}
          departments={(deptRows ?? []).filter((d) => d.active)}
        />
        <Card title="Event dan customer" id="info">
          <form action={saveInfo} className="@container grid gap-4">
            <input type="hidden" name="beo_id" value={beo.id} />
            <div className="grid gap-4 @2xl:grid-cols-2">
              <fieldset disabled={!editable} className="grid content-start gap-4">
                <legend className="mb-2 text-sm font-bold tracking-wide text-on-surface-variant uppercase">Customer</legend>
                <Field label="Prepared by" name="prepared_by_name" defaultValue={v.prepared_by_name ?? ""} />
                <Field label="Guest contact" name="guest_contact" defaultValue={v.guest_contact ?? ""} />
                <Field label="Event company" name="event_company" defaultValue={v.event_company ?? ""} />
                <Field label="Address" name="address" defaultValue={v.address ?? ""} />
                <Field label="Phone" name="phone" type="tel" defaultValue={v.phone ?? ""} />
              </fieldset>
              <fieldset disabled={!editable} className="grid content-start gap-4">
                <legend className="mb-2 text-sm font-bold tracking-wide text-on-surface-variant uppercase">Event</legend>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Mulai" name="event_start" type="date" defaultValue={v.event_start ?? ""} />
                  <Field label="Selesai" name="event_end" type="date" defaultValue={v.event_end ?? ""} />
                </div>
                <Field label="Package" name="package" defaultValue={v.package ?? ""} placeholder="Room + meeting" />
                <Field label="Venue" name="venue" defaultValue={v.venue ?? ""} placeholder="Ruang meeting + resto lantai 1" />
                <Field label="Set up" name="setup" defaultValue={v.setup ?? ""} placeholder="Existing / Round table / Class room" />
                <div className="grid grid-cols-[1fr_8rem] gap-3">
                  <Field label="Time of event" name="time_text" defaultValue={v.time_text ?? ""} placeholder="16.00 – selesai" />
                  <Field label="Guaranteed pax" name="guaranteed_pax" type="number" min={1} defaultValue={v.guaranteed_pax ?? ""} />
                </div>
              </fieldset>
            </div>
            {v.version_no > 1 && (
              <TextArea label="Catatan perubahan" name="change_note" defaultValue={v.change_note ?? ""} disabled={!editable} />
            )}
            {editable && <Submit className="justify-self-start">Simpan</Submit>}
          </form>
        </Card>

        <Card title="Department jobs" id="jobs">
          <p className="mb-4 text-sm text-on-surface-variant">
            Satu baris di BEO per departemen. Kosongkan untuk departemen yang tidak terlibat: tidak ikut dicetak. Detail panjang
            (rundown, rooming list) masuk lampiran.
          </p>
          <form action={saveJobs} className="grid gap-3">
            <input type="hidden" name="beo_id" value={beo.id} />
            {departments.map((d) => (
              <TextArea
                key={d.id}
                label={d.name}
                name={`job_${d.id}`}
                defaultValue={jobByDept.get(d.id) ?? ""}
                rows={d.name === "Food & Beverage" ? 5 : 2}
                disabled={!editable}
                placeholder="—"
              />
            ))}
            {editable && <Submit className="justify-self-start">Simpan jobs</Submit>}
          </form>
        </Card>

        {ctx.canSeeMoney && (
          <Card title="FA · rincian biaya" id="fa">
            <form action={saveFinancials} className="grid gap-4">
              <input type="hidden" name="beo_id" value={beo.id} />
              <div className="overflow-x-auto">
                <table className="w-full min-w-[36rem] text-sm">
                  <thead>
                    <tr className="text-left text-on-surface-variant">
                      <th className="pb-2 font-bold">Item</th>
                      <th className="w-24 pb-2 font-bold">Qty</th>
                      <th className="w-40 pb-2 font-bold">Harga satuan</th>
                      <th className="w-36 pb-2 text-right font-bold">Jumlah</th>
                      {moneyEditable && <th className="w-16 pb-2 text-center font-bold">Hapus</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {lines.map((l) => (
                      <tr key={l.id} className="align-top">
                        <td className="py-1 pr-2">
                          <input type="hidden" name="line_id" value={l.id} />
                          <input name={`desc_${l.id}`} defaultValue={l.description} disabled={!moneyEditable} aria-label="Item" className="cell" />
                        </td>
                        <td className="py-1 pr-2"><input name={`qty_${l.id}`} defaultValue={String(Number(l.qty)).replace(".", ",")} disabled={!moneyEditable} aria-label="Qty" inputMode="decimal" className="cell num" /></td>
                        <td className="py-1 pr-2"><input name={`price_${l.id}`} defaultValue={plainAmount(l.unit_price)} disabled={!moneyEditable} aria-label="Harga satuan" inputMode="numeric" className="cell num" /></td>
                        <td className="num py-3 text-right font-bold">{rupiah(l.amount)}</td>
                        {moneyEditable && (
                          <td className="py-1 text-center"><input type="checkbox" name={`remove_${l.id}`} aria-label={`Hapus ${l.description}`} className="mt-3 size-5 accent-primary" /></td>
                        )}
                      </tr>
                    ))}
                    {moneyEditable &&
                      NEW_LINES.map((i) => (
                        <tr key={`new_${i}`}>
                          <td className="py-1 pr-2"><input name={`new_desc_${i}`} placeholder="Item baru" aria-label="Item baru" className="cell" /></td>
                          <td className="py-1 pr-2"><input name={`new_qty_${i}`} placeholder="0" aria-label="Qty" inputMode="decimal" className="cell num" /></td>
                          <td className="py-1 pr-2"><input name={`new_price_${i}`} placeholder="0" aria-label="Harga satuan" inputMode="numeric" className="cell num" /></td>
                          <td />
                          <td />
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
              <div className="grid gap-4 sm:grid-cols-[1fr_1fr]">
                <dl className="grid content-start gap-1 rounded-2xl bg-surface-low p-4 text-sm">
                  <div className="flex justify-between"><dt>Total</dt><dd className="num font-extrabold">{rupiah(financials?.total ?? 0)}</dd></div>
                  <div className="flex justify-between"><dt>Down payment</dt><dd className="num">{rupiah(financials?.down_payment ?? 0)}</dd></div>
                  <div className="flex justify-between border-t border-outline-variant pt-1"><dt>Outstanding</dt><dd className="num font-extrabold">{rupiah(financials?.outstanding ?? 0)}</dd></div>
                  <p className="mt-1 text-xs text-on-surface-variant">Dihitung database dari baris item. Simpan untuk memperbarui.</p>
                </dl>
                <div className="grid content-start gap-3">
                  <Field label="Down payment" name="down_payment" prefix="Rp" inputMode="numeric" defaultValue={plainAmount(financials?.down_payment ?? 0)} disabled={!moneyEditable} />
                  <Field label="Catatan pembayaran" name="payment_note" defaultValue={financials?.payment_note ?? ""} disabled={!moneyEditable} placeholder="mis. DP via transfer 23/11" />
                </div>
              </div>
              {moneyEditable && <Submit className="justify-self-start">Simpan rincian</Submit>}
            </form>
          </Card>
        )}
        <Attachments
          ctx={ctx}
          beoId={beo.id}
          propertyId={property.id}
          departments={(deptRows ?? []).filter((d) => d.active).map((d) => ({ id: d.id, name: d.name }))}
        />
        {!ctx.canSeeMoney && (
          <p className="text-sm text-on-surface-variant">Rincian biaya (FA) hanya terlihat oleh Sales, Finance, admin, dan GM.</p>
        )}
      </div>
    </>
  );
}
