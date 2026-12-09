import { queryOptions } from '@tanstack/react-query';
import {
  authSessionSchema,
  apiProblemSchema,
  successSchema,
  sessionListSchema,
  type AuthSession,
  type ApiErrorCode,
  type Login,
  type Registration,
} from '@crm/contracts';
import type { z } from 'zod';
import { queryClient } from '../../app/query-client';

export class AuthApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: ApiErrorCode,
    readonly fields?: Record<string, string>,
  ) {
    super(message);
  }
}
async function readResponse<T>(
  response: Response,
  schema: z.ZodType<T>,
): Promise<T> {
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const problem = apiProblemSchema.safeParse(body);
    if (problem.success) {
      if (problem.data.code === 'AUTH_REQUIRED') {
        queryClient.removeQueries({ queryKey: ['account'] });
        clearWorkspaceCache();
        queryClient.setQueryData<AuthSession>(
          ['auth', 'session'],
          (previous) =>
            previous ? { ...previous, user: null, session: null } : previous,
        );
      }
      throw new AuthApiError(
        problem.data.detail,
        response.status,
        problem.data.code,
        problem.data.fields,
      );
    }
    throw new AuthApiError(
      response.status === 404
        ? 'This item is unavailable or your access has changed.'
        : 'Services are temporarily unavailable. Please try again.',
      response.status,
    );
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success)
    throw new AuthApiError(
      'The API returned an unexpected response. Please try again.',
      response.status,
    );
  return parsed.data;
}
async function fetchApi(path: string, options?: RequestInit) {
  try {
    return await fetch(`/api/v1/${path}`, {
      credentials: 'same-origin',
      ...options,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError')
      throw error;
    throw new AuthApiError(
      path.startsWith('auth/')
        ? 'Unable to reach account services. Check your connection and try again.'
        : 'Unable to reach services. Check your connection and try again.',
      0,
    );
  }
}
export async function readApi<T>(
  path: string,
  schema: z.ZodType<T>,
  signal?: AbortSignal,
): Promise<T> {
  return readResponse(
    await fetchApi(path, {
      ...(signal ? { signal } : {}),
      headers: { Accept: 'application/json' },
    }),
    schema,
  );
}
export async function readBlobApi(
  path: string,
  contentType = 'application/octet-stream',
): Promise<Blob> {
  const response = await fetchApi(path, {
    headers: { Accept: contentType },
  });
  if (!response.ok) await readResponse(response, successSchema);
  if (response.headers.get('content-type')?.split(';')[0] !== contentType)
    throw new AuthApiError(
      'The file could not be downloaded.',
      response.status,
    );
  return response.blob();
}
const fetchAccount = (path: string, options?: RequestInit) =>
  fetchApi(`auth/${path}`, options);
export function clearWorkspaceCache(): void {
  for (const key of ['organizations', 'tenant']) {
    void queryClient.cancelQueries({ queryKey: [key] });
    queryClient.removeQueries({ queryKey: [key] });
  }
}
export async function getAuthSession(
  signal?: AbortSignal,
): Promise<AuthSession> {
  return readResponse(
    await fetchAccount('session', {
      ...(signal ? { signal } : {}),
      headers: { Accept: 'application/json' },
    }),
    authSessionSchema,
  );
}
export const authSessionOptions = queryOptions({
  queryKey: ['auth', 'session'],
  // The router also awaits this promise; observer remounts must not cancel it.
  queryFn: () => getAuthSession(),
  staleTime: 15000,
  retry: false,
  refetchOnWindowFocus: 'always',
  refetchInterval: 60000,
});
export function announceAuthChange(): void {
  if (typeof BroadcastChannel === 'undefined') return;
  const channel = new BroadcastChannel('crm:auth');
  channel.postMessage('changed');
  channel.close();
}
export function clearAuthSession(): void {
  clearWorkspaceCache();
  queryClient.removeQueries({ queryKey: ['account'] });
  queryClient.setQueryData<AuthSession>(
    authSessionOptions.queryKey,
    (previous) =>
      previous ? { ...previous, user: null, session: null } : previous,
  );
  announceAuthChange();
  void queryClient.invalidateQueries({ queryKey: authSessionOptions.queryKey });
}
export async function authenticatedMutation<T>(
  path: string,
  body: object,
  schema: z.ZodType<T>,
  method = 'POST',
): Promise<T> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const session = await queryClient.fetchQuery({
      ...authSessionOptions,
      staleTime: 0,
    });
    const response = await fetchApi(path, {
      method,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'X-CSRF-Token': session.csrfToken,
      },
      body: JSON.stringify(body),
    });
    try {
      return await readResponse(response, schema);
    } catch (error) {
      if (!(
        error instanceof AuthApiError &&
        error.code === 'CSRF_FAILED' &&
        attempt === 0
      ))
        throw error;
    }
  }
  throw new AuthApiError('Refresh the page and try again.', 403, 'CSRF_FAILED');
}
const mutate = <T>(
  path: string,
  body: object,
  schema: z.ZodType<T>,
  method = 'POST',
) => authenticatedMutation(`auth/${path}`, body, schema, method);
export const register = (input: Registration) =>
  mutate('register', input, successSchema);
export async function login(input: Login): Promise<AuthSession> {
  const value = await mutate('login', input, authSessionSchema);
  clearWorkspaceCache();
  queryClient.removeQueries({ queryKey: ['account'] });
  queryClient.setQueryData(authSessionOptions.queryKey, value);
  announceAuthChange();
  return value;
}
export async function logout(): Promise<void> {
  await mutate('logout', {}, successSchema);
  clearAuthSession();
}
export const verifyEmail = (token: string) =>
  mutate('verify-email', { token }, successSchema);
export const requestVerification = (email: string) =>
  mutate('resend-verification', { email }, successSchema);
export const requestPasswordReset = (email: string) =>
  mutate('forgot-password', { email }, successSchema);
export async function resetPassword(
  token: string,
  password: string,
): Promise<void> {
  await mutate('reset-password', { token, password }, successSchema);
  clearAuthSession();
}
export async function getSessions(signal?: AbortSignal) {
  return readResponse(
    await fetchAccount('sessions', {
      ...(signal ? { signal } : {}),
      headers: { Accept: 'application/json' },
    }),
    sessionListSchema,
  );
}
export const revokeSession = (id: string) =>
  mutate(`sessions/${encodeURIComponent(id)}`, {}, successSchema, 'DELETE');
export const revokeOtherSessions = (password: string) =>
  mutate('sessions/revoke-others', { password }, successSchema);
