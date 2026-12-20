import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  csvToRecords,
  downloadCsv,
  escapeCsvCell,
  isSpreadsheetFile,
  parseCsv,
  recordsToCsv,
  toCsv,
} from '@/lib/csv';

describe('escapeCsvCell', () => {
  it('leaves plain text and numbers alone', () => {
    expect(escapeCsvCell('Cordless Drill')).toBe('Cordless Drill');
    expect(escapeCsvCell(249.5)).toBe('249.5');
    expect(escapeCsvCell(0)).toBe('0');
  });

  it('writes null and undefined as an empty cell', () => {
    expect(escapeCsvCell(null)).toBe('');
    expect(escapeCsvCell(undefined)).toBe('');
  });

  it('quotes cells holding a comma, quote, CR or LF', () => {
    expect(escapeCsvCell('Drill, 18V')).toBe('"Drill, 18V"');
    expect(escapeCsvCell('The "good" drill')).toBe('"The ""good"" drill"');
    expect(escapeCsvCell('one\ntwo')).toBe('"one\ntwo"');
    expect(escapeCsvCell('one\r\ntwo')).toBe('"one\r\ntwo"');
  });

  it.each(['=1+1', '+1+1', '-1+1', '@SUM(A1)', '\tdata', '\rdata', '=HYPERLINK("x")'])(
    'neutralises the formula %j with a leading apostrophe',
    (value) => {
      expect(escapeCsvCell(value).replace(/^"/, '')).toMatch(/^'/);
    }
  );

  it('quotes a guarded cell that also needs quoting', () => {
    expect(escapeCsvCell('=HYPERLINK("x")')).toBe('"\'=HYPERLINK(""x"")"');
  });

  it('keeps plain negative numbers numeric', () => {
    expect(escapeCsvCell(-12.5)).toBe('-12.5');
    expect(escapeCsvCell('-12.50')).toBe('-12.50');
    expect(escapeCsvCell('-3')).toBe('-3');
  });

  it('guards a minus that is not a plain number', () => {
    expect(escapeCsvCell('-A1')).toBe("'-A1");
    expect(escapeCsvCell('-')).toBe("'-");
  });
});

describe('toCsv and recordsToCsv', () => {
  it('joins rows with CRLF and no trailing newline', () => {
    expect(
      toCsv([
        ['a', 'b'],
        [1, 2],
      ])
    ).toBe('a,b\r\n1,2');
  });

  it('writes records in header order, with blanks for missing keys', () => {
    const csv = recordsToCsv(['Name', 'Brand', 'Quantity'], [{ Quantity: 2, Name: 'Saw' }]);
    expect(csv).toBe('Name,Brand,Quantity\r\nSaw,,2');
  });
});

describe('parseCsv', () => {
  it('splits plain rows and cells', () => {
    expect(parseCsv('a,b\r\n1,2')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
  });

  it('accepts LF and bare CR line endings', () => {
    expect(parseCsv('a\nb\rc')).toEqual([['a'], ['b'], ['c']]);
  });

  it('ignores a trailing line break', () => {
    expect(parseCsv('a,b\r\n')).toEqual([['a', 'b']]);
    expect(parseCsv('a,b\n')).toEqual([['a', 'b']]);
  });

  it('keeps an empty last cell', () => {
    expect(parseCsv('a,')).toEqual([['a', '']]);
  });

  it('reads quoted cells with commas, doubled quotes and newlines', () => {
    expect(parseCsv('"Drill, 18V","The ""good"" one","line\r\nbreak"')).toEqual([
      ['Drill, 18V', 'The "good" one', 'line\r\nbreak'],
    ]);
  });

  it('strips a leading byte order mark', () => {
    expect(parseCsv('﻿Name\r\nCafé')).toEqual([['Name'], ['Café']]);
  });

  it('returns nothing for empty input', () => {
    expect(parseCsv('')).toEqual([]);
  });
});

describe('csvToRecords', () => {
  it('keys each row by the trimmed header', () => {
    expect(csvToRecords(' Name ,Brand\r\nDrill,Milwaukee')).toEqual([
      { Name: 'Drill', Brand: 'Milwaukee' },
    ]);
  });

  it('leaves out empty cells and blank rows', () => {
    expect(csvToRecords('Name,Brand\r\nDrill,\r\n\r\n,\r\nSaw,Makita\r\n')).toEqual([
      { Name: 'Drill' },
      { Name: 'Saw', Brand: 'Makita' },
    ]);
  });

  it('ignores cells past the last header', () => {
    expect(csvToRecords('Name\r\nDrill,extra')).toEqual([{ Name: 'Drill' }]);
  });

  it('returns nothing without a header row', () => {
    expect(csvToRecords('')).toEqual([]);
  });
});

describe('round trip', () => {
  it('reads back exactly what it wrote, including formulas and accents', () => {
    const headers = ['Name', 'Notes', 'Price'];
    const records = [
      { Name: 'Drill, 18V', Notes: 'Said "like new"\nsecond line', Price: '249.00' },
      { Name: '=HYPERLINK("http://evil")', Notes: '@everyone', Price: '-12.50' },
      { Name: 'Café crème', Notes: '+44 20 7946 0000', Price: '0' },
    ];

    expect(csvToRecords('﻿' + recordsToCsv(headers, records))).toEqual(records);
  });
});

describe('isSpreadsheetFile', () => {
  it('spots workbooks the importer cannot read', () => {
    expect(isSpreadsheetFile('items.xlsx')).toBe(true);
    expect(isSpreadsheetFile('ITEMS.XLS')).toBe(true);
    expect(isSpreadsheetFile('items.ods')).toBe(true);
    expect(isSpreadsheetFile('items.csv')).toBe(false);
  });
});

describe('downloadCsv', () => {
  const originalCreate = URL.createObjectURL;
  const originalRevoke = URL.revokeObjectURL;

  afterEach(() => {
    URL.createObjectURL = originalCreate;
    URL.revokeObjectURL = originalRevoke;
    vi.restoreAllMocks();
  });

  it('saves the file with a UTF-8 byte order mark', async () => {
    let saved: Blob | undefined;
    URL.createObjectURL = vi.fn((blob: Blob) => {
      saved = blob;
      return 'blob:csv';
    });
    URL.revokeObjectURL = vi.fn();
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    downloadCsv('items.csv', 'Name\r\nCafé');

    expect(click).toHaveBeenCalled();
    expect(saved?.type).toBe('text/csv;charset=utf-8');
    const blob = saved;
    if (!blob) throw new Error('nothing was saved');
    // jsdom's Blob has no arrayBuffer(), so read it the way the browser used to.
    const buffer = await new Promise<ArrayBuffer>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as ArrayBuffer);
      reader.readAsArrayBuffer(blob);
    });
    const bytes = new Uint8Array(buffer);
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:csv');
  });
});
