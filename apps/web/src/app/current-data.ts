import { AuthApiError } from '../features/auth/api';

/** The API gave no answer: offline, rate limited or failing. */
const isTemporary = (error: Error) =>
  error instanceof AuthApiError &&
  (error.status === 0 || error.status === 429 || error.status >= 500);

/**
 * What a query that refreshes in the background may show. A temporary failure
 * keeps the last answer on screen. Any other failure, such as refused access,
 * removes it.
 */
export function currentData<T>(query: {
  data: T | undefined;
  error: Error | null;
}): T | undefined {
  return query.error && !isTemporary(query.error) ? undefined : query.data;
}
