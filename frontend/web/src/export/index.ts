import { fmtDateTime, type Dict } from '../i18n';
import type { ExportDoc, ExportFormat, ExportWords } from './types';

export type { ExportColumn, ExportDoc, ExportFormat, ExportValue } from './types';

/**
 * Build the file and save it. The PDF and Excel writers load only when someone exports, so
 * they cost nothing on a normal visit.
 */
export async function exportDoc(tr: Dict, doc: ExportDoc, format: ExportFormat): Promise<void> {
  const words: ExportWords = {
    locale: tr.locale,
    brand: tr.export.brand,
    created: tr.export.created(fmtDateTime(tr, new Date())),
    page: tr.export.page,
  };
  const blob =
    format === 'pdf'
      ? await (await import('./pdf')).buildPdf(doc, words)
      : await (await import('./excel')).buildExcel(doc, words);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${doc.file}.${format}`;
  a.click();
  // The browser reads the file after the click, so let it start first.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
