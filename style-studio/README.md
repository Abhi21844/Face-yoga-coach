# Style Studio

A private, on-device personal stylist. It reads your face shape, skin tone and colouring, then recommends haircuts, facial hair, a colour palette, outfits, accessories and fit, the way a stylist would. Pure HTML, CSS and JavaScript. No build step, no accounts, no backend.

Live path (GitHub Pages): `/style-studio/`. Install on iPhone with **Share → Add to Home Screen**.

## Privacy
On a shared device (a store tablet), open the app with `?kiosk=1`: nothing is saved, "saved profile" is hidden, and it resets itself after 2 minutes idle. Results also have a "Finish and clear my data" button.

Face and pose detection run in your browser with MediaPipe (the library comes from the jsDelivr CDN and the models from Google storage, downloaded once). Photos are never uploaded and never saved: only your answers and results go to `localStorage`.

## What it does
| Step | What happens |
|---|---|
| About you | Style direction (men's / women's / mix), hair texture and density, facial hair growth, build, height |
| Face scan | Live camera with guidance (light, angle, framing) or an uploaded photo. 478 face landmarks give length, cheek, jaw and forehead ratios, which classify oval / round / square / oblong / heart / diamond |
| Colours | Skin patches (cheeks, forehead) → CIE Lab → undertone, depth and clarity; hair and eye colour (auto-suggested, editable) → one of 12 colour seasons |
| Personality | 4-question quiz + work setting → Classic, Minimalist, Creative, Trendsetter, Easygoing or Outdoorsy |
| Body | Chest/bust, waist, hips → body type; optional full-body photo → torso-to-leg proportion (pose landmarks) |

Results: hair and facial-hair picks with reasons, palette (best / neutrals / avoid) with metals, three outfits (everyday, work, evening) coloured from your palette, accessories (glasses, watch, bag, jewellery, hats), fit advice, plus a **Try-on** tab with glasses overlay and a colour-drape tester that scores any colour against your season.

## Accuracy
Everything detected is editable on the "Check what we found" step because lighting and cameras vary. Thresholds for face shape and undertone live in `logic.js` (`FACE_T`, `UNDERTONE_T`) and are starting points; tune them if your results look consistently off.

## Development
```
npm test            # unit tests (logic + knowledge base)
```
Open `index.html` through any static server. Add `?demo=round` (or `oval`, `square`, `oblong`, `heart`, `diamond`) to get a "Use demo face" button that skips the camera and models, for UI testing.

Files: `data.js` (styling knowledge), `logic.js` (pure, tested), `app.js` (UI, camera, MediaPipe), `style.css`, `index.html`.

## Consultation, verdict and realistic previews
- **Consultation:** step 1 asks occasion, goals, budget and things to avoid. They shape the verdict, outfit order and shopping advice.
- **Verdict:** right after the scan Alex says how you look: headline, what is working, what to work on first. It starts speaking when results open (if the browser allows) and is always written too.
- **Realistic previews ("See me" tab):** uses Google's image AI with **your own key** (get one at aistudio.google.com/apikey). The key is kept only in this browser's localStorage. The photo is sent to Google only when you press Generate, after you tick the consent box. Default model `gemini-2.5-flash-image`; it can be changed under Settings if Google renames it. Costs a few cents per picture on your Google account. Not available in kiosk mode unless a key is pasted for the session.

## Daily wardrobe ("Today" and "Wardrobe" tabs)
- **One selfie to start.** The questionnaire is optional (Alex tab, "Make Alex's advice more personal").
- **Wardrobe:** add photos of clothes, shoes and belts. With a Google key, Alex recognises every item (type, colour, formality, occasions including Indian wear). Without one, tag each photo with one tap. Items are kept in this browser (IndexedDB), never uploaded except for the recognition request.
- **Today:** choose a mood (casual, work, formal, ethnic, party, date, active; weekdays default to work). Alex builds an outfit from your own clothes with shoes, belt and accessory, a matching fragrance, and what to buy to complete it. It avoids repeating what you wore in the last 3 days ("I'm wearing this").
- **Show me wearing this:** realistic, full-length picture of you in the outfit via Google image AI, using your selfie and your garment photos. Needs the key and a consent tick. "Remember my selfie" (More tab) avoids rescanning each morning.
