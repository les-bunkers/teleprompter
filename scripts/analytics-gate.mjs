// The analytics gate, inline at the end of <body> on every page: the landing and guides
// (scripts/templates.mjs), the prompter and the remote (public/_app/*.html carry a copy with
// app=1; tests/analytics.test.mjs checks they match).
//
// Nothing loads with the page. The first scroll, click, touch, key or mouse move asks the Worker
// for /api/ph.js (src/analytics.js), when the browser is idle. Until then, window.pd(event, props)
// queues events; the loader sends them once PostHog is up. Without the POSTHOG_TOKEN secret
// (development, a copy deployed elsewhere), /api/ph.js is empty and nothing is sent.

export const gate = (app = false) =>
	`<script>(()=>{if(window.pd)return;const q=[],o={capture:true,passive:true},on=['pointerdown','pointermove','keydown','touchstart','scroll','wheel'],load=()=>{const s=document.createElement('script');s.src='/api/ph.js';s.async=true;document.head.append(s)},go=()=>{on.forEach((e)=>removeEventListener(e,go,o));'requestIdleCallback'in window?requestIdleCallback(load,{timeout:3000}):setTimeout(load,200)};window.pd=(e,p)=>{q.push([e,p])};window.pd.q=q;${app ? "window.pd.app=1;" : ""}on.forEach((e)=>addEventListener(e,go,o))})();</script>`;
