# No Limit Coffee – Talasalapang, Makassar (QR Dine-In & Admin POS)

Sistem pemesanan menu digital QR dine-in (`/`), pelacakan status pesanan real-time, dan panel operasional kasir/barista/owner (`/admin`) untuk **No Limit Coffee – Talasalapang, Makassar**.

---

## 1. Fitur Utama

### Halaman Pelanggan (`/`)
- **72 Menu Asli & Foto Produk**: Seluruh 12 kategori (*Signature, Coffee, Iced Coffee, Blended Coffee, Tea, Non-Coffee, Refreshers, Appetizer, Noodle & Soup, Rice Cup, Main Course, Dessert*) bersumber langsung dari katalog resmi `Menu_No_Limit_Coffee.pdf`.
- **Verifikasi Token Meja QR**: QR meja menggunakan `?tableId=01&token=...` yang diverifikasi terhadap database. Jika link tidak memiliki token meja valid, pelanggan tetap dapat menjelajahi menu, namun checkout diblokir dengan instruksi *"Scan ulang QR di meja Anda"*.
- **Harga & Pajak Otoritatif Server**: Server mengabaikan semua nominal harga dari klien, menghitung total murni dari katalog server, dan menerapkan idempotensi `clientOrderId`.
- **Real-Time Order Tracker (SSE)**: Pelanggan memantau progres pesanan (*Baru → Sedang Dibuat → Siap Diantar → Selesai*) secara langsung tanpa timer palsu, lengkap dengan fitur **Panggil Pelayan**.
- **PWA & Performa Mobile**: Dukungan install PWA, mode Terang/Gelap, bahasa ID/EN, dan `menu-images/*.webp` terkompresi dengan runtime caching.

### Panel Operasional (`/admin`)
- **Keamanan & RBAC**: Cookie sesi HMAC `HttpOnly`, proteksi CSRF, penguncian akun sementara setelah 5× gagal login, kewajiban ganti password pertama (`forcePasswordChange`), serta peran `BARISTA`, `CASHIER`, dan `OWNER`.
- **Antrean Live & Panggilan Pelayan**: Pembaruan instan via SSE, indikator umur pesanan (merah `> 10 menit`), notifikasi audio (Web Audio API) + tab title berkedip, konfirmasi pembayaran (`CASH`, `QRIS`, `DEBIT`), pembatalan dengan alasan wajib, serta cetak struk thermal 58/80mm (`window.print()`).
- **Kasir POS & Tutup Kasir**: Input pesanan *Walk-in* / *Takeaway* manual dan rekonsiliasi kas harian (*Tutup Kasir*).
- **Kelola Menu, Kategori & Foto**: Toggle *Tersedia / Habis* 1-tap, editor opsi (*Espresso Shot* dll.), upload foto otomatis terkompresi WebP (`<= 100 KB`), pengurutan kategori & pairing rekomendasi, serta Export/Import JSON.
- **Manajemen Meja & Generator QR**: Salin link meja, buka link tes meja, unduh PNG QR per meja, rotasi token QR, dan cetak kartu QR multi-meja format PDF A4 (`jspdf`).
- **Laporan Penjualan & Audit Log**: Rekap harian/7 hari/30 hari, Top 10 menu terlaris, jam ramai (WITA), ekspor CSV, dan audit log seluruh aksi admin.

---

## 2. Konfigurasi Environment (`.env`)

Salin `.env.example` ke `.env` dan sesuaikan variabel berikut:

```env
APP_URL="http://localhost:3000"
SESSION_SECRET="ganti-dengan-string-acak-minimal-32-karakter"
QR_TOKEN_SECRET="ganti-dengan-string-acak-minimal-32-karakter"

# Opsional: bootstrap akun OWNER otomatis saat database masih kosong
ADMIN_BOOTSTRAP_USER="owner"
ADMIN_BOOTSTRAP_PASS="GantiPasswordAwal123!"

# Opsional: integrasi adapter POS eksternal
VITE_POS_API_URL=""
```

### Login Pertama / Bootstrap Owner
- **Jika `ADMIN_BOOTSTRAP_PASS` diset di `.env`**: Akun owner dibuat otomatis saat startup pertama dan wajib mengganti password ketika login perdana di `/admin`.
- **Jika `ADMIN_BOOTSTRAP_PASS` dikosongkan**: Saat membuka `/admin` pertama kali, formulir **Setup Owner Awal** akan tampil untuk membuat akun Owner secara langsung di UI.

---

## 3. Catatan Persistensi Data (SQLite vs Cloud Run)

Aplikasi menggunakan `node:sqlite` (`DatabaseSync` bawaan Node.js 22) pada berkas `./data/nolimit.db` dengan mode WAL dan *foreign keys* aktif:
- Pada **VPS / container dengan persistent disk**, data pesanan, menu, meja, dan audit log tersimpan persisten melintasi restart server.
- Pada **Cloud Run / platform serverless ephemeral** tanpa volume terpasang, file `./data/nolimit.db` akan ter-reset saat container baru dibuat. Untuk produksi skala penuh di lingkungan serverless, pasang persistent volume (Cloud Storage FUSE / disk persisten) atau hubungkan ke PostgreSQL eksternal.

---

## 4. Menjalankan & Menguji

```bash
# Install dependencies
npm install

# Jalankan server pengembangan (port 3000)
npm run dev

# Cek tipe TypeScript & build produksi
npm run lint
npm run build

# Jalankan seluruh pengujian keamanan & integrasi server (Vitest)
npm test
```

---

## 5. Data Outlet yang Belum Diisi (Kosong Secara Sengaja)

Sesuai aturan **tanpa data karangan**, kolom profil outlet berikut dibiarkan kosong (`null` atau `0`) dan dapat diisi langsung oleh Owner di `/admin` → **Pengaturan & Staf**:

1. **Alamat Lengkap Cabang** (`address`)
2. **Akun Instagram** (`instagram`)
3. **Nomor WhatsApp Outlet** (`whatsapp`)
4. **Jam Buka & Tutup Operasional** (`openHour`, `closeHour`, `hoursLabel`)
5. **Pajak PB1 & Service Charge** (`taxRate`, `serviceRate` — default `0%`)
6. **Gambar QRIS Resmi Toko** (`qrisImage` — silakan unggah gambar QRIS asli agar opsi bayar QRIS aktif di pelanggan)
7. **Foto Hero Outlet Bersih** (`heroImage` — foto saat ini masih menggunakan foto outlet bawaan; silakan ganti via menu Pengaturan jika ingin foto tanpa watermark fotografer)

---

## 6. Arsitektur & Peta Pengembangan Fase 2

Struktur kode dipisahkan rapi antara layer data (`server/db.ts`, `server/auth.ts`, `server/app.ts`), service katalog/order klien (`src/services/menuService.ts`, `src/services/orderService.ts`, `src/services/adapters/posAdapter.ts`), UI pelanggan (`src/components/`), dan panel staf (`src/admin/`).

Rencana pengembangan **Fase 2**:
- Webhook pembayaran dinamis QRIS / Virtual Account (Midtrans / Xendit).
- Bridge cetak langsung ke printer thermal Bluetooth/LAN ESC/POS.
- Shared table cart real-time antar tamu di meja yang sama via WebSocket.
- Sistem poin loyalitas & voucher pelanggan.
