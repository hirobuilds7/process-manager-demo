'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { X } from 'lucide-react';
import InputError from '@/components/InputError';
import { outsidePress, tabTarget } from '@/lib/modal';
import { buildNewJob, canAddJob, findSameJob, otherDuesOf, NEW_CLIENT, type NewJobForm } from '@/lib/new-job';
import { dayFromToday, MACHINES, WORKERS } from '@/lib/sample-data';
import { SAVE_FAILED } from '@/lib/store';
import { ignoreNextPress } from '@/lib/press';
import type { Client, Job } from '@/lib/types';
import { dateList } from '@/lib/import-plan';
import { countError, dateError, MAX_MINUTES, MAX_QUANTITY } from '@/lib/validate';

export default function NewJobModal({
  existingClients,
  existingJobs,
  onClose,
  onSave,
}: {
  existingClients: Client[];
  existingJobs: Job[];
  onClose: () => void;
  onSave: (entries: ReturnType<typeof buildNewJob>) => boolean; // 保存できなかった時は false
}) {
  const [form, setForm] = useState<NewJobForm>({
    clientId: existingClients[0]?.id ?? NEW_CLIENT,
    newClientName: '',
    jobName: '',
    quantity: '50',
    dueDate: dayFromToday(9),
    processName: '材料切断',
    machineId: MACHINES[0].id,
    workerId: WORKERS[0].id,
    estimated: '60',
  });
  const set = (key: keyof NewJobForm) => (e: { target: { value: string } }) => setForm({ ...form, [key]: e.target.value });
  const [saveFailed, setSaveFailed] = useState(false);

  const isNewClient = form.clientId === NEW_CLIENT;
  const sameJob = findSameJob(form, existingClients, existingJobs);
  const otherDues = sameJob ? [] : otherDuesOf(form, existingClients, existingJobs);
  const canSave = canAddJob(form) && !sameJob;
  const quantityError = countError(form.quantity, MAX_QUANTITY, '個');
  const minutesError = countError(form.estimated, MAX_MINUTES, '分');
  const dueError = dateError('納期', form.dueDate);

  // 開いたら焦点を窓へ、閉じたら元のボタンへ
  const dialog = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const opener = document.activeElement;
    dialog.current?.focus();
    ignoreNextPress(); // 開いたボタンの2度押しが、窓の外を押した事になって閉じないように
    return () => {
      if (opener instanceof HTMLElement) opener.focus();
      ignoreNextPress();
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      // 漢字の変換を Esc で取り消した時は、窓を閉じない
      if (e.key === 'Escape' && !e.isComposing) onClose();
      if (e.key === 'Tab' && dialog.current) {
        const items = [...dialog.current.querySelectorAll<HTMLElement>('button:enabled, input, select, a[href]')];
        const next = tabTarget(items, document.activeElement as HTMLElement | null, e.shiftKey);
        if (next) {
          e.preventDefault();
          next.focus();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  // 知らせが出ると欄の見える所が狭くなるので、打っている欄を、見える所へ送り直す
  const noticeKind = sameJob ? 'same' : otherDues.length > 0 ? 'other' : '';
  useEffect(() => {
    const active = document.activeElement;
    if (noticeKind && active !== dialog.current && dialog.current?.contains(active)) active?.scrollIntoView({ block: 'nearest' });
  }, [noticeKind]);

  const handleSave = () => {
    if (canSave) setSaveFailed(!onSave(buildNewJob(form, existingClients, Date.now())));
  };

  const [press] = useState(outsidePress);

  return (
    <div
      className="fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4"
      onMouseDown={press.down}
      onMouseUp={press.up}
      onClick={(e) => {
        if (press.click(e)) onClose();
      }}
    >
      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-job-title"
        tabIndex={-1}
        className="bg-white rounded-xl shadow-2xl w-full max-w-lg max-h-full flex flex-col overflow-hidden outline-none"
      >
        <div className="shrink-0 flex items-center justify-between px-5 py-3 border-b border-slate-200">
          <p id="new-job-title" className="font-semibold">新規案件を追加</p>
          <button
            onClick={onClose}
            aria-label="閉じる"
            className="p-1 rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-700 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-4 space-y-4 min-h-0 overflow-y-auto scroll-py-2">
          <Section title="案件情報">
            <Field id="job-client" label="客先">
              <select
                id="job-client"
                value={form.clientId}
                onChange={set('clientId')}
                className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {existingClients.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
                <option value={NEW_CLIENT}>＋ 新規客先を追加</option>
              </select>
              {isNewClient && (
                <input
                  type="text"
                  aria-label="新規客先名"
                  value={form.newClientName}
                  onChange={set('newClientName')}
                  placeholder="新規客先名（例：東海機械工業）"
                  autoFocus
                  className="w-full mt-2 px-3 py-2 border border-blue-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-blue-50/40"
                />
              )}
            </Field>
            <Field id="job-name" label="案件名">
              <input
                id="job-name"
                type="text"
                value={form.jobName}
                onChange={set('jobName')}
                placeholder="例：ベアリングホルダ製作"
                className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </Field>
            <div className="grid min-[360px]:grid-cols-2 gap-3">
              <Field id="job-quantity" label="数量">
                <input
                  id="job-quantity"
                  type="number"
                  value={form.quantity}
                  onChange={set('quantity')}
                  min={1}
                  max={MAX_QUANTITY}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                {quantityError && <InputError>{quantityError}</InputError>}
              </Field>
              <Field id="job-due" label="納期">
                <input
                  id="job-due"
                  type="date"
                  value={form.dueDate}
                  onChange={set('dueDate')}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                {dueError && <InputError>{dueError}</InputError>}
              </Field>
            </div>
          </Section>

          <Section title="初期工程（今日開始）">
            <Field id="process-name" label="工程名">
              <input
                id="process-name"
                type="text"
                value={form.processName}
                onChange={set('processName')}
                placeholder="例：材料切断"
                className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field id="process-machine" label="機械">
                <select
                  id="process-machine"
                  value={form.machineId}
                  onChange={set('machineId')}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {MACHINES.map((m) => (
                    <option key={m.id} value={m.id}>{m.name}</option>
                  ))}
                </select>
              </Field>
              <Field id="process-worker" label="作業者">
                <select
                  id="process-worker"
                  value={form.workerId}
                  onChange={set('workerId')}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {WORKERS.map((w) => (
                    <option key={w.id} value={w.id}>{w.name}</option>
                  ))}
                </select>
              </Field>
            </div>
            <Field id="process-minutes" label="予定時間（分）">
              <input
                id="process-minutes"
                type="number"
                value={form.estimated}
                onChange={set('estimated')}
                min={1}
                max={MAX_MINUTES}
                className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              {minutesError && <InputError>{minutesError}</InputError>}
            </Field>
          </Section>
        </div>

        {sameJob && (
          <div className="shrink-0 border-t border-slate-200 px-5 pt-2 pb-3">
            <InputError>
              客先・案件名・納期が同じ案件が、もうあります。工程を足す時は、
              <Link href={`/job/${sameJob.id}`} className="underline underline-offset-2 hover:text-red-900">
                登録済みの案件
              </Link>
              を開いてください。別の案件の時は、案件名か納期を変えてください。
            </InputError>
          </div>
        )}
        {otherDues.length > 0 && (
          <div className="shrink-0 border-t border-slate-200 px-5 pt-2 pb-3">
            <p role="status" className="mt-1 text-xs text-orange-700 text-pretty">
              客先と案件名が同じ案件が、納期 {dateList(otherDues)} でもうあります。このまま追加すると、別の案件になります。
            </p>
          </div>
        )}
        {saveFailed && (
          <div className="shrink-0 border-t border-slate-200 px-5 pt-2 pb-3">
            <InputError>{SAVE_FAILED}</InputError>
          </div>
        )}

        <div className="shrink-0 px-5 py-3 border-t border-slate-200 flex items-center justify-end gap-2 bg-slate-50">
          <button
            onClick={onClose}
            className="px-3 py-2 text-sm text-slate-700 rounded-md hover:bg-slate-100 transition-colors"
          >
            キャンセル
          </button>
          <button
            onClick={handleSave}
            disabled={!canSave}
            className="px-4 py-2 text-sm font-medium bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white rounded-md transition-colors shadow-sm"
          >
            追加する
          </button>
        </div>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs font-semibold text-slate-500 mb-2 uppercase tracking-wide">{title}</p>
      <div className="space-y-3">{children}</div>
    </div>
  );
}

function Field({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="text-xs text-slate-600 mb-1 block">{label}</label>
      {children}
    </div>
  );
}
