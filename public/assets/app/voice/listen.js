// The listening side of voice follow: microphone -> speech-to-text -> events.
// Runs on the one screen that turned voice follow on. The speech service is
// ElevenLabs Scribe realtime; the Worker hands out a single-use token per
// connection, and only to browsers with voice access.

import { PREROLL_BLOCKS, clutchEngaged, loudThreshold, pushRecent, streamWanted, toDb } from "./gate.js";

const SPEECH_URL = "wss://api.elevenlabs.io/v1/speech-to-text/realtime";
const MODEL = "scribe_v3_live";
const SILENCE_S = 0.4; // this much quiet ends an utterance
const RETRY_S = [1, 3, 8];
const HEARD_EVERY_S = 1;
const MAX_QUEUE = 100; // 10 s of audio while the connection opens

const PASSIVE = new Set(["session_started", "keyterms_updated", "warning"]);

export class NoAccess extends Error {}
export class NoMicrophone extends Error {}

function toBase64(buffer) {
	const bytes = new Uint8Array(buffer);
	let text = "";
	for (let i = 0; i < bytes.length; i += 4096) text += String.fromCharCode(...bytes.subarray(i, i + 4096));
	return btoa(text);
}

async function fetchToken() {
	const res = await fetch("/api/voice/token", { method: "POST" });
	const body = await res.json().catch(() => ({}));
	if (res.status === 403) throw new NoAccess(body.error);
	if (!body.token) throw new Error(body.error || `token ${res.status}`);
	return body.token;
}

export class Listener {
	/**
	 * onStatus(status, detail): "waiting" (for a voice), "connecting", "listening", "error"
	 * onEvent({text, final, end}): what was heard; onUtteranceLost(): a final that will not come
	 * onHeard(): somebody is talking, about once a second; onLevel(0..1): mic meter
	 * onFailed(error): it gave up
	 */
	constructor({ language, onStatus, onEvent, onUtteranceLost, onHeard, onLevel, onFailed }) {
		Object.assign(this, { language, onStatus, onEvent, onUtteranceLost, onHeard, onLevel, onFailed });
		this.preroll = [];
		this.queue = [];
		this.recentDb = [];
		this.loudAt = null;
		this.heardAt = null;
		this.socket = null;
		this.ready = false;
		this.failures = 0;
		this.retryAt = 0;
		this.stopped = false;
	}

	async start() {
		if (!navigator.mediaDevices?.getUserMedia) throw new NoMicrophone("unsupported");
		try {
			this.stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: false, noiseSuppression: true, autoGainControl: true } });
		} catch (err) {
			throw new NoMicrophone(err.name);
		}
		if (this.stopped) return this.stop();
		this.audio = new AudioContext();
		await this.audio.audioWorklet.addModule(new URL("./mic-worklet.js", import.meta.url));
		await this.audio.resume();
		this.node = new AudioWorkletNode(this.audio, "mic-blocks", { numberOfOutputs: 0, channelCount: 1, channelCountMode: "explicit" });
		this.node.port.onmessage = (e) => this.block(e.data.pcm, toDb(e.data.peak));
		this.audio.createMediaStreamSource(this.stream).connect(this.node);
		this.stream.getAudioTracks()[0].addEventListener("ended", () => !this.stopped && this.fail(new NoMicrophone("ended")));
		this.onStatus("waiting");
	}

	stop() {
		this.stopped = true;
		this.closeSocket();
		this.stream?.getTracks().forEach((track) => track.stop());
		this.node?.port.close?.();
		if (this.audio && this.audio.state !== "closed") this.audio.close();
	}

	// Every 100 ms of audio
	block(pcm, db) {
		if (this.stopped) return;
		const now = performance.now() / 1000;
		this.recentDb = pushRecent(this.recentDb, db);
		const threshold = loudThreshold(this.recentDb);
		this.onLevel(Math.max(0, Math.min(1, (db + 60) / 50)), db >= threshold);
		if (db >= threshold) {
			this.loudAt = now;
			if (this.heardAt === null || now - this.heardAt >= HEARD_EVERY_S) {
				this.heardAt = now;
				this.onHeard();
			}
		}
		if (streamWanted(this.loudAt, now)) {
			if (!this.socket) {
				if (now < this.retryAt) return this.keep(pcm);
				this.queue = [...this.preroll, pcm];
				this.preroll = [];
				this.openSocket();
			} else if (this.ready) this.send(pcm);
			else this.queue = [...this.queue.slice(-(MAX_QUEUE - 1)), pcm];
			return;
		}
		this.keep(pcm);
		if (this.socket) {
			this.closeSocket();
			this.onStatus("waiting");
		}
	}

	keep(pcm) {
		this.preroll = [...this.preroll.slice(-(PREROLL_BLOCKS - 1)), pcm];
	}

	send(pcm) {
		if (this.socket.readyState !== WebSocket.OPEN) return;
		this.socket.send(JSON.stringify({ message_type: "input_audio_chunk", audio_base_64: toBase64(pcm), commit: false, sample_rate: 16000 }));
	}

	async openSocket() {
		const turn = (this.socket = {}); // a placeholder until the token is here
		this.ready = false;
		this.onStatus("connecting");
		let token;
		try {
			token = await fetchToken();
		} catch (err) {
			if (this.socket !== turn) return;
			if (err instanceof NoAccess) return this.fail(err);
			return this.retry(err);
		}
		if (this.socket !== turn || this.stopped) return;

		const params = new URLSearchParams({ model_id: MODEL, audio_format: "pcm_16000", commit_strategy: "vad", vad_silence_threshold_secs: String(SILENCE_S) });
		if (this.language) params.set("language_code", this.language);
		params.set("token", token);
		const socket = (this.socket = new WebSocket(`${SPEECH_URL}?${params}`));
		socket.onmessage = (e) => this.socket === socket && this.heard(JSON.parse(e.data));
		socket.onclose = (e) => this.socket === socket && this.retry(new Error(e.reason || `closed ${e.code}`));
	}

	heard(message) {
		const kind = message.message_type;
		if (kind === "session_started") {
			this.ready = true;
			this.queue.forEach((pcm) => this.send(pcm));
			this.queue = [];
			this.onStatus("listening");
			return;
		}
		const end = kind === "committed_transcript" || kind === "committed_transcript_with_timestamps";
		if (end || kind === "partial_transcript") {
			this.failures = 0;
			if (clutchEngaged(this.loudAt, performance.now() / 1000)) this.onEvent({ text: message.text || "", final: end, end });
			else if (end) this.onUtteranceLost();
			return;
		}
		if (!PASSIVE.has(kind) && message.error) this.retry(new Error(String(message.error)));
	}

	// The connection broke or never opened: try again when there is something to hear.
	retry(err) {
		this.closeSocket();
		if (this.stopped) return;
		if (this.failures >= RETRY_S.length) return this.fail(err);
		this.retryAt = performance.now() / 1000 + RETRY_S[this.failures++];
		this.onStatus("connecting");
	}

	closeSocket() {
		const socket = this.socket;
		this.socket = null;
		this.ready = false;
		this.queue = [];
		if (!socket) return;
		this.onUtteranceLost();
		socket.close?.();
	}

	fail(err) {
		if (this.stopped) return;
		this.stop();
		this.onFailed(err);
	}
}
