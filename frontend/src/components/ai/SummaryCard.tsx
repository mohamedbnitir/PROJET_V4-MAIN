import { BookOpen } from 'lucide-react';
import type { SummarizationResult } from '@/services/aiService';

interface SummaryCardProps {
  result: SummarizationResult;
}

export function SummaryCard({ result }: SummaryCardProps) {
  return (
    <div className="card p-5">
      <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-300">
        <BookOpen className="h-4 w-4 text-emerald-400" /> Resume
      </h3>
      <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-300">{result.summary}</p>
      <div className="mt-4 flex items-center gap-4 text-xs text-slate-500">
        <span>Original : {result.originalLength} car.</span>
        <span>Resume : {result.summaryLength} car.</span>
        <span>Compression : {(result.compressionRatio * 100).toFixed(0)}%</span>
      </div>
    </div>
  );
}
