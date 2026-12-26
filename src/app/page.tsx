'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useStore, addEntries, resetAll } from '@/lib/store';
import { WORKERS, MACHINES, CURRENT_DATE, CURRENT_WEEKDAY, TOMORROW } from '@/lib/sample-data';
import { countByStatus, jobsNotToday, onDay, overdue } from '@/lib/summary';
import type { Process, ProcessStatus, Job, Client } from '@/lib/types';
import NewJobModal from '@/components/NewJobModal';
import {
  AlertTriangle,
  Clock,
  CheckCircle,
  PlayCircle,
  RotateCcw,
  ChevronRight,
  Package,
  Plus,
  Upload,
} from 'lucide-react';

const STATUS_LABEL: Record<ProcessStatus, string> = {
  pending: '予定',
  in_progress: '進行中',
  completed: '完了',
  delayed: '遅延',
};

const STATUS_STYLES: Record<ProcessStatus, string> = {
  pending: 'bg-slate-100 text-slate-700 border-slate-200',
  in_progress: 'bg-blue-50 text-blue-700 border-blue-200',
  completed: 'bg-green-50 text-green-700 border-green-200',
  delayed: 'bg-red-50 text-red-700 border-red-200',
};

const iconFor = (status: ProcessStatus) => {
  if (status === 'pending') return <Clock className="w-4 h-4" />;
  if (status === 'in_progress') return <PlayCircle className="w-4 h-4" />;
  if (status === 'completed') return <CheckCircle className="w-4 h-4" />;
  return <AlertTriangle className="w-4 h-4" />;
};

export default function Home() {
  const { loaded, processes, jobs, clients, resets } = useStore();
  const [showModal, setShowModal] = useState(false);
  const [resetting, setResetting] = useState(false); // 全部消す前に1回確かめる

  const todayProcesses = onDay(processes, CURRENT_DATE);
  const jobsMap = new Map(jobs.map((j) => [j.id, j]));
  const clientsMap = new Map(clients.map((c) => [c.id, c]));
  const today = countByStatus(todayProcesses);
  const { late, later } = jobsNotToday(jobs, processes, CURRENT_DATE);
  const overdueCount = overdue(processes, CURRENT_DATE).length;

  const jobIdsToday = Array.from(new Set(todayProcesses.map((p) => p.jobId)));
  const groupedJobs = jobIdsToday
    .map((jobId) => {
      const job = jobsMap.get(jobId);
      if (!job) return null;
      const client = clientsMap.get(job.clientId);
      const jobProcesses = todayProcesses
        .filter((p) => p.jobId === jobId)
        .sort((a, b) => a.order - b.order);
      const all = processes.filter((p) => p.jobId === jobId);
      return { job, client, processes: jobProcesses, whole: countByStatus(all), late: overdue(all, CURRENT_DATE).length };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
    .sort((a, b) => a.job.dueDate.localeCompare(b.job.dueDate));

  return (
    <div className="mx-auto max-w-6xl w-full px-6 py-6 sm:py-8">
      <div className="mb-4 sm:mb-6 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">今日の工程</h1>
          <p className="text-sm text-slate-500 mt-1">{loaded && `${CURRENT_DATE}（${CURRENT_WEEKDAY}）｜ `}サンプル製作所</p>
          <p className="text-sm text-slate-500">数と工程は今日の分です。<span className="hidden sm:inline">ほかの日の案件は下に、案件の全工程は「案件詳細」にあります。</span></p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0 whitespace-nowrap">
          <button
            onClick={() => setShowModal(true)}
            className="text-xs bg-blue-600 hover:bg-blue-700 text-white rounded-md px-3 py-2.5 sm:py-1.5 flex items-center gap-1 transition-colors shadow-sm"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>新規案件</span>
          </button>
          <Link
            href="/import"
            className="text-xs text-slate-600 border border-slate-300 hover:border-slate-400 hover:text-slate-900 rounded-md px-3 py-2.5 sm:py-1.5 flex items-center gap-1 transition-colors"
            title="CSVから案件+工程を一括取り込み"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>CSV取り込み</span>
          </Link>
          <button
            onClick={() => setResetting(true)}
            className="text-xs text-slate-500 hover:text-slate-700 border border-slate-300 hover:border-slate-400 rounded-md px-3 py-2.5 sm:py-1.5 flex items-center gap-1 transition-colors"
            title="操作した進捗と、追加した案件・客先を消して、最初の見本に戻す（デモ用）"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>見本に戻す</span>
          </button>
        </div>
      </div>

      {resetting && (
        <div className="mb-4 sm:mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shadow-sm">
          <p className="text-sm text-red-800">
            追加した案件・取り込んだ CSV・押した進捗を全部消して、最初の見本に戻します。消した物は元に戻せません。
          </p>
          <div className="flex gap-2 shrink-0">
            <button
              autoFocus
              onClick={() => setResetting(false)}
              className="px-4 py-2 text-sm text-slate-700 bg-white border border-slate-300 hover:border-slate-400 rounded-md transition-colors"
            >
              やめる
            </button>
            <button
              onClick={() => {
                resetAll();
                setResetting(false);
              }}
              className="px-4 py-2 text-sm font-medium bg-red-600 hover:bg-red-700 text-white rounded-md transition-colors shadow-sm"
            >
              全部消して戻す
            </button>
          </div>
        </div>
      )}

      {showModal && (
        <NewJobModal
          existingClients={clients}
          onClose={() => setShowModal(false)}
          onSave={({ client, job, process }) => {
            const saved = addEntries({ clients: client ? [client] : [], jobs: [job], processes: [process] });
            if (saved) setShowModal(false);
            return saved;
          }}
        />
      )}

      {(today.delayed > 0 || overdueCount > 0) && (
        <div className="mb-4 sm:mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 flex items-center gap-2 text-red-800 shadow-sm">
          <AlertTriangle className="w-5 h-5 shrink-0" />
          <div className="text-sm font-medium">
            {today.delayed > 0 && (
              <p>
                今日の遅延が {today.delayed}件あります<span className="hidden sm:inline">（その案件は、下で開いてあります）</span>
              </p>
            )}
            {overdueCount > 0 && (
              <p>
                <Link href="/dashboard" className="underline underline-offset-2 hover:text-red-950">
                  予定日を過ぎた工程が {overdueCount}件あります<span className="whitespace-nowrap">（どれか見る →）</span>
                </Link>
              </p>
            )}
          </div>
        </div>
      )}

      <div className="grid grid-cols-3 gap-3 sm:gap-4 mb-4 sm:mb-6">
        <StatCard label="進行中" value={today.in_progress} color="blue" />
        <StatCard label="完了" value={today.completed} color="green" />
        <StatCard label="遅延" value={today.delayed} color="red" />
      </div>

      <div className="space-y-3">
        {groupedJobs.length === 0 && (
          <div className="bg-white rounded-xl border border-slate-200 px-4 py-8 text-center text-sm text-slate-500 shadow-sm">
            {loaded ? '今日の工程はありません。' : '読み込んでいます…'}
          </div>
        )}
        {groupedJobs.map(({ job, client, processes: jobProcesses, whole, late }) => (
          // リセットで開閉も最初の形に戻すため、key に回数を入れる
          <JobGroup key={`${resets}-${job.id}`} job={job} client={client} processes={jobProcesses} whole={whole} late={late} />
        ))}
      </div>

      {loaded && late.length > 0 && (
        <JobLinks
          title="予定日を過ぎた案件"
          note="今日より前の予定で、終わっていない工程が残っています。"
          items={late}
          clients={clientsMap}
        />
      )}
      {loaded && later.length > 0 && (
        <JobLinks
          title="これからの案件"
          note="明日から始まる案件と、工程がまだ無い案件です。"
          items={later}
          clients={clientsMap}
        />
      )}
    </div>
  );
}

function JobLinks({
  title,
  note,
  items,
  clients,
}: {
  title: string;
  note: string;
  items: ReturnType<typeof jobsNotToday>['late'];
  clients: Map<string, Client>;
}) {
  return (
    <section className="mt-6 sm:mt-8">
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="text-sm text-slate-500 mb-3">{note}</p>
      <div className="space-y-3">
        {items.map(({ job, processes, day }) => (
          <JobLink key={job.id} job={job} client={clients.get(job.clientId)} whole={countByStatus(processes)} day={day} />
        ))}
      </div>
    </section>
  );
}

type Whole = ReturnType<typeof countByStatus>;

const wholeText = (whole: Whole) => `全工程 ${whole.completed}/${whole.total} 完了`;

// スマホでは、全工程の数を札の横に出す（ここに入れると、案件ごとに1行増える）
function JobTitle({ job, client, whole }: { job: Job; client: Client | undefined; whole: Whole }) {
  const daysUntilDue = Math.ceil(
    (new Date(job.dueDate).getTime() - new Date(CURRENT_DATE).getTime()) / 86400000
  );
  const dueColor: 'red' | 'orange' | 'slate' =
    daysUntilDue <= 2 ? 'red' : daysUntilDue <= 5 ? 'orange' : 'slate';
  const dueLabel =
    daysUntilDue < 0
      ? `${-daysUntilDue}日超過`
      : daysUntilDue === 0
      ? '本日'
      : `あと${daysUntilDue}日`;

  return (
    <div className="flex-1 min-w-0">
      <p className="text-sm font-semibold wrap-anywhere sm:truncate">
        {client?.name} / {job.name}
      </p>
      <div className="text-xs text-slate-500 mt-0.5 flex items-center gap-2 flex-wrap">
        <span>数量 {job.quantity}個</span>
        <span className="hidden sm:inline text-slate-300">·</span>
        <span>納期 {monthDay(job.dueDate)}</span>
        <Badge color={dueColor}>{dueLabel}</Badge>
        {whole.total > 0 && <span className="hidden sm:inline">{wholeText(whole)}</span>}
      </div>
    </div>
  );
}

// 今日の工程が無い案件。中は開かず、案件詳細へ行く。day は、終わっていない工程のいちばん早い日（工程が無ければ null）
function JobLink({ job, client, whole, day }: { job: Job; client: Client | undefined; whole: Whole; day: string | null }) {
  const isLate = day !== null && day < CURRENT_DATE;
  const label =
    day === null ? '工程なし' : isLate ? `予定日 ${monthDay(day)}` : `${day === TOMORROW ? '明日' : monthDay(day)}から`;

  return (
    <Link
      href={`/job/${job.id}`}
      className="w-full flex items-center gap-3 px-4 py-3 rounded-xl border border-slate-200 bg-white shadow-sm hover:bg-slate-50/70 transition-colors"
    >
      <Package className="hidden sm:block w-4 h-4 text-slate-400 shrink-0" />
      <JobTitle job={job} client={client} whole={whole} />
      <div className="shrink-0 flex flex-col sm:flex-row items-end sm:items-center gap-1 sm:gap-1.5 text-xs">
        {whole.delayed > 0 && <Badge color="red">遅延 {whole.delayed}</Badge>}
        <Badge color={isLate ? 'red' : 'slate'}>{label}</Badge>
      </div>
      <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
    </Link>
  );
}

function JobGroup({
  job,
  client,
  processes,
  whole,
  late,
}: {
  job: Job;
  client: Client | undefined;
  processes: Process[]; // 今日の分
  whole: Whole; // 案件の全工程の数
  late: number; // 予定日を過ぎて、終わっていない工程の数（下の一覧は今日の分だけなので、ここで知らせる）
}) {
  const { delayed, in_progress: inProgress, completed, pending } = countByStatus(processes);

  const workersMap = new Map(WORKERS.map((w) => [w.id, w]));
  const machinesMap = new Map(MACHINES.map((m) => [m.id, m]));

  const [open, setOpen] = useState(delayed > 0 || inProgress > 0);

  // バーは案件の全工程で割る（ダッシュボードの「1/3」と同じ数）
  const progressPercent = Math.round((whole.completed / whole.total) * 100);

  return (
    <div
      className={`rounded-xl border bg-white shadow-sm overflow-hidden ${
        delayed > 0 ? 'border-red-200' : 'border-slate-200'
      }`}
    >
      <button
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="w-full flex items-center gap-3 px-4 py-3 hover:bg-slate-50/70 transition-colors text-left"
      >
        <ChevronRight
          className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${open ? 'rotate-90' : ''}`}
        />
        <Package className="w-4 h-4 text-slate-400 shrink-0" />
        <div className="flex-1 min-w-0 flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-3">
        <JobTitle job={job} client={client} whole={whole} />
        <div className="flex flex-wrap items-center gap-1.5 sm:shrink-0 text-xs">
          {late > 0 && <Badge color="red">予定日超過 {late}</Badge>}
          {whole.delayed > delayed && <Badge color="red">ほかの日の遅延 {whole.delayed - delayed}</Badge>}
          {delayed > 0 && <Badge color="red">遅延 {delayed}</Badge>}
          {inProgress > 0 && <Badge color="blue">進行 {inProgress}</Badge>}
          {completed > 0 && <Badge color="green">完了 {completed}</Badge>}
          {pending > 0 && <Badge color="slate">予定 {pending}</Badge>}
          <span className="sm:hidden text-slate-500">{wholeText(whole)}</span>
        </div>
        </div>
      </button>

      <div className="h-1 bg-slate-100">
        <div
          className={`h-1 transition-all duration-500 ${
            delayed > 0 ? 'bg-red-400' : progressPercent === 100 ? 'bg-green-500' : 'bg-blue-500'
          }`}
          style={{ width: `${progressPercent}%` }}
        />
      </div>

      {open && (
        <div className="border-t border-slate-200 divide-y divide-slate-100">
          {processes.map((p) => {
            const worker = workersMap.get(p.workerId);
            const machine = machinesMap.get(p.machineId);
            return (
              <Link
                key={p.id}
                href={`/process/${p.id}`}
                className="group flex items-center gap-3 sm:gap-4 px-4 py-2 sm:py-2.5 sm:pl-11 hover:bg-blue-50/40 transition-colors"
              >
                <div
                  className={`min-w-[4.875rem] flex items-center gap-1.5 px-2 py-1 rounded border text-xs font-medium shrink-0 ${STATUS_STYLES[p.status]}`}
                >
                  {iconFor(p.status)}
                  <span>{STATUS_LABEL[p.status]}</span>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-slate-800 wrap-anywhere sm:truncate group-hover:text-blue-700 transition-colors">
                    工程{p.order}｜{p.name}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">予定 {p.estimatedMinutes}分</p>
                </div>
                <div className="text-right text-xs text-slate-600 shrink-0">
                  <p className="font-medium">{worker?.name}</p>
                  <p className="text-slate-500">{machine?.name}</p>
                </div>
              </Link>
            );
          })}
          <div className="px-4 py-1 sm:py-2 sm:pl-11 bg-slate-50/60">
            <Link
              href={`/job/${job.id}`}
              className="inline-block py-1.5 text-xs text-blue-600 hover:text-blue-800 hover:underline transition-colors"
            >
              案件詳細を開く（工程の追加ができます）→
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

const monthDay = (iso: string) => iso.slice(5).replace('-', '/');

function Badge({
  color,
  children,
}: {
  color: 'blue' | 'green' | 'red' | 'orange' | 'slate';
  children: React.ReactNode;
}) {
  const colorMap = {
    blue: 'bg-blue-50 text-blue-700 border-blue-200',
    green: 'bg-green-50 text-green-700 border-green-200',
    red: 'bg-red-50 text-red-700 border-red-200',
    orange: 'bg-orange-50 text-orange-700 border-orange-200',
    slate: 'bg-slate-100 text-slate-600 border-slate-200',
  };
  return (
    <span
      className={`inline-flex items-center px-1.5 py-0.5 rounded border text-xs font-medium ${colorMap[color]}`}
    >
      {children}
    </span>
  );
}

function StatCard({ label, value, color }: { label: string; value: number; color: 'blue' | 'green' | 'red' }) {
  const colorMap = {
    blue: 'border-blue-200 bg-blue-50/70 text-blue-700',
    green: 'border-green-200 bg-green-50/70 text-green-700',
    red: 'border-red-200 bg-red-50/70 text-red-700',
  };
  return (
    <div className={`rounded-xl border px-4 py-3 shadow-sm ${colorMap[color]}`}>
      <p className="text-xs font-medium">{label}</p>
      <p className="text-3xl font-semibold mt-1 tabular-nums leading-tight">{value}</p>
    </div>
  );
}
