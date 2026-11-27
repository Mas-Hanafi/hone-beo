import Link from "next/link";
import { ChevronRight, CircleCheck, Eye, PenLine } from "lucide-react";
import { Card } from "@/components/ui";
import { shortDate } from "@/lib/format";
import type { AppContext } from "@/lib/session";

type Task = { key: string; kind: "sign" | "ack"; href: string; beo: string; event: string; date: string; detail: string };

/**
 * Work waiting for the signed-in user at the current property: signature slots they may sign and
 * revisions their department must acknowledge, on the latest issued version of each BEO only.
 * Uses the same rules as approve_beo / acknowledge_beo, so every row here has a working button.
 */
async function loadTasks(ctx: AppContext, propertyId: string): Promise<Task[]> {
  const db = ctx.supabase;
  const { data: mine } = await db
    .from("members").select("role, department_id")
    .eq("user_id", ctx.userId).eq("property_id", propertyId).eq("active", true);
  if (!mine?.length) return [];
  const heads = mine.filter((m) => m.role === "dept_head").map((m) => m.department_id as string);

  const [{ data: sigs }, { data: acks }] = await Promise.all([
    db.from("beo_signatures").select("id, version_id, label, role, department_id")
      .eq("property_id", propertyId).is("signed_at", null).gt("position", 1),
    heads.length
      ? db.from("beo_acknowledgements").select("id, version_id, department_id")
          .eq("property_id", propertyId).is("acknowledged_at", null).in("department_id", heads)
      : Promise.resolve({ data: [] as { id: string; version_id: string; department_id: string }[] }),
  ]);
  const signable = (sigs ?? []).filter((s) =>
    mine.some((m) => m.role === s.role && (!s.department_id || m.department_id === s.department_id)));
  const versionIds = [...new Set([...signable, ...(acks ?? [])].map((r) => r.version_id as string))];
  if (versionIds.length === 0) return [];

  const { data: versions } = await db.from("beo_versions").select("id, beo_id, version_no, status").in("id", versionIds);
  const beoIds = [...new Set((versions ?? []).map((v) => v.beo_id as string))];
  const [{ data: issued }, { data: beos }, { data: depts }] = await Promise.all([
    db.from("beo_versions").select("beo_id, version_no").in("beo_id", beoIds).eq("status", "issued"),
    db.from("beos").select("id, number, title, events(name, start_date)").in("id", beoIds),
    db.from("departments").select("id, name").eq("property_id", propertyId),
  ]);

  const latest = new Map<string, number>();
  for (const v of issued ?? []) latest.set(v.beo_id, Math.max(latest.get(v.beo_id) ?? 0, v.version_no));
  const current = new Map(
    (versions ?? []).filter((v) => v.status === "issued" && v.version_no === latest.get(v.beo_id)).map((v) => [v.id, v]),
  );
  const beoById = new Map((beos ?? []).map((b) => [b.id, b]));
  const deptName = new Map((depts ?? []).map((d) => [d.id, d.name as string]));

  const task = (kind: Task["kind"], key: string, versionId: string, detail: string): Task | null => {
    const v = current.get(versionId);
    const b = v && beoById.get(v.beo_id);
    if (!v || !b) return null;
    const ev = (Array.isArray(b.events) ? b.events[0] : b.events) as { name: string; start_date: string } | null;
    return {
      key,
      kind,
      href: `/app/beo/${b.id}#${kind === "sign" ? "tanda-tangan" : "konfirmasi"}`,
      beo: `${b.number ?? "BEO"}${v.version_no > 1 ? ` · Rev. ${v.version_no}` : ""}`,
      event: [ev?.name, b.title].filter(Boolean).join(" · "),
      date: ev?.start_date ?? "",
      detail,
    };
  };
  return [
    ...signable.map((s) => task("sign", s.id, s.version_id, `Tanda tangan sebagai ${s.label}`)),
    ...(acks ?? []).map((a) => task("ack", a.id, a.version_id, `Konfirmasi revisi untuk ${deptName.get(a.department_id) ?? "departemen"}`)),
  ]
    .filter((t): t is Task => t !== null)
    .sort((a, b) => a.date.localeCompare(b.date));
}

export async function ActionInbox({ ctx, propertyId }: { ctx: AppContext; propertyId: string }) {
  const tasks = await loadTasks(ctx, propertyId);
  return (
    <Card title="Perlu tindakanmu" action={<span className="num text-sm font-bold text-on-surface-variant">{tasks.length}</span>}>
      {tasks.length === 0 ? (
        <p className="flex items-center gap-3 text-on-surface-variant">
          <CircleCheck className="size-5 shrink-0 text-primary" aria-hidden />
          Tidak ada BEO yang menunggu tanda tangan atau konfirmasimu.
        </p>
      ) : (
        <ul className="grid gap-1">
          {tasks.map((t) => {
            const Icon = t.kind === "sign" ? PenLine : Eye;
            return (
              <li key={t.key}>
                <Link href={t.href} className="press flex min-h-16 items-center gap-4 rounded-2xl px-3 py-2.5 hover:bg-surface-container">
                  <Icon className="size-6 shrink-0 text-primary" aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block font-bold">{t.detail}</span>
                    <span className="block text-sm text-on-surface-variant">
                      <span className="num">{t.beo}</span>
                      {t.event && ` · ${t.event}`}
                      {t.date && ` · ${shortDate(t.date)}`}
                    </span>
                  </span>
                  <ChevronRight className="size-5 shrink-0 text-on-surface-variant" aria-hidden />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
