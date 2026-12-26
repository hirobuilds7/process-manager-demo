import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CLIENTS, CURRENT_DATE, JOBS, PROCESSES } from './sample-data';
import { addEntries, getState, removeProcess, resetAll, undoProgress, updateProcessStatus } from './store';
import { alerts, countByStatus } from './summary';

const memory = new Map<string, string>();
let limit = Infinity; // 保存できる字の数
vi.stubGlobal('sessionStorage', {
  getItem: (key: string) => memory.get(key) ?? null,
  setItem: (key: string, value: string) => {
    const rest = [...memory].filter(([k]) => k !== key).reduce((sum, [, v]) => sum + v.length, 0);
    if (rest + value.length > limit) throw new Error('exceeded the quota');
    memory.set(key, value);
  },
  removeItem: (key: string) => memory.delete(key),
});

const job = { ...JOBS[0], id: 'uj1', clientId: 'uc1' };
const add = () =>
  addEntries({ clients: [{ id: 'uc1', name: '試験客先' }], jobs: [job], processes: [{ ...PROCESSES[0], id: 'up1', jobId: 'uj1' }] });
const find = (id: string) => getState().processes.find((p) => p.id === id)!;

beforeEach(() => {
  limit = Infinity;
  memory.clear();
  resetAll();
});

describe('リセット', () => {
  it('足した客先・案件・工程が、全部いっぺんに消える', () => {
    add();
    expect(getState().clients.at(-1)!.name).toBe('試験客先');
    expect(getState().jobs).toHaveLength(JOBS.length + 1);
    resetAll();
    expect(getState()).toMatchObject({ loaded: true, clients: CLIENTS, jobs: JOBS, processes: PROCESSES });
  });
  it('押すたびに回数が増える（一覧はこれで、開閉を最初の形に戻す）', () => {
    const before = getState().resets;
    resetAll();
    expect(getState().resets).toBe(before + 1);
    updateProcessStatus('p3', 'in_progress');
    expect(getState().resets).toBe(before + 1);
  });
  it('きのうの控えは捨てて、今日の見本から始める', () => {
    add();
    memory.set('process-manager-demo-day', '2000-01-01');
    updateProcessStatus('p3', 'in_progress');
    expect(getState().clients).toEqual(CLIENTS);
    expect(getState().processes).toHaveLength(PROCESSES.length);
  });
});

describe('工程の状態', () => {
  it('開始を押さずに完了した工程は、実績を空のままにする', () => {
    updateProcessStatus('p10', 'completed');
    expect(find('p10')).toMatchObject({ status: 'completed', startedAt: null, actualMinutes: null });
  });
  it('開始している工程は、掛かった分が入る', () => {
    updateProcessStatus('p2', 'completed'); // 見本では144分前に開始
    expect(find('p2').actualMinutes).toBeGreaterThanOrEqual(144);
  });
});

describe('進捗のボタンの取り消し', () => {
  it.each(['pending', 'in_progress', 'delayed'] as const)('完了を押す前の状態に戻る（%s）', (status) => {
    if (status !== 'pending') updateProcessStatus('p3', status);
    const before = find('p3');
    updateProcessStatus('p3', 'completed');
    expect(undoProgress('p3')?.status).toBe(status);
    expect(find('p3')).toEqual(before);
  });
  it.each(['pending', 'in_progress'] as const)('遅延報告を取り消すと、押す前の状態に戻る（%s）', (status) => {
    if (status !== 'pending') updateProcessStatus('p3', status);
    const before = find('p3');
    updateProcessStatus('p3', 'delayed');
    expect(undoProgress('p3')?.status).toBe(status);
    expect(find('p3')).toEqual(before);
  });
  it('遅延報告を取り消すと、一覧の札と集計とダッシュボードの遅延の行も、押す前に戻る', () => {
    const seen = () => {
      const { processes } = getState();
      return { count: countByStatus(processes), late: alerts(processes, CURRENT_DATE) };
    };
    const before = seen();
    updateProcessStatus('p3', 'delayed');
    expect(seen().count.delayed).toBe(before.count.delayed + 1);
    expect(seen().late.length).toBe(before.late.length + 1);
    undoProgress('p3');
    expect(seen()).toEqual(before);
  });
  it('開始を取り消すと、開始の記録も消える（次の完了で、掛かった分を数えない）', () => {
    updateProcessStatus('p3', 'in_progress');
    expect(undoProgress('p3')?.status).toBe('pending');
    expect(find('p3')).toEqual(PROCESSES.find((p) => p.id === 'p3'));
    updateProcessStatus('p3', 'completed');
    expect(find('p3').actualMinutes).toBeNull();
  });
  it('続けて押した分は、新しい方から1つずつ戻る', () => {
    for (const status of ['in_progress', 'delayed', 'completed'] as const) updateProcessStatus('p3', status);
    expect([1, 2, 3, 4].map(() => undoProgress('p3')?.status)).toEqual(['delayed', 'in_progress', 'pending', undefined]);
    expect(getState().processes).toEqual(PROCESSES);
  });
  it('遅延の後の「開始」を取り消しても、遅延の記録は消えない', () => {
    updateProcessStatus('p3', 'delayed');
    updateProcessStatus('p3', 'in_progress');
    expect(undoProgress('p3')?.status).toBe('delayed');
    expect(find('p3')).toMatchObject({ status: 'delayed', startedAt: null });
  });
  it('見本で最初から始まっている工程は、開始の記録から戻す先を決める', () => {
    expect(undoProgress('p1')?.status).toBe('in_progress');
    expect(find('p1')).toMatchObject({ status: 'in_progress', completedAt: null, actualMinutes: null });
    expect(undoProgress('p1')?.status).toBe('pending');
    expect(find('p1').startedAt).toBeNull();
    const late = PROCESSES.find((p) => p.status === 'delayed')!;
    expect(undoProgress(late.id)?.status).toBe(late.startedAt ? 'in_progress' : 'pending');
  });
  it('予定の工程と、無い番号は変えない。同じ状態をもう一度押しても、戻す先は変わらない', () => {
    expect(undoProgress('p3')).toBeNull();
    expect(undoProgress('nope')).toBeNull();
    expect(getState().processes).toEqual(PROCESSES);
    updateProcessStatus('p3', 'delayed');
    updateProcessStatus('p3', 'delayed');
    expect(undoProgress('p3')?.status).toBe('pending');
  });
  it.each([['知らない状態', [{ status: 'x' }]], ['並びでない', 'x'], ['空の中身', [null]]])('控えの戻す先が壊れていても、開始の記録から決める（%s）', (_, before) => {
    updateProcessStatus('p3', 'delayed');
    const saved = getState().processes.map((p) => (p.id === 'p3' ? { ...p, before } : p));
    memory.set('process-manager-demo-state', JSON.stringify(saved));
    expect(undoProgress('p3')?.status).toBe('pending');
  });
});

describe('工程を1件だけ消す', () => {
  it('その工程だけが消え、案件とほかの工程は残る。リセットで見本に戻る', () => {
    expect(removeProcess('p2')).toBe(true);
    expect(getState().processes.map((p) => p.id)).toEqual(PROCESSES.map((p) => p.id).filter((id) => id !== 'p2'));
    expect(getState().jobs).toEqual(JOBS);
    resetAll();
    expect(getState().processes).toEqual(PROCESSES);
  });
  it('最後の1件を消しても、見本の工程が戻ってこない', () => {
    for (const p of PROCESSES) removeProcess(p.id);
    expect(getState().processes).toEqual([]);
  });
});

describe('保存を止めたブラウザ', () => {
  const blocked = {
    触るだけで誤り: () => {
      throw new Error('SecurityError');
    },
    '無い（null）': () => null,
    書くと誤り: () => ({ getItem: () => null, removeItem: () => {}, setItem: () => { throw new Error('exceeded the quota'); } }),
  };
  it.each(Object.entries(blocked))('%s：見本で開き、操作もできて、消える事を知らせる印が付く', async (_, get) => {
    const kept = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage')!;
    Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, get });
    try {
      vi.resetModules();
      const store = await import('./store');
      const sample = await import('./sample-data'); // 読み直すと、見本の開始の時刻が変わる
      const opened = { loaded: true, unsaved: true, clients: CLIENTS, jobs: JOBS, processes: sample.PROCESSES };
      expect(store.getState()).toMatchObject(opened);
      expect(store.updateProcessStatus('p3', 'in_progress')).toBe(true);
      expect(store.addEntries({ clients: [{ id: 'uc1', name: '試験客先' }], jobs: [job] })).toBe(true);
      expect(store.getState().processes.find((p) => p.id === 'p3')!.status).toBe('in_progress');
      expect(store.getState().jobs).toHaveLength(JOBS.length + 1);
      store.resetAll();
      expect(store.getState()).toMatchObject(opened);
    } finally {
      Object.defineProperty(globalThis, 'sessionStorage', kept);
    }
  });
  it('ふつうのブラウザでは、印は付かない（保存できる量を超えた時も、前の中身を捨てない）', () => {
    add();
    limit = [...memory.values()].reduce((sum, v) => sum + v.length, 0);
    expect(updateProcessStatus('p3', 'in_progress')).toBe(false);
    expect(getState().unsaved).toBe(false);
    expect(getState().jobs).toHaveLength(JOBS.length + 1);
  });
});

describe('保存できる量を超えた時', () => {
  it('1件も足さず、前の中身のまま false を返す', () => {
    expect(add()).toBe(true);
    const before = getState();
    const saved = new Map(memory);
    limit = [...memory.values()].reduce((sum, v) => sum + v.length, 0) + 500; // 客先と案件は入り、工程で超える
    const many = Array.from({ length: 50 }, (_, i) => ({ ...PROCESSES[0], id: `x${i}` }));
    expect(addEntries({ clients: [{ id: 'uc2', name: '大量' }], jobs: [{ ...job, id: 'uj2' }], processes: many })).toBe(false);
    expect(memory).toEqual(saved);
    expect(getState()).toEqual(before);
  });
  it('工程の状態も、保存できない時は前のまま false を返す', () => {
    add();
    limit = [...memory.values()].reduce((sum, v) => sum + v.length, 0); // ちょうど一杯
    expect(updateProcessStatus('p3', 'in_progress')).toBe(false);
    expect(find('p3').status).toBe('pending');
  });
});

describe('形の壊れた控え', () => {
  const keys = ['state', 'userjobs', 'userclients'].map((k) => `process-manager-demo-${k}`);
  it.each(['null', '{}', '1', '"x"', '[null]', '[{}]', '[{"id":"p1"}]', '{bad'])('%s でも、見本に戻って開く', (broken) => {
    memory.set('process-manager-demo-day', CURRENT_DATE);
    for (const key of keys) memory.set(key, broken);
    expect(getState()).toMatchObject({ clients: CLIENTS, jobs: JOBS, processes: PROCESSES });
  });
  it.each([
    ['状態', { status: 'hen' }],
    ['機械', { machineId: 'zz' }],
    ['作業者', { workerId: 'zz' }],
    ['予定日', { scheduledDate: 'きのう' }],
  ])('工程の%sが知らない値の控えは使わず、見本に戻る', (_, broken) => {
    memory.set('process-manager-demo-day', CURRENT_DATE);
    memory.set(keys[0], JSON.stringify([{ ...PROCESSES[0], ...broken }]));
    expect(getState().processes).toEqual(PROCESSES);
  });
  it('客先の控えだけが壊れた時は、その客先の案件と工程を出さない', () => {
    add();
    memory.set(keys[2], '{bad');
    updateProcessStatus('p3', 'in_progress'); // 控えを読み直させる
    expect(getState().jobs).toEqual(JOBS);
    expect(getState().processes.map((p) => p.id)).toEqual(PROCESSES.map((p) => p.id));
  });
});
