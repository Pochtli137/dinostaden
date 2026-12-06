# Provsträckan Västerlånggatan

Slutkontroll 2026-10-29, 02.05 till 02.25. Jag har inte byggt något av det här. Märkning: **mätt** (min körning i natt), **räknat**, **gissat**, **från rapport** (en annan dels siffra som jag inte har mätt om).

## Vad det är

En spelbar bit av Dinostaden i Three.js, bara lokalt:
- **Var:** Västerlånggatan från pilotposen söderut till Skräddargränd, Kåkbrinken och Prästgatan.
- **Byggt ur:** OSM med 84 hus. 31 av väggarna har Mapillary-foton i bottenvåningen.
- **Gömställen:** fem verkliga platser, där stjärnan slumpas.
- **Dinosaurier:** fem, alltså tre raptorer, en T. rex och en triceratops. Spelreglerna säger 8, 2 och 2.
- **Ljud:** 42 ljudnamn och fyra musikkandidater som följer hotet. Ekot räknas ur gatans bredd där man står.

Det finns ingen pekskärmsstyrning och ingen deploy.

## Starta

```
cd ~/Projects/dinostaden/web
npm install      # bara första gången
npm run dev      # http://127.0.0.1:5173, bara loopback
```

Öppna http://127.0.0.1:5173 i Chrome. Välj tjej eller kille med musen, med ← → och Enter, eller med T eller K. Stäng servern med Ctrl+C.

| Tangent | Gör |
|---|---|
| WASD, Shift | springa, sprinta |
| mus, vänsterknapp | vrida (första klicket låser pekaren), skjuta |
| F | fasad: puts eller foto |
| M | nästa musikkandidat: dovregubben, hybrid, macleod, synth |
| E | ekot av och på |

| URL-parameter | Gör |
|---|---|
| `fasad=foto` | startar i fotofasaden |
| `musik=<id>` | startar med en viss kandidat |
| `eko=0` | startar utan eko |
| `hjalte=tjej` eller `kille` | hoppar över titeln |
| `pistol=mjuk` | barnvänligare skott (standard är realistisk) |
| `ton=aces` | den gamla tonmappningen |
| `exponering=<tal>` | sätter exponeringen för hand |
| `seed=<tal>` | låser slumpen, till exempel stjärnans plats |
| `debug=1` | `window.__dbg`, bara för testerna |

Testerna körs med servern igång: `npm run smoke` (12 kontroller) och `npm run ihop` (18 kontroller, hela förloppet).

## Vad Kim väljer, och var

| Val | I spelet | Utanför spelet |
|---|---|---|
| **Fasaden:** puts eller foto | F | `blender/cache/slice_run_puts.mp4` och `slice_run_foto.mp4`, jämförelsebladet `blender/cache/slice_compare.png` |
| **Musiken:** dovregubben (standard), hybrid, macleod, synth | M | `web/provlyssning/musik.html` (dra i hotnivån), och `demo.wav` per kandidat i `web/public/assets/audio/music/<id>/`, 60 s där hotet går 0, 0,5, 1, 0 |
| **Ljudvarianterna** | | `web/provlyssning/ljud.html`. Varje ljud har numrerade varianter. Säg namn och nummer på det som ska bort. |
| **Ekot:** på eller av, och hur starkt | E | `web/public/assets/audio/demo/eko_<plats>_torr.wav` och `_vat.wav` (Västerlånggatan, Kåkbrinken, korsningen), `rattad_*_torr/vat.wav` (skott i pilotposen och Kåkbrinken, T. rex runt hörnet) |
| **Pistolens ljud:** realistisk eller mjuk | `?pistol=mjuk` | |
| **Svårighetsgraden** | spela | Rättningen gjorde att raptorerna biter enligt reglerna. Botarna dör nu 0 till 18 gånger per körning, mot 0 till 4 förut (från rapport). |

Sidorna ligger under Vite-servern: http://127.0.0.1:5173/provlyssning/musik.html och http://127.0.0.1:5173/provlyssning/ljud.html. Wav-filerna öppnas direkt i Finder.

## Slutkontrollens körning (mätt 02.05 till 02.20)

**Domare:** `web/src/tests/ihop.mjs` och `smoke.mjs` i headless Chrome (Metal, 1280 × 720, utan video), mina sonder i scratchpad, `web/tests/acoustics.html` utan att skriva filer, och bilderna.

| Kontroll | Utfall |
|---|---|
| `npm run ihop` | 17 av 18. Titel, välj tjej, springa, raptor skjuten (3 skott), triceratops, bli dödad, Försök igen med stjärnan kvar, M genom alla fyra, F åt båda hållen, E i gata och gränd, välj kille, hitta stjärnan och vinna. Alla 42 ljudnamn spelades av motorn, `missing` var tom, inga NaN, inga konsolfel och inga 404. |
| Det som föll i ihop | **T. rex.** Hjälten dog efter 11 av 20 skott. Hon gick in i striden med cirka 41 i hälsa efter triceratopsen, eftersom testet bara väntar 6,7 s. Felet ligger i testets ordning, och testet behöver vänta tills hälsan är full. |
| Min T. rex-sond, full hälsa, skjuter direkt | 6 av 6 dödade med 20 skott på 5,2 s. På 14 och 20 m får hjälten ett bett och har 65 kvar. På 30 m får hon inget bett. |
| `npm run smoke` | 12 av 12. Pilotposen är kameran (−83,566; 4,5; −3,278) med fov 50. |
| `ljud.html`, `musik.html`, `krediter.html` | laddar utan sidfel. krediter.html har ett 404 i konsolen (gissat: favicon) |
| Vite utanför `web/` | `/@fs/…/dinostaden/.env` ger 403, och `/../.env` ger index.html. `.env` serveras inte. |

**Ekot** (acoustics.html, mätt):

| Plats | 2w/c | Starkaste period | Topp vid 2w/c | Fladder över efterklang 50 till 150 ms |
|---|---|---|---|---|
| Västerlånggatan | 31,0 ms | 21,3 ms | ja, 45 % av den starkaste | +30,1 dB |
| Västerlånggatan, mitten | 31,0 ms | 15,5 ms | ja, 87 % | +30,1 dB |
| Kåkbrinken | 18,4 ms | 12,0 ms | ja, 46 % | +8,6 dB |
| öppen yta | 30,0 ms | 16,3 ms | ja, 57 % | +27,3 dB |
| korsningen | 22,3 ms | 7,8 ms | nej | gäller inte |

Fladdret vid gatans egen bredd finns alltså på fyra av fem platser, inom 1 % av 2w/c, och det ligger klart över efterklangen. Det är ändå inte den starkaste perioden någonstans. Testsidans ursprungliga kriterium (`flutter.pass`) faller därför på alla fem platserna, och det är bara rättningens nya kriterium (`masking`) som går igenom. Om gränden och gatan låter olika nog avgör örat, inte måttet.

## Nya fel som slutkontrollen hittade

1. **Hjälten blir överexponerad i spelet.** Tjejens korallfärgade jacka blir laxbeige i puts och nästan hudfärgad i foto. Mätt i pilotposen på jackan (RGB):
   - Cycles: (126, 42, 18)
   - spelet, puts: (192, 110, 81)
   - spelet, foto: (240, 171, 143)

   Syns också i `blender/cache/ihop_dod.png`. Gissad orsak: nivåns exponering (1,53 i puts och 2,83 i foto) gäller även figurerna, som har eget realtidsljus.
2. **Kameran krockar inte med lyktor, skyltar och markiser.** Den hålls borta från väggarna, men inte från det som hänger på dem på 4,5 m höjd. Vid gömställena var bilden helt eller delvis skymd i 3 av 12 vinklar, och hjälten syntes inte: Kryp In 180° och 270° och runstenen 270°. Vinstbilden vid Sol Art täcks till halva av en lykta (mätt, sett i bild). Bilder: `blender/cache/slutkontroll_gomstallen.jpg` och `ihop_vinst.png`.
3. **Titelns hjälprad ligger över krediteringen.** Mätt i DOM:en:
   - 1280 × 720: 14 px överlapp
   - 390 × 844: överlapp
   - 1440 × 900: ingen

   Bild: `blender/cache/slutkontroll_titel.png`.
4. **`ihop.mjs` har kvar en T. rex-kontroll som faller.** Se ovan. Den behöver vänta på full hälsa.
5. **Gamla filer ligger kvar.** `web/public/assets/level.json` och `nav.png` är rutnätsstadens och committade, men inget i spelet läser dem längre.

## Kvar från domarna (från rättningsrapporten, inte omprövat)

- **Fotovarianten (M5):** väggar utan foto blir släta skivor utan fönster. Syns i `slice_run_foto.jpg` från 10 s.
- **Fotofasaderna** ligger cirka 6 m fel längs gatan, så gränder syns målade på väggarna 20, 22 och 26. `align.py` måste göras om (m6).
- **Puts:**
  - Puts är fortfarande ljusare än Cycles: medelluminans 0,47 mot 0,25. Fotot har 0,45.
  - Skyltfönstren lyser platt (M7).
  - Det finns en söm i marken (m1) och strimmor på blecken (m2).
- **Runstenen U 53** finns inte som geometri. Ledtråden nämner den.
- **Ljudet runt hörn** är riktningslöst (LJ-2).
- **Dinosaurierna:**
  - Fotglidningen är inte mätt om (SP-5).
  - T. rex vänder på stället (från rapport, ihop).
- **Spårljuset:** domarens mått räknar från mynningen och ger fortfarande 2 träffar genom husknutar (SP-7).
- **Solen** dämpas inte på figurerna i husens skugga.
- **Spela igen** går inte tillbaka till titeln.
- **Storleken:** nivå-GLB:n är 54 MB och ljuskartorna 32 MB, okomprimerade.

## Vad som inte är prövat

- **Ingen människa har spelat eller lyssnat.** Det gäller styrkänslan, pekarlåset, mixen, musiken och hur starkt ekot är. Allt ljud är mätt med verktyg, och ingen agent kan höra.
- **Webbläsare:** Safari, Firefox och iPhone är inte provade. Pekskärmen är inte byggd.
- **Prestanda** på en vanlig dator och på mobil.
- **Bildfrekvensen:** spelet stegas med fasta steg i testerna, och den är inte mätt.

## Nästa steg

1. **Kim spelar i tio minuter med ljud på** och väljer fasad, musik, eko och pistolljud. Säg också om spelet är för svårt.
2. **Små spelkodsfel före nästa genomspelning:**
   - hjältens exponering
   - kamerans krock mot lyktor, skyltar och markiser
   - titelns överlapp
   - T. rex-ordningen i `ihop.mjs`
3. **Efter fasadvalet:**
   - Foto: M5, ny `align.py` och marken ur fotona, i den ordningen.
   - Puts: färgerna och materialen mot fotot.
4. **Domarnas skript** ligger i `blender/cache/slice_domare_skript/`, som är gitignorerat. Flytta dem till `tools/slice/domare/` och committa dem. De är regressionstestet för nästa gata.
5. **Före Vercel och före en remote:**
   - Komprimera nivån (meshopt eller Draco, KTX2 för ljuskartorna).
   - Ta ställning till Git LFS. Det är inte installerat.

Det större målet är att hela Gamla stan byggs gata för gata med samma kedja: OSM, nivå, ljuskartor, akustik och domarskript. Provsträckan är mallen för det.
