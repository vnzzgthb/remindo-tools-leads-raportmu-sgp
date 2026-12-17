<p align="center">
  <img src="public/logo.svg" alt="Remindo Tools Logo" width="76" height="76" />
</p>

<h1 align="center">Remindo Tools</h1>
<p align="center">
  <b>WhatsApp Collection, Leads &amp; Broadcast Workspace — Multi-User Self-Hosted</b><br/>
  Siap jalan di <b>VPS (Docker + Traefik)</b>, <b>Linux / Armbian</b>, <b>Windows</b>, dan <b>CasaOS</b>.
</p>

---

## Daftar Isi
1. [Fitur Utama](#fitur-utama)
2. [Pilih Cara Install yang Cocok untuk Anda](#pilih-cara-install-yang-cocok-untuk-anda)
3. [Panduan 1 — VPS Produksi (Rekomendasi Utama: Docker + Traefik + Cloudflare)](#panduan-1--vps-produksi-rekomendasi-utama-docker--traefik--cloudflare)
4. [Panduan 2 — Windows (Komputer / Laptop Lokal)](#panduan-2--windows-komputer--laptop-lokal)
5. [Panduan 3 — Linux / Armbian / STB (Otomatis Jalan saat Booting)](#panduan-3--linux--armbian--stb-otomatis-jalan-saat-booting)
6. [Panduan 4 — Docker Compose Biasa / CasaOS](#panduan-4--docker-compose-biasa--casaos)
7. [Panduan Pemula Setelah Berhasil Install](#panduan-pemula-setelah-berhasil-install)
8. [Cara Update Aplikasi (Data Aman)](#cara-update-aplikasi-data-aman)
9. [Cara Uninstall (Menghapus Aplikasi)](#cara-uninstall-menghapus-aplikasi)
10. [Backup & Migrasi Server (Admin)](#backup--migrasi-server-admin)
11. [Daftar Pengaturan `.env`](#daftar-pengaturan-env)
12. [Troubleshooting (Solusi Masalah Umum)](#troubleshooting-solusi-masalah-umum)

---

## Fitur Utama

- **Dashboard Penagihan & Leads Otomatis:** Kategorisasi otomatis **Hari Ini**, **JT H+3**, **Overdue**, **Sulit Koleksi**, dan **Leads** (dengan auto-align jika format kolom Excel bergeser).
- **1 Akun = 1 WhatsApp & Memori Sendiri (Multi-User SaaS):**
  - Setiap akun Operator memiliki **WhatsApp, data Excel, template, riwayat, dan pengaturan sendiri** yang tidak saling bercampur.
  - **Anti-Sharing Account (Single-Device Lock):** jika 1 akun di-login dari HP/PC berbeda, sesi perangkat lama langsung keluar dan WhatsApp otomatis logout (wajib scan QR ulang).
  - **Hemat RAM Otomatis:** sesi WA yang idle >30 menit otomatis masuk mode `Standby` (~0 MB RAM) dan bangun otomatis saat dipakai lagi.
- **Level Akses & Kuota per Akun Operator:**
  - Pilih paket akses per akun: **Full Akses**, **Penagihan & Leads**, atau **Broadcast Only** (menu & kategori template ikut menyesuaikan otomatis).
  - Atur **masa aktif (hari / `0 = Lifetime`)** dan **kuota kirim harian (`0 = Unlimited`)**, plus **Buat Massal ala GForm**.
- **Broadcast Pintar:**
  - Upload Excel berkolom custom (misal `Nama, No HP, Tagihan, Produk`) → muncul tombol chip `{Kolom}` + dropdown **pilih kolom Nomor HP manual** + Live Preview.
  - Mendukung **Spin-Text anti-ban** (`{Halo|Selamat pagi|Permisi}`), lampiran **gambar/brosur**, **Duplicate Guard**, dan opsi **kirim ulang 2x+ hari ini**.
- **Keamanan Siap Publik:** Login cookie `HttpOnly` bertanda tangan, **kunci 5 menit jika salah password 5x**, security headers (`X-Frame-Options: DENY`, `nosniff`), penyimpanan atomik anti-korup, dan **Backup / Restore 1-klik** untuk Admin.

---

## Pilih Cara Install yang Cocok untuk Anda

| Tujuan Anda | Pilih Panduan | Kebutuhan Minimal |
|---|---|---|
| **Dijual ke banyak user / online 24 jam** | **[Panduan 1 — VPS + Docker + Traefik](#panduan-1--vps-produksi-rekomendasi-utama-docker--traefik--cloudflare)** *(Rekomendasi)* | VPS Ubuntu 24.04 / Debian 12, min. 2 GB RAM, 20 GB SSD |
| **Dipakai sendiri di PC/Laptop Windows** | **[Panduan 2 — Windows](#panduan-2--windows-komputer--laptop-lokal)** | Windows 10/11 |
| **Dipakai di Mini PC / STB Armbian / Linux** | **[Panduan 3 — Linux / Armbian](#panduan-3--linux--armbian--stb-otomatis-jalan-saat-booting)** | Ubuntu / Debian / Armbian |
| **Dipakai di Home Server CasaOS / Docker** | **[Panduan 4 — Docker / CasaOS](#panduan-4--docker-compose-biasa--casaos)** | Docker + Docker Compose |

> **Login awal setelah install di semua platform:**
> - **Username:** `admin`
> - **Password:** `remindo123` *(wajib segera diganti di file `.env`!)*

---

## Panduan 1 — VPS Produksi (Rekomendasi Utama: Docker + Traefik + Cloudflare)

Cocok untuk Anda yang ingin **online 24 jam pakai domain sendiri** (misal `https://rmd.domainanda.com`) dan dipakai banyak user sekaligus.

### Langkah 1 — Login SSH ke VPS & Jalankan 1 Perintah Install
Buka terminal (PowerShell / PuTTY / Termius), login ke VPS (`ssh root@IP-VPS`), lalu jalankan perintah ini **(ganti `rmd.domainanda.com` dengan domain Anda)**:

```bash
curl -fsSL https://raw.githubusercontent.com/vnzzgthb/remindo-tools-leads-raportmu-sgp/main/install-vps-traefik.sh | bash -s rmd.domainanda.com
```

**Apa yang dikerjakan script ini secara otomatis?**
- Menginstall `git`, `curl`, dan **Docker** (jika belum ada).
- Memakai **Traefik** bawaan VPS — atau otomatis menginstall **Traefik v3** baru (aman, tanpa dashboard publik).
- Meng-clone Remindo Tools ke `~/remindo-tools`, membuat `.env`, menyambungkan routing domain ke Traefik, dan menjalankan container.

### Langkah 2 — Ganti Password Admin (Wajib!)
```bash
nano ~/remindo-tools/.env
```
Cari baris `APP_PASS=remindo123` lalu ganti dengan password kuat Anda (misal `APP_PASS=RahasiaKuat#2026`).
Tekan **`Ctrl + O`** → **`Enter`** (simpan) → **`Ctrl + X`** (keluar), lalu terapkan dengan:
```bash
cd ~/remindo-tools && docker compose up -d --force-recreate
```

### Langkah 3 — Sambungkan Domain di Cloudflare (30 Detik)
1. Buka **https://dash.cloudflare.com** → klik domain Anda (`domainanda.com`).
2. Masuk menu kiri **`DNS` → `Records`** → klik **`Add record`**:
   - **Type:** `A`
   - **Name:** `rmd` *(akan menjadi `rmd.domainanda.com`)*
   - **IPv4 address:** masukkan **IP Publik VPS Anda**
   - **Proxy status:** nyalakan **ON (warna Oranye / `Proxied`)**
   - Klik **`Save`**.
3. Masuk menu kiri **`SSL/TLS` → `Overview`** → klik **`Configure`** → pilih mode **`Flexible`** → **`Save`**.

### Langkah 4 — Kunci Firewall VPS & Tambah Swap (Disarankan)
Agar port lain (seperti `3000` atau `8080`) tidak bisa ditembak langsung dari luar:
```bash
sudo ufw allow OpenSSH && sudo ufw allow 80/tcp && sudo ufw allow 443/tcp && sudo ufw enable
```
*(Opsional untuk VPS 2 GB RAM — tambah Swap 2 GB agar anti-crash saat ramai:)*
```bash
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

Selesai! Buka **`https://rmd.domainanda.com`** di browser Anda.

---

## Panduan 2 — Windows (Komputer / Laptop Lokal)

### Langkah 1 — Install dengan 1 Perintah PowerShell
1. Tekan tombol **Windows** → ketik **PowerShell** → klik **Windows PowerShell**.
2. Copy-paste perintah ini lalu tekan **Enter**:
   ```powershell
   irm https://raw.githubusercontent.com/vnzzgthb/remindo-tools-leads-raportmu-sgp/main/install-windows.ps1 | iex
   ```
   *(Otomatis menginstall **Git** dan **Node.js LTS** jika belum ada, mengunduh aplikasi ke folder `C:\Users\<NamaAnda>\remindo-tools`, dan menyiapkan `.env` + database contoh.)*

### Langkah 2 — Jalankan Aplikasi
1. Buka folder `C:\Users\<NamaAnda>\remindo-tools`.
2. **Klik 2x file `start.bat`** (biarkan jendela hitam tetap terbuka selama aplikasi dipakai).
3. Buka browser dan akses: **`http://localhost:3000`**.

> **Ingin otomatis menyala saat Windows dihidupkan?**
> Klik 2x file **`setup-windows-autorun.bat`** → pilih `[1]` (Silent / tanpa jendela CMD) atau `[2]` (tampil CMD) atau `[3]` (matikan auto-run).

---

## Panduan 3 — Linux / Armbian / STB (Otomatis Jalan saat Booting)

Cocok untuk mini PC / STB Armbian / Ubuntu Server tanpa Docker.

### Install 1 Perintah (Otomatis Install Node.js 20 LTS + Service `systemd`)
```bash
curl -fsSL https://raw.githubusercontent.com/vnzzgthb/remindo-tools-leads-raportmu-sgp/main/install-linux.sh | bash
```

Setelah selesai, aplikasi langsung aktif di **`http://<IP-SERVER>:3000`** dan otomatis hidup setiap kali perangkat di-restart.

**Perintah harian yang sering dipakai di Linux:**
```bash
nano ~/remindo-tools/.env              # ubah password / port
sudo systemctl restart remindo-tools   # wajib dijalankan setelah edit .env
sudo systemctl status remindo-tools    # cek apakah server sedang berjalan
sudo journalctl -u remindo-tools -f    # lihat log realtime (tekan Ctrl+C untuk keluar)
```

*(Jika ingin online pakai Cloudflare Tunnel di Linux: isi `CLOUDFLARE_TUNNEL_TOKEN=...` di `.env`, install `cloudflared`, lalu jalankan ulang `bash ~/remindo-tools/install-linux.sh` agar tunnel ikut otomatis nyala saat booting.)*

---

## Panduan 4 — Docker Compose Biasa / CasaOS

### Docker Compose Standar (1 Perintah)
```bash
git clone https://github.com/vnzzgthb/remindo-tools-leads-raportmu-sgp.git ~/remindo-tools && cd ~/remindo-tools && cp .env.example .env && docker compose up -d --build
```
Akses web: **`http://<IP-SERVER>:3000`** *(ubah `PORT=4000` di `.env` jika port `3000` sudah dipakai aplikasi lain)*.

> **Dengan Cloudflare Tunnel di Docker:** isi `CLOUDFLARE_TUNNEL_TOKEN=...` di `.env`, lalu jalankan:
> ```bash
> docker compose --profile cloudflare up -d --build
> ```

### CasaOS (Muncul Logo Remindo & Klik Ikon Langsung Terbuka)
1. **Jalankan di terminal CasaOS:**
   ```bash
   git clone https://github.com/vnzzgthb/remindo-tools-leads-raportmu-sgp.git /DATA/AppData/remindo-tools && cd /DATA/AppData/remindo-tools && cp .env.example .env && docker compose up -d --build
   ```
2. Container otomatis muncul di dashboard CasaOS beserta logo Remindo.
3. **Jika CasaOS diakses lewat domain** (agar klik ikon membuka `https://remindo.domainanda.com`, bukan `localhost:3000`):
   - Isi 3 baris ini di `/DATA/AppData/remindo-tools/.env`:
     ```env
     APP_SCHEME=https
     APP_HOSTNAME=remindo.domainanda.com
     APP_PORT_MAP=443
     ```
   - Lalu jalankan `cd /DATA/AppData/remindo-tools && docker compose up -d --force-recreate`.

---

## Panduan Pemula Setelah Berhasil Install

1. **Login sebagai Admin:** buka alamat web Anda → login dengan `admin` & password dari `.env`.
2. **Hubungkan WhatsApp:**
   - Klik menu **WhatsApp** di sidebar kiri.
   - Tunggu QR Code muncul → buka WhatsApp di HP → **Perangkat Tertaut → Tautkan Perangkat** → scan QR.
   - Status berubah menjadi **Terhubung**.
3. **Upload Data Excel:**
   - Klik tombol **Upload Excel** di kanan atas (atau pakai file contoh [`Database/Database.example.xlsx`](Database/Database.example.xlsx) yang berisi 100% data samaran).
   - Format sheet Excel yang didukung:
     - **Sheet `Data` (Debitur):** `acctno`, `nama`, `limit`, `bade`, `kol_Is`, `produk`, `tgl_jt_angs` (1–31), `hr_tgg`, `angsuran`, `total_tgg`, `Saldo_AGF1`, `Kecukupan_Saldo`, `Easy_Coll`, `nama_mks`, `CU_HPNO`.
     - **Sheet `Leads`:** `cifno`, `Nama Debitur`, `No HP`, `sgp_nama`/`PENGELOLA`, `Eligible_1`, `prod_1`, `Max Limit Eligible_1`, `Consent`, `Tindakan`.
4. **Membuat Akun untuk Pelanggan / Operator (Admin):**
   - Buka menu **Akun Operator** → klik **Tambah Operator** (atau **Buat Massal**).
   - Pilih **Level Akses Fitur** (`Full Akses`, `Penagihan & Leads`, atau `Broadcast Only`), isi **Masa Aktif** dalam hari (`0` = Lifetime), dan **Kuota Kirim / Hari** (`0` = Unlimited).
   - Berikan username & password ke user — tiap user akan scan QR WhatsApp-nya masing-masing dan punya ruang data sendiri.

---

## Cara Update Aplikasi (Data Aman)

Saat ada pembaruan fitur di GitHub, jalankan perintah sesuai platform Anda. **Semua data user, akun operator, database Excel, dan sesi WhatsApp tetap aman tidak terhapus.**

- **VPS / Docker / CasaOS:**
  ```bash
  cd ~/remindo-tools && git pull origin main && docker compose up -d --build
  ```
  *(Tips hemat disk VPS: jalankan `docker image prune -f && docker builder prune -f` sebulan sekali untuk menghapus sisa cache build lama.)*

- **Linux / Armbian (`systemd`):**
  ```bash
  cd ~/remindo-tools && git pull origin main && npm install --omit=dev && sudo systemctl restart remindo-tools
  ```

- **Windows (PowerShell):**
  ```powershell
  cd "$HOME\remindo-tools"; git pull origin main; npm install --omit=dev
  ```
  *(Tutup `start.bat` yang lama lalu klik 2x `start.bat` lagi.)*

---

## Cara Uninstall (Menghapus Aplikasi)

- **VPS / Docker / CasaOS:**
  ```bash
  # Hapus container & image (folder data tetap aman):
  cd ~/remindo-tools && docker compose down --rmi local

  # (Opsional) Hapus folder & seluruh data permanen:
  rm -rf ~/remindo-tools
  ```

- **Linux / Armbian:**
  ```bash
  # Hapus service saja (Database tetap aman):
  bash ~/remindo-tools/uninstall-linux.sh

  # Hapus total beserta seluruh folder & data:
  bash ~/remindo-tools/uninstall-linux.sh --purge
  ```

- **Windows (PowerShell):**
  ```powershell
  # Hentikan proses & hapus auto-start (Database tetap aman):
  powershell -ExecutionPolicy Bypass -File "$HOME\remindo-tools\uninstall-windows.ps1"

  # Hapus total beserta seluruh folder & data:
  powershell -ExecutionPolicy Bypass -File "$HOME\remindo-tools\uninstall-windows.ps1" -Purge
  ```

---

## Backup & Migrasi Server (Admin)

1. **Backup 1-Klik:** Login sebagai Admin → menu **Akun Operator** → klik **`Backup Data`** → tersimpan 1 file `remindo-backup-YYYY-MM-DD-HH-mm.json` berisi seluruh akun operator, data ruang kerja tiap user, template, pengaturan, dan riwayat.
2. **Pindah ke VPS Baru (Restore):** Install Remindo Tools di VPS baru → login Admin → menu **Akun Operator** → klik **`Restore Backup`** → pilih file `.json` tadi. Seluruh akun & data langsung kembali utuh.

---

## Daftar Pengaturan `.env`

| Variabel | Default | Keterangan |
|---|---|---|
| `PORT` | `3000` | Port HTTP di host (di Docker, ubah misal `4000` jika `3000` terpakai) |
| `HOST` | `0.0.0.0` | Interface bind (`127.0.0.1` khusus lokal saja) |
| `TZ` | `Asia/Jakarta` | Zona waktu jatuh tempo & cron |
| `AUTH_ENABLED` | `true` | Aktifkan halaman login (`false` = tanpa login, jangan pakai di publik) |
| `APP_USER` | `admin` | Username Admin Utama |
| `APP_PASS` | `remindo123` | Password Admin Utama (**WAJIB diganti!**) |
| `SESSION_TTL_MINUTES` | `60` | Masa aktif sesi login dalam menit (1 jam) |
| `WA_IDLE_MINUTES` | `30` | Hemat RAM: sesi WA idle >X menit otomatis `Standby` (auto-bangun saat dipakai) |
| `CLOUDFLARE_TUNNEL_TOKEN` | *(kosong)* | Opsional: token Cloudflare Tunnel (jika pakai `--profile cloudflare`) |
| `APP_SCHEME` / `APP_HOSTNAME` / `APP_PORT_MAP` | *(kosong)* | Opsional: arahkan klik ikon CasaOS ke domain HTTPS Anda |

*(Catatan: `SESSION_SECRET` otomatis dibuat permanen di `storage/.session_secret` — tidak perlu diatur manual.)*

---

## Troubleshooting (Solusi Masalah Umum)

| Masalah | Penyebab & Solusi |
|---|---|
| **Domain menampilkan `404 page not found`** | Container belum terhubung ke Traefik atau belum selesai start. Cek `docker ps` dan pastikan `docker-compose.override.yml` ada, lalu jalankan `docker compose up -d --force-recreate`. |
| **Domain error `Too many redirects`** | Di Cloudflare **SSL/TLS → Overview** pilih **`Flexible`** (untuk Traefik port 80) atau **`Full (strict)`** (jika pakai Caddy/SSL sendiri). |
| **Password di `.env` sudah diganti tapi masih pakai yang lama** | Container/service belum di-restart. Jalankan `docker compose up -d --force-recreate` (Docker) atau `sudo systemctl restart remindo-tools` (Linux). |
| **Muncul "Akun/IP dikunci sementara 5 menit"** | Salah memasukkan password 5x berturut-turut (proteksi anti brute-force). Tunggu 5 menit lalu login dengan password yang benar. |
| **WhatsApp otomatis keluar sendiri** | Akun baru saja di-login dari HP/browser lain (fitur keamanan Single-Device Lock). Cukup buka menu **WhatsApp** dan scan QR ulang 1x. |
| **QR Code tidak muncul / gagal kirim pesan** | Klik **Reset / QR Baru** di menu **WhatsApp**, tunggu 5 detik, lalu scan ulang. Cek log dengan `docker logs --tail 25 remindo-tools`. |
