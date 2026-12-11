import assert from "node:assert/strict";
import test from "node:test";
import { CLUTCH_HOLD_S, STREAM_IDLE_S, clutchEngaged, loudThreshold, pushRecent, streamWanted, toDb } from "../public/assets/app/voice/gate.js";

test("silence is never loud", () => {
	assert.equal(toDb(0), -100);
	assert.equal(toDb(1), 0);
});

test("the threshold follows the room, within limits", () => {
	assert.equal(loudThreshold([-100, -90]), -50); // a silent room: not every rustle
	assert.equal(loudThreshold([-60, -40]), -45);
	assert.equal(loudThreshold([-20, -15]), -30); // a loud one: still possible to be heard
});

test("the noise floor forgets after ten seconds", () => {
	let recent = [-90];
	for (let i = 0; i < 100; i++) recent = pushRecent(recent, -50);
	assert.equal(recent.length, 100);
	assert.equal(Math.min(...recent), -50);
});

test("nobody talking: nothing is streamed, nothing moves", () => {
	assert.equal(streamWanted(null, 100), false);
	assert.equal(streamWanted(100, 100 + STREAM_IDLE_S), true);
	assert.equal(streamWanted(100, 101 + STREAM_IDLE_S), false);
	assert.equal(clutchEngaged(null, 100), false);
	assert.equal(clutchEngaged(100, 100.1 + CLUTCH_HOLD_S), false);
});
