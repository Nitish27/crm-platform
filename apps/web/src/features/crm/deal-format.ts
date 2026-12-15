import type { DealView, PipelineView } from '@crm/contracts';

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

/** A short amount for summaries: symbol, and cents only when there are any. */
export function money(amount: string, currency: DealView['currency']) {
  return new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency,
    minimumFractionDigits: Number(amount) % 1 ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(Number(amount));
}

/** New deals start in the first open stage. */
export const firstOpenStage = ({ stages }: Pick<PipelineView, 'stages'>) =>
  (stages.find((stage) => stage.kind === 'OPEN') ?? stages[0])?.id ?? '';
