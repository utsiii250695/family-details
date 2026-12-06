import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { TABLE_SCHEMAS } from '../types/vault';
import {
  ParsedExtractionResult,
  ScanTarget,
  parseExtractedDocumentText,
} from '../utils/documentParser';
import {
  getUnlockedGeminiKeyInternal,
  isGeminiSessionUnlocked,
} from './geminiKeyVault';

export class PdfPasswordRequiredError extends Error {
  public readonly incorrectPassword: boolean;
  constructor(incorrectPassword = false) {
    super(
      incorrectPassword
        ? 'Incorrect PDF password. Please try again.'
        : 'This PDF is password-protected. Enter the PDF password to extract its data.'
    );
    this.name = 'PdfPasswordRequiredError';
    this.incorrectPassword = incorrectPassword;
  }
}

export interface ExtractionProgress {
  stage: string;
  percent: number;
}

export interface DocumentExtractionOutput {
  parsed: ParsedExtractionResult;
  engine: 'pdf-text' | 'pdf-ocr' | 'image-ocr' | 'gemini-vision';
  pageCount: number;
  previewUrl: string;
}

/**
 * Groups PDF.js text items into clean visual lines using their Y coordinates
 * so "Label: Value" structures stay on the same line for accurate parsing.
 */
function textItemsToLines(items: unknown[]): string {
  type Positioned = { str: string; x: number; y: number; hasEOL?: boolean };
  const rows: { y: number; parts: Positioned[] }[] = [];

  for (const raw of items) {
    const it = raw as { str?: string; transform?: number[]; hasEOL?: boolean };
    if (!it || typeof it.str !== 'string') continue;
    const str = it.str;
    if (!str.trim() && !it.hasEOL) continue;
    const x = Array.isArray(it.transform) ? it.transform[4] || 0 : 0;
    const y = Array.isArray(it.transform) ? it.transform[5] || 0 : 0;

    let row = rows.find((r) => Math.abs(r.y - y) <= 4);
    if (!row) {
      row = { y, parts: [] };
      rows.push(row);
    }
    row.parts.push({ str, x, y, hasEOL: it.hasEOL });
  }

  // Sort top-to-bottom (higher Y is higher on a PDF page), then left-to-right
  rows.sort((a, b) => b.y - a.y);
  return rows
    .map((r) => {
      r.parts.sort((a, b) => a.x - b.x);
      return r.parts
        .map((p) => p.str)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
    })
    .filter(Boolean)
    .join('\n');
}

async function runTesseractOnSource(
  source: HTMLCanvasElement | Blob | string,
  onProgress?: (p: ExtractionProgress) => void,
  label = 'Running OCR…'
): Promise<string> {
  onProgress?.({ stage: `${label} (loading OCR engine)`, percent: 15 });
  const Tesseract = await import('tesseract.js');
  const worker = await Tesseract.createWorker('eng', 1, {
    logger: (m) => {
      if (m.status === 'recognizing text' && typeof m.progress === 'number') {
        onProgress?.({
          stage: label,
          percent: Math.min(95, Math.round(25 + m.progress * 70)),
        });
      }
    },
  });
  try {
    const result = await worker.recognize(source);
    return result.data.text || '';
  } finally {
    await worker.terminate();
  }
}

/**
 * Enhances an image (upscales small mobile photos + mild grayscale contrast boost)
 * on an offscreen canvas so Tesseract OCR reads IDs & receipts more reliably.
 */
async function preprocessImageToCanvas(file: File): Promise<{ canvas: HTMLCanvasElement; previewUrl: string }> {
  const previewUrl = URL.createObjectURL(file);
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Unable to read image file. Ensure it is a valid JPG/PNG image.'));
    el.src = previewUrl;
  });

  const targetScale = img.naturalWidth < 1200 ? Math.min(2.2, 1600 / Math.max(1, img.naturalWidth)) : 1;
  const w = Math.round(img.naturalWidth * targetScale);
  const h = Math.round(img.naturalHeight * targetScale);

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return { canvas, previewUrl };

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);

  // Mild grayscale + contrast stretch (helps shadows on photographed PAN/Aadhaar/FD receipts)
  const imageData = ctx.getImageData(0, 0, w, h);
  const d = imageData.data;
  const contrast = 1.25;
  const intercept = 128 * (1 - contrast);
  for (let i = 0; i < d.length; i += 4) {
    const gray = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    const adj = Math.max(0, Math.min(255, gray * contrast + intercept));
    d[i] = adj;
    d[i + 1] = adj;
    d[i + 2] = adj;
  }
  ctx.putImageData(imageData, 0, 0);

  return { canvas, previewUrl };
}

async function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = String(reader.result || '');
      const idx = res.indexOf(',');
      resolve(idx >= 0 ? res.slice(idx + 1) : res);
    };
    reader.onerror = () => reject(new Error('Failed to read file bytes.'));
    reader.readAsDataURL(file);
  });
}

type InlineDataPart = { inlineData: { mimeType: string; data: string } };

async function callGeminiVisionParts(
  mediaParts: InlineDataPart[],
  apiKey: string,
  forcedTarget: ScanTarget | 'auto',
  previewUrl: string,
  pageCount: number,
  memberHint?: string,
  onProgress?: (p: ExtractionProgress) => void
): Promise<DocumentExtractionOutput> {
  onProgress?.({ stage: 'Analyzing document with Gemini AI Vision…', percent: 45 });

  const schemaSummary = Object.entries(TABLE_SCHEMAS)
    .map(([t, s]) => `${t}: [${s.fields.map((f) => f.key).join(', ')}]`)
    .join('\n');

  const allTargetsList = ['Family_Member', ...Object.keys(TABLE_SCHEMAS)].join(', ');
  const targetInstruction =
    forcedTarget === 'auto'
      ? `Automatically pick the single best target from: ${allTargetsList}.`
      : `Extract specifically for target "${forcedTarget}".`;

  const memberHintInstruction = memberHint?.trim()
    ? `\n- The user indicated this document applies to family member: "${memberHint.trim()}". Use this member for the member/holder/testator field (preferring their short name for Documents/Medical and full name for Life_Insurance/Bank_Accounts/Fixed_Deposits/Wills) unless a specific row clearly names a different person.`
    : '';

  const prompt = `You are a precise data extraction engine for an Indian Family Vault dashboard.
${targetInstruction}

Available schemas:
Family_Member: [fullName, shortName, relationship, dob, lifeStatus, dateOfDeath, bloodGroup, phone, email, residentialAddress, officeAddress, notes, pan, aadhaar, passportNo, passportIssue, passportExpiry, dlNo, dlExpiry]
${schemaSummary}

Rules:
- Format ALL dates strictly as YYYY-MM-DD (empty string "" if unknown).
- Format ALL monetary amounts and numeric fields as plain numbers (no ₹, Rs, or commas).
- Extract residentialAddress and officeAddress cleanly if present.
- If this is a Death Certificate or mentions a date of death, set dateOfDeath (YYYY-MM-DD) and lifeStatus "Deceased" inside memberPrefill.${memberHintInstruction}
- IMPORTANT MULTI-RECORD SUPPORT:
  - If the document represents ONE item (e.g., a PAN card, Aadhaar, Passport, single FD receipt, single policy, single member profile), return "records" as an array with 1 object and mirror it in "fields".
  - If the document contains MULTIPLE rows/items for the same table (e.g., an FD portfolio statement with multiple FDs, a premium payment schedule with multiple policies, a prescription with multiple medicines, multiple bank accounts, or a list of documents/contacts), return EVERY row as an element inside the "records" array (using exact schema keys for the chosen target) and put the first row in "fields".
- Only include keys that exist in the chosen schema. Use "" for unknown text fields.
- Return ONLY valid JSON (no markdown fences) with this exact shape:
{
  "target": "Documents",
  "detectedLabel": "e.g. PAN Card / Aadhaar Card / Fixed Deposit Portfolio (5 FDs) / Life Insurance Policy / Death Certificate",
  "confidence": "high",
  "fields": { ...exact keys for the first record... },
  "records": [ { ...record 1... }, { ...record 2 if multi-row... } ],
  "memberPrefill": { "fullName": "", "shortName": "", "dob": "", "dateOfDeath": "", "lifeStatus": "Living", "bloodGroup": "", "phone": "", "email": "", "residentialAddress": "", "officeAddress": "", "pan": "", "aadhaar": "", "passportNo": "", "dlNo": "" },
  "rawText": "concise plain-text transcription of the key details in the document"
}`;

  const resp = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey.trim())}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            parts: [{ text: prompt }, ...mediaParts],
          },
        ],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: 'application/json',
        },
      }),
    }
  );

  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    throw new Error(`Gemini Vision error (HTTP ${resp.status}): ${errText.slice(0, 220)}`);
  }

  onProgress?.({ stage: 'Structuring extracted fields…', percent: 88 });
  const body = (await resp.json()) as {
    candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[];
  };
  const parts = body.candidates?.[0]?.content?.parts || [];
  const rawJson =
    parts.find((p) => !p.thought && typeof p.text === 'string')?.text ||
    parts.map((p) => p.text || '').join('') ||
    '';
  const cleaned = rawJson.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
  const parsedRaw = JSON.parse(cleaned) as unknown;
  const obj = (Array.isArray(parsedRaw) ? parsedRaw[0] || {} : parsedRaw || {}) as {
    target?: ScanTarget;
    detectedLabel?: string;
    confidence?: 'high' | 'medium' | 'low';
    fields?: Record<string, string | number>;
    records?: Record<string, string | number>[];
    memberPrefill?: Record<string, string>;
    rawText?: string;
  };

  const validTargets = new Set<string>(['Family_Member', ...Object.keys(TABLE_SCHEMAS)]);
  const resolvedAiTarget: ScanTarget =
    obj.target && validTargets.has(obj.target) ? obj.target : 'Documents';
  const finalTarget: ScanTarget = forcedTarget === 'auto' ? resolvedAiTarget : forcedTarget;

  const rawRecords = Array.isArray(obj.records)
    ? obj.records.filter((r): r is Record<string, string | number> => Boolean(r && typeof r === 'object'))
    : [];
  const primaryFields =
    (obj.fields && typeof obj.fields === 'object' && Object.keys(obj.fields).length > 0
      ? obj.fields
      : rawRecords[0]) || {};
  const records =
    finalTarget === 'Family_Member'
      ? [primaryFields]
      : rawRecords.length > 0
      ? rawRecords
      : [primaryFields];

  const highlights = Object.entries(primaryFields)
    .filter(([, v]) => v !== '' && v !== null && v !== undefined)
    .slice(0, 8)
    .map(([k, v]) => ({
      label: k.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
      value: String(v),
    }));

  onProgress?.({ stage: 'Done!', percent: 100 });
  return {
    parsed: {
      target: finalTarget,
      detectedLabel:
        obj.detectedLabel ||
        (records.length > 1
          ? `${finalTarget.replace(/_/g, ' ')} (${records.length} records)`
          : finalTarget.replace(/_/g, ' ')),
      confidence: obj.confidence || 'high',
      fields: primaryFields,
      records,
      memberPrefill: {
        ...(obj.memberPrefill || {}),
        dateOfPassing: obj.memberPrefill?.dateOfDeath || '',
      },
      highlights,
      rawText: obj.rawText || '',
    },
    engine: 'gemini-vision',
    pageCount,
    previewUrl,
  };
}

/**
 * Extracts text and structured Family Vault fields from a PDF or JPG/PNG/WEBP file.
 * - Uses 100% local on-device PDF.js + Tesseract.js OCR by default (zero setup, completely private).
 * - Automatically falls back to PDF-to-Canvas OCR for scanned/image-only PDFs.
 * - Supports password-protected PDFs (e-Aadhaar, e-PAN, bank/insurance PDFs) in BOTH local & Gemini Vision modes.
 * - Supports password-gated Gemini AI Vision using the pre-configured .env API key (multi-record capable).
 */
export async function extractDataFromFile(
  file: File,
  options: {
    forcedTarget?: ScanTarget | 'auto';
    memberHint?: string;
    pdfPassword?: string;
    useGeminiVision?: boolean;
    onProgress?: (p: ExtractionProgress) => void;
  } = {}
): Promise<DocumentExtractionOutput> {
  const {
    forcedTarget = 'auto',
    memberHint,
    pdfPassword,
    useGeminiVision = false,
    onProgress,
  } = options;

  const isPdf =
    file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
  const isImage =
    file.type.startsWith('image/') ||
    /\.(jpe?g|png|webp|bmp|gif)$/i.test(file.name);

  if (!isPdf && !isImage) {
    throw new Error('Unsupported file type. Please upload a PDF, JPG, PNG, or WEBP file.');
  }

  // Password-gated Gemini AI Vision path
  if (useGeminiVision) {
    if (!isGeminiSessionUnlocked()) {
      throw new Error('Gemini AI Vision is locked. Enter the password to unlock AI extraction.');
    }
    const apiKey = getUnlockedGeminiKeyInternal();
    if (!apiKey) {
      throw new Error('Gemini API key is unavailable. Please unlock Gemini AI Vision again.');
    }

    if (isImage) {
      onProgress?.({ stage: 'Preparing image for Gemini AI Vision…', percent: 20 });
      const previewUrl = URL.createObjectURL(file);
      const base64 = await fileToBase64(file);
      const mimeType = file.type || 'image/jpeg';
      return callGeminiVisionParts(
        [{ inlineData: { mimeType, data: base64 } }],
        apiKey,
        forcedTarget,
        previewUrl,
        1,
        memberHint,
        onProgress
      );
    }

    // PDF + Gemini Vision: open via PDF.js first so password-protected PDFs are unlocked
    // and Page 1 preview thumbnail + pageCount are always generated.
    onProgress?.({ stage: 'Opening PDF & rendering preview…', percent: 15 });
    const pdfjsLib = await import('pdfjs-dist');
    pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

    const buffer = await file.arrayBuffer();
    let pdf;
    try {
      const loadingTask = pdfjsLib.getDocument({
        data: new Uint8Array(buffer),
        password: pdfPassword || undefined,
      });
      pdf = await loadingTask.promise;
    } catch (err) {
      const e = err as { name?: string; code?: number; message?: string };
      if (e?.name === 'PasswordException' || /password/i.test(e?.message || '')) {
        throw new PdfPasswordRequiredError(Boolean(pdfPassword) || e?.code === 2);
      }
      throw new Error(e?.message || 'Unable to open PDF file.');
    }

    const totalPages = pdf.numPages;
    let previewUrl = '';
    try {
      const firstPage = await pdf.getPage(1);
      const thumbVp = firstPage.getViewport({ scale: 1.1 });
      const thumbCanvas = document.createElement('canvas');
      thumbCanvas.width = thumbVp.width;
      thumbCanvas.height = thumbVp.height;
      const tCtx = thumbCanvas.getContext('2d');
      if (tCtx) {
        await firstPage.render({ canvas: thumbCanvas, canvasContext: tCtx, viewport: thumbVp }).promise;
        previewUrl = thumbCanvas.toDataURL('image/jpeg', 0.85);
      }
    } catch {
      // Optional preview
    }

    // If PDF required a password OR is large (>15MB), render pages as crisp JPEGs for Gemini Vision
    const mustRasterize = Boolean(pdfPassword) || file.size > 15 * 1024 * 1024;
    let mediaParts: InlineDataPart[];

    if (mustRasterize) {
      const maxPages = Math.min(totalPages, 6);
      mediaParts = [];
      for (let p = 1; p <= maxPages; p++) {
        onProgress?.({
          stage: `Preparing PDF page ${p} of ${maxPages} for Gemini AI Vision…`,
          percent: Math.round(20 + (p / maxPages) * 20),
        });
        const page = await pdf.getPage(p);
        const vp = page.getViewport({ scale: 1.8 });
        const canvas = document.createElement('canvas');
        canvas.width = vp.width;
        canvas.height = vp.height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          await page.render({ canvas, canvasContext: ctx, viewport: vp }).promise;
          const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
          const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
          mediaParts.push({ inlineData: { mimeType: 'image/jpeg', data: base64 } });
        }
      }
    } else {
      onProgress?.({ stage: 'Uploading PDF to Gemini AI Vision…', percent: 30 });
      const base64 = await fileToBase64(file);
      mediaParts = [{ inlineData: { mimeType: 'application/pdf', data: base64 } }];
    }

    return callGeminiVisionParts(
      mediaParts,
      apiKey,
      forcedTarget,
      previewUrl,
      totalPages,
      memberHint,
      onProgress
    );
  }

  // Path A: Local PDF (digital text extraction -> automatic OCR fallback for scanned PDFs)
  if (isPdf) {
    onProgress?.({ stage: 'Loading PDF reader…', percent: 10 });
    const pdfjsLib = await import('pdfjs-dist');
    pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

    const buffer = await file.arrayBuffer();
    let pdf;
    try {
      const loadingTask = pdfjsLib.getDocument({
        data: new Uint8Array(buffer),
        password: pdfPassword || undefined,
      });
      pdf = await loadingTask.promise;
    } catch (err) {
      const e = err as { name?: string; code?: number; message?: string };
      if (e?.name === 'PasswordException' || /password/i.test(e?.message || '')) {
        throw new PdfPasswordRequiredError(Boolean(pdfPassword) || e?.code === 2);
      }
      throw new Error(e?.message || 'Unable to open PDF file.');
    }

    const totalPages = pdf.numPages;
    const textPagesToScan = Math.min(totalPages, 10);

    // Render Page 1 preview thumbnail
    let previewUrl = '';
    try {
      const firstPage = await pdf.getPage(1);
      const thumbVp = firstPage.getViewport({ scale: 1.1 });
      const thumbCanvas = document.createElement('canvas');
      thumbCanvas.width = thumbVp.width;
      thumbCanvas.height = thumbVp.height;
      const tCtx = thumbCanvas.getContext('2d');
      if (tCtx) {
        await firstPage.render({ canvas: thumbCanvas, canvasContext: tCtx, viewport: thumbVp }).promise;
        previewUrl = thumbCanvas.toDataURL('image/jpeg', 0.85);
      }
    } catch {
      // Preview thumbnail is optional
    }

    // Extract selectable text from PDF pages
    const pageTexts: string[] = [];
    for (let p = 1; p <= textPagesToScan; p++) {
      onProgress?.({
        stage: `Reading PDF page ${p} of ${textPagesToScan}…`,
        percent: Math.round(15 + (p / textPagesToScan) * 45),
      });
      const page = await pdf.getPage(p);
      const content = await page.getTextContent();
      const lines = textItemsToLines(content.items);
      if (lines) pageTexts.push(lines);
    }

    let fullText = pageTexts.join('\n\n').trim();
    let engine: 'pdf-text' | 'pdf-ocr' = 'pdf-text';

    // If PDF has little/no selectable text (scanned PDF), render up to 3 pages and run Tesseract OCR!
    if (fullText.length < 40) {
      engine = 'pdf-ocr';
      const ocrPages = Math.min(totalPages, 3);
      const ocrTexts: string[] = [];
      for (let p = 1; p <= ocrPages; p++) {
        onProgress?.({
          stage: `Scanned PDF detected — OCR page ${p} of ${ocrPages}…`,
          percent: Math.round(20 + ((p - 1) / ocrPages) * 70),
        });
        const page = await pdf.getPage(p);
        const vp = page.getViewport({ scale: 2.0 });
        const canvas = document.createElement('canvas');
        canvas.width = vp.width;
        canvas.height = vp.height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          await page.render({ canvas, canvasContext: ctx, viewport: vp }).promise;
          const pageOcr = await runTesseractOnSource(
            canvas,
            onProgress,
            `Running OCR on PDF page ${p}/${ocrPages}`
          );
          if (pageOcr.trim()) ocrTexts.push(pageOcr.trim());
        }
      }
      fullText = ocrTexts.join('\n\n').trim();
    }

    onProgress?.({ stage: 'Detecting document type & extracting fields…', percent: 95 });
    const parsed = parseExtractedDocumentText(fullText, forcedTarget, file.name);
    onProgress?.({ stage: 'Done!', percent: 100 });

    return {
      parsed,
      engine,
      pageCount: totalPages,
      previewUrl,
    };
  }

  // Path B: Local JPG / JPEG / PNG / WEBP image via Tesseract.js OCR
  onProgress?.({ stage: 'Preparing image for OCR…', percent: 10 });
  const { canvas, previewUrl } = await preprocessImageToCanvas(file);
  const ocrText = await runTesseractOnSource(canvas, onProgress, 'Extracting text from image (OCR)');
  onProgress?.({ stage: 'Detecting document type & extracting fields…', percent: 95 });
  const parsed = parseExtractedDocumentText(ocrText, forcedTarget, file.name);
  onProgress?.({ stage: 'Done!', percent: 100 });

  return {
    parsed,
    engine: 'image-ocr',
    pageCount: 1,
    previewUrl,
  };
}
