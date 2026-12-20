// Naršyklės pakaitalas src/auth.js: vienas žaidėjas, duomenys tik šioje naršyklėje.
export const hashPassword = (password) => ({ salt: 'local', hash: String(password) });
export const verifyPassword = (password, _salt, hash) => String(password) === hash;
export function validateCredentials(username, password) {
  if (!/^[\p{L}\p{N}_-]{3,16}$/u.test(username ?? '')) return 'Vardas: 3–16 raidžių, skaičių, _ arba -';
  if ((password ?? '').length < 1) return 'Įvesk slaptažodį';
  return null;
}
export const createSession = () => 'local';
export const userFromSession = () => null;
export const destroySession = () => {};
