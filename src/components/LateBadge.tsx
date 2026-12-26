import { CURRENT_DATE } from '@/lib/sample-data';
import { isOverdue } from '@/lib/summary';
import type { Process } from '@/lib/types';

// 予定日を過ぎて終わっていない工程の札。工程を1件ずつ出す所は、全部これを付ける（知らせから開いた先で消えないように）
export default function LateBadge({ process }: { process: Pick<Process, 'status' | 'scheduledDate'> }) {
  if (!isOverdue(process, CURRENT_DATE)) return null;
  return (
    <span className="px-2 py-0.5 rounded border border-red-200 bg-red-50 text-red-700 text-xs whitespace-nowrap shrink-0">
      予定日超過
    </span>
  );
}
