/** Tiny API client. The admin token is kept in localStorage. */
const TOKEN_KEY = 'sk_admin_token';
export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (t) => (t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY));

export class ApiError extends Error {
  constructor(status, message, data) { super(message); this.status = status; this.data = data; }
}

export async function api(path, { method = 'GET', body, auth = false, signal } = {}) {
  const headers = {};
  if (body && !(body instanceof FormData)) headers['Content-Type'] = 'application/json';
  if (auth && getToken()) headers.Authorization = 'Bearer ' + getToken();
  const res = await fetch('/api' + path, { method, headers, signal, body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && auth) { setToken(null); window.dispatchEvent(new Event('sk-logout')); }
    throw new ApiError(res.status, data.message || `Error ${res.status}`, data);
  }
  return data;
}

/** Upload with progress (fetch has no upload progress). */
export function uploadWithProgress(path, formData, { method = 'POST', onProgress } = {}) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, '/api' + path);
    if (getToken()) xhr.setRequestHeader('Authorization', 'Bearer ' + getToken());
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(e.loaded, e.total);
    xhr.onload = () => {
      let data = {};
      try { data = JSON.parse(xhr.responseText); } catch { /* not json */ }
      if (xhr.status >= 200 && xhr.status < 300) resolve(data);
      else reject(new ApiError(xhr.status, data.message || `Upload failed (${xhr.status}). The file may be too large for the server.`, data));
    };
    xhr.onerror = () => reject(new ApiError(0, 'Network error during upload. Please try again.'));
    xhr.send(formData);
  });
}
