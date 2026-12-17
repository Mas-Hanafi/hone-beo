import { BrandLockup } from "@/components/brand";
import { ButtonLink } from "@/components/ui";

export default function Home() {
  return (
    <main className="grid flex-1 place-items-center bg-primary-container px-4 py-14 text-on-primary-container">
      <div className="w-full max-w-4xl">
        <div className="max-w-2xl">
          <p><BrandLockup /></p>
          <h1 className="mt-6 text-5xl leading-[1.05] font-extrabold tracking-tight sm:text-6xl">
            Satu event. Semua departemen. Satu pusat kendali.
          </h1>
          <p className="mt-5 max-w-lg text-lg opacity-90">
            Banquet Event Order untuk hotel, resort, dan venue. Open source, gratis dipakai sendiri, dan data tetap milik propertimu.
          </p>
          <div className="mt-9 flex flex-wrap gap-3">
            <ButtonLink href="/signup">Daftarkan properti</ButtonLink>
            <ButtonLink href="/login" look="outlined">Masuk</ButtonLink>
          </div>
        </div>
        <div className="mt-12 grid gap-4 sm:grid-cols-2">
          <figure className="overflow-hidden rounded-2xl border border-white/15 bg-black/20 shadow-lg">
            <img src="/preview-dashboard.png" alt="Pratinjau Dashboard H'ONE BEO" className="w-full object-cover" />
          </figure>
          <figure className="overflow-hidden rounded-2xl border border-white/15 bg-black/20 shadow-lg">
            <img src="/preview-builder.png" alt="Pratinjau BEO Builder" className="w-full object-cover" />
          </figure>
        </div>
      </div>
    </main>
  );
}
