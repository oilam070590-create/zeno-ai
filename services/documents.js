const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { Document, Packer, Paragraph, HeadingLevel, TextRun, AlignmentType } = require('docx');
const PptxGenJS = require('pptxgenjs');
const ExcelJS = require('exceljs');
const mammoth = require('mammoth');
const { chatWithZenoAI } = require('./ai');

const { GENERATED_DIR } = require('./storage');

function safeJsonParse(rawText) {
  const cleaned = rawText
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace === -1 || lastBrace === -1) {
    throw new Error("Unable to read the document structure.");
  }
  return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
}

function slugify(text) {
  return (
    String(text || 'zeno-document')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 36) || 'zeno-document'
  );
}

/**
 * Extracts readable text from an uploaded DOCX, XLSX, CSV, TXT, or PPTX file.
 */
async function extractTextFromUpload(file) {
  if (!file || !file.buffer) return '';
  const ext = path.extname(file.originalname || '').toLowerCase();

  if (ext === '.docx') {
    const res = await mammoth.extractRawText({ buffer: file.buffer });
    return (res.value || '').trim().slice(0, 12000);
  }

  if (ext === '.xlsx' || ext === '.xls') {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(file.buffer);
    const lines = [];
    wb.eachSheet((sheet) => {
      lines.push(`=== Jadval: ${sheet.name} ===`);
      sheet.eachRow((row, rowNum) => {
        if (rowNum <= 80) {
          const vals = row.values.slice(1).map((v) => (v === null || v === undefined ? '' : String(v)));
          lines.push(vals.join(' | '));
        }
      });
    });
    return lines.join('\n').slice(0, 12000);
  }

  if (['.txt', '.md', '.csv', '.json', '.js', '.py', '.html', '.css'].includes(ext)) {
    return file.buffer.toString('utf8').slice(0, 12000);
  }

  if (ext === '.pptx') {
    try {
      const JSZip = require('jszip');
      const zip = await JSZip.loadAsync(file.buffer);
      const slideFiles = Object.keys(zip.files)
        .filter((k) => /^ppt\/slides\/slide\d+\.xml$/i.test(k))
        .sort();
      const texts = [];
      for (const sf of slideFiles) {
        const xml = await zip.files[sf].async('string');
        const matches = [...xml.matchAll(/<a:t>([^<]+)<\/a:t>/g)].map((m) => m[1]);
        if (matches.length) texts.push(`[${path.basename(sf)}]: ${matches.join(' ')}`);
      }
      return texts.join('\n').slice(0, 12000);
    } catch {
      return `PPTX fayl yuklandi: ${file.originalname}`;
    }
  }

  return `Yuklangan fayl: ${file.originalname} (${Math.round(file.size / 1024)} KB)`;
}

/**
 * Generates a real downloadable DOCX, PPTX, or XLSX document from a user prompt.
 */
async function generateOfficeDocument({ format, topic, uploadedContext = '', modelId = 'auto', language = 'en', allowDemo = false }) {
  const fmt = String(format || '').toLowerCase();
  if (!['docx', 'pptx', 'xlsx'].includes(fmt)) {
    throw new Error('Only docx, pptx, or xlsx formats are supported');
  }

  const contextBlock = uploadedContext ? `\n\nUploaded file content:\n${uploadedContext.slice(0, 6000)}` : '';
  let schemaInstruction = '';

  if (fmt === 'docx') {
    schemaInstruction =
      'Return ONLY valid JSON for a professional Word document: {"title":"...","subtitle":"...","sections":[{"heading":"...","paragraphs":["..."],"bullets":["..."]}]}. Write 4-6 detailed sections in the user language.';
  } else if (fmt === 'pptx') {
    schemaInstruction =
      'Return ONLY valid JSON for a PowerPoint presentation: {"title":"...","subtitle":"...","slides":[{"title":"...","bullets":["...","...","..."],"note":"..."}]}. Create 6-8 concise slides in the user language.';
  } else {
    schemaInstruction =
      'Return ONLY valid JSON for an Excel spreadsheet: {"sheetName":"Data","title":"...","columns":["Col1","Col2","Col3"],"rows":[["val1","val2","val3"]]}. Include realistic structured rows (8-15 rows) in the user language.';
  }

  const { content, modelLabel, models, demo = false } = await chatWithZenoAI({
    modelId,
    language,
    allowDemo,
    demoFormat: fmt,
    systemPrompt: `You are Zeno AI Document Architect. ${schemaInstruction} Do NOT wrap with commentary, return raw JSON only.`,
    messages: [{ role: 'user', content: `${topic}${contextBlock}` }]
  });

  const spec = safeJsonParse(content);
  const stamp = `${Date.now()}-${crypto.randomUUID().slice(0, 6)}`;
  const baseSlug = slugify(spec.title || topic);

  if (fmt === 'docx') {
    const children = [
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 160 },
        children: [
          new TextRun({
            text: spec.title || topic,
            bold: true,
            size: 40,
            color: '4F46E5'
          })
        ]
      })
    ];

    if (spec.subtitle) {
      children.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 320 },
          children: [new TextRun({ text: spec.subtitle, italics: true, size: 24, color: '64748B' })]
        })
      );
    }

    for (const sec of spec.sections || []) {
      children.push(
        new Paragraph({
          text: sec.heading || '',
          heading: HeadingLevel.HEADING_2,
          spacing: { before: 240, after: 120 }
        })
      );
      for (const p of sec.paragraphs || []) {
        children.push(
          new Paragraph({
            spacing: { after: 140 },
            children: [new TextRun({ text: String(p), size: 24 })]
          })
        );
      }
      for (const b of sec.bullets || []) {
        children.push(
          new Paragraph({
            text: String(b),
            bullet: { level: 0 },
            spacing: { after: 80 }
          })
        );
      }
    }

    const doc = new Document({ sections: [{ children }] });
    const buffer = await Packer.toBuffer(doc);
    const fileName = `${baseSlug}-${stamp}.docx`;
    fs.writeFileSync(path.join(GENERATED_DIR, fileName), buffer);

    return {
      fileUrl: `/generated/${fileName}`,
      fileName: `${baseSlug}.docx`,
      fileType: 'docx',
      summary: `"${spec.title || topic}" Word (DOCX) document is ready (${(spec.sections || []).length} sections).`,
      modelLabel, models, demo
    };
  }

  if (fmt === 'pptx') {
    const pptx = new PptxGenJS();
    pptx.layout = 'LAYOUT_16x9';

    // Cover slide
    const cover = pptx.addSlide();
    cover.background = { color: '0F172A' };
    cover.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 0.3, h: 5.625, fill: { color: '7C3AED' } });
    cover.addText(spec.title || topic, {
      x: 0.9,
      y: 1.7,
      w: 8.5,
      h: 1.4,
      fontSize: 34,
      bold: true,
      color: 'FFFFFF'
    });
    if (spec.subtitle) {
      cover.addText(spec.subtitle, {
        x: 0.9,
        y: 3.1,
        w: 8.5,
        h: 0.8,
        fontSize: 18,
        color: '38BDF8'
      });
    }
    cover.addText('Zeno AI Presentation Studio', {
      x: 0.9,
      y: 4.9,
      w: 5,
      h: 0.4,
      fontSize: 11,
      color: '94A3B8'
    });

    for (const [idx, s] of (spec.slides || []).entries()) {
      const slide = pptx.addSlide();
      slide.background = { color: '111827' };
      slide.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 10, h: 0.95, fill: { color: '1E1B4B' } });
      slide.addText(`${idx + 1}. ${s.title || 'Slide'}`, {
        x: 0.6,
        y: 0.2,
        w: 8.8,
        h: 0.6,
        fontSize: 22,
        bold: true,
        color: 'FFFFFF'
      });

      const bulletRuns = (s.bullets || []).map((b) => ({
        text: String(b),
        options: { bullet: true, breakLine: true, fontSize: 17, color: 'E2E8F0', paraSpaceAfter: 10 }
      }));

      if (bulletRuns.length) {
        slide.addText(bulletRuns, { x: 0.7, y: 1.25, w: 8.6, h: 3.6, valign: 'top' });
      }
      if (s.note) {
        slide.addText(String(s.note), {
          x: 0.7,
          y: 4.95,
          w: 8.6,
          h: 0.4,
          fontSize: 11,
          italic: true,
          color: '38BDF8'
        });
      }
    }

    const buffer = await pptx.write({ outputType: 'nodebuffer' });
    const fileName = `${baseSlug}-${stamp}.pptx`;
    fs.writeFileSync(path.join(GENERATED_DIR, fileName), buffer);

    return {
      fileUrl: `/generated/${fileName}`,
      fileName: `${baseSlug}.pptx`,
      fileType: 'pptx',
      summary: `"${spec.title || topic}" PowerPoint (PPTX) presentation is ready (${(spec.slides || []).length} slides).`,
      modelLabel, models, demo
    };
  }

  // XLSX
  const wb = new ExcelJS.Workbook();
  const sheet = wb.addWorksheet((spec.sheetName || 'Zeno Sheet').replace(/[\\/:*?\[\]]/g, ' ').trim().slice(0, 30) || 'Study notes');
  const cols = Array.isArray(spec.columns) && spec.columns.length ? spec.columns : ['Name', 'Value', 'Notes'];

  if (spec.title) {
    sheet.addRow([spec.title]);
    sheet.getRow(1).font = { bold: true, size: 14, color: { argb: 'FF4F46E5' } };
    sheet.addRow([]);
  }

  const headerRow = sheet.addRow(cols);
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF4F46E5' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
  });

  for (const r of spec.rows || []) {
    const dataRow = sheet.addRow(Array.isArray(r) ? r : [String(r)]);
    dataRow.eachCell((cell) => {
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } }
      };
    });
  }

  sheet.columns.forEach((col, i) => {
    const headerLen = String(cols[i] || '').length;
    col.width = Math.max(16, Math.min(42, headerLen + 10));
  });

  const buffer = await wb.xlsx.writeBuffer();
  const fileName = `${baseSlug}-${stamp}.xlsx`;
  fs.writeFileSync(path.join(GENERATED_DIR, fileName), Buffer.from(buffer));

  return {
    fileUrl: `/generated/${fileName}`,
    fileName: `${baseSlug}.xlsx`,
    fileType: 'xlsx',
    summary: `"${spec.title || topic}" Excel (XLSX) spreadsheet is ready (${(spec.rows || []).length} rows).`,
    modelLabel, models, demo
  };
}

module.exports = {
  extractTextFromUpload,
  generateOfficeDocument
};
