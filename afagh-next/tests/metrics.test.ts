/**
 * ════════════════════════════════════════════════════════════════════════
 *  تست متریک‌های Prometheus و پایش کوئری کند (اقدام ۷ موج ۲)
 *
 *  بدون DB/Redis: رجیستری ناب، پوشش HTTP، مجوزدهی /api/metrics و
 *  observePoolQueries با استخر و کلاینت بدلی (EventEmitter) بررسی می‌شود.
 * ════════════════════════════════════════════════════════════════════════
 */
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import {
  createMetricsRegistry,
  dbQueriesTotal,
  dbSlowQueriesTotal,
  isMetricsAuthorized,
  recordDbQuery,
  renderMetrics,
  resetMetrics,
  slowQueryThresholdMs,
  withHttpMetrics,
} from '../src/lib/metrics';
import { normalizeSqlForLog, observePoolQueries } from '../src/db/pool-observe';

let pass = 0;
let fail = 0;
const ok = (cond: unknown, msg: string) => {
  if (cond) { pass++; console.log('  ✓ ' + msg); }
  else { fail++; console.error('  ✗ ' + msg); }
};

async function main() {
  // ── ۱) رجیستری ناب: counter/gauge/histogram و متن exposition ──
  {
    const r = createMetricsRegistry();
    const c = r.counter('demo_counter', 'شمارندهٔ نمونه');
    c.inc();
    c.inc({ route: '/x', method: 'GET' }, 2);
    c.inc({ method: 'GET', route: '/x' }); // ترتیب برچسب‌ها مهم نیست
    const g = r.gauge('demo_gauge', 'گیج نمونه');
    g.set(42, { pool: 'owner' });
    const h = r.histogram('demo_hist', 'هیستوگرام نمونه', [0.1, 0.5, 1]);
    h.observe(0.05);
    h.observe(0.3);
    h.observe(2);

    const text = r.render();
    ok(text.includes('# HELP demo_counter شمارندهٔ نمونه'), 'HELP شمارنده صادر می‌شود');
    ok(text.includes('# TYPE demo_counter counter'), 'TYPE counter صادر می‌شود');
    ok(text.includes('demo_counter 1'), 'شمارندهٔ بدون برچسب = ۱');
    ok(text.includes('demo_counter{method="GET",route="/x"} 3'), 'برچسب‌ها مرتب و تجمیع می‌شوند (۳)');
    ok(text.includes('demo_gauge{pool="owner"} 42'), 'گیج با برچسب ثبت می‌شود');
    ok(text.includes('demo_hist_bucket{le="0.1"} 1'), 'سبد ۰٫۱ شامل مشاهدهٔ ۰٫۰۵ است');
    ok(text.includes('demo_hist_bucket{le="0.5"} 2'), 'سبد ۰٫۵ تجمعی = ۲');
    ok(text.includes('demo_hist_bucket{le="+Inf"} 3'), 'سبد +Inf = کل مشاهدات (۳)');
    ok(text.includes('demo_hist_count 3') && text.includes('demo_hist_sum 2.35'), 'count و sum هیستوگرام درست‌اند');
    ok(h.count() === 3 && Math.abs(h.sum() - 2.35) < 1e-9, 'دسترسی برنامه‌ای count/sum درست است');

    // فرار کاراکترهای برچسب
    c.inc({ note: 'a"b\\c\nd' });
    ok(r.render().includes('note="a\\"b\\\\c\\nd"'), 'کاراکترهای ویژهٔ برچسب فرار داده می‌شوند');

    // reset
    r.reset();
    ok(!r.render().includes('demo_counter{method'), 'reset سری‌ها را پاک می‌کند');
  }

  // ── ۲) recordDbQuery: شمارنده، هیستوگرام، کوئری کند ──
  {
    resetMetrics();
    recordDbQuery({ pool: 'owner', durationMs: 10, ok: true, slowMs: 500 });
    recordDbQuery({ pool: 'owner', durationMs: 800, ok: true, slowMs: 500 });
    recordDbQuery({ pool: 'rls', durationMs: 5, ok: false, slowMs: 500 });
    const text = renderMetrics();
    ok(text.includes('afagh_db_queries_total{ok="true",pool="owner"} 2'), 'دو کوئری موفق owner ثبت شد');
    ok(text.includes('afagh_db_queries_total{ok="false",pool="rls"} 1'), 'کوئری ناموفق rls ثبت شد');
    ok(text.includes('afagh_db_slow_queries_total{pool="owner"} 1'), 'فقط کوئری ۸۰۰ms کند شمرده شد');
    ok(dbQueriesTotal.get({ pool: 'owner', ok: 'true' }) === 2, 'دسترسی برنامه‌ای شمارندهٔ کوئری درست است');
    ok(dbSlowQueriesTotal.get({ pool: 'owner' }) === 1, 'شمارندهٔ کند درست است');
  }

  // ── ۳) withHttpMetrics: موفق و خطا ──
  {
    resetMetrics();
    const route = '/api/v1/health';
    const wrapped = withHttpMetrics(route, async () => Response.json({ ok: true }));
    const res = await wrapped(new Request('http://localhost/api/v1/health'));
    ok(res.status === 200, 'پاسخ هندلر دست‌نخورده برمی‌گردد');
    let text = renderMetrics();
    ok(text.includes('afagh_http_requests_total{method="GET",route="/api/v1/health",status="200"} 1'),
      'درخواست موفق با متد/الگو/وضعیت ثبت شد');
    ok(text.includes('afagh_http_request_duration_seconds_count{method="GET",route="/api/v1/health"} 1'),
      'مدت درخواست در هیستوگرام ثبت شد');

    const failing = withHttpMetrics('/api/v1/boom', async () => { throw new Error('x'); });
    let threw = false;
    try { await failing(new Request('http://localhost/api/v1/boom')); } catch { threw = true; }
    ok(threw, 'خطای هندلر به بیرون پرتاب می‌شود');
    text = renderMetrics();
    ok(text.includes('afagh_http_requests_total{method="GET",route="/api/v1/boom",status="500"} 1'),
      'درخواست خطادار با وضعیت ۵۰۰ ثبت شد');
  }

  // ── ۴) مجوزدهی /api/metrics ──
  {
    const hdr = (v?: string) => new Headers(v ? { authorization: v } : {});
    ok(isMetricsAuthorized(hdr('Bearer secret-token-123'), { NODE_ENV: 'production', METRICS_TOKEN: 'secret-token-123' }),
      'توکن درست ⇒ مجاز (production)');
    ok(!isMetricsAuthorized(hdr('Bearer wrong-token-000'), { NODE_ENV: 'production', METRICS_TOKEN: 'secret-token-123' }),
      'توکن غلط ⇒ غیرمجاز');
    ok(!isMetricsAuthorized(hdr(), { NODE_ENV: 'production', METRICS_TOKEN: 'secret-token-123' }),
      'بدون هدر ⇒ غیرمجاز وقتی توکن تنظیم است');
    ok(!isMetricsAuthorized(hdr('Basic abc'), { NODE_ENV: 'production', METRICS_TOKEN: 'secret-token-123' }),
      'طرح غیر Bearer ⇒ غیرمجاز');
    ok(!isMetricsAuthorized(hdr(), { NODE_ENV: 'production' }),
      'production بدون METRICS_TOKEN ⇒ بسته (fail-closed)');
    ok(isMetricsAuthorized(hdr(), { NODE_ENV: 'development' }),
      'توسعه بدون METRICS_TOKEN ⇒ باز');
  }

  // ── ۵) آستانهٔ کوئری کند و نرمال‌سازی SQL ──
  {
    ok(slowQueryThresholdMs({ AFAGH_SLOW_QUERY_MS: '250' } as unknown as NodeJS.ProcessEnv) === 250, 'آستانه از ENV خوانده می‌شود');
    ok(slowQueryThresholdMs({ AFAGH_SLOW_QUERY_MS: 'abc' } as unknown as NodeJS.ProcessEnv) === 500, 'مقدار نامعتبر ⇒ پیش‌فرض ۵۰۰');
    ok(slowQueryThresholdMs({} as NodeJS.ProcessEnv) === 500, 'نبود ENV ⇒ پیش‌فرض ۵۰۰');
    const norm = normalizeSqlForLog('  select\n  *\tfrom   users\n where id = $1  ');
    ok(norm === 'select * from users where id = $1', 'فاصله/خط جدید SQL جمع می‌شود');
    ok(normalizeSqlForLog('x'.repeat(500), 100).length === 100, 'متن بلند SQL بریده می‌شود');
  }

  // ── ۶) observePoolQueries: مسیر promise و callback + کوئری کند ──
  {
    resetMetrics();
    let t = 0;
    const pool = new EventEmitter() as any;
    observePoolQueries(pool, { poolName: 'owner', slowMs: 500, now: () => t });

    // کلاینت promise
    const clientA: any = { query: async (_text: string) => { t += 600; return { rows: [] }; } };
    pool.emit('connect', clientA);
    const rA = await clientA.query('select   *   from students where id=$1', [1]);
    ok(Array.isArray(rA.rows), 'پاسخ query دست‌نخورده برمی‌گردد');
    let text = renderMetrics();
    ok(text.includes('afagh_db_queries_total{ok="true",pool="owner"} 1'), 'کوئری promise در متریک ثبت شد');
    ok(text.includes('afagh_db_slow_queries_total{pool="owner"} 1'), 'کوئری ۶۰۰ms کند ثبت شد');

    // کلاینت callback
    const clientB: any = {
      query: (text: string, cb: (err: unknown, res: unknown) => void) => { t += 5; cb(null, { rows: [], text }); },
    };
    pool.emit('connect', clientB);
    let cbRes: any = null;
    clientB.query('select 2', (err: unknown, res: any) => { if (!err) cbRes = res; });
    ok(cbRes && cbRes.text === 'select 2', 'سبک callback حفظ می‌شود و نتیجه می‌رسد');
    text = renderMetrics();
    ok(text.includes('afagh_db_queries_total{ok="true",pool="owner"} 2'), 'کوئری callback هم در متریک ثبت شد');
    ok(text.includes('afagh_db_slow_queries_total{pool="owner"} 1'), 'کوئری سریع کند شمرده نشد');

    // خطای query (promise) ⇒ ok=false و پرتاب مجدد
    const clientC: any = { query: async () => { t += 2; throw new Error('boom'); } };
    pool.emit('connect', clientC);
    let threw = false;
    try { await clientC.query('select broken'); } catch { threw = true; }
    ok(threw, 'خطای query دوباره پرتاب می‌شود');
    ok(renderMetrics().includes('afagh_db_queries_total{ok="false",pool="owner"} 1'), 'کوئری ناموفق با ok=false ثبت شد');
  }

  console.log(`\n${fail === 0 ? '✅' : '❌'} metrics.test.ts — pass=${pass} fail=${fail}`);
  process.exit(fail === 0 ? 0 : 1);
}

main().catch((err) => { console.error(err); process.exit(1); });
