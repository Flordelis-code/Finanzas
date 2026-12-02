import { formatMoney } from '@/domain/money';
import { dmy, type CellValue, type Col, type ReportDoc, type Table } from '@/domain/reportModel';
import type { Currency } from '@/domain/types';

/**
 * Exportadores del resumen. Las librerías se cargan recién al exportar (no pesan en el arranque).
 */

function moneyText(v: number, cur: Currency): string {
  return formatMoney(v, cur);
}

function cellText(v: CellValue, col: Col, rowCur: Currency): string {
  if (v === null || v === '') return '';
  switch (col.kind) {
    case 'money':
      return moneyText(v as number, rowCur);
    case 'pct':
      return `${v}%`;
    case 'date':
      return dmy(String(v));
    default:
      return String(v);
  }
}

const rowCurrency = (t: Table, row: CellValue[]): Currency =>
  (t.currencyCol !== undefined ? (row[t.currencyCol] as Currency) : t.currency) ?? 'ARS';

// ---------------- Excel (.xlsx) ----------------

export async function docToXlsx(doc: ReportDoc): Promise<Blob> {
  const { default: writeExcelFile } = await import('write-excel-file/universal');
  type Cell = Record<string, unknown> | null;
  const HEADER_BG = '#E5E7EB';
  const TITLE_BG = '#D1FAE5';

  const sheets = doc.sections.map((sec, si) => {
    const nCols = Math.max(...sec.tables.map((t) => t.columns.length), 2);
    const widths: number[] = Array.from({ length: nCols }, (_, i) => Math.max(10, ...sec.tables.map((t) => t.columns[i]?.width ?? 0)));
    const data: Cell[][] = [];
    const span = (value: string, style: Record<string, unknown>): Cell[] => [{ value, type: String, columnSpan: nCols, ...style }, ...Array(nCols - 1).fill(null)];

    if (si === 0) {
      data.push(span(doc.title, { fontWeight: 'bold', fontSize: 14 }));
      data.push(span(doc.subtitle, { textColor: '#4B5563' }));
      for (const n of doc.notes) data.push(span(n, { textColor: '#6B7280', fontStyle: 'italic', wrap: true }));
      data.push([]);
    }
    data.push(span(sec.title, { fontWeight: 'bold', fontSize: 13 }));
    if (sec.subtitle) data.push(span(sec.subtitle, { textColor: '#4B5563' }));
    data.push([]);

    for (const t of sec.tables) {
      data.push(span(t.title, { fontWeight: 'bold', backgroundColor: TITLE_BG }));
      if (t.note) data.push(span(t.note, { textColor: '#6B7280', fontStyle: 'italic' }));
      data.push(
        t.columns.map((c) => ({
          value: c.label,
          type: String,
          fontWeight: 'bold',
          backgroundColor: HEADER_BG,
          align: c.kind === 'text' || c.kind === 'date' ? 'left' : 'right',
        })),
      );
      const toCells = (row: CellValue[], bold = false): Cell[] =>
        t.columns.map((c, i) => {
          const v = row[i];
          const base = bold ? { fontWeight: 'bold' } : {};
          if (v === null || v === undefined || v === '') return { value: null, ...base };
          if (c.kind === 'money') {
            const cur = rowCurrency(t, row);
            return { value: (v as number) / 100, type: Number, format: cur === 'USD' ? '"US$" #,##0.00' : '"$" #,##0.00', ...base };
          }
          if (c.kind === 'pct') return { value: (v as number) / 100, type: Number, format: '0%', ...base };
          if (c.kind === 'int') return { value: v as number, type: Number, ...base };
          if (c.kind === 'date') return { value: new Date(`${v}T12:00:00Z`), type: Date, format: 'dd/mm/yyyy', ...base };
          return { value: String(v), type: String, ...base };
        });
      for (const r of t.rows) data.push(toCells(r));
      if (t.total) data.push(toCells(t.total, true));
      data.push([]);
    }
    return {
      data,
      sheet: uniqueName(sec.name, si),
      columns: widths.map((w) => ({ width: w })),
    };
  });
  return writeExcelFile(sheets as never, { fontFamily: 'Calibri', fontSize: 11 } as never).toBlob();
}

function uniqueName(name: string, i: number): string {
  const clean = name.replace(/[\\/?*[\]:]/g, ' ').slice(0, 28) || `Hoja ${i + 1}`;
  return i === 0 ? clean : `${clean}`;
}

// ---------------- PDF ----------------

export async function docToPdf(doc: ReportDoc): Promise<Blob> {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
  const W = pdf.internal.pageSize.getWidth();
  const M = 14;
  let y = M;

  const ensure = (h: number) => {
    if (y + h > pdf.internal.pageSize.getHeight() - 16) {
      pdf.addPage();
      y = M;
    }
  };

  // Portada / encabezado
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(16);
  pdf.setTextColor(17, 24, 39);
  pdf.text(doc.title, M, y + 4);
  y += 10;
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9.5);
  pdf.setTextColor(75, 85, 99);
  pdf.text(doc.subtitle, M, y);
  y += 5;
  pdf.setFontSize(8.5);
  pdf.setTextColor(107, 114, 128);
  for (const n of doc.notes) {
    const lines = pdf.splitTextToSize(n, W - 2 * M) as string[];
    pdf.text(lines, M, y);
    y += lines.length * 4;
  }
  y += 3;

  doc.sections.forEach((sec, si) => {
    if (si > 0) {
      pdf.addPage();
      y = M;
    }
    pdf.setDrawColor(16, 185, 129);
    pdf.setLineWidth(0.8);
    pdf.line(M, y, W - M, y);
    y += 6;
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(13);
    pdf.setTextColor(17, 24, 39);
    pdf.text(sec.title, M, y);
    y += 5;
    if (sec.subtitle) {
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(9);
      pdf.setTextColor(75, 85, 99);
      pdf.text(sec.subtitle, M, y);
      y += 5;
    }
    y += 2;

    for (const t of sec.tables) {
      ensure(22);
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(10);
      pdf.setTextColor(17, 24, 39);
      pdf.text(t.title, M, y);
      y += 4;
      if (t.note) {
        pdf.setFont('helvetica', 'italic');
        pdf.setFontSize(8);
        pdf.setTextColor(107, 114, 128);
        const lines = pdf.splitTextToSize(t.note, W - 2 * M) as string[];
        pdf.text(lines, M, y);
        y += lines.length * 3.6;
      }
      const totalW = t.columns.reduce((a, c) => a + c.width, 0);
      const fmtRow = (r: CellValue[]) => t.columns.map((c, i) => cellText(r[i] ?? null, c, rowCurrency(t, r)));
      autoTable(pdf, {
        startY: y + 1,
        margin: { left: M, right: M },
        head: [t.columns.map((c) => c.label)],
        body: t.rows.map(fmtRow),
        ...(t.total ? { foot: [fmtRow(t.total)] } : {}),
        showFoot: 'lastPage',
        theme: 'grid',
        styles: { font: 'helvetica', fontSize: 8, cellPadding: 1.5, overflow: 'linebreak', lineColor: [229, 231, 235], lineWidth: 0.2, textColor: [31, 41, 55] },
        headStyles: { fillColor: [31, 41, 55], textColor: 255, fontStyle: 'bold' },
        footStyles: { fillColor: [243, 244, 246], textColor: [17, 24, 39], fontStyle: 'bold' },
        alternateRowStyles: { fillColor: [249, 250, 251] },
        columnStyles: Object.fromEntries(
          t.columns.map((c, i) => [
            i,
            {
              halign: c.kind === 'text' || c.kind === 'date' ? 'left' : 'right',
              cellWidth: ((W - 2 * M) * c.width) / totalW,
            },
          ]),
        ),
        didParseCell: (d) => {
          const col = t.columns[d.column.index];
          // Encabezados y totales alineados como su columna.
          if (col && col.kind !== 'text' && col.kind !== 'date') d.cell.styles.halign = 'right';
          // Montos negativos en rojo.
          if (d.section !== 'head' && col?.kind === 'money' && typeof d.cell.raw === 'string' && d.cell.raw.startsWith('-')) {
            d.cell.styles.textColor = [185, 28, 28];
          }
        },
      });
      y = (pdf as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 7;
    }
  });

  // Pie de página
  const pages = pdf.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    pdf.setPage(p);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(7.5);
    pdf.setTextColor(156, 163, 175);
    const h = pdf.internal.pageSize.getHeight();
    pdf.text(doc.title, M, h - 8);
    pdf.text(`Página ${p} de ${pages}`, W - M, h - 8, { align: 'right' });
  }
  return pdf.output('blob');
}
