/**
 * Post-build SEO pass.
 *
 * Vite emits one index.html for the SPA. Public sections still need their own
 * title, description, canonical and structured data before JavaScript runs,
 * otherwise Google sees the same page at every URL. This script writes a small
 * HTML file per public route; Vercel's `cleanUrls` serves `/courses` from
 * `courses.html` while the app boots normally from the same hashed bundle.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { courseSchema } from './course-schema.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const data = JSON.parse(await readFile(join(root, 'seo-routes.json'), 'utf8'));
const base = await readFile(join(dist, 'index.html'), 'utf8');
const site = data.site.replace(/\/$/, '');
const image = data.image.startsWith('http') ? data.image : `${site}${data.image}`;
const today = new Date().toISOString().slice(0, 10);
const verification = (process.env.GOOGLE_SITE_VERIFICATION || '').trim();

const escapeHtml = (value) => String(value)
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;');

const fill = (value, grade) => {
  if (typeof value === 'string') {
    const boards = grade >= 11 ? 'HSC & CBSE' : 'SSC & CBSE';
    return value.replaceAll('{grade}', String(grade)).replaceAll('{boards}', boards);
  }
  if (Array.isArray(value)) return value.map((item) => fill(item, grade));
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, fill(item, grade)]));
  }
  return value;
};

const expand = (entry) => {
  if (!entry.path.includes('{grade}')) return [entry];
  return (entry.grades || []).map((grade) => ({
    ...fill(entry, grade),
    path: entry.path.replace('{grade}', String(grade)),
  }));
};

const entries = data.routes.flatMap(expand);
const staticEntries = entries.filter((entry) => entry.static);

const meta = (attribute, key, content) =>
  `<meta ${attribute}="${escapeHtml(key)}" content="${escapeHtml(content)}">`;

const replaceMeta = (html, attribute, key, content) => {
  const pattern = new RegExp(
    `<meta\\s+[^>]*${attribute}="${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"[^>]*>`,
    'i',
  );
  const tag = meta(attribute, key, content);
  return pattern.test(html) ? html.replace(pattern, tag) : html.replace('</head>', `  ${tag}\n</head>`);
};

const fallback = (entry) => {
  const title = entry.h1 || entry.title;
  const summary = entry.summary || entry.description;
  return [
    '<noscript>',
    '  <main style="max-width:760px;margin:48px auto;padding:0 20px;font-family:system-ui,sans-serif;line-height:1.6">',
    `    <h1>${escapeHtml(title)}</h1>`,
    `    <p>${escapeHtml(summary)}</p>`,
    '    <nav aria-label="Public pages">',
    '      <a href="/">Home</a> · <a href="/courses">Courses</a> · <a href="/materials">Study materials</a> · ',
    '      <a href="/textbooks">Textbooks</a> · <a href="/practice">Practice</a> · <a href="/explore">Explore</a>',
    '    </nav>',
    '    <p><a href="/about">About</a> · <a href="/contact">Contact</a> · <a href="/privacy">Privacy</a> · <a href="/terms">Terms</a></p>',
    '  </main>',
    '</noscript>',
  ].join('\n');
};

const withHead = (entry) => {
  const path = entry.path === '/' ? '/' : entry.path;
  const canonical = `${site}${path}`;
  let html = base;

  html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(entry.title)}</title>`);
  html = replaceMeta(html, 'name', 'description', entry.description);
  html = replaceMeta(html, 'name', 'robots', entry.robots);
  html = replaceMeta(html, 'property', 'og:title', entry.title);
  html = replaceMeta(html, 'property', 'og:description', entry.description);
  html = replaceMeta(html, 'property', 'og:url', canonical);
  html = replaceMeta(html, 'property', 'og:image', image);
  html = replaceMeta(html, 'name', 'twitter:title', entry.title);
  html = replaceMeta(html, 'name', 'twitter:description', entry.description);
  html = replaceMeta(html, 'name', 'twitter:image', image);
  html = html.replace(
    /<link\s+rel="canonical"[^>]*>/i,
    `<link rel="canonical" href="${escapeHtml(canonical)}">`,
  );

  if (verification) {
    html = replaceMeta(html, 'name', 'google-site-verification', verification);
  }

  const schema = entry.schema
    ? `<script type="application/ld+json" data-seo-jsonld="true">${JSON.stringify(entry.schema)}</script>`
    : '';
  html = html.replace(
    /<script\s+type="application\/ld\+json"[^>]*>[\s\S]*?<\/script>/i,
    schema,
  );
  if (schema && !html.includes('data-seo-jsonld')) {
    html = html.replace('</head>', `  ${schema}\n</head>`);
  }

  // A crawler that does not execute the SPA still gets the route's real H1,
  // summary and a small set of internal links instead of one generic shell.
  html = html.replace(/<noscript>[\s\S]*?<\/noscript>/i, fallback(entry));

  return html;
};

for (const entry of staticEntries) {
  const path = entry.path === '/' ? '/index.html' : `${entry.path}.html`;
  const file = join(dist, path);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, withHead(entry), 'utf8');
}

// One page per course, so every /course/<id> URL carries the real title,
// description, robots and Course JSON-LD before any JavaScript runs. Course
// cards are plain links now, and this is what makes those links land on real
// content for a crawler or a shared link preview.
//
// The catalogue lives behind a backend that sleeps on the free tier, so the
// build takes whichever of these answers: the live API, or seo-courses.json,
// a committed snapshot. Refresh the snapshot whenever courses are added with
// `SEO_WRITE_SNAPSHOT=1 npm run build` while the backend is awake.
const COURSE_SNAPSHOT = join(root, 'seo-courses.json');
const COURSE_FIELDS = ['id', 'title_en', 'desc_en', 'class_grade', 'board', 'duration_min'];

const readSnapshot = async () => {
  try {
    return JSON.parse(await readFile(COURSE_SNAPSHOT, 'utf8'));
  } catch {
    return [];
  }
};

const fetchCatalogue = async () => {
  const items = [];
  for (let offset = 0; ; offset += 100) {
    const res = await fetch(`${site}/api/courses?limit=100&offset=${offset}&sort=popular`, {
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const payload = await res.json();
    const page = Array.isArray(payload) ? payload : payload.items;
    if (!Array.isArray(page)) throw new Error('unexpected catalogue shape');
    items.push(...page);
    if (page.length < 100) return items;
  }
};

const loadCourses = async () => {
  try {
    return { courses: await fetchCatalogue(), live: true };
  } catch (err) {
    const snapshot = await readSnapshot();
    console.warn(`SEO: course catalogue unavailable (${err instanceof Error ? err.message : err}); using seo-courses.json (${snapshot.length} courses).`);
    return { courses: snapshot, live: false };
  }
};

const { courses, live } = await loadCourses();

if (live && process.env.SEO_WRITE_SNAPSHOT === '1') {
  const trimmed = courses.map((course) => Object.fromEntries(
    COURSE_FIELDS.filter((key) => course[key] !== undefined && course[key] !== null).map((key) => [key, course[key]]),
  ));
  await writeFile(COURSE_SNAPSHOT, `${JSON.stringify(trimmed, null, 2)}\n`, 'utf8');
  console.log(`SEO: wrote seo-courses.json (${trimmed.length} courses).`);
}

const courseEntries = courses
  .filter((course) => Number.isInteger(course.id) && course.title_en && course.desc_en)
  .map((course) => ({
    path: `/course/${course.id}`,
    // Seed titles already read "Physics — Class 11 (CBSE)"; repeating the
    // class and board after that just doubles them in the tab.
    title: `${course.title_en} | GramShiksha Academy`,
    description: course.desc_en,
    robots: 'index, follow',
    sitemap: true,
    priority: 0.6,
    changefreq: 'weekly',
    h1: course.title_en,
    summary: course.desc_en,
    schema: courseSchema(course, `${site}/course/${course.id}`),
  }));

for (const entry of courseEntries) {
  const file = join(dist, `${entry.path}.html`);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, withHead(entry), 'utf8');
}

const sitemapEntries = [
  ...entries.filter((entry) => entry.sitemap),
  ...courseEntries,
]
  .map((entry) => {
    const loc = `${site}${entry.path === '/' ? '/' : entry.path}`;
    return [
      '  <url>',
      `    <loc>${escapeHtml(loc)}</loc>`,
      `    <lastmod>${today}</lastmod>`,
      `    <changefreq>${entry.changefreq || 'monthly'}</changefreq>`,
      `    <priority>${(entry.priority ?? 0.5).toFixed(1)}</priority>`,
      '  </url>',
    ].join('\n');
  })
  .join('\n');

const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${sitemapEntries}
</urlset>
`;
await writeFile(join(dist, 'sitemap.xml'), sitemap, 'utf8');

console.log(`SEO: wrote ${staticEntries.length + courseEntries.length} static pages and ${sitemapEntries ? sitemapEntries.split('<url>').length - 1 : 0} sitemap URLs.`);
