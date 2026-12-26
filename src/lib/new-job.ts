import { CURRENT_DATE } from './sample-data';
import type { Client, Job, Process } from './types';
import { isCountText, isRealDate } from './validate';

export const NEW_CLIENT = '__new__';

// 数の欄は、打った字のまま持つ（数で持つと、空にした時に 0 が残る）
export type NewJobForm = {
  clientId: string; // NEW_CLIENT なら newClientName を使う
  newClientName: string;
  jobName: string;
  quantity: string;
  dueDate: string;
  processName: string;
  machineId: string;
  workerId: string;
  estimated: string;
};

export const canAddJob = (form: NewJobForm) =>
  form.jobName.trim() !== '' &&
  form.processName.trim() !== '' &&
  isCountText(form.quantity) &&
  isRealDate(form.dueDate) &&
  isCountText(form.estimated) &&
  (form.clientId !== NEW_CLIENT || form.newClientName.trim() !== '');

// stamp は id に使う数（ふつうは Date.now()）
export function buildNewJob(form: NewJobForm, clients: Client[], stamp: number): { client?: Client; job: Job; process: Process } {
  let clientId = form.clientId;
  let client: Client | undefined;
  if (clientId === NEW_CLIENT) {
    // 同じ名の客先が在れば、それを使う（CSV の取り込みと同じ）
    const name = form.newClientName.trim();
    const same = clients.find((c) => c.name === name);
    if (!same) client = { id: `uc${stamp}`, name };
    clientId = same?.id ?? `uc${stamp}`;
  }
  const jobId = `uj${stamp}`;
  return {
    client,
    job: {
      id: jobId,
      clientId,
      name: form.jobName.trim(),
      quantity: Number(form.quantity),
      dueDate: form.dueDate,
      status: 'in_progress',
    },
    process: {
      id: `up${stamp}`,
      jobId,
      name: form.processName.trim(),
      order: 1,
      machineId: form.machineId,
      workerId: form.workerId,
      estimatedMinutes: Number(form.estimated),
      actualMinutes: null,
      status: 'pending',
      startedAt: null,
      completedAt: null,
      scheduledDate: CURRENT_DATE,
    },
  };
}
