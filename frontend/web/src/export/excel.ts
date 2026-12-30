import writeExcelFile, {
  type Cell,
  type CellObject,
  type Feature,
  type FileContent,
  type Row,
} from 'write-excel-file/browser';
import { printedPageHeaderFooter } from 'write-excel-file/features';
import { COLORS, logoPng, statusFill } from './theme';
import {
  type ExportColumn,
  type ExportDoc,
  type ExportValue,
  type ExportWords,
  isStatus,
} from './types';

/** Rows above the table: logo, title, scope, facts and a gap. They stay while scrolling. */
const HEAD_ROWS = 5;
const DATE_FORMAT = 'd mmm yyyy, hh:mm';

const base: Partial<CellObject> = { alignVertical: 'center', indent: 1 };
const rowLine: Partial<CellObject> = {
  bottomBorderStyle: 'medium',
  bottomBorderColor: COLORS.white,
};

/**
 * Excel keeps the hours it is given and knows no time zones, so a moment is moved to read
 * as local time.
 */
export const asLocal = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000);

function band(text: string, columns: number, style: Partial<CellObject>): Row {
  const cell = {
    value: text,
    type: String,
    columnSpan: columns,
    backgroundColor: COLORS.forest,
    textColor: COLORS.white,
    ...base,
    ...style,
  } as Cell;
  return [cell, ...Array<Cell>(columns - 1).fill(null)];
}

const isRight = (c: ExportColumn) => c.kind === 'number' || c.kind === 'percent';

/** Numbers, dates and shares stay real values, so they sort, filter and add up in Excel. */
export function cellFor(value: ExportValue, column: ExportColumn): Cell {
  const look = { ...base, ...rowLine, backgroundColor: COLORS.surface };
  if (value === null || value === undefined || value === '')
    return {
      value: '–',
      type: String,
      textColor: COLORS.muted,
      align: isRight(column) ? 'right' : 'left',
      ...look,
    } as Cell;
  if (isStatus(value)) {
    const fill = statusFill(value.status);
    return {
      value: value.label,
      type: String,
      ...look,
      align: 'center',
      indent: undefined,
      fontWeight: 'bold',
      backgroundColor: fill.bg,
      textColor: fill.text,
    } as Cell;
  }
  if (value instanceof Date)
    return {
      value: asLocal(value),
      type: Date,
      format: DATE_FORMAT,
      align: 'left',
      ...look,
    } as Cell;
  if (typeof value === 'number')
    return {
      value: column.kind === 'percent' ? value / 100 : value,
      type: Number,
      format: column.kind === 'percent' ? '0%' : '#,##0',
      align: 'right',
      ...look,
    } as Cell;
  return { value, type: String, wrap: true, ...look } as Cell;
}

/** Excel does not grow a row for wrapped text on opening, so its height is worked out here. */
export function rowHeight(row: ExportValue[], columns: ExportColumn[]): number {
  const lines = columns.map((c, i) => {
    const v = row[i];
    return typeof v === 'string' ? Math.ceil(v.length / Math.max(1, c.width - 3)) : 1;
  });
  return 26 + 15 * (Math.max(1, ...lines) - 1);
}

export function sheetRows(doc: ExportDoc, words: ExportWords): Row[] {
  const n = doc.columns.length;
  return [
    band('', n, { height: 48 }),
    band(doc.title, n, { height: 34, fontSize: 22, fontWeight: 'bold' }),
    band(`${doc.scope}  ·  ${words.created}`, n, { height: 22, textColor: COLORS.sage }),
    band(doc.facts.map((f) => `${f.label}: ${f.value}`).join('     '), n, {
      height: 30,
      fontWeight: 'bold',
    }),
    [{ value: '', type: String, height: 10 } as Cell],
    doc.columns.map(
      (c) =>
        ({
          value: c.label,
          type: String,
          fontWeight: 'bold',
          backgroundColor: COLORS.sage,
          textColor: COLORS.black,
          height: 28,
          align: c.kind === 'status' ? 'center' : isRight(c) ? 'right' : 'left',
          ...base,
          ...rowLine,
        }) as Cell,
    ),
    ...doc.rows.map((row) => {
      const height = rowHeight(row, doc.columns);
      return doc.columns.map((c, i) => ({ ...(cellFor(row[i], c) as CellObject), height }) as Cell);
    }),
  ];
}

/** Prints the sheet one page wide and repeats the headings on every page. */
export const fitToWidth: Feature<FileContent | string> = {
  files: {
    transform: {
      'xl/workbook.xml': {
        transform: (xml, [sheet]) => {
          const name = (sheet.sheet ?? '')
            .replace(/'/g, "''")
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');
          const row = HEAD_ROWS + 1;
          const titles = `<definedName name="_xlnm.Print_Titles" localSheetId="0">'${name}'!$${row}:$${row}</definedName>`;
          return xml.replace('</definedNames>', () => `${titles}</definedNames>`);
        },
      },
      'xl/worksheets/sheet{id}.xml': {
        transform: (xml) =>
          xml
            .replace(/<sheetPr>.*?<\/sheetPr>|<sheetPr\s*\/>/, '')
            .replace(/(<worksheet[^>]*>)/, '$1<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>')
            .replace(/<pageSetup /, '<pageSetup fitToHeight="0" '),
      },
    },
  },
};

export async function buildExcel(doc: ExportDoc, words: ExportWords): Promise<Blob> {
  const logo = await logoPng();
  const last = HEAD_ROWS + 1 + doc.rows.length;
  return writeExcelFile(
    sheetRows(doc, words),
    {
      // Excel allows 31 characters and none of these in a sheet's name.
      sheet: doc.title.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31),
      columns: doc.columns.map((c) => ({ width: c.width })),
      orientation: 'landscape',
      showGridLines: false,
      stickyRowsCount: HEAD_ROWS + 1,
      autoFilter: {
        from: { row: HEAD_ROWS + 1, column: 1 },
        to: { row: last, column: doc.columns.length },
      },
      printedPageFooter: { left: words.brand.replace(/&/g, '&&'), right: '&P / &N' },
      images: [
        {
          content: logo.blob,
          contentType: 'image/png',
          width: logo.width,
          height: logo.height,
          dpi: 96,
          anchor: { row: 1, column: 1 },
          offsetX: 6,
          offsetY: 14,
          title: 'CleanLoop',
          description: 'CleanLoop',
        },
      ],
    },
    {
      fontFamily: 'Calibri',
      fontSize: 11,
      features: [printedPageHeaderFooter, fitToWidth],
    },
  ).toBlob();
}
