// Who may use voice follow. The Worker decides (it is the one that hands out
// speech tokens); this draws the explanation behind the greyed-out control and
// the access code field.

import { $ } from "./common.js";
import { t, translate } from "./strings.js";

const STUDIOS = "https://www.lesbunkers.com";

export async function voiceAccess() {
	try {
		return await (await fetch("/api/voice")).json();
	} catch {
		return { configured: false, allowed: false };
	}
}

export async function unlockVoice(code) {
	const res = await fetch("/api/voice/unlock", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code }) }).catch(() => null);
	return res?.status ?? 0;
}

/** /<room>#voice=<code> unlocks this browser; the code leaves the address bar at once. */
export function codeFromAddress() {
	const code = new URLSearchParams(location.hash.slice(1)).get("voice");
	if (code) history.replaceState(null, "", location.pathname + location.search);
	return code;
}

/** Adds the popover to the page. canUnlock: does this device have a use for a code? */
export function mountVoicePopover({ canUnlock, onUnlocked }) {
	const pop = document.createElement("div");
	pop.className = "pop";
	pop.id = "pop-voice";
	pop.popover = "auto";
	pop.innerHTML = `
		<h2 data-t="voiceTitle"></h2>
		<p data-t="voiceLocked"></p>
		<div class="voice-more">
			<a class="link" href="${STUDIOS}" target="_blank" rel="noopener" data-t="voiceStudios"></a>
			${canUnlock ? '<button type="button" class="link" id="voice-have-code" data-t="voiceHaveCode"></button>' : ""}
		</div>
		${canUnlock ? '<form class="voice-form" id="voice-form" hidden><input class="field" id="voice-code" type="password" autocomplete="off" data-t-label="voiceCode" data-t-hint="voiceCode" required><button class="b b-go" data-t="voiceUnlock"></button><p class="voice-error" id="voice-error" role="alert" hidden></p></form>' : ""}`;
	document.body.append(pop);
	translate(pop);
	if (!canUnlock) return;

	$("voice-have-code").addEventListener("click", () => {
		$("voice-form").hidden = false;
		$("voice-have-code").hidden = true;
		$("voice-code").focus();
	});
	$("voice-form").addEventListener("submit", async (e) => {
		e.preventDefault();
		const status = await unlockVoice($("voice-code").value);
		$("voice-error").hidden = status === 200;
		if (status === 200) {
			$("voice-code").value = "";
			pop.hidePopover();
			onUnlocked();
		} else $("voice-error").textContent = t(status === 429 ? "voiceSlow" : "voiceWrong");
	});
}

/** Open every popover just above (or below) the control it belongs to. */
export function placePopovers() {
	for (const pop of document.querySelectorAll("[popover]")) {
		// Also when what is inside grows while it is open
		new ResizeObserver(() => pop.matches(":popover-open") && place(pop)).observe(pop);
		pop.addEventListener("toggle", (e) => e.newState === "open" && place(pop));
	}
}

function place(pop) {
	const control = document.querySelector(`[popovertarget="${pop.id}"]`);
	if (!control) return;
	const at = control.getBoundingClientRect();
	// Clear of the whole bar, not only of the button, and never past its end
	const bar = control.closest(".hud");
	const around = (bar || control).getBoundingClientRect();
	const edge = document.querySelector(".remote") ? 20 : 16; // the page's own gutter
	let left = at.left + at.width / 2 - pop.offsetWidth / 2;
	if (bar) left = Math.min(left, around.right - pop.offsetWidth);
	left = Math.max(edge, Math.min(innerWidth - pop.offsetWidth - edge, left));
	const above = around.top - pop.offsetHeight - 12;
	pop.style.left = `${left}px`;
	pop.style.top = `${above >= 16 ? above : Math.max(16, Math.min(innerHeight - pop.offsetHeight - 16, around.bottom + 12))}px`;
}
