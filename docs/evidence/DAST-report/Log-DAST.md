## Log Verifikasi Temuan DAST (OWASP ZAP) — Aplikasi PosTera

* **Target Pengujian:** Frontend React SPA (`http://localhost:5173`) & Backend Express.js (`http://localhost:8000`)
* **Tanggal:** 2 Desember 2026
* **Alat Uji:** OWASP ZAP 2.17.0 (Verifikasi Manual via Windows PowerShell `curl.exe` & Browser DevTools)

| Nomor | Temuan | Tingkat Risiko | Hasil Verifikasi | Status | Bukti |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | CSP: Failure to Define Directive with No Fallback (CWE-693) | Medium | Temuan ini terjadi ketika header `Content-Security-Policy` tidak mendefinisikan direktif yang tidak memiliki *fallback* ke `default-src` (seperti `frame-ancestors` dan `form-action`). Pada hasil `curl.exe -i http://localhost:8000/sitemap.xml` (status `HTTP/1.1 404 Not Found`), terbukti server Express hanya mengirimkan header `Content-Security-Policy: default-src 'none'` tanpa direktif `frame-ancestors` maupun `form-action`. | Valid (True Positive) | `docs/evidence/verifikasi-dast/dast-01-Failure to Define Directive with No Fallback.png` |
| | | | | | |
| 3 | Missing Anti-clickjacking Header (CWE-1021) | Medium | Temuan ini adalah kondisi ketika server tidak mengirimkan header keamanan untuk melarang halaman aplikasi **PosTera** dimuat di dalam elemen `<iframe>` milik situs web lain. Pada hasil `curl.exe -i http://localhost:5173` di atas (dari baris `HTTP/1.1 200 OK` hingga `Content-Length: 924`), terbukti tidak ada header `X-Frame-Options` maupun `Content-Security-Policy: frame-ancestors`. | Valid (True Positive) | `docs/evidence/verifikasi-dast/dast-03-missing-anti-clickjacking.png` |
| | | | | | |
| | | | | | |
| 6 | X-Content-Type-Options Header Missing (CWE-693) | Low | Temuan ini terjadi ketika server tidak mengirimkan header anti-MIME-sniffing `X-Content-Type-Options: nosniff`. Pada hasil `curl.exe -i http://localhost:5173/src/main.jsx` (status `HTTP/1.1 200 OK`, `Content-Type: text/javascript`) dan `curl.exe -i http://localhost:8000` (status `HTTP/1.1 200 OK`, `Content-Type: application/json; charset=utf-8`), terbukti tidak terdapat header `X-Content-Type-Options: nosniff` pada *response headers*. | Valid (True Positive) | `docs/evidence/verifikasi-dast/dast-06-x-content-type-options-missing.png` |
| | | | | | |