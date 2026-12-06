# Hela Gamla stan: strömningen i spelet (2026-10-29)

`?stad=hela` laddar hela Stadsholmen genom `web/src/city.js`. Utan parametern laddas provsträckan som förut. Kartan står i `docs/stan-karta.md` och bygget i `docs/stan-bygget.md`.

Märkning: **mätt** (min körning, headless Chrome på M3 Max med Metal), **räknat**, **sett**, **inte provat**.

## Hur spelet väljer nivå

`level.js` har fått `loadLevel(renderer, envTex)`: med `?stad=hela` ger den en `CityLevel`, annars provsträckans `Level`. `main.js` anropar ännu `new Level().load(...)`. Ihopkopplingen byter till `loadLevel` (se nedan) och gör ön till standard.

## `CityLevel` (`web/src/city.js`)

`CityLevel` ärver provsträckans `Level`, så API:t är detsamma: `group`, `data` (nivåfilen), `nav`, `manifest`, `interiors`, `interiorAt`, `setInside`, `update(dt)`, `isCutAway`, `setFacade`, `lighting`, `sunDir`, `bakedCount`, `hasVariants`, `lightmapped`, `star_spots` och `spawn` i `data`. Nytt:

| | |
|---|---|
| `setFocus(x, z, cx, cz)` | hjälten och kameran. Utan den strömmar nivån runt kameran som den ser i varje ruta |
| `streetWallsNear(x, z, r)` | gatufasaderna inom r som `[x1, z1, x2, z2]`, för ljudmotorn. 326 väggar och 31 µs för 60 m vid starten (mätt) |
| `spawnsNear('dinos' \| 'people', x, z, r)` | spawnzonerna inom r |
| `tiles`, `tileState()`, `stats` | delarnas läge och mätvärden |

**Strömningen:**
- Delar inom 150 m från hjälten eller kameran laddas, närmast först och högst två åt gången. Delar längre bort än 220 m släpps, och deras geometri, material och ljuskartor frigörs. Delade texturer blir kvar.
- **Före titeln** laddas bara delarna inom 35 m från starten. Det blir fyra delar.
- **Utan hack:** meshopt avkodas i två web workers, och bilderna avkodas utanför huvudtråden (`ImageBitmap`). Shaderprogrammen kompileras med `compileAsync`. Ljuskartorna laddas upp en per ruta och meshen visas tre per ruta, och först när en del syns helt göms dess silhuett.
- Nivån driver detta själv med en egen `requestAnimationFrame`-slinga, eftersom spelet inte anropar `level.update` på titelskärmen. `update(dt)` tonar bara bortskärningen, som i provsträckan.
- **Silhuetten** visar varje hus som ett block med tak och kulör, en nod per del, tills delen är laddad. Därför är horisonten aldrig tom. Vattnet är ett plan 1,35 m under gatan. Ingen dimma sedan 2026-11-22 (avsnittet nedan); förut låg den på 60 till 210 m och dolde var delarna kom och gick.
- **Rummen** ritas bara när kameran är inom 30 m från deras del, eller när huset är bortskuret. De syns bara genom dörrarna, och de var hälften av ritanropen.
- **Ljuskartorna** är 8-bitars sRGB-texturer på kanal 1 med intensiteten π · albedo_scale · skala. Valet per fasad görs som i provsträckan ur nodens extras.

**Navigeringen (`CityNav`):**
- Ett fönster på 320 × 320 m (1 280 × 1 280 rutor) över öns rutnät. Hela rutnätet på 9,2 miljoner byte ligger i minnet, och fönstret kopieras ur det.
- Fönstret flyttas per axel när hjälten kommer närmare än 120 m från en kant som inte är öns. På promenaden nedan flyttades det 29 gånger på 1 500 m (mätt). `nav.gen` räknar flyttarna: index och fält från före en flytt pekar fel efteråt.
- `nav.comp` räknas först när någon frågar, per fönster.
- `field()` är begränsad till 520 steg (cirka 130 m). Tiden är 4,6 ms för raptorns bit och 6,6 ms för hjältens i ett fönster med 1,6 miljoner rutor (mätt).
- Väggarna (5 187 plus 153 bitar kajkant) ligger i ett rutnät med 4 m rutor. `los`, `ray` och `collide` går bara igenom rutorna längs linjen eller runt cirkeln.

## Mätt

**Väggarna mot rå kraft** (`node tools/slice/city_api.mjs`): 0 av 3 000 siktlinjer och 0 av 3 000 strålar skiljer sig från en genomgång av alla väggar, och 0 av 2 000 knuffar skiljer sig mer än 2 cm. Tid per anrop:

| | Tid |
|---|---|
| `collide` | 0,44 µs |
| `los` på 30 m | 0,33 µs (alla väggar: 5,7 µs) |
| `ray` på 7 m | 0,54 µs |
| `interiorAt` | 0,24 µs, och 100 av 100 rum hittas 1,5 m innanför dörren |

**Tio platser** (`node tools/slice/city_shots.mjs`, Resident Evil 4-höjd: 2,6 m bakom, 0,6 m höger, 1,75 m upp, skattad ur `docs/re4-kamera.md`). Kontaktark: `scratchpad/stan/stad/kontakt_10_platser.png`. Sett:

| Plats | Delar visade | Ritanrop | Trianglar | Sett |
|---|---|---|---|---|
| Stortorget | 30 | 1 125 | 2,14 M | västra raden med portar, skyltar och lyktor |
| Järntorget | 28 | 164 | 0,39 M | kameran står i ett husknut, torget syns till höger |
| Mårten Trotzigs gränd | 29 | 754 | 1,46 M | mynningen, gränden in mellan husen |
| Österlånggatan | 32 | 697 | 1,39 M | gatan med gavlar i fonden |
| Skeppsbron | 20 | 200 | 0,50 M | kajen är mycket stor och tom: OSM:s ö omfattar hela den öppna ytan |
| Slottsbacken | 25 | 111 | 1,01 M | Slottets fasad |
| Storkyrkoskolan inne | 27 | 680 | 1,67 M | kapprummet ovanifrån, huset bortskuret |
| Köpmangatan | 29 | 718 | 1,57 M | gatan mot Köpmantorget |
| Prästgatan | 29 | 773 | 1,66 M | smal gränd, mörka fasader |
| Kornhamnstorg | 27 | 278 | 0,55 M | stor öppen yta mot Slussen, två hus på avstånd |

**Promenaden** (`node tools/slice/city_walk.mjs 7,5`): 1 500 m genom Stortorget, Köpmangatan, Slottsbacken, Skeppsbron, Österlånggatan, Järntorget, Kornhamnstorg och Prästgatan, i 7,5 m/s och realtid, 200 s och 12 001 rutor. Varje ruta gör det spelet gör mot väggarna: `collide`, fem siktlinjer och tre kamerastrålar. Var 0,3 s räknas ett raptorfält.

| | Mätt |
|---|---|
| Tid mellan rutor | median 16,7 ms, p99 18,6 ms, max 43,5 ms; 4 rutor över 33 ms, 0 över 50 ms |
| CPU per ruta (update och render) | median 3,9 ms, p99 9,5 ms, max 11,8 ms |
| Navigeringen per ruta | p95 3,1 ms (då med fält), max 7,1 ms |
| Ritanrop | median 703, max 1 495 |
| Trianglar | median 1,41 M, max 2,59 M |
| Delar laddade och släppta | 118 och 80, 214 MB nedladdat |
| Laddning per del, hämtning till klar | median 27 ms, max 89 ms (lokal server) |

Innan ljuskartorna skalades ner till 2048 px gav Slottets två kartor på 4096 px två rutor på 110 ms, på samma ställe i två promenader. Bildrutor var 100:e meter: `scratchpad/stan/stad/kontakt_promenad.png`. Sett: hus längs hela vägen, inga hål och ingen saknad del i bild.

**Laddning med 50 Mbit/s** (`node tools/slice/city_load.mjs`, Chrome DevTools-strypning, 20 ms latens, cache av):

| | Tid | Nedladdat |
|---|---|---|
| Ön, tills nivån är klar för titeln (4 delar) | 3,9 s | 17,8 MB från ön: delarna 11,7, ljuskartorna 2,9, `city.json`, `nav.png`, manifest, silhuett och texturer 3,2. Dessutom 2,3 MB okomprimerad kod från utvecklingsservern |
| Ön, alla delar inom 150 m från starten | 15,5 s | 77 MB |
| Spelet som det är (provsträckan) till titeln | 24,9 s | 145,5 MB: nivån 92,9, figurer och folk 20,8, ljud 28,0, kod 3,8 |

Med ön blir spelet före titeln provsträckans siffra utan dess nivå plus öns del: 3,8 + 20,8 + 28,0 + 17,8 = 70 MB, cirka 11 s med 50 Mbit/s (räknat). Öns egen del ligger under målet på 30 MB. Resten är ljudet och figurerna, och de hör inte till mig. Hela ön på disk är 139 MB.

## Kör

```
cd web && npx vite --host 127.0.0.1 --port 5192 --strictPort
# http://127.0.0.1:5192/tests/level.html?stad=hela&plats=stortorget   (plats: stortorget, jarntorget, trotzig,
#   osterlanggatan, skeppsbron, slottsbacken, storkyrkoskolan, kopmangatan, prastgatan, kornhamnstorg, vasterlanggatan;
#   &kamera=spel för provsträckans kamera, &facade=foto, &inside=<rum-id>)
node tools/slice/city_shots.mjs                # de tio platserna
node tools/slice/city_walk.mjs 7.5             # promenaden
node tools/slice/city_load.mjs                 # laddningen med 50 Mbit/s
node tools/slice/city_api.mjs                  # väggarna mot rå kraft, tider, rum, spawn
```

## Ihopkopplingen (main.js, people.js, sound.js, inte mina filer)

1. `import { ..., loadLevel } from './level.js'` och `level = await loadLevel(renderer, envTex)`.
2. Varje ruta: `if (level.setFocus && hero) level.setFocus(hero.pos.x, hero.pos.z, camera.position.x, camera.position.z)`.
3. `updateFields`: räkna om fälten direkt när `nav.gen` har ändrats.
4. `people.js`: töm fältcachen och personernas fält när `nav.gen` ändras, och ha högst 16 fält i cachen i staden (3,3 MB styck). Vägpunkterna räknas en gång vid start, inom det första fönstret.
5. Ljudet: `sound.load` med `level.streetWallsNear(start, 70)` i stället för öns 2 526 fasader, och ladda om dem efter 40 m. `facadePoint` med `streetWallsNear(hjälten, 18)`.
6. Spawn: `spawn.dinos` är de fem närmast starten, så spelet startar som förut. Aktivera zoner ur `spawnsNear('dinos', hjälten, 120)` och skicka tillbaka dinosaurier längre bort än 160 m som inte jagar.
7. Kamerans voxelproxy byggs i dag över hela fönstret (72 MB), och den byggs om vid varje ändrat antal meshar, alltså vid varje laddad eller släppt del. I staden bör den byggas över 96 × 96 m runt hjälten ur delarna inom 60 m.

Exakt kod står i agentens svar till ihopkopplingen.

## Ingen dimma (2026-11-22)

Kim 2026-11-22: "ta bort all dimma". Scenen har ingen `scene.fog` längre (`game/render.js`), och manifestens `fog` är borta (`city/`, `regions/skeppsholmen/`, och `tools/slice/build_city_tiles.py`, `tools/regions/build_testo.py` skriver den inte). Det som dimman gjorde görs nu så här:

- **Delarna som kommer och går** tonas mot sin silhuett med samma 4 x 4 Bayer-mönster åt båda hållen (`level.js` `addDitherHole`: `uTileFade`, `uFadeInv`; `city.js` `_fade`, `_fadeStep`, `FADE_S` 0,6 s). En del som laddats längre bort än `FADE_NEAR` (80 m) ritas osynlig medan meshen visas en i taget och tonas sedan in över sitt block; en del som släpps bortom `DROP_R` tonas ut i blocket innan den rivs. Närmare (starten, en teleport) syns den direkt. Silhuettblocket får under tiden en kopia av silhuettens material (samma program). Värdena sitter som egna egenskaper på materialen (`mat.tileFade`), inte i `userData`: `material.clone()` kopierar `userData` som en JSON-ögonblicksbild, och en klon med en fryst nolla gjorde en dels väggar osynliga för gott (sett i första körningen, rättat).
- **Radierna** är oförändrade: `LOAD_R` 150 m, `DROP_R` 220 m. Nedladdningen är densamma.
- **Kamerans bortre plan** är 4 km från början (`render.js`), inte 400 m tills kulissen kommit: utan dimma skars silhuetten av i bild.
- **Kulissen och vattnet** har en svag ljusning på kilometers håll kvar mot luftens färg (`look.js` `AIR`, som himlens horisont också går mot och som skymningen mörkar): `backdrop.json` `haze` start 1 000 m, längd 6 000 m, max 0,5 (förut 20, 800, 0,88), alltså 0 inom en kilometer, 8 % vid 2 km, 20 % vid 4 km. Horisontringens bakade dis (`horizon.webp`:s alfa) skalas med max / `baked_max`. Vattnet tar kulissens värden när den laddats. `?dis=0,1,0` tar bort det helt för jämförelse.
- `tests/*.html` som sätter en egen `scene.fog` gör det fortfarande; spelet läser den inte.

## Inte provat eller öppet

- Spelet med ön: main.js är inte ihopkopplat. Allt ovan är mätt i `tests/level.html`, utan figurer, skuggor från figurer och ljud.
- Riktig GPU utanför M3 Max, Safari, Firefox och iPhone. 700 till 1 500 ritanrop och upp till 2,6 M trianglar är tungt för en svagare dator.
- Grafikminnet är inte mätt, bara räknat ur manifestet. 29 till 39 delar är laddade samtidigt på promenaden. Deras ljuskartor tar i snitt cirka 440 MB som RGBA8 med mipmaps, och hela öns ljuskartor 1,4 GB. Atlaserna fylls bara till cirka 30 %, så de är stora för sina 10 px/m. Det är för mycket för en svagare dator. Med `LM_MAX` i `tools/slice/build_city_tiles.py` satt till 1024 och `--post-only` (2 minuter, ingen ny bakning) blir det ungefär en fjärdedel, men skuggorna blir mjukare. Det är inte provat.
- Ingen människa har gått på ön.
