// The display side of voice follow: turns "the reader is at word N" into a
// steady scroll and a green highlight behind the phrase being read. Every
// screen of the room runs this; only one of them listens.

import { DEFAULT_PACE, cueFlags } from "./align.js";

// Words as the voice counts them: each rendered text node split on whitespace.
// Screens showing the same script get the same words, so "word N" means the
// same place on all of them.
export function tokenize(root) {
	const tokens = [];
	const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
	for (let node = walker.nextNode(); node; node = walker.nextNode()) {
		for (const m of node.data.matchAll(/\S+/g)) tokens.push({ node, offset: m.index, length: m[0].length, text: m[0] });
	}
	return tokens;
}

/** Dim [stage directions] on the prompter; returns the tokens of the styled text. */
export function styleCues(root) {
	const tokens = tokenize(root);
	const flags = cueFlags(tokens.map((t) => t.text));
	if (!flags.includes(true)) return tokens;
	const runs = [];
	tokens.forEach((t, i) => {
		if (!flags[i]) return;
		const run = runs[runs.length - 1];
		if (run && run.last === i - 1 && run.node === t.node) Object.assign(run, { end: t.offset + t.length, last: i });
		else runs.push({ node: t.node, start: t.offset, end: t.offset + t.length, last: i });
	});
	// Last first: splitting a text node leaves the offsets before the split valid
	for (const run of runs.reverse()) {
		const text = run.node.splitText(run.start);
		text.splitText(run.end - run.start);
		const span = document.createElement("span");
		span.className = "cue";
		text.replaceWith(span);
		span.append(text);
	}
	return tokenize(root);
}

const EXTRAPOLATE_S = 1.2; // keep gliding this long past the last position, then wait for the next
const GLIDE_GAIN = 1.2; // 1/s: how fast the glide closes the gap to the reader
const SNAP_AHEAD = 30; // words: a bigger gap is a skipped section, jump
const SNAP_BACK = 6; // words behind: a re-read, jump back
const IDLE_MS = 3000; // neither a position nor a voice for this long: let go of the scroll
const VIEW_MARGIN_LINES = 2;
const BLOB_TAU_MS = 110;

// Modelled reader position (fractional word index) dt seconds later. Positions
// arrive late and in bursts; between them the reader is assumed to keep pace.
export function glide(pos, anchor, since, pace, dt) {
	const expected = anchor + pace * Math.min(since, EXTRAPOLATE_S);
	if (pos === null) return expected;
	const gap = expected - pos;
	if (gap > SNAP_AHEAD || gap < -SNAP_BACK) return expected;
	const speed = (since < EXTRAPOLATE_S ? pace : 0) + GLIDE_GAIN * gap;
	return pos + Math.max(0, Math.min(speed, pace * 3)) * dt;
}

// Fractional word index -> y in the script, advancing evenly along each line so
// the text rises at a steady speed instead of one line at a time.
function lineY(lines, pos) {
	if (!lines.length) return null;
	let i = lines.length - 1;
	while (i > 0 && lines[i].start > pos) i--;
	const line = lines[i];
	const span = (lines[i + 1] ? lines[i + 1].top : line.top + line.height) - line.top;
	return line.top + Math.max(0, Math.min(1, (pos - line.start) / (line.end - line.start))) * span;
}

export class Follower {
	/**
	 * flow: the scrolling element holding the script; path: the highlight's <path>
	 * scale(): css px on screen per px of the flow; mirrored(): is the stage flipped
	 */
	constructor({ flow, path, scale, mirrored }) {
		Object.assign(this, { flow, path, scale, mirrored });
		this.tokens = [];
		this.lines = null;
		this.blob = [];
		this.pace = DEFAULT_PACE;
		this.rest();
	}

	setTokens(tokens) {
		this.tokens = tokens;
		this.rest();
	}

	/** Forget where the reader is. */
	rest() {
		this.anchor = null;
		this.pos = null;
		this.heardAt = 0;
		this.word = null;
		this.span = null;
		this.layoutChanged();
	}

	layoutChanged() {
		this.lines = null;
		this.retarget(true);
	}

	heard() {
		this.heardAt = performance.now();
	}

	/** A position from the listening screen; false when it reads another version of the script. */
	at({ word_index, word_count, next_start, next_end, pace }) {
		if (word_count !== this.tokens.length) return false;
		const tail = Math.max(0, word_index);
		this.word = word_index;
		this.span = [tail, Math.max(next_end, tail + 1)];
		this.pace = pace > 0 ? pace : DEFAULT_PACE;
		this.anchor = { index: next_start < word_count ? next_start : word_index, at: performance.now() };
		this.retarget(false);
		return true;
	}

	/** Called every frame; the scroll position that puts the reader on the reading line, or null. */
	target(dt) {
		if (!this.anchor) return null;
		const now = performance.now();
		if (now - Math.max(this.anchor.at, this.heardAt) > IDLE_MS) {
			Object.assign(this, { anchor: null, pos: null, word: null, span: null });
			this.retarget(false);
			return null;
		}
		this.pos = glide(this.pos, this.anchor.index, (now - this.anchor.at) / 1000, this.pace, dt);
		return lineY(this.layout(), this.pos);
	}

	/** [first, last] token on screen plus a couple of lines, given the visible slice of the flow. */
	view(top, bottom) {
		const lines = this.layout();
		const seen = lines.map((ln, i) => (ln.top + ln.height > top && ln.top < bottom ? i : -1)).filter((i) => i >= 0);
		if (!seen.length) return null;
		const first = lines[Math.max(0, seen[0] - VIEW_MARGIN_LINES)];
		const last = lines[Math.min(lines.length - 1, seen[seen.length - 1] + VIEW_MARGIN_LINES)];
		return [first.start, last.end - 1];
	}

	rect(i) {
		const token = this.tokens[i];
		if (!token?.node.isConnected) return [];
		const range = document.createRange();
		range.setStart(token.node, token.offset);
		range.setEnd(token.node, token.offset + token.length);
		const box = this.flow.getBoundingClientRect();
		const scale = this.scale();
		return [...range.getClientRects()]
			.filter((r) => r.width)
			.map((r) => {
				const l = (this.mirrored() ? box.right - r.right : r.left - box.left) / scale;
				const t = (r.top - box.top) / scale;
				return { l, r: l + r.width / scale, t, b: t + r.height / scale };
			});
	}

	layout() {
		if (this.lines) return this.lines;
		const lines = [];
		this.tokens.forEach((_, i) => {
			const last = lines[lines.length - 1];
			const rect = this.rect(i)[0];
			if (!rect) return last && (last.end = i + 1);
			const height = rect.b - rect.t;
			if (last && rect.t < last.top + last.height / 2) last.end = i + 1;
			else lines.push({ start: i, end: i + 1, top: rect.t, height });
		});
		return (this.lines = lines);
	}

	// ---- highlight: one rounded shape behind the phrase, easing as it moves ----

	measure() {
		if (!this.span) return [];
		const lines = [];
		for (let i = this.span[0]; i < this.span[1]; i++) {
			for (const box of this.rect(i)) {
				const last = lines[lines.length - 1];
				const mid = (box.t + box.b) / 2;
				if (last && mid > last.t && mid < last.b) Object.assign(last, { l: Math.min(last.l, box.l), r: Math.max(last.r, box.r), t: Math.min(last.t, box.t), b: Math.max(last.b, box.b) });
				else lines.push({ ...box });
			}
		}
		return lines;
	}

	// Lines still covered glide to their new extent, new ones grow from the side
	// the text flows in from, the ones left behind shrink away.
	retarget(snap) {
		const targets = this.measure();
		const live = this.blob.filter((ln) => ln.tp > 0);
		const top = Math.min(...live.map((ln) => (ln.t + ln.b) / 2));
		const used = new Set();
		const next = targets.map((tg) => {
			const mid = (tg.t + tg.b) / 2;
			const goal = { tl: tg.l, tr: tg.r, tt: tg.t, tb: tg.b, tp: 1 };
			const ln = live.find((c) => !used.has(c) && Math.abs((c.t + c.b) / 2 - mid) < (tg.b - tg.t) / 2);
			if (ln) {
				used.add(ln);
				return Object.assign(ln, goal);
			}
			const edge = mid < top ? tg.r : tg.l;
			return { l: edge, r: edge, t: tg.t, b: tg.b, p: 0, ...goal };
		});
		const firstMid = targets.length ? (targets[0].t + targets[0].b) / 2 : null;
		for (const ln of this.blob) {
			if (used.has(ln)) continue;
			if (ln.tp > 0) {
				const edge = firstMid === null ? (ln.l + ln.r) / 2 : (ln.t + ln.b) / 2 < firstMid ? ln.r : ln.l;
				Object.assign(ln, { tl: edge, tr: edge, tt: ln.t, tb: ln.b, tp: 0 });
			}
			next.push(ln);
		}
		this.blob = next;
		if (snap) {
			this.blob = this.blob.filter((ln) => ln.tp > 0);
			for (const ln of this.blob) Object.assign(ln, { l: ln.tl, r: ln.tr, t: ln.tt, b: ln.tb, p: 1 });
		}
		this.settled = false;
		if (snap) this.draw(0);
	}

	draw(dtMs) {
		if (this.settled) return;
		const k = 1 - Math.exp(-dtMs / BLOB_TAU_MS);
		let moving = false;
		for (const ln of this.blob) {
			for (const key of ["l", "r", "t", "b", "p"]) {
				const diff = ln[`t${key}`] - ln[key];
				if (Math.abs(diff) > (key === "p" ? 0.005 : 0.3)) {
					ln[key] += diff * k;
					moving = true;
				} else ln[key] = ln[`t${key}`];
			}
		}
		this.blob = this.blob.filter((ln) => ln.tp > 0 || ln.p > 0);
		const h = this.blob.length ? this.blob[0].tb - this.blob[0].tt : 0;
		this.path.setAttribute("d", blobPath(this.blob, h * 0.18, h * 0.04, h * 0.22));
		this.settled = !moving;
	}
}

function roundedPolygon(points, radius) {
	const same = (a, b, i) => Math.abs(a[i] - b[i]) < 0.01;
	const pts = points.filter((pt, i) => {
		const prev = points[(i + points.length - 1) % points.length];
		const next = points[(i + 1) % points.length];
		const duplicate = same(pt, prev, 0) && same(pt, prev, 1);
		const straight = [0, 1].some((axis) => same(prev, pt, axis) && same(pt, next, axis));
		return !duplicate && !straight;
	});
	if (pts.length < 3) return "";
	const f = (v) => v.toFixed(1);
	const d = pts.map((pt, i) => {
		const a = pts[(i + pts.length - 1) % pts.length];
		const b = pts[(i + 1) % pts.length];
		const la = Math.hypot(a[0] - pt[0], a[1] - pt[1]);
		const lb = Math.hypot(b[0] - pt[0], b[1] - pt[1]);
		const r = Math.min(radius, la / 2, lb / 2);
		const p1 = [pt[0] + ((a[0] - pt[0]) / la) * r, pt[1] + ((a[1] - pt[1]) / la) * r];
		const p2 = [pt[0] + ((b[0] - pt[0]) / lb) * r, pt[1] + ((b[1] - pt[1]) / lb) * r];
		return `${i ? "L" : "M"}${f(p1[0])} ${f(p1[1])}Q${f(pt[0])} ${f(pt[1])} ${f(p2[0])} ${f(p2[1])}`;
	});
	return `${d.join("")}Z`;
}

// Line boxes -> one outline per run of lines that overlap, so a phrase over
// several lines reads as a single shape.
function blobPath(lines, padX, padY, radius) {
	const boxes = lines
		.map((ln) => ({ l: ln.l - padX * ln.p, r: ln.r + padX * ln.p, t: ln.t - padY, b: ln.b + padY }))
		.filter((bx) => bx.r - bx.l > 1)
		.sort((x, y) => x.t - y.t);
	const groups = [];
	for (const bx of boxes) {
		const group = groups[groups.length - 1];
		const prev = group?.[group.length - 1];
		if (prev && Math.min(prev.r, bx.r) - Math.max(prev.l, bx.l) > 2 * radius) {
			prev.b = bx.t = (prev.b + bx.t) / 2; // lines meet halfway across the gap
			group.push(bx);
		} else groups.push([bx]);
	}
	return groups
		.map((group) => {
			const right = group.flatMap((bx) => [[bx.r, bx.t], [bx.r, bx.b]]);
			const left = group.slice().reverse().flatMap((bx) => [[bx.l, bx.b], [bx.l, bx.t]]);
			return roundedPolygon(right.concat(left), radius);
		})
		.join("");
}
