// Shared by the prompter (room.js) and the phone remote (remote.js):
// the connection to the room, and small page helpers.

export const SLUG = location.pathname.split("/")[1];
export const BASE = `/${SLUG}`;
export const CID = Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => b.toString(16).padStart(2, "0")).join("");

export const $ = (id) => document.getElementById(id);

// Usage counts (src/analytics.js): only the event name and a few numbers or choices, never the script.
export const track = (event, props) => {
	try {
		window.pd?.(event, props);
	} catch {
		// analytics must never break the prompter
	}
};
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export const icon = (name) => `<svg class="i" aria-hidden="true"><use href="/assets/app/icons.svg#${name}"/></svg>`;

/** Seconds -> "1:39" ("" when unknown). */
export function clock(seconds) {
	if (seconds === null || !Number.isFinite(seconds)) return "";
	const s = Math.max(0, Math.round(seconds));
	return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export class Room {
	/** role: "screen" or "remote"; on: { messageType: (message) => void, open(), closed() } */
	constructor(role, on) {
		this.role = role;
		this.on = on;
		this.voice = false;
		this.connected = false;
		// Leave the room right away; a page brought back with "Back" walks in again
		addEventListener("pagehide", () => {
			this.source?.close();
			clearTimeout(this.again);
			navigator.sendBeacon(`${BASE}/control`, new Blob([JSON.stringify({ action: "bye", from: CID })], { type: "application/json" }));
		});
		addEventListener("pageshow", (e) => e.persisted && this.connect());
	}

	connect() {
		this.source?.close();
		clearTimeout(this.again);
		const source = new EventSource(`${BASE}/events?cid=${CID}&role=${this.role}${this.voice ? "&voice=1" : ""}`);
		this.source = source;
		source.onmessage = (e) => {
			let message;
			try {
				message = JSON.parse(e.data);
			} catch {
				return;
			}
			if (!this.connected) {
				this.connected = true;
				this.on.open?.();
			}
			this.on[message.type]?.(message);
		};
		source.onerror = () => {
			if (this.source !== source) return;
			if (this.connected) {
				this.connected = false;
				this.on.closed?.();
			}
			// The browser retries by itself unless the server refused
			if (source.readyState === EventSource.CLOSED) this.again = setTimeout(() => this.connect(), 2000);
		};
	}

	post(path, body = {}) {
		return fetch(`${BASE}/${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...body, from: CID }) }).catch(() => null);
	}

	control(action, body = {}) {
		return this.post("control", { action, ...body });
	}

	settings(change) {
		return this.post("settings", { settings: change });
	}

	text(html, fresh = false) {
		return this.post("text", { text: html, fresh });
	}
}

/** Calls fn with the latest arguments, at most once every `ms`. */
export function throttle(fn, ms) {
	let timer = null;
	let last = null;
	return (...args) => {
		last = args;
		if (timer) return;
		fn(...last);
		last = null;
		timer = setTimeout(function again() {
			timer = null;
			if (!last) return;
			fn(...last);
			last = null;
			timer = setTimeout(again, ms);
		}, ms);
	};
}

/** Fires on press, then keeps firing while the button stays down. */
export function repeatOnHold(button, fn) {
	let timer = null;
	const stop = () => {
		clearTimeout(timer);
		timer = null;
	};
	button.addEventListener("pointerdown", (e) => {
		if (e.button || button.disabled) return;
		fn();
		let wait = 400;
		timer = setTimeout(function again() {
			fn();
			wait = 90;
			timer = setTimeout(again, wait);
		}, wait);
	});
	for (const type of ["pointerup", "pointerleave", "pointercancel"]) button.addEventListener(type, stop);
	button.addEventListener("contextmenu", (e) => e.preventDefault());
	// Keyboard and assistive tech: a click with no pointer behind it
	button.addEventListener("click", (e) => e.detail === 0 && fn());
}

let toastTimer = null;
export function toast(text) {
	const el = $("toast");
	el.textContent = text;
	el.classList.add("on");
	clearTimeout(toastTimer);
	toastTimer = setTimeout(() => el.classList.remove("on"), 2600);
}

export async function copyText(text) {
	try {
		await navigator.clipboard.writeText(text);
		return true;
	} catch {
		return false;
	}
}

// Keep the screen on while a script is up (tablets and phones dim otherwise)
let lock = null;
export async function keepAwake(on) {
	try {
		if (on && !lock && document.visibilityState === "visible") {
			lock = await navigator.wakeLock.request("screen");
			lock.addEventListener("release", () => (lock = null));
		} else if (!on && lock) await lock.release();
	} catch {
		// unsupported, or low battery: the screen dims as usual
	}
}
