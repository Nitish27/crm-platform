import type { DealView } from '@crm/contracts';

export function dealValue(deal: Pick<DealView, 'amount' | 'currency'>) {
  return deal.amount === null
    ? 'Value not set'
    : new Intl.NumberFormat(undefined, {
        style: 'currency',
        currency: deal.currency,
        currencyDisplay: 'code',
      }).format(Number(deal.amount));
}

export function closeDate(date: string) {
  return new Intl.DateTimeFormat(undefined, {
    timeZone: 'UTC',
    dateStyle: 'medium',
  }).format(new Date(date));
}
