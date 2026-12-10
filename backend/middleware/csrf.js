import crypto from 'crypto';
import { getCsrfCookieOptions } from '../security.js';

export const CSRF_COOKIE_NAME = 'postera_csrf';
const activeTokens = new Set();
const EPHEMERAL_KEY = crypto.randomBytes(32).toString('hex');

function getCsrfSecret() {
  return process.env.CSRF_SECRET || process.env.DATABASE_URL || EPHEMERAL_KEY;
}

function signNonce(nonce) {
  return crypto.createHmac('sha256', getCsrfSecret()).update(nonce).digest('hex');
}

function verifySignedToken(token) {
  if (typeof token !== 'string' || !token.includes('.')) {
    return false;
  }
  const [nonce, sig] = token.split('.');
  if (!nonce || !sig || nonce.length !== 32 || sig.length !== 64) {
    return false;
  }
  const expected = signNonce(nonce);
  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

export function generateCsrfToken() {
  const nonce = crypto.randomBytes(16).toString('hex');
  return `${nonce}.${signNonce(nonce)}`;
}

export function csrfTokenHandler(req, res) {
  let token = req.cookies?.[CSRF_COOKIE_NAME];
  if (!token || !verifySignedToken(token)) {
    token = generateCsrfToken();
  }

  activeTokens.add(token);

  if (activeTokens.size > 10000) {
    const first = activeTokens.values().next().value;
    activeTokens.delete(first);
  }

  res.cookie(CSRF_COOKIE_NAME, token, getCsrfCookieOptions());

  return res.status(200).json({ csrfToken: token });
}

export function verifyCsrfToken(req, res, next) {
  const mutatingMethods = ['POST', 'PUT', 'PATCH', 'DELETE'];
  if (!mutatingMethods.includes(req.method)) {
    return next();
  }

  const tokenFromHeader = req.headers['x-csrf-token'] || req.headers['x-xsrf-token'];
  const tokenFromCookie = req.cookies?.[CSRF_COOKIE_NAME];

  const isSignedValid = verifySignedToken(tokenFromHeader);
  const isValidHeader = tokenFromHeader && (isSignedValid || activeTokens.has(tokenFromHeader));
  const isCookieMatch = tokenFromCookie && tokenFromHeader === tokenFromCookie;

  if (!tokenFromHeader || (!isValidHeader && !isCookieMatch)) {
    return res.status(403).json({
      detail: 'Akses ditolak: Token CSRF tidak valid atau tidak ditemukan.'
    });
  }

  next();
}
