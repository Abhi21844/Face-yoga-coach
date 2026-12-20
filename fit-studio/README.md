# Fit Studio

A personal workout app: it builds each session around your goal, level, schedule and the equipment you actually own, shows a looping 3D demo of every exercise, runs the rest timers, and tracks your progress. Pure HTML, CSS and JavaScript. No build step, no accounts, no backend.

Live path (GitHub Pages): `/fit-studio/`. Install on iPhone with **Share → Add to Home Screen**.

## What it does
| Screen | What happens |
|---|---|
| Setup | Goal (build muscle, get stronger, lose fat, move & stretch, stay fit), level, equipment, days per week, minutes per workout, body weight |
| Today | A generated session (warm-up, workout, optional finisher, cool-down) with sets, reps and rests. Shuffle for a different one. Splits follow your days: full body, upper/lower, push/pull/legs |
| Library | All 697 exercises, searchable, filterable by muscle group, with an "only my equipment" switch |
| Player | Big reps/timer, Set done, automatic rest ring (+15 s, skip), next-up preview, weight stepper, optional voice coach, screen stays awake |
| Progress | Week streak, totals, estimated calories, workouts-per-week chart, history |

Progression: after you complete every set of a weighted exercise, next time it suggests a small weight increase. Stay at the same weight until all reps feel good.

## Privacy and scale
Everything is stored in the browser's `localStorage`. There is no server, so cost does not grow with the number of users: the app is static files, and the only heavy asset is the exercise video, which should be served from a CDN. The exercise list is one 33 KB (compressed) file.

## Exercise data and clips (important)
* **Data** (names, muscles, equipment, levels): MoveKit exercise database, CC BY 4.0, free for commercial use with credit. The credit is shown in the app (Me screen, exercise page). Rebuild the catalogue with `node scripts/build-catalog.mjs <path to exercises.json>`.
* **Clips and posters** are **not** CC BY. In `config.js`, `MEDIA_MODE = 'preview'` loads MoveKit's watermarked 480p evaluation clips straight from `previews.movekit.com`. MoveKit says these are for development and staging only, with no uptime guarantee. **Do not launch publicly in preview mode.**
* **For a public launch**, buy a clean pack from MoveKit (one-time licence, see https://movekit.com/license), put the files in `fit-studio/media/{slug}.mp4` and `{slug}.webp`, host them on your own CDN, and set `MEDIA_MODE = 'licensed'`. Do not commit the licensed clips to a public repository; add `fit-studio/media/` to `.gitignore`.
* Coaching text from MoveKit is also licensed separately, so the app uses its own short guidance.

## Development
```
npm test            # unit tests (workout generator, prescriptions, streaks, search)
```
Open `fit-studio/index.html` through any static server.

## Not medical advice
The app shows a short safety note. Calories are rough estimates (MET x body weight x time).
