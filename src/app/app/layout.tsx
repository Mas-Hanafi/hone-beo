import { LogOut } from "lucide-react";
import { signOut } from "@/app/auth/actions";
import { AppNav } from "@/components/app-nav";
import { ROLE_LABEL, getContext, mainRole } from "@/lib/session";
import { switchProperty } from "./actions";

export default async function AppLayout({ children }: LayoutProps<"/app">) {
  const ctx = await getContext();
  const role = mainRole(ctx.roles);
  const initials = ctx.displayName.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();

  return (
    <div className="flex flex-1">
      <AppNav showAdmin={ctx.isAdmin} />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-3 px-4 pt-4 sm:px-8 sm:pt-6">
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-bold tracking-wide text-on-surface-variant uppercase">{ctx.organizationName}</p>
            {ctx.properties.length > 1 ? (
              <form action={switchProperty} className="flex items-center gap-2">
                <label className="sr-only" htmlFor="property-switch">Properti</label>
                <select
                  id="property-switch"
                  name="property_id"
                  defaultValue={ctx.property?.id}
                  className="min-h-10 max-w-full truncate rounded-xl bg-transparent font-display text-lg font-extrabold focus:outline-none"
                >
                  {ctx.properties.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
                <button type="submit" className="press rounded-full px-3 py-1 text-sm font-bold text-primary hover:bg-primary/8">Ganti</button>
              </form>
            ) : (
              <p className="truncate font-display text-lg font-extrabold">{ctx.property?.name ?? "Belum ada properti"}</p>
            )}
          </div>
          <span className="hidden text-sm text-on-surface-variant sm:block">
            {ctx.displayName}{role ? ` · ${ROLE_LABEL[role]}` : ""}
          </span>
          <span
            aria-hidden
            className="grid size-10 place-items-center rounded-full bg-tertiary-container text-sm font-extrabold text-on-tertiary-container"
          >
            {initials}
          </span>
          <form action={signOut}>
            <button
              type="submit"
              className="press grid size-12 place-items-center rounded-full text-on-surface-variant hover:bg-surface-container"
              aria-label="Keluar"
              title="Keluar"
            >
              <LogOut className="size-5" aria-hidden />
            </button>
          </form>
        </header>
        <main id="konten" className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-32 sm:px-8 md:pb-12">
          {children}
        </main>
      </div>
    </div>
  );
}
