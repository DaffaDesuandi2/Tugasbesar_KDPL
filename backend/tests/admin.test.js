/**
 * ============================================================================
 * PENGUJIAN KEAMANAN OTOMATIS (AUTOMATED SECURITY TEST) - MODUL MANAJEMEN ADMIN
 * Diselaraskan dengan 5 Test Case pada docs/testing/test-cases.md (TC-16 s.d. TC-20)
 * ============================================================================
 */

import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert';
import app from '../server.js';
import { initDatabase, pool } from '../database.js';
import { hashPassword } from '../security.js';

let server; // Menyimpan instance HTTP server Express selama pengujian berlangsung
let baseUrl; // Alamat URL lokal dinamis (mis. http://127.0.0.1:54321)

// 1. SETUP AWAL: Dijalankan 1 kali sebelum seluruh test case dimulai
before(async () => {
  await initDatabase(); // Pastikan seluruh tabel & constraint database sudah tersedia
  await new Promise((resolve) => {
    // Port 0 meminta OS memilih port acak yang sedang kosong agar tidak bentrok dengan server dev (port 8000)
    server = app.listen(0, () => {
      const port = server.address().port; // Ambil nomor port acak yang diberikan OS
      baseUrl = `http://127.0.0.1:${port}`; // Susun base URL untuk dipakai seluruh request fetch()
      resolve(); // Tandai setup selesai agar test runner bisa lanjut
    });
  });
});

// 2. TEARDOWN: Dijalankan 1 kali setelah seluruh test case selesai
after(async () => {
  if (server) {
    // Tutup server Express agar port dilepas kembali
    await new Promise((resolve) => server.close(resolve));
  }
  await pool.end(); // Tutup semua koneksi PostgreSQL agar proses terminal tidak menggantung
});

// 3. ISOLASI DATA: Dijalankan ulang sebelum SETIAP test() agar data antar-test tidak saling mencemari
beforeEach(async () => {
  // Urutan DELETE wajib dari tabel anak ke induk karena ada Foreign Key menuju tabel users
  await pool.query('DELETE FROM audit_logs');
  await pool.query('DELETE FROM sessions');
  await pool.query('DELETE FROM users');
});

/**
 * HELPER: createUserAndSession
 * Membuat akun uji & sesi aktif langsung di DB agar test tidak bergantung pada alur register/login.
 */
async function createUserAndSession({ name, email, password, role = 'mahasiswa', isActive = true }) {
  const pwdHash = await hashPassword(password); // Hash password dengan bcrypt sesuai SR-AUTH-01
  // Parameterized query ($1..$5) mencegah SQL Injection dan RETURNING langsung mengembalikan baris yang baru dibuat
  const userRes = await pool.query(
    `INSERT INTO users (name, email, password_hash, role, is_active, failed_login_attempts, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, 0, NOW(), NOW())
     RETURNING id, name, email, role, is_active`,
    [name, email, pwdHash, role, isActive]
  );
  const user = userRes.rows[0]; // Ambil objek user hasil INSERT

  // Generate ID sesi acak unik: toString(36) mengubah angka acak ke huruf+angka (base-36), slice(2) membuang "0."
  const sessionId = `test_sess_${Math.random().toString(36).slice(2)}_${Date.now()}`;
  // Masa berlaku sesi diset 24 jam ke depan (dalam milidetik)
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

  // Simpan sesi ke tabel sessions agar dikenali oleh middleware authenticateUser
  await pool.query(
    `INSERT INTO sessions (session_id, user_id, expires_at, created_at)
     VALUES ($1, $2, $3, NOW())`,
    [sessionId, user.id, expiresAt]
  );

  return { user, sessionId };
}

/**
 * HELPER: getCsrfToken
 * Mengambil pasangan token CSRF untuk mekanisme Double Submit Cookie:
 * request mutasi (POST/PATCH/DELETE) wajib mengirim token sama di header x-csrf-token dan cookie postera_csrf.
 */
async function getCsrfToken() {
  const res = await fetch(`${baseUrl}/api/auth/csrf-token`); // Minta token CSRF baru dari backend
  const data = await res.json(); // Ambil nilai token dari JSON respons

  const setCookie = res.headers.get('set-cookie') || ''; // Baca header Set-Cookie dari respons server
  // Regex /postera_csrf=([^;]+)/ mengekstrak nilai cookie postera_csrf sebelum tanda ';' pertama
  const match = setCookie.match(/postera_csrf=([^;]+)/);
  const token = data.csrfToken;
  // Jika Set-Cookie ada, gunakan nilainya; jika tidak, susun manual dari token JSON
  const cookieHeader = match ? `postera_csrf=${match[1]}` : `postera_csrf=${token}`;

  return { token, cookieHeader };
}

/**
 * HELPER: patchUserStatus
 * Membungkus request PATCH /api/admin/users/:id/status agar lebih ringkas.
 * Parameter { sessionId, csrf } opsional supaya bisa menguji skenario tanpa login atau tanpa token CSRF.
 */
function patchUserStatus(userId, body, { sessionId, csrf } = {}) {
  const headers = { 'Content-Type': 'application/json' }; // Beri tahu Express bahwa body berformat JSON
  if (sessionId) headers['Authorization'] = `Bearer ${sessionId}`; // Sisipkan token sesi jika disediakan
  if (csrf) {
    headers['x-csrf-token'] = csrf.token; // Header CSRF untuk diverifikasi middleware verifyCsrfToken
    headers['Cookie'] = csrf.cookieHeader; // Cookie CSRF pasangan dari header di atas
  }

  return fetch(`${baseUrl}/api/admin/users/${userId}/status`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify(body) // Ubah objek JS menjadi string JSON sebelum dikirim lewat HTTP
  });
}

// ----------------------------------------------------------------------------
// TC-16 (Positif): Lihat daftar user tanpa kebocoran password_hash & toggle status -> audit_logs
// ----------------------------------------------------------------------------
test('TC-16 (Positif): Admin melihat daftar user tanpa password_hash, menonaktifkan user, dan tercatat di audit_logs', async () => {
  const csrf = await getCsrfToken(); // Ambil token CSRF valid untuk request PATCH
  const { sessionId: adminSessionId } = await createUserAndSession({
    name: 'Admin Uji',
    email: 'admin@postera.ac.id',
    password: 'AdminPassword123!',
    role: 'admin',
    isActive: true
  });
  const { user: studentUser } = await createUserAndSession({
    name: 'User A',
    email: 'user_a@student.itera.ac.id',
    password: 'StudentPassword123!',
    role: 'mahasiswa',
    isActive: true
  });

  // 1. Kirim GET /api/admin/users dengan sesi Admin yang sah
  const listRes = await fetch(`${baseUrl}/api/admin/users`, {
    headers: { Authorization: `Bearer ${adminSessionId}` }
  });
  assert.strictEqual(listRes.status, 200); // Ekspektasi: HTTP 200 OK

  const listData = await listRes.json();
  assert.strictEqual(listData.total, 2); // Total harus 2 user (1 admin + 1 mahasiswa)
  assert.strictEqual(Array.isArray(listData.users), true); // Pastikan properti users berbentuk array
  for (const u of listData.users) {
    // KRITIS (SR-CONF-01): password_hash harus undefined (tidak ikut diselect/dikirim ke client)
    assert.strictEqual(u.password_hash, undefined, 'password_hash tidak boleh bocor pada respons API');
    // Pastikan field profil non-sensitif tetap ada
    assert.ok(u.id && u.name && u.email && u.role);
  }

  // 2. Kirim PATCH untuk menonaktifkan user_a (is_active: false)
  const patchRes = await patchUserStatus(studentUser.id, { is_active: false }, { sessionId: adminSessionId, csrf });
  assert.strictEqual(patchRes.status, 200); // Ekspektasi: HTTP 200 OK

  const patchData = await patchRes.json();
  assert.strictEqual(patchData.user.is_active, false); // Respons JSON harus mengonfirmasi is_active = false

  // Verifikasi langsung ke PostgreSQL apakah kolom is_active benar-benar berubah
  const dbCheck = await pool.query('SELECT is_active FROM users WHERE id = $1', [studentUser.id]);
  assert.strictEqual(dbCheck.rows[0].is_active, false);

  // Verifikasi tabel audit_logs merekam aksi Admin (SR-LOG-01)
  const logCheck = await pool.query(
    'SELECT action, entity_type, entity_id FROM audit_logs WHERE entity_id = $1',
    [studentUser.id]
  );
  assert.ok(logCheck.rows.length > 0, 'Aksi toggle wajib tercatat di audit_logs');
  assert.strictEqual(logCheck.rows[0].action, 'TOGGLE_USER_STATUS'); // Nama aksi harus tepat
  assert.strictEqual(logCheck.rows[0].entity_type, 'users'); // Target entitas harus tabel users
});

// ----------------------------------------------------------------------------
// TC-17 (Negatif): Akses ilegal oleh anonim/mahasiswa/nonaktif & request tanpa CSRF ditolak
// ----------------------------------------------------------------------------
test('TC-17 (Negatif): Akses tanpa sesi (401), mahasiswa/nonaktif ke rute admin (403), dan tanpa CSRF (403)', async () => {
  const csrf = await getCsrfToken();
  const { sessionId: adminSessionId } = await createUserAndSession({
    name: 'Admin Uji',
    email: 'admin@postera.ac.id',
    password: 'AdminPassword123!',
    role: 'admin',
    isActive: true
  });
  const { sessionId: inactiveAdminSessionId } = await createUserAndSession({
    name: 'Admin Nonaktif',
    email: 'admin.nonaktif@postera.ac.id',
    password: 'AdminPassword123!',
    role: 'admin',
    isActive: false // Admin ini sengaja diset nonaktif
  });
  const { user: targetUser, sessionId: studentSessionId } = await createUserAndSession({
    name: 'User B',
    email: 'user_b@student.itera.ac.id',
    password: 'StudentPassword123!',
    role: 'mahasiswa',
    isActive: true
  });

  // 1. Pengunjung anonim (tanpa header Authorization / cookie sesi) wajib ditolak 401 Unauthorized
  const anonRes = await fetch(`${baseUrl}/api/admin/users`);
  assert.strictEqual(anonRes.status, 401);

  // 2. Admin yang akunnya nonaktif wajib ditolak 403 Forbidden oleh authenticateUser
  const inactiveRes = await fetch(`${baseUrl}/api/admin/users`, {
    headers: { Authorization: `Bearer ${inactiveAdminSessionId}` }
  });
  assert.strictEqual(inactiveRes.status, 403);

  // 3. Mahasiswa tidak boleh mengakses GET /api/admin/users (ditolak middleware requireAdmin -> 403)
  const mhsGetRes = await fetch(`${baseUrl}/api/admin/users`, {
    headers: { Authorization: `Bearer ${studentSessionId}` }
  });
  assert.strictEqual(mhsGetRes.status, 403);
  assert.strictEqual((await mhsGetRes.json()).detail, 'Akses ditolak.');

  // 4. Mahasiswa tidak boleh menonaktifkan user meskipun membawa token CSRF sah -> tetap ditolak 403
  const mhsPatchRes = await patchUserStatus(targetUser.id, { is_active: false }, { sessionId: studentSessionId, csrf });
  assert.strictEqual(mhsPatchRes.status, 403);
  assert.strictEqual((await mhsPatchRes.json()).detail, 'Akses ditolak.');

  // 5. Admin mengirim PATCH tanpa parameter csrf -> ditolak 403 oleh middleware verifyCsrfToken (SR-INP-04)
  const noCsrfRes = await patchUserStatus(targetUser.id, { is_active: false }, { sessionId: adminSessionId });
  assert.strictEqual(noCsrfRes.status, 403);

  // Pastikan seluruh percobaan ilegal di atas tidak mengubah status targetUser di DB
  const dbCheck = await pool.query('SELECT is_active FROM users WHERE id = $1', [targetUser.id]);
  assert.strictEqual(dbCheck.rows[0].is_active, true);
});

// ----------------------------------------------------------------------------
// TC-18 (Kondisi Batas & Negatif): Validasi ID (0, -1, abc -> 422), tipe body (422), & ID tidak ada (404)
// ----------------------------------------------------------------------------
test('TC-18 (Kondisi Batas & Negatif): ID tidak valid & tipe is_active salah ditolak (422), ID tidak ada ditolak (404)', async () => {
  const csrf = await getCsrfToken();
  const { sessionId: adminSessionId } = await createUserAndSession({
    name: 'Admin Uji',
    email: 'admin@postera.ac.id',
    password: 'AdminPassword123!',
    role: 'admin',
    isActive: true
  });

  // 1. Loop uji parameter ID batas & format salah: '0' (batas bawah), '-1' (negatif), 'abc' (string) -> wajib 422
  for (const invalidId of ['0', '-1', 'abc']) {
    const res = await patchUserStatus(invalidId, { is_active: false }, { sessionId: adminSessionId, csrf });
    assert.strictEqual(res.status, 422, `ID "${invalidId}" harus ditolak dengan HTTP 422`);
  }

  // 2. Loop uji tipe body salah: is_active berupa string 'false' dan body kosong {} -> wajib 422
  for (const invalidBody of [{ is_active: 'false' }, {}]) {
    const res = await patchUserStatus(1, invalidBody, { sessionId: adminSessionId, csrf });
    assert.strictEqual(res.status, 422, `Body ${JSON.stringify(invalidBody)} harus ditolak dengan HTTP 422`);
  }

  // 3. Uji ID integer positif valid tetapi datanya tidak ada di tabel users -> wajib 404 Not Found
  const notFoundRes = await patchUserStatus(999999, { is_active: false }, { sessionId: adminSessionId, csrf });
  assert.strictEqual(notFoundRes.status, 404);
});

// ----------------------------------------------------------------------------
// TC-19 (Kondisi Batas): Pencegahan Admin menonaktifkan akunnya sendiri (HTTP 400)
// ----------------------------------------------------------------------------
test('TC-19 (Kondisi Batas): Admin dilarang menonaktifkan akun miliknya sendiri (HTTP 400)', async () => {
  const csrf = await getCsrfToken();
  const { user: adminUser, sessionId: adminSessionId } = await createUserAndSession({
    name: 'Admin Uji',
    email: 'admin@postera.ac.id',
    password: 'AdminPassword123!',
    role: 'admin',
    isActive: true
  });

  // Admin mengirim PATCH ke ID miliknya sendiri (adminUser.id) dengan is_active: false -> ditolak 400 (anti system lockout)
  const res = await patchUserStatus(adminUser.id, { is_active: false }, { sessionId: adminSessionId, csrf });
  assert.strictEqual(res.status, 400);

  // Pastikan pesan error menjelaskan alasan penolakan self-deactivation
  const data = await res.json();
  assert.ok(data.detail.includes('tidak diizinkan') || data.detail.includes('lockout'));

  // Pastikan akun admin tersebut tetap aktif di database
  const dbCheck = await pool.query('SELECT is_active FROM users WHERE id = $1', [adminUser.id]);
  assert.strictEqual(dbCheck.rows[0].is_active, true);
});

// ----------------------------------------------------------------------------
// TC-20 (Skenario Dunia Nyata): User dinonaktifkan gagal login, lalu berhasil setelah diaktifkan kembali
// ----------------------------------------------------------------------------
test('TC-20 (Skenario Dunia Nyata): User nonaktif gagal login (403), lalu bisa login lagi setelah diaktifkan (200)', async () => {
  const csrf = await getCsrfToken();
  const { sessionId: adminSessionId } = await createUserAndSession({
    name: 'Admin Uji',
    email: 'admin@postera.ac.id',
    password: 'AdminPassword123!',
    role: 'admin',
    isActive: true
  });

  const studentEmail = 'user_a@student.itera.ac.id';
  const studentPassword = 'StudentPassword123!';
  const { user: studentUser } = await createUserAndSession({
    name: 'User A',
    email: studentEmail,
    password: studentPassword,
    role: 'mahasiswa',
    isActive: true
  });

  // 1. Admin menonaktifkan user_a terlebih dahulu
  const deactivateRes = await patchUserStatus(studentUser.id, { is_active: false }, { sessionId: adminSessionId, csrf });
  assert.strictEqual(deactivateRes.status, 200);

  // 2. user_a mencoba login lewat POST /api/auth/login dengan kredensial benar -> wajib ditolak 403
  const failedLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-csrf-token': csrf.token,
      'Cookie': csrf.cookieHeader
    },
    body: JSON.stringify({ email: studentEmail, password: studentPassword })
  });
  assert.strictEqual(failedLoginRes.status, 403);
  assert.ok((await failedLoginRes.json()).detail.includes('dinonaktifkan'));

  // 3. Admin mengaktifkan kembali akun user_a (is_active: true)
  const reactivateRes = await patchUserStatus(studentUser.id, { is_active: true }, { sessionId: adminSessionId, csrf });
  assert.strictEqual(reactivateRes.status, 200);

  // 4. user_a login kembali dengan kredensial yang sama -> sekarang berhasil (200)
  const successLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-csrf-token': csrf.token,
      'Cookie': csrf.cookieHeader
    },
    body: JSON.stringify({ email: studentEmail, password: studentPassword })
  });
  assert.strictEqual(successLoginRes.status, 200);

  // 5. Pastikan kedua aksi toggle (nonaktifkan & aktifkan kembali) tercatat sebagai 2 entri di audit_logs
  const logsRes = await pool.query(
    `SELECT action FROM audit_logs WHERE entity_id = $1 AND action = 'TOGGLE_USER_STATUS'`,
    [studentUser.id]
  );
  assert.strictEqual(logsRes.rows.length, 2);
});
