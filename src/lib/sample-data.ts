import type { Worker, Machine, Client, Job, Process } from './types';

export const WORKERS: Worker[] = [
  { id: 'w1', name: '田中', skills: ['m1', 'm2', 'm3'] },
  { id: 'w2', name: '佐藤', skills: ['m1', 'm2'] },
  { id: 'w3', name: '鈴木', skills: ['m3', 'm4'] },
  { id: 'w4', name: '高橋', skills: ['m4', 'm5'] },
  { id: 'w5', name: '伊藤', skills: ['m5'] },
  { id: 'w6', name: '渡辺', skills: ['m1', 'm3', 'm5'] },
];

export const MACHINES: Machine[] = [
  { id: 'm1', name: '旋盤A', type: 'lathe', status: 'running' },
  { id: 'm2', name: '旋盤B', type: 'lathe', status: 'idle' },
  { id: 'm3', name: 'フライスC', type: 'milling', status: 'running' },
  { id: 'm4', name: 'マシニングD', type: 'machining', status: 'running' },
  { id: 'm5', name: '研磨機E', type: 'grinding', status: 'idle' },
];

export const CLIENTS: Client[] = [
  { id: 'c1', name: '東西工業' },
  { id: 'c2', name: '北南製作所' },
  { id: 'c3', name: '中央機械' },
];

// 見本のデータは、開いた日（日本時間）を「今日」として組む。日付を直に書くと、何か月かで古く見える
// 毎回計算し直すと、開いたまま日をまたいだ時に画面の「今日」とずれるので、開いた時に1回だけ決める
const TODAY = new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
export const dayFromToday = (days: number) => new Date(Date.parse(TODAY) + days * 86400000).toISOString().slice(0, 10);
const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60000).toISOString();
export const TOMORROW = dayFromToday(1);

export const JOBS: Job[] = [
  { id: 'j1', clientId: 'c1', name: 'ブラケット製作', quantity: 100, dueDate: dayFromToday(4), status: 'in_progress' },
  { id: 'j2', clientId: 'c2', name: 'シャフト加工', quantity: 50, dueDate: dayFromToday(6), status: 'in_progress' },
  { id: 'j3', clientId: 'c3', name: 'ハウジング部品', quantity: 200, dueDate: dayFromToday(9), status: 'pending' },
  { id: 'j4', clientId: 'c1', name: 'センサーホルダ', quantity: 30, dueDate: dayFromToday(2), status: 'in_progress' },
  { id: 'j5', clientId: 'c2', name: 'ギア加工', quantity: 80, dueDate: dayFromToday(8), status: 'in_progress' },
  { id: 'j6', clientId: 'c3', name: 'フランジ製作', quantity: 60, dueDate: dayFromToday(11), status: 'pending' },
  { id: 'j7', clientId: 'c1', name: 'カバー部品', quantity: 150, dueDate: dayFromToday(5), status: 'pending' },
];


export const PROCESSES: Process[] = [
  { id: 'p1', jobId: 'j1', name: '材料切断', order: 1, machineId: 'm1', workerId: 'w1', estimatedMinutes: 60, actualMinutes: 55, status: 'completed', startedAt: minutesAgo(315), completedAt: minutesAgo(260), scheduledDate: TODAY },
  { id: 'p2', jobId: 'j1', name: '旋盤加工', order: 2, machineId: 'm1', workerId: 'w1', estimatedMinutes: 180, actualMinutes: null, status: 'in_progress', startedAt: minutesAgo(144), completedAt: null, scheduledDate: TODAY },
  { id: 'p3', jobId: 'j1', name: 'フライス加工', order: 3, machineId: 'm3', workerId: 'w3', estimatedMinutes: 120, actualMinutes: null, status: 'pending', startedAt: null, completedAt: null, scheduledDate: TODAY },
  { id: 'p4', jobId: 'j1', name: '検品', order: 4, machineId: 'm5', workerId: 'w5', estimatedMinutes: 45, actualMinutes: null, status: 'pending', startedAt: null, completedAt: null, scheduledDate: TOMORROW },
  { id: 'p5', jobId: 'j2', name: '材料切断', order: 1, machineId: 'm2', workerId: 'w2', estimatedMinutes: 40, actualMinutes: 38, status: 'completed', startedAt: minutesAgo(298), completedAt: minutesAgo(260), scheduledDate: TODAY },
  { id: 'p6', jobId: 'j2', name: '旋盤加工', order: 2, machineId: 'm2', workerId: 'w2', estimatedMinutes: 240, actualMinutes: null, status: 'in_progress', startedAt: minutesAgo(192), completedAt: null, scheduledDate: TODAY },
  { id: 'p7', jobId: 'j2', name: '研磨', order: 3, machineId: 'm5', workerId: 'w5', estimatedMinutes: 60, actualMinutes: null, status: 'pending', startedAt: null, completedAt: null, scheduledDate: TOMORROW },
  { id: 'p8', jobId: 'j4', name: '材料切断', order: 1, machineId: 'm1', workerId: 'w6', estimatedMinutes: 30, actualMinutes: 32, status: 'completed', startedAt: minutesAgo(292), completedAt: minutesAgo(260), scheduledDate: TODAY },
  { id: 'p9', jobId: 'j4', name: 'マシニング加工', order: 2, machineId: 'm4', workerId: 'w4', estimatedMinutes: 90, actualMinutes: null, status: 'delayed', startedAt: minutesAgo(130), completedAt: null, scheduledDate: TODAY },
  { id: 'p10', jobId: 'j4', name: 'フライス仕上げ', order: 3, machineId: 'm3', workerId: 'w3', estimatedMinutes: 45, actualMinutes: null, status: 'pending', startedAt: null, completedAt: null, scheduledDate: TODAY },
  { id: 'p11', jobId: 'j5', name: '材料切断', order: 1, machineId: 'm2', workerId: 'w2', estimatedMinutes: 120, actualMinutes: null, status: 'pending', startedAt: null, completedAt: null, scheduledDate: TODAY },
  { id: 'p12', jobId: 'j5', name: '旋盤加工', order: 2, machineId: 'm1', workerId: 'w6', estimatedMinutes: 200, actualMinutes: null, status: 'pending', startedAt: null, completedAt: null, scheduledDate: TOMORROW },
  { id: 'p13', jobId: 'j3', name: '材料切断', order: 1, machineId: 'm2', workerId: 'w2', estimatedMinutes: 90, actualMinutes: null, status: 'pending', startedAt: null, completedAt: null, scheduledDate: TOMORROW },
];

export const CURRENT_DATE = TODAY;
export const CURRENT_WEEKDAY = '日月火水木金土'[new Date(`${TODAY}T00:00:00Z`).getUTCDay()];
