// Same stretching the app does, for scripts. Keep in step with src/api.js.
export async function deriveKey(username, password) {
  const enc = new TextEncoder(), base = await crypto.subtle.importKey('raw', enc.encode(password.normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
  return Buffer.from(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', iterations: 600_000, salt: enc.encode(`platemates:${username.trim().toLowerCase()}`) }, base, 256)).toString('hex');
}
