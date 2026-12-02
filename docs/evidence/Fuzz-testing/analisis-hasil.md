# Hasil Pengujian Fuzzing Aplikasi PosTera

Dokumentasi hasil pelaksanaan *fuzzing* menggunakan **OWASP ZAP Fuzzer** dengan sumber *wordlist* bawaan **`File Fuzzers > jbrofuzz`** pada dua titik input berbeda aplikasi **PosTera** pada tanggal **2 Desember 2026**.

---

## 1. Pengujian Input 1: Endpoint Login (`POST /api/auth/login`)

* **Metode & Sumber Payload:** OWASP ZAP Fuzzer — **`File Fuzzers` $\rightarrow$ `jbrofuzz`** (vektor *SQL Injection*)

### a. Input yang Diuji

* **Sumber Log:** `fuzz-testing-1.csv`
* **Endpoint:** `POST http://localhost:8000/api/auth/login`
* **Titik Injeksi (*Fuzz Location*):** Parameter input pada *request body* JSON (`email` dan `password`), diawali 1 *request* normal sebagai *baseline* (`Task ID 0`, status `401 Unauthorized`, RTT `782 ms`, *request body* `53 bytes`, *response body* `47 bytes`) dan dilanjutkan **9 *request* fuzzed** (`Task ID 1`–`9`).

### b. Data Pengujian (Payload `jbrofuzz`)
Pengujian mengambil 9 variasi payload dari direktori **`File Fuzzers > jbrofuzz`** yang berfokus pada vektor **SQL Injection** dan input pendek non-email:
* **SQL Injection (7 payload):**
  * Tautologi & manipulasi tanda kutip: `1'1`, `1 and 1=1`, `1 or 1=1`, `1' or '1'='1`
  * Eksekusi prosedur & enumerasi database: `1 exec sp_ (or exec xp_)`, `1 and user_name() = 'dbo'`, `1' and 1=(select count(*) from tablenames); --`
* **Nilai Numerik & Karakter Tunggal (2 payload):** `1`, `a`

### c. Respons Aplikasi

| Kode Status HTTP | Jumlah Request | Persentase | Ukuran Response Body | Perilaku Aplikasi |
| :--- | :---: | :---: | :---: | :--- |
| **`400 Bad Request`** *(Validasi Skema)* | **5** | **55,6%** | `46 bytes` | Payload `1`, `1'1`, `1 exec sp_...`, `1 and 1=1`, dan `a` (`Task ID 1, 2, 3, 4, 6`) langsung ditolak oleh validasi format input JSON. |
| **`429 Too Many Requests`** *(Rate Limiter)* | **4** | **44,4%** | `77 bytes` | Payload SQLi lanjutan (`Task ID 5, 7, 8, 9`) diblokir otomatis oleh *rate limiter* akibat pengiriman beruntun dalam waktu singkat. |
| **`500 Internal Server Error`** | **0** | **0,0%** | — | Tidak terjadi *unhandled exception* maupun *server crash*. |

### d. Analisis Hasil
* **Pertahanan Berlapis SQL Injection Berjalan Efektif:** Seluruh variasi vektor SQLi dari `jbrofuzz`—termasuk *sub-query* (`select count(*)`) dan pemanggilan prosedur (`exec sp_`)—tertahan di lapisan validasi format (`400 Bad Request`) sebelum mencapai *query* database, sementara sisanya diblokir *rate limiter* (`429 Too Many Requests`).
* **Konsistensi Format Respons Error:** Seluruh respons penolakan memiliki ukuran *body* yang seragam dan ringkas (`46 bytes` untuk `400` dan `77 bytes` untuk `429`) tanpa membocorkan struktur tabel maupun jenis database yang digunakan.
* **Verifikasi Flag `Reflected` (`Task ID 6` — *False Positive*):** OWASP ZAP memberi tanda `Reflected` pada payload `[a]` semata karena karakter `"a"` muncul kembali di dalam teks pesan error JSON berukuran `46 bytes`. Dengan kolom `Highest Alert` kosong dan tipe konten `application/json`, temuan ini merupakan **False Positive** (bukan celah XSS).

---

## 2. Pengujian Input 2: Endpoint Komentar Artikel (`POST /api/articles/16/comments`)

* **Sumber Log:** `fuzz-testing-2.csv`
* **Metode & Sumber Payload:** OWASP ZAP Fuzzer — **`File Fuzzers` $\rightarrow$ `jbrofuzz`** (vektor *Cross-Site Scripting / XSS*)

### a. Input yang Diuji
* **Endpoint:** `POST http://localhost:8000/api/articles/16/comments`
* **Titik Injeksi (*Fuzz Location*):** Field isi komentar (`content`) pada *request body* JSON menggunakan sesi pengguna aktif. Pengujian diawali 1 *request* komentar valid sebagai *baseline* (`Task ID 0`, status `201 Created`, RTT `1.090 ms`, *request body* `26 bytes`, *response body* `127 bytes`) diikuti **9 *request* fuzzed** (`Task ID 1`–`9`).

### b. Data Pengujian (Payload `jbrofuzz`)
Pengujian mengirimkan **8 variasi payload unik** (total 9 *request*, dengan payload `</title><script>alert(1)</script>` diuji 2 kali) dari koleksi **`File Fuzzers > jbrofuzz`** kategori **XSS**:
* **Stored XSS Berbasis Tag `<script>` & *Event Breakout* (6 variasi):**
  * `<script>alert('xss')</script>` (`Task ID 1`)
  * `<script>alert(string.fromcharcode(88,83,83))</script>` (`Task ID 2`)
  * `</title><script>alert(1)</script>` (`Task ID 3` & `7`)
  * `'> <script>alert(3)</script>` (`Task ID 4`)
  * `` `> <script>alert(5)</script> `` (`Task ID 5`)
  * `> <script>alert(4)</script>` (`Task ID 6`)
* **Karakter Khusus & Pemecah Sintaks JSON (2 variasi):**
  * `<<script>alert("xss");//<</script>` (`Task ID 8`)
  * `>"'` (`Task ID 9`)

### c. Respons Aplikasi

| Kode Status HTTP | Jumlah Request | Persentase | Ukuran Response Body | Perilaku Aplikasi |
| :--- | :---: | :---: | :---: | :--- |
| **`400 Bad Request`** *(Validasi / Sanitasi XSS)* | **7** | **77,8%** | `45 bytes` | Seluruh payload `<script>` yang valid secara sintaks JSON (`Task ID 1`–`7`) lolos *body parser*, lalu ditolak oleh validasi/sanitasi input komentar sebelum disimpan ke database. |
| **`400 Bad Request`** *(Syntax Error JSON)* | **2** | **22,2%** | `1.276–1.278 bytes` | Payload berkarakter kutip ganda `"` tanpa *escape* (`Task ID 8` & `9`) mematahkan format JSON sehingga langsung ditolak oleh *middleware* `express.json()`. |
| **`201 Created` / `500 Internal Server Error`** | **0** | **0,0%** | — | Tidak ada payload XSS yang tersimpan (*Stored XSS* gagal) dan tidak terjadi *server crash*. |

### d. Analisis Hasil
* **Mitigasi Stored XSS Terbukti Efektif:** Pengujian pada endpoint komentar menguji langsung lapisan validasi konten terhadap 9 variasi injeksi `<script>` dari `jbrofuzz`. Server menolak 100% payload (`400 Bad Request`, `45 bytes`) sehingga tidak ada skrip berbahaya yang tersimpan di database maupun dirender ke pengguna lain.
* **Tidak Ada Indikasi Kerentanan:** Kolom `Highest Alert` dan `State` pada seluruh baris hasil pemindaian bersih, menandakan respons penolakan tidak memantulkan kembali payload mentah ke dalam konteks HTML.
* **Rekomendasi Perbaikan (*Hardening*):** Pada 2 *request* dengan tanda kutip ganda mentah (`Task ID 8` dan `9`), *parser* bawaan Express mengembalikan respons error berukuran `1.276–1.278 bytes`. Sebagai tindak lanjut, server disarankan menambahkan *custom JSON error-handling middleware* agar error sintaks JSON tetap mengembalikan respons JSON ringkas tanpa detail internal *parser*.