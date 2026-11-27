import Link from "next/link";
import { CircleCheck, CircleDashed, FileClock, PenLine, Send } from "lucide-react";
import { Card, ChipCheck, StatusChip } from "@/components/ui";
import { Submit } from "@/components/submit-button";
import type { LoadedBeo } from "@/lib/beo";
import { shortDate } from "@/lib/format";
import { acknowledgeBeo, issueBeo, reviseBeo, signBeo } from "../actions";

type Membership = { role: string; department_id: string | null };
type Department = { id: string; name: string };

const DATETIME = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" });

/**
 * Issue / revise, signatures, revision acknowledgements and version history for the latest version.
 * Buttons only show where the database would allow the action; the RPCs check again.
 */
export function BeoWorkflow({ data, mine, canEdit, departments }: {
  data: LoadedBeo; mine: Membership[]; canEdit: boolean; departments: Department[];
}) {
  const { beo, version: v, signatures, acknowledgements, versions } = data;
  const isDraft = v.status === "draft";
  const canSign = (s: { role: string | null; department_id: string | null }) =>
    mine.some((m) => m.role === s.role && (!s.department_id || m.department_id === s.department_id));
  const headOf = (deptId: string) => mine.some((m) => m.role === "dept_head" && m.department_id === deptId);
  const pendingAcks = acknowledgements.filter((a) => !a.acknowledged_at).length;

  return (
    <div className="grid gap-6">
      {isDraft ? (
        canEdit && (
          <Card title={v.version_no > 1 ? `Terbitkan revisi ${v.version_no}` : "Terbitkan BEO"} tone="tertiary" id="terbit">
            <form action={issueBeo} className="grid gap-4">
              <input type="hidden" name="beo_id" value={beo.id} />
              <p className="text-sm">
                {v.version_no > 1
                  ? "Versi terbit tidak bisa diubah lagi. Departemen yang instruksinya berubah otomatis diminta konfirmasi; centang departemen lain yang juga perlu tahu (mis. pax atau venue berubah)."
                  : `Versi terbit tidak bisa diubah lagi dan mendapat nomor ${beo.number ?? "BEO berikutnya"}. Cek dulu halaman cetak muat satu halaman.`}
              </p>
              {v.version_no > 1 && (
                <fieldset className="flex flex-wrap gap-2">
                  <legend className="sr-only">Departemen tambahan yang diminta konfirmasi</legend>
                  {departments.map((d) => <ChipCheck key={d.id} label={d.name} name="notify" value={d.id} />)}
                </fieldset>
              )}
              <Submit className="justify-self-start"><Send className="size-5" aria-hidden /> Terbitkan</Submit>
            </form>
          </Card>
        )
      ) : (
        <Card
          title="Tanda tangan"
          id="tanda-tangan"
          action={
            canEdit && !data.superseded ? (
              <form action={reviseBeo}>
                <input type="hidden" name="beo_id" value={beo.id} />
                <Submit look="outlined">Buat revisi</Submit>
              </form>
            ) : undefined
          }
        >
          <p className="mb-4 text-sm text-on-surface-variant">
            Terbit {shortDate(v.issue_date)}. Tanda tangan di aplikasi dicatat nama dan waktunya; cetakan tetap menyisakan ruang tanda tangan basah.
          </p>
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {signatures.map((s) => (
              <li key={s.position} className="flex flex-wrap items-center gap-3 rounded-2xl bg-surface-low p-3">
                {s.signer_name ? <CircleCheck className="size-6 shrink-0 text-primary" aria-label="Sudah" /> : <CircleDashed className="size-6 shrink-0 text-on-surface-variant" aria-label="Belum" />}
                <span className="min-w-0 flex-1">
                  <span className="block font-bold">{s.label}</span>
                  <span className="block text-sm text-on-surface-variant">
                    {s.signer_name ? `${s.signer_name} · ${s.signed_at ? DATETIME.format(new Date(s.signed_at)) : ""}` : "Belum ditandatangani"}
                  </span>
                </span>
                {!s.signer_name && s.position > 1 && !data.superseded && canSign(s) && (
                  <form className="basis-full" action={signBeo}>
                    <input type="hidden" name="beo_id" value={beo.id} />
                    <input type="hidden" name="version_id" value={v.id} />
                    <input type="hidden" name="position" value={s.position} />
                    <Submit look="tonal"><PenLine className="size-4" aria-hidden /> Tanda tangani</Submit>
                  </form>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}

      {!isDraft && acknowledgements.length > 0 && (
        <Card
          title="Konfirmasi revisi"
          id="konfirmasi"
          action={<StatusChip tone={pendingAcks ? "error" : "primary"}>{pendingAcks ? `${pendingAcks} belum` : "Semua sudah"}</StatusChip>}
        >
          {v.change_note && <p className="mb-4 rounded-2xl bg-surface-low px-4 py-3 text-sm"><b>Perubahan:</b> {v.change_note}</p>}
          <ul className="grid gap-2 sm:grid-cols-2">
            {acknowledgements.map((a) => (
              <li key={a.department_id} className="flex flex-wrap items-center gap-3 rounded-2xl bg-surface-low p-3">
                {a.acknowledged_at ? <CircleCheck className="size-6 shrink-0 text-primary" aria-label="Sudah" /> : <CircleDashed className="size-6 shrink-0 text-error" aria-label="Belum" />}
                <span className="min-w-0 flex-1">
                  <span className="block font-bold">{a.departments?.name}</span>
                  <span className="block text-sm text-on-surface-variant">
                    {a.acknowledged_at ? `${a.acknowledged_name} · ${DATETIME.format(new Date(a.acknowledged_at))}` : "Menunggu kepala departemen"}
                  </span>
                </span>
                {!a.acknowledged_at && headOf(a.department_id) && (
                  <form className="basis-full" action={acknowledgeBeo}>
                    <input type="hidden" name="beo_id" value={beo.id} />
                    <input type="hidden" name="version_id" value={v.id} />
                    <input type="hidden" name="department_id" value={a.department_id} />
                    <Submit look="tonal">Sudah dibaca</Submit>
                  </form>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}

      {versions.length > 1 && (
        <Card title="Riwayat versi" id="riwayat">
          <ul className="grid gap-1">
            {versions.map((x) => {
              const superseded = x.status === "issued" && versions.some((y) => y.status === "issued" && y.version_no > x.version_no);
              return (
                <li key={x.id} className="flex flex-wrap items-center gap-3 rounded-2xl px-3 py-2.5 hover:bg-surface-container">
                  <FileClock className="size-5 text-on-surface-variant" aria-hidden />
                  <span className="font-bold">Rev. {x.version_no}</span>
                  <StatusChip tone={x.status === "draft" ? "secondary" : superseded ? "surface" : "primary"}>
                    {x.status === "draft" ? "Draft" : superseded ? "Digantikan" : "Berlaku"}
                  </StatusChip>
                  <span className="min-w-0 flex-1 text-sm text-on-surface-variant">
                    {[x.issue_date && `Terbit ${shortDate(x.issue_date)}`, x.change_note].filter(Boolean).join(" · ")}
                  </span>
                  <Link href={`/print/beo/${beo.id}?v=${x.version_no}`} target="_blank" rel="noopener" className="text-sm font-bold text-primary underline">
                    Lihat cetakan
                  </Link>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </div>
  );
}
