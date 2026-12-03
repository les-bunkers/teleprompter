// Teleprompter Worker: landing, guides and app pages come from static assets
// (public/); this script handles rooms. Each /{slug} is one room, backed by one
// Durable Object that holds the script, settings and play state, and streams
// every change to connected screens and phones over server-sent events.

import { DurableObject } from "cloudflare:workers";

const SLUG_RE = /^[a-z0-9][a-z0-9_-]{0,63}$/;
const IDLE_TTL_MS = 60 * 60 * 1000; // forget a room an hour after its last change, once nobody is connected
const PING_MS = 15_000;
const MAX_BODY_BYTES = 2 * 1024 * 1024;

// Paths that belong to the site, never to a room. Most are static folders the
// asset layer serves first; listing them here keeps /fr, /guides... from ever
// becoming a room when the asset is missing.
const RESERVED = new Set([
	"new", "app", "fr", "en", "guides", "lib", "fonts", "img", "assets", "api",
	"healthz", "robots", "sitemap", "remote", "sample", "events", "status",
]);

const DEFAULT_SETTINGS = {
	font_size: 48,
	scroll_speed: 50,
	scroll_step: 100,
	margin_left: 10,
	margin_right: 10,
	line_height: 1.5,
	paragraph_spacing: 1,
	text_align: "center",
	font_family: "system",
	font_contrast: 100,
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
};
const INT_KEYS = new Set(["font_size", "scroll_speed", "scroll_step", "margin_left", "margin_right", "paragraph_spacing", "font_contrast"]);
const ALIGNS = new Set(["left", "center", "justify"]);
const FONTS = new Set(["system", "serif", "sans-serif", "monospace", "Georgia", "Arial", "Verdana", "Times New Roman"]);

// Canonical content model, shared with sanitizeHtml() in public/_app/room.html:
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
	if (noindex) headers.set("x-robots-tag", "noindex, nofollow");
	return new Response(res.body, { status: res.ok ? status : res.status, headers });
}

const notFound = (env, url) => asset(env, url, "/404", { status: 404, noindex: true });

export default {
	async fetch(request, env) {
		const url = new URL(request.url);
		const parts = url.pathname.split("/").filter(Boolean);

		if (url.pathname === "/healthz") return json({ ok: true });

		// "Open the teleprompter": a fresh room, keeping ?lang so the app opens in the visitor's language.
		if (parts.length === 1 && (parts[0] === "new" || parts[0] === "app")) {
			const lang = url.searchParams.get("lang");
			const query = lang === "fr" || lang === "en" ? `?lang=${lang}` : "";
			return Response.redirect(`${url.origin}/${generateSlug()}${query}`, 302);
		}

		// App files are only reachable through a room.
		if (parts[0] === "_app" || parts.length === 0) return notFound(env, url);

		const [slug, action = ""] = parts;
		if (!SLUG_RE.test(slug) || RESERVED.has(slug) || parts.length > 2) return notFound(env, url);

		if (request.method === "GET" || request.method === "HEAD") {
			if (action === "") return asset(env, url, "/_app/room", { noindex: true });
			if (action === "remote") return asset(env, url, "/_app/remote", { noindex: true });
			if (action === "sample") return asset(env, url, "/_app/sample.txt", { noindex: true });
		}

		const room = env.ROOMS.get(env.ROOMS.idFromName(slug));
		return room.fetch(new Request(`https://room/${slug}/${action}`, request));
	},
};

export class Room extends DurableObject {
	constructor(ctx, env) {
		super(ctx, env);
		this.clients = new Set();
		this.ping = null;
		this.state = null;
		ctx.blockConcurrencyWhile(async () => {
			this.state = (await ctx.storage.get("state")) || freshState();
		});
	}

	async fetch(request) {
		const [, slug, action] = new URL(request.url).pathname.split("/");
		const m = request.method;

		if (m === "GET" && action === "events") return this.events();
		if (m === "GET" && action === "status")
			return json({
				ok: true,
				slug,
				client_count: this.clients.size,
				is_playing: this.state.is_playing,
				scroll_position: this.state.scroll_position,
				server_ip: (request.headers.get("host") || "").split(":")[0],
				server_port: 443,
			});
		if (action === "text" && m === "DELETE") {
			this.state.text = "";
			await this.commit({ type: "text", text: "" });
			return json({ ok: true });
		}
		if (m !== "POST") return json({ ok: false, error: "not found" }, 404);
		if (Number(request.headers.get("content-length") || 0) > MAX_BODY_BYTES) return json({ ok: false, error: "too large" }, 413);

		let body;
		try {
			body = await request.json();
		} catch {
			return json({ ok: false, error: "invalid body" }, 400);
		}
		if (action === "text") return this.setText(body);
		if (action === "control") return this.control(body);
		if (action === "settings") return this.setSettings(body);
		return json({ ok: false, error: "not found" }, 404);
	}

	async setText(body) {
		this.state.text = sanitizeHtml(String(body?.text ?? ""));
		await this.commit({ type: "text", text: this.state.text });
		return json({ ok: true });
	}

	async control(body) {
		const s = this.state;
		const { action, position } = body || {};
		if (action === "play" || action === "pause") {
			s.is_playing = action === "play";
			s.pedal_value = 0;
			if (isNum(position)) s.scroll_position = Math.max(0, position);
		} else if (action === "reset") {
			Object.assign(s, { is_playing: false, scroll_position: 0, pedal_value: 0 });
		} else if (action === "scroll") {
			if (isNum(body.delta)) s.scroll_position = Math.max(0, s.scroll_position + body.delta);
		} else if (action === "sync") {
			if (isNum(position)) s.scroll_position = Math.max(0, position);
		} else if (action === "pedal") {
			if (isNum(body.value)) {
				s.pedal_value = clamp(Math.trunc(body.value), -100, 100);
				s.is_playing = s.pedal_value !== 0;
			}
		} else {
			return json({ ok: false, error: "unknown action" }, 400);
		}
		await this.commit({ type: "control", is_playing: s.is_playing, scroll_position: s.scroll_position, pedal_value: s.pedal_value });
		return json({ ok: true });
	}

	async setSettings(body) {
		const incoming = body && typeof body.settings === "object" && body.settings ? body.settings : body;
		if (!incoming || typeof incoming !== "object" || Array.isArray(incoming)) return json({ ok: false, error: "invalid body" }, 400);
		this.state.settings = clampSettings(incoming, this.state.settings);
		await this.commit({ type: "settings", settings: this.state.settings });
		return json({ ok: true, settings: this.state.settings });
	}

	// Persist, push to every open stream, and push back the idle wipe.
	async commit(message) {
		await this.ctx.storage.put("state", this.state);
		await this.ctx.storage.setAlarm(Date.now() + IDLE_TTL_MS);
		this.broadcast(`data: ${JSON.stringify(message)}\n\n`);
	}

	broadcast(chunk) {
		const bytes = new TextEncoder().encode(chunk);
		for (const w of this.clients) w.write(bytes).catch(() => this.drop(w));
	}

	drop(writer) {
		if (!this.clients.delete(writer)) return;
		writer.close().catch(() => {});
		if (!this.clients.size && this.ping) {
			clearInterval(this.ping);
			this.ping = null;
			this.ctx.storage.setAlarm(Date.now() + IDLE_TTL_MS);
		}
	}

	events() {
		const { readable, writable } = new TransformStream();
		const writer = writable.getWriter();
		this.clients.add(writer);
		const snapshot = { type: "state", ...this.state };
		writer.write(new TextEncoder().encode(`data: ${JSON.stringify(snapshot)}\n\n`)).catch(() => this.drop(writer));
		writer.closed.then(() => this.drop(writer), () => this.drop(writer));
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
