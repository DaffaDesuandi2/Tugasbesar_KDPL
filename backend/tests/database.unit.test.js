import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildPoolConfig } from '../database.js';

test('CR-01: buildPoolConfig menolak jika DATABASE_URL kosong atau tidak disetel', () => {
  assert.throws(
    () => buildPoolConfig({}),
    /DATABASE_URL environment variable is required/
  );
  assert.throws(
    () => buildPoolConfig({ DATABASE_URL: '   ' }),
    /DATABASE_URL environment variable is required/
  );
});

test('buildPoolConfig menonaktifkan SSL untuk koneksi localhost dan 127.0.0.1', () => {
  const localCfg = buildPoolConfig({
    DATABASE_URL: 'postgresql://user:pass@localhost:5432/postera_db'
  });
  assert.equal(localCfg.ssl, false);

  const loopbackCfg = buildPoolConfig({
    DATABASE_URL: 'postgresql://user:pass@127.0.0.1:5432/postera_db'
  });
  assert.equal(loopbackCfg.ssl, false);
});

test('SAST-01: buildPoolConfig mewajibkan rejectUnauthorized: true untuk database cloud', () => {
  const cloudCfg = buildPoolConfig({
    DATABASE_URL: 'postgresql://user:pass@db.example.com:5432/postera_db'
  });
  assert.deepEqual(cloudCfg.ssl, { rejectUnauthorized: true });
});

test('SAST-01: buildPoolConfig mendukung DB_SSL_CA kustom sambil mempertahankan rejectUnauthorized: true', () => {
  const caCert = '-----BEGIN CERTIFICATE-----\nTEST\n-----END CERTIFICATE-----';
  const cloudWithCaCfg = buildPoolConfig({
    DATABASE_URL: 'postgresql://user:pass@db.example.com:5432/postera_db',
    DB_SSL_CA: caCert
  });
  assert.deepEqual(cloudWithCaCfg.ssl, {
    rejectUnauthorized: true,
    ca: caCert
  });
});
