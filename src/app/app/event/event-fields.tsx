import { Field, SelectField } from "@/components/ui";
import { EVENT_STATUS, EVENT_STATUSES, type EventStatus } from "@/lib/labels";

export type EventValues = { customer_id: string; name: string; start_date: string; end_date: string; status: EventStatus };
type Customer = { id: string; company: string | null; contact_name: string };

/** Event fields shared by the add and edit forms. */
export function EventFields({ customers, value, disabled = false }: { customers: Customer[]; value?: EventValues; disabled?: boolean }) {
  return (
    <div className="@container">
      <div className="grid gap-4 @lg:grid-cols-2">
        <Field label="Nama event" name="name" defaultValue={value?.name} placeholder="Rapat tahunan" required disabled={disabled} className="@lg:col-span-2" />
        <SelectField label="Customer" name="customer_id" defaultValue={value?.customer_id ?? ""} required disabled={disabled}>
          <option value="" disabled>Pilih customer</option>
          {customers.map((c) => (
            <option key={c.id} value={c.id}>{c.company ? `${c.company} · ${c.contact_name}` : c.contact_name}</option>
          ))}
        </SelectField>
        <SelectField label="Status" name="status" defaultValue={value?.status ?? "tentative"} disabled={disabled}>
          {EVENT_STATUSES.map((s) => (
            <option key={s} value={s}>{EVENT_STATUS[s].label}</option>
          ))}
        </SelectField>
        <Field label="Mulai" name="start_date" type="date" defaultValue={value?.start_date} required disabled={disabled} />
        <Field label="Selesai" name="end_date" type="date" defaultValue={value?.end_date} required disabled={disabled} />
      </div>
    </div>
  );
}
