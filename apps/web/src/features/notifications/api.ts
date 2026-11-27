import { notificationListSchema, successSchema } from '@crm/contracts';
import { readApi, authenticatedMutation } from '../auth/api';
import { queryOptions } from '@tanstack/react-query';

export const notificationOptions = (userId: string, q = '', cursor?: string) =>
  queryOptions({
    queryKey: ['account', userId, 'notifications', q, cursor ?? null],
    queryFn: ({ signal }) => {
      const params = new URLSearchParams({ q, limit: '20' });
      if (cursor) params.set('cursor', cursor);
      return readApi(
        `settings/notifications?${params}`,
        notificationListSchema,
        signal,
      );
    },
    retry: false,
    refetchOnWindowFocus: 'always' as const,
  });
export const markNotificationRead = (id: string) =>
  authenticatedMutation(
    `settings/notifications/${encodeURIComponent(id)}/read`,
    {},
    successSchema,
  );
