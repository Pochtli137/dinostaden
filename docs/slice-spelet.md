# Provsträckan: spelkoden (2026-10-29)

Del: spelkod. Ingen commit, ingen deploy.

## Starta

```
cd web
npm install          # bara första gången: three 0.172.0 och vite 6.4.5, fastlåsta
npm run dev          # http://127.0.0.1:5173, bara loopback, strictPort
```

Röktestet körs med servern igång: `npm run smoke` (eller `node src/tests/smoke.mjs`). Det tar cirka en minut och sparar skärmbilder i `blender/cache/spel_*.png`.

**Styrning:**
- WASD (eller pilarna) springer relativt kameran, och Shift sprintar.
- Musen vrider. Första klicket låser pekaren, och höger musknapp vrider utan lås.
- Klick eller hållen vänsterknapp skjuter.
- F växlar fasad, M byter musik och E slår ekot av och på.
- På titeln väljer man med musen, ← → och Enter, eller med T och K.

**URL-parametrar:** `?fasad=foto&musik=<id>&eko=0&hjalte=tjej&seed=1`. Med `hjalte` hoppar spelet över titeln. Utöver kontraktet finns tre parametrar:
- `ton=agx` använder AgX i stället för ACES.
- `exponering=<tal>` tvingar fram en exponering.
- `debug=1` lägger scenen på `window.__dbg`.

## Filer

| Fil | Gör |
|---|---|
| `web/index.html`, `web/src/style.css` | Sidan: titel, de två valknapparna under figurerna, krediter, hörntext, vinjett, Försök igen och vinstskärmen |
| `web/src/main.js` | Laddning, titel, spelloop, kamera, pistol, stjärnan, hot, världsljud, Kims växlar och `window.__game` |
| `web/src/level.js` | Nivå-GLB med varianter och ljuskartor, eller lådor ur nivåfilens väggar, ditherhålet och skuggfångaren |
| `web/src/nav.js` | Navrutnätet ur `nav.png`, avståndsfält, siktlinje och kollision cirkel mot segment |
| `web/src/hero.js` | Hjälten: rörelse, lagrade klipp, siktvridning, hälsa, träff och död |
| `web/src/dinos.js` | Dinosaurierna: vandring, upptäckt, jakt, attack, triceratopsens rusning, skada, död och återkomst |
| `web/src/anim.js` | Fotisättningar mätta ur klippen, så att stegljuden hamnar där foten tar i |
| `web/src/fx.js` | Mynningsflamma, spårljus, gnistor, damm, blod och målringen |
| `web/src/sound.js` | Bryggan till `audio/engine.js`. Motorn importeras dynamiskt, och saknas den används en tyst stubbe. Alla anrop loggas som händelser |
| `web/src/tests/smoke.mjs` | Röktestet |

## Hur kontraktet läses

**Nivån.** `level/manifest.json` läses som `blender/level_slice.py` skriver den:
- `variants.<v>.default_lighting` och `lighting.<l>.sun` ger solens riktning, färg och styrka.
- `lightmaps.maps[]` ger en ljuskarta per mesh. Regeln är samma ljussättning och variant, annars variant null. Kartan är EXR i halvflyttal på `TEXCOORD_1`, och raderna vänds genom uv-transformen.
- Intensiteten är π · `albedo_scale`.
- `materials.envmap` (glas) får envMap.
- `fog` ger dimman: färg, 30 m och 75 m.
- `credits` ger fotograferna till kreditraden.

Ytor med ljuskarta får inget realtidsljus. Shadern stänger av direktljus, ambient och himmel och låter bara ljuskartan lysa. Den vägen är provad med en påhittad ljuskarta på 27 meshar: inga shaderfel. Bilden ligger i scratchpad och sparades inte. Fasadväxlingen byter både synliga noder (`userData.variant`) och ljuskarta, eftersom marken har en karta per variant.

**Fallbacken** utan GLB är plattor längs nivåfilens 69 väggar, 9 till 15 m höga, i Gamla stan-färger, med Poly Havens puts och plattor. Den fungerade innan nivån kom.

**Klippen.** Benen spelar `<idle|walk|jog|sprint>_lower`. Blandningen följer den uppmätta farten, och timeScale är fart delat med markfarten i `speeds.json`. Överkroppen spelar samma klipp `_upper`, eller `pistol_aim_upper` och `pistol_shoot_upper` med timeScale 1,65. Därefter görs bäckenkorrektionen ur `docs/slice-animationer.md` och en vridning av spine_01 mot målet, högst 75°. Hela kroppen vrids om målet ligger längre åt sidan än så. Klippen `hit`, `death` och `pickup` läggs över hela kroppen.

**Ljudet.** Alla 42 namn i ljudlistan anropas (räknat: grep i `src/` mot `sfx/manifest.json`). Motorns `event()` spelar själv `ui_select`, `ui_start` och `star_pickup` och sköter stingers och musikstart, så spelet spelar dem inte en gång till. Loopar som begärs innan ljudet är upplåst kommer tillbaka som döda attrapper. Spelet frågar därför om dem en gång i sekunden.

## Kontroller (domare: röktest, mätning, bilder)

**Röktestet** (`npm run smoke`, mätt 2026-10-29 00:2x, headless Chrome med Metal, 1280 × 720): 12 av 12 kontroller går igenom.

| Kontroll | Utfall (mätt) |
|---|---|
| Titeln visas | ja, 0,8 till 2,9 s (cache) |
| Hjälte vald med Enter | tjej |
| Gick 10 s | 36,6 m och 13 till 14 steg hörda. Med frö 1 springer hjälten rakt på stjärnan vid Brunos Bildverkstad, och testet trycker då Spela igen och fortsätter |
| Raptor skjuten till döds | 3 skott på 0,75 s, alltså 4 skott/s och 3 skott per raptor |
| Hjälten dör | efter 18 s speltid med tre raptorer bredvid sig |
| Försök igen | fas play, hälsa 100 |
| Stjärnan ligger kvar efter döden | samma gömställe före och efter |
| Stjärnan plockas upp | vinstskärmen säger "Den låg vid Runstenen U 53 (Upplands runinskrifter 53)." |
| Spela igen | ny stjärna på ett annat gömställe |
| F, E och M | fasad foto, eko av, musik hybrid |
| Pilotposen | kameran står i (−83,566, 4,5, −3,278), fov 50, 16:9 |
| Konsolfel | 0 |

**renderer.info** i pilotposen med nivå-GLB:n från 00:07 (mätt): 238 ritanrop, 0,9 till 1,5 miljoner trianglar beroende på vy, 108 texturer och 38 shaderprogram. Spelloopen utan rendering tar 0,17 ms per steg (mätt: 360 steg på 61 ms). Bildfrekvensen på riktig GPU har jag inte mätt.

**Pilotposen räknad:**
- Kameran står 7 m bakom (−80,53, 3,03) längs kurs 154,3°: (−80,53 − 7 · sin 154,3°, 3,03 + 7 · cos 154,3°) = (−83,566, −3,278).
- Det är exakt vad `pose('pilot')` ger (mätt).
- Bildutsnittet stämmer med `pilot_vasterlanggatan_blender.png`. Skylten Money Change, gatans böj och lyktorna sitter på samma ställen (sett i bilderna).

**Dinosauriernas beteende** (mätt med `step()` i headless, skripten låg i scratchpad):
- **Triceratopsen** 15 m bort med fri sikt: bellow vid 0,6 s, snort, rusning vid 1,35 s och träff på hjälten vid 2,57 s.
- **Raptorn runt hörnet:** hjälten flyttas från Västerlånggatan upp Kåkbrinken till Prästgatan. Raptorn följer via avståndsfältet, från 19,4 m till 1,2 m på 4,5 s, och biter (12 per bett).
- **T. rex** stannar vid Kåkbrinkens mynning, 15 m från hjälten, och väntar. Dess navbit (radie 1,6 m) finns inte i gränden.
- **Ingen fastnar:** fyra dinosaurier jagade i 40 s och utlöste losskrapningen en gång. Före rättelsen var det 147 gånger, eftersom tröskeln låg över raptorns gångfart.
- **Kvar:** en raptor bakom en triceratops i Kåkbrinken (3,1 m bred) kommer inte förbi. Den står kvar bakom tills triceratopsen flyttar sig.

**Bilder** att titta på, alla 1280 × 720 i `blender/cache/`:
- `spel_titel.png`
- `spel_spring.png`
- `spel_skott.png`
- `spel_dod.png`
- `spel_vinst.png`
- `spel_pilot_puts.png` och `spel_pilot_foto.png` (röktestets)
- `spel_pilot_puts_tex.png` och `spel_pilot_foto_tex.png`
- `spel_kakbrinken.png`
- `spel_stjarna_nara.png`
- `spel_jakt.png`

Jämförelsen mot Cycles-bilderna `pilot_vasterlanggatan_blender.png` och `pilot_vasterlanggatan_blender_photo.png` görs bäst efter att nivådelen bakat ljuskartorna. Klockan 00:25 var `lightmaps.maps` tom.

## Egna val (gissat, inte i reglerna)

- **Triceratopsen** gör 25 i skada per träff. Reglerna anger bara fart och tålighet.
- **Räckvidd:** raptorn biter när huvudet är inom 1,0 m från hjälten och T. rex inom 1,6 m. Huvudet räknas som 85 % av modellens längd framåt.
- **Ett skott hörs 25 m:** en vandrande dinosaurie inom det avståndet kommer och letar. Utan det står de stilla när hjälten skjuter i en gränd utan fri sikt.
- **Kollision mellan dinosaurierna** är mjuk, med 80 % av summan av navradierna.
- **Låsningen** når 40 m. Står en dinosaurie närmare än sin radie plus 0,6 m låses den oavsett vinkel.
- **Hotnivån:** jagad ger 0,45 till 0,85 beroende på avstånd, och attack eller närmare än 4 m ger 1. Nivån stiger med λ = 5/s och sjunker 0,1 per sekund.
- **Världsljuden** kommer var tredje till nionde sekund från 6 till 22 m bort och 6 till 14 m upp. Kyrkklockan ringer högst en gång per minut från Storkyrkans torn, cirka 80 m norrut (räknat ur OSM-koordinaten 59.325733, 18.070335 i TODO.md).
- **Kameran skakar lätt** vid T. rex-steg, triceratopsens smäll mot vägg och när hjälten blir träffad. Ta bort det om det känns som ett tillägg.
- **Ljuset:** utan bakade ljuskartor används exponering 1. Manifestets 1,866 hör till ljuskartorna, och med realtidsljus blir allt vitt (sett i bild).

## Avvikelser som andra delar måste känna till

1. **Nivå-GLB:n.** Bilderna i GLB:n har både `uri` (den riktiga webp-filen) och `bufferView` (en platshållare på 1 × 1 px, 44 byte, mätt). Det bryter mot glTF-specen, och three.js väljer `bufferView`, så alla texturer blev 1 × 1. Spelet packar därför om GLB:n i webbläsaren och tar bort `bufferView` där `uri` finns (`loadGlbPreferUri` i `level.js`). Nivådelen bör välja det ena eller det andra.
2. **Tonmappningen:** kontraktet säger ACES, men nivåmanifestet säger AgX med exponering 1,866. Spelet kör ACES och tar exponeringen ur manifestet när ljuskartorna finns. `?ton=agx` visar nivådelens val. Vilket som stämmer mot Cycles avgörs i bild när ljuskartorna finns.
3. **Putsvarianten är vit** i Three.js: `plaster` har vit grundfärg, en grå detaljtextur och ingen `COLOR_0` (mätt i webbläsaren). I Cycles-bilden har husen färg. Färgen saknas alltså i GLB:n, eller så ska den komma med ljuskartan.
4. **GLB:n är 137 MB** (mätt 00:07, 49 MB klockan 00:00). Det är tungt att ladda även lokalt.
5. Nivåfilens `spawn.dinos` har 5 dinosaurier: 3 raptorer, 1 T. rex och 1 triceratops. Reglerna i TODO.md säger 8, 2 och 2 för hela kartan. Spelet tar nivåfilens.

## Inte gjort

- **Pekskärm:** joystick, dragning och skjutknapp finns i spelreglerna men inte i uppdraget.
- **Solen dämpas inte i skugga.** Spelreglerna vill att solen på figurerna ska dämpas när de står i husens skugga. Det kräver ett uppslag i ljuskartan eller en stråle mot husen.
- **Ingen har lyssnat** eller spelat med mus i en riktig webbläsare. Pekarlåset och musvridningen är inte provade headless. Kim avgör styrkänslan, ljudet och fasaden i spelet.
- **T. rex vänder inte på torg.** Den vänder på stället, och i 5 m breda gator går huvud och svans genom väggarna, enligt animationsrapporten.
