import { registrationSchema, loginSchema } from '@crm/contracts';

describe('account input contracts', () => {
  it('applies password length after NFC normalization and counts Unicode code points', () => {
    const input = { name: 'Unicode user', email: 'unicode@example.test' };
    expect(
      registrationSchema.safeParse({ ...input, password: 'e\u0301'.repeat(8) })
        .success,
    ).toBe(false);
    expect(
      registrationSchema.safeParse({ ...input, password: '😀'.repeat(8) })
        .success,
    ).toBe(false);
    expect(
      registrationSchema.safeParse({ ...input, password: '😀'.repeat(128) })
        .success,
    ).toBe(true);
    expect(
      loginSchema.safeParse({ email: input.email, password: '😀'.repeat(128) })
        .success,
    ).toBe(true);
  });
  it('normalizes email and name while rejecting extra fields and weak passwords', () => {
    const input = {
      name: '  A Person  ',
      email: ' Person@Example.test ',
      password: 'long and memorable password',
    };
    expect(registrationSchema.parse(input)).toEqual({
      ...input,
      name: 'A Person',
      email: 'person@example.test',
    });
    expect(
      registrationSchema.safeParse({ ...input, role: 'OWNER' }).success,
    ).toBe(false);
    expect(
      registrationSchema.safeParse({ ...input, password: 'short' }).success,
    ).toBe(false);
    expect(
      registrationSchema.safeParse({ ...input, password: 'x'.repeat(129) })
        .success,
    ).toBe(false);
    expect(
      registrationSchema.safeParse({ ...input, email: "' OR 1=1 --" }).success,
    ).toBe(false);
    expect(
      loginSchema.safeParse({ email: input.email, password: '' }).success,
    ).toBe(false);
  });
});
