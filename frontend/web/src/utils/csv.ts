const BOM = String.fromCharCode(0xfeff);
const cell = (v: string | number | null | undefined) => `"${String(v ?? '').replace(/"/g, '""')}"`;

/** Build a CSV (quoted, UTF-8 with a BOM so Excel keeps French accents) and download it. */
export function downloadCsv(
  filename: string,
  headings: readonly string[],
  rows: (string | number | null | undefined)[][],
) {
  const csv = [headings, ...rows].map((line) => line.map(cell).join(',')).join('\n');
  const url = URL.createObjectURL(new Blob([BOM + csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
