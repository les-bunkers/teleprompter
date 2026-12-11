// Scripts as HTML: what is kept when somebody pastes or opens a file.
//
// Canonical content, shared with sanitizeHtml() in src/worker.js:
//   blocks p, h1-h6, blockquote, ul, ol, li; inline b, strong, i, em, u, br.
// <div> becomes <p>, anything else is unwrapped, every attribute is dropped.

const BLOCKS = ["p", "h1", "h2", "h3", "h4", "h5", "h6", "blockquote", "ul", "ol", "li"];
const ALLOWED = new Set([...BLOCKS, "b", "strong", "i", "em", "u", "br"]);
const DROPPED = "script, style, template, iframe, object, meta, title, link, noscript";

/** Raw HTML (pasted, loaded, or from the room) -> canonical HTML. Nothing in it runs. */
export function cleanHtml(html) {
	const body = new DOMParser().parseFromString(html || "", "text/html").body;
	body.querySelectorAll(DROPPED).forEach((el) => el.remove());
	cleanNode(body);
	for (const el of [...body.querySelectorAll(BLOCKS.join(","))]) {
		if (!el.textContent.trim() && !el.querySelector("br")) el.remove();
	}
	return body.innerHTML.replace(/>\r?\n\s*</g, "><").trim();
}

function cleanNode(node) {
	for (const child of [...node.childNodes]) {
		if (child.nodeType === Node.COMMENT_NODE) child.remove();
		if (child.nodeType !== Node.ELEMENT_NODE) continue;
		const tag = child.tagName.toLowerCase();
		const { fontWeight, fontStyle } = child.style;
		cleanNode(child);
		if (tag === "div") child.replaceWith(rebuilt("p", child));
		// Google Docs wraps a whole paste in <b style="font-weight:normal"> and
		// writes real bold and italic as styled spans.
		else if ((tag === "b" || tag === "strong") && /^(normal|400)$/.test(fontWeight)) child.replaceWith(...child.childNodes);
		else if (ALLOWED.has(tag)) for (const attr of [...child.attributes]) child.removeAttribute(attr.name);
		else {
			let kept = [...child.childNodes];
			if (/italic|oblique/.test(fontStyle)) kept = [rebuilt("i", { childNodes: kept })];
			if (/^(bold|bolder|[6-9]00)$/.test(fontWeight)) kept = [rebuilt("b", { childNodes: kept })];
			child.replaceWith(...kept);
		}
	}
}

function rebuilt(tag, source) {
	const el = document.createElement(tag);
	el.append(...source.childNodes);
	return el;
}

/** Plain text -> canonical HTML: blank lines make paragraphs, single newlines <br>. */
export function textToHtml(text) {
	const escape = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
	return text
		.replace(/\r\n?/g, "\n")
		.split(/\n{2,}/)
		.map((p) => p.trim())
		.filter(Boolean)
		.map((p) => `<p>${escape(p).replace(/\n/g, "<br>")}</p>`)
		.join("");
}

// Good enough for what TextEdit, Word and WordPad write: text and paragraphs.
function rtfToText(rtf) {
	return rtf
		.replace(/\{\\\*?\\?(?:fonttbl|colortbl|stylesheet|info|generator|expandedcolortbl)[^{}]*(?:\{[^{}]*\}[^{}]*)*\}/g, "")
		.replace(/\\\r?\n/g, "\n")
		.replace(/\\pard\b ?/g, "")
		.replace(/\\(?:par|line)\b ?/g, "\n")
		.replace(/\\tab\b ?/g, " ")
		.replace(/\\'([0-9a-f]{2})/gi, (_, hex) => new TextDecoder("windows-1252").decode(new Uint8Array([parseInt(hex, 16)])))
		.replace(/\\u(-?\d+) ?\??/g, (_, code) => String.fromCharCode((Number(code) + 65536) % 65536))
		.replace(/\\[a-z]+-?\d* ?/gi, "")
		.replace(/[{}]/g, "")
		.replace(/\n{3,}/g, "\n\n")
		.trim();
}

function loadMammoth() {
	if (window.mammoth) return Promise.resolve();
	return new Promise((resolve, reject) => {
		const el = document.createElement("script");
		el.src = "/assets/app/vendor/mammoth.js";
		el.onload = resolve;
		el.onerror = () => reject(new Error("mammoth"));
		document.head.append(el);
	});
}

export const FILE_TYPES = ".txt,.md,.docx,.rtf";

/** A dropped or chosen file -> canonical HTML. Throws when it cannot be read. */
export async function readScriptFile(file) {
	const type = file.name.split(".").pop().toLowerCase();
	if (type === "docx") {
		await loadMammoth();
		const { value } = await window.mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() });
		return cleanHtml(value);
	}
	if (type === "rtf") return textToHtml(rtfToText(await file.text()));
	if (type === "txt" || type === "md" || file.type.startsWith("text/")) return textToHtml(await file.text());
	throw new Error("type");
}

export async function sampleScript(base, lang) {
	const res = await fetch(`${base}/sample?lang=${lang}`);
	return textToHtml(await res.text());
}

/** Words that will be read out loud: [stage directions] do not count. */
export function countWords(el) {
	// Not innerText: it is empty while the element is hidden
	const copy = document.createElement("template");
	copy.innerHTML = el.innerHTML.replace(/<(br|\/(p|div|li|blockquote|h[1-6]))\b/gi, " $&");
	return copy.content.textContent.replace(/\[[^\]]{0,120}\]/g, " ").split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
}

/** A contenteditable that only ever holds canonical content. */
export function setupEditor(el) {
	try {
		document.execCommand("defaultParagraphSeparator", false, "p");
		document.execCommand("styleWithCSS", false, false);
	} catch {
		// older engines: cleanHtml() on save covers it
	}
	el.addEventListener("paste", (e) => {
		e.preventDefault();
		const html = e.clipboardData.getData("text/html");
		const clean = html ? cleanHtml(html) : textToHtml(e.clipboardData.getData("text/plain"));
		document.execCommand("insertHTML", false, clean);
	});
	el.addEventListener("dragover", (e) => e.preventDefault());
}

// ---- the last script used in this browser, to bring back after a room forgot it ----

const LAST_KEY = "teleprompter_text"; // the name earlier versions used

export function rememberScript(html) {
	try {
		if (html) localStorage.setItem(LAST_KEY, html);
	} catch {
		// private window: nothing to bring back, nothing else breaks
	}
}

export function lastScript() {
	try {
		return cleanHtml(localStorage.getItem(LAST_KEY) || "");
	} catch {
		return "";
	}
}
