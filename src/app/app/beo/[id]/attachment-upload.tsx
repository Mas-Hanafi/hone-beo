"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, Upload } from "lucide-react";
import { buttonClass, ChipCheck, Field, SelectField } from "@/components/ui";
import {
  ATTACHMENT_CATEGORIES, ATTACHMENT_MAX_BYTES, ATTACHMENT_TYPES, CATEGORY_LABEL, VISIBILITIES, VISIBILITY_LABEL,
  safeFileName, type AttachmentCategory, type Visibility,
} from "@/lib/attachments";
import { messageText } from "@/lib/messages";
import { createBrowserSupabase } from "@/lib/supabase/browser";
import { recordAttachment } from "../attachment-actions";

type Department = { id: string; name: string };
type Replace = { id: string; name: string; category: AttachmentCategory; visibility: Visibility; department_ids: string[] };

/**
 * Uploads straight from the browser to private storage (files can exceed the 1 MB server-action
 * limit), then records the row through a server action. Storage and RLS both check the user.
 */
export function AttachmentUpload({ beoId, propertyId, departments, replace }: {
  beoId: string; propertyId: string; departments: Department[]; replace?: Replace;
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [error, setError] = useState<string>();
  const [visibility, setVisibility] = useState<Visibility>(replace?.visibility ?? "property");
  const [pending, startTransition] = useTransition();

  function submit(formData: FormData) {
    setError(undefined);
    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) return setError(messageText("invalid"));
    if (!(file.type in ATTACHMENT_TYPES)) return setError(messageText("attachmentType"));
    if (file.size > ATTACHMENT_MAX_BYTES) return setError(messageText("attachmentSize"));

    startTransition(async () => {
      const attachmentId = crypto.randomUUID();
      const path = `${propertyId}/${attachmentId}/${safeFileName(file.name)}`;
      const { error: uploadError } = await createBrowserSupabase()
        .storage.from("beo-attachments")
        .upload(path, file, { contentType: file.type, upsert: false });
      if (uploadError) return setError(messageText("attachmentUpload"));

      const result = await recordAttachment({
        beo_id: beoId,
        attachment_id: attachmentId,
        storage_path: path,
        file_name: file.name.slice(-200),
        mime_type: file.type,
        size_bytes: file.size,
        replaces_id: replace?.id ?? null,
        name: String(formData.get("name") || file.name.replace(/\.[^.]+$/, "")),
        category: String(formData.get("category")) as AttachmentCategory,
        visibility,
        department_ids: formData.getAll("department_ids").map(String),
      });
      // ponytail: a refused row leaves an orphan object in storage; it is private and unreachable.
      if (result.error) return setError(messageText(result.error));
      formRef.current?.reset();
      setVisibility(replace?.visibility ?? "property"); // form.reset() does not touch React state
      router.refresh();
    });
  }

  return (
    <form ref={formRef} action={submit} className="@container grid gap-4">
      <label className="grid gap-1.5 text-sm">
        <span className="font-bold">{replace ? `File pengganti untuk "${replace.name}"` : "File"}</span>
        <input
          type="file"
          name="file"
          required
          accept={Object.keys(ATTACHMENT_TYPES).join(",")}
          className="rounded-(--radius-field) border border-outline bg-surface-lowest p-3 file:mr-3 file:rounded-full file:border-0 file:bg-secondary-container file:px-4 file:py-2 file:font-bold file:text-on-secondary-container"
        />
        <span className="text-xs text-on-surface-variant">PDF, gambar, Excel, Word, atau CSV, maks. 10 MB. PDF dan gambar ikut ekspor gabungan.</span>
      </label>
      <div className="grid gap-4 @lg:grid-cols-2">
        <Field label="Nama lampiran" name="name" defaultValue={replace?.name} placeholder="mis. Rundown hari 1" />
        <SelectField label="Kategori" name="category" defaultValue={replace?.category ?? "rundown"}>
          {ATTACHMENT_CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}
        </SelectField>
      </div>
      <fieldset className="grid gap-2 text-sm">
        <legend className="mb-1.5 font-bold">Siapa yang boleh lihat</legend>
        <div className="flex flex-wrap gap-2">
          {VISIBILITIES.map((v) => (
            <label key={v} className="press cursor-pointer">
              <input type="radio" name="visibility_choice" value={v} checked={visibility === v} onChange={() => setVisibility(v)} className="peer sr-only" />
              <span className="inline-flex min-h-10 items-center rounded-xl border border-current/40 px-4 font-bold peer-checked:border-transparent peer-checked:bg-primary peer-checked:text-on-primary peer-focus-visible:outline-3 peer-focus-visible:outline-primary">
                {VISIBILITY_LABEL[v]}
              </span>
            </label>
          ))}
        </div>
        {visibility === "departments" && (
          <div className="mt-2 flex flex-wrap gap-2">
            {departments.map((d) => (
              <ChipCheck key={d.id} label={d.name} name="department_ids" value={d.id} defaultChecked={replace?.department_ids.includes(d.id)} />
            ))}
          </div>
        )}
      </fieldset>
      {error && <p role="alert" className="rounded-2xl bg-error-container px-4 py-3 text-sm font-semibold text-on-error-container">{error}</p>}
      <button type="submit" disabled={pending} aria-busy={pending} className={buttonClass(replace ? "tonal" : "filled", "justify-self-start")}>
        {pending ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <Upload className="size-5" aria-hidden />}
        {replace ? "Unggah pengganti" : "Unggah lampiran"}
      </button>
    </form>
  );
}
