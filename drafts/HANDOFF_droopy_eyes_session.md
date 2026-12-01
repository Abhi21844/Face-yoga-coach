# HANDOFF: droopy-eyes reel session (1 Dec 2026)
Read this together with the main `HANDOFF.md` and `STYLE_RULES.md` in the Drive folder "Lazy Balak Carousel Studio". Where this file and the main handoff disagree, this file is newer.

Owner: Abhishek Rai (@lazy_balak). Not a developer. Claude acts as strategist, editor and designer.

## 1. Result of this session
- FINAL reel made: `drafts/droopy_eyes_FINAL_original_colour.mp4` (720x1280 HEVC 10-bit HLG, 14.6 s, 30 fps, original HDR colours, voice + soft music) and `drafts/droopy_eyes_slowmo_CLEAN_no_text_original_colour.mp4` (slowed clip only, for CapCut). Posting pack: `drafts/droopy_eyes_POSTING_PACK.txt` (caption, hashtags, pinned comment, cover, AI-label reminder).
- Abhishek uploads it HIMSELF as a trial reel and may edit in CapCut. Nothing was posted or scheduled by Claude.
- Branch: `claude/handoff-documentation-review-0lr9fe` (drafts + `studio_tools/`).
- Metricool check (1 Dec): the "Sad mouth corners" carousel (brand 7691000) shows PUBLISHED: https://www.instagram.com/p/DgZc0aUjf42/ . It was scheduled for 1:00 pm IST (he said "12 o'clock"). No other scheduled posts 30 Nov to 3 Dec.

## 1b. COLOUR LESSON (most important technical fact)
His iPhone .mov is HDR: HEVC 10-bit, HLG, BT.2020, Dolby Vision profile 8 (compatible with HLG). Decoding it to plain 8-bit SDR (jpg frames, h264 untagged) SHIFTS and WASHES OUT the colours; that was the "too bright / faded / colours changed" he complained about in earlier versions. The corrected final keeps the video in its ORIGINAL HDR colour: slowed clip made with ffmpeg (10-bit, tags kept), graphics drawn as transparent PNG layers converted sRGB -> HLG signal (LUT in `studio_tools/build16.py`), composited with ffmpeg `overlay`, encoded with libx265 10-bit, tags bt2020 / arib-std-b67 / bt2020nc. Verified: video pixel values match the original (mean difference about 1/1023). NEVER convert his clips to SDR/h264 or grade them. Use `droopy_eyes_FINAL_original_colour.mp4`, NOT `droopy_eyes_FINAL.mp4` (deleted, colour-shifted).
His CapCut edit already has his look; he wants the raw look kept exactly.

## 2. What the final reel contains (timeline)
0-2.3 s: his original clip + title "DROOPY EYELIDS?" + his before/after image at the bottom (ONLY here).
2.3-3.5 s: full-screen B-roll 1 (upper eyelid anatomy, label "THE UPPER EYELID").
3.5-6 s: move 1 (brow lift), small yellow "1. BROW LIFT", word-by-word captions, safety line, dashed up-arrows.
6-12 s: move 2 (outer eye corner lift), "2. EYELID LIFT", dashed circle + arrow on the eye; B-roll 2 at 7.2-8.4 s (eye muscle, "MUSCLE AROUND THE EYE").
12-14.6 s: end card "COMMENT EYES" + one disclaimer line; closing voice line.
Voice: free offline Piper voice en_US-ryan-medium at NORMAL speed (lines: "Droopy eyelids? Try this." / "Move one. Press both hands on your brows, and lift gently." / "Move two. Hold the brow still, and softly lift the outer eye corner." / "Comment eyes, and I'll send you the routine."). Music: `calm_track.mp3` from HANDOFF_KIT at low volume.

## 3. WHAT ABHISHEK WANTS (learned the hard way, read before any edit)
1. KEEP HIS ORIGINAL VIDEO. No background replacement (he rejected it twice: "it flopped"), no background blur, no colour grade, no skin-tone change, no relighting, no crop/zoom. "Just keep the original video."
2. NOT CLUTTERED. One thing on screen at a time. He called the busy version "garbage". Follow the references' best practice: one short caption at a time, simple overlays.
3. TEXT OFF HIS FACE. Captions below the chin; word-by-word, white + yellow key word, Anton font with outline.
4. REAL B-ROLL. He asked repeatedly. Use full-screen anatomy cutaways of 1-1.5 s with ONE short label, placed while the voice talks. Tiny insets did not count as B-roll. Do not drop a thing he asked for just because a reviewer suggests it. Check his messages and the handoff first.
5. BEFORE/AFTER at the BOTTOM at the START only (his image, labelled "AI illustration, not my result").
6. SLOW THE VIDEO, NOT THE VOICE. Moves play at about 65% speed (smooth interpolated frames) so viewers can follow and repeat. Voice speed is approved as is.
7. Drafts first: make a ROUGH, low-res version (watermarked "ROUGH DRAFT - NOT FINAL"), get approval, then the final. Do not spend extra effort before approval.
8. He wants Dr Ales / Valeriia Veksler style (clean captions, dashed white arrows and circle, anatomy cutaways, tick/X). Studying references from SCREENSHOTS or SCREEN RECORDINGS works.
9. Reply format (repo CLAUDE.md): end with 1) What I need from you, 2) Is it finished?, 3) What I did. Plain, short, non-technical. (The main handoff's "Status / What I need / Final goal" is the older form.)

## 4. Things that did not work (do not repeat)
- Instagram reel links `DgYQYv0N6d-`, `DgF1NFTspBK`, `Df5EWBQh2ew`: embed pages say "Unavailable". Downloading Instagram video from the CDN and spoofing a browser were denied by the safety check. Do not work around it; ask for screenshots / screen recordings under 10 MB.
- Drive connector cannot download files over 10 MB (the two screen recordings in "Insta Claude Reference" are 55 and 77 MB).
- AI-generated living-room background, plain pastel backdrop, depth-of-field blur and relighting: all rejected or unwanted.
- Persistent bottom panel + safety pill + chip + captions together = too cluttered.
- A before/after made with a different person's face is an AI illustration; keep the label. A real, consented before/after would be better.
- `git rm`/`rm -rf` on globs can be blocked by the safety check; delete named files.

## 5. Tools and environment (this session's container; /tmp is wiped between sessions)
- Environment "Face-yoga-coach" allowed hosts added this session: `d8j0ntlcm91z4.cloudfront.net` (Higgsfield image host), `scontent-ord5-1/2.cdninstagram.com`. Pixabay key works (`PIXABAY_API_KEY`).
- Installed per session (not persistent): faster-whisper, edge-tts (blocked), piper-tts + voice `en_US-ryan-medium` (works, free), mediapipe, fonttools, libegl1 (needed by mediapipe), Anton and Montserrat from npm `@fontsource` (convert .woff to .ttf with fontTools for PIL).
- HyperFrames was NOT used; the edit is built in Python (PIL frames + ffmpeg). Scripts saved in `studio_tools/`: `build16.py` (HDR-safe overlay layers; use this), `build15_final.py` (older SDR layout, do not use for output), `lm.py` (face landmarks; the `lm_orig.json` file is for his droopy clip), `prod.py` (relight/background experiment, rejected). The slowed clip comes from `ffmpeg -vf "setpts=1.5*PTS,minterpolate=fps=30:mi_mode=mci:mc_mode=aobmc:me_mode=bidir:vsbmc=1"`.
- Credits: Higgsfield 0 (the before/after used the last 1.5). vidIQ about 3, refills to 150 on 29 Dec 2026. Do not spend credits without asking.
- Assets in Drive HANDOFF_KIT: anat_lid.jpg, anat_eye.jpg, anat_under.jpg, hook_woman.jpg, bg_studio.jpg (do NOT use as background), calm_track.mp3. His droopy before/after image arrived in chat (not in Drive; re-ask if needed).

## 6. Open questions for Abhishek
- How many seconds does he REALLY hold each move? Needed for an honest "hold X seconds" cue. Never guess.
- Keep, change or drop: music, closing voice line, AI before/after picture, dashed arrows/circle.
- Wrong habit to cross out with a red X (Valeriia style "STOP doing this")? Only if true and safe.
- Rewrite the daily scheduled task "Daily Lazy Balak carousel draft" (trigger `trig_01UigEDyiB367D6XPyFrQXNN`) to the new Dr Ales style? (still asked, not answered)

## 7. Next steps
1. Wait for his upload and feedback on the trial reel; if he wants CapCut-friendly files, export: video without text, separate voice and music tracks.
2. About 3 Dec 1 pm IST (48 h after the carousel): pull Metricool numbers for the "Sad mouth corners" carousel.
3. Smile-lines carousel: build the full 6 slides after he approves the 2 draft slides.
4. Re-check the droopy-eyes reel's first-3-second skip rate at 48 h (skip rate decides reach; best topics are smile lines, nose, puffy/sagging, eyes).
5. Next raw video: transcribe -> rough storyboard -> rough draft -> approval -> final, always keeping his original footage.
