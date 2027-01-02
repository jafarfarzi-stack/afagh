// ════════════════════════════════════════════════════════════════════════
//  متریک‌های Prometheus و ابزار سنجش HTTP/DB (اقدام ۷ موج ۲ — باقی‌مانده)
//
//  چرا وجود دارد:
//    ممیزی: هیچ endpoint متریک و لاگ کوئری کند وجود نداشت. این ماژول بدون
//    هیچ وابستگی خارجی (بدون prom-client) رجیستری سبکِ متن‌نمای Prometheus
//    را می‌سازد: counter/gauge/histogram با برچسب‌های کران‌دار.
//    قاعدهٔ کاردینالیتی: برچسب مسیر باید «الگوی مسیر» باشد (مثل
//    /api/v1/health)، هرگز مسیر خام با شناسهٔ متغیر — وگرنه سری‌ها منفجر می‌شوند.
//
//  خروجی: renderMetrics() متن exposition نسخهٔ 0.0.4 (سازگار با Prometheus).
// ════════════════════════════════════════════════════════════════════════

export type MetricLabels = Record<string, string | number>;

const DEFAULT_BUCKETS = [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10];

function escapeLabelValue(v: string): string {
  return v.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n');
}

function labelsKey(labels?: MetricLabels): string {
  if (!labels) return '';
  const keys = Object.keys(labels).sort();
  if (keys.length === 0) return '';
  return keys.map((k) => `${k}="${escapeLabelValue(String(labels[k]))}"`).join(',');
}

function fmtNum(v: number): string {
  if (!Number.isFinite(v)) return '0';
  return Number.isInteger(v) ? String(v) : String(Number(v.toFixed(9)));
}

function combineLabels(base: string, extra: string): string {
  if (!base) return `{${extra}}`;
  return `{${base},${extra}}`;
}

export interface CounterHandle {
  inc(labels?: MetricLabels, value?: number): void;
  get(labels?: MetricLabels): number;
}

export interface GaugeHandle {
  set(value: number, labels?: MetricLabels): void;
  inc(labels?: MetricLabels, value?: number): void;
  get(labels?: MetricLabels): number;
}

export interface HistogramHandle {
  observe(value: number, labels?: MetricLabels): void;
  count(labels?: MetricLabels): number;
  sum(labels?: MetricLabels): number;
}

export interface MetricsRegistry {
  counter(name: string, help: string): CounterHandle;
  gauge(name: string, help: string): GaugeHandle;
  histogram(name: string, help: string, buckets?: number[]): HistogramHandle;
  render(): string;
  reset(): void;
}

/** رجیستری مستقل (برای تست و استفاده‌های جدا) — بدون حالت جهانی. */
export function createMetricsRegistry(): MetricsRegistry {
  type CounterEntry = { help: string; series: Map<string, number> };
  type GaugeEntry = { help: string; series: Map<string, number> };
  type HistEntry = {
    help: string;
    buckets: number[];
    series: Map<string, { counts: number[]; sum: number; count: number }>;
  };
  const counters = new Map<string, CounterEntry>();
  const gauges = new Map<string, GaugeEntry>();
  const histograms = new Map<string, HistEntry>();

  const ensureCounter = (name: string, help: string): CounterEntry => {
    let e = counters.get(name);
    if (!e) { e = { help, series: new Map() }; counters.set(name, e); }
    return e;
  };
  const ensureGauge = (name: string, help: string): GaugeEntry => {
    let e = gauges.get(name);
    if (!e) { e = { help, series: new Map() }; gauges.set(name, e); }
    return e;
  };
  const ensureHist = (name: string, help: string, buckets?: number[]): HistEntry => {
    let e = histograms.get(name);
    if (!e) {
      const b = (buckets && buckets.length ? [...buckets] : [...DEFAULT_BUCKETS]).sort((x, y) => x - y);
      e = { help, buckets: b, series: new Map() };
      histograms.set(name, e);
    }
    return e;
  };

  return {
    counter(name, help) {
      const entry = ensureCounter(name, help);
      return {
        inc(labels, value = 1) {
          const key = labelsKey(labels);
          entry.series.set(key, (entry.series.get(key) ?? 0) + value);
        },
        get(labels) {
          return entry.series.get(labelsKey(labels)) ?? 0;
        },
      };
    },
    gauge(name, help) {
      const entry = ensureGauge(name, help);
      return {
        set(value, labels) { entry.series.set(labelsKey(labels), value); },
        inc(labels, value = 1) {
          const key = labelsKey(labels);
          entry.series.set(key, (entry.series.get(key) ?? 0) + value);
        },
        get(labels) { return entry.series.get(labelsKey(labels)) ?? 0; },
      };
    },
    histogram(name, help, buckets) {
      const entry = ensureHist(name, help, buckets);
      const getSeries = (labels?: MetricLabels) => {
        const key = labelsKey(labels);
        let s = entry.series.get(key);
        if (!s) {
          s = { counts: new Array(entry.buckets.length + 1).fill(0), sum: 0, count: 0 };
          entry.series.set(key, s);
        }
        return s;
      };
      return {
        observe(value, labels) {
          const s = getSeries(labels);
          const v = Number.isFinite(value) && value >= 0 ? value : 0;
          let idx = entry.buckets.findIndex((b) => v <= b);
          if (idx < 0) idx = entry.buckets.length; // +Inf
          s.counts[idx] += 1;
          s.sum += v;
          s.count += 1;
        },
        count(labels) { return entry.series.get(labelsKey(labels))?.count ?? 0; },
        sum(labels) { return entry.series.get(labelsKey(labels))?.sum ?? 0; },
      };
    },
    render() {
      const lines: string[] = [];
      for (const [name, e] of counters) {
        lines.push(`# HELP ${name} ${e.help}`);
        lines.push(`# TYPE ${name} counter`);
        if (e.series.size === 0) lines.push(`${name} 0`);
        for (const [key, val] of e.series) {
          lines.push(key ? `${name}{${key}} ${fmtNum(val)}` : `${name} ${fmtNum(val)}`);
        }
      }
      for (const [name, e] of gauges) {
        lines.push(`# HELP ${name} ${e.help}`);
        lines.push(`# TYPE ${name} gauge`);
        if (e.series.size === 0) lines.push(`${name} 0`);
        for (const [key, val] of e.series) {
          lines.push(key ? `${name}{${key}} ${fmtNum(val)}` : `${name} ${fmtNum(val)}`);
        }
      }
      for (const [name, e] of histograms) {
        lines.push(`# HELP ${name} ${e.help}`);
        lines.push(`# TYPE ${name} histogram`);
        for (const [key, s] of e.series) {
          let cumulative = 0;
          for (let i = 0; i < e.buckets.length; i++) {
            cumulative += s.counts[i];
            lines.push(`${name}_bucket${combineLabels(key, `le="${fmtNum(e.buckets[i])}"`)} ${fmtNum(cumulative)}`);
          }
          lines.push(`${name}_bucket${combineLabels(key, 'le="+Inf"')} ${fmtNum(s.count)}`);
          lines.push(key ? `${name}_sum{${key}} ${fmtNum(s.sum)}` : `${name}_sum ${fmtNum(s.sum)}`);
          lines.push(key ? `${name}_count{${key}} ${fmtNum(s.count)}` : `${name}_count ${fmtNum(s.count)}`);
        }
      }
      return lines.join('\n') + '\n';
    },
    reset() {
      for (const e of counters.values()) e.series.clear();
      for (const e of gauges.values()) e.series.clear();
      for (const e of histograms.values()) e.series.clear();
    },
  };
}

// ════════════ رجیستری پیش‌فرض فرآیند + متریک‌های اپ ════════════

const registry = createMetricsRegistry();

export const httpRequestsTotal = registry.counter(
  'afagh_http_requests_total',
  'تعداد کل درخواست‌های HTTP بر اساس متد، الگوی مسیر و وضعیت.',
);
export const httpRequestDuration = registry.histogram(
  'afagh_http_request_duration_seconds',
  'مدت پاسخ‌دهی درخواست‌های HTTP (ثانیه) بر اساس متد و الگوی مسیر.',
);
export const dbQueriesTotal = registry.counter(
  'afagh_db_queries_total',
  'تعداد کل کوئری‌های پایگاه‌داده بر اساس استخر و موفقیت.',
);
export const dbQueryDuration = registry.histogram(
  'afagh_db_query_duration_seconds',
  'مدت اجرای کوئری پایگاه‌داده (ثانیه) بر اساس استخر.',
);
export const dbSlowQueriesTotal = registry.counter(
  'afagh_db_slow_queries_total',
  'تعداد کوئری‌های کند پایگاه‌داده (بیش از آستانهٔ AFAGH_SLOW_QUERY_MS).',
);

/** متن exposition متریک‌های فرآیند (برای /api/metrics). */
export function renderMetrics(): string {
  return registry.render();
}

/** پاک‌سازی متریک‌ها (فقط تست). */
export function resetMetrics(): void {
  registry.reset();
}

/** آستانهٔ پیش‌فرض کوئری کند: AFAGH_SLOW_QUERY_MS یا ۵۰۰ms. */
export function slowQueryThresholdMs(env: NodeJS.ProcessEnv = process.env): number {
  const raw = Number(String(env.AFAGH_SLOW_QUERY_MS ?? '').trim());
  return Number.isFinite(raw) && raw > 0 ? raw : 500;
}

/** ثبت نتیجهٔ یک کوئری DB (هم‌زمان متریک و شمارندهٔ کند). */
export function recordDbQuery(input: { pool: string; durationMs: number; ok: boolean; slowMs?: number }): void {
  const { pool, durationMs, ok } = input;
  const slowMs = input.slowMs ?? slowQueryThresholdMs();
  dbQueriesTotal.inc({ pool, ok: String(ok) });
  dbQueryDuration.observe(durationMs / 1000, { pool });
  if (durationMs >= slowMs) dbSlowQueriesTotal.inc({ pool });
}

function nowMs(): number {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') return performance.now();
  return Date.now();
}

/**
 * پوشش هندلر HTTP با متریک — الگوی مسیر باید ثابت باشد (مثل '/api/v1/health').
 * در صورت پرتاب خطا، وضعیت ۵۰۰ ثبت و خطا دوباره پرتاب می‌شود.
 */
export function withHttpMetrics<Req extends Request, Rest extends unknown[]>(
  routePattern: string,
  handler: (req: Req, ...rest: Rest) => Promise<Response> | Response,
): (req: Req, ...rest: Rest) => Promise<Response> {
  return async (req: Req, ...rest: Rest): Promise<Response> => {
    const started = nowMs();
    let status = 500;
    try {
      const res = await handler(req, ...rest);
      status = res.status;
      return res;
    } finally {
      const seconds = Math.max(0, (nowMs() - started) / 1000);
      httpRequestsTotal.inc({ method: req.method, route: routePattern, status: String(status) });
      httpRequestDuration.observe(seconds, { method: req.method, route: routePattern });
    }
  };
}

/** مقایسهٔ ثابت‌زمان رشته‌ها (طول‌های متفاوت بلافاصله رد می‌شوند). */
function timingSafeEqual(a: string, b: string): boolean {
  const ea = new TextEncoder().encode(a);
  const eb = new TextEncoder().encode(b);
  if (ea.length !== eb.length) return false;
  let diff = 0;
  for (let i = 0; i < ea.length; i++) diff |= ea[i] ^ eb[i];
  return diff === 0;
}

/**
 * مجوز دسترسی به /api/metrics:
 *  - اگر METRICS_TOKEN تنظیم باشد: فقط `Authorization: Bearer <token>` درست.
 *  - اگر تنظیم نباشد: در production بسته (fail-closed)، در توسعه باز.
 */
export function isMetricsAuthorized(
  headers: { get(name: string): string | null },
  env: { NODE_ENV?: string; METRICS_TOKEN?: string } = process.env,
): boolean {
  const token = String(env.METRICS_TOKEN ?? '').trim();
  if (token) {
    const auth = headers.get('authorization') ?? '';
    const m = /^Bearer\s+(.+)$/i.exec(auth.trim());
    if (!m) return false;
    return timingSafeEqual(m[1].trim(), token);
  }
  return env.NODE_ENV !== 'production';
}
