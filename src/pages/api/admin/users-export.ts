import type { APIRoute } from 'astro';
import { count, desc } from 'drizzle-orm';
import { strToU8, zipSync } from 'fflate';
import { db } from '../../../db/client';
import { infoDw, users } from '../../../db/schema';
import { isAdminEmail } from '../../../lib/admin';
import { logAdminAction } from '../../../lib/admin-audit';
import { getActiveUserEmail } from '../../../lib/user';

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function colName(index: number): string {
  let name = '';
  let n = index;
  while (n >= 0) {
    name = String.fromCharCode(65 + (n % 26)) + name;
    n = Math.floor(n / 26) - 1;
  }
  return name;
}

function textCell(ref: string, value: string, style = ''): string {
  return `<c r="${ref}"${style ? ` s="${style}"` : ''} t="inlineStr"><is><t xml:space="preserve">${escapeXml(value)}</t></is></c>`;
}

function numberCell(ref: string, value: number): string {
  return `<c r="${ref}"><v>${value}</v></c>`;
}

function buildXlsx(rows: { no: number; name: string; email: string; admin: string; status: string; jobCount: number }[]): Uint8Array {
  const sheetRows: string[] = [];
  const headers = ['No', 'Nama', 'Email', 'Admin', 'Status', 'Info DW'];
  sheetRows.push(
    `<row r="1">${headers.map((header, i) => textCell(`${colName(i)}1`, header, '1')).join('')}</row>`
  );

  rows.forEach((row, index) => {
    const r = index + 2;
    sheetRows.push(
      `<row r="${r}">${numberCell(`${colName(0)}${r}`, row.no)}${textCell(`${colName(1)}${r}`, row.name)}${textCell(`${colName(2)}${r}`, row.email)}${textCell(`${colName(3)}${r}`, row.admin)}${textCell(`${colName(4)}${r}`, row.status)}${numberCell(`${colName(5)}${r}`, row.jobCount)}</row>`
    );
  });

  const sheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <cols>
    <col min="1" max="1" width="6" customWidth="1"/>
    <col min="2" max="2" width="28" customWidth="1"/>
    <col min="3" max="3" width="36" customWidth="1"/>
    <col min="4" max="4" width="10" customWidth="1"/>
    <col min="5" max="5" width="12" customWidth="1"/>
    <col min="6" max="6" width="12" customWidth="1"/>
  </cols>
  <sheetData>
    ${sheetRows.join('\n    ')}
  </sheetData>
</worksheet>`;

  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`;

  const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const workbook = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="Users" sheetId="1" r:id="rId1"/>
  </sheets>
</workbook>`;

  const workbookRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="2">
    <font><sz val="11"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
  </fonts>
  <fills count="3">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF0284C7"/><bgColor indexed="64"/></patternFill></fill>
  </fills>
  <borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="2">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
  </cellXfs>
  <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

  return zipSync(
    {
      '[Content_Types].xml': strToU8(contentTypes),
      '_rels/.rels': strToU8(rootRels),
      'xl/workbook.xml': strToU8(workbook),
      'xl/_rels/workbook.xml.rels': strToU8(workbookRels),
      'xl/styles.xml': strToU8(styles),
      'xl/worksheets/sheet1.xml': strToU8(sheetXml),
    },
    { level: 6 }
  );
}

export const GET: APIRoute = async ({ cookies }) => {
  const token = cookies.get('dwbali_session')?.value;
  const email = await getActiveUserEmail(token);
  if (!email || !isAdminEmail(email)) {
    return new Response('Halaman tidak ditemukan', { status: 404 });
  }

  const rows = await db
    .select({
      name: users.name,
      email: users.email,
      status: users.status,
      createdAt: users.createdAt,
    })
    .from(users)
    .orderBy(desc(users.createdAt));

  const jobCountRows = await db
    .select({ ownerEmail: infoDw.ownerEmail, total: count() })
    .from(infoDw)
    .groupBy(infoDw.ownerEmail);
  const jobCountByEmail = new Map(
    jobCountRows.map((row) => [(row.ownerEmail ?? '').toLowerCase(), Number(row.total)])
  );

  const data = rows
    .map((row) => {
      const email = row.email || '';
      return {
        name: row.name || 'Tanpa nama',
        email,
        admin: isAdminEmail(email) ? 'True' : 'False',
        status: row.status === 'suspended' ? 'Suspended' : 'Active',
        jobCount: jobCountByEmail.get(email.toLowerCase()) ?? 0,
      };
    })
    .sort((a, b) => (b.admin === 'True' ? 1 : 0) - (a.admin === 'True' ? 1 : 0))
    .map((row, index) => ({ no: index + 1, ...row }));

  const bytes = buildXlsx(data);
  const body = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  const date = new Date().toISOString().slice(0, 10);
  await logAdminAction({ adminEmail: email, action: 'users.export', targetType: 'users', targetId: date, summary: `${data.length} akun diekspor` });

  return new Response(body, {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="users-dwbali-${date}.xlsx"`,
      'Cache-Control': 'no-store',
    },
  });
};
