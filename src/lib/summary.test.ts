import { describe, expect, it } from 'vitest';
import { CURRENT_DATE, dayFromToday, JOBS, PROCESSES } from './sample-data';
import { alerts, byJob, countByStatus, jobsNotToday, nextOrder, onDay, overdue, percentTicks } from './summary';
import type { Process, ProcessStatus } from './types';

const set = (changes: Record<string, ProcessStatus>) => PROCESSES.map((p) => ({ ...p, status: changes[p.id] ?? p.status }));
const count = (ps: Process[]) => {
  const { in_progress, completed, delayed } = countByStatus(ps);
  return [in_progress, completed, delayed];
};

describe('集計', () => {
  it('明日の工程を動かしても今日の数は変わらず、全体の数だけ動く', () => {
    expect(count(onDay(PROCESSES, CURRENT_DATE))).toEqual([2, 3, 1]);
    const moved = set({ p4: 'delayed', p7: 'in_progress', p12: 'completed' }); // 3つとも明日の工程
    expect(count(onDay(moved, CURRENT_DATE))).toEqual([2, 3, 1]);
    expect(count(moved)).toEqual([3, 4, 2]);
  });
  it('4つの状態を足すと、全部の数になる', () => {
    const c = countByStatus(PROCESSES);
    expect(c.pending + c.in_progress + c.completed + c.delayed).toBe(c.total);
  });
});

describe('今日の工程が無い案件', () => {
  const ids = (ps: Process[]) => {
    const { late, later } = jobsNotToday(JOBS, ps, CURRENT_DATE);
    return [...late, ...later].map((x) => x.job.id);
  };
  it('明日からの案件を、最初の日つきで出す', () => {
    const { late, later } = jobsNotToday(JOBS, PROCESSES, CURRENT_DATE);
    expect(late).toEqual([]);
    expect(later.filter((x) => x.day).map((x) => [x.job.id, x.day])).toEqual([['j3', dayFromToday(1)]]);
  });
  it('全部済んだ案件は出さない', () => {
    expect(ids(set({ p13: 'completed' }))).not.toContain('j3');
  });
  it('予定日を過ぎて終わっていない案件は、明日からの工程が無くても出す', () => {
    const past = PROCESSES.map((p) => (p.id === 'p13' ? { ...p, scheduledDate: dayFromToday(-1) } : p));
    const { late, later } = jobsNotToday(JOBS, past, CURRENT_DATE);
    expect(late.map((x) => [x.job.id, x.day])).toEqual([['j3', dayFromToday(-1)]]);
    expect(later.map((x) => x.job.id)).not.toContain('j3');
  });
  it('過ぎた工程と明日の工程の両方が在る案件は、過ぎた方に出す', () => {
    const both = [...PROCESSES, { ...PROCESSES[12], id: 'x', scheduledDate: dayFromToday(-2) }];
    expect(jobsNotToday(JOBS, both, CURRENT_DATE).late.map((x) => [x.job.id, x.day])).toEqual([['j3', dayFromToday(-2)]]);
  });
  it('工程がまだ無い案件も出す', () => {
    const { later } = jobsNotToday(JOBS, PROCESSES, CURRENT_DATE);
    expect(later.filter((x) => x.day === null).map((x) => x.job.id)).toEqual(['j7', 'j6']);
  });
  it('見本の案件は、今日の一覧とここで全部そろう', () => {
    const todayIds = new Set(onDay(PROCESSES, CURRENT_DATE).map((p) => p.jobId));
    expect([...todayIds, ...ids(PROCESSES)].sort()).toEqual(JOBS.map((j) => j.id));
  });
  it('今日の工程が在る案件の、過ぎた工程も数える', () => {
    const past = PROCESSES.map((p) => (p.id === 'p1' || p.id === 'p3' ? { ...p, scheduledDate: dayFromToday(-1) } : p));
    expect(overdue(past, CURRENT_DATE).map((p) => p.id)).toEqual(['p3']); // p1 は完了
  });
});

describe('ダッシュボードの知らせ', () => {
  const list = (ps: Process[]) => alerts(ps, CURRENT_DATE).map((a) => [a.process.id, a.late]);
  it('遅延報告の工程と、予定日を過ぎて終わっていない工程を、日の早い順に1件ずつ出す', () => {
    expect(list(PROCESSES)).toEqual([['p9', false]]);
    const days: Record<string, number> = { p1: -3, p3: -1, p9: -2 }; // p1 は完了・p9 は遅延報告
    const past = PROCESSES.map((p) => (p.id in days ? { ...p, scheduledDate: dayFromToday(days[p.id]) } : p));
    expect(list(past)).toEqual([['p9', true], ['p3', true]]);
  });
  it('明日の工程の遅延報告も出す', () => {
    expect(list(set({ p4: 'delayed' }))).toEqual([['p9', false], ['p4', false]]);
  });
});

describe('足す工程の順', () => {
  const at = (...orders: number[]) => orders.map((order) => ({ ...PROCESSES[0], order }));
  it('最大の順の次にする', () => {
    expect(nextOrder(at(1, 3))).toBe(4);
    expect(nextOrder([])).toBe(1);
  });
});

it('稼働率の目盛りは、100% を超えても切りのよい数になる', () => {
  expect(percentTicks(83)).toEqual([0, 25, 50, 75, 100]);
  expect(percentTicks(100)).toEqual([0, 25, 50, 75, 100]);
  expect(percentTicks(244)).toEqual([0, 100, 200, 300]);
  expect(percentTicks(2084)).toEqual([0, 800, 1600, 2400]);
});

describe('件数が多い時', () => {
  it('案件ごとに分けても、数と順は変わらない', () => {
    const groups = byJob(PROCESSES);
    for (const j of JOBS) expect(groups.get(j.id) ?? []).toEqual(PROCESSES.filter((p) => p.jobId === j.id));
  });
  it('8000案件でも、一覧の集計は案件の数だけ全部の工程を見直さない', () => {
    let reads = 0;
    const jobs = Array.from({ length: 8000 }, (_, i) => ({ ...JOBS[0], id: `n${i}` }));
    const processes = jobs.map((j, i) => {
      const p = { ...PROCESSES[0], id: `q${i}`, status: 'pending' as const, scheduledDate: dayFromToday(1) };
      return Object.defineProperty(p, 'jobId', { get: () => (reads++, j.id) });
    });
    expect(jobsNotToday(jobs, processes, CURRENT_DATE).later).toHaveLength(8000);
    expect(reads).toBeLessThan(8000 * 5);
  });
});
