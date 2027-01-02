import type { Pool } from 'pg';
import { createLogger } from '@/lib/logger';
import { recordDbQuery, slowQueryThresholdMs } from '@/lib/metrics';

const log = createLogger({ mod: 'db' });

/**
 * نرمال‌سازی متن SQL برای لاگ: فاصله‌ها جمع می‌شوند و طول بریده می‌شود.
 * ⚠ پارامترها/مقادیر هرگز لاگ نمی‌شوند (ممکن است کد ملی یا دادهٔ شخصی باشند).
 */
export function normalizeSqlForLog(text: string, maxLen = 300): string {
  return String(text).replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

export interface ObservePoolQueriesOptions {
  /** نام استخر برای برچسب متریک: owner | rls */
  poolName?: 'owner' | 'rls';
  /** آستانهٔ کوئری کند (ms)؛ پیش‌فرض از AFAGH_SLOW_QUERY_MS */
  slowMs?: number;
  /** تابع زمان (تزریق‌پذیر برای تست) */
  now?: () => number;
}

const globalPools = globalThis as unknown as { __afaghQueryObservedPools?: WeakSet<Pool> };
const observed = globalPools.__afaghQueryObservedPools ??= new WeakSet<Pool>();

/**
 * پایش کوئری‌های pg روی استخر: زمان‌سنجی هر query، ثبت متریک و لاگ هشدار
 * برای کوئری‌های کند (افزایش کلاینت‌های تازه از رویداد connect).
 * هر دو سبک promise و callback حفظ می‌شود.
 */
export function observePoolQueries(pool: Pool, opts: ObservePoolQueriesOptions = {}): void {
  if (observed.has(pool)) return;
  observed.add(pool);
  const poolName = opts.poolName ?? 'owner';
  const slowMs = opts.slowMs ?? slowQueryThresholdMs();
  const now = opts.now ?? (() => {
    if (typeof performance !== 'undefined' && typeof performance.now === 'function') return performance.now();
    return Date.now();
  });

  pool.on('connect', (client: any) => {
    if (!client || typeof client.query !== 'function' || client.__afaghQueryObserved) return;
    client.__afaghQueryObserved = true;
    const orig = client.query.bind(client);

    client.query = function patchedQuery(...args: any[]) {
      const started = now();
      const first = args[0];
      const text = typeof first === 'string'
        ? first
        : first && typeof first === 'object' && typeof first.text === 'string'
          ? first.text
          : '';

      const finish = (ok: boolean) => {
        const ms = Math.max(0, now() - started);
        recordDbQuery({ pool: poolName, durationMs: ms, ok, slowMs });
        if (ms >= slowMs) {
          log.warn('db_slow_query', { pool: poolName, ms: Math.round(ms), ok, sql: normalizeSqlForLog(text) });
        }
      };

      const last = args[args.length - 1];
      if (typeof last === 'function') {
        args[args.length - 1] = function wrappedCallback(this: unknown, err: unknown, res: unknown) {
          finish(!err);
          return last.call(this, err, res);
        };
        return orig(...args);
      }

      const out = orig(...args);
      if (out && typeof out.then === 'function') {
        return out.then(
          (res: unknown) => { finish(true); return res; },
          (err: unknown) => { finish(false); throw err; },
        );
      }
      return out;
    };
  });
}
