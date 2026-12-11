// Every word of the app, in both languages. t("key", { n: 3 }) fills {n}.

const en = {
	brand: "Teleprompter",

	// Start page and editor
	deskNew: "Paste your script",
	deskEdit: "Edit your script",
	editorLabel: "Your script",
	editorEmpty: "Paste or type your script here.",
	editorHint: "Bold, italics, headings and lists come through. Put notes to yourself in [brackets]: the prompter dims them.",
	start: "Put it on the prompter",
	save: "Save",
	cancel: "Cancel",
	close: "Close",
	clear: "Clear",
	bold: "Bold",
	italic: "Italic",
	plain: "Remove formatting",
	openFile: "Open a file",
	trySample: "Try a sample",
	fileShort: "File",
	sampleShort: "Sample",
	bringBack: "Bring back my last script",
	wordsTime: "{n} words, about {time} to read",
	fileFailed: "I couldn't read that file. Try a .docx, .rtf or .txt.",
	changedElsewhere: "The script changed on another device.",
	loadIt: "Load it",

	// Phone and room
	phoneTitle: "Your phone is the remote",
	phoneScan: "Scan this code with the phone's camera.",
	phoneHere: "Use this phone as the remote",
	phoneOn: "Phone connected",
	phonesOn: "{n} phones connected",
	roomLink: "Room link",
	copyLink: "Copy the link",
	copied: "Link copied",
	roomNote: "Any screen that opens this link shows the same script, in step. Anyone who has it can change the script too.",
	waiting: "Waiting for a script",
	offline: "Reconnecting…",

	// Control bar
	bar: "Prompter controls",
	play: "Play",
	pause: "Pause",
	toTop: "Back to the top",
	slower: "Slower",
	faster: "Faster",
	speed: "Speed",
	wpm: "{n} wpm",
	modeSpeed: "Fixed speed",
	modeVoice: "Voice follow",
	smaller: "Smaller text",
	bigger: "Bigger text",
	script: "Script",
	phone: "Phone",
	settings: "Settings",
	fullscreen: "Full screen",
	help: "Keyboard shortcuts",
	timeLeft: "Time left",

	// Voice follow
	voiceTitle: "Voice follow",
	voiceLocked: "The prompter listens while you read and scrolls at your pace. Speech recognition is billed by the hour, so for now it only runs in the Les Bunkers studios.",
	voiceStudios: "See the studios",
	voiceHaveCode: "I have an access code",
	voiceCode: "Access code",
	voiceUnlock: "Unlock",
	voiceWrong: "That code doesn't work.",
	voiceSlow: "Too many tries. Wait a minute.",
	voiceUnlocked: "Voice follow is unlocked on this device.",
	voice_waiting: "Start reading",
	voice_connecting: "Connecting…",
	voice_listening: "Listening",
	voiceElsewhere: "Listening on another screen",
	voiceNoMic: "The browser has no access to the microphone. Allow it in the address bar, then try again.",
	voiceFailed: "Voice follow stopped: the speech service doesn't answer.",
	voiceExpired: "This device no longer has access to voice follow.",
	voiceAsk: "Turn it on from the prompter screen first.",

	// Settings
	groupText: "Text",
	groupLayout: "Margins",
	groupScroll: "Scrolling",
	groupScreen: "This device",
	font_size: "Size",
	font_family: "Font",
	text_align: "Alignment",
	alignLeft: "Left",
	alignCenter: "Center",
	alignJustify: "Justified",
	line_height: "Line height",
	paragraph_spacing: "Paragraph spacing",
	font_contrast: "Text contrast",
	margin_left: "Left margin",
	margin_right: "Right margin",
	scroll_speed: "Speed",
	scroll_step: "Back and forward step",
	voice_lead: "Words ahead of your voice",
	show_progress: "Progress and time left",
	reading_marker: "Reading marker",
	mirror: "Mirror the text (glass prompter)",
	language: "Language",
	defaults: "Back to the defaults",
	fontSystem: "System",
	fontSerif: "Serif",
	fontSans: "Sans serif",
	fontMono: "Monospace",

	// Shortcuts
	helpTitle: "Keyboard shortcuts",
	keyPlay: "Play or pause",
	keySpeed: "Faster or slower",
	keyStep: "Back or forward a few lines",
	keyTop: "Back to the top",
	keySize: "Bigger or smaller text",
	keyVoice: "Voice follow",
	keyFull: "Full screen",
	keySpace: "Space",
	keyEsc: "Esc",
	helpAlso: "The mouse wheel scrolls, and a click on the text plays or pauses.",

	// Remote
	remoteTitle: "Remote",
	back: "Back",
	forward: "Forward",
	top: "Top",
	noScreen: "No prompter is open in this room. Open the room link on the screen next to your camera.",
	noScript: "The prompter is empty.",
	addScript: "Add your script",
	saved: "Saved",
	screenOn: "Prompter connected",
	screensOn: "{n} prompters connected",
};

const fr = {
	brand: "Téléprompteur",

	deskNew: "Colle ton texte",
	deskEdit: "Modifie ton texte",
	editorLabel: "Ton texte",
	editorEmpty: "Colle ou écris ton texte ici.",
	editorHint: "Le gras, l'italique, les titres et les listes suivent. Mets tes notes personnelles entre [crochets]: le prompteur les affiche en plus pâle.",
	start: "Mettre au prompteur",
	save: "Enregistrer",
	cancel: "Annuler",
	close: "Fermer",
	clear: "Effacer",
	bold: "Gras",
	italic: "Italique",
	plain: "Enlever la mise en forme",
	openFile: "Ouvrir un fichier",
	trySample: "Essayer un exemple",
	fileShort: "Fichier",
	sampleShort: "Exemple",
	bringBack: "Reprendre mon dernier texte",
	wordsTime: "{n} mots, environ {time} de lecture",
	fileFailed: "Je n'arrive pas à lire ce fichier. Essaie un .docx, .rtf ou .txt.",
	changedElsewhere: "Le texte a changé sur un autre appareil.",
	loadIt: "Le charger",

	phoneTitle: "Ton téléphone sert de télécommande",
	phoneScan: "Scanne ce code avec l'appareil photo du téléphone.",
	phoneHere: "M'en servir comme télécommande",
	phoneOn: "Téléphone connecté",
	phonesOn: "{n} téléphones connectés",
	roomLink: "Lien de la salle",
	copyLink: "Copier le lien",
	copied: "Lien copié",
	roomNote: "Tous les écrans qui ouvrent ce lien affichent le même texte, au même endroit. Toute personne qui l'a peut aussi modifier le texte.",
	waiting: "En attente d'un texte",
	offline: "Reconnexion…",

	bar: "Contrôles du prompteur",
	play: "Lecture",
	pause: "Pause",
	toTop: "Revenir au début",
	slower: "Plus lent",
	faster: "Plus vite",
	speed: "Vitesse",
	wpm: "{n} mots/min",
	modeSpeed: "Vitesse fixe",
	modeVoice: "Suivi vocal",
	smaller: "Texte plus petit",
	bigger: "Texte plus gros",
	script: "Texte",
	phone: "Téléphone",
	settings: "Réglages",
	fullscreen: "Plein écran",
	help: "Raccourcis clavier",
	timeLeft: "Temps restant",

	voiceTitle: "Suivi vocal",
	voiceLocked: "Le prompteur t'écoute lire et défile à ton rythme. La reconnaissance vocale se paie à\u00a0l'heure, alors pour l'instant elle tourne seulement dans les studios Les Bunkers.",
	voiceStudios: "Voir les studios",
	voiceHaveCode: "J'ai un code d'accès",
	voiceCode: "Code d'accès",
	voiceUnlock: "Déverrouiller",
	voiceWrong: "Ce code ne fonctionne pas.",
	voiceSlow: "Trop d'essais. Attends une minute.",
	voiceUnlocked: "Le suivi vocal est déverrouillé sur cet appareil.",
	voice_waiting: "Commence à lire",
	voice_connecting: "Connexion…",
	voice_listening: "À l'écoute",
	voiceElsewhere: "À l'écoute sur un autre écran",
	voiceNoMic: "Le navigateur n'a pas accès au micro. Autorise-le dans la barre d'adresse, puis réessaie.",
	voiceFailed: "Le suivi vocal s'est arrêté: le service vocal ne répond pas.",
	voiceExpired: "Cet appareil n'a plus accès au suivi vocal.",
	voiceAsk: "Active-le d'abord sur l'écran du prompteur.",

	groupText: "Texte",
	groupLayout: "Marges",
	groupScroll: "Défilement",
	groupScreen: "Cet appareil",
	font_size: "Taille",
	font_family: "Police",
	text_align: "Alignement",
	alignLeft: "À gauche",
	alignCenter: "Centré",
	alignJustify: "Justifié",
	line_height: "Interligne",
	paragraph_spacing: "Espace entre les paragraphes",
	font_contrast: "Contraste du texte",
	margin_left: "Marge de gauche",
	margin_right: "Marge de droite",
	scroll_speed: "Vitesse",
	scroll_step: "Pas pour reculer et avancer",
	voice_lead: "Mots d'avance sur ta voix",
	show_progress: "Progression et temps restant",
	reading_marker: "Repère de lecture",
	mirror: "Inverser le texte (prompteur à vitre)",
	language: "Langue",
	defaults: "Remettre les réglages de départ",
	fontSystem: "Système",
	fontSerif: "Avec empattements",
	fontSans: "Sans empattements",
	fontMono: "Chasse fixe",

	helpTitle: "Raccourcis clavier",
	keyPlay: "Lecture ou pause",
	keySpeed: "Plus vite ou plus lent",
	keyStep: "Reculer ou avancer un peu",
	keyTop: "Revenir au début",
	keySize: "Texte plus gros ou plus petit",
	keyVoice: "Suivi vocal",
	keyFull: "Plein écran",
	keySpace: "Espace",
	keyEsc: "Échap",
	helpAlso: "La molette fait défiler, et un clic sur le texte lance ou arrête la lecture.",

	remoteTitle: "Télécommande",
	back: "Reculer",
	forward: "Avancer",
	top: "Début",
	noScreen: "Aucun prompteur n'est ouvert dans cette salle. Ouvre le lien de la salle sur l'écran près de ta caméra.",
	noScript: "Le prompteur est vide.",
	addScript: "Ajouter ton texte",
	saved: "Enregistré",
	screenOn: "Prompteur connecté",
	screensOn: "{n} prompteurs connectés",
};

const STRINGS = { en, fr };
const KEY = "teleprompter_language";

export let lang = pick();

function pick() {
	const asked = new URLSearchParams(location.search).get("lang");
	if (asked in STRINGS) return asked;
	try {
		const saved = localStorage.getItem(KEY);
		if (saved in STRINGS) return saved;
	} catch {
		// private window
	}
	return (navigator.language || "").toLowerCase().startsWith("fr") ? "fr" : "en";
}

export const t = (key, values = {}) => (STRINGS[lang][key] ?? en[key] ?? key).replace(/\{(\w+)\}/g, (_, name) => values[name]);

/** Fill a part of the page: data-t = text, data-t-label = name and tooltip, data-t-empty and data-t-hint = placeholders. */
export function translate(root = document) {
	for (const el of root.querySelectorAll("[data-t]")) el.textContent = t(el.dataset.t);
	for (const el of root.querySelectorAll("[data-t-label]")) {
		const label = t(el.dataset.tLabel);
		el.setAttribute("aria-label", label);
		if (el.dataset.key !== undefined || el.matches("button, a")) el.title = el.dataset.key ? `${label} (${t(el.dataset.key) === el.dataset.key ? el.dataset.key : t(el.dataset.key)})` : label;
	}
	for (const el of root.querySelectorAll("[data-t-empty]")) el.dataset.empty = t(el.dataset.tEmpty);
	for (const el of root.querySelectorAll("[data-t-hint]")) el.placeholder = t(el.dataset.tHint);
	document.documentElement.lang = lang === "fr" ? "fr-CA" : "en";
}

export function setLang(next) {
	if (!(next in STRINGS)) return;
	lang = next;
	try {
		localStorage.setItem(KEY, next);
	} catch {
		// private window: the choice lasts as long as the page
	}
	// A ?lang= in the address would win again on reload
	const url = new URL(location.href);
	if (url.searchParams.has("lang")) {
		url.searchParams.set("lang", next);
		history.replaceState(null, "", url);
	}
}
