# Hela Gamla stan som den ser ut: monteringen (2026-10-29 kväll)

Kim 2026-10-29: "vi vill ha HELA gamla stan. Som gamla stan ser ut! Ge oss gatuskyltar. Och MER dinosaurier som kommer hela tiden." Det här är monteringen av utseendet: fasaderna och taken ur datan (`docs/stan-fasader.md`), landmärkena (`docs/stan-landmarken.md`) och skyltarna (`docs/stan-skyltar-bygge.md`), byggda för hela ön och inbytta i `web/public/assets/city/`. Dinosaurierna är en annan workflows.

Märkning: **mätt** (min körning), **sett** (jag har tittat på bilden), **räknat**, **gissning**. Inget är committat. Ingenting i `web/src/` eller `web/src/tests/` är ändrat.

## Läget

- **Inbytt 2026-10-29 kväll:** den nya ön ligger i `web/public/assets/city/`. Den gamla ligger i `/private/tmp/claude-501/-Users-kimdahlroth/9cc5d559-8052-4027-890a-8c23be2cfb60/scratchpad/utseende/city_old/` (139 MB, scratchpad rensas mellan dagar). `city_next/` finns inte längre.
- **Starta om alla vite-servrar som var igång före bytet.** Vite håller listan över filerna i `public/` från starten. En server som startade före bytet svarar med `index.html` för de nya filerna (`phototex/7xxxxxx.webp`, `signs/*`, nya ljuskartor), och texturerna blir "could not be decoded" (mätt på min server före omstart, och testservern på 5173 svarade `text/html` för `signs/signs.bin` och `phototex/7099100.webp` kl 22.45).
- **Spelet laddar den nya ön med skyltarna** (sett i titelbilden på min server: gatuskyltar, husnummer, butiksbrädor, och titelns krediter läser stadens manifest).

## Vad som är byggt (mätt)

| | Före (gamla `city/`) | Nu |
|---|---|---|
| Delar | 112 | 112, alla byggda med fasader, tak, landmärken och utan pilotens butiksskyltar |
| Trianglar, hela ön | 7,74 M | 7,53 M (takkuporna lägger till, guldtexten som togs bort drar ifrån), som mest 370 437 i en del (`t-2_-2`) |
| GLB efter gltfpack | 109,9 MB | 114,0 MB |
| Ljuskartor (WebP) | 30,8 MB | 34,8 MB |
| Fotoatlaser | 0,8 MB (provsträckans 31 väggar) | 6,3 MB i 35 delar: 297 väggar, 2 227 m bottenvåning |
| Skyltar | inga | 4,7 MB (`signs/`): 1 769 plattor, husnummer och butiksbrädor, 72 440 trianglar i 84 delar |
| Hela katalogen | 139 MB, 589 filer | 158 MB, 730 filer |
| Blendertid, alla delar efter varandra | 16 min | 18 min (1 073 s), längst 41 s (`t-2_0`) |
| Misslyckade delar | 1 | 0 |

**Fotot:** `city_select` valde 948 väggar och 3 190 bilder. `city_fetch` hämtade 2 671 bilder och 285 rekonstruktioner (2,8 GB, 410 s). `city_align` gav en pose åt 1 445 av 3 190 bilder: 205 grupper inpassade, 180 underkända, 165 med för få punkter, 145 för små och 41 utan rekonstruktion. `city_bake` gav fotoväggar i 35 delar. Mest i `t2_4` Järntorget (34 väggar), `t-2_-2` (28), `t-2_0`, `t-2_-1` och `t-1_1` (23 vardera). De flesta delarna med hus har ingen fotovägg. Mapillary räcker alltså till ungefär en sjättedel av bottenvåningarna. Researchen extrapolerade cirka 25 %.

## Laddning och bildtid (mätt, headless Chrome på M3 Max med Metal)

| | Före | Nu |
|---|---|---|
| Ön fram till titeln (`CityLevel.load`, 4 delar), 50 Mbit/s | 17,8 MB, 3,9 s | 18,8 MB, 4,0 s (plus 2,3 MB kod från utvecklingsservern) |
| Alla delar inom 150 m från starten | 77 MB, 15,5 s | 82 MB, 16,8 s |
| Promenaden 1 500 m i 7,5 m/s (`city_walk.mjs`), tid mellan rutor | median 16,7, p99 18,6, max 43,5 ms; 4 över 33 ms | median 16,7, p99 17,7, max 43,8 ms; 3 över 33 ms, 0 över 50 |
| CPU per ruta | median 3,9, p99 9,5 ms | median 4,6, p99 10,7 ms |
| Ritanrop | median 703, max 1 495 | median 761, max 1 434 |

**Spelet till titeln** mätte 111 MB och 18,9 s med 50 Mbit/s: ön 48,7 MB (delar 31,8, ljuskartor 8,0, övrigt 8,9), figurer 20,8 MB, ljud 35,9 MB och kod 6,0 MB. Öns egen laddning (4 delar) ligger under 30 MB. Att spelet hämtar 31,8 MB delar före titeln, alltså fler än de 4 delarna, avgörs av `main.js` och inte av bygget. Det är inte mitt att ändra, men det är där målet på 30 MB spricker.

Promenaden och de 16 platserna är mätta på min server med de två rättelserna i `city.js` nedan pålagda genom en transform i servern. Filen på disk är orörd. Utan rättelse (1) visas fotovarianten som tomma block, se nedan.

**Grafikminnet (räknat ur manifestet):** fotoatlaserna tar 274 MB för hela ön, som mest 41 MB för `t2_4` (2048 × 3780 px). Ljuskartorna tar 1,5 GB för hela ön. Utan rättelse (2) i `city.js` släpps fotoatlaserna aldrig, så de växer under en promenad över ön.

## Sett: 16 platser

Kontaktark i `/private/tmp/claude-501/-Users-kimdahlroth/9cc5d559-8052-4027-890a-8c23be2cfb60/scratchpad/utseende/montoren/`: `sheet_a.jpg`, `sheet_b.jpg`, `sheet_c.jpg`, `sheet_d.jpg` (puts), `sheet_e.jpg` (foto) och `walk_sheet.jpg` (promenaden). Bildrutorna är tagna med en kopia av testsidan som också ritar skyltarna (`montoren/page/check.html`, servern `montoren/vite.montor.mjs`).

- **Stortorget:** Schantzska huset i tegelrött med murankare, Seyfridtzska i orange och en gul rad bredvid. Skyltarna "Kaffekoppen" och "Chokladkoppen" och plattorna i hörnen. Gavlarna syns inte från RE4-höjden.
- **Börshuset:** portiken med kolonner, lanterninen och brunnen till höger. Storkyrkans lanternin syns bakom.
- **Storkyrkan:** tornet med ur och lanternin. Kyrkan är rosa, efter fotot från 2025.
- **Tyska kyrkan:** tegelkyrkan med den gröna spiran (toppen utanför bild).
- **Slottsbacken:** obelisken och Slottets fasad. Fasaden ser mer rödbrun ut än i verkligheten (gissning, inte jämfört mot foto).
- **Skeppsbron:** den stora tomma kajen och ett litet hus (som förut, OSM:s yta).
- **Järntorget:** uteserveringar med röda parasoller och Café Novas skylt.
- **Mårten Trotzigs gränd:** mynningen med plattorna "Västerlånggatan 79-77 kv. Latona" och "Mårten Trotzigs Gränd", trappan in.
- **Köpmantorget:** S:t Göran och draken på pelaren.
- **Österlånggatan, Västerlånggatan, Prästgatan, Kåkbrinken och Själagårdsgatan:** gator med plattor i hörnen, husnummer och butiksbrädor, lyktor och takkupor. Text med å ä ö återges rätt.
- **Kornhamnstorg:** svarta plåttak med kupor.
- **Storkyrkoskolan inifrån:** rummet som förut.
- **Foto:** med rättelse (1) syns Västerlånggatans och Kåkbrinkens fotoväggar och går att känna igen, men några väggar är grötiga av affischer och blandade vyer, och en vägg har en mörk skugga av en människa. Utan rättelsen syns bara tomma bottenvåningsblock (sett, `sheet_e.jpg` före omtagningen).

Ingen blind betraktare har sett bilderna och ingen människa har spelat.

## Ändringar i monteringen

1. **`blender/city_build.py`:** landmärkena (import, `LS.BUILD_IDS -= LM.REPLACED`, teglet i `tex/`, delar med bara mark plus landmärke, brunnen bara om landmärket saknas, `LM.attach` före marken) och skyltarna (`city_signs.install` efter `CF.install`, `signs` i `tile.json`). Allt enligt agenternas integrationsnoter.
2. **`tools/slice/build_city.py`:**
   - Hindren runt landmärkena (obelisken, S:t Görans piedestal och uteserveringarna) läggs i kollisionen och navet.
   - **Avvikelse från landmärkesagentens kod:** hindren tas inte med i `U`. Med dem där ändrades husväggarna från index 278 och framåt (mätt), eftersom en uteservering mot en fasad stängde väggen. Då hade `houses.json`, `coverage.json` och skyltarna pekat fel. Nu dras hindren ur gångytan först efter att väggar, gator och rum är beräknade. Husväggarna 0 till 2 525 och `wall_house` är identiska med de gamla, och så är rummen och deras väggar (mätt). Hindrens 24 väggar ligger på 2 526 till 2 549 och rummens väggar efter dem (`wall_groups.street` = 2 550).
   - `CITY_OUT=<katalog>` bygger någon annanstans, med planen och kontrollerna i `<katalog>/_build/`.
3. **`blender/landmarks/landmarks.py`, Järntorget:** uteserveringarna stod på dörrarna till Nova och Jerntorgith (0 m, mätt), och Café Järntorgets terrass stod inne i ett hus. Nu står de 1,8 m ut från fasaden med en gångväg emellan (`JT_WALK`). En terrass som skär ett hus byggs inte. Café Piazza har ingen terrass, eftersom dess fasad i listan går förbi Mårten Trotzigs gränds mynning, och terrassen stod då på gränden (sett i en bildruta). Fem terrasser återstår. Ingen rumsdörr har ett hinder inom 1,2 m (mätt).
4. **Skyltar på landmärkena:** 73 plattor sitter på hus som ett landmärke ersätter. Jag sköt en stråle mot 65 av dem från 2 m ut i den ihopmonterade ön. 42 satt på modellen, 13 satt inne i den (strävpelare, portik) och 10 svävade utan vägg inom 6 m bakom (Slottet och Storkyrkan). `src_assets/skyltar/landmark_adjust.json` flyttar 8 ut till modellens yta (0,1 till 0,7 m) och tar bort 16. `tools/signs/build_signs.py` läser filen, och `check_signs.py` räknar med flytten. Efter ombygget sitter alla 49 som gick att mäta på modellen. Alla tio skyltkontroller håller, och 479 av 521 ändar och korsningar (92 %) har en platta inom 20 m (förut 482).
5. **`tools/slice/build_silhouette.py`:** husens färg och takfärg ur `src_assets/utseende/house_colours.json`, landmärkenas låga modeller i stället för deras OSM-block, och `CITY_OUT`.
6. **`tools/slice/build_city_tiles.py` och `tools/phototex/city_tiles.py`:** `albedo_scale.brick = 1.45` i manifestet.
7. **Ny `tools/slice/city_next_finish.py`:** lägger skyltnyckeln i manifestet, rensar krediterna, räknar om totalerna, kontrollerar att varje fil manifestet och delarna pekar på finns (0 saknas, mätt) och flyttar `_build/` till `blender/cache/city_next/_build/`.
8. **Planen:** `blender/cache/city_plan.json` och `tools/slice/checks_city.json` är utbytta mot de nya. Bara `walkable_pilot` skiljer, genom hindrens hål. De gamla ligger i `montoren/city_plan.old.json` och `checks_city.old.json`.

## Kör om

```
python3 -I tools/phototex/city_select.py <alla 112 delar, kommaseparerade>    # 4 s
python3 -I tools/phototex/city_fetch.py                                       # 410 s, 2,8 GB första gången
python3 -I tools/phototex/city_align.py                                       # 417 s
python3 -I tools/phototex/city_bake.py <delarna>                              # 205 s
CITY_OUT=web/public/assets/city_next python3 -I tools/slice/build_city.py     # 28 s
/opt/homebrew/bin/blender -b -P blender/landmarks/export.py                   # 30 s, om planen eller landmärkena ändrats
python3 -I tools/phototex/city_tiles.py <delarna> --assets web/public/assets/city_next --cache blender/cache/city_next   # 21 min
CITY_OUT=web/public/assets/city_next python3 -I tools/slice/build_silhouette.py
python3 -I tools/skyltar/build_streets.py && python3 -I tools/signs/atlas.py && python3 -I tools/signs/build_signs.py && python3 -I tools/signs/check_signs.py
python3 -I tools/slice/city_next_finish.py
```

Delarnas lista får man med `python3 -I -c "import json;print(','.join(t['id'] for t in json.load(open('blender/cache/city_plan.json'))['tiles']))"`. `city_tiles.py` utgår från det levande manifestet och byter in de byggda delarna. `build_signs.py` läser `web/public/assets/city/city.json` och skriver till `city_next/signs/`. Bygg den efter bytet, eller peka om `CITY` först om `city.json` har ändrats.

## Rättningen efter domarna (2026-10-30 natt, rättaren)

Tre domare (foto, skyltar, storlek) gav 17 fynd: en blockerare, nio major och sju minor. Märkning som ovan. Inget är committat. Ingenting i `web/src/` eller `web/src/tests/` är ändrat; spelkoden som behövs står som exakt kod under R1 till R3.

### Läget just nu

- **`web/public/assets/city/` är oförändrad** (monteringens ö). Den nya ön byggs i `web/public/assets/city_next/`, som utgick från en kopia av `city/`.
- **Bygget är inte klart.** 88 av 112 delar byggdes 23.47 till 02.50. Datorn går på batteri (32 % kl 03.40) och sover mellan korta väckningar, så bygget gick från cirka 30 s per del till cirka 20 minuter per del (mätt i `pmset -g log`: "Entering Sleep state ... Using Batt"). `caffeinate` hindrar inte sömnen med locket stängt på batteri.
- **Resten körs fristående:** `blender/cache/rattaren/finish_city_next.sh` (startad 03.23 i en egen session, överlever att den här sessionen slutar) bygger de 24 återstående delarna, kör om misslyckade en gång (`t-2_0`, `t2_-6` och `t2_-1` kraschade i Cycles Metal-kompilering, `NSException` i `ShaderCache::load_kernel`, utan Python-fel), skriver om manifestet ur alla 112 delars cache (`city_tiles.py --post-only`), bygger silhuetten, skyltarna mot de nya meshen och kör `check_signs.py` och `city_next_finish.py`. Logg: `blender/cache/rattaren/runner.log`; raden `DONE` betyder klart. **Den byter inte in `city_next/`.**
- **Snabbast till klart:** sätt datorn på laddning med locket öppet. Då tar resten cirka 20 minuter (räknat ur 30 s per del, 5 min efterbehandling och 2 min skyltar).

### När `runner.log` säger DONE: verifiera och byt

```
grep -E "FAIL|PASS" blender/cache/rattaren/check_signs.log      # alla PASS, kontroll 7 med
cat blender/cache/rattaren/finish.log                            # n_missing 0
mv web/public/assets/city blender/cache/rattaren/city_montor     # inte scratchpad: den rensas
mv web/public/assets/city_next web/public/assets/city
python3 -I tools/signs/check_signs.py                            # mot city/signs
```

Starta sedan om varje vite-server (se Läget ovan) och kör domarna igen, samma mätningar:
- **Fotodomaren:** `cd web && npx vite --host 127.0.0.1 --port 5218 --strictPort`, sedan `URL=http://127.0.0.1:5218 node blender/cache/rattaren/judge_foto/render.mjs blender/cache/rattaren/judge_foto`, `python3 -I blender/cache/rattaren/judge_foto/colours.py blender/cache/rattaren/judge_foto` och `sheet.py`. Mål: färre än 10 av 28 regelhus och 4 av 15 fotohus över ΔE_ab 10, och fynd 2 (Köpmantorget 10 orange).
- **Skyltdomaren:** `node blender/cache/rattaren/skylt/probe.mjs <ut.json>` mot samma server och `ana.py`. Mål: 0 skyltar bakom geometri, 0 kafébrädor bakom markis, inga svävande.
- **Storleksdomaren:** `npx vite build --outDir <scratch>/dist`, `npx vite preview --outDir <scratch>/dist --port 5218`, `URL=http://127.0.0.1:5218/ node src/tests/ladda.mjs`.

### Vad som är rättat

| Fynd | Rättning | Verifierat |
|---|---|---|
| BLOCKER meshopt-workern i produktionsbygget | `web/vite.config.js`, se nedan | mätt: titeln efter 3 s i `vite preview` |
| MAJOR fel kulör i 12 av 20 par | mätt färg ur alla inpassade bilder, OSM:s brun/grå på stenhus blir sten (`docs/stan-utseende.md`, Rättningen) | holdout: median ΔE_ab 4,7 mot 6,7, bättre i 19 av 25. Omrenderingen väntar på bygget |
| MAJOR mörka fotofärger lämnades mörka | alla enbildsfärger lyfts; mätta färger ersätter dem där de bär | Köpmantorget 10 nu L* 69, C* 39, kulör 44° (fotot 67, 42, 46°) |
| MAJOR kajerna utan asfalt och murar | asfalt ur OSM på 26 705 m² (`tools/slice/build_asphalt.py`); vattnet fanns redan | planbild sedd; asfalten finns i provdelen `t-4_-1` (material `ground_asphalt`). Murarna inte byggda |
| MINOR valmade tak som gavlar | `city_roofs.install_hips` för 21 hus | sett i Blender-provbild (`t-4_-1`) |
| MINOR ljusbruna bottenvåningar | exakt kod R3 (`level.js`) | inte provat |
| MAJOR 42 skyltar bakom geometri, MAJOR svävande, MINOR portalsten | strålprovet mot meshen i `build_signs.py` (`docs/stan-skyltar-bygge.md`, Rättningen) | provkört mot halvbyggd cache: kontroll 7 1 651 av 1 654 |
| MAJOR 18 kafébrädor bakom markiser | fri väg ut, höjning över markisen, annars glidning | provkört: 0 täckta |
| MINOR plattor vänder bort, dubbletter, nummerspann, sökvägar | se `docs/stan-skyltar-bygge.md` | provkört: 28 bortvända och 68 dubbletter borttagna |
| MAJOR skyltarna väntas in före titeln | exakt kod R2 (`main.js`) | inte provat |
| MAJOR fotoatlaserna laddas i puts | exakt kod R1 (`city.js`) | inte provat |
| MAJOR 104 MB till titeln | R1 och R2 tar cirka 5,7 MB (domarens räkning); `hold()`/`release()` i `city.js` och `main.js` finns redan från ihopkopplaren | inte mätt efter rättningen |
| MINOR Södra Benickebrinken | inte rättat, se `docs/stan-skyltar-bygge.md` | |

### Blockeraren: produktionsbygget fastnade på laddningen (rättat i `web/vite.config.js`)

`three/examples/jsm/libs/meshopt_decoder.module.js` bygger sin worker av `decode.toString() + workerProcess.toString()` plus strängen `"self.onmessage = workerProcess;"`. Minifieringen döper om funktionerna och de variabler de använder (`instance`, `ready`), så workern dog med "workerProcess is not defined" och ön laddade aldrig i `vite build`. Felet fanns före bytet (`MeshoptDecoder.useWorkers(2)` i `city.js`).

**Rättning:** ett Vite-insticksprogram i `web/vite.config.js` (`meshopt-worker-source`, `enforce: 'pre'`) som före minifieringen byter `decode.toString() + workerProcess.toString()` mot de två funktionernas källtext som strängliteraler. Minifieraren rör inte strängar. Om three ändrar filen så att mönstret inte hittas varnar bygget i stället för att tyst lämna felet. `city.js` behöver inte ändras och minifieringen är kvar (main-*.js 310 kB gzip, inte 403 kB som med `minify: false`).

**Verifierat (mätt):** `npx vite build` till scratchpad och `vite preview` på 5218: den byggda `city-*.js` innehåller `self.onmessage = workerProcess;function decode(fun, target, ...` ordagrant, och domarens `probe.mjs` (`scratchpad/utseende/domare_storlek/`) når `phase: 'title'` efter 3 s utan `pageerror` (förut: kvar i `loading` i 60 s). Titelbilden sedd: `blender/cache/rattaren/probe_build.png`.

### R1. `web/src/city.js`: fotoatlasen bara i fotoläget (storleksdomarens fynd 3)

I dag hämtas och avkodas varje dels fotoatlas fast standardfasaden är puts (91 till 141 MB bitmappar som aldrig visas, 1,6 MB före titeln). Rättelse: GLTF-pluginen lämnar en 1 × 1-stubbe i stället för atlasen, och `_applyFacade` byter in den riktiga atlasen först när fasaden är `foto` (och släpper den igen vid puts).

Efter `function sharedTexture(url) { ... }`:

```js
// a tile's photo atlas is fetched only while the photo facade is shown (docs/integration-utseende.md, rättningen R1)
const PHOTO_STUB_PX = new Uint8Array([200, 190, 175, 0]);
function lazyPhoto(url) {
  const t = new THREE.DataTexture(PHOTO_STUB_PX, 1, 1);
  t.needsUpdate = true;
  t.userData.lazyUrl = url;
  t.userData.shared = true;   // never disposed by _dispose: the real atlas is handled in _applyFacade
  return t;
}
```

I `SharedTexturePlugin.loadTexture`, ersätt sista raden `return sharedTexture(new URL(im.uri, location.origin + this.base).pathname);` med:

```js
    const url = new URL(im.uri, location.origin + this.base).pathname;
    if (/\/phototex\/7\d{6}\.webp$/.test(url)) return Promise.resolve(lazyPhoto(url));
    return sharedTexture(url);
```

I materialomvandlingen (slingan `const out = mats.map((m0) => { ... })`), direkt före `addDitherHole(m);` i den sista grenen (efter `if (this.envNames.has(bn) ...)`):

```js
      if (m.map && m.map.userData && m.map.userData.lazyUrl) (t.photoMats = t.photoMats || []).push({ m, url: m.map.userData.lazyUrl, stub: m.map });
```

Sist i `_applyFacade(t)`, efter raden `for (const o of t.variantNodes || []) o.visible = o.userData.variant === f;`:

```js
    for (const pm of t.photoMats || []) {
      if (f === 'foto' && pm.m.map === pm.stub) {
        const tex = await sharedTexture(pm.url);
        if (tex && this.facade === 'foto' && t.root) { pm.m.map = tex; pm.m.needsUpdate = true; }
      } else if (f !== 'foto' && pm.m.map !== pm.stub) {
        const tex = pm.m.map;
        pm.m.map = pm.stub; pm.m.needsUpdate = true;
        if (tex) { tex.dispose(); shared.delete(pm.url); if (tex.image && tex.image.close) tex.image.close(); }
      }
    }
```

Rättelse (2) i `_dispose` (redan inlagd) släpper atlasen när delen släpps; stubben har ingen `url` och lämnas. **Inte provat i webbläsaren av mig** (city.js är ihopkopplarens). Domaren: `held.mjs` i `scratchpad/utseende/domare_storlek/` ska ge 0 phototex-bitmappar i puts.

### R2. `web/src/main.js`: skyltarna väntas inte in före titeln (storleksdomarens fynd 2)

Ersätt blocket i `boot()`:

```js
  if (STAD_HELA && level.manifest && level.manifest.signs && params.get('skyltar') !== '0') {
    try {
      const { Signs } = await import('./signs.js');
      signs = await new Signs(renderer).load('/assets/city/', level.manifest.signs);
      signs.attach(level);
    } catch (e) { console.warn('signs', e); signs = null; }
  }
```

med:

```js
  if (STAD_HELA && level.manifest && level.manifest.signs && params.get('skyltar') !== '0') {
    // after the title: 4.1 MB the title does not need (docs/integration-utseende.md, rättningen R2)
    import('./signs.js').then(({ Signs }) => new Signs(renderer).load('/assets/city/', level.manifest.signs))
      .then((s) => { signs = s; s.attach(level); writeCredits(); })
      .catch((e) => { console.warn('signs', e); signs = null; });
  }
```

`writeCredits()` läser `signs` och tar då med typsnitten när skyltarna kommit. `if (signs) signs.setDusk(dusk.k);` i slingan klarar att `signs` är null en stund.

### R3. `web/src/level.js`: mörkt glas i bottenvåningen i dagsljus (fotodomarens fynd 4, kort sikt)

`glassMaterial` lyser bottenvåningens rutor varmt dygnet runt (`totalEmissiveRadiance += vec3(0.30, 0.13, 0.03) * ...` under 3,3 m), och det är de "platta ljusbruna rutorna". Lägg glöden på en uniform som skymningen styr:

```js
export const SHOP_GLOW = { value: 0.25 };          // daylight: dark glass with a hint of the room
export function setShopGlow(k) { SHOP_GLOW.value = 0.25 + 0.75 * k; }   // dusk.k 0..1
```

och i `glassMaterial`, i grenen `if (!shop)`:

```js
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uShopGlow = SHOP_GLOW;
      sh.fragmentShader = 'uniform float uShopGlow;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\nif (vDWorld.y < 3.3) totalEmissiveRadiance += uShopGlow * vec3(0.30, 0.13, 0.03) * (0.25 + 0.9 * smoothstep(0.4, 2.8, vDWorld.y)) * (0.8 + 0.2 * sin(vDWorld.x * 3.1 + vDWorld.z * 2.3));');
    };
```

I `main.js`, i bildrutans slinga efter `dusk.update(dt)`: `setShopGlow(dusk.k);` (import ur `./level.js`). Faktorn 0,25 är en gissning; provsträckans fotojämförelse avgör.

### Övriga ändrade filer (rättaren)

- `blender/level_slice.py`: `build_ground(..., asph_zone=None)` och materialet `ground_asphalt` (bakåtkompatibelt, provsträckan bygger som förut).
- `blender/city_build.py`: asfaltzonen och texturen `asphalt_02_diff.webp` till `tex/`.
- `blender/city_facades.py`, `blender/city_roofs.py`: färgregeln och valmade tak.
- `tools/phototex/city_colours.py` (ny), `tools/slice/build_asphalt.py` (ny), `tools/signs/mesh_probe.py` (ny), `tools/signs/build_signs.py`, `tools/signs/check_signs.py`, `tools/signs/shots.mjs`, `tools/skyltar/build_streets.py`, `web/tests/skyltar/main.js`.
- `tools/slice/city_next_finish.py`: krediten Asphalt 02 (Rob Tuytel, Poly Haven, CC0) och rensning av filer i `lm/`, `phototex/` och `tiles/` som inget pekar på (bygget gick över en kopia av `city/`).
- **Manifestet är bakåtkompatibelt:** inga nya nycklar utöver krediten. `ground_asphalt` har ingen `albedo_scale` och får 1 som `ground_setts`.
- **Krediter:** `web/krediter.html` läser stadens manifest sedan ihopkopplingen, så Asphalt 02 kommer med där. Inga nya Mapillary- eller Commons-verk skeppas; färgmätningen använder Mapillary-bilderna som data, inte som textur.

## Till ihopkopplingen (exakt kod, inte gjort av mig)

### 1. `web/src/city.js`: fotovarianten efter fasadbyte (facade-agentens fynd, provat på min server)

Ersätt `_visibleFor`:

```js
  _visibleFor(o) {
    // only o's own variant: a variant group's meshes follow the group, which _applyFacade and _shown switch
    const v = o.userData && o.userData.variant;
    return !(v === 'puts' || v === 'foto') || v === this.facade;
  }
```

### 2. `web/src/city.js`: släpp delens fotoatlas med delen

I `sharedTexture()`, ersätt `t.userData.shared = true;` med:

```js
      t.userData.shared = !/\/phototex\/7\d{6}\.webp$/.test(url);   // a tile's photo atlas belongs to that tile
      t.userData.url = url;
```

I `_dispose(t)`, ersätt raden `for (const k of ['map', 'emissiveMap', 'alphaMap']) if (m[k] && !m[k].userData.shared) m[k].dispose();` med:

```js
          for (const k of ['map', 'emissiveMap', 'alphaMap']) {
            const tx = m[k];
            if (!tx || tx.userData.shared) continue;
            tx.dispose();
            if (tx.userData.url) { shared.delete(tx.userData.url); if (tx.image && tx.image.close) tx.image.close(); }
          }
```

Båda är provade genom serverns transform (`montoren/vite.montor.mjs`, insticket `city-fix`), mot `city.js` som den såg ut 22.30 med ihopkopplarens ändringar i.

### 3. Fasaden som standard

Spelet startar i puts. Fotot finns nu på 297 väggar i 35 delar. Om foto ska vara standard i staden är Kims beslut. Med rättelse (1) är det en rad i `main.js` där fasaden sätts (`level.setFacade('foto')`). Utan rättelse (1) får inte foto bli standard.

### 4. `web/krediter.html`: stadens manifest och typsnitten

Lägg till i `LICENSE_URL`:

```js
  [/Open Font License/, 'https://openfontlicense.org/'],
```

Ersätt raden med `Promise.all` och slingan under "Karta, fasader och texturer":

```js
const [level, sfx, music, city] = await Promise.all([get('/assets/level/manifest.json'), get('/assets/audio/sfx/manifest.json'), get('/assets/audio/music/manifest.json'), get('/assets/city/manifest.json')]);
let html = '';

html += '<h2>Karta, fasader och texturer</h2><ul>';
const mapCredits = new Map();
for (const c of [...((city && city.credits) || []), ...((city && city.signs && city.signs.credits) || []), ...((level && level.credits) || [])]) if (!mapCredits.has(c.title)) mapCredits.set(c.title, c);
for (const c of mapCredits.values()) {
  html += `<li><span class="w">${link(c.url, c.title)}</span><br>${esc(c.author)} · ${lic(c.license)}${c.note ? `<br><span class="m">${esc(c.note)}</span>` : ''}</li>`;
}
```

Stadens manifest har nu de här posterna (`credits` och `signs.credits`):
- "Fasadfoton (hela ön)": Mapillary-fotograferna och åren för de bakade väggarna, CC BY-SA 4.0. Texturerna i `phototex/` är härledda och delas under samma licens.
- "Husens fotavtryck, höjder, butiker och entréer": OpenStreetMap-bidragsgivare, ODbL.
- Poly Haven-texturerna, CC0.
- "Brick Wall 09": Rob Tuytel och Matterfield (Poly Haven), CC0. Det är landmärkenas tegel.
- "Jost": Owen Earl (indestructible type*), SIL Open Font License 1.1.
- "Libre Baskerville": The Libre Baskerville Project Authors (Impallari Type), SIL Open Font License 1.1.

Provsträckans post "Fasadfoton (bottenvåningar)" är borttagen ur stadens manifest, eftersom ingen del använder provsträckans foton längre. Den finns kvar i provsträckans manifest. Commons-bilderna är förlagor och skeppas inte.

### 5. Valfritt: tornen över dimman

Det står i `docs/stan-landmarken.md`, punkt 5, och är inte provat. Dimman (60 till 210 m) döljer Storkyrkans och Tyska kyrkans torn på avstånd.

## Öppet

- **Starta om vite-servrarna** (se Läget). Testservern på 5173 är en annan workflows process, så den har jag inte rört.
- **Ingen människa har sett ön i spelet,** och ingen blind betraktare har jämfört med fotona. Domaren för fasaderna, `blind_*.jpg` och `docs/stan-fasader.md`, väntar fortfarande.
- **Fotot räcker till en sjättedel av bottenvåningarna** och är ojämnt: affischer och blandade vyer gör några väggar grötiga. Hävstången är fortfarande en egen 360-promenad (`docs/stan-utseende.md` avsnitt 7). Kedjan tar den rakt in genom `city_fetch` och `city_align`.
- **Färgen för 280 av 456 hus** är regelns gissning (`docs/stan-fasader.md`).
- **Slottets fasad** ser rödbrun ut från Slottsbacken. Det är inte jämfört mot foto.
- **Åtta plattor på landmärken** gick inte att mäta, eftersom deras delar inte var laddade från mina sju platser. De kan sitta i eller utanför modellen.
- **Spelet hämtar 48,7 MB av ön före titeln** (delar 31,8 MB). Öns egen laddning är 18,8 MB, så det avgörs i `main.js`.
- **Grafikminnet:** fotoatlaserna kan nå 41 MB i en del. Utan rättelse (2) släpps de aldrig.
- **Mårten Trotzigs gränd** är 3 m bred och platt, som förut (`docs/stan-landmarken.md`).
- **Mätningen genom min överlagringsserver** gav för låga byte för delarna före bytet, eftersom svaren strömmades utan längd. Siffrorna i tabellen är tagna efter bytet, mot de vanliga filerna.

## Källor

- Mapillary, bilder och rekonstruktioner, CC BY-SA 4.0, hämtade 2026-10-29 genom graph-API:t (primär data).
- OpenStreetMap, ODbL, via `blender/cache/city_plan.json` (primär data, kartläggarnas bedömningar).
- Agenternas rapporter: `docs/stan-utseende.md`, `docs/stan-fasader.md`, `docs/stan-landmarken.md`, `docs/stan-skyltar.md` och `docs/stan-skyltar-bygge.md`.
