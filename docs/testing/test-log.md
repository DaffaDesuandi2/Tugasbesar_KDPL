# Hasil Pengujian dan Test Log Aplikasi PosTera

Dokumentasi hasil eksekusi dari 25 *test case* keamanan (`TC-01` s.d. `TC-25`) sesuai pembagian penguji silang pada `test-plan.md`.

> **Catatan:**  
> - Gunakan status `LULUS` (*Passed*), `GAGAL → F-xx` (*Failed*, sertakan ID temuan), atau `BELUM DIUJI` (*Not Tested*).  
> - Simpan file bukti di folder `docs/evidence/bukti-test-log/` (misalnya `evidence/bukti-test-log/tc16-get-users.png`), dan pastikan data sensitif (*password*, *token*, *session ID*) **disamarkan/di-blur** sebelum dicantumkan di laporan atau PPT.

---

### Tabel Hasil Eksekusi (Test Log)

| ID | Tanggal / penguji | Versi (commit) | Hasil aktual | Status | Bukti |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **TC-01** | | | | | |
| **TC-02** | | | | | |
| **TC-03** | | | | | |
| **TC-04** | | | | | |
| **TC-05** | | | | | |
| **TC-06** | | | | | |
| **TC-07** | | | | | |
| **TC-08** | | | | | |
| **TC-09** | | | | | |
| **TC-10** | | | | | |
| **TC-11** | | | | | |
| **TC-12** | | | | | |
| **TC-13** | | | | | |
| **TC-14** | | | | | |
| **TC-15** | | | | | |
| **TC-16** | 02/12/2026, Arsa & Ragil | `9478369` | Cookie `postera_session` (`HttpOnly`, `SameSite=Lax`) dan `postera_csrf` aktif; `GET /api/admin/users` mengembalikan HTTP 200 OK berisi daftar pengguna tanpa kolom `password_hash` maupun token sesi; `PATCH /api/admin/users/:id/status` (`{"is_active": false}`) berhasil (HTTP 200) dan tercatat di `audit_logs` dengan `action: TOGGLE_USER_STATUS`. | **LULUS** | `evidence/bukti-test-log/tc16-get-users.png`, `evidence/bukti-test-log/tc16-status-user.png`, `evidence/bukti-test-log/tc16-audit-log.png` |
| **TC-17** | 02/12/2026, Arsa & Ragil | `9478369` | Request `GET /api/admin/users` dan `PATCH /api/admin/users/:id/status` memakai sesi `user_b` (`mahasiswa`) ditolak HTTP 403 Forbidden; request `PATCH /api/admin/users/274/status` memakai sesi `admin_uji` tanpa header `x-csrf-token` ditolak HTTP 403 Forbidden (`"Akses ditolak: Token CSRF tidak valid atau tidak ditemukan."`). | **LULUS** | `evidence/bukti-test-log/tc17-mahasiswa-403.png`, `evidence/bukti-test-log/tc17-admin-tanpa-csrf-403.png` |
| **TC-18** | 02/12/2026, Arsa & Andre | `9478369` | Request `PATCH` dengan sesi & token CSRF `admin_uji` valid untuk ID batas/salah (`0`, `-1`, `abc`), `is_active` non-boolean (`"false"`), dan body kosong (`{}`) seluruhnya ditolak HTTP 422 Unprocessable Entity; ID tidak ditemukan (`999999`) ditolak HTTP 404 Not Found. | **LULUS** | `evidence/bukti-test-log/tc18.png` |
| **TC-19** | 02/12/2026, Arsa & Andre | `9478369` | Request `PATCH /api/admin/users/274/status` ke ID milik `admin_uji` sendiri dengan body `{"is_active": false}` ditolak HTTP 400 Bad Request (`"Operasi ditolak: Admin tidak diizinkan untuk menonaktifkan akunnya sendiri demi mencegah penguncian sistem (system lockout)."`), sehingga akun Admin tetap aktif. | **LULUS** | `evidence/bukti-test-log/tc19.png` |
| **TC-20** | 02/12/2026, Arsa & Ragil | `9478369` | Percobaan login `user_a` saat status `is_active = false` ditolak server; setelah status diaktifkan kembali (`is_active = true`), `user_a` berhasil login dan kedua perubahan tercatat pada `audit_logs`. | **LULUS** | `evidence/bukti-test-log/tc20.png` |
| **TC-21** | | | | | |
| **TC-22** | | | | | |
| **TC-23** | | | | | |
| **TC-24** | | | | | |
| **TC-25** | | | | | |