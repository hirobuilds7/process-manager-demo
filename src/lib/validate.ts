// 画面の入力と CSV の両方で使う、日付と数の確かめ

// 年の打ちまちがい（0002 や 20226）を拾う範囲
const YEARS = { from: 2000, to: 2099 };

// カレンダーに在る日だけ通す（2026-02-31 や 2026-99-99 は通さない）
export function isRealDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const year = Number(value.slice(0, 4));
  if (year < YEARS.from || year > YEARS.to) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

// 画面の日付の欄の誤り。無ければ空
export function dateError(name: string, value: string): string {
  if (isRealDate(value)) return '';
  return value === '' ? `${name}の日付を入れてください` : `${name}は${YEARS.from}年〜${YEARS.to}年の日付で入れてください`;
}

// 日本語の Excel は日付を 2027/1/7 の形で書き出すので、2027-01-07 にそろえる。無い日は null
export function toIsoDate(text: string): string | null {
  const m = /^(\d{4})([-/])(\d{1,2})\2(\d{1,2})$/.exec(text);
  if (!m) return null;
  const iso = `${m[1]}-${m[3].padStart(2, '0')}-${m[4].padStart(2, '0')}`;
  return isRealDate(iso) ? iso : null;
}

// 個数・分・順は 1 以上の整数だけ
export function isCount(value: number): boolean {
  return Number.isSafeInteger(value) && value >= 1;
}

// CSV の字。0x10・1e3・Infinity も Number() は数にするので、数字だけの並びに限る
export function isCountText(text: string): boolean {
  return /^\d+$/.test(text) && isCount(Number(text));
}

// 桁の打ちまちがいを拾う上限
export const MAX_QUANTITY = 9_999_999;
export const MAX_MINUTES = 9_999;
export const MAX_ORDER = 999;
export const upTo = (max: number, unit: string) => `${max.toLocaleString('ja-JP')}${unit}まで`;

// 画面の数の欄の誤り。無ければ空
export function countError(text: string, max: number, unit: string): string {
  if (/^\d+$/.test(text) && Number(text) > max) return `${upTo(max, unit)}の数で入れてください`;
  return isCountText(text) ? '' : '1以上の整数で入れてください';
}

// CSV の数は、全角（１００）と3桁ごとの桁区切り（1,200）も受けて、数字だけの並びに直す。
// 区切りの位置がおかしい物（1,20）は、打ちまちがいか分からないので null
export function toCountText(text: string): string | null {
  const half = text.replace(/[０-９，]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
  const digits = /^[1-9]\d{0,2}(,\d{3})+$/.test(half) ? half.replaceAll(',', '') : half;
  return isCountText(digits) ? String(Number(digits)) : null; // 頭の0は外す（下見に、入る値と同じ字を出す）
}
