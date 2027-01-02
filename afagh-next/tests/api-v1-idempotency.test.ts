/**
 * ════════════════════════════════════════════════════════════════════════
 *  تست قرارداد Idempotency-Key (اقدام ۳ موج ۲)
 *
 *  موتور ناب است (بدون DB/Next runtime)؛ اینجا رفتار واقعی runIdempotent
 *  با Request/Response وب بررسی می‌شود: بازپخش همان کلید، تعارض محتوا،
 *  کلید نامعتبر، آزادسازی پس از خطا، TTL و پردازش هم‌زمان.
 * ════════════════════════════════════════════════════════════════════════
 */
import assert from 'node:assert/strict';
import {
  IDEMPOTENCY_HEADER,
  IDEMPOTENCY_REPLAY_HEADER,
  createMemoryIdempotencyStore,
  parseIdempotencyKey,
  requestFingerprint,
  runIdempotent,
} from '../src/lib/api-v1/idempotency';

let pass = 0;
let fail = 0;
const ok = (cond: unknown, msg: string) => {
  if (cond) { pass++; console.log('  ✓ ' + msg); }
  else { fail++; console.error('  ✗ ' + msg); }
};

const mkReq = (opts: { method?: string; url?: string; key?: string; body?: string } = {}) => {
  const headers: Record<string, string> = {};
  if (opts.key !== undefined) headers[IDEMPOTENCY_HEADER] = opts.key;
  const method = opts.method ?? 'POST';
  return new Request(opts.url ?? 'http://localhost/api/v1/things', {
    method,
    headers,
    ...(method === 'GET' || method === 'HEAD' ? {} : { body: opts.body ?? '{"a":1}' }),
  });
};

async function main() {
  // ── ۱) اعتبارسنجی کلید ──
  ok(parseIdempotencyKey('order-12345').ok, 'کلید معتبر «order-12345» پذیرفته می‌شود');
  ok(parseIdempotencyKey('  order-12345  ').ok, 'فاصلهٔ ابتدا/انتها trim می‌شود');
  ok(!parseIdempotencyKey('short').ok, 'کلید کوتاه‌تر از ۸ کاراکتر رد می‌شود');
  ok(!parseIdempotencyKey('has space inside').ok, 'کلید با فاصله رد می‌شود');
  ok(!parseIdempotencyKey('bad/slash/key').ok, 'کلید با کاراکتر غیرمجاز رد می‌شود');
  ok(!parseIdempotencyKey('x'.repeat(256)).ok, 'کلید بلندتر از ۲۵۵ رد می‌شود');
  ok(parseIdempotencyKey('').ok === false, 'کلید خالی رد می‌شود');

  // ── ۲) بدون سرآیند ⇒ عبور مستقیم، هر بار اجرا ──
  {
    const store = createMemoryIdempotencyStore();
    let calls = 0;
    const handler = async () => { calls++; return Response.json({ ok: true, n: calls }); };
    await runIdempotent(mkReq(), handler, store);
    await runIdempotent(mkReq(), handler, store);
    ok(calls === 2, 'بدون Idempotency-Key هندلر هر بار اجرا می‌شود (۲ بار)');
  }

  // ── ۳) همان کلید + همان محتوا ⇒ بازپخش، هندلر یک بار ──
  {
    const store = createMemoryIdempotencyStore();
    let calls = 0;
    const handler = async () => { calls++; return Response.json({ ok: true, createdId: 77 }, { status: 201 }); };
    const first = await runIdempotent(mkReq({ key: 'order-12345', body: '{"x":1}' }), handler, store);
    const second = await runIdempotent(mkReq({ key: 'order-12345', body: '{"x":1}' }), handler, store);
    ok(calls === 1, 'همان کلید + همان بدنه ⇒ هندلر فقط یک بار اجرا شد');
    ok(first.status === 201 && second.status === 201, 'وضعیت پاسخ بازپخش‌شده ۲۰۱ است');
    ok(second.headers.get(IDEMPOTENCY_REPLAY_HEADER) === 'true', 'پاسخ بازپخش‌شده هدر Idempotency-Replayed: true دارد');
    ok(first.headers.get(IDEMPOTENCY_REPLAY_HEADER) === null, 'پاسخ نخست هدر بازپخش ندارد');
    const [b1, b2] = [await first.json(), await second.json()];
    ok(JSON.stringify(b1) === JSON.stringify(b2), 'بدنهٔ بازپخش دقیقاً همان پاسخ نخست است');
  }

  // ── ۴) همان کلید + بدنهٔ متفاوت ⇒ ۴۰۹ تعارض ──
  {
    const store = createMemoryIdempotencyStore();
    let calls = 0;
    const handler = async () => { calls++; return Response.json({ ok: true }); };
    await runIdempotent(mkReq({ key: 'order-99999', body: '{"x":1}' }), handler, store);
    const conflict = await runIdempotent(mkReq({ key: 'order-99999', body: '{"x":2}' }), handler, store);
    ok(conflict.status === 409, 'همان کلید با بدنهٔ متفاوت ⇒ ۴۰۹');
    ok((await conflict.json()).code === 'IDEMPOTENCY_CONFLICT', 'کد خطا IDEMPOTENCY_CONFLICT است');
    ok(calls === 1, 'درخواست متعارض هندلر را دوباره اجرا نکرد');
  }

  // ── ۵) همان کلید + مسیر متفاوت ⇒ تعارض ──
  {
    const store = createMemoryIdempotencyStore();
    const handler = async () => Response.json({ ok: true });
    await runIdempotent(mkReq({ key: 'path-key-123', url: 'http://localhost/api/v1/a', body: '{}' }), handler, store);
    const c = await runIdempotent(mkReq({ key: 'path-key-123', url: 'http://localhost/api/v1/b', body: '{}' }), handler, store);
    ok(c.status === 409, 'همان کلید روی مسیر متفاوت ⇒ ۴۰۹ تعارض');
  }

  // ── ۶) کلید نامعتبر ⇒ ۴۰۰ بدون اجرای هندلر ──
  {
    const store = createMemoryIdempotencyStore();
    let calls = 0;
    const handler = async () => { calls++; return Response.json({ ok: true }); };
    const res = await runIdempotent(mkReq({ key: 'bad key!' }), handler, store);
    ok(res.status === 400, 'کلید نامعتبر ⇒ ۴۰۰');
    ok((await res.json()).code === 'INVALID_IDEMPOTENCY_KEY', 'کد خطا INVALID_IDEMPOTENCY_KEY است');
    ok(calls === 0, 'کلید نامعتبر هندلر را اجرا نکرد');
  }

  // ── ۷) خطای هندلر ⇒ کلید آزاد و تلاش دوباره ممکن ──
  {
    const store = createMemoryIdempotencyStore();
    let calls = 0;
    const failing = async () => { calls++; throw new Error('boom'); };
    let threw = false;
    try { await runIdempotent(mkReq({ key: 'retry-key-123' }), failing, store); } catch { threw = true; }
    ok(threw, 'خطای هندلر به بیرون پرتاب می‌شود');
    const okRes = await runIdempotent(mkReq({ key: 'retry-key-123' }), async () => { calls++; return Response.json({ ok: true }); }, store);
    ok(okRes.status === 200 && calls === 2, 'پس از خطا، همان کلید دوباره قابل استفاده است');
  }

  // ── ۸) TTL: پس از انقضا کلید تازه محسوب می‌شود ──
  {
    let t = 1_000_000;
    const store = createMemoryIdempotencyStore({ ttlMs: 1000, now: () => t });
    let calls = 0;
    const handler = async () => { calls++; return Response.json({ ok: true }); };
    await runIdempotent(mkReq({ key: 'ttl-key-1234' }), handler, store);
    await runIdempotent(mkReq({ key: 'ttl-key-1234' }), handler, store);
    ok(calls === 1, 'پیش از انقضا بازپخش شد (۱ اجرا)');
    t += 1001;
    await runIdempotent(mkReq({ key: 'ttl-key-1234' }), handler, store);
    ok(calls === 2, 'پس از انقضای TTL هندلر دوباره اجرا شد');
  }

  // ── ۹) هم‌زمانی: کلید درحال‌پردازش ⇒ تعارض ──
  {
    const store = createMemoryIdempotencyStore();
    const fp = await requestFingerprint('POST', '/api/v1/things', '{}');
    const b1 = store.begin('inflight-key-1', fp);
    const b2 = store.begin('inflight-key-1', fp);
    ok(b1.state === 'new', 'نخستین begin کلید را «جدید» علامت می‌زند');
    ok(b2.state === 'conflict', 'begin دوم تا پیش از complete ⇒ conflict (جلوگیری از پردازش هم‌زمان)');
    store.release('inflight-key-1');
    ok(store.begin('inflight-key-1', fp).state === 'new', 'پس از release کلید آزاد و دوباره «جدید» است');
  }

  // ── ۱۰) اثرانگشت: حساس به متد/مسیر/بدنه ──
  {
    const a = await requestFingerprint('POST', '/api/v1/x', '{"a":1}');
    const b = await requestFingerprint('POST', '/api/v1/x', '{"a":2}');
    const c = await requestFingerprint('PUT', '/api/v1/x', '{"a":1}');
    const d = await requestFingerprint('POST', '/api/v1/y', '{"a":1}');
    ok(a !== b && a !== c && a !== d, 'اثرانگشت با تغییر بدنه/متد/مسیر عوض می‌شود');
    ok((await requestFingerprint('post', '/api/v1/x', '{"a":1}')) === a, 'متد به بزرگی/کوچکی حروف حساس نیست');
  }

  console.log(`\n${fail === 0 ? '✅' : '❌'} api-v1-idempotency.test.ts — pass=${pass} fail=${fail}`);
  process.exit(fail === 0 ? 0 : 1);
}

main().catch((err) => { console.error(err); process.exit(1); });
