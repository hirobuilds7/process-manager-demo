import { describe, expect, it } from 'vitest';
import { decodeCsv, parseCsv } from './csv';
import { EXCEL_SJIS } from './excel-sjis.fixture';

const utf8 = (text: string) => new TextEncoder().encode(text);
const cells = (text: string) => parseCsv(text).lines.map((l) => l.cells);

describe('文字コード', () => {
  it('UTF-8 を読む', () => {
    expect(decodeCsv(utf8('案件名,客先'))).toBe('案件名,客先');
  });
  it('BOM 付きの UTF-8 は、BOM を外して読む', () => {
    expect(decodeCsv(utf8('\uFEFF案件名,客先'))).toBe('案件名,客先');
  });
  it('Excel が書いた Shift_JIS を読む', () => {
    const text = decodeCsv(EXCEL_SJIS)!;
    expect(cells(text)[0].slice(0, 2)).toEqual(['案件名', '客先']);
    expect(cells(text)[1].slice(0, 4)).toEqual(['試験ブラケット, 小', '東西工業', '120', '2027/1/7']);
  });
  it('どちらでもないファイル（Excel の本体など）は null', () => {
    expect(decodeCsv(Uint8Array.of(0x50, 0x4b, 0x03, 0x04, 0xff, 0xfe, 0x80, 0xa0, 0xfd))).toBeNull();
  });
});

describe('行と列', () => {
  it('引用符の中のカンマ・"" ・改行を、1つの値として読む', () => {
    expect(cells('"A,B","6"" 管","上\r\n下",x')).toEqual([['A,B', '6" 管', '上 下', 'x']]);
  });
  it('値の途中の引用符は、ただの字', () => {
    expect(cells('6" 管,x')).toEqual([['6" 管', 'x']]);
  });
  it('空の行とカンマだけの行は飛ばし、行番号はファイルのまま', () => {
    expect(parseCsv('a,b\r\n\r\n,,\r\nc,d\r\n').lines).toEqual([
      { line: 1, cells: ['a', 'b'] },
      { line: 4, cells: ['c', 'd'] },
    ]);
  });
  it('値の中に改行が在っても、次の行番号がずれない', () => {
    expect(parseCsv('"a\nb",1\nc,2').lines.map((l) => l.line)).toEqual([1, 3]);
  });
  it('閉じていない引用符の行を知らせる', () => {
    expect(parseCsv('a,b\n"c,d\ne,f').unclosedLine).toBe(2);
    expect(parseCsv('a,b\n"c",d').unclosedLine).toBeNull();
  });
  it('空のファイルは0行', () => {
    expect(parseCsv('').lines).toEqual([]);
  });
});
