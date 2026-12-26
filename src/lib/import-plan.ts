import { MACHINES, WORKERS } from './sample-data';
import type { CsvLine } from './csv';
import type { Client, Job, Process } from './types';
import { MAX_MINUTES, MAX_ORDER, MAX_QUANTITY, toCountText, toIsoDate, upTo } from './validate';

export type Registered = { jobs: Job[]; clients: Client[]; processes: Process[] };

export type ImportRow = {
  lineNum: number;
  jobName: string;
  clientName: string;
  quantity: string;
  dueDate: string;
  processName: string;
  order: string;
  machineName: string;
  workerName: string;
  estimated: string;
  scheduledDate: string;
  errors: string[]; // 入れられない理由
  notes: string[]; // 使わない値の知らせ（行は入れる・飛ばすのまま）
  again: string | null; // 予定日だけ違う同じ工程が、登録かこのファイルの前の行に在る時の知らせ（行は別の工程として入れる）
  newClient: boolean; // 登録に無い客先（取り込むと、新しく足す）
  skip: 'registered' | 'same' | null; // 登録済みの工程／このファイルの前の行と同じ
};

export type ImportPlan = {
  clients: Client[];
  jobs: Job[]; // 新しい案件
  processes: Process[];
  touched: { id: string; name: string; clientName: string }[]; // 工程が入る案件（前から在る案件も）
};

// 案件名＋客先＋納期が同じなら、同じ案件
export const jobKey = (name: string, clientName: string, dueDate: string) => JSON.stringify([name, clientName, dueDate]);
// 案件＋工程名＋順＋予定日が同じなら、同じ工程
const processKey = (job: string, name: string, order: number, scheduledDate: string) =>
  JSON.stringify([job, name, order, scheduledDate]);
// 予定日だけ動かした行を見つける鍵
const stepKey = (job: string, name: string, order: number) => JSON.stringify([job, name, order]);
const rowJobKey = (r: ImportRow) => jobKey(r.jobName, r.clientName, r.dueDate);

function keysOf({ jobs, clients, processes }: Registered) {
  const clientNames = new Map(clients.map((c) => [c.id, c.name]));
  const keyByJobId = new Map(jobs.map((j) => [j.id, jobKey(j.name, clientNames.get(j.clientId) ?? '', j.dueDate)]));
  const jobByKey = new Map<string, Job>();
  for (const j of jobs) {
    const key = keyByJobId.get(j.id)!;
    if (!jobByKey.has(key)) jobByKey.set(key, j);
  }
  const processesByKey = new Map<string, Process[]>();
  const datesByStep = new Map<string, string[]>();
  for (const p of processes) {
    const key = processKey(keyByJobId.get(p.jobId) ?? '', p.name, p.order, p.scheduledDate);
    const same = processesByKey.get(key);
    if (same) same.push(p);
    else processesByKey.set(key, [p]);
    const step = stepKey(keyByJobId.get(p.jobId) ?? '', p.name, p.order);
    datesByStep.set(step, [...(datesByStep.get(step) ?? []), p.scheduledDate]);
  }
  return { jobByKey, processesByKey, datesByStep };
}

// CSV の列（左からこの順）。names は、見出しに書かれとっても同じ列と読む名
const COLUMNS = [
  { name: '案件名', names: /^(案件名?|品名|製品名?|件名)$/ },
  { name: '客先', names: /^(客先名?|得意先名?|取引先名?|顧客名?|お客様名?|会社名?)$/ },
  { name: '数量', names: /^(数量?|個数|台数)$/ },
  { name: '納期', names: /^((客先|希望)?納期日?|納品日|納入日|期限)$/ },
  { name: '工程名', names: /^(工程名?|作業名?|作業内容)$/ },
  { name: '順', names: /^(順番?|順序|工程順|工順|工程番号)$/ },
  { name: '機械', names: /^(使用)?(機械名?|設備名?)$/ },
  { name: '作業者', names: /^(作業者名?|作業員名?|担当者?名?)$/ },
  { name: '予定時間', names: /^(予定時間|所要時間|作業時間|時間|工数)$/ },
  { name: '予定日', names: /^(作業|開始|着手)?予定日$|^(日付|作業日|着手日|開始日)$/ },
];
export const COLUMN_ORDER = COLUMNS.map((c) => c.name).join('・');

// 見出しの1つが、何番目の列の名か（知らない名は -1）。「予定時間（分）」のような書き足しは外して見る
const columnOf = (cell: string) => {
  const name = cell.replace(/[（(].*$/, '').replace(/\s/g, '');
  return COLUMNS.findIndex((c) => c.names.test(name));
};

// 数と日付の列に見出しの名が在る（列を並べ替えた物は、どこかに3つ以上在る）、数字で始まる値が無い1行目は、見出し。
// 名が無い時は中身の行と見る（見出し扱いにすると、数を全部まちがえた行が黙って消える）
const isHeader = (cells: string[]) => {
  const values = [2, 3, 5, 8, 9].map((i) => cells[i] ?? '');
  const named = values.some((v) => columnOf(v) >= 0) || cells.filter((c) => columnOf(c) >= 0).length >= 3;
  return named && !values.some((v) => /^\d/.test(v));
};

// 行を読む前の、列の確かめ。stop は取り込みを止める訳、note は止めずに出す知らせ（どちらも、無ければ空）
export function checkColumns(lines: CsvLine[]): { stop: string; note: string } {
  const head = lines[0]?.cells ?? [];
  if (head.length === 1 && /[\t;]/.test(head[0])) {
    return { stop: '値がカンマで区切られていません。Excel の「CSV（コンマ区切り）」で保存し直してください。', note: '' };
  }
  const notes: string[] = [];
  if (isHeader(head)) {
    const names = head.slice(0, COLUMNS.length);
    // 納期と予定日が逆でも、日付としては読めてしまう。別の列の名が1つでも在れば止める
    const at = names.findIndex((c, i) => ![-1, i].includes(columnOf(c)));
    if (at >= 0) {
      return {
        stop: `列の順が違います。${at + 1}列目は「${COLUMNS[at].name}」の列ですが、見出しが「${names[at]}」になっています。列を左から ${COLUMN_ORDER} の順に並べて、もう一度選んでください。`,
        note: '',
      };
    }
    const unknown = names.flatMap((c, i) => (c !== '' && columnOf(c) < 0 ? [`「${c}」は「${COLUMNS[i].name}」`] : []));
    if (unknown.length > 0) notes.push(`見出しの${unknown.join('、')}の列として読みます。違う時は、列の順を直してください。`);
  }
  if (lines.some((l) => l.cells.slice(COLUMNS.length).some((c) => c !== ''))) {
    notes.push(`左から${COLUMNS.length}列だけを読みます。${COLUMNS.length + 1}列目より右の値は使いません。`);
  }
  return { stop: '', note: notes.join('') };
}

// 登録済みの工程と、機械・作業者・予定時間のどれが違うか（同じ物が1つでも在れば空）
function differences(same: Process[], machineName: string, workerName: string, estimated: number): string[] {
  const list = same.map((p) =>
    [
      MACHINES.find((m) => m.id === p.machineId)?.name !== machineName && '機械',
      WORKERS.find((w) => w.id === p.workerId)?.name !== workerName && '作業者',
      p.estimatedMinutes !== estimated && '予定時間',
    ].filter((x) => x !== false)
  );
  return list.some((d) => d.length === 0) ? [] : list[0];
}

// 数の列を読む。読めない時と大きすぎる時は、書いてあった字も入れた理由を返す
function readCount(name: string, text: string, max: number, unit: string, how: string): { value: string | null; error: string } {
  const value = toCountText(text);
  if (value === null) return { value, error: text ? `${name}「${text}」は読めません（${how}）` : `${name}なし` };
  return Number(value) > max ? { value: null, error: `${name}「${text}」は大きすぎます（${upTo(max, unit)}）` } : { value, error: '' };
}

const lineList = (rows: ImportRow[]) => `${rows.slice(0, 3).map((r) => `${r.lineNum}行目`).join('・')}${rows.length > 3 ? 'など' : ''}`;
const dateList = (dates: string[]) => `${dates.slice(0, 3).join('・').replaceAll('-', '/')}${dates.length > 3 ? 'など' : ''}`;

// 取り込んだ後に出す、誤りで入れんかった行の知らせ。無ければ空
export function failedText(rows: ImportRow[]): string {
  const lines = rows.filter((r) => r.errors.length > 0).map((r) => r.lineNum);
  if (lines.length === 0) return '';
  return `${lines.slice(0, 5).join('・')}行目${lines.length > 5 ? 'など' : 'の'}${lines.length}行は、エラーのため入れていません。CSV を直して、もう一度選んでください（取り込み済みの行は飛ばします）`;
}

export function checkRows(lines: CsvLine[], registered: Registered): ImportRow[] {
  const { jobByKey, processesByKey, datesByStep } = keysOf(registered);
  const clientNames = new Set(registered.clients.map((c) => c.name));
  const seen = new Set<string>();
  const firstRows = new Map<string, ImportRow>(); // 新しい案件の数量を決める行
  const rowsByStep = new Map<string, ImportRow[]>(); // このファイルから入れる行
  const data = lines.length > 0 && isHeader(lines[0].cells) ? lines.slice(1) : lines;

  return data.map(({ line, cells }) => {
    const [
      jobName = '',
      clientName = '',
      quantityText = '',
      dueText = '',
      processName = '',
      orderText = '',
      machineName = '',
      workerName = '',
      estimatedText = '',
      scheduledText = '',
    ] = cells;
    const { value: quantity, error: quantityError } = readCount('数量', quantityText, MAX_QUANTITY, '個', '1以上の整数で。例：1200');
    const { value: order, error: orderError } = readCount('工程順', orderText, MAX_ORDER, '', '1以上の整数で。例：1');
    const { value: estimated, error: estimatedError } = readCount('予定時間', estimatedText, MAX_MINUTES, '分', '分を、1以上の整数で。例：90');
    const dueDate = toIsoDate(dueText);
    const scheduledDate = toIsoDate(scheduledText);

    const errors: string[] = [];
    if (!jobName) errors.push('案件名なし');
    if (!clientName) errors.push('客先なし');
    if (quantityError) errors.push(quantityError);
    if (!dueDate) errors.push('納期の日付が正しくない（例：2026-12-24）');
    if (!processName) errors.push('工程名なし');
    if (orderError) errors.push(orderError);
    if (!MACHINES.some((m) => m.name === machineName)) errors.push(machineName ? `機械「${machineName}」未登録` : '機械なし');
    if (!WORKERS.some((w) => w.name === workerName)) errors.push(workerName ? `作業者「${workerName}」未登録` : '作業者なし');
    if (estimatedError) errors.push(estimatedError);
    if (!scheduledDate) errors.push('予定日の日付が正しくない（例：2026-12-24）');

    const row: ImportRow = {
      lineNum: line,
      jobName,
      clientName,
      quantity: quantity ?? quantityText,
      dueDate: dueDate ?? dueText,
      processName,
      order: order ?? orderText,
      machineName,
      workerName,
      estimated: estimated ?? estimatedText,
      scheduledDate: scheduledDate ?? scheduledText,
      errors,
      notes: [],
      again: null,
      newClient: clientName !== '' && !clientNames.has(clientName),
      skip: null,
    };
    if (errors.length === 0) {
      const key = rowJobKey(row);
      // 数量は入れん。案件ごとに1つの値なので、数量だけ違う行も同じ工程（違いは notes で知らせる）
      const whole = JSON.stringify([key, processName, Number(order), machineName, workerName, Number(estimated), row.scheduledDate]);
      const same = processesByKey.get(processKey(key, processName, Number(order), row.scheduledDate));
      if (same) row.skip = 'registered';
      else if (seen.has(whole)) row.skip = 'same';
      seen.add(whole);
      if (!row.skip) {
        const step = stepKey(key, processName, Number(order));
        const dates = datesByStep.get(step) ?? [];
        const before = rowsByStep.get(step) ?? [];
        const otherDays = before.filter((r) => r.scheduledDate !== row.scheduledDate);
        const sameDay = before.filter((r) => r.scheduledDate === row.scheduledDate);
        const changed = [
          sameDay.some((r) => r.machineName !== machineName) && '機械',
          sameDay.some((r) => r.workerName !== workerName) && '作業者',
          sameDay.some((r) => Number(r.estimated) !== Number(estimated)) && '予定時間',
        ].filter((x) => x !== false);
        const others = [
          ...(dates.length > 0 ? [`登録済みの同じ工程（予定日 ${dateList(dates)}）`] : []),
          ...(otherDays.length > 0 ? [`${lineList(otherDays)}の同じ工程（予定日 ${dateList(otherDays.map((r) => r.scheduledDate))}）`] : []),
          ...(sameDay.length > 0 ? [`${lineList(sameDay)}の同じ工程（${changed.join('・')}が違う行）`] : []),
        ];
        if (others.length > 0) row.again = `${others.join('、')}とは別に足します`;
        rowsByStep.set(step, [...before, row]);
      }

      const job = jobByKey.get(key);
      if (!job && !firstRows.has(key)) firstRows.set(key, row);
      const first = firstRows.get(key);
      const used = job?.quantity ?? Number(first?.quantity);
      if (Number(quantity) !== used) {
        row.notes.push(
          `数量 ${Number(quantity)}個は使いません（${job ? `登録済みの${used}個のまま` : `${first?.lineNum}行目の${used}個で入れます`}）`
        );
      }
      const changed = same ? differences(same, machineName, workerName, Number(estimated)) : [];
      if (changed.length > 0) row.notes.push(`${changed.join('・')}が登録と違います（登録のまま変えません）`);
    }
    return row;
  });
}

export const isReady = (r: ImportRow) => r.errors.length === 0 && r.skip === null;

// 入れてええ行から、足す客先・案件・工程を組む。stamp は id に使う数（ふつうは Date.now()）
export function planImport(rows: ImportRow[], registered: Registered, stamp: number): ImportPlan {
  const { jobByKey } = keysOf(registered);
  const clientByName = new Map<string, Client>();
  for (const c of registered.clients) if (!clientByName.has(c.name)) clientByName.set(c.name, c);

  const plan: ImportPlan = { clients: [], jobs: [], processes: [], touched: [] };
  rows.filter(isReady).forEach((r, idx) => {
    let client = clientByName.get(r.clientName);
    if (!client) {
      client = { id: `uc${stamp}_${idx}`, name: r.clientName };
      clientByName.set(client.name, client);
      plan.clients.push(client);
    }
    const key = rowJobKey(r);
    let job = jobByKey.get(key);
    if (!job) {
      job = {
        id: `uj${stamp}_${idx}`,
        clientId: client.id,
        name: r.jobName,
        quantity: Number(r.quantity),
        dueDate: r.dueDate,
        status: 'in_progress',
      };
      jobByKey.set(key, job);
      plan.jobs.push(job);
    }
    const jobId = job.id;
    if (!plan.touched.some((t) => t.id === jobId)) plan.touched.push({ id: jobId, name: job.name, clientName: r.clientName });
    plan.processes.push({
      id: `up${stamp}_${idx}`,
      jobId,
      name: r.processName,
      order: Number(r.order),
      machineId: MACHINES.find((m) => m.name === r.machineName)!.id,
      workerId: WORKERS.find((w) => w.name === r.workerName)!.id,
      estimatedMinutes: Number(r.estimated),
      actualMinutes: null,
      status: 'pending',
      startedAt: null,
      completedAt: null,
      scheduledDate: r.scheduledDate,
    });
  });
  return plan;
}
