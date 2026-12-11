// Voice follow: where in the script is the reader? Pure functions, no DOM.
//
// The script is a list of tokens (whitespace-separated words, in display
// order). The cursor is the index of the last word the reader said. Every
// speech-to-text event updates the heard words, then step() looks for the place
// in the script whose preceding words best match the last few heard ones: walk
// backwards, fuzzy word similarity, a missed or an extra word tolerated.
//
// How many words must match depends on where the match is:
//   just ahead of the cursor (<= NEAR_AHEAD words)   2
//   further ahead, inside the window                 3
//   behind the cursor (a re-read)                    4
//   anywhere else in the script (a skipped section)  5
//   nothing acceptable: hold, the reader is ad-libbing
//
// The current position competes too, so an engine repeating what was just
// followed holds the cursor. Ties go to the candidate nearest ahead.
//
// Stepping back. Engines take words back: a final is often shorter than the
// interim it replaces. The shorter text matches a few words behind the cursor
// although the reader said nothing new. A match behind the cursor therefore
// counts only when a word was heard after the one that brought the cursor
// there (heardCount > movedAt), and one at most BACK_JITTER words behind never
// does. That count is right only if every end of utterance reaches the state:
// when a final is dropped or will never come, call endUtterance().
//
// View. When the caller knows which tokens are on screen, only those are
// searched: the reader reads what they see, so a look-alike sentence pages away
// can never win.
//
// Cues. [stage directions] keep their index but are never matched.

const HISTORY_WORDS = 40;
const TAIL_WORDS = 6;

const WORD_MATCH_RATIO = 0.75;
const MAX_MISMATCHES = 2;

const BACK_WINDOW = 15;
const BACK_JITTER = 3;
const FORWARD_WINDOW = 80;
const NEAR_AHEAD = 8;

const MIN_MATCH_NEAR = 2;
const MIN_MATCH_AHEAD = 3;
const MIN_MATCH_BACK = 4;
const MIN_MATCH_GLOBAL = 5;

const CHUNK_MAX_WORDS = 8;
const CHUNK_MIN_WORDS = 3; // a comma ends the chunk only after this many words
const SENTENCE_END = /[.!?…]["'»”)]*$/;
const PHRASE_END = /[,;:]["'»”)]*$/;

const CUE_MAX_TOKENS = 12; // an unclosed "[" is ordinary text
const CUE_TRAILING = /[.,;:!?…»"')]+$/;

// ---- script ----

/** True for every token of an unspoken cue: "[" ... "]", trailing punctuation aside. */
export function cueFlags(words) {
	const flags = new Array(words.length).fill(false);
	for (let i = 0; i < words.length; i++) {
		if (!words[i].startsWith("[")) continue;
		for (let j = i; j < Math.min(words.length, i + CUE_MAX_TOKENS); j++) {
			if (!words[j].replace(CUE_TRAILING, "").endsWith("]")) continue;
			flags.fill(true, i, j + 1);
			i = j;
			break;
		}
	}
	return flags;
}

/** Matching form of a word: no accents, lowercase, [0-9a-z] only ("L'Équipe," -> "lequipe"). */
export function normalize(word) {
	return (word || "")
		.normalize("NFKD")
		.replace(/\p{M}/gu, "")
		.toLowerCase()
		.replace(/[^0-9a-z]+/g, "");
}

export function buildScript(words) {
	const cues = cueFlags(words);
	const norms = words.map((w, i) => (cues[i] ? "" : normalize(w)));
	const content = [];
	norms.forEach((n, i) => n && content.push(i));
	return { words, norms, content, cues };
}

export const newAlignment = () => ({ cursor: -1, history: [], utterance: [], current: [], finished: 0, movedAt: 0, decision: "" });

// ---- heard words ----

/** Fold one event {text, final, end} into the heard words: an interim replaces
 *  the live ones, `final` appends a chunk, `end` carries the whole utterance. */
export function updateHeard(state, event) {
	const words = String(event.text || "").split(/\s+/).map(normalize).filter(Boolean);
	if (event.end) return { ...state, history: [...state.history, ...words].slice(-HISTORY_WORDS), finished: state.finished + words.length, utterance: [], current: [] };
	if (event.final) return { ...state, utterance: [...state.utterance, ...words], current: [] };
	return { ...state, current: words };
}

/** The utterance is over but its final will not come: keep the live words as they are. */
export function endUtterance(state) {
	const live = [...state.utterance, ...state.current];
	if (!live.length) return state;
	return { ...state, history: [...state.history, ...live].slice(-HISTORY_WORDS), finished: state.finished + live.length, utterance: [], current: [] };
}

export const heardTail = (state, size = TAIL_WORDS) => [...state.history, ...state.utterance, ...state.current].slice(-size);
export const heardCount = (state) => state.finished + state.utterance.length + state.current.length;

// ---- matching ----

// Ratcliff-Obershelp, as in Python's difflib: the longest common block, then
// the same on either side of it. Returns the number of characters matched.
function matchedChars(a, b, alo, ahi, blo, bhi) {
	let besti = alo;
	let bestj = blo;
	let best = 0;
	let runs = new Map();
	for (let i = alo; i < ahi; i++) {
		const next = new Map();
		for (let j = blo; j < bhi; j++) {
			if (a[i] !== b[j]) continue;
			const k = (runs.get(j - 1) || 0) + 1;
			next.set(j, k);
			if (k > best) [besti, bestj, best] = [i - k + 1, j - k + 1, k];
		}
		runs = next;
	}
	if (!best) return 0;
	return best + matchedChars(a, b, alo, besti, blo, bestj) + matchedChars(a, b, besti + best, ahi, bestj + best, bhi);
}

/** Similarity of two normalized words, 0 to 1 (0 when it cannot reach the match ratio). */
export function similarity(a, b) {
	if (a === b) return 1;
	const total = a.length + b.length;
	if ((2 * Math.min(a.length, b.length)) / total < WORD_MATCH_RATIO) return 0;
	return (2 * matchedChars(a, b, 0, a.length, 0, b.length)) / total;
}

/** How many heard words match the script ending at content position `end`. */
export function matchAt(script, end, tail) {
	const { content, norms } = script;
	if (!tail.length || end < 0 || end >= content.length) return 0;
	const same = (spoken, position) => similarity(tail[spoken], norms[content[position]]) >= WORD_MATCH_RATIO;
	if (!same(tail.length - 1, end)) return 0;

	let matched = 1;
	let mismatches = 0;
	let spoken = tail.length - 2;
	let position = end - 1;
	while (spoken >= 0 && position >= 0 && mismatches <= MAX_MISMATCHES) {
		if (same(spoken, position)) {
			matched++;
			spoken--;
			position--;
		} else if (position >= 1 && same(spoken, position - 1)) {
			mismatches++; // a script word that was not heard
			position--;
		} else {
			mismatches++; // a heard word that is not in the script
			spoken--;
		}
	}
	return matched;
}

const required = (offset) => (offset < 0 ? MIN_MATCH_BACK : offset <= NEAR_AHEAD ? MIN_MATCH_NEAR : MIN_MATCH_AHEAD);

// More words first, then ahead before behind, then the nearest.
const better = (x, y) => x.matched - y.matched || (y.offset < 0) - (x.offset < 0) || Math.abs(y.offset) - Math.abs(x.offset);

/** {position, decision}: the token the reader is at (null = hold) and why. */
export function explainPosition(script, cursor, tail, view = null, newWords = true) {
	const { content } = script;
	if (!content.length || !tail.length) return { position: null, decision: "empty" };

	let here = -1;
	while (here + 1 < content.length && content[here + 1] <= cursor) here++;

	let low = Math.max(0, here - BACK_WINDOW);
	let high = Math.min(content.length - 1, here + FORWARD_WINDOW);
	let bounded = false;
	if (view) {
		const first = content.findIndex((token) => token >= view[0] && token <= view[1]);
		if (first >= 0) {
			bounded = true;
			low = high = first;
			while (high + 1 < content.length && content[high + 1] <= view[1]) high++;
		}
	}

	let best = null;
	const consider = (end, need) => {
		const offset = end - here;
		const matched = matchAt(script, end, tail);
		if (!matched || matched < (need ?? required(offset))) return;
		const candidate = { token: content[end], matched, offset };
		if (!best || better(candidate, best) > 0) best = candidate;
	};
	for (let end = low; end <= high; end++) consider(end);
	if (!best && !bounded) {
		for (let end = 0; end < content.length; end++) if (end < low || end > high) consider(end, MIN_MATCH_GLOBAL);
	}

	if (!best) return { position: null, decision: "hold" };
	if (best.offset === 0) return { position: null, decision: "here" };
	if (best.offset < 0 && best.offset >= -BACK_JITTER) return { position: null, decision: "jitter" };
	if (best.offset < 0 && !newWords) return { position: null, decision: "revision" };
	return { position: best.token, decision: "move" };
}

/** Apply one speech event; returns the new state (the cursor may not have moved). */
export function step(script, state, event, view = null) {
	const next = updateHeard(state, event);
	const count = heardCount(next);
	const { position, decision } = explainPosition(script, state.cursor, heardTail(next), view, count > state.movedAt);
	if (position !== null) {
		next.cursor = position;
		next.movedAt = count;
	}
	next.decision = decision;
	return next;
}

/** [start, end) of the phrase about to be said, `lead` words past the cursor. */
export function nextChunk(script, cursor, lead = 0) {
	const { words, cues } = script;
	let start = Math.max(0, cursor + 1);
	let remaining = Math.max(0, lead);
	while (start < words.length && (remaining > 0 || cues[start])) {
		if (!cues[start]) remaining--;
		start++;
	}
	start = Math.min(words.length, start);
	let end = start;
	while (end < words.length && end - start < CHUNK_MAX_WORDS && !cues[end]) {
		const word = words[end++];
		if (SENTENCE_END.test(word) || (end - start >= CHUNK_MIN_WORDS && PHRASE_END.test(word))) break;
	}
	return [start, end];
}

// ---- speaking pace (words per second, measured on the matched text) ----

const PACE_WINDOW_S = 12;
const PACE_GAP_S = 1; // a longer gap between moves is a pause, not slow speech...
const PACE_BURST = 1.5; // ...unless the engine delivered many words late, in one go
const PACE_JUMP_WORDS = 12; // a re-read or a skipped paragraph restarts the measure
const PACE_MIN_S = 2.5;
export const DEFAULT_PACE = 2.5; // about 150 words per minute
export const MIN_PACE = 0.8;
export const MAX_PACE = 6;

export const newPace = () => ({ samples: [], wps: DEFAULT_PACE });

/** Record that the cursor reached word `index` at `t` seconds. */
export function updatePace(pace, t, index) {
	let samples = pace.samples;
	if (samples.length) {
		const moved = index - samples[samples.length - 1].index;
		if (moved === 0) return pace;
		if (moved < 0 || moved > PACE_JUMP_WORDS) samples = [];
	}
	samples = [...samples.filter((s) => t - s.t <= PACE_WINDOW_S), { t, index }];
	let seconds = 0;
	for (let i = 1; i < samples.length; i++) {
		const [a, b] = [samples[i - 1], samples[i]];
		seconds += Math.min(b.t - a.t, Math.max(PACE_GAP_S, (PACE_BURST * (b.index - a.index)) / pace.wps));
	}
	const words = samples[samples.length - 1].index - samples[0].index;
	const wps = seconds >= PACE_MIN_S ? Math.min(MAX_PACE, Math.max(MIN_PACE, words / seconds)) : pace.wps;
	return { samples, wps };
}

const LEAD_HYSTERESIS = 0.25;

/** Words of lead at pace `wps`: the setting is tuned at DEFAULT_PACE, so it is
 *  really a time, and a faster reader covers more words in it. `current` stands
 *  until the value is clearly past the rounding boundary, so it does not flicker. */
export function scaledLead(lead, wps, current = null) {
	if (lead <= 0) return 0;
	const exact = (lead * Math.min(MAX_PACE, Math.max(MIN_PACE, wps))) / DEFAULT_PACE;
	if (current !== null && current >= 1 && Math.abs(exact - current) < 0.5 + LEAD_HYSTERESIS) return current;
	return Math.max(1, Math.floor(exact + 0.5));
}

// ---- language ----

const FRENCH = new Set("le la les un une des du de et est que qui dans pour pas sur avec ce cette vous nous je tu il elle on mais donc plus au aux ne se sa son mon ton c est j ai".split(" "));
const ENGLISH = new Set("the a an and is are of to in that it you we i for on with this be have not but so your my they at as was do can will just".split(" "));

/** "fr", "en" or null (let the engine decide) from the script's most common words. */
export function guessLanguage(words) {
	let fr = 0;
	let en = 0;
	for (const word of words.slice(0, 400)) {
		for (const part of word.toLowerCase().split(/[’'\s]/)) {
			const w = part.replace(/[^a-zàâçéèêëîïôûùüÿœ]/g, "");
			if (FRENCH.has(w)) fr++;
			if (ENGLISH.has(w)) en++;
		}
	}
	if (fr + en < 4) return null;
	if (fr > en * 1.5) return "fr";
	if (en > fr * 1.5) return "en";
	return null;
}
