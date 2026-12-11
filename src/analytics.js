// Visit counts through PostHog, served from the site's own address.
//
// Every page carries a small inline gate (scripts/analytics-gate.mjs) that waits for the
// visitor's first scroll, click, touch, key or mouse move, then loads /api/ph.js. A page that
// nobody touches never loads analytics. /api/ph.js holds the project token (the POSTHOG_TOKEN
// secret: without it, the script is empty and nothing is sent) and loads PostHog's library through /ingest/, which this
// Worker forwards to PostHog's US cloud.
//
// Cookieless: PostHog sets no cookie and keeps nothing in the browser. Its servers count
// visitors with a daily hash of the IP address and browser, then drop both from the event,
// so the visitor's country is read here, from Cloudflare, and sent as a property instead.
// The project's "Cookieless tracking" setting (Settings > Web analytics) must stay on, or
// PostHog discards every event.
//
// The app (rooms and remotes) records no clicks, since they would carry the words of the
// script, and room names are replaced with "room": a room link lets anyone edit its script.

const API_HOST = "us.i.posthog.com";
const ASSET_HOST = "us-assets.i.posthog.com";

/** The PostHog settings every page shares. Only events: no replay, surveys, heatmaps or flags. */
const CONFIG = {
	ui_host: "https://us.posthog.com",
	defaults: "2026-08-30",
	cookieless_mode: "always",
	person_profiles: "never",
	// Without /flags the project's remote settings never load, so nothing switches on from the dashboard.
	advanced_disable_flags: true,
	disable_session_recording: true,
	disable_surveys: true,
	capture_heatmaps: false,
	capture_dead_clicks: false,
	capture_exceptions: false,
	capture_performance: false,
};

/** Runs in the browser, written out by analyticsScript(). Exported for the tests. */
export function loader(token, config, country) {
	const w = window;
	if (w.posthog && w.posthog.__loaded) return;
	const queue = (w.pd && w.pd.q) || [];
	const app = Boolean(w.pd && w.pd.app);
	const slug = app ? location.pathname.split("/")[1] || "" : "";
	const room = slug ? new RegExp(`/${slug}(?=[/?#]|$)`, "g") : null;
	const scrub = (props) => {
		if (!props || !room) return;
		for (const key of Object.keys(props)) {
			const value = props[key];
			if (typeof value !== "string") continue;
			if (/url|pathname|referrer|href/i.test(key)) props[key] = value.replace(room, "/room").replace(/#.*$/, "");
			else if (key === "$title") props[key] = value.split(slug).join("room");
		}
	};
	const s = document.createElement("script");
	s.async = true;
	s.src = `${location.origin}/ingest/static/array.js`;
	s.onload = () => {
		const ph = w.posthog;
		if (!ph || !ph.init) return;
		ph.init(token, {
			api_host: `${location.origin}/ingest`,
			...config,
			autocapture: !app,
			before_send(event) {
				if (event) for (const part of [event.properties, event.$set, event.$set_once]) scrub(part);
				return event;
			},
		});
		const props = { site: app ? "app" : "site" };
		if (country) {
			let name = country;
			try {
				name = new Intl.DisplayNames(["en"], { type: "region" }).of(country) || country;
			} catch {
				// old browser: the code alone
			}
			Object.assign(props, { $geoip_country_code: country, $geoip_country_name: name });
		}
		ph.register(props);
		w.pd = (event, properties) => ph.capture(event, properties);
		w.pd.app = app;
		for (const [event, properties] of queue) ph.capture(event, properties);
	};
	document.head.append(s);
}

/** Two capital letters, as Cloudflare gives them; anything else is left out. */
function countryOf(request) {
	const country = request.cf?.country;
	return typeof country === "string" && /^[A-Z]{2}$/.test(country) && country !== "XX" && country !== "T1" ? country : null;
}

/** /api/ph.js: PostHog's library through /ingest/, then the events the page queued. */
export function analyticsScript(request, env) {
	const token = env.POSTHOG_TOKEN;
	// No token (development, a copy deployed elsewhere): an empty script, so nothing is sent.
	if (!token) return new Response("", { headers: { "content-type": "text/javascript; charset=utf-8", "cache-control": "no-store" } });
	const script = `(${loader.toString()})(${JSON.stringify(token)}, ${JSON.stringify(CONFIG)}, ${JSON.stringify(countryOf(request))});\n`;
	return new Response(script, {
		headers: {
			"content-type": "text/javascript; charset=utf-8",
			// The country differs per visitor: kept in that visitor's browser only.
			"cache-control": "private, max-age=600",
		},
	});
}

/**
 * /ingest/* to PostHog: the library and its settings from the asset host, cached at the edge;
 * events to the API host with the visitor's address, which PostHog needs for its daily count.
 * Cookies never leave, and the only credential passed on is a project token.
 */
export async function proxyPostHog(request, ctx, url) {
	const path = url.pathname.slice("/ingest".length) + url.search;
	if (path.startsWith("/static/") || path.startsWith("/array/")) {
		if (request.method !== "GET" && request.method !== "HEAD") return new Response("", { status: 405 });
		const cache = caches.default;
		const hit = await cache.match(request);
		if (hit) return hit;
		const response = await fetch(`https://${ASSET_HOST}${path}`);
		if (response.ok) ctx.waitUntil(cache.put(request, response.clone()));
		return response;
	}
	const headers = new Headers(request.headers);
	headers.delete("cookie");
	if (!/^Bearer phc_/.test(headers.get("authorization") ?? "")) headers.delete("authorization");
	headers.set("x-forwarded-for", request.headers.get("cf-connecting-ip") ?? "");
	const hasBody = request.method !== "GET" && request.method !== "HEAD";
	return fetch(`https://${API_HOST}${path}`, {
		method: request.method,
		headers,
		body: hasBody ? await request.arrayBuffer() : null,
		redirect: "manual",
	});
}
