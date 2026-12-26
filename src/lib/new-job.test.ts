import { describe, expect, it } from 'vitest';
import { buildNewJob, NEW_CLIENT, type NewJobForm } from './new-job';
import { CLIENTS } from './sample-data';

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
});
