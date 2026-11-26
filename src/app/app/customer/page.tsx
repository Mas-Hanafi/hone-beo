import { ContactRound, Search } from "lucide-react";
import { Card, EmptyState, IconTile, ListRow, Notice, PageHeader, flash } from "@/components/ui";
import { Submit } from "@/components/submit-button";
import { getContext, requireProperty } from "@/lib/session";
import { addCustomer } from "./actions";
import { CustomerFields } from "./customer-fields";

export const metadata = { title: "Customer" };

type Row = { id: string; company: string | null; contact_name: string; phone: string | null };

export default async function CustomersPage({ searchParams }: PageProps<"/app/customer">) {
  const ctx = await getContext();
  const property = requireProperty(ctx);
  const { error, ok } = await flash(searchParams);
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 80) : "";

  let query = ctx.supabase
    .from("customers")
    .select("id, company, contact_name, phone")
    .eq("property_id", property.id)
    .order("company", { nullsFirst: false })
    .order("contact_name")
    .limit(100);
  if (q) {
    // Escape the characters PostgREST's or() filter treats as syntax, then search both names.
    const term = q.replace(/[%_,()\\]/g, " ");
    query = query.or(`company.ilike.%${term}%,contact_name.ilike.%${term}%`);
  }
  const { data } = await query;
  const rows = (data ?? []) as Row[];

  return (
    <>
      <PageHeader title="Customer" description="Perusahaan dan PIC pemesan event. Datanya mengisi bagian Guest Contact dan Event Company di BEO." />
      <Notice error={error} ok={ok} />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Card>
          <form className="mb-4 flex gap-2" role="search">
            <label className="relative block flex-1">
              <span className="sr-only">Cari customer</span>
              <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-on-surface-variant" aria-hidden />
              <input
                name="q"
                defaultValue={q}
                placeholder="Cari perusahaan atau PIC"
                className="min-h-12 w-full rounded-full border border-outline bg-surface-lowest pr-4 pl-12 focus:border-primary focus:ring-2 focus:ring-primary/30 focus:outline-none"
              />
            </label>
          </form>
          {rows.length === 0 ? (
            <EmptyState icon={<ContactRound className="size-6" />} title={q ? "Tidak ada yang cocok" : "Belum ada customer"}>
              {q ? "Coba kata lain." : "Tambahkan customer pertama di formulir sebelah."}
            </EmptyState>
          ) : (
            <ul className="grid gap-1">
              {rows.map((c) => (
                <li key={c.id}>
                  <ListRow
                    href={`/app/customer/${c.id}`}
                    leading={<IconTile icon={<ContactRound className="size-5" />} tone="secondary" />}
                    title={c.company ?? c.contact_name}
                    supporting={[c.company ? c.contact_name : null, c.phone].filter(Boolean).join(" · ")}
                  />
                </li>
              ))}
            </ul>
          )}
        </Card>

        {ctx.canEdit && (
          <Card title="Customer baru" tone="secondary" id="tambah">
            <form action={addCustomer} className="grid gap-4">
              <CustomerFields />
              <Submit className="justify-self-start">Simpan customer</Submit>
            </form>
          </Card>
        )}
      </div>
    </>
  );
}
