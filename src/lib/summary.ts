import type { Job, Process, ProcessStatus } from './types';

// 一覧とダッシュボードの数は、どちらもここで数える（別々に数えると食い違う）
export function countByStatus(processes: Process[]): Record<ProcessStatus | 'total', number> {
  const count = { pending: 0, in_progress: 0, completed: 0, delayed: 0, total: processes.length };
  for (const p of processes) count[p.status]++;
  return count;
}

// 工程を案件ごとに分ける（案件の数だけ全部の工程を見直すと、数千件で一覧が何秒も固まる）
export function byJob(processes: Process[]): Map<string, Process[]> {
  const groups = new Map<string, Process[]>();
  for (const p of processes) {
    const own = groups.get(p.jobId);
    if (own) own.push(p);
    else groups.set(p.jobId, [p]);
  }
  return groups;
}

export const onDay = (processes: Process[], day: string) => processes.filter((p) => p.scheduledDate === day);

// 予定日を過ぎて、終わっていない工程
export const isOverdue = (p: Pick<Process, 'status' | 'scheduledDate'>, today: string) =>
  p.status !== 'completed' && p.scheduledDate < today;
export const overdue = (processes: Process[], today: string) => processes.filter((p) => isOverdue(p, today));

// ダッシュボードの知らせに並べる工程（予定日の早い順）。遅延報告の分と、予定日を過ぎて終わっていない分
export const alerts = (processes: Process[], today: string) => {
  const past = new Set(overdue(processes, today));
  return processes
    .filter((p) => p.status === 'delayed' || past.has(p))
    .map((process) => ({ process, late: past.has(process) }))
    .sort((a, b) => a.process.scheduledDate.localeCompare(b.process.scheduledDate));
};

// 今日の工程が無い案件（納期順）。全部済んだ案件だけ外す。day は、終わっていない工程のいちばん早い日
//   late＝予定日を過ぎた工程が残っている案件
//   later＝明日からの案件と、工程がまだ無い案件（day は null）
export function jobsNotToday(jobs: Job[], processes: Process[], today: string) {
  const groups = byJob(processes);
  const rest = jobs
    .flatMap((job) => {
      const own = groups.get(job.id) ?? [];
      const days = own.filter((p) => p.status !== 'completed').map((p) => p.scheduledDate).sort();
      if (own.some((p) => p.scheduledDate === today) || (own.length > 0 && days.length === 0)) return [];
      return [{ job, processes: own, day: days[0] ?? null }];
    })
    .sort((a, b) => a.job.dueDate.localeCompare(b.job.dueDate));
  const isLate = ({ day }: { day: string | null }) => day !== null && day < today;
  return { late: rest.filter(isLate), later: rest.filter((x) => !isLate(x)) };
}

// 足す工程の順。件数+1 だと、1,3 と飛んでいる案件で 3 が重なる
export const nextOrder = (jobProcesses: Process[]) => Math.max(0, ...jobProcesses.map((p) => p.order)) + 1;

// 稼働率のグラフの目盛り。100% までは 25% ごと、超えたら切りのよい刻みで3つまで（スマホの幅で、字が重ならない数）
export function percentTicks(max: number): number[] {
  let step = 25;
  while (max > step * (step === 25 ? 4 : 3)) step *= 2;
  const count = step === 25 ? 4 : Math.ceil(max / step);
  return Array.from({ length: count + 1 }, (_, i) => i * step);
}
