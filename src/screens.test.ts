// 画面の部品のうち、組んだ HTML と書き方で決まる所。動かして見る所（焦点・ドラッグ・幅）はブラウザで確かめる
import { readdirSync, readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import ImportPage from '@/app/import/page';
import NotFound from '@/app/not-found';
import { AddProcessForm } from '@/components/AddProcessForm';
import InputError from '@/components/InputError';
import LateBadge from '@/components/LateBadge';
import ImportPreview from '@/components/ImportPreview';
import NewJobModal from '@/components/NewJobModal';
import { parseCsv } from '@/lib/csv';
import { checkRows } from '@/lib/import-plan';
import { CLIENTS, CURRENT_DATE, JOBS, PROCESSES, dayFromToday } from '@/lib/sample-data';

const noop = () => {};
const modal = renderToStaticMarkup(createElement(NewJobModal, { existingClients: CLIENTS, existingJobs: JOBS, onClose: noop, onSave: () => true }));
const addProcess = renderToStaticMarkup(createElement(AddProcessForm, { jobId: 'j1', order: 1, opener: { current: null }, onSaved: noop, onCancel: noop }));
const importPage = renderToStaticMarkup(createElement(ImportPage));

describe('キーボードと読み上げ', () => {
  it.each([
    ['新規案件の窓', modal, 8],
    ['工程の追加', addProcess, 5],
  ])('%s：欄の名が、全部の入力と結ばれている', (_, html, count) => {
    const ids = [...html.matchAll(/<(?:input|select)\b[^>]*>/g)].map(([tag]) => /\bid="([^"]+)"/.exec(tag)?.[1]);
    expect(ids).toHaveLength(count);
    expect(new Set(ids).size).toBe(count);
    for (const id of ids) expect(html).toContain(`<label for="${id}"`);
  });
  it('窓に役割と名が在り、× は「閉じる」で見つかる', () => {
    expect(modal).toMatch(/role="dialog"[^>]*aria-modal="true"/);
    const titleId = /aria-labelledby="([^"]+)"/.exec(modal)?.[1];
    expect(modal).toContain(`id="${titleId}"`);
    expect(modal).toContain('aria-label="閉じる"');
  });
  it('CSV を選ぶ口は、見えないだけで Tab で止まる', () => {
    const [input] = /<input type="file"[^>]*>/.exec(importPage)!;
    expect(input).toContain('class="sr-only"');
  });
});

describe('CSV の下見', () => {
  const lines = [
    '試験A,東西工業,10,2027-01-07,切断,1,旋盤A,田中,30,2026-12-24',
    '試験A,東西工業,500,2027-01-07,旋盤,2,旋盤A,田中,30,2026-12-24',
    '試験A,東西工業,10,来月,検品,3,とても長い名の五軸マシニングセンタ,田中,30,2026-12-24',
  ];
  const rows = checkRows(parseCsv(lines.join('\n')).lines, { jobs: JOBS, clients: CLIENTS, processes: PROCESSES });
  const html = renderToStaticMarkup(createElement(ImportPreview, { rows }));
  const cards = html.slice(html.indexOf('<ul'), html.indexOf('</ul>'));
  const table = html.slice(html.indexOf('<table'));

  it('表は1024px から。それより狭い画面は札で、誤りの訳を全部、折って出す', () => {
    expect(html).toMatch(/<ul class="lg:hidden /);
    expect(html).toMatch(/<div class="hidden lg:block /);
    for (const part of [cards, table]) expect(part).toContain('wrap-anywhere">納期の日付が正しくない（例：2026-12-24） / 機械「とても長い名の五軸マシニングセンタ」未登録<');
  });
  it('取り込む値は、札にも表にも全部、切らずに出る。登録に無い客先は「新しい客先」と付く', () => {
    const cells = ['客先と逆に書いた案件の長い名', '客先名を打ち間違えた東西工行', '7', '2027-01-08', '切断', '4', '旋盤A', '田中', '35', '2026-12-25'];
    const text = [cells.join(','), cells.with(1, '東西工業').join(',')].join('\n');
    const [typo, known] = checkRows(parseCsv(text).lines, { jobs: JOBS, clients: CLIENTS, processes: PROCESSES }).map((r) =>
      renderToStaticMarkup(createElement(ImportPreview, { rows: [r] }))
    );
    for (const part of [typo.slice(0, typo.indexOf('</ul>')), typo.slice(typo.indexOf('<table'))]) {
      for (const v of cells) expect(part).toContain(v);
      expect(part).toContain('新しい客先');
      expect(part).not.toContain('truncate');
    }
    expect(known).not.toContain('新しい客先');
  });
  it('読めない字には単位を付けない', () => {
    const [row] = checkRows(parseCsv(lines[0].replace(',10,', ',"12,34",').replace(',30,', ',三十分,')).lines, { jobs: JOBS, clients: CLIENTS, processes: PROCESSES });
    const out = renderToStaticMarkup(createElement(ImportPreview, { rows: [row] }));
    expect(out).toMatch(/数量 12,34・予定 三十分・<span[^>]*>予定日/);
  });
  it('予定日だけ違う同じ工程の知らせが、札にも表にも出る', () => {
    const again = { ...rows[0], again: '登録済みの同じ工程（予定日 2026/12/25）とは別に足します' };
    const out = renderToStaticMarkup(createElement(ImportPreview, { rows: [again] }));
    for (const part of [out.slice(0, out.indexOf('</ul>')), out.slice(out.indexOf('<table'))]) expect(part).toContain(again.again);
  });
  it('数量と、使わない数量の知らせが、札にも表にも出る', () => {
    expect(cards).toContain('数量 500個・予定 30分');
    expect(table).toContain('>500</td>');
    for (const part of [cards, table]) expect(part).toContain('数量 500個は使いません（1行目の10個で入れます）');
  });
});

it('CSV の説明に、列の順が左から全部出る', () => {
  expect(importPage).toContain('案件名・客先・数量・納期・工程名・順・機械・作業者・予定時間・予定日 の順');
  expect(importPage).toContain('旋盤A・旋盤B・フライスC');
});

it('予定日を過ぎて終わっていない工程だけに「予定日超過」の札が付く', () => {
  const badge = (status: 'pending' | 'delayed' | 'completed', scheduledDate: string) =>
    renderToStaticMarkup(createElement(LateBadge, { process: { status, scheduledDate } }));
  for (const status of ['pending', 'delayed'] as const) expect(badge(status, dayFromToday(-1))).toContain('予定日超過');
  expect(badge('completed', dayFromToday(-1))).toBe('');
  expect(badge('pending', CURRENT_DATE)).toBe('');
});

it('CSV の説明に、予定日は上書きできない事が出る', () => {
  expect(importPage).toContain('登録してある工程の予定日は、ここでは変えられません');
});

describe('書き方', () => {
  const files = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.tsx'));
  const having = (pattern: RegExp) => files.filter((f) => pattern.test(readFileSync(`src/${f}`, 'utf8')));
  it('数の欄は、打った字のまま持つ（空にした時に 0 を残さない）', () => {
    expect(files.length).toBeGreaterThan(5);
    expect(having(/Number\(e\.target\.value\)/)).toEqual([]);
  });
  it('案件詳細と工程詳細は、工程の札の横に「予定日超過」を出す', () => {
    expect(having(/<LateBadge process=/).map((f) => f.replaceAll('\\', '/')).sort()).toEqual(['app/job/[id]/page.tsx', 'app/process/[id]/page.tsx']);
  });
  it('全部消す resetAll は、押した所から直に呼ばない（1回確かめる）', () => expect(having(/onClick={resetAll}/)).toEqual([]));
  it('札を点滅させない（底で字が読めなくなる）', () => expect(having(/animate-pulse/)).toEqual([]));
  it('消す前の確かめは、焦点を戻す ConfirmPanel を使う（画面ごとに書かない）', () => {
    expect(having(/<ConfirmPanel\b/).map((f) => f.replaceAll('\\', '/')).sort()).toEqual(['app/page.tsx', 'app/process/[id]/page.tsx']);
    expect(having(/autoFocus[^]{0,80}setConfirming|autoFocus[^]{0,80}setResetting/)).toEqual([]);
  });
  it('操作の結果の知らせは、読み上げに伝わる', () => {
    const toast = readFileSync('src/app/process/[id]/page.tsx', 'utf8');
    expect(toast).toMatch(/<div role="status">\s*\{toast &&/);
    expect(importPage).toContain('<p role="status" class="sr-only"></p>');
    expect(renderToStaticMarkup(createElement(InputError, null, 'x'))).toContain('role="alert"');
  });
  it('進捗のボタンは、押した後のキーボードの位置を、押せるボタンへ移す', () => {
    const page = readFileSync('src/app/process/[id]/page.tsx', 'utf8');
    expect(page).toMatch(/const update = [^]*?ignoreNextPress\('keyboard'\)[^]*?setMoveFocus\([^]*?const handleStart = \(e: React\.MouseEvent\) => update\(e, /);
    expect(page).toMatch(/const handleDelay = \(e: React\.MouseEvent\) => update\(e, /);
  });
  it('取り込みが保存できる量を超えた時は、行を減らす事も案内する', () => {
    expect(readFileSync('src/app/import/page.tsx', 'utf8')).toMatch(/SAVE_FAILED\}それでも入らない時は、行を減らして試してください/);
  });
  it('無い番地を開いた時の案内も、日本語で出る', () => {
    expect(renderToStaticMarkup(createElement(NotFound))).toContain('このページは見つかりません');
  });
  it('狭い幅では、日付の欄を隣の欄と縦に並べる（日付の字が、暦の絵に隠れないように）', () => {
    expect(modal).toMatch(/<div class="grid min-\[360px\]:grid-cols-2 gap-3">(?:(?!class="grid)[^])*納期/);
    expect(addProcess).toMatch(/<div class="grid min-\[400px\]:grid-cols-2 gap-3">(?:(?!class="grid)[^])*予定日/);
  });
  it('README の絵を撮る台本は、何も付けなければ手元の画面を撮る', () => {
    expect(readFileSync('scripts/take-screenshots.mjs', 'utf8')).toMatch(/BASE \?\? 'http:\/\/localhost:/);
  });
  it('新規案件の窓は、低い画面でも上下が切れない（中だけが送れる）', () => {
    expect(modal).toMatch(/role="dialog"[^>]*class="[^"]*max-h-full flex flex-col/);
    expect(modal).toMatch(/class="[^"]*min-h-0 overflow-y-auto/);
    expect(readFileSync('src/components/NewJobModal.tsx', 'utf8')).toMatch(/if \(noticeKind && [^]*?scrollIntoView\(\{ block: 'nearest' \}\)/);
  });
  it('「予定」と時間は、途中で折らない', () => {
    expect(readFileSync('src/app/job/[id]/page.tsx', 'utf8')).toContain('<span className="whitespace-nowrap">予定 {p.estimatedMinutes}分</span>');
  });
  it('進行中・完了・遅延の並びは、一覧とダッシュボードで同じ', () => {
    for (const [file, labels] of [['page', /label="(進行中|完了|遅延)"/g], ['dashboard/page', /label="(進行中|完了|遅延)[^"]*（今日）"/g]] as const) {
      expect([...readFileSync(`src/app/${file}.tsx`, 'utf8').matchAll(labels)].map((m) => m[1])).toEqual(['進行中', '完了', '遅延']);
    }
    expect(having(/order-first/)).toEqual([]);
  });
  it('前の納期の案件が無い時は、その入口を案内しない', () => {
    expect(readFileSync('src/app/import/page.tsx', 'utf8')).toContain("{imported.older.length > 0 ? '前の納期の案件' : '下の、要らない方の案件'}を開いて");
  });
  it('CSV の例は、値の途中で折らない', () => {
    const example = /font-mono[^]*?<\/div>/.exec(importPage)![0];
    expect(example.match(/<span class="whitespace-nowrap">/g)).toHaveLength(30);
    expect(example).not.toContain('break-all');
  });
  it('取り込んだ後の「今回の案件」の見出しは、入口のすぐ上に置く', () => {
    expect(readFileSync('src/app/import/page.tsx', 'utf8')).toMatch(/今回の案件<\/p>\}\s*<JobLinks jobs=\{imported\.touched\}/);
  });
  it('開け閉めのボタンは、2度押しの2回目を見分けずに切り替えない', () => expect(having(/onClick=\{\(\) => set\w+\(!/)).toEqual([]));
  it('開いて焦点を移す部品は、開いたボタンの2度目の押しを止める', () => {
    expect(having(/(dialog|cancel)\.current\?\.focus\(\);(?!\s*ignoreNextPress\()/)).toEqual([]);
  });
  it('控えは store からだけ触る（保存を止めたブラウザで、画面ごと落ちないように）', () => expect(having(/sessionStorage|localStorage/)).toEqual([]));
  it('白い字の下の緑は、読める濃さにする', () => expect(having(/bg-green-600/)).toEqual([]));
});
