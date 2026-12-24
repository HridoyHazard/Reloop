import type {
  AuthUser,
  AvailabilityResponse,
  Booking,
  BookingRequest,
  MethodId,
  Stats,
} from '../types';

interface ApiErrorBody {
  error?: {
    code?: string;
    message?: string;
    details?: Array<{ field: string; message: string }>;
  };
}

export class ApiError extends Error {
  status: number;
  code: string;
  details: Array<{ field: string; message: string }>;

  constructor(message: string, status: number, code = 'request_failed', details: Array<{ field: string; message: string }> = []) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const CSRF_COOKIE = 'reloop_csrf';
const CSRF_HEADER = 'X-CSRF-Token';

function readCookie(name: string): string | null {
  if (typeof document === 'undefined' || !document.cookie) return null;
  const prefix = `${name}=`;
  const entry = document.cookie
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix));
  if (!entry) return null;
  const raw = entry.slice(prefix.length);
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

function isFormDataBody(body: BodyInit | null | undefined): boolean {
  return typeof FormData !== 'undefined' && body instanceof FormData;
}

async function requestEnvelope<T, M = undefined>(
  path: string,
  options: RequestInit = {},
): Promise<{ data: T; meta?: M }> {
  const method = (options.method ?? 'GET').toUpperCase();
  const headers: Record<string, string> = {
    ...(isFormDataBody(options.body) ? {} : { 'Content-Type': 'application/json' }),
    ...(options.headers as Record<string, string> | undefined),
  };

  if (!SAFE_METHODS.has(method)) {
    const csrf = readCookie(CSRF_COOKIE);
    if (csrf) headers[CSRF_HEADER] = csrf;
  }

  let response: Response;
  try {
    response = await fetch(path, {
      ...options,
      credentials: 'include',
      headers,
    });
  } catch (error) {
    if (error instanceof ApiError) throw error;
    const isBookingCall = path.startsWith('/api/bookings') || path.startsWith('/api/availability');
    throw new ApiError(
      isBookingCall
        ? "We couldn't reach the booking service. Check your connection and try again."
        : "We couldn't reach ReLoop. Check your connection and try again.",
      0,
      'network_error',
    );
  }

  if (response.status === 204) {
    return { data: undefined as T };
  }

  let body: (T & ApiErrorBody & { meta?: M }) | null;
  try {
    body = (await response.json()) as T & ApiErrorBody & { meta?: M };
  } catch {
    body = null;
  }

  if (!response.ok) {
    const error = (body as ApiErrorBody | null)?.error;
    throw new ApiError(
      error?.message ?? 'Something went wrong. Please try again.',
      response.status,
      error?.code ?? 'request_failed',
      error?.details ?? [],
    );
  }

  if (!body || typeof body !== 'object' || !('data' in body)) {
    throw new ApiError('The service returned an unexpected response. Please try again.', response.status, 'invalid_response');
  }

  const envelope: { data: T; meta?: M } = { data: (body as { data: T }).data };
  if ('meta' in body && body.meta !== undefined) envelope.meta = body.meta;
  return envelope;
}

/**
 * Sends an API request with cookies and (for mutations) the double-submit CSRF
 * token, unwrapping the `{ data }` envelope.
 */
export async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const envelope = await requestEnvelope<T>(path, options);
  return envelope.data;
}

/** Same as `request` but also returns pagination `meta` when the API sends it. */
export async function requestWithMeta<T, M>(
  path: string,
  options: RequestInit = {},
): Promise<{ data: T; meta?: M }> {
  return requestEnvelope<T, M>(path, options);
}

export { requestEnvelope };

export function getAvailability(method: MethodId, signal?: AbortSignal): Promise<AvailabilityResponse> {
  return request<AvailabilityResponse>(`/api/availability?method=${encodeURIComponent(method)}`, { signal });
}

export function createBooking(payload: BookingRequest): Promise<Booking> {
  return request<Booking>('/api/bookings', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function lookupBooking(reference: string, email: string): Promise<Booking> {
  return request<Booking>('/api/bookings/lookup', {
    method: 'POST',
    body: JSON.stringify({ reference, email }),
  });
}

export function cancelBooking(reference: string, email: string): Promise<Booking> {
  return request<Booking>(`/api/bookings/${encodeURIComponent(reference)}/cancel`, {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
}

export function getStats(): Promise<Stats> {
  return request<Stats>('/api/stats');
}

export type { AuthUser };
