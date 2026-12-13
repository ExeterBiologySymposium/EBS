/**
 * Returns a signal that aborts when `signal` aborts or after `ms` milliseconds, whichever comes first.
 * Falls back to an AbortController and setTimeout where AbortSignal.any/AbortSignal.timeout are missing
 * (Safari before 17.4).
 */
export function withTimeout(signal: AbortSignal | undefined, ms: number): AbortSignal {
  if (typeof AbortSignal.timeout === 'function' && (!signal || typeof AbortSignal.any === 'function')) {
    const timeout = AbortSignal.timeout(ms);
    return signal ? AbortSignal.any([signal, timeout]) : timeout;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new DOMException('The operation timed out.', 'TimeoutError')), ms);
  const forward = () => controller.abort(signal?.reason);
  controller.signal.addEventListener('abort', () => {
    clearTimeout(timer);
    signal?.removeEventListener('abort', forward);
  }, { once: true });
  if (signal?.aborted) forward();
  else signal?.addEventListener('abort', forward, { once: true });
  return controller.signal;
}
