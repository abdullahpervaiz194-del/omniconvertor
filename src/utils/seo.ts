import { ConverterConfig } from '../types';
import { CONVERTERS } from '../config/converters';
import {
  SITE_URL,
  SITE_NAME,
  OG_IMAGE_URL,
  getConverterFaqs,
  getRouteSeoPayload,
  type FaqItem
} from './seoData';

export { SITE_URL, SITE_NAME, OG_IMAGE_URL, getConverterFaqs, type FaqItem };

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

export function applyRouteSeo(currentRoute: string, activeConverter?: ConverterConfig) {
  const payload = getRouteSeoPayload(currentRoute, activeConverter, CONVERTERS);
  const canonicalUrl = `${SITE_URL}${payload.canonicalPath}`;

  document.title = payload.title;
  setMetaTag('name', 'description', payload.description);
  setMetaTag('name', 'robots', payload.robots || 'index, follow');
  setMetaTag('property', 'og:site_name', SITE_NAME);
  setMetaTag('property', 'og:title', payload.title);
  setMetaTag('property', 'og:description', payload.description);
  setMetaTag('property', 'og:url', canonicalUrl);
  setMetaTag('property', 'og:image', OG_IMAGE_URL);
  setMetaTag('name', 'twitter:title', payload.title);
  setMetaTag('name', 'twitter:description', payload.description);
  setMetaTag('name', 'twitter:image', OG_IMAGE_URL);
  setCanonicalLink(canonicalUrl);
  setJsonLd(payload.jsonLd);
}
