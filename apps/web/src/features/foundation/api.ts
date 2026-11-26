import { readinessSchema, type Readiness } from '@crm/contracts';

export async function getReadiness(signal?: AbortSignal): Promise<Readiness> {
  const response = await fetch('/api/v1/health/ready', {
    ...(signal ? { signal } : {}),
    headers: { Accept: 'application/json' },
  });
  if (!response.ok && response.status !== 503) {
    throw new Error(
      'Unable to reach the API. Check that the local server is running.',
    );
  }
  const result = readinessSchema.safeParse(await response.json());
  if (!result.success)
    throw new Error(
      'The API returned an unexpected response. Please try again.',
    );
  return result.data;
}
