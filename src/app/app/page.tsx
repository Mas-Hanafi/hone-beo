import Link from "next/link";
import { Building2, ChevronRight, CircleCheck, CircleDashed, ContactRound, Image as ImageIcon, Layers, PenLine, UsersRound } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Card, Notice, PageHeader, flash } from "@/components/ui";
import { getContext } from "@/lib/session";
import { ActionInbox } from "./action-inbox";

export const metadata = { title: "Beranda" };

type Step = { done: boolean; title: string; detail: string; href: string; icon: LucideIcon; adminOnly?: boolean };

export default async function Dashboard({ searchParams }: PageProps<"/app">) {
  const ctx = await getContext();
  const { error, ok } = await flash(searchParams);
  const p = ctx.property;

  if (!p) {
    return (
      <>
        <PageHeader title="Belum ada properti" description="Kamu belum punya akses ke properti mana pun. Minta pemilik atau admin properti menambahkanmu." />
        <Notice error={error} ok={ok} />
      </>
    );
  }

  const count = (table: string) =>
    ctx.supabase.from(table).select("id", { count: "exact", head: true }).eq("property_id", p.id);
  const [{ data: prop }, depts, slots, members, customers] = await Promise.all([
    ctx.supabase.from("properties").select("address, phone, email, logo_path").eq("id", p.id).single(),
    count("departments").eq("active", true),
    count("signature_slots"),
    count("members").eq("active", true),
    count("customers"),
  ]);

  const steps: Step[] = [
    {
      done: Boolean(prop?.address && prop?.phone && prop?.email),
      title: "Alamat dan kontak properti",
      detail: "Dicetak di footer setiap BEO.",
      href: "/app/properti#info",
      icon: Building2,
      adminOnly: true,
    },
    { done: Boolean(prop?.logo_path), title: "Logo properti", detail: "Di tengah kepala BEO.", href: "/app/properti#logo", icon: ImageIcon, adminOnly: true },
    {
      done: (depts.count ?? 0) > 0,
      title: "Departemen",
      detail: `${depts.count ?? 0} aktif. Jadi baris Department Jobs di BEO.`,
      href: "/app/properti#departemen",
      icon: Layers,
      adminOnly: true,
    },
    {
      done: (slots.count ?? 0) > 0,
      title: "Penanda tangan",
      detail: `${slots.count ?? 0} slot di baris tanda tangan.`,
      href: "/app/properti#penanda-tangan",
      icon: PenLine,
      adminOnly: true,
    },
    {
      done: (members.count ?? 0) > 0, // owners are organisation-wide and not counted here
      title: "Anggota tim",
      detail: `${members.count ?? 0} anggota di properti ini.`,
      href: "/app/anggota",
      icon: UsersRound,
      adminOnly: true,
    },
    { done: (customers.count ?? 0) > 0, title: "Customer pertama", detail: `${customers.count ?? 0} customer tersimpan.`, href: "/app/customer", icon: ContactRound },
  ];
  const visible = steps.filter((s) => ctx.isAdmin || !s.adminOnly);
  const finished = visible.filter((s) => s.done).length;

  return (
    <>
      <PageHeader title={p.name} description={`Kode ${p.code}. Nomor BEO berikutnya memakai awalan ini.`} size="lg" />
      <Notice error={error} ok={ok} />
      <div className="grid gap-6">
        <ActionInbox ctx={ctx} propertyId={p.id} />
        <Card title="Persiapan properti" action={<span className="num text-sm font-bold text-on-surface-variant">{finished}/{visible.length}</span>}>
          <div className="mb-5 h-2 overflow-hidden rounded-full bg-surface-high">
            <div className="grow-in h-full rounded-full bg-primary" style={{ width: `${(finished / visible.length) * 100}%` }} />
          </div>
          <ul className="grid gap-1">
            {visible.map((s) => (
              <li key={s.title}>
                <Link href={s.href} className="press flex min-h-16 items-center gap-4 rounded-2xl px-3 py-2.5 hover:bg-surface-container">
                  {s.done ? (
                    <CircleCheck className="size-6 shrink-0 text-primary" aria-label="Selesai" />
                  ) : (
                    <CircleDashed className="size-6 shrink-0 text-on-surface-variant" aria-label="Belum" />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block font-bold">{s.title}</span>
                    <span className="block text-sm text-on-surface-variant">{s.detail}</span>
                  </span>
                  <s.icon className="size-5 shrink-0 text-on-surface-variant" aria-hidden />
                  <ChevronRight className="size-5 shrink-0 text-on-surface-variant" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}
