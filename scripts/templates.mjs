// HTML templates for the generated pages. Plain template literals, no framework.
import { SITE, REPO, STUDIOS } from "../content/site.mjs";
import { gate } from "./analytics-gate.mjs";

const ASSET_V = "2026121101"; // bump when site.css / site.js change (long cache)

export const esc = (s) =>
	String(s ?? "")
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;");

export function slugify(s) {
	return String(s)
		.normalize("NFD")
		.replace(/[\u0300-\u036f]/g, "")
		.toLowerCase()
		.replace(/&[a-z]+;/g, "")
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-|-$/g, "");
}

// Copy marks the green phrase of a two-tone heading with *asterisks*.
export const plain = (s) => String(s ?? "").replace(/\*/g, "");
const tone = (s) => esc(s).replace(/\*(.+?)\*/g, '<span class="g">$1</span>');

// Inline code in copy strings: `?mirror=1` → <code>.
const rich = (s) => esc(s).replace(/\?[a-z]+=[0-9a-z]+/g, (m) => `<code>${m}</code>`);

const icon = {
	arrow: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
	back: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
	play: '<svg class="i i-play" viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 6.2v11.6l9.3-5.8z" fill="currentColor" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>',
	pause: '<svg class="i i-pause" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 6.5h2.6v11H8zM13.4 6.5H16v11h-2.6z" fill="currentColor" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg>',
	minus: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
	plus: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6v12M6 12h12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
	github: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 0 0-3.16 19.49c.5.09.68-.22.68-.48v-1.7c-2.78.6-3.37-1.34-3.37-1.34-.45-1.16-1.11-1.47-1.11-1.47-.9-.62.07-.6.07-.6 1 .07 1.53 1.03 1.53 1.03.9 1.52 2.34 1.08 2.91.83.09-.65.35-1.09.63-1.34-2.22-.25-4.55-1.11-4.55-4.94 0-1.09.39-1.98 1.03-2.68-.1-.25-.45-1.27.1-2.65 0 0 .84-.27 2.75 1.02a9.56 9.56 0 0 1 5 0c1.91-1.29 2.75-1.02 2.75-1.02.55 1.38.2 2.4.1 2.65.64.7 1.03 1.59 1.03 2.68 0 3.84-2.34 4.68-4.57 4.93.36.31.68.92.68 1.85v2.74c0 .27.18.58.69.48A10 10 0 0 0 12 2z"/></svg>',
	chevron: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};

const GTM_HEAD = `<!-- Google Tag Manager -->
<script>(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
})(window,document,'script','dataLayer','GTM-P5CRZR9');</script>
<!-- End Google Tag Manager -->`;
const GTM_BODY = `<!-- Google Tag Manager (noscript) -->
<noscript><iframe src="https://www.googletagmanager.com/ns.html?id=GTM-P5CRZR9"
height="0" width="0" style="display:none;visibility:hidden"></iframe></noscript>
<!-- End Google Tag Manager (noscript) -->`;

function layout({ c, lang, title, description, path, alternates, body, jsonld = [], noindex = false, ogType = "website", bodyClass = "" }) {
	const canonical = `${SITE}${path}`;
	const alt = Object.entries(alternates || {})
		.map(([l, href]) => `<link rel="alternate" hreflang="${l}" href="${SITE}${href}">`)
		.join("\n");
	const xDefault = alternates?.en ? `<link rel="alternate" hreflang="x-default" href="${SITE}${alternates.en}">` : "";
	const ld = jsonld.map((o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, "\\u003c")}</script>`).join("\n");
	return `<!doctype html>
<html lang="${lang === "fr" ? "fr-CA" : "en"}">
<head>
<meta charset="utf-8">
${GTM_HEAD}
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
${noindex ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${canonical}">`}
${alt}
${xDefault}
<meta name="theme-color" content="#1d2b36">
<meta property="og:type" content="${ogType}">
<meta property="og:site_name" content="Les Bunkers">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${canonical}">
<meta property="og:image" content="${SITE}/img/og-${lang}.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:locale" content="${c.locale}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/img/icon.svg" type="image/svg+xml">
<link rel="preload" href="/fonts/atera-700.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/fonts/allo-variable-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/assets/site.css?v=${ASSET_V}">
${ld}
</head>
<body class="${bodyClass}">
${GTM_BODY}
<a class="skip" href="#main">${esc(c.nav.skip)}</a>
${header(c, lang, alternates)}
<main id="main">
${body}
</main>
${footer(c)}
<script src="/assets/site.js?v=${ASSET_V}" defer></script>
${gate()}
</body>
</html>
`;
}

function header(c, lang, alternates) {
	const other = lang === "en" ? "fr" : "en";
	const switchHref = alternates?.[other] || (other === "fr" ? "/fr/" : "/");
	return `<header class="nav-wrap">
<nav class="nav" aria-label="${lang === "fr" ? "Navigation principale" : "Main"}">
  <a class="brand" href="${c.home}" aria-label="${esc(c.nav.home)}"><span class="brand-word">${esc(c.brand)}</span><span class="brand-by">${esc(c.brandBy)}</span></a>
  <div class="nav-links">
    <a class="nav-link" href="${c.guidesPath}">${esc(c.nav.guides)}</a>
    <a class="nav-link" href="${REPO}" rel="noopener" target="_blank">${esc(c.nav.code)}</a>
    <a class="nav-link nav-lang" href="${switchHref}" hreflang="${other}" lang="${other}" aria-label="${esc(c.nav.switchLabel)}">${esc(c.nav.switchShort)}</a>
  </div>
  <a class="btn btn-go btn-sm nav-cta" href="${c.appHref}" rel="nofollow"><span class="long">${esc(c.nav.open)}</span><span class="short" aria-hidden="true">${esc(c.nav.openShort)}</span></a>
</nav>
</header>`;
}

function footer(c) {
	return `<footer class="footer">
<div class="wrap footer-in">
  <p class="footer-made">${esc(c.footer.made)}</p>
  <ul class="footer-links">
    <li><a href="${STUDIOS}" rel="noopener" target="_blank">${esc(c.footer.studios)}</a></li>
    <li><a href="${c.guidesPath}">${esc(c.footer.guides)}</a></li>
    <li><a href="${REPO}" rel="noopener" target="_blank">${icon.github}${esc(c.footer.code)}</a></li>
  </ul>
</div>
</footer>`;
}

// Two-tone display heading: the *marked* phrase is green.
function display(tag, text, { cls = "", id = "" } = {}) {
	return `<${tag} class="display${cls ? ` ${cls}` : ""}"${id ? ` id="${id}"` : ""}>${tone(text)}</${tag}>`;
}

function stage(c) {
	const h = c.hero;
	const lines = h.demoLines.map((l, i) => `<p class="sl" data-i="${i}">${esc(l)}</p>`).join("");
	return `<div class="stage" data-stage aria-label="${esc(h.demoLabel)}" role="group">
  <div class="laptop">
    <div class="lid">
      <span class="cam" aria-hidden="true"></span>
      <div class="screen">
        <div class="screen-bar"><span class="dot" aria-hidden="true"></span><span class="room">${esc(h.phoneRoom)}</span><span class="count" data-count>0:20</span></div>
        <div class="script" data-script aria-live="off"><div class="script-track" data-track>${lines}</div></div>
      </div>
    </div>
    <div class="base" aria-hidden="true"><span class="notch"></span></div>
  </div>
  <svg class="sync" viewBox="0 0 72 32" aria-hidden="true"><path d="M70 30 C 46 26, 26 14, 10 7" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-dasharray="0.1 7.5"/><circle cx="5" cy="5" r="4.6" fill="currentColor"/></svg>
  <div class="phone" aria-label="${esc(h.phoneLabel)}" role="group">
    <div class="phone-in">
      <div class="status" aria-hidden="true"><span>9:41</span><span class="island"></span><span class="bars"></span></div>
      <div class="phone-room"><span class="dot" aria-hidden="true"></span>${esc(h.phoneRoom)}</div>
      <button class="p-play" type="button" data-act="toggle" aria-label="${esc(h.pause)}" data-label-play="${esc(h.play)}" data-label-pause="${esc(h.pause)}">${icon.play}${icon.pause}</button>
      <div class="p-row">
        <button class="p-btn" type="button" data-act="slower"><span>${esc(h.phoneSlower)}</span>${icon.minus}</button>
        <button class="p-btn" type="button" data-act="faster"><span>${esc(h.phoneFaster)}</span>${icon.plus}</button>
      </div>
      <div class="p-readout" aria-label="${esc(h.speed)}"><strong data-speed>65</strong><span data-wpm="${esc(h.wpm)}">${esc(h.wpm.replace("{n}", "130"))}</span></div>
      <button class="p-btn p-back" type="button" data-act="back">${icon.back}<span>${esc(h.phoneBack)}</span></button>
    </div>
  </div>
</div>`;
}

export function landingPage({ c, lang, guides, alternates }) {
	const h = c.hero;
	const faqLd = {
		"@context": "https://schema.org",
		"@type": "FAQPage",
		mainEntity: c.faq.items.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
	};
	const appLd = {
		"@context": "https://schema.org",
		"@type": "WebApplication",
		name: c.brand,
		url: `${SITE}${c.home}`,
		applicationCategory: "MultimediaApplication",
		operatingSystem: "Any (web browser)",
		inLanguage: ["en", "fr"],
		isAccessibleForFree: true,
		offers: { "@type": "Offer", price: "0", priceCurrency: "CAD" },
		description: c.meta.description,
		publisher: { "@type": "Organization", name: "Les Bunkers", url: STUDIOS },
	};
	const body = `
<section class="hero">
  <div class="wrap hero-in">
    <div class="hero-copy">
      ${display("h1", h.title, { cls: "hero-title" })}
      <p class="hero-lead">${esc(h.lead)}</p>
      <a class="btn btn-go btn-lg hero-cta" href="${c.appHref}" rel="nofollow">${esc(h.cta)}</a>
    </div>
    ${stage(c)}
  </div>
</section>

<section class="band steps" aria-labelledby="steps-title">
  <div class="wrap">
    ${display("h2", c.steps.title, { cls: "steps-title", id: "steps-title" })}
    <ol class="steps-list">
      ${c.steps.items.map((s, i) => `<li class="step"><span class="step-n" aria-hidden="true">${i + 1}</span><h3>${esc(s.title)}</h3><p>${esc(s.body)}</p></li>`).join("\n      ")}
    </ol>
  </div>
</section>

<section class="features" aria-labelledby="features-title">
  <div class="wrap split">
    <div class="split-head">
      ${display("h2", c.features.title, { id: "features-title" })}
      <a class="btn btn-quiet" href="${c.appHref}" rel="nofollow">${esc(c.nav.open)}${icon.arrow}</a>
    </div>
    <dl class="rows">
      ${c.features.items.map((f) => `<div class="row"><dt>${esc(f.title)}</dt><dd>${rich(f.body)}</dd></div>`).join("\n      ")}
    </dl>
  </div>
</section>

<section class="honest" aria-labelledby="honest-title">
  <div class="wrap split">
    <div class="split-head">${display("h2", c.honest.title, { cls: "display-sm", id: "honest-title" })}</div>
    <ul class="notes">
      ${c.honest.items.map((n) => `<li>${esc(n)}</li>`).join("\n      ")}
    </ul>
  </div>
</section>

<section class="band-green studio" aria-labelledby="studio-title">
  <div class="wrap studio-in">
    ${display("h2", c.studio.title, { id: "studio-title" })}
    <div class="studio-body">
      <p>${esc(c.studio.body)}</p>
      <p class="sign">${esc(c.studio.sign)}</p>
      <div class="studio-actions">
        <a class="btn btn-ink" href="${STUDIOS}" rel="noopener" target="_blank">${esc(c.studio.cta)}${icon.arrow}</a>
        <a class="btn btn-line" href="${REPO}" rel="noopener" target="_blank">${icon.github}${esc(c.studio.code)}</a>
      </div>
    </div>
  </div>
</section>

<section class="guides-teaser" aria-labelledby="guides-title">
  <div class="wrap split">
    <div class="split-head">
      ${display("h2", c.guides.title, { id: "guides-title" })}
      <p class="split-lead">${esc(c.guides.lead)}</p>
      <a class="link-quiet" href="${c.guidesPath}">${esc(c.guides.all)}${icon.arrow}</a>
    </div>
    <ul class="guide-list">
      ${guides.map((g) => `<li><a class="guide-link" href="${g.path}"><span class="gl-title">${esc(g.h1)}</span><span class="gl-desc">${esc(g.lead)}</span><span class="gl-go">${icon.arrow}</span></a></li>`).join("\n      ")}
    </ul>
  </div>
</section>

<section class="faq" aria-labelledby="faq-title">
  <div class="wrap split">
    <div class="split-head">${display("h2", c.faq.title, { id: "faq-title" })}</div>
    <div class="faq-list">
      ${c.faq.items.map((f) => `<details class="qa"><summary><span>${esc(f.q)}</span>${icon.chevron}</summary><p>${rich(f.a)}</p></details>`).join("\n      ")}
    </div>
  </div>
</section>

<section class="close">
  <div class="wrap close-in">
    ${display("p", c.close.title, { cls: "close-title" })}
    <a class="btn btn-go btn-lg" href="${c.appHref}" rel="nofollow">${esc(c.close.cta)}</a>
  </div>
</section>`;
	return layout({ c, lang, title: c.meta.title, description: c.meta.description, path: c.home, alternates, body, jsonld: [appLd, faqLd], bodyClass: "page-landing" });
}

function calculator(c) {
	const k = c.calc;
	return `<div class="calc" data-calc>
  <label class="calc-label" for="calc-text">${esc(k.label)}</label>
  <textarea id="calc-text" rows="6" placeholder="${esc(k.placeholder)}"></textarea>
  <div class="calc-out">
    <div class="calc-cell"><strong data-words>0</strong><span>${esc(k.words)}</span></div>
    <div class="calc-cell calc-pace"><label for="calc-wpm">${esc(k.pace)}</label><div class="calc-wpm"><input id="calc-wpm" type="range" min="100" max="200" step="5" value="145"><output data-wpm>145</output><span>${esc(k.wpm)}</span></div></div>
    <div class="calc-cell"><strong data-duration>0:00</strong><span>${esc(k.duration)}</span></div>
  </div>
  <p class="calc-note">${esc(k.note)}</p>
</div>`;
}

const fmtDate = (iso, lang) => new Date(`${iso}T12:00:00Z`).toLocaleDateString(lang === "fr" ? "fr-CA" : "en-CA", { year: "numeric", month: "long", day: "numeric" });

export function guidePage({ c, lang, guide, related, alternates }) {
	const g = c.guide;
	const html = guide.html.replace(/<p>\{\{wpm-calculator\}\}<\/p>/, calculator(c));
	const ld = [
		{
			"@context": "https://schema.org",
			"@type": "Article",
			headline: guide.h1,
			description: guide.description,
			inLanguage: lang === "fr" ? "fr-CA" : "en",
			dateModified: guide.updated,
			datePublished: guide.updated,
			mainEntityOfPage: `${SITE}${guide.path}`,
			author: { "@type": "Person", name: "Olivier Lambert", url: STUDIOS },
			publisher: { "@type": "Organization", name: "Les Bunkers", url: STUDIOS },
			image: `${SITE}/img/og-${lang}.png`,
		},
		{
			"@context": "https://schema.org",
			"@type": "BreadcrumbList",
			itemListElement: [
				{ "@type": "ListItem", position: 1, name: c.brand, item: `${SITE}${c.home}` },
				{ "@type": "ListItem", position: 2, name: c.nav.guides, item: `${SITE}${c.guidesPath}` },
				{ "@type": "ListItem", position: 3, name: guide.h1, item: `${SITE}${guide.path}` },
			],
		},
	];
	if (guide.faq?.length)
		ld.push({
			"@context": "https://schema.org",
			"@type": "FAQPage",
			mainEntity: guide.faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
		});
	const body = `
<article class="article">
  <header class="wrap article-head">
    <a class="crumb" href="${c.guidesPath}">${icon.back}${esc(g.back)}</a>
    <h1 class="display article-title">${esc(guide.h1)}</h1>
    <p class="article-lead">${esc(guide.lead)}</p>
    <p class="article-meta"><span>${esc(g.by)}</span><span>${esc(g.updated)} ${esc(fmtDate(guide.updated, lang))}</span><span>${guide.minutes} ${esc(g.minutes)}</span></p>
  </header>
  <div class="wrap article-grid">
    <aside class="article-side">
      ${guide.toc.length > 2 ? `<nav class="toc" aria-label="${esc(g.onThisPage)}"><p class="side-label">${esc(g.onThisPage)}</p><ol>${guide.toc.map((t) => `<li><a href="#${t.id}">${esc(t.text)}</a></li>`).join("")}</ol></nav>` : ""}
      <div class="side-cta"><p>${esc(g.ctaBody)}</p><a class="btn btn-go btn-sm" href="${c.appHref}" rel="nofollow">${esc(c.nav.open)}</a></div>
    </aside>
    <div class="prose">
      ${html}
      ${
				guide.faq?.length
					? `<section class="article-faq" aria-labelledby="faq-h"><h2 id="faq-h">${esc(g.faq)}</h2>${guide.faq.map((f) => `<details class="qa"><summary><span>${esc(f.q)}</span>${icon.chevron}</summary><p>${rich(f.a)}</p></details>`).join("")}</section>`
					: ""
			}
      <aside class="article-cta">
        <p class="display display-sm">${esc(g.cta)}</p>
        <p>${esc(g.ctaBody)}</p>
        <a class="btn btn-go" href="${c.appHref}" rel="nofollow">${esc(c.nav.open)}</a>
      </aside>
    </div>
  </div>
  <section class="wrap related" aria-labelledby="related-h">
    <h2 class="display display-sm" id="related-h">${esc(g.related)}</h2>
    <ul class="guide-list">
      ${related.map((r) => `<li><a class="guide-link" href="${r.path}"><span class="gl-title">${esc(r.h1)}</span><span class="gl-desc">${esc(r.lead)}</span><span class="gl-go">${icon.arrow}</span></a></li>`).join("\n      ")}
    </ul>
  </section>
</article>`;
	return layout({ c, lang, title: guide.title, description: guide.description, path: guide.path, alternates, body, jsonld: ld, ogType: "article", bodyClass: "page-guide" });
}

export function guidesIndexPage({ c, lang, guides, alternates }) {
	const k = c.guidesIndex;
	const body = `
<section class="index-head wrap">
  ${display("h1", k.h1)}
  <p class="article-lead">${esc(k.lead)}</p>
</section>
<section class="wrap index-list">
  <ul class="guide-list guide-list-lg">
    ${guides.map((g) => `<li><a class="guide-link" href="${g.path}"><span class="gl-title">${esc(g.h1)}</span><span class="gl-desc">${esc(g.description)}</span><span class="gl-meta">${g.minutes} ${esc(c.guide.minutes)}</span><span class="gl-go">${icon.arrow}</span></a></li>`).join("\n    ")}
  </ul>
</section>
<section class="close">
  <div class="wrap close-in">
    ${display("p", c.close.title, { cls: "close-title" })}
    <a class="btn btn-go btn-lg" href="${c.appHref}" rel="nofollow">${esc(c.close.cta)}</a>
  </div>
</section>`;
	const ld = [
		{
			"@context": "https://schema.org",
			"@type": "CollectionPage",
			name: plain(k.h1),
			description: k.description,
			url: `${SITE}${c.guidesPath}`,
			hasPart: guides.map((g) => ({ "@type": "Article", headline: g.h1, url: `${SITE}${g.path}` })),
		},
	];
	return layout({ c, lang, title: k.title, description: k.description, path: c.guidesPath, alternates, body, jsonld: ld, bodyClass: "page-index" });
}

export function notFoundPage({ c, lang, fr }) {
	const body = `
<section class="nf wrap">
  <h1 class="display">${esc(c.notFound.title)} <span class="g" lang="fr">${esc(fr.notFound.title)}</span></h1>
  <p>${esc(c.notFound.body)}</p>
  <p lang="fr">${esc(fr.notFound.body)}</p>
  <div class="hero-actions">
    <a class="btn btn-go" href="/">${esc(c.notFound.home)}</a>
    <a class="btn btn-quiet" href="/fr/" lang="fr">${esc(fr.notFound.home)}</a>
  </div>
</section>`;
	return layout({ c, lang, title: `${c.notFound.title} | ${c.brand}`, description: c.notFound.body, path: "/404", alternates: {}, body, noindex: true, bodyClass: "page-404" });
}
