import { AlertTriangle, CheckCircle } from 'lucide-react';
import { isReady, type ImportRow } from '@/lib/import-plan';
import { isCountText } from '@/lib/validate';

const SKIP_LABEL = { registered: '登録済み', same: '前の行と同じ' };

// CSV の下見。取り込む値は全部、切らずに出す（打ち間違いに、取り込む前に気づけるように）。
// 1024px より狭い画面は表が入らないので、1行を1つの札にする
export default function ImportPreview({ rows }: { rows: ImportRow[] }) {
  return (
    <>
      <ul className="lg:hidden divide-y divide-slate-100 border-t border-slate-100">
        {rows.map((r) => (
          <li key={r.lineNum} className={`py-3 ${r.errors.length > 0 ? 'bg-red-50/40 -mx-2 px-2' : ''}`}>
            <div className="flex items-start justify-between gap-3">
              <p className="text-sm font-medium text-slate-800 min-w-0 wrap-anywhere">
                <span className="text-slate-500 font-normal mr-2">{r.lineNum}行目</span>
                {r.jobName}
              </p>
              {r.skip && <span className="text-xs text-slate-600 shrink-0">{SKIP_LABEL[r.skip]}</span>}
              {isReady(r) && (
                <span className="inline-flex items-center gap-1 text-xs text-green-700 shrink-0">
                  <CheckCircle className="w-3.5 h-3.5" />
                  <span>OK</span>
                </span>
              )}
            </div>
            <p className="mt-0.5 text-sm text-slate-700 wrap-anywhere">
              {r.clientName}
              {r.newClient && <NewClient />}
              {r.dueDate && <span className="ml-2 inline-block max-w-full">納期 {r.dueDate}</span>}
            </p>
            <p className="mt-1 text-sm text-slate-700 wrap-anywhere">
              {[withOrder(r), r.machineName, r.workerName].filter(Boolean).join('・')}
            </p>
            <p className="mt-0.5 text-xs text-slate-600 tabular-nums wrap-anywhere">
              {[r.quantity && `数量 ${withUnit(r.quantity, '個')}`, r.estimated && `予定 ${withUnit(r.estimated, '分')}`].filter(Boolean).join('・')}
              {r.scheduledDate && (r.quantity || r.estimated) && '・'}
              {r.scheduledDate && <span className="inline-block max-w-full">予定日 {r.scheduledDate}</span>}
            </p>
            {r.errors.length > 0 && (
              <p className="mt-1 flex items-start gap-1 text-xs text-red-700">
                <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                <span className="min-w-0 wrap-anywhere">{r.errors.join(' / ')}</span>
              </p>
            )}
            <Notes row={r} />
          </li>
        ))}
      </ul>
      <div className="hidden lg:block overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-slate-50 text-slate-600 whitespace-nowrap">
            <tr>
              <th className="px-2 py-1.5 text-left">行</th>
              <th className="px-2 py-1.5 text-left">案件・客先</th>
              <th className="px-2 py-1.5 text-left">数量</th>
              <th className="px-2 py-1.5 text-left">納期</th>
              <th className="px-2 py-1.5 text-left">工程</th>
              <th className="px-2 py-1.5 text-left">機械</th>
              <th className="px-2 py-1.5 text-left">作業者</th>
              <th className="px-2 py-1.5 text-left">分</th>
              <th className="px-2 py-1.5 text-left">予定日</th>
              <th className="px-2 py-1.5 text-left">検証</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((r) => (
              <tr key={r.lineNum} className={r.errors.length > 0 ? 'bg-red-50/40' : ''}>
                <td className="px-2 py-1.5 text-slate-500">{r.lineNum}</td>
                <td className="px-2 py-1.5 wrap-anywhere min-w-[8rem]">
                  <span className="block">{r.jobName}</span>
                  <span className="text-slate-600">{r.clientName}</span>
                  {r.newClient && <NewClient />}
                </td>
                <td className="px-2 py-1.5 tabular-nums wrap-anywhere min-w-[4.5rem]">{r.quantity}</td>
                <td className="px-2 py-1.5 tabular-nums wrap-anywhere min-w-[6.25rem]">{r.dueDate}</td>
                <td className="px-2 py-1.5 wrap-anywhere min-w-[5.5rem]">{withOrder(r)}</td>
                <td className="px-2 py-1.5 wrap-anywhere min-w-[5rem]">{r.machineName}</td>
                <td className="px-2 py-1.5 wrap-anywhere min-w-[3.5rem]">{r.workerName}</td>
                <td className="px-2 py-1.5 tabular-nums wrap-anywhere min-w-[3.25rem]">{r.estimated}</td>
                <td className="px-2 py-1.5 tabular-nums wrap-anywhere min-w-[6.25rem]">{r.scheduledDate}</td>
                <td className="px-2 py-1.5 min-w-[13rem]">
                  {r.skip ? (
                    <span className="text-slate-600">{SKIP_LABEL[r.skip]}</span>
                  ) : r.errors.length === 0 ? (
                    <span className="inline-flex items-center gap-1 text-green-700">
                      <CheckCircle className="w-3.5 h-3.5" />
                      <span>OK</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-start gap-1 text-red-700">
                      <AlertTriangle className="w-3.5 h-3.5 mt-px shrink-0" />
                      <span className="min-w-0 wrap-anywhere">{r.errors.join(' / ')}</span>
                    </span>
                  )}
                  <Notes row={r} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

// 読めない字には単位を付けない（「三十分」に付けると「三十分分」になる）
const withUnit = (text: string, unit: string) => (isCountText(text) ? `${text}${unit}` : text);
const withOrder = (r: ImportRow) => [r.order && `${r.order}.`, r.processName].filter(Boolean).join(' ');

function NewClient() {
  return (
    <>
      {' '}
      <span className="inline-block rounded bg-blue-50 px-1.5 text-xs text-blue-800 whitespace-nowrap">新しい客先</span>
    </>
  );
}

// 使わない値、別に足す同じ名前の案件と同じ工程、納期より後の予定日の知らせ。行そのものは、入れる・飛ばすのまま
function Notes({ row }: { row: ImportRow }) {
  const notes = [...row.notes, row.otherJob, row.again].filter((note) => note !== null);
  if (isReady(row) && row.scheduledDate > row.dueDate) notes.push('予定日が納期より後です');
  if (notes.length === 0) return null;
  return (
    <p className="mt-1 flex items-start gap-1 text-xs text-orange-700">
      <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
      <span className="min-w-0 wrap-anywhere">{notes.join(' / ')}</span>
    </p>
  );
}
