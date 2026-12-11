// teleprompter.bunkers.studio: landing demo (laptop prompter + phone remote),
// the reading-time calculator in the guides, and the guide's "on this page" marker.
(() => {
	"use strict";
	const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");

	function initStage(stage) {
		const script = stage.querySelector("[data-script]");
		const track = stage.querySelector("[data-track]");
		const count = stage.querySelector("[data-count]");
		const speedOut = stage.querySelector("[data-speed]");
		const wpmOut = stage.querySelector("[data-wpm]");
		const toggle = stage.querySelector('[data-act="toggle"]');
		if (!script || !track) return;

		const total = track.children.length;
		// A second copy of the lines lets the scroll loop without a visible jump.
		[...track.children].forEach((el) => {
			const copy = el.cloneNode(true);
			copy.setAttribute("aria-hidden", "true");
			track.appendChild(copy);
		});
		const lines = [...track.children];

		let pos = 0;
		let pos0 = 0;
		let cycle = 1;
		let row = 40;
		let speed = 1;
		let wanted = false;
		let running = false;
		let visible = true;
		let now = 0;
		let anchor = -1; // line kept on the reading line across relayouts; -1 = opening line
		let last = 0;
		let raf = 0;
		let shown = -1;

		const readY = () => script.clientHeight * 0.42;
		const lineTop = (i) => lines[i].offsetTop - lines[0].offsetTop;
		const posFor = (i) => lineTop(i) + row * 0.3 - readY();

		function measure() {
			cycle = lineTop(total) || 1;
			row = parseFloat(getComputedStyle(lines[0]).lineHeight) || 40;
			// Open on the first line that can sit on the reading line with text above it.
			let start = 0;
			while (start < total - 1 && posFor(start) < 0) start++;
			pos0 = posFor(start);
		}

		function render() {
			track.style.transform = `translate3d(0, ${-pos}px, 0)`;
			const y = readY() + pos;
			let idx = 0;
			for (let i = 0; i < lines.length; i++) {
				if (lineTop(i) <= y) idx = i;
				else break;
			}
			if (idx !== now || !lines[idx].classList.contains("is-now")) {
				lines.forEach((el, i) => el.classList.toggle("is-now", i === idx));
				now = idx;
			}
			// Time left, as on the real prompter
			const left = Math.max(0, Math.ceil((pos0 + cycle - pos) / (row * 0.42 * speed)));
			if (count && left !== shown) {
				shown = left;
				count.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
			}
		}

		function frame(t) {
			const dt = Math.min(0.05, (t - last) / 1000);
			last = t;
			pos += row * 0.42 * speed * dt;
			if (pos >= pos0 + cycle) pos -= cycle;
			render();
			anchor = now % total;
			raf = requestAnimationFrame(frame);
		}

		function sync() {
			const run = wanted && visible && !document.hidden;
			if (run === running) return;
			running = run;
			if (run) {
				last = performance.now();
				raf = requestAnimationFrame(frame);
			} else {
				cancelAnimationFrame(raf);
			}
		}

		function setWanted(v) {
			wanted = v;
			stage.classList.toggle("is-playing", v);
			if (toggle) toggle.setAttribute("aria-label", v ? toggle.dataset.labelPause : toggle.dataset.labelPlay);
			sync();
		}

		function pulse() {
			stage.classList.remove("is-pulse");
			void stage.offsetWidth;
			stage.classList.add("is-pulse");
		}

		stage.addEventListener("click", (e) => {
			const btn = e.target.closest("[data-act]");
			if (!btn) return;
			const act = btn.dataset.act;
			if (act === "toggle") setWanted(!wanted);
			if (act === "faster") speed = Math.min(2, Math.round((speed + 0.1) * 10) / 10);
			if (act === "slower") speed = Math.max(0.5, Math.round((speed - 0.1) * 10) / 10);
			if (act === "back") {
				const target = now % total > 0 ? (now % total) - 1 : total - 1;
				pos = posFor(target);
				if (pos < pos0) pos += cycle;
				anchor = target;
				render();
			}
			// The app's numbers: speed 65 reads at about 130 words a minute
			if (speedOut) speedOut.textContent = String(Math.round((65 * speed) / 5) * 5);
			if (wpmOut) wpmOut.textContent = wpmOut.dataset.wpm.replace("{n}", Math.round((130 * speed) / 5) * 5);
			pulse();
		});

		function relayout() {
			measure();
			if (anchor < 0) pos = pos0;
			else {
				pos = posFor(anchor);
				if (pos < pos0) pos += cycle;
			}
			render();
		}

		measure();
		pos = pos0;
		render();
		if (toggle) toggle.setAttribute("aria-label", toggle.dataset.labelPlay);

		if (document.fonts && document.fonts.ready) document.fonts.ready.then(relayout);
		if ("ResizeObserver" in window) {
			let w = script.clientWidth;
			new ResizeObserver(() => {
				if (script.clientWidth === w) return;
				w = script.clientWidth;
				relayout();
			}).observe(script);
		}
		if ("IntersectionObserver" in window) {
			new IntersectionObserver((entries) => {
				visible = entries[0].isIntersecting;
				sync();
			}).observe(stage);
		}
		document.addEventListener("visibilitychange", sync);

		// Starts on its own after a beat, unless the visitor asked for less motion.
		if (!reduce.matches) setTimeout(() => setWanted(true), 1400);
	}

	function initCalc(calc) {
		const text = calc.querySelector("textarea");
		const range = calc.querySelector('input[type="range"]');
		const words = calc.querySelector("[data-words]");
		const wpm = calc.querySelector("[data-wpm]");
		const duration = calc.querySelector("[data-duration]");
		const lang = document.documentElement.lang || "en";
		const update = () => {
			const n = (text.value.match(/\S+/g) || []).length;
			const rate = Number(range.value) || 145;
			const secs = Math.round((n / rate) * 60);
			words.textContent = n.toLocaleString(lang);
			wpm.textContent = String(rate);
			duration.textContent = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`;
		};
		text.addEventListener("input", update);
		range.addEventListener("input", update);
		update();
	}

	function initToc(toc) {
		const links = [...toc.querySelectorAll('a[href^="#"]')];
		const heads = links.map((a) => document.getElementById(decodeURIComponent(a.hash.slice(1)))).filter(Boolean);
		if (!heads.length || !("IntersectionObserver" in window)) return;
		const mark = (id) => links.forEach((a) => a.classList.toggle("is-here", a.hash.slice(1) === id));
		const io = new IntersectionObserver(
			(entries) => {
				const hit = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
				if (hit) mark(hit.target.id);
			},
			{ rootMargin: "-80px 0px -65% 0px" },
		);
		heads.forEach((h) => io.observe(h));
	}

	document.querySelectorAll("[data-stage]").forEach(initStage);
	document.querySelectorAll("[data-calc]").forEach(initCalc);
	document.querySelectorAll(".toc").forEach(initToc);
})();
