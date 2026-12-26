export type CsvLine = { line: number; cells: string[] };

// UTF-8（BOM 付きも）で読めない時は、日本語 Excel の「CSV（コンマ区切り）」＝Shift_JIS で読み直す。
// どちらでもないファイルは null
export function decodeCsv(bytes: ArrayBuffer | Uint8Array): string | null {
  for (const encoding of ['utf-8', 'shift_jis']) {
    try {
      return new TextDecoder(encoding, { fatal: true }).decode(bytes);
    } catch {
      // 次の文字コードで読み直す
    }
  }
  return null;
}

// 引用符で囲んだ値（中のカンマ・改行・"" も）を読む。空の行と、カンマだけの行は飛ばす。
// line はファイルの上から数えた行。unclosedLine は、引用符が閉じていない行（無ければ null）
export function parseCsv(text: string): { lines: CsvLine[]; unclosedLine: number | null } {
  const lines: CsvLine[] = [];
  let cells: string[] = [];
  let cell = '';
  let quoted = false;
  let line = 1;
  let rowLine = 1;
  let quoteLine = 1;

  const endCell = () => {
    cells.push(cell.replace(/\s*[\r\n]+\s*/g, ' ').trim());
    cell = '';
  };
  const endRow = () => {
    endCell();
    if (cells.some((c) => c !== '')) lines.push({ line: rowLine, cells });
    cells = [];
  };

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const newline = ch === '\n' || (ch === '\r' && text[i + 1] !== '\n');
    if (newline) line++;
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (text[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = false;
    } else if (ch === '"' && cell.trim() === '') {
      quoted = true;
      quoteLine = line;
      cell = '';
    } else if (ch === ',') {
      endCell();
    } else if (newline) {
      endRow();
      rowLine = line;
    } else {
      cell += ch;
    }
  }
  if (quoted) return { lines, unclosedLine: quoteLine };
  endRow();
  return { lines, unclosedLine: null };
}
