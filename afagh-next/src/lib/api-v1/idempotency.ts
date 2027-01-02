// ════════════════════════════════════════════════════════════════════════
//  قرارداد Idempotency-Key برای API نسخه‌بندی‌شدهٔ /v1 (اقدام ۳ موج ۲)
//
//  چرا وجود دارد:
//    ممیزی: هیچ‌یک از ۱۲۷ route.ts سرآیند Idempotency-Key را نمی‌فهمد؛
//    تکرار یک درخواست جهتیابنده (قطعی شبکه/تلاش دوبارهٔ کلاینت) می‌تواند
//    رکورد/سند/پرداخت تکراری بسازد. این ماژول قرارداد را **ناب و بدون DB**
//    نگه می‌دارد تا واحدتست‌پذیر باشد:
//      ۱) اعتبارسنجی کلید (طول ۸..۲۵۵، کاراکترهای امن)
//      ۲) اثرانگشت درخواست (متد + مسیر + هش بدنه) برای تشخیص تعارض
//      ۳) حافظهٔ نتیجه با TTL: همان کلید + همان محتوا ⇒ بازپخش پاسخ قبلی؛
//         همان کلید + محتوای متفاوت ⇒ ۴۰۹ تعارض.
//
//  ⚠ پیاده‌سازی حافظهٔ فعلی درون‌پردازه‌ای است (dev/تک‌نمونه)؛ نسخهٔ
//    پایدار چندنمونه‌ای نیازمند جدول پایگاه‌داده است (فاز بعد، وابسته به
//    مهاجرت اسکیما — اقدام ۲).
// ════════════════════════════════════════════════════════════════════════

export const IDEMPOTENCY_HEADER = 'idempotency-key';
export const IDEMPOTENCY_REPLAY_HEADER = 'idempotency-replayed';
export const DEFAULT_IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_KEY_LENGTH = 255;
const MIN_KEY_LENGTH = 8;
const KEY_RE = /^[A-Za-z0-9._:-]+$/;

export type ParseKeyResult =
  | { ok: true; key: string }
  | { ok: false; code: 'INVALID_IDEMPOTENCY_KEY'; message: string };

/** اعتبارسنجی سرآیند Idempotency-Key (trim + الگوی امن + طول). */
export function parseIdempotencyKey(raw: string | null | undefined): ParseKeyResult {
  const key = (raw ?? '').trim();
  if (key.length < MIN_KEY_LENGTH || key.length > MAX_KEY_LENGTH || !KEY_RE.test(key)) {
    return {
      ok: false,
      code: 'INVALID_IDEMPOTENCY_KEY',
      message: 'سرآیند Idempotency-Key باید ۸ تا ۲۵۵ کاراکتر از حروف/ارقام لاتین یا . _ : - باشد.',
    };
  }
  return { ok: true, key };
}

/** هش SHA-256 به‌صورت hex — با Web Crypto (سازگار با Node 22 و edge). */
export async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * اثرانگشت درخواست: متد + مسیر (+ query) + هش بدنه.
 * دو درخواست با یک کلید فقط وقتی «تکرار» محسوب می‌شوند که اثرانگشتشان یکی باشد.
 */
export async function requestFingerprint(method: string, pathWithQuery: string, bodyText: string): Promise<string> {
  const bodyHash = await sha256Hex(bodyText);
  return sha256Hex(`${method.toUpperCase()}\n${pathWithQuery}\n${bodyHash}`);
}

export interface StoredIdempotentResponse {
  status: number;
  body: string;
  contentType: string;
  headers?: Record<string, string>;
  storedAt: number;
  fingerprint: string;
}

type Entry =
  | { state: 'pending'; fingerprint: string; storedAt: number }
  | ({ state: 'done' } & StoredIdempotentResponse);

export type BeginResult =
  | { state: 'new' }
  | { state: 'replay'; entry: StoredIdempotentResponse }
  | { state: 'conflict' };

export interface IdempotencyStore {
  begin(key: string, fingerprint: string): BeginResult;
  complete(key: string, fingerprint: string, res: Omit<StoredIdempotentResponse, 'storedAt' | 'fingerprint'>): void;
  release(key: string): void;
}

export interface MemoryIdempotencyStoreOptions {
  ttlMs?: number;
  maxEntries?: number;
  now?: () => number;
}

/**
 * حافظهٔ درون‌پردازه‌ای با TTL و سقف اندازه (حذف قدیمی‌ترین در سرریز).
 * وضعیت «pending» از پردازش هم‌زمان دو درخواست با یک کلید جلوگیری می‌کند.
 */
export function createMemoryIdempotencyStore(opts: MemoryIdempotencyStoreOptions = {}): IdempotencyStore {
  const ttlMs = opts.ttlMs ?? DEFAULT_IDEMPOTENCY_TTL_MS;
  const maxEntries = Math.max(1, opts.maxEntries ?? 1000);
  const now = opts.now ?? (() => Date.now());
  const map = new Map<string, Entry>();

  function prune(): void {
    const t = now();
    for (const [k, v] of map) {
      if (t - v.storedAt > ttlMs) map.delete(k);
    }
    while (map.size > maxEntries) {
      const oldest = map.keys().next();
      if (oldest.done) break;
      map.delete(oldest.value);
    }
  }

  return {
    begin(key, fingerprint) {
      prune();
      const existing = map.get(key);
      if (!existing) {
        map.set(key, { state: 'pending', fingerprint, storedAt: now() });
        return { state: 'new' };
      }
      if (existing.fingerprint !== fingerprint) return { state: 'conflict' };
      if (existing.state === 'pending') return { state: 'conflict' }; // هم‌زمان در پردازش
      const { state: _s, ...entry } = existing;
      return { state: 'replay', entry };
    },
    complete(key, fingerprint, res) {
      map.set(key, { state: 'done', ...res, storedAt: now(), fingerprint });
    },
    release(key) {
      const existing = map.get(key);
      if (existing && existing.state === 'pending') map.delete(key);
    },
  };
}

/** حافظهٔ پیش‌فرض فرآیند (تک‌نمونه). */
export const defaultIdempotencyStore: IdempotencyStore = createMemoryIdempotencyStore();

const JSON_HEADERS = { 'content-type': 'application/json; charset=utf-8' };

/**
 * اجرای جهتیابنده با پشتیبانی Idempotency-Key.
 *  - بدون سرآیند ⇒ رفتار عادی (هندلر مستقیم).
 *  - کلید نامعتبر ⇒ ۴۰۰ INVALID_IDEMPOTENCY_KEY.
 *  - همان کلید + همان اثرانگشت ⇒ بازپخش پاسخ ذخیره‌شده + هدر Idempotency-Replayed: true.
 *  - همان کلید + محتوای متفاوت یا درحال‌پردازش ⇒ ۴۰۹ IDEMPOTENCY_CONFLICT.
 *  - خطای هندلر ⇒ کلید آزاد می‌شود تا تلاش دوباره ممکن بماند.
 */
export async function runIdempotent(
  req: Request,
  handler: (req: Request) => Promise<Response>,
  store: IdempotencyStore = defaultIdempotencyStore,
): Promise<Response> {
  const raw = req.headers.get(IDEMPOTENCY_HEADER);
  if (raw == null || raw.trim() === '') return handler(req);

  const parsed = parseIdempotencyKey(raw);
  if (!parsed.ok) {
    return Response.json({ ok: false, error: parsed.message, code: parsed.code }, { status: 400 });
  }

  const url = new URL(req.url);
  let bodyText = '';
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    try {
      bodyText = await req.clone().text();
    } catch {
      bodyText = '';
    }
  }
  const fingerprint = await requestFingerprint(req.method, url.pathname + url.search, bodyText);

  const state = store.begin(parsed.key, fingerprint);
  if (state.state === 'conflict') {
    return Response.json(
      {
        ok: false,
        code: 'IDEMPOTENCY_CONFLICT',
        error: 'این Idempotency-Key پیش‌تر با محتوای متفاوتی (یا هم‌زمان) استفاده شده است؛ کلید تازه‌ای بفرستید.',
      },
      { status: 409 },
    );
  }
  if (state.state === 'replay') {
    return new Response(state.entry.body, {
      status: state.entry.status,
      headers: {
        'content-type': state.entry.contentType,
        [IDEMPOTENCY_REPLAY_HEADER]: 'true',
        ...(state.entry.headers ?? {}),
      },
    });
  }

  try {
    const res = await handler(req);
    const body = await res.clone().text();
    const contentType = res.headers.get('content-type') ?? JSON_HEADERS['content-type'];
    store.complete(parsed.key, fingerprint, { status: res.status, body, contentType });
    return res;
  } catch (err) {
    store.release(parsed.key);
    throw err;
  }
}
