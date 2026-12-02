## Log Verifikasi Temuan DAST (OWASP ZAP) — Aplikasi PosTera

* **Target Pengujian:** Frontend React SPA (`http://localhost:5173`) & Backend Express.js (`http://localhost:8000`)
* **Tanggal:** 2 Desember 2026
* **Alat Uji:** OWASP ZAP 2.17.0 (Verifikasi Manual via Windows PowerShell `curl.exe` & Browser DevTools)

| Nomor | Temuan | Tingkat Risiko | Hasil Verifikasi | Status | Bukti |
| :--- | :--- | :--- | :--- | :--- | :--- |
| | | | | | |
| | | | | | |
| 3 | Missing Anti-clickjacking Header (CWE-1021) | Medium | Temuan ini adalah kondisi ketika server tidak mengirimkan header keamanan untuk melarang halaman aplikasi **PosTera** dimuat di dalam elemen `<iframe>` milik situs web lain. Pada hasil `curl.exe -i http://localhost:5173` di atas (dari baris `HTTP/1.1 200 OK` hingga `Content-Length: 924`), terbukti tidak ada header `X-Frame-Options` maupun `Content-Security-Policy: frame-ancestors`. | Valid (True Positive) | `docs/evidence/verifikasi-dast/dast-03-missing-anti-clickjacking.png` |
| | | | | | |
| | | | | | |
| | | | | | |
| | | | | | |