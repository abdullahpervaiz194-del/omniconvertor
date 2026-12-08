import { ConverterConfig } from '../types';

export const SITE_URL = 'https://omniconvertor-lime.vercel.app';
export const SITE_NAME = 'OmniConvertor';
export const SITE_ALTERNATE_NAMES = ['Omni Convertor', 'OmniConvert', 'Omni Converter'];
export const OG_IMAGE_URL = `${SITE_URL}/og-image.png`;

export interface FaqItem {
  question: string;
  answer: string;
}

export interface RouteSeoPayload {
  title: string;
  description: string;
  canonicalPath: string;
  robots?: string;
  jsonLd: Record<string, unknown> | Array<Record<string, unknown>>;
}

export function getConverterFaqs(config: ConverterConfig): FaqItem[] {
  const maxMb = Math.round(config.maxFileSizeBytes / (1024 * 1024));
  const extensionsList = config.acceptedExtensions.join(', ');
  const firstTip = config.tips && config.tips.length > 0 ? ` ${config.tips[0]}` : '';

  return [
    {
      question: `How does ${config.name} work without uploading my files?`,
      answer: `${config.name} on ${SITE_NAME} runs 100% locally inside your browser using WebAssembly and native browser APIs. Your ${config.fromFormat} files never leave your device or touch a remote server.`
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
  if (longTitle.length <= 62) return longTitle;
  return `${config.name} Online | ${SITE_NAME}`;
}

function buildConverterDescription(config: ConverterConfig): string {
  const maxMb = Math.round(config.maxFileSizeBytes / (1024 * 1024));
  const candidate = `Convert ${config.fromFormat} to ${config.toFormat} privately in your browser (up to ${maxMb} MB). ${config.shortDesc} Zero uploads, fast & free.`;
  if (candidate.length <= 160) return candidate;
  const compact = `Convert ${config.fromFormat} to ${config.toFormat} privately in your browser up to ${maxMb} MB. Zero file uploads, instant local processing.`;
  return compact.slice(0, 160);
}

export function getRouteSeoPayload(
  currentRoute: string,
  activeConverter?: ConverterConfig,
  allConverters?: ConverterConfig[]
): RouteSeoPayload {
  const normalizedRoute = currentRoute.startsWith('/') ? currentRoute : `/${currentRoute}`;

  if (activeConverter) {
    const title = buildConverterTitle(activeConverter);
    const description = buildConverterDescription(activeConverter);
    const canonicalUrl = `${SITE_URL}${activeConverter.route}`;
    const faqs = getConverterFaqs(activeConverter);

    return {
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
          image: OG_IMAGE_URL,
          applicationCategory: 'UtilitiesApplication',
          operatingSystem: 'All',
          description,
          isPartOf: {
            '@type': 'WebSite',
            name: SITE_NAME,
            url: `${SITE_URL}/`
          },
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
        },
        {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            {
              '@type': 'ListItem',
              position: 1,
              name: SITE_NAME,
              item: `${SITE_URL}/`
            },
            {
              '@type': 'ListItem',
              position: 2,
              name: activeConverter.name,
              item: canonicalUrl
            }
          ]
        }
      ]
    };
  }

  if (normalizedRoute === '/pricing') {
    const title = `Pro Plans & Pricing | ${SITE_NAME}`;
    const description =
      'Upgrade to OmniConvertor Pro for batch exports, high-bitrate media conversion, and encrypted conversion history while keeping all files private on your device.';
    return {
      title,
      description,
      canonicalPath: '/pricing',
      robots: 'index, follow',
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'WebPage',
          name: title,
          url: `${SITE_URL}/pricing`,
          description
        },
        {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: SITE_NAME, item: `${SITE_URL}/` },
            { '@type': 'ListItem', position: 2, name: 'Pricing', item: `${SITE_URL}/pricing` }
          ]
        }
      ]
    };
  }

  if (normalizedRoute === '/privacy') {
    const title = `Privacy & Zero-Upload Security | ${SITE_NAME}`;
    const description =
      'Learn how OmniConvertor converts images, PDFs, Word docs, and videos 100% locally in your browser using WebAssembly with zero file uploads or tracking.';
    return {
      title,
      description,
      canonicalPath: '/privacy',
      robots: 'index, follow',
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'WebPage',
          name: title,
          url: `${SITE_URL}/privacy`,
          description
        },
        {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: SITE_NAME, item: `${SITE_URL}/` },
            { '@type': 'ListItem', position: 2, name: 'Privacy', item: `${SITE_URL}/privacy` }
          ]
        }
      ]
    };
  }

  if (normalizedRoute === '/admin') {
    const title = `Admin Dashboard | ${SITE_NAME}`;
    const description = 'Private administrator console for OmniConvertor Pro verification.';
    return {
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
  }

  const title = `${SITE_NAME} — Free Privacy-First Online File Converter`;
  const description =
    'OmniConvertor (Omni Convertor) lets you convert images, PDFs, Word docs, audio, and video privately in your browser. 100% client-side with zero file uploads.';

  return {
    title,
    description,
    canonicalPath: '/',
    robots: 'index, follow',
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'WebSite',
        name: SITE_NAME,
        alternateName: SITE_ALTERNATE_NAMES,
        url: `${SITE_URL}/`,
        description
      },
      {
        '@context': 'https://schema.org',
        '@type': 'WebApplication',
        name: SITE_NAME,
        alternateName: SITE_ALTERNATE_NAMES,
        url: `${SITE_URL}/`,
        image: OG_IMAGE_URL,
        applicationCategory: 'UtilitiesApplication',
        operatingSystem: 'All',
        browserRequirements: 'Requires JavaScript and WebAssembly',
        description,
        ...(allConverters && allConverters.length > 0
          ? { featureList: allConverters.map((c) => c.name) }
          : {}),
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'USD'
        }
      }
    ]
  };
}
