// Teleprompter Worker: landing, guides and app pages come from static assets
// (public/); this script handles rooms. Each /{slug} is one room, backed by one
// Durable Object that holds the script, settings and play state, and streams
// every change to connected screens and phones over server-sent events.

import { DurableObject } from "cloudflare:workers";
import { analyticsScript, proxyPostHog } from "./analytics.js";

const SLUG_RE = /^[a-z0-9][a-z0-9_-]{0,63}$/;
const IDLE_TTL_MS = 60 * 60 * 1000; // forget a room an hour after its last change, once nobody is connected
const PING_MS = 15_000;
const SYNC_SAVE_MS = 5_000; // write the moving scroll position to storage at most this often
const MAX_BODY_BYTES = 2 * 1024 * 1024;

// Paths that belong to the site, never to a room. Most are static folders the
// asset layer serves first; listing them here keeps /fr, /guides... from ever
// becoming a room when the asset is missing.
const RESERVED = new Set([
	"new", "app", "fr", "en", "guides", "lib", "fonts", "img", "assets", "api",
	"healthz", "robots", "sitemap", "remote", "sample", "events", "status", "ingest",
]);

const DEFAULT_SETTINGS = {
	font_size: 88, // at 50 px/s on the 1920 px reference width: about 150 words per minute
	scroll_speed: 65,
	scroll_step: 100,
	margin_left: 10,
	margin_right: 10,
	line_height: 1.5,
	paragraph_spacing: 1,
	text_align: "left",
	font_family: "allo",
	font_contrast: 100,
	show_progress: true, // bar and time left on the prompter
	reading_marker: true, // green bar beside the line to read
	voice_lead: 3, // voice follow: words shown ahead of the last one heard
};

const BOUNDS = {
	font_size: [12, 200],
	scroll_speed: [5, 500],
	scroll_step: [20, 500],
	margin_left: [0, 45],
	margin_right: [0, 45],
	line_height: [1, 3],
	paragraph_spacing: [0, 3],
	font_contrast: [30, 100],
	voice_lead: [0, 15],
};
const INT_KEYS = new Set(["font_size", "scroll_speed", "scroll_step", "margin_left", "margin_right", "font_contrast", "voice_lead"]);
const BOOL_KEYS = new Set(["show_progress", "reading_marker"]);
const ALIGNS = new Set(["left", "center", "justify"]);
const FONTS = new Set(["allo", "system", "serif", "sans-serif", "monospace", "Georgia", "Arial", "Verdana", "Times New Roman"]);

// Canonical content model, shared with cleanHtml() in public/assets/app/script.js:
// block tags p, h1-h6, blockquote, ul, ol, li; inline tags b, strong, i, em, u, br.
// <div> (contenteditable's line wrapper) becomes <p>; any other tag is unwrapped
// (text kept, markup dropped); attributes are always dropped. Idempotent.
const ALLOWED_TAGS = new Set(["b", "strong", "i", "em", "u", "p", "br", "ul", "ol", "li", "h1", "h2", "h3", "h4", "h5", "h6", "blockquote"]);

const json = (body, status = 200) => Response.json(body, { status, headers: { "cache-control": "no-store" } });
const isNum = (v) => typeof v === "number" && Number.isFinite(v);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function sanitizeHtml(raw) {
	if (!raw) return "";
	return String(raw)
		.replace(/<!--[\s\S]*?-->/g, "")
		.replace(/<(script|style|template|iframe|object)\b[\s\S]*?<\/\1\s*>/gi, "")
		.replace(/<(\/?)([a-zA-Z][a-zA-Z0-9]*)\b[^>]*>/g, (m, close, tag) => {
			tag = tag.toLowerCase();
			if (tag === "div") tag = "p";
			if (!ALLOWED_TAGS.has(tag)) return "";
			return close ? `</${tag}>` : `<${tag}>`;
		})
		.replace(/>\r?\n\s*</g, "><")
		.trim();
}

function clampSettings(incoming, current) {
	const out = { ...current };
	for (const [k, v] of Object.entries(incoming)) {
		if (k in BOUNDS && isNum(v)) {
			out[k] = clamp(v, ...BOUNDS[k]);
			if (INT_KEYS.has(k)) out[k] = Math.trunc(out[k]);
		} else if (k === "text_align" && ALIGNS.has(v)) out[k] = v;
		else if (k === "font_family" && FONTS.has(v)) out[k] = v;
		else if (BOOL_KEYS.has(k) && typeof v === "boolean") out[k] = v;
	}
	return out;
}

const ADJ = ["amber", "brave", "calm", "clever", "cosmic", "crimson", "dapper", "eager", "fancy", "gentle", "golden", "happy", "jolly", "keen", "lucky", "mellow", "nimble", "noble", "plucky", "quiet", "rapid", "royal", "shiny", "snappy", "sunny", "swift", "tidy", "vivid", "witty", "zesty"];
const NOUN = ["badger", "comet", "falcon", "harbor", "heron", "jester", "lantern", "maple", "meteor", "otter", "panda", "pebble", "pilot", "quasar", "raven", "rocket", "sailor", "squire", "summit", "tiger", "tulip", "voyager", "walrus", "willow", "wizard", "zoomer"];

function generateSlug() {
	const r = new Uint32Array(3);
	crypto.getRandomValues(r);
	return `${ADJ[r[0] % ADJ.length]}_${NOUN[r[1] % NOUN.length]}_${(r[2] % 900) + 100}`;
}

async function asset(env, url, path, { status = 200, noindex = false } = {}) {
	const res = await env.ASSETS.fetch(new Request(new URL(path, url.origin)));
	const headers = new Headers(res.headers);
	if (noindex) {
		headers.set("x-robots-tag", "noindex, nofollow");
		// A room link lets anyone edit its script: links followed from a room carry the origin only.
		headers.set("referrer-policy", "strict-origin");
	}
	return new Response(res.body, { status: res.ok ? status : res.status, headers });
}

const notFound = (env, url) => asset(env, url, "/404", { status: 404, noindex: true });

// ---- Voice follow access -------------------------------------------------
// Voice follow streams the reader's microphone to a paid speech-to-text
// service, so it only runs for browsers that hold the access cookie. Two
// secrets turn it on (npx wrangler secret put <NAME>):
//   VOICE_ACCESS_CODE   what a person types (or opens as /<room>#voice=<code>)
//   ELEVENLABS_API_KEY  never leaves the Worker: browsers get single-use tokens
// With either one missing the feature stays greyed out for everybody.
const VOICE_COOKIE = "voice_access";
const VOICE_DAYS = 180;
const VOICE_TOKEN_URL = "https://api.elevenlabs.io/v1/single-use-token/realtime_scribe";

const voiceConfigured = (env) => Boolean(env.VOICE_ACCESS_CODE && (env.ELEVENLABS_API_KEY || env.ELEVENLABS_TOKEN_URL));

async function hmacHex(secret, text) {
	const enc = new TextEncoder();
	const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
	const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(text)));
	return [...sig].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Compares digests, so neither the length nor the content leaks through timing.
async function sameSecret(a, b) {
	const enc = new TextEncoder();
	const [x, y] = await Promise.all([a, b].map((v) => crypto.subtle.digest("SHA-256", enc.encode(v))));
	return crypto.subtle.timingSafeEqual(x, y);
}

// The cookie is "<expiry>.<hmac of it>": changing VOICE_ACCESS_CODE revokes every one.
async function hasVoiceAccess(request, env) {
	if (!voiceConfigured(env)) return false;
	const cookie = (request.headers.get("cookie") || "").match(new RegExp(`(?:^|;\\s*)${VOICE_COOKIE}=(\\d+)\\.([0-9a-f]{64})`));
	if (!cookie || Number(cookie[1]) < Date.now()) return false;
	return sameSecret(cookie[2], await hmacHex(env.VOICE_ACCESS_CODE, cookie[1]));
}

function voiceCookie(url, value, maxAge) {
	const secure = url.protocol === "https:" ? "; Secure" : "";
	return `${VOICE_COOKIE}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Strict${secure}`;
}

async function voiceApi(request, env, url, action) {
	if (request.method === "GET" && action === "") return json({ configured: voiceConfigured(env), allowed: await hasVoiceAccess(request, env) });
	if (request.method !== "POST") return json({ ok: false, error: "not found" }, 404);
	if (!voiceConfigured(env)) return json({ ok: false, error: "unavailable" }, 403);

	if (env.VOICE_LIMIT) {
		const ip = request.headers.get("cf-connecting-ip") || "local";
		const { success } = await env.VOICE_LIMIT.limit({ key: `${action}:${ip}` });
		if (!success) return json({ ok: false, error: "slow down" }, 429);
	}

	if (action === "unlock") {
		const body = await request.json().catch(() => null);
		if (!(await sameSecret(String(body?.code ?? "").trim(), env.VOICE_ACCESS_CODE))) return json({ ok: false, error: "wrong code" }, 403);
		const expiry = String(Date.now() + VOICE_DAYS * 86_400_000);
		const res = json({ ok: true });
		res.headers.append("set-cookie", voiceCookie(url, `${expiry}.${await hmacHex(env.VOICE_ACCESS_CODE, expiry)}`, VOICE_DAYS * 86_400));
		return res;
	}
	if (action === "token") {
		if (!(await hasVoiceAccess(request, env))) return json({ ok: false, error: "no access" }, 403);
		const headers = { "user-agent": "teleprompter" };
		if (env.ELEVENLABS_API_KEY) headers["xi-api-key"] = env.ELEVENLABS_API_KEY;
		const res = await fetch(env.ELEVENLABS_TOKEN_URL || VOICE_TOKEN_URL, { method: "POST", headers }).catch(() => null);
		const token = res?.ok ? (await res.json().catch(() => null))?.token : null;
		if (!token) {
			console.error("speech token request failed", res?.status ?? "no answer");
			return json({ ok: false, error: "speech service unavailable" }, 502);
		}
		return json({ ok: true, token });
	}
	return json({ ok: false, error: "not found" }, 404);
}

export default {
	async fetch(request, env, ctx) {
		const url = new URL(request.url);
		const parts = url.pathname.split("/").filter(Boolean);

		if (url.pathname === "/healthz") return json({ ok: true });

		// "Open the teleprompter": a fresh room, keeping ?lang so the app opens in the visitor's language.
		if (parts.length === 1 && (parts[0] === "new" || parts[0] === "app")) {
			const lang = url.searchParams.get("lang");
			const query = lang === "fr" || lang === "en" ? `?lang=${lang}` : "";
			return Response.redirect(`${url.origin}/${generateSlug()}${query}`, 302);
		}

		if (parts[0] === "ingest") return proxyPostHog(request, ctx, url);

		if (parts[0] === "api") {
			if (url.pathname === "/api/ph.js") return analyticsScript(request, env);
			if (parts[1] === "voice" && parts.length <= 3) return voiceApi(request, env, url, parts[2] || "");
			return json({ ok: false, error: "not found" }, 404);
		}

		// App files are only reachable through a room.
		if (parts[0] === "_app" || parts.length === 0) return notFound(env, url);

		const [slug, action = ""] = parts;
		if (!SLUG_RE.test(slug) || RESERVED.has(slug) || parts.length > 2) return notFound(env, url);

		if (request.method === "GET" || request.method === "HEAD") {
			if (action === "") return asset(env, url, "/_app/room", { noindex: true });
			if (action === "remote") return asset(env, url, "/_app/remote", { noindex: true });
			if (action === "sample") return asset(env, url, `/_app/sample.${url.searchParams.get("lang") === "fr" ? "fr" : "en"}.txt`, { noindex: true });
		}

		const room = env.ROOMS.get(env.ROOMS.idFromName(slug));
		return room.fetch(new Request(`https://room/${slug}/${action}${url.search}`, request));
	},
};

// One room. The stored state (script, settings, play state, position) survives
// eviction; who is connected, voice follow and reading progress live in memory.
//
// Two kinds of clients connect to /events: screens (prompters, which know the
// layout and therefore the scroll position) and remotes (phones, which don't).
// One screen is the leader: it reports the position and the reading progress.
export class Room extends DurableObject {
	constructor(ctx, env) {
		super(ctx, env);
		this.clients = new Map(); // stream writer -> { cid, role, voice, hidden }
		this.leader = null; // cid of the screen the others follow
		this.voice = { mode: "speed", on: false, listener: null, status: "", detail: "" };
		this.progress = null;
		this.ping = null;
		this.savedAt = 0;
		this.state = null;
		ctx.blockConcurrencyWhile(async () => {
			const saved = await ctx.storage.get("state");
			this.state = { ...freshState(), ...saved };
			this.state.settings = { ...DEFAULT_SETTINGS, ...saved?.settings };
		});
	}

	async fetch(request) {
		const url = new URL(request.url);
		const [, slug, action] = url.pathname.split("/");
		const m = request.method;

		if (m === "GET" && action === "events") return this.events(url.searchParams);
		if (m === "GET" && action === "status")
			return json({
				ok: true,
				slug,
				client_count: this.clients.size,
				is_playing: this.state.is_playing,
				scroll_position: this.state.scroll_position,
				progress: this.progress,
			});
		if (action === "text" && m === "DELETE") return this.setText({ text: "" });
		if (m !== "POST") return json({ ok: false, error: "not found" }, 404);
		if (Number(request.headers.get("content-length") || 0) > MAX_BODY_BYTES) return json({ ok: false, error: "too large" }, 413);

		let body;
		try {
			body = await request.json();
		} catch {
			return json({ ok: false, error: "invalid body" }, 400);
		}
		if (action === "text") return this.setText(body);
		if (action === "control") return this.control(body || {});
		if (action === "settings") return this.setSettings(body);
		return json({ ok: false, error: "not found" }, 404);
	}

	async setText(body) {
		const s = this.state;
		const text = sanitizeHtml(String(body?.text ?? ""));
		// A typo fixed mid-read keeps the reader's place; a new script starts at the top.
		const fresh = !s.text || !text || body?.fresh === true;
		s.text = text;
		if (fresh) Object.assign(s, { is_playing: false, scroll_position: 0, pedal_value: 0 });
		await this.commit({ type: "text", text, fresh, from: body?.from });
		if (!text) this.setVoice({ on: false });
		return json({ ok: true });
	}

	async control(body) {
		const s = this.state;
		const { action, position, from } = body;
		const reply = { type: "control", action, from };

		if (action === "play" || action === "pause") {
			s.is_playing = action === "play";
			s.pedal_value = 0;
			// Only a screen knows where the text is. A phone sends no position, and
			// then nobody moves: each screen plays or stops where it stands.
			if (isNum(position)) reply.scroll_position = s.scroll_position = Math.max(0, position);
			if (action === "play") this.setVoice({ mode: "speed", on: false });
			else this.setVoice({ on: false });
		} else if (action === "reset") {
			Object.assign(s, { is_playing: false, scroll_position: 0, pedal_value: 0 });
			reply.scroll_position = 0;
			this.setVoice({ on: false });
		} else if (action === "scroll") {
			if (!isNum(body.delta)) return json({ ok: false, error: "invalid delta" }, 400);
			s.scroll_position = Math.max(0, s.scroll_position + body.delta);
			reply.delta = body.delta;
		} else if (action === "pedal") {
			if (!isNum(body.value)) return json({ ok: false, error: "invalid value" }, 400);
			s.pedal_value = clamp(Math.trunc(body.value), -100, 100);
			s.is_playing = s.pedal_value !== 0;
		} else if (action === "sync") {
			return this.sync(position, from);
		} else if (action === "progress") {
			return this.setProgress(body);
		} else if (action === "visibility") {
			for (const c of this.clients.values()) if (c.cid === from) c.hidden = Boolean(body.hidden);
			this.electLeader();
			return json({ ok: true });
		} else if (action === "bye") {
			for (const [w, c] of this.clients) if (c.cid === from) this.drop(w);
			return json({ ok: true });
		} else if (action?.startsWith?.("voice")) {
			return this.voiceControl(action, body);
		} else {
			return json({ ok: false, error: "unknown action" }, 400);
		}
		this.electLeader(from);
		await this.commit({ ...reply, is_playing: s.is_playing, pedal_value: s.pedal_value });
		return json({ ok: true });
	}

	// The leader's position, several times a second while it plays: relayed to
	// the other screens, written to storage only now and then.
	async sync(position, from) {
		if (!isNum(position)) return json({ ok: false, error: "invalid position" }, 400);
		this.state.scroll_position = Math.max(0, position);
		this.electLeader(from);
		const message = { type: "sync", scroll_position: this.state.scroll_position, from };
		if (Date.now() - this.savedAt > SYNC_SAVE_MS) await this.commit(message);
		else this.broadcast(message);
		return json({ ok: true });
	}

	setProgress({ percent, seconds_left, wpm, from }) {
		if (!isNum(percent)) return json({ ok: false, error: "invalid progress" }, 400);
		this.progress = { percent: clamp(percent, 0, 100), seconds_left: isNum(seconds_left) ? Math.max(0, seconds_left) : null, wpm: isNum(wpm) ? Math.max(0, wpm) : null };
		this.broadcast({ type: "progress", progress: this.progress, from });
		return json({ ok: true });
	}

	async setSettings(body) {
		const incoming = body && typeof body.settings === "object" && body.settings ? body.settings : body;
		if (!incoming || typeof incoming !== "object" || Array.isArray(incoming)) return json({ ok: false, error: "invalid body" }, 400);
		this.state.settings = clampSettings(incoming, this.state.settings);
		await this.commit({ type: "settings", settings: this.state.settings, from: body?.from });
		return json({ ok: true, settings: this.state.settings });
	}

	// ---- voice follow: one screen listens, every screen follows its position ----

	async voiceControl(action, body) {
		const { from } = body;
		if (action === "voice") {
			if (!body.on) {
				this.setVoice({ on: false });
				return json({ ok: true });
			}
			const able = this.screens().filter((c) => c.voice);
			const self = able.find((c) => c.cid === from);
			if (!able.length) return json({ ok: false, error: "no access" }, 403);
			if (self) {
				this.state.is_playing = false;
				this.electLeader(from);
				this.setVoice({ mode: "voice", on: true, listener: from, status: "connecting", detail: "" });
				await this.commit({ type: "control", action: "pause", is_playing: false, pedal_value: 0, from });
			} else {
				// A phone asks: the screen that has the microphone starts it.
				const target = (able.find((c) => c.cid === this.leader) || able[0]).cid;
				this.setVoice({ mode: "voice" });
				this.broadcast({ type: "voice_request", target });
			}
			return json({ ok: true });
		}
		if (action === "voice_mode") {
			if (body.mode === "speed") this.setVoice({ mode: "speed", on: false });
			else if (this.screens().some((c) => c.voice)) this.setVoice({ mode: "voice" });
			return json({ ok: true });
		}
		// The rest comes from the listening screen only
		if (!this.voice.on || from !== this.voice.listener) return json({ ok: false, error: "not listening" }, 409);
		if (action === "voice_status") this.setVoice({ status: String(body.status || "").slice(0, 20), detail: String(body.detail || "").slice(0, 160) });
		else if (action === "voice_heard") this.broadcast({ type: "voice_heard", from });
		else if (action === "voice_at") {
			const keys = ["word_index", "word_count", "next_start", "next_end", "pace"];
			if (!keys.every((k) => isNum(body[k]))) return json({ ok: false, error: "invalid position" }, 400);
			this.broadcast({ type: "voice_at", from, ...Object.fromEntries(keys.map((k) => [k, body[k]])) });
		} else return json({ ok: false, error: "unknown action" }, 400);
		return json({ ok: true });
	}

	setVoice(change) {
		const before = JSON.stringify(this.voice);
		Object.assign(this.voice, change);
		if (!this.voice.on) Object.assign(this.voice, { listener: null, status: "", detail: "" });
		if (JSON.stringify(this.voice) !== before) this.announce();
	}

	// ---- connections ----

	screens() {
		return [...this.clients.values()].filter((c) => c.role === "screen");
	}

	// The last screen somebody touched leads; a hidden tab hands over.
	electLeader(preferred) {
		const screens = this.screens();
		const awake = screens.filter((c) => !c.hidden);
		const pool = awake.length ? awake : screens;
		const next = pool.find((c) => c.cid === preferred) || pool.find((c) => c.cid === this.leader) || pool[0];
		const leader = next?.cid ?? null;
		if (leader !== this.leader) {
			this.leader = leader;
			this.announce();
		}
	}

	roomMessage() {
		const screens = this.screens();
		return {
			type: "room",
			screens: screens.length,
			remotes: this.clients.size - screens.length,
			leader: this.leader,
			voice: { ready: screens.some((c) => c.voice), ...this.voice },
		};
	}

	announce() {
		this.broadcast(this.roomMessage());
	}

	// Persist, push to every open stream, and push back the idle wipe.
	async commit(message) {
		this.savedAt = Date.now();
		await this.ctx.storage.put("state", this.state);
		await this.ctx.storage.setAlarm(Date.now() + IDLE_TTL_MS);
		this.broadcast(message);
	}

	broadcast(message) {
		const bytes = new TextEncoder().encode(typeof message === "string" ? message : `data: ${JSON.stringify(message)}\n\n`);
		for (const w of this.clients.keys()) w.write(bytes).catch(() => this.drop(w));
	}

	drop(writer) {
		const client = this.clients.get(writer);
		if (!this.clients.delete(writer)) return;
		writer.close().catch(() => {});
		if (!this.clients.size) {
			clearInterval(this.ping);
			this.ping = null;
			this.leader = null;
			this.progress = null;
			this.voice = { mode: "speed", on: false, listener: null, status: "", detail: "" };
			this.ctx.storage.put("state", this.state);
			this.ctx.storage.setAlarm(Date.now() + IDLE_TTL_MS);
			return;
		}
		// The same page reconnecting keeps its place
		if ([...this.clients.values()].some((c) => c.cid === client.cid)) return;
		if (this.voice.listener === client.cid) Object.assign(this.voice, { on: false, listener: null, status: "", detail: "" });
		if (!this.screens().some((c) => c.voice)) this.voice.mode = "speed";
		this.electLeader();
		this.announce();
	}

	events(params) {
		const { readable, writable } = new TransformStream();
		const writer = writable.getWriter();
		const cid = (params.get("cid") || crypto.randomUUID()).slice(0, 40);
		const role = params.get("role") === "remote" ? "remote" : "screen";
		for (const [w, c] of this.clients) if (c.cid === cid) this.drop(w);
		this.clients.set(writer, { cid, role, voice: params.get("voice") === "1", hidden: false });
		writer.closed.then(() => this.drop(writer), () => this.drop(writer));

		const snapshot = { type: "state", ...this.state, progress: this.progress };
		writer.write(new TextEncoder().encode(`data: ${JSON.stringify(snapshot)}\n\n`)).catch(() => this.drop(writer));
		this.electLeader();
		this.announce();
		if (!this.ping) this.ping = setInterval(() => this.broadcast(": ping\n\n"), PING_MS);
		return new Response(readable, {
			headers: {
				"content-type": "text/event-stream",
				"cache-control": "no-cache, no-transform",
				"x-accel-buffering": "no",
			},
		});
	}

	// An hour after the last change with nobody connected, forget the room.
	async alarm() {
		if (this.clients.size) {
			await this.ctx.storage.setAlarm(Date.now() + IDLE_TTL_MS);
			return;
		}
		await this.ctx.storage.deleteAll();
		this.state = freshState();
	}
}

function freshState() {
	return { text: "", is_playing: false, scroll_position: 0, pedal_value: 0, settings: { ...DEFAULT_SETTINGS } };
}
