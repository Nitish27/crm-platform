import { createBrowserConfig } from './playwright.config';

export default createBrowserConfig('pnpm --filter @crm/web preview');
