# OmniConvertor — Privacy-First Online File Converter

**OmniConvertor** (Omni Convertor) is a modern, privacy-first, client-side web application for converting images, documents, audio, and video directly inside your web browser with zero server uploads.

> **"Your files. Your device. Your conversions."**

Live site: [OmniConvertor](https://www.omniconvertor.live/)

## 🚀 Key Features

* **100% Client-Side Privacy**: All file conversions, decoding, rendering, vector tracing, and transcoding happen locally on your CPU/GPU inside browser memory.
* **15 Fully Functional Converters**:
  1. **HEIC → JPG / PNG**: Apple iPhone photos to universal JPG/PNG using browser HEIC decoder.
  2. **WebP → PNG / JPG**: Modern web graphics to transparent PNG or compressed JPG.
  3. **PNG → SVG**: Raster-to-vector tracing with customizable color palette quantization and curve smoothing.
  4. **SVG → PNG / JPG**: High-resolution vector rasterization (up to 4096px 4K+) with custom DPI and alpha preservation.
  5. **JPG → PNG**: Convert JPG, JPEG, and JFIF photos into lossless PNG images with optional scale and 90° rotation.
  6. **Watermark ID & Photos**: Stamp tiled or diagonal security watermarks onto ID cards and personal photos 100% offline.
  7. **PDF → Word (.DOCX)**: Extract structured digital text, headings, and paragraph blocks into genuine editable Microsoft Word files.
  8. **Word (.DOCX) → PDF**: Parse .docx XML structure, headings, and tables into print-ready A4 PDF documents.
  9. **Excel (.XLSX) → PDF**: Convert spreadsheet tables with auto-pagination, grid styling, and sheet selection.
  10. **JPG / PNG → PDF**: Merge single or batch photos into multi-page PDFs with drag-and-drop page reordering and margin controls.
  11. **Sign PDF Online**: Draw, type, or upload a signature and embed it onto any PDF page locally with optional date stamp.
  12. **Audio → MP4**: Turn MP3/WAV tracks into MP4 video with real-time waveform visualizers and custom background art.
  13. **Video → MP3 / WAV**: Strip video tracks and extract clean high-fidelity audio streams.
  14. **MOV → MP4**: Transcode Apple QuickTime recordings to universal H.264/MP4 format.
  15. **Video → GIF**: Create animated GIFs from video clips with interactive scrubber, time trim, width presets, and FPS controls.
* **Zero Advertisements & Zero Paywalls**: Fast, unencumbered utility tool.
* **Responsive UI**: Built with Tailwind CSS, supporting mobile, tablet, and desktop screens.

---

## 🛠️ Architecture & Libraries

* **Framework**: React 19 + TypeScript + Vite
* **Styling**: Tailwind CSS
* **Icons**: `lucide-react`
* **Micro-interactions**: `canvas-confetti`, `motion`
* **PDF Processing**: `pdfjs-dist`, `pdf-lib`, `jspdf`, `jspdf-autotable`
* **Office Documents**: `docx` (Word builder), `mammoth` (Word parser), `xlsx` (SheetJS)
* **Image Processing**: `heic2any` (Apple HEIC decoder), HTML5 Canvas 2D
* **Vector Tracing Engine**: Pure TypeScript color quantization and contour path vectorizer
* **Media & Audio Engine**: Web Audio API `AudioContext`, Canvas Stream `MediaRecorder`, and pure JS LZW `GifEncoder`


