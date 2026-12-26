'use client';
import { Fragment, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { ignoreNextPress } from '@/lib/press';
import { addEntries, getState, SAVE_FAILED } from '@/lib/store';
import ImportPreview from '@/components/ImportPreview';
import Message from '@/components/Message';
import { dayFromToday, MACHINES, WORKERS } from '@/lib/sample-data';
import { decodeCsv, parseCsv } from '@/lib/csv';
import { checkColumns, checkRows, COLUMN_ORDER, failedText, isReady, planImport, rowJobKey, type ImportPlan, type ImportRow, type JobLink } from '@/lib/import-plan';
import { ChevronLeft, Upload, FileText, CheckCircle, AlertTriangle } from 'lucide-react';

const SAMPLE_CSV = `案件名,客先,数量,納期,工程名,順,機械,作業者,予定時間,予定日
テストブラケット,東西工業,120,${dayFromToday(14)},材料切断,1,旋盤A,田中,60,${dayFromToday(0)}
テストブラケット,東西工業,120,${dayFromToday(14)},旋盤加工,2,旋盤A,田中,180,${dayFromToday(1)}
テストブラケット,東西工業,120,${dayFromToday(14)},検品,3,研磨機E,伊藤,45,${dayFromToday(2)}
急ぎフランジ,中央機械,40,${dayFromToday(4)},材料切断,1,旋盤B,佐藤,40,${dayFromToday(0)}
急ぎフランジ,中央機械,40,${dayFromToday(4)},旋盤加工,2,旋盤B,佐藤,150,${dayFromToday(1)}`;

const MAX_LINKS = 10; // 完了の表示に並べる、案件と誤りの行の数
const names = (items: { name: string }[]) => items.map((x) => x.name).join('・');

export default function ImportPage() {
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [notice, setNotice] = useState('');
  const [columnNote, setColumnNote] = useState('');
  const [imported, setImported] = useState<
    (ImportPlan & { skipped: number; noted: number; again: number; otherJobs: number; failed: string; invalid: ImportRow[] }) | null
  >(null);

  // 押したボタンは下見と一緒に消えるので、完了の知らせへキーボードの位置を移す（読み上げもここから）
  const doneText = useRef<HTMLParagraphElement>(null);
  useEffect(() => doneText.current?.focus(), [imported]);

  const showText = (text: string | null) => {
    setImported(null);
    setRows([]);
    setNotice('');
    setColumnNote('');
    if (text === null) {
      setNotice('文字を読めませんでした。Excel やスプレッドシートで CSV として保存し直してください。');
      return;
    }
    const { lines, unclosedLine } = parseCsv(text);
    if (unclosedLine !== null) {
      setNotice(`${unclosedLine}行目の引用符（"）が閉じていません。直してから、もう一度選んでください。`);
      return;
    }
    const { stop, note } = checkColumns(lines);
    if (stop) {
      setNotice(stop);
      return;
    }
    setColumnNote(note);
    const checked = checkRows(lines, getState());
    if (checked.length === 0) {
      setNotice(
        lines.length === 0
          ? 'ファイルが空です。見出しの次の行から、1行に1工程ずつ入れてください。'
          : '見出しだけで、工程の行がありません。見出しの次の行から、1行に1工程ずつ入れてください。'
      );
    }
    setRows(checked);
  };

  const handleFile = async (file: File) => showText(decodeCsv(await file.arrayBuffer()));

  // 例の日付は開いた日に合わせるので、組み立てた時の日付と食い違わないよう、画面が出てから書く
  const mounted = useSyncExternalStore(() => () => {}, () => true, () => false);

  const validRows = rows.filter(isReady);
  const invalidRows = rows.filter((r) => r.errors.length > 0);
  const skippedRows = rows.filter((r) => r.skip !== null);
  const notedRows = rows.filter((r) => r.notes.length > 0);
  const otherJobs = new Set(rows.filter((r) => r.otherJob !== null).map(rowJobKey)).size;
  const againRows = rows.filter((r) => r.again !== null);
  const lateRows = validRows.filter((r) => r.scheduledDate > r.dueDate);
  const newClients = new Set(validRows.filter((r) => r.newClient).map((r) => r.clientName)).size;

  const counts = [
    `有効 ${validRows.length}`,
    newClients > 0 && `新しい客先 ${newClients}`,
    skippedRows.length > 0 && `飛ばす ${skippedRows.length}`,
    otherJobs > 0 && `納期違いの案件 ${otherJobs}`,
    againRows.length > 0 && `有効のうち同じ工程あり ${againRows.length}`,
    notedRows.length > 0 && `使わない値あり ${notedRows.length}`,
    lateRows.length > 0 && `納期より後 ${lateRows.length}`,
    `エラー ${invalidRows.length}`,
  ].filter((text) => text !== false);

  const handleImport = () => {
    if (validRows.length === 0) return;
    const plan = planImport(rows, getState(), Date.now());
    if (!addEntries(plan)) {
      setNotice(`1件も取り込んでいません。${SAVE_FAILED}それでも入らない時は、行を減らして試してください（この見本に保存できる量には限りがあります）。`);
      return;
    }
    ignoreNextPress();
    setNotice('');
    setImported({ ...plan, skipped: skippedRows.length, noted: notedRows.length, again: againRows.length, otherJobs, failed: failedText(rows), invalid: invalidRows });
    setRows([]);
    setColumnNote('');
  };

  return (
    <div className="mx-auto max-w-5xl w-full px-6 py-8">
      <Link
        href="/"
        className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700 mb-4 transition-colors"
      >
        <ChevronLeft className="w-4 h-4" />
        <span>一覧に戻る</span>
      </Link>

      <div className="mb-6">
        <h1 className="text-2xl font-semibold">CSVから一括取り込み</h1>
        <p className="text-sm text-slate-500 mt-1">
          既存Excel/スプレッドシートの計画をCSV出力してアップロード。案件と工程をまとめて登録します。
        </p>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm mb-4">
        <div className="flex items-center gap-2 mb-3 text-slate-700">
          <FileText className="w-4 h-4" />
          <p className="text-sm font-medium">CSVフォーマット</p>
        </div>
        <ul className="text-xs text-slate-600 mb-3 max-w-3xl list-disc pl-4 space-y-1 text-pretty">
          <li>見出しの次の行から、1行に1工程ずつ入れます。列は左から {COLUMN_ORDER} の順です（順が違うと取り込めません）。</li>
          <li>予定時間は分で入れます（3時間なら180）。見出しの単位が「時間」や「人日」の時は、取り込まずに止めます。</li>
          <li>同じ「案件名 + 客先 + 納期」の行は、1つの案件にまとめます。名前は字のまま比べます（全角と半角が違えば、別の名前です）。もう登録してある工程は、二重に入れずに飛ばします。</li>
          <li>登録してある工程の予定日は、ここでは変えられません（予定日を変えた行は、別の工程として足します）。同じ工程を別の機械でも動かす時は、登録済みの行を残したまま、行を足してください。</li>
        </ul>
        <div className="bg-slate-100 rounded-md p-3 text-xs font-mono text-slate-700 space-y-1 lg:space-y-0">
          {/* 日付が決まるまでは、同じ長さの字で場所だけ取る（後で下がずれない） */}
          {(mounted ? SAMPLE_CSV : SAMPLE_CSV.replace(/\d/g, '0')).split('\n').slice(0, 3).map((line, i) => (
            <p key={i} className={`pl-4 -indent-4 ${mounted ? '' : 'invisible'}`}>
              {/* 値の途中では折らず、カンマの後だけで折る */}
              {line.split(/(?<=,)/).map((value, at) => (
                <Fragment key={at}><span className="whitespace-nowrap">{value}</span><wbr /></Fragment>
              ))}
            </p>
          ))}
        </div>
        <p className="text-xs text-slate-500 mt-3 max-w-3xl text-pretty">
          機械（{names(MACHINES)}）と作業者（{names(WORKERS)}）は、登録されている名前だけ使えます。登録に無い客先は、新しく追加します。
        </p>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm mb-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
          <label className="relative has-focus-visible:ring-2 has-focus-visible:ring-blue-500 has-focus-visible:ring-offset-2 inline-flex items-center gap-2 px-4 py-2 rounded-md border border-transparent bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium cursor-pointer transition-colors shadow-sm">
            <Upload className="w-4 h-4" />
            <span>CSVファイルを選択</span>
            <input
              type="file"
              accept=".csv,text/csv"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleFile(f);
                e.target.value = '';
              }}
            />
          </label>
          <button
            onClick={() => showText(SAMPLE_CSV)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-md border border-slate-300 hover:border-slate-400 text-slate-700 text-sm transition-colors"
          >
            <FileText className="w-4 h-4" />
            <span>サンプルCSVを試す</span>
          </button>
        </div>
      </div>

      <p role="status" className="sr-only">
        {rows.length > 0 && `${rows.length}行を読みました。取り込めるのは ${validRows.length}件です。${counts.slice(1).join('、')}。${columnNote}`}
      </p>

      {notice && (
        <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 flex items-center gap-2 text-red-800 shadow-sm">
          <AlertTriangle className="w-5 h-5 shrink-0" />
          <p className="text-sm font-medium min-w-0 wrap-anywhere text-pretty"><Message text={notice} /></p>
        </div>
      )}

      {imported && (
        <div className="mb-4 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-green-800 shadow-sm">
          <div className="flex items-center gap-2">
            <CheckCircle className="w-5 h-5 shrink-0" />
            <p ref={doneText} tabIndex={-1} className="text-sm font-medium outline-none">
              取り込み完了：新規案件 {imported.jobs.length}件・工程 {imported.processes.length}件
              {imported.clients.length > 0 && <span>・新規客先 {imported.clients.length}件</span>}
              を追加しました
              {imported.skipped > 0 && <span>（登録済みか、前の行と同じ {imported.skipped}件は飛ばしました）</span>}
              {imported.noted > 0 && <span>。{imported.noted}行は、先に入っている値と違う所を使っていません</span>}
            </p>
            <Link
              href="/"
              className="ml-auto text-sm text-green-700 hover:text-green-900 underline shrink-0"
            >
              一覧で確認
            </Link>
          </div>
          {imported.otherJobs > 0 && (
            <p className="mt-2 flex items-start gap-2 text-sm font-medium text-orange-800">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <span className="min-w-0 text-pretty">
                納期だけ違う同じ名前の案件 {imported.otherJobs}件は、別の案件として足しました。納期を変えただけの時は、{imported.older.length > 0 ? '前の納期の案件' : '下の、要らない方の案件'}を開いて、工程を1件ずつ消してください（案件の名は、工程なしで残ります）。
              </span>
            </p>
          )}
          {imported.older.length > 0 && (
            <div className="mt-1 pl-7 text-sm">
              <p className="text-orange-800">前の納期の案件</p>
              <JobLinks jobs={imported.older} />
              <p className="mt-2 text-green-800">今回の案件</p>
            </div>
          )}
          {imported.again > 0 && (
            <p className="mt-2 flex items-start gap-2 text-sm font-medium text-orange-800">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <span className="min-w-0 text-pretty">
                予定日や機械などが違う同じ工程 {imported.again}件は、別の工程として足しました。要らない方は、下の案件を開いて工程を押すと、1件ずつ消せます。
              </span>
            </p>
          )}
          {imported.failed && (
            <div className="mt-2 flex items-start gap-2 text-sm text-orange-800">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <div className="min-w-0 wrap-anywhere text-pretty">
                <p className="font-medium">{imported.failed}</p>
                <ul className="mt-1 text-xs space-y-0.5">
                  {imported.invalid.slice(0, MAX_LINKS).map((r) => (
                    <li key={r.lineNum}>{r.lineNum}行目：{r.errors.join(' / ')}</li>
                  ))}
                  {imported.invalid.length > MAX_LINKS && <li>ほか {imported.invalid.length - MAX_LINKS}行</li>}
                </ul>
              </div>
            </div>
          )}
          <div className={`${imported.older.length > 0 ? '' : 'mt-2 '}pl-7 text-sm`}>
            <JobLinks jobs={imported.touched} />
          </div>
        </div>
      )}

      {rows.length > 0 && columnNote && (
        <div className="mb-4 rounded-xl border border-orange-200 bg-orange-50 px-4 py-3 flex items-center gap-2 text-orange-800 shadow-sm">
          <AlertTriangle className="w-5 h-5 shrink-0" />
          <p className="text-sm font-medium min-w-0 wrap-anywhere text-pretty"><Message text={columnNote} /></p>
        </div>
      )}

      {rows.length > 0 && (
        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <p className="text-sm font-medium text-slate-700">
              プレビュー（{rows.length}行 / {/* 区切りの点は前の語に付ける（折れた時に、行の頭へ来ないように） */}
              {counts.map((text, i) => (
                <span key={text} className="inline-block whitespace-pre">{text}{i < counts.length - 1 ? ' · ' : '）'}</span>
              ))}
            </p>
            <button
              onClick={handleImport}
              disabled={validRows.length === 0}
              className="px-4 py-2 text-sm font-medium bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white rounded-md transition-colors shadow-sm"
            >
              {validRows.length}件を取り込む
            </button>
          </div>
          <ImportPreview rows={rows} />
        </div>
      )}
    </div>
  );
}

// 案件を開く入口の並び。同じ名前の案件を取り違えないように、納期も出す
function JobLinks({ jobs }: { jobs: JobLink[] }) {
  return (
    <>
      <ul>
        {jobs.slice(0, MAX_LINKS).map((job) => (
          <li key={job.id}>
            <Link href={`/job/${job.id}`} className="inline-block py-1 text-green-700 hover:text-green-900 underline wrap-anywhere">
              {job.clientName} / {job.name}<span className="whitespace-nowrap">（納期 {job.dueDate}）を開く</span>
            </Link>
          </li>
        ))}
      </ul>
      {jobs.length > MAX_LINKS && (
        <p className="mt-1">
          ほか {jobs.length - MAX_LINKS}件は
          <Link href="/dashboard" className="text-green-700 hover:text-green-900 underline">
            ダッシュボード
          </Link>
          から開けます
        </p>
      )}
    </>
  );
}
