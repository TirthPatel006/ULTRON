import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { generateDocumentFile, validateGeneratedDocument } from './document-gen.js';

describe('Document generation engine', () => {
  it('generates valid PDF, DOCX, XLSX, and PPTX files inside user profile', () => {
    const baseDir = process.cwd().toLowerCase().startsWith(os.homedir().toLowerCase() + path.sep)
      ? process.cwd()
      : os.homedir();
    const tmp = fs.mkdtempSync(path.join(baseDir, 'tmp-docgen-test-'));
    try {
      const formats = ['pdf', 'docx', 'xlsx', 'pptx'] as const;
      for (const fmt of formats) {
        const res = generateDocumentFile({
          format: fmt,
          outputPath: path.join(tmp, `sample.${fmt}`),
          title: 'ULTRON Test Report',
          subtitle: 'Automated verification',
          sections: [
            {
              heading: 'Overview',
              body: 'Generated directly by ULTRON Beta 6.',
              bullets: ['Point A', 'Point B'],
              rows: [['Metric', 'Value'], ['Latency', '12']]
            }
          ]
        });
        expect(res.verified).toBe(true);
        expect(res.bytes).toBeGreaterThan(100);
        expect(validateGeneratedDocument(res.path, fmt)).toBe(true);
      }
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});
