/**
 * RFC 4180 CSV writing and parsing for import and export.
 *
 * Files are written with a UTF-8 byte order mark, because without one Excel
 * reads a CSV as the system code page and turns "Café" into "CafÃ©".
 */

export type CsvCell = string | number | null | undefined;

const BOM = '﻿';

// A cell starting with one of these is run as a formula by Excel, Sheets and
// LibreOffice. That is how an item named =HYPERLINK(...) becomes an attack on
// whoever opens the export (OWASP "CSV injection").
const FORMULA_START = /^[=+\-@\t\r]/;

// Plain negative numbers stay numeric, so a spreadsheet can still add them up.
// "-12.50" cannot execute anything; "-1+2" or "-A1" does not match and is guarded.
const PLAIN_NUMBER = /^-?\d+(\.\d+)?$/;

// What the guard adds: an apostrophe in front of a formula-starting character.
const GUARDED = /^'[=+\-@\t\r]/;

/** Escape one cell: neutralise formulas, then quote if it holds , " CR or LF. */
export function escapeCsvCell(value: CsvCell): string {
  let text = value === null || value === undefined ? '' : String(value);
  if (FORMULA_START.test(text) && !PLAIN_NUMBER.test(text)) {
    text = `'${text}`;
  }
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Rows to CSV text, CRLF line endings as RFC 4180 asks. No BOM; see downloadCsv. */
export function toCsv(rows: readonly (readonly CsvCell[])[]): string {
  return rows.map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
}

/** Records to CSV, one column per header, in header order. */
export function recordsToCsv(
  headers: readonly string[],
  records: readonly Readonly<Record<string, CsvCell>>[]
): string {
  return toCsv([headers, ...records.map((record) => headers.map((h) => record[h]))]);
}

/**
 * Parse CSV text into rows of cells. Accepts a leading BOM, quoted fields with
 * embedded commas, quotes and newlines, and CRLF, LF or bare CR line endings.
 * A trailing newline does not produce an empty last row.
 */
export function parseCsv(input: string): string[][] {
  const text = input.startsWith(BOM) ? input.slice(1) : input;
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;
  let i = 0;

  const endCell = () => {
    row.push(cell);
    cell = '';
  };
  const endRow = () => {
    endCell();
    rows.push(row);
    row = [];
  };

  while (i < text.length) {
    const ch = text.charAt(i);
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i += 2;
        continue;
      }
      if (ch === '"') inQuotes = false;
      else cell += ch;
      i++;
      continue;
    }
    if (ch === '"') inQuotes = true;
    else if (ch === ',') endCell();
    else if (ch === '\r' || ch === '\n') {
      endRow();
      if (ch === '\r' && text[i + 1] === '\n') i++;
    } else cell += ch;
    i++;
  }
  // The last row, unless the text ended on a line break.
  if (cell !== '' || row.length > 0) endRow();
  return rows;
}

/**
 * Parse CSV with a header row into one record per data row, keyed by the
 * trimmed header. Empty cells and blank rows are left out, so a missing value
 * reads as undefined, as it did from the old spreadsheet reader. The apostrophe
 * escapeCsvCell adds is removed again, so an export imports back unchanged.
 */
export function csvToRecords(input: string): Record<string, string>[] {
  const [headerRow, ...dataRows] = parseCsv(input);
  if (!headerRow) return [];
  const headers = headerRow.map((h) => h.trim());

  return dataRows
    .map((cells) => {
      const record: Record<string, string> = {};
      cells.forEach((value, index) => {
        const header = headers[index];
        if (!header || value === '') return;
        record[header] = GUARDED.test(value) ? value.slice(1) : value;
      });
      return record;
    })
    .filter((record) => Object.keys(record).length > 0);
}

/** True for Excel workbooks, which the importer cannot read. */
export function isSpreadsheetFile(fileName: string): boolean {
  return /\.(xlsx|xlsm|xls|ods|numbers)$/i.test(fileName);
}

/** Save CSV text as a file, with the BOM Excel needs to read UTF-8. */
export function downloadCsv(fileName: string, csv: string): void {
  const blob = new Blob([BOM + csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}
