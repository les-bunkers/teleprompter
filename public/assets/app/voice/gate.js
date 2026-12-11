// When to pay for speech recognition, and when to trust it. Pure functions.
//
// The microphone is metered on the device. The connection to the speech
// service opens only once somebody talks and closes after STREAM_IDLE_S of
// quiet, so a prompter left on in an empty room costs nothing. Transcripts move
// the text only while the mic is (or was just) loud: room noise and a distant
// conversation are heard and ignored.

export const STREAM_IDLE_S = 30;
export const CLUTCH_HOLD_S = 1.5; // covers the engine's delay on the last words
export const PREROLL_BLOCKS = 10; // 1 s kept while closed, so the first words are not lost
const NOISE_BLOCKS = 100; // 10 s

const LOUD_ABOVE_NOISE_DB = 15;
const LOUD_MIN_DB = -50;
const LOUD_MAX_DB = -30;

export const toDb = (peak) => (peak > 0 ? Math.max(-100, 20 * Math.log10(peak)) : -100);

/** Level that counts as somebody talking: well above the quietest moment of the last 10 s. */
export const loudThreshold = (recentDb) => Math.min(LOUD_MAX_DB, Math.max(LOUD_MIN_DB, Math.min(...recentDb) + LOUD_ABOVE_NOISE_DB));

export const pushRecent = (recentDb, db) => [...recentDb.slice(-(NOISE_BLOCKS - 1)), db];

export const streamWanted = (loudAt, now) => loudAt !== null && now - loudAt <= STREAM_IDLE_S;

export const clutchEngaged = (loudAt, now) => loudAt !== null && now - loudAt <= CLUTCH_HOLD_S;
