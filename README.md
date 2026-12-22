# HOTEL WILLY — Front Desk & Property Management

Aplikasi web resepsionis dan manajemen properti **HOTEL WILLY** berbasis **React + Vite + Tailwind CSS + Firebase (Firestore & Google Auth)**. Aplikasi berjalan murni di sisi klien (tanpa server backend / Gemini API berbayar).

## Fitur Utama

- **50 Kamar Real-Time**:
  - **25 Superior** (Lantai 1): `101–110` King Bed & `111–125` Twin Bed — Rp 250.000/malam
  - **15 Deluxe King** (Lantai 2): `201–215` King Bed — Rp 400.000/malam
  - **10 Suite King** (Lantai 3): `301–310` King Bed — Rp 750.000/malam
  - Semua harga sudah termasuk **Pajak & Pelayanan 21%**.
- **Operasional Resepsionis**:
  - **Walk In Guest**, buat reservasi baru (Traveloka, Agoda, Booking.com, Tiket.com, Corporate + Remarks, Walk-in, Phone/WA).
  - Status kamar otomatis: `OCCUPIED` saat Check-In, `DIRTY` setelah Check-Out, serta bisa diubah manual ke `READY` / `MAINTENANCE`.
  - **Cancel Reservasi**, **Cancel Check-In**, dan **Cancel Check-Out** langsung dari jendela Folio.
  - Menu terpisah untuk **Tamu In-House**, **Kedatangan (Arrivals)**, **Sudah Check-Out**, dan **Room Available** real-time.
  - Pencarian tamu berdasarkan nama, nomor kamar, channel, plat kendaraan, serta filter tanggal.
- **Billing Digital & Cetak**:
  - Penambahan biaya/koreksi berkali-kali (termasuk **posting nominal minus** untuk koreksi/diskon).
  - Metode pembayaran lengkap (Tunai, Transfer Bank, QRIS, Debit, Kredit, **City Ledger**) dengan nomor receipt manual & fitur **Refund**.
  - Informasi **Sisa Tagihan** maupun **Lebih Bayar (Sisa Pembayaran)**.
  - **Cetak Struk Selektif** (pilih item mana saja yang ingin dicetak) & **Registration Form A4** (menyembunyikan harga kamar untuk channel OTA: Traveloka, Agoda, Booking.com, Tiket.com).
  - **Laporan Keuangan Harian** dan cetak laporan A4.

---

## Prasyarat

- [Docker](https://docs.docker.com/get-docker/) (untuk deploy container), atau
- [Node.js 22+](https://nodejs.org/) (untuk menjalankan secara lokal tanpa Docker)
- File konfigurasi `firebase-applet-config.json` sudah tersedia di root project.

---

## Deploy dengan Docker

Project ini sudah dilengkapi **`Dockerfile`**, **`nginx.conf`**, dan **`.dockerignore`** (multi-stage build: Vite build lalu disajikan menggunakan Nginx).

### 1. Clone repository

```bash
git clone https://github.com/<USERNAME>/<REPO_NAME>.git
cd <REPO_NAME>
```

### 2. Build Docker image

```bash
docker build -t hotel-willy .
```

### 3. Jalankan container

```bash
docker run -d \
  --name hotel-willy \
  -p 3000:80 \
  --restart unless-stopped \
  hotel-willy
```

Aplikasi dapat diakses di:

```text
http://localhost:3000
```

> Untuk menggunakan port lain (misalnya port `8080` atau `80`), ubah `-p 3000:80` menjadi `-p 8080:80` atau `-p 80:80`.

### 4. Menggunakan Docker Compose (Opsional)

Buat file `docker-compose.yml` di folder root:

```yaml
services:
  hotel-willy:
    build: .
    container_name: hotel-willy
    ports:
      - "3000:80"
    restart: unless-stopped
```

Lalu jalankan:

```bash
docker compose up -d --build
```

### 5. Perintah Pengelolaan Container

```bash
# Melihat status container
docker ps

# Melihat log Nginx
docker logs -f hotel-willy

# Menghentikan container
docker stop hotel-willy

# Memperbarui ke versi terbaru (setelah git pull)
git pull
docker stop hotel-willy && docker rm hotel-willy
docker build -t hotel-willy .
docker run -d --name hotel-willy -p 3000:80 --restart unless-stopped hotel-willy
```

---

## Wajib Setelah Deploy: Izinkan Domain di Firebase

Karena login menggunakan **Google Authentication**, Anda harus mendaftarkan domain atau alamat akses container agar popup login Google tidak ditolak:

1. Buka [Firebase Console](https://console.firebase.google.com/) dan pilih project yang tertera pada `firebase-applet-config.json`.
2. Masuk ke menu **Authentication → Settings → Authorized domains**.
3. Klik **Add domain**, lalu tambahkan domain atau host tempat aplikasi berjalan (contoh: `hotelwilly.domainanda.com` atau `localhost` untuk pengujian lokal).
4. Simpan perubahan.

> **Catatan keamanan:** Pastikan Anda meninjau aturan keamanan pada `firestore.rules` sebelum membagikan aplikasi secara luas.

---

## Menjalankan Secara Lokal (Tanpa Docker)

```bash
# Install dependensi
npm install

# Jalankan mode development (port 3000)
npm run dev

# Cek TypeScript
npm run lint

# Build produksi ke folder dist/
npm run build
```

---

## Struktur File Penting

- `src/` — Kode sumber aplikasi React + TypeScript
- `src/assets/images/` — Aset gambar lobi & tipe kamar (disalin otomatis ke `dist/src/assets` saat build)
- `firebase-applet-config.json` — Konfigurasi koneksi Firebase Firestore & Auth
- `firestore.rules` — Aturan keamanan database Firestore
- `Dockerfile` & `nginx.conf` — Konfigurasi build dan web server Nginx untuk deployment Docker
