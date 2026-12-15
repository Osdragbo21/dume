import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AniListRateLimiter,
  ApiError,
  JikanRateLimiter,
  RateLimitError,
  isAbortError,
  parseRetryAfterMs,
} from './rateLimiter';

interface Deferred<T> {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason?: unknown) => void;
}

function createDeferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('parseRetryAfterMs', () => {
  it('parses numeric seconds, HTTP dates, and invalid values safely', () => {
    const now = Date.parse('2026-01-01T00:00:00.000Z');
    expect(parseRetryAfterMs('2', now)).toBe(2000);
    expect(parseRetryAfterMs('1.5', now)).toBe(1500);
    expect(parseRetryAfterMs('Thu, 01 Jan 2026 00:00:05 GMT', now)).toBe(5000);
    expect(parseRetryAfterMs('Thu, 01 Jan 2026 00:00:00 GMT', now)).toBe(0);
    expect(parseRetryAfterMs(null, now)).toBeNull();
    expect(parseRetryAfterMs('   ', now)).toBeNull();
    expect(parseRetryAfterMs('not-a-date', now)).toBeNull();
  });
});

describe('JikanRateLimiter', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('enforces at least 450 ms between request dispatches', async () => {
    const limiter = new JikanRateLimiter();
    const dispatchTimes: number[] = [];

    const makeTask = (id: number) =>
      vi.fn(async () => {
        dispatchTimes.push(Date.now());
        return id;
      });

    const t1 = makeTask(1);
    const t2 = makeTask(2);
    const t3 = makeTask(3);

    const p1 = limiter.schedule(t1);
    const p2 = limiter.schedule(t2);
    const p3 = limiter.schedule(t3);

    await vi.advanceTimersByTimeAsync(0);
    expect(t1).toHaveBeenCalledTimes(1);
    expect(t2).not.toHaveBeenCalled();
    expect(t3).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(449);
    expect(t2).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    expect(t2).toHaveBeenCalledTimes(1);
    expect(t3).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(449);
    expect(t3).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    expect(t3).toHaveBeenCalledTimes(1);

    await expect(Promise.all([p1, p2, p3])).resolves.toEqual([1, 2, 3]);
    expect(dispatchTimes).toHaveLength(3);
    expect(dispatchTimes[1]! - dispatchTimes[0]!).toBeGreaterThanOrEqual(450);
    expect(dispatchTimes[2]! - dispatchTimes[1]!).toBeGreaterThanOrEqual(450);
  });

  it('enforces maxConcurrency <= 2 even if configured higher', async () => {
    const limiter = new JikanRateLimiter({ maxConcurrency: 5, minIntervalMs: 450 });
    const d1 = createDeferred<string>();
    const d2 = createDeferred<string>();
    const d3 = createDeferred<string>();

    const t1 = vi.fn(() => d1.promise);
    const t2 = vi.fn(() => d2.promise);
    const t3 = vi.fn(() => d3.promise);

    const p1 = limiter.schedule(t1);
    const p2 = limiter.schedule(t2);
    const p3 = limiter.schedule(t3);

    await vi.advanceTimersByTimeAsync(0);
    expect(t1).toHaveBeenCalledTimes(1);
    expect(t2).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(450);
    expect(t2).toHaveBeenCalledTimes(1);
    expect(t3).not.toHaveBeenCalled();

    // Even after advancing past multiple intervals, 3rd task waits while 2 tasks remain in-flight.
    await vi.advanceTimersByTimeAsync(1500);
    expect(t3).not.toHaveBeenCalled();

    d1.resolve('one');
    await vi.advanceTimersByTimeAsync(0);
    expect(t3).toHaveBeenCalledTimes(1);

    d2.resolve('two');
    d3.resolve('three');
    await expect(Promise.all([p1, p2, p3])).resolves.toEqual(['one', 'two', 'three']);
  });

  it('waits remaining interval when a concurrency slot frees before 450 ms', async () => {
    const limiter = new JikanRateLimiter({ maxConcurrency: 2, minIntervalMs: 450 });
    const d1 = createDeferred<string>();
    const d2 = createDeferred<string>();

    const t1 = vi.fn(() => d1.promise);
    const t2 = vi.fn(() => d2.promise);
    const t3 = vi.fn(async () => 'three');

    const p1 = limiter.schedule(t1);
    const p2 = limiter.schedule(t2);
    const p3 = limiter.schedule(t3);

    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(450);
    expect(t2).toHaveBeenCalledTimes(1);

    // Free slot 1 only 100 ms after t2 started; t3 must still wait 350 ms.
    await vi.advanceTimersByTimeAsync(100);
    d1.resolve('one');
    await vi.advanceTimersByTimeAsync(0);
    expect(t3).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(349);
    expect(t3).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    expect(t3).toHaveBeenCalledTimes(1);

    d2.resolve('two');
    await expect(Promise.all([p1, p2, p3])).resolves.toEqual(['one', 'two', 'three']);
  });

  it('pauses queued tasks on RateLimitError with Retry-After and retries successfully', async () => {
    const limiter = new JikanRateLimiter({ minIntervalMs: 450, maxRetries: 2 });

    let t1Attempts = 0;
    const t1 = vi.fn(async () => {
      t1Attempts += 1;
      if (t1Attempts === 1) {
        throw new RateLimitError('JIKAN', 'Rate limited', 1500);
      }
      return 't1-ok';
    });
    const t2 = vi.fn(async () => 't2-ok');

    const p1 = limiter.schedule(t1);
    const p2 = limiter.schedule(t2);

    await vi.advanceTimersByTimeAsync(0);
    expect(t1).toHaveBeenCalledTimes(1);
    expect(t2).not.toHaveBeenCalled();

    // Queued task and retry must both wait for the 1500 ms Retry-After pause.
    await vi.advanceTimersByTimeAsync(1499);
    expect(t1).toHaveBeenCalledTimes(1);
    expect(t2).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    expect(t2).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(450);
    expect(t1).toHaveBeenCalledTimes(2);

    await expect(Promise.all([p1, p2])).resolves.toEqual(['t1-ok', 't2-ok']);
  });

  it('uses exponential backoff when RateLimitError has no retryAfterMs', async () => {
    const limiter = new JikanRateLimiter({
      minIntervalMs: 100,
      maxRetries: 3,
      baseBackoffMs: 500,
      maxBackoffMs: 2000,
    });

    let attempts = 0;
    const task = vi.fn(async () => {
      attempts += 1;
      if (attempts <= 2) {
        throw new RateLimitError('JIKAN');
      }
      return 'recovered';
    });

    const promise = limiter.schedule(task);

    // Attempt 1 runs immediately; fails -> 500 ms backoff (2^0 * 500).
    await vi.advanceTimersByTimeAsync(0);
    expect(task).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(499);
    expect(task).toHaveBeenCalledTimes(1);

    // Attempt 2 runs at 500 ms; fails -> 1000 ms backoff (2^1 * 500).
    await vi.advanceTimersByTimeAsync(1);
    expect(task).toHaveBeenCalledTimes(2);

    await vi.advanceTimersByTimeAsync(999);
    expect(task).toHaveBeenCalledTimes(2);

    await vi.advanceTimersByTimeAsync(1);
    expect(task).toHaveBeenCalledTimes(3);
    await expect(promise).resolves.toBe('recovered');
  });

  it('rethrows RateLimitError after exhausting maxRetries', async () => {
    const limiter = new JikanRateLimiter({
      minIntervalMs: 50,
      maxRetries: 2,
      baseBackoffMs: 200,
    });

    const task = vi.fn(async () => {
      throw new RateLimitError('JIKAN', 'Still limited', 200);
    });

    const promise = limiter.schedule(task);
    const rejectionAssertion = expect(promise).rejects.toMatchObject({
      name: 'RateLimitError',
      provider: 'JIKAN',
      status: 429,
    });

    await vi.advanceTimersByTimeAsync(1000);
    await rejectionAssertion;
    expect(task).toHaveBeenCalledTimes(3);
  });

  it('aborts pre-aborted AbortSignal immediately and cancels queued task without running it', async () => {
    const limiter = new JikanRateLimiter({ minIntervalMs: 450 });

    const preAborted = new AbortController();
    preAborted.abort();
    const neverCalled = vi.fn(async () => 'never');

    const immediatePromise = limiter.schedule(neverCalled, preAborted.signal);
    await expect(immediatePromise).rejects.toSatisfy(isAbortError);
    expect(neverCalled).not.toHaveBeenCalled();

    const firstTask = vi.fn(async () => 'first');
    const queuedController = new AbortController();
    const queuedTask = vi.fn(async () => 'queued');
    const thirdTask = vi.fn(async () => 'third');

    const p1 = limiter.schedule(firstTask);
    const p2 = limiter.schedule(queuedTask, queuedController.signal);
    const p3 = limiter.schedule(thirdTask);

    const p2Assertion = expect(p2).rejects.toSatisfy(isAbortError);

    await vi.advanceTimersByTimeAsync(0);
    expect(firstTask).toHaveBeenCalledTimes(1);
    expect(queuedTask).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(100);
    queuedController.abort();
    await p2Assertion;

    await vi.advanceTimersByTimeAsync(1000);
    expect(queuedTask).not.toHaveBeenCalled();
    expect(thirdTask).toHaveBeenCalledTimes(1);
    await expect(p1).resolves.toBe('first');
    await expect(p3).resolves.toBe('third');
  });
});

describe('AniListRateLimiter', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('pauses preventively using X-RateLimit-Reset when X-RateLimit-Remaining <= 3', async () => {
    const limiter = new AniListRateLimiter({ preventiveThreshold: 3, preventivePauseMs: 2500 });
    const resetUnixSeconds = Math.floor(Date.now() / 1000) + 5;

    limiter.recordHeaders(
      new Headers({
        'X-RateLimit-Remaining': '3',
        'X-RateLimit-Reset': String(resetUnixSeconds),
      }),
    );

    const task = vi.fn(async () => 'ok');
    const promise = limiter.schedule(task);

    await vi.advanceTimersByTimeAsync(4999);
    expect(task).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    expect(task).toHaveBeenCalledTimes(1);
    await expect(promise).resolves.toBe('ok');
  });

  it('falls back to preventivePauseMs when X-RateLimit-Reset is absent and ignores remaining > 3', async () => {
    const limiter = new AniListRateLimiter({ preventiveThreshold: 3, preventivePauseMs: 2500 });

    limiter.recordHeaders(new Headers({ 'X-RateLimit-Remaining': '4' }));
    expect(limiter.getPausedUntil()).toBe(0);

    const unpausedTask = vi.fn(async () => 'fast');
    const fastPromise = limiter.schedule(unpausedTask);
    await vi.advanceTimersByTimeAsync(0);
    expect(unpausedTask).toHaveBeenCalledTimes(1);
    await expect(fastPromise).resolves.toBe('fast');

    limiter.recordHeaders(new Headers({ 'X-RateLimit-Remaining': '2' }));
    const pausedTask = vi.fn(async () => 'delayed');
    const delayedPromise = limiter.schedule(pausedTask);

    await vi.advanceTimersByTimeAsync(2499);
    expect(pausedTask).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    expect(pausedTask).toHaveBeenCalledTimes(1);
    await expect(delayedPromise).resolves.toBe('delayed');
  });

  it('safely handles null, undefined, and empty Headers without throwing or stalling tasks', async () => {
    const limiter = new AniListRateLimiter();

    expect(() => limiter.recordHeaders(null)).not.toThrow();
    expect(() => limiter.recordHeaders(undefined)).not.toThrow();
    expect(() => limiter.recordHeaders(new Headers())).not.toThrow();
    expect(limiter.getPausedUntil()).toBe(0);

    const task = vi.fn(async () => 'immediate');
    const promise = limiter.schedule(task);

    await vi.advanceTimersByTimeAsync(0);
    expect(task).toHaveBeenCalledTimes(1);
    await expect(promise).resolves.toBe('immediate');
  });

  it('handles RateLimitError with Retry-After and exponential backoff', async () => {
    const limiter = new AniListRateLimiter({
      maxRetries: 3,
      baseBackoffMs: 1000,
      maxBackoffMs: 10_000,
    });

    // Retry-After header via recordHeaders pauses subsequent tasks.
    limiter.recordHeaders(new Headers({ 'Retry-After': '1.2' }));
    const headerPausedTask = vi.fn(async () => 'after-header');
    const headerPromise = limiter.schedule(headerPausedTask);

    await vi.advanceTimersByTimeAsync(1199);
    expect(headerPausedTask).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    await expect(headerPromise).resolves.toBe('after-header');

    // RateLimitError with explicit retryAfterMs, then without retryAfterMs (exponential backoff).
    let attempt = 0;
    const retryTask = vi.fn(async () => {
      attempt += 1;
      if (attempt === 1) {
        throw new RateLimitError('ANILIST', 'Retry-After 429', 600);
      }
      if (attempt === 2) {
        throw new RateLimitError('ANILIST', 'Backoff 429', null);
      }
      return 'done';
    });

    const retryPromise = limiter.schedule(retryTask);

    await vi.advanceTimersByTimeAsync(0);
    expect(retryTask).toHaveBeenCalledTimes(1);

    // Attempt 1 failed with retryAfterMs=600 -> attempt 2 at +600 ms.
    await vi.advanceTimersByTimeAsync(599);
    expect(retryTask).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(retryTask).toHaveBeenCalledTimes(2);

    // Attempt 2 (attempt index 1) failed with retryAfterMs=null -> baseBackoffMs * 2^1 = 2000 ms.
    await vi.advanceTimersByTimeAsync(1999);
    expect(retryTask).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(retryTask).toHaveBeenCalledTimes(3);

    await expect(retryPromise).resolves.toBe('done');
  });

  it('does not retry non-rate-limit ApiError and aborts pre-aborted or paused queued tasks', async () => {
    const limiter = new AniListRateLimiter({ maxRetries: 2 });

    const nonRetryableTask = vi.fn(async () => {
      throw new ApiError('Bad request', { provider: 'ANILIST', status: 400 });
    });
    const nonRetryablePromise = limiter.schedule(nonRetryableTask);
    const nonRetryableAssertion = expect(nonRetryablePromise).rejects.toBeInstanceOf(ApiError);
    await vi.advanceTimersByTimeAsync(0);
    await nonRetryableAssertion;
    expect(nonRetryableTask).toHaveBeenCalledTimes(1);

    const preAborted = new AbortController();
    preAborted.abort();
    const skippedTask = vi.fn(async () => 'skipped');
    await expect(limiter.schedule(skippedTask, preAborted.signal)).rejects.toSatisfy(isAbortError);
    expect(skippedTask).not.toHaveBeenCalled();

    limiter.pauseFor(3000);
    const queuedController = new AbortController();
    const queuedTask = vi.fn(async () => 'queued');
    const queuedPromise = limiter.schedule(queuedTask, queuedController.signal);
    const queuedAssertion = expect(queuedPromise).rejects.toSatisfy(isAbortError);

    await vi.advanceTimersByTimeAsync(500);
    queuedController.abort();
    await queuedAssertion;

    await vi.advanceTimersByTimeAsync(3000);
    expect(queuedTask).not.toHaveBeenCalled();
  });
});
