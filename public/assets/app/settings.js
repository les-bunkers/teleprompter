// The settings list, drawn from one table for the prompter and the remote.
// Room settings go to every screen; "local" ones stay on this device.

import { icon } from "./common.js";
import { lang, t } from "./strings.js";

export const DEFAULTS = {
	font_size: 88,
	scroll_speed: 65,
	scroll_step: 100,
	margin_left: 10,
	margin_right: 10,
	line_height: 1.5,
	paragraph_spacing: 1,
	text_align: "left",
	font_family: "allo",
	font_contrast: 100,
	show_progress: true,
	reading_marker: true,
	voice_lead: 3,
};

export const FONTS = {
	allo: '"Allo", system-ui, sans-serif',
	system: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
	"sans-serif": "Arial, Helvetica, sans-serif",
	serif: 'Georgia, "Times New Roman", Times, serif',
	monospace: 'Consolas, "Courier New", monospace',
	Georgia: "Georgia, serif",
	Arial: "Arial, Helvetica, sans-serif",
	Verdana: "Verdana, Geneva, sans-serif",
	"Times New Roman": '"Times New Roman", Times, serif',
};
const fontName = (key) => ({ allo: "Allo", system: t("fontSystem"), serif: t("fontSerif"), "sans-serif": t("fontSans"), monospace: t("fontMono") })[key] || key;

const px = (v) => `${v} px`;
const percent = (v) => `${v} %`;
const plain = (v) => String(v);
const tenth = (v) => v.toLocaleString(lang, { minimumFractionDigits: 1 });

const GROUPS = [
	["groupText", [
		{ key: "font_size", type: "range", min: 12, max: 200, step: 2, show: px },
		{ key: "font_family", type: "select" },
		{ key: "text_align", type: "choice", options: [["left", "alignLeft", "left"], ["center", "alignCenter", "center"], ["justify", "alignJustify", "justify"]] },
		{ key: "line_height", type: "range", min: 1, max: 3, step: 0.1, show: tenth },
		{ key: "paragraph_spacing", type: "range", min: 0, max: 3, step: 0.1, show: tenth },
		{ key: "font_contrast", type: "range", min: 30, max: 100, step: 5, show: percent },
	]],
	["groupLayout", [
		{ key: "margin_left", type: "range", min: 0, max: 45, step: 1, show: percent },
		{ key: "margin_right", type: "range", min: 0, max: 45, step: 1, show: percent },
	]],
	["groupScroll", [
		{ key: "scroll_speed", type: "range", min: 5, max: 500, step: 5, show: plain },
		{ key: "scroll_step", type: "range", min: 20, max: 500, step: 10, show: px },
		{ key: "voice_lead", type: "range", min: 0, max: 15, step: 1, show: plain, when: (o) => o.voice },
		{ key: "show_progress", type: "switch" },
		{ key: "reading_marker", type: "switch" },
	]],
	["groupScreen", [
		{ key: "mirror", type: "switch", local: true, when: (o) => o.mirror !== undefined },
		{ key: "language", type: "choice", local: true, options: [["fr", null, null, "Français"], ["en", null, null, "English"]] },
	]],
];

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

/**
 * Draw the list into `root`.
 * get(): current room settings; live(key, value): show it here now;
 * commit(change): send to the room; local: { mirror?, voice? }; onLocal(key, value)
 * Returns refresh(), to call when the settings changed elsewhere.
 */
export function mountSettings(root, { get, live, commit, options = () => ({}), onLocal }) {
	const row = (f) => {
		const id = `set-${f.key}`;
		const label = esc(t(f.key));
		if (f.type === "range")
			return `<div class="set"><label for="${id}">${label}</label><output id="${id}-out"></output><input type="range" id="${id}" min="${f.min}" max="${f.max}" step="${f.step}"></div>`;
		if (f.type === "select")
			return `<div class="set"><label for="${id}">${label}</label><span class="select"><select id="${id}">${Object.keys(FONTS).map((k) => `<option value="${esc(k)}">${esc(fontName(k))}</option>`).join("")}</select></span></div>`;
		if (f.type === "switch") return `<div class="set set-switch"><label for="${id}">${label}</label><input type="checkbox" role="switch" class="switch" id="${id}"></div>`;
		return `<div class="set"><span id="${id}-l">${label}</span><div class="seg" role="radiogroup" aria-labelledby="${id}-l">${f.options
			.map(([value, name, glyph, text]) => `<button type="button" role="radio" data-set="${f.key}" data-value="${value}"${name ? ` aria-label="${esc(t(name))}" title="${esc(t(name))}"` : ""}>${glyph ? icon(glyph) : esc(text)}</button>`)
			.join("")}</div></div>`;
	};

	const fields = () => GROUPS.flatMap(([, list]) => list).filter((f) => !f.when || f.when(options()));

	function draw() {
		root.innerHTML =
			GROUPS.map(([title, list]) => {
				const shown = list.filter((f) => !f.when || f.when(options()));
				return shown.length ? `<section class="set-group"><h3>${esc(t(title))}</h3>${shown.map(row).join("")}</section>` : "";
			}).join("") + `<button type="button" class="b b-quiet set-defaults">${esc(t("defaults"))}</button>`;

		for (const f of fields()) {
			const el = root.querySelector(`#set-${f.key}`);
			if (f.type === "range") {
				el.addEventListener("input", () => {
					live(f.key, Number(el.value));
					show(f);
				});
				el.addEventListener("change", () => commit({ [f.key]: Number(el.value) }));
			} else if (f.type === "select") {
				el.addEventListener("change", () => {
					live(f.key, el.value);
					commit({ [f.key]: el.value });
				});
			} else if (f.type === "switch") {
				el.addEventListener("change", () => {
					if (f.local) return onLocal(f.key, el.checked);
					live(f.key, el.checked);
					commit({ [f.key]: el.checked });
				});
			}
		}
		for (const el of root.querySelectorAll("[data-set]")) {
			el.addEventListener("click", () => {
				const { set: key, value } = el.dataset;
				if (key === "language") return onLocal(key, value);
				live(key, value);
				commit({ [key]: value });
				refresh();
			});
		}
		// Arrow keys move inside a choice, as in any radio group
		for (const group of root.querySelectorAll('[role="radiogroup"]')) {
			group.addEventListener("keydown", (e) => {
				const move = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key];
				if (!move) return;
				e.preventDefault();
				const items = [...group.children];
				const next = items[(items.indexOf(document.activeElement) + move + items.length) % items.length];
				next.click();
				root.querySelector(`[data-set="${next.dataset.set}"][data-value="${next.dataset.value}"]`)?.focus();
			});
		}
		root.querySelector(".set-defaults").addEventListener("click", () => {
			for (const [key, value] of Object.entries(DEFAULTS)) live(key, value);
			commit(DEFAULTS);
			refresh();
		});
		refresh();
	}

	function show(f) {
		const value = f.local ? { language: lang, ...options() }[f.key] : get()[f.key];
		const el = root.querySelector(`#set-${f.key}`);
		if (f.type === "range") {
			if (document.activeElement !== el || Number(el.value) !== value) el.value = value;
			el.style.setProperty("--fill", `${((value - f.min) / (f.max - f.min)) * 100}%`);
			root.querySelector(`#set-${f.key}-out`).textContent = f.show(value);
		} else if (f.type === "select") el.value = value;
		else if (f.type === "switch") el.checked = Boolean(value);
		else
			for (const b of root.querySelectorAll(`[data-set="${f.key}"]`)) {
				const on = b.dataset.value === String(value);
				b.setAttribute("aria-checked", String(on));
				b.tabIndex = on ? 0 : -1;
			}
	}

	function refresh() {
		for (const f of fields()) if (root.querySelector(`#set-${f.key}, [data-set="${f.key}"]`)) show(f);
	}

	draw();
	return { refresh, draw };
}
