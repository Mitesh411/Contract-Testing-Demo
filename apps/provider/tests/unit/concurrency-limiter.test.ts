import { setImmediate as nextTurn } from 'node:timers/promises';
import { ConcurrencyLimiter } from '../../src/utils/concurrency-limiter';

describe('ConcurrencyLimiter', () => {
  it('never exceeds the limit and completes every task', async () => {
    const limiter = new ConcurrencyLimiter(2);
    let active = 0;
    let highest = 0;
    const task = async (id: number) => {
      active += 1;
      highest = Math.max(highest, active);
      await nextTurn();
      active -= 1;
      return id;
    };
    const ids = [1, 2, 3, 4, 5, 6];
    await expect(Promise.all(ids.map((id) => limiter.run(() => task(id))))).resolves.toEqual(ids);
    expect(highest).toBe(2);
  });

  it('frees its place when a task fails', async () => {
    const limiter = new ConcurrencyLimiter(1);
    await expect(limiter.run(() => Promise.reject(new Error('failed')))).rejects.toThrow('failed');
    await expect(limiter.run(() => Promise.resolve('next'))).resolves.toBe('next');
  });
});
