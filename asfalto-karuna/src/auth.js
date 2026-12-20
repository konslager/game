import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

const SESSION_TTL = 30 * 24 * 3600_000;

export function hashPassword(password, salt = randomBytes(16).toString('hex')) {
  return { salt, hash: scryptSync(password, salt, 32).toString('hex') };
}

export function verifyPassword(password, salt, hash) {
  const a = Buffer.from(scryptSync(password, salt, 32).toString('hex'));
  const b = Buffer.from(hash);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function validateCredentials(username, password) {
  if (!/^[\p{L}\p{N}_-]{3,16}$/u.test(username ?? '')) return 'Vardas: 3–16 raidžių, skaičių, _ arba -';
  if ((password ?? '').length < 6) return 'Slaptažodis: bent 6 simboliai';
  return null;
}

export function createSession(db, userId, now = Date.now()) {
  const token = randomBytes(24).toString('hex');
  db.prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)').run(token, userId, now + SESSION_TTL);
  return token;
}

export function userFromSession(db, token, now = Date.now()) {
  if (!token) return null;
  return db.prepare(
    'SELECT u.id, u.username FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ? AND s.expires_at > ?',
  ).get(token, now) ?? null;
}

export function destroySession(db, token) {
  db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
}
