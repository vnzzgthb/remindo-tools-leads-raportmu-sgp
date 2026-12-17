<p align="center">
  <img src="public/logo.svg" alt="Remindo Tools Logo" width="72" height="72" />
</p>

# Remindo Tools — WhatsApp Collection & Sales Workspace

Aplikasi web self-hosted untuk tim penagihan & sales: membaca database Excel debitur/leads, memantau jatuh tempo, analitik portfolio, broadcast WhatsApp (teks & gambar/brosur), serta manajemen multi-akun **Admin Utama** dan **Operator**.

---

## Fitur Utama

- **Dashboard Penagihan Lengkap:** Kategori otomatis **Hari Ini**, **JT H+3**, **Overdue**, **Sulit Koleksi**, dan **Leads**.
- **Filter Pintar & Tabel Rapi:** Pencarian global lintas kolom + filter dropdown sesuai tab (**Produk**, **Pengelola**, **KOL**, **Eligible** untuk Leads), serta kolom tabel yang proporsional.
- **Multi-User (Admin Utama & Operator):** Buat akun Operator satuan atau massal (auto-generate / paste dari Google Form & Excel), atur masa aktif manual dalam hari (**`0` = Lifetime**), dan opsional batasi data per Pengelola.
- **Broadcast, Template & Anti-Kirim Dobel:** Placeholder dinamis (`{nama}`, `{produk}`, `{tgl}`, `{angsuran}`, `{tunggakan}`, `{hari_tunggak}`, `{kol}`, `{agen}`, `{limit}`), kirim gambar/brosur, Duplicate Guard harian, dan export laporan ke `.xlsx`.
- **Analitik & Grafik Interaktif:** Tren jatuh tempo & overdue, kolektibilitas (KOL 1–5), distribusi produk, dan performa per pengelola.
- **WhatsApp Web (Baileys) + Light/Dark Mode:** Scan QR langsung dari menu **WhatsApp**.

---

## Cara Install (1 Kali Command)

> Login awal setelah install: **Username:** `admin` · **Password:** `remindo123` (segera ubah di file `.env` atau environment container).

### 0. VPS Produksi — Rekomendasi Utama (Docker + Traefik + Cloudflare)

Paling stabil, ringan, dan cocok untuk jualan multi-user publik di VPS Ubuntu 24.04 / Debian 12. Cukup jalankan **1 perintah ini** (ganti `rmd.domainanda.com` dengan subdomain Anda):

```bash
curl -fsSL https://raw.githubusercontent.com/vnzzgthb/remindo-tools-leads-raportmu-sgp/main/install-vps-traefik.sh | bash -s rmd.domainanda.com
```

Script otomatis menginstall Docker (jika belum ada), memakai Traefik bawaan VPS atau menjalankan Traefik v3 baru secara otomatis, membuat `docker-compose.override.yml` ke network `traefik_default`, lalu membangun & menyalakan `remindo-tools`.

**Langkah setelah install selesai (30 detik):**
1. **Ubah password Admin di `.env`:**
   ```bash
   nano ~/remindo-tools/.env   # ubah APP_PASS, lalu simpan
   cd ~/remindo-tools && docker compose up -d --force-recreate
   ```
2. **Atur Cloudflare (`domainanda.com`):**
   - **DNS → Records:** tambah **Type `A`** · **Name `rmd`** · **IPv4 `<IP-VPS>`** · **Proxy: ON (Oranye / Proxied)**.
   - **SSL/TLS → Overview:** pilih mode **`Flexible`**.
3. **Kunci Firewall VPS:**
   ```bash
   sudo ufw allow OpenSSH && sudo ufw allow 80/tcp && sudo ufw allow 443/tcp && sudo ufw enable
   ```
4. Buka **`https://rmd.domainanda.com`**.

---

### 1. Linux / Armbian / Ubuntu / Debian (Otomatis Auto-Start saat Booting)

Cukup jalankan **1 perintah ini** di terminal — otomatis menginstall `git`, `curl`, `Node.js 20 LTS` (jika belum ada), clone repo, `npm install`, menyiapkan `.env` + database contoh, dan mendaftarkan service `systemd` agar otomatis hidup setiap booting:

```bash
curl -fsSL https://raw.githubusercontent.com/vnzzgthb/remindo-tools-leads-raportmu-sgp/main/install-linux.sh | bash
```

Akses web: **`http://<IP-SERVER>:3000`**

Perintah manajemen service Linux:
```bash
sudo systemctl status remindo-tools    # cek status
sudo systemctl restart remindo-tools   # restart setelah ubah .env
sudo journalctl -u remindo-tools -f    # lihat log realtime
```

---

### 2. Windows (Local)

Buka **PowerShell** lalu jalankan **1 perintah ini** — otomatis menginstall `Git` & `Node.js LTS` (via `winget` jika belum ada), clone repo ke `%USERPROFILE%\remindo-tools`, `npm install`, dan menyiapkan `.env` + database contoh:

```powershell
irm https://raw.githubusercontent.com/vnzzgthb/remindo-tools-leads-raportmu-sgp/main/install-windows.ps1 | iex
```

Setelah selesai, jalankan aplikasi:
```powershell
cd "$HOME\remindo-tools"
.\start.bat
```
Akses web: **`http://localhost:3000`**

> **Opsi Auto-Start di Windows (Opsional):** Klik 2x **`setup-windows-autorun.bat`** untuk memilih mode otomatis saat Windows booting (silent / tampil CMD) atau mode manual saja.

---

### 3. Docker & Docker Compose

Jalankan **1 perintah ini** di Linux / macOS / Windows (yang sudah terinstall Docker):

```bash
git clone https://github.com/vnzzgthb/remindo-tools-leads-raportmu-sgp.git remindo-tools && cd remindo-tools && docker compose up -d --build
```

Akses web: **`http://<IP-SERVER>:3000`**

Volume persisten (data aman saat restart/update):
- `./Database` → file `Database.xlsx` *(otomatis diisi contoh saat pertama kali jalan jika kosong)*
- `./auth_info_baileys` → sesi login WhatsApp
- `./storage` → `data.json`, `users.json`, `send-logs.json`

---

### 4. CasaOS (Dengan Logo App & Direct Launch ke Port 3000)

`docker-compose.yml` sudah dilengkapi metadata **`x-casaos`** (logo Remindo, `port_map: "3000"`, `scheme: http`, `index: /`, dan `healthcheck`) serta server Express langsung aktif tanpa menunggu koneksi WhatsApp agar tidak muncul error *"aplikasi tidak tersedia"*.

**Langkah 1 — Build image lokal di terminal CasaOS (1 perintah):**
```bash
git clone https://github.com/vnzzgthb/remindo-tools-leads-raportmu-sgp.git /DATA/AppData/remindo-tools && cd /DATA/AppData/remindo-tools && docker build -t remindo-tools:latest .
```

**Langkah 2 — Import ke CasaOS App Store:**
1. Buka Dashboard CasaOS → klik **App Store** → **Custom Install** → klik ikon **Import** (kanan atas).
2. Pilih / paste isi file [`docker-compose.yml`](docker-compose.yml) (hapus baris `build: .` jika CasaOS meminta hanya `image: remindo-tools:latest`, dan pastikan volume mengarah ke `/DATA/AppData/remindo-tools/...`).
3. Atur `APP_USER` & `APP_PASS` sesuai keinginan, lalu klik **Install**.
4. Ikon **Remindo Tools** beserta logonya akan muncul di beranda CasaOS dan langsung membuka `http://<IP-CASAOS>:3000` saat diklik.

> **Alternatif lebih cepat di CasaOS (via Terminal saja):** Jalankan `cd /DATA/AppData/remindo-tools && docker compose up -d --build` — container akan langsung jalan dan otomatis terdeteksi di dashboard CasaOS.
>
> **Jika CasaOS dibuka lewat Domain (agar klik ikon mengarah ke `https://remindo.domainanda.com`, bukan `localhost:3000`):**
> - **Lewat file `.env`:** tambahkan 3 baris ini di `.env` lalu `docker compose up -d --force-recreate`:
>   ```env
>   APP_SCHEME=https
>   APP_HOSTNAME=remindo.domainanda.com
>   APP_PORT_MAP=443
>   ```
> - **Atau langsung di CasaOS UI:** klik titik tiga pada ikon **Remindo Tools** → **Settings** → bagian **Web UI**, ubah protokol ke **`https://`**, isi domain **`remindo.domainanda.com`**, kosongkan port (atau isi `443`), lalu klik **Save**.

---

## Cara Update Aplikasi

**Database asli (`Database/Database.xlsx`), akun operator (`users.json`), riwayat (`data.json`), dan sesi WhatsApp (`auth_info_baileys/`) tetap aman dan tidak terhapus saat update.**

### Linux / Armbian (`systemd`)
```bash
cd ~/remindo-tools && git pull origin main && npm install --omit=dev && sudo systemctl restart remindo-tools
```

### Windows (PowerShell)
```powershell
cd "$HOME\remindo-tools"; git pull origin main; npm install --omit=dev
```
*(Tutup jendela `start.bat` lama lalu jalankan ulang `.\start.bat`.)*

### Docker Compose / CasaOS
```bash
cd /DATA/AppData/remindo-tools && git pull origin main && docker compose up -d --build
```
*(Ganti `/DATA/AppData/remindo-tools` dengan folder tempat Anda clone repo jika berbeda.)*

---

## Cara Uninstall

### Linux / Armbian
```bash
# Hentikan & hapus service systemd saja (folder & Database.xlsx tetap aman):
bash ~/remindo-tools/uninstall-linux.sh

# Atau hapus total beserta seluruh folder & datanya:
bash ~/remindo-tools/uninstall-linux.sh --purge
```

### Windows (PowerShell)
```powershell
# Hentikan proses & hapus auto-start saja (folder & Database.xlsx tetap aman):
powershell -ExecutionPolicy Bypass -File "$HOME\remindo-tools\uninstall-windows.ps1"

# Atau hapus total beserta seluruh folder & datanya:
powershell -ExecutionPolicy Bypass -File "$HOME\remindo-tools\uninstall-windows.ps1" -Purge
```

### Docker Compose / CasaOS
```bash
# Hentikan & hapus container + image (folder Database tetap aman):
cd /DATA/AppData/remindo-tools && docker compose down --rmi local

# Opsional: hapus seluruh folder & datanya:
rm -rf /DATA/AppData/remindo-tools
```
*(Di CasaOS UI, Anda juga bisa klik titik tiga pada ikon **Remindo Tools** → **Uninstall**.)*

---

## Persiapan & Format Database

Demi privasi, **database asli, akun operator, dan sesi WhatsApp otomatis diabaikan oleh `.gitignore`**. Repository hanya menyertakan [`Database/Database.example.xlsx`](Database/Database.example.xlsx) berisi **100% data dummy**.

### Cara Mengganti Database
- **Lewat Browser (Paling Mudah):** Login sebagai Admin → klik **Upload Excel** di kanan atas → pilih file `.xlsx` Anda.
- **Lewat Folder:** Salin file Excel Anda ke `Database/Database.xlsx`, lalu klik **Load Database.xlsx** di dashboard (atau via terminal: `curl -u admin:PasswordAnda -X POST http://localhost:3000/api/upload-database-auto`).

### Struktur Kolom Excel
- **Sheet `Data` (Debitur):** `acctno`, `nama`, `limit`, `bade`, `kol_Is`, `produk`, `tgl_jt_angs` (1–31), `hr_tgg`, `angsuran`, `total_tgg`, `Saldo_AGF1`, `Kecukupan_Saldo` (`Saldo Cukup` / `Saldo Kurang`), `Easy_Coll` (`Ya` / `Tidak`), `nama_mks`, `CU_HPNO` (`628xxx` / `08xxx`).
- **Sheet `Leads`:** `Kode Unit`, `Nama Unit`, `Nama Debitur`, `No HP`, `Leads Group`, `Eligible_1`, `prod_1`, `Max Limit Eligible_1`, `PENGELOLA`, `Tindakan`.

---

## Menghubungkan dengan Cloudflare Tunnel (Domain Sendiri)

1. Buat Tunnel di **Cloudflare Zero Trust → Networks → Tunnels → Create a tunnel (Cloudflared)**, lalu salin **Tunnel Token**.
2. Pada tab **Public Hostname**, tambahkan rute domain Anda ke:
   - **Windows / Linux lokal:** `HTTP` → `localhost:3000`
   - **Docker Compose:** `HTTP` → `remindo-tools:3000`
3. Isi `CLOUDFLARE_TUNNEL_TOKEN=...` di file `.env`:
   - **Linux:** jalankan ulang `bash ~/remindo-tools/install-linux.sh` agar `remindo-cloudflared.service` ikut auto-start saat booting.
   - **Windows:** klik 2x `start-cloudflare.bat`.
   - **Docker:** `docker compose --profile cloudflare up -d --build`.

---

## Konfigurasi Environment (`.env`)

| Variabel | Default | Keterangan |
|----------|---------|------------|
| `PORT` | `3000` | Port HTTP server |
| `HOST` | `0.0.0.0` | Interface bind (`127.0.0.1` untuk lokal saja) |
| `TZ` | `Asia/Jakarta` | Zona waktu jadwal jatuh tempo & cron |
| `DATA_DIR` | *(folder root)* | Folder `data.json`, `users.json`, `send-logs.json` (`/app/storage` di Docker) |
| `AUTH_ENABLED` | `true` | Aktifkan halaman login (`false` untuk menonaktifkan) |
| `APP_USER` | `admin` | Username Admin Utama |
| `APP_PASS` | `remindo123` | Password Admin Utama (**segera ganti!**) |
| `SESSION_TTL_MINUTES` | `60` | Durasi sesi login (menit) sebelum otomatis meminta login ulang |
| `WA_IDLE_MINUTES` | `30` | Hemat RAM: sesi WA idle lebih dari X menit otomatis Standby (bangun otomatis saat dipakai) |
| `CLOUDFLARE_TUNNEL_TOKEN` | *(kosong)* | Token Cloudflare Tunnel (opsional) |

---

## Troubleshooting

- **Docker / CasaOS "Aplikasi tidak tersedia":** Pastikan container berstatus `healthy` (`docker ps`). Cek log dengan `docker logs remindo-tools`. Jika port `3000` bentrok, ubah `"3000:3000"` di `docker-compose.yml` menjadi `"3001:3000"` dan ubah `port_map: "3001"`.
- **QR Code tidak muncul / WA gagal terhubung:** Buka menu **WhatsApp** → klik **Reset / QR Baru**, atau hapus isi folder `auth_info_baileys` lalu restart.
- **Data kosong saat pertama kali buka:** Klik tombol **Load Database.xlsx** di kanan atas (atau upload file `.xlsx` Anda via **Upload Excel**).
