import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import { gate } from "../scripts/analytics-gate.mjs";

// src/analytics.js imports nothing from Cloudflare, so it loads in Node as is.
const { analyticsScript, proxyPostHog } = await import("../src/analytics.js");

test("the prompter and the remote carry the app gate, unchanged", () => {
	for (const file of ["public/_app/room.html", "public/_app/remote.html"]) {
		const html = readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
		assert.ok(html.includes(gate(true)), `${file} has an outdated copy of gate(true)`);
	}
	assert.ok(gate(true).includes("window.pd.app=1"));
	assert.ok(!gate().includes("window.pd.app"));
});

test("without a token, the script is empty", async () => {
	const res = analyticsScript(new Request("https://x/api/ph.js"), {});
	assert.equal(res.status, 200);
	assert.equal(await res.text(), "");
});

// Runs the served script in a small fake browser and returns what PostHog received.
async function load(path, { app = false, country = "CA" } = {}) {
	const req = new Request(`https://teleprompter.bunkers.studio${path}`);
	Object.defineProperty(req, "cf", { value: { country } });
	const source = await analyticsScript(req, { POSTHOG_TOKEN: "phc_test" }).text();
	assert.ok(!source.includes("__name"), "the bundler's helpers must not leak into the browser script");
	const appended = [];
	const got = { captured: [] };
	const pd = (e, p) => pd.q.push([e, p]);
	pd.q = [["queued_event", { n: 1 }]];
	if (app) pd.app = 1;
	const window = { pd };
	const context = {
		window,
		location: new URL(`https://teleprompter.bunkers.studio${path}`),
		document: { head: { append: (el) => appended.push(el) }, createElement: () => ({}) },
		Intl,
	};
	vm.runInNewContext(source, context);
	assert.equal(appended.length, 1);
	assert.equal(appended[0].src, "https://teleprompter.bunkers.studio/ingest/static/array.js");
	window.posthog = {
		init: (token, config) => Object.assign(got, { token, config }),
		register: (props) => (got.registered = props),
		capture: (e, p) => got.captured.push([e, p]),
	};
	appended[0].onload();
	return got;
}

test("the site: cookieless, no replay, clicks recorded, country from Cloudflare", async () => {
	const got = await load("/fr/guides/x/");
	assert.equal(got.token, "phc_test");
	assert.equal(got.config.api_host, "https://teleprompter.bunkers.studio/ingest");
	assert.equal(got.config.cookieless_mode, "always");
	assert.equal(got.config.disable_session_recording, true);
	assert.equal(got.config.autocapture, true);
	// Objects made inside the fake browser have its prototypes: compared as JSON.
	assert.equal(JSON.stringify(got.registered), JSON.stringify({ site: "site", $geoip_country_code: "CA", $geoip_country_name: "Canada" }));
	assert.equal(JSON.stringify(got.captured), JSON.stringify([["queued_event", { n: 1 }]]));
});

test("the app: no clicks, and the room name never leaves the browser", async () => {
	const got = await load("/brave_otter_123/remote", { app: true });
	assert.equal(got.config.autocapture, false);
	assert.equal(got.registered.site, "app");
	const event = {
		event: "$pageview",
		properties: {
			$current_url: "https://teleprompter.bunkers.studio/brave_otter_123/remote?lang=fr#voice=secret",
			$pathname: "/brave_otter_123/remote",
			$session_entry_url: "https://teleprompter.bunkers.studio/brave_otter_123",
			$referrer: "https://teleprompter.bunkers.studio/brave_otter_123",
			$title: "brave_otter_123 · Remote",
			$host: "teleprompter.bunkers.studio",
			other_room_url: "https://teleprompter.bunkers.studio/brave_otter_1234",
		},
	};
	const sent = got.config.before_send(event);
	assert.deepEqual(sent.properties, {
		$current_url: "https://teleprompter.bunkers.studio/room/remote?lang=fr",
		$pathname: "/room/remote",
		$session_entry_url: "https://teleprompter.bunkers.studio/room",
		$referrer: "https://teleprompter.bunkers.studio/room",
		$title: "room · Remote",
		$host: "teleprompter.bunkers.studio",
		other_room_url: "https://teleprompter.bunkers.studio/brave_otter_1234",
	});
});

test("the proxy passes events on without cookies or other credentials", async (t) => {
	const calls = [];
	t.mock.method(globalThis, "fetch", async (url, init) => {
		calls.push([url, init]);
		return new Response("ok");
	});
	const req = new Request("https://teleprompter.bunkers.studio/ingest/e/?ip=0", {
		method: "POST",
		headers: { cookie: "voice_access=abc", authorization: "Basic xyz", "cf-connecting-ip": "203.0.113.9" },
		body: "{}",
	});
	await proxyPostHog(req, { waitUntil() {} }, new URL(req.url));
	const [url, init] = calls[0];
	assert.equal(url, "https://us.i.posthog.com/e/?ip=0");
	assert.equal(init.headers.get("cookie"), null);
	assert.equal(init.headers.get("authorization"), null);
	assert.equal(init.headers.get("x-forwarded-for"), "203.0.113.9");
});
