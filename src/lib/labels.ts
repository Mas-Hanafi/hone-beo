import type { Tone } from "@/components/ui";

export const EVENT_STATUSES = ["tentative", "confirmed", "cancelled", "completed"] as const;
export type EventStatus = (typeof EVENT_STATUSES)[number];

export const EVENT_STATUS: Record<EventStatus, { label: string; tone: Tone }> = {
  tentative: { label: "Tentatif", tone: "secondary" },
  confirmed: { label: "Konfirmasi", tone: "primary" },
  cancelled: { label: "Batal", tone: "error" },
  completed: { label: "Selesai", tone: "surface" },
};
