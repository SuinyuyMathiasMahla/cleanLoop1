import { describe, expect, it } from 'vitest';
import { asLocal, cellFor, fitToWidth, rowHeight, sheetRows } from './excel';
import { printedColumns } from './pdf';
import { asText, type ExportColumn, type ExportDoc } from './types';

const words = {
  locale: 'en-GB',
  brand: 'CleanLoop',
  created: 'Created today',
  page: (p: number, of: number) => `Page ${p} of ${of}`,
};
const col = (kind?: ExportColumn['kind']): ExportColumn => ({ label: 'x', width: 10, kind });

describe('Excel cells', () => {
  it('keeps numbers, shares and dates as real values', () => {
    expect(cellFor(3, col('number'))).toMatchObject({ value: 3, type: Number });
    expect(cellFor(87, col('percent'))).toMatchObject({ value: 0.87, format: '0%' });
    const at = new Date(2026, 11, 30, 14, 5);
    const cell = cellFor(at, col('date')) as { value: Date };
    expect(cell.value.toISOString()).toBe('2026-12-30T14:05:00.000Z');
    expect(asLocal(at).getUTCHours()).toBe(14);
  });

  it('writes what citizens typed as text, never as a formula', () => {
    const cell = cellFor('=HYPERLINK("http://x")', col());
    expect(cell).toMatchObject({ value: '=HYPERLINK("http://x")', type: String });
    expect(cell).not.toHaveProperty('formula');
  });

  it('gives a missing value a dash and a status its badge colours', () => {
    expect(cellFor(null, col('percent'))).toMatchObject({ value: '–' });
    expect(cellFor({ status: 'assigned', label: 'Crew assigned' }, col('status'))).toMatchObject({
      value: 'Crew assigned',
      backgroundColor: '#A7B9A0',
    });
  });

  it('makes a row taller when a long address wraps', () => {
    expect(rowHeight(['Short', 4], [col(), col('number')])).toBe(26);
    expect(rowHeight(['a'.repeat(20), 4], [col(), col('number')])).toBe(56);
  });

  it('puts the headings right above the rows, with every row the same width', () => {
    const doc: ExportDoc = {
      file: 'f',
      title: 'Reports',
      scope: 'All',
      facts: [{ label: 'Reports', value: '1' }],
      columns: [col(), col('number')],
      rows: [['a', 1]],
    };
    const rows = sheetRows(doc, words);
    expect(rows).toHaveLength(7);
    expect(rows[5]).toHaveLength(2);
    expect(rows[6]).toHaveLength(2);
  });
});

it('sets the print width without repeating an attribute, which Excel refuses to open', () => {
  const sheet = fitToWidth.files!.transform!['xl/worksheets/sheet{id}.xml']!;
  const xml = sheet.transform!(
    '<worksheet xmlns="x"><sheetData/><pageSetup paperSize="9" orientation="landscape"/></worksheet>',
    {},
    { sheetIndex: 0, sheetId: '1' },
  );
  expect(xml).toBe(
    '<worksheet xmlns="x"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetData/>' +
      '<pageSetup fitToHeight="0" paperSize="9" orientation="landscape"/></worksheet>',
  );
});

describe('PDF', () => {
  it('folds an "under" column into the one before it and fills the width', () => {
    const columns = [
      { label: 'Name', width: 30 },
      { label: 'Email', width: 30, under: true },
      { label: 'Tasks', width: 10 },
    ];
    const printed = printedColumns(columns, 10, 80);
    expect(printed).toHaveLength(2);
    expect(printed[0].under?.at).toBe(1);
    expect(printed[1].x + printed[1].w).toBeCloseTo(90);
  });

  it('prints an empty value as a dash and a share with its sign', () => {
    expect(asText('', col(), 'en-GB')).toBe('–');
    expect(asText(0, col('percent'), 'en-GB')).toBe('0%');
    expect(asText(1200, col('number'), 'fr-CM')).not.toContain('\u202f');
  });
});
