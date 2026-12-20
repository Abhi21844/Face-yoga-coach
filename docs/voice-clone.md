# Voice clone and video notes (for Claude sessions)

Owner: Abhishek ("Face Yoga with Abhishek", @lazy_balak). Goal: a free voiceover that sounds like Abhishek, for horizontal 4-5 minute face yoga videos in the style of the Valeriia Veksler channel (short, one problem area per video, "1-minute move" promise).

## Status
- Reference recording: NOT YET RECEIVED. Ask Abhishek to read the script below and put it in Google Drive (any name, mention it in chat).
- Cloning: not started. Only clone Abhishek's own voice, from his own recording.
- Placeholder voice used in the first mock-up: Piper `en_US-amy-medium` (free, from Hugging Face `rhasspy/piper-voices`).

## Recording script (about 50 seconds, read it naturally)
> Hi, I'm Abhishek, and today I want to show you a simple face yoga move you can do in just one minute.
> Do you ever wake up with a puffy face and wonder why? It is often just fluid and muscle tension, not fat.
> Step one. Make a small, closed mouth smile. Keep your shoulders relaxed, and your jaw soft.
> Step two. Place two fingers on your upper cheeks, and gently lift. Hold for five seconds, then fully relax.
> Repeat this five times. It should feel comfortable, never forced. If you feel any pain, stop.
> Try it every morning for two weeks, and tell me in the comments how it went. Thank you for watching, and I will see you in the next video!

Recording tips: quiet room, phone about a hand's length from the mouth, no music, no fan, speak at your normal video pace, one take is fine, save as .m4a or .wav.

## Cloning plan
1. Download the recording from Drive, convert to 24 kHz mono wav with ffmpeg.
2. Try an open-source cloning model on CPU (Chatterbox, F5-TTS or OpenVoice; models come from Hugging Face, which this environment allows). No GPU, so expect slow generation.
3. Generate each script line separately, listen, and re-generate weak lines.
4. If quality is poor, fall back to Abhishek recording the voiceover himself.

## Video build workflow (worked on 2026-12-20)
- Tools: ffmpeg (installed), Piper TTS (`pip install piper-tts`), Pillow for text overlays. YouTube blocks cloud servers, so her video content cannot be read from here; only titles and view counts could.
- One scene per voiceover line: blurred background fill, clip fitted on the right, title and caption box on the left, fade in/out, joined into 1920x1080.
- Raw clips live in Abhishek's Google Drive (video files such as `Man_speaking_about_face_yoga`, `move_B`, `DRAFT_smile_lines_preview`, `slide_1` to `slide_6`). They are short (5-30 s), mostly tall phone format.
- Known issues: "2027" text baked into the intro clip, no music, short clips get looped.
- Health wording: keep it soft ("may", "often"); no promises like "erases wrinkles" or "no surgery".
