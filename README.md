# Production & Cutting Monitoring Dashboard — Ungaran Sari Garment (USG)

Aplikasi web monitoring hasil aktual produksi dan upload data cutting per section menggunakan **React (Vite + Tailwind CSS + Recharts + SheetJS)** dan **Laravel REST API (Sanctum) + MySQL (Laragon)**.

## Fitur Utama
1. **Production Dashboard USG (8 Section)**:
   - Kartu KPI real-time per section dengan satuan dinamis (**Spreading** dalam `Yds`, **Cutting, Numbering, Fuse, Repinning, Check and Replace, Loading, Sewing** dalam `Pcs`), persentase selisih terhadap target, dan *mini sparkline*.
   - **Grafik Perkembangan Produksi** per jam (`07:00–19:00`) serta filter `Hari Ini`, `7 Hari`, `30 Hari`, `Tanggal`, dan `Shift`.
   - **Ringkasan Produksi**: perbandingan Aktual vs Target dengan progress bar pencapaian.
2. **Login Wajib & Hak Akses Terkunci per Leader Section (RBAC)**:
   - Setiap **Leader Section** wajib login terlebih dahulu dan **hanya dapat mengisi, mengunggah, atau menghapus data untuk section yang dipimpinnya** (divalidasi di Frontend React dan Backend Laravel API).
3. **Upload Excel/CSV (`.xlsx`, `.xls`, `.csv`) & Input Manual**:
   - Download template Excel per section (mencakup **No. PO, Style, No. LOT, Nama Panel, Size, Qty Aktual, Qty Defect, Catatan Defect/Status Perbaikan** untuk Spesial Proses / Check & Replace, dan **Line Sewing**).
   - Preview data sebelum konfirmasi upload + **Riwayat Upload dengan Rollback**.
4. **Laporan & Export Excel**:
   - Filter per Tanggal, Shift, Section, atau cari No. PO / No. LOT / Panel / Defect, lalu export langsung ke `.xlsx`.
5. **Pengaturan (Admin / PPIC)**:
   - Kelola Target Produksi Harian per Section & Shift, Master Cutting Order (PO), dan Akun Leader.

---

## Cara Menjalankan di Laragon (Windows)

### 1. Siapkan Database MySQL di Laragon
1. Buka **Laragon** lalu klik **Start All** (pastikan MySQL berjalan di port `3306`).
2. Buat database baru bernama `usg_cutting_monitoring` (lewat HeidiSQL / phpMyAdmin / terminal MySQL):
   ```sql
   CREATE DATABASE IF NOT EXISTS usg_cutting_monitoring;
   ```
3. Sesuaikan `backend/.env` jika password MySQL Laragon kamu bukan kosong (`DB_PASSWORD=`).

### 2. Jalankan Migrasi, Seeder & Server Laravel (Backend)
Buka terminal di folder `backend`:
```powershell
cd backend
php artisan migrate --seed
php artisan serve
```
Backend API akan berjalan di `http://127.0.0.1:8000`.

### 3. Jalankan Frontend React (Vite)
Buka terminal kedua di folder `frontend`:
```powershell
cd frontend
npm run dev
```
Buka browser ke `http://localhost:5173`.

---

## Akun Demo Bawaan (Password Semua Akun: `password123`)

| Role | Email | Hak Akses Update Data |
| :--- | :--- | :--- |
| **Admin / PPIC** | `admin@usg.co.id` | Semua Section + Target + Master PO + Akun |
| **Leader Spreading** | `spreading@usg.co.id` | Khusus **Spreading** (`Yds`) |
| **Leader Cutting** | `cutting@usg.co.id` | Khusus **Cutting** (`Pcs`, per Panel & No. LOT) |
| **Leader Numbering** | `numbering@usg.co.id` | Khusus **Numbering** |
| **Leader Fuse** | `fuse@usg.co.id` | Khusus **Fuse** (Gosok / Fusing) |
| **Leader Repinning** | `repinning@usg.co.id` | Khusus **Repinning** |
| **Leader Check & Replace** | `special@usg.co.id` | Khusus **Check and Replace** (Spesial Proses Defect) |
| **Leader Loading** | `loading@usg.co.id` | Khusus **Loading** |
| **Leader Sewing** | `sewing@usg.co.id` | Khusus **Sewing** |
| **Viewer / Management** | `viewer@usg.co.id` | Read-Only (hanya lihat dashboard & laporan) |
