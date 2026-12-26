export type Worker = {
  id: string;
  name: string;
  skills: string[];
};

export type Machine = {
  id: string;
  name: string;
  type: string;
  status: 'idle' | 'running' | 'maintenance';
};

export type Client = {
  id: string;
  name: string;
};

export type ProcessStatus = 'pending' | 'in_progress' | 'completed' | 'delayed';

export type Job = {
  id: string;
  clientId: string;
  name: string;
  quantity: number;
  dueDate: string;
  status: 'pending' | 'in_progress' | 'completed';
};

// 進捗のボタンで変わる所
export type ProcessProgress = Pick<Process, 'status' | 'startedAt' | 'completedAt' | 'actualMinutes'>;

export type Process = {
  id: string;
  jobId: string;
  name: string;
  order: number;
  machineId: string;
  workerId: string;
  estimatedMinutes: number;
  actualMinutes: number | null;
  status: ProcessStatus;
  startedAt: string | null;
  completedAt: string | null;
  before?: ProcessProgress[]; // 進捗のボタンを押す前の姿（古い順。取り消すと、最後の1つに戻る）
  scheduledDate: string;
};
