// Runs before the application and styles: keep the stored schema aligned with preferences.ts.
(() => {
  let theme = 'system';
  try {
    const value = JSON.parse(localStorage.getItem('crm:appearance') ?? 'null');
    if (
      value?.version === 1 &&
      ['light', 'dark', 'system'].includes(value.theme) &&
      typeof value.sidebarCollapsed === 'boolean'
    )
      theme = value.theme;
  } catch {
    /* Browser storage is optional; system appearance is always usable. */
  }
  const resolved =
    theme === 'system'
      ? matchMedia('(prefers-color-scheme: dark)').matches
        ? 'dark'
        : 'light'
      : theme;
  document.documentElement.dataset.theme = resolved;
  document.documentElement.style.colorScheme = resolved;
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute(
      'content',
      getComputedStyle(document.documentElement).backgroundColor,
    );
})();
