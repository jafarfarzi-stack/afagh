'use client';

import { doPrintTranscript } from '@/components/print-transcript';

export default function DocPrintButton({ orientation }: { orientation: 'portrait' | 'landscape' }) {
  return (
    <button onClick={() => doPrintTranscript(orientation)} className="px-4 py-2 rounded-lg bg-indigo-800 text-white text-xs font-black">
      🖨️ چاپ سند
    </button>
  );
}
