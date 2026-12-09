import { z } from 'zod';

export const settingsErrorCodeSchema = z.enum(['SETTINGS_CONFLICT']);
