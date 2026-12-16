export type ApiProvider = 'ANILIST' | 'JIKAN' | 'NEWS' | 'TRANSLATE' | 'EXTERNAL_SOURCE';

export class ApiError extends Error {
  readonly provider: ApiProvider;
  readonly status: number | null;
  readonly retryable: boolean;

  constructor(
    message: string,
    options: {
      provider: ApiProvider;
      status?: number | null;
      retryable?: boolean;
      cause?: unknown;
    },
  ) {
    super(message, { cause: options.cause });
    this.name = 'ApiError';
    this.provider = options.provider;
    this.status = options.status ?? null;
    this.retryable = options.retryable ?? false;
  }
}

export class RateLimitError extends ApiError {
  readonly retryAfterMs: number | null;

  constructor(
    provider: ApiProvider,
    message = `Límite de peticiones excedido en ${provider}.`,
    retryAfterMs: number | null = null,
  ) {
    super(message, { provider, status: 429, retryable: true });
    this.name = 'RateLimitError';
    this.retryAfterMs = retryAfterMs;
  }
}

export function createAbortError(signal?: AbortSignal): Error {
  if (signal?.reason instanceof Error) {
    return signal.reason;
  }
  const error = new Error('Operación cancelada.');
  error.name = 'AbortError';
  return error;
}

export function isAbortError(error: unknown): boolean {
  if (error instanceof DOMException && error.name === 'AbortError') {
    return true;
  }
  return error instanceof Error && error.name === 'AbortError';
}

export interface TimeoutSignalController {
  signal: AbortSignal;
  didTimeout: () => boolean;
  cleanup: () => void;
}

/**
 * Combines a hard timeout with an optional external `AbortSignal`.
 * Callers must invoke `cleanup()` inside a `finally` block to avoid leaking timers/listeners.
 */
export function createTimeoutSignal(
  timeoutMs: number,
  externalSignal?: AbortSignal,
): TimeoutSignalController {
  const controller = new AbortController();
  let timedOut = false;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const onExternalAbort = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
    controller.abort(externalSignal?.reason);
  };

  if (externalSignal?.aborted) {
    controller.abort(externalSignal.reason);
  } else {
    externalSignal?.addEventListener('abort', onExternalAbort, { once: true });
    timer = setTimeout(() => {
      timer = null;
      timedOut = true;
      controller.abort();
    }, timeoutMs);
  }

  return {
    signal: controller.signal,
    didTimeout: () => timedOut,
    cleanup: () => {
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
      externalSignal?.removeEventListener('abort', onExternalAbort);
    },
  };
}

export function parseRetryAfterMs(headerValue: string | null, nowMs = Date.now()): number | null {
  if (headerValue == null) {
    return null;
  }
  const trimmed = headerValue.trim();
  if (trimmed.length === 0) {
    return null;
  }

  if (/^\d+(\.\d+)?$/.test(trimmed)) {
    const seconds = Number(trimmed);
    return Number.isFinite(seconds) ? Math.max(0, Math.ceil(seconds * 1000)) : null;
  }

  const parsedDateMs = Date.parse(trimmed);
  if (Number.isFinite(parsedDateMs)) {
    return Math.max(0, parsedDateMs - nowMs);
  }

  return null;
}

interface QueuedTask<T> {
  run: () => Promise<T>;
  resolve: (value: T | PromiseLike<T>) => void;
  reject: (reason?: unknown) => void;
  signal?: AbortSignal;
  cleanupAbort?: () => void;
}

interface RateLimitedQueueOptions {
  minIntervalMs: number;
  maxConcurrency: number;
  maxRetries: number;
  baseBackoffMs: number;
  maxBackoffMs: number;
}

class RateLimitedQueue {
  private readonly minIntervalMs: number;
  private readonly maxConcurrency: number;
  private readonly maxRetries: number;
  private readonly baseBackoffMs: number;
  private readonly maxBackoffMs: number;

  private readonly queue: Array<QueuedTask<unknown>> = [];
  private inFlight = 0;
  private lastStartedAt = 0;
  private pausedUntil = 0;
  private pumpTimer: ReturnType<typeof setTimeout> | null = null;
  private pumpTimerTarget = 0;

  constructor(options: RateLimitedQueueOptions) {
    this.minIntervalMs = options.minIntervalMs;
    this.maxConcurrency = options.maxConcurrency;
    this.maxRetries = options.maxRetries;
    this.baseBackoffMs = options.baseBackoffMs;
    this.maxBackoffMs = options.maxBackoffMs;
  }

  pauseFor(ms: number): void {
    if (!Number.isFinite(ms) || ms <= 0) {
      return;
    }
    const target = Date.now() + ms;
    if (target > this.pausedUntil) {
      this.pausedUntil = target;
      if (this.queue.length > 0 && this.pumpTimer !== null && target > this.pumpTimerTarget) {
        this.schedulePump(target - Date.now());
      }
    }
  }

  getPausedUntil(): number {
    return this.pausedUntil;
  }

  async schedule<T>(task: () => Promise<T>, signal?: AbortSignal): Promise<T> {
    if (signal?.aborted) {
      throw createAbortError(signal);
    }

    for (let attempt = 0; attempt <= this.maxRetries; attempt += 1) {
      try {
        return await this.enqueue(task, signal);
      } catch (error) {
        if (isAbortError(error) || signal?.aborted) {
          throw createAbortError(signal);
        }

        if (error instanceof RateLimitError && attempt < this.maxRetries) {
          const backoffMs =
            error.retryAfterMs ?? Math.min(this.maxBackoffMs, this.baseBackoffMs * 2 ** attempt);
          this.pauseFor(backoffMs);
          continue;
        }

        throw error;
      }
    }

    throw new Error('Se agotaron los reintentos de la cola.');
  }

  private enqueue<T>(run: () => Promise<T>, signal?: AbortSignal): Promise<T> {
    if (signal?.aborted) {
      return Promise.reject(createAbortError(signal));
    }

    return new Promise<T>((resolve, reject) => {
      const entry: QueuedTask<T> = {
        run,
        resolve,
        reject,
        signal,
      };

      if (signal) {
        const onAbort = () => {
          const index = this.queue.indexOf(entry as QueuedTask<unknown>);
          if (index !== -1) {
            this.queue.splice(index, 1);
          }
          entry.cleanupAbort?.();
          reject(createAbortError(signal));
        };
        signal.addEventListener('abort', onAbort, { once: true });
        entry.cleanupAbort = () => {
          signal.removeEventListener('abort', onAbort);
        };
      }

      this.queue.push(entry as QueuedTask<unknown>);
      this.pump();
    });
  }

  private schedulePump(delayMs: number): void {
    const safeDelay = Math.max(0, Math.ceil(delayMs));
    const target = Date.now() + safeDelay;

    if (this.pumpTimer !== null) {
      if (target <= this.pumpTimerTarget) {
        return;
      }
      clearTimeout(this.pumpTimer);
      this.pumpTimer = null;
    }

    this.pumpTimerTarget = target;
    this.pumpTimer = setTimeout(() => {
      this.pumpTimer = null;
      this.pumpTimerTarget = 0;
      this.pump();
    }, safeDelay);
  }

  private pump(): void {
    while (this.inFlight < this.maxConcurrency && this.queue.length > 0) {
      const next = this.queue[0];
      if (!next) {
        return;
      }

      if (next.signal?.aborted) {
        this.queue.shift();
        next.cleanupAbort?.();
        next.reject(createAbortError(next.signal));
        continue;
      }

      const now = Date.now();
      const pauseWait = Math.max(0, this.pausedUntil - now);
      const intervalWait =
        this.minIntervalMs > 0 && this.lastStartedAt > 0
          ? Math.max(0, this.lastStartedAt + this.minIntervalMs - now)
          : 0;
      const waitMs = Math.max(pauseWait, intervalWait);

      if (waitMs > 0) {
        this.schedulePump(waitMs);
        return;
      }

      this.queue.shift();
      next.cleanupAbort?.();
      this.inFlight += 1;
      this.lastStartedAt = now;

      Promise.resolve()
        .then(() => next.run())
        .then(next.resolve, next.reject)
        .finally(() => {
          this.inFlight = Math.max(0, this.inFlight - 1);
          this.pump();
        });
    }
  }
}

export interface JikanRateLimiterOptions {
  minIntervalMs?: number;
  maxConcurrency?: number;
  maxRetries?: number;
  baseBackoffMs?: number;
  maxBackoffMs?: number;
}

export class JikanRateLimiter {
  private readonly queue: RateLimitedQueue;

  constructor(options: JikanRateLimiterOptions = {}) {
    this.queue = new RateLimitedQueue({
      minIntervalMs: options.minIntervalMs ?? 450,
      maxConcurrency: Math.min(2, options.maxConcurrency ?? 2),
      maxRetries: options.maxRetries ?? 3,
      baseBackoffMs: options.baseBackoffMs ?? 1000,
      maxBackoffMs: options.maxBackoffMs ?? 30_000,
    });
  }

  schedule<T>(task: () => Promise<T>, signal?: AbortSignal): Promise<T> {
    return this.queue.schedule(task, signal);
  }

  pauseFor(ms: number): void {
    this.queue.pauseFor(ms);
  }

  getPausedUntil(): number {
    return this.queue.getPausedUntil();
  }
}

export interface AniListRateLimiterOptions {
  maxConcurrency?: number;
  preventiveThreshold?: number;
  preventivePauseMs?: number;
  maxRetries?: number;
  baseBackoffMs?: number;
  maxBackoffMs?: number;
}

export type HeaderReader = Pick<Headers, 'get'>;

export class AniListRateLimiter {
  private readonly queue: RateLimitedQueue;
  private readonly preventiveThreshold: number;
  private readonly preventivePauseMs: number;
  private readonly maxBackoffMs: number;

  constructor(options: AniListRateLimiterOptions = {}) {
    this.preventiveThreshold = options.preventiveThreshold ?? 3;
    this.preventivePauseMs = options.preventivePauseMs ?? 2500;
    this.maxBackoffMs = options.maxBackoffMs ?? 60_000;

    this.queue = new RateLimitedQueue({
      minIntervalMs: 0,
      maxConcurrency: options.maxConcurrency ?? 2,
      maxRetries: options.maxRetries ?? 3,
      baseBackoffMs: options.baseBackoffMs ?? 2000,
      maxBackoffMs: this.maxBackoffMs,
    });
  }

  recordHeaders(headers: HeaderReader | null | undefined): void {
    if (!headers) {
      return;
    }

    const retryAfterMs = parseRetryAfterMs(headers.get('Retry-After'));
    if (retryAfterMs !== null && retryAfterMs > 0) {
      this.queue.pauseFor(Math.min(this.maxBackoffMs, retryAfterMs));
    }

    const remainingRaw = headers.get('X-RateLimit-Remaining');
    if (remainingRaw === null || remainingRaw.trim().length === 0) {
      return;
    }

    const remaining = Number(remainingRaw.trim());
    if (!Number.isFinite(remaining) || remaining > this.preventiveThreshold) {
      return;
    }

    const resetRaw = headers.get('X-RateLimit-Reset');
    if (resetRaw !== null && resetRaw.trim().length > 0) {
      const resetSeconds = Number(resetRaw.trim());
      if (Number.isFinite(resetSeconds)) {
        const waitMs = resetSeconds * 1000 - Date.now();
        if (waitMs > 0) {
          this.queue.pauseFor(Math.min(this.maxBackoffMs, waitMs));
          return;
        }
      }
    }

    this.queue.pauseFor(this.preventivePauseMs);
  }

  schedule<T>(task: () => Promise<T>, signal?: AbortSignal): Promise<T> {
    return this.queue.schedule(task, signal);
  }

  pauseFor(ms: number): void {
    this.queue.pauseFor(ms);
  }

  getPausedUntil(): number {
    return this.queue.getPausedUntil();
  }
}

export const jikanRateLimiter = new JikanRateLimiter();
export const anilistRateLimiter = new AniListRateLimiter();
