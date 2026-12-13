import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { validateUserPath } from './automation.js';

export type DocumentFormat = 'pdf' | 'docx' | 'xlsx' | 'pptx';

export type DocumentSection = {
  heading?: string;
  body?: string;
  bullets?: string[];
  rows?: string[][];
};

export type GenerateDocumentInput = {
  format: DocumentFormat;
  outputPath: string;
  title: string;
  subtitle?: string;
  sections: DocumentSection[];
};

export type GenerateDocumentResult = {
  path: string;
  format: DocumentFormat;
  bytes: number;
  verified: boolean;
};

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function escapePdfText(value: string): string {
  return value
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

// CRC32 table for ZIP archive creation (OOXML: DOCX, XLSX, PPTX)
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
  }
  return (c ^ 0xFFFFFFFF) >>> 0;
}

function createZipBuffer(entries: Array<{ name: string; content: string | Buffer }>): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name.replace(/\\/g, '/'), 'utf8');
    const rawBuf = typeof entry.content === 'string' ? Buffer.from(entry.content, 'utf8') : entry.content;
    const compressed = zlib.deflateRawSync(rawBuf);
    const crc = crc32(rawBuf);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034B50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0, 6);
    localHeader.writeUInt16LE(8, 8); // deflate
    localHeader.writeUInt16LE(0, 10);
    localHeader.writeUInt16LE(0, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(compressed.length, 18);
    localHeader.writeUInt32LE(rawBuf.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localParts.push(localHeader, nameBuf, compressed);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014B50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0, 8);
    centralHeader.writeUInt16LE(8, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(compressed.length, 20);
    centralHeader.writeUInt32LE(rawBuf.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + compressed.length;
  }

  const centralDir = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054B50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDir, eocd]);
}

function wrapText(text: string, maxChars = 84): string[] {
  const out: string[] = [];
  for (const para of text.split(/\r?\n/)) {
    const words = para.split(/\s+/).filter(Boolean);
    if (!words.length) {
      out.push('');
      continue;
    }
    let line = '';
    for (const w of words) {
      if ((line + ' ' + w).trim().length > maxChars && line) {
        out.push(line);
        line = w;
      } else {
        line = line ? `${line} ${w}` : w;
      }
    }
    if (line) out.push(line);
  }
  return out;
}

function buildPdfBuffer(input: GenerateDocumentInput): Buffer {
  const lines: Array<{ text: string; size: number }> = [
    { text: input.title, size: 18 },
    ...(input.subtitle ? [{ text: input.subtitle, size: 12 }] : []),
    { text: '', size: 10 }
  ];
  for (const sec of input.sections) {
    if (sec.heading) {
      lines.push({ text: sec.heading, size: 14 });
    }
    if (sec.body) {
      for (const l of wrapText(sec.body, 82)) lines.push({ text: l, size: 11 });
    }
    for (const b of sec.bullets ?? []) {
      for (const l of wrapText(`- ${b}`, 80)) lines.push({ text: l, size: 11 });
    }
    for (const row of sec.rows ?? []) {
      lines.push({ text: row.join(' | '), size: 10 });
    }
    lines.push({ text: '', size: 10 });
  }

  // Paginate lines (max ~42 lines per page)
  const pages: Array<Array<{ text: string; size: number }>> = [];
  for (let i = 0; i < lines.length; i += 42) {
    pages.push(lines.slice(i, i + 42));
  }
  if (!pages.length) pages.push([{ text: input.title, size: 18 }]);

  const objects: string[] = [];
  const pageObjNums: number[] = [];
  // 1: Catalog, 2: Pages, 3: Font
  objects.push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  objects.push(''); // placeholder for 2
  objects.push('3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n');

  let nextId = 4;
  for (const pageLines of pages) {
    const contentId = nextId++;
    const pageId = nextId++;
    pageObjNums.push(pageId);

    const streamOps = ['BT', '/F1 11 Tf', '54 744 Td'];
    let currentY = 744;
    for (const item of pageLines) {
      const lead = item.size + 6;
      if (item.text) {
        streamOps.push(`/F1 ${item.size} Tf`);
        streamOps.push(`(${escapePdfText(item.text)}) Tj`);
      }
      currentY -= lead;
      streamOps.push(`0 -${lead} Td`);
      if (currentY < 54) break;
    }
    streamOps.push('ET');
    const streamStr = streamOps.join('\n');
    objects.push(`${contentId} 0 obj\n<< /Length ${Buffer.byteLength(streamStr, 'utf8')} >>\nstream\n${streamStr}\nendstream\nendobj\n`);
    objects.push(`${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${contentId} 0 R >>\nendobj\n`);
  }

  objects[1] = `2 0 obj\n<< /Type /Pages /Kids [${pageObjNums.map(n => `${n} 0 R`).join(' ')}] /Count ${pageObjNums.length} >>\nendobj\n`;

  const chunks: string[] = ['%PDF-1.4\n'];
  const offsets: number[] = [0];
  let bytePos = Buffer.byteLength(chunks[0], 'utf8');
  for (const obj of objects) {
    offsets.push(bytePos);
    chunks.push(obj);
    bytePos += Buffer.byteLength(obj, 'utf8');
  }
  const xrefPos = bytePos;
  chunks.push(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`);
  for (let i = 1; i <= objects.length; i++) {
    chunks.push(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  chunks.push(`trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`);
  return Buffer.from(chunks.join(''), 'utf8');
}

function buildDocxBuffer(input: GenerateDocumentInput): Buffer {
  const paras: string[] = [
    `<w:p><w:pPr><w:pStyle w:val="Title"/></w:pPr><w:r><w:t>${escapeXml(input.title)}</w:t></w:r></w:p>`
  ];
  if (input.subtitle) {
    paras.push(`<w:p><w:r><w:t>${escapeXml(input.subtitle)}</w:t></w:r></w:p>`);
  }
  for (const sec of input.sections) {
    if (sec.heading) {
      paras.push(`<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>${escapeXml(sec.heading)}</w:t></w:r></w:p>`);
    }
    if (sec.body) {
      for (const line of sec.body.split(/\r?\n/)) {
        paras.push(`<w:p><w:r><w:t xml:space="preserve">${escapeXml(line)}</w:t></w:r></w:p>`);
      }
    }
    for (const b of sec.bullets ?? []) {
      paras.push(`<w:p><w:r><w:t xml:space="preserve">• ${escapeXml(b)}</w:t></w:r></w:p>`);
    }
    for (const row of sec.rows ?? []) {
      paras.push(`<w:p><w:r><w:t xml:space="preserve">${escapeXml(row.join(' | '))}</w:t></w:r></w:p>`);
    }
  }

  return createZipBuffer([
    {
      name: '[Content_Types].xml',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`
    },
    {
      name: '_rels/.rels',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`
    },
    {
      name: 'word/document.xml',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>${paras.join('')}<w:sectPr/></w:body>
</w:document>`
    }
  ]);
}

function colLetter(index: number): string {
  let n = index + 1;
  let res = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    res = String.fromCharCode(65 + rem) + res;
    n = Math.floor((n - 1) / 26);
  }
  return res;
}

function buildXlsxBuffer(input: GenerateDocumentInput): Buffer {
  const sheetRows: string[][] = [[input.title]];
  if (input.subtitle) sheetRows.push([input.subtitle]);
  for (const sec of input.sections) {
    if (sec.heading) sheetRows.push([sec.heading]);
    if (sec.body) sheetRows.push([sec.body]);
    for (const b of sec.bullets ?? []) sheetRows.push([b]);
    for (const r of sec.rows ?? []) sheetRows.push(r);
  }

  const xmlRows = sheetRows.map((row, rIdx) => {
    const cells = row.map((cellVal, cIdx) => {
      const ref = `${colLetter(cIdx)}${rIdx + 1}`;
      const num = Number(cellVal);
      if (cellVal.trim() !== '' && Number.isFinite(num) && /^-?\d+(\.\d+)?$/.test(cellVal.trim())) {
        return `<c r="${ref}"><v>${cellVal.trim()}</v></c>`;
      }
      return `<c r="${ref}" t="inlineStr"><is><t>${escapeXml(cellVal)}</t></is></c>`;
    }).join('');
    return `<row r="${rIdx + 1}">${cells}</row>`;
  }).join('');

  return createZipBuffer([
    {
      name: '[Content_Types].xml',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
</Types>`
    },
    {
      name: '_rels/.rels',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`
    },
    {
      name: 'xl/workbook.xml',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/></sheets>
</workbook>`
    },
    {
      name: 'xl/_rels/workbook.xml.rels',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
</Relationships>`
    },
    {
      name: 'xl/worksheets/sheet1.xml',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${xmlRows}</sheetData></worksheet>`
    }
  ]);
}

function buildPptxBuffer(input: GenerateDocumentInput): Buffer {
  const slides: Array<{ heading: string; lines: string[] }> = [
    { heading: input.title, lines: input.subtitle ? [input.subtitle] : ['Generated by ULTRON'] }
  ];
  for (const sec of input.sections) {
    const lines: string[] = [];
    if (sec.body) lines.push(...wrapText(sec.body, 75));
    for (const b of sec.bullets ?? []) lines.push(`• ${b}`);
    for (const r of sec.rows ?? []) lines.push(r.join(' | '));
    slides.push({ heading: sec.heading || input.title, lines: lines.length ? lines : [''] });
  }

  const entries: Array<{ name: string; content: string }> = [
    {
      name: '[Content_Types].xml',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>
  ${slides.map((_, i) => `<Override PartName="/ppt/slides/slide${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`).join('\n  ')}
</Types>`
    },
    {
      name: '_rels/.rels',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/>
</Relationships>`
    },
    {
      name: 'ppt/presentation.xml',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:presentation xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <p:sldIdLst>${slides.map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 1}"/>`).join('')}</p:sldIdLst>
  <p:sldSz cx="9144000" cy="6858000" type="screen4x3"/>
  <p:notesSz cx="6858000" cy="9144000"/>
</p:presentation>`
    },
    {
      name: 'ppt/_rels/presentation.xml.rels',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${slides.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${i + 1}.xml"/>`).join('\n  ')}
</Relationships>`
    }
  ];

  slides.forEach((slide, idx) => {
    const bodyParas = slide.lines.map(line =>
      `<a:p><a:r><a:rPr lang="en-US" sz="1800"/><a:t>${escapeXml(line)}</a:t></a:r></a:p>`
    ).join('');
    entries.push({
      name: `ppt/slides/slide${idx + 1}.xml`,
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld><p:spTree>
    <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
    <p:grpSpPr/>
    <p:sp>
      <p:nvSpPr><p:cNvPr id="2" name="Title"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr>
      <p:spPr><a:xfrm><a:off x="457200" y="365760"/><a:ext cx="8229600" cy="914400"/></a:xfrm></p:spPr>
      <p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr lang="en-US" sz="3200" b="1"/><a:t>${escapeXml(slide.heading)}</a:t></a:r></a:p></p:txBody>
    </p:sp>
    <p:sp>
      <p:nvSpPr><p:cNvPr id="3" name="Content"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr>
      <p:spPr><a:xfrm><a:off x="457200" y="1400000"/><a:ext cx="8229600" cy="4800000"/></a:xfrm></p:spPr>
      <p:txBody><a:bodyPr/><a:lstStyle/>${bodyParas}</p:txBody>
    </p:sp>
  </p:spTree></p:cSld>
</p:sld>`
    });
  });

  return createZipBuffer(entries);
}

export function validateGeneratedDocument(filePath: string, format: DocumentFormat): boolean {
  if (!fs.existsSync(filePath)) return false;
  const buf = fs.readFileSync(filePath);
  if (buf.length < 32) return false;
  if (format === 'pdf') {
    return buf.subarray(0, 5).toString('ascii') === '%PDF-' && buf.includes(Buffer.from('%%EOF', 'ascii'));
  }
  return buf[0] === 0x50 && buf[1] === 0x4B && buf[2] === 0x03 && buf[3] === 0x04;
}

export function generateDocumentFile(input: GenerateDocumentInput): GenerateDocumentResult {
  const ext = `.${input.format}`;
  const rawPath = input.outputPath.toLowerCase().endsWith(ext) ? input.outputPath : `${input.outputPath}${ext}`;
  const target = validateUserPath(rawPath, false);
  fs.mkdirSync(path.dirname(target), { recursive: true });

  const buffer = input.format === 'pdf'
    ? buildPdfBuffer(input)
    : input.format === 'docx'
      ? buildDocxBuffer(input)
      : input.format === 'xlsx'
        ? buildXlsxBuffer(input)
        : buildPptxBuffer(input);

  fs.writeFileSync(target, buffer);
  const verified = validateGeneratedDocument(target, input.format);
  if (!verified) {
    throw new Error(`Generated ${input.format.toUpperCase()} failed structural verification.`);
  }
  return {
    path: target,
    format: input.format,
    bytes: buffer.length,
    verified
  };
}
