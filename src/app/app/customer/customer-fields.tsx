import { Field, TextArea } from "@/components/ui";

export type CustomerValues = {
  company: string | null; contact_name: string; address: string | null;
  phone: string | null; email: string | null; notes: string | null;
};

/** The customer fields shared by the add and edit forms. They feed section A of the BEO. */
export function CustomerFields({ value, disabled = false }: { value?: CustomerValues; disabled?: boolean }) {
  return (
    // Container query: two columns only when the card itself is wide enough, not the screen.
    <div className="@container">
      <div className="grid gap-4 @lg:grid-cols-2">
      <Field label="Nama PIC (Guest Contact)" name="contact_name" defaultValue={value?.contact_name} required disabled={disabled} />
      <Field label="Perusahaan (Event Company)" name="company" defaultValue={value?.company ?? ""} disabled={disabled} />
      <Field label="Telepon" name="phone" type="tel" defaultValue={value?.phone ?? ""} disabled={disabled} />
      <Field label="Email" name="email" type="email" defaultValue={value?.email ?? ""} disabled={disabled} />
      <Field label="Alamat" name="address" defaultValue={value?.address ?? ""} className="@lg:col-span-2" disabled={disabled} />
      <TextArea label="Catatan" name="notes" defaultValue={value?.notes ?? ""} className="@lg:col-span-2" disabled={disabled} />
      </div>
    </div>
  );
}
