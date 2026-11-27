import { ArrowDown, ArrowUp, Download, EyeOff, FileText, History, Image as ImageIcon, Printer } from "lucide-react";
import { ButtonLink, Card, ChipCheck, EmptyState, Field, SelectField, StatusChip } from "@/components/ui";
import { Submit } from "@/components/submit-button";
import {
  ATTACHMENT_CATEGORIES, ATTACHMENT_TYPES, CATEGORY_LABEL, VISIBILITIES, VISIBILITY_LABEL, isPrintable,
  type AttachmentCategory, type Visibility,
} from "@/lib/attachments";
import type { AppContext } from "@/lib/session";
import { moveAttachment, removeAttachment, updateAttachment } from "../attachment-actions";
import { AttachmentUpload } from "./attachment-upload";

type Row = {
  id: string; name: string; category: AttachmentCategory; file_name: string; mime_type: string; size_bytes: number;
  sort: number; visibility: Visibility; department_ids: string[]; replaces_id: string | null; created_at: string;
};
type Department = { id: string; name: string };

const DATE = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeZone: "Asia/Jakarta" });
const size = (b: number) => (b >= 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.ceil(b / 1024)} KB`);

/** Optional pages 2+: uploaded files only. RLS decides which rows this user sees. */
export async function Attachments({ ctx, beoId, propertyId, departments }: {
  ctx: AppContext; beoId: string; propertyId: string; departments: Department[];
}) {
  const { data } = await ctx.supabase
    .from("beo_attachments")
    .select("id, name, category, file_name, mime_type, size_bytes, sort, visibility, department_ids, replaces_id, created_at")
    .eq("beo_id", beoId)
    .is("removed_at", null)
    .order("sort")
    .order("created_at");
  const rows = (data ?? []) as Row[];
  // A file with a newer row pointing at it was replaced: it moves to that row's history.
  const replacedBy = new Map(rows.filter((r) => r.replaces_id).map((r) => [r.replaces_id as string, r.id]));
  const current = rows.filter((r) => !replacedBy.has(r.id));
  const historyOf = (r: Row) => {
    const chain: Row[] = [];
    let prev = rows.find((x) => x.id === r.replaces_id);
    while (prev) {
      chain.push(prev);
      const p = prev;
      prev = rows.find((x) => x.id === p.replaces_id);
    }
    return chain;
  };
  const deptName = new Map(departments.map((d) => [d.id, d.name]));
  const printable = current.filter((r) => isPrintable(r.mime_type));

  return (
    <Card
      title="Lampiran"
      id="lampiran"
      action={
        printable.length > 0 ? (
          <ButtonLink href={`/print/beo/${beoId}?lampiran=1`} target="_blank" rel="noopener" look="outlined">
            <Printer className="size-5" aria-hidden /> BEO + lampiran
          </ButtonLink>
        ) : undefined
      }
    >
      <p className="mb-4 text-sm text-on-surface-variant">
        Halaman 2 dan seterusnya: file yang diunggah (rundown, rooming list, dan lainnya). Urutan di sini = urutan saat dicetak. File yang
        diganti atau disembunyikan tetap tersimpan.
      </p>
      {current.length === 0 ? (
        <EmptyState icon={<FileText className="size-6" />} title="Belum ada lampiran">Lampiran opsional.</EmptyState>
      ) : (
        <ol className="grid gap-2">
          {current.map((r, i) => {
            const history = historyOf(r);
            return (
              <li key={r.id} className="rounded-2xl bg-surface-low p-3">
                <div className="flex flex-wrap items-center gap-3">
                  {r.mime_type.startsWith("image/") ? <ImageIcon className="size-5 text-on-surface-variant" aria-hidden /> : <FileText className="size-5 text-on-surface-variant" aria-hidden />}
                  <span className="min-w-0 flex-1">
                    <span className="block font-bold">{i + 1}. {r.name}</span>
                    <span className="block text-sm text-on-surface-variant">
                      {CATEGORY_LABEL[r.category]} · {ATTACHMENT_TYPES[r.mime_type] ?? r.mime_type} · {size(r.size_bytes)} · {DATE.format(new Date(r.created_at))}
                    </span>
                  </span>
                  <StatusChip tone={r.visibility === "property" ? "surface" : "secondary"}>
                    {r.visibility === "departments" ? r.department_ids.map((d) => deptName.get(d)).filter(Boolean).join(", ") : VISIBILITY_LABEL[r.visibility]}
                  </StatusChip>
                  <a href={`/app/beo/${beoId}/lampiran/${r.id}`} className="press grid size-11 place-items-center rounded-full text-primary hover:bg-primary/8" aria-label={`Unduh ${r.name}`} title="Unduh">
                    <Download className="size-5" aria-hidden />
                  </a>
                  {ctx.canEdit && (
                    <>
                      <MoveButton beoId={beoId} id={r.id} direction="up" disabled={i === 0} />
                      <MoveButton beoId={beoId} id={r.id} direction="down" disabled={i === current.length - 1} />
                    </>
                  )}
                </div>
                {(ctx.canEdit || history.length > 0) && (
                  <details className="mt-2">
                    <summary className="text-sm font-bold text-primary">{ctx.canEdit ? "Ubah, ganti file, atau riwayat" : "Riwayat file"}</summary>
                    <div className="mt-3 grid gap-4">
                      {ctx.canEdit && (
                        <form action={updateAttachment} className="@container grid gap-3">
                          <input type="hidden" name="beo_id" value={beoId} />
                          <input type="hidden" name="id" value={r.id} />
                          <div className="grid gap-3 @lg:grid-cols-3">
                            <Field label="Nama" name="name" defaultValue={r.name} required />
                            <SelectField label="Kategori" name="category" defaultValue={r.category}>
                              {ATTACHMENT_CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}
                            </SelectField>
                            <SelectField label="Akses" name="visibility" defaultValue={r.visibility}>
                              {VISIBILITIES.map((v) => <option key={v} value={v}>{VISIBILITY_LABEL[v]}</option>)}
                            </SelectField>
                          </div>
                          <div className="flex flex-wrap gap-2" aria-label="Departemen (untuk akses departemen tertentu)">
                            {departments.map((d) => (
                              <ChipCheck key={d.id} label={d.name} name="department_ids" value={d.id} defaultChecked={r.department_ids.includes(d.id)} />
                            ))}
                          </div>
                          <Submit look="outlined" className="justify-self-start">Simpan</Submit>
                        </form>
                      )}
                      {ctx.canEdit && (
                        <AttachmentUpload
                          beoId={beoId}
                          propertyId={propertyId}
                          departments={departments}
                          replace={{ id: r.id, name: r.name, category: r.category, visibility: r.visibility, department_ids: r.department_ids }}
                        />
                      )}
                      {history.length > 0 && (
                        <ul className="grid gap-1 text-sm">
                          {history.map((h) => (
                            <li key={h.id} className="flex items-center gap-2 text-on-surface-variant">
                              <History className="size-4" aria-hidden />
                              <a href={`/app/beo/${beoId}/lampiran/${h.id}`} className="underline">{h.file_name}</a>
                              <span>· diganti, diunggah {DATE.format(new Date(h.created_at))}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                      {ctx.canEdit && (
                        <form action={removeAttachment}>
                          <input type="hidden" name="beo_id" value={beoId} />
                          <input type="hidden" name="id" value={r.id} />
                          <Submit look="danger"><EyeOff className="size-4" aria-hidden /> Sembunyikan lampiran</Submit>
                        </form>
                      )}
                    </div>
                  </details>
                )}
              </li>
            );
          })}
        </ol>
      )}
      {ctx.canEdit && (
        <div className="mt-6 rounded-3xl bg-secondary-container/50 p-4">
          <p className="mb-3 font-bold">Tambah lampiran</p>
          <AttachmentUpload beoId={beoId} propertyId={propertyId} departments={departments} />
        </div>
      )}
    </Card>
  );
}

function MoveButton({ beoId, id, direction, disabled }: { beoId: string; id: string; direction: "up" | "down"; disabled: boolean }) {
  const Icon = direction === "up" ? ArrowUp : ArrowDown;
  return (
    <form action={moveAttachment}>
      <input type="hidden" name="beo_id" value={beoId} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="direction" value={direction} />
      <button
        type="submit"
        disabled={disabled}
        aria-label={direction === "up" ? "Naikkan" : "Turunkan"}
        className="press grid size-11 place-items-center rounded-full text-on-surface-variant hover:bg-surface-container disabled:opacity-30"
      >
        <Icon className="size-5" aria-hidden />
      </button>
    </form>
  );
}
