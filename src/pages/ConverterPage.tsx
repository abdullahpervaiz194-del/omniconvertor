import React, { lazy, Suspense } from 'react';
import { ArrowLeft, CheckCircle, Lightbulb, HelpCircle, ShieldCheck, Loader2 } from 'lucide-react';
import { ConverterConfig } from '../types';
import { CONVERTERS } from '../config/converters';
import { getConverterFaqs } from '../utils/seo';
import { useAuth } from '../context/AuthContext';
import { formatBytes } from '../utils/fileUtils';

// Lazy-loaded converter modules (each downloads only its own engine & libraries on demand)
const HeicToJpgConverter = lazy(() => import('../components/converters/HeicToJpgConverter').then(m => ({ default: m.HeicToJpgConverter })));
const WebpToPngConverter = lazy(() => import('../components/converters/WebpToPngConverter').then(m => ({ default: m.WebpToPngConverter })));
const PngToSvgConverter = lazy(() => import('../components/converters/PngToSvgConverter').then(m => ({ default: m.PngToSvgConverter })));
const SvgToPngConverter = lazy(() => import('../components/converters/SvgToPngConverter').then(m => ({ default: m.SvgToPngConverter })));
const JpgToPngConverter = lazy(() => import('../components/converters/JpgToPngConverter').then(m => ({ default: m.JpgToPngConverter })));
const WatermarkIdPhotosConverter = lazy(() => import('../components/converters/WatermarkIdPhotosConverter').then(m => ({ default: m.WatermarkIdPhotosConverter })));
const PdfToWordConverter = lazy(() => import('../components/converters/PdfToWordConverter').then(m => ({ default: m.PdfToWordConverter })));
const WordToPdfConverter = lazy(() => import('../components/converters/WordToPdfConverter').then(m => ({ default: m.WordToPdfConverter })));
const ExcelToPdfConverter = lazy(() => import('../components/converters/ExcelToPdfConverter').then(m => ({ default: m.ExcelToPdfConverter })));
const ImageToPdfConverter = lazy(() => import('../components/converters/ImageToPdfConverter').then(m => ({ default: m.ImageToPdfConverter })));
const SignPdfConverter = lazy(() => import('../components/converters/SignPdfConverter').then(m => ({ default: m.SignPdfConverter })));
const AudioToMp4Converter = lazy(() => import('../components/converters/AudioToMp4Converter').then(m => ({ default: m.AudioToMp4Converter })));
const VideoToMp3Converter = lazy(() => import('../components/converters/VideoToMp3Converter').then(m => ({ default: m.VideoToMp3Converter })));
const MovToMp4Converter = lazy(() => import('../components/converters/MovToMp4Converter').then(m => ({ default: m.MovToMp4Converter })));
const VideoToGifConverter = lazy(() => import('../components/converters/VideoToGifConverter').then(m => ({ default: m.VideoToGifConverter })));

const ConverterFallback = () => (
  <div className="max-w-4xl mx-auto p-12 rounded-xl bg-[#18181b] border border-[#27272a] flex flex-col items-center justify-center gap-3 text-[#a1a1aa]">
    <Loader2 className="w-6 h-6 animate-spin text-indigo-400" />
    <span className="text-xs font-mono uppercase tracking-wider">Initializing local engine...</span>
  </div>
);

interface ConverterPageProps {
  config: ConverterConfig;
  navigate: (route: string) => void;
}

export const ConverterPage: React.FC<ConverterPageProps> = ({ config, navigate }) => {
  const { getMaxFileSize, planLimits } = useAuth();
  const effectiveMaxSize = getMaxFileSize(config.category);

  const renderConverterComponent = () => {
    switch (config.id) {
      case 'heic-to-jpg':
        return <HeicToJpgConverter config={config} />;
      case 'webp-to-png':
        return <WebpToPngConverter config={config} />;
      case 'png-to-svg':
        return <PngToSvgConverter config={config} />;
      case 'svg-to-png':
        return <SvgToPngConverter config={config} />;
      case 'jpg-to-png':
        return <JpgToPngConverter config={config} />;
      case 'watermark-id-photos':
        return <WatermarkIdPhotosConverter config={config} />;
      case 'pdf-to-word':
        return <PdfToWordConverter config={config} />;
      case 'word-to-pdf':
        return <WordToPdfConverter config={config} />;
      case 'excel-to-pdf':
        return <ExcelToPdfConverter config={config} />;
      case 'image-to-pdf':
        return <ImageToPdfConverter config={config} />;
      case 'sign-pdf':
        return <SignPdfConverter config={config} />;
      case 'audio-to-mp4':
        return <AudioToMp4Converter config={config} />;
      case 'video-to-mp3':
        return <VideoToMp3Converter config={config} />;
      case 'mov-to-mp4':
        return <MovToMp4Converter config={config} />;
      case 'video-to-gif':
        return <VideoToGifConverter config={config} />;
      default:
        return <div>Converter component not found.</div>;
    }
  };

  return (
    <div className="space-y-8 py-2">
      
      {/* Bento Breadcrumb & Header */}
      <div className="space-y-4 max-w-4xl mx-auto">
        <a
          href="/"
          onClick={(e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
            e.preventDefault();
            navigate('/');
          }}
          className="inline-flex items-center gap-2 text-xs font-semibold text-[#a1a1aa] hover:text-white transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to OmniConvertor Hub
        </a>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-xl bg-[#18181b] border border-[#27272a]">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 font-mono">
                {config.category.toUpperCase()} MODULE
              </span>
              {config.badge && (
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#09090b] text-[#a1a1aa] border border-[#27272a]">
                  {config.badge}
                </span>
              )}
            </div>
            <h1 className="text-xl sm:text-3xl font-bold text-white tracking-tight">
              {config.name}
            </h1>
            <p className="text-xs text-[#a1a1aa] leading-relaxed max-w-2xl">
              {config.fullDesc}
            </p>
          </div>

          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#09090b] border border-[#27272a] text-xs text-[#fafafa] font-mono self-start sm:self-center">
            <span className="text-[#a1a1aa]">{config.fromFormat}</span>
            <span className="text-[#71717a]">→</span>
            <span className="text-indigo-400 font-bold">{config.toFormat}</span>
          </div>
        </div>
      </div>

      {/* Main Converter Interactive Shell */}
      <div>
        <Suspense fallback={<ConverterFallback />}>
          {renderConverterComponent()}
        </Suspense>
      </div>

      {/* How it works & Tips Bento Grid */}
      <div className="max-w-4xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-4 pt-4">
        
        {/* Steps */}
        <div className="p-5 rounded-xl bg-[#18181b] border border-[#27272a] space-y-3">
          <h3 className="text-xs font-bold text-white uppercase tracking-wider font-mono flex items-center gap-2">
            <HelpCircle className="w-4 h-4 text-indigo-400" />
            Execution Pipeline
          </h3>
          <ul className="space-y-2.5 text-xs text-[#a1a1aa]">
            {config.howItWorks.map((step, idx) => (
              <li key={idx} className="flex items-start gap-2.5">
                <span className="w-4 h-4 rounded bg-[#09090b] text-indigo-300 font-mono text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5 border border-[#27272a]">
                  {idx + 1}
                </span>
                <span className="leading-relaxed text-[#fafafa]">{step}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Local device guarantee */}
        <div className="p-5 rounded-xl bg-[#18181b] border border-[#27272a] space-y-3 flex flex-col justify-between">
          <div className="space-y-2">
            <h3 className="text-xs font-bold text-white uppercase tracking-wider font-mono flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              Isolated Sandbox Memory
            </h3>
            <p className="text-xs text-[#a1a1aa] leading-relaxed">
              When processing files with this module, all bitstream operations occur inside your browser runtime. Zero socket or HTTP transmissions occur.
            </p>
            {config.tips && config.tips.length > 0 && (
              <div className="p-2.5 rounded-lg bg-[#09090b] border border-indigo-500/20 text-indigo-200 text-xs flex items-start gap-2">
                <Lightbulb className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                <span>{config.tips[0]}</span>
              </div>
            )}
          </div>

          <div className="pt-2 text-[11px] text-[#71717a] font-mono flex items-center gap-2 border-t border-[#27272a]">
            <CheckCircle className="w-3.5 h-3.5 text-emerald-400" />
            <span>
              {planLimits.shortLabel} max file: {formatBytes(effectiveMaxSize, 0)}
            </span>
          </div>
        </div>
      </div>

      {/* Converter FAQs matching FAQPage structured data */}
      <section className="max-w-4xl mx-auto p-5 rounded-xl bg-[#18181b] border border-[#27272a] space-y-4">
        <h2 className="text-xs font-bold text-white uppercase tracking-wider font-mono">
          Frequently Asked Questions
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {getConverterFaqs(config).map((faq, idx) => (
            <div key={idx} className="p-4 rounded-lg bg-[#09090b] border border-[#27272a] space-y-2">
              <h3 className="text-xs font-semibold text-white leading-snug">
                {faq.question}
              </h3>
              <p className="text-xs text-[#a1a1aa] leading-relaxed">
                {faq.answer}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Related Converters internal linking */}
      <section className="max-w-4xl mx-auto p-5 rounded-xl bg-[#18181b] border border-[#27272a] space-y-3">
        <h2 className="text-xs font-bold text-white uppercase tracking-wider font-mono">
          Related OmniConvertor Tools
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {CONVERTERS.filter((c) => c.category === config.category && c.id !== config.id).map((related) => (
            <a
              key={related.id}
              href={related.route}
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                e.preventDefault();
                navigate(related.route);
              }}
              className="p-3.5 rounded-lg bg-[#09090b] border border-[#27272a] hover:border-indigo-500/50 transition-colors group space-y-1"
            >
              <div className="text-xs font-semibold text-white group-hover:text-indigo-400 transition-colors">
                {related.name}
              </div>
              <p className="text-[11px] text-[#a1a1aa] line-clamp-2">{related.shortDesc}</p>
            </a>
          ))}
        </div>
      </section>
    </div>
  );
};
