'use client';
import { useState, type RefObject } from 'react';
import InputError from '@/components/InputError';
import { CURRENT_DATE, MACHINES, WORKERS } from '@/lib/sample-data';
import { useCloseTo } from '@/lib/press';
import { addEntries, SAVE_FAILED } from '@/lib/store';
import type { Process } from '@/lib/types';
import { countError, dateError, MAX_MINUTES, MAX_ORDER, upTo } from '@/lib/validate';

export function AddProcessForm({
  jobId,
  order,
  opener,
  onSaved,
  onCancel,
}: {
  jobId: string;
  order: number;
  opener: RefObject<HTMLElement | null>; // この欄を開いたボタン
  onSaved: () => void;
  onCancel: () => void;
}) {
  const [processName, setProcessName] = useState('');
  const [machineId, setMachineId] = useState(MACHINES[0].id);
  const [workerId, setWorkerId] = useState(WORKERS[0].id);
  const [estimated, setEstimated] = useState('60'); // 打った字のまま持つ（数で持つと、空にした時に 0 が残る）
  const [scheduledDate, setScheduledDate] = useState(CURRENT_DATE);

  const [saveFailed, setSaveFailed] = useState(false);

  useCloseTo(opener);

  const minutesError = countError(estimated, MAX_MINUTES, '分');
  const dayError = dateError('予定日', scheduledDate);
  const full = order > MAX_ORDER; // 順は、いちばん大きい順の次を自動で付ける
  const canSave = processName.trim().length > 0 && !minutesError && !dayError && !full;

  const handleSave = () => {
    if (!canSave) return;
    const now = Date.now();
    const proc: Process = {
      id: `up${now}`,
      jobId,
      name: processName.trim(),
      order,
      machineId,
      workerId,
      estimatedMinutes: Number(estimated),
      actualMinutes: null,
      status: 'pending',
      startedAt: null,
      completedAt: null,
      scheduledDate,
    };
    if (addEntries({ processes: [proc] })) onSaved();
    else setSaveFailed(true);
  };

  return (
    <div className="mb-4 p-4 rounded-lg border border-blue-200 bg-blue-50/40 space-y-3">
      <div>
        <label htmlFor="process-name" className="text-xs text-slate-600 mb-1 block">工程名</label>
        <input
          id="process-name"
          type="text"
          value={processName}
          onChange={(e) => setProcessName(e.target.value)}
          placeholder="例：仕上げ研磨"
          className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="process-machine" className="text-xs text-slate-600 mb-1 block">機械</label>
          <select
            id="process-machine"
            value={machineId}
            onChange={(e) => setMachineId(e.target.value)}
            className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
          >
            {MACHINES.map((m) => (
              <option key={m.id} value={m.id}>{m.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="process-worker" className="text-xs text-slate-600 mb-1 block">作業者</label>
          <select
            id="process-worker"
            value={workerId}
            onChange={(e) => setWorkerId(e.target.value)}
            className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
          >
            {WORKERS.map((w) => (
              <option key={w.id} value={w.id}>{w.name}</option>
            ))}
          </select>
        </div>
      </div>
      <div className="grid min-[400px]:grid-cols-2 gap-3">
        <div>
          <label htmlFor="process-minutes" className="text-xs text-slate-600 mb-1 block">予定時間（分）</label>
          <input
            id="process-minutes"
            type="number"
            value={estimated}
            onChange={(e) => setEstimated(e.target.value)}
            min={1}
            max={MAX_MINUTES}
            className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
          />
          {minutesError && <InputError>{minutesError}</InputError>}
        </div>
        <div>
          <label htmlFor="process-day" className="text-xs text-slate-600 mb-1 block">予定日</label>
          <input
            id="process-day"
            type="date"
            value={scheduledDate}
            onChange={(e) => setScheduledDate(e.target.value)}
            className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
          />
          {dayError && <InputError>{dayError}</InputError>}
        </div>
      </div>
      {full && <InputError>工程の順は{upTo(MAX_ORDER, '')}です。いちばん後ろの工程が{MAX_ORDER}なので、これより後ろには足せません</InputError>}
      {saveFailed && <InputError>{SAVE_FAILED}</InputError>}
      <div className="flex items-center justify-end gap-2 pt-1">
        <button
          onClick={onCancel}
          className="px-3 py-1.5 text-sm text-slate-700 rounded-md hover:bg-slate-100 transition-colors"
        >
          キャンセル
        </button>
        <button
          onClick={handleSave}
          disabled={!canSave}
          className="px-3 py-1.5 text-sm font-medium bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white rounded-md transition-colors shadow-sm"
        >
          追加
        </button>
      </div>
    </div>
  );
}
