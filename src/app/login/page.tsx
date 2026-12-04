import Link from "next/link";
import { signIn } from "@/app/auth/actions";
import { AuthShell } from "@/components/auth-shell";
import { Submit } from "@/components/submit-button";
import { Field, Notice, flash } from "@/components/ui";
import { supabaseEnv } from "@/lib/supabase/env";

export const metadata = { title: "Masuk" };

const DEMO_USERS = [
  { label: "Owner", email: "demo@hone-beo.test", role: "Pemilik & setup properti" },
  { label: "Sales", email: "demo-sales@hone-beo.test", role: "Buat & terbitkan BEO" },
  { label: "F&B Head", email: "demo-fnb@hone-beo.test", role: "Dept Head (tanpa akses nominal)" },
  { label: "GM", email: "demo-gm@hone-beo.test", role: "Tanda tangan & persetujuan" },
];

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { error, ok } = await flash(searchParams);
  const showDemo = process.env.NEXT_PUBLIC_DEMO_LOGIN === "true";

  return (
    <AuthShell title="Masuk" description="Pakai email dan kata sandi akunmu. Anggota tim mendapat akun dari pemilik atau admin properti.">
      {!supabaseEnv() && (
        <p className="mb-5 rounded-2xl bg-secondary-container px-4 py-3 text-sm text-on-secondary-container">
          Supabase belum dikonfigurasi. Salin <code>.env.example</code> ke <code>.env.local</code>, isi URL dan anon key, lalu
          jalankan ulang <code>npm run dev</code>.
        </p>
      )}
      <Notice error={error} ok={ok} />
      {showDemo && (
        <div className="mb-5 rounded-2xl border border-outline-variant bg-surface-container-low p-4">
          <p className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">
            Masuk cepat (Akun Demo · sandi: <code className="font-mono">demo-beo-2026</code>)
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {DEMO_USERS.map((u) => (
              <form key={u.email} action={signIn}>
                <input type="hidden" name="email" value={u.email} />
                <input type="hidden" name="password" value="demo-beo-2026" />
                <button
                  type="submit"
                  className="w-full rounded-xl border border-outline-variant bg-surface px-3 py-2 text-left transition hover:border-primary hover:bg-primary/5"
                >
                  <div className="text-sm font-bold text-on-surface">{u.label}</div>
                  <div className="truncate text-xs text-on-surface-variant">{u.role}</div>
                </button>
              </form>
            ))}
          </div>
        </div>
      )}
      <form action={signIn} className="grid gap-4">
        <Field label="Email" name="email" type="email" autoComplete="email" required />
        <Field label="Kata sandi" name="password" type="password" autoComplete="current-password" minLength={8} required />
        <Submit className="mt-2 w-full">Masuk</Submit>
      </form>
      <p className="mt-6 text-sm text-on-surface-variant">
        Properti belum terdaftar?{" "}
        <Link href="/signup" className="font-bold text-primary underline">Daftarkan properti</Link>
      </p>
    </AuthShell>
  );
}
