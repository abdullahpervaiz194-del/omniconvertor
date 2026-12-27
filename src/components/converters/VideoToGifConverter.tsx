import React, { useState, useRef, useEffect } from 'react';
import { UploadZone } from '../common/UploadZone';
import { ProcessingState } from '../common/ProcessingState';
import { ResultCard } from '../common/ResultCard';
import { PrivacyBadge } from '../common/PrivacyBadge';
import { ConverterConfig, ConversionResult, ProcessingProgress } from '../../types';
import { replaceExtension, formatBytes } from '../../utils/fileUtils';
import { GifEncoder } from '../../utils/gifEncoder';
import { Film, CheckCircle2, Sliders, AlertTriangle, Lock, Crown } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

/**
 * Resolves real video duration even for MediaRecorder WebM files whose initial
 * `video.duration` reports `Infinity` in Chromium browsers.
 */
async function resolveVideoDuration(video: HTMLVideoElement): Promise<number> {
  if (Number.isFinite(video.duration) && video.duration > 0) {
    return video.duration;
  }

  return new Promise<number>((resolve) => {
    let settled = false;
    const finish = (dur: number) => {
      if (settled) return;
      settled = true;
      video.removeEventListener('durationchange', onUpdate);
      video.removeEventListener('timeupdate', onUpdate);
      video.removeEventListener('seeked', onUpdate);
      clearTimeout(timer);
      const safeDur = Number.isFinite(dur) && dur > 0 ? dur : 3;
      try {
        video.currentTime = 0;
      } catch {}
      resolve(safeDur);
    };

    const onUpdate = () => {
      if (Number.isFinite(video.duration) && video.duration > 0) {
        finish(video.duration);
      }
    };

    const timer = setTimeout(() => {
      finish(Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 3);
    }, 1500);

    video.addEventListener('durationchange', onUpdate);
    video.addEventListener('timeupdate', onUpdate);
    video.addEventListener('seeked', onUpdate);

    try {
      video.currentTime = 1e7;
    } catch {
      finish(3);
    }
  });
}

/**
 * Seeks an HTMLVideoElement reliably without deadlocking if already at targetTime.
 */
async function seekVideoTo(video: HTMLVideoElement, targetTime: number): Promise<void> {
  const safeDuration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : targetTime + 0.1;
  const clamped = Math.max(0, Math.min(targetTime, Math.max(0, safeDuration - 0.02)));

  if (Math.abs(video.currentTime - clamped) < 0.005 && video.readyState >= 2) {
    await new Promise<void>((r) => requestAnimationFrame(() => r()));
    return;
  }

  await new Promise<void>((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      video.removeEventListener('seeked', onSeeked);
      clearTimeout(timeout);
      requestAnimationFrame(() => resolve());
    };

    const onSeeked = () => finish();
    const timeout = setTimeout(finish, 2000);

    video.addEventListener('seeked', onSeeked);
    video.currentTime = clamped;
  });
}

export const VideoToGifConverter: React.FC<{ config: ConverterConfig }> = ({ config }) => {
  const { planLimits, setProModalOpen } = useAuth();
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [duration, setDuration] = useState<number>(0);
  const [startTime, setStartTime] = useState<number>(0);
  const [endTime, setEndTime] = useState<number>(5);
  const [gifWidth, setGifWidth] = useState<number>(480);
  const [fps, setFps] = useState<number>(10);
  const [progress, setProgress] = useState<ProcessingProgress>({
    status: 'idle',
    percentage: 0,
    stageMessage: ''
  });
  const [result, setResult] = useState<ConversionResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    return () => {
      if (videoUrl) URL.revokeObjectURL(videoUrl);
    };
  }, [videoUrl]);

  const handleFilesSelected = (files: File[]) => {
    if (videoUrl) URL.revokeObjectURL(videoUrl);
    const file = files[0];
    const url = URL.createObjectURL(file);
    setSelectedFile(file);
    setVideoUrl(url);
    setDuration(0);
    setStartTime(0);
    setEndTime(5);
    setError(null);
    setResult(null);
  };

  const handleLoadedMetadata = async () => {
    if (!videoRef.current) return;
    const dur = await resolveVideoDuration(videoRef.current);
    const roundedDur = Math.max(0.5, Number(dur.toFixed(1)));
    setDuration(roundedDur);
    setStartTime(0);
    setEndTime(Math.min(roundedDur, 6));
  };

  const handleConvert = async () => {
    if (!selectedFile || !videoUrl) return;

    setProgress({
      status: 'reading',
      percentage: 5,
      stageMessage: 'Loading video stream for frame extraction...'
    });
    setError(null);

    // Use a dedicated offscreen video element so Switching to <ProcessingState>
    // never unmounts the video being decoded!
    const workVideo = document.createElement('video');
    workVideo.muted = true;
    workVideo.playsInline = true;
    workVideo.preload = 'auto';
    workVideo.crossOrigin = 'anonymous';
    workVideo.src = videoUrl;

    try {
      await new Promise<void>((resolve, reject) => {
        const onReady = () => {
          cleanup();
          resolve();
        };
        const onError = () => {
          cleanup();
          reject(new Error('Browser could not decode this video format or codec.'));
        };
        const timer = setTimeout(() => {
          cleanup();
          if (workVideo.readyState >= 1) resolve();
          else reject(new Error('Timed out while loading video frames.'));
        }, 10000);
        const cleanup = () => {
          workVideo.removeEventListener('loadeddata', onReady);
          workVideo.removeEventListener('canplay', onReady);
          workVideo.removeEventListener('error', onError);
          clearTimeout(timer);
        };

        workVideo.addEventListener('loadeddata', onReady);
        workVideo.addEventListener('canplay', onReady);
        workVideo.addEventListener('error', onError);
        workVideo.load();
      });

      const resolvedDuration = await resolveVideoDuration(workVideo);
      const effectiveStart = Math.max(0, Math.min(startTime, Math.max(0, resolvedDuration - 0.2)));
      const effectiveEnd = Math.max(
        effectiveStart + 0.2,
        Math.min(endTime > effectiveStart ? endTime : resolvedDuration, resolvedDuration)
      );
      const effectiveFps = Math.min(fps, planLimits.maxGifFps);
      const effectiveGifWidth = Math.min(gifWidth, planLimits.maxGifWidth);
      const clipDuration = Math.max(0.2, effectiveEnd - effectiveStart);
      const totalFrames = Math.max(2, Math.min(300, Math.round(clipDuration * effectiveFps)));

      setProgress({
        status: 'reading',
        percentage: 10,
        stageMessage: `Preparing to capture ${totalFrames} frames...`
      });

      const srcWidth = workVideo.videoWidth || 640;
      const srcHeight = workVideo.videoHeight || 360;
      const videoAspect = srcWidth / srcHeight;
      const width = Math.max(2, Math.min(effectiveGifWidth, srcWidth > 0 ? Math.max(effectiveGifWidth, 64) : effectiveGifWidth));
      const height = Math.max(2, Math.round(width / videoAspect / 2) * 2);

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) throw new Error('Could not initialize 2D canvas context.');

      const encoder = new GifEncoder(width, height);
      const frameInterval = clipDuration / totalFrames;
      const delayMs = Math.round(1000 / effectiveFps);

      for (let frameIdx = 0; frameIdx < totalFrames; frameIdx++) {
        const targetSec = effectiveStart + frameIdx * frameInterval;
        await seekVideoTo(workVideo, targetSec);

        // Fill black background first to avoid any transparency artifacts
        ctx.fillStyle = '#000000';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(workVideo, 0, 0, width, height);
        const imgData = ctx.getImageData(0, 0, width, height);

        encoder.addFrame({
          data: imgData.data,
          width,
          height,
          delayMs
        });

        const pct = Math.round(10 + ((frameIdx + 1) / totalFrames) * 82);
        setProgress({
          status: 'converting',
          percentage: pct,
          stageMessage: `Encoding GIF frame ${frameIdx + 1} of ${totalFrames}...`
        });

        // Yield to UI thread so progress bar updates smoothly
        await new Promise<void>((r) => setTimeout(r, 0));
      }

      setProgress({
        status: 'building',
        percentage: 95,
        stageMessage: 'Compiling animated GIF file...'
      });

      const gifBlob = encoder.finish();
      if (gifBlob.size < 64) {
        throw new Error('Generated GIF was unexpectedly empty.');
      }

      const outputName = replaceExtension(selectedFile.name, '.gif');

      setResult({
        blob: gifBlob,
        fileName: outputName,
        fileSize: gifBlob.size,
        originalSize: selectedFile.size,
        originalName: selectedFile.name,
        mimeType: 'image/gif',
        dimensions: { width, height }
      });

      setProgress({ status: 'complete', percentage: 100, stageMessage: 'Done!' });
    } catch (err: any) {
      console.error('Video to GIF error:', err);
      setError(`GIF creation failed: ${err.message || 'Frame rendering error'}`);
      setProgress({ status: 'error', percentage: 0, stageMessage: 'Failed' });
    } finally {
      workVideo.pause();
      workVideo.removeAttribute('src');
      workVideo.load();
    }
  };

  const handleReset = () => {
    if (videoUrl) URL.revokeObjectURL(videoUrl);
    setSelectedFile(null);
    setVideoUrl(null);
    setDuration(0);
    setResult(null);
    setError(null);
    setProgress({ status: 'idle', percentage: 0, stageMessage: '' });
  };

  const safeMaxDuration = duration > 0 ? duration : 10;
  const clipLength = Math.max(0.2, Number((endTime - startTime).toFixed(1)));

  return (
    <div className="space-y-8 max-w-4xl mx-auto">
      {result ? (
        <ResultCard
          result={result}
          onReset={handleReset}
          toolId={config.id}
          fromFormat={config.fromFormat}
          toFormat={config.toFormat}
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
            title="Drop your Video file here"
            subtitle="Converts video moments into animated GIFs with custom trim and FPS controls."
            toolId={config.id}
          />
          <PrivacyBadge />
        </div>
      ) : (
        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 space-y-6 shadow-xl">
          <div className="flex items-center justify-between pb-6 border-b border-slate-800">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400">
                <Film className="w-5 h-5" />
              </div>
              <div>
                <h4 className="font-semibold text-white text-sm sm:text-base font-mono">{selectedFile.name}</h4>
                <p className="text-xs text-slate-400">
                  {formatBytes(selectedFile.size)} • Duration: {duration > 0 ? `${duration.toFixed(1)}s` : 'Detecting...'}
                </p>
              </div>
            </div>
            <button
              onClick={handleReset}
              className="text-xs text-slate-400 hover:text-slate-200 underline cursor-pointer"
            >
              Choose different file
            </button>
          </div>

          {/* Video Preview Player */}
          {videoUrl && (
            <div className="rounded-2xl overflow-hidden bg-black border border-slate-800 flex justify-center max-h-[300px]">
              <video
                ref={videoRef}
                src={videoUrl}
                controls
                playsInline
                onLoadedMetadata={handleLoadedMetadata}
                className="max-h-[300px] w-auto"
              />
            </div>
          )}

          {/* Trimming Controls */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h5 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2">
                <Sliders className="w-3.5 h-3.5 text-amber-400" />
                Clip Scrubber & Trim Range
              </h5>
              <span className="text-xs font-mono font-bold text-amber-400 bg-amber-950/60 border border-amber-800 px-2 py-0.5 rounded-md">
                Selected Clip: {clipLength}s ({Math.max(2, Math.round(clipLength * fps))} frames)
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-300">Start Time</span>
                  <span className="font-mono text-slate-400">{startTime.toFixed(1)}s</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max={Math.max(0, Number((endTime - 0.2).toFixed(1)))}
                  step="0.1"
                  value={startTime}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    setStartTime(val);
                    if (videoRef.current) videoRef.current.currentTime = val;
                  }}
                  className="w-full h-2 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-amber-500"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-300">End Time</span>
                  <span className="font-mono text-slate-400">{endTime.toFixed(1)}s</span>
                </div>
                <input
                  type="range"
                  min={Math.min(safeMaxDuration, Number((startTime + 0.2).toFixed(1)))}
                  max={safeMaxDuration}
                  step="0.1"
                  value={Math.min(endTime, safeMaxDuration)}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    setEndTime(val);
                    if (videoRef.current) videoRef.current.currentTime = val;
                  }}
                  className="w-full h-2 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-amber-500"
                />
              </div>
            </div>

            {clipLength > 10 && (
              <div className="p-3 rounded-xl bg-amber-950/40 border border-amber-800 text-amber-300 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>Tip: Clips under 8-10 seconds generate smaller, faster-loading GIF files.</span>
              </div>
            )}
          </div>

          {/* Resolution & FPS */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-800">
            <div className="space-y-2">
              <label className="text-xs font-medium text-slate-300 flex items-center justify-between">
                <span>GIF Width Resolution</span>
                <span className="text-[10px] font-mono text-slate-400">Max: {planLimits.maxGifWidth}px</span>
              </label>
              <div className="grid grid-cols-3 gap-2">
                {[320, 480, 640].map((w) => {
                  const locked = w > planLimits.maxGifWidth;
                  return (
                    <button
                      key={w}
                      type="button"
                      onClick={() => {
                        if (locked) {
                          setError('640px HD GIF export requires Pro Monthly or Pro Lifetime Access.');
                          setProModalOpen(true);
                          return;
                        }
                        setError(null);
                        setGifWidth(w);
                      }}
                      className={`py-2 px-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer flex items-center justify-center gap-1 ${
                        locked
                          ? 'bg-slate-900/70 border-slate-700/70 text-slate-500 hover:border-amber-500/50 hover:text-amber-300'
                          : gifWidth === w
                          ? 'bg-amber-600 border-amber-500 text-white shadow-md'
                          : 'bg-slate-800 border-slate-700 text-slate-300'
                      }`}
                    >
                      {locked && <Lock className="w-3 h-3 text-amber-400" />}
                      <span>{w}px</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-medium text-slate-300 flex items-center justify-between">
                <span>Frame Rate (FPS)</span>
                <span className="text-[10px] font-mono text-slate-400">Max: {planLimits.maxGifFps} FPS</span>
              </label>
              <div className="grid grid-cols-4 gap-1.5">
                {[10, 15, 20, 24].map((f) => {
                  const locked = f > planLimits.maxGifFps;
                  return (
                    <button
                      key={f}
                      type="button"
                      onClick={() => {
                        if (locked) {
                          setError(
                            f === 24
                              ? '24 FPS smooth GIF export requires Pro Lifetime Access ($49 one-time).'
                              : '20 FPS GIF export requires Pro Monthly or Pro Lifetime Access.'
                          );
                          setProModalOpen(true);
                          return;
                        }
                        setError(null);
                        setFps(f);
                      }}
                      className={`py-2 px-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer flex flex-col items-center justify-center gap-0.5 ${
                        locked
                          ? 'bg-slate-900/70 border-slate-700/70 text-slate-500 hover:border-amber-500/50 hover:text-amber-300'
                          : fps === f
                          ? 'bg-amber-600 border-amber-500 text-white shadow-md'
                          : 'bg-slate-800 border-slate-700 text-slate-300'
                      }`}
                    >
                      <span className="flex items-center gap-0.5">
                        {locked && (f === 24 ? <Crown className="w-2.5 h-2.5 text-amber-400" /> : <Lock className="w-2.5 h-2.5 text-amber-400" />)}
                        <span>{f}</span>
                      </span>
                      {locked && (
                        <span className="text-[8px] font-mono text-amber-400 leading-none">
                          {f === 24 ? 'Lifetime' : 'Pro'}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {error && (
            <div className="p-4 rounded-xl bg-rose-950/50 border border-rose-800 text-rose-300 text-xs">
              {error}
            </div>
          )}

          <div className="pt-4">
            <button
              onClick={handleConvert}
              className="w-full py-3.5 rounded-xl bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 text-white font-bold text-sm shadow-lg shadow-amber-600/30 flex items-center justify-center gap-2 cursor-pointer transition-all active:scale-[0.99]"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Generate Animated GIF ({clipLength}s @ {fps} FPS)</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
