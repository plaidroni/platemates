export const API = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
export const hasServer = !!API;
let token = null;
export const setToken = (t) => { token = t; };

export class ApiError extends Error { constructor(message, status) { super(message); this.status = status; } }
export async function api(method, path, body) {
  let res;
  try {
    res = await fetch(API + path, {
      method, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(15000),
      headers: { ...(body && { 'Content-Type': 'application/json' }), ...(token && { Authorization: `Bearer ${token}` }) },
    });
  } catch { throw new ApiError('No connection right now. Try again when you are back online.', 0); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error || 'Something went wrong. Try again.', res.status);
  return data;
}

// The password never leaves the phone. It is stretched here, and the server only
// ever sees (and then salts and hashes again) the result.
export async function deriveKey(username, password) {
  const enc = new TextEncoder();
  const base = await crypto.subtle.importKey('raw', enc.encode(password.normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', iterations: 600_000, salt: enc.encode(`platemates:${username.trim().toLowerCase()}`) }, base, 256);
  return [...new Uint8Array(bits)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
