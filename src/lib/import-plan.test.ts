import { describe, expect, it } from 'vitest';
import { decodeCsv, parseCsv } from './csv';
import { EXCEL_SJIS } from './excel-sjis.fixture';
import { checkColumns, checkRows, failedText, isReady, MAX_LINES, planImport, type Registered } from './import-plan';
import { CLIENTS, JOBS, PROCESSES } from './sample-data';

const HEAD = '案件名,客先,数量,納期,工程名,順,機械,作業者,予定時間,予定日';
const A1 = '試験A,東西工業,10,2027-01-07,切断,1,旋盤A,田中,30,2026-12-24';
const A2 = '試験A,東西工業,10,2027-01-07,旋盤,2,旋盤B,佐藤,60,2026-12-25';
const B1 = '試験B,新しい客先,5,2027-01-08,切断,1,旋盤A,田中,30,2026-12-24';
const sample: Registered = { jobs: JOBS, clients: CLIENTS, processes: PROCESSES };

const check = (text: string, registered = sample) => checkRows(parseCsv(text).lines, registered);
const run = (text: string, registered = sample, stamp = 1) => {
  const plan = planImport(check(text, registered), registered, stamp);
  const after: Registered = {
    jobs: [...registered.jobs, ...plan.jobs],
    clients: [...registered.clients, ...plan.clients],
    processes: [...registered.processes, ...plan.processes],
  };
  return { plan, after };
};

describe('下見', () => {
  it('Excel が書いた Shift_JIS の CSV が、そのまま全行通る', () => {
    const rows = check(decodeCsv(EXCEL_SJIS)!);
    expect(rows.map((r) => r.errors)).toEqual([[], []]);
    expect(rows[0]).toMatchObject({ jobName: '試験ブラケット, 小', dueDate: '2027-01-07', scheduledDate: '2026-12-24' });
  });
  it('見出しの無い CSV でも、1行目を捨てない', () => {
    expect(check(`${A1}\n${A2}`).map((r) => r.lineNum)).toEqual([1, 2]);
    expect(check(`${HEAD}\n${A1}`).map((r) => r.lineNum)).toEqual([2]);
    expect(check(HEAD)).toEqual([]);
  });
  it('見出しの無い CSV で、1行目の数と日付が全部おかしい時は、誤りとして出す', () => {
    const [row] = check('試験,東西工業,十,,切断,一,旋盤A,田中,三十分,');
    expect(row.lineNum).toBe(1);
    expect(row.errors).toHaveLength(5);
  });
  it('見出しの名が少しちがっても、見出しと読む', () => {
    expect(check(`品名,得意先,個数,納期,作業,順番,設備,担当,予定時間（分）,予定日\n${A1}`).map((r) => r.lineNum)).toEqual([2]);
  });
  it.each([
    ['納期', A1.replace('2027-01-07', '2026-02-31'), '納期の日付'],
    ['予定日', A1.replace('2026-12-24', '2026-13-45'), '予定日の日付'],
    ['数量', A1.replace(',10,', ',Infinity,'), '数量「Infinity」は読めません'],
    ['工程順', A1.replace('切断,1,', '切断,1.5,'), '工程順「1.5」は読めません'],
    ['予定時間', A1.replace(',30,', ',0,'), '予定時間「0」は読めません'],
    ['数量（空）', A1.replace(',10,', ',,'), '数量なし'],
    ['機械', A1.replace('旋盤A', '旋盤Z'), '機械「旋盤Z」未登録'],
  ])('%s がおかしい行を止める', (_, line, message) => {
    const [row] = check(line);
    expect(row.errors).toHaveLength(1);
    expect(row.errors[0]).toContain(message);
    expect(planImport([row], sample, 1).processes).toEqual([]);
  });
});

describe('Excel の桁区切りと全角の数', () => {
  const put = (quantity: string, estimated = '30') => A1.replace(',10,', `,${quantity},`).replace(',30,', `,${estimated},`);
  it('「1,200」と「１００」を、その数で取り込む', () => {
    const { plan } = run(put('"1,200"', '１００'));
    expect(plan.jobs[0].quantity).toBe(1200);
    expect(plan.processes[0].estimatedMinutes).toBe(100);
  });
  it('1200 と「1,200」は同じ数と見る（数量の食い違いにも、二重の取り込みにもしない）', () => {
    const rows = check(`${put('1200')}\n${put('"1,200"')}`);
    expect(rows.map((r) => [r.quantity, r.errors, r.notes, r.skip])).toEqual([['1200', [], [], null], ['1200', [], [], 'same']]);
  });
  it.each(['1,20', '1.200', '12,34'])('「%s」は違う数で入れず、読めなかった字を訳に出す', (text) => {
    const [ok, bad] = check(`${A2}\n${put(`"${text}"`)}`);
    expect(ok.errors).toEqual([]);
    expect(bad).toMatchObject({ lineNum: 2, quantity: text, errors: [`数量「${text}」は読めません（1以上の整数で。例：1200）`] });
    expect(planImport([bad], sample, 1).jobs).toEqual([]);
  });
});

describe('納期だけ違う同じ名前の案件', () => {
  const csv = [HEAD, A1, A2].join('\n');
  const moved = csv.replaceAll('2027-01-07', '2027-01-10');
  it('登録済みの案件とは別に足す事を、行ごとに知らせる', () => {
    const { after } = run(csv);
    const rows = check(moved, after);
    expect(rows.map((r) => [r.skip, r.otherJob])).toEqual(Array(2).fill([null, '登録済みの同じ名前の案件（納期 2027/01/07）とは別の案件として足します']));
    const { jobs, touched, older } = run(moved, after, 2).plan;
    expect(jobs).toHaveLength(1);
    // 開く入口は、足した方と前の方を、納期で見分けられる
    expect([touched, older]).toEqual([
      [{ id: jobs[0].id, name: '試験A', clientName: '東西工業', dueDate: '2027-01-10' }],
      [{ id: after.jobs.at(-1)!.id, name: '試験A', clientName: '東西工業', dueDate: '2027-01-07' }],
    ]);
  });
  it('納期違いの案件の知らせは、行の並びを変えても、後から出た案件だけに付く', () => {
    const later = (line: string) => line.replace('2027-01-07', '2027-01-10');
    const jobs = (lines: string[]) => new Set(check([HEAD, ...lines].join('\n')).filter((r) => r.otherJob).map((r) => r.dueDate));
    expect(jobs([A1, A2, later(A1), later(A2)])).toEqual(new Set(['2027-01-10']));
    expect(jobs([A1, later(A1), A2, later(A2)])).toEqual(new Set(['2027-01-10']));
  });
  it('知らせが「下の案件」と言う案件は、入口の先頭に並べる（入口は10件までなので、後ろだと出ない）', () => {
    const others = Array.from({ length: 12 }, (_, i) => A1.replace('試験A', `別${i}`));
    const { touched } = run([HEAD, ...others, A1, A2.replace('2027-01-07', '2027-01-10'), others[11].replace('旋盤A', '旋盤B')].join('\n')).plan;
    expect(touched.slice(0, 4).map((t) => [t.name, t.dueDate])).toEqual([['別11', '2027-01-07'], ['試験A', '2027-01-07'], ['試験A', '2027-01-10'], ['別0', '2027-01-07']]);
  });
  it('今回も工程を足した案件は、「前の納期の案件」に並べない', () => {
    const { after } = run(csv);
    const { touched, older } = run([moved, A2.replace(/,2,/, ',3,')].join('\n'), after, 2).plan;
    expect(touched.map((t) => t.dueDate)).toEqual(['2027-01-10', '2027-01-07']);
    expect(older).toEqual([]);
  });
  it('同じ CSV の中で納期が2つに割れている時も知らせる', () => {
    expect(check([HEAD, A1, A2.replace('2027-01-07', '2027-01-10')].join('\n')).map((r) => r.otherJob)).toEqual([null, '2行目の同じ名前の案件（納期 2027/01/07）とは別の案件として足します']);
  });
  it('もう登録してある案件の行と、客先が違う案件には出さない', () => {
    const both = run(moved, run(csv).after, 2).after;
    expect(check([csv, ...moved.split('\n').slice(1)].join('\n'), both).map((r) => [r.skip, r.otherJob])).toEqual(Array(4).fill(['registered', null]));
    expect(check(moved.replaceAll('東西工業', '北南製作所'), run(csv).after).map((r) => r.otherJob)).toEqual([null, null]);
  });
});

describe('予定日だけ動かした行', () => {
  const after = run(`${HEAD}\n${A1}\n${A2}`).after;
  const moved = A2.replace('2026-12-25', '2026-12-28');
  it('登録済みの同じ工程とは別に足す事を知らせる（行は入れる）', () => {
    const rows = check(`${HEAD}\n${A1}\n${moved}`, after);
    expect(rows.map((r) => [r.skip, r.notes, r.again])).toEqual([['registered', [], null], [null, [], '登録済みの同じ工程（予定日 2026/12/25）とは別に足します']]);
    expect(planImport(rows, after, 2).processes).toHaveLength(1);
  });
  it('同じ CSV の中で予定日だけ違う行にも、先に在る行と予定日を出す', () => {
    const third = moved.replace('2026-12-28', '2026-12-29');
    const rows = check(`${HEAD}\n${A2}\n${moved}\n${third}`);
    expect(rows.map((r) => r.again?.replace(/とは別に足します$/, '') ?? null)).toEqual([
      null,
      '2行目の同じ工程（予定日 2026/12/25）',
      '2行目・3行目の同じ工程（予定日 2026/12/25・2026/12/28）',
    ]);
    expect(rows.every(isReady)).toBe(true);
  });
  it('同じ予定日で、機械・作業者・予定時間だけ違う行にも、先に在る行と違う所を出す（行は入れる）', () => {
    const rows = check([HEAD, A1, A1.replace('田中', '佐藤'), A1.replace('旋盤A,田中,30', '旋盤B,田中,45'), A1].join('\n'));
    expect(rows.map((r) => [r.skip, r.again])).toEqual([
      [null, null],
      [null, '2行目の同じ工程（作業者が違う行）とは別に足します'],
      [null, '2行目・3行目の同じ工程（機械・作業者・予定時間が違う行）とは別に足します'],
      ['same', null],
    ]);
  });
  it('誤りの行と飛ばす行は、先に在る行に数えない', () => {
    expect(check(`${HEAD}\n${A2.replace('旋盤B', '無い機械').replace('旋盤A', '無い機械')}\n${moved}`).map((r) => r.again)).toEqual([null, null]);
    expect(check(`${HEAD}\n${A2}\n${A2}\n${moved}`)[2].again).toMatch(/^2行目の同じ工程/);
  });
  it('予定日が同じ行・順の違う行・まだ登録に無い案件では、出さない', () => {
    expect(check(`${HEAD}\n${A1}\n${A2}\n${moved.replace('旋盤,2,', '旋盤,3,')}\n${B1}`, after).map((r) => r.again)).toEqual([null, null, null, null]);
    expect(check(`${HEAD}\n${A2}\n${moved.replace('旋盤,2,', '旋盤,3,')}`).map((r) => r.again)).toEqual([null, null]);
  });
});

describe('数の上限', () => {
  it('越えた数は、上限を訳に出して入れない', () => {
    const [row] = check(A2.replace(',10,', ',"10,000,000",').replace(',2,', ',1000,').replace(',60,', ',10000,'));
    expect(row.errors).toEqual(['数量「10,000,000」は大きすぎます（9,999,999個まで）', '工程順「1000」は大きすぎます（999まで）', '予定時間「10000」は大きすぎます（9,999分まで）']);
    expect(check(A2.replace(',10,', ',9999999,').replace(',2,', ',999,').replace(',60,', ',9999,'))[0].errors).toEqual([]);
  });
});

describe('誤りの行の知らせ', () => {
  const bad = (n: number) => Array.from({ length: n }, () => A1.replace(',10,', ',"1,20",'));
  it('入れなかった行の数と行番号を出す。5行を超えたら「など」、無ければ空', () => {
    expect(failedText(check([HEAD, A1, ...bad(2)].join('\n')))).toBe('3・4行目の2行は、エラーのため入れていません。CSV を直して、もう一度選んでください（取り込み済みの行は飛ばします）');
    expect(failedText(check([HEAD, ...bad(7)].join('\n')))).toContain('2・3・4・5・6行目など7行は、');
    expect(failedText(check(`${HEAD}\n${A1}`))).toBe('');
  });
  it('予定時間は分、工程順は1からの数と分かる例を出す', () => {
    const [row] = check(A1.replace('切断,1,', '切断,一,').replace(',30,', ',1.5,'));
    expect(row.errors).toEqual(['工程順「一」は読めません（1以上の整数で。例：1）', '予定時間「1.5」は読めません（分を、1以上の整数で。例：90）']);
  });
});

describe('取り込み', () => {
  it('同じ案件の行を1つの案件にまとめ、入れた案件の id を返す（完了の表示から開く先）', () => {
    const { plan } = run([HEAD, A1, A2, B1].join('\n'));
    expect(plan.jobs.map((j) => j.name)).toEqual(['試験A', '試験B']);
    expect(plan.clients.map((c) => c.name)).toEqual(['新しい客先']);
    expect(plan.processes).toHaveLength(3);
    expect(plan.touched.map((t) => t.id)).toEqual(plan.jobs.map((j) => j.id));
    expect(plan.processes.every((p) => plan.jobs.some((j) => j.id === p.jobId))).toBe(true);
  });
  it('同じ CSV の2回目は、全部「登録済み」で何も増えない（新しい客先の案件も）', () => {
    const csv = [HEAD, A1, A2, B1].join('\n');
    const { after } = run(csv);
    expect(check(csv, after).map((r) => r.skip)).toEqual(['registered', 'registered', 'registered']);
    expect(run(csv, after, 2).plan).toEqual({ clients: [], jobs: [], processes: [], touched: [], older: [] });
  });
  it('2回目に増えた行だけを、前からの案件に足す', () => {
    const { after } = run(`${HEAD}\n${A1}`);
    const { plan } = run([HEAD, A1, A2].join('\n'), after, 2);
    expect(plan.jobs).toEqual([]);
    expect(plan.processes.map((p) => p.name)).toEqual(['旋盤']);
    expect(plan.touched[0].id).toBe(after.jobs.at(-1)!.id);
  });
  describe('同じ日の同じ工程を、2台の機械で動かす CSV の2回目', () => {
    const onB = A1.replace('旋盤A', '旋盤B');
    const onC = A1.replace('旋盤A', 'フライスC');
    const { after } = run([HEAD, A1, onB].join('\n'));
    it('足した3台目だけが入る。もう1回取り込んでも増えない', () => {
      const csv = [HEAD, A1, onB, onC].join('\n');
      const rows = check(csv, after);
      expect(rows.map((r) => [r.skip, r.again])).toEqual([
        ['registered', null],
        ['registered', null],
        [null, '登録済みの同じ工程（機械が違う）とは別に足します'],
      ]);
      const next = run(csv, after, 2);
      expect(next.plan.processes.map((p) => p.machineId)).toEqual(['m3']);
      expect(run(csv, next.after, 3).plan.processes).toEqual([]);
    });
    it('機械を書き換えた行は、登録済みとして飛ばし、違いを知らせる', () => {
      const rows = check([HEAD, onC, onB].join('\n'), after);
      expect(rows.map((r) => [r.skip, r.notes])).toEqual([
        ['registered', ['機械が登録と違います（登録のまま変えません）']],
        ['registered', []],
      ]);
    });
  });
  it('1つのファイルの中の同じ行は、2つ目から飛ばす。機械がちがう行は別の工程', () => {
    expect(check([HEAD, A1, A1, A1.replace('旋盤A', '旋盤B')].join('\n')).map((r) => r.skip)).toEqual([null, 'same', null]);
  });
});

describe('列の順の確かめ', () => {
  const columns = (text: string) => checkColumns(parseCsv(text).lines);
  const swap = (line: string, a: number, b: number) => {
    const cells = line.split(',');
    [cells[a], cells[b]] = [cells[b], cells[a]];
    return cells.join(',');
  };
  it('納期と予定日が逆の CSV は、行だけ見ると「OK」になるので、見出しで止める', () => {
    const csv = `${swap(HEAD, 3, 9)}\n${swap(A1, 3, 9)}`;
    expect(check(csv).map((r) => r.errors)).toEqual([[]]);
    expect(columns(csv).stop).toContain('4列目は「納期」の列ですが、見出しが「予定日」になっています');
  });
  it.each([
    ['案件名と客先が逆', swap(HEAD, 0, 1), '1列目は「案件名」'],
    ['数量と予定時間が逆', swap(HEAD, 2, 8), '3列目は「数量」'],
    ['片方だけ、知らない名', swap(HEAD, 3, 9).replace('予定日', '着工'), '10列目は「予定日」'],
    ['左に番号の列が増えた', `No,${HEAD}`, '2列目は「客先」'],
    ['客先の列が無い', HEAD.replace('客先,', ''), '2列目は「客先」'],
    ['全部の列が動いて、数の列に数の名が無い', '数量,納期,案件名,客先,順,工程名,予定時間,予定日,機械,作業者', '1列目は「案件名」'],
  ])('%s CSV を止め、正しい順を知らせる', (_, head, message) => {
    const { stop } = columns(`${head}\n${A1}`);
    expect(stop).toContain(message);
    expect(stop).toContain('案件名・客先・数量・納期・工程名・順・機械・作業者・予定時間・予定日 の順');
  });
  it.each([HEAD, '品名,得意先,個数,納期,作業,順番,設備,担当,予定時間（分）,予定日', '案件名,客先,数量,客先納期,工程名,工程順,機械名,担当者,所要時間（分）,着手日'])('順が合っている見出しは、名が少し違っても黙って通す（%s）', (head) => {
    expect(columns(`${head}\n${A1}`)).toEqual({ stop: '', note: '' });
  });
  it('空のファイルと、誤りだけの1行は止めない（行の誤りとして出る）', () => {
    for (const text of ['試験,東西工業,十,,切断,一,旋盤A,田中,三十分,', '']) expect(columns(text)).toEqual({ stop: '', note: '' });
  });
  it('見出しの無い CSV は止めず、列の順を確かめていない事を知らせる', () => {
    const { stop, note } = columns(`${A1}\n${A2}`);
    expect(stop).toBe('');
    expect(note).toContain('見出しの行が無いので、列の順は確かめていません');
    expect(check(`${A1}\n${A2}`)).toHaveLength(2);
  });
  describe('見出しの上に題の行が在る CSV', () => {
    const swapped = `${swap(HEAD, 3, 9)}\n${swap(A1, 3, 9)}`;
    it.each([
      ['題が1行', '12月の工程表,,,,,,,,,'],
      ['題が1つの値だけ', '12月の工程表'],
      ['題と、右上の日付', '工程表,,,,,,,,,2026/12/26'],
      ['題の行に、版の数と日付が並ぶ', '工程表,,12,2026-12-26'],
      ['題の行に、数・日付・作った人が並ぶ', '工程表,サンプル製作所,12,2026-12-26,,,,田中'],
      ['題と、まとめの見出し', '12月の工程表,,,,,,,,,\n案件,,,,工程,,機械,作業者,日程,'],
    ])('%s：納期と予定日が逆なら止め、順が合っていれば上の行を飛ばして読む', (_, title) => {
      const { stop } = columns(`${title}\n${swapped}`);
      expect(stop).toContain(`${title.split('\n').length + 1}行目の見出しを見ると、列の順が違います`);
      expect(stop).toContain('4列目は「納期」の列ですが、見出しが「予定日」になっています');
      const text = `${title}\n${HEAD}\n${A1}`;
      const line = title.split('\n').length + 1;
      const move = title.includes(',12,2026') ? '上に工程の行があれば、見出しの下へ移して、もう一度選んでください。' : '';
      expect(columns(text)).toEqual({ stop: '', note: `${line}行目を見出しと読みます。それより上の行は取り込みません。${move}` });
      expect(check(text).map((r) => [r.lineNum, r.errors])).toEqual([[line + 1, []]]);
    });
    it('見出しの名が1つも分からない時は、入れずに止める', () => {
      for (const head of ['12月の工程表', '製番,お客,1日の個数,着工,内容,No,号機,氏名,分,引渡し']) {
        expect(columns(`${head}\n${A1}`).stop).toMatch(/^見出しの行が読めないので、取り込んでいません。2行目からの列が、左から 案件名.*列ごと並べ直します.*2行目の上をこの名の見出し1行だけに/);
      }
    });
  });
  it('数字で始まる見出しが在っても見出しと読み、逆なら止める', () => {
    const head = HEAD.replace('数量', '1日の数量');
    expect(columns(`${swap(head, 3, 9)}\n${swap(A1, 3, 9)}`).stop).toContain('4列目は「納期」');
    expect(columns(`${head}\n${A1}`)).toEqual({ stop: '', note: '見出しの「1日の数量」は「数量」の列として読みます。下のプレビューで確かめて、違う時は、列を並べ直して、もう一度選んでください。「1日の数量」の値は、1個ずつの数として読みます（3なら3個）。千個や箱で入れている時は、値を個数に直し、見出しを「数量」にして、もう一度選んでください。' });
    expect(check(`${head}\n${A1}`)).toHaveLength(1);
  });
  it('誤りの行に列の名が1つ在るだけでは、途中の行を見出しと読まない', () => {
    const typo = A2.replace(',10,2027-01-07,', ',数量,納期未定,').replace(',2,', ',二,').replace(',60,2026-12-25', ',一時間,未定');
    expect(check(`${A1}\n${typo}`).map((r) => r.errors.length > 0)).toEqual([false, true]);
  });
  it('工程の行の値が列の名と同じでも、見出しと読まない', () => {
    const line = '品名,客先,10,2027-01-07,作業,1,旋盤A,田中,30,2026-12-24';
    expect(check(`${line}\n${A1}`)).toHaveLength(2);
  });
  it.each([
    ['納期と予定日の見出しが空', HEAD.replace('納期', '').replace('予定日', ''), '4列目（空）は「納期」、10列目（空）は「予定日」の列として読みます'],
    ['予定時間の見出しが空', HEAD.replace('予定時間', ''), '見出しの9列目（空）は「予定時間（分）」の列として読みます'],
    ['最後の列の見出しが無い', HEAD.replace(',予定日', ''), '見出しの10列目（空）は「予定日」の列として読みます'],
  ])('空の見出しは、どの列として読むかを出す（%s）', (_, head, text) => {
    const { stop, note } = columns(`${head}\n${swap(A1, 3, 9)}`);
    expect(stop).toBe('');
    expect(note).toContain(text);
  });
  it.each(['予定時間（15分単位）', '予定時間（１０分）', '予定時間（時間）', '予定時間(h)', '工数（人日）', '工数[H]', '工数h', '作業時間/時間', '所要時間（単位：時間）', '予定時間（ｈｏｕｒ）', '時間（h:mm）', '予定時間（秒）', '1日の時間（h）', '工数（人工）', '予定時間（人・日）', '予定時間（Hr.）', '予定時間（時間・小数）', '予定時間（時間）（小数可）', '予定時間 時間', '(時間)予定時間', '予定時間（0.5時間単位）', '予定時間（日）', '所要日数', '人工', '加工(h)', '工数（人時）', '予定時間（時）', '予定時間／時', '予定時間（時:分）', '工数(MH)', '工数MH', '予定時間(×10分)', '予定時間（時・分）', '予定時間（時/分）', '予定時間（時間・分）', '予定時間（時間と分）', '予定時間(h/min)', '時間・分', '所要（時間/分）', '予定（時間：分）', '稼働（時間と分）', '予定時間（時-分）', '予定時間（時～分）', '予定時間（時間+分）', '予定時間（時間または分）', '予定時間（○時間○分）', '予定時間（h min）'])(
    '見出しの単位が分でない時は、値を分として入れずに止める（%s）',
    (name) => {
      const { stop } = columns(`${HEAD.replace('予定時間', name)}\n${A1}`);
      expect(stop).toContain(`1行目の見出しが「${name}」になっているので、取り込んでいません。予定時間は、分で読みます。値を分の数だけに直し（例：180）、`);
    }
  );
  it.each(['予定時間（分）', '予定時間(min)', '作業時間[分]', '予定時間/分', '所要時間（単位：分）', '予定時間'])('見出しの単位が分なら、黙って通す（%s）', (name) => {
    expect(columns(`${HEAD.replace('予定時間', name)}\n${A1}`)).toEqual({ stop: '', note: '' });
  });
  it.each(['（標準）作業時間（分）', '【予定】時間（分）'])('前の括弧に時間の字が続いても、単位が分なら止めない（%s）', (name) => {
    expect(columns(`${HEAD.replace('予定時間', name)}\n${A1}`).stop).toBe('');
  });
  it.each(['時間/分', '時間：分', '工数', '時間', '作業時間', '予定時間（目安）', '作業時間（標準時間）'])('単位が分か分からない見出しは、分として読む事を知らせる（%s）', (name) => {
    expect(columns(`${HEAD.replace('予定時間', name)}\n${A1}`)).toEqual({ stop: '', note: `「${name}」の値は、分として読みます（3なら3分）。時間や人日で入れている時は、値を分に直し（3時間なら180）、見出しを「予定時間（分）」にして、もう一度選んでください。` });
  });
  it('数量の見出しが「千個」「ダース」の時も止める。「個」や「本」は通す', () => {
    for (const name of ['数量（千個）', '数量（ダース）', '数量（ｋ個）', '数量（×100）', '数量（100個）']) {
      expect(columns(`${HEAD.replace('数量', name)}\n${A1}`).stop).toContain(`見出しが「${name}」になっているので、取り込んでいません。数量は、1個ずつの数で読みます。値を1個ずつの数に直し（例：3000）、`);
    }
    for (const name of ['数量（個）', '数量（本）']) expect(columns(`${HEAD.replace('数量', name)}\n${A1}`)).toEqual({ stop: '', note: '' });
  });
  it.each(['数量（箱）', '数量（ケース）', '数量（kg）'])('1個ずつか分からない数量の見出しは、どう読むかを知らせる（%s）', (name) => {
    const { stop, note } = columns(`${HEAD.replace('数量', name)}\n${A1}`);
    expect([stop, note]).toEqual(['', expect.stringContaining(`「${name}」の値は、1個ずつの数として読みます`)]);
  });
  it('行が多すぎる CSV は、読む前に止めて、分けるように知らせる', () => {
    const many = (n: number) => columns([HEAD, ...Array(n - 1).fill(A1)].join('\n')).stop;
    expect(many(MAX_LINES)).toBe('');
    expect(many(MAX_LINES + 1)).toBe('2001行あるので、取り込んでいません。1回に読めるのは、見出しを入れて2000行までです。CSV を分けて、もう一度選んでください。');
  });
  it('同じ工程の予定日を並べる時は、同じ日付を2回書かない', () => {
    const rows = check([HEAD, A1, A1.replace('旋盤A', '旋盤B'), A1.replace(/[^,]+$/, '2027-01-05')].join('\n'));
    expect(rows[2].again).toMatch(/^2行目・3行目の同じ工程（予定日 \d{4}\/\d\d\/\d\d）とは別に足します$/);
  });
  it('知らない名の時間の列も、分として読む事を知らせる', () => {
    expect(columns(`${HEAD.replace('予定時間', '予定工数')}\n${A1}`).note).toMatch(/「予定工数」は「予定時間」の列として読みます。.*「予定工数」の値は、分として読みます/);
  });
  it('題の行に数と日付が並び、その下の見出しも読めない時は、止める', () => {
    const title = '工程表,,3,2027-01-15,,,,,,2026-12-28';
    const unread = '品番,相手,Qty,Due,Work,No,号機,人,Min,Day';
    expect(columns(`${title}\n${unread}\n${A1}`).stop).toContain('見出しの行が読めないので、取り込んでいません。3行目からの列が');
    expect(columns(`${title}\n${HEAD}\n${A1}`).stop).toBe('');
  });
  it('見出しの無い CSV で、数を全部まちがえた行は、見出しと見ずに誤りの行として残す', () => {
    const bad = '試験A,東西工業,未定,未定,検品,未定,旋盤A,田中,未定,未定';
    expect(columns(`${A1}\n${bad}\n${A2}`).stop).toBe('');
  });
  it('途中にもう一度出てくる見出しは、誤りの行にせず、飛ばしたと知らせる', () => {
    const text = [HEAD, A1, '', HEAD, A2].join('\n');
    expect(columns(text)).toEqual({ stop: '', note: '4行目も見出しと読み、取り込みません。' });
    expect(check(text).map((r) => [r.lineNum, r.errors])).toEqual([[2, []], [5, []]]);
  });
  it('途中にもう一度出てくる見出しも、列の順と単位を確かめる', () => {
    expect(columns(`${HEAD}\n${A1}\n${swap(HEAD, 3, 9)}\n${swap(A2, 3, 9)}`).stop).toContain('3行目の見出しを見ると、列の順が違います');
    expect(columns(`${HEAD}\n${A1}\n${HEAD.replace('予定時間', '予定時間（時間）')}\n${A2}`).stop).toContain('3行目の見出しが「予定時間（時間）」');
    expect(columns(`${HEAD}\n${A1}\n${HEAD}\n${A2}`).stop).toBe('');
  });
  it('知らない名の見出しは、どの列として読むかを出す。両方とも知らない名で逆でも、黙っては通さない', () => {
    const { stop, note } = columns(`${HEAD.replace('納期', '着工').replace('予定日', '引渡し')}\n${A1}`);
    expect(stop).toBe('');
    expect(note).toContain('「着工」は「納期」、「引渡し」は「予定日」の列として読みます');
  });
  it('11列目より右は、使わない事を出す（空なら出さない）', () => {
    expect(columns(`${HEAD},備考\n${A1},急ぎ`)).toEqual({ stop: '', note: '左から10列だけを読みます。11列目より右の値は使いません。' });
    expect(columns(`${HEAD},,\n${A1},,`).note).toBe('');
  });
  it.each(['\t', ';'])('カンマで区切っていないファイル（%j）は、保存のし直し方を出す', (mark) => {
    expect(columns(`${HEAD}\n${A1}`.replaceAll(',', mark)).stop).toContain('カンマで区切られていません');
  });
});

describe('使わない値を黙って捨てない', () => {
  const quantity = (line: string, n: number) => line.replace(',10,', `,${n},`);
  it('同じ案件で数量がちがう行は、使わない数量を知らせる', () => {
    const csv = [HEAD, A1, quantity(A2, 500)].join('\n');
    expect(check(csv).map((r) => r.notes)).toEqual([[], ['数量 500個は使いません（2行目の10個で入れます）']]);
    expect(run(csv).plan.jobs[0].quantity).toBe(10);
  });
  it('数量だけ違う同じ工程は、1つだけ入れる。使わない数量は知らせる', () => {
    const csv = [HEAD, A1, quantity(A1, 20)].join('\n');
    expect(check(csv).map((r) => [r.skip, r.notes])).toEqual([[null, []], ['same', ['数量 20個は使いません（2行目の10個で入れます）']]]);
    expect(run(csv).plan.processes).toHaveLength(1);
  });
  it('入れない行（誤りの行）の数量は、比べる元にしない', () => {
    const bad = quantity(A1, 7).replace('旋盤A', '旋盤Z');
    expect(check([HEAD, bad, A1].join('\n')).map((r) => r.notes)).toEqual([[], []]);
  });
  it('登録済みの案件と数量がちがう行も知らせる', () => {
    const [job] = JOBS;
    const [row] = check(`${job.name},東西工業,999,${job.dueDate},追加の検品,9,旋盤A,田中,30,2026-12-24`);
    expect(row).toMatchObject({ errors: [], skip: null, notes: ['数量 999個は使いません（登録済みの100個のまま）'] });
  });
  it('登録済みで飛ばす行の、機械・作業者・予定時間のちがいも知らせる', () => {
    const { after } = run(`${HEAD}\n${A1}`);
    expect(check(A1, after)[0]).toMatchObject({ skip: 'registered', notes: [] });
    const [moved] = check(A1.replace('旋盤A,田中,30', '旋盤B,佐藤,45'), after);
    expect(moved).toMatchObject({ skip: 'registered', notes: ['機械・作業者・予定時間が登録と違います（登録のまま変えません）'] });
  });
  it('数量が同じなら、何も出さない', () => {
    expect(check([HEAD, A1, A2, B1].join('\n')).flatMap((r) => r.notes)).toEqual([]);
  });
});
