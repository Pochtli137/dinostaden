# Provsträckan ihop (2026-10-29, 00.32 till 00.50)

Del: ihop. Ingen commit, ingen deploy.

## Starta spelet

```
cd ~/Projects/dinostaden/web
npm install        # bara första gången (three 0.172.0, vite 6.4.5)
npm run dev        # http://127.0.0.1:5173, bara loopback
```

Öppna http://127.0.0.1:5173 i Chrome. Välj tjej eller kille med musen, ← → och Enter, eller T och K.

| Tangent | Gör |
|---|---|
| WASD, Shift | springa, sprinta |
| mus, vänsterknapp | vrida (första klicket låser pekaren), skjuta |
| F | fasad: puts eller foto |
| M | nästa musikkandidat: dovregubben, hybrid, macleod, synth |
| E | ekot av och på |

URL-parametrar: `?fasad=foto`, `musik=<id>`, `eko=0`, `hjalte=tjej|kille` (hoppar över titeln), `pistol=mjuk` (barnvänliga skott, standard är realistisk), `ton=aces` (gammal tonmappning för jämförelse), `seed=<tal>`.

Testerna körs med servern igång:
- `npm run ihop` kör hela förloppet nedan på cirka 40 s och skriver `blender/cache/ihop_result.json`.
- `npm run smoke` kör spelkodens röktest.

## Vad helhetstestet visar

Domaren är `web/src/tests/ihop.mjs` i headless Chrome (Metal, 1280 × 720, ingen video). Testet kör spelloopen med `window.__game.step()`. Striderna och döden körs i realtid, så att ljudmotorns klocka hinner med (se "Rättat" punkt 5). Resultatet är 18 av 18 kontroller, mätt 00.47.

| Kontroll | Utfall (mätt) |
|---|---|
| Titeln | visas efter 2,9 s |
| Välj tjej (→ ← Enter) | spelfas, ljudmotorn upplåst |
| Springa 8 s | 36,6 m |
| Raptor skjuten till döds | 3 skott på 0,67 s |
| Triceratops | rusar och träffar (hälsa 50), dör av 8 skott på 2 s |
| T. rex | dör av 20 skott på 5,2 s, hälsa 21 kvar |
| Bli dödad av tre raptorer | ja |
| Musiken följer hotet | hotet når 1, och Dovregubbens intensitet når 1 |
| Försök igen | hälsa 100, stjärnan ligger kvar (7-eleven-bedoirsgrand) |
| M genom alla fyra kandidaterna | alla spelar, och ingen fil saknas |
| F | foto (mulet, exponering 2,828) och puts (sol, 1,866) |
| E | av och på, i både spelet och motorn |
| Välj kille (K) efter omladdning | spelfas, kille |
| Hitta stjärnan, vinst | "Den låg vid Brunos Bildverkstad, Västerlånggatan 36." |
| Alla 42 ljudnamn spelade av motorn | 42 av 42 |
| `state().missing` | tom under hela körningen |
| NaN | 0 i kameran, skuggkameran, solen, hjälten och dinosaurierna. Svarta pixlar: högst 0,14 % av bilden, och de sitter på lyktornas och skyltarnas svarta metall (sett i bild) |
| Konsolfel och HTTP-fel | 0 |

**Ljudet räknas där det faktiskt låter.** Testet räknar ljudmotorns egna `play` och `loop`, alltså röster som startades, inte spelets anrop. De står i `ihop_result.json` under `voiced`.

**Spelet har ingen bloom.** NaN-kontrollen gäller därför bara skuggorna och ljuset.

**Ekot ur geometrin** (mätt av motorn i spelet):

| Plats | Zon | Bredd vid lyssnaren | Fladder | 2w/c (räknat) | RT60 |
|---|---|---|---|---|---|
| Västerlånggatan, pilotposen | gata | 5,67 m | 33,1 ms | 33,06 ms | 1,54 s |
| Kåkbrinken, mitten | gränd | 3,15 m | 18,4 ms | 18,37 ms | 1,38 s |

## Pilotposen

Bilderna är `blender/cache/slice_pilot_puts.png` och `slice_pilot_foto.png`, 1280 × 720. Hjälten står i (−80,53, 0, 3,03) med kurs 154,3°, och kameran i (−83,57, 4,5, −3,28) med fov 50 (mätt). Dinosaurierna är dolda, eftersom Cycles-bilderna saknar dem. Jag har tittat på båda bilderna.

| | puts | foto |
|---|---|---|
| Ritanrop | 214 | 237 |
| Trianglar | 830 845 | 796 671 |
| Texturer | 60 | 110 |
| Ljussättning | sol, AgX, exponering 1,866 | mulet, AgX, exponering 2,828 |
| Medelluminans, spelet | 0,499 | 0,518 |
| Medelluminans, Cycles | 0,250 | 0,402 |
| Medelluminans, fotot (facit) | 0,447 | 0,447 |
| Medelfel i luminans mot Cycles | 0,257 | 0,127 |

Alla värden är mätta på bilderna i 640 × 360.

**Sett i bild:**
- **Bildutsnittet** stämmer med Cycles: skylten Money Change, gatans böj, lyktorna och skuggbandet tvärs gatan sitter på samma ställen.
- **Puts:** husen är ljusare och färgglada (ljusgrön, röd, gul) där Cycles har beige i skugga. Marken är blågrå gatsten, där Cycles har ljusa hällar. Färgerna kommer från nivåns vertexfärger och slumpas i en annan ordning än i piloten. Det är nivådelens kända avvikelse.
- **Foto:** ligger nära Cycles. Gatan är grå sten, och hjälten har en mjuk kontaktskugga.

## Rättat i skarvarna

1. **Tonmappningen är AgX** (`web/src/main.js`, `applyVariantLight`). Spelet körde ACES, men nivåmanifestet anger AgX, och ljuskartorna är exponerade för AgX.
   - Mätt mot Cycles i pilotposen gav AgX lägre medelfel i båda fasaderna: puts 0,257 mot 0,275 med ACES, foto 0,127 mot 0,139.
   - `?ton=aces` ger den gamla tonmappningen.
2. **Mulet ljus utan sol på figurerna.** I fotovarianten (mulet, `sun: null`) låg puts-solen kvar på figurerna, med hård skugga under en mulen himmel (sett i bild).
   - Nu är solens styrka 0. Himmelsljuset kommer ur manifestets `figures` (hemisphere 3,14).
   - Skuggan faller rakt ned med opacitet 0,22, som en mjuk kontaktskugga.
   - Dimfärgen tas ur `color_mulet` respektive `color_sol`.
3. **Pistolens två riktningar blandades.** Motorn slumpade bland alla 8 filerna i `pistol_shot`.
   - Den väljer nu inom manifestets `groups`, med standard `realistisk` (filerna 1–4). `?pistol=mjuk` ger 5–8.
   - Mätt med 40 dragningar per läge: bara rätt grupps filer.
   - Ändringen ligger i `engine.js`: `groups` i konstruktorn, `setGroup()` och `_pick()`. Buffertarna får filnamnet, eftersom de kommer i den ordning avkodningen blir klar.
4. **Kyrkklockan kom nästan aldrig.** Den låg i slumpen med vikt 10 % och högst en gång per minut.
   - I första helkörningen ringde den inte en enda gång på cirka 200 s speltid (mätt).
   - Nu har den en egen klocka: första slaget 15–30 s in, sedan var 60:e till 90:e sekund, från Storkyrkans torn.
   - Måsarna tog över klockans vikt i slumpen.
5. **Ljudmotorns händelser når `window.__game.events()`.** De har `src: 'audio'` och typerna `play`, `loop`, `event` och `acoustics`, så att testerna ser vad som faktiskt låter. Kontraktet sa att `events()` ska ge både spel- och ljudhändelser.
   - Fynd på vägen: när spelloopen stegas snabbare än realtid fyller rösterna taket på 32. Då nekas `raptor_attack` och `raptor_breath`, eftersom dinosauriernas prioritet är lägre än vapnens.
   - I realtid spelas båda (mätt med en sond).
   - Det är en artefakt av testet, inte av spelet. Därför körs striderna i realtid i testet.
6. **Kameran hamnade inne i husen.** När hjälten vände sig mot en fasad i en 5 m bred gata, hamnade kameran 7 m bakom, alltså inne i huset mitt emot. Då syntes bara fasaden och inte hjälten (sett i bild).
   - Bommen kortas nu till väggen minus 0,4 m, minst 1,6 m, när en husvägg ligger mellan hjälten och kameran (`updateCamera` i `main.js`).
   - Höjden följer bommen, 1,2 + 3,3 · bom/7, så vinkeln blir densamma.
   - Bommen dras in direkt och växer tillbaka mjukt.
   - Pilotposen ger fortfarande (−83,57, 4,5, −3,28) (mätt).
   - Bilden efter rättelsen är `blender/cache/ihop_kamera_mot_fasad.png`.
7. `npm run smoke` pekade på `tests/smoke.mjs`, men filen ligger i `src/tests/`. Det är rättat, och `npm run ihop` är tillagt.
8. `?debug=1` ger nu `window.__dbg.audio` (motorn) och `window.__dbg.dinos`. Bara testerna använder dem.

**Kontrollerat utan ändring:**
- **Koordinatramen:** spelets Storkyrkan (−25,9, 40, −80,5) är räknad ur 59.325733 N 18.070335 E.
- **Skalorna:** dinosaurierna 0,64 / 0,8 / 0,8 ur `speeds.json`.
- **spine_01-korrektionen:** finns i `hero.js`.
- **Ljuskartorna:** intensiteten π · `albedo_scale`.
- **GLB-bilderna:** nivå-GLB:n har inte längre platshållarbilder (69 bilder, alla med `uri`, ingen `bufferView`, mätt). Spelkodens ompackning är därför ofarlig.
- **Musiken** går torr till mastern, utan gatans eko, som musikdelen föreslog.

## Det som inte fungerar eller inte är prövat

- **Ingen människa har spelat eller lyssnat.** Pekarlåset, musvridningen, styrkänslan, mixen och ekots styrka avgör Kim i spelet. Safari, Firefox och iPhone är inte provade.
- **Puts är dubbelt så ljus som Cycles-piloten** (luminans 0,50 mot 0,25, mätt). Skillnaden ligger i husfärgerna och marken, inte i tonmappningen. Med AgX är spelet nära fotots ljushet (0,45). Antingen sänks exponeringen eller så görs nivåns färger mörkare. Det avgörs mot fotot, inte mot piloten, eftersom piloten har andra material.
- **Fotofasaderna ligger cirka 6 m fel** längs Västerlånggatan, så gränder syns målade på väggarna 20, 22 och 26 (kartdelens fynd). `tools/phototex/align.py` behöver bakas om.
- **Stjärnan vid Brunos Bildverkstad är lätt att hitta.** Den ligger 37 m rakt fram från starten, och med frö 1 och 3 sprang hjälten på den på 8 s (mätt). Den gömmer sig inte, vilket strider mot "svår att hitta".
- **Solen på figurerna dämpas inte** i husens skugga i sol-ljuset.
- **T. rex** vänder på stället och går genom väggarna i smala gator.
- **Pekskärmen** är inte byggd.
- **Nivå-GLB:n** är 54 MB och ljuskartorna 32 MB. Det är inte komprimerat.
- **Spela igen** går inte tillbaka till titeln. Kille eller tjej väljs om genom att ladda om sidan. Jag har inte lagt till något val, enligt regeln om inga tillägg.
- **Röstbudgeten:** 32 röster, och dinosauriernas läten har lägre prioritet än vapnen. I en lång salva med många djur kan läten tappas. Det är inte mätt i realtid med fler än fyra djur.

## Filer jag ändrade

- `web/src/main.js`: ljussättningen per variant, tonmappningen, kamerabommen, kyrkklockan, `events()` och `__dbg`
- `web/src/sound.js`: pistolgruppen ur URL:en och `engineEvents()`
- `web/src/audio/engine.js`: filgrupper per ljud
- `web/package.json`: skripten `smoke` och `ihop`
- `web/src/tests/ihop.mjs`: helhetstestet, nytt
- `docs/slice-ihop.md`: den här rapporten

Bilderna ligger i `blender/cache/`: `slice_pilot_puts.png`, `slice_pilot_foto.png`, `ihop_dod.png`, `ihop_vinst.png`, `ihop_kamera_mot_fasad.png` och `ihop_result.json`.

Röktestet (`npm run smoke`) går också igenom efter ändringarna: 12 av 12 och 0 konsolfel (mätt 00.50). `npm run build` går igenom (mätt).
