"use client";

import { useEffect, useState } from "react";

export type PrintableAttachment = { id: string; name: string; mime: string; url: string };
type Page = { key: string; src: string };

// The worker is copied from node_modules/pdfjs-dist/build into public/ (same pinned version).
const WORKER = "/pdf.worker.min.mjs";

/** Renders every page of a PDF to an image, client-side, so the browser prints it after the Main BEO. */
async function pdfPages(url: string, id: string): Promise<Page[]> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = WORKER;
  // Fetch the bytes ourselves: pdf.js range requests against the signed Storage URL can stall.
  const response = await fetch(url);
  if (!response.ok) throw new Error(`attachment ${response.status}`);
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await response.arrayBuffer()) }).promise;
  const pages: Page[] = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const viewport = page.getViewport({ scale: 2 }); // ~150 dpi on A4, sharp enough to read when printed
    const canvas = document.createElement("canvas");
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    // intent "print": meant for printing, and it renders without requestAnimationFrame, which a
    // background tab pauses.
    await page.render({ canvasContext: canvas.getContext("2d")!, viewport, intent: "print" }).promise;
    pages.push({ key: `${id}-${n}`, src: canvas.toDataURL("image/jpeg", 0.85) });
  }
  return pages;
}

/**
 * Export "Main BEO + attachments": the chosen PDF and image attachments follow the BEO as extra A4
 * pages in one browser print. XLSX/DOCX are not converted; they are downloaded from the BEO page.
 */
export function AttachmentPages({ attachments }: { attachments: PrintableAttachment[] }) {
  const [chosen, setChosen] = useState<Set<string>>(() => new Set(attachments.map((a) => a.id)));
  const [pages, setPages] = useState<Record<string, Page[] | "error">>({});

  useEffect(() => {
    let cancelled = false;
    (async () => {
      for (const a of attachments) {
        try {
          const result = a.mime === "application/pdf" ? await pdfPages(a.url, a.id) : [{ key: a.id, src: a.url }];
          if (!cancelled) setPages((p) => ({ ...p, [a.id]: result }));
        } catch {
          if (!cancelled) setPages((p) => ({ ...p, [a.id]: "error" }));
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [attachments]);

  const toggle = (id: string) =>
    setChosen((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const loading = attachments.some((a) => !pages[a.id]);

  return (
    <>
      <fieldset className="attach-choice">
        <legend>Lampiran yang ikut dicetak{loading ? " (memuat…)" : ""}</legend>
        {attachments.map((a) => (
          <label key={a.id}>
            <input type="checkbox" checked={chosen.has(a.id)} onChange={() => toggle(a.id)} /> {a.name}
            {pages[a.id] === "error" && <span className="err"> · gagal dimuat</span>}
          </label>
        ))}
      </fieldset>
      {attachments
        .filter((a) => chosen.has(a.id))
        .flatMap((a) => {
          const list = pages[a.id];
          return Array.isArray(list) ? list.map((p) => ({ ...p, name: a.name })) : [];
        })
        .map((p) => (
          <article key={p.key} className="sheet attach-sheet">
            {/* eslint-disable-next-line @next/next/no-img-element -- rendered page or signed URL */}
            <img src={p.src} alt={p.name} />
          </article>
        ))}
    </>
  );
}
