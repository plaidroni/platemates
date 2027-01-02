// Evening reminder as a real notification. The phone asks its own push service for an
// address, and the server knocks on it once if creatine is still open.
import { signal } from '@preact/signals';
import { api, hasServer } from './api.js';

const iOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
export const canPush = () => hasServer && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
export const needsInstall = () => iOS && !installed();
export const pushOn = signal(false);
const sub = async () => { const r = await navigator.serviceWorker.getRegistration(); return r ? r.pushManager.getSubscription() : null; };
export const checkPush = async () => { try { pushOn.value = canPush() && Notification.permission === 'granted' && !!(await sub()); } catch { pushOn.value = false; } };
const bytes = (s) => Uint8Array.from(atob(s.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));

export async function enablePush() {
  if ((await Notification.requestPermission()) !== 'granted') throw new Error('Notifications are blocked for Platemates. You can allow them in your phone or browser settings.');
  const reg = await navigator.serviceWorker.ready, { key } = await api('GET', '/push');
  const s = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) }).catch(() => { throw new Error('This phone could not turn on notifications. Try again in a moment.'); });
  await api('POST', '/push', { endpoint: s.endpoint }); pushOn.value = true;
}
export async function disablePush() {
  const s = await sub().catch(() => null);
  if (s) { await api('DELETE', '/push', { endpoint: s.endpoint }).catch(() => {}); await s.unsubscribe().catch(() => {}); }
  pushOn.value = false;
}
