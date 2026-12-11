---
title: "Teleprompter Setup: Laptop, Phone Remote, Mirror, OBS"
description: "Set up a free browser teleprompter on a laptop, control it from your phone, mirror text for beam-splitter glass, and add a clean prompter source to OBS."
h1: "How to set up a teleprompter with a laptop and a phone"
lead: "A screen near the lens, a phone and a browser are enough. This guide walks through the setup with this prompter step by step, then covers mirror mode for glass rigs and a clean source for OBS or vMix."
slug: teleprompter-setup-laptop-phone
alt: installer-un-teleprompteur-ordinateur-telephone
updated: 2026-12-11
faq:
  - q: "Can I use my phone as a teleprompter remote?"
    a: "Yes. Open a room at /new, then scan the QR code on the empty prompter with your phone. The phone can play and pause, change the speed, step back or forward, edit the text and change the settings."
  - q: "How do I mirror teleprompter text for a beam-splitter glass?"
    a: "Add ?mirror=1 to the room URL on the screen that sits under the glass. The text then reads the right way in the reflection."
  - q: "Can I use this teleprompter as a browser source in OBS?"
    a: "Yes. Add a browser source with the room URL followed by ?hud=0, which hides the controls, and run the scroll from your phone or another screen in the same room."
  - q: "Is my script private?"
    a: "Rooms are public links: anyone with the URL can open the room and read the script. A room is erased one hour after the last change once nobody is connected, so keep your own copy."
---
I built this teleprompter for the Les Bunkers studios and released it free. It runs in the browser, with no account and nothing to install. The steps below take you from an empty tab to a first practice read.

## What you need

- A laptop, tablet or monitor that can sit under or behind the camera lens.
- A phone, if you want a remote. The keyboard works without one.
- Your script, in Google Docs or Word, or as a .txt, .docx or .rtf file.

## Step 1: Open a room

Go to [/new](/new). It creates a room with a random name and redirects you to it. That URL is your room. Every screen and phone that opens it shares the same script, settings, play state and scroll position, live.

## Step 2: Connect your phone

While the prompter has no script, it shows a QR code. Scan it with your phone's camera and the remote opens. If you already pasted a script, click Phone in the bar at the bottom of the prompter to see the code again.

The remote plays and pauses, changes the speed, steps back or forward, edits the text and opens the settings. Editing from the phone lets you fix a typo between takes without getting up.

## Step 3: Paste or load your script

Paste from Google Docs or Word, and bold, italic, headings and lists come through. You can also load a .txt, .docx or .rtf file. A sample script is there if you want to test the setup before your own text is ready. [How to write a teleprompter script](/guides/how-to-write-a-teleprompter-script) covers formatting that reads well on screen.

## Step 4: Put the screen as close to the lens as possible

Every centimeter between the lens and the text shows up as a look off camera. Where the screen goes depends on your camera:

- With a laptop webcam, the camera already sits above the screen. Read from the top part of the screen.
- With a separate camera, put the laptop or tablet right under the lens and tilt the screen toward you.
- With a beam-splitter glass, the screen lies under the glass in front of the lens. See mirror mode below.

Sit as far back as your framing allows. The farther you are from the lens, the less your eye movement shows. [How to read a teleprompter naturally](/guides/how-to-read-a-teleprompter-naturally) goes further into eye line and delivery.

## Step 5: Set the text for your distance

Sit where you will record and adjust from there.

- Font size: the + and - keys change it, from 12 to 200 px. Pick the smallest size you can read without squinting.
- Margins: widen the left and right margins, from 0 to 45% each, until the column is narrow enough that your eyes barely move side to side.
- Speed: Up and Down change it while the text scrolls, from 5 to 500 px/s.

The settings panel also has line height, paragraph spacing, alignment, font family, text contrast and the distance each arrow-key step moves. Every change applies to all the screens in the room.

The prompter lays text out against a 1920 px reference width, so a laptop and a large monitor in the same room show the same lines. If the text looks too small or too large on a high-density screen, add `?scale=` to the URL with a value from 0.5 to 3, for example `?scale=1.5`.

Speed and font size depend on each other. The [words-per-minute guide](/guides/teleprompter-words-per-minute) explains how to set both and has a calculator for script length.

## Step 6: Read

These shortcuts work on the prompter screen:

| Key | Action |
|---|---|
| Space | Play or pause |
| Up / Down | Change the scroll speed |
| Left / Right | Step back or forward |
| Esc | Back to the top |
| + / - | Change the font size |
| F | Full screen |
| Mouse wheel | Scroll by hand |

Do one full practice read with the screen in its final position before the first take. It shows you whether the font size, margins and speed work from your seat.

## Several screens in one room

Every device on the same room URL stays in sync. You can run the prompter on a laptop under the camera, keep a second screen on the same room for whoever runs the shoot, and drive both from one phone. Pausing, changing the speed or editing the text on any device updates all of them.

## Mirror mode for beam-splitter glass

A beam-splitter rig puts a sheet of angled glass in front of the lens. The camera shoots through the glass while you read a screen reflected in it, and the reflection reverses the text. On the screen under the glass, turn on "Mirror the text" in the settings, or add `?mirror=1` to the room URL, like this: `teleprompter.bunkers.studio/your-room?mirror=1`.

Only that screen flips. The phone remote and any other screen in the room keep normal text.

## A clean prompter in OBS or vMix

If OBS or vMix drives your prompter screen, for example through a projector or an external output, add the room as a browser source with `?hud=0` at the end of the URL. That hides the controls and leaves only the text. `?hud=1` keeps them on screen all the time. A 1920 × 1080 source matches the width the prompter lays its text out against.

Run the scroll from your phone or from a browser window on the same room. To combine parameters, join them with an ampersand: `?hud=0&mirror=1`.

## Rooms are public links

Anyone who has the room URL can open it, read the script and control the scroll. Share the link only with the people working on the recording, and keep confidential material out of scripts you load into a room.

A room is erased one hour after the last change once nobody is connected. Keep your master copy in your own document and paste it again next time. The prompter is open source at github.com/les-bunkers/teleprompter if you want to see how rooms work.

Open [/new](/new), scan the code with your phone and paste your script. A practice read with the screen in its final spot tells you what to adjust before you record.
