// The prompter screen: the script, its scroll, the control bar, the start page
// and editor, the settings, and voice follow.

import { $, BASE, CID, Room, SLUG, clamp, clock, copyText, keepAwake, repeatOnHold, throttle, toast, track } from "./common.js";
import { FILE_TYPES, cleanHtml, countWords, lastScript, readScriptFile, rememberScript, sampleScript, setupEditor } from "./script.js";
import { DEFAULTS, FONTS, mountSettings } from "./settings.js";
import { lang, setLang, t, translate } from "./strings.js";
import { codeFromAddress, mountVoicePopover, placePopovers, unlockVoice, voiceAccess } from "./voice-access.js";
import { buildScript, endUtterance, guessLanguage, newAlignment, newPace, nextChunk, scaledLead, step, updatePace } from "./voice/align.js";
import { Follower, styleCues } from "./voice/follow.js";
import { Listener, NoAccess, NoMicrophone } from "./voice/listen.js";

const body = document.body;

// ---- address parameters: for the screen that opens the link, never the room ----

const params = new URLSearchParams(location.search);
const param = (...names) => names.map((n) => params.get(n)).find((v) => v !== null) ?? null;
const HUD = param("hud", "controls"); // "0" never, "1" always, else it hides by itself
const ZOOM = clamp(parseFloat(param("scale", "dpi")) || 1, 0.5, 3);
let mirror = param("mirror", "flip") === "1";

// ---- state ----

const READING_LINE = 0.4; // of the screen height, same value in room.css
const REFERENCE_WIDTH = 1920;
const EASE = 0.15; // per frame at 60 Hz: wheel, arrows, remote
const VOICE_EASE = 0.06;
const VOICE_IDLE_MS = 10 * 60_000; // people talking near an idle prompter are billed too: stop listening
const OVERRIDE_MS = 3000; // a manual scroll keeps voice follow off the text this long

const state = { text: "", playing: false, pedal: 0, settings: { ...DEFAULTS } };
let info = { screens: 1, remotes: 0, leader: null, voice: { ready: false, mode: "speed", on: false, listener: null, status: "" } };
let loaded = false; // the room has told us its state
let known = false; // ... and who is in it

let pos = 0; // scroll position, in px of the 1920 px wide page
let target = null; // where it is easing to
let scale = 1;
let flowHeight = 0;
let words = 0;
let overrideUntil = 0;

const script = $("script");
const follower = new Follower({ flow: $("flow"), path: $("blob"), scale: () => scale, mirrored: () => mirror });

const voice = () => info.voice;
const active = () => state.playing || voice().on;
const leading = () => info.leader === CID || info.leader === null;
const maxScroll = () => Math.max(0, flowHeight);
const reading = () => body.dataset.view === "read";

// ---- room ----

const room = new Room("screen", {
	open() {
		// Back after a cut, and still listening: say so
		if (listener) room.control("voice", { on: true });
	},
	closed() {
		if (loaded) toast(t("offline"));
	},
	state(m) {
		state.settings = { ...DEFAULTS, ...m.settings };
		state.playing = m.is_playing;
		state.pedal = m.pedal_value;
		applySettings();
		if (!loaded || m.text !== state.text) showScript(m.text);
		if (!loaded || !leading()) jump(m.scroll_position);
		loaded = true;
		refresh();
	},
	text(m) {
		if (m.from === CID) return;
		if (body.dataset.view === "desk" && desk.dirty) {
			desk.incoming = m.text;
			$("notice").hidden = false;
			state.text = m.text;
			return;
		}
		showScript(m.text);
		if (m.fresh) jump(0);
		if (m.text) rememberScript(m.text);
	},
	settings(m) {
		if (m.from === CID) return;
		Object.assign(state.settings, m.settings);
		applySettings();
		settingsList?.refresh();
	},
	control(m) {
		state.playing = m.is_playing;
		state.pedal = m.pedal_value;
		if (m.from !== CID) {
			if (m.delta !== undefined) scrollBy(m.delta);
			else if (m.scroll_position !== undefined) easeTo(m.scroll_position);
			if (m.action === "reset") restartVoice();
			wake();
		}
		refresh();
	},
	sync(m) {
		if (m.from === CID || voice().on) return;
		if (Math.abs(m.scroll_position - pos) > 3) target = clamp(m.scroll_position, 0, maxScroll());
	},
	room(m) {
		const arrived = known && m.remotes > info.remotes;
		known = true;
		info = m;
		if (listener) {
			if (m.voice.listener === CID && !claimed) {
				claimed = true;
				room.control("voice_status", { status: heardStatus });
			} else if (m.voice.listener === CID) info.voice.status = heardStatus;
			else if (claimed) stopListening();
		}
		if (arrived) toast(t("phoneOn"));
		refresh();
	},
	voice_request(m) {
		if (m.target === CID) startVoice();
	},
	voice_heard(m) {
		if (m.from !== CID) follower.heard();
	},
	voice_at(m) {
		if (m.from !== CID && voice().on) follower.at(m);
	},
});

// ---- the script on the stage ----

function showScript(html) {
	state.text = cleanHtml(html);
	script.innerHTML = state.text;
	const tokens = styleCues(script);
	follower.setTokens(tokens);
	align.load(tokens.map((token) => token.text));
	words = countWords(script);
	measure();
	if (!state.text) openDesk();
	else if (body.dataset.view !== "desk" || !desk.dirty) closeDesk();
	refresh();
}

function measure() {
	const stage = $("stage");
	scale = (stage.clientWidth / REFERENCE_WIDTH) * ZOOM;
	const page = $("page");
	page.style.height = `${stage.clientHeight / scale}px`;
	page.style.transform = `scale(${scale})`;
	flowHeight = $("flow").offsetHeight;
	pos = clamp(pos, 0, maxScroll());
	draw();
	follower.layoutChanged();
}

function applySettings() {
	const s = state.settings;
	const place = maxScroll() ? pos / maxScroll() : 0;
	const grey = Math.round(s.font_contrast * 2.55);
	const css = {
		"--font": FONTS[s.font_family] || FONTS.allo,
		"--font-size": `${s.font_size}px`,
		"--line-height": s.line_height,
		"--paragraph": s.paragraph_spacing,
		"--align": s.text_align,
		"--margin-left": `${s.margin_left}%`,
		"--margin-right": `${s.margin_right}%`,
		"--ink-text": `rgb(${grey} ${grey} ${grey})`,
	};
	for (const [name, value] of Object.entries(css)) $("page").style.setProperty(name, value);
	$("marker").hidden = !s.reading_marker;
	$("progress").hidden = $("time").hidden = !s.show_progress;
	$("stage").classList.toggle("mirror", mirror);
	measure();
	// Bigger text is a longer page: stay on the same words
	jump(place * maxScroll());
	refresh();
}

/** Change a room setting here and everywhere. */
function change(key, value) {
	state.settings[key] = value;
	applySettings();
	settingsList?.refresh();
	sendSettings({ [key]: value });
}
const sendSettings = throttle((patch) => room.settings(patch), 120);

// ---- scrolling ----

function draw() {
	// Whole device pixels only: fractions make the text shimmer as it moves
	const grain = scale * (window.devicePixelRatio || 1);
	$("flow").style.transform = `translate3d(0, ${-Math.round(pos * grain) / grain}px, 0)`;
}

function jump(to) {
	target = null;
	pos = clamp(to, 0, maxScroll());
	draw();
}

function easeTo(to) {
	target = clamp(to, 0, maxScroll());
	overrideUntil = performance.now() + OVERRIDE_MS;
}
const scrollBy = (delta) => easeTo((target ?? pos) + delta);

// Somebody used this screen: the others follow it from now on
function lead() {
	info.leader = CID;
}

const PEDAL_CURVE = 1.5;
let rewindSince = 0;
let pedalSpeed = 0;

function scrollSpeed(now) {
	if (!state.pedal) {
		pedalSpeed = 0;
		rewindSince = 0;
		return state.settings.scroll_speed;
	}
	let wanted = Math.sign(state.pedal) * (Math.abs(state.pedal) / 100) ** PEDAL_CURVE * state.settings.scroll_speed;
	// A pedal held fully back rewinds faster and faster
	if (state.pedal <= -95) {
		rewindSince ||= now;
		wanted *= 1 + 19 * Math.min((now - rewindSince) / 5000, 1) ** 3;
	} else rewindSince = 0;
	pedalSpeed += (wanted - pedalSpeed) * 0.1;
	return pedalSpeed;
}

let lastFrame = 0;
let sent = { pos: 0, at: 0 };

function frame(now) {
	const dt = Math.min((now - lastFrame) / 1000, 0.1);
	lastFrame = now;
	const before = pos;

	if (voice().on) {
		const y = follower.target(dt);
		// The line being read rides across the reading line, half above, half below
		if (y !== null && now > overrideUntil) target = clamp(y - (state.settings.font_size * state.settings.line_height) / 2, 0, maxScroll());
	}
	if (target !== null) {
		const ease = voice().on && now > overrideUntil ? VOICE_EASE : EASE;
		pos += (target - pos) * (1 - (1 - ease) ** (dt * 60));
		if (Math.abs(target - pos) < 0.5) {
			pos = target;
			target = null;
		}
	}
	if (state.playing && reading()) {
		const moved = scrollSpeed(now) * dt;
		pos = clamp(pos + moved, 0, maxScroll());
		if (target !== null) target = clamp(target + moved, 0, maxScroll());
		if (pos >= maxScroll() && moved > 0 && leading()) pause();
	}
	if (pos !== before) draw();
	follower.draw(dt * 1000);

	// Keep the room (and the other screens) up to date
	const every = info.screens > 1 ? 250 : 2000;
	if (loaded && leading() && !voice().on && Math.abs(pos - sent.pos) > 1 && now - sent.at > every) {
		sent = { pos, at: now };
		room.control("sync", { position: Math.round(pos) });
	}
	requestAnimationFrame(frame);
}

// ---- play and pause ----

function play() {
	lead();
	if (pos >= maxScroll() - 1) jump(0);
	target = null;
	state.playing = true;
	room.control("play", { position: Math.round(pos) });
	track("play", { device: "screen", mode: "speed", speed: state.settings.scroll_speed });
	refresh();
}

function pause() {
	lead();
	state.playing = false;
	stopListening();
	room.control("pause", { position: Math.round(pos) });
	refresh();
}

function togglePlay() {
	if (!state.text) return openDesk();
	if (active()) pause();
	else if (voice().mode === "voice") startVoice();
	else play();
}

function toTop() {
	lead();
	state.playing = false;
	stopListening();
	easeTo(0);
	room.control("reset");
	refresh();
}

function bump(direction) {
	lead();
	scrollBy(direction * state.settings.scroll_step);
}

const faster = (by) => change("scroll_speed", clamp(state.settings.scroll_speed + by, 5, 500));
const bigger = (by) => change("font_size", clamp(state.settings.font_size + by, 12, 200));

// ---- progress ----

const wordsPerMinute = () => (flowHeight && words ? (words * state.settings.scroll_speed * 60) / flowHeight : 0);

function progress() {
	if (!state.text || !maxScroll()) return null;
	if (voice().on && follower.word !== null) {
		const total = follower.tokens.length;
		const read = clamp(follower.word + 1, 0, total);
		return { percent: (read / total) * 100, seconds_left: (total - read) / follower.pace, wpm: follower.pace * 60 };
	}
	const left = maxScroll() - pos;
	// Voice follow with nobody reading yet: what is left, at a speaking pace
	const seconds = voice().mode === "voice" ? ((left / maxScroll()) * words) / follower.pace : left / state.settings.scroll_speed;
	return { percent: (pos / maxScroll()) * 100, seconds_left: seconds, wpm: wordsPerMinute() };
}

let reported = null;
let reportedAt = 0;

function tick() {
	if (listener && performance.now() - movedAt > VOICE_IDLE_MS) pause();
	const p = progress();
	$("progress-bar").style.transform = `scaleX(${(p?.percent ?? 0) / 100})`;
	$("time").textContent = p ? clock(p.seconds_left) : "";
	$("speed-wpm").textContent = p ? t("wpm", { n: Math.round(wordsPerMinute() / 5) * 5 }) : "";
	if (!p || !loaded || !leading() || !info.remotes) return;
	const rounded = { percent: Math.round(p.percent), seconds_left: Math.round(p.seconds_left), wpm: Math.round(p.wpm / 5) * 5 };
	if (JSON.stringify(rounded) === reported || Date.now() - reportedAt < 1000) return;
	reported = JSON.stringify(rounded);
	reportedAt = Date.now();
	room.control("progress", rounded);
}

// ---- control bar ----

let wakeTimer = null;

/** Show the bar; it goes away by itself while the text moves. */
function wake() {
	if (HUD === "0") return;
	body.dataset.hud = "on";
	clearTimeout(wakeTimer);
	if (HUD !== "1") wakeTimer = setTimeout(doze, 2600);
}

function doze() {
	if (!active()) return; // paused: the bar stays
	if ($("hud").matches(":hover, :has(:focus-visible)") || body.dataset.panel === "on" || document.querySelector(":popover-open")) return wake();
	body.dataset.hud = "off";
}

function refresh() {
	const s = state.settings;
	const v = voice();
	const canVoice = access.allowed || v.ready;
	const voiceMode = v.mode === "voice";

	body.classList.toggle("active", active());
	$("play").setAttribute("aria-label", t(active() ? "pause" : "play"));
	$("play").title = `${t(active() ? "pause" : "play")} (${t("keySpace")})`;
	$("speed-value").textContent = s.scroll_speed;

	$("mode-speed").setAttribute("aria-checked", String(!voiceMode));
	$("mode-voice").setAttribute("aria-checked", String(voiceMode));
	$("mode-speed").tabIndex = voiceMode ? -1 : 0;
	$("mode-voice").tabIndex = voiceMode ? 0 : -1;
	if (canVoice) {
		$("mode-voice").removeAttribute("aria-disabled");
		$("mode-voice").removeAttribute("popovertarget");
	} else {
		$("mode-voice").setAttribute("aria-disabled", "true");
		$("mode-voice").setAttribute("popovertarget", "pop-voice");
	}
	$("speed").hidden = v.on;
	$("voice-chip").hidden = !v.on;
	$("voice-status").textContent = !v.on ? "" : v.listener !== CID ? t("voiceElsewhere") : t(`voice_${v.status || "connecting"}`);

	const phones = info.remotes ? t(info.remotes > 1 ? "phonesOn" : "phoneOn", { n: info.remotes }) : "";
	for (const el of document.querySelectorAll(".phone-on")) {
		el.hidden = !phones;
		el.querySelector("span").textContent = phones;
	}
	for (const el of document.querySelectorAll(".scan")) el.hidden = Boolean(phones);
	document.querySelector(".phone-dot").hidden = !phones;

	keepAwake(reading());
	if (!active()) wake();
	else if (body.dataset.hud === "on") wake();
	tick();
}

// ---- start page and editor ----

const editor = $("editor");
const desk = { dirty: false, replaced: false, incoming: null };

function openDesk(html = state.text) {
	const fresh = !state.text;
	desk.dirty = html !== state.text;
	desk.replaced = fresh;
	desk.incoming = null;
	$("notice").hidden = true;
	editor.innerHTML = html;
	$("desk-title").textContent = t(fresh ? "deskNew" : "deskEdit");
	$("desk-title").dataset.t = fresh ? "deskNew" : "deskEdit";
	$("desk-save").textContent = t(fresh ? "start" : "save");
	$("desk-save").dataset.t = fresh ? "start" : "save";
	$("desk-x").hidden = $("desk-cancel").hidden = $("desk-clear").hidden = fresh;
	$("bring-back").hidden = !fresh || !lastScript();
	body.dataset.view = "desk";
	closePanel();
	if (state.playing && leading()) pause();
	edited();
	if (matchMedia("(pointer: fine)").matches && HUD !== "0") editor.focus();
}

function closeDesk() {
	desk.dirty = false;
	body.dataset.view = "read";
	editor.blur();
	measure();
	wake();
	refresh();
}

// The reading time is the prompter's own: the height of the text at the room's speed
const sizer = document.createElement("div");
sizer.className = "script";
sizer.setAttribute("aria-hidden", "true");
sizer.style.cssText = "position:absolute;inset:0 0 auto;visibility:hidden;pointer-events:none";
$("flow").append(sizer);

function readingTime(html) {
	sizer.innerHTML = html;
	const seconds = sizer.offsetHeight / state.settings.scroll_speed;
	sizer.textContent = "";
	return seconds;
}

function duration(seconds) {
	const s = Math.max(1, Math.round(seconds));
	if (s < 60) return `${s}\u00a0s`;
	const m = Math.floor(s / 60);
	const r = s % 60;
	if (!r) return `${m}\u00a0min`;
	return lang === "fr" ? `${m}\u00a0min\u00a0${String(r).padStart(2, "0")}` : `${m}\u00a0min ${r}\u00a0s`;
}

let countTimer = null;
function edited() {
	const empty = !editor.textContent.trim();
	editor.classList.toggle("empty", empty);
	$("desk-save").disabled = empty;
	if (!empty) $("bring-back").hidden = true;
	clearTimeout(countTimer);
	countTimer = setTimeout(() => {
		const n = countWords(editor);
		$("count").textContent = n ? t("wordsTime", { n: n.toLocaleString(lang), time: duration(readingTime(cleanHtml(editor.innerHTML))) }) : "";
	}, 120);
}

function fill(html, replaced = true) {
	editor.innerHTML = html;
	editor.scrollTop = 0;
	desk.dirty = true;
	desk.replaced ||= replaced;
	edited();
}

function saveDesk() {
	const html = cleanHtml(editor.innerHTML);
	if (!html) return;
	const fresh = desk.replaced;
	const words = countWords(editor);
	rememberScript(html);
	lead();
	desk.dirty = false;
	body.dataset.view = "read";
	showScript(html);
	if (fresh) jump(0);
	room.text(html, fresh);
	track("script_saved", { device: "screen", fresh, words });
}

async function openFile(file) {
	try {
		const html = await readScriptFile(file);
		if (!html) throw new Error("empty");
		if (body.dataset.view !== "desk") openDesk();
		fill(html);
		track("file_opened", { type: (file.name.split(".").pop() || "").toLowerCase().slice(0, 8) });
	} catch {
		toast(t("fileFailed"));
	}
}

setupEditor(editor);
editor.addEventListener("input", () => {
	desk.dirty = true;
	edited();
});
editor.addEventListener("keydown", (e) => {
	if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) saveDesk();
});
for (const [id, command] of [["bold", "bold"], ["italic", "italic"], ["plain", "removeFormat"]]) {
	$(id).addEventListener("pointerdown", (e) => e.preventDefault()); // keep the selection
	$(id).addEventListener("click", () => {
		editor.focus();
		document.execCommand(command);
		if (command === "removeFormat") document.execCommand("formatBlock", false, "p");
		desk.dirty = true;
	});
}
$("file").accept = FILE_TYPES;
$("open-file").addEventListener("click", () => $("file").click());
$("file").addEventListener("change", () => {
	if ($("file").files[0]) openFile($("file").files[0]);
	$("file").value = "";
});
$("sample").addEventListener("click", async () => {
	fill(await sampleScript(BASE, lang));
	track("sample_loaded", { device: "screen" });
});
$("bring-back").addEventListener("click", () => fill(lastScript()));
$("desk-save").addEventListener("click", saveDesk);
$("desk-cancel").addEventListener("click", closeDesk);
$("desk-x").addEventListener("click", closeDesk);
// Through the editor, so Ctrl+Z brings the script back
$("desk-clear").addEventListener("click", () => {
	editor.focus();
	document.execCommand("selectAll");
	document.execCommand("delete");
	desk.dirty = true;
	desk.replaced = true;
	edited();
});
$("notice-load").addEventListener("click", () => {
	showScript(desk.incoming ?? "");
	if (state.text) openDesk();
});
document.addEventListener("dragover", (e) => e.preventDefault());
document.addEventListener("drop", (e) => {
	const file = e.dataTransfer?.files?.[0];
	if (!file) return;
	e.preventDefault();
	openFile(file);
});

// ---- settings ----

let settingsList = null;

function openPanel() {
	settingsList ||= mountSettings($("panel-body"), {
		get: () => state.settings,
		live: (key, value) => {
			state.settings[key] = value;
			applySettings();
		},
		commit: (patch) => room.settings(patch),
		options: () => ({ mirror, voice: access.allowed }),
		onLocal: (key, value) => (key === "language" ? switchLang(value) : setMirror(value)),
	});
	settingsList.refresh();
	body.dataset.panel = "on";
	$("panel").inert = false;
	$("settings-btn").setAttribute("aria-expanded", "true");
	measure();
}

function closePanel() {
	if (body.dataset.panel !== "on") return;
	body.dataset.panel = "";
	$("panel").inert = true;
	$("settings-btn").setAttribute("aria-expanded", "false");
	measure();
	wake();
}

function setMirror(on) {
	mirror = on;
	const url = new URL(location.href);
	url.searchParams.delete("flip");
	if (on) url.searchParams.set("mirror", "1");
	else url.searchParams.delete("mirror");
	history.replaceState(null, "", url);
	applySettings();
}

function switchLang(next) {
	setLang(next);
	speak();
	settingsList?.draw();
}

// Everything written on the page, in the current language
function speak() {
	translate();
	document.title = `${SLUG} · ${t("brand")}`;
	for (const code of ["en", "fr"]) {
		$(`lang-${code}`).setAttribute("aria-checked", String(lang === code));
		$(`lang-${code}`).tabIndex = lang === code ? 0 : -1;
	}
	edited();
	refresh();
}

// ---- voice follow ----

const access = { configured: false, allowed: false };
let listener = null;
let claimed = false; // the room agreed that this screen listens
let movedAt = 0; // when the reader last got somewhere
let heardStatus = "connecting"; // of the microphone and the speech service

// Where the reader is, from what the microphone hears
const align = {
	load(list) {
		this.script = buildScript(list);
		this.reset();
	},
	reset() {
		this.state = newAlignment();
		this.pace = newPace();
		this.lead = null;
	},
	heard(event) {
		const before = this.state.cursor;
		this.state = step(this.script, this.state, event, onScreen());
		if (this.state.cursor === before) return;
		movedAt = performance.now();
		this.pace = updatePace(this.pace, performance.now() / 1000, this.state.cursor);
		tellPosition();
	},
	position() {
		this.lead = scaledLead(state.settings.voice_lead, this.pace.wps, this.lead);
		const [next_start, next_end] = nextChunk(this.script, this.state.cursor, this.lead);
		return { word_index: this.state.cursor, word_count: this.script.words.length, next_start, next_end, pace: Math.round(this.pace.wps * 100) / 100 };
	},
};

const tellPosition = throttle(() => {
	if (!claimed || align.state.cursor < 0) return;
	const at = align.position();
	follower.at(at);
	room.control("voice_at", at);
}, 200);

// The reader reads what they see: search only there (plus a couple of lines)
function onScreen() {
	const height = $("stage").clientHeight / scale;
	return follower.view(pos - READING_LINE * height, pos + (1 - READING_LINE) * height);
}

function restartVoice() {
	align.reset();
	follower.rest();
}

async function startVoice() {
	if (listener) return;
	if (!access.allowed) {
		const res = await room.control("voice", { on: true });
		if (!res?.ok) toast(t("voiceExpired"));
		return;
	}
	track("play", { device: "screen", mode: "voice" });
	lead();
	state.playing = false;
	claimed = false;
	heardStatus = "connecting";
	movedAt = performance.now();
	align.reset();
	const mine = new Listener({
		language: guessLanguage(align.script.words),
		onStatus(status) {
			if (listener !== mine) return;
			voice().status = heardStatus = status;
			if (claimed) room.control("voice_status", { status });
			refresh();
		},
		onEvent: (event) => listener === mine && align.heard(event),
		onUtteranceLost: () => (align.state = endUtterance(align.state)),
		onHeard() {
			follower.heard();
			if (claimed && info.screens > 1) room.control("voice_heard");
		},
		onLevel: (level) => $("voice-chip").style.setProperty("--level", level.toFixed(2)),
		onFailed(err) {
			if (err instanceof NoAccess) {
				access.allowed = room.voice = false;
				room.connect();
			}
			toast(t(err instanceof NoAccess ? "voiceExpired" : err instanceof NoMicrophone ? "voiceNoMic" : "voiceFailed"));
			stopListening();
			room.control("voice", { on: false });
		},
	});
	listener = mine;
	// Shown at once; the room confirms
	Object.assign(info.voice, { mode: "voice", on: true, listener: CID, status: "connecting" });
	refresh();
	try {
		await mine.start();
	} catch (err) {
		if (listener !== mine) return;
		mine.onFailed(err instanceof NoMicrophone ? err : new NoMicrophone(err.message));
		return;
	}
	if (listener !== mine) return mine.stop();
	const res = await room.control("voice", { on: true });
	if (!res?.ok) mine.onFailed(new Error("room"));
}

function stopListening() {
	const was = listener;
	listener = null;
	claimed = false;
	was?.stop();
	if (!was) return;
	Object.assign(info.voice, { on: false, listener: null, status: "" });
	follower.rest();
	refresh();
}

function chooseVoice() {
	if (!access.allowed && !voice().ready) return track("voice_locked_seen"); // the popover explains
	if (voice().on) return;
	if (!state.text) return openDesk();
	startVoice();
}

function chooseSpeed() {
	stopListening();
	info.voice.mode = "speed";
	room.control("voice_mode", { mode: "speed" });
	refresh();
}

async function checkAccess() {
	const code = codeFromAddress();
	if (code && (await unlockVoice(code)) === 200) toast(t("voiceUnlocked"));
	Object.assign(access, await voiceAccess());
	room.voice = access.allowed;
	$("voice-have-code").hidden = !access.configured;
}

// ---- buttons, keys, wheel, touch ----

$("play").addEventListener("click", togglePlay);
$("to-top").addEventListener("click", toTop);
$("mode-speed").addEventListener("click", chooseSpeed);
$("mode-voice").addEventListener("click", chooseVoice);
$("edit").addEventListener("click", () => openDesk());
$("settings-btn").addEventListener("click", () => (body.dataset.panel === "on" ? closePanel() : openPanel()));
$("panel-x").addEventListener("click", closePanel);
for (const code of ["en", "fr"]) $(`lang-${code}`).addEventListener("click", () => switchLang(code));
$("lang").addEventListener("keydown", (e) => {
	if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) return;
	e.preventDefault();
	switchLang(lang === "fr" ? "en" : "fr");
	$(`lang-${lang}`).focus();
});
// Arrow keys switch the mode, as in any radio group; Tab stops there once
document.querySelector(".hud-mode").addEventListener("keydown", (e) => {
	if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) return;
	e.preventDefault();
	const other = e.target.closest("button") === $("mode-speed") ? $("mode-voice") : $("mode-speed");
	other.focus();
	other.click();
});
repeatOnHold($("slower"), () => faster(-5));
repeatOnHold($("faster"), () => faster(5));
repeatOnHold($("smaller"), () => bigger(-4));
repeatOnHold($("bigger"), () => bigger(4));
// A clicked button must not keep the keyboard: Space is for play and pause
$("hud").addEventListener("click", (e) => e.detail && document.activeElement?.blur());

const canFull = Boolean(document.documentElement.requestFullscreen);
$("full").hidden = !canFull;
function toggleFull() {
	if (!canFull) return;
	if (document.fullscreenElement) document.exitFullscreen();
	else document.documentElement.requestFullscreen().catch(() => {});
}
$("full").addEventListener("click", toggleFull);
document.addEventListener("fullscreenchange", () => $("full-icon").setAttribute("href", `/assets/app/icons.svg#${document.fullscreenElement ? "unfull" : "full"}`));

const KEYS = {
	" ": togglePlay,
	ArrowUp: () => faster(10),
	ArrowDown: () => faster(-10),
	ArrowLeft: () => bump(-1),
	ArrowRight: () => bump(1),
	Escape: toTop,
	"+": () => bigger(4),
	"=": () => bigger(4),
	"-": () => bigger(-4),
	f: toggleFull,
	v: () => (voice().on ? pause() : chooseVoice()),
};

document.addEventListener("keydown", (e) => {
	if (e.ctrlKey || e.metaKey || e.altKey) return;
	if (document.querySelector(":popover-open")) return; // Esc closes it
	if (body.dataset.view === "desk") {
		if (e.key === "Escape" && state.text) closeDesk();
		return;
	}
	if (body.dataset.panel === "on" && e.key === "Escape") return closePanel();
	if (e.target.closest("input, select, textarea, [contenteditable], [role=radiogroup]")) return;
	// A button reached with Tab answers to Space itself
	if (e.key === " " && e.target.matches("button:focus-visible")) return;
	const run = KEYS[e.key.length === 1 ? e.key.toLowerCase() : e.key];
	if (!run) return;
	e.preventDefault();
	run();
	wake();
});

const stage = $("stage");
stage.addEventListener(
	"wheel",
	(e) => {
		e.preventDefault();
		lead();
		scrollBy((e.deltaY * (e.deltaMode === 1 ? 40 : 1)) / scale);
		wake();
	},
	{ passive: false },
);

// Mouse: a click plays or pauses. Finger: a tap does, a drag moves the text.
let drag = null;
stage.addEventListener("pointerdown", (e) => {
	if (e.button) return;
	drag = { y: e.clientY, from: pos, moved: false, touch: e.pointerType !== "mouse" };
});
stage.addEventListener("pointermove", (e) => {
	wake();
	if (!drag?.touch) return;
	if (!drag.moved && Math.abs(e.clientY - drag.y) < 10) return;
	drag.moved = true;
	lead();
	overrideUntil = performance.now() + OVERRIDE_MS;
	jump(drag.from - (e.clientY - drag.y) / scale);
});
stage.addEventListener("pointerup", () => {
	if (drag && !drag.moved) {
		if (body.dataset.panel === "on") closePanel();
		else togglePlay();
		wake();
	}
	drag = null;
});
stage.addEventListener("pointercancel", () => (drag = null));
document.addEventListener("pointermove", wake);

document.addEventListener("visibilitychange", () => {
	room.control("visibility", { hidden: document.hidden });
	keepAwake(!document.hidden && reading());
});
addEventListener("resize", measure);
document.fonts.addEventListener("loadingdone", measure);

// ---- room link and QR code ----

const roomUrl = location.origin + BASE;
for (const el of document.querySelectorAll("[data-room]")) el.textContent = SLUG;
for (const el of document.querySelectorAll("[data-copy]"))
	el.addEventListener("click", async () => {
		if (!(await copyText(roomUrl))) return;
		toast(t("copied"));
		track("room_link_copied");
	});
$("phone-here").href = `${BASE}/remote`;

const qrScript = document.createElement("script");
qrScript.src = "/assets/app/vendor/qrcode.js";
qrScript.onload = () => {
	const qr = window.qrcode(0, "M");
	qr.addData(`${roomUrl}/remote`);
	qr.make();
	const svg = qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
	for (const el of document.querySelectorAll("[data-qr]")) el.innerHTML = svg;
};
document.head.append(qrScript);

// ---- start ----

if (HUD === "0") {
	body.dataset.chrome = "0";
	body.dataset.hud = "off";
}
mountVoicePopover({
	canUnlock: true,
	async onUnlocked() {
		toast(t("voiceUnlocked"));
		await checkAccess();
		settingsList?.draw();
		room.connect();
	},
});
placePopovers();
align.load([]);
speak();
requestAnimationFrame(frame);
setInterval(tick, 250);
checkAccess().finally(() => {
	refresh();
	room.connect();
});
