// Generator invoice PDF sederhana tanpa dependensi eksternal (PDF 1.4, font Helvetica).

export interface InvoicePdfData {
  invoiceNo: string;
  orderId: string;
  productTitle: string;
  amountText: string;
  paidAtText: string;
  downloadExpiresAtText: string;
  customerName: string;
  customerEmail: string;
  contactEmail: string;
}

const PAGE_W = 595.28;
const PAGE_H = 841.89;

type FontName = 'F1' | 'F2';
type RGB = [number, number, number];

const COLORS = {
  primary: [0.008, 0.518, 0.78] as RGB,
  text: [0.067, 0.094, 0.153] as RGB,
  muted: [0.42, 0.447, 0.502] as RGB,
  white: [1, 1, 1] as RGB,
  border: [0.859, 0.918, 0.996] as RGB,
  soft: [0.941, 0.965, 1] as RGB,
  green: [0.086, 0.639, 0.29] as RGB,
};

function toLatin1(text: string): string {
  const map: Record<string, string> = {
    '—': '-',
    '–': '-',
    '’': "'",
    '‘': "'",
    '“': '"',
    '”': '"',
    '•': '-',
    '…': '...',
    '×': 'x',
  };
  let out = '';
  for (const ch of text) {
    if (map[ch]) {
      out += map[ch];
      continue;
    }
    const code = ch.codePointAt(0) ?? 63;
    out += code <= 255 ? ch : '?';
  }
  return out;
}

function escapePdf(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function estimateWidth(text: string, size: number, bold: boolean): number {
  return text.length * size * (bold ? 0.56 : 0.51);
}

class PdfCanvas {
  ops: string[] = [];

  rect(x: number, top: number, w: number, h: number, color: RGB): void {
    const y = PAGE_H - top - h;
    this.ops.push(`${color[0]} ${color[1]} ${color[2]} rg ${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`);
  }

  line(x1: number, top1: number, x2: number, top2: number, color: RGB = COLORS.border, width = 1): void {
    const y1 = PAGE_H - top1;
    const y2 = PAGE_H - top2;
    this.ops.push(
      `${width} w ${color[0]} ${color[1]} ${color[2]} RG ${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S`,
    );
  }

  text(
    x: number,
    top: number,
    raw: string,
    opts: { font?: FontName; size?: number; color?: RGB; align?: 'left' | 'right' } = {},
  ): void {
    const font: FontName = opts.font ?? 'F1';
    const size = opts.size ?? 11;
    const color = opts.color ?? COLORS.text;
    const safe = toLatin1(raw);
    let px = x;
    if (opts.align === 'right') px = x - estimateWidth(safe, size, font === 'F2');
    const y = PAGE_H - top;
    this.ops.push(
      `${color[0]} ${color[1]} ${color[2]} rg BT /${font} ${size} Tf 1 0 0 1 ${px.toFixed(2)} ${y.toFixed(2)} Tm (${escapePdf(safe)}) Tj ET`,
    );
  }

  toString(): string {
    return this.ops.join('\n');
  }
}

function wrapText(text: string, maxChars: number): string[] {
  const words = toLatin1(text).split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    if (!current) {
      current = word;
    } else if ((current + ' ' + word).length <= maxChars) {
      current += ' ' + word;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  if (lines.length > 2) {
    lines.length = 2;
    lines[1] = lines[1].slice(0, Math.max(0, maxChars - 3)) + '...';
  }
  return lines.length ? lines : ['-'];
}

export function buildInvoicePdf(data: InvoicePdfData): Buffer {
  const c = new PdfCanvas();
  const left = 48;
  const right = PAGE_W - 48;
  const contentW = right - left;

  // Header
  c.rect(0, 0, PAGE_W, 126, COLORS.primary);
  c.text(left, 62, 'dwbali.com', { font: 'F2', size: 26, color: COLORS.white });
  c.text(left, 86, 'Invoice Pembayaran Produk Digital', { size: 11, color: COLORS.white });
  c.text(right, 60, 'INVOICE', { font: 'F2', size: 22, color: COLORS.white, align: 'right' });
  c.text(right, 86, 'Status: LUNAS', { font: 'F2', size: 11, color: COLORS.white, align: 'right' });

  // Info invoice & pembayaran
  c.text(left, 168, 'No. Invoice', { size: 9, color: COLORS.muted });
  c.text(left, 186, data.invoiceNo, { font: 'F2', size: 11 });
  c.text(left, 214, 'No. Pesanan', { size: 9, color: COLORS.muted });
  c.text(left, 232, data.orderId, { font: 'F2', size: 11 });

  c.text(right, 168, 'Tanggal Pembayaran', { size: 9, color: COLORS.muted, align: 'right' });
  c.text(right, 186, data.paidAtText, { font: 'F2', size: 11, align: 'right' });
  c.text(right, 214, 'Metode Pembayaran', { size: 9, color: COLORS.muted, align: 'right' });
  c.text(right, 232, 'QRIS (Midtrans)', { font: 'F2', size: 11, align: 'right' });

  // Ditagihkan kepada
  c.text(left, 280, 'DITAGIHKAN KEPADA', { font: 'F2', size: 9, color: COLORS.primary });
  c.text(left, 300, data.customerName || '-', { font: 'F2', size: 12 });
  c.text(left, 318, data.customerEmail || '-', { size: 11, color: COLORS.muted });

  // Tabel item
  const tableTop = 352;
  c.rect(left, tableTop, contentW, 30, COLORS.soft);
  c.text(left + 12, tableTop + 20, 'Deskripsi Produk', { font: 'F2', size: 10 });
  c.text(right - 12, tableTop + 20, 'Harga', { font: 'F2', size: 10, align: 'right' });

  const titleLines = wrapText(data.productTitle, 58);
  let rowTop = tableTop + 56;
  for (const line of titleLines) {
    c.text(left + 12, rowTop, line, { font: 'F2', size: 11 });
    rowTop += 16;
  }
  c.text(left + 12, rowTop, `Produk digital - ${data.orderId}`, { size: 9, color: COLORS.muted });
  c.text(right - 12, tableTop + 56, data.amountText, { font: 'F2', size: 11, align: 'right' });

  const dividerTop = Math.max(rowTop + 18, tableTop + 92);
  c.line(left, dividerTop, right, dividerTop);

  // Total
  c.text(right - 12, dividerTop + 34, 'Total Bayar', { font: 'F2', size: 11, align: 'right' });
  c.text(right - 12, dividerTop + 58, data.amountText, { font: 'F2', size: 17, color: COLORS.primary, align: 'right' });

  // Kotak catatan
  const noteTop = dividerTop + 92;
  c.rect(left, noteTop, contentW, 104, COLORS.soft);
  c.rect(left, noteTop, 4, 104, COLORS.primary);
  c.text(left + 18, noteTop + 24, 'Catatan', { font: 'F2', size: 10, color: COLORS.primary });
  c.text(left + 18, noteTop + 44, '- Pembayaran hanya melalui QRIS Midtrans.', { size: 10, color: COLORS.text });
  c.text(left + 18, noteTop + 62, '- Link unduh produk berlaku 1 hari (24 jam) sejak pembayaran.', {
    size: 10,
    color: COLORS.text,
  });
  c.text(left + 18, noteTop + 80, `- Masa unduh berakhir: ${data.downloadExpiresAtText}`, {
    size: 10,
    color: COLORS.text,
  });

  // Footer
  c.line(left, 752, right, 752);
  c.text(left, 778, 'Terima kasih telah berbelanja di dwbali.com', { font: 'F2', size: 10 });
  c.text(left, 796, `Bantuan: ${data.contactEmail}  |  https://dwbali.com`, { size: 9, color: COLORS.muted });
  c.text(left, 816, 'Invoice ini dibuat otomatis oleh sistem dwbali.com.', { size: 8, color: COLORS.muted });

  const stream = c.toString();
  const streamBytes = Buffer.byteLength(stream, 'latin1');

  const objects: string[] = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
    `<< /Length ${streamBytes} >>\nstream\n${stream}\nendstream`,
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [];
  objects.forEach((body, index) => {
    offsets.push(Buffer.byteLength(pdf, 'latin1'));
    pdf += `${index + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefPos = Buffer.byteLength(pdf, 'latin1');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.forEach((offset) => {
    pdf += `${String(offset).padStart(10, '0')} 00000 n \n`;
  });
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;

  return Buffer.from(pdf, 'latin1');
}
