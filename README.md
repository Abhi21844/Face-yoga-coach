# Face Yoga Coach

A calm, mobile-first face yoga coach that watches your face through the front camera, counts your reps, times your holds and talks you through each exercise. Pure HTML, CSS and JavaScript. No build step, no accounts, no backend.

## Privacy
Face tracking runs entirely in your browser with [MediaPipe Face Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker). Video frames are never uploaded or stored. The only network requests are the one-time downloads of the MediaPipe library (jsDelivr CDN) and the face model (Google storage). Your history (scores and streak) stays in your browser's `localStorage`.

## How to use
1. Open the site in **Safari on iPhone** and tap **Share → Add to Home Screen** to install it.
2. Tap **Start session**, allow the camera, and hold your phone at face height in good light.
3. When asked, relax your face for two seconds. This sets your personal "neutral" so everyone's face is measured against itself.
4. For each exercise, read the cue, then do the movement. The coach speaks and shows tips ("lift higher", "hold for 3 more seconds", "nice, 5 reps done").
5. Face movements are subtle, so tune each exercise with the **Sensitivity** slider. Watch the **Your movement** bar: the vertical line is the target. If your bar never reaches it, slide right (easier). If it triggers without effort, slide left. Your setting is remembered per exercise.
6. A session ends with a score (reps completed vs goal, averaged over exercises) and your daily streak. A day counts toward the streak when you complete at least one rep.

Use the 🔊 button to mute voice coaching and ◐ to switch between auto, light and dark.

| Exercise | What counts | Goal |
|---|---|---|
| Cheek lift | Smile plus cheek/eye squint (cheeks pushed up) | 5 reps, hold 3s |
| Eyebrow raise | Brow blendshapes plus brow-to-eyelid distance | 5 reps, hold 3s |
| Fish face | Narrow puckered mouth plus cheeks pulling in (jaw closed, no puffing) | 5 reps, hold 3s |
| Jaw release | Mouth opened wide for 2s, rep counted when you relax | 5 reps |
| Smile hold | Wide smile with lips closed | 3 reps, hold 5s |

Each exercise times out after 90 seconds and moves on; you can also **Skip** or **End** any time.

## Content studio (for recording reels)
A phone has one camera owner at a time, so this app can't watch you while your camera app records. Use it before you film:
- **Setup check** (back camera, 9:16 guide): prop the phone where you will film, step in front of it and follow the voice prompts (move left/right, closer/back, tilt the phone, level your head, face the lens, more light). When everything has held for 1.5 s it says "Ready". Then open your normal camera app and record at full quality.
- **Rehearsal** (front camera): say your lines and get live prompts for framing and eye contact, then a short report (framed well %, eyes on lens %, smile energy, biggest thing to fix).

Directions are from the person's point of view. The thresholds are in `FRAME_RULES` in `logic.js`.

## Tuning notes
MediaPipe gives 52 blendshape scores plus 478 landmarks. Each exercise combines the relevant ones into a 0 to 1 movement score (see `EXERCISES` in `logic.js`), compared with your calibrated neutral face. **Fish face** is the hardest to detect, because MediaPipe has no "cheeks sucked in" blendshape and it relies on the landmark geometry; expect to adjust its slider.

## Run locally
Camera access needs HTTPS or `localhost`:
```
python3 -m http.server 8000     # then open http://localhost:8000
npm test                         # unit tests for the scoring, rep counting, coaching and streak logic
```

## Files
- `index.html`, `style.css`, `app.js`: UI, camera, MediaPipe, coaching, storage
- `logic.js`: pure logic (features, exercise scoring, rep tracker, rate-limited coach, scores, streaks)
- `test/logic.test.mjs`: unit tests (Node's built-in runner)
- `manifest.webmanifest`, `icons/`: home-screen install

## Deploy to GitHub Pages
Repo **Settings → Pages → Build and deployment → Source: Deploy from a branch → Branch: `main`, folder `/ (root)` → Save**. The site appears at `https://<your-username>.github.io/<repo-name>/` within a minute or two.
