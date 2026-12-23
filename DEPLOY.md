# Panduan Deploy Gratis — USG Cutting Monitoring System (Dress 2)

Arsitektur deploy gratis (tanpa kartu kredit):
- **Database MySQL**: [TiDB Cloud](https://tidbcloud.com/) *(Starter / Free — 5 GB, tidak sleep)*
- **Backend Laravel API**: [Render.com](https://render.com/) *(Free Web Service via Docker)*
- **Frontend React (Vite)**: [Vercel](https://vercel.com/) *(Hobby / Free)*

---

## Langkah 1 — Upload Proyek ke GitHub

1. Buat repository baru di [github.com/new](https://github.com/new) (boleh **Private** atau **Public**), misal nama: `usg-cutting-monitoring`. **Jangan** centang README / .gitignore (biarkan kosong).
2. Buka PowerShell di folder proyek:
   ```powershell
   cd "C:\Users\RYAN AKBAR\.gemini\antigravity\scratch\usg-cutting-monitoring"
   git init
   git add .
   git commit -m "Initial deploy: USG Cutting Monitoring Dress 2"
   git branch -M main
   git remote add origin https://github.com/USERNAME_KAMU/usg-cutting-monitoring.git
   git push -u origin main
   ```

> File `.gitignore` sudah disiapkan sehingga `.env`, `vendor/`, dan `node_modules/` **tidak ikut ter-upload**.

---

## Langkah 2 — Buat Database MySQL Gratis di TiDB Cloud

1. Daftar / login di [tidbcloud.com](https://tidbcloud.com/) (bisa pakai akun Google / GitHub).
2. Klik **Create Cluster** → pilih **Starter (Free)** → pilih region terdekat (**Singapore**) → klik **Create**.
3. Setelah cluster aktif, klik **Connect** → pilih tab **General** → klik **Generate Password** dan **salin 5 informasi ini**:
   - `Host` (contoh: `gateway01.ap-southeast-1.prod.aws.tidbcloud.com`)
   - `Port` (`4000`)
   - `User` (contoh: `2xAbCdEfGh.root`)
   - `Password` (password yang baru dibuat)
   - `Database` (`test` — atau buat database baru bernama `usg_cutting_monitoring` di SQL Editor TiDB: `CREATE DATABASE usg_cutting_monitoring;`)

---

## Langkah 3 — Deploy Backend Laravel ke Render.com

1. Daftar / login di [render.com](https://render.com/) pakai akun GitHub.
2. Klik **New +** → pilih **Web Service** → hubungkan repository `usg-cutting-monitoring`.
3. Isi pengaturan dasar:
   - **Name**: `usg-cutting-api`
   - **Region**: `Singapore`
   - **Branch**: `main`
   - **Root Directory**: `backend`
   - **Language / Runtime**: `Docker` *(otomatis mendeteksi `backend/Dockerfile`)*
   - **Instance Type**: `Free`
4. Masuk ke bagian **Environment Variables**, lalu tambahkan variabel berikut:

| Key | Value |
| --- | --- |
| `APP_NAME` | `USG Cutting Monitoring` |
| `APP_ENV` | `production` |
| `APP_DEBUG` | `false` |
| `APP_KEY` | *(salin dari `backend/.env` lokal atau generate baru dengan `php artisan key:generate --show`)* |
| `APP_TIMEZONE` | `Asia/Jakarta` |
| `LOG_CHANNEL` | `stderr` |
| `DB_CONNECTION` | `mysql` |
| `DB_HOST` | *(Host dari TiDB Cloud)* |
| `DB_PORT` | `4000` |
| `DB_DATABASE` | `usg_cutting_monitoring` *(atau `test`)* |
| `DB_USERNAME` | *(User dari TiDB Cloud)* |
| `DB_PASSWORD` | *(Password dari TiDB Cloud)* |
| `MYSQL_ATTR_SSL_CA` | `/etc/ssl/certs/ca-certificates.crt` |
| `SESSION_DRIVER` | `array` |
| `CACHE_STORE` | `file` |
| `CORS_ALLOWED_ORIGINS` | `*` |

5. Klik **Deploy Web Service**.
   - Docker akan otomatis menjalankan `php artisan migrate --force` dan `php artisan db:seed --force` saat pertama kali jalan!
6. Tunggu status menjadi **Live**, lalu catat URL backend-nya (contoh: `https://usg-cutting-api.onrender.com`).
   - Cek di browser: buka `https://usg-cutting-api.onrender.com/api/meta` → jika muncul JSON daftar section (`Spreading`, `Cutting`, dst.), berarti Backend + Database **SUKSES**!

---

## Langkah 4 — Deploy Frontend React ke Vercel

1. Daftar / login di [vercel.com](https://vercel.com/) pakai akun GitHub.
2. Klik **Add New...** → **Project** → Import repository `usg-cutting-monitoring`.
3. Isi pengaturan:
   - **Framework Preset**: `Vite`
   - **Root Directory**: klik **Edit** → pilih `frontend`
4. Buka bagian **Environment Variables** dan tambahkan:

| Name | Value |
| --- | --- |
| `VITE_API_URL` | `https://usg-cutting-api.onrender.com/api` *(ganti sesuai URL Render-mu + `/api`)* |

5. Klik **Deploy** → tunggu ~1 menit sampai selesai!

---

## Akun Default Setelah Deploy

| Role | PIN Default |
| --- | --- |
| Admin Sistem | `1000` |
| Petugas WIP & Plan Cut (PPIC) | `2000` |
| Petugas Input Cutting (Semua Section) | `3000` |
| Viewer / Management | `9000` |

> Setelah web online aktif, login pakai PIN PPIC (`2000`) lalu unggah kembali file Excel/ODS **Plan Cut** & **WIP** untuk langsung mengisi target dan jadwal potong di server online!
