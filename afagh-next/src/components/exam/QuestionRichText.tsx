'use client';

/**
 * رندر امن متن سؤال/گزینه: قالب‌بندی سبک Markdown + فرمول‌های LaTeX ($...$ / $$...$$)
 * + تصاویر پیوستِ snapshot (`media`).
 *
 * امنیت: HTML خام کاربر هرگز اجرا نمی‌شود؛ تنها خروجی KaTeX (با trust:false)
 * از طریق dangerouslySetInnerHTML رندر می‌شود.
 */
import { Fragment, type ReactNode } from 'react';
import katex from 'katex';
import 'katex/dist/katex.min.css';
import '@/lib/katex-mhchem.js'; // پشتیبانی شیمی: \ce{...}
import { examFileUrl } from '@/lib/exam-file-url';

export interface QuestionMedia {
  key: string;
  name?: string;
}

const MATH_RE = /(\$\$[\s\S]+?\$\$|\$(?![$\s])[^$\n]+?\$)/g;

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const out: ReactNode[] = [];
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g);
  parts.forEach((p, i) => {
    const k = `${keyPrefix}-${i}`;
    if (p.startsWith('**') && p.endsWith('**') && p.length > 4) out.push(<strong key={k}>{p.slice(2, -2)}</strong>);
    else if (p.startsWith('*') && p.endsWith('*') && p.length > 2) out.push(<em key={k}>{p.slice(1, -1)}</em>);
    else if (p.startsWith('`') && p.endsWith('`') && p.length > 2) out.push(<code key={k} className="rounded bg-slate-100 px-1">{p.slice(1, -1)}</code>);
    else out.push(<Fragment key={k}>{p}</Fragment>);
  });
  return out;
}

export function QuestionRichText({
  text,
  media,
  className = '',
}: {
  text: string;
  media?: readonly QuestionMedia[];
  className?: string;
}) {
  const segments = (text ?? '').split(MATH_RE);
  return (
    <div className={`space-y-2 ${className}`}>
      <div className="whitespace-pre-wrap leading-7">
        {segments.map((seg, i) => {
          const display = seg.startsWith('$$') && seg.endsWith('$$');
          const inline = seg.startsWith('$') && seg.endsWith('$') && !display;
          if (display || inline) {
            const expr = display ? seg.slice(2, -2) : seg.slice(1, -1);
            try {
              const html = katex.renderToString(expr, {
                displayMode: display,
                throwOnError: false,
                trust: false,
                strict: 'ignore',
              });
              return <span key={i} className={display ? 'block overflow-x-auto py-1' : 'inline-block align-middle'}
                dangerouslySetInnerHTML={{ __html: html }} />;
            } catch {
              return <code key={i} className="rounded bg-slate-100 px-1">{expr}</code>;
            }
          }
          return <Fragment key={i}>{renderInline(seg, `t${i}`)}</Fragment>;
        })}
      </div>
            {media && media.length > 0 && (
        <div className={`flex flex-wrap gap-3 ${media.length === 1 ? '' : ''}`}>
          {media.map(m => (
            <a key={m.key} href={examFileUrl(m.key)} target="_blank" rel="noreferrer"
              className="group relative block overflow-hidden rounded-xl border border-slate-200 bg-white" title="برای بزرگ‌نمایی روی تصویر کلیک کنید">
              <img src={examFileUrl(m.key)} alt={m.name ?? 'تصویر سؤال'}
                loading="lazy"
                className={media.length === 1
                  ? 'max-h-[70vh] w-auto max-w-full object-contain'
                  : 'max-h-72 max-w-full object-contain'} />
              <span className="pointer-events-none absolute bottom-2 left-2 rounded-md bg-black/55 px-2 py-0.5 text-2xs font-bold text-white opacity-0 transition-opacity group-hover:opacity-100">بزرگ‌نمایی</span>
            </a>
          ))}
        </div>
      )}
    </div>
  );
}

export default QuestionRichText;
