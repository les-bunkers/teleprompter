// Writes temporary share-image pages (public/og-<lang>.html) from the built landing,
// so they can be captured at 1200x630 into public/img/og-<lang>.png, then removed.
// usage: node scripts/og.mjs write | node scripts/og.mjs clean
import { readFile, writeFile, rm } from "node:fs/promises";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const PUBLIC = join(dirname(fileURLToPath(import.meta.url)), "..", "public");
const pages = { en: "index.html", fr: "fr/index.html" };

if (process.argv[2] === "clean") {
	for (const lang of Object.keys(pages)) await rm(join(PUBLIC, `og-${lang}.html`), { force: true });
	process.exit(0);
}

for (const [lang, file] of Object.entries(pages)) {
	const html = await readFile(join(PUBLIC, file), "utf8");
	const title = html.match(/<h1 class="display hero-title">([\s\S]*?)<\/h1>/)[1];
	const brand = html.match(/<span class="brand-word">([\s\S]*?)<\/span><span class="brand-by">([\s\S]*?)<\/span>/);
	const start = html.indexOf('<div class="stage"');
	// the stage is the last child of .hero-in, closed right before the hero section ends
	const end = html.indexOf("\n  </div>\n</section>", start);
	const stage = html.slice(start, end);
	const page = `<!doctype html><html lang="${lang === "fr" ? "fr-CA" : "en"}"><head><meta charset="utf-8">
<link rel="stylesheet" href="/assets/site.css">
<style>
html,body{margin:0;width:1200px;height:630px;overflow:hidden}
body{background:radial-gradient(60% 80% at 105% 0%,rgba(76,175,80,.24),transparent 70%),radial-gradient(40% 60% at -8% 60%,rgba(76,175,80,.08),transparent 70%),#172632}
.og{display:grid;grid-template-columns:470px 1fr;align-items:center;gap:8px;height:630px;padding:0 0 0 64px;box-sizing:border-box}
.og .brand{padding:0;margin-bottom:34px}
.og .brand-word{font-size:30px}
.og .hero-title{width:auto;font-size:${lang === "fr" ? 46 : 54}px;line-height:.98;text-wrap:balance}
.og .stage{width:636px}
.og .hero-title .g{display:inline}
</style></head><body><div class="og"><div><span class="brand"><span class="brand-word">${brand[1]}</span><span class="brand-by">${brand[2]}</span></span><h1 class="display hero-title">${title}</h1></div>${stage}</div>
<script>matchMedia=(q)=>({matches:/reduced-motion/.test(q),media:q,addEventListener(){},removeEventListener(){}});</script>
<script src="/assets/site.js"></script></body></html>`;
	await writeFile(join(PUBLIC, `og-${lang}.html`), page);
}
console.log("og pages written");
