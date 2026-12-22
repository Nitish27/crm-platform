import { randomUUID } from 'node:crypto';
import {
  DEFAULT_DISQUALIFY_REASONS,
  DEFAULT_LEAD_SOURCES,
  leadInputSchema,
  leadSettingsUpdateSchema,
  leadStatusBatchSchema,
  leadUpdateSchema,
} from '@crm/contracts';

const reason = () => ({ reasonId: randomUUID() });
const issuePaths = (result: { success: boolean; error?: unknown }) =>
  result.success
    ? []
    : (
        result.error as { issues: { path: PropertyKey[]; message: string }[] }
      ).issues.map((issue) => ({
        path: issue.path,
        message: issue.message,
      }));
const settings = (overrides: Partial<Record<string, unknown>> = {}) => ({
  revision: 0,
  responseTargetMinutes: 60,
  sources: DEFAULT_LEAD_SOURCES.map((name) => ({ name, archived: false })),
  reasons: DEFAULT_DISQUALIFY_REASONS.map((entry) => ({
    ...entry,
    archived: false,
  })),
  ...overrides,
});

describe('lead contracts', () => {
  it('requires a reason only when disqualifying', () => {
    const missing = leadUpdateSchema.safeParse({
      revision: 1,
      status: 'DISQUALIFIED',
    });
    expect(issuePaths(missing)).toEqual([
      { path: ['disqualification'], message: 'Choose a reason.' },
    ]);
    expect(
      leadUpdateSchema.safeParse({
        revision: 1,
        status: 'QUALIFIED',
        disqualification: reason(),
      }).success,
    ).toBe(false);
    expect(
      leadUpdateSchema.safeParse({ revision: 1, disqualification: reason() })
        .success,
    ).toBe(false);
    const valid = leadUpdateSchema.parse({
      revision: 1,
      status: 'DISQUALIFIED',
      disqualification: reason(),
    });
    expect(valid.disqualification).toMatchObject({ note: '', reopenOn: null });
    expect(
      leadStatusBatchSchema.safeParse({
        leads: [{ id: randomUUID(), revision: 1 }],
        status: 'DISQUALIFIED',
      }).success,
    ).toBe(false);
    expect(
      leadStatusBatchSchema.safeParse({
        leads: Array.from({ length: 51 }, () => ({
          id: randomUUID(),
          revision: 1,
        })),
        status: 'ATTEMPTING',
      }).success,
    ).toBe(false);
  });

  it('refuses a closed status on create', () => {
    const base = { firstName: 'Morgan' };
    expect(leadInputSchema.parse(base).status).toBe('NEW');
    expect(
      leadInputSchema.safeParse({ ...base, status: 'CONNECTED' }).success,
    ).toBe(true);
    expect(
      leadInputSchema.safeParse({ ...base, status: 'DISQUALIFIED' }).success,
    ).toBe(false);
    expect(
      leadInputSchema.safeParse({ ...base, status: 'CONVERTED' }).success,
    ).toBe(false);
    expect(
      leadInputSchema.safeParse({ ...base, status: 'WORKING' }).success,
    ).toBe(false);
  });

  it('rejects duplicate setting names ignoring case', () => {
    const result = leadSettingsUpdateSchema.safeParse(
      settings({
        sources: [
          { name: 'Website', archived: false },
          { name: ' website ', archived: true },
        ],
      }),
    );
    expect(issuePaths(result)).toEqual([
      { path: ['sources', 1, 'name'], message: 'Use a name only once.' },
    ]);
    expect(leadSettingsUpdateSchema.safeParse(settings()).success).toBe(true);
    expect(
      leadSettingsUpdateSchema.safeParse(
        settings({ responseTargetMinutes: 45 }),
      ).success,
    ).toBe(false);
  });

  it('keeps one active reason', () => {
    const result = leadSettingsUpdateSchema.safeParse(
      settings({
        reasons: DEFAULT_DISQUALIFY_REASONS.map((entry) => ({
          ...entry,
          archived: true,
        })),
      }),
    );
    expect(issuePaths(result)).toEqual([
      { path: ['reasons'], message: 'Keep at least one reason.' },
    ]);
  });
});
