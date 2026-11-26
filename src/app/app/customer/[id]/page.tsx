import { notFound } from "next/navigation";
import { ButtonLink, Card, Notice, PageHeader, flash } from "@/components/ui";
import { Submit } from "@/components/submit-button";
import { getContext, requireProperty } from "@/lib/session";
import { updateCustomer } from "../actions";
import { CustomerFields, type CustomerValues } from "../customer-fields";

export const metadata = { title: "Customer" };

export default async function CustomerPage({ params, searchParams }: PageProps<"/app/customer/[id]">) {
  const { id } = await params;
  const ctx = await getContext();
  const property = requireProperty(ctx);
  const { error, ok } = await flash(searchParams);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const { data } = await ctx.supabase
    .from("customers")
    .select("company, contact_name, address, phone, email, notes")
    .eq("id", id)
    .eq("property_id", property.id)
    .maybeSingle();
  if (!data) notFound();
  const c = data as CustomerValues;

  return (
    <>
      <PageHeader title={c.company ?? c.contact_name} description={c.company ? `PIC: ${c.contact_name}` : undefined}>
        <ButtonLink href="/app/customer" look="outlined">Semua customer</ButtonLink>
      </PageHeader>
      <Notice error={error} ok={ok} />
      <Card>
        <form action={updateCustomer} className="grid gap-4">
          <input type="hidden" name="id" value={id} />
          <CustomerFields value={c} disabled={!ctx.canEdit} />
          {ctx.canEdit && <Submit className="justify-self-start">Simpan perubahan</Submit>}
        </form>
      </Card>
      <p className="mt-6 text-sm text-on-surface-variant">Event untuk customer ini muncul di sini setelah modul event hadir (M2).</p>
    </>
  );
}
