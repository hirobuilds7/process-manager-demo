'use client';
import Link from 'next/link';
import { useStore } from '@/lib/store';
import { WORKERS, MACHINES, CURRENT_DATE, CURRENT_WEEKDAY } from '@/lib/sample-data';
import { alerts, byJob, countByStatus, onDay, overdue, percentTicks } from '@/lib/summary';
import { AlertTriangle, Activity, CheckCircle, ChevronRight, Users, Factory, Package } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Cell } from 'recharts';

const DAY_MINUTES = 480; // 1日の動かせる時間＝8時間
const MAX_ALERTS = 10; // 遅延アラートに並べる工程の数
// 棒の色。青・緑・赤・薄い灰は工程の状態の色なので、グラフには使わない
const BAR = '#64748b';
const BAR_BUSY = '#f97316';
const NAME_WIDTH = 76; // 名の欄の幅。2つのグラフでそろえる（いちばん長い「マシニングD」が折れずに入る）

export default function Dashboard() {
  const { loaded, processes, jobs, clients } = useStore();

  const alertList = alerts(processes, CURRENT_DATE);
  const lateCount = alertList.filter((a) => a.late).length;
  const todayProcesses = onDay(processes, CURRENT_DATE);
  const today = countByStatus(todayProcesses);
  const whole = countByStatus(processes);

  const machineUtilization = MACHINES.map((m) => {
    const minutes = todayProcesses
      .filter((p) => p.machineId === m.id)
      .reduce((sum, p) => sum + p.estimatedMinutes, 0);
    return {
      name: m.name,
      稼働率: Math.round((minutes / DAY_MINUTES) * 100),
    };
  });

  const ticks = percentTicks(Math.max(...machineUtilization.map((m) => m.稼働率)));

  const workerLoad = WORKERS.map((w) => {
    const assigned = processes.filter((p) => p.workerId === w.id && p.status !== 'completed').length;
    return { name: w.name, 担当工程: assigned };
  });

  const jobsMap = new Map(jobs.map((j) => [j.id, j]));
  const clientsMap = new Map(clients.map((c) => [c.id, c]));
  const groups = byJob(processes);
  const workersMap = new Map(WORKERS.map((w) => [w.id, w]));
  const machinesMap = new Map(MACHINES.map((m) => [m.id, m]));

  return (
    <div className="mx-auto max-w-6xl w-full px-6 py-8">
      <div className="mb-6">
        <h1 className="text-2xl font-semibold">ダッシュボード</h1>
        <p className="text-sm text-slate-500 mt-1">{loaded && <>{CURRENT_DATE}（{CURRENT_WEEKDAY}）<span className="hidden sm:inline">｜ </span></>}<span className="inline-block">機械稼働率・作業者負荷・遅延アラートを1画面で</span></p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <MetricCard icon={<Activity className="w-5 h-5" />} label="進行中の工程（今日）" value={today.in_progress} whole={whole.in_progress} color="blue" />
        <MetricCard icon={<CheckCircle className="w-5 h-5" />} label="完了済み（今日）" value={today.completed} whole={whole.completed} color="green" />
        <div className="order-first md:order-none">
          <MetricCard icon={<AlertTriangle className="w-5 h-5" />} label="遅延中（今日）" value={today.delayed} whole={whole.delayed} color="red" />
        </div>
      </div>

      {alertList.length > 0 && (
        <div className="mb-6 rounded-xl border border-red-200 bg-white overflow-hidden shadow-sm">
          <div className="bg-red-50 px-4 py-2.5 flex items-center gap-2 border-b border-red-200">
            <AlertTriangle className="w-4 h-4 text-red-700" />
            <p className="text-sm font-medium text-red-800">
              遅延アラート（{lateCount > 0 ? `遅延 ${whole.delayed}件・予定日超過 ${lateCount}件` : `全体 ${whole.delayed}件`}）
            </p>
          </div>
          <div className="divide-y divide-slate-200">
            {alertList.slice(0, MAX_ALERTS).map(({ process: p, late }) => {
              const job = jobsMap.get(p.jobId);
              const client = job ? clientsMap.get(job.clientId) : null;
              const worker = workersMap.get(p.workerId);
              const machine = machinesMap.get(p.machineId);
              return (
                <Link key={p.id} href={`/process/${p.id}`} className="px-4 py-3 flex items-center gap-4 hover:bg-slate-50 transition-colors">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium wrap-anywhere sm:truncate">
                      {client?.name} / {job?.name} — {p.name}
                    </p>
                    <p className="text-xs text-slate-500">
                      {lateCount > 0 && (
                        <span className="text-red-700 font-medium">
                          {[p.status === 'delayed' && '遅延', late && '予定日超過'].filter(Boolean).join('・')}｜
                        </span>
                      )}
                      {p.scheduledDate === CURRENT_DATE ? '今日' : monthDay(p.scheduledDate)}の工程｜<span className="whitespace-nowrap">納期 {job && monthDay(job.dueDate)}｜</span><span className="whitespace-nowrap">予定{p.estimatedMinutes}分</span>
                    </p>
                  </div>
                  <div className="text-xs text-slate-600 shrink-0 text-right">
                    <p>{worker?.name}</p>
                    <p className="text-slate-500">{machine?.name}</p>
                  </div>
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                </Link>
              );
            })}
            {alertList.length > MAX_ALERTS && (
              <p className="px-4 py-3 text-xs text-slate-600">ほか {alertList.length - MAX_ALERTS}件は、下の「案件別 進捗」から案件を開いて見られます。</p>
            )}
          </div>
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm mb-4">
        <div className="flex items-center gap-2 mb-3 text-slate-700">
          <Package className="w-4 h-4" />
          <p className="text-sm font-medium">案件別 進捗（全工程・納期順）</p>
        </div>
        <div className="space-y-3">
          {loaded && jobs.map((job) => {
            const client = clientsMap.get(job.clientId);
            const jobProcesses = groups.get(job.id) ?? [];
            const count = countByStatus(jobProcesses);
            return { job, client, count, late: overdue(jobProcesses, CURRENT_DATE).length };
          })
            .sort((a, b) => a.job.dueDate.localeCompare(b.job.dueDate))
            .map(({ job, client, late, count: { total, completed, in_progress: inProg, delayed: delayedN, pending } }) => (
              <Link key={job.id} href={`/job/${job.id}`} className="group block space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex flex-col items-start gap-1 sm:flex-row sm:items-center sm:gap-2 min-w-0 flex-1">
                    <p className="text-slate-800 font-medium wrap-anywhere sm:truncate group-hover:text-blue-700 transition-colors">
                      {client?.name} / {job.name}
                    </p>
                    {(delayedN > 0 || late > 0) && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-red-200 bg-red-50 text-red-700 shrink-0">
                        <AlertTriangle className="w-3 h-3" />
                        <span>{[delayedN > 0 && '遅延', late > 0 && '予定日超過'].filter(Boolean).join('・')}</span>
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 text-slate-500 shrink-0 tabular-nums">
                    <span>{total === 0 ? '工程なし' : `${completed}/${total}`}</span>
                    <span className="text-slate-300">·</span>
                    <span>納期 {monthDay(job.dueDate)}</span>
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                  </div>
                </div>
                <div className="flex w-full h-3 rounded-full overflow-hidden bg-slate-100">
                  {completed > 0 && (
                    <div
                      className="bg-green-500 transition-all duration-500"
                      style={{ width: `${(completed / total) * 100}%` }}
                      title={`完了 ${completed}`}
                    />
                  )}
                  {inProg > 0 && (
                    <div
                      className="bg-blue-500 transition-all duration-500"
                      style={{ width: `${(inProg / total) * 100}%` }}
                      title={`進行中 ${inProg}`}
                    />
                  )}
                  {delayedN > 0 && (
                    <div
                      className="bg-red-500 transition-all duration-500"
                      style={{ width: `${(delayedN / total) * 100}%` }}
                      title={`遅延 ${delayedN}`}
                    />
                  )}
                  {pending > 0 && (
                    <div
                      className="bg-slate-300 transition-all duration-500"
                      style={{ width: `${(pending / total) * 100}%` }}
                      title={`予定 ${pending}`}
                    />
                  )}
                </div>
              </Link>
            ))}
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3 text-xs text-slate-500 pt-3 border-t border-slate-100">
          <LegendDot color="bg-green-500" label="完了" />
          <LegendDot color="bg-blue-500" label="進行中" />
          <LegendDot color="bg-red-500" label="遅延" />
          <LegendDot color="bg-slate-300" label="予定" />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <ChartCard icon={<Factory className="w-4 h-4" />} title="機械別 今日の稼働率" note={<>8時間のうち、予定が入った時間の割合です。<span className="inline-block">80%以上はオレンジ色です。</span></>}>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={machineUtilization} layout="vertical" margin={{ top: 5, right: 20, bottom: 5, left: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
              <XAxis type="number" tick={{ fontSize: 12 }} unit="%" interval={0} ticks={ticks} domain={[0, ticks.at(-1)!]} />
              <YAxis type="category" dataKey="name" width={NAME_WIDTH} tick={{ fontSize: 12 }} interval={0} />
              <Tooltip formatter={(value) => `${value}%`} />
              <Bar dataKey="稼働率" fill={BAR} radius={[0, 4, 4, 0]}>
                {machineUtilization.map((entry) => (
                  <Cell key={entry.name} fill={entry.稼働率 >= 80 ? BAR_BUSY : BAR} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard icon={<Users className="w-4 h-4" />} title="作業者別 担当工程数" note="ほかの日も入れた、まだ終わっていない工程の数です。">
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={workerLoad} layout="vertical">
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
              <XAxis type="number" tick={{ fontSize: 12 }} allowDecimals={false} />
              <YAxis type="category" dataKey="name" width={NAME_WIDTH} tick={{ fontSize: 12 }} interval={0} />
              <Tooltip formatter={(value) => `${value}件`} />
              <Bar dataKey="担当工程" fill={BAR} radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>
    </div>
  );
}

const monthDay = (iso: string) => iso.slice(5).replace('-', '/');

function MetricCard({
  icon,
  label,
  value,
  whole,
  color,
}: {
  icon: React.ReactNode;
  label: string;
  value: number; // 今日の分
  whole: number; // ほかの日も入れた数
  color: 'blue' | 'green' | 'red';
}) {
  const colorMap = {
    blue: 'border-blue-200 bg-blue-50 text-blue-700',
    green: 'border-green-200 bg-green-50 text-green-700',
    red: 'border-red-200 bg-red-50 text-red-700',
  };
  return (
    <div className={`rounded-xl border px-4 py-3 shadow-sm ${colorMap[color]}`}>
      <div className="flex items-center gap-2 mb-1">
        {icon}
        <p className="text-xs font-medium">{label}</p>
      </div>
      <div className="flex items-baseline gap-3">
        <p className="text-2xl font-semibold">{value}</p>
        <p className="text-xs">全体 {whole}件</p>
      </div>
    </div>
  );
}

function LegendDot({ color, label }: { color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={`w-2.5 h-2.5 rounded-sm ${color}`} />
      <span>{label}</span>
    </span>
  );
}

function ChartCard({ icon, title, note, children }: { icon: React.ReactNode; title: string; note: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
      <div className="flex items-center gap-2 mb-1 text-slate-700">
        {icon}
        <p className="text-sm font-medium">{title}</p>
      </div>
      {/* 横に2つ並んで狭い時は、片方の説明だけ2行になる。高さをそろえて、棒の足元をそろえる */}
      <p className="mb-3 text-xs text-slate-500 md:min-h-8 lg:min-h-0">{note}</p>
      {children}
    </div>
  );
}
