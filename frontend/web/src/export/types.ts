// What the portal hands over to be saved. The PDF and the Excel sheet are both built from
// this one description, so they always hold the same rows and read the same way.

/** A status is written with the same fill as its badge in the portal. */
export interface StatusValue {
  status: string;
  label: string;
}

export type ExportValue = string | number | Date | StatusValue | null | undefined;

export interface ExportColumn {
  label: string;
  /** Share of the page width in the PDF, and the width in characters in Excel. */
  width: number;
  /** `percent` takes a whole number from 0 to 100. */
  kind?: 'text' | 'number' | 'percent' | 'date' | 'status';
  /** In the PDF this prints small under the column before it; Excel keeps its own column. */
  under?: boolean;
}

export interface ExportDoc {
  /** File name without its extension. */
  file: string;
  title: string;
  /** What the rows cover: a month, or the filters in use. */
  scope: string;
  facts: { label: string; value: string }[];
  columns: ExportColumn[];
  rows: ExportValue[][];
}

/** The words and formats around the rows, in the reader's language. */
export interface ExportWords {
  locale: string;
  brand: string;
  created: string;
  page: (page: number, of: number) => string;
}

export type ExportFormat = 'pdf' | 'xlsx';

export const isStatus = (v: ExportValue): v is StatusValue =>
  !!v && typeof v === 'object' && !(v instanceof Date);

/** A value as text, the way the PDF prints it. An empty value prints as a dash. */
export function asText(v: ExportValue, column: ExportColumn, locale: string): string {
  if (v === null || v === undefined || v === '') return '–';
  if (isStatus(v)) return v.label;
  if (v instanceof Date)
    return v.toLocaleString(locale, {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  if (typeof v === 'number')
    // The font has no narrow space, which French puts between thousands.
    return column.kind === 'percent'
      ? `${v}%`
      : v.toLocaleString(locale).replace(/\u202f/g, '\u00a0');
  return v;
}
