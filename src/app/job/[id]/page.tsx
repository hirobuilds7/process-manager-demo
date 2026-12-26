'use client';
import { useRef, useState, use } from 'react';
import { AddProcessForm } from '@/components/AddProcessForm';
import LateBadge from '@/components/LateBadge';
import NotFoundOrLoading from '@/components/NotFoundOrLoading';
import Link from 'next/link';
import { useStore } from '@/lib/store';
import { ignoreNextPress } from '@/lib/press';
import { nextOrder } from '@/lib/summary';
import { WORKERS, MACHINES, CURRENT_DATE } from '@/lib/sample-data';
import type { ProcessStatus } from '@/lib/types';
import {
  ChevronLeft,
  Plus,
  Clock,
  PlayCircle,
  CheckCircle,
  AlertTriangle,
  Package,
  X,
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

function StatusIcon({ status }: { status: ProcessStatus }) {
  const size = 'w-3.5 h-3.5';
  if (status === 'pending') return <Clock className={size} />;
  if (status === 'in_progress') return <PlayCircle className={size} />;
  if (status === 'completed') return <CheckCircle className={size} />;
  return <AlertTriangle className={size} />;
}

export default function JobDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { loaded, processes, jobs, clients } = useStore();
  const [showAdd, setShowAdd] = useState(false);
  const addButton = useRef<HTMLButtonElement>(null);

  const job = jobs.find((j) => j.id === id);
  const client = job ? clients.find((c) => c.id === job.clientId) : null;

  if (!job || !loaded) {
    return <NotFoundOrLoading loaded={loaded} what="案件" />;
  }

  const jobProcesses = processes
    .filter((p) => p.jobId === id)
    .sort((a, b) => a.order - b.order);

  const dueDateStr = job.dueDate;
  const daysUntilDue = Math.ceil(
    (new Date(job.dueDate).getTime() - new Date(CURRENT_DATE).getTime()) / 86400000
  );

  return (
    <div className="mx-auto max-w-3xl w-full px-6 py-8">
      <Link
        href="/"
        className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700 mb-4 transition-colors"
      >
        <ChevronLeft className="w-4 h-4" />
        <span>一覧に戻る</span>
      </Link>

      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm mb-4">
        <div className="flex items-center gap-2 mb-2 text-slate-500 text-xs">
          <Package className="w-3.5 h-3.5 shrink-0" />
          <span className="min-w-0 wrap-anywhere">{client?.name}</span>
        </div>
        <h1 className="text-2xl font-semibold tracking-tight mb-3 wrap-anywhere">{job.name}</h1>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
          <div>
            <p className="text-xs text-slate-500">数量</p>
            <p className="font-medium mt-0.5">{job.quantity}個</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">納期</p>
            <p className="font-medium mt-0.5">{dueDateStr}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">残り</p>
            <p className="font-medium mt-0.5">
              {daysUntilDue < 0 ? `${-daysUntilDue}日超過` : daysUntilDue === 0 ? '本日' : `あと${daysUntilDue}日`}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">工程数</p>
            <p className="font-medium mt-0.5">{jobProcesses.length}件</p>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <p className="text-sm font-medium text-slate-700">工程一覧</p>
          <button
            ref={addButton}
            onClick={() => {
              if (!showAdd) ignoreNextPress(); // 2度押しで、開いた欄が閉じないように
              setShowAdd(!showAdd);
            }}
            className="text-xs bg-blue-600 hover:bg-blue-700 text-white rounded-md px-3 py-2.5 sm:py-1.5 flex items-center gap-1 transition-colors shadow-sm"
          >
            {showAdd ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
            <span>{showAdd ? '閉じる' : '工程を追加'}</span>
          </button>
        </div>

        {showAdd && (
          <AddProcessForm
            jobId={id}
            order={nextOrder(jobProcesses)}
            opener={addButton}
            onSaved={() => setShowAdd(false)}
            onCancel={() => setShowAdd(false)}
          />
        )}

        <ol className="space-y-2 mt-2">
          {jobProcesses.length === 0 && (
            <li className="text-xs text-slate-500 text-center py-6">
              工程がありません。上の「工程を追加」から追加してください
            </li>
          )}
          {jobProcesses.map((p) => {
            const worker = WORKERS.find((w) => w.id === p.workerId);
            const machine = MACHINES.find((m) => m.id === p.machineId);
            return (
              <li key={p.id}>
                <Link
                  href={`/process/${p.id}`}
                  className="flex items-center gap-3 px-3 py-2.5 rounded-lg border border-slate-200 hover:border-slate-300 hover:bg-slate-50 transition-colors"
                >
                  <span className="w-6 h-6 rounded-full flex items-center justify-center text-xs font-medium bg-slate-100 text-slate-600 shrink-0">
                    {p.order}
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-slate-800 wrap-anywhere sm:truncate">{p.name}</p>
                    <p className="text-xs text-slate-500">
                      {worker?.name}&nbsp;· {machine?.name}&nbsp;· <span className="whitespace-nowrap">予定 {p.estimatedMinutes}分</span>&nbsp;· <span className="whitespace-nowrap">予定日 {p.scheduledDate}</span>
                    </p>
                  </div>
                  <div className="flex flex-col sm:flex-row items-end sm:items-center gap-1 sm:gap-1.5 shrink-0">
                    <LateBadge process={p} />
                    <div className={`flex items-center gap-1 px-2 py-0.5 rounded border text-xs ${STATUS_STYLES[p.status]}`}>
                      <StatusIcon status={p.status} />
                      <span>{STATUS_LABEL[p.status]}</span>
                    </div>
                  </div>
                </Link>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
