# CHRONOZÓNA

3D hra pro mobil i PC (HTML5 + WebGL, bez knihoven, funguje offline).

## Spuštění
- **PC:** otevři `index.html` v Chrome/Edge/Firefoxu (stačí dvojklik).
- **Mobil:** nahraj celou složku na libovolný HTTPS hosting (GitHub Pages, Netlify, vlastní web)
  a otevři odkaz v telefonu. Přes „Přidat na plochu“ se nainstaluje jako aplikace
  (fullscreen, offline díky `sw.js`). Při změně souborů zvyš `CACHE` v `sw.js`.
- Lokální server pro test: `npx serve .` nebo `python3 -m http.server`.

## Ovládání
- PC: WASD/šipky, Shift běh, táhnout myší = kamera, kolečko = zoom, E = akce, C = kamera, Esc = menu.
- Mobil: levý palec joystick, pravý palec kamera, dva prsty zoom, tlačítka AKCE a 🎥.

## Struktura
- `js/engine.js` – WebGL renderer, geometrie, matice
- `js/world.js` – mapa areálu, budovy, interiér RG studia, postavy, psi, bagry
- `js/game.js` – nájemníci, nájmy, scénář sezóny, události, finále
- `js/minigames.js` – svařování, oprava auta, bagrování, řezání dřeva, diskotéka; zvuky
- `js/main.js` – smyčka, ovládání, kamery (shora / 3. osoba), HUD
- `js/commentator.js` – komentátor Mirek (titulky + český hlas přes Web Speech API)

Vesnice Strání je generovaná podle leteckého snímku (silnice, domy se zahradami, lesy, pole); měřítko je odhad.
