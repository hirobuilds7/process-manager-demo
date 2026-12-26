'use client';
import { useEffect, useRef, useState, use } from 'react';
import ConfirmPanel from '@/components/ConfirmPanel';
import LateBadge from '@/components/LateBadge';
import Message from '@/components/Message';
import NotFoundOrLoading from '@/components/NotFoundOrLoading';
import Link from 'next/link';
import { ignoreNextPress } from '@/lib/press';
import { removeProcess, undoProgress, useStore, updateProcessStatus } from '@/lib/store';
import { WORKERS, MACHINES, CURRENT_DATE, TOMORROW } from '@/lib/sample-data';
import type { ProcessStatus } from '@/lib/types';
import { ChevronLeft, PlayCircle, CheckCircle, AlertTriangle, Clock, User, Cpu, Trash2, Undo2 } from 'lucide-react';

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

// その状態にしたボタンの名
const PRESSED_LABEL: Record<ProcessStatus, string> = { pending: '', in_progress: '開始', completed: '完了', delayed: '遅延報告' };

export default function ProcessDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { loaded, processes, jobs, clients } = useStore();
  const [toast, setToast] = useState<{ message: string; variant: 'blue' | 'green' | 'red' | 'gray' } | null>(null);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), toast.message.length > 30 ? 5000 : 2500);
    return () => clearTimeout(timer);
  }, [toast]);

  // 消す前に1回確かめる。消した後は、この画面に残って知らせる
  const [confirming, setConfirming] = useState(false);
  const removeButton = useRef<HTMLButtonElement>(null);
  const [removed, setRemoved] = useState<{ name: string; jobId: string } | null>(null);
  const removedText = useRef<HTMLParagraphElement>(null);
  useEffect(() => removedText.current?.focus(), [removed]);

  const process = processes.find((p) => p.id === id);

  // 進捗のボタンは、押すと押せなくなるか消えるので、キーボードで押した時は、位置を「完了」か「完了を取り消す」へ移す
  // （マウスの時は移さない。頁を送るつもりの Space で、「完了」を押してしまうため）
  const completeButton = useRef<HTMLButtonElement>(null);
  const undoButton = useRef<HTMLButtonElement>(null);
  const [moveFocus, setMoveFocus] = useState(0);
  useEffect(() => {
    if (moveFocus === 0) return;
    const move = () => (completeButton.current?.disabled ? undoButton : completeButton).current?.focus();
    move();
    // 2度押しの2回目が、押せなくなった「完了」に当たると位置が消えるので、消えていたら置き直す
    const timer = setTimeout(() => document.activeElement === document.body && move(), 500);
    return () => clearTimeout(timer);
  }, [moveFocus]);

  if (!process && removed) {
    return (
      <div className="mx-auto max-w-2xl w-full px-6 py-12">
        <p ref={removedText} tabIndex={-1} className="text-sm text-slate-700 wrap-anywhere outline-none">工程「{removed.name}」を消しました。</p>
        <Link href={`/job/${removed.jobId}`} className="mt-4 inline-block py-2 text-sm text-blue-700 underline">
          案件詳細に戻る
        </Link>
      </div>
    );
  }
  if (!process) {
    return <NotFoundOrLoading loaded={loaded} what="工程" />;
  }

  const job = jobs.find((j) => j.id === process.jobId);
  const client = job ? clients.find((c) => c.id === job.clientId) : null;
  const worker = WORKERS.find((w) => w.id === process.workerId);
  const machine = MACHINES.find((m) => m.id === process.machineId);

  const jobProcesses = processes
    .filter((p) => p.jobId === process.jobId)
    .sort((a, b) => a.order - b.order);

  const workerOtherToday = processes.filter(
    (p) => p.workerId === process.workerId && p.id !== id && p.scheduledDate === process.scheduledDate
  );
  const machineOtherToday = processes.filter(
    (p) => p.machineId === process.machineId && p.id !== id && p.scheduledDate === process.scheduledDate
  );

  // 欄の題は、この工程の予定日に合わせる（明日の工程で「今日の」と出さない）
  const day =
    process.scheduledDate === CURRENT_DATE
      ? '今日'
      : process.scheduledDate === TOMORROW
      ? '明日'
      : process.scheduledDate.slice(5).replace('-', '/');

  const notSaved = { message: '保存できず、変わっていません', variant: 'red' } as const;
  const byKeyboard = (e: React.MouseEvent) => e.detail === 0;
  const update = (e: React.MouseEvent, status: ProcessStatus, message: string, variant: 'blue' | 'green' | 'red') => {
    if (!updateProcessStatus(id, status)) return setToast(notSaved);
    setToast({ message, variant });
    ignoreNextPress('keyboard'); // 2度押しの2回目が、位置を移した先のボタンに当たらないように
    if (byKeyboard(e)) setMoveFocus((n) => n + 1);
  };
  const handleStart = (e: React.MouseEvent) => update(e, 'in_progress', '工程を開始しました', 'blue');
  const handleComplete = (e: React.MouseEvent) => update(e, 'completed', '工程を完了しました', 'green');
  const handleUndo = (e: React.MouseEvent) => {
    const back = undoProgress(id);
    if (!back) return setToast(notSaved);
    const message = `${PRESSED_LABEL[process.status]}を取り消し、「${STATUS_LABEL[back.status]}」に戻しました`;
    // 消える記録がある時は、いつ入り直すかも知らせる
    const lost =
      process.actualMinutes !== null
        ? '。実績時間は、次に完了した時に数え直します'
        : process.startedAt !== null && back.startedAt === null
        ? '。開始の時刻は消えました。次に「開始」を押した時刻になります'
        : '';
    setToast({ message: message + lost, variant: 'gray' });
    ignoreNextPress(); // 2度押しの2回目が、もう1つ前の取り消しや、上がってくる「この工程を消す」に当たらないように
    if (byKeyboard(e)) setMoveFocus((n) => n + 1);
  };
  const handleDelay = (e: React.MouseEvent) => update(e, 'delayed', '遅延として報告しました', 'red');
  const handleRemove = () => {
    if (removeProcess(id)) setRemoved({ name: process.name, jobId: process.jobId });
    else setToast({ message: '保存できず、消していません', variant: 'red' });
  };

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
        <div className="flex flex-col sm:flex-row items-start justify-between gap-2 sm:gap-4 mb-2 sm:mb-1">
          <div className="min-w-0">
            <p className="text-xs text-slate-500 mb-1 wrap-anywhere">{client?.name}</p>
            <h1 className="text-2xl font-semibold tracking-tight wrap-anywhere">
              <Link href={`/job/${process.jobId}`} title="案件詳細を開く" className="hover:text-blue-700 hover:underline transition-colors">
                {job?.name}
              </Link>
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <LateBadge process={process} />
            <div
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-medium ${STATUS_STYLES[process.status]}`}
            >
              <StatusIcon status={process.status} />
              <span>{STATUS_LABEL[process.status]}</span>
            </div>
          </div>
        </div>
        <p className="text-sm text-slate-600 mb-6 wrap-anywhere">
          工程{process.order}｜{process.name}｜<span className="whitespace-nowrap">予定日 {process.scheduledDate}</span>
        </p>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-6 text-sm">
          <InfoRow icon={<User className="w-3.5 h-3.5" />} label="作業者" value={worker?.name ?? '-'} />
          <InfoRow icon={<Cpu className="w-3.5 h-3.5" />} label="機械" value={machine?.name ?? '-'} />
          <InfoRow icon={<Clock className="w-3.5 h-3.5" />} label="予定時間" value={`${process.estimatedMinutes}分`} />
          <InfoRow
            icon={<Clock className="w-3.5 h-3.5" />}
            label="実績時間"
            value={process.actualMinutes ? `${process.actualMinutes}分` : process.status === 'completed' ? '開始の記録なし' : '-'}
          />
        </div>

        <div className="border-t border-slate-200 pt-6">
          <p className="text-xs font-medium text-slate-500 mb-3">進捗を更新</p>
          <div className="grid grid-cols-3 gap-2">
            <ActionButton
              onClick={handleStart}
              disabled={process.status === 'in_progress' || process.status === 'completed'}
              variant="blue"
              icon={<PlayCircle className="w-4 h-4" />}
              label="開始"
            />
            <ActionButton
              ref={completeButton}
              onClick={handleComplete}
              disabled={process.status === 'completed'}
              variant="green"
              icon={<CheckCircle className="w-4 h-4" />}
              label="完了"
            />
            <ActionButton
              onClick={handleDelay}
              disabled={process.status === 'delayed' || process.status === 'completed'}
              variant="red"
              icon={<AlertTriangle className="w-4 h-4" />}
              label="遅延報告"
            />
          </div>
          {process.status !== 'pending' && (
            <div className="mt-3">
              <button
                ref={undoButton}
                onClick={handleUndo}
                onKeyDown={ignoreHeldKey}
                className="text-sm text-slate-700 border border-slate-300 hover:border-slate-400 hover:text-slate-900 rounded-md px-3 py-2.5 sm:py-1.5 inline-flex items-center gap-1.5 transition-colors"
              >
                <Undo2 className="w-4 h-4" />
                <span>{PRESSED_LABEL[process.status]}を取り消す</span>
              </button>
            </div>
          )}
        </div>

        <div className="border-t border-slate-200 mt-6 pt-4">
          {confirming ? (
            <ConfirmPanel
              opener={removeButton}
              action="消す"
              onCancel={() => setConfirming(false)}
              onConfirm={handleRemove}
              className="rounded-lg"
            >
              工程{process.order}「{process.name}」（予定日 <span className="whitespace-nowrap">{process.scheduledDate}</span>）を消します。消した工程は元に戻せません。
            </ConfirmPanel>
          ) : (
            <div className="flex justify-end">
              <button
                ref={removeButton}
                onClick={() => setConfirming(true)}
                className="text-xs text-slate-600 border border-slate-300 hover:border-slate-400 hover:text-slate-900 rounded-md px-3 py-2.5 sm:py-1.5 flex items-center gap-1 shrink-0 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>この工程を消す</span>
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm mb-4">
        <div className="flex items-center justify-between mb-4">
          <p className="text-sm font-medium text-slate-700">案件内の工程</p>
          <p className="text-xs text-slate-500">納期 {job?.dueDate}</p>
        </div>
        <ol className="space-y-2">
          {jobProcesses.map((p) => {
            const isCurrent = p.id === id;
            return (
              <li key={p.id}>
                <Link
                  href={`/process/${p.id}`}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-lg border transition-colors ${
                    isCurrent
                      ? 'border-blue-300 bg-blue-50/60 ring-1 ring-blue-200'
                      : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <span
                    className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-medium shrink-0 ${
                      isCurrent ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {p.order}
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className={`text-sm wrap-anywhere sm:truncate ${isCurrent ? 'font-semibold text-blue-900' : 'text-slate-800'}`}>
                      {p.name}
                    </p>
                    <p className="text-xs text-slate-500">
                      予定日 <span className="whitespace-nowrap">{p.scheduledDate}</span>
                    </p>
                  </div>
                  <div className="flex flex-col sm:flex-row items-end sm:items-center gap-1 sm:gap-1.5 shrink-0">
                    <LateBadge process={p} />
                    <div className={`flex items-center gap-1 px-2 py-0.5 rounded border text-xs ${STATUS_STYLES[p.status]}`}>
                      <StatusIcon status={p.status} small />
                      <span>{STATUS_LABEL[p.status]}</span>
                    </div>
                  </div>
                </Link>
              </li>
            );
          })}
        </ol>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <SideCard icon={<User className="w-4 h-4" />} title={`${worker?.name} の${day}の他担当`}>
          {workerOtherToday.length === 0 ? (
            <p className="text-xs text-slate-500">他の担当なし</p>
          ) : (
            <ul className="space-y-1.5">
              {workerOtherToday.map((p) => {
                const j = jobs.find((x) => x.id === p.jobId);
                return (
                  <li key={p.id}>
                    <Link
                      href={`/process/${p.id}`}
                      className="flex items-center gap-2 text-xs text-slate-700 hover:text-blue-700 transition-colors"
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                          p.status === 'delayed'
                            ? 'bg-red-500'
                            : p.status === 'in_progress'
                            ? 'bg-blue-500'
                            : p.status === 'completed'
                            ? 'bg-green-500'
                            : 'bg-slate-300'
                        }`}
                      />
                      <span className="wrap-anywhere sm:truncate">
                        {j?.name} · {p.name}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </SideCard>

        <SideCard icon={<Cpu className="w-4 h-4" />} title={`${machine?.name} の${day}の他予定`}>
          {machineOtherToday.length === 0 ? (
            <p className="text-xs text-slate-500">他の予定なし</p>
          ) : (
            <ul className="space-y-1.5">
              {machineOtherToday.map((p) => {
                const j = jobs.find((x) => x.id === p.jobId);
                return (
                  <li key={p.id}>
                    <Link
                      href={`/process/${p.id}`}
                      className="flex items-center gap-2 text-xs text-slate-700 hover:text-blue-700 transition-colors"
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                          p.status === 'delayed'
                            ? 'bg-red-500'
                            : p.status === 'in_progress'
                            ? 'bg-blue-500'
                            : p.status === 'completed'
                            ? 'bg-green-500'
                            : 'bg-slate-300'
                        }`}
                      />
                      <span className="wrap-anywhere sm:truncate">
                        {j?.name} · {p.name}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </SideCard>
      </div>

      {/* 読み上げに伝わるよう、入れ物は先に置いておく */}
      <div role="status">
        {toast && (
          <div
            className={`fixed bottom-6 right-6 z-50 max-w-[calc(100vw-3rem)] px-4 py-3 rounded-lg shadow-lg border flex items-center gap-2 text-sm font-medium animate-in slide-in-from-bottom-4 ${
              toast.variant === 'blue'
                ? 'bg-blue-600 border-blue-700 text-white'
                : toast.variant === 'green'
                ? 'bg-green-700 border-green-800 text-white'
                : toast.variant === 'gray'
                ? 'bg-slate-700 border-slate-800 text-white'
                : 'bg-red-600 border-red-700 text-white'
            }`}
          >
            {toast.variant === 'blue' && <PlayCircle className="w-4 h-4" />}
            {toast.variant === 'green' && <CheckCircle className="w-4 h-4" />}
            {toast.variant === 'red' && <AlertTriangle className="w-4 h-4 shrink-0" />}
            {toast.variant === 'gray' && <Undo2 className="w-4 h-4 shrink-0" />}
            <p className="text-pretty">
              <Message text={toast.message} />
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

function StatusIcon({ status, small }: { status: ProcessStatus; small?: boolean }) {
  const size = small ? 'w-3 h-3' : 'w-3.5 h-3.5';
  if (status === 'pending') return <Clock className={size} />;
  if (status === 'in_progress') return <PlayCircle className={size} />;
  if (status === 'completed') return <CheckCircle className={size} />;
  return <AlertTriangle className={size} />;
}

function InfoRow({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div>
      <div className="text-xs text-slate-500 flex items-center gap-1">
        {icon}
        <span>{label}</span>
      </div>
      <p className="text-sm font-medium text-slate-900 mt-0.5">{value}</p>
    </div>
  );
}

function SideCard({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
      <div className="flex items-center gap-2 mb-3 text-slate-700">
        {icon}
        <p className="text-sm font-medium truncate">{title}</p>
      </div>
      {children}
    </div>
  );
}

// Enter を押したままにすると、ボタンが続けて押される。「完了」と「完了を取り消す」が交互に起きないように止める
const ignoreHeldKey = (e: React.KeyboardEvent) => {
  if (e.repeat) e.preventDefault();
};

function ActionButton({
  ref,
  onClick,
  disabled,
  variant,
  icon,
  label,
}: {
  ref?: React.Ref<HTMLButtonElement>;
  onClick: (e: React.MouseEvent) => void;
  disabled: boolean;
  variant: 'blue' | 'green' | 'red';
  icon: React.ReactNode;
  label: string;
}) {
  const colors = {
    blue: 'bg-blue-600 hover:bg-blue-700 text-white',
    green: 'bg-green-700 hover:bg-green-800 text-white',
    red: 'bg-red-600 hover:bg-red-700 text-white',
  };
  return (
    <button
      ref={ref}
      onClick={onClick}
      onKeyDown={ignoreHeldKey}
      disabled={disabled}
      className={`flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-2.5 rounded-lg text-sm font-medium whitespace-nowrap transition-all shadow-sm hover:shadow disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed disabled:shadow-none ${!disabled ? colors[variant] : ''}`}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}
