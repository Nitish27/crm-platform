import type { DashboardSummary } from '@crm/contracts';
import { countText, plural, type amountFormat } from './dashboard-format';

/** The chart's headline in words, such as "$281,500 from 10 deals". */
export function summaryPeriod(
  { current, target }: NonNullable<DashboardSummary['deals']>,
  amount: ReturnType<typeof amountFormat>,
  locale: string,
) {
  const won = `${amount.full(current.wonAmount)} from ${plural(locale, current.wonCount, 'deal')}`;
  const unpriced = current.wonUnpriced
    ? ` (${countText(locale, current.wonUnpriced)} without a value)`
    : '';
  if (target.status !== 'set' || !Number(target.amount))
    return `${won}${unpriced}.`;
  const share = Math.round(
    (Number(current.wonAmount) / Number(target.amount)) * 100,
  );
  return `${won}${unpriced}, ${share}% of the ${amount.short(target.amount)} target for this period.`;
}
