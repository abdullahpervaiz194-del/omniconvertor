import React, { useEffect, useRef, useState } from 'react';
import { UploadZone } from '../common/UploadZone';
import { ProcessingState } from '../common/ProcessingState';
import { ResultCard } from '../common/ResultCard';
import { PrivacyBadge } from '../common/PrivacyBadge';
import { ConverterConfig, ConversionResult, ProcessingProgress } from '../../types';
import { formatBytes, loadImageFromFile, sanitizeFileName } from '../../utils/fileUtils';
import { Sliders, CheckCircle2, ShieldAlert, Eye } from 'lucide-react';

interface WatermarkConfig {
  text: string;
  layout: 'tiled' | 'center';
  opacity: number;
  size: number;
  angle: number;
  color: string;
}

const PRESET_TEXTS = [
  'FOR VERIFICATION ONLY',
  'COPY — DO NOT DISTRIBUTE',
  'CONFIDENTIAL',
  'BANK KYC USE ONLY'
];

const INK_SWATCHES = [
  { label: 'White', value: '#ffffff' },
  { label: 'Dark Slate', value: '#0f172a' },
  { label: 'Crimson', value: '#ef4444' },
  { label: 'Indigo', value: '#6366f1' },
  { label: 'Amber', value: '#f59e0b' }
];

function renderWatermarkOnCanvas(
  canvas: HTMLCanvasElement,
  img: HTMLImageElement,
  cfg: WatermarkConfig
) {
  const w = img.naturalWidth || img.width || 800;
  const h = img.naturalHeight || img.height || 600;
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);

  const label = (cfg.text.trim() || 'FOR VERIFICATION ONLY').slice(0, 80);
  const scaleFactor = Math.max(0.55, Math.min(3.5, w / 900));
  const fontPx = Math.round(Math.max(12, Math.min(120, cfg.size)) * scaleFactor);

  ctx.save();
  ctx.globalAlpha = Math.max(0.05, Math.min(0.95, cfg.opacity));
  ctx.fillStyle = cfg.color || '#ffffff';
  ctx.font = `700 ${fontPx}px ui-sans-serif, system-ui, -apple-system, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
  ctx.shadowBlur = Math.max(2, Math.round(4 * scaleFactor));

  const rad = (cfg.angle * Math.PI) / 180;

  if (cfg.layout === 'center') {
    ctx.translate(w / 2, h / 2);
    ctx.rotate(rad);
    ctx.fillText(label, 0, 0);
  } else {
    const metrics = ctx.measureText(label);
    const stepX = Math.max(180 * scaleFactor, metrics.width + 85 * scaleFactor);
    const stepY = Math.max(100 * scaleFactor, fontPx * 3.3);
    const diag = Math.hypot(w, h);
    ctx.translate(w / 2, h / 2);
    ctx.rotate(rad);
    for (let y = -diag; y <= diag; y += stepY) {
      for (let x = -diag; x <= diag; x += stepX) {
        ctx.fillText(label, x, y);
      }
    }
  }

  ctx.restore();
}

export const WatermarkIdPhotosConverter: React.FC<{ config: ConverterConfig }> = ({ config }) => {
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const loadedImageRef = useRef<HTMLImageElement | null>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [imageReady, setImageReady] = useState<boolean>(false);
  const [text, setText] = useState<string>('FOR VERIFICATION ONLY');
  const [layout, setLayout] = useState<'tiled' | 'center'>('tiled');
  const [opacity, setOpacity] = useState<number>(0.35);
  const [size, setSize] = useState<number>(34);
  const [angle, setAngle] = useState<number>(-30);
  const [color, setColor] = useState<string>('#ffffff');
  const [outputFormat, setOutputFormat] = useState<'png' | 'jpeg'>('png');
  const [progress, setProgress] = useState<ProcessingProgress>({
    status: 'idle',
    percentage: 0,
    stageMessage: ''
  });
  const [result, setResult] = useState<ConversionResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedFile) {
      loadedImageRef.current = null;
      setImageReady(false);
      return;
    }
    let cancelled = false;
    loadImageFromFile(selectedFile)
      .then((img) => {
        if (cancelled) return;
        loadedImageRef.current = img;
        setImageReady(true);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err?.message || 'Could not decode image locally.');
      });
    return () => {
      cancelled = true;
    };
  }, [selectedFile]);

  useEffect(() => {
    if (!imageReady || !loadedImageRef.current || !previewCanvasRef.current) return;
    renderWatermarkOnCanvas(previewCanvasRef.current, loadedImageRef.current, {
      text,
      layout,
      opacity,
      size,
      angle,
      color
    });
  }, [imageReady, text, layout, opacity, size, angle, color]);

  const handleFilesSelected = (files: File[]) => {
    setSelectedFile(files[0]);
    setError(null);
    setResult(null);
  };

  const handleExport = async () => {
    if (!selectedFile) return;

    setProgress({
      status: 'converting',
      percentage: 45,
      stageMessage: 'Compositing anti-tamper watermark on local HTML5 canvas...'
    });
    setError(null);

    try {
      const img = loadedImageRef.current || (await loadImageFromFile(selectedFile));
      const exportCanvas = document.createElement('canvas');
      renderWatermarkOnCanvas(exportCanvas, img, {
        text,
        layout,
        opacity,
        size,
        angle,
        color
      });

      setProgress({
        status: 'building',
        percentage: 85,
        stageMessage: `Exporting protected ${outputFormat.toUpperCase()} image...`
      });

      const mime = outputFormat === 'png' ? 'image/png' : 'image/jpeg';
      const blob = await new Promise<Blob>((resolve, reject) => {
        exportCanvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error('Failed to export watermarked image.'))),
          mime,
          outputFormat === 'jpeg' ? 0.92 : undefined
        );
      });

      const lastDot = selectedFile.name.lastIndexOf('.');
      const base = lastDot !== -1 ? selectedFile.name.slice(0, lastDot) : selectedFile.name;
      const ext = outputFormat === 'png' ? '.png' : '.jpg';
      const fileName = `${sanitizeFileName(base)}-watermarked${ext}`;

      setResult({
        blob,
        fileName,
        fileSize: blob.size,
        originalSize: selectedFile.size,
        originalName: selectedFile.name,
        mimeType: mime,
        dimensions: { width: exportCanvas.width, height: exportCanvas.height }
      });

      setProgress({ status: 'complete', percentage: 100, stageMessage: 'Done!' });
    } catch (err: any) {
      console.error('Watermark export error:', err);
      setError(`Watermark failed: ${err?.message || 'Unable to process image.'}`);
      setProgress({ status: 'error', percentage: 0, stageMessage: 'Failed' });
    }
  };

  const handleReset = () => {
    setSelectedFile(null);
    setImageReady(false);
    setResult(null);
    setError(null);
    setProgress({ status: 'idle', percentage: 0, stageMessage: '' });
  };

  return (
    <div className="space-y-8 max-w-4xl mx-auto">
      {result ? (
        <ResultCard
          result={result}
          onReset={handleReset}
          toolId={config.id}
          fromFormat="IMAGE"
          toFormat={outputFormat.toUpperCase()}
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
            title="Drop your ID card, passport, or photo here"
            subtitle="Stamps tiled or diagonal security watermarks 100% offline in your browser."
            toolId={config.id}
          />
          <PrivacyBadge />
        </div>
      ) : (
        <div className="bg-[#18181b] border border-[#27272a] rounded-xl p-6 sm:p-8 space-y-6 shadow-xl">
          <div className="flex items-center justify-between pb-4 border-b border-[#27272a]">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
                <ShieldAlert className="w-4 h-4" />
              </div>
              <div>
                <h4 className="font-semibold text-white text-xs sm:text-sm font-mono">{selectedFile.name}</h4>
                <p className="text-[11px] text-[#71717a] font-mono">
                  {formatBytes(selectedFile.size)} • 100% Local Canvas (Zero Upload)
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleReset}
              className="text-xs text-[#a1a1aa] hover:text-white underline cursor-pointer font-mono"
            >
              Change photo
            </button>
          </div>

          {/* Live Canvas Preview */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-[11px] font-mono text-[#a1a1aa] uppercase">
              <span className="flex items-center gap-1.5 font-bold">
                <Eye className="w-3.5 h-3.5 text-indigo-400" />
                Live Local Watermark Preview
              </span>
              <span className="text-emerald-400">OFFLINE RENDER</span>
            </div>
            <div className="bg-[#09090b] border border-[#27272a] rounded-lg p-3 flex items-center justify-center max-h-[360px] overflow-hidden">
              <canvas
                ref={previewCanvasRef}
                className="max-h-[330px] max-w-full w-auto h-auto rounded shadow-md object-contain"
              />
            </div>
          </div>

          {/* Watermark Configuration */}
          <div className="space-y-4">
            <h5 className="text-[11px] font-bold uppercase tracking-wider text-[#a1a1aa] flex items-center gap-1.5 font-mono">
              <Sliders className="w-3.5 h-3.5 text-indigo-400" />
              Watermark Settings
            </h5>

            <div className="space-y-2">
              <label className="text-xs font-mono text-[#a1a1aa]">Watermark Text</label>
              <input
                type="text"
                maxLength={80}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="FOR VERIFICATION ONLY"
                className="w-full bg-[#09090b] border border-[#27272a] focus:border-indigo-500 rounded-lg px-3.5 py-2.5 text-xs text-white font-mono focus:outline-none"
              />
              <div className="flex flex-wrap gap-1.5">
                {PRESET_TEXTS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setText(preset)}
                    className={`text-[10px] font-mono px-2.5 py-1 rounded border transition-colors cursor-pointer ${
                      text === preset
                        ? 'bg-indigo-600/20 border-indigo-500/50 text-indigo-300'
                        : 'bg-[#09090b] border-[#27272a] text-[#a1a1aa] hover:text-white'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Layout */}
              <div className="space-y-2">
                <label className="text-xs font-mono text-[#a1a1aa]">Pattern Layout</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setLayout('tiled')}
                    className={`py-2 px-3 rounded-lg text-xs font-mono font-semibold border transition-all cursor-pointer ${
                      layout === 'tiled'
                        ? 'bg-indigo-600 border-indigo-500 text-white shadow-md shadow-indigo-600/30'
                        : 'bg-[#09090b] border-[#27272a] text-[#a1a1aa] hover:text-white'
                    }`}
                  >
                    Tiled Grid
                  </button>
                  <button
                    type="button"
                    onClick={() => setLayout('center')}
                    className={`py-2 px-3 rounded-lg text-xs font-mono font-semibold border transition-all cursor-pointer ${
                      layout === 'center'
                        ? 'bg-indigo-600 border-indigo-500 text-white shadow-md shadow-indigo-600/30'
                        : 'bg-[#09090b] border-[#27272a] text-[#a1a1aa] hover:text-white'
                    }`}
                  >
                    Single Center
                  </button>
                </div>
              </div>

              {/* Output Format */}
              <div className="space-y-2">
                <label className="text-xs font-mono text-[#a1a1aa]">Export Format</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setOutputFormat('png')}
                    className={`py-2 px-3 rounded-lg text-xs font-mono font-semibold border transition-all cursor-pointer ${
                      outputFormat === 'png'
                        ? 'bg-indigo-600 border-indigo-500 text-white shadow-md shadow-indigo-600/30'
                        : 'bg-[#09090b] border-[#27272a] text-[#a1a1aa] hover:text-white'
                    }`}
                  >
                    PNG (Lossless)
                  </button>
                  <button
                    type="button"
                    onClick={() => setOutputFormat('jpeg')}
                    className={`py-2 px-3 rounded-lg text-xs font-mono font-semibold border transition-all cursor-pointer ${
                      outputFormat === 'jpeg'
                        ? 'bg-indigo-600 border-indigo-500 text-white shadow-md shadow-indigo-600/30'
                        : 'bg-[#09090b] border-[#27272a] text-[#a1a1aa] hover:text-white'
                    }`}
                  >
                    JPG (Compact)
                  </button>
                </div>
              </div>

              {/* Opacity */}
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs font-mono">
                  <span className="text-[#a1a1aa]">Opacity</span>
                  <span className="text-indigo-400 font-bold">{Math.round(opacity * 100)}%</span>
                </div>
                <input
                  type="range"
                  min="0.1"
                  max="0.9"
                  step="0.05"
                  value={opacity}
                  onChange={(e) => setOpacity(parseFloat(e.target.value))}
                  className="w-full h-1.5 bg-[#09090b] rounded-lg appearance-none cursor-pointer accent-indigo-500"
                />
              </div>

              {/* Font Size */}
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs font-mono">
                  <span className="text-[#a1a1aa]">Font Size</span>
                  <span className="text-indigo-400 font-bold">{size}px</span>
                </div>
                <input
                  type="range"
                  min="16"
                  max="80"
                  step="2"
                  value={size}
                  onChange={(e) => setSize(parseInt(e.target.value, 10))}
                  className="w-full h-1.5 bg-[#09090b] rounded-lg appearance-none cursor-pointer accent-indigo-500"
                />
              </div>

              {/* Rotation Angle */}
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs font-mono">
                  <span className="text-[#a1a1aa]">Tilt Angle</span>
                  <span className="text-indigo-400 font-bold">{angle}°</span>
                </div>
                <input
                  type="range"
                  min="-60"
                  max="60"
                  step="5"
                  value={angle}
                  onChange={(e) => setAngle(parseInt(e.target.value, 10))}
                  className="w-full h-1.5 bg-[#09090b] rounded-lg appearance-none cursor-pointer accent-indigo-500"
                />
              </div>

              {/* Color Swatches */}
              <div className="space-y-1.5">
                <label className="text-xs font-mono text-[#a1a1aa] block">Ink Color</label>
                <div className="flex items-center gap-2">
                  {INK_SWATCHES.map((sw) => (
                    <button
                      key={sw.value}
                      type="button"
                      title={sw.label}
                      onClick={() => setColor(sw.value)}
                      style={{ backgroundColor: sw.value }}
                      className={`w-6 h-6 rounded-full border-2 cursor-pointer transition-transform ${
                        color.toLowerCase() === sw.value.toLowerCase()
                          ? 'border-indigo-400 scale-110 ring-2 ring-indigo-500/40'
                          : 'border-[#3f3f46]'
                      }`}
                    />
                  ))}
                  <input
                    type="color"
                    value={color}
                    onChange={(e) => setColor(e.target.value)}
                    aria-label="Custom watermark color"
                    className="w-7 h-7 rounded bg-transparent border border-[#27272a] cursor-pointer"
                  />
                </div>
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
              onClick={handleExport}
              className="w-full py-3 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs font-mono shadow-md shadow-indigo-600/30 flex items-center justify-center gap-2 cursor-pointer transition-all active:scale-[0.99]"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Export Watermarked {outputFormat.toUpperCase()}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
