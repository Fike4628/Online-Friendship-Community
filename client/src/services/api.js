const BASE_URL = import.meta.env.VITE_API_URL ?? '/api';

export class ApiError extends Error {
  constructor(message, status, details, code) {
    super(message);
    this.status = status;
    this.details = details;
    this.code = code;
  }
}

// Called when an authenticated request comes back 401 (expired or revoked session).
let onUnauthorized = null;
export const setUnauthorizedHandler = (fn) => {
  onUnauthorized = fn;
};

function toError(status, data, hadToken) {
  if (status === 401 && hadToken) onUnauthorized?.();
  if (status === 0) return new ApiError("We couldn't reach the server. Check your connection and try again.", 0);
  return new ApiError(data.message || 'Something went wrong. Please try again.', status, data.errors, data.code);
}

/** Small fetch wrapper for the REST API. The JWT is sent as a bearer token. */
export async function request(path, { method = 'GET', body, token, signal } = {}) {
  let res;
  try {
    res = await fetch(`${BASE_URL}${path}`, {
      method,
      signal,
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    throw toError(0);
  }
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw toError(res.status, data, Boolean(token));
  return data;
}

/**
 * Multipart upload with progress (fetch cannot report upload progress).
 * `onProgress` receives a number from 0 to 1.
 */
export function upload(path, formData, { method = 'POST', token, onProgress } = {}) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, `${BASE_URL}${path}`);
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(e.loaded / e.total);
    xhr.onload = () => {
      let data = {};
      try {
        data = JSON.parse(xhr.responseText || '{}');
      } catch {
        /* non-JSON error page */
      }
      if (xhr.status >= 200 && xhr.status < 300) resolve(data);
      else reject(toError(xhr.status, data, Boolean(token)));
    };
    xhr.onerror = () => reject(toError(0));
    xhr.send(formData);
  });
}
