import { parseEnv } from '../../src/config/env';

describe('parseEnv', () => {
  it('uses defaults that run locally without any configuration', () => {
    expect(parseEnv({})).toMatchObject({ PORT: 3000, DATABASE_URL: 'file:./dev.db' });
  });

  it('is reachable from this computer only unless told otherwise', () => {
    expect(parseEnv({}).HOST).toBe('127.0.0.1');
    expect(parseEnv({ HOST: '0.0.0.0' }).HOST).toBe('0.0.0.0');
  });

  it('converts the port to a number', () => {
    expect(parseEnv({ PORT: '3001' }).PORT).toBe(3001);
  });

  it('names the variable that is invalid', () => {
    expect(() => parseEnv({ PORT: 'abc' })).toThrow(/PORT/);
  });
});
