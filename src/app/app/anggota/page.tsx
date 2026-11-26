import { redirect } from "next/navigation";
import { UserRound } from "lucide-react";
import { Card, EmptyState, Field, Notice, PageHeader, SelectField, StatusChip, Switch, flash } from "@/components/ui";
import { Submit } from "@/components/submit-button";
import { PROPERTY_ROLES, ROLE_LABEL, getContext, requireProperty, type Role } from "@/lib/session";
import { addMember, updateMember } from "./actions";

export const metadata = { title: "Anggota" };

type Member = {
  id: string; user_id: string; property_id: string | null; department_id: string | null;
  role: Role; display_name: string; email: string | null; active: boolean;
};

export default async function MembersPage({ searchParams }: PageProps<"/app/anggota">) {
  const ctx = await getContext();
  if (!ctx.isAdmin) redirect("/app?error=forbidden");
  const property = requireProperty(ctx);
  const { error, ok } = await flash(searchParams);

  const [{ data: memberRows }, { data: deptRows }] = await Promise.all([
    ctx.supabase
      .from("members")
      .select("id, user_id, property_id, department_id, role, display_name, email, active")
      .or(`property_id.eq.${property.id},property_id.is.null`)
      .order("display_name"),
    ctx.supabase.from("departments").select("id, name, active").eq("property_id", property.id).order("sort"),
  ]);
  const members = (memberRows ?? []) as Member[];
  const departments = (deptRows ?? []) as { id: string; name: string; active: boolean }[];
  const deptName = new Map(departments.map((d) => [d.id, d.name]));
  const owners = members.filter((m) => m.role === "owner");
  const local = members.filter((m) => m.role !== "owner");

  const departmentSelect = (name: string, value: string | null) => (
    <SelectField label="Departemen" name={name} defaultValue={value ?? ""}>
      <option value="">— (bukan role departemen)</option>
      {departments.filter((d) => d.active || d.id === value).map((d) => (
        <option key={d.id} value={d.id}>{d.name}</option>
      ))}
    </SelectField>
  );
  const roleSelect = (value: Role) => (
    <SelectField label="Role" name="role" defaultValue={value}>
      {PROPERTY_ROLES.map((r) => (
        <option key={r} value={r}>{ROLE_LABEL[r]}</option>
      ))}
    </SelectField>
  );

  return (
    <>
      <PageHeader
        title="Anggota"
        description={`Siapa saja yang bekerja di ${property.name} dan apa role-nya. Satu orang bisa punya beberapa role.`}
      />
      <Notice error={error} ok={ok} />
      <div className="grid gap-6">
        <Card title={`Tim ${property.name}`}>
          {local.length === 0 ? (
            <EmptyState icon={<UserRound className="size-6" />} title="Belum ada anggota">
              Tambahkan sales, kepala departemen, finance, dan GM di bawah.
            </EmptyState>
          ) : (
            <ul className="grid gap-2">
              {local.map((m) => (
                <li key={m.id} className="rounded-2xl bg-surface-low p-3">
                  <div className="mb-3 flex flex-wrap items-center gap-2">
                    <span className="font-bold">{m.display_name}</span>
                    <span className="text-sm text-on-surface-variant">{m.email}</span>
                    <StatusChip tone={m.active ? "secondary" : "surface"}>
                      {ROLE_LABEL[m.role]}{m.department_id ? ` · ${deptName.get(m.department_id) ?? ""}` : ""}
                    </StatusChip>
                    {!m.active && <StatusChip tone="error">Nonaktif</StatusChip>}
                  </div>
                  {m.user_id === ctx.userId ? (
                    <p className="text-sm text-on-surface-variant">Ini kamu. Role sendiri diubah oleh pemilik atau admin lain.</p>
                  ) : (
                    <form action={updateMember} className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto_auto]">
                      <input type="hidden" name="id" value={m.id} />
                      {roleSelect(m.role)}
                      {departmentSelect("department_id", m.department_id)}
                      <Switch label="Aktif" name="active" defaultChecked={m.active} />
                      <Submit look="outlined">Simpan</Submit>
                    </form>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Tambah anggota" tone="secondary">
          <form action={addMember} className="grid gap-4 sm:grid-cols-2">
            <Field label="Nama" name="display_name" autoComplete="off" required />
            <Field label="Email" name="email" type="email" autoComplete="off" required />
            <Field
              label="Kata sandi awal"
              name="password"
              type="password"
              autoComplete="new-password"
              minLength={8}
              required
              hint="Minimal 8 karakter. Sampaikan langsung ke orangnya. Diabaikan kalau email ini sudah anggota properti lain."
            />
            {roleSelect("sales")}
            {departmentSelect("department_id", null)}
            <Submit className="self-end justify-self-start">Tambah anggota</Submit>
          </form>
        </Card>

        {owners.length > 0 && (
          <Card title="Pemilik organisasi">
            <ul className="grid gap-1 text-sm">
              {owners.map((o) => (
                <li key={o.id}><span className="font-bold">{o.display_name}</span> <span className="text-on-surface-variant">{o.email}</span></li>
              ))}
            </ul>
            <p className="mt-2 text-sm text-on-surface-variant">Pemilik punya akses ke semua properti.</p>
          </Card>
        )}
      </div>
    </>
  );
}
