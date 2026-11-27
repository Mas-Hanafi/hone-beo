import Link from "next/link";
import { CalendarDays } from "lucide-react";
import { ButtonLink, Card, EmptyState, IconTile, ListRow, Notice, PageHeader, StatusChip, flash } from "@/components/ui";
import { Submit } from "@/components/submit-button";
import { eventDates } from "@/lib/format";
import { EVENT_STATUS, type EventStatus } from "@/lib/labels";
import { getContext, requireProperty } from "@/lib/session";
import { addEvent } from "./actions";
import { EventFields } from "./event-fields";

export const metadata = { title: "Event" };

type Row = {
  id: string; name: string; start_date: string; end_date: string; status: EventStatus;
  customers: { company: string | null; contact_name: string } | null;
};

export default async function EventsPage({ searchParams }: PageProps<"/app/event">) {
  const ctx = await getContext();
  const property = requireProperty(ctx);
  const { error, ok } = await flash(searchParams);
  const sp = await searchParams;
  const showPast = sp.lalu === "1";
  const today = new Date().toISOString().slice(0, 10);

  let query = ctx.supabase
    .from("events")
    .select("id, name, start_date, end_date, status, customers (company, contact_name)")
    .eq("property_id", property.id)
    .limit(100);
  query = showPast
    ? query.lt("end_date", today).order("start_date", { ascending: false })
    : query.gte("end_date", today).order("start_date");
  const [{ data }, { data: customerRows }] = await Promise.all([
    query,
    ctx.supabase.from("customers").select("id, company, contact_name").eq("property_id", property.id).order("company").order("contact_name"),
  ]);
  const rows = (data ?? []) as unknown as Row[];
  const customers = customerRows ?? [];

  return (
    <>
      <PageHeader title="Event" description="Satu event bisa punya beberapa BEO, mis. gala dinner dan day trip.">
        <ButtonLink href={showPast ? "/app/event" : "/app/event?lalu=1"} look="outlined">
          {showPast ? "Event mendatang" : "Event lalu"}
        </ButtonLink>
      </PageHeader>
      <Notice error={error} ok={ok} />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Card title={showPast ? "Event lalu" : "Event mendatang"}>
          {rows.length === 0 ? (
            <EmptyState icon={<CalendarDays className="size-6" />} title={showPast ? "Belum ada event lalu" : "Belum ada event mendatang"}>
              {ctx.canEdit && !showPast ? "Buat event di formulir sebelah." : null}
            </EmptyState>
          ) : (
            <ul className="grid gap-1">
              {rows.map((e) => (
                <li key={e.id}>
                  <ListRow
                    href={`/app/event/${e.id}`}
                    leading={<IconTile icon={<CalendarDays className="size-5" />} tone="primary" />}
                    title={e.name}
                    supporting={[eventDates(e.start_date, e.end_date), e.customers?.company ?? e.customers?.contact_name].filter(Boolean).join(" · ")}
                    trailing={<StatusChip tone={EVENT_STATUS[e.status].tone}>{EVENT_STATUS[e.status].label}</StatusChip>}
                  />
                </li>
              ))}
            </ul>
          )}
        </Card>

        {ctx.canEdit && (
          <Card title="Event baru" tone="secondary">
            {customers.length === 0 ? (
              <p className="text-sm">
                Belum ada customer. <Link href="/app/customer" className="font-bold underline">Tambahkan customer</Link> dulu.
              </p>
            ) : (
              <form action={addEvent} className="grid gap-4">
                <EventFields customers={customers} />
                <Submit className="justify-self-start">Simpan event</Submit>
              </form>
            )}
          </Card>
        )}
      </div>
    </>
  );
}
