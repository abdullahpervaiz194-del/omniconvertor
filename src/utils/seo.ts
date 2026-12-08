import { ConverterConfig } from '../types';

export const SITE_URL = 'https://omniconvertor-lime.vercel.app';
export const SITE_NAME = 'OmniConvert';

export interface FaqItem {
  question: string;
  answer: string;
}

interface RouteSeoPayload {
  title: string;
  description: string;
  canonicalPath: string;
  robots?: string;
  jsonLd: Record<string, unknown> | Array<Record<string, unknown>>;
}

function setMetaTag(attrName: 'name' | 'property', attrValue: string, content: string) {
  let tag = document.head.querySelector<HTMLMetaElement>(`meta[${attrName}="${attrValue}"]`);
  if (!tag) {
    tag = document.createElement('meta');
    tag.setAttribute(attrName, attrValue);
    document.head.appendChild(tag);
  }
  tag.setAttribute('content', content);
}

function setCanonicalLink(url: string) {
  let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', url);
}

function setJsonLd(data: Record<string, unknown> | Array<Record<string, unknown>>) {
  let script = document.getElementById('route-json-ld') as HTMLScriptElement | null;
  if (!script) {
    script = document.createElement('script');
    script.id = 'route-json-ld';
    script.type = 'application/ld+json';
    document.head.appendChild(script);
  }
  script.textContent = JSON.stringify(data);
}

export function getConverterFaqs(config: ConverterConfig): FaqItem[] {
  const maxMb = Math.round(config.maxFileSizeBytes / (1024 * 1024));
  const extensionsList = config.acceptedExtensions.join(', ');
  const firstTip = config.tips && config.tips.length > 0 ? ` ${config.tips[0]}` : '';

  return [
    {
      question: `How does ${config.name} work without uploading my files?`,
      answer: `${config.name} runs 100% locally inside your browser using WebAssembly and native browser APIs. Your ${config.fromFormat} files never leave your device or touch a remote server.`
    },
    {
      question: `What file formats and sizes are supported for ${config.name}?`,
      answer: `You can upload ${extensionsList} files up to ${maxMb} MB per file and convert them directly to ${config.toFormat} in seconds.${firstTip}`
    },
    {
      question: `Is the ${config.name} converter free to use?`,
      answer: `Yes, you can convert ${config.fromFormat} to ${config.toFormat} for free directly in your browser with instant preview and download—no account required for standard conversions.`
    }
  ];
}

function buildConverterTitle(config: ConverterConfig): string {
  const longTitle = `${config.name} Converter Online | ${SITE_NAME}`;
  if (longTitle.length <= 60) return longTitle;
  return `${config.name} Online | ${SITE_NAME}`;
}

function buildConverterDescription(config: ConverterConfig): string {
  const maxMb = Math.round(config.maxFileSizeBytes / (1024 * 1024));
  const candidate = `Convert ${config.fromFormat} to ${config.toFormat} privately in your browser (up to ${maxMb} MB). ${config.shortDesc} Zero uploads, fast & free.`;
  if (candidate.length <= 160) return candidate;
  const compact = `Convert ${config.fromFormat} to ${config.toFormat} privately in your browser up to ${maxMb} MB. Zero file uploads, instant local processing.`;
  return compact.slice(0, 160);
}

export function applyRouteSeo(currentRoute: string, activeConverter?: ConverterConfig) {
  const normalizedRoute = currentRoute.startsWith('/') ? currentRoute : `/${currentRoute}`;

  let payload: RouteSeoPayload;

  if (activeConverter) {
    const title = buildConverterTitle(activeConverter);
    const description = buildConverterDescription(activeConverter);
    const canonicalUrl = `${SITE_URL}${activeConverter.route}`;
    const faqs = getConverterFaqs(activeConverter);

    payload = {
      title,
      description,
      canonicalPath: activeConverter.route,
      robots: 'index, follow',
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'WebApplication',
          name: `${activeConverter.name} - ${SITE_NAME}`,
          url: canonicalUrl,
          applicationCategory: 'UtilitiesApplication',
          operatingSystem: 'All',
          description,
          offers: {
            '@type': 'Offer',
            price: '0',
            priceCurrency: 'USD'
          }
        },
        {
          '@context': 'https://schema.org',
          '@type': 'FAQPage',
          mainEntity: faqs.map((faq) => ({
            '@type': 'Question',
            name: faq.question,
            acceptedAnswer: {
              '@type': 'Answer',
              text: faq.answer
            }
          }))
        }
      ]
    };
  } else if (normalizedRoute === '/pricing') {
    const title = `Pro Plans & Pricing | ${SITE_NAME}`;
    const description =
      'Upgrade to OmniConvert Pro for batch exports, high-bitrate media conversion, and encrypted conversion history while keeping all files private on your device.';
    payload = {
      title,
      description,
      canonicalPath: '/pricing',
      robots: 'index, follow',
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'WebPage',
        name: title,
        url: `${SITE_URL}/pricing`,
        description
      }
    };
  } else if (normalizedRoute === '/privacy') {
    const title = `Privacy & Zero-Upload Security | ${SITE_NAME}`;
    const description =
      'Learn how OmniConvert converts images, PDFs, Word docs, and videos 100% locally in your browser using WebAssembly with zero file uploads or tracking.';
    payload = {
      title,
      description,
      canonicalPath: '/privacy',
      robots: 'index, follow',
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'WebPage',
        name: title,
        url: `${SITE_URL}/privacy`,
        description
      }
    };
  } else if (normalizedRoute === '/admin') {
    const title = `Admin Dashboard | ${SITE_NAME}`;
    const description = 'Private administrator console for OmniConvert Pro verification.';
    payload = {
      title,
      description,
      canonicalPath: '/admin',
      robots: 'noindex, nofollow',
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'WebPage',
        name: title,
        url: `${SITE_URL}/admin`,
        description
      }
    };
  } else {
    const title = `${SITE_NAME} - Privacy-First File Converter Hub`;
    const description =
      'Convert images, documents, audio, and video privately in your browser with OmniConvert. Fast, 100% client-side processing with zero file uploads.';
    payload = {
      title,
      description,
      canonicalPath: '/',
      robots: 'index, follow',
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'WebApplication',
        name: SITE_NAME,
        url: `${SITE_URL}/`,
        applicationCategory: 'UtilitiesApplication',
        operatingSystem: 'All',
        description,
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'USD'
        }
      }
    };
  }

  const canonicalUrl = `${SITE_URL}${payload.canonicalPath}`;
  document.title = payload.title;
  setMetaTag('name', 'description', payload.description);
  setMetaTag('name', 'robots', payload.robots || 'index, follow');
  setMetaTag('property', 'og:title', payload.title);
  setMetaTag('property', 'og:description', payload.description);
  setMetaTag('property', 'og:url', canonicalUrl);
  setMetaTag('name', 'twitter:title', payload.title);
  setMetaTag('name', 'twitter:description', payload.description);
  setCanonicalLink(canonicalUrl);
  setJsonLd(payload.jsonLd);
}
