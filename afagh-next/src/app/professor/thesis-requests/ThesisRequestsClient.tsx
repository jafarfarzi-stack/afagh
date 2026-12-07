'use client';

import { useMemo, useState, useTransition } from 'react';
import { useToast } from '@/components/ui/Toast';
import { formatJalaliDate } from '@/lib/calendar';

type Row = {
  id: number;
  status: string;
  studentName: string;
  studentCode: string;
  majorName: string | null;
  titleFa: string | null;
  academicYear: number;
  createdAt: string | null;
  supervisorDecisionNote: string | null;
};

type ActionResult<T> = { ok: true } & T | { ok: false; error: string };

const STATUS_FA: Record<string, string> = {
  SUBMITTED: '?? ?????? ????? ?????',
  SUPERVISOR_APPROVED: '????? ????? (?? ?????? ??????????)',
  SUPERVISOR_REJECTED: '?? ??? ???? ?????',
  CONFIRMED: '????? ???',
  CANCELLED: '??? ??? ???? ??????',
};

export default function ThesisRequestsClient({
  initialRows,
  onDecide,
}: {
  initialRows: Row[];
  onDecide: (input: { requestId: number; decision: 'APPROVE' | 'REJECT'; note?: string }) => Promise<ActionResult<{ status: string }>>;
}) {
  const [rows, setRows] = useState(initialRows);
  const [note, setNote] = useState<Record<number, string>>({});
  const [pending, start] = useTransition();
  const toast = useToast();

  const pendingRows = useMemo(() => rows.filter(r => r.status === 'SUBMITTED'), [rows]);
  const historyRows = useMemo(() => rows.filter(r => r.status !== 'SUBMITTED'), [rows]);

  const act = (row: Row, decision: 'APPROVE' | 'REJECT') => start(async () => {
    const n = (note[row.id] ?? '').trim();
    if (decision === 'REJECT' && !n) {
      toast('???? ?? ???????? ???? ?? ???????.', 'error');
      return;
    }
    const res = await onDecide({ requestId: row.id, decision, note: n || undefined });
    if (!res.ok) {
      toast(res.error, 'error');
      return;
    }
    setRows(prev => prev.map(r => r.id === row.id ? { ...r, status: res.status, supervisorDecisionNote: n || r.supervisorDecisionNote } : r));
    toast(decision === 'APPROVE' ? '??????? ????? ??.' : '??????? ?? ??.', 'success');
  });

  return (
    <div className="space-y-4">
      <div className="card !p-4">
        <h2 className="text-sm font-extrabold text-slate-900 mb-3">??????????? ?? ?????? ????? ({pendingRows.length.toLocaleString('fa-IR')})</h2>
        {pendingRows.length === 0 ? (
          <div className="text-sm text-slate-500">???????? ?? ?????? ????? ??????.</div>
        ) : (
          <div className="space-y-3">
            {pendingRows.map((r) => (
              <div key={r.id} className="border border-slate-200 rounded-xl p-3 space-y-2 bg-slate-50">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-bold text-slate-900">{r.studentName} <span className="font-mono text-xs text-slate-500">({r.studentCode})</span></div>
                    <div className="text-xs text-slate-600">{r.majorName ?? '?'} ? ??? {r.academicYear.toLocaleString('fa-IR', { useGrouping: false })}</div>
                  </div>
                  <span className="px-2 py-1 rounded bg-amber-100 text-amber-800 text-xs font-bold">{STATUS_FA[r.status] ?? r.status}</span>
                </div>
                <div className="text-xs text-slate-700"><span className="text-slate-500">?????/?????:</span> {r.titleFa || '?'}</div>
                <div className="text-xs text-slate-500">????? ???: {r.createdAt ? formatJalaliDate(r.createdAt) : '?'}</div>
                <div className="space-y-2">
                  <label className="block text-xs text-slate-600">
                    ????? (???? ?? ??????)
                    <textarea className="input w-full mt-1" rows={2} value={note[r.id] ?? ''} onChange={(e) => setNote(prev => ({ ...prev, [r.id]: e.target.value }))} />
                  </label>
                  <div className="flex gap-2 flex-wrap">
                    <button onClick={() => act(r, 'APPROVE')} disabled={pending} className="min-h-9 px-3 py-2 rounded-lg bg-emerald-700 text-white text-xs font-black disabled:opacity-50">????? ???????</button>
                    <button onClick={() => act(r, 'REJECT')} disabled={pending} className="min-h-9 px-3 py-2 rounded-lg bg-rose-700 text-white text-xs font-black disabled:opacity-50">?? ???????</button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="card !p-4">
        <h2 className="text-sm font-extrabold text-slate-900 mb-3">????? ??????????</h2>
        {historyRows.length === 0 ? (
          <div className="text-sm text-slate-500">???????? ???? ?????.</div>
        ) : (
          <div className="overflow-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="p-2 text-right">??????</th>
                  <th className="p-2 text-right">????</th>
                  <th className="p-2 text-right">?????</th>
                  <th className="p-2 text-center">???</th>
                  <th className="p-2 text-center">?????</th>
                  <th className="p-2 text-right">?????</th>
                </tr>
              </thead>
              <tbody>
                {historyRows.map((r) => (
                  <tr key={r.id} className="border-t">
                    <td className="p-2">{r.studentName} <span className="text-xs text-slate-500">({r.studentCode})</span></td>
                    <td className="p-2">{r.majorName ?? '?'}</td>
                    <td className="p-2">{r.titleFa ?? '?'}</td>
                    <td className="p-2 text-center">{r.academicYear.toLocaleString('fa-IR', { useGrouping: false })}</td>
                    <td className="p-2 text-center"><span className="px-2 py-1 rounded bg-slate-100 text-xs">{STATUS_FA[r.status] ?? r.status}</span></td>
                    <td className="p-2 text-xs text-slate-600">{r.supervisorDecisionNote ?? '?'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
