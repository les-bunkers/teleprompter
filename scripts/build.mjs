// Builds the static site into public/: landing (EN at /, FR at /fr/), guide
// index and guide pages from content/guides/<lang>/*.md, 404, sitemap.xml and
// robots.txt. The app pages in public/_app/ are hand-written and left alone.
//
// usage: node scripts/build.mjs

import { copyFile, mkdir, readdir, readFile, writeFile, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { marked } from "marked";
import { parse as parseYaml } from "yaml";
import { SITE, copy } from "../content/site.mjs";
import { landingPage, guidePage, guidesIndexPage, notFoundPage, slugify } from "./templates.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PUBLIC = join(ROOT, "public");
const LANGS = ["en", "fr"];
const prefix = (lang) => (lang === "en" ? "" : `/${lang}`);

// marked hands back escaped HTML (l&#39;écran). Ids and the "On this page" list
// need the plain text, which the templates escape once on output.
const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const toText = (html) =>
	html
		.replace(/<[^>]+>/g, "")
		.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
		.replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
		.replace(/&([a-z]+);/g, (m, name) => ENTITIES[name] ?? m);

// h2/h3 get stable ids so the guide's "On this page" list can link to them.
marked.use({
	gfm: true,
	renderer: {
		heading({ tokens, depth }) {
			const text = this.parser.parseInline(tokens);
			const id = slugify(toText(text));
			return `<h${depth} id="${id}">${text}</h${depth}>\n`;
		},
		link({ href, title, tokens }) {
			const text = this.parser.parseInline(tokens);
			const external = /^https?:\/\//.test(href) && !href.startsWith(SITE);
			const app = href.startsWith("/new");
			const rel = external ? ' rel="noopener" target="_blank"' : app ? ' rel="nofollow"' : "";
			return `<a href="${href}"${title ? ` title="${title}"` : ""}${rel}>${text}</a>`;
		},
		table(token) {
			// Wide tables scroll inside their own box on phones instead of the page.
			const html = marked.Renderer.prototype.table.call(this, token);
			return `<div class="table-wrap">${html}</div>\n`;
		},
	},
});

function splitFrontmatter(raw, file) {
	const m = raw.replace(/^﻿/, "").match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
	if (!m) throw new Error(`${file}: missing frontmatter`);
	return { meta: parseYaml(m[1]), body: m[2] };
}

async function loadGuides(lang) {
	const dir = join(ROOT, "content", "guides", lang);
	const files = (await readdir(dir)).filter((f) => f.endsWith(".md")).sort();
	const guides = [];
	for (const file of files) {
		const { meta, body } = splitFrontmatter(await readFile(join(dir, file), "utf8"), file);
		for (const key of ["title", "description", "h1", "lead", "slug", "alt", "updated"]) {
			if (!meta[key]) throw new Error(`${lang}/${file}: frontmatter needs "${key}"`);
		}
		const words = body.split(/\s+/).filter(Boolean).length;
		const html = marked.parse(body);
		const toc = [...html.matchAll(/<h2 id="([^"]+)">([\s\S]*?)<\/h2>/g)].map(([, id, text]) => ({ id, text: toText(text) }));
		guides.push({ ...meta, lang, html, toc, minutes: Math.max(1, Math.round(words / 230)), path: `${prefix(lang)}/guides/${meta.slug}`, updated: String(meta.updated) });
	}
	return guides;
}

async function write(path, html) {
	const out = join(PUBLIC, path);
	await mkdir(dirname(out), { recursive: true });
	await writeFile(out, html);
}

const guides = Object.fromEntries(await Promise.all(LANGS.map(async (l) => [l, await loadGuides(l)])));

// Every guide must have its twin in the other language: hreflang pairs are the point.
for (const lang of LANGS) {
	const other = lang === "en" ? "fr" : "en";
	for (const g of guides[lang]) {
		const twin = guides[other].find((t) => t.slug === g.alt);
		if (!twin) throw new Error(`${lang}/${g.slug}: twin "${g.alt}" not found in ${other}`);
		g.twin = twin;
	}
}

for (const dir of ["fr", "guides"]) await rm(join(PUBLIC, dir), { recursive: true, force: true });

const urls = [];
for (const lang of LANGS) {
	const c = copy[lang];
	const other = lang === "en" ? "fr" : "en";

	await write(lang === "en" ? "index.html" : `${lang}/index.html`, landingPage({ c, lang, guides: guides[lang], alternates: { [lang]: c.home, [other]: copy[other].home } }));
	urls.push({ loc: c.home, alternates: { en: copy.en.home, fr: copy.fr.home }, priority: "1.0" });

	await write(`${prefix(lang).slice(1)}${lang === "en" ? "" : "/"}guides/index.html`, guidesIndexPage({ c, lang, guides: guides[lang], alternates: { [lang]: c.guidesPath, [other]: copy[other].guidesPath } }));
	urls.push({ loc: c.guidesPath, alternates: { en: copy.en.guidesPath, fr: copy.fr.guidesPath }, priority: "0.8" });

	for (const g of guides[lang]) {
		const related = guides[lang].filter((r) => r.slug !== g.slug);
		await write(`${g.path.slice(1)}.html`, guidePage({ c, lang, guide: g, related, alternates: { [lang]: g.path, [other]: g.twin.path } }));
		urls.push({ loc: g.path, alternates: { [lang]: g.path, [other]: g.twin.path }, lastmod: g.updated, priority: "0.7" });
	}
}

await write("404.html", notFoundPage({ c: copy.en, lang: "en", fr: copy.fr }));

const today = new Date().toISOString().slice(0, 10);
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls
	.map(
		(u) => `  <url>
    <loc>${SITE}${u.loc}</loc>
    <lastmod>${u.lastmod || today}</lastmod>
    <priority>${u.priority}</priority>
${Object.entries(u.alternates)
	.sort()
	.map(([l, href]) => `    <xhtml:link rel="alternate" hreflang="${l}" href="${SITE}${href}"/>`)
	.join("\n")}
    <xhtml:link rel="alternate" hreflang="x-default" href="${SITE}${u.alternates.en}"/>
  </url>`,
	)
	.join("\n")}
</urlset>
`;
await write("sitemap.xml", sitemap);

await write(
	"robots.txt",
	`User-agent: *
Allow: /
# /new creates a fresh room on every visit; rooms are private-ish scratch space.
Disallow: /new

Sitemap: ${SITE}/sitemap.xml
`,
);

// Browser libraries the app loads on demand, served from our own domain.
const VENDOR = join(PUBLIC, "assets", "app", "vendor");
await mkdir(VENDOR, { recursive: true });
await copyFile(join(ROOT, "node_modules", "qrcode-generator", "qrcode.js"), join(VENDOR, "qrcode.js"));
await copyFile(join(ROOT, "node_modules", "mammoth", "mammoth.browser.min.js"), join(VENDOR, "mammoth.js"));

console.log(`built ${urls.length} pages + 404, sitemap.xml, robots.txt`);
