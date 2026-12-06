# Hela Gamla stan: fasaderna och taken som husen ser ut (2026-10-29)

Kim 2026-10-29 kväll: "vi vill ha HELA gamla stan. Som gamla stan ser ut! Ge oss gatuskyltar. Och MER dinosaurier som kommer hela tiden." Det här är fasaddelen: varje hus byggs ur datan i `src_assets/utseende/houses.json` (researchen i `docs/stan-utseende.md`), och bottenvåningarna får fototextur ur Mapillary där bilderna räcker. Skyltar och landmärken byggs av andra agenter, dinosaurierna av en annan workflow.

Märkning: **mätt** (min körning), **sett** (jag har tittat på bilden), **räknat**, **gissning**. Inget är committat, ingenting i `web/src/` eller `web/public/assets/city/` är ändrat. Provet ligger i scratchpad.

## Slutsatsen först

1. **Fotot hamnar nu på rätt ställe.** Felet m6 (provsträckans foton cirka 6 m för långt mot nordnordväst) kom av att inpassningen startade från GPS:en och bara finslipade med ICP, som kastar bort just de punkter i grändmynningarna som avslöjar läget. Den nya inpassningen söker globalt (±10 m, ±3°) på andelen väggpunkter nära en OSM-fasad. Mot den gamla `align.py` flyttas bruno360 2026 **+5,94 m** och graharg 2023 **+4,85 m** längs gatan mot sydsydost (mätt, median över 26 och 32 bilder). `tools/slice/check_photo_shift.py` mätte +6,00 och +5,75 m med grändmynningarna som domare. Bruno360 stämmer på 0,06 m, graharg 0,9 m kort.
2. **Fototexturen ser ut som platsen.** I spelkameran från Mapillary-bildens egen plats (bilder som inte användes för den väggen) går skyltfönster, portar, skyltar och fasadfärger att känna igen (sett, `sheet_t-1_0.jpg` och `sheet_t-2_0.jpg`). Västerlånggatans och Stortorgets delar har 23 och 12 fotoväggar, Österlånggatans en enda (2 m), eftersom Mapillary nästan saknar bilder där (29 av 604 m bottenvåning är fotoklass, mätt ur `coverage.json`).
3. **Puts-husen är nu datans hus**: färg ur OSM eller fotot, annars ur den uppmätta paletten, våningar och takfot ur OSM och grannar, fönsteraxlar efter uppmätt avstånd, takkupor, svarta plåttak, lyktor där de står. Pilotens slumpade palett används inte längre. Där datan har en färg blir det rätt (Stortorgets röda, orange och gula rad i rätt ordning, sett). Där den saknas (280 av 456 hus, bland annat det mesta av Österlånggatan) är färgen fortfarande en gissning, och efter är där inte närmare fotot än före (sett).
4. **Kostnaden per del är liten** (mätt, tabellen nedan): +0 till 16 % trianglar (takkuporna), fotoatlasen 4 till 300 kB nedladdning och 1 till 10 MB grafikminne per del. Blendertiden är densamma, 28 till 41 s per del.
5. **Ett fel i `city.js` gömmer fotovarianten** när fasaden byts efter att en del laddats (även för provsträckans gamla fotoväggar). Rättelsen är en rad, se integrationen.

## Vad som byggdes

| Steg | Skript | Ut | Tid (mätt, tre delar) |
|---|---|---|---|
| Väggar och bilder: gatufasader med minst 30 % fotoklass i bottenvåningen, en ledande sekvens per vägg (den nyaste som täcker 60 %, inga bilder före 2020 på hus med butik), 12 bilder ur den och 4 andra | `tools/phototex/city_select.py` | `src_assets/phototex_city/select.json` | 1 s |
| Nedladdning: 360-bilder i full upplösning, övriga 2048 px (researchens bilder återanvänds läsande) | `city_fetch.py` | `img/`, `sfm/` | 31 s, 334 MB |
| Inpassning per rekonstruktion och 40 m-grupp: global sökning, sedan ICP | `city_align.py` | `poses.json`, `points.npy`, `align_log.json` | 47 s |
| Bakning per vägg, 360 och vanliga kameror (OpenSfM: spherical, perspective med k1 k2, fisheye), en atlas per del | `city_bake.py` | `atlas/<n>.png` och `.webp`, `manifest.json`, kontaktark `blender/cache/phototex_city_<del>.jpg` | 23 s |
| Husen ur datan, in i pilotens byggare | `blender/city_facades.py`, `blender/city_roofs.py`, krokar i `blender/pilot_gamla_stan.py`, flaggor i `blender/city_build.py` | | |
| Delarna i egen katalog, komprimering, manifest med delarna utbytta | `tools/phototex/city_tiles.py` | `<assets>/tiles/`, `lm/`, `phototex/`, `manifest.json` | 31 till 44 s per del |
| Jämförelse mot Mapillary från samma pose | `tools/phototex/city_compare.py`, `city_compare.mjs` | `sheet_<del>.jpg`, `blind_<k>.jpg` | 1 till 60 min per vy beroende på lasten |

### Inpassningen (m6)

`tools/phototex/align.py` och `tools/utseende/align_all.py` startar ICP från Mapillarys GPS-placering. Längs en nästan rak gata passar väggarna lika bra var rekonstruktionen än glider, och den trimmade ICP:n slänger punkterna i grändmynningarna, som är de enda som säger var den står. `city_align.py` räknar i stället andelen väggpunkter (0,6 till 5 m över gatan) inom 0,3 m från en fasad på ett avståndsfält med 0,1 m rutor, över alla förflyttningar ±10 m i steg om 0,4 m och vridningar ±3°, förfinar till 0,1 m och 0,25° och låter ICP bara putsa (ICP-steget behålls bara om andelen håller). Vid lika (inom 0,5 procentenheter) vinner den minsta förflyttningen. Godkänt: andel minst 40 % och medianresidual under 0,25 m.

**Mätt** på de tre delarna: 15 grupper godkända, 0 underkända, 4 med för få punkter, 14 rekonstruktioner för små och 6 som inte gick att hämta. 153 av 195 valda bilder fick en inpassad pose. Andelen nära en fasad gick från 4 till 25 % med GPS:en till 48 till 83 % efter. Medianresidual 0,07 till 0,15 m.

**Domaren** för läget är jämförelsen med `check_photo_shift.py` ovan, som räknade med grändmynningarna och var gjord innan, och gatuskyltarna som kartdelen såg i fotona (`docs/slice-karta.md`). **Förbehåll:** toppen är flack på flera gator. Den näst bästa förflyttningen minst 3 m bort ligger 0,3 till 6 procentenheter under (`second_peak` i `align_log.json`). På en gata utan grändar och hörn går läget inte att avgöra ur punkterna, och då är det GPS:en som avgör.

### Bakningen

Som `bake.py`, med de här skillnaderna:
- **Kameramodellerna:** 360, vanliga och fiskögon.
- **Upplösningen** är 64 px/m (provsträckan 80) upp till 4,8 m.
- **Bortvalt:** texlar med färre än två vyer som stämmer överens och halvmeterkolumner som är under 55 % fyllda. Hål efter människor inne i en fotokolumn fylls från omgivningen (inpaint) i stället för att släppa igenom putsen. Grändmynningar som rekonstruktionen ser som tomma tas också bort (`bake.openings`). Väggar där vyerna inte stämmer överens ovanför huvudhöjd (under 0,55) slängs, liksom väggar som är under 25 % fyllda.
- **Atlas:** väggarna packas i rader i en atlas per del, högst 2048 px bred och beskuren till använd bredd. Genomskinliga texlar får närmaste färg så att mipmaps inte mörknar kanterna. Filnamnet är ett heltal (`7 000 000 + (i + 100) · 1000 + (j + 100)`), eftersom `level_slice.py` läser fotomaterial som `photo_<heltal>`.

**Sett** i atlaserna (`scratchpad/utseende/fasadagenten/atlas_t-2_0.jpg`, `atlas_t-1_0.jpg`): skarpa skyltfönster, portar och skyltar ("Konfektion German", "Oh la la", "café krans", "Giovanni"). Fotgängare finns kvar på väggar med få vyer ur den ledande sekvensen (Mapillarys ansiktsoskärpa syns). På en vägg (t-2_0, nederst till höger) finns mörka skuggor av människor kvar.

**Mätt per del:**

| Del | Fotoväggar | Hoppade | Fasad med foto | Atlas | WebP |
|---|---|---|---|---|---|
| t-2_0 Västerlånggatan | 23 | 25 (17 utan inpassad bild, 8 för lite fyllda eller oense) | 78,6 m | 2048 × 948 | 298 kB |
| t-1_0 Stortorget och Västerlånggatans östra sida | 12 | 13 | 53,5 m | 2048 × 632 | 219 kB |
| t2_1 Österlånggatan | 1 | 3 | 2,0 m | beskuren, se tabellen nedan | 4 kB |

De flesta hoppade väggarna saknar inpassad bild. Rekonstruktionerna från 2014 till 2016 och telefonbilderna är för små för att passas in. Med Mapillary som enda källa är detta taket. Den större versionen (egen 360-promenad, `docs/stan-utseende.md` avsnitt 7) är det som höjer det.

### Husen ur datan (`blender/city_facades.py`, `blender/city_roofs.py`)

Byggaren är pilotens (`blender/pilot_gamla_stan.py`), med fyra krokar i `HOOKS` och tre utbytta funktioner. Utan modulerna bygger piloten och provsträckan exakt som förut (krokarna är `None`, standardvärdena som förut).

| Egenskap | Regel | Källa |
|---|---|---|
| Fasadfärg | OSM-hex. Annars fotots färg om den är rimlig (L* minst 55, eller L* minst 38 med C* minst 15; mörkare grått är skugga eller skyltfönster), lyft mot vitt med (100 − L*) · 0,57 och med kromat × 1,26 (bara för L* minst 55, så att tegelrött står kvar). Annars dras färgen ur den uppmätta palettens ljusa toner (L* 60 och uppåt), med kromat × 1,26, viktat efter antal och mer än ΔE 10 från grannarna. Grå sten bara på palats och offentliga stenhus. Tegelrött och plommon bara där OSM eller fotot säger det | `houses.json` colour, `docs/stan-utseende.md` avsnitt 4 |
| Takfot och våningar | `eave.m` och `levels.n`. Bottenvåningen 3,9 m (3,6 m på låga hus), övriga våningar delar resten och hålls mellan 2,7 och 4,6 m, annars räknas de om med 3,1 m | OSM 319, grannar 115, foto 20 |
| Fönster | Axelavstånd `window_axes.period_m` (begränsat till 1,6 till 3,8 m), antal per våning round((L − 0,6) / avstånd). Pilotens tvåluftsfönster med spröjs och vita bågar | foto 40, grannar 379, regel 37 |
| Listverk | Takfotsgesims som förut, gördelgesims på cirka hälften, omfattningar på cirka hälften (alltid på palats), hörnkedjor på få (Schantzska huset har dem). Allt per hus ur en hash av id, så att samma hus ser likadant ut i varje bygge | regel ur stickprovet i `docs/stan-utseende.md` |
| Sockel och bottenvåning | Sockeln 0,4 till 1,0 m hög och 15 till 25 % mörkare än putsen (ny färg per hus, `plinthc`). Bottenvåningen en nyans mörkare än våningarna över | regel |
| Butiker | Pilotens OSM-butiker med riktiga namn som förut. Extra skyltfönster bara på hus där Mapillary sett butiks- eller reklamskyltar (sannolikhet 0,45 mot 0,06) | OSM, Mapillary-detektion |
| Lyktor | Där `houses.json` har dem (OSM `street_lamp` och Mapillarys lyktor), högst en per 3 m, 4,45 m upp. Inte längre en var 16:e meter | OSM, detektion |
| Springor | Fotavtryckskanter med ett annat fotavtryck inom 1 m framför: bara puts. Mätt: 0 träffar på de tre delarna, eftersom pilotens egen partivägg redan fångar dem (OSM-fotavtrycken överlappar där) | `coverage.json` klass −1 |
| Tak | Färg och material ur OSM (svart, mörkgrå, ärg, tegel). Utan taggar svart falsad plåt, mellan RGB 0,065 och 0,115 från hus till hus. Formen är pilotens: sadeltak, mansard och platt. Valmade och övriga tak byggs som sadeltak | OSM 130 färger, 15 material |
| Takkupor | Där `dormers.present` inte är falskt (198 av 202 taggade hus har dem). De sitter på gatusidans takfot i fönsteraxlarna, på varannan axel från fyra axlar och uppåt och alltid på mittaxeln. Kupan är av plåt i takets färg, har ett vitt tvåluftsfönster och ett litet sadeltak in i huvudtaket | OSM `roof:levels` |
| Skorstenar | Pilotens, 1 till 2 på nocken | regel |

Färgerna för alla 456 hus går att skriva ut utan Blender: `python3 -I blender/city_facades.py` ger `src_assets/utseende/house_colours.json` (fasad och tak per hus, sRGB). Fördelningen är OSM 77, foto 99 (av 148 fotomätta; 49 var för mörka) och regel 280.

**Sett och rättat, två gånger:**
- I första bygget drog regeln en plommonfärg till ett hus som på fotot är ljust (Västerlånggatan, rad 2 i `sheet_t-1_0.jpg`). Därför används nu bara de ljusa tonerna i regeln. De mörka tonerna kostar mest när de gissas fel.
- Efter det var Österlånggatan och Stortorget gråare än fotona. Det har en mätbar orsak: på de 30 hus som har både OSM-hex och fotofärg är fotots L* median 67 mot 88 och C* 9 mot 17 (mätt). Lyftet ovan ger ΔE 16,7 mot OSM, mot 17,0 för den råa fotofärgen och 16,3 för en konstant medelfärg (median över 200 slumpade halveringar, bättre än rå i 75 % av dem). Det är en liten vinst mot en svag domare, eftersom kartläggarnas hex är bedömningar. Att paletten bara får kromatlyftet och inte ljuslyftet är en gissning: lyfta helt blev tonerna nästan vita.

## Mätt per del

Tre delar, Blender med bakning (256 spp) och gltfpack, på en M3 Max med load 250 till 860 från andra processer:

| Del | Blender | Komprimering | GLB före → efter | Ljuskartor | Ljuskartor i grafikminnet | Fotoatlas | Atlas i grafikminnet | Trianglar före → efter | Ritanrop |
|---|---|---|---|---|---|---|---|---|---|
| t-1_0 | 28 s | 2,1 s | 2 577 → 2 981 kB | 862 kB | 38 MB | 219 kB (2044 × 632) | 6,9 MB | 170 629 → 199 302 | 149 |
| t-2_0 | 41 s | 2,7 s | 4 759 → 4 789 kB | 1 272 kB | 52 MB | 298 kB (2036 × 948) | 10,3 MB | 350 319 → 350 104 | 269 |
| t2_1 | 25 s | 1,8 s | 2 825 → 2 779 kB | 1 034 kB | 36 MB | 2 kB (136 × 316) | 0,2 MB | 204 746 → 198 155 | 152 |

Före = de levande delarna i `web/public/assets/city/` (byggloggen). Grafikminnet är RGBA8 med mipmaps (räknat ur storleken). Nedladdning per del ökar med 0 till 16 % av GLB:n plus atlasen, mest av takkuporna. t-2_0 hade redan provsträckans fotovariant, därför ingen skillnad i trianglar där.

**Hela ön, extrapolerat:** 39 % av bottenvåningarna har fotoklass, men bara cirka hälften av de valda bilderna gick att passa in (mätt här: 153 av 195). Det ger fototextur på ungefär en femtedel till en fjärdedel av bottenvåningarna, med atlaser på cirka 0,1 till 0,3 MB per del och cirka 15 MB nedladdat för hela ön (extrapolation från tre delar). I grafikminnet tar 30 laddade delar 100 till 300 MB om atlaserna släpps med delen. Utan rättelsen i `city.js` (nedan) stannar de kvar, och på en promenad över hela ön växer det till cirka 500 MB (räknat).

## Domaren

`tools/phototex/city_compare.py` och `.mjs` renderar spelet (`web/tests/level.html?stad=hela`, headless Chrome på Metal) från en Mapillary-bilds inpassade plats, höjd och riktning, 55° vertikalt, och projicerar panoramat till samma vy. Fotot är en bild som inte användes för den väggen. Fyra kolumner: före (puts, de levande filerna), efter puts, efter foto, Mapillary.

Tio vyer, renderade: sex från inpassade 360-bilder på Västerlånggatan, två från Stortorget och två från Österlånggatan. De fyra sista har Mapillarys egen, inte inpassade pose (fiskögon och telefoner), så kameran står någon meter fel.

**Sett** (`scratchpad/utseende/fasadagenten/cmp/sheet_t-1_0.jpg`, `sheet_t-2_0.jpg`, `sheet_t2_1.jpg`):
- **Efter foto** går att känna igen mot fotot på Västerlånggatan: samma skyltfönster, portar, skyltar och väggarnas läge. Övre våningarna är puts.
- **Stortorgets västra rad, efter puts:** i fotot ligger det tegelröda Schantzska huset, det orange Seyfridtzska huset och ett gult hus i rad, och efter-bilden har samma ordning. Före-bilden hade slumpade färger. Gavlarna saknas i båda, eftersom de är landmärkesagentens. Det gröna huset (Kåkbrinken 1) blir grått.
- **Österlånggatan:** här finns nästan inga foton att mäta färger ur, så regeln avgör. Efter är inte närmare fotot än före. Fotona visar ockra, rött och gult, och regeln ger grått, gult och rödbrunt. Pilotens mättade palett råkar likna den här gatan bättre än den uppmätta medianen.
- **Efter puts på Västerlånggatan:** ett hus som är ljust i fotot blev laxrosa (regel). Takkupor syns i fonden.
- **Generiskt kvar:** utan fotot ser bottenvåningen fortfarande generisk ut, eftersom fönstren och portarna är pilotens.
- **Blinda par:** `blind_<k>.jpg` visar fotot överst och efter och före i slumpad ordning (nyckeln i `blind_key.json`). Kim eller en blind betraktare avgör. Det har ingen gjort än.

## Integration (montering och spelkod)

### Bygga ön med fasaderna

```
python3 -I tools/phototex/city_select.py <alla delar, kommaseparerade>     # 1 s per del
python3 -I tools/phototex/city_fetch.py                                    # nedladdning, cirka 2 MB per 360-bild
python3 -I tools/phototex/city_align.py                                    # cirka 15 s per del
python3 -I tools/phototex/city_bake.py <delarna>                           # cirka 8 s per del
python3 -I tools/phototex/city_tiles.py <delarna> --assets web/public/assets/city_next --cache blender/cache/city_next
```

`city_tiles.py` kör `blender/city_build.py --tile <del> --out <cache> --assets <assets>` och `build_city_tiles.post_tile` med sökvägarna pekade dit. Manifestet blir det levande med de byggda delarna utbytta och krediten "Fasadfoton (hela ön)" tillagd. Flaggor i `city_build.py`: `--out`, `--assets` och `--no-facades` (det gamla utseendet).

### Spelkoden (`web/src/city.js`, jag har inte rört den)

1. **Fotovarianten syns inte efter ett fasadbyte.** `_visibleFor` gömmer meshar under en variantgrupp när delen laddas i den andra fasaden, och `_applyFacade` växlar bara gruppen. Rättelse: `_visibleFor(o)` ska bara titta på o självt.
2. **Fotoatlasen ska släppas med sin del.** I dag cachas alla bilder i `phototex/` som delade och frigörs aldrig.

Exakt kod står i agentens svar (integration_notes).

### Silhuetten och krediterna

- `tools/slice/build_silhouette.py` kan ta husens färg och takfärg ur `src_assets/utseende/house_colours.json` i stället för planens palett. Koden står i integration_notes.
- `web/krediter.html` ska läsa stadens manifest. Koden står i `docs/stan-utseende.md` under integration.

## Öppet

- **Landmärkena:** Stortorgets gavlar (`ROW` i piloten) byggs bara i pilotens Stortorgsvy och inte i staden. Kyrkor och slottet får pilotens regel. Landmärkesagenten äger dem.
- **Färgen utan foto är en gissning.** Där varken OSM eller fotot har en färg (280 av 456 hus) ger regeln rätt ton i ungefär hälften av de vyer jag tittat på. Den verkliga hävstången är fler foton (egen promenad), inte en bättre regel.
- **Belastad maskin:** loaden var 250 till 860 från andra processer under arbetet. En jämförelsebild tog som mest en timme, och tiderna i tabellen är mätta under den lasten.
- **Människor och fordon i förgrunden:** medianen tar bort de flesta. Där den ledande sekvensen bara har 2 till 4 vyer finns suddiga fotgängare kvar (sett). Ingen retuschering är gjord.
- **Valmade tak, rinnspår, graffiti och nött gatsten:** inte byggda. Valmade tak byggs som sadeltak.
- **Fönstren och portarna i puts** är pilotens. Omfattningar och band följer datan, men fönstrets form och färg är densamma överallt.
- **Ingen människa har sett resultatet i spelet.** Gatuskyltarnas och landmärkenas moduler är inte provade tillsammans med mina.

## Källor

- Mapillary, bilder och SfM-rekonstruktioner, CC BY-SA 4.0, hämtade 2026-10-29 (graph API). Fotograferna i provet: bruno360 2026, graharg 2023 och peterneubauer 2014 för de bakade väggarna. Primär data.
- OpenStreetMap, ODbL, via `blender/cache/city_plan.json` och `src_assets/utseende/houses.json`. Primär data, men kartläggarnas bedömningar.
- `docs/stan-utseende.md` (paletten, reglerna) och `docs/slice-karta.md` (m6-mätningen).
