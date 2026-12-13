import assert from 'node:assert/strict';
import { test } from 'node:test';

// Loaded by URL so Node's type stripping runs the TypeScript source directly.
const { withTimeout }: typeof import('../abort.js') = await import(new URL('../abort.ts', import.meta.url).href);

const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

function withoutNativeHelpers(run: () => Promise<void>) {
  const any = Object.getOwnPropertyDescriptor(AbortSignal, 'any');
  const timeout = Object.getOwnPropertyDescriptor(AbortSignal, 'timeout');
  Object.defineProperty(AbortSignal, 'any', { value: undefined, configurable: true, writable: true });
  Object.defineProperty(AbortSignal, 'timeout', { value: undefined, configurable: true, writable: true });
  return run().finally(() => {
    if (any) Object.defineProperty(AbortSignal, 'any', any);
    if (timeout) Object.defineProperty(AbortSignal, 'timeout', timeout);
  });
}

for (const [name, wrap] of [['native', (run: () => Promise<void>) => run()], ['fallback', withoutNativeHelpers]] as const) {
  test(`${name}: aborts after the timeout`, () => wrap(async () => {
    const signal = withTimeout(undefined, 10);
    assert.equal(signal.aborted, false);
    await wait(40);
    assert.equal(signal.aborted, true);
  }));

  test(`${name}: follows the caller's signal`, () => wrap(async () => {
    const controller = new AbortController();
    const signal = withTimeout(controller.signal, 10_000);
    assert.equal(signal.aborted, false);
    controller.abort();
    assert.equal(signal.aborted, true);
  }));

  test(`${name}: is already aborted when the caller's signal is`, () => wrap(async () => {
    const controller = new AbortController();
    controller.abort();
    assert.equal(withTimeout(controller.signal, 10_000).aborted, true);
  }));
}
