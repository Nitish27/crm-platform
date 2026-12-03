import { estimateLeadScore } from './lead-score-model.js';

const lead = { email: '', phone: '', companyName: '', title: '', source: '' };
const reported = { ...lead, source: 'Direct' };
const cohort = (profile: typeof lead) =>
  Array.from({ length: 5 }, () => profile);

describe('workspace lead scoring model', () => {
  it('learns the direction of the same signal from the supplied outcomes', () => {
    const higher = estimateLeadScore(reported, cohort(reported), cohort(lead));
    const lower = estimateLeadScore(reported, cohort(lead), cohort(reported));
    expect(higher.value).toBeGreaterThan(50);
    expect(lower.value).toBeLessThan(50);
    expect(higher.factors[0]).toEqual({
      key: 'SOURCE',
      present: true,
      impact: 'HIGHER',
    });
    expect(lower.factors[0]).toEqual({
      key: 'SOURCE',
      present: true,
      impact: 'LOWER',
    });
  });

  it('keeps neutral inputs at the balanced baseline and ignores the contents of a field', () => {
    const historical = cohort(reported);
    const estimate = estimateLeadScore(reported, historical, historical);
    expect(estimate.value).toBe(50);
    expect(
      estimate.factors.every((factor) => factor.impact === 'NEUTRAL'),
    ).toBe(true);
    expect(
      estimateLeadScore(
        { ...reported, source: 'Different source' },
        historical,
        historical,
      ),
    ).toEqual(estimate);
  });
});
