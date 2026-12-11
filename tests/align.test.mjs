import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_PACE, buildScript, cueFlags, endUtterance, guessLanguage, newAlignment, newPace, nextChunk, scaledLead, step, updatePace } from "../public/assets/app/voice/align.js";

const TEXT =
	"[smile] Good morning everyone. Today I want to show you how to read a script on camera without looking like you are reading. " +
	"The first thing is to write the way you talk. Use short sentences, and words you would really say out loud. " +
	"Then breathe. Nobody is timing you, and the text can wait a second while you find your place again.";
const script = buildScript(TEXT.split(" "));
const indexOf = (phrase) => {
	const words = phrase.split(" ");
	return script.words.findIndex((_, i) => words.every((w, k) => script.words[i + k] === w)) + words.length - 1;
};
const hear = (state, text, kind = "interim") => step(script, state, { text, final: kind !== "interim", end: kind === "end" });

test("follows the reader word by word", () => {
	let s = hear(newAlignment(), "good morning");
	assert.equal(s.cursor, indexOf("Good morning"));
	s = hear(s, "good morning everyone today I want to show");
	assert.equal(s.cursor, indexOf("I want to show"));
});

test("accepts what the engine gets slightly wrong", () => {
	const s = hear(newAlignment(), "good mornin everyone today I wanna show you how too read");
	assert.equal(s.cursor, indexOf("how to read"));
});

test("holds while the reader ad-libs", () => {
	let s = hear(newAlignment(), "good morning everyone", "end");
	const at = s.cursor;
	s = hear(s, "and by the way thanks a lot for the amazing cookies yesterday");
	assert.equal(s.cursor, at);
});

test("jumps to a section the reader skipped to", () => {
	const s = hear(hear(newAlignment(), "good morning everyone", "end"), "nobody is timing you and the text");
	assert.equal(s.cursor, indexOf("Nobody is timing you, and the text"));
});

test("goes back for a sentence said again", () => {
	let s = hear(newAlignment(), "good morning everyone today I want to show you how to read a script", "end");
	s = hear(s, "good morning everyone today I want");
	assert.equal(s.cursor, indexOf("Today I want"));
});

test("stays put when the engine takes words back", () => {
	let s = hear(newAlignment(), "good morning everyone today I want to show you how to read");
	const at = s.cursor;
	s = hear(s, "good morning everyone today I want to show", "end");
	assert.equal(s.cursor, at);
});

test("a lost utterance keeps its words", () => {
	const s = endUtterance(hear(newAlignment(), "good morning everyone"));
	assert.equal(s.current.length, 0);
	assert.equal(s.finished, 3);
});

test("only what is on screen can match", () => {
	const s = step(script, hear(newAlignment(), "good morning everyone", "end"), { text: "nobody is timing you and the text", final: false, end: false }, [0, 20]);
	assert.equal(s.cursor, indexOf("Good morning everyone."));
});

test("stage directions are skipped, an unclosed bracket is text", () => {
	assert.deepEqual(cueFlags(["[smile", "now]", "hello"]), [true, true, false]);
	assert.deepEqual(cueFlags(["[smile", "hello", "you"]), [false, false, false]);
	assert.equal(script.words[nextChunk(script, -1)[0]], "Good");
});

test("the next phrase stops at the end of the sentence", () => {
	const [start, end] = nextChunk(script, -1);
	assert.equal(script.words.slice(start, end).join(" "), "Good morning everyone.");
});

test("pace is measured, and a jump starts the measure again", () => {
	let p = newPace();
	for (let i = 0; i < 20; i++) p = updatePace(p, i * 0.5, i * 2); // 4 words a second
	assert.ok(Math.abs(p.wps - 4) < 0.3, String(p.wps));
	const after = updatePace(p, 10.5, 400);
	assert.equal(after.wps, p.wps);
	assert.equal(after.samples.length, 1);
});

test("the lead is a time: a faster reader gets more words", () => {
	assert.equal(scaledLead(0, 5), 0);
	assert.equal(scaledLead(3, DEFAULT_PACE), 3);
	assert.ok(scaledLead(3, 5) > 3);
	assert.equal(scaledLead(3, 2.9, 3), 3); // no flicker
});

test("guesses the language of the script", () => {
	assert.equal(guessLanguage(TEXT.split(" ")), "en");
	assert.equal(guessLanguage("Bonjour à tous, aujourd'hui je vous montre comment lire un texte sans avoir l'air de lire".split(" ")), "fr");
	assert.equal(guessLanguage(["Bonjour"]), null);
});
