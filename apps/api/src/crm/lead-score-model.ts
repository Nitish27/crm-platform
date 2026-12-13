import {
  LEAD_SCORE_FACTOR_LABELS,
  type LeadScoreFactor,
  type LeadScoreSnapshot,
} from '@crm/contracts';

export const leadScoreFields = {
  email: true,
  phone: true,
  companyName: true,
  title: true,
  source: true,
} as const;

type Profile = Record<keyof typeof leadScoreFields, string>;
type Signals = Record<LeadScoreFactor, boolean>;
const factors = Object.keys(LEAD_SCORE_FACTOR_LABELS) as LeadScoreFactor[];

function signals(lead: Profile): Signals {
  return {
    CONTACT_METHOD: Boolean(lead.email.trim() || lead.phone.trim()),
    COMPANY: Boolean(lead.companyName.trim()),
    TITLE: Boolean(lead.title.trim()),
    SOURCE: Boolean(lead.source.trim()),
  };
}

function likelihood(history: Signals[], key: LeadScoreFactor, value: boolean) {
  const matches = history.filter((example) => example[key] === value).length;
  return (matches + 1) / (history.length + 2);
}

export function estimateLeadScore(
  lead: Profile,
  converted: Profile[],
  disqualified: Profile[],
): Pick<LeadScoreSnapshot, 'value' | 'factors'> {
  const profile = signals(lead);
  const positives = converted.map(signals);
  const negatives = disqualified.map(signals);
  const evidence = factors.map((key) => {
    const present = profile[key];
    const weight = Math.log(
      likelihood(positives, key, present) / likelihood(negatives, key, present),
    );
    return { key, present, weight };
  });
  const logOdds = evidence.reduce((sum, factor) => sum + factor.weight, 0);
  return {
    value: Math.max(
      1,
      Math.min(99, Math.round(100 / (1 + Math.exp(-logOdds)))),
    ),
    factors: evidence
      .sort((first, second) => Math.abs(second.weight) - Math.abs(first.weight))
      .map(({ key, present, weight }) => ({
        key,
        present,
        impact: weight > 0 ? 'HIGHER' : weight < 0 ? 'LOWER' : 'NEUTRAL',
      })),
  };
}
