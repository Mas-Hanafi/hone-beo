import { redirect } from "next/navigation";
import { Card, Field, Notice, PageHeader, SelectField, Switch, flash } from "@/components/ui";
import { Submit } from "@/components/submit-button";
import { MAX_SIGNATURE_SLOTS, PROPERTY_ROLES, ROLE_LABEL, getContext, requireProperty } from "@/lib/session";
import { addDepartment, addProperty, saveSignatureSlots, updateDepartment, updateProperty, uploadLogo } from "./actions";

export const metadata = { title: "Properti" };

type Department = { id: string; code: string; name: string; sort: number; active: boolean };
type Slot = { position: number; label: string; role: string; department_id: string | null };

export default async function PropertyPage({ searchParams }: PageProps<"/app/properti">) {
  const ctx = await getContext();
  if (!ctx.isAdmin) redirect("/app?error=forbidden");
  const property = requireProperty(ctx);
  const { error, ok } = await flash(searchParams);

  const [{ data: p }, { data: deptRows }, { data: slotRows }] = await Promise.all([
    ctx.supabase
      .from("properties")
      .select("name, code, address, phone, email, website, legal_line, logo_path, currency_code")
      .eq("id", property.id)
      .single(),
    ctx.supabase.from("departments").select("id, code, name, sort, active").eq("property_id", property.id).order("sort"),
    ctx.supabase.from("signature_slots").select("position, label, role, department_id").eq("property_id", property.id).order("position"),
  ]);
  if (!p) redirect("/app?error=missing");
  const departments = (deptRows ?? []) as Department[];
  const slots = (slotRows ?? []) as Slot[];
  const logoUrl = p.logo_path
    ? (await ctx.supabase.storage.from("property-logos").createSignedUrl(p.logo_path, 3600)).data?.signedUrl
    : null;

  return (
    <>
      <PageHeader title="Properti" description="Data yang dicetak di setiap BEO: logo di kepala, alamat dan kontak di kaki, departemen, dan penanda tangan." />
      <Notice error={error} ok={ok} />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Info dan kaki BEO" id="info">
          <form action={updateProperty} className="grid gap-4">
            <div className="grid grid-cols-[1fr_7.5rem] gap-3">
              <Field label="Nama properti" name="name" defaultValue={p.name} required />
              <Field label="Kode" name="code" defaultValue={p.code} maxLength={8} autoCapitalize="characters" required hint="Awalan nomor BEO" />
            </div>
            <Field label="Alamat" name="address" defaultValue={p.address ?? ""} autoComplete="street-address" />
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Telepon" name="phone" type="tel" defaultValue={p.phone ?? ""} autoComplete="tel" />
              <Field label="Email" name="email" type="email" defaultValue={p.email ?? ""} autoComplete="email" />
            </div>
            <Field label="Situs web (opsional)" name="website" defaultValue={p.website ?? ""} />
            <Field label="Baris legal (opsional)" name="legal_line" defaultValue={p.legal_line ?? ""} hint="Mis. nama PT dan NPWP, dicetak kecil di kaki BEO." />
            <p className="text-sm text-on-surface-variant">Mata uang: <span className="font-bold text-on-surface">{p.currency_code}</span> (fase 1 hanya IDR).</p>
            <Submit className="justify-self-start">Simpan info</Submit>
          </form>
        </Card>

        <Card title="Logo" id="logo">
          <div className="mb-4 grid h-36 place-items-center rounded-2xl border border-dashed border-outline-variant bg-surface-lowest p-4">
            {logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- signed URL from private storage
              <img src={logoUrl} alt={`Logo ${p.name}`} className="max-h-full max-w-full object-contain" />
            ) : (
              <span className="text-sm text-on-surface-variant">Belum ada logo</span>
            )}
          </div>
          <form action={uploadLogo} className="grid gap-4">
            <label className="grid gap-1.5 text-sm">
              <span className="font-bold">File logo</span>
              <input
                type="file"
                name="logo"
                accept="image/png,image/jpeg,image/webp"
                required
                className="rounded-(--radius-field) border border-outline bg-surface-lowest p-3 file:mr-3 file:rounded-full file:border-0 file:bg-secondary-container file:px-4 file:py-2 file:font-bold file:text-on-secondary-container"
              />
              <span className="text-xs text-on-surface-variant">PNG, JPG, atau WebP, maks. 800 KB. Dicetak di tengah kepala BEO.</span>
            </label>
            <Submit className="justify-self-start" look="tonal">Unggah logo</Submit>
          </form>
        </Card>

        <Card title="Departemen" id="departemen" className="lg:col-span-2">
          <p className="mb-4 text-sm text-on-surface-variant">
            Nama departemen dicetak di kolom Department Jobs, urut menurut angka urutan. Departemen nonaktif tidak bisa dipilih di BEO baru.
          </p>
          <ul className="grid gap-2">
            {departments.map((d) => (
              <li key={d.id}>
                <form action={updateDepartment} className="grid items-end gap-3 rounded-2xl bg-surface-low p-3 sm:grid-cols-[7rem_1fr_6rem_auto_auto]">
                  <input type="hidden" name="id" value={d.id} />
                  <Field label="Kode" name="code" defaultValue={d.code} maxLength={12} required />
                  <Field label="Nama di BEO" name="name" defaultValue={d.name} required />
                  <Field label="Urutan" name="sort" type="number" defaultValue={d.sort} required />
                  <Switch label="Aktif" name="active" defaultChecked={d.active} />
                  <Submit look="outlined">Simpan</Submit>
                </form>
              </li>
            ))}
          </ul>
          <form action={addDepartment} className="mt-4 grid items-end gap-3 sm:grid-cols-[7rem_1fr_6rem_auto]">
            <Field label="Kode baru" name="code" placeholder="BQT" maxLength={12} required />
            <Field label="Nama di BEO" name="name" placeholder="Banquet" required />
            <Field label="Urutan" name="sort" type="number" defaultValue={(departments.at(-1)?.sort ?? 0) + 10} required />
            <Submit look="tonal">Tambah</Submit>
          </form>
        </Card>

        <Card title="Penanda tangan" id="penanda-tangan" className="lg:col-span-2">
          <p className="mb-4 text-sm text-on-surface-variant">
            Baris tanda tangan di BEO, kiri ke kanan, maksimal {MAX_SIGNATURE_SLOTS} supaya tetap satu halaman. Slot 1 selalu Sales dan ditandatangani
            oleh yang menerbitkan BEO. Slot lain ditandatangani anggota yang punya role itu (dan departemennya, untuk kepala/staf departemen).
            Kosongkan judul untuk menghapus slot. Perubahan berlaku untuk BEO yang diterbitkan sesudahnya.
          </p>
          <form action={saveSignatureSlots} className="grid gap-2">
            {Array.from({ length: MAX_SIGNATURE_SLOTS }, (_, i) => {
              const n = i + 1;
              const slot = slots.find((s) => s.position === n);
              return (
                <div key={n} className="grid items-end gap-3 rounded-2xl bg-surface-low p-3 sm:grid-cols-[2.5rem_1fr_1fr_1fr]">
                  <span className="num pb-3 text-lg font-extrabold text-on-surface-variant">{n}</span>
                  <Field label="Judul di BEO" name={`label_${n}`} defaultValue={slot?.label ?? ""} required={n === 1} placeholder={n === 1 ? "Sales" : "Kosong"} />
                  {n === 1 ? (
                    <Field label="Role" value={ROLE_LABEL.sales} disabled readOnly />
                  ) : (
                    <SelectField label="Role penanda tangan" name={`role_${n}`} defaultValue={slot?.role ?? "gm"}>
                      {PROPERTY_ROLES.map((r) => (
                        <option key={r} value={r}>{ROLE_LABEL[r]}</option>
                      ))}
                    </SelectField>
                  )}
                  {n === 1 ? (
                    <span className="pb-3 text-sm text-on-surface-variant">Penerbit BEO</span>
                  ) : (
                    <SelectField label="Departemen" name={`department_${n}`} defaultValue={slot?.department_id ?? ""}>
                      <option value="">Semua (role tanpa departemen)</option>
                      {departments.filter((d) => d.active || d.id === slot?.department_id).map((d) => (
                        <option key={d.id} value={d.id}>{d.name}</option>
                      ))}
                    </SelectField>
                  )}
                </div>
              );
            })}
            <Submit className="mt-2 justify-self-start">Simpan penanda tangan</Submit>
          </form>
        </Card>

        {ctx.isOwner && (
          <Card title="Tambah properti" id="tambah" tone="secondary" className="lg:col-span-2">
            <form action={addProperty} className="grid items-end gap-3 sm:grid-cols-[1fr_8rem_auto]">
              <Field label="Nama properti" name="name" placeholder="Bukit Lestari Hotel" required />
              <Field label="Kode" name="code" placeholder="BLS" maxLength={8} autoCapitalize="characters" required />
              <Submit>Tambah</Submit>
            </form>
            <p className="mt-3 text-sm">Properti baru langsung dapat departemen dan penanda tangan bawaan. Pindah properti lewat nama properti di atas.</p>
          </Card>
        )}
      </div>
    </>
  );
}
