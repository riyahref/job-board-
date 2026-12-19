import type { ApiResponse } from '../../types/api';

const BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api/v1';
const TOKEN_KEY = 'hirelens_token';

export class ApiError extends Error {
  status: number;
  errors?: Array<{ field: string; message: string }>;

  constructor(message: string, status: number, errors?: Array<{ field: string; message: string }>) {
    super(message);
    this.status = status;
    this.errors = errors;
  }
}

export const getStoredToken = (): string | null => localStorage.getItem(TOKEN_KEY);
export const setStoredToken = (token: string | null) => {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
};

let onUnauthorizedHandler: (() => void) | null = null;
export const registerUnauthorizedHandler = (fn: () => void) => {
  onUnauthorizedHandler = fn;
};

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<ApiResponse<T>> {
  const token = getStoredToken();
  const headers = new Headers(options.headers || {});

  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers,
  });

  if (response.status === 204) {
    return { success: true, data: null as T };
  }

  const payload = await response.json().catch(() => ({}));

  if (!response.ok) {
    if (response.status === 401 && onUnauthorizedHandler) {
      onUnauthorizedHandler();
    }
    // "Validation failed" alone does not help anyone, so show what was wrong.
    const details = (payload.errors as ApiError['errors'])?.map((e) => e.message).join('. ');
    throw new ApiError(
      details || payload.message || `Request failed with status ${response.status}`,
      response.status,
      payload.errors
    );
  }

  return payload as ApiResponse<T>;
}
