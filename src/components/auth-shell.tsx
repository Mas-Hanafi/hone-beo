import type { ReactNode } from "react";
import { Building2, ClipboardList, FileSignature } from "lucide-react";
import { BrandLockup } from "@/components/brand";

// What the product does in Phase 1 (docs/PRD.md); the BEO builder itself arrives in M2.
const FACTS = [
  { icon: ClipboardList, text: "Satu data event untuk semua departemen" },
  { icon: FileSignature, text: "BEO satu halaman A4, siap tanda tangan" },
  { icon: Building2, text: "Banyak properti, akses per departemen" },
];

export function AuthShell({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <main className="grid flex-1 grid-rows-[auto_1fr] lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:grid-rows-none">
      <section className="flex flex-col justify-between gap-8 bg-primary-container px-6 py-6 text-on-primary-container sm:px-10 lg:min-h-dvh lg:py-12">
        <div>
          <p><BrandLockup /></p>
          <p className="mt-1 text-sm opacity-85 lg:hidden">Satu event. Semua departemen. Satu pusat kendali.</p>
        </div>
        <div className="hidden lg:block">
          <p className="max-w-md font-display text-5xl leading-[1.05] font-extrabold tracking-tight">
            Satu event. Semua departemen. Satu pusat kendali.
          </p>
          <ul className="mt-10 grid gap-3">
            {FACTS.map(({ icon: Icon, text }, i) => (
              <li key={text} className="flex items-center gap-3 text-lg font-semibold">
                <span
                  aria-hidden
                  className={`grid size-11 place-items-center rounded-2xl ${
                    ["bg-surface-lowest", "bg-secondary-container text-on-secondary-container", "bg-tertiary-container text-on-tertiary-container"][i]
                  }`}
                >
                  <Icon className="size-5" />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>
        <p className="hidden text-sm opacity-80 lg:block">Open source, lisensi MIT. Data milik propertimu sendiri.</p>
      </section>

      <section className="flex items-start justify-center px-4 py-8 sm:px-8 lg:items-center">
        <div className="w-full max-w-md">
          <h1 className="text-3xl font-extrabold tracking-tight">{title}</h1>
          {description && <p className="mt-2 text-on-surface-variant">{description}</p>}
          <div className="mt-7">{children}</div>
        </div>
      </section>
    </main>
  );
}
