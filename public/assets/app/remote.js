// The phone remote. It never moves the text by itself: it asks the room, and
// the prompter screens do it.

import { $, BASE, CID, Room, SLUG, clamp, clock, keepAwake, repeatOnHold, throttle, toast, track } from "./common.js";
import { FILE_TYPES, cleanHtml, countWords, readScriptFile, rememberScript, sampleScript, setupEditor } from "./script.js";
import { DEFAULTS, mountSettings } from "./settings.js";
import { lang, setLang, t, translate } from "./strings.js";
import { mountVoicePopover, placePopovers } from "./voice-access.js";

const body = document.body;
const state = { text: "", playing: false, settings: { ...DEFAULTS }, progress: null };
let info = { screens: 1, remotes: 1, leader: null, voice: { ready: false, mode: "speed", on: false, listener: null, status: "" } };
let loaded = false;

const voice = () => info.voice;
const active = () => state.playing || voice().on;
const buzz = () => navigator.vibrate?.(12);

const room = new Room("remote", {
	closed: refresh,
	open: refresh,
	state(m) {
		Object.assign(state, { text: m.text, playing: m.is_playing, progress: m.progress ?? null, settings: { ...DEFAULTS, ...m.settings } });
		loaded = true;
		settingsList?.refresh();
		refresh();
	},
	text(m) {
		if (m.from === CID) return;
		state.text = m.text;
		if (!m.text) state.progress = null;
		if (sheet === "sheet-script") {
			if (dirty) $("changed").hidden = false;
			else fillEditor(m.text);
		}
		refresh();
	},
	settings(m) {
		if (m.from === CID) return;
		Object.assign(state.settings, m.settings);
		settingsList?.refresh();
		refresh();
	},
	control(m) {
		state.playing = m.is_playing;
		refresh();
	},
	progress(m) {
		state.progress = m.progress;
		refresh();
	},
	room(m) {
		info = m;
		refresh();
	},
});

// ---- what the page says ----

function refresh() {
	const v = voice();
	const usable = room.connected && info.screens > 0 && Boolean(state.text);
	body.classList.toggle("active", active());
	body.classList.toggle("idle", loaded && !usable);
	$("play").setAttribute("aria-label", t(active() ? "pause" : "play"));
	$("dot").classList.toggle("off", !room.connected || info.screens === 0);

	// One notice at a time, the one that blocks first
	const notice = !loaded ? "" : !room.connected ? "offline" : info.screens === 0 ? "noScreen" : !state.text ? "noScript" : "";
	$("notice").hidden = !notice;
	$("notice").classList.toggle("calm", notice === "noScript"); // empty is no trouble
	$("notice-text").textContent = notice ? t(notice) : "";
	$("notice-btn").hidden = notice !== "noScript";

	// The time keeps its place, unless a notice stands there instead
	const p = usable ? state.progress : null;
	$("status").hidden = !p && Boolean(notice);
	$("status").style.visibility = p ? "" : "hidden";
	if (p) {
		$("time").textContent = clock(p.seconds_left);
		$("bar").style.transform = `scaleX(${p.percent / 100})`;
	}
	$("speed-value").textContent = state.settings.scroll_speed;
	$("speed-wpm").textContent = p?.wpm ? t("wpm", { n: p.wpm }) : t("speed");

	$("mode-speed").setAttribute("aria-checked", String(v.mode !== "voice"));
	$("mode-voice").setAttribute("aria-checked", String(v.mode === "voice"));
	$("mode-speed").tabIndex = v.mode === "voice" ? -1 : 0;
	$("mode-voice").tabIndex = v.mode === "voice" ? 0 : -1;
	if (v.ready) {
		$("mode-voice").removeAttribute("aria-disabled");
		$("mode-voice").removeAttribute("popovertarget");
	} else {
		$("mode-voice").setAttribute("aria-disabled", "true");
		$("mode-voice").setAttribute("popovertarget", "pop-voice");
	}
	$("speed").hidden = v.on;
	$("voice-row").hidden = !v.on;
	$("voice-status").textContent = v.on ? t(`voice_${v.status || "connecting"}`) : "";

	keepAwake(!document.hidden && active());
}

// ---- buttons ----

const press = (id, run) =>
	$(id).addEventListener("click", () => {
		buzz();
		run();
	});

press("play", () => {
	if (!state.text) return openScript();
	if (active()) {
		room.control("pause");
		state.playing = false;
		info.voice.on = false;
	} else if (voice().mode === "voice") room.control("voice", { on: true });
	else {
		room.control("play");
		state.playing = true;
		track("play", { device: "phone", mode: "speed" });
	}
	refresh();
});
press("to-top", () => room.control("reset"));
press("mode-speed", () => room.control("voice_mode", { mode: "speed" }));
press("mode-voice", async () => {
	if (!voice().ready || voice().on) return; // not ready: the popover explains
	const res = await room.control("voice", { on: true });
	if (res && !res.ok) toast(t("voiceAsk"));
});
press("edit", openScript);
press("settings-btn", openSettings);
press("notice-btn", openScript);

const sendSettings = throttle((patch) => room.settings(patch), 120);
function speed(by) {
	buzz();
	state.settings.scroll_speed = clamp(state.settings.scroll_speed + by, 5, 500);
	sendSettings({ scroll_speed: state.settings.scroll_speed });
	settingsList?.refresh();
	refresh();
}
function bump(direction) {
	buzz();
	room.control("scroll", { delta: direction * state.settings.scroll_step });
}
repeatOnHold($("slower"), () => speed(-5));
repeatOnHold($("faster"), () => speed(5));
repeatOnHold($("back"), () => bump(-1));
repeatOnHold($("forward"), () => bump(1));

// ---- sheets ----

let sheet = null;

function open(id) {
	sheet = id;
	$(id).classList.add("on");
	$(id).inert = false;
	$("remote").inert = true;
}
function close() {
	if (!sheet) return;
	$(sheet).classList.remove("on");
	$(sheet).inert = true;
	$("remote").inert = false;
	document.activeElement?.blur();
	sheet = null;
}
document.addEventListener("keydown", (e) => e.key === "Escape" && close());

const editor = $("editor");
let dirty = false;

function fillEditor(html) {
	editor.innerHTML = cleanHtml(html);
	editor.scrollTop = 0;
	edited();
}
function edited() {
	const empty = !editor.textContent.trim();
	editor.classList.toggle("empty", empty);
	$("script-save").disabled = empty;
}
function openScript() {
	dirty = false;
	$("changed").hidden = true;
	fillEditor(state.text);
	open("sheet-script");
}
async function openFile(file) {
	try {
		const html = await readScriptFile(file);
		if (!html) throw new Error("empty");
		fillEditor(html);
		dirty = true;
	} catch {
		toast(t("fileFailed"));
	}
}

setupEditor(editor);
editor.addEventListener("input", () => {
	dirty = true;
	edited();
});
$("script-x").addEventListener("click", close);
$("script-save").addEventListener("click", async () => {
	const html = cleanHtml(editor.innerHTML);
	if (!html) return;
	const res = await room.text(html);
	if (!res?.ok) return toast(t("offline"));
	state.text = html;
	rememberScript(html);
	track("script_saved", { device: "phone", words: countWords(editor) });
	close();
	toast(t("saved"));
	refresh();
});
$("changed-load").addEventListener("click", openScript);
$("open-file").addEventListener("click", () => $("file").click());
$("file").accept = FILE_TYPES;
$("file").addEventListener("change", () => {
	if ($("file").files[0]) openFile($("file").files[0]);
	$("file").value = "";
});
$("sample").addEventListener("click", async () => {
	fillEditor(await sampleScript(BASE, lang));
	dirty = true;
});
// Through the editor, so undo brings the script back
$("clear").addEventListener("click", () => {
	editor.focus();
	document.execCommand("selectAll");
	document.execCommand("delete");
	dirty = true;
	edited();
});

let settingsList = null;
function openSettings() {
	settingsList ||= mountSettings($("settings-body"), {
		get: () => state.settings,
		live: (key, value) => {
			state.settings[key] = value;
			sendSettings({ [key]: value });
			refresh();
		},
		commit: (patch) => room.settings(patch),
		options: () => ({ voice: voice().ready }),
		onLocal: (_key, value) => switchLang(value),
	});
	settingsList.draw();
	open("sheet-settings");
}
$("settings-x").addEventListener("click", close);

// ---- language, start ----

function switchLang(next) {
	setLang(next);
	speak();
	settingsList?.draw();
}
function speak() {
	translate();
	document.title = `${SLUG} · ${t("remoteTitle")}`;
	for (const code of ["en", "fr"]) {
		$(`lang-${code}`).setAttribute("aria-checked", String(lang === code));
		$(`lang-${code}`).tabIndex = lang === code ? 0 : -1;
	}
	refresh();
}
for (const code of ["en", "fr"]) $(`lang-${code}`).addEventListener("click", () => switchLang(code));
// Arrow keys move inside a choice, as in any radio group
for (const [group, swap] of [
	[$("lang"), () => (switchLang(lang === "fr" ? "en" : "fr"), $(`lang-${lang}`))],
	[document.querySelector(".mode"), (from) => (from === $("mode-speed") ? $("mode-voice") : $("mode-speed"))],
])
	group.addEventListener("keydown", (e) => {
		if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) return;
		e.preventDefault();
		const next = swap(e.target.closest("button"));
		next.focus();
		if (group !== $("lang")) next.click();
	});
for (const el of document.querySelectorAll("[data-room]")) el.textContent = SLUG;
$("home").href = BASE;

mountVoicePopover({ canUnlock: false });
placePopovers();
speak();
room.connect();
document.addEventListener("visibilitychange", refresh);
