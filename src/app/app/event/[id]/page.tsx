import { notFound } from "next/navigation";
import { FileText } from "lucide-react";
import { ButtonLink, Card, EmptyState, Field, IconTile, ListRow, Notice, PageHeader, StatusChip, flash } from "@/components/ui";
import { Submit } from "@/components/submit-button";
import { eventDates } from "@/lib/format";
import { EVENT_STATUS } from "@/lib/labels";
import { getContext, requireProperty } from "@/lib/session";
import { createBeo, updateEvent } from "../actions";
import { EventFields, type EventValues } from "../event-fields";

export const metadata = { title: "Event" };

type Beo = { id: string; title: string | null; number: string | null; created_at: string; beo_versions: { version_no: number; status: "draft" | "issued" }[] };

export default async function EventPage({ params, searchParams }: PageProps<"/app/event/[id]">) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const ctx = await getContext();
  const property = requireProperty(ctx);
  const { error, ok } = await flash(searchParams);

  const [{ data: ev }, { data: beoRows }, { data: customers }] = await Promise.all([
    ctx.supabase.from("events").select("customer_id, name, start_date, end_date, status").eq("id", id).eq("property_id", property.id).maybeSingle(),
    ctx.supabase.from("beos").select("id, title, number, created_at, beo_versions (version_no, status)").eq("event_id", id).order("created_at"),
    ctx.supabase.from("customers").select("id, company, contact_name").eq("property_id", property.id).order("company").order("contact_name"),
  ]);
  if (!ev) notFound();
  const e = ev as EventValues;
  const beos = (beoRows ?? []) as Beo[];

  return (
    <>
      <PageHeader title={e.name} description={eventDates(e.start_date, e.end_date)}>
        <ButtonLink href="/app/event" look="outlined">Semua event</ButtonLink>
      </PageHeader>
      <Notice error={error} ok={ok} />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Card title="BEO" action={<StatusChip tone={EVENT_STATUS[e.status].tone}>{EVENT_STATUS[e.status].label}</StatusChip>}>
          {beos.length === 0 ? (
            <EmptyState icon={<FileText className="size-6" />} title="Belum ada BEO">
              Satu BEO = satu halaman yang dibagikan ke semua departemen.
            </EmptyState>
          ) : (
            <ul className="grid gap-1">
              {beos.map((b) => {
                const latest = [...b.beo_versions].sort((x, y) => y.version_no - x.version_no)[0];
                return (
                  <li key={b.id}>
                    <ListRow
                      href={`/app/beo/${b.id}`}
                      leading={<IconTile icon={<FileText className="size-5" />} tone="tertiary" />}
                      title={b.title ?? e.name}
                      supporting={b.number ? `${b.number} · Rev. ${latest?.version_no ?? 1}` : "Nomor diberikan saat diterbitkan"}
                      trailing={<StatusChip tone={latest?.status === "issued" ? "primary" : "secondary"}>{latest?.status === "issued" ? "Terbit" : "Draft"}</StatusChip>}
                    />
                  </li>
                );
              })}
            </ul>
          )}
          {ctx.canEdit && (
            <form action={createBeo} className="mt-5 grid items-end gap-3 sm:grid-cols-[1fr_auto]">
              <input type="hidden" name="event_id" value={id} />
              <Field label="Judul BEO (opsional)" name="title" placeholder={beos.length ? "mis. Gala dinner" : e.name} />
              <Submit>Buat BEO</Submit>
            </form>
          )}
        </Card>

        <Card title="Detail event" tone="secondary">
          <form action={updateEvent} className="grid gap-4">
            <input type="hidden" name="id" value={id} />
            <EventFields customers={customers ?? []} value={e} disabled={!ctx.canEdit} />
            {ctx.canEdit && <Submit className="justify-self-start" look="outlined">Simpan event</Submit>}
          </form>
        </Card>
      </div>
    </>
  );
}
