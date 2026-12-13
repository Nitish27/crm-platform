import { z } from 'zod';

export const platformErrorCodeSchema = z.enum([
  'PLATFORM_FORBIDDEN',
  'PLATFORM_CONFLICT',
  'PLATFORM_ACTION_UNAVAILABLE',
  'WORKSPACE_SUSPENDED',
]);
