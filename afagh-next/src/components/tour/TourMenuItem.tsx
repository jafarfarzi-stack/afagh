'use client';

import { useRouter } from 'next/navigation';
import { clearTourState, HOME_PATH, type Surface } from './tour-steps';

export default function TourMenuItem({
  surface,
  className,
}: {
  surface: Surface;
  className?: string;
}) {
  const router = useRouter();
  return (
    <button
      type="button"
      onClick={() => {
        clearTourState(surface);
        router.push(`${HOME_PATH[surface]}?tour=1`);
      }}
      className={className ?? 'flex w-full items-center gap-2 px-3 py-2 text-right text-xs hover:bg-slate-100 dark:hover:bg-slate-700'}
    >
      <span aria-hidden>🎬</span>
      <span>تور راهنما</span>
    </button>
  );
}
