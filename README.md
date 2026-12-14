# Remindo Tools — WhatsApp Collection & Sales Workspace

Aplikasi web lokal & self-hosted untuk membantu tim penagihan dan sales membaca database Excel debitur/leads, memantau jatuh tempo, melihat analitik portfolio, serta mengirim pengingat & broadcast WhatsApp secara otomatis maupun manual.

---

## Fitur Utama

- **Dashboard Penagihan Lengkap:** Kategori otomatis **Hari Ini**, **JT H+3**, **Overdue**, **Sulit Koleksi**, dan **Leads**.
- **Analitik & Grafik Interaktif:** Tren jatuh tempo & overdue, kualitas kolektibilitas (KOL 1–5), distribusi produk (KUR/KUM), serta performa follow-up per pengelola.
- **Broadcast & Template Custom:** Mendukung placeholder dinamis (`{nama}`, `{produk}`, `{tgl}`, `{angsuran}`, `{tunggakan}`, `{hari_tunggak}`, `{kol}`, `{agen}`, `{limit}`, dll.) serta pengaturan jeda & jitter anti-spam.
- **Multi-User (Admin Utama & Operator):** Kelola banyak akun Operator dengan batas masa aktif fleksibel (**1 hari, 2 hari, 30 hari, Custom, atau Lifetime**), pembatasan akses per pengelola, serta generator massal akun (auto-generate atau paste dari Google Form / Excel).
- **Filter Pintar, Anti-Kirim Dobel & Export Excel:** Pencarian global lintas kolom + filter dropdown Produk/Pengelola/KOL/Tindakan, Duplicate Guard harian, kirim gambar/brosur, dan export laporan `.xlsx`.
- **Integrasi WhatsApp Web (Baileys):** Cukup scan QR langsung dari menu **WhatsApp** di dashboard.
- **Light Mode & Dark Mode:** Tampilan modern *Frosted Aqua-Teal Glassmorphism* dengan dukungan mode gelap.

---

## Persiapan Database (Contoh File Tersedia)

Demi keamanan privasi, **database asli dan sesi WhatsApp Anda otomatis diabaikan oleh `.gitignore`** dan tidak ikut ter-upload ke GitHub.

Sebagai gantinya, repository ini menyediakan file contoh siap pakai:
- [`Database/Database.example.xlsx`](Database/Database.example.xlsx)

### Cara Menggunakan Database Contoh / Database Anda Sendiri:
> **Privasi Terjamin:** File `Database/Database.example.xlsx` berisi **100% data samaran (dummy)** seperti *Budi Santoso*, *Siti Aminah*, nomor `6281234560001`, dan rekening fiktif — tidak ada satu pun data nasabah asli.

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

#### Pengaturan Mode Otomatis atau Manual di Windows (Opsional)

Di Windows, Anda bebas memilih ingin berjalan **otomatis saat booting** atau **manual**:
- **Cara Praktis:** Klik 2x file **`setup-windows-autorun.bat`** lalu pilih:
  - **`[1]`** Otomatis saat Windows booting (silent di background, tanpa jendela CMD)
  - **`[2]`** Otomatis saat Windows booting (tampil jendela CMD)
  - **`[3]`** Mode Manual saja (menghapus auto-run; jalankan `start.bat` / `run.bat` saat dibutuhkan)

---

### 2. Install di Linux / macOS (Otomatis Berjalan saat Booting)

**Cara Otomatis di Linux Server/Desktop (Auto-Start via `systemd`):**
```bash
# 1. Clone repository
git clone https://github.com/<USERNAME>/<NAMA-REPO>.git
cd <NAMA-REPO>

# 2. Jalankan installer otomatis (install npm + aktifkan auto-start saat Linux booting)
chmod +x install-linux.sh start.sh start-cloudflare.sh
./install-linux.sh
```

Perintah manajemen service Linux:
```bash
sudo systemctl status remindo-tools    # cek status
sudo systemctl restart remindo-tools   # restart setelah update / ubah .env
sudo journalctl -u remindo-tools -f    # lihat log realtime
```

**Atau jalankan manual (Linux / macOS):**
```bash
./start.sh
```

#### Cara Mengganti File Database & Load Otomatis di Linux
Saat pertama kali dijalankan dengan `./start.sh`, script akan otomatis menyalin `Database/Database.example.xlsx` (data samaran) menjadi `Database/Database.xlsx` jika belum ada. Untuk menggantinya dengan file database Anda sendiri:

1. **Ganti file di folder `Database/`:**
   - **Dari komputer lokal (Desktop Linux):**
     ```bash
     cp /path/ke/Database_Asli_Anda.xlsx /path/ke/remindo-tools/Database/Database.xlsx
     ```
   - **Dari Windows/Mac ke VPS Linux (via `scp`):**
     ```bash
     scp "C:\path\ke\Database.xlsx" user@IP-SERVER:/path/ke/remindo-tools/Database/Database.xlsx
     ```
   - **Atau paling mudah lewat Browser:** klik tombol **Upload Excel** di pojok kanan atas dashboard, lalu pilih file `.xlsx` Anda (data langsung tersimpan & aktif).

2. **Reload Database Otomatis via Terminal Linux (tanpa buka browser):**
   ```bash
   # Jika tanpa Basic Auth:
   curl -X POST http://localhost:3000/api/upload-database-auto

   # Jika mengaktifkan Basic Auth (APP_USER & APP_PASS di .env):
   curl -u admin:PasswordAnda -X POST http://localhost:3000/api/upload-database-auto
   ```
   *(Anda juga bisa klik tombol **Load Database.xlsx** di dashboard kapan saja setelah mengganti file di folder `Database/`.)*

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

### 4. Menghubungkan dengan Cloudflare Tunnel (Akses Online via Domain Sendiri)

> **Catatan Penting:** Aplikasi ini menggunakan **Baileys (WhatsApp Web)** yang membutuhkan koneksi WebSocket persisten & penyimpanan lokal (`auth_info_baileys/`), sehingga **tidak bisa di-deploy langsung ke Cloudflare Pages / Workers** (yang bersifat static/serverless).
> Solusi resmi Cloudflare-nya adalah **Cloudflare Tunnel (`cloudflared`)** — server tetap berjalan di Windows/Linux/Docker Anda, lalu dipublikasikan secara aman ke `https://remindo.domainanda.com` tanpa perlu buka port router atau IP publik.

#### Langkah 1 — Aktifkan Proteksi Login (Sangat Disarankan!)
Sebelum membuka akses ke internet, aktifkan login Basic Auth di file `.env`:
```env
APP_USER=admin
APP_PASS=GantiDenganPasswordKuat123!
```
*(Atau gunakan **Cloudflare Zero Trust → Access → Applications** untuk proteksi OTP email/Google login).*

#### Langkah 2 — Buat Tunnel di Cloudflare Zero Trust
1. Buka **Cloudflare One / Zero Trust Dashboard** → **Networks** → **Tunnels** → **Create a tunnel** → pilih **Cloudflared**.
2. Beri nama tunnel (misal: `remindo-tools`) lalu salin **Tunnel Token** Anda.
3. Pada tab **Public Hostname**, tambahkan rute:
   - **Subdomain / Domain:** misal `remindo.domainanda.com`
   - **Service Type:** `HTTP`
   - **URL:**
     - Jika jalankan lokal di Windows/Linux: `localhost:3000`
     - Jika jalankan via Docker Compose di bawah: `remindo-tools:3000`

#### Langkah 3 — Jalankan dengan 1 File (Otomatis Mendukung Quick Tunnel & Domain Permanen)

Semua konfigurasi cukup diatur di file **`.env`**:
```env
PORT=3000
APP_USER=admin
APP_PASS=GantiDenganPasswordKuat123!

# Isi token dari Cloudflare Zero Trust untuk domain permanen.
# Biarkan kosong/berkomentar jika hanya ingin Quick Tunnel gratis (*.trycloudflare.com).
CLOUDFLARE_TUNNEL_TOKEN=eyJhIjoi...
```

Lalu jalankan sesuai sistem Anda:

- **Windows:** klik 2x file **`start-cloudflare.bat`** *(install `cloudflared` sekali saja via `winget install --id Cloudflare.cloudflared`)*.
- **Linux / macOS:**
  ```bash
  chmod +x start-cloudflare.sh
  ./start-cloudflare.sh
  ```
- **Docker Compose:**
  ```bash
  docker compose --profile cloudflare up -d --build
  ```

Endpoint pengecekan status untuk Cloudflare / monitoring tersedia di `GET /api/health`.

---

## Cara Menghubungkan WhatsApp

1. Buka **http://localhost:3000** di browser.
2. Pilih menu **WhatsApp** di sidebar kiri.
3. Tunggu QR Code muncul, lalu scan dari aplikasi WhatsApp di HP:
   **WhatsApp → Perangkat Tertaut → Tautkan Perangkat**.
4. Setelah berhasil, indikator status di kiri bawah berubah menjadi **Terhubung**.

---

## Cara Update Aplikasi via Terminal

Jika ada pembaruan fitur atau perbaikan di repository ini, Anda bisa update langsung lewat terminal. **Database asli (`Database/Database.xlsx`), riwayat (`data.json`), dan sesi WhatsApp (`auth_info_baileys/`) tetap aman dan tidak akan terhapus.**

### 1. Update di Windows (PowerShell / CMD)
```powershell
cd "C:\path\ke\remindo-tools"
git pull origin main
npm install
npm start
```
*(Hentikan server lama terlebih dahulu dengan `Ctrl + C`, atau jalankan ulang `run.bat`.)*

### 2. Update di Linux / macOS
```bash
cd /path/ke/remindo-tools
git pull origin main
npm install

# Jika menggunakan PM2:
pm2 restart remindo-tools

# Jika dijalankan manual:
./start.sh
```

### 3. Update di Docker Compose
```bash
cd /path/ke/remindo-tools
git pull origin main
docker compose up -d --build

# Atau jika menggunakan Cloudflare Tunnel:
docker compose --profile cloudflare up -d --build
```

---

## Konfigurasi Environment (`.env`)

| Variabel | Default | Keterangan |
|----------|---------|------------|
| `PORT` | `3000` | Port HTTP server |
| `HOST` | `0.0.0.0` | Interface bind (`127.0.0.1` untuk khusus perangkat lokal) |
| `TZ` | `Asia/Jakarta` | Zona waktu untuk jadwal jatuh tempo & cron |
| `DATA_DIR` | *(folder root)* | Folder penyimpanan `data.json` & `send-logs.json` (otomatis `/app/storage` di Docker) |
| `AUTH_ENABLED` | `true` | Aktifkan halaman login (`false` untuk menonaktifkan login) |
| `APP_USER` | `admin` | Username halaman login Remindo Tools |
| `APP_PASS` | `remindo123` | Password halaman login Remindo Tools (**segera ganti di `.env`**) |
| `CLOUDFLARE_TUNNEL_TOKEN` | *(kosong)* | Token Cloudflare Tunnel untuk `docker compose --profile cloudflare` |

---

## Troubleshooting

- **Port 3000 sudah dipakai:** Ubah `PORT=3001` di file `.env` (atau `docker-compose.yml`), lalu restart aplikasi.
- **QR Code tidak muncul / WhatsApp gagal terhubung:** Buka menu **WhatsApp** → klik **Reset / QR Baru**, atau hapus folder `auth_info_baileys` lalu restart server.
- **Data kosong saat pertama kali buka:** Pastikan file `Database/Database.xlsx` sudah ada (salin dari `Database/Database.example.xlsx`), lalu klik tombol **Load Database.xlsx** di pojok kanan atas.
