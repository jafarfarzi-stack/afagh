'use client';

import { useCallback, useEffect, useState } from 'react';

type ReviewComment = {
  id: number;
  pageUrl: string;
  selector: string;
  elementText: string | null;
  comment: string;
  status: string;
  createdAt: string;
  authorName?: string | null;
};

type Draft = { selector: string; elementText: string; x: number; y: number };

const LS_KEY = 'afagh_review_mode';
const REVIEW_TAG = 'data-review-ui';

/** مسیر CSS نسبتاً پایدارِ المانِ هدف (برای پیدا کردن همان جا پس از کامنت) */
function elementPath(el: HTMLElement): string {
  const parts: string[] = [];
  let cur: HTMLElement | null = el;
  for (let depth = 0; cur && depth < 6; depth++) {
    const tag = cur.tagName.toLowerCase();
    if (cur.id && !/^\d/.test(cur.id)) {
      parts.unshift(`#${cur.id}`);
      break;
    }
    const siblings = cur.parentElement
      ? Array.from(cur.parentElement.children).filter((n) => n.tagName === cur!.tagName)
      : [];
    const idx = siblings.length > 1 ? siblings.indexOf(cur) + 1 : 0;
    parts.unshift(`${tag}${idx ? `:nth-of-type(${idx})` : ''}`);
    if (tag === 'body') break;
    cur = cur.parentElement;
  }
  return parts.join(' > ').slice(0, 600);
}

export default function ReviewOverlay() {
  const [enabled, setEnabled] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [text, setText] = useState('');
  const [comments, setComments] = useState<ReviewComment[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/ui-review?status=ALL', { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (res.ok) setComments(Array.isArray(data.comments) ? data.comments : []);
    } catch { /* شبکه در دسترس نیست — نوار بازبینی بیصدا میماند */ }
  }, []);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.get('review') === '1') {
      try { localStorage.setItem(LS_KEY, '1'); } catch { /* ناشناس */ }
      setEnabled(true);
      setPanelOpen(true);
    } else if (q.get('review') === '0') {
      try { localStorage.removeItem(LS_KEY); } catch { /* ناشناس */ }
      setEnabled(false);
    } else {
      try { setEnabled(localStorage.getItem(LS_KEY) === '1'); } catch { /* ناشناس */ }
    }
  }, []);

  useEffect(() => { if (enabled) void load(); }, [enabled, load]);

  // کلیک روی هر المان → کپچر هدف (فقط وقتی حالت بازبینی روشن و فرم کامنت باز نباشد)
  useEffect(() => {
    if (!enabled || draft) return;
    const onClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target || target.closest(`[${REVIEW_TAG}]`)) return;
      const el = target.closest('button, a, h1, h2, h3, p, span, td, th, label, div') as HTMLElement | null;
      if (!el) return;
      e.preventDefault();
      e.stopPropagation();
      setDraft({
        selector: elementPath(el),
        elementText: (el.textContent || el.getAttribute('aria-label') || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 160),
        x: Math.min(e.clientX, window.innerWidth - 360),
        y: Math.min(e.clientY, window.innerHeight - 220),
      });
      setText('');
      setMsg(null);
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, [enabled, draft]);

  async function submitComment(e: React.FormEvent) {
    e.preventDefault();
    if (!draft || text.trim().length < 2) return;
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch('/api/admin/ui-review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pageUrl: window.location.pathname + window.location.search,
          selector: draft.selector,
          elementText: draft.elementText,
          comment: text.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'خطا در ثبت کامنت');
      setDraft(null);
      setText('');
      setMsg('✅ کامنت ثبت شد — من آن را در لیست بازبینی میبینم');
      await load();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'خطا در ثبت کامنت');
    } finally {
      setBusy(false);
    }
  }

  async function resolve(c: ReviewComment) {
    setBusy(true);
    try {
      const res = await fetch('/api/admin/ui-review', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: c.id, status: c.status === 'FIXED' ? 'OPEN' : 'FIXED' }),
      });
      if (!res.ok) throw new Error('خطا در تغییر وضعیت');
      await load();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'خطا');
    } finally {
      setBusy(false);
    }
  }

  if (!enabled) return null;

  const openCount = comments.filter((c) => c.status === 'OPEN').length;

  return (
    <div dir="rtl" className="print:hidden">
      <button
        {...{ [REVIEW_TAG]: '' }}
        type="button"
        onClick={() => setPanelOpen((v) => !v)}
        className="fixed bottom-4 left-4 z-[9998] flex items-center gap-2 rounded-full bg-slate-900 px-4 py-2 text-xs font-black text-white shadow-xl ring-2 ring-emerald-400 hover:bg-slate-800"
        title="حالت بازبینی رابط — با کلیک روی هر المان کامنت بدهید"
      >
        💬 کامنت روی سایت
        <span className="rounded-full bg-emerald-500 px-2 py-0.5 text-3xs">{openCount}</span>
      </button>

      {panelOpen && (
        <div {...{ [REVIEW_TAG]: '' }} className="fixed bottom-16 left-4 z-[9998] max-h-[65vh] w-[360px] overflow-y-auto rounded-xl border border-slate-300 bg-white p-3 text-xs text-slate-800 shadow-2xl">
          <div className="mb-2 flex items-center justify-between border-b border-slate-200 pb-2">
            <h4 className="font-black">📝 کامنتهای بازبینی</h4>
            <button type="button" {...{ [REVIEW_TAG]: '' }} onClick={() => { try { localStorage.removeItem(LS_KEY); } catch { /* */ } setEnabled(false); }} className="text-3xs text-rose-600 hover:underline">
              خروج از حالت بازبینی
            </button>
          </div>
          {msg && <p className="mb-2 rounded bg-emerald-50 px-2 py-1 text-3xs text-emerald-800">{msg}</p>}
          {comments.length === 0 && <p className="py-3 text-center text-slate-400">هنوز کامنتی نیست. روی هر قسمت از صفحه کلیک کنید.</p>}
          <div className="space-y-2">
            {comments.slice(0, 60).map((c) => (
              <div key={c.id} className={`rounded-lg border p-2 ${c.status === 'FIXED' ? 'border-emerald-200 bg-emerald-50/60' : 'border-slate-200'}`}>
                <p className="text-3xs font-bold text-slate-500">{c.pageUrl}</p>
                <p className="mt-0.5 line-clamp-1 text-3xs text-slate-400">{c.elementText || '—'}</p>
                <p className="mt-1 font-medium leading-relaxed">{c.comment}</p>
                <div className="mt-1.5 flex gap-2 text-3xs">
                  <button type="button" {...{ [REVIEW_TAG]: '' }} disabled={busy} onClick={() => resolve(c)} className="font-bold text-emerald-700 hover:underline">
                    {c.status === 'FIXED' ? '↩ بازگشایی' : '✅ حل شد'}
                  </button>
                  <a href={c.pageUrl} target="_blank" rel="noreferrer" {...{ [REVIEW_TAG]: '' }} className="font-bold text-sky-700 hover:underline">🔗 رفتن به صفحه</a>
                  <span className="text-slate-400">#{c.id}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {draft && (
        <>
          <div
            {...{ [REVIEW_TAG]: '' }}
            className="fixed inset-0 z-[9998] bg-slate-900/10"
            onClick={(e) => { e.stopPropagation(); setDraft(null); }}
          />
          <form
            {...{ [REVIEW_TAG]: '' }}
            onSubmit={submitComment}
            style={{ left: draft.x, top: draft.y }}
            className="fixed z-[9999] w-[340px] rounded-xl border border-emerald-300 bg-white p-3 shadow-2xl"
          >
            <p className="mb-1 text-3xs font-bold text-slate-500">روی: {draft.elementText}</p>
            <p className="mb-2 line-clamp-1 text-3xs text-slate-400" dir="ltr">{draft.selector}</p>
            <textarea
              autoFocus
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={3}
              placeholder="کامنتتان را بنویسید (مثلاً: این ستون اضافه شود / رنگ اشتباه است)"
              className="w-full rounded-lg border border-slate-300 p-2 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
            <div className="mt-2 flex justify-end gap-2">
              <button type="button" {...{ [REVIEW_TAG]: '' }} onClick={() => setDraft(null)} className="rounded border border-slate-300 px-2 py-1 text-3xs">انصراف</button>
              <button type="submit" disabled={busy || text.trim().length < 2} className="rounded bg-emerald-700 px-3 py-1 text-3xs font-bold text-white disabled:opacity-50">
                {busy ? 'در حال ثبت…' : 'ثبت کامنت'}
              </button>
            </div>
          </form>
        </>
      )}
    </div>
  );
}
