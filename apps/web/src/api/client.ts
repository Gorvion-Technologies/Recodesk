import axios, { AxiosError } from 'axios';

export const TOKEN_KEY = 'reckodesk_token';

export const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  headers: { 'Content-Type': 'application/json' },
});

apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    if (error.response?.status === 401) {
      localStorage.removeItem(TOKEN_KEY);
      // Don't auto-redirect from interceptor — let AuthContext handle it on next render
      window.dispatchEvent(new CustomEvent('reckodesk:unauthorized'));
    }
    return Promise.reject(error);
  }
);

export function apiErrorMessage(err: unknown): string {
  if (err instanceof AxiosError) {
    const data = err.response?.data as { error?: string } | undefined;
    return data?.error ?? err.message;
  }
  if (err instanceof Error) return err.message;
  return 'Unknown error';
}

/**
 * Returns a map of fieldName -> first error message from a backend
 * Zod validation response (`{ error: 'Validation failed', details: { field: ['msg', ...] } }`).
 * Empty object means there were no field-specific errors (use apiErrorMessage instead).
 */
export function apiFieldErrors(err: unknown): Record<string, string> {
  if (!(err instanceof AxiosError)) return {};
  const data = err.response?.data as
    | { details?: Record<string, string[] | undefined> }
    | undefined;
  if (!data?.details) return {};
  const out: Record<string, string> = {};
  for (const [field, msgs] of Object.entries(data.details)) {
    if (msgs && msgs.length > 0) out[field] = msgs[0];
  }
  return out;
}
