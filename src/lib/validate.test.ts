import { describe, expect, it } from 'vitest';
import { countError, dateError, isCount, isCountText, isRealDate, toCountText, toIsoDate } from './validate';

describe('日付', () => {
  it.each(['2026-12-24', '2028-02-29'])('在る日は通す: %s', (d) => expect(isRealDate(d)).toBe(true));
  it.each(['', '2026-02-31', '2026-02-29', '2026-99-99', '2026-13-45', '2026-1-5', 'あした'])('無い日は通さない: %s', (d) =>
    expect(isRealDate(d)).toBe(false)
  );
  it('Excel の 2027/1/7 の形をそろえる', () => {
    expect(toIsoDate('2027/1/7')).toBe('2027-01-07');
    expect(toIsoDate('2027-01-07')).toBe('2027-01-07');
  });
  it.each(['', '2026/2/31', '2026-99-99', '2026/1-5', '1/7'])('そろえられない物は null: %s', (d) => expect(toIsoDate(d)).toBeNull());
});

describe('数', () => {
  it('画面の日付の欄は、空と、あり得ない年を分けて知らせる', () => {
    expect(['2000-01-01', '2099-12-31'].map((s) => dateError('納期', s))).toEqual(['', '']);
    expect(dateError('納期', '')).toBe('納期の日付を入れてください');
    expect(['0002-01-04', '1999-12-31', '2100-01-01'].map((s) => dateError('納期', s))).toEqual(Array(3).fill('納期は2000年〜2099年の日付で入れてください'));
    expect(toIsoDate('0202/1/7')).toBeNull();
  });
  it('画面の数の欄は、上限までを通し、越えた時は上限を出す', () => {
    expect(['1', '9999'].map((s) => countError(s, 9999, '分'))).toEqual(['', '']);
    expect(['10000', '9007199254740993'].map((s) => countError(s, 9999, '分'))).toEqual(Array(2).fill('9,999分までの数で入れてください'));
    expect(['', '0', '1.5', '-1'].map((s) => countError(s, 9999, '分'))).toEqual(Array(4).fill('1以上の整数で入れてください'));
  });
  it.each([1, 120])('1以上の整数は通す: %s', (n) => expect(isCount(n)).toBe(true));
  it.each([0, -1, 1.5, NaN, Infinity, 1e21])('ほかは通さない: %s', (n) => expect(isCount(n)).toBe(false));
  it.each(['1', '120'])('CSV の整数は通す: %s', (s) => expect(isCountText(s)).toBe(true));
  it.each(['', '0', '-1', '1.5', '0x10', '1e3', 'Infinity', '99999999999999999999'])('CSV のほかの字は通さない: %s', (s) =>
    expect(isCountText(s)).toBe(false)
  );
  it.each([['1200', '1200'], ['1,200', '1200'], ['12,345,678', '12345678'], ['１００', '100'], ['１，２００', '1200'], ['007', '7']])(
    'CSV の全角と桁区切りは、数字だけに直す: %s → %s', (s, n) => expect(toCountText(s)).toBe(n)
  );
  it.each(['1,20', '1.200', '12,34', '1,2000', '1234,567', '0,120', ',200', '1,200,', '1,,200', '１.５', '1 200', '-1,200', '', '０'])(
    '区切りの位置がおかしい数は、違う数にせず通さない: %s', (s) => expect(toCountText(s)).toBeNull()
  );
});
