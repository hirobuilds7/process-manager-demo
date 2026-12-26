import { useSyncExternalStore } from 'react';
import { CLIENTS, CURRENT_DATE, JOBS, MACHINES, PROCESSES, WORKERS } from './sample-data';
import type { Process, ProcessProgress, ProcessStatus, Job, Client } from './types';
import { isRealDate } from './validate';

const STORAGE_KEY = 'process-manager-demo-state';
const DAY_KEY = 'process-manager-demo-day';
const USER_JOBS_KEY = 'process-manager-demo-userjobs';
const USER_CLIENTS_KEY = 'process-manager-demo-userclients';

// jobs と clients は、見本と足した分を合わせた物
// resets はリセットを押した回数（画面に残る開閉も、最初の形に戻すため）
// unsaved はブラウザに保存できない時に true（操作はできるが、読み込み直すと消える）
export type State = { loaded: boolean; processes: Process[]; jobs: Job[]; clients: Client[]; resets: number; unsaved: boolean };

export const SAVE_FAILED =
  'ブラウザに保存できる量を超えたため、保存していません。一覧の「見本に戻す」で最初の状態に戻すと、空きができます。';

const NOT_LOADED: State = { loaded: false, processes: [], jobs: JOBS, clients: CLIENTS, resets: 0, unsaved: false };
let snapshot: State | null = null;
let resets = 0;
const listeners = new Set<() => void>();

// 画面はこれで読む。どの操作の後も全部を読み直すので、画面ごとに読み直し忘れが出ない
export function useStore(): State {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getState,
    () => NOT_LOADED
  );
}

export function getState(): State {
  if (snapshot) return snapshot;
  // 客先の無い案件と、案件の無い工程は出さない（控えの一部だけが壊れた時に、名前の所が空になる）
  const clients = [...CLIENTS, ...loadClients()];
  const clientIds = new Set(clients.map((c) => c.id));
  const jobs = [...JOBS, ...loadJobs()].filter((j) => clientIds.has(j.clientId));
  const jobIds = new Set(jobs.map((j) => j.id));
  const processes = loadProcesses().filter((p) => jobIds.has(p.jobId));
  return (snapshot = { loaded: true, processes, jobs, clients, resets, unsaved: fallback !== null });
}

function changed() {
  snapshot = null;
  listeners.forEach((listener) => listener());
}

type Box = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
let fallback: Box | null = null; // 保存を止めたブラウザで使う、この画面を開いている間だけの控え

function memoryBox(): Box {
  const items = new Map<string, string>();
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, value),
    removeItem: (key) => void items.delete(key),
  };
}

// 控えを読み書きする口は、全部これを通す。
// 保存を全部止めたブラウザは sessionStorage に触るだけで誤りになるので、その時は fallback に替える
function storage(): Box {
  if (fallback) return fallback;
  try {
    // 日をまたいで開いたままの窓は、きのうの日付の控えを捨てて、今日の見本から始める。
    // 読む口の全部から呼ぶ＝足した案件を保存した後で捨てる順にならないように
    if (sessionStorage.getItem(DAY_KEY) !== CURRENT_DATE) {
      clear(sessionStorage);
      sessionStorage.setItem(DAY_KEY, CURRENT_DATE);
    }
    return sessionStorage;
  } catch {
    return (fallback = memoryBox());
  }
}

function clear(box: Box) {
  box.removeItem(STORAGE_KEY);
  box.removeItem(USER_JOBS_KEY);
  box.removeItem(USER_CLIENTS_KEY);
}

function load<T>(key: string, sample: T[], isItem: (item: unknown) => item is T): T[] {
  const saved = storage().getItem(key);
  if (!saved) return sample;
  try {
    const items: unknown = JSON.parse(saved);
    // 形の違う控えは使わない（そのまま渡すと、画面ごと落ちる）
    return Array.isArray(items) && items.every(isItem) ? items : sample;
  } catch {
    return sample;
  }
}

const has = (item: unknown, strings: string[], numbers: string[] = []) => {
  if (typeof item !== 'object' || item === null) return false;
  const values = item as Record<string, unknown>;
  return strings.every((k) => typeof values[k] === 'string') && numbers.every((k) => typeof values[k] === 'number');
};
const STATUSES = ['pending', 'in_progress', 'completed', 'delayed'];
const isClient = (item: unknown): item is Client => has(item, ['id', 'name']);
const isJob = (item: unknown): item is Job => has(item, ['id', 'clientId', 'name', 'dueDate'], ['quantity']) && isRealDate((item as Job).dueDate);
const isProcess = (item: unknown): item is Process => {
  if (!has(item, ['id', 'jobId', 'name', 'machineId', 'workerId', 'scheduledDate', 'status'], ['order', 'estimatedMinutes'])) return false;
  const p = item as Process;
  return STATUSES.includes(p.status) && isRealDate(p.scheduledDate) && MACHINES.some((m) => m.id === p.machineId) && WORKERS.some((w) => w.id === p.workerId);
};

const loadClients = () => load(USER_CLIENTS_KEY, [], isClient);
const loadJobs = () => load(USER_JOBS_KEY, [], isJob);
const loadProcesses = () => load(STORAGE_KEY, PROCESSES, isProcess);

// 全部入るか、1つも入らないか。上限を超えたら前の中身に戻して false
function saveAll(changes: [key: string, items: unknown[]][]): boolean {
  const box = storage();
  const before = changes.map(([key]) => [key, box.getItem(key)] as const);
  try {
    for (const [key, items] of changes) box.setItem(key, JSON.stringify(items));
  } catch {
    // 先に全部どけてから戻す（どけないと、戻す途中でまた上限に当たる）
    for (const [key] of before) box.removeItem(key);
    for (const [key, saved] of before) if (saved !== null) box.setItem(key, saved);
    return false;
  }
  changed();
  return true;
}

const progressOf = ({ status, startedAt, completedAt, actualMinutes }: Process): ProcessProgress => ({ status, startedAt, completedAt, actualMinutes });
const isProgress = (item: unknown): item is ProcessProgress => has(item, ['status']) && STATUSES.includes((item as ProcessProgress).status);

// 保存できなかった時は false（中身は前のまま）
export function updateProcessStatus(id: string, status: ProcessStatus): boolean {
  const now = new Date().toISOString();
  const updated = loadProcesses().map((p) => {
    if (p.id !== id || p.status === status) return p;
    const next = { ...p, status, before: [...(Array.isArray(p.before) ? p.before : []), progressOf(p)] };
    if (status === 'in_progress' && !p.startedAt) {
      return { ...next, startedAt: now };
    }
    if (status === 'completed') {
      // 開始を押していない工程は、掛かった時間が分からないので実績は空のまま
      const measured = p.startedAt
        ? Math.max(1, Math.round((Date.now() - new Date(p.startedAt).getTime()) / 60000))
        : null;
      return { ...next, completedAt: now, actualMinutes: p.actualMinutes ?? measured };
    }
    return next;
  });
  return saveAll([[STORAGE_KEY, updated]]);
}

// 「開始」「完了」「遅延報告」の押しまちがいを、押す前の姿に戻す（実績は、次に完了した時に数え直す）。
// 見本で最初からその状態の工程は、押す前が分からないので、
// 「進行中」は「予定」へ。「完了」と「遅延」は、開始の記録があれば「進行中」、無ければ「予定」へ戻す。
// 戻した先の姿を返す。戻す物が無い時と、保存できなかった時は null（中身は前のまま）
export function undoProgress(id: string): ProcessProgress | null {
  let undone: ProcessProgress | null = null;
  const updated = loadProcesses().map((p) => {
    if (p.id !== id || p.status === 'pending') return p;
    const { before, ...rest } = p;
    const steps = Array.isArray(before) ? before : [];
    const last = steps.at(-1);
    const started = p.status !== 'in_progress' && p.startedAt !== null;
    const back: ProcessProgress = isProgress(last)
      ? progressOf(last as Process)
      : { status: started ? 'in_progress' : 'pending', startedAt: started ? p.startedAt : null, completedAt: null, actualMinutes: null };
    undone = back;
    return { ...rest, ...back, ...(steps.length > 1 && { before: steps.slice(0, -1) }) };
  });
  return saveAll([[STORAGE_KEY, updated]]) ? undone : null;
}

// 保存できなかった時は false（1件も足さない）
export function addEntries({ clients = [], jobs = [], processes = [] }: { clients?: Client[]; jobs?: Job[]; processes?: Process[] }): boolean {
  const changes: [string, unknown[]][] = [];
  if (clients.length > 0) changes.push([USER_CLIENTS_KEY, [...loadClients(), ...clients]]);
  if (jobs.length > 0) changes.push([USER_JOBS_KEY, [...loadJobs(), ...jobs]]);
  if (processes.length > 0) changes.push([STORAGE_KEY, [...loadProcesses(), ...processes]]);
  return saveAll(changes);
}

// 工程を1件だけ消す（案件は残る）。保存できなかった時は false
export function removeProcess(id: string): boolean {
  return saveAll([[STORAGE_KEY, loadProcesses().filter((p) => p.id !== id)]]);
}

export function resetAll() {
  clear(storage());
  resets++;
  changed();
}
