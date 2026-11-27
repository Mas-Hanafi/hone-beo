// Shared by the upload form (browser) and the server actions. The storage bucket enforces the same limits.
export const ATTACHMENT_MAX_BYTES = 10 * 1024 * 1024;

export const ATTACHMENT_TYPES: Record<string, string> = {
  "application/pdf": "PDF",
  "image/png": "PNG",
  "image/jpeg": "JPG",
  "image/webp": "WebP",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "XLSX",
  "application/vnd.ms-excel": "XLS",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "DOCX",
  "application/msword": "DOC",
  "text/csv": "CSV",
};

export const ATTACHMENT_CATEGORIES = [
  "rundown", "rooming_list", "guest_list", "menu_detail", "venue_layout", "technical_request",
  "transportation", "special_request", "vendor_document", "supporting_document", "other",
] as const;
export type AttachmentCategory = (typeof ATTACHMENT_CATEGORIES)[number];

export const CATEGORY_LABEL: Record<AttachmentCategory, string> = {
  rundown: "Rundown",
  rooming_list: "Rooming list",
  guest_list: "Guest list",
  menu_detail: "Detail menu",
  venue_layout: "Layout venue",
  technical_request: "Permintaan teknis",
  transportation: "Transportasi",
  special_request: "Permintaan khusus",
  vendor_document: "Dokumen vendor",
  supporting_document: "Dokumen pendukung",
  other: "Lainnya",
};

export const VISIBILITIES = ["property", "departments", "commercial"] as const;
export type Visibility = (typeof VISIBILITIES)[number];
export const VISIBILITY_LABEL: Record<Visibility, string> = {
  property: "Semua di properti",
  departments: "Departemen tertentu",
  commercial: "Sales, Finance, GM saja",
};

/** Printable in the merged export: PDFs and images. Other formats are downloaded as they are. */
export const isPrintable = (mime: string) => mime === "application/pdf" || mime.startsWith("image/");

/** Storage object name: letters, digits, dot, dash, underscore only (Supabase rejects some characters). */
export const safeFileName = (name: string) =>
  name.normalize("NFKD").replace(/[^\w.-]+/g, "_").replace(/_+/g, "_").slice(-120) || "file";
