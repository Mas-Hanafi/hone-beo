"use client";

import { useEffect, useState } from "react";
import { Printer, TriangleAlert } from "lucide-react";

/** Screen-only bar: print button and a warning when the content no longer fits one A4 page. */
export function PrintTools() {
  const [overflow, setOverflow] = useState(false);

  useEffect(() => {
    // The sheet is a fixed A4 box; anything clipped inside it would be lost on paper. Compare positions,
    // not sheet.scrollHeight: the rotated DRAFT watermark overhangs the box on purpose.
    const check = () => {
      const sheet = document.querySelector<HTMLElement>(".sheet");
      const jobs = document.querySelector<HTMLElement>(".jobs");
      const footer = document.querySelector<HTMLElement>(".sheet footer");
      if (!sheet || !jobs || !footer) return;
      const pageBottom = sheet.getBoundingClientRect().bottom;
      setOverflow(footer.getBoundingClientRect().bottom > pageBottom + 1 || jobs.scrollHeight > jobs.clientHeight + 1);
    };
    check();
    document.fonts?.ready.then(check);
  }, []);

  return (
    <div className="print-tools">
      {overflow ? (
        <p role="alert" className="warn">
          <TriangleAlert aria-hidden size={18} /> Isi melebihi satu halaman dan terpotong. Pindahkan detail panjang ke lampiran.
        </p>
      ) : (
        <p className="okay">Muat dalam satu halaman A4.</p>
      )}
      <button type="button" onClick={() => window.print()}>
        <Printer aria-hidden size={18} /> Cetak / simpan PDF
      </button>
    </div>
  );
}
