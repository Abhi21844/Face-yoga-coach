# Fit Studio

A personal workout app: it builds each session around your goal, level, schedule and the equipment you actually own, shows a looping 3D demo of every exercise, runs the rest timers, and tracks your progress. Pure HTML, CSS and JavaScript. No build step, no accounts, no backend.

Live path (GitHub Pages): `/fit-studio/`. Install on iPhone with **Share → Add to Home Screen**.

## What it does
| Screen | What happens |
|---|---|
| Setup | Goal (build muscle, get stronger, lose fat, move & stretch, stay fit), level, equipment, days per week, minutes per workout, body weight |
| Today | A generated session (warm-up, workout, optional finisher, cool-down) with sets, reps and rests. Shuffle for a different one. Splits follow your days: full body, upper/lower, push/pull/legs |
| Train a muscle | On Today, pick Chest, Back, Shoulders, Arms, Legs, Glutes or Core. You get a whole workout for that muscle, mixing different kinds of movement (for chest: flat, incline and decline presses, flys, push-ups, dips) using only your equipment. Few exercises for your gear? It adds helper moves and says so |
| Muscle map | Front and back body drawing on Today, in each exercise, and in the player. Main muscles glow bright, helpers dimmer. Chest exercises light the upper, mid or lower chest. The data only says "Chest", so that part is read from the exercise name (incline, decline) and is a guide, not exact science. The drawing is our own, not MoveKit's |
| Library | All 697 exercises, searchable, filterable by muscle group, with an "only my equipment" switch |
| Player | Big reps/timer, Set done, automatic rest ring (+15 s, skip), next-up preview, weight stepper, optional voice coach, screen stays awake |
| Progress | Week streak, totals, estimated calories, workouts-per-week chart, history |

Progression: after you complete every set of a weighted exercise, next time it suggests a small weight increase. Stay at the same weight until all reps feel good.

## Install as an app (PWA)
Open the site on a phone and use "Install app" (Android/Chrome shows a button in the app) or Share, then "Add to Home Screen" (iPhone/Safari). It opens full screen with its own icon. `sw.js` saves the app files so workouts, library and history work offline; it tries the network first, so updates appear as soon as you are online. Exercise clips and the camera tracker download need internet and are not saved. Bump `VERSION` in `sw.js` only if you need to force-clear old saved files.

## Camera rep counting (beta)
In the player, exercises marked 📷 can be counted by the phone's front camera. MediaPipe Pose runs in the browser (about 15 frames a second), joint angles are measured in 3D, and a rep is counted when the joint swings a clear amount and comes back. This adapts to body size and camera angle. Form hints ("go a little further", "slow down") appear under the counter, the set completes itself when you reach the target, and Easier / Normal / Strict changes how big a swing counts. Frames are never uploaded or saved.

* 159 of the 568 rep-based exercises are mapped to a counter (squat, lunge and split squat, hip hinge, glute bridge, sit-up, push-up, curl, row, pull-up, overhead press, lateral raise). Everything else keeps the manual **Set done** button. The mapping is in `tracker.js` (`RULES`), thresholds in `TRACKERS`.
* **What was verified:** the counting logic has unit tests with simulated bodies (clean reps, half reps, jitter, occlusion, any start angle, both legs). The real model plus the counter were also run on stock footage (barbell squat from behind: 5 of 5; side-view split squat: 2 of 2; barbell lunge from behind: 6 of about 6; a fast push-up set: about right), and the full app was run in a browser with a fake camera playing the squat footage (20 reps over 4 loops, set completed automatically).
* **Not verified:** accuracy across many real people, phones, rooms and lighting, and on a real phone camera. Floor work (push-ups, bridges, sit-ups) is the weakest because pose models see lying bodies less reliably; curls in poor light under-measure the bend. Treat it as beta and watch real users.
* The tracker library (about 10 MB) and model (about 6 MB) download once from jsDelivr and Google storage the first time someone turns the camera on. For a large launch consider hosting both yourself.

## Privacy and scale
Everything is stored in the browser's `localStorage`. There is no server, so cost does not grow with the number of users: the app is static files, and the only heavy asset is the exercise video, which should be served from a CDN. The exercise list is one 33 KB (compressed) file.

## Exercise data and clips (important)
* **Data** (names, muscles, equipment, levels): MoveKit exercise database, CC BY 4.0, free for commercial use with credit. The credit is shown in the app (Me screen, exercise page). Rebuild the catalogue with `node scripts/build-catalog.mjs <path to exercises.json>`.
* **Clips and posters** are **not** CC BY. In `config.js`, `MEDIA_MODE = 'preview'` loads MoveKit's watermarked 480p evaluation clips straight from `previews.movekit.com`. MoveKit says these are for development and staging only, with no uptime guarantee. **Do not launch publicly in preview mode.**
* **For a public launch**, buy a clean pack from MoveKit (one-time licence, see https://movekit.com/license), put the files in `fit-studio/media/{slug}.mp4` and `{slug}.webp`, host them on your own CDN, and set `MEDIA_MODE = 'licensed'`. Do not commit the licensed clips to a public repository; add `fit-studio/media/` to `.gitignore`.
* Coaching text from MoveKit is also licensed separately, so the app uses its own short guidance.

## Development
```
npm test            # unit tests (workout generator, prescriptions, streaks, search, rep counting)
```
Open `fit-studio/index.html` through any static server.

## Not medical advice
The app shows a short safety note. Calories are rough estimates (MET x body weight x time).
