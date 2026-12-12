# Remindo Tools — WhatsApp Collection & Sales Workspace

Aplikasi web lokal & self-hosted untuk membantu tim penagihan dan sales membaca database Excel debitur/leads, memantau jatuh tempo, melihat analitik portfolio, serta mengirim pengingat & broadcast WhatsApp secara otomatis maupun manual.

---

## Fitur Utama

- **Dashboard Penagihan Lengkap:** Kategori otomatis **Hari Ini**, **JT H+3**, **Overdue**, **Sulit Koleksi**, dan **Leads**.
- **Analitik & Grafik Interaktif:** Tren jatuh tempo & overdue, kualitas kolektibilitas (KOL 1–5), distribusi produk (KUR/KUM), serta performa follow-up per pengelola.
- **Broadcast & Template Custom:** Mendukung placeholder dinamis (`{nama}`, `{produk}`, `{tgl}`, `{angsuran}`, `{tunggakan}`, `{hari_tunggak}`, `{kol}`, `{agen}`, `{limit}`, dll.) serta pengaturan jeda & jitter anti-spam.
- **Integrasi WhatsApp Web (Baileys):** Cukup scan QR langsung dari menu **WhatsApp** di dashboard.
- **Light Mode & Dark Mode:** Tampilan modern *Frosted Aqua-Teal Glassmorphism* dengan dukungan mode gelap.

---

## Persiapan Database (Contoh File Tersedia)

Demi keamanan privasi, **database asli dan sesi WhatsApp Anda otomatis diabaikan oleh `.gitignore`** dan tidak ikut ter-upload ke GitHub.

Sebagai gantinya, repository ini menyediakan file contoh siap pakai:
- [`Database/Database.example.xlsx`](Database/Database.example.xlsx)

### Cara Menggunakan Database Contoh / Database Anda Sendiri:
1. Salin `Database/Database.example.xlsx` menjadi `Database/Database.xlsx` (atau ganti dengan file Excel Anda sendiri yang berformat sama).
2. Klik tombol **Load Database.xlsx** di kanan atas dashboard, atau gunakan **Upload Excel** untuk mengunggah file langsung dari browser.

### Struktur Kolom Excel yang Didukung
File Excel terdiri dari 2 sheet:
- **Sheet `Data` (Debitur):** `acctno`, `nama`, `limit`, `bade`, `kol_Is`, `produk`, `tgl_jt_angs` (tanggal 1–31), `hr_tgg`, `angsuran`, `total_tgg`, `Saldo_AGF1`, `Kecukupan_Saldo` (`Saldo Cukup` / `Saldo Kurang`), `Easy_Coll` (`Ya` / `Tidak`), `nama_mks`, `CU_HPNO` (`628xxx` atau `08xxx`).
- **Sheet `Leads`:** `Kode Unit`, `Nama Unit`, `Nama Debitur`, `No HP`, `Leads Group`, `Eligible_1`, `prod_1`, `Max Limit Eligible_1`, `PENGELOLA`, `Tindakan`.

---

## Cara Install & Jalankan

### Prasyarat
- **Node.js** versi `18` atau lebih baru (untuk instalasi lokal Windows/Linux/macOS), **atau**
- **Docker & Docker Compose** (untuk instalasi via container).

---

### 1. Install di Windows (Local)

```powershell
# 1. Clone repository
git clone https://github.com/<USERNAME>/<NAMA-REPO>.git
cd <NAMA-REPO>

# 2. Install dependencies
npm install

# 3. Salin file contoh database & konfigurasi (opsional)
copy Database\Database.example.xlsx Database\Database.xlsx
copy .env.example .env

# 4. Jalankan aplikasi
npm start
```

> **Cara cepat:** Setelah `npm install`, Anda juga bisa klik 2x file `start.bat` atau `run.bat`.

Buka browser dan akses: **http://localhost:3000**

---

### 2. Install di Linux / macOS (Local)

```bash
# 1. Clone repository
git clone https://github.com/<USERNAME>/<NAMA-REPO>.git
cd <NAMA-REPO>

# 2. Beri izin eksekusi pada script launcher (opsional)
chmod +x start.sh

# 3. Jalankan (otomatis install dependencies & menyalin Database.example.xlsx jika belum ada)
./start.sh
```

Atau jalankan secara manual:
```bash
npm install
cp Database/Database.example.xlsx Database/Database.xlsx
cp .env.example .env
npm start
```

#### Menjalankan di Background pada Linux Server (Opsional dengan PM2)
```bash
npm install -g pm2
pm2 start server.cjs --name remindo-tools
pm2 save
pm2 startup
```

---

### 3. Install dengan Docker & Docker Compose (Direkomendasikan untuk Server / VPS)

```bash
# 1. Clone repository
git clone https://github.com/<USERNAME>/<NAMA-REPO>.git
cd <NAMA-REPO>

# 2. Siapkan database contoh (atau letakkan Database.xlsx Anda di folder Database/)
cp Database/Database.example.xlsx Database/Database.xlsx

# 3. Build dan jalankan container di background
docker compose up -d --build
```

Untuk melihat log container:
```bash
docker compose logs -f
```

Untuk menghentikan container:
```bash
docker compose down
```

Data tetap tersimpan aman meskipun container di-restart karena folder berikut di-mount sebagai volume persisten:
- `./Database` → file `Database.xlsx`
- `./auth_info_baileys` → sesi login WhatsApp
- `./storage` → `data.json` & `send-logs.json`

---

## Cara Menghubungkan WhatsApp

1. Buka **http://localhost:3000** di browser.
2. Pilih menu **WhatsApp** di sidebar kiri.
3. Tunggu QR Code muncul, lalu scan dari aplikasi WhatsApp di HP:
   **WhatsApp → Perangkat Tertaut → Tautkan Perangkat**.
4. Setelah berhasil, indikator status di kiri bawah berubah menjadi **Terhubung**.

---

## Cara Upload Project Ini ke GitHub (Tanpa Membocorkan Database Asli)

File `.gitignore` sudah dikonfigurasi untuk mengecualikan `Database/Database.xlsx`, `data.json`, `send-logs.json`, `auth_info_baileys/`, `backups/`, `*.log`, dan `.env`.

Jalankan perintah berikut di folder project Anda:

```bash
# 1. Inisialisasi git
git init

# 2. Cek daftar file yang akan di-commit (PASTIKAN Database.xlsx & auth_info_baileys TIDAK muncul!)
git status

# 3. Tambahkan semua file yang diizinkan dan commit
git add .
git commit -m "feat: initial release Remindo Tools"

# 4. Hubungkan ke repository GitHub Anda dan push
git branch -M main
git remote add origin https://github.com/<USERNAME>/<NAMA-REPO>.git
git push -u origin main
```

---

## Konfigurasi Environment (`.env`)

| Variabel | Default | Keterangan |
|----------|---------|------------|
| `PORT` | `3000` | Port HTTP server |
| `TZ` | `Asia/Jakarta` | Zona waktu untuk jadwal jatuh tempo & cron |
| `DATA_DIR` | *(folder root)* | Folder penyimpanan `data.json` & `send-logs.json` (otomatis `/app/storage` di Docker) |

---

## Troubleshooting

- **Port 3000 sudah dipakai:** Ubah `PORT=3001` di file `.env` (atau `docker-compose.yml`), lalu restart aplikasi.
- **QR Code tidak muncul / WhatsApp gagal terhubung:** Buka menu **WhatsApp** → klik **Reset / QR Baru**, atau hapus folder `auth_info_baileys` lalu restart server.
- **Data kosong saat pertama kali buka:** Pastikan file `Database/Database.xlsx` sudah ada (salin dari `Database/Database.example.xlsx`), lalu klik tombol **Load Database.xlsx** di pojok kanan atas.
