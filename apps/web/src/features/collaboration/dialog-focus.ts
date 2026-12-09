export function focusPageHeading(event: Event) {
  event.preventDefault();
  document.querySelector<HTMLElement>('#main h1')?.focus();
}
