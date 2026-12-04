import TranscriptView, { type TranscriptSearchParams } from './TranscriptView';

export const dynamic = 'force-dynamic';

export default async function StudentTranscriptPage({
  searchParams,
}: {
  searchParams: Promise<TranscriptSearchParams>;
}) {
  return <TranscriptView searchParams={searchParams} />;
}
