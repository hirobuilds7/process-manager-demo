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
  again: string | null; // 予定日か機械などが違う同じ工程が、登録かこのファイルの前の行に在る時の知らせ（行は別の工程として入れる）
  otherJob: string | null; // 納期だけ違う同じ名前の案件が、登録かこのファイルの前の行に在る時の知らせ（別の案件として足す）
  newClient: boolean; // 登録に無い客先（取り込むと、新しく足す）
  skip: 'registered' | 'same' | null; // 登録済みの工程／このファイルの前の行と同じ
};

// 画面から開く案件。同じ名前の案件が並ぶ事があるので、納期も持つ
export type JobLink = { id: string; name: string; clientName: string; dueDate: string };

export type ImportPlan = {
  clients: Client[];
  jobs: Job[]; // 新しい案件
  processes: Process[];
  touched: JobLink[]; // 工程が入る案件（前から在る案件も）
  older: JobLink[]; // 新しい案件と、客先と案件名が同じで納期だけ違う、登録済みの案件
};

// 案件名＋客先＋納期が同じなら、同じ案件
export const jobKey = (name: string, clientName: string, dueDate: string) => JSON.stringify([name, clientName, dueDate]);
// 案件＋工程名＋順＋予定日が同じなら、同じ工程
const processKey = (job: string, name: string, order: number, scheduledDate: string) =>
  JSON.stringify([job, name, order, scheduledDate]);
// 予定日だけ動かした行を見つける鍵
const stepKey = (job: string, name: string, order: number) => JSON.stringify([job, name, order]);
export const rowJobKey = (r: ImportRow) => jobKey(r.jobName, r.clientName, r.dueDate);

// 客先と案件名が同じで、納期だけ違う登録済みの案件（納期の早い順）
export function otherJobsOf(name: string, clientName: string, dueDate: string, { jobs, clients }: Pick<Registered, 'jobs' | 'clients'>): Job[] {
  const ids = new Set(clients.filter((c) => c.name === clientName).map((c) => c.id));
  return jobs.filter((j) => j.name === name && ids.has(j.clientId) && j.dueDate !== dueDate).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}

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

// CSV の列（左からこの順）。names は、見出しにこう書かれていても同じ列と読む名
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

const headingText = (cell: string) => cell.normalize('NFKC').replace(/\s/g, '');

// 見出しの1つが、何番目の列の名か（知らない名は -1）。「予定時間（分）」「工数h」のような単位の書き足しは外して見る
const columnOf = (cell: string) => {
  const name = headingText(cell)
    .replace(/[([【〔/_:].*$/, '')
    .replace(/(?<=[^a-z])(m?h|hrs?|hours?|min|mins|minutes?)$/i, '');
  return COLUMNS.findIndex((c) => c.names.test(name));
};

// 数の列の見出しに書いてある単位を見る。3時間の「3」は、分としても読めてしまうので、値だけでは気づけない。
// other はそのままでは使えない単位（止める）、own はこの列の単位（own も一緒にあれば止めない）、
// clear は単位が確かな書き方（ほかは、どう読むかを知らせる）
const UNITS = [
  {
    at: 2,
    rest: (text: string) => text.replace(/数量?|個数|台数/, ''),
    other: /[千百万]|ダース|グロス|^k個?$|[×x]\d|([2-9]|\d\d)個/i,
    own: null,
    mixed: null,
    clear: /^(個数?|本|枚|台|点|セット|pcs?)?$/i,
    read: '1個ずつの数として読みます（3なら3個）。千個や箱で入れている時は、値を個数に直し、見出しを「数量」にして、もう一度選んでください。',
    how: '数量は、1個ずつの数で読みます。値を1個ずつの数に直し（例：3000）、見出しを「数量」にして',
  },
  {
    at: 8,
    rest: (text: string) => {
      const rest = text.replace(/(予定|所要|作業|標準|見積り?|段取り?|加工|合計)(時間|工数)数?/g, '');
      return rest === text ? text.replace(/(時間|工数)数?/, '') : rest;
    },
    other: /時間|([2-9]|\d\d)分|人・?[日時]|[×x]\d|人工|人月|日数|秒|^[日週月時]$|(?<![a-z])(h{1,2}|mh|hrs?|hours?|s|secs?|seconds?|d|days?)(?![a-z])/i,
    own: /(?<!\d)分|(?<![a-z])(min|mins|minutes?)(?![a-z])/i,
    // 時と分を並べた書き方（時:分・時間と分・○時間○分・h min）。分だけの単位ではないので、own があっても止める
    mixed: /[([【〔][^)\]】〕]*(時間?([^はを()\[\]【】〔〕]{0,2}|または)分|h(ours?|rs?)?[^a-z]{0,3}m(in(ute)?s?)?(?![a-z]))|時間?([・,、と~+-]|または)分|時[:/]?分/i,
    clear: /^(分|min|mins|minutes?)$/i,
    read: '分として読みます（3なら3分）。時間や人日で入れている時は、値を分に直し（3時間なら180）、見出しを「予定時間（分）」にして、もう一度選んでください。',
    how: '予定時間は、分で読みます。値を分の数だけに直し（例：180）、見出しを「予定時間（分）」にして',
  },
];
type Unit = (typeof UNITS)[number];
const unitOf = (unit: Unit, cell: string) => unit.rest(headingText(cell)).replace(/^[([【〔/_:]+|[)\]】〕]+$|単位[:は]?/g, '');
const isOtherUnit = (unit: Unit, cell: string) => {
  const text = unitOf(unit, cell);
  return (unit.other.test(text) && !unit.own?.test(text)) || (unit.mixed?.test(headingText(cell)) ?? false);
};
// 「時間/分」は「時間（分）」とも「時と分」とも読めるので、止めずに、どう読むかを知らせる
const isClearUnit = (unit: Unit, cell: string) =>
  ['', '予定時間'].includes(headingText(cell)) || (unit.clear.test(unitOf(unit, cell)) && !/^時間[:/]分$/.test(headingText(cell)));

const VALUES = [2, 3, 5, 8, 9]; // 数と日付の列
const DATES = [3, 9];

// 工程の行か。数と日付の列が2つ以上読めれば、工程の行と見る（右上に日付だけが書かれた題の行は、含めない）
const isStep = (cells: string[]) =>
  VALUES.filter((i) => (DATES.includes(i) ? toIsoDate : toCountText)(cells[i] ?? '') !== null).length >= 2;

// 列の名がいくつあるか
const countNames = (cells: string[]) => new Set(cells.map(columnOf).filter((c) => c >= 0)).size;
const isHeading = (cells: string[]) => !isStep(cells) && countNames(cells) >= 3;

// 見出しの行と、最初の工程の行が何番目か（無ければ -1）。見出しは、工程の行より上で、列の名がいちばん多い行。
// 列の名が3つ以上在るか、数と日付の列に名が在って数字で始まる値が無い行だけを、見出しと見る
// （ほかの行まで見出し扱いにすると、数を全部まちがえた行が黙って消える）。
// 題の行に数と日付が並ぶと工程の行に見えるので、上に無ければ、その下からも列の名が3つ以上在る行を探す
function findHeader(lines: CsvLine[]): { header: number; firstStep: number } {
  const steps = lines.map((l) => isStep(l.cells));
  const firstStep = steps.indexOf(true);
  let header = -1;
  let most = 0;
  for (const [i, { cells }] of lines.entries()) {
    if (steps[i]) {
      if (header >= 0) break;
      continue;
    }
    const count = countNames(cells);
    const values = VALUES.map((v) => cells[v] ?? '');
    const named = values.some((v) => columnOf(v) >= 0) && !values.some((v) => /^\d/.test(v));
    const above = firstStep < 0 || i < firstStep;
    if ((count >= 3 || (above && named)) && count > most) [header, most] = [i, count];
  }
  return { header, firstStep };
}

// 題の行に数と日付が並ぶと、題の行が工程の行に、その下の読めない見出しが誤りの行に見える。
// 登録に無い機械と作業者の行の下に、数の列に字だけが並ぶ行があれば、それを見出しと見て、次の工程の行の番号を返す（無ければ -1）
function stepBelowUnreadHeader(lines: CsvLine[]): number {
  const registered = ({ cells }: CsvLine) => MACHINES.some((m) => m.name === cells[6]) || WORKERS.some((w) => w.name === cells[7]);
  const header = lines.findIndex(({ cells }) => {
    const values = VALUES.map((v) => (cells[v] ?? '').normalize('NFKC')).filter((v) => v !== '');
    return values.length >= 3 && !values.some((v) => /^\d/.test(v));
  });
  if (header < 0 || lines.slice(0, header).some(registered)) return -1;
  return lines.findIndex((l, i) => i > header && isStep(l.cells));
}

// 1つの CSV で読む行の数。これより多いと、プレビューを出すまでに何秒も待たせる
export const MAX_LINES = 2000;

// 行を読む前の、列の確かめ。stop は取り込みを止める訳、note は止めずに出す知らせ（どちらも、無ければ空）
export function checkColumns(lines: CsvLine[]): { stop: string; note: string } {
  if (lines.length > MAX_LINES) {
    return { stop: `${lines.length}行あるので、取り込んでいません。1回に読めるのは、見出しを入れて${MAX_LINES}行までです。CSV を分けて、もう一度選んでください。`, note: '' };
  }
  const { header, firstStep } = findHeader(lines);
  const notes: string[] = [];
  if (header < 0) {
    if (firstStep < 0 && lines.some(({ cells }) => cells.length === 1 && /[\t;]/.test(cells[0]))) {
      return { stop: '値がカンマで区切られていません。Excel の「CSV（コンマ区切り）」で保存し直してください。', note: '' };
    }
    // 上に題や知らない名の見出しが在るのに、列の順を確かめられない
    const step = firstStep === 0 ? stepBelowUnreadHeader(lines) : firstStep;
    if (step > 0) {
      return {
        stop: `見出しの行が読めないので、取り込んでいません。${lines[step].line}行目からの列が、左から ${COLUMN_ORDER} の順か確かめてください（違う時は、列ごと並べ直します）。予定時間が分でない時は、値を分に直します（3時間なら180）。そのうえで、${lines[step].line}行目の上をこの名の見出し1行だけにして、もう一度選んでください。`,
        note: '',
      };
    }
    if (firstStep === 0) {
      notes.push(`見出しの行が無いので、列の順は確かめていません。左から ${COLUMN_ORDER} の順に、予定時間は分で読みます。納期と予定日が逆になっていないか、予定時間が分になっているか、下のプレビューで確かめてください。違う時は、直して、もう一度選んでください。`);
    }
  } else {
    if (header > 0) {
      const move = firstStep >= 0 && firstStep < header ? '上に工程の行があれば、見出しの下へ移して、もう一度選んでください。' : '';
      notes.push(`${lines[header].line}行目を見出しと読みます。それより上の行は取り込みません。${move}`);
    }
    // 見出しが10列に足りない時は、残りを空の見出しと見る
    const names = COLUMNS.map((_, i) => lines[header].cells[i] ?? '');
    // 納期と予定日が逆でも、日付としては読めてしまう。別の列の名が1つでもあれば止める。
    // 表をつないだファイルのために、途中にもう一度出てくる見出しも同じように見る
    const unitNotes = new Set<string>();
    for (const { cells, line } of lines.slice(header).filter((l, i) => i === 0 || isHeading(l.cells))) {
      const at = cells.slice(0, COLUMNS.length).findIndex((c, i) => ![-1, i].includes(columnOf(c)));
      if (at >= 0) {
        return {
          stop: `${line}行目の見出しを見ると、列の順が違います。${at + 1}列目は「${COLUMNS[at].name}」の列ですが、見出しが「${cells[at]}」になっています。列を左から ${COLUMN_ORDER} の順に並べて、もう一度選んでください。`,
          note: '',
        };
      }
      const wrong = UNITS.find((u) => isOtherUnit(u, cells[u.at] ?? ''));
      if (wrong) {
        return {
          stop: `${line}行目の見出しが「${cells[wrong.at]}」になっているので、取り込んでいません。${wrong.how}、もう一度選んでください。`,
          note: '',
        };
      }
      for (const u of UNITS) {
        if (!isClearUnit(u, cells[u.at] ?? '')) unitNotes.add(`「${cells[u.at]}」の値は、${u.read}`);
      }
    }
    const again = lines.slice(header + 1).filter((l) => isHeading(l.cells)).map((l) => l.line);
    if (again.length > 0) notes.push(`${again.slice(0, 5).join('・')}行目${again.length > 5 ? 'など' : ''}も見出しと読み、取り込みません。`);
    const unknown = names.flatMap((c, i) => (columnOf(c) < 0 ? [`${c ? `「${c}」` : `${i + 1}列目（空）`}は「${COLUMNS[i].name}${c === '' && i === 8 ? '（分）' : ''}」`] : []));
    if (unknown.length > 0) {
      notes.push(`見出しの${unknown.join('、')}の列として読みます。下のプレビューで確かめて、違う時は、列を並べ直して、もう一度選んでください。`);
    }
    notes.push(...unitNotes);
  }
  if (lines.some((l) => l.cells.slice(COLUMNS.length).some((c) => c !== ''))) {
    notes.push(`左から${COLUMNS.length}列だけを読みます。${COLUMNS.length + 1}列目より右の値は使いません。`);
  }
  return { stop: '', note: notes.join('') };
}

// 機械・作業者・予定時間のうち、2つの工程で違う所の名
type Work = { machineName: string; workerName: string; estimated: number };
const differences = (a: Work, b: Work) =>
  [
    a.machineName !== b.machineName && '機械',
    a.workerName !== b.workerName && '作業者',
    a.estimated !== b.estimated && '予定時間',
  ].filter((x) => x !== false);
const workOfProcess = (p: Process): Work => ({
  machineName: MACHINES.find((m) => m.id === p.machineId)?.name ?? '',
  workerName: WORKERS.find((w) => w.id === p.workerId)?.name ?? '',
  estimated: p.estimatedMinutes,
});
const workOfRow = (r: ImportRow): Work => ({ machineName: r.machineName, workerName: r.workerName, estimated: Number(r.estimated) });
const isSameWork = (a: Work, b: Work) => differences(a, b).length === 0;
// 並べた工程のどれかと違う所の名を、機械・作業者・予定時間の順で
const differencesFrom = (work: Work, others: Work[]) =>
  ['機械', '作業者', '予定時間'].filter((name) => others.some((o) => differences(work, o).includes(name))).join('・');

// 数の列を読む。読めない時と大きすぎる時は、書いてあった字も入れた理由を返す
function readCount(name: string, text: string, max: number, unit: string, how: string): { value: string | null; error: string } {
  const value = toCountText(text);
  if (value === null) return { value, error: text ? `${name}「${text}」は読めません（${how}）` : `${name}なし` };
  return Number(value) > max ? { value: null, error: `${name}「${text}」は大きすぎます（${upTo(max, unit)}）` } : { value, error: '' };
}

const lineList = (rows: ImportRow[]) => `${rows.slice(0, 3).map((r) => `${r.lineNum}行目`).join('・')}${rows.length > 3 ? 'など' : ''}`;
export const dateList = (all: string[]) => {
  const dates = [...new Set(all)];
  return `${dates.slice(0, 3).join('・').replaceAll('-', '/')}${dates.length > 3 ? 'など' : ''}`;
};

// 取り込んだ後に出す、誤りで入れなかった行の知らせ。無ければ空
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

  // 途中の見出し（表をつないだファイル）は、工程の行に入れない
  const steps = lines.slice(findHeader(lines).header + 1).filter((l) => !isHeading(l.cells));
  const rows = steps.map(({ line, cells }) => {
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
      otherJob: null,
      newClient: clientName !== '' && !clientNames.has(clientName),
      skip: null,
    };
    return row;
  });

  const valid = rows.filter((r) => r.errors.length === 0);
  const processKeyOf = (r: ImportRow) => processKey(rowJobKey(r), r.processName, Number(r.order), r.scheduledDate);
  // 登録済みの工程のうち、このファイルに全く同じ行が無い物。値を変えた行は、これと1つずつ組にして「登録済み」と見る。
  // 組にする相手が残っていない行は、機械などを変えて足した別の工程（1回目に全部まとめて入れた時と、同じ結果になる）
  const inFile = new Map<string, Work[]>();
  for (const r of valid) inFile.set(processKeyOf(r), [...(inFile.get(processKeyOf(r)) ?? []), workOfRow(r)]);
  const changedByKey = new Map<string, Work[]>();
  for (const [key, works] of inFile) {
    const list = (processesByKey.get(key) ?? []).map(workOfProcess);
    changedByKey.set(key, list.filter((w) => !works.some((f) => isSameWork(f, w))));
  }

  for (const row of valid) {
    const key = rowJobKey(row);
    const work = workOfRow(row);
    const registeredWorks = (processesByKey.get(processKeyOf(row)) ?? []).map(workOfProcess);
    // 数量は入れない。案件ごとに1つの値なので、数量だけ違う行も同じ工程（違いは notes で知らせる）
    const whole = JSON.stringify([processKeyOf(row), work]);
    let changed = '';
    if (registeredWorks.some((w) => isSameWork(w, work))) row.skip = 'registered';
    else if (seen.has(whole)) row.skip = 'same';
    else {
      const rest = changedByKey.get(processKeyOf(row)) ?? [];
      const nearest = [...rest].sort((a, b) => differences(work, a).length - differences(work, b).length)[0];
      if (nearest) {
        row.skip = 'registered';
        changed = differences(work, nearest).join('・');
        rest.splice(rest.indexOf(nearest), 1);
      }
    }
    seen.add(whole);
    if (!row.skip) {
      const step = stepKey(key, row.processName, Number(row.order));
      const dates = (datesByStep.get(step) ?? []).filter((d) => d !== row.scheduledDate);
      const before = rowsByStep.get(step) ?? [];
      const otherDays = before.filter((r) => r.scheduledDate !== row.scheduledDate);
      const sameDay = before.filter((r) => r.scheduledDate === row.scheduledDate);
      const others = [
        ...(registeredWorks.length > 0 ? [`登録済みの同じ工程（${differencesFrom(work, registeredWorks)}が違う）`] : []),
        ...(dates.length > 0 ? [`登録済みの同じ工程（予定日 ${dateList(dates)}）`] : []),
        ...(otherDays.length > 0 ? [`${lineList(otherDays)}の同じ工程（予定日 ${dateList(otherDays.map((r) => r.scheduledDate))}）`] : []),
        ...(sameDay.length > 0 ? [`${lineList(sameDay)}の同じ工程（${differencesFrom(work, sameDay.map(workOfRow))}が違う行）`] : []),
      ];
      if (others.length > 0) row.again = `${others.join('、')}とは別に足します`;
      rowsByStep.set(step, [...before, row]);
    }

    const job = jobByKey.get(key);
    if (!job) {
      const had = otherJobsOf(row.jobName, row.clientName, row.dueDate, registered).map((j) => j.dueDate);
      if (!firstRows.has(key)) firstRows.set(key, row);
      // 比べる相手は、この案件より先に出た案件だけ（後から出た案件とも比べると、行の並びで件数が変わる）
      const seenJobs = [...firstRows.values()];
      const before = seenJobs.slice(0, seenJobs.indexOf(firstRows.get(key)!)).filter((r) => r.jobName === row.jobName && r.clientName === row.clientName && r.dueDate !== row.dueDate);
      const others = [
        ...(had.length > 0 ? [`登録済みの同じ名前の案件（納期 ${dateList(had)}）`] : []),
        ...(before.length > 0 ? [`${lineList(before)}の同じ名前の案件（納期 ${dateList(before.map((r) => r.dueDate))}）`] : []),
      ];
      if (others.length > 0 && !row.skip) row.otherJob = `${others.join('、')}とは別の案件として足します`;
    }
    const first = firstRows.get(key);
    const used = job?.quantity ?? Number(first?.quantity);
    if (Number(row.quantity) !== used) {
      row.notes.push(
        `数量 ${Number(row.quantity)}個は使いません（${job ? `登録済みの${used}個のまま` : `${first?.lineNum}行目の${used}個で入れます`}）`
      );
    }
    if (changed) row.notes.push(`${changed}が登録と違います（登録のまま変えません）`);
  }
  return rows;
}

export const isReady = (r: ImportRow) => r.errors.length === 0 && r.skip === null;

// 入れてよい行から、足す客先・案件・工程を組む。stamp は id に使う数（ふつうは Date.now()）
export function planImport(rows: ImportRow[], registered: Registered, stamp: number): ImportPlan {
  const { jobByKey } = keysOf(registered);
  const clientByName = new Map<string, Client>();
  for (const c of registered.clients) if (!clientByName.has(c.name)) clientByName.set(c.name, c);

  const plan: ImportPlan = { clients: [], jobs: [], processes: [], touched: [], older: [] };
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
      for (const { id, name, dueDate } of otherJobsOf(r.jobName, r.clientName, r.dueDate, registered)) {
        if (!plan.older.some((o) => o.id === id)) plan.older.push({ id, name, clientName: r.clientName, dueDate });
      }
    }
    const jobId = job.id;
    if (!plan.touched.some((t) => t.id === jobId)) plan.touched.push({ id: jobId, name: job.name, clientName: r.clientName, dueDate: job.dueDate });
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
  // 今回工程を足した案件は、消してよい「前の納期の案件」に入れない
  plan.older = plan.older.filter((o) => !plan.touched.some((t) => t.id === o.id));
  // 知らせが「下の案件を開いて」と言う案件（納期だけ違う案件と、同じ工程を足した案件）を先に並べる。入口は数を絞って出すため
  const nameOf = (j: { name: string; clientName: string }) => JSON.stringify([j.name, j.clientName]);
  const sameNames = new Map<string, number>();
  for (const t of plan.touched) sameNames.set(nameOf(t), (sameNames.get(nameOf(t)) ?? 0) + 1);
  const againJobs = new Set(rows.filter((r) => isReady(r) && r.again !== null).map((r) => jobByKey.get(rowJobKey(r))?.id));
  const isTold = (t: JobLink) => sameNames.get(nameOf(t))! > 1 || againJobs.has(t.id);
  plan.touched = [...plan.touched.filter(isTold), ...plan.touched.filter((t) => !isTold(t))];
  return plan;
}
