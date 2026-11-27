import "server-only";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { MessageKey } from "./messages";

/** Adds ?name=value before any #fragment, so "/x#fa" becomes "/x?ok=saved#fa". */
const withParam = (target: string, name: string, value: string) => {
  const [path, hash] = target.split("#");
  return `${path}${path.includes("?") ? "&" : "?"}${name}=${value}${hash ? `#${hash}` : ""}`;
};

export function fail(path: string, key: MessageKey): never {
  redirect(withParam(path, "error", key));
}

export function done(path: string, key: MessageKey): never {
  redirect(withParam(path, "ok", key));
}

/** Parses FormData with a zod schema whose messages are MessageKeys; redirects back on failure. */
export function parse<S extends z.ZodType>(schema: S, formData: FormData, back: string): z.infer<S> {
  const raw: Record<string, string | string[]> = {};
  for (const [k, v] of formData.entries()) {
    if (typeof v !== "string") continue;
    const prev = raw[k];
    raw[k] = prev === undefined ? v : [prev, v].flat();
  }
  const result = schema.safeParse(raw);
  if (!result.success) fail(back, (result.error.issues[0]?.message as MessageKey) ?? "invalid");
  return result.data;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Page to return to on a validation error: `${base}/${id}` when the form carries a valid id, else `base`. */
export function backTo(formData: FormData, field: string, base: string): string {
  const value = formData.get(field);
  return typeof value === "string" && UUID.test(value) ? `${base}/${value}` : base;
}

// The BEO RPCs raise readable exceptions; map the known ones to flash messages.
const RPC_MESSAGES: [string, MessageKey][] = [
  ["required before issue", "issueMissing"],
  ["signature slot 1", "slotMissing"],
  ["only sales or a coordinator", "notIssuer"],
  ["already issued", "issued"],
  ["superseded", "superseded"],
  ["already signed", "alreadySigned"],
  ["not allowed to sign", "notSigner"],
  ["only the department head", "notHead"],
  ["nothing to acknowledge", "nothingToAck"],
  ["a draft already exists", "draftExists"],
];

/** Flash message for a failed RPC: the exception text when we know it, else the generic SQL mapping. */
export function rpcError(error: { code?: string; message?: string }): MessageKey {
  return RPC_MESSAGES.find(([needle]) => error.message?.includes(needle))?.[1] ?? dbError(error);
}

export function dbError(error: { code?: string }): MessageKey {
  switch (error.code) {
    case "23505": return "duplicate";
    case "42501": return "forbidden";
    case "23503": return "missing";
    case "23514":
    case "22P02": return "invalid";
    default: return "generic";
  }
}

// ── field schemas (messages are MessageKeys) ──
export const text = (key: MessageKey = "name") => z.string().trim().min(1, key);
export const optionalText = z.string().trim().optional().transform((v) => v || null);
export const id = z.uuid("invalid");
export const optionalId = z.union([z.literal(""), z.uuid("invalid")]).optional().transform((v) => v || null);
export const checkbox = z.string().optional().transform((v) => v === "on");
export const rupiah = z
  .string()
  .trim()
  .regex(/^\d[\d.]*$/, "price")
  .transform((s) => Number(s.replace(/\./g, "")));
export const optionalRupiah = z
  .string()
  .trim()
  .optional()
  .refine((s) => !s || /^\d[\d.]*$/.test(s), "price")
  .transform((s) => (s ? Number(s.replace(/\./g, "")) : null));
/** Quantity like "45" or "2,5" (Indonesian decimal comma). */
export const quantity = z
  .string()
  .trim()
  .regex(/^\d+([.,]\d{1,2})?$/, "qty")
  .transform((s) => Number(s.replace(",", ".")))
  .refine((n) => n > 0, "qty");
/** ISO date from <input type="date">. */
export const date = z.iso.date("date");
export const optionalDate = z.union([z.literal(""), z.iso.date("date")]).optional().transform((v) => v || null);
export const ids = z
  .union([z.uuid("invalid"), z.array(z.uuid("invalid"))])
  .optional()
  .transform((v) => (v ? [v].flat() : []));
