import React, { useEffect, useState } from 'react';
import { UploadZone } from '../common/UploadZone';
import { ProcessingState } from '../common/ProcessingState';
import { ResultCard } from '../common/ResultCard';
import { PrivacyBadge } from '../common/PrivacyBadge';
import { ConverterConfig, ConversionResult, ProcessingProgress } from '../../types';
import { replaceExtension, formatBytes, loadImageFromFile } from '../../utils/fileUtils';
import { Sliders, CheckCircle2, FileImage, RotateCw } from 'lucide-react';

export const JpgToPngConverter: React.FC<{ config: ConverterConfig }> = ({ config }) => {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewSrc, setPreviewSrc] = useState<string>('');
  const [naturalDims, setNaturalDims] = useState<{ width: number; height: number } | null>(null);
  const [scalePercent, setScalePercent] = useState<number>(100);
  const [rotation, setRotation] = useState<0 | 90 | 180 | 270>(0);
  const [progress, setProgress] = useState<ProcessingProgress>({
    status: 'idle',
    percentage: 0,
    stageMessage: ''
  });
  const [result, setResult] = useState<ConversionResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedFile) {
      setPreviewSrc('');
      setNaturalDims(null);
      return;
    }
    const url = URL.createObjectURL(selectedFile);
    setPreviewSrc(url);
    loadImageFromFile(selectedFile)
      .then((img) => {
        setNaturalDims({
          width: img.naturalWidth || img.width,
          height: img.naturalHeight || img.height
        });
      })
      .catch(() => setNaturalDims(null));

    return () => URL.revokeObjectURL(url);
  }, [selectedFile]);

  const handleFilesSelected = (files: File[]) => {
    setSelectedFile(files[0]);
    setError(null);
    setResult(null);
  };

  const handleConvert = async () => {
    if (!selectedFile) return;

    setProgress({
      status: 'reading',
      percentage: 25,
      stageMessage: 'Decoding JPEG bitstream locally...'
    });
    setError(null);

    try {
      const img = await loadImageFromFile(selectedFile);
      const srcW = img.naturalWidth || img.width;
      const srcH = img.naturalHeight || img.height;
      const factor = Math.max(0.1, Math.min(2, scalePercent / 100));
      const scaledW = Math.max(1, Math.round(srcW * factor));
      const scaledH = Math.max(1, Math.round(srcH * factor));
      const swapped = rotation === 90 || rotation === 270;

      setProgress({
        status: 'converting',
        percentage: 60,
        stageMessage: 'Rendering lossless RGBA pixel buffer...'
      });

      const canvas = document.createElement('canvas');
      canvas.width = swapped ? scaledH : scaledW;
      canvas.height = swapped ? scaledW : scaledH;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D context is unavailable.');

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.save();
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate((rotation * Math.PI) / 180);
      ctx.drawImage(img, -scaledW / 2, -scaledH / 2, scaledW, scaledH);
      ctx.restore();

      setProgress({
        status: 'building',
        percentage: 90,
        stageMessage: 'Encoding genuine lossless PNG binary...'
      });

      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error('PNG export failed in browser canvas.'))),
          'image/png'
        );
      });

      const outputName = replaceExtension(selectedFile.name, '.png');

      setResult({
        blob,
        fileName: outputName,
        fileSize: blob.size,
        originalSize: selectedFile.size,
        originalName: selectedFile.name,
        mimeType: 'image/png',
        dimensions: { width: canvas.width, height: canvas.height }
      });

      setProgress({ status: 'complete', percentage: 100, stageMessage: 'Done!' });
    } catch (err: any) {
      console.error('JPG to PNG conversion error:', err);
      setError(`Conversion failed: ${err?.message || 'Corrupt or unreadable JPG image.'}`);
      setProgress({ status: 'error', percentage: 0, stageMessage: 'Failed' });
    }
  };

  const handleReset = () => {
    setSelectedFile(null);
    setResult(null);
    setError(null);
    setScalePercent(100);
    setRotation(0);
    setProgress({ status: 'idle', percentage: 0, stageMessage: '' });
  };

  const outW = naturalDims
    ? Math.max(1, Math.round((rotation === 90 || rotation === 270 ? naturalDims.height : naturalDims.width) * (scalePercent / 100)))
    : null;
  const outH = naturalDims
    ? Math.max(1, Math.round((rotation === 90 || rotation === 270 ? naturalDims.width : naturalDims.height) * (scalePercent / 100)))
    : null;

  return (
    <div className="space-y-8 max-w-4xl mx-auto">
      {result ? (
        <ResultCard
          result={result}
          onReset={handleReset}
          toolId={config.id}
          fromFormat="JPG"
          toFormat="PNG"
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
            title="Drop your JPG / JPEG image here"
            subtitle="Converts .jpg, .jpeg, and .jfif photos into lossless PNG images locally."
            toolId={config.id}
          />
          <PrivacyBadge />
        </div>
      ) : (
        <div className="bg-[#18181b] border border-[#27272a] rounded-xl p-6 sm:p-8 space-y-6 shadow-xl">
          <div className="flex items-center justify-between pb-4 border-b border-[#27272a]">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400">
                <FileImage className="w-4 h-4" />
              </div>
              <div>
                <h4 className="font-semibold text-white text-xs sm:text-sm font-mono">{selectedFile.name}</h4>
                <p className="text-[11px] text-[#71717a] font-mono">
                  {formatBytes(selectedFile.size)}
                  {naturalDims ? ` • ${naturalDims.width} × ${naturalDims.height}px` : ''}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleReset}
              className="text-xs text-[#a1a1aa] hover:text-white underline cursor-pointer font-mono"
            >
              Change file
            </button>
          </div>

          {previewSrc && (
            <div className="bg-[#09090b] border border-[#27272a] rounded-lg p-4 flex items-center justify-center max-h-[260px] overflow-hidden">
              <img
                src={previewSrc}
                alt="Source JPG preview"
                style={{ transform: `rotate(${rotation}deg)` }}
                className="max-h-[220px] w-auto object-contain rounded transition-transform duration-200"
              />
            </div>
          )}

          <div className="space-y-4">
            <h5 className="text-[11px] font-bold uppercase tracking-wider text-[#a1a1aa] flex items-center gap-1.5 font-mono">
              <Sliders className="w-3.5 h-3.5 text-indigo-400" />
              Lossless PNG Options
            </h5>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2 p-4 rounded-lg bg-[#09090b] border border-[#27272a]">
                <div className="flex justify-between text-xs font-mono">
                  <span className="text-[#a1a1aa]">Output Scale</span>
                  <span className="text-indigo-400 font-bold">
                    {scalePercent}%{outW && outH ? ` (${outW}×${outH}px)` : ''}
                  </span>
                </div>
                <input
                  type="range"
                  min="25"
                  max="200"
                  step="5"
                  value={scalePercent}
                  onChange={(e) => setScalePercent(parseInt(e.target.value, 10))}
                  className="w-full h-1.5 bg-[#18181b] rounded-lg appearance-none cursor-pointer accent-indigo-500"
                />
                <div className="flex justify-between text-[10px] text-[#71717a] font-mono">
                  <span>25%</span>
                  <span>100% Native</span>
                  <span>200%</span>
                </div>
              </div>

              <div className="space-y-2 p-4 rounded-lg bg-[#09090b] border border-[#27272a]">
                <label className="text-xs font-mono text-[#a1a1aa] flex items-center gap-1.5">
                  <RotateCw className="w-3.5 h-3.5 text-indigo-400" />
                  Orientation Rotation
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {([0, 90, 180, 270] as const).map((deg) => (
                    <button
                      key={deg}
                      type="button"
                      onClick={() => setRotation(deg)}
                      className={`py-2 rounded-lg text-xs font-mono font-semibold border transition-all cursor-pointer ${
                        rotation === deg
                          ? 'bg-indigo-600 border-indigo-500 text-white shadow-md shadow-indigo-600/30'
                          : 'bg-[#18181b] border-[#27272a] text-[#a1a1aa] hover:text-white'
                      }`}
                    >
                      {deg}°
                    </button>
                  ))}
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
              onClick={handleConvert}
              className="w-full py-3 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs font-mono shadow-md shadow-indigo-600/30 flex items-center justify-center gap-2 cursor-pointer transition-all active:scale-[0.99]"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Convert to Lossless PNG</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
