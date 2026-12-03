# Teleprompter

A free teleprompter that runs in the browser. Paste a script, open it on the screen next to your camera, scan the QR code and drive the scroll from your phone.

**Live: https://teleprompter.bunkers.studio** ([français](https://teleprompter.bunkers.studio/fr/))

Built by [Les Bunkers](https://www.lesbunkers.com), automated video and podcast studios in Québec, where it runs on the studio prompter every day. The site also carries short guides on writing for the prompter and reading it to camera ([EN](https://teleprompter.bunkers.studio/guides/), [FR](https://teleprompter.bunkers.studio/fr/guides/)).

## What it does

- **Rooms.** Every room has its own link (`/vivid_squire_714`). Every screen and phone on that link shows the same text at the same position and speed, synced over Server-Sent Events.
- **Phone remote** at `/<room>/remote`: play, pause, speed, step back, edit the text, change the size. The prompter shows a QR code for it while the room is empty.
- **Paste with formatting** from Google Docs or Word (bold, italics, headings, lists survive; everything else is stripped server-side), or load a `.txt`, `.docx` or `.rtf` file.
- **Same line breaks on every screen.** Text lays out on a 1920 px reference width and scales, so a laptop and a 4K monitor wrap identically.
- **Reading comfort:** font size up to 200 px, margins, line height, paragraph spacing, alignment, font family, contrast.
- **Mirror mode** for beam-splitter glass and a **clean output** for OBS or vMix (URL parameters below).
- **French and English** interface.

This public version scrolls at the speed you set. The studio version also follows the reader's voice and listens to USB and MQTT foot pedals; those parts need studio hardware and are not in this repo.

## URL parameters

Add to a room link. They apply to the screen that opens the link and are not synced to the room.

| Parameter | Effect |
|---|---|
| `?lang=fr` / `?lang=en` | Interface language (otherwise: saved choice, then the browser's language) |
| `?mirror=1` (alias `flip`) | Flip the whole page horizontally for a glass prompter |
| `?hud=0` (alias `controls`) | Hide every control, for a browser source in OBS or vMix |
| `?scale=1.5` (alias `dpi`) | Override the automatic scale |

## Keyboard (prompter screen)

| Key | Action |
|---|---|
| `Space` | Play / pause |
| `↑` / `↓` | Faster / slower (±10 px/s, range 5–500) |
| `←` / `→` | Step back / forward in the script |
| `Esc` | Back to the top |
| `+` / `−` | Bigger / smaller text |

The mouse wheel also scrolls.

## How it is built

One Cloudflare Worker with static assets and a Durable Object.

```
content/site.mjs           every word on the landing, guide index and 404 (EN + FR)
content/guides/<lang>/*.md guides, frontmatter: title, description, h1, lead, slug, alt (twin slug), updated, faq
scripts/build.mjs          writes the landing, guides, 404, sitemap.xml and robots.txt into public/
scripts/templates.mjs      HTML templates (meta, hreflang, JSON-LD)
public/assets/             site.css, site.js (landing demo, reading-time calculator)
public/_app/               the teleprompter itself: room.html, remote.html, sample.txt
src/worker.js              routing + the Room Durable Object (state, SSE fan-out, HTML sanitizer)
wrangler.jsonc             Worker config (route, assets, Durable Object binding)
```

Static files are served first. The Worker runs for everything else:

| Route | Method | Purpose |
|---|---|---|
| `/new`, `/app` | GET | 302 to a fresh room (`adjective_noun_###`), keeps `?lang` |
| `/healthz` | GET | Liveness probe |
| `/<room>` | GET | Prompter screen (`noindex`) |
| `/<room>/remote` | GET | Phone remote (`noindex`) |
| `/<room>/events` | GET | SSE stream of the room's state |
| `/<room>/status` | GET | Room state as JSON |
| `/<room>/sample` | GET | Sample script |
| `/<room>/text` | POST / DELETE | Set (sanitized HTML) or clear the text |
| `/<room>/control` | POST | `play`, `pause`, `reset`, `scroll`, `sync`, `pedal` |
| `/<room>/settings` | POST | Font size, speed, margins, line height, alignment… |

Room names match `^[a-z0-9][a-z0-9_-]{0,63}$`; site paths (`fr`, `guides`, `new`, …) are reserved.

**Rooms are public and temporary.** Anyone with the link can read and change the script. One hour after the last change, once no screen is connected, the room's Durable Object alarm erases its state.

## Develop

Node 20+.

```bash
npm install
npm run dev      # builds the site, then wrangler dev on http://localhost:8787
```

Edit copy in `content/`, styles and scripts in `public/assets/`, the app in `public/_app/`. `npm run build` regenerates the static pages; the generated files are gitignored.

## Deploy

```bash
npm run deploy   # build + wrangler deploy
```

Deploys to the `teleprompter.bunkers.studio/*` route on the Les Bunkers Cloudflare account. A fork needs its own `routes` (or `workers_dev: true`) in `wrangler.jsonc`.

### Fonts

Body text uses [Allo](public/fonts/allo-OFL.txt) (SIL Open Font License, included). The display face on the live site is Atera, a commercial font that is not in this repository: `public/fonts/atera-700.woff2` is gitignored, and without it the headings fall back to Allo. Drop in your own display font under that name, or change `--display` in `public/assets/site.css`.

## Origin

Started as a port of the Windows teleprompter used in the Les Bunkers studios, first to Python + aiohttp, then to a Cloudflare Worker with one Durable Object per room. Features from the studio version were merged in, minus voice follow, dictation and the hardware pedal bridges.

## License

[MIT](LICENSE), © 2026 Les Bunkers. Use, change and ship it, commercially too; keep the copyright notice and license text with any copy. The Allo font keeps its own [SIL Open Font License](public/fonts/allo-OFL.txt).
