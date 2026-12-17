// Generic CSV / PDF export helpers shared by every module's export endpoint.
//
// A caller describes its data as a list of columns (header + accessor) plus the
// rows, and picks a format. Money/numbers are emitted as plain numeric strings
// (no currency symbol) so the output is clean for both spreadsheet import and
// PDF rendering with the built-in Helvetica font (which lacks the ₹ glyph).

import { Response } from 'express';
import { Prisma } from '@prisma/client';
import PDFDocument from 'pdfkit';

export interface ExportColumn<T> {
  header: string;
  get: (row: T) => string | number | null | undefined;
  align?: 'left' | 'right';
  /** Relative width weight (defaults to 1). */
  width?: number;
}

export interface PdfMeta {
  label: string;
  value: string;
}

export type ExportFormat = 'csv' | 'pdf';

export function parseFormat(value: unknown): ExportFormat {
  return String(value).toLowerCase() === 'pdf' ? 'pdf' : 'csv';
}

/** Plain numeric string with 2 decimals, e.g. "52307.00". */
export function fmtAmount(value: Prisma.Decimal | number | string | null | undefined): string {
  if (value === null || value === undefined) return '0.00';
  return new Prisma.Decimal(value).toFixed(2);
}

function cell<T>(col: ExportColumn<T>, row: T): string {
  const v = col.get(row);
  return v === null || v === undefined ? '' : String(v);
}

function csvEscape(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function safeFilename(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]+/g, '_');
}

export function sendCsv<T>(
  res: Response,
  filename: string,
  columns: ExportColumn<T>[],
  rows: T[]
): void {
  const lines: string[] = [];
  lines.push(columns.map((c) => csvEscape(c.header)).join(','));
  for (const row of rows) {
    lines.push(columns.map((c) => csvEscape(cell(c, row))).join(','));
  }
  // Prepend a UTF-8 BOM so Excel detects the encoding correctly.
  const body = '﻿' + lines.join('\r\n') + '\r\n';

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${safeFilename(filename)}.csv"`);
  res.send(body);
}

export interface PdfOptions<T> {
  filename: string;
  title: string;
  subtitle?: string;
  meta?: PdfMeta[];
  columns: ExportColumn<T>[];
  rows: T[];
  /** Optional bold totals row, aligned to columns (empty string skips a cell). */
  totals?: (string | number)[];
}

export function sendPdf<T>(res: Response, opts: PdfOptions<T>): void {
  const { filename, title, subtitle, meta, columns, rows, totals } = opts;

  const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 36 });

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${safeFilename(filename)}.pdf"`);
  doc.pipe(res);

  const left = doc.page.margins.left;
  const right = doc.page.width - doc.page.margins.right;
  const usableWidth = right - left;

  // ---- Header block ----
  doc.font('Helvetica-Bold').fontSize(16).fillColor('#0f172a').text(title, left, doc.y);
  if (subtitle) {
    doc.moveDown(0.2);
    doc.font('Helvetica').fontSize(10).fillColor('#475569').text(subtitle, left);
  }
  doc.moveDown(0.2);
  doc
    .font('Helvetica')
    .fontSize(8)
    .fillColor('#94a3b8')
    .text(`Generated ${new Date().toLocaleString('en-IN')}`, left);

  if (meta && meta.length > 0) {
    doc.moveDown(0.4);
    doc.font('Helvetica').fontSize(9).fillColor('#334155');
    const metaText = meta.map((m) => `${m.label}: ${m.value}`).join('     ');
    doc.text(metaText, left, doc.y, { width: usableWidth });
  }
  doc.moveDown(0.6);

  // ---- Column widths (scaled relative weights to fit the page) ----
  const weights = columns.map((c) => c.width ?? 1);
  const totalWeight = weights.reduce((a, b) => a + b, 0);
  const widths = weights.map((w) => (w / totalWeight) * usableWidth);

  const rowPadX = 4;
  const rowHeight = 18;
  const headerHeight = 20;
  const bottom = doc.page.height - doc.page.margins.bottom;

  const drawRow = (
    values: string[],
    y: number,
    opts2: { bold?: boolean; fill?: string; color?: string }
  ): void => {
    if (opts2.fill) {
      doc.rect(left, y, usableWidth, opts2.bold ? headerHeight : rowHeight).fill(opts2.fill);
    }
    doc
      .font(opts2.bold ? 'Helvetica-Bold' : 'Helvetica')
      .fontSize(8.5)
      .fillColor(opts2.color ?? '#1e293b');
    let x = left;
    columns.forEach((col, i) => {
      const w = widths[i];
      doc.text(values[i] ?? '', x + rowPadX, y + 5, {
        width: w - rowPadX * 2,
        align: col.align ?? 'left',
        lineBreak: false,
        ellipsis: true,
      });
      x += w;
    });
  };

  let y = doc.y;
  const drawHeader = (): void => {
    drawRow(
      columns.map((c) => c.header),
      y,
      { bold: true, fill: '#e2e8f0', color: '#0f172a' }
    );
    y += headerHeight;
  };

  drawHeader();

  rows.forEach((row, idx) => {
    if (y + rowHeight > bottom) {
      doc.addPage();
      y = doc.page.margins.top;
      drawHeader();
    }
    const values = columns.map((c) => cell(c, row));
    drawRow(values, y, idx % 2 === 1 ? { fill: '#f8fafc' } : {});
    // bottom border
    doc.moveTo(left, y + rowHeight).lineTo(right, y + rowHeight).strokeColor('#e2e8f0').lineWidth(0.5).stroke();
    y += rowHeight;
  });

  if (totals) {
    if (y + rowHeight > bottom) {
      doc.addPage();
      y = doc.page.margins.top;
    }
    drawRow(totals.map((t) => (t === '' ? '' : String(t))), y, {
      bold: true,
      fill: '#dbeafe',
      color: '#0f172a',
    });
    y += rowHeight;
  }

  if (rows.length === 0) {
    doc.moveDown(1);
    doc.font('Helvetica-Oblique').fontSize(10).fillColor('#94a3b8').text('No records for this filter.', left, y + 8);
  }

  doc.end();
}
