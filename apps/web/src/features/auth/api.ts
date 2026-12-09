import { queryOptions } from '@tanstack/react-query';
import {
  authSessionSchema,
  authProblemSchema,
  successSchema,
  sessionListSchema,
  type AuthSession,
  type AuthErrorCode,
  type Login,
  type Registration,
} from '@crm/contracts';
import type { z } from 'zod';
import { queryClient } from '../../app/query-client';

export class AuthApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: AuthErrorCode,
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
    const problem = authProblemSchema.safeParse(body);
    if (problem.success) {
      if (problem.data.code === 'AUTH_REQUIRED') {
        queryClient.removeQueries({ queryKey: ['account'] });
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
      'Account services are temporarily unavailable. Please try again.',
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
async function fetchAccount(path: string, options?: RequestInit) {
  try {
    return await fetch(`/api/v1/auth/${path}`, {
      credentials: 'same-origin',
      ...options,
    });
  } catch {
    throw new AuthApiError(
      'Unable to reach account services. Check your connection and try again.',
      0,
    );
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
  queryClient.removeQueries({ queryKey: ['account'] });
  queryClient.setQueryData<AuthSession>(
    authSessionOptions.queryKey,
    (previous) =>
      previous ? { ...previous, user: null, session: null } : previous,
  );
  announceAuthChange();
  void queryClient.invalidateQueries({ queryKey: authSessionOptions.queryKey });
}
async function mutate<T>(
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
    const response = await fetchAccount(path, {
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
export const register = (input: Registration) =>
  mutate('register', input, successSchema);
export async function login(input: Login): Promise<AuthSession> {
  const value = await mutate('login', input, authSessionSchema);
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
