import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth-shell";
import { Submit } from "@/components/submit-button";
import { Field, Notice, flash } from "@/components/ui";
import { requireUser } from "@/lib/session";
import { createOrganization } from "./actions";

export const metadata = { title: "Buat organisasi" };

export default async function OnboardingPage({ searchParams }: PageProps<"/onboarding">) {
  const { supabase, userId, metaName } = await requireUser();
  const { count } = await supabase
    .from("members")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("active", true);
  if (count) redirect("/app");

  const { error } = await flash(searchParams);
  return (
    <AuthShell title="Daftarkan propertimu" description="Satu menit saja. Logo, alamat, departemen, dan penanda tangan bisa diatur sesudahnya.">
      <Notice error={error} />
      <form action={createOrganization} className="grid gap-4">
        <Field label="Nama kamu" name="display_name" defaultValue={metaName} autoComplete="name" required />
        <Field label="Nama organisasi" name="organization_name" placeholder="Grup Wisata Nusantara" hint="Perusahaan atau grup yang menaungi properti." required />
        <div className="grid grid-cols-[1fr_7.5rem] gap-3">
          <Field label="Properti pertama" name="property_name" placeholder="Taman Karang Resort" required />
          <Field label="Kode" name="property_code" placeholder="TKR" maxLength={8} autoCapitalize="characters" required />
        </div>
        <p className="-mt-1 rounded-2xl bg-surface-container px-4 py-3 text-sm text-on-surface-variant">
          Kode properti jadi awalan nomor BEO, mis. <span className="num font-bold text-on-surface">TKR-2026-0001</span>.
        </p>
        <Submit className="mt-2 w-full">Buat organisasi</Submit>
      </form>
    </AuthShell>
  );
}
