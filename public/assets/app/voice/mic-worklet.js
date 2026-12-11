// Microphone samples -> 100 ms blocks of 16 kHz PCM16, with their peak level.
// Averages the input samples that fall in each output sample, which is enough
// of a low-pass filter for speech recognition.

const RATE = 16000;
const BLOCK = RATE / 10;

class MicBlocks extends AudioWorkletProcessor {
	constructor() {
		super();
		this.ratio = sampleRate / RATE;
		this.sum = 0;
		this.count = 0;
		this.phase = 0;
		this.start();
	}

	start() {
		this.block = new Int16Array(BLOCK);
		this.filled = 0;
		this.peak = 0;
	}

	process(inputs) {
		const input = inputs[0]?.[0];
		if (!input) return true;
		for (const x of input) {
			const level = Math.abs(x);
			if (level > this.peak) this.peak = level;
			this.sum += x;
			this.count++;
			this.phase++;
			if (this.phase < this.ratio) continue;
			this.phase -= this.ratio;
			const v = Math.max(-1, Math.min(1, this.sum / this.count));
			this.sum = this.count = 0;
			this.block[this.filled++] = v * 32767;
			if (this.filled < BLOCK) continue;
			this.port.postMessage({ pcm: this.block.buffer, peak: this.peak }, [this.block.buffer]);
			this.start();
		}
		return true;
	}
}

registerProcessor("mic-blocks", MicBlocks);
