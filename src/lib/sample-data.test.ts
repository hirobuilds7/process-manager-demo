import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.useRealTimers();
  vi.resetModules();
});

it('開いたまま日をまたいでも、見本の日付は開いた日から数える', async () => {
  vi.useFakeTimers({ now: new Date('2026-12-26T23:59:00+09:00') });
  vi.resetModules();
  const { CURRENT_DATE, dayFromToday, TOMORROW } = await import('./sample-data');
  vi.setSystemTime(new Date('2026-12-27T00:01:00+09:00'));
  expect([dayFromToday(0), dayFromToday(1), dayFromToday(6)]).toEqual([CURRENT_DATE, TOMORROW, '2027-01-01']);
});

// 見本は開いた日から組むので、いつ開いても赤い棒（80%以上）が見えるか。割合はダッシュボードと同じ計算（1日＝480分）
describe('見本の稼働率', () => {
  it.each([
    ['2026-12-25', '金', '2026-12-25T08:00:00+09:00'],
    ['2026-12-26', '土', '2026-12-26T00:00:30+09:00'],
    ['2026-12-27', '日', '2026-12-27T23:59:00+09:00'],
    ['2027-01-01', '金', '2027-01-01T12:00:00+09:00'],
  ])('%s（%s）に開いても、80%%以上は旋盤B の1台だけ', async (date, weekday, now) => {
    vi.useFakeTimers({ now: new Date(now) });
    vi.resetModules();
    const { CURRENT_DATE, CURRENT_WEEKDAY, MACHINES, PROCESSES } = await import('./sample-data');
    expect([CURRENT_DATE, CURRENT_WEEKDAY]).toEqual([date, weekday]);
    const rates = MACHINES.map((m) => {
      const minutes = PROCESSES.filter((p) => p.machineId === m.id && p.scheduledDate === CURRENT_DATE).reduce((sum, p) => sum + p.estimatedMinutes, 0);
      return [m.name, Math.round((minutes / 480) * 100)] as const;
    });
    expect(rates).toEqual([['旋盤A', 56], ['旋盤B', 83], ['フライスC', 34], ['マシニングD', 19], ['研磨機E', 0]]);
  });
});
