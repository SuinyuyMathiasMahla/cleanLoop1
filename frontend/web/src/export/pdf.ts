import { jsPDF } from 'jspdf';
import regularUrl from '@expo-google-fonts/figtree/400Regular/Figtree_400Regular.ttf?url';
import boldUrl from '@expo-google-fonts/figtree/700Bold/Figtree_700Bold.ttf?url';
import { COLORS, logoPng, statusFill } from './theme';
import {
  asText,
  type ExportColumn,
  type ExportDoc,
  type ExportValue,
  type ExportWords,
  isStatus,
} from './types';

// A4 on its side, in millimetres.
const PAGE = { w: 297, h: 210 };
const MARGIN = 14;
const INNER = PAGE.w - MARGIN * 2;
const FIRST_BAND = 44;
const NEXT_BAND = 18;
const BOTTOM = PAGE.h - 16;
const ROW = 12;
const GAP = 1.6;
const PAD = 3;

async function dataUrl(source: Blob): Promise<string> {
  return new Promise((done, fail) => {
    const reader = new FileReader();
    reader.onload = () => done(reader.result as string);
    reader.onerror = () => fail(reader.error);
    reader.readAsDataURL(source);
  });
}

async function addFont(pdf: jsPDF, url: string, style: 'normal' | 'bold') {
  const res = await fetch(url);
  if (!res.ok) throw new Error('The font did not load');
  const file = `Figtree-${style}.ttf`;
  pdf.addFileToVFS(file, (await dataUrl(await res.blob())).split(',')[1]);
  pdf.addFont(file, 'Figtree', style);
}

/** One printed column, with any small line under it. */
interface Printed {
  column: ExportColumn;
  at: number;
  under?: { column: ExportColumn; at: number };
  x: number;
  w: number;
}

export function printedColumns(columns: ExportColumn[], left: number, width: number): Printed[] {
  const out: Printed[] = [];
  columns.forEach((column, at) => {
    if (column.under && out.length) out[out.length - 1].under = { column, at };
    else out.push({ column, at, x: 0, w: 0 });
  });
  const total = out.reduce((n, c) => n + c.column.width, 0);
  let x = left;
  for (const c of out) {
    c.x = x;
    c.w = (c.column.width / total) * width;
    x += c.w;
  }
  return out;
}

export async function buildPdf(doc: ExportDoc, words: ExportWords): Promise<Blob> {
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4', compress: true });
  const [logo] = await Promise.all([
    logoPng().then(async (l) => ({ ...l, data: await dataUrl(l.blob) })),
    addFont(pdf, regularUrl, 'normal'),
    addFont(pdf, boldUrl, 'bold'),
  ]);
  pdf.setProperties({ title: `${doc.title}, ${doc.scope}`, creator: 'CleanLoop' });

  const font = (size: number, color: string, style: 'normal' | 'bold' = 'normal') =>
    pdf.setFont('Figtree', style).setFontSize(size).setTextColor(color);
  /** Cut to the width with an ellipsis, so nothing runs into the next column. */
  const fit = (text: string, width: number) => {
    if (pdf.getTextWidth(text) <= width) return text;
    let cut = text;
    while (cut && pdf.getTextWidth(`${cut}…`) > width) cut = cut.slice(0, -1);
    return `${cut.trimEnd()}…`;
  };
  const isNumber = (c: ExportColumn) => c.kind === 'number' || c.kind === 'percent';
  const columns = printedColumns(doc.columns, MARGIN, INNER);

  const drawLogo = (y: number, height: number) =>
    pdf.addImage(logo.data, 'PNG', MARGIN - 2, y, (logo.width / logo.height) * height, height);

  const headings = (y: number) => {
    font(8.5, COLORS.muted, 'bold');
    for (const c of columns) {
      const label = fit(c.column.label, c.w - PAD * 2);
      if (isNumber(c.column)) pdf.text(label, c.x + c.w - PAD, y, { align: 'right' });
      else pdf.text(label, c.x + PAD, y);
    }
    return y + 3;
  };

  const startPage = () => {
    pdf.setFillColor(COLORS.forest).rect(0, 0, PAGE.w, NEXT_BAND, 'F');
    drawLogo(4.5, 9);
    font(10, COLORS.white, 'bold');
    pdf.text(fit(`${doc.title}  ·  ${doc.scope}`, 170), PAGE.w - MARGIN, 10.6, { align: 'right' });
    return headings(NEXT_BAND + 9);
  };

  // First page: the band with the title, then the facts.
  pdf.setFillColor(COLORS.forest).rect(0, 0, PAGE.w, FIRST_BAND, 'F');
  drawLogo(6, 10);
  font(9, COLORS.sage);
  pdf.text(words.created, PAGE.w - MARGIN, 12.5, { align: 'right' });
  font(24, COLORS.white, 'bold');
  pdf.text(fit(doc.title, INNER), MARGIN, 29);
  font(11, COLORS.sage);
  pdf.text(fit(doc.scope, INNER), MARGIN, 37);

  const gap = 4;
  const factW = (INNER - gap * (doc.facts.length - 1)) / Math.max(1, doc.facts.length);
  let y = FIRST_BAND + 7;
  doc.facts.forEach((f, i) => {
    const x = MARGIN + i * (factW + gap);
    pdf.setFillColor(COLORS.surface).roundedRect(x, y, factW, 18, 4, 4, 'F');
    font(8.5, COLORS.muted, 'bold');
    pdf.text(fit(f.label, factW - PAD * 2), x + PAD, y + 6.2);
    font(15, COLORS.black, 'bold');
    pdf.text(fit(f.value, factW - PAD * 2), x + PAD, y + 13.8);
  });
  y = headings(y + (doc.facts.length ? 26 : 2));

  const pill = (value: ExportValue, x: number, middle: number, width: number) => {
    if (!isStatus(value)) return;
    const fill = statusFill(value.status);
    font(8.5, fill.text, 'bold');
    const label = fit(value.label, width - 7);
    pdf.setFillColor(fill.bg);
    if (fill.border) pdf.setDrawColor(fill.border).setLineWidth(0.4);
    pdf.roundedRect(
      x,
      middle - 3.2,
      pdf.getTextWidth(label) + 7,
      6.4,
      3.2,
      3.2,
      fill.border ? 'FD' : 'F',
    );
    pdf.text(label, x + 3.5, middle + 1.1);
  };

  for (const row of doc.rows) {
    if (y + ROW > BOTTOM) {
      pdf.addPage();
      y = startPage();
    }
    pdf.setFillColor(COLORS.surface).roundedRect(MARGIN, y, INNER, ROW, 3.5, 3.5, 'F');
    const middle = y + ROW / 2;
    columns.forEach((c, i) => {
      const value = row[c.at];
      const width = c.w - PAD * 2;
      if (isStatus(value)) return pill(value, c.x + PAD, middle, width);
      const empty = value === null || value === undefined || value === '';
      font(10, empty ? COLORS.muted : COLORS.black, i === 0 ? 'bold' : 'normal');
      const whole = asText(value, c.column, words.locale);
      // A long address takes a second line; only what is still left over is cut.
      if (!c.under && !isNumber(c.column) && pdf.getTextWidth(whole) > width) {
        const lines = pdf.setFontSize(9).splitTextToSize(whole, width) as string[];
        if (lines.length === 1) {
          pdf.text(lines[0], c.x + PAD, middle + 1.2);
          return;
        }
        pdf.text(lines[0], c.x + PAD, middle - 0.8);
        pdf.text(fit(lines.slice(1).join(' '), width), c.x + PAD, middle + 3.2);
        return;
      }
      const text = fit(whole, width);
      const under = c.under && row[c.under.at] ? c.under : undefined;
      const line = under ? middle - 0.6 : middle + 1.3;
      if (isNumber(c.column)) pdf.text(text, c.x + c.w - PAD, line, { align: 'right' });
      else pdf.text(text, c.x + PAD, line);
      if (under) {
        font(8, COLORS.muted);
        pdf.text(
          fit(asText(row[under.at], under.column, words.locale), width),
          c.x + PAD,
          middle + 3.4,
        );
      }
    });
    y += ROW + GAP;
  }

  const pages = pdf.getNumberOfPages();
  for (let p = 1; p <= pages; p += 1) {
    pdf.setPage(p);
    font(8, COLORS.muted);
    pdf.text(words.brand, MARGIN, PAGE.h - 7);
    pdf.text(words.page(p, pages), PAGE.w - MARGIN, PAGE.h - 7, { align: 'right' });
  }
  return pdf.output('blob');
}
