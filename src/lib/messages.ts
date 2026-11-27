// Flash messages travel as keys in ?error= / ?ok=, never as free text,
// so a crafted link cannot put arbitrary words on our pages.
export const MESSAGES = {
  generic: "Gagal menyimpan. Coba lagi.",
  invalid: "Data tidak valid. Periksa isian.",
  duplicate: "Sudah ada data dengan kode atau nama itu.",
  forbidden: "Kamu tidak punya akses untuk ini.",
  missing: "Data terkait tidak ditemukan.",
  login: "Email atau kata sandi salah.",
  emailTaken: "Email ini sudah terdaftar.",
  noServiceKey: "SUPABASE_SERVICE_ROLE_KEY belum diisi di server, jadi akun anggota baru belum bisa dibuat.",
  password: "Kata sandi minimal 8 karakter.",
  email: "Format email tidak valid.",
  name: "Nama wajib diisi.",
  contact: "Nama PIC wajib diisi.",
  propertyCode: "Kode properti 2–8 huruf atau angka, mis. DPR. Kode ini jadi awalan nomor BEO.",
  deptCode: "Kode departemen 1–12 karakter, mis. F&B.",
  department: "Role kepala atau staf departemen perlu departemen.",
  slots: "Isi 1 sampai 6 slot. Slot pertama selalu Sales.",
  slotLabel: "Setiap slot perlu judul, mis. F&B Manager.",
  logoType: "Logo harus PNG, JPG, atau WebP.",
  logoSize: "Ukuran logo maksimal 800 KB.",
  price: "Harga harus angka, mis. 250000 atau 250.000.",
  qty: "Jumlah harus angka lebih dari 0, mis. 45 atau 2,5.",
  date: "Tanggal tidak valid.",
  dateOrder: "Tanggal selesai tidak boleh sebelum tanggal mulai.",
  pax: "Guaranteed pax harus angka lebih dari 0.",
  customer: "Pilih customer dulu. Tambahkan di menu Customer kalau belum ada.",
  issued: "Versi ini sudah diterbitkan dan tidak bisa diubah.",
  beoCreated: "Draft BEO dibuat dari data event dan customer. Lengkapi lalu cetak.",
  linkInvalid: "Tautan konfirmasi tidak valid atau sudah kedaluwarsa.",
  checkEmail: "Akun dibuat. Buka email konfirmasi, lalu masuk.",
  saved: "Tersimpan.",
  created: "Dibuat.",
} as const;

export type MessageKey = keyof typeof MESSAGES;

export function messageText(key: string | undefined): string | undefined {
  if (!key) return undefined;
  return key in MESSAGES ? MESSAGES[key as MessageKey] : MESSAGES.generic;
}
