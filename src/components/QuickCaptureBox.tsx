import React, { useRef, useState } from 'react';
import { ImagePlus, Link2, Loader2, Sparkles, Trash2 } from 'lucide-react';
import type { CurrencyCode, OpportunityInput } from '../types/tracker';

export type ExtractedDraft = Partial<OpportunityInput> & {
  feeType?: 'free' | 'team' | 'member';
};

export interface ExtractResponseMeta {
  source?: 'webpage' | 'url-context' | 'web-search' | 'url-hints' | 'text-image';
  resolvedUrl?: string;
  populatedFields?: string[];
}

interface QuickCaptureBoxProps {
  defaultCurrency: CurrencyCode;
  onExtracted: (partial: ExtractedDraft, meta?: ExtractResponseMeta) => void;
  submitLabel?: string;
}

type CaptureTab = 'link' | 'text';

export function buildAutoFillSummary(
  extracted: ExtractedDraft,
  defaultCurrency: CurrencyCode,
  meta?: ExtractResponseMeta,
): string {
  const populated: string[] = [];
  if (extracted.title) populated.push(`Title "${extracted.title}"`);
  if (extracted.organizer) populated.push(`Organizer "${extracted.organizer}"`);
  if (extracted.lastDate) {
    populated.push(`Deadline ${extracted.lastDate}`);
  }
  if (typeof extracted.feeAmount === 'number' && extracted.feeAmount > 0) {
    const basisLabel =
      extracted.feeType === 'member' || extracted.feePerMember ? 'per member' : 'per team';
    populated.push(
      `Fee ${extracted.currency || defaultCurrency} ${extracted.feeAmount} (${basisLabel})`,
    );
  } else {
    populated.push('Free entry');
  }

  const prefix =
    meta?.source === 'url-hints'
      ? 'Site restricted full scraping — populated from URL clues'
      : 'Populated';

  const missingNote = !extracted.lastDate ? ' · Deadline not listed (enter manually)' : '';
  return `${prefix}: ${populated.join(' · ')}${missingNote}`;
}

export const QuickCaptureBox: React.FC<QuickCaptureBoxProps> = ({
  defaultCurrency,
  onExtracted,
  submitLabel = 'Auto-Fill Fields',
}) => {
  const [activeTab, setActiveTab] = useState<CaptureTab>('link');
  const [urlInput, setUrlInput] = useState('');
  const [textInput, setTextInput] = useState('');
  const [imagePreviewUrl, setImagePreviewUrl] = useState('');
  const [imageMimeType, setImageMimeType] = useState('');
  const [extracting, setExtracting] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [dragging, setDragging] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadImageFile = (file: File) => {
    const inferredType = file.type || 'image/png';
    if (!inferredType.startsWith('image/')) {
      setErrorMessage('Please select a PNG, JPG, or WEBP screenshot.');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setErrorMessage('Screenshot must be under 8 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setActiveTab('text');
        setImagePreviewUrl(reader.result);
        setImageMimeType(inferredType);
        setErrorMessage('');
        setStatusMessage('Screenshot attached. Click Auto-Fill Fields to extract.');
      }
    };
    reader.readAsDataURL(file);
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          loadImageFile(file);
          return;
        }
      }
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) loadImageFile(file);
  };

  const runExtraction = async (payload: Record<string, unknown>, endpoint: string) => {
    setExtracting(true);
    setErrorMessage('');
    setStatusMessage('');

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const rawText = await res.text();
      let json: {
        data?: ExtractedDraft;
        meta?: ExtractResponseMeta;
        error?: string;
      } = {};
      try {
        json = JSON.parse(rawText);
      } catch {
        throw new Error(
          res.ok
            ? 'Received an unexpected response from the extraction service.'
            : `Extraction failed (HTTP ${res.status}). Please try again.`,
        );
      }
      if (!res.ok) {
        throw new Error(json.error || 'Failed to extract opportunity details.');
      }
      const extracted = (json.data || {}) as ExtractedDraft;
      onExtracted(extracted, json.meta);
      setStatusMessage(buildAutoFillSummary(extracted, defaultCurrency, json.meta));
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Extraction failed.');
    } finally {
      setExtracting(false);
    }
  };

  const handleExtractLink = async () => {
    const trimmed = urlInput.trim();
    if (!trimmed) {
      setErrorMessage('Paste an event or internship URL first.');
      return;
    }
    await runExtraction(
      {
        url: trimmed,
        defaultCurrency,
      },
      '/api/auto-fill-link',
    );
  };

  const handleExtractTextOrImage = async () => {
    if (!textInput.trim() && !imagePreviewUrl) {
      setErrorMessage('Paste announcement text or upload/paste a screenshot first.');
      return;
    }
    await runExtraction(
      {
        input: textInput.trim(),
        imageData: imagePreviewUrl || undefined,
        imageMimeType: imageMimeType || undefined,
        defaultCurrency,
      },
      '/api/extract-opportunity',
    );
  };

  return (
    <div
      onPaste={handlePaste}
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
      className={`border rounded-2xl p-4 transition-colors ${
        dragging ? 'border-[#F25C2A] bg-orange-50/40' : 'border-stone-200/80 bg-stone-50/80'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="inline-flex items-center p-0.5 bg-white border border-stone-200/90 rounded-xl">
          <button
            type="button"
            onClick={() => {
              setActiveTab('link');
              setErrorMessage('');
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'link'
                ? 'bg-stone-900 text-white'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            <Link2 className="w-3.5 h-3.5" />
            Auto-fill from Link
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('text');
              setErrorMessage('');
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'text'
                ? 'bg-stone-900 text-white'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            Paste Text / Screenshot
          </button>
        </div>

        {activeTab === 'text' && (
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-stone-700 bg-white border border-stone-200 rounded-lg hover:bg-stone-100 transition-colors cursor-pointer min-h-[34px] whitespace-nowrap"
          >
            <ImagePlus className="w-3.5 h-3.5 text-stone-600" />
            Upload Screenshot
          </button>
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) loadImageFile(file);
            e.target.value = '';
          }}
        />
      </div>

      {activeTab === 'link' ? (
        <div className="space-y-2">
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              id="auto-fill-link-input"
              type="text"
              inputMode="url"
              aria-label="Event or internship link URL"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleExtractLink();
                }
              }}
              placeholder="https://devpost.com/hackathons/... or https://unstop.com/..."
              className="flex-1 px-3.5 py-2.5 text-sm text-stone-900 bg-white border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-900 min-h-[42px]"
            />
            <button
              type="button"
              disabled={extracting}
              onClick={() => void handleExtractLink()}
              className="px-4 py-2.5 text-xs font-semibold text-white bg-stone-900 rounded-xl hover:bg-stone-800 disabled:opacity-60 transition-colors shrink-0 cursor-pointer flex items-center justify-center gap-1.5 min-h-[42px] whitespace-nowrap"
            >
              {extracting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Scraping Link...
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5 text-[#F25C2A]" />
                  Auto-fill from Link
                </>
              )}
            </button>
          </div>
          <p className="text-[11px] text-stone-500">
            Scrapes the page with Gemini to populate title, organizer, last date, and registration fee.
          </p>
        </div>
      ) : (
        <div className="flex flex-col sm:flex-row gap-2">
          <textarea
            id="quick-capture-input"
            rows={2}
            value={textInput}
            onChange={(e) => setTextInput(e.target.value)}
            placeholder="Paste an event message, WhatsApp invite, or press Ctrl+V with a screenshot..."
            className="flex-1 px-3 py-2 text-sm text-stone-900 bg-white border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-900 resize-none"
          />

          <button
            type="button"
            disabled={extracting}
            onClick={() => void handleExtractTextOrImage()}
            className="px-4 py-2 text-xs font-semibold text-white bg-stone-900 rounded-xl hover:bg-stone-800 disabled:opacity-60 transition-colors shrink-0 cursor-pointer flex items-center justify-center gap-1.5 min-h-[42px] whitespace-nowrap"
          >
            {extracting ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Extracting...
              </>
            ) : (
              submitLabel
            )}
          </button>
        </div>
      )}

      {activeTab === 'text' && imagePreviewUrl && (
        <div className="mt-2.5 flex items-center gap-3 p-2 bg-white border border-stone-200 rounded-xl">
          <img
            src={imagePreviewUrl}
            alt="Attached screenshot preview"
            className="w-14 h-10 object-cover rounded border border-stone-200 shrink-0"
          />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium text-stone-800 truncate">Screenshot attached</p>
            <p className="text-xs text-stone-500">Click {submitLabel} to read details</p>
          </div>
          <button
            type="button"
            onClick={() => {
              setImagePreviewUrl('');
              setImageMimeType('');
              setStatusMessage('');
            }}
            aria-label="Remove screenshot"
            className="p-1.5 text-stone-400 hover:text-red-600 rounded-md cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      )}

      {errorMessage && <p className="text-xs text-red-600 mt-2">{errorMessage}</p>}
      {statusMessage && !errorMessage && (
        <p className="text-xs text-emerald-700 mt-2 leading-relaxed">{statusMessage}</p>
      )}
    </div>
  );
};
