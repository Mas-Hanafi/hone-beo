const IDR = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 });

export function rupiah(value: number | string | null | undefined): string {
  if (value === null || value === undefined) return "—";
  const n = Number(value);
  return `${n < 0 ? "−" : ""}Rp${IDR.format(Math.abs(n))}`;
}

const DAY = new Intl.DateTimeFormat("id-ID", { weekday: "long", timeZone: "UTC" });
const DATE = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const SHORT = new Intl.DateTimeFormat("id-ID", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" });

const asDate = (iso: string) => new Date(`${iso}T00:00:00Z`);

/** "Sabtu, 28 November 2026" or "Rabu – Jumat, 9 – 11 Desember 2026" for a date range (ISO dates). */
export function eventDates(start: string | null, end: string | null): string {
  if (!start) return "";
  const a = asDate(start);
  if (!end || end === start) return `${DAY.format(a)}, ${DATE.format(a)}`;
  const b = asDate(end);
  const sameMonth = a.getUTCFullYear() === b.getUTCFullYear() && a.getUTCMonth() === b.getUTCMonth();
  const from = sameMonth ? String(a.getUTCDate()) : DATE.format(a); // "9 – 11 Desember 2026"
  return `${DAY.format(a)} – ${DAY.format(b)}, ${from} – ${DATE.format(b)}`;
}

/** DD/MM/YYYY as printed on the BEO. */
export function shortDate(iso: string | null): string {
  return iso ? SHORT.format(asDate(iso)) : "";
}

/** "1.350.000" without the currency, for money columns that carry "Rp" separately. */
export function plainAmount(value: number | string | null | undefined): string {
  return value === null || value === undefined ? "" : IDR.format(Number(value));
}
