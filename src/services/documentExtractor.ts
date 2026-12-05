import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { TABLE_SCHEMAS } from '../types/vault';
import {
  ParsedExtractionResult,
  ScanTarget,
  parseExtractedDocumentText,
} from '../utils/documentParser';

export const GEMINI_KEY_STORAGE = 'family_vault_gemini_api_key';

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

async function extractWithGeminiVision(
  file: File,
  apiKey: string,
  forcedTarget: ScanTarget | 'auto',
  previewUrl: string,
  onProgress?: (p: ExtractionProgress) => void
): Promise<DocumentExtractionOutput> {
  onProgress?.({ stage: 'Analyzing document with Gemini AI Vision…', percent: 35 });

  const base64 = await fileToBase64(file);
  const mimeType = file.type || (file.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg');

  const schemaSummary = Object.entries(TABLE_SCHEMAS)
    .map(([t, s]) => `${t}: [${s.fields.map((f) => f.key).join(', ')}]`)
    .join('\n');

  const targetInstruction =
    forcedTarget === 'auto'
      ? 'Automatically pick the single best target from: Family_Member, Documents, Life_Insurance, Mediclaim, Fixed_Deposits, Bank_Accounts, Medical, Lockers_Utilities, Contacts, Wills.'
      : `Extract specifically for target "${forcedTarget}".`;

  const prompt = `You are a precise data extraction engine for an Indian Family Vault dashboard.
${targetInstruction}

Available table schemas:
Family_Member: [fullName, shortName, relationship, dob, lifeStatus, dateOfDeath, bloodGroup, phone, email, residentialAddress, officeAddress, notes, pan, aadhaar, passportNo, passportIssue, passportExpiry, dlNo, dlExpiry]
${schemaSummary}

Rules:
- Format ALL dates strictly as YYYY-MM-DD (empty string if unknown).
- Format all monetary amounts as plain numbers (no ₹ or commas).
- Extract residentialAddress and officeAddress cleanly if present.
- If this is a Death Certificate or mentions a date of death, set dateOfDeath (YYYY-MM-DD) and lifeStatus "Deceased" inside memberPrefill.
- Return ONLY valid JSON (no markdown fences) with this exact shape:
{
  "target": "Documents",
  "detectedLabel": "e.g. PAN Card / Aadhaar Card / Life Insurance Policy / Fixed Deposit / Death Certificate",
  "confidence": "high",
  "fields": { ...exact keys for the chosen target... },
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
            parts: [
              { text: prompt },
              {
                inlineData: {
                  mimeType,
                  data: base64,
                },
              },
            ],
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
    throw new Error(`Gemini Vision error (HTTP ${resp.status}): ${errText.slice(0, 200)}`);
  }

  onProgress?.({ stage: 'Structuring extracted fields…', percent: 85 });
  const body = (await resp.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  const rawJson = body.candidates?.[0]?.content?.parts?.[0]?.text || '';
  const cleaned = rawJson.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
  const obj = JSON.parse(cleaned) as {
    target?: ScanTarget;
    detectedLabel?: string;
    confidence?: 'high' | 'medium' | 'low';
    fields?: Record<string, string | number>;
    memberPrefill?: Record<string, string>;
    rawText?: string;
  };

  const finalTarget: ScanTarget = forcedTarget === 'auto' ? obj.target || 'Documents' : forcedTarget;
  const fields = obj.fields || {};
  const highlights = Object.entries(fields)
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
      detectedLabel: obj.detectedLabel || finalTarget.replace(/_/g, ' '),
      confidence: obj.confidence || 'high',
      fields,
      memberPrefill: {
        ...(obj.memberPrefill || {}),
        dateOfPassing: obj.memberPrefill?.dateOfDeath || '',
      },
      highlights,
      rawText: obj.rawText || '',
    },
    engine: 'gemini-vision',
    pageCount: 1,
    previewUrl,
  };
}

/**
 * Extracts text and structured Family Vault fields from a PDF or JPG/PNG/WEBP file.
 * - Uses 100% local on-device PDF.js + Tesseract.js OCR by default (zero setup, completely private).
 * - Automatically falls back to PDF-to-Canvas OCR for scanned/image-only PDFs.
 * - Supports password-protected PDFs (e-Aadhaar, e-PAN, bank/insurance PDFs).
 * - Optionally uses Gemini AI Vision when the user provides their own API key.
 */
export async function extractDataFromFile(
  file: File,
  options: {
    forcedTarget?: ScanTarget | 'auto';
    pdfPassword?: string;
    useGeminiVision?: boolean;
    geminiApiKey?: string;
    onProgress?: (p: ExtractionProgress) => void;
  } = {}
): Promise<DocumentExtractionOutput> {
  const {
    forcedTarget = 'auto',
    pdfPassword,
    useGeminiVision = false,
    geminiApiKey = '',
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

  // Optional Gemini Vision path (for image or non-password PDF when user explicitly enables it)
  if (useGeminiVision && geminiApiKey.trim()) {
    const previewUrl = isImage ? URL.createObjectURL(file) : '';
    try {
      return await extractWithGeminiVision(file, geminiApiKey, forcedTarget, previewUrl, onProgress);
    } catch (err) {
      // Fall back to local extraction only if the user didn't get a bad API key? Surface error clearly!
      throw err;
    }
  }

  // Path A: PDF (digital text extraction -> automatic OCR fallback for scanned PDFs)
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

  // Path B: JPG / JPEG / PNG / WEBP image via Tesseract.js OCR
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
