import React, { useEffect, useRef, useState } from 'react';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { UploadZone } from '../common/UploadZone';
import { ProcessingState } from '../common/ProcessingState';
import { ResultCard } from '../common/ResultCard';
import { PrivacyBadge } from '../common/PrivacyBadge';
import { ConverterConfig, ConversionResult, ProcessingProgress } from '../../types';
import { formatBytes, sanitizeFileName } from '../../utils/fileUtils';
import {
  CheckCircle2,
  Eraser,
  FileSignature,
  PenLine,
  Sliders,
  Type,
  Upload,
  Calendar
} from 'lucide-react';

type SignatureMode = 'draw' | 'type' | 'upload';
type PlacementPreset = 'bottom-right' | 'bottom-left' | 'bottom-center' | 'top-right' | 'center';

const INK_COLORS = [
  { label: 'Deep Ink', hex: '#0f172a' },
  { label: 'Royal Blue', hex: '#1d4ed8' },
  { label: 'Classic Black', hex: '#000000' },
  { label: 'Crimson', hex: '#b91c1c' }
];

const TYPE_STYLES = [
  { id: 'script', label: 'Script', font: 'italic 54px "Brush Script MT", "Segoe Script", cursive' },
  { id: 'serif', label: 'Formal', font: 'italic 46px Georgia, "Times New Roman", serif' },
  { id: 'clean', label: 'Modern', font: '600 40px ui-sans-serif, system-ui, sans-serif' }
] as const;

export const SignPdfConverter: React.FC<{ config: ConverterConfig }> = ({ config }) => {
  const padCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef<boolean>(false);
  const lastPtRef = useRef<{ x: number; y: number } | null>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState<number>(1);
  const [targetPage, setTargetPage] = useState<number>(1);
  const [placement, setPlacement] = useState<PlacementPreset>('bottom-right');
  const [sigWidthPt, setSigWidthPt] = useState<number>(180);
  const [includeDate, setIncludeDate] = useState<boolean>(true);

  const [sigMode, setSigMode] = useState<SignatureMode>('draw');
  const [inkColor, setInkColor] = useState<string>('#0f172a');
  const [strokeWidth, setStrokeWidth] = useState<number>(3);
  const [typedName, setTypedName] = useState<string>('');
  const [typedFontIdx, setTypedFontIdx] = useState<number>(0);
  const [signatureDataUrl, setSignatureDataUrl] = useState<string>('');

  const [progress, setProgress] = useState<ProcessingProgress>({
    status: 'idle',
    percentage: 0,
    stageMessage: ''
  });
  const [result, setResult] = useState<ConversionResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Inspect page count locally using pdf-lib when file is selected
  useEffect(() => {
    if (!selectedFile) {
      setPageCount(1);
      setTargetPage(1);
      return;
    }
    let cancelled = false;
    selectedFile
      .arrayBuffer()
      .then((buf) => PDFDocument.load(buf, { ignoreEncryption: true }))
      .then((doc) => {
        if (cancelled) return;
        const count = Math.max(1, doc.getPageCount());
        setPageCount(count);
        setTargetPage(count); // Default to last page (where signature lines usually appear)
      })
      .catch(() => {
        if (!cancelled) {
          setPageCount(1);
          setTargetPage(1);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [selectedFile]);

  // Render typed signature cleanly to transparent PNG whenever typedName / ink / style changes
  useEffect(() => {
    if (sigMode !== 'type') return;
    const text = typedName.trim();
    if (!text) {
      setSignatureDataUrl('');
      return;
    }
    const canvas = document.createElement('canvas');
    canvas.width = 720;
    canvas.height = 220;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = inkColor;
    ctx.font = TYPE_STYLES[typedFontIdx].font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, canvas.width / 2, canvas.height / 2);
    setSignatureDataUrl(canvas.toDataURL('image/png'));
  }, [sigMode, typedName, typedFontIdx, inkColor]);

  const getPadPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = padCanvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = padCanvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);
    isDrawingRef.current = true;
    const pt = getPadPoint(e);
    lastPtRef.current = pt;

    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = inkColor;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, strokeWidth * 0.6, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || !padCanvasRef.current || !lastPtRef.current) return;
    const ctx = padCanvasRef.current.getContext('2d');
    if (!ctx) return;
    const pt = getPadPoint(e);
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = strokeWidth * 1.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(lastPtRef.current.x, lastPtRef.current.y);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    lastPtRef.current = pt;
  };

  const handlePointerUp = () => {
    if (!isDrawingRef.current || !padCanvasRef.current) return;
    isDrawingRef.current = false;
    lastPtRef.current = null;
    setSignatureDataUrl(padCanvasRef.current.toDataURL('image/png'));
  };

  const clearPad = () => {
    const canvas = padCanvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }
    setSignatureDataUrl('');
  };

  const handleSignatureImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const url = URL.createObjectURL(file);
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Could not decode signature image.'));
        el.src = url;
      });
      URL.revokeObjectURL(url);
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth || img.width;
      canvas.height = img.naturalHeight || img.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable');
      ctx.drawImage(img, 0, 0);
      setSignatureDataUrl(canvas.toDataURL('image/png'));
      setError(null);
    } catch (err: any) {
      setError(err?.message || 'Failed to read uploaded signature image.');
    }
  };

  const handleFilesSelected = (files: File[]) => {
    setSelectedFile(files[0]);
    setError(null);
    setResult(null);
  };

  const handleSignPdf = async () => {
    if (!selectedFile) return;
    if (!signatureDataUrl) {
      setError('Please draw, type, or upload your signature before signing the PDF.');
      return;
    }

    setProgress({
      status: 'reading',
      percentage: 25,
      stageMessage: 'Loading PDF structure into local browser memory...'
    });
    setError(null);

    try {
      const pdfBytes = await selectedFile.arrayBuffer();
      const pdfDoc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });

      setProgress({
        status: 'converting',
        percentage: 60,
        stageMessage: `Embedding signature on page ${targetPage} of ${pdfDoc.getPageCount()}...`
      });

      const sigResp = await fetch(signatureDataUrl);
      const sigPngBytes = await sigResp.arrayBuffer();
      const embeddedSig = await pdfDoc.embedPng(sigPngBytes);

      const safePageIdx = Math.max(0, Math.min(pdfDoc.getPageCount() - 1, targetPage - 1));
      const page = pdfDoc.getPage(safePageIdx);
      const { width, height } = page.getSize();

      const clampedW = Math.min(width - 48, Math.max(60, sigWidthPt));
      const dims = embeddedSig.scale(clampedW / Math.max(1, embeddedSig.width));
      const margin = 40;
      const dateOffset = includeDate ? 16 : 0;

      let x = width - dims.width - margin;
      let y = margin + dateOffset;

      if (placement === 'bottom-left') {
        x = margin;
        y = margin + dateOffset;
      } else if (placement === 'bottom-center') {
        x = (width - dims.width) / 2;
        y = margin + dateOffset;
      } else if (placement === 'top-right') {
        x = width - dims.width - margin;
        y = height - dims.height - margin;
      } else if (placement === 'center') {
        x = (width - dims.width) / 2;
        y = (height - dims.height) / 2;
      }

      const finalX = Math.max(16, Math.min(width - dims.width - 16, x));
      const finalY = Math.max(16 + dateOffset, Math.min(height - dims.height - 16, y));

      page.drawImage(embeddedSig, {
        x: finalX,
        y: finalY,
        width: dims.width,
        height: dims.height
      });

      if (includeDate) {
        const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
        const dateStr = `Signed ${new Date().toISOString().slice(0, 10)}`;
        page.drawText(dateStr, {
          x: finalX,
          y: Math.max(12, finalY - 12),
          size: 8.5,
          font,
          color: rgb(0.32, 0.36, 0.44)
        });
      }

      setProgress({
        status: 'building',
        percentage: 90,
        stageMessage: 'Finalizing signed PDF binary...'
      });

      const signedBytes = await pdfDoc.save();
      const blob = new Blob([new Uint8Array(signedBytes)], { type: 'application/pdf' });
      const base = selectedFile.name.replace(/\.pdf$/i, '');
      const fileName = `${sanitizeFileName(base)}-signed.pdf`;

      setResult({
        blob,
        fileName,
        fileSize: blob.size,
        originalSize: selectedFile.size,
        originalName: selectedFile.name,
        mimeType: 'application/pdf'
      });

      setProgress({ status: 'complete', percentage: 100, stageMessage: 'Done!' });
    } catch (err: any) {
      console.error('Sign PDF error:', err);
      setError(`Signing failed: ${err?.message || 'Could not modify PDF document.'}`);
      setProgress({ status: 'error', percentage: 0, stageMessage: 'Failed' });
    }
  };

  const handleReset = () => {
    setSelectedFile(null);
    setResult(null);
    setError(null);
    setSignatureDataUrl('');
    setTypedName('');
    setProgress({ status: 'idle', percentage: 0, stageMessage: '' });
  };

  return (
    <div className="space-y-8 max-w-4xl mx-auto">
      {result ? (
        <ResultCard
          result={result}
          onReset={handleReset}
          toolId={config.id}
          fromFormat="PDF"
          toFormat="Signed PDF"
          category={config.category}
        />
      ) : progress.status !== 'idle' && progress.status !== 'error' ? (
        <ProcessingState progress={progress} />
      ) : !selectedFile ? (
        <div className="space-y-6">
          <UploadZone
            acceptedExtensions={config.acceptedExtensions}
            acceptedMimeTypes={config.acceptedMimeTypes}
            maxSizeBytes={config.maxFileSizeBytes}
            onFilesSelected={handleFilesSelected}
            title="Drop your PDF contract or document here"
            subtitle="Draw, type, or upload a signature and stamp it onto any PDF page 100% locally."
            toolId={config.id}
          />
          <PrivacyBadge />
        </div>
      ) : (
        <div className="bg-[#18181b] border border-[#27272a] rounded-xl p-6 sm:p-8 space-y-6 shadow-xl">
          {/* Selected PDF Header */}
          <div className="flex items-center justify-between pb-4 border-b border-[#27272a]">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
                <FileSignature className="w-4 h-4" />
              </div>
              <div>
                <h4 className="font-semibold text-white text-xs sm:text-sm font-mono">{selectedFile.name}</h4>
                <p className="text-[11px] text-[#71717a] font-mono">
                  {formatBytes(selectedFile.size)} • {pageCount} page{pageCount > 1 ? 's' : ''} detected
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleReset}
              className="text-xs text-[#a1a1aa] hover:text-white underline cursor-pointer font-mono"
            >
              Change PDF
            </button>
          </div>

          {/* Interactive Signature Pad */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h5 className="text-[11px] font-bold uppercase tracking-wider text-[#a1a1aa] flex items-center gap-1.5 font-mono">
                <PenLine className="w-3.5 h-3.5 text-emerald-400" />
                1. Create Your Signature
              </h5>

              <div className="flex items-center gap-1 bg-[#09090b] p-1 rounded-lg border border-[#27272a]">
                {(
                  [
                    { id: 'draw', label: 'Draw', icon: PenLine },
                    { id: 'type', label: 'Type', icon: Type },
                    { id: 'upload', label: 'Upload', icon: Upload }
                  ] as const
                ).map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setSigMode(id);
                      if (id === 'draw') setSignatureDataUrl('');
                    }}
                    className={`px-2.5 py-1 rounded text-xs font-mono flex items-center gap-1.5 cursor-pointer transition-colors ${
                      sigMode === id
                        ? 'bg-indigo-600 text-white font-semibold'
                        : 'text-[#a1a1aa] hover:text-white'
                    }`}
                  >
                    <Icon className="w-3 h-3" />
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {sigMode === 'draw' && (
              <div className="space-y-2.5">
                <div className="relative rounded-lg border border-[#3f3f46] bg-white overflow-hidden">
                  <canvas
                    ref={padCanvasRef}
                    width={720}
                    height={200}
                    onPointerDown={handlePointerDown}
                    onPointerMove={handlePointerMove}
                    onPointerUp={handlePointerUp}
                    onPointerLeave={handlePointerUp}
                    className="w-full h-44 touch-none cursor-crosshair block"
                  />
                  {!signatureDataUrl && (
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-slate-400 text-xs font-mono">
                      Draw your signature here with mouse, trackpad, or touch
                    </div>
                  )}
                  <div className="pointer-events-none absolute bottom-4 left-6 right-6 border-b border-dashed border-slate-300" />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-mono text-[#a1a1aa]">Ink:</span>
                    {INK_COLORS.map((c) => (
                      <button
                        key={c.hex}
                        type="button"
                        title={c.label}
                        onClick={() => setInkColor(c.hex)}
                        style={{ backgroundColor: c.hex }}
                        className={`w-5 h-5 rounded-full border-2 cursor-pointer ${
                          inkColor === c.hex ? 'border-indigo-400 scale-110' : 'border-zinc-500'
                        }`}
                      />
                    ))}
                    <span className="text-[11px] font-mono text-[#a1a1aa] ml-2">Pen:</span>
                    {[2, 3, 5].map((w) => (
                      <button
                        key={w}
                        type="button"
                        onClick={() => setStrokeWidth(w)}
                        className={`px-2 py-0.5 rounded text-[10px] font-mono border cursor-pointer ${
                          strokeWidth === w
                            ? 'bg-indigo-600/20 border-indigo-500 text-indigo-300'
                            : 'bg-[#09090b] border-[#27272a] text-[#a1a1aa]'
                        }`}
                      >
                        {w === 2 ? 'Fine' : w === 3 ? 'Medium' : 'Bold'}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={clearPad}
                    className="inline-flex items-center gap-1.5 text-xs font-mono text-[#a1a1aa] hover:text-white px-2.5 py-1 rounded bg-[#09090b] border border-[#27272a] cursor-pointer"
                  >
                    <Eraser className="w-3.5 h-3.5" />
                    Clear Pad
                  </button>
                </div>
              </div>
            )}

            {sigMode === 'type' && (
              <div className="space-y-3">
                <input
                  type="text"
                  value={typedName}
                  onChange={(e) => setTypedName(e.target.value)}
                  placeholder="Type your full name (e.g. Alex Morgan)"
                  className="w-full bg-[#09090b] border border-[#27272a] focus:border-indigo-500 rounded-lg px-3.5 py-2.5 text-sm text-white focus:outline-none"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {TYPE_STYLES.map((style, idx) => (
                      <button
                        key={style.id}
                        type="button"
                        onClick={() => setTypedFontIdx(idx)}
                        className={`px-3 py-1 rounded text-xs font-mono border cursor-pointer ${
                          typedFontIdx === idx
                            ? 'bg-indigo-600 border-indigo-500 text-white'
                            : 'bg-[#09090b] border-[#27272a] text-[#a1a1aa]'
                        }`}
                      >
                        {style.label}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-2">
                    {INK_COLORS.map((c) => (
                      <button
                        key={c.hex}
                        type="button"
                        title={c.label}
                        onClick={() => setInkColor(c.hex)}
                        style={{ backgroundColor: c.hex }}
                        className={`w-5 h-5 rounded-full border-2 cursor-pointer ${
                          inkColor === c.hex ? 'border-indigo-400 scale-110' : 'border-zinc-500'
                        }`}
                      />
                    ))}
                  </div>
                </div>
                {signatureDataUrl && (
                  <div className="rounded-lg bg-white p-3 flex items-center justify-center border border-[#3f3f46]">
                    <img src={signatureDataUrl} alt="Typed signature preview" className="max-h-24 object-contain" />
                  </div>
                )}
              </div>
            )}

            {sigMode === 'upload' && (
              <div className="space-y-3">
                <label className="block p-5 rounded-lg bg-[#09090b] border border-dashed border-[#3f3f46] hover:border-indigo-500 text-center cursor-pointer transition-colors">
                  <Upload className="w-5 h-5 text-indigo-400 mx-auto mb-1.5" />
                  <span className="text-xs text-[#a1a1aa] font-mono">
                    Click to choose a PNG or JPG signature image
                  </span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleSignatureImageUpload}
                    className="hidden"
                  />
                </label>
                {signatureDataUrl && (
                  <div className="rounded-lg bg-white p-3 flex items-center justify-center border border-[#3f3f46]">
                    <img src={signatureDataUrl} alt="Uploaded signature preview" className="max-h-24 object-contain" />
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Placement & Page Options */}
          <div className="space-y-4 pt-2 border-t border-[#27272a]">
            <h5 className="text-[11px] font-bold uppercase tracking-wider text-[#a1a1aa] flex items-center gap-1.5 font-mono">
              <Sliders className="w-3.5 h-3.5 text-emerald-400" />
              2. Placement & Page Controls
            </h5>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-xs font-mono text-[#a1a1aa]">
                  Target Page (1 – {pageCount})
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={1}
                    max={pageCount}
                    value={targetPage}
                    onChange={(e) =>
                      setTargetPage(Math.max(1, Math.min(pageCount, parseInt(e.target.value, 10) || 1)))
                    }
                    className="w-24 bg-[#09090b] border border-[#27272a] focus:border-indigo-500 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none"
                  />
                  {pageCount > 1 && (
                    <button
                      type="button"
                      onClick={() => setTargetPage(pageCount)}
                      className="px-2.5 py-2 rounded-lg text-[11px] font-mono bg-[#09090b] border border-[#27272a] text-[#a1a1aa] hover:text-white cursor-pointer"
                    >
                      Last Page ({pageCount})
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-mono text-[#a1a1aa]">Signature Position</label>
                <select
                  value={placement}
                  onChange={(e) => setPlacement(e.target.value as PlacementPreset)}
                  className="w-full bg-[#09090b] border border-[#27272a] focus:border-indigo-500 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none"
                >
                  <option value="bottom-right">Bottom Right</option>
                  <option value="bottom-left">Bottom Left</option>
                  <option value="bottom-center">Bottom Center</option>
                  <option value="top-right">Top Right</option>
                  <option value="center">Page Center</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs font-mono">
                  <span className="text-[#a1a1aa]">Signature Width</span>
                  <span className="text-emerald-400 font-bold">{sigWidthPt} pt</span>
                </div>
                <input
                  type="range"
                  min="80"
                  max="320"
                  step="10"
                  value={sigWidthPt}
                  onChange={(e) => setSigWidthPt(parseInt(e.target.value, 10))}
                  className="w-full h-1.5 bg-[#09090b] rounded-lg appearance-none cursor-pointer accent-emerald-500"
                />
              </div>

              <div className="flex items-center justify-between p-3 rounded-lg bg-[#09090b] border border-[#27272a]">
                <span className="text-xs font-mono text-[#a1a1aa] flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-emerald-400" />
                  Stamp Signing Date
                </span>
                <button
                  type="button"
                  onClick={() => setIncludeDate(!includeDate)}
                  className={`px-2.5 py-1 rounded text-[11px] font-mono font-semibold border cursor-pointer transition-colors ${
                    includeDate
                      ? 'bg-emerald-600/20 border-emerald-500/40 text-emerald-300'
                      : 'bg-[#18181b] border-[#27272a] text-[#71717a]'
                  }`}
                >
                  {includeDate ? 'Enabled' : 'Off'}
                </button>
              </div>
            </div>
          </div>

          {error && (
            <div className="p-3.5 rounded-lg bg-rose-950/40 border border-rose-900/50 text-rose-300 text-xs">
              {error}
            </div>
          )}

          <div className="pt-2">
            <button
              type="button"
              onClick={handleSignPdf}
              disabled={!signatureDataUrl}
              className="w-full py-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 disabled:cursor-not-allowed text-white font-bold text-xs font-mono shadow-md shadow-emerald-600/25 flex items-center justify-center gap-2 cursor-pointer transition-all active:scale-[0.99]"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Sign Page {targetPage} &amp; Download PDF</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
