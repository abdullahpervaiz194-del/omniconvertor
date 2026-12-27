import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { defineConfig, type Plugin, type ResolvedConfig } from 'vite';
import { CONVERTERS } from './src/config/converters';
import type { ConverterConfig } from './src/types';
import {
  SITE_NAME,
  SITE_URL,
  getConverterFaqs,
  getRouteSeoPayload,
} from './src/utils/seoData';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

function buildInitialSeoMarkup(route: string, activeConverter?: ConverterConfig): string {
  const shellStyle =
    'min-height:100vh;background:#09090b;color:#fafafa;font-family:system-ui,-apple-system,sans-serif;padding:2rem 1rem';
  const containerStyle = 'max-width:56rem;margin:0 auto';
  const linkStyle = 'color:#818cf8;text-decoration:none';
  const mutedStyle = 'color:#a1a1aa;line-height:1.6';

  if (activeConverter) {
    const faqs = getConverterFaqs(activeConverter);
    const related = CONVERTERS.filter(
      (c) => c.category === activeConverter.category && c.id !== activeConverter.id
    );

    const stepsHtml = activeConverter.howItWorks
      .map((step) => `<li>${escapeHtml(step)}</li>`)
      .join('');
    const faqsHtml = faqs
      .map(
        (faq) =>
          `<article><h3>${escapeHtml(faq.question)}</h3><p style="${mutedStyle}">${escapeHtml(faq.answer)}</p></article>`
      )
      .join('');
    const relatedHtml = related
      .map(
        (item) =>
          `<li><a style="${linkStyle}" href="${escapeHtml(item.route)}">${escapeHtml(item.name)}</a></li>`
      )
      .join('');

    return `<main style="${shellStyle}"><div style="${containerStyle}">` +
      `<p><a style="${linkStyle}" href="/">← Back to ${escapeHtml(SITE_NAME)} Hub</a></p>` +
      `<h1>${escapeHtml(activeConverter.name)}</h1>` +
      `<p style="${mutedStyle}">${escapeHtml(activeConverter.fullDesc)}</p>` +
      `<section><h2>How It Works</h2><ol>${stepsHtml}</ol></section>` +
      `<section><h2>Frequently Asked Questions</h2>${faqsHtml}</section>` +
      `<nav aria-label="Related converters"><h2>Related ${escapeHtml(SITE_NAME)} Tools</h2><ul>${relatedHtml}</ul></nav>` +
      `</div></main>`;
  }

  if (route === '/privacy') {
    return `<main style="${shellStyle}"><div style="${containerStyle}">` +
      `<p><a style="${linkStyle}" href="/">← Back to ${escapeHtml(SITE_NAME)} Hub</a></p>` +
      `<h1>Your files never leave your device.</h1>` +
      `<p style="${mutedStyle}">${escapeHtml(SITE_NAME)} processes images, PDFs, Word documents, spreadsheets, audio, and video 100% locally in your browser using WebAssembly with zero server uploads.</p>` +
      `</div></main>`;
  }

  if (route === '/pricing') {
    return `<main style="${shellStyle}"><div style="${containerStyle}">` +
      `<p><a style="${linkStyle}" href="/">← Back to ${escapeHtml(SITE_NAME)} Hub</a></p>` +
      `<h1>${escapeHtml(SITE_NAME)} Pro Plans &amp; Pricing</h1>` +
      `<p style="${mutedStyle}">Upgrade to ${escapeHtml(SITE_NAME)} Pro for batch exports, high-bitrate media conversion, and encrypted conversion history while keeping all files private on your device.</p>` +
      `</div></main>`;
  }

  if (route === '/admin') {
    return `<main style="${shellStyle}"><div style="${containerStyle}"><h1>${escapeHtml(SITE_NAME)} Admin</h1></div></main>`;
  }

  const converterLinks = CONVERTERS.map(
    (c) =>
      `<li><a style="${linkStyle}" href="${escapeHtml(c.route)}">${escapeHtml(c.name)}</a> — ${escapeHtml(c.shortDesc)}</li>`
  ).join('');

  return `<main style="${shellStyle}"><div style="${containerStyle}">` +
    `<h1>${escapeHtml(SITE_NAME)} — Free Private Online File Converter</h1>` +
    `<p style="${mutedStyle}">${escapeHtml(SITE_NAME)} (Omni Convertor) lets you convert images, PDFs, Word docs, audio, and video locally in your browser with WebAssembly and zero server uploads.</p>` +
    `<nav aria-label="File converters"><h2>All ${CONVERTERS.length} Client-Side Converters</h2><ul>${converterLinks}</ul></nav>` +
    `<p><a style="${linkStyle}" href="/privacy">Privacy Architecture</a> · <a style="${linkStyle}" href="/pricing">Pro Plans &amp; Pricing</a></p>` +
    `</div></main>`;
}

function renderRouteHtml(
  template: string,
  route: string,
  activeConverter?: ConverterConfig
): string {
  const payload = getRouteSeoPayload(route, activeConverter, CONVERTERS);
  const canonicalUrl = `${SITE_URL}${payload.canonicalPath}`;
  const robots = payload.robots || 'index, follow';

  let html = template;
  html = html.replace(/<title>[^<]*<\/title>/i, () => `<title>${escapeHtml(payload.title)}</title>`);
  html = html.replace(
    /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
    () => `<meta name="description" content="${escapeHtml(payload.description)}" />`
  );
  html = html.replace(
    /<meta\s+name="robots"\s+content="[^"]*"\s*\/?>/i,
    () => `<meta name="robots" content="${escapeHtml(robots)}" />`
  );
  html = html.replace(
    /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i,
    () => `<link rel="canonical" href="${escapeHtml(canonicalUrl)}" />`
  );
  html = html.replace(
    /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i,
    () => `<meta property="og:url" content="${escapeHtml(canonicalUrl)}" />`
  );
  html = html.replace(
    /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
    () => `<meta property="og:title" content="${escapeHtml(payload.title)}" />`
  );
  html = html.replace(
    /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
    () => `<meta property="og:description" content="${escapeHtml(payload.description)}" />`
  );
  html = html.replace(
    /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i,
    () => `<meta name="twitter:title" content="${escapeHtml(payload.title)}" />`
  );
  html = html.replace(
    /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i,
    () => `<meta name="twitter:description" content="${escapeHtml(payload.description)}" />`
  );
  html = html.replace(
    /<script\s+id="route-json-ld"\s+type="application\/ld\+json">[\s\S]*?<\/script>/i,
    () => `<script id="route-json-ld" type="application/ld+json">${escapeJsonLd(payload.jsonLd)}</script>`
  );
  html = html.replace(
    /<div\s+id="root"><\/div>/i,
    () => `<div id="root"></div><noscript>${buildInitialSeoMarkup(route, activeConverter)}</noscript>`
  );

  return html;
}

function staticRouteSeoPlugin(): Plugin {
  let resolvedConfig: ResolvedConfig;

  return {
    name: 'static-route-seo-html',
    apply: 'build',
    configResolved(config) {
      resolvedConfig = config;
    },
    closeBundle() {
      const outDir = path.resolve(resolvedConfig.root, resolvedConfig.build.outDir);
      const indexPath = path.join(outDir, 'index.html');
      if (!fs.existsSync(indexPath)) return;

      const template = fs.readFileSync(indexPath, 'utf-8');

      // Enrich root index.html with full JSON-LD featureList and crawlable links
      fs.writeFileSync(indexPath, renderRouteHtml(template, '/'), 'utf-8');

      // Generate dedicated static HTML files for every indexable route + /admin
      const routes: Array<{ route: string; converter?: ConverterConfig }> = [
        { route: '/pricing' },
        { route: '/privacy' },
        { route: '/admin' },
        ...CONVERTERS.map((converter) => ({ route: converter.route, converter })),
      ];

      for (const entry of routes) {
        const slug = entry.route.replace(/^\/+|\/+$/g, '');
        if (!slug) continue;
        const routeDir = path.join(outDir, slug);
        fs.mkdirSync(routeDir, { recursive: true });
        const routeHtml = renderRouteHtml(template, entry.route, entry.converter);
        fs.writeFileSync(path.join(routeDir, 'index.html'), routeHtml, 'utf-8');
      }
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      staticRouteSeoPlugin(),
    ],
    build: {
      target: 'es2022',
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
