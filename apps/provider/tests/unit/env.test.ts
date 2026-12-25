import { parseEnv } from '../../src/config/env';

describe('parseEnv', () => {
  it('uses defaults that run locally without any configuration', () => {
    expect(parseEnv({})).toMatchObject({ PORT: 3000, DATABASE_URL: 'file:./dev.db' });
  });

  it('converts the port to a number', () => {
    expect(parseEnv({ PORT: '3001' }).PORT).toBe(3001);
  });

  it('names the variable that is invalid', () => {
    expect(() => parseEnv({ PORT: 'abc' })).toThrow(/PORT/);
  });
});
