# Gatuskyltar, husnummer och butiksskyltar på hela ön: bygget (2026-10-29)

Kim 2026-10-29: "vi vill ha HELA gamla stan. Som gamla stan ser ut! Ge oss gatuskyltar." Det här är bygget efter specen i `docs/stan-skyltar.md` (skyltforskaren) och `docs/stan-utseende.md` avsnitt 5 (den gröna skylten vid Gåsgränd). Inget är committat och `web/src/` är orört. Allt ligger i `web/public/assets/city_next/signs/`.

Märkning: **mätt** (min körning eller mätning i bildruta), **sett** (jag har tittat på bilden), **räknat**, **extrapolation**, **gissning**.

## Slutsatsen först

- **1 032 gatuskyltar på ön:** 960 vita plattor av 1940-talsmodellen, 12 vid husgenomgångar med pil, 17 på stolpe, 2 blå emaljskyltar och den mörkgröna vid Gåsgränd. Till det kommer 595 husnummer på överljusen och 309 butiksskyltar med OSM-namnen (mätt i `signs.json`).
- **Hela lagret är 73 000 trianglar för ön, högst 3 981 i en del** (`t-2_-1`). Gatuskyltar och nummer ensamma är högst 3 271 per del. Ett mesh, ett material och ett ritanrop per del, 85 delar (mätt).
- **Butikstexten blir billig:** i del `t-1_0` tar `blender/city_signs.py` bort pilotens skyltar och guldtext, och delen går från 170 629 till 150 978 trianglar (guld 19 609 till 328, mätt i Blender). Mina 309 butiksskyltar kostar 17 646 trianglar för hela ön. Skyltforskaren mätte guldtexten till 669 000 trianglar, så ön blir cirka 600 000 trianglar lättare (räknat).
- **Läsbarheten är mätt i bildrutan:** 10 m rakt framifrån i 1280 × 720 är gatunamnets versalhöjd 7,2, 7,2, 8,0 och 8,3 px i fyra bildrutor (domaren kräver minst 6). Det kräver spelskala 1,8. Med specens 1,6 mätte jag 5,7 och 6,2 px, så jag höjde den.
- **Alla tio mekaniska kontroller håller** (`tools/signs/check_signs.py`). Varje namngiven gata har en skylt inom 20 m från båda ändar och varje korsning i 482 av 521 fall (93 %). De som saknas är vägändar ute på kajerna och vid Slussen, se nedan.
- **Skeppsbron hade ingen skylt alls** i forskarens data (OSM blandar footway, cycleway och tertiary och väljs bort). Den har nu 44 plattor på hörnhusen mot gränderna.

## Vad som byggs

| Typ | Antal | Hur |
|---|---|---|
| Vit platta (gatunamn) | 960 | Vit med svart streck, namnet överst, nummer till höger och "kv. Namn" till vänster under strecket. Höjden H = 0,22 × 1,8 = 0,396 m, bredden räknas ur texten (0,66 till 1,65 m). Mitten 3,3 m upp, 0,02 m ut, kanten 0,3 m från hörnet |
| Husgenomgång | 12 | Samma platta med pil mot öppningen och tom nederdel |
| Stolpe | 17 | Dubbelsidig platta på ett sexkantigt rör (60 mm), underkant 2,2 m (Teknisk handbok DEF.12). Plattan vänds längs gatan den namnger. 3 ur forskarens data, 14 nya vid öppna korsningar |
| Blå emalj | 2 | Svartmangatan, "Kv. Cassiopea / SVARTMANGATAN". Den ena står bredvid den vita plattan, den andra ovanför i nästan verklig storlek (0,27 m) |
| Mörkgrön | 1 | "GÅSGRÄND" i vita antikvaversaler med vit ram, på hörnhuset mot Västerlånggatan, där forskarens genomgångsskylt satt |
| Husnummer | 595 | Mörk glasruta 0,55 × 0,22 m med vita siffror (Jost 500, versalhöjd 0,12 m), mitten 2,65 m upp. På dörrens mitt när ett rum har dörr inom 1 m |
| Butik, hängande | 94 | Restaurang, pub, bar, snabbmat: bräda 0,70 × 0,52 m på smidd arm 3,45 m upp, 0,16 till 0,86 m ut, text på båda sidor |
| Butik, kafé | 57 | Kafé, glass, bageri, konditori: platt bräda över fönstret, gräddvit med mörkgrön antikva eller tvärtom |
| Butik, bred | 108 | Present, kläder, smycken och övriga butiker: platt bräda med Jost-versaler, vit på svart eller svart på vitt |
| Butik, smal | 50 | Antik, bok, galleri, museum, hotell: smal svart bräda med guldantikva |

Typsnitt: **Jost** (vikt 680, hoptryckt till 80 %, spärrad 3 %) för plattorna och de breda brädorna, **Libre Baskerville** (vikt 700) för antikvan. Båda SIL Open Font License 1.1. Libre Baskerville valde jag för att den har kraftiga hårstreck som klarar en avståndsfältsatlas; tunnare antikvor tappar seriferna på avstånd (gissning, inte provat).

Stilen på butiksbrädorna är sedd i Mapillary-bilden vid Gåsgränd (958349090455672, bruno360 2026): svarta brädor med guldversaler i antikva på smidda armar ("HANDKRAFT SWEA", "JERUSALEM KEBAB & CAFE"). Fyra stilar efter OSM-typ är en extrapolation från den och forskarens avsnitt 4. Paletten väljs per namn med en hash, så samma butik får samma färg vid varje bygge.

## Placeringen

- **Plattorna** följer forskarens lägen i `src_assets/skyltar/streets.json`. Bredden är större i spelskala, så mitten flyttas längs fasaden tills kanten åter sitter där den verkliga plattans kant satt.
- **Fast vägg:** varje platta prövas mot husens fotavtryck (`blender/cache/city_plan.json`, `outlines` med passagerna urskurna ur `carved`). Bakom plattan ska det vara hus, framför den gata, och den får inte gå över en genomgång. Annars glider den upp till 2 m längs fasaden. 62 plattor fick ingen plats: de satt i springor mellan två fotavtryck, där gatan inte når fram (mätt: punkten framför ligger i ett annat hus).
- **Dubbletter:** samma text på samma vägg inom 8 m ritas en gång. Det tog bort 62, till exempel två "Västerlånggatan kv. Ganymedes" på samma korta fasad vid Gåsgränd (sett i en bildruta).
- **Komplement** (`supplement()` i `build_signs.py`): vid varje ände och korsning utan egen skylt inom 20 m söks hörnhusets fasad längs gatan, parallell med den, med gatan framför och hörnet nära tvärgatan. Där läggs en platta efter samma regel, med kvarteret ur `houses.json`. Finns ingen fasad läggs en stolpe 1 m in från gångytans kant. Det gav 92 nya skyltar, varav 44 på Skeppsbron och 12 på Munkbroleden. Broar får ingen.
- **Husnummer** hoppas över där en gatuskylt sitter inom 0,8 m (38 stycken), enligt specen.
- **Butiksskyltar:** OSM-noden projiceras på husets gatuvägg ur `houses.json` (`shops[].wall`). Har butiken ett rum i `city.json` sitter skylten över rummets dörr. En skylt per butik, inga påhittade. 10 av 319 fick ingen plats (ingen gatuvägg eller ingen fri vägg inom 3 m).

## Ljuset

Skyltarna har ingen ljuskarta. `build_signs.py` räknar per yta fram tre tal och lägger dem som vertexattribut:

- **sol:** cos(vinkeln mot solen) gånger synlighet, med en stråle mot solen (azimut 238°, höjd 29°) genom husen som prismor (fotavtryck och höjd ur `houses.json`, högst 32 m så att tornen inte skuggar hela ön)
- **himmel:** andelen av 40 cosinusviktade riktningar som når himlen
- **mark:** andelen som går nedåt (studs från gatan)

Shadern räknar `albedo × (sol × 4,2 × solfärg + himmel × 4,53 + mark × 1,2) × 1,38`, med stadens manifest (sol och himmel) och putsens `albedo_scale`. Sedan tonmappning och dimma som delarna. Mätt i datan: 21 % av gatuskyltarna har sol, medianen för himlen är 0,10. I bildrutorna ligger plattorna i skugga nästan lika ljust som putsen bredvid (sett), vilket stämmer med fotona, där plattan är det ljusaste på väggen.

**Skymning:** `signs.setDusk(k)` följer `dusk.js`: solen gånger (1 − k)^1,5, himlen ner mot 0,2, och från k 0,45 ett varmt lyktljus som håller plattorna läsbara. Sett i bildrutan vid k 0,8: plattorna är dova men går att läsa, butiksskylten "EPALL" lyser varmt.

## Tekniken

- **Atlas** (`tools/signs/atlas.py`): 233 tecken i tre snitt (Jost 680, Jost 500 för siffror, Libre Baskerville 700) som avståndsfält i en kanal, 1024 × 1024, 64 px per em och 6 px spridning. Glyferna ritas 8 gånger för stora och avståndet mäts exakt med `scipy.ndimage.distance_transform_edt`. Varje glyf får sin egen ruta (hyllpackning), så atlasen klarar fler tecken än 64 × 96-rutorna i specen. Ett helvitt block i hörnet ger plattor, streck, brädor och rör, och färgen kommer från vertexfärgen, så det behövs ingen svart eller blå ruta. 74 tecken i datan, alla finns (å ä ö æ ø é med).
- **Ingen kerning:** PIL här saknar raqm. Plattornas versaler och siffror ser jämna ut i bildrutorna (sett), men par som "Av" kan stå glest.
- **Data** (`tools/signs/build_signs.py`, 5 s): `signs.bin` (3,8 MB, 1,1 MB gzip) med varje dels arrayer efter varandra: position f32 × 3, uv u16 × 2, färg u8 × 4, ljus u8 × 4, index u16. `signs.json` (0,6 MB) har byteintervallen per del och alla skyltar som data (text, läge, normal, storlek, ljus, varför en skylt föll bort). Bygget är deterministiskt (två körningar gav samma fil).
- **Spelet** (`web/tests/skyltar/signs.js`, kopieras till `web/src/signs.js`): laddar de tre filerna, gör atlasen till en R8-textur med mipmaps, `LinearMipmapLinearFilter` och anisotropi upp till 16, och bygger ett mesh per del när delen är visad (`state === 'shown'`) och frigör det när delen släpps. En `ShaderMaterial` med `smoothstep` över `fwidth`, dimma och tonmappning. Egen `requestAnimationFrame`-slinga som läser `level.tiles`, så `city.js` behöver inte ändras.

## Domarna

**1. Mekaniskt** (`python3 -I tools/signs/check_signs.py`, ur de skrivna filerna):

| Kontroll | Resultat |
|---|---|
| Plattan 0,01 till 0,05 m från husväggen | 1 785 av 1 785 |
| Gatan framför varje platta | 1 785 av 1 785 |
| Inga plattor som överlappar | 0 par |
| Ingen platta över en dörr i `interiors` | 100 dörrar, 0 träffar |
| Ingen hängande bräda inne i ett hus | 94 av 94 |
| Alla tecken i atlasen | alla, i rätt snitt |
| Varje gata i `streets.json` har en skylt | 104 av 104 |
| Under 5 000 trianglar per del | högst 3 981 |
| `signs.bin` läses tillbaka, index inom gränserna | 85 delar |
| Skylt inom 20 m från båda ändar och varje korsning | 482 av 521 (93 %) |

De 39 som saknas (lista i `src_assets/skyltar/check_signs.json`): 24 vägändar ute på kajerna, vid Slussen och Munkbroleden, där OSM:s väg slutar i öppen yta, och 15 korsningar mellan kajvägar, där stolpen hamnade utanför gångytan. Exempel: Skeppsbron mot Slottsbacken och Slussplan.

**2. Bild mot foto:** kontaktarket `scratchpad/utseende/skyltbyggaren/kontakt_skyltar.jpg` har spelets bildruta till vänster och Mapillary-beskärningarna och Commons-fotona (c04, c05, c11, c12) till höger, för Västerlånggatan och Kåkbrinken, Stora Nygatan och Kåkbrinken, Gåsgränd, Svartmangatan, Skeppsbron och en platta 10 m rakt framifrån. Det är Kim eller en blind betraktare som ska avgöra. Det jag själv ser är tre skillnader mot fotona: "kv. Namn" är mindre i spelet än på Köpmantorget-plattan (specens 0,15 H, fotot ser ut som cirka 0,2 H), numren står "14-16" där skylten har "16-14" (OSM:s ordning), och de riktiga plattorna har synliga skruvar i strecket.

**3. Läsbarhet** (`python3 -I tools/signs/measure.py <bildrutor>`): versalhöjden räknas i bilden från första bokstaven, raderna som är mörkare än halvvägs mellan plattans vita och bläcket:

| Bildruta | Avstånd | Räknad | Mätt |
|---|---|---|---|
| Munkbrogatan, rakt fram | 10,1 m | 7,5 px | 7,2 px |
| Mynttorget, rakt fram | 10,1 m | 7,5 px | 7,2 px |
| Kornhamnstorg, rakt fram | 10,1 m | 7,5 px | 8,0 px |
| Skeppsbron, rakt fram | 10,1 m | 7,5 px | 8,3 px |
| Kåkbrinken, RE4-kameran 2,6 m bakom figuren | 4,9 m | 16,0 px | 16,3 px |
| Västerlånggatan 43, RE4-kameran | 12,7 m | 6,0 px | 5,7 px |

Med spelskala 1,6 var det 6,2 och 5,7 px på 10 m. På en Retina-skärm (pixelRatio 2) blir det dubbelt (räknat).

**Bildrutor jag har tittat på** (`scratchpad/utseende/skyltbyggaren/`), alla med RE4-kamerans höjd 1,75 m och 55° synfält:

1. `rakt_10m_a` Munkbrogatan 2: plattan läses, numret läses, "kv. Memnon" gör det inte.
2. `rakt_10m_c` och `rakt_10m_d`: Mynttorget och Kornhamnstorg, 10 m.
3. `vlg_kakbrinken_re4`: från Kåkbrinken mot Västerlånggatan. "Västerlånggatan 43" i fonden, "Kåkbrinken 5" på höger vägg, brädan "EPALL" över butiksdörren.
4. `vlg_kakbrinken_front`: "Kåkbrinken / kv. Parcas / 5" på 3,4 m.
5. `stnygatan_kakbrinken_re4`: "Kåkbrinken kv. Palamedes 14-16" bakom figuren, hängande brädor längs Stora Nygatan.
6. `gasgrand_gron_re4`: "GÅSGRÄND" i grönt bredvid "Västerlånggatan kv. Ganymedes", brädorna "SWEA" och "LORD N…" i gränden.
7. `svartmangatan_emalj`: den blå "Kv. Cassiopea / SVARTMANGATAN" över den vita "Svartmangatan kv. Cassiopeia 19-23", numret "17" över porten.
8. `skeppsbron_10m`: hörnplattan "Skeppsbron" och stolpen "Slottsbacken".
9. `shop_hang_re4`: "KRYP IN" i guld på svart arm i Västerlånggatan, numret "44A" i portvalvet.
10. `skymning_vlg_re4`: samma som 3 vid skymning 0,8.

Tittat på men inte rättat: i `rakt_10m_c` (första versionen) satt ett husnummer bredvid porten och inte över den, eftersom OSM:s entrénod ligger 1 till 2 m från dörren som Blender ritar. Bara 5 av 595 nummer hittade ett rum med dörr inom 1 m.

## Rättningen efter skyltdomaren (2026-10-29 natt, rättaren)

Skyltdomaren sköt strålar mot varje skylt i den monterade ön och fann skyltar bakom geometri (42), kafébrädor bakom markiserna (18), svävande plattor och plattor över fönsterglas, portalsten framför 126 skyltar, plattor som vänder sig bort från sin gata, dubbletter och verktyg som pekade på den borttagna `city_next/`. Orsaken till de första fyra var densamma: `build_signs.py` placerade allt mot planens fotavtryck, och Blenders rusticering, portaler, markiser och landmärken står ut ur eller faller in från dem.

**Ny:** `tools/signs/mesh_probe.py` läser delarnas okomprimerade GLB ur byggets cache (`blender/cache/city_next/<del>/<del>.glb`, samma geometri som gltfpack sedan packar, bara puts-varianten och utan interiörer) och skjuter domarens 9 strålar per skylt. `build_signs.py` prövar varje läge den redan prövar (glidning längs fasaden) också mot meshen:
- alla 9 punkter ska träffa en vägg inom 0,4 m framför och 0,8 m bakom planens linje, i ett väggmaterial (puts, list, rustik, sockel, sten, tegel). Glas, fönsterkarmar, dörrar, markiser, tak och lyktor räknas inte som vägg. Husnummer får sitta på överljuset om alla 9 punkter är glas
- ytan ska vara plan: högst 5 cm skillnad mellan punkterna för plattor, 3 cm för nummer och 10 cm för butiksbrädor (som får gå över karmen). Det håller skyltarna borta från portalomfattningar, fönsternischer och hörn
- vägen ut ska vara fri: högst en av punkterna får träffa något inom 0,9 m framför skylten (markis, takfot, lykta)
- skylten läggs 2 cm (nummer 3 cm) framför den främsta ytan, inte framför planens linje

Hittas inget läge vid 3,3 m prövas 2,95, 3,6 och 2,7 m (under en kiosks takfot). Får en gatuskylt ändå ingen plats, och ingen platta för samma gata finns inom 12 m, blir den en stolpe 0,8 m ut i gatan där det är fritt (`MeshProbe.free_point`). Husnummer glider upp till 1 m till ett rent läge. Butiksbrädor höjs 0,2 till 0,6 m över en markis innan de glider. Utan cachen (`SIGN_MESH=0`) placeras allt som förut.

**Dessutom:**
- **Dubbletter oberoende av vägg:** samma gata, normaler inom 30° och mitt inom 4 m ger en platta (förut samma text på samma väggindex inom 8 m).
- **Gatan framför:** en platta vars gata ligger bakom den (inom 15 m längs normalen, 2 m från linjen) och inte framför (3 m) ritas inte. Gäller bara när meshen finns, eftersom det är en ny regel.
- **Nummerspannen** (`tools/skyltar/build_streets.py` `span()`): OSM:s spann delas i tal och plattan får lägsta och högsta i den ordning de går från plattan (`10-12` och `4` blir `12-4`, `21A-B` och `21C` blir `21A-21C`, förut `10-12-4` och `21A-B-21C`).
- **Kontroll 7** i `check_signs.py`: domarens strålprov mot de byggda delarna. Inget får stå framför skyltens baksida, högst 2 av 9 punkter får sakna yta inom 8 cm bakom, och vägen ut ska vara fri. Kontroll 1 mäter då avståndet till den byggda ytan i stället för fotavtrycket.
- **Sökvägarna:** `check_signs.py` läser `city/signs` som standard, `shots.mjs` läser `city/signs/signs.json` (eller `SIGNS_JSON`), och testsidan läser `/assets/city/` och skalan ur manifestet (`&base=/assets/city_next/` för ett bygge). `atlas.py` och `build_signs.py` skriver fortfarande till `city_next/signs`, eftersom det är där ett bygge görs.
- `landmark_adjust.json` används inte när meshen finns: strålprovet ersätter den.

**Provkörning (mätt, mot en cache där 50 till 85 av 112 delar var ombyggda):** 862 plattor (förut 959), 36 stolpar (17), 580 husnummer (595), 306 butiksskyltar (309), 69 220 trianglar (72 440), `signs.bin` 3,65 MB (3,82). 441 nummer gled till ett rent läge, 28 plattor flyttades i höjd, 19 blev stolpar, 68 dubbletter och 28 bortvända plattor föll bort. Kontrollerna: 1 till 6 håller utom fyra husnummer i kontroll 1 och 7, och kontroll 6 ger 478 av 521 (92 %, förut 479). De fyra numren låg i delar som byggdes om mellan bygget och kontrollen, så resultatet räknas inte förrän skyltarna är byggda mot den färdiga cachen (se `docs/integration-utseende.md`, Rättningen).

**Inte rättat:** Södra Benickebrinkens platta på Österlånggatans hörnhus (fotodomarens fynd 6). OSM:s linje för gränden går nord och syd vid x 157 till 160, och plattorna står på husets västra sida med gränden framför sig, så regeln om gatan framför godkänner dem. Om OSM:s linje eller väggvalet är fel avgörs inte av en bild. Kafébrädorna sitter fortfarande inte över Blenders skyltfönster utan vid OSM-noden (skyltbyggarens öppna punkt).

## Blender: `blender/city_signs.py`

Pilotens `add_props` ger varje butik en bräda, en arm och namnet som Blender-text i guld. Med mina skyltar skulle varje butik få två. `city_signs.install(P, LS)` lindar `level_slice`:s anrop av `add_props` och tar bort objekten `sign_*`, `board_*`, `bracket_*` och `t_*`, och lindar `street_sign_and_plaque` så att emaljskylten vid Mårten Trotzigs gränd går men bronsplaketten blir kvar. Markiserna blir kvar. Allt matchas på namn, så det fungerar även om fasadbyggaren ändrar placeringen.

**Provat** med `--no-bake --no-facades` på `t-1_0` i scratchpad (skriptet `scratchpad/utseende/skyltbyggaren/blender_test/run_tile.py`): 78 objekt borttagna, varav 39 texter, 26 markiser och armar kvar. Trianglarna 170 629 till 150 978. **Inte provat** med `city_facades.py` påslaget och inte med bakning.

## Kör om

```
python3 -I tools/signs/atlas.py                    # glyphs.png, glyphs.json (3 s)
python3 -I tools/signs/build_signs.py              # signs.bin, signs.json, manifest_key.json (5 s)
python3 -I tools/signs/check_signs.py web/public/assets/city_next/signs   # domare 1 (standard: city/signs)
cd web && npx vite --host 127.0.0.1 --port 5213 --strictPort
node tools/signs/shots.mjs                         # bildrutorna (web/tests/skyltar.html)
python3 -I tools/signs/measure.py <bildrutekatalog>   # domare 3
python3 -I tools/signs/sheet.py <bildrutor> <skyltforskarens scratch> <ut.jpg>   # domare 2
```

`build_signs.py` läser `web/public/assets/city/city.json`. Byggs ön om (nya väggar i `city_next/city.json`) ska `tools/skyltar/build_streets.py` och `build_signs.py` köras om mot den nya filen, annars sitter skyltarna på de gamla väggarna. Konstanterna `CITY` och `PLAN` överst i `build_signs.py` pekar ut filerna.

Testsidan: `http://127.0.0.1:5213/tests/skyltar.html?sign=s0300&d=6&gamla=0` (`sign=` ett id ur `signs.json` eller `shop:<namn>`, `re4=1` för kameran bakom figuren, `skymning=0.8`, `gamla=0` gömmer delarnas gamla brädor och guldtext).

## Licenser

- **Jost:** Owen Earl (indestructible type*), SIL Open Font License 1.1, `src_assets/skyltar/fonts/OFL_Jost.txt`.
- **Libre Baskerville:** The Libre Baskerville Project Authors (Impallari Type), SIL Open Font License 1.1, nedladdad 2026-10-29 från github.com/google/fonts (`ofl/librebaskerville`), `src_assets/skyltar/fonts/librebaskerville/OFL.txt`.
- **Gatunamn, husnummer, butiker och kvarter:** OpenStreetMap-bidragsgivare, ODbL, redan krediterad.
- Mapillary- och Commons-bilderna är bara jämförelsematerial i scratchpad och följer inte med i spelet.

## Öppet

- **Ingen människa har sett det i spelet.** Allt är provat på testsidan i headless Chrome på M3 Max. `main.js` är inte ihopkopplat.
- **Inne i ett hus** skärs huset bort, men dess skyltar sitter kvar och svävar. Skyltarna är ett mesh per del, inte per hus. Rättas genom att lägga husets id som attribut och ta bort skyltarna för `level._cut` i shadern (inte gjort).
- **Fasaderna och skyltarna vet inte om varandra.** Butiksbrädan sitter där OSM-noden pekar, inte där Blender ritar skyltfönstret, och husnumret vid OSM:s entré, inte över Blenders port. Ett gemensamt underlag (`houses.json` `entrances` och `shops` för både fasad och skylt) skulle laga det.
- **Gördelgesimsen:** den blå emaljplattan ovanför den vita nådde upp i gesimsen vid 0,30 m höjd (sett). Den är nu 0,27 m. Var gesimsen sitter bestämmer fasadbyggaren.
- **Kajerna:** 39 ändar och korsningar utan skylt inom 20 m (domare 1, punkt 6).
- **Kvarterstexten** är oläslig på 10 m (3 px). Den är så liten i verkligheten också (specen 0,15 H), men fotot från Köpmantorget visar större text än så.
