const BASE = (import.meta.env.VITE_API_BASE_URL || import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '');
const KEY = 'first500.token';
const OFFLINE = 'skillmint.offline-demo';

// Each tab keeps its own session, so a student and an employer can sit side by side.
export const getToken = () => sessionStorage.getItem(KEY) || localStorage.getItem(KEY);
export function setToken(token) {
  for (const store of [sessionStorage, localStorage]) {
    if (token) store.setItem(KEY, token);
    else store.removeItem(KEY);
  }
}

// Set only when the visitor chooses the demo because the live database is down.
export const setOffline = (on) => (on ? sessionStorage.setItem(OFFLINE, '1') : sessionStorage.removeItem(OFFLINE));

async function request(path, { method = 'GET', body, raw, token = getToken() } = {}) {
  let res;
  try {
    res = await fetch(BASE + path, {
      method,
      headers: { ...(sessionStorage.getItem(OFFLINE) && { 'X-Offline-Demo': '1' }), ...(token && { Authorization: `Bearer ${token}` }), ...(raw ? { 'Content-Type': 'application/octet-stream' } : body && { 'Content-Type': 'application/json' }) },
      body: raw || (body && JSON.stringify(body)),
    });
  } catch {
    throw Object.assign(new Error('We could not reach the server. Check that it is running, then try again.'), { status: 0 });
  }
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && token && token === getToken()) window.dispatchEvent(new Event('first500:expired'));
    throw Object.assign(new Error(data.message || 'Something went wrong. Please try again.'), { status: res.status, data });
  }
  // Session calls switch the user themselves, and these two only calculate.
  if (method !== 'GET' && !/^\/(auth|demo)\/|\/(review|dna)$/.test(path)) window.dispatchEvent(new Event('first500:changed'));
  return res;
}
export const api = async (path, options) => (await request(path, options)).json();
export const post = (path, body = {}) => api(path, { method: 'POST', body });
export const put = (path, body) => api(path, { method: 'PUT', body });
export const patch = (path, body) => api(path, { method: 'PATCH', body });
export const del = (path) => api(path, { method: 'DELETE' });
export const upload = (file) => api(`/files?name=${encodeURIComponent(file.name)}`, { method: 'POST', raw: file });
export async function download(id, name) {
  const blob = await (await request(`/files/${id}`)).blob();
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: name || 'file' });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
