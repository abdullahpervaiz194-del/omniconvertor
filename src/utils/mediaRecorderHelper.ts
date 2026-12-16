/**
 * Client-Side Media Processing Helper
 * Creates MP4 / WebM video streams using HTML5 Canvas, Web Audio API, and MediaRecorder
 */

export interface AudioToVideoOptions {
  visualizerType: 'bars' | 'wave' | 'circle' | 'artwork';
  backgroundImage?: HTMLImageElement | null;
  backgroundColor: string;
  accentColor: string;
  title: string;
  fps: number;
  width: number;
  height: number;
}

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

export async function convertAudioToVideo(
  audioFile: File,
  options: AudioToVideoOptions,
  onProgress?: (percent: number, message: string) => void
): Promise<Blob> {
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('MediaRecorder is not supported in this browser.');
  }

  onProgress?.(10, 'Decoding audio track...');
  const arrayBuffer = await audioFile.arrayBuffer();
  const AudioCtxCtor = window.AudioContext || (window as any).webkitAudioContext;
  const audioCtx = new AudioCtxCtor();
  if (audioCtx.state === 'suspended') {
    await audioCtx.resume();
  }
  const audioBuffer = await audioCtx.decodeAudioData(arrayBuffer.slice(0));

  const duration = audioBuffer.duration;
  const { width, height, fps, backgroundColor, accentColor, visualizerType, backgroundImage } = options;

  onProgress?.(30, 'Setting up video canvas & renderer...');

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Setup live audio for recording
  const dest = audioCtx.createMediaStreamDestination();
  const liveSource = audioCtx.createBufferSource();
  liveSource.buffer = audioBuffer;

  const analyser = audioCtx.createAnalyser();
  analyser.fftSize = 256;
  liveSource.connect(analyser);
  analyser.connect(dest);

  const canvasStream = canvas.captureStream(fps);
  const allTracks = [
    ...canvasStream.getVideoTracks(),
    ...dest.stream.getAudioTracks()
  ];
  const combinedStream = new MediaStream(allTracks);

  const mimeTypes = [
    'video/mp4;codecs=avc1,mp4a.40.2',
    'video/mp4',
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm'
  ];

  const selectedMimeType = mimeTypes.find((type) => MediaRecorder.isTypeSupported(type));

  const recorder = selectedMimeType
    ? new MediaRecorder(combinedStream, {
        mimeType: selectedMimeType,
        videoBitsPerSecond: 3000000
      })
    : new MediaRecorder(combinedStream);

  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  return new Promise((resolve, reject) => {
    const cleanup = () => {
      allTracks.forEach((t) => {
        try { t.stop(); } catch {}
      });
      if (audioCtx.state !== 'closed') {
        audioCtx.close().catch(() => {});
      }
    };

    recorder.onstop = () => {
      cleanup();
      const baseMime = (recorder.mimeType || selectedMimeType || 'video/mp4').split(';')[0];
      const outputBlob = new Blob(chunks, { type: baseMime });
      onProgress?.(100, 'Video generated successfully!');
      resolve(outputBlob);
    };

    recorder.onerror = (err) => {
      cleanup();
      reject(err);
    };

    recorder.start(100);
    liveSource.start(0);

    const startTime = performance.now();
    const totalDurationMs = Math.max(500, duration * 1000);
    const bufferLength = analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);
    let finished = false;

    const finishRecording = () => {
      if (finished) return;
      finished = true;
      setTimeout(() => {
        if (recorder.state !== 'inactive') {
          recorder.stop();
        }
      }, 300);
    };

    liveSource.onended = finishRecording;

    const draw = () => {
      if (finished) return;
      const elapsed = performance.now() - startTime;
      const progressPercent = Math.min(100, Math.round((elapsed / totalDurationMs) * 100));
      onProgress?.(
        30 + Math.round(progressPercent * 0.65),
        `Rendering video frame (${Math.round(elapsed / 1000)}s / ${Math.max(1, Math.round(duration))}s)...`
      );

      // Clear Canvas
      ctx.fillStyle = backgroundColor;
      ctx.fillRect(0, 0, width, height);

      if (backgroundImage) {
        ctx.save();
        ctx.globalAlpha = 0.4;
        ctx.drawImage(backgroundImage, 0, 0, width, height);
        ctx.restore();
      }

      ctx.fillStyle = '#FFFFFF';
      ctx.font = `bold ${Math.round(width * 0.035)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(options.title || audioFile.name.replace(/\.[^/.]+$/, ''), width / 2, height * 0.25);

      ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
      ctx.font = `${Math.round(width * 0.02)}px sans-serif`;
      ctx.fillText('OmniConvertor • Audio Visualizer', width / 2, height * 0.3);

      analyser.getByteFrequencyData(dataArray);

      if (visualizerType === 'wave') {
        ctx.beginPath();
        ctx.strokeStyle = accentColor;
        ctx.lineWidth = 4;
        const sliceWidth = width / bufferLength;
        let x = 0;
        for (let i = 0; i < bufferLength; i++) {
          const v = dataArray[i] / 128.0;
          const y = v * (height * 0.2) + height * 0.55;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
          x += sliceWidth;
        }
        ctx.stroke();
      } else if (visualizerType === 'circle') {
        const centerX = width / 2;
        const centerY = height * 0.6;
        const radius = Math.min(width, height) * 0.18;
        ctx.beginPath();
        ctx.arc(centerX, centerY, radius, 0, 2 * Math.PI);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
        ctx.lineWidth = 2;
        ctx.stroke();

        for (let i = 0; i < bufferLength; i += 2) {
          const rad = (i / bufferLength) * 2 * Math.PI;
          const barHeight = (dataArray[i] / 255) * 60;
          const x1 = centerX + Math.cos(rad) * radius;
          const y1 = centerY + Math.sin(rad) * radius;
          const x2 = centerX + Math.cos(rad) * (radius + barHeight);
          const y2 = centerY + Math.sin(rad) * (radius + barHeight);

          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.strokeStyle = accentColor;
          ctx.lineWidth = 3;
          ctx.stroke();
        }
      } else {
        const barWidth = (width * 0.8) / bufferLength;
        const startX = width * 0.1;
        for (let i = 0; i < bufferLength; i++) {
          const barHeight = (dataArray[i] / 255) * (height * 0.35);
          ctx.fillStyle = accentColor;
          ctx.fillRect(startX + i * barWidth, height * 0.75 - barHeight, barWidth - 2, barHeight);
        }
      }

      if (elapsed < totalDurationMs) {
        requestAnimationFrame(draw);
      } else {
        finishRecording();
      }
    };

    draw();
  });
}

/**
 * Transcodes MOV or any browser-playable video into universal MP4/WebM
 */
export async function transcodeMovToMp4(
  videoFile: File,
  targetWidth: number = 1280,
  targetHeight: number = 720,
  onProgress?: (percent: number, message: string) => void
): Promise<Blob> {
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('MediaRecorder is not supported in this browser.');
  }

  onProgress?.(10, 'Loading video stream...');
  const videoUrl = URL.createObjectURL(videoFile);
  const video = document.createElement('video');
  video.muted = false;
  video.playsInline = true;
  video.preload = 'auto';
  video.src = videoUrl;

  try {
    await new Promise<void>((resolve, reject) => {
      const cleanup = () => {
        video.removeEventListener('loadeddata', onReady);
        video.removeEventListener('loadedmetadata', onReady);
        video.removeEventListener('error', onErr);
        clearTimeout(timer);
      };
      const onReady = () => {
        cleanup();
        resolve();
      };
      const onErr = () => {
        cleanup();
        reject(new Error('Failed to parse video. The codec or container is unsupported by this browser.'));
      };
      const timer = setTimeout(() => {
        cleanup();
        if (video.readyState >= 1) resolve();
        else reject(new Error('Timed out while loading video stream.'));
      }, 10000);

      video.addEventListener('loadeddata', onReady);
      video.addEventListener('loadedmetadata', onReady);
      video.addEventListener('error', onErr);
      video.load();
    });
  } catch (err) {
    URL.revokeObjectURL(videoUrl);
    throw err;
  }

  const duration = await resolveVideoDuration(video);

  // Preserve original aspect ratio inside target bounding box
  const srcW = video.videoWidth || targetWidth;
  const srcH = video.videoHeight || targetHeight;
  const scale = Math.min(targetWidth / srcW, targetHeight / srcH, 1);
  const outW = Math.max(2, Math.round((srcW * scale) / 2) * 2);
  const outH = Math.max(2, Math.round((srcH * scale) / 2) * 2);

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d')!;

  onProgress?.(25, 'Configuring video encoder...');

  const canvasStream = canvas.captureStream(30);

  let audioCtx: AudioContext | null = null;
  let audioTracks: MediaStreamTrack[] = [];
  try {
    const AudioCtxCtor = window.AudioContext || (window as any).webkitAudioContext;
    if (AudioCtxCtor) {
      audioCtx = new AudioCtxCtor();
      if (audioCtx.state === 'suspended') {
        await audioCtx.resume();
      }
      const sourceNode = audioCtx.createMediaElementSource(video);
      const dest = audioCtx.createMediaStreamDestination();
      sourceNode.connect(dest);
      audioTracks = dest.stream.getAudioTracks();
    }
  } catch {
    // Proceed with video-only if audio graph capture isn't supported
  }

  const allTracks = [...canvasStream.getVideoTracks(), ...audioTracks];
  const combinedStream = new MediaStream(allTracks);

  const mimeTypes = [
    'video/mp4;codecs=avc1,mp4a.40.2',
    'video/mp4',
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm'
  ];
  const selectedMime = mimeTypes.find((t) => MediaRecorder.isTypeSupported(t));

  const recorder = selectedMime
    ? new MediaRecorder(combinedStream, {
        mimeType: selectedMime,
        videoBitsPerSecond: 3500000
      })
    : new MediaRecorder(combinedStream);

  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  return new Promise((resolve, reject) => {
    let finished = false;
    let rafId = 0;

    const cleanup = () => {
      cancelAnimationFrame(rafId);
      clearTimeout(safetyTimer);
      video.pause();
      video.removeAttribute('src');
      video.load();
      URL.revokeObjectURL(videoUrl);
      allTracks.forEach((t) => {
        try { t.stop(); } catch {}
      });
      if (audioCtx && audioCtx.state !== 'closed') {
        audioCtx.close().catch(() => {});
      }
    };

    const stopNow = () => {
      if (finished) return;
      finished = true;
      cancelAnimationFrame(rafId);
      clearTimeout(safetyTimer);
      if (recorder.state !== 'inactive') {
        recorder.stop();
      }
    };

    const safetyTimer = setTimeout(stopNow, Math.max(5000, duration * 1000 + 4000));

    recorder.onstop = () => {
      cleanup();
      const baseMime = (recorder.mimeType || selectedMime || 'video/mp4').split(';')[0];
      const outBlob = new Blob(chunks, { type: baseMime });
      onProgress?.(100, 'Video transcoding complete!');
      resolve(outBlob);
    };

    recorder.onerror = (e) => {
      cleanup();
      reject(e);
    };

    video.onended = stopNow;

    recorder.start(100);
    video.currentTime = 0;

    const startPlayback = async () => {
      try {
        await video.play();
      } catch {
        // Retry muted if browser autoplay policy blocks unmuted playback
        video.muted = true;
        await video.play();
      }
    };

    startPlayback().catch((playErr) => {
      cleanup();
      reject(new Error(`Could not play source video for transcoding: ${playErr?.message || playErr}`));
    });

    const updateFrame = () => {
      if (finished) return;
      if (video.ended || (Number.isFinite(duration) && duration > 0 && video.currentTime >= duration - 0.03)) {
        stopNow();
        return;
      }

      ctx.drawImage(video, 0, 0, outW, outH);
      const safeCur = Number.isFinite(video.currentTime) ? video.currentTime : 0;
      const percent = Math.min(99, Math.round(25 + (safeCur / Math.max(0.5, duration)) * 70));
      onProgress?.(
        percent,
        `Transcoding video frame (${safeCur.toFixed(1)}s / ${duration.toFixed(1)}s)...`
      );

      rafId = requestAnimationFrame(updateFrame);
    };

    rafId = requestAnimationFrame(updateFrame);
  });
}
