/**
 * Interactive Sample File Generators
 * Generates valid, standards-compliant sample assets in-browser for all 12 converters.
 */

import { jsPDF } from 'jspdf';
import * as XLSX from 'xlsx';
import {
  Document,
  Paragraph,
  TextRun,
  HeadingLevel,
  Table,
  TableRow,
  TableCell,
  WidthType,
  Packer
} from 'docx';

// 1. Create a rich Sample Canvas Image
export async function createSampleImageBlob(
  text: string = 'OmniConvertor Sample',
  type: 'image/png' | 'image/webp' | 'image/jpeg' = 'image/png',
  width: number = 800,
  height: number = 600
): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas not supported');

  // Background Gradient
  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, '#4f46e5');
  grad.addColorStop(0.5, '#7c3aed');
  grad.addColorStop(1, '#db2777');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Geometric shapes
  ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
  ctx.beginPath();
  ctx.arc(width * 0.2, height * 0.3, 120, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.arc(width * 0.8, height * 0.7, 180, 0, Math.PI * 2);
  ctx.fill();

  // Decorative grid lines
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.lineWidth = 2;
  for (let x = 0; x < width; x += 40) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }

  // Text Box (start fresh path so roundRect does not join previous grid lines)
  ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(width * 0.1, height * 0.35, width * 0.8, height * 0.3, 16);
    ctx.fill();
  } else {
    ctx.fillRect(width * 0.1, height * 0.35, width * 0.8, height * 0.3);
  }

  // Typography
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(text, width / 2, height / 2 - 10);

  ctx.fillStyle = '#a5b4fc';
  ctx.font = '18px monospace';
  ctx.fillText('Interactive In-Browser Sample Asset', width / 2, height / 2 + 30);

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to generate image blob'));
    }, type, 0.95);
  });
}

// 1b. Create a clean, flat-color Sample PNG Logo (ideal for PNG to SVG vectorization)
export async function createSampleLogoPngBlob(): Promise<Blob> {
  const width = 400;
  const height = 300;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas not supported');

  // Flat dark background
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, width, height);

  // Clean geometric icon badge (solid colors trace cleanly into crisp SVG paths)
  ctx.fillStyle = '#4f46e5';
  ctx.beginPath();
  ctx.arc(200, 125, 76, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#f97316';
  ctx.beginPath();
  ctx.moveTo(212, 68);
  ctx.lineTo(164, 134);
  ctx.lineTo(198, 134);
  ctx.lineTo(186, 184);
  ctx.lineTo(238, 114);
  ctx.lineTo(202, 114);
  ctx.closePath();
  ctx.fill();

  // Accent bar
  ctx.fillStyle = '#10b981';
  ctx.fillRect(110, 224, 180, 14);

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to generate sample PNG logo'));
    }, 'image/png');
  });
}

// 2. Create Sample SVG Blob
export function createSampleSvgBlob(): Blob {
  const svgContent = `<?xml version="1.0" encoding="UTF-8"?>
<svg width="800" height="600" viewBox="0 0 800 600" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="grad1" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" style="stop-color:#6366f1;stop-opacity:1" />
      <stop offset="50%" style="stop-color:#a855f7;stop-opacity:1" />
      <stop offset="100%" style="stop-color:#ec4899;stop-opacity:1" />
    </linearGradient>
    <filter id="shadow" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx="0" dy="8" stdDeviation="12" flood-color="#000" flood-opacity="0.5"/>
    </filter>
  </defs>

  <rect width="800" height="600" rx="24" fill="url(#grad1)" />

  <circle cx="160" cy="140" r="80" fill="rgba(255,255,255,0.18)" />
  <circle cx="680" cy="460" r="120" fill="rgba(255,255,255,0.12)" />
  <polygon points="400,60 480,180 320,180" fill="rgba(255,255,255,0.22)" />

  <!-- Central Badge -->
  <g filter="url(#shadow)">
    <rect x="120" y="200" width="560" height="200" rx="16" fill="#0f172a" opacity="0.92" />
    <text x="400" y="280" fill="#38bdf8" font-size="32" font-weight="bold" font-family="monospace" text-anchor="middle">
      OmniConvertor Vector Logo
    </text>
    <text x="400" y="325" fill="#e2e8f0" font-size="18" font-family="sans-serif" text-anchor="middle">
      Scalable 2D Vector Graphic with Alpha Transparency
    </text>
    <circle cx="400" cy="360" r="8" fill="#4ade80" />
  </g>
</svg>`;

  return new Blob([svgContent], { type: 'image/svg+xml' });
}

// 3. Create Sample PDF Blob
export function createSamplePdfBlob(): Blob {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  // Header Banner
  doc.setFillColor(30, 27, 75);
  doc.rect(0, 0, 210, 40, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(20);
  doc.text('OmniConvertor Sample Document', 20, 22);

  doc.setFontSize(10);
  doc.setTextColor(199, 210, 254);
  doc.text('Client-Side Extraction & Document Verification Benchmark', 20, 32);

  // Body content
  doc.setTextColor(30, 41, 59);
  doc.setFontSize(14);
  doc.text('Executive Summary', 20, 55);

  doc.setFontSize(10);
  doc.setTextColor(71, 85, 105);
  const summary =
    'This test document is generated locally to demonstrate real-time in-browser PDF parsing, ' +
    'text layer reconstruction, table analysis, and high-fidelity Word conversion without transmitting ' +
    'any bytes to external third-party cloud servers.';
  doc.text(doc.splitTextToSize(summary, 170), 20, 65);

  // Key Metrics Table Header
  doc.setFillColor(241, 245, 249);
  doc.rect(20, 90, 170, 10, 'F');
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(10);
  doc.text('Metric / Benchmark', 25, 96);
  doc.text('Status', 110, 96);
  doc.text('Latency', 150, 96);

  // Table rows
  const rows = [
    ['Client WASM Engine', 'Active', '12 ms'],
    ['Memory Footprint', 'Optimized', '4.2 MB'],
    ['Privacy Compliance', '100% Zero-Cloud', '0 ms']
  ];

  let y = 108;
  rows.forEach((row) => {
    doc.setTextColor(51, 65, 85);
    doc.text(row[0], 25, y);
    doc.setTextColor(16, 185, 129);
    doc.text(row[1], 110, y);
    doc.setTextColor(99, 102, 241);
    doc.text(row[2], 150, y);
    y += 10;
  });

  // Footer
  doc.setFontSize(8);
  doc.setTextColor(148, 163, 184);
  doc.text('Generated via OmniConvertor • 100% Client-Side Engine', 20, 280);

  return doc.output('blob');
}

// 3b. Create a genuine, standards-compliant Sample Word (.docx) ZIP Blob
export async function createSampleDocxBlob(): Promise<Blob> {
  const doc = new Document({
    sections: [
      {
        properties: {},
        children: [
          new Paragraph({
            text: 'OmniConvertor Project Brief',
            heading: HeadingLevel.HEADING_1,
            spacing: { after: 200 }
          }),
          new Paragraph({
            children: [
              new TextRun(
                'This genuine Microsoft Word (.docx) document was generated directly inside your browser so you can test local Word-to-PDF conversion with zero server uploads.'
              )
            ],
            spacing: { after: 200 }
          }),
          new Paragraph({
            text: 'Key Highlights',
            heading: HeadingLevel.HEADING_2,
            spacing: { before: 120, after: 120 }
          }),
          new Paragraph({
            text: '100% client-side DOCX XML parsing via Mammoth.js and jsPDF',
            bullet: { level: 0 }
          }),
          new Paragraph({
            text: 'Preserves headings, paragraphs, bullet lists, and structured tables',
            bullet: { level: 0 }
          }),
          new Paragraph({
            text: 'Zero external file uploads or cloud document storage',
            bullet: { level: 0 },
            spacing: { after: 240 }
          }),
          new Paragraph({
            text: 'Conversion Summary Table',
            heading: HeadingLevel.HEADING_2,
            spacing: { before: 120, after: 120 }
          }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [
              new TableRow({
                children: [
                  new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: 'Module', bold: true })] })] }),
                  new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: 'Processing Mode', bold: true })] })] }),
                  new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: 'Privacy Level', bold: true })] })] })
                ]
              }),
              new TableRow({
                children: [
                  new TableCell({ children: [new Paragraph('Word to PDF')] }),
                  new TableCell({ children: [new Paragraph('Browser Runtime')] }),
                  new TableCell({ children: [new Paragraph('Zero Upload')] })
                ]
              }),
              new TableRow({
                children: [
                  new TableCell({ children: [new Paragraph('Excel to PDF')] }),
                  new TableCell({ children: [new Paragraph('Browser Runtime')] }),
                  new TableCell({ children: [new Paragraph('Zero Upload')] })
                ]
              })
            ]
          })
        ]
      }
    ]
  });

  return Packer.toBlob(doc);
}

// 4. Create Sample Excel (XLSX) with merged banner, currency formats, and multi-sheet layout
export function createSampleExcelBlob(): Blob {
  const wb = XLSX.utils.book_new();

  const data = [
    ['Quarterly Performance Report — 2026', '', '', '', ''],
    ['Region', 'Category', 'Units Sold', 'Unit Price', 'Total Revenue'],
    ['North America', 'Pro Subscription', 1420, 9.0, 12780.0],
    ['Europe', 'Pro Subscription', 980, 9.0, 8820.0],
    ['Asia Pacific', 'Enterprise License', 120, 99.0, 11880.0],
    ['Latin America', 'Pro Subscription', 450, 9.0, 4050.0],
    ['Total', '', 2970, '', 37530.0]
  ];

  const ws = XLSX.utils.aoa_to_sheet(data);
  ws['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 4 } }];
  ws['!cols'] = [{ wch: 18 }, { wch: 22 }, { wch: 14 }, { wch: 14 }, { wch: 18 }];

  // Apply Excel display formats so numbers & currency align cleanly in PDF
  for (let r = 2; r <= 6; r++) {
    const unitsCell = ws[XLSX.utils.encode_cell({ r, c: 2 })];
    if (unitsCell && typeof unitsCell.v === 'number') unitsCell.z = '#,##0';
    const priceCell = ws[XLSX.utils.encode_cell({ r, c: 3 })];
    if (priceCell && typeof priceCell.v === 'number') priceCell.z = '$#,##0.00';
    const revCell = ws[XLSX.utils.encode_cell({ r, c: 4 })];
    if (revCell && typeof revCell.v === 'number') revCell.z = '$#,##0.00';
  }

  XLSX.utils.book_append_sheet(wb, ws, 'Financial Summary');

  // Second sheet for multi-sheet conversion testing
  const sheet2Data = [
    ['Quarter', 'Active Users', 'Conversion Rate', 'Avg Latency (ms)'],
    ['Q1 2026', 14500, '98.4%', 42],
    ['Q2 2026', 21800, '99.1%', 38],
    ['Q3 2026', 31250, '99.3%', 34],
    ['Q4 2026', 44900, '99.6%', 29]
  ];
  const ws2 = XLSX.utils.aoa_to_sheet(sheet2Data);
  ws2['!cols'] = [{ wch: 14 }, { wch: 16 }, { wch: 18 }, { wch: 18 }];
  for (let r = 1; r <= 4; r++) {
    const usersCell = ws2[XLSX.utils.encode_cell({ r, c: 1 })];
    if (usersCell && typeof usersCell.v === 'number') usersCell.z = '#,##0';
  }
  XLSX.utils.book_append_sheet(wb, ws2, 'Growth Metrics');

  const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  return new Blob([wbout], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  });
}

// 5. Create Sample Audio WAV
export function createSampleAudioWavBlob(durationSeconds: number = 3): Blob {
  const sampleRate = 44100;
  const numChannels = 1;
  const numSamples = durationSeconds * sampleRate;
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  function writeString(offset: number, str: string) {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  }

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * 2, true);
  view.setUint16(32, numChannels * 2, true);
  view.setUint16(34, 16, true); // 16 bits
  writeString(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  // Melodic arpeggio sequence (A4, C#5, E5, A5)
  const notes = [440, 554.37, 659.25, 880];
  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const time = i / sampleRate;
    const noteIdx = Math.floor(time * 4) % notes.length;
    const freq = notes[noteIdx];
    const envelope = Math.sin(Math.PI * ((time * 4) % 1));
    const sample = Math.sin(2 * Math.PI * freq * time) * 0.5 * envelope;
    const intSample = Math.max(-1, Math.min(1, sample)) * 0x7fff;
    view.setInt16(offset, intSample, true);
    offset += 2;
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

// 6. Create Sample Video (animated canvas + optional real synthesized audio track)
export async function createSampleVideoBlob(
  durationMs: number = 2500,
  includeAudio: boolean = true
): Promise<{ blob: Blob; ext: string; mimeType: string }> {
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('MediaRecorder is not supported in this browser.');
  }

  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 360;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas not supported');

  // Draw initial frame immediately before starting recorder
  const drawFrame = (progress: number, remainingSec: string) => {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 640, 360);

    // Animated background accent gradient
    const cx = 320;
    const cy = 180;
    const angle = progress * Math.PI * 4;

    ctx.strokeStyle = '#6366f1';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(cx, cy, 72, 0, Math.PI * 2);
    ctx.stroke();

    // Inner animated progress arc
    ctx.strokeStyle = '#10b981';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, 52, -Math.PI / 2, -Math.PI / 2 + progress * Math.PI * 2);
    ctx.stroke();

    // Orbiting dot
    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.arc(cx + Math.cos(angle) * 72, cy + Math.sin(angle) * 72, 14, 0, Math.PI * 2);
    ctx.fill();

    // Title
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('OmniConvertor Video Engine', cx, cy - 108);

    // Status bar
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(170, cy + 124, 300, 10);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(170, cy + 124, Math.round(300 * progress), 10);

    ctx.font = '15px monospace';
    ctx.fillStyle = '#38bdf8';
    ctx.fillText(`Sample Stream • ${remainingSec}s`, cx, cy + 108);
  };

  drawFrame(0, (durationMs / 1000).toFixed(1));

  const canvasStream = canvas.captureStream(30);
  const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

  // Synthesize a genuine audio track when requested (critical for Video to MP3!)
  let audioCtx: AudioContext | null = null;
  if (includeAudio) {
    try {
      const AudioCtxCtor = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtxCtor) {
        audioCtx = new AudioCtxCtor();
        if (audioCtx.state === 'suspended') {
          await audioCtx.resume();
        }
        const dest = audioCtx.createMediaStreamDestination();
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sine';

        const notes = [440, 554.37, 659.25, 880, 659.25, 554.37];
        const now = audioCtx.currentTime;
        const stepSec = (durationMs / 1000) / notes.length;
        notes.forEach((freq, idx) => {
          osc.frequency.setValueAtTime(freq, now + idx * stepSec);
        });

        gain.gain.setValueAtTime(0.001, now);
        gain.gain.exponentialRampToValueAtTime(0.25, now + 0.08);
        gain.gain.setValueAtTime(0.25, now + Math.max(0.2, durationMs / 1000 - 0.15));
        gain.gain.exponentialRampToValueAtTime(0.001, now + durationMs / 1000);

        osc.connect(gain);
        gain.connect(dest);
        osc.start(now);
        osc.stop(now + durationMs / 1000 + 0.05);

        tracks.push(...dest.stream.getAudioTracks());
      }
    } catch (e) {
      console.warn('Could not attach synthetic audio track to sample video:', e);
    }
  }

  const combinedStream = new MediaStream(tracks);

  const candidates = includeAudio
    ? [
        'video/webm;codecs=vp8,opus',
        'video/webm;codecs=vp9,opus',
        'video/mp4;codecs=avc1,mp4a.40.2',
        'video/webm',
        'video/mp4'
      ]
    : [
        'video/webm;codecs=vp8',
        'video/webm;codecs=vp9',
        'video/webm',
        'video/mp4'
      ];

  const supportedMime = candidates.find((t) => MediaRecorder.isTypeSupported(t));
  const recorder = supportedMime
    ? new MediaRecorder(combinedStream, { mimeType: supportedMime })
    : new MediaRecorder(combinedStream);

  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  recorder.start();
  const startTime = performance.now();

  return new Promise((resolve, reject) => {
    let stopped = false;

    const cleanup = () => {
      tracks.forEach((t) => {
        try { t.stop(); } catch {}
      });
      if (audioCtx && audioCtx.state !== 'closed') {
        audioCtx.close().catch(() => {});
      }
    };

    const stopRecording = () => {
      if (stopped) return;
      stopped = true;
      clearInterval(interval);
      clearTimeout(safetyTimer);
      if (recorder.state !== 'inactive') {
        try {
          recorder.stop();
        } catch {
          cleanup();
          reject(new Error('Failed to finalize sample video recording.'));
        }
      }
    };

    const interval = setInterval(() => {
      const elapsed = performance.now() - startTime;
      const progress = Math.min(1, elapsed / durationMs);
      const remainingSec = Math.max(0, (durationMs - elapsed) / 1000).toFixed(1);
      drawFrame(progress, remainingSec);

      if (progress >= 1) {
        stopRecording();
      }
    }, 1000 / 30);

    const safetyTimer = setTimeout(stopRecording, durationMs + 1500);

    recorder.onerror = () => {
      clearInterval(interval);
      clearTimeout(safetyTimer);
      cleanup();
      reject(new Error('MediaRecorder failed while generating sample video.'));
    };

    recorder.onstop = () => {
      clearInterval(interval);
      clearTimeout(safetyTimer);
      cleanup();
      const actualMime = (recorder.mimeType || supportedMime || 'video/webm').split(';')[0];
      const ext = actualMime.includes('mp4') ? 'mp4' : 'webm';
      const blob = new Blob(chunks, { type: actualMime });
      resolve({ blob, ext, mimeType: actualMime });
    };
  });
}

// 1c. Create a realistic Sample Mock ID Card PNG (ideal for Watermark ID & Photos)
export async function createSampleIdCardBlob(): Promise<Blob> {
  const width = 900;
  const height = 560;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas not supported');

  // Card background
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, '#f8fafc');
  bg.addColorStop(1, '#e2e8f0');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Header stripe
  ctx.fillStyle = '#1e3a8a';
  ctx.fillRect(0, 0, width, 96);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 28px sans-serif';
  ctx.fillText('OMNICONVERTOR SAMPLE IDENTITY CARD', 36, 58);

  // Photo placeholder box
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(42, 136, 210, 260);
  ctx.fillStyle = '#64748b';
  ctx.beginPath();
  ctx.arc(147, 228, 48, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(147, 360, 74, Math.PI, 0);
  ctx.fill();

  // Sample fields
  const fields: [string, string][] = [
    ['FULL NAME', 'ALEX MORGAN (DEMO)'],
    ['DOCUMENT NO.', 'OC-2026-009482'],
    ['DATE OF BIRTH', '1994-06-15'],
    ['VALID UNTIL', '2032-12-31']
  ];
  let fy = 172;
  for (const [label, val] of fields) {
    ctx.fillStyle = '#64748b';
    ctx.font = 'bold 14px monospace';
    ctx.fillText(label, 290, fy);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText(val, 290, fy + 28);
    fy += 72;
  }

  ctx.fillStyle = '#475569';
  ctx.font = '14px monospace';
  ctx.fillText('SAMPLE DOCUMENT FOR OFFLINE WATERMARK TESTING — NOT A REAL ID', 42, 518);

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to generate sample ID image'));
    }, 'image/png');
  });
}

// 3c. Create Sample Multi-Page Agreement PDF (ideal for Sign PDF Online)
export function createSampleContractPdfBlob(): Blob {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, 210, 36, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(18);
  doc.text('Service Agreement (Sample Document)', 20, 22);

  doc.setTextColor(30, 41, 59);
  doc.setFontSize(11);
  doc.text(
    doc.splitTextToSize(
      'This sample agreement demonstrates 100% browser-based PDF signing via OmniConvertor. ' +
        'All pages, vector text, and layout remain intact while your drawn, typed, or uploaded signature is embedded locally.',
      170
    ),
    20,
    54
  );

  doc.addPage();
  doc.setFontSize(14);
  doc.setTextColor(15, 23, 42);
  doc.text('Authorization & Execution', 20, 30);
  doc.setFontSize(10.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    'By signing below, the authorized representative confirms approval of this sample document.',
    20,
    46
  );

  doc.setDrawColor(148, 163, 184);
  doc.line(120, 255, 190, 255);
  doc.setFontSize(9);
  doc.text('Authorized Signature', 120, 261);

  return doc.output('blob');
}

// 7. Master Sample File Provider for all tool IDs
export async function getSampleFileForTool(toolId: string): Promise<File> {
  switch (toolId) {
    case 'jpg-to-png': {
      const blob = await createSampleImageBlob('OmniConvertor JPG Sample', 'image/jpeg');
      return new File([blob], 'sample_photo.jpg', { type: 'image/jpeg' });
    }
    case 'watermark-id-photos': {
      const blob = await createSampleIdCardBlob();
      return new File([blob], 'sample_id_card.png', { type: 'image/png' });
    }
    case 'sign-pdf': {
      const blob = createSampleContractPdfBlob();
      return new File([blob], 'sample_contract.pdf', { type: 'application/pdf' });
    }
    case 'heic-to-jpg': {
      // Sample JPEG wrapped with .heic extension; HeicToJpgConverter handles both native HEIC and browser-readable fallback cleanly
      const blob = await createSampleImageBlob('OmniConvertor HEIC Sample', 'image/jpeg');
      return new File([blob], 'sample_portrait.heic', { type: 'image/heic' });
    }
    case 'webp-to-png': {
      const blob = await createSampleImageBlob('OmniConvertor WebP', 'image/webp');
      return new File([blob], 'sample_graphic.webp', { type: blob.type || 'image/webp' });
    }
    case 'png-to-svg': {
      const blob = await createSampleLogoPngBlob();
      return new File([blob], 'sample_logo.png', { type: 'image/png' });
    }
    case 'svg-to-png': {
      const blob = createSampleSvgBlob();
      return new File([blob], 'sample_vector.svg', { type: 'image/svg+xml' });
    }
    case 'word-to-pdf': {
      const blob = await createSampleDocxBlob();
      return new File([blob], 'sample_document.docx', {
        type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      });
    }
    case 'pdf-to-word': {
      const blob = createSamplePdfBlob();
      return new File([blob], 'sample_report.pdf', { type: 'application/pdf' });
    }
    case 'excel-to-pdf': {
      const blob = createSampleExcelBlob();
      return new File([blob], 'sample_financials.xlsx', {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      });
    }
    case 'image-to-pdf': {
      const blob = await createSampleImageBlob('OmniConvertor Scan', 'image/png');
      return new File([blob], 'sample_scan.png', { type: 'image/png' });
    }
    case 'audio-to-mp4': {
      const blob = createSampleAudioWavBlob(3);
      return new File([blob], 'sample_track.wav', { type: 'audio/wav' });
    }
    case 'video-to-mp3': {
      const { blob, ext, mimeType } = await createSampleVideoBlob(2500, true);
      return new File([blob], `sample_recording.${ext}`, { type: mimeType });
    }
    case 'mov-to-mp4': {
      const { blob, mimeType } = await createSampleVideoBlob(2500, true);
      return new File([blob], 'sample_clip.mov', { type: mimeType });
    }
    case 'video-to-gif':
    default: {
      const { blob, ext, mimeType } = await createSampleVideoBlob(2500, false);
      return new File([blob], `sample_motion.${ext}`, { type: mimeType });
    }
  }
}
