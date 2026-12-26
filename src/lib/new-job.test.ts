import { describe, expect, it } from 'vitest';
import { buildNewJob, canAddJob, findSameJob, otherDuesOf, NEW_CLIENT, type NewJobForm } from './new-job';
import { CLIENTS, JOBS } from './sample-data';

const form: NewJobForm = {
  clientId: NEW_CLIENT,
  newClientName: '試験客先',
  jobName: ' 試験案件 ',
  quantity: '025',
  dueDate: '2027-01-07',
  processName: '切断',
  machineId: 'm1',
  workerId: 'w1',
  estimated: '30',
};

describe('新規案件', () => {
  it('打った字から、案件と初期工程を組む', () => {
    const { client, job, process } = buildNewJob(form, CLIENTS, 1);
    expect(client).toEqual({ id: job.clientId, name: '試験客先' });
    expect(job).toMatchObject({ name: '試験案件', quantity: 25 });
    expect(process).toMatchObject({ jobId: job.id, estimatedMinutes: 30, order: 1 });
  });
  it('登録済みの客先と同じ名は、その客先を使う', () => {
    const { client, job } = buildNewJob({ ...form, newClientName: ' 東西工業 ' }, CLIENTS, 1);
    expect(client).toBeUndefined();
    expect(job.clientId).toBe('c1');
  });
  it('客先・案件名・納期が同じ案件が在れば見つける（客先を名で打っても、選んでも）', () => {
    const [had] = JOBS;
    const same = { ...form, clientId: had.clientId, jobName: ` ${had.name} `, dueDate: had.dueDate };
    const typed = { ...same, clientId: NEW_CLIENT, newClientName: CLIENTS.find((c) => c.id === had.clientId)!.name };
    expect([same, typed].map((f) => findSameJob(f, CLIENTS, JOBS)?.id)).toEqual([had.id, had.id]);
    for (const other of [{ dueDate: '2030-01-01' }, { jobName: '別の案件' }, { clientId: NEW_CLIENT }]) {
      expect(findSameJob({ ...same, ...other }, CLIENTS, JOBS)).toBeUndefined();
    }
  });
  it('納期だけ違う同じ名前の案件が在る時は、その納期を知らせる（足す事はできる）', () => {
    const [had] = JOBS;
    const moved = { ...form, clientId: had.clientId, jobName: ` ${had.name} `, dueDate: '2030-01-01' };
    const typed = { ...moved, clientId: NEW_CLIENT, newClientName: CLIENTS.find((c) => c.id === had.clientId)!.name };
    expect([moved, typed].map((f) => otherDuesOf(f, CLIENTS, JOBS))).toEqual([[had.dueDate], [had.dueDate]]);
    expect(canAddJob(moved)).toBe(true);
    for (const other of [{ dueDate: had.dueDate }, { dueDate: '' }, { jobName: '別の案件' }, { clientId: NEW_CLIENT }]) {
      expect(otherDuesOf({ ...moved, ...other }, CLIENTS, JOBS)).toEqual([]);
    }
  });
  it('数量と予定時間は、上限を越えたら足せない', () => {
    expect(canAddJob({ ...form, quantity: '9999999', estimated: '9999' })).toBe(true);
    expect(canAddJob({ ...form, quantity: '10000000' })).toBe(false);
    expect(canAddJob({ ...form, estimated: '10000' })).toBe(false);
  });
});
