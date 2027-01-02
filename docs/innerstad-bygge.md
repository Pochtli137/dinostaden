# Innerstaden, spår bygge: ett block byggt helt ur data

Steg 3 i `docs/innerstaden.md`. En blockbyggare som bygger vilket block på 1 024 m som helst av innerstaden ur data, utan handarbete, genom den kedja som redan bygger Gamla stan och Skeppsholmen, och skriver det som en vanlig områdesmapp. Första blocket är (0, 0): Södermalms norra kant vid Slussen.

Allt i det här dokumentet som är mätt står med tal och säger var talet kommer ifrån. Det som är en regel eller ett antagande står som det.

## Köra

```
python3 -I tools/innerstad/build_block.py <bx> <bz> [plan terrain tiles check | all]
    --box x0,z0,x1,z1 --name prov     en fri ruta för prov (snäpps utåt till 64 m-nätet)
    --jobs 6                          så många Blender samtidigt
    --only t3_9,t3_10  --force        bara de delarna, bygg om
    --light ground|full|none          ljuset, se Ljus
    --seam-from x,z  --seam-to x,z    sömdomarens ändpunkter
    --osm auto|shared|overpass        varifrån OSM läses, se Dataspåret
```

| Steg | Gör | Skriver |
|---|---|---|
| `plan` | OSM för rutan plus marginal (ur dataspårets celler), mark och vatten, hus, gator, ytor, träd, barriärer, gångbar yta, nav | `city.json`, `nav.png`, `tex/`; i cachen `city_plan.json`, `houses.json`, `checks.json`, `city_plan.png` |
| `terrain` | höjdmodellen i Gamla stans nollplan, brodäck och gropar lösta ur sina kanter | `terrain.json`, `terrain.bin` |
| `tiles` | Blender en gång per del på 64 m, parallellt, nytt försök vid krasch, hoppar över byggda delar; gltfpack och ljuskartor | `tiles/`, `lm/`, `manifest.json` |
| `check` | domarna: tal per del, nåbarhet, sömmen | `judges.json` |

Blocket hamnar i `src_assets/innerstad/world/block_<bx>_<bz>/` (inget stort i git). Mellanfilerna ligger i `blender/cache/regions/block_<bx>_<bz>/` och blockets OSM-utdrag i `blender/cache/innerstad/osm/`. Rutnätet (block, delar, namn) är dataspårets `tools/innerstad/world.py`. Spelet når blocken genom länken `web/public/assets/world` -> `../../../src_assets/innerstad/world` (gitignorerad).

`tiles` vägrar gå på batteri (`pmset -g batt`).

## Hur ett block skärs ut

- **Rutan.** Block (bx, bz) är x i [1024 bx, 1024 (bx+1)), z likaså, i världens ram (origo Stortorget, x öst, z syd). Det är 16 x 16 delar i samma 64 m-nät som Gamla stan: del `t<i>_<j>` täcker x 64 i .. 64 (i+1). Delarnas namn är alltså världsunika, och en del i sömmen kan finnas i två mappar med samma namn (Gamla stans `t2_7` och blockets `t2_7`) med var sin mark.
- **Marginalen.** Data, hus, gångbar yta och nav räknas 96 m utanför rutan och skärs sedan i kanten. Då vet navet vid kanten vad som står på andra sidan, och två grannblock som räknar samma remsa får samma celler.
- **Hus.** Ett hus tillhör det block där dess inre punkt (`representative_point`) ligger, med halvöppen ruta, så varje hus ägs av exakt ett block och byggs helt av det, även när det sticker över kanten. Alla hus i rutan plus marginalen står i planen som skuggkastare, markhål och hinder i navet; bara de egna hamnar i delarna.
- **Mark.** Marken skärs i delens ruta. Grannblocket bygger sin sida, så ingen mark dubblas och ingen saknas.
- **Nav.** `nav.png` är exakt rutan, 4 096 x 4 096 celler à 0,25 m, origo i rutans hörn. Grannars nav ligger kant i kant.
- **Mot ett handbyggt område** (Gamla stan, Skeppsholmen med Kastellholmen). Områdets yta är ytterringen i dess `city.json` `walkable`. Blockets mark är OSM-land minus den ytan: blocket bygger aldrig mark eller hus där ett handbyggt område redan står. I sömmen når blockets **nav** 3 m in på områdets mark (bara navet, inte marknätet, annars flimrar två markytor i varandra), så att de två navmaskerna överlappar och en figur kan lämnas över.
- **Kajkanten** (`boundary`, den osynliga väggen mot vattnet) utelämnar sträckor som ligger i ett handbyggt område och sträckor på zonens kant. Gamla stans egen `boundary` längs sömmen måste motorn öppna när områdena sys ihop; det är motorspårets sak.

## Sömmen vid Slussen

Mätt i Gamla stans `nav.png` och `city.json` (2 824 x 3 251 celler, origo [-364,25, -355,75]): hjältens gångbara celler når z = 455,0 som sydligast. Sydligaste gångbara cell per 30 m i x: x 60..90: 403,75; 90..120: 418,0; 120..150: 432,0; 150..180: 446,25; 180..210: 455,0; 210..240: 415,75. Gamla stans gångbara ring slutar alltså längs en diagonal från ungefär (65, 390) till (200, 455) tvärs över nya Slussen, och dess delar når t2_7 och t3_7 (z 448..512).

Blocket tar över söder om den ringen: OSM:s land och brodäck (Slussbron och kajdäcken) minus Gamla stans ring.

**Utfallet (sömdomaren, block (0, 0)).** De två navmaskerna hoplagda ger en sammanhängande gångväg från Gamla stans start (-80,6, 3,1) till Götgatan (38,9, 799,9), 1 227 m. Celler som är gångbara i båda maskerna: 1 380 (86 m²) inom x 146,9..194,4, z 429,6..453,1, mitt (171,9, 441,3). Vägen lämnas över mellan (149,4, 429,6) och (149,4, 431,9). Blockets start för hjälten ligger i den ytan, (153,6, 443,1).

**Höjden i sömmen.** Höjdmodellen är en markmodell: ett brodäck har vattnets höjd i den, och torget som OSM ritar över vattnet vid Slussen är en grop (ner till -4,25 m över havet i blocket efter utjämning; dataspåret mätte -6,2 m i rådata). Första bygget lade därför blockets mark under Gamla stans handbyggda däck, och i spelet stod hjälten under en yta. Terrängsteget löser det nu så här (`solve_decks`):

- i ett handbyggt områdes yta tas områdets egen höjd ur dess `terrain.bin`, så att de två terrängerna är samma tal där naven överlappar;
- brodäck (420 celler i block (0, 0)) och mark som modellen har under vattenytan (8 stycken, fyra över 400 m²: 8 269, 1 234, 611 och 512 m²; med slänterna runt de stora 15 535 celler) får sin höjd ur sina kanter: den fasta marken de möter och det handbyggda område de möter, utjämnat över ytan (Laplace, inget flöde genom vattnet).

Mätt efteråt: i de 1 380 gemensamma cellerna är blockets terräng minus Gamla stans 0,00 m i median, som mest 0,60 m under (i kanten, där utjämningen i blocket drar). Före lösningen skilde modellen och Gamla stans terräng i sömmen mellan -1,70 och +2,78 m. De lösta cellerna lyftes 2,59 m i median och som mest 16,41 m.

Det är en regel och ingen mätning: torget över vattnet blir en jämn ramp mellan kajen vid Gamla stan och Södermalms höjd, vilket inte är nya Slussens verkliga plan (flera nivåer). Det som behövs för mer är en källa för däckens höjd.

**Kvar i sömmen, motorspårets sak:** medan blocket är laddat finns inte Gamla stan. Sedd från Slussen norrut i spelet är där öppet vatten och kulissens avlägsna stränder. Kulissen utelämnar blockets mark genom `outline` i blockets `city.json` (utan den lyste kulissens Södermalm igenom som mörka fläckar på Götgatan), men ingen visar grannområdet. Gamla stans `boundary` längs sömmen stänger också dess sida.

## Vad ett block utelämnar mot Gamla stan

| Gamla stan har | Blocket |
|---|---|
| Handbyggda landmärken (`blender/landmarks/`) | inga; kyrkor och torn är OSM-volymer med pilotens tak |
| Inredda hus, rum, dörrar man går in genom | inga (`interiors: []`) |
| Fototexturer ur Mapillary | inga |
| Mätta fasadfärger, fönsteraxlar och takfot per hus (`src_assets/utseende/houses.json`) | regler: färg ur OSM där den finns (11 av 218 hus i block (0, 0)), annars ur paletten mot grannarna; fönsteraxlar 2,1 till 2,8 m efter husets id |
| Skyltar, lyktor, möbler, handgjorda navpass | pilotens skyltar av; inga navpass |
| Stjärnplatser, uppdrag | inga (`star_spots: []`) |
| Ljuskartor på fasader och mark | se Ljus |

Det som är kvar är det som går att räkna: verkliga gator, verkliga huslägen och konturer, höjder, takformer där OSM har dem, markytor per slag, träd, murar och staket, terräng.

## Husens höjd

I den här ordningen, och källan skrivs per hus i cachens `houses.json` (`eave.source`):

1. `height` i OSM: takfot = `height` minus `roof:height`; utan `roof:height` och med platt tak hela höjden, annars höjden minus 4,5 m (lägst 60 %).
2. `building:levels`: 3,9 m för bottenvåningen plus 3,1 m per våning till.
3. Litet hus (bod, garage, kiosk och liknande, eller under 40 m²): 3,0 m.
4. Grannarna: medianen av takfoten hos hus med data inom 40 m (mellan husens mittpunkter).
5. Annars fem våningar (16,3 m).

Block (0, 0), blockets egna 218 hus (mätt i planen): våningar ur OSM 137, höjd ur OSM 7, grannar 26, litet hus 10, regeln 38. Inget data bakom inloggning.

Takets lutning: piloten lutar 40 till 50 grader, vilket är Gamla stans tak. Där OSM saknar `roof:shape` och `roof:height` sätts 24 till 32 grader efter husets id (en regel för innerstadens plåttak). Takformer piloten inte bygger (mansard, kupol, pyramid) blir valmade.

## Mark, vatten och ytor

- **Land eller vatten.** Alla strandlinjer (`natural=coastline` och ledvägarna i vattenrelationerna, till exempel Mälaren) delar zonen i ytor. En yta med kustlinje runt sig får sin sort av linjens riktning (OSM: land till vänster); annars är den land om den har hus eller gator i sig. Slutna `natural=water` dras bort. Brodäck (`man_made=bridge`, broar i vägnätet med sin bredd) och bryggor läggs till om de hänger ihop med land. Största sammanhängande landstycket utanför de handbyggda områdena är blockets mark.
- **Ytor.** Körbanor (bredd ur `width`, `lanes` eller vägklassen) är asfalt med en 0,3 m kantsten av granit; cykelbanor asfalt; gågator, torg och trappor plattor eller gatsten efter `surface`; parkvägar grus; parker gräs; skog skogsbotten; bryggor plank. Det som blir över (trottoarer, förgårdar) är plattor. Gårdar som ingen gata når är grus, ett material.
- **Träd.** OSM:s egna träd och trädrader; parker och skog fylls med ett träd per 13 respektive 8 m (påhittade lägen där).
- **Barriärer.** OSM:s murar, stödmurar, staket, häckar och klippkanter stänger navet och byggs som enkla lådor (klippor byggs inte, terrängen bär dem). De öppnas vid grindar och där en väg korsar dem.

## Terräng

Samma källa som Gamla stan och Skeppsholmen: Lantmäteriets markhöjdmodell 1 m genom Mapterhorn (CC0, ingen inloggning), läst ur dataspårets 1 m-nät (`tools/innerstad/hojd.py`, `src_assets/innerstad/hojd/block_*.npy`). Saknas nätet för rutan läses Terrarium-rutorna som förut. Nätet mot rutorna i block (0, 0): medelskillnad 0,009 m, största 4,68 m (en cell i en brant; två olika interpolationer av samma data). Två kanaler som förut (mark, hus). **Nollplanet är Gamla stans** (`ref_m` ur dess `terrain.json`, 1,31 m), inte blockets egen lägsta gata, så att alla block och Gamla stan delar ett plan och ingen kant uppstår mellan dem.

Block (0, 0), mätt: gatornas höjd över nollplanet p5 1,14 m, median 25,22 m, p95 41,24 m, högst 46,98 m. Lutning på gångbar mark: median 5,5 %, p90 49,1 %, p99 197,2 %. Det är Södermalms bergskant: navet är plant och vet inget om lutning, så en figur kan gå uppför en klippa där OSM inte har ritat klippkanten. Öppet.

## Ljus

Tre lägen finns, för att valet skulle göras med tal:

| Läge | Vad |
|---|---|
| `full` | som Gamla stan: fasader och mark under 5 m får ljuskartor (10 respektive 4 px/m), resten utan |
| `ground` | en ljuskarta per del, bara på marken (2 px/m, 128 prov); alla hus, träd och barriärer i delen i ett objekt utan ljuskarta, materialen hopslagna per textur |
| `none` | ingen bakning alls |

Provdelen t1_11 (x 64..128, z 704..768: 7 hus, 38 352 trianglar, 679 fönster), byggd på alla tre sätten, mätt:

| Läge | Ritanrop | GLB, byte | Ljuskartor | Blender |
|---|---|---|---|---|
| `full` | 39 | 489 808 | 70 838 byte i 3 filer | 4,8 s |
| `ground` | 11 | 487 076 | 1 472 byte i 1 fil | 2,2 s |
| `none` | 11 | 486 984 | 0 | 0,6 s |

**Beslut: `ground`.** Det som kostar i `full` är inte byten utan ritanropen: varje hus blir ett eget objekt med egen ljuskarta, 39 anrop mot målet 12. Vinsten, sedd i bild sida vid sida (`ground` mot `full`): fasaden blir mjukare och jämnare i `full`, med skugga i gränden; i `ground` är putsen hårdare belyst av spelets eget ljus. Skillnaden syns men är liten bredvid det som saknas i övrigt (se Domarna). `ground` behåller markens bakade skuggor av husen för 1,5 kB per del. Hela block (0, 0): 0,27 MB ljuskartor i 111 filer, mot Gamla stans 21,4 MB i 611.

Två saker till gjordes för målen, båda i `tools/innerstad/region_block.py` och bara för blocken:

- **Ett objekt per del för allt som står på marken**, materialen hopslagna per textur (puts, rustik och list delar textur, och så vidare). Det är det som ger 9 ritanrop i median.
- **Lätta fönster**: 12 trianglar per fönster i stället för pilotens cirka 170 (karm, båge och spröjs som plan med textur i stället för lådor), och lister tunnare än 5 cm som en yta. Delen t1_10 gick från 169 495 till 61 973 trianglar.

## Ändringar utanför `tools/innerstad/`

Byggkedjan: tre miljövariabler, alla utan verkan när de inte är satta.

| Fil | Rad | Vad |
|---|---|---|
| `tools/slice/build_city_tiles.py` | 2 nya | `DINO_REGION_ASSETS`: områdets mapp ligger någon annanstans än `web/public/assets/regions/<id>` |
| `blender/city_build.py` | 2 nya | samma variabel |
| `blender/city_build.py` | 7 nya, 1 ändrad | `DINO_REGION_MODULE`: områdets Blender-modul ges som en fil i stället för `blender/region_<id>.py` |
| `blender/pilot_gamla_stan.py` | 1 ändrad | `DINO_REGION_SRC`: områdets OSM-utdrag ligger någon annanstans än `src_assets/regions/<id>` |
| `blender/city_build.py` | 2 nya (omgång 3) | `walkable_pieces` i `city.json`: ett block med flera landstycken; markens yta är summan av dem. Utan nyckeln ingen verkan |

Kontroll: Skeppsholmens plansteg (`tools/slice/build_region.py`) kört före och efter ändringen ger samma filer, sha256 `262a1638…` för `city.json`, `0c8b1d4c…` för `nav.png`, `0197bb26…` för `city_plan.json`. Plansteget läser ingen av de ändrade filerna. Körningen gjordes med en omdirigering av den enda fil steget skriver i `src_assets` (`osm_buildings.geojson`), eftersom huvudkatalogen är skrivskyddad för spåret.

Iakttaget på vägen: den incheckade `city.json` för Skeppsholmen (`0bcd85f9…`) är inte den plansteget skriver; nyckeln `interiors` skiljer. Ett senare steg i Skeppsholmens kedja lägger alltså till något där. Det rör inte blocken.

Spelet, för att blocket ska synas (motorspåret äger `web/src/`; det här är allt):

| Fil | Rad | Vad |
|---|---|---|
| `web/src/region.js` | 5 nya, före `export const FERRY_ROUTE` | tre rader kommentar, raden `REGIONS.block_0_0 = { id: 'block_0_0', name: 'Södermalm', base: '/assets/world/block_0_0/', missions: false, weapons: true };` och en tomrad |
| `web/src/game/shortcut.js` | 3 nya, före färjans kommentar | `gotgatan: ['block_0_0', 39, 800, 165]` och `sodermalm: ['block_0_0', 153.6, 443.1, 350]` med en rad kommentar |
| `web/tests/region.html` | 1 ändrad, 1 ny | `bas=` (en annan mapp än `regions/<id>`) och `dimma=0` |
| `web/src/region.js` | 1 ord på raden för `block_0_0` (omgång 3) | `houseLevels: true`: blocket har `terrain_houses.json`, så spelet ger varje hörn sitt eget hus nivå |

Inget i hur de två riktiga områdena laddas är rört. Blocket är ett tredje område i samma register och nås bara med genvägen. Länken `web/public/assets/world` -> `../../../src_assets/innerstad/world` måste finnas (gitignorerad).

## Dataspåret

Blockbyggaren läser sedan 2027-01-01 dataspårets delade data (grenen `innerstaden` inlagd i den här grenen):

| Vad | Hur |
|---|---|
| Rutnätet | `tools/innerstad/world.py`: `block_bounds`, `block_id`, `bit_id`, `BLOCK`, `BIT` |
| OSM | `osmdata.load_box` över rutan plus 96 m, skrivet som ett OSM-utdrag i cachen (`<block>.shared.osm`) som plansteget läser som förut. `--osm overpass` hämtar i stället själv (ett anrop, User-Agent `dinostaden-build/1.0`, inga personuppgifter); `auto` tar cellerna när alla zonens celler finns |
| Höjd | `hojd.sample` på terrängens nät |

**Samma svar ur båda källorna.** Block (0, 0) planerat ur egen Overpass-hämtning och ur cellerna, mätt: mark 403 792 m², gångbart 273 551 m², hjältens yta 260 671 m², 218 egna hus av 326 i zonen, 72 husdelar, 111 delar, 225 träd, gatornas nåbarhet 22 277 av 22 312, samma hus i varje del. Identiskt i alla tal. Utdraget ur cellerna har fler noder (15 480 mot 15 049) och linjer (3 561 mot 3 536) eftersom linjer som rör rutan kommer hela.

**Det som inte passade, eller som den som bygger ur datan behöver veta:**

- **Höjdmodellen har ingen mark under brodäck och över vatten** (dataspåret sade det). Det räcker inte att veta: utan en lösning hamnar marken under grannområdets däck. Lösningen här är en regel (se Sömmen). En källa för däckens höjd saknas.
- **Land och vatten finns inte som yta.** Cellerna har strandlinjerna som linjer; vad som är land räknar blockbyggaren själv (se Mark, vatten och ytor). Hus i vattnet (husbåtar) räknas inte som land av den regeln, men byggs som hus om de ligger i blocket: inte kontrollerat i bild.
- **`level` under noll** är nu med i regeln för vad som ligger under mark (`tunnel`, `indoor`, `layer`, `level`, `location=underground`, `covered`). I block (0, 0) ändrade det ingenting. Blocket kring T-Centralen är inte byggt, så regeln är oprövad där den betyder mest.
- **`building:part`** läses ur utdraget (72 delar i block (0, 0)); `buildings.json` används inte.
- **Tre olika `osm_base`** i ett utdrag (cellerna är hämtade med en minuts mellanrum). Ingen skillnad syntes i planen.
- **De handbyggda områdenas yta** tas ur deras `city.json` i repot, inte ur dataspårets `hand` i `world.json`.

## Domarna

Allt i tabellen och i utskrifterna är mätt av `build_block.py <bx> <bz> check` mot filerna på disk (`manifest.json`, `nav.png`, `city.json`, `terrain.bin`). Gamla stans tal är de som stod i beställningen, utom husens antal (dess `terrain.json`).

### Mot målen

| | (0, 0) | (-1, 0) | (0, 1) | Gamla stan | Mål |
|---|---|---|---|---|---|
| Delar med mark | 111 | 241 | 256 | 112 |  |
| Egna hus | 218 | 486 | 674 | 455 |  |
| Trianglar, summa | 2 260 390 | 4 343 488 | 6 406 838 | 7 550 000 |  |
| Trianglar per del, median | 14 987 | 14 098 | 21 066 | 16 180 |  |
| Trianglar per del, högst | 102 511 | 113 970 | 117 268 | 357 625 | 60 000 |
| Delar över 60 000 trianglar | 7 | 9 | 14 |  | 0 |
| Ritanrop, summa | 924 | 1 746 | 2 434 | 5 716 |  |
| Ritanrop per del, median | 9 | 10 | 10 | 21 |  |
| Ritanrop per del, högst | 12 | 13 | 13 | 245 | 12 |
| Delar över 12 ritanrop | 0 | 1 | 3 |  | 0 |
| Delarnas GLB, summa MB | 29,0 | 56,2 | 83,4 | 115,7 |  |
| Packad del (GLB och ljuskarta), median byte | 203 596 | 189 860 | 282 668 |  |  |
| Packad del, högst byte | 1 238 664 | 1 366 866 | 1 472 448 |  | 500 000 |
| Delar över 0,5 MB | 19 | 29 | 52 |  | 0 |
| Ljuskartor | 0,27 MB i 111 filer | 0,45 MB i 240 filer | 0,62 MB i 255 filer | 21,4 MB i 611 filer |  |
| Blender per del, median s | 2,3 | 2,1 | 2,2 | 8,3 |  |
| Blender, väggtid med sex samtidigt, s | 94 | 241 | 358 |  |  |

Rakt sagt:

- **Ritanropen håller målet så när som på 4 av 608 delar**, som har 13 mot 12.
- **Trianglarna håller inte målet i 30 av 608 delar.** Medianen ligger under Gamla stans i två block och över i det tätaste, (0, 1), och de tyngsta delarna är över 100 000. Det är fönstren: i t11_15 i block (0, 0) (1 864 fönster, 102 511 trianglar) ligger 28 496 trianglar i listverk, 19 826 i karmar, 19 012 i fönsterbleck, 12 162 i puts och 7 342 i butikskarmar. Nästa hävstång är att fönster ovanför bottenvåningen blir en yta med textur och att blecken blir två trianglar. Inte gjort, och hur långt det räcker är inte mätt.
- **0,5 MB håller inte i 100 av 608 delar.** De tre blockens delar väger 13,0 byte per triangel (egen uträkning: 168,6 MB genom 13 010 716 trianglar). De två målen säger alltså inte samma sak: en del på 60 000 trianglar väger omkring 0,78 MB, och 0,5 MB motsvarar omkring 39 000 trianglar. Samma hävstång som ovan.
- **Delade material**: inga texturer per hus. Varje block har en egen `tex/` på 4,8 MB med samma filer som de andra; att blocken delar en mapp är inte gjort.
- **Omstarter**: två delar av 256 i block (0, 1), t8_24 och t9_25, bland de första som startade, behövde ett andra försök och gick då igenom. Första försökets fel sparades inte (loggen skrevs över av nästa försök), så orsaken är okänd. Bygget sparar sedan dess ett misslyckat försöks logg som `blender.log.failed<n>` i delens cachemapp; den vägen är inte körd, eftersom ingen del har fallit sedan dess. Inga andra omstarter i de tre blocken utom detta: de 22 extra försöken i block (0, 0):s logg är ett enda fel, en ogiltig polygon i planen vid Slussen som fällde elva delar tre gånger var. Felet är rättat (den gångbara ytan skrivs giltig på millimeternätet) och nästa bygge av alla 111 delar gick igenom på första försöket. Loggen räknar alla körningar sedan första bygget, därav 233.

### Utskrifterna, ordagrant

Block (0, 0):

```
== TAL PER DEL (manifestet) ==
delar 111 of 111; ljus: ground
trianglar   min 9  median 14987  max 102511  summa 2260390   | Gamla stan median 16180 max 357625 summa 7550000 | mål 60000: 7 delar över
ritanrop    min 2  median 9  max 12  summa 924   | Gamla stan median 21 max 245 summa 5716 | mål 12: 0 delar över
byte glb    min 3744  median 200988  max 1235548  summa 29.0 MB   | Gamla stan summa 115.7 MB
byte ljus   min 344  median 2452  max 4794  summa 0.27 MB i 111 filer   | Gamla stan 21.4 MB i 611 filer
packad del  min 4088  median 203596  max 1238664   | mål 500000: 19 delar över
Blender s   min 1.3  median 2.3  max 5.7  summa 265   | Gamla stan median 8.3
körningar 233, delar som behövde nytt försök 11 (22 extra försök), misslyckade []
== NÅBARHET (nav.png och city.json på disk) ==
starten gångbar: True; sammanhängande stycken i hjältens nav: 2; gångbara celler utanför startens stycke: 11778
namngivna gator (city.json streets): 12422 av 12422 punkter inom 1,5 m från nåbar mark; gator med missar: []
alla gångbara OSM-vägar i blocket (provpunkt varje meter, inom 1,0 m): 22277 av 22312; vägar med missar: 6
   miss: väg 1523397946  (footway) 8 av 8 punkter, först vid [47.055, 558.43]
   miss: väg 1523397953  (footway) 8 av 8 punkter, först vid [54.673, 556.592]
   miss: väg 1523397944  (footway) 7 av 7 punkter, först vid [54.673, 556.592]
   miss: väg 1523397945  (footway) 7 av 7 punkter, först vid [61.317, 554.887]
   miss: väg 1523409676  (footway) 4 av 5 punkter, först vid [79.262, 611.612]
   miss: väg 1358623119  (footway) 1 av 3 punkter, först vid [46.571, 598.478]
gångbara celler inne i hus (två celler innanför konturen): 0
== SÖMMEN mot gamla_stan (de två navmaskerna hoplagda) ==
från [-80.62, 3.12] (bara gamla_stans nav) till [38.88, 799.88] (bara blockets nav): sammanhängande gångväg True
celler gångbara i båda maskerna: 1380 (86 m2), inom [146.9, 429.6, 194.4, 453.1], mitt [171.9, 441.3]
markhöjden i de gemensamma cellerna, blockets terräng minus gamla_stans (m): {'min': -0.6, 'median': 0.0, 'max': 0.0, 'owner_median': 1.91}
kortaste vägen 1227.0 m (4-grannar); överlämningen sker mellan [149.38, 429.62] och [149.38, 431.88] (10 celler av vägen i båda maskerna)
```

Block (-1, 0):

```
== TAL PER DEL (manifestet) ==
delar 241 of 241; ljus: ground
trianglar   min 12  median 14098  max 113970  summa 4343488   | Gamla stan median 16180 max 357625 summa 7550000 | mål 60000: 9 delar över
ritanrop    min 1  median 10  max 13  summa 1746   | Gamla stan median 21 max 245 summa 5716 | mål 12: 1 delar över
byte glb    min 3788  median 187180  max 1363240  summa 56.2 MB   | Gamla stan summa 115.7 MB
byte ljus   min 0  median 1876  max 5142  summa 0.45 MB i 240 filer   | Gamla stan 21.4 MB i 611 filer
packad del  min 4124  median 189860  max 1366866   | mål 500000: 29 delar över
Blender s   min 1.1  median 2.1  max 4.1  summa 490   | Gamla stan median 8.3
körningar 241, delar som behövde nytt försök 0 (0 extra försök), misslyckade []
== NÅBARHET (nav.png och city.json på disk) ==
starten gångbar: True; sammanhängande stycken i hjältens nav: 5; gångbara celler utanför startens stycke: 44812
namngivna gator (city.json streets): 23503 av 23504 punkter inom 1,5 m från nåbar mark; gator med missar: [('Hebbes bro', 1, 38)]
alla gångbara OSM-vägar i blocket (provpunkt varje meter, inom 1,0 m): 31070 av 31142; vägar med missar: 5
   miss: väg 107846759  (footway) 54 av 57 punkter, först vid [-897.493, 477.934]
   miss: väg 119648829  (footway) 12 av 12 punkter, först vid [-62.916, 793.641]
   miss: väg 1521238260  (footway) 2 av 12 punkter, först vid [-428.419, 895.551]
   miss: väg 1521238261  (footway) 2 av 15 punkter, först vid [-428.419, 895.551]
   miss: väg 1521238262  (footway) 2 av 12 punkter, först vid [-428.419, 895.551]
gångbara celler inne i hus (två celler innanför konturen): 0
== SÖMMEN mot gamla_stan (de två navmaskerna hoplagda) ==
från [-80.62, 3.12] (bara gamla_stans nav) till [-274.38, 197.62] (bara blockets nav): sammanhängande gångväg True
celler gångbara i båda maskerna: 2655 (166 m2), inom [-230.6, 266.6, -143.9, 292.4], mitt [-188.8, 275.2]
markhöjden i de gemensamma cellerna, blockets terräng minus gamla_stans (m): {'min': -0.0, 'median': 0.0, 'max': 0.0, 'owner_median': 1.31}
kortaste vägen: inte räknad (vägen lämnar fönstret på 100 m runt ändpunkterna och sömmen)
```

Block (0, 1):

```
== TAL PER DEL (manifestet) ==
delar 256 of 256; ljus: ground
trianglar   min 39  median 21066  max 117268  summa 6406838   | Gamla stan median 16180 max 357625 summa 7550000 | mål 60000: 14 delar över
ritanrop    min 1  median 10  max 13  summa 2434   | Gamla stan median 21 max 245 summa 5716 | mål 12: 3 delar över
byte glb    min 2968  median 280888  max 1471476  summa 83.4 MB   | Gamla stan summa 115.7 MB
byte ljus   min 0  median 2434  max 4874  summa 0.62 MB i 255 filer   | Gamla stan 21.4 MB i 611 filer
packad del  min 3560  median 282668  max 1472448   | mål 500000: 52 delar över
Blender s   min 1.3  median 2.2  max 3.2  summa 559   | Gamla stan median 8.3
körningar 256, delar som behövde nytt försök 2 (2 extra försök), misslyckade []
== NÅBARHET (nav.png och city.json på disk) ==
starten gångbar: True; sammanhängande stycken i hjältens nav: 9; gångbara celler utanför startens stycke: 29191
namngivna gator (city.json streets): 27414 av 27414 punkter inom 1,5 m från nåbar mark; gator med missar: []
alla gångbara OSM-vägar i blocket (provpunkt varje meter, inom 1,0 m): 47124 av 47142; vägar med missar: 4
   miss: väg 1395545693  (footway) 14 av 232 punkter, först vid [631.956, 1300.996]
   miss: väg 151885025  (footway) 2 av 54 punkter, först vid [113.198, 2047.834]
   miss: väg 1510479297  (footway) 1 av 2 punkter, först vid [310.506, 1893.375]
   miss: väg 1510479317  (footway) 1 av 2 punkter, först vid [328.583, 1881.607]
gångbara celler inne i hus (två celler innanför konturen): 0
```

### Nåbarheten, läst

- **Block (0, 0).** Alla 12 422 punkter på de namngivna gatorna når hjältens mark. Av alla gångbara OSM-vägar (en punkt per meter) nås 22 277 av 22 312; sex korta gångvägar vid x 47..79, z 554..612 missas. Varför är inte undersökt. Det andra stycket i navet (11 778 celler, 736 m²) ligger vid x 0..30, z 825,5..869,5 mot västkanten och hänger ihop med resten bara genom block (-1, 0): navet skärs i blockets kant, så det är väntat, och det försvinner när motorn lägger två blocks nav kant i kant.
- **Block (-1, 0).** 23 503 av 23 504 punkter på namngivna gator (en punkt på Hebbes bro missas), 31 070 av 31 142 på alla gångbara vägar. Fem stycken i navet, 44 812 celler (2 801 m²) utanför startens stycke; var de ligger är inte undersökt. Sömmen mot Gamla stan ligger vid Centralbrons norra ände, 2 655 gemensamma celler (166 m²) inom x -230,6..-143,9, z 266,6..292,4, och terrängerna skiljer 0,00 m där.
- **Block (0, 1).** Alla 27 414 punkter på namngivna gator, 47 124 av 47 142 på alla gångbara vägar. Nio stycken i navet, 29 191 celler (1 824 m²) utanför startens stycke; var de ligger är inte undersökt. Inget handbyggt område gränsar, så ingen söm.
- **Inget nav inne i hus** i något block (två celler innanför konturen).
- **Vad domaren inte ser:** lutning. Navet är plant. I block (0, 0) lutar en procent av den gångbara marken mer än 197 %, alltså klippa som OSM inte har ritat som klippkant. En figur kan gå där.

### Bilderna

Bilderna ligger utanför git i `blender/cache/innerstad/bilder/<block>/`, tagna med `tools/innerstad/bilder.mjs` (testsidan `web/tests/region.html?bas=...&dimma=0`, och spelet med `spel:`). Jag har tittat på var och en som nämns här. Bilderna 1 till 7 av block (0, 0) är tagna på första bygget, före bytet till delad data och före höjdlösningen; planen är densamma i båda (se Dataspåret) och höjden ändrades på brodäck och över vatten, i övrigt 0,009 m i medel. Bilderna 4b, 8b, 9b, 10 och 11 och alla bilder av de andra blocken är tagna på det slutliga bygget.

**Block (0, 0).**

| Bild | Vad som syns | Vad som är fel |
|---|---|---|
| `1_gotgatan_syd` | Götgatan söderut från Slussen: en trovärdig gatukanjon, asfalt, trottoarer i gatsten, putsade hus med fönster, valvportar och butiksfönster | ingen kantstenshöjd (allt i ett plan), fasaderna är av samma sort, gatan slutar i tomhet vid blockets kant |
| `2_tvargata_hokens` | en tvärgata uppför backen, gult hus till vänster, grått till höger | butiksfönstren är platta beige rutor utan glas, samma fönster överallt, samma puts i stor skala så att fläckarna syns, ingenting i gatan |
| `3_mosebacke` | Mosebacke torg med träd, gräs och gatsten, hus runt om | träden är grova klumpar med tjocka stammar |
| `5_ovan` | blocket uppifrån | stora platta grå tak utan textur dominerar, svarta sadeltak, marken blekt blåvit, barriärerna som tjocka svarta streck |
| `6_fasad` | en fasad på nära håll: puts, fönster med ljusa karmar, bleck, en valvport, en källarlucka, sockel | rutorna speglar inget, butiksrutan är en tom yta, ingen skylt, inget stuprör, ingen lykta |
| `7_katarinavagen` | Katarinavägen uppför, terrängen bär vägen | bergväggen är en slät vit kulle med gatstenstextur, ingen klippa; en lång gul fasad med hundratals likadana fönster |
| `8b_spel_gotgatan` | i spelet, Götgatan: hon står på gatan med blastern, blå himmel, hus på båda sidor, markiser | ingen människa eller dinosaurie i bild (spelets tillstånd sade 5 dinosaurier och 18 människor vid liv sex sekunder efter start; var de stod är inte kontrollerat) |
| `9b_spel_sodermalm` | i spelet, i sömmen vid Slussen: hon står på däcket i rätt höjd, vatten och fjärran stränder bakom ett byggstaket | Gamla stan finns inte (bara vatten där ön ska stå); kulissens betongbarriärer och byggstaket från Slussen står kvar på blockets mark och skymmer henne |
| `10_slussen_syd`, `11_slussen_torg` | torget över vattnet vid Slussen, söderut | en kal yta av plattor och asfaltfiler i en jämn ramp, stödkanter mot vattnet, ingenting på den |
| `4b_tillbaka_region` | från sömmen mot Gamla stan på testsidan | blockets däck slutar i en skuren kant; testsidan visar varken vatten eller grannområdet |

Före rättningarna syntes två fel i spelet som nu är borta: mörka platta fläckar på Götgatan (kulissens Södermalm som låg i samma plan; löst med `outline`) och en yta över hennes huvud i sömmen (blockets mark låg under däckets höjd; löst i terrängsteget).

**Block (-1, 0).**

| Bild | Vad som syns | Vad som är fel |
|---|---|---|
| `1_hornsgatan_ost` | Hornsgatan österut: två körbanor med en remsa gatsten emellan, hus till höger, en liten paviljong på en stor stenlagd yta | mycket tom och bred; inga träd i gatan, ingen kantstenshöjd |
| `2_bastugatan_ost` | Bastugatan: en smal krokig backgata med en valvport och röd dörr | det bästa av bilderna. Körbanan är asfalt där OSM inte säger annat, huset till vänster saknar trottoar |
| `3_soder_malarstrand_vast` | Söder Mälarstrand västerut: en bred körbana, kajen som ett stort fält av gatsten, två hus långt bort | kajen är tom (inga båtar, träd eller bilar), stödmuren till vänster är ett svart band, Mariaberget en slät blåvit kulle |
| `4_centralbron_norr` | Centralbron norrut: ett brett asfaltdäck i jämn höjd | inga räcken, inga filer, ingen järnväg bredvid; asfaltens textur upprepas i långa strimmor; däcket slutar i tomhet där Gamla stan tar vid |
| `5_ovan` | blocket uppifrån: hus i rosa, gult och rött, en park med träd | **trasiga tak**: på några hus med invecklad kontur är taket en skrynklig hög av spetsiga trianglar, och ett långt hus har ett enda platt svart tak. Marken blekt blåvit med tjocka svarta streck (barriärerna) |

**Block (0, 1).**

| Bild | Vad som syns | Vad som är fel |
|---|---|---|
| `1_gotgatan_syd` | Götgatan söderut vid Medborgarplatsen: en stor yta av gatsten med en asfaltremsa, hus med markiser längre bort, en rödbrun fasad med butiksfönster | asfalten ligger i konstiga former (en remsa som sväller till en rund fläck där vägar möts), ytan är tom, butiksrutan är en beige yta |
| `4_ovan` | kvarteren uppifrån: slutna kvarter med svarta tak och kupor, fasader i beige, gult och rosa med fönster i rader, en parkremsa med träd, gårdar | den bästa av bilderna uppifrån: det läser som stenstaden. Taken är alla svarta, gårdarna blekt blåvita eller grusbeige med svarta murstreck, enstaka tak har trasig geometri |

`2_folkungagatan_ost` och `3_katarina_bangata_ost` är tagna men inte granskade.

### Hur långt under Gamla stan

Gatorna är de rätta, husen står där de står, höjderna stämmer i stort och backarna finns. Det ser ut som en modell av staden, inte som staden. Gamla stan har per hus mätt färg, fönsteraxlar och takfot, fototexturer, handbyggda landmärken, skyltar, lyktor, bakat ljus på fasaderna och rum man går in i. Blocken har en enda sorts hus: samma fönster, samma puts i några färger, samma port. Taken är svarta eller grå ytor. Marken är platt utan kantsten. Träden är klumpar. Ingenting står i gatan.

Det som skulle lyfta mest, i min ordning (en bedömning ur bilderna, inte mätt):

1. **Hus av flera sorter.** Regler per hustyp (ålder ur OSM där den finns, annars ur höjd, bredd och takform): burspråk, balkonger, stuprör, butiksrutor av mörkt glas i stället för beige ytor. Södermalm har hus från 1700-tal till 1960-tal och i dag är alla samma hus.
2. **Taken.** Plåttextur med falsar, skorstenar, kupor; och de trasiga taken på invecklade konturer måste bort. Allt som ses uppifrån eller från en höjd (Katarinavägen, Monteliusvägen) är tak.
3. **Gatan.** Kantsten med höjd, lyktor, skyltar, parkerade bilar, cykelställ. Mycket av det kan motorn ställa ut ur data.
4. **Berget.** Där marken lutar mer än omkring 60 % borde den vara berg och inte plattor, och navet borde stängas.
5. **Träden.** En delad trädmodell i stället för en klump per träd i delen.
6. **Slussen och broarna.** Däckens verkliga höjd, räcken, filer.

### Tid och uppräkning

Mätt på den här maskinen, på nätström, sex Blender samtidigt:

| Block | Delar | Egna hus | Plan | Blender, väggtid | Hela kedjan |
|---|---|---|---|---|---|
| (0, 0) | 111 | 218 | 25,5 s | 94 s | omkring 2 min 10 s (stegen körda var för sig) |
| (-1, 0) | 241 | 486 | 41,8 s | 241 s | 288 s |
| (0, 1) | 256 | 674 | 50,5 s | 358 s | 410 s (bilder togs samtidigt) |

Block (0, 1) byggdes medan bilder togs av block (-1, 0), så dess tid är något för hög.

Uppräkning, **egen uträkning**: de 3 blocken gav 1,14 s väggtid per del i Blender och 0,28 MB per del. Dataspårets `world.json` har 59 block med mark i någon stadsdel, omkring 10 879 delar med mark (landandelen gånger 256) och 14 656 hus. Det ger omkring 3,4 timmar Blender och 39 minuter planering för hela innerstaden, och omkring 3,0 GB delar och 233 miljoner trianglar. Osäkert åt två håll: Norrmalm och Östermalm har högre hus med fler fönster än Södermalms norra kant, och Djurgården har nästan inga. Storleken är det som bör ändra ett beslut: omkring 3 GB delar mot Gamla stans 115,7 MB. Hur så mycket ska ligga ute är inte avgjort, och det är inte prövat.

### Inte verifierat

- **`things.json` och `pvs/` finns inte för blocken** (404 vid laddning; spelet går ändå). Bakningarna `web/scripts/kollision_baka.mjs` och `pvs_bake.mjs` är skrivna för de två områdena (`O=gamla|skepps`, `REGION=gamla_stan|skeppsholmen`) och behöver ta ett område ur registret.
- **Ingen domare ur skyddsnätet är körd** mot ändringen i `web/src/` (en rad i registret, två genvägar). Att spelet når läget `play` på båda genvägarna är det enda som är kört.
- **Bildtid och iPad**: inte mätt.
- **Block (-1, 0) och (0, 1) är inte sedda i spelet**, bara på testsidan; de står inte i registret.
- **Folket och dinosaurierna i blocket**: bara räknade, inte sedda.
- **Ljusbeslutet** vilar på en provdel.
- **Husbåtar**, **tunnlar under mark** (T-Centralen) och **hus över gator**: inte prövade i de här tre blocken.
- **Gamla stans `boundary`** i sömmen och visningen av grannområdet: motorspårets.

## Omgång 2 (2027-01-01): vikten, trasig geometri, marken, hus av flera slag, svåra block, drivaren

Beställningen var sex steg i ordning, vart och ett dömt i bilder från samma ståndpunkter som i första omgången och i tal per del. Allt här är mätt om inget annat sägs. Bilderna ligger i `blender/cache/innerstad/bilder/r2/` (utanför git).

### Steg 1: vikten

Fönstren ovanför första våningen över bottenvåningen är en texturerad yta (en ruta ur atlasen `tex/window_face.webp`, 4 × 2 rutor, ritad av `make_textures`), 5 cm utanför väggen, utan hål i väggen, utan nisch och utan bleck. Bottenvåningen och våningen över den har kvar sina modellerade fönster, och deras bleck är fyra trianglar. Växeln är `--windows far|light|full` (`far` är standard).

| Block | Trianglar före → efter | GLB-byte före → efter | Delar över 60 000 tri | Delar över 0,5 MB | Rått → meshopt | På disk → gzip 6 / brotli 5 / brotli 11 |
|---|---|---|---|---|---|---|
| (0, 0), 111 delar | 2 260 390 → 1 219 402 (54 %) | 28 983 188 → 12 589 080 (43 %) | 7 → 0 | 19 → 0 | 56,92 → 12,59 MB | 12,59 → 6,00 / 5,85 / 5,50 MB |
| (-1, 0), 241 delar | 4 343 488 → 2 295 854 (53 %) | 56 249 056 → 24 160 760 (43 %) | 9 → 0 | 28 → 0 | 107,44 → 24,16 MB | 24,17 → 11,40 / 11,07 / 10,40 MB |
| (0, 1), 256 delar | 6 406 838 → 3 233 718 (50 %) | 83 430 208 → 34 094 720 (41 %) | 14 → 0 | 51 → 0 | 151,94 → 34,09 MB | 34,10 → 16,08 / 15,64 / 14,70 MB |

De tyngsta delarna i (0, 1): t13_17 117 268 → 46 564 trianglar och 1 442 592 → 423 228 byte, t4_31 117 092 → 52 306 och 1 471 476 → 486 428, t3_24 93 091 → 55 218 och 1 139 048 → 493 176.

**Över tråden.** Delarna är redan meshopt-packade (`gltfpack -cc`, `EXT_meshopt_compression`; rått till packat är 22 %) och avkodaren är inkopplad i `web/src/city.js`. Den utlagda sajten svarar med `content-encoding: br` på `.glb` (prövat med curl). Vilken brotli-nivå värden använder vet jag inte, så `tools/innerstad/vikt.mjs <blockmapp> [--before <manifest>]` mäter gzip 6, brotli 5 och brotli 11, som ramar in den. Ett block på 256 delar är alltså 15 till 16 MB över tråden, mot 34 MB på disk. Inget formatbyte behövs för målen.

**En gemensam `tex/`.** `src_assets/innerstad/world/tex/` (5,0 MB, en gång för alla block; förut 4,8 MB i varje block). Blockets `tex` är en länk till `../tex`, och varje dels bilder pekar på `../../tex/<namn>` räknat från `<block>/tiles/`. Motorn och deployen behöver veta tre saker: (1) adressen är två steg upp från delen, så en skärare som flyttar delar måste behålla djupet eller skriva om adresserna, (2) en kopia som följer länkar dubblerar mappen per block, (3) testsidan `web/tests/region.html` har två nya rader som leder `/assets/tex/` till mappen bredvid blocket när `bas=` är satt.

### Steg 2: trasig geometri

- **Taken.** Piloten lägger en nock över hela konturen, och på ett L, ett U, en kil eller en rad med hack blir det taggar. Regeln `roof_unsound`: ett hus med gård, eller med en yta under 96 % av sin minsta omskrivna rektangel, får ett kjoltak: plåt som stiger från takfoten runt om (konturen indragen 2,4, 1,7 eller 1,1 m, högst 2,6 m upp) till en platt topp, med sarg och skorstenar. Gränsen var 80 % i första försöket och 90 % i andra, och bilden ovanifrån över (-1, 0) hade båda gångerna kvar skrynkliga tak; med 96 % är de färre men inte borta (se Resultat). Med 80 %: (0, 0) 112 av 255 huskroppar, (-1, 0) 199 av 573, (0, 1) 266 av 801, alla för konturen och inget för gård (konturerna når piloten utan hål). Talen med 96 % står under Resultat. Ett funkishus med osund kontur får platt tak i stället för kjoltak.
- **De svarta remsorna var staket.** OSM:s `barrier=fence` (2,7 km i (0, 0), 5,2 km i (-1, 0), 7,0 km i (0, 1)) byggdes som en tät nästan svart skiva, 1,2 m hög. Nu är de räcken: stolpar var 2,4 m och tre liggare i järn, 1,1 m. Murar och stödmurar var redan ljus sten.
- **Markens färg ovanifrån.** Testsidans ljus gör marken blekt blåvit. Gamla stan ser likadan ut på samma sida (bilden `s3_gs_ovan.png`: Stortorget är lika blekt), så det är sidans ljus och inget fel i blocken. I spelet är marken grå (bilden `s3_00_spel_gotgatan.png`).

### Steg 3: marken

- **Körbanor med rena kanter.** Varje bilväg buffras med sin breddklass, platt ände och geringshörn, och där minst två vägändar möts läggs en skiva med den smalaste bredden. Inga rundade flikar.
- **Kantsten med höjd.** Körbanan ligger på 0 och allt annat 12 cm över. Kantens sida är egna ytor längs körbanans rand. Gamla stan gör så här: trottoaren är ett eget nät (`sidewalks.json`, `web/src/dressing.js`) och `curb.png` (tecknat avstånd, 0,5 m per ruta) lyfter det som går (`terrain.js` `loadCurb`, `curbAt`); navet har inget steg alls. Blocket skriver samma `curb.png` och `sidewalks.json` (utan trottoarnät, de ligger i delarna) och en tom `dressing.json`, och märket `dressing: true` står på blockets rad i `web/src/region.js`.
- **Trottoarer i plattor**, inte gatsten överallt: Poly Havens `concrete_pavement` (CC0), ljusad. Kantstenen och körfältsfärgen ligger i samma material med full färg i hörnen, trottoaren tas ner med sin (ett ritanrop mindre per del än med egen kantstenstextur).
- **Brant mark är berg eller gräs.** Lutningen ur dataspårets 1 m-rutnät (gauss σ 1): från 0,6 berg, från 0,33 gräs, fläckar under 40 m² bort, inte på brodäck, inte inom 3 m från en körbana och inte vid stranden. Dessutom OSM:s `natural=cliff` och `bare_rock`. Bergets textur är Poly Havens `lichen_rock` (CC0) tagen till grått.
- **Körfältslinjer bara där datan har körfält** (`lanes>=2`): 3 m färg, 9 m lucka.
- **Trottoar bara i staden.** Det som blir över mellan körbana och hus är trottoar inom 7 m från en körbana och samtidigt inom 30 m från ett hus, gårdsgrus inom 10 m från ett hus, och gräs annars. Förut fick varje landsväg på Djurgården 7 m trottoar på var sida.
- **Vatten och land.** En yta som strandlinjerna skär ut är land när kustlinjen säger det, annars när den har hus eller gator. Den andra regeln räckte inte: Riddarfjärden i block (-1, 0), 384 072 m² med fyra hus och en vägnod i kanten, byggdes som gångbar gräsmatta ända sedan första omgången, och det syntes inte i bilderna utan i drivarens kantkontroll (1 961 kantceller gångbara bara på ena sidan). Nu dras dataspårets lösta vatten (`osm/derived/water.json`, ytor över 20 000 m²) bort från sådana ytor; det gör aldrig land av vatten. Slutna `place=island` och `islet` läggs till som land. Block (-1, 0) gick från 241 till 166 delar och hjältens nav från 643 228 till 331 959 m².
- **Fontäner och bassänger** (`water=fountain`, `basin`, `reflecting_pool`, `pond`, `pool`, `amenity=fountain`, simbassänger) skärs inte ut ur marken: Sergels torgs fontän var en grop ner till havsnivån. De byggs som plattor innanför sin kant.
- **Ensamma hus utan våningar och höjd** får takfot efter ytan (6,2 m under 250 m², 9,3 m under 600 m², annars 16,3 m) i stället för fem våningar överallt.
- **Nav och lutning.** Varken Gamla stans kedja eller spelet har någon lutningsregel, och blocken gör likadant. Domaren mäter lutningen på gångbara celler mot den byggda terrängen.

| Block | Ytor i planen, m² | Körbana | Körfältslinjer | Gångbart brantare än 18°, 31°, 45° |
|---|---|---|---|---|
| (0, 0) | plank 338, kantsten 14 295, asfalt 85 189, gatsten 3 419, plattor 17 121, berg 19 006, grus 4 809, gräs 40 746 | 73 734 m² ur 453 vägar, 352 korsningar slutna | 24 vägar, 975 m färg | 37 560, 18 508, 6 910 m² av 260 671 |
| (-1, 0) | plank 141, kantsten 28 473, asfalt 128 718, gatsten 10 742, plattor 21 169, berg 17 871, grus 5 573, skog 2 841, gräs 41 946 | 115 293 m² ur 286 vägar, 162 korsningar | 38 vägar, 1 341 m | 29 844, 13 090, 5 542 m² av 643 228 |
| (0, 1) | kantsten 14 590, asfalt 211 959, gatsten 2 199, plattor 26 387, berg 13 828, grus 30 331, skog 5 076, gräs 128 282 | 151 966 m² ur 954 vägar, 815 korsningar | 48 vägar, 1 536 m | 20 427, 2 058, 243 m² av 566 949 |

Tabellen är från bygget efter steg 3, före vattenregeln: raden för (-1, 0) räknar Riddarfjärden som land. Talen från slutbygget står under Resultat.

Ritanropen steg med marken och husslagen: efter första bygget med de nya ytorna låg 20 av 111, 40 av 241 och 25 av 256 delar över 12 (högst 15, 14, 14), och i drivarens första körning med husslagen 22, 50 och 25 (högst 16, 15, 14). Därför slogs kantsten, färg och plattor ihop till ett material (också kantens sidor), skog till gräsets, och sten, sockel och löv till putsens. `glass` och `shopglass` står kvar som egna, eftersom spelet känner dem på namnet. Talen efter det står under Resultat.

### Steg 4: hus av flera slag

Slaget väljs i planen (`house_kinds` i `build_block.py`), samma svar varje gång för samma data, och skrivs med sin regel i `houses.json` (`kind.name`, `kind.source`). `start_date` finns på 10, 13 och 9 av blockens egna hus (2 %), så reglerna lutar sig mot `building`, våningarna, `roof:shape`, materialet, gatan och husets egen form: hur stor del av konturen som är brandmur mot en granne, och husdjupet (djupet hos rektangeln med samma yta och omkrets).

| Slag | Regel, i den här ordningen | Utseende |
|---|---|---|
| `church` | `building=church`, `chapel`, `cathedral` eller kristen `amenity=place_of_worship` | Ljus puts, glesa höga fönster, brant tak, ärgad eller svart plåt. En del märkt torn (`building:part=tower`, `man_made=tower`, `tower:type`) får tornkropp och spira; en kyrka utan torndel får ett torn i väständen (regel, inte data). `roof:shape=dome` blir en kupol, `pyramidal` och `cone` en spets. |
| `small` | uthus, kiosker, båtar, eller under 40 m² | Som förut. |
| `wood` | `building:material=wood`, eller högst två våningar och 350 m² vid en gata i listan `WOOD_STREETS` (Fjällgatan, Stigbergsgatan, Mäster Mikaels gata, Lotsgatan, Bastugatan, Yttersta Tvärgränd med flera: allmän kunskap om staden, inte data, inte kontrollerad hus för hus) | Panel (Skeppsholmens `boards_detail`), faluröd, gul eller ljus, vita foder och knutar, lågt, rött tegeltak. |
| efter `start_date` | före 1870 `old`, till 1915 `stone`, till 1932 `classic20`, till 1959 `funkis`, senare `modern` | |
| `modern` | `roof:shape=flat`, minst åtta våningar, eller kontor och handel med minst sju våningar eller 1 500 m² | Fönsterband (rutor 2,0 till 3,1 m med smala poster), inga omfattningar, ingen gesims, platt tak, betonggrått, tegelbrunt eller plåtfärg. |
| `funkis` | fristående (under 5 % brandmur): lamell med 3 till 5 våningar, husdjup högst 12,5 m och längd minst 2,5 gånger djupet, eller punkthus med 6 till 7 våningar under 700 m² | Slät ljus puts, breda fönster med en smal och en bred ruta, balkonger framför vart tredje fönster ungefär, platt tak eller låg lutning. |
| `classic20` | sammanbyggt, minst tre och högst fem våningar, husdjup högst 11 m | Slät puts i mättade jordfärger, våningsband, inga omfattningar, brantare tak, tegel på en tredjedel. |
| `stone` | övrigt sammanbyggt med minst tre våningar | Mörkare, rusticerad bottenvåning (4,2 m), gesims, omfattningar, högre våningar (3,35 m), bredare fönster, butiker. |
| `old` | övriga hus med en eller två våningar | Gamla stans regler, rött tegel på låga hus. |
| `default` | ingen regel | Gamla stans regler som i första omgången. |

Våningarna för hus som OSM inte ger vare sig våningar eller höjd kommer ur planens takfot (grannarnas median), så regeln körs två gånger. Takens plåt: svart mest, mörkgrå, oxidröd, ärgad och zink ur `SHEET`; tegel bara på nock- och valmtak. Färgerna där OSM inte ger någon står i `KIND_TINTS` och håller sig i Gamla stans familj. Slagen delar material: panelen är ett nytt (`boards`), resten är färg i hörnen och rutor ur fönsteratlasen (`stone`, `funkis`, `band`, `wood`).

Hur många hus varje regel fångar står per block i domarens avsnitt `== HUSSLAG ==` och i tabellen under Drivaren.

### Steg 5: de svåra blocken

- **(-1, -1) Norrmalm:** T-Centralen (x -654, z -667) och Sergels torg (x -335, z -846) ligger båda här, enligt `world.py`.
- **(2, 0) Djurgården:** ring 4, 67 hus, 1,6 % bebyggt, 53 % vatten (Waldemarsudde och södra stranden).

Vad domaren och bilderna visade står under Resultat nedan.

**Ett känt fel som rör alla block med flera öar: bara det största landstycket i ett block byggs** (`land = pieces[0]` i `step_plan`; felet står skrivet i koden). I (-1, 0) faller Riddarholmens södra halva bort (54 228 m²; holmen går över blockgränsen z = 0). Block (-1, -1) går fram till kanten vid x -534 till -280 och möter inget: 829 kantceller är gångbara bara på den sidan. Att bygga alla stycken (`unary_union(pieces)`) gav delarna (180 i stället för 166) men föll på att planen längre ner och hjältens nav räknar med ett stycke, och togs tillbaka. Det här ska avgöras före körningen av alla 59 block: varje block med en holme eller en udde skild från blockets största land tappar den.

### Steg 6: drivaren

```
python3 -I tools/innerstad/build_all.py --dry                 # ordningen och vad en körning skulle göra
python3 -I tools/innerstad/build_all.py                       # alla 59 block med stadsdelsmark
python3 -I tools/innerstad/build_all.py --blocks "0,0 -1,0"   # bara de här
python3 -I tools/innerstad/build_all.py --table               # inget bygge: tabellen och navens fogar ur det som ligger på disk
```

- **Ordningen** är `world.json`: ring för ring (1 Södermalms norra kant, 2 Norrmalm, 3 resten innanför tullarna, 4 Djurgården, 5 Gärdet, 6 Hjorthagen och Norra Djurgården, 7 Essingeöarna), närmast först inom ringen.
- **Fryst kod.** `build_block.py` och `region_block.py` kopieras till `blender/cache/innerstad/kod/<sha>/` och körningen använder kopian, så koden kan ändras medan den går. Dataspårets moduler och `blender/*.py` fryses inte.
- **Återupptas per block och per del.** Ett block byggt ur samma kod hoppas över. Ett avbrutet block fortsätter: planen behålls, och varje del har en stämpel (`built_from.txt`: regionmodulen, planen och inställningarna) så att delar byggda ur samma sak står kvar och allt annat byggs om utan `--force`.
- **Delar som planen inte längre har tas bort** ur blockets `tiles/`, `lm/` och cachen när hela blocket byggs (inte med `--only`), så att blocket på disk alltid är en hel och samstämmig uppsättning. Efter vattenregeln låg annars 75 gamla delar kvar i (-1, 0).
- **Bara nätström:** före varje block, och körningen väntar (högst 12 timmar) medan datorn går på batteri.
- **Sex Blender** (`--jobs 6`).
- **Ett misslyckat block** skrivs upp (`failed`, eller `partial` om domaren gick men delar föll) och körningen går vidare; nästa körning försöker igen.
- **Utskrifter:** en rad per block i `src_assets/innerstad/world/build_all.log`, varje blocks domartal i `src_assets/innerstad/world/blocks.json`, blockets hela utskrift (domaren ordagrant) i `blender/cache/innerstad/logg/<block>.txt`, och tabellen här nedanför mellan märkena.
- **Grannarnas nav kant i kant.** Varje blocks `nav.png` täcker precis sin kvadrat på 1 024 m i rutor om 0,25 m, så två grannar ligger kant i kant utan omräkning. Efter körningen läggs hjältens nav i alla byggda block mot sina byggda grannar: ett stycke som blocket ensamt inte når från sitt största stycke räknas som fogat när det möter gångbara celler över en kant (`blocks.json` nyckeln `nav`, per block och per par).

Drivarens tabell (skrivs av `build_all.py`):

<!-- blocks:start (tools/innerstad/build_all.py skriver här) -->
| Block | Ring | Stadsdel | Läge | Delar | Trianglar | Största del | Ritanrop max | Över mål (tri, anrop, byte) | GLB MB | Hus per slag | Gångvägar nådda | Celler utanför största stycket, ensam och med grannar | Misslyckade delar | Sekunder |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| (-1, 0) | 1 | Södermalm | ok | 180 of 180 | 2290415 | 49340 | 14 | 0, 17, 0 | 24.5 | stone 222, classic20 89, old 73, default 29, funkis 23, small 20, modern 17, church 5, wood 5 | 30973 av 31045 | 410742 och 31691 | 0 | 225 |
| (0, 0) | 1 | Södermalm | ok | 117 of 117 | 1237508 | 42358 | 15 | 0, 13, 0 | 13.2 | classic20 56, old 47, stone 33, default 27, funkis 20, small 17, wood 8, modern 7, church 3 | 22359 av 22394 | 24322 och 0 | 0 | 157 |
| (-1, -1) | 2 | Norrmalm | ok | 219 of 219 | 1691043 | 38654 | 14 | 0, 5, 0 | 18.5 | modern 61, stone 60, classic20 39, old 33, default 13, small 9, church 2, funkis 2 | 40497 av 41411 | 12780 och 0 | 0 | 413 |
| (0, 1) | 3 | Södermalm | ok | 256 of 256 | 3310407 | 55555 | 13 | 0, 5, 1 | 35.3 | stone 388, classic20 74, old 59, small 51, default 49, modern 21, wood 16, funkis 13, church 3 | 47124 av 47142 | 29191 och 0 | 0 | 519 |
| (2, 0) | 4 | Djurgården | ok | 155 of 155 | 381357 | 12855 | 15 | 0, 6, 0 | 5.0 | old 43, small 8, default 6, funkis 5, stone 2, wood 1 | 14550 av 14550 | 443055 och 0 | 0 | 189 |
| (0, -1) | 2 | Norrmalm | ok | 148 of 148 | 1637713 | 42546 | 14 | 0, 7, 0 | 18.9 | stone 140, classic20 89, old 24, small 18, modern 18, default 10, church 1, funkis 1 | 34020 av 34049 | 69801 och 0 | 0 | 371 |
| (-1, -2) | 3 | Norrmalm | ok | 256 of 256 | 3716005 | 46315 | 14 | 0, 10, 0 | 40.5 | stone 417, classic20 163, old 54, modern 45, small 38, default 27, church 9, funkis 6, wood 2 | 66577 av 66702 | 19763 och 0 | 0 | 315 |
| (0, -2) | 3 | Östermalm | ok | 256 of 256 | 3956678 | 49023 | 14 | 0, 5, 0 | 43.8 | stone 456, classic20 169, old 66, modern 47, small 39, default 38, funkis 9, church 3 | 63260 av 63272 | 1599 och 0 | 0 | 1466 |
| (-2, -1) | 3 | Kungsholmen | ok | 222 of 222 | 2577427 | 58966 | 14 | 0, 6, 1 | 28.4 | stone 225, classic20 78, old 53, default 39, modern 34, small 31, funkis 19, church 1 | 35693 av 35919 | 19035 och 0 | 0 | 229 |
| (1, -1) | 3 | Djurgården | ok | 227 of 227 | 1724532 | 27454 | 14 | 0, 18, 0 | 23.3 | small 78, old 70, stone 56, classic20 32, wood 31, modern 16, funkis 13, default 5, church 5 | 45903 av 46055 | 76479 och 20706 | 0 | 363 |
| (-2, 0) | 3 | Södermalm | ok | 165 of 165 | 1597587 | 59149 | 15 | 0, 13, 1 | 18.9 | stone 109, old 36, small 29, funkis 27, default 26, classic20 24, wood 14, modern 12, church 2 | 28483 av 28525 | 750611 och 77278 | 0 | 162 |
| (1, 0) | 3 | Djurgården | ok | 127 of 127 | 860937 | 35230 | 15 | 0, 17, 0 | 9.7 | old 127, small 39, default 24, funkis 16, stone 7, modern 6, wood 6, church 2, classic20 2 | 19515 av 19515 | 1199676 och 0 | 0 | 140 |
| (-1, 1) | 3 | Södermalm | ok | 254 of 254 | 2775098 | 73681 | 13 | 1, 3, 1 | 30.0 | stone 83, default 76, small 74, modern 47, funkis 38, old 24, classic20 13, wood 2, church 1 | 45193 av 45193 | 75699 och 0 | 0 | 324 |
| (-2, -2) | 3 | Vasastaden | ok | 256 of 256 | 2994563 | 38171 | 14 | 0, 5, 0 | 32.9 | stone 364, classic20 120, old 59, modern 37, small 36, default 34, funkis 16, church 3, wood 1 | 62047 av 62101 | 36591 och 0 | 0 | 290 |
| (1, -2) | 3 | Östermalm | ok | 256 of 256 | 2130916 | 115037 | 13 | 2, 1, 2 | 24.1 | stone 114, modern 48, default 28, classic20 27, old 20, small 15, funkis 11, church 1 | 57049 av 57683 | 83929 och 0 | 0 | 323 |
| (-2, 1) | 3 | Södermalm | ok | 219 of 219 | 1350246 | 47087 | 14 | 0, 6, 0 | 18.8 | small 328, old 21, modern 17, funkis 15, wood 9, default 6, stone 5 | 25918 av 25918 | 20021 och 5104 | 0 | 233 |
| (1, 1) | 3 | Södermalm | ok | 237 of 237 | 2011573 | 44095 | 14 | 0, 21, 0 | 23.3 | stone 78, small 66, default 59, old 51, funkis 34, modern 28, wood 20, classic20 6 | 40784 av 40787 | 215468 och 10652 | 0 | 256 |
| (-1, -3) | 3 | Norra Djurgården | ok | 256 of 256 | 2841955 | 63268 | 13 | 1, 2, 1 | 30.7 | stone 190, default 68, classic20 43, old 33, small 30, funkis 25, modern 23, church 3, wood 2 | 61345 av 61376 | 3712 och 0 | 0 | 249 |
| (0, -3) | 3 | Norra Djurgården | ok | 256 of 256 | 1848161 | 60066 | 13 | 1, 3, 2 | 21.3 | default 49, stone 40, old 26, modern 24, funkis 19, small 17, classic20 11, wood 1 | 54700 av 54859 | 75249 och 0 | 0 | 227 |
| (-3, -1) | 3 | Kungsholmen | ok | 230 of 230 | 1971128 | 36182 | 14 | 0, 5, 0 | 23.4 | stone 119, default 34, old 29, small 28, modern 24, funkis 7, classic20 4, wood 3, church 1 | 44876 av 44876 | 11705 och 0 | 0 | 214 |
| (2, -1) | 3 | Djurgården | ok | 228 of 228 | 846347 | 27500 | 14 | 0, 5, 0 | 11.6 | old 40, small 23, wood 13, default 12, funkis 9, stone 2, modern 1, classic20 1 | 25542 av 25638 | 18982 och 0 | 0 | 199 |
| (-3, 0) | 3 | Långholmen | ok | 202 of 202 | 1618053 | 32976 | 14 | 0, 17, 0 | 21.4 | stone 118, small 81, old 37, modern 25, default 14, funkis 14, wood 10, classic20 7 | 32808 av 32810 | 38519 och 9998 | 0 | 230 |
| (-1, 2) | 3 | Södermalm | ok | 202 of 202 | 1211848 | 39674 | 13 | 0, 3, 0 | 14.8 | small 188, funkis 75, old 22, modern 19, default 16, classic20 5, wood 2, stone 1 | 28425 av 28425 | 1767673 och 11195 | 0 | 195 |
| (0, 2) | 3 | Södermalm | ok | 249 of 249 | 1531876 | 27099 | 14 | 0, 12, 0 | 19.0 | small 78, old 57, modern 49, funkis 31, default 20, wood 8, stone 7, classic20 1 | 37316 av 37850 | 45503 och 4691 | 0 | 340 |
| (-2, -3) | 3 | Vasastaden | ok | 256 of 256 | 2948772 | 73741 | 13 | 1, 2, 1 | 32.2 | stone 312, default 41, modern 39, classic20 35, old 32, small 21, funkis 11, wood 7, church 2 | 64213 av 64289 | 59082 och 0 | 0 | 276 |
| (-3, -2) | 3 | Vasastaden | ok | 250 of 250 | 2339190 | 68342 | 14 | 1, 10, 1 | 26.4 | stone 268, classic20 47, old 30, default 29, small 18, funkis 17, modern 15, church 2 | 36679 av 37012 | 31226 och 0 | 0 | 244 |
| (2, -2) | 3 | Ladugårdsgärdet | ok | 254 of 254 | 1133679 | 36111 | 12 | 0, 0, 0 | 15.7 | old 22, default 21, modern 15, funkis 4, small 4, wood 3, church 1, stone 1 | 32322 av 32368 | 69899 och 0 | 0 | 202 |
| (-3, 1) | 3 | Södermalm | ok | 226 of 226 | 1647468 | 48827 | 14 | 0, 9, 0 | 19.8 | modern 43, stone 33, default 30, old 27, small 16, funkis 10, classic20 5, wood 1 | 38480 av 38946 | 2753 och 2619 | 0 | 265 |
| (2, 1) | 3 | Södermalm | ok | 254 of 254 | 2026299 | 81511 | 13 | 1, 7, 1 | 27.8 | modern 46, old 34, default 28, funkis 23, small 13, stone 5, wood 2, classic20 1 | 40151 av 40256 | 20401 och 287 | 0 | 271 |
| (1, 2) | 3 | Södermalm | ok | 253 of 253 | 2357429 | 52399 | 16 | 0, 13, 1 | 27.9 | funkis 78, default 60, modern 49, old 23, stone 15, small 10, classic20 2, church 1 | 40885 av 40940 | 121662 och 0 | 0 | 593 |
| (-1, -4) | 3 | Norra Djurgården | ok | 256 of 256 | 1724294 | 23067 | 13 | 0, 5, 0 | 27.1 | old 24, default 17, modern 11, funkis 7, small 5, stone 2 | 36022 av 36022 | 130 och 0 | 0 | 204 |
| (-3, -3) | 3 | Vasastaden | ok | 256 of 256 | 1985655 | 61805 | 12 | 2, 0, 2 | 22.9 | default 46, old 41, modern 32, funkis 26, stone 23, small 13, classic20 6 | 42353 av 43411 | 4083 och 0 | 0 | 244 |
| (-4, -1) | 3 | Fredhäll | ok | 251 of 251 | 1962631 | 49223 | 14 | 0, 4, 0 | 23.7 | default 65, funkis 48, small 30, old 23, modern 17, stone 16, classic20 5, wood 2 | 40422 av 40491 | 15949 och 0 | 0 | 273 |
| (-4, 0) | 3 | Lilla Essingen | ok | 134 of 134 | 1002926 | 51001 | 15 | 0, 9, 1 | 12.1 | default 36, old 35, funkis 26, small 20, modern 14, classic20 4, stone 4 | 18660 av 18660 | 2052802 och 8957 | 0 | 176 |
| (-2, -4) | 3 | Norra Djurgården | ok | 189 of 189 | 556101 | 20448 | 14 | 0, 2, 0 | 8.1 | old 25, default 9, small 5, modern 2, funkis 2, wood 1 | 19890 av 19898 | 1940398 och 498 | 0 | 192 |
| (-4, -2) | 3 | Kristineberg | ok | 215 of 215 | 1592495 | 34595 | 13 | 0, 3, 0 | 19.1 | default 49, small 36, modern 35, funkis 20, old 15, stone 10, classic20 1 | 36256 av 36256 | 38221 och 26670 | 0 | 219 |
| (-5, -1) | 3 | Stora Essingen | ok | 160 of 160 | 1126862 | 25195 | 14 | 0, 7, 0 | 15.7 | default 28, stone 21, old 20, modern 18, funkis 17, small 10 | 16192 av 16206 | 4243 och 0 | 0 | 177 |
| (-5, -2) | 3 | Kristineberg | ok | 168 of 168 | 1477923 | 25679 | 13 | 0, 3, 0 | 20.3 | classic20 70, funkis 53, old 41, default 39, stone 17, small 4, wood 3 | 17168 av 17204 | 572369 och 0 | 0 | 163 |
| (3, -1) | 4 | Ladugårdsgärdet | ok | 255 of 255 | 911999 | 14059 | 14 | 0, 2, 0 | 14.3 | old 36, small 9, funkis 8, default 4, stone 1 | 15942 av 15942 | 0 och 0 | 0 | 203 |
| (3, 0) | 4 | Djurgården | ok | 137 of 137 | 841358 | 23595 | 14 | 0, 9, 0 | 12.4 | modern 15, old 14, funkis 12, stone 6, default 6, classic20 4, wood 2, small 1 | 13413 av 13413 | 1815009 och 1634969 | 0 | 159 |
| (4, -1) | 4 | Ladugårdsgärdet | ok | 148 of 148 | 283287 | 13842 | 12 | 0, 0, 0 | 4.6 | old 12, small 3, stone 2, default 1, funkis 1, wood 1 | 6482 av 6482 | 5152 och 4480 | 0 | 127 |
| (4, 0) | 4 | Djurgården | ok | 125 of 125 | 803529 | 38550 | 15 | 0, 11, 0 | 12.4 | old 42, small 19, wood 10, default 9, funkis 8, modern 4, stone 3 | 12111 av 12148 | 2325016 och 2325016 | 0 | 142 |
| (1, -3) | 5 | Ladugårdsgärdet | ok | 256 of 256 | 1843846 | 28478 | 12 | 0, 0, 0 | 22.2 | default 80, modern 47, small 16, funkis 13, old 11, stone 8 | 46563 av 46563 | 143851 och 5027 | 0 | 207 |
| (2, -3) | 5 | Ladugårdsgärdet | ok | 169 of 169 | 632700 | 37404 | 12 | 0, 0, 0 | 6.7 | modern 25, default 17, funkis 12, old 4, small 3, classic20 1 | 28988 av 30129 | 596019 och 0 | 0 | 139 |
| (1, -4) | 5 | Hjorthagen | ok | 234 of 234 | 1683819 | 25682 | 13 | 0, 3, 0 | 20.5 | default 56, funkis 44, old 28, modern 23, small 23, stone 17, classic20 4, church 1 | 36327 av 36332 | 42522 och 37069 | 0 | 230 |
| (3, -2) | 5 | Ladugårdsgärdet | ok | 226 of 226 | 1165685 | 17600 | 12 | 0, 0, 0 | 19.5 | old 18, modern 3, default 3, small 3 | 9014 av 9014 | 63718 och 7056 | 0 | 187 |
| (2, -4) | 5 | Ladugårdsgärdet | ok | 106 of 106 | 486537 | 19516 | 13 | 0, 3, 0 | 5.7 | old 67, default 18, funkis 7, stone 4, modern 3, small 3, classic20 1 | 4014 av 6326 | 0 och 2393066 | 0 | 122 |
| (3, -3) | 5 | Ladugårdsgärdet | ok | 110 of 110 | 355817 | 29292 | 11 | 0, 0, 0 | 4.2 | modern 11, default 11, funkis 5, stone 1, old 1 | 11799 av 11799 | 1222258 och 3917790 | 0 | 88 |
| (4, -2) | 5 | Ladugårdsgärdet | ok | 28 of 28 | 92973 | 14413 | 12 | 0, 0, 0 | 1.2 | old 8, default 8, modern 6, stone 1 | 1621 av 1621 | 266535 och 496908 | 0 | 36 |
| (0, -4) | 6 | Norra Djurgården | ok | 252 of 252 | 1526769 | 27158 | 13 | 0, 1, 0 | 24.4 | old 25, default 16, funkis 7, modern 7, stone 5, small 4 | 31252 av 31252 | 5005 och 0 | 0 | 194 |
| (-1, -5) | 6 | Norra Djurgården | ok | 255 of 255 | 1797055 | 56430 | 13 | 0, 1, 0 | 26.5 | funkis 31, old 21, small 15, modern 14, default 13, wood 4, classic20 2 | 35347 av 35491 | 12232 och 0 | 0 | 195 |
| (0, -5) | 6 | Norra Djurgården | ok | 222 of 222 | 766394 | 14943 | 12 | 0, 0, 0 | 12.7 | old 18, default 3, small 3, funkis 2 | 17294 av 17294 | 0 och 0 | 0 | 171 |
| (-2, -5) | 6 | Norra Djurgården | ok | 192 of 192 | 788118 | 18818 | 13 | 0, 2, 0 | 12.2 | small 15, old 15, default 8, funkis 5, wood 5, stone 2 | 26419 av 26449 | 3425594 och 4632 | 0 | 170 |
| (1, -5) | 6 | Norra Djurgården | ok | 71 of 71 | 617455 | 14064 | 13 | 0, 1, 0 | 11.2 | old 2, small 1, default 1 | 4816 av 4816 | 0 och 0 | 0 | 65 |
| (-1, -6) | 6 | Norra Djurgården | ok | 154 of 154 | 722770 | 28690 | 13 | 0, 3, 0 | 9.8 | old 75, default 19, funkis 10, small 8 | 12864 av 12864 | 2763304 och 2472417 | 0 | 150 |
| (0, -6) | 6 | Norra Djurgården | ok | 116 of 116 | 479906 | 14173 | 13 | 0, 3, 0 | 5.9 | old 150, small 32, default 1, funkis 1 | 6171 av 6171 | 215503 och 4826629 | 0 | 127 |
| (-2, -6) | 6 | Norra Djurgården | ok | 217 of 217 | 1519999 | 18712 | 14 | 0, 5, 0 | 23.4 | old 60, small 48, funkis 23, default 18, modern 14 | 30391 av 30415 | 61088 och 1887 | 0 | 212 |
| (-5, 0) | 7 | Stora Essingen | ok | 217 of 217 | 1775919 | 27741 | 15 | 0, 20, 0 | 21.6 | old 279, default 91, funkis 28, small 16, modern 7, wood 4, stone 2, classic20 2, church 1 | 18843 av 18843 | 750214 och 569 | 0 | 215 |
| (-6, 0) | 7 | Stora Essingen | ok | 211 of 211 | 2015292 | 22618 | 14 | 0, 5, 0 | 26.6 | old 496, small 63, funkis 18, default 13, classic20 4, stone 2, wood 1 | 18036 av 18036 | 121067 och 103 | 0 | 192 |
<!-- blocks:end -->

### Resultat (slutbygget: drivaren på fem block ur committad kod `97fc935`, fryst som `602e9245ae84`)

Alla fem block är `ok`, ingen del misslyckades och ingen behövde nytt försök. 889 delar, 8 722 562 trianglar, 94,2 MB GLB, 1 251 s (21 minuter) för plan, terräng, delar och domare. Varje block på disk är kontrollerat som helt: manifestets delar är samma som filerna i `tiles/`, inga ljuskartor utan del, alla grundfiler finns, en byggstämpel per block. Domarnas utskrifter står ordagrant sist i dokumentet. Allt i avsnittet är mätt om inget annat sägs.

**Vikten** (omgång 1 → slutbygget; (-1, -1) och (2, 0) fanns inte i omgång 1):

| Block | Delar | Trianglar | GLB | Största del | Delar över 60 000 tri | Delar över 0,5 MB | Ritanrop median och max, delar över 12 |
|---|---|---|---|---|---|---|---|
| (0, 0) | 111 → 111 | 2 260 390 → 1 229 014 | 29,0 → 13,1 MB | 42 118 tri | 7 → 0 | 19 → 0 | 9 och 14, 5 delar |
| (-1, 0) | 241 → 166 | 4 343 488 → 2 211 622 | 56,2 → 23,5 MB | 49 396 tri | 9 → 0 | 28 → 0 | 10 och 13, 2 delar |
| (0, 1) | 256 → 256 | 6 406 838 → 3 301 381 | 83,4 → 35,1 MB | 55 654 tri | 14 → 0 | 51 → 1 (504 230 byte) | 9 och 12, ingen |
| (-1, -1) | 219 | 1 639 868 | 18,1 MB | 38 730 tri | 0 | 0 | 8 och 12, ingen |
| (2, 0) | 137 | 340 677 | 4,4 MB | 12 399 tri | 0 | 0 | 5 och 12, ingen |

Ritanropen före och efter hopslagningen av material (delar över 12, högsta inom parentes): (0, 0) 22 (16) → 5 (14), (-1, 0) 50 (15) → 2 (13), (0, 1) 25 (14) → 0 (12), (-1, -1) 16 (15) → 0 (12), (2, 0) 6 (13) → 0 (12). Målet 12 hålls alltså inte i 7 av 889 delar.

**Taken** (huskroppar per takform; i omgång 1 fick varje hus en nock över hela konturen):

| Block | Huskroppar | Kjoltak | Nock | Platt | Valm | Spira | Kupol | Med gränsen 80 % |
|---|---|---|---|---|---|---|---|---|
| (0, 0) | 255 | 134 | 68 | 42 | 4 | 4 | 3 | kjol 112, nock 132, valm 9, platt 2 |
| (-1, 0) | 536 | 280 | 193 | 54 | 9 | 0 | 0 | kjol 199, nock 346, valm 27, platt 1 (av 573) |
| (0, 1) | 801 | 358 | 333 | 78 | 27 | 5 | 0 | kjol 266, nock 471, valm 40, platt 24 |
| (-1, -1) | 347 | 154 | 77 | 84 | 9 | 16 | 7 | |
| (2, 0) | 57 | 17 | 35 | 4 | 1 | 0 | 0 | |

Spirorna och kupolerna i (-1, 0) (4 och 5 i drivarens första körning, då med 573 huskroppar) stod sannolikt på Riddarholmens södra halva och föll bort med den; det är inte kontrollerat hus för hus.

**Marken** (planens klassade ytor, m²; i omgång 1 var all hård mark gatsten utan kantsten, berg eller linjer, och ytorna mättes inte då):

| Block | Plank | Kantsten | Asfalt | Gatsten | Plattor | Berg | Grus | Skog | Gräs | Körbana | Körfältslinjer | Gångbart brantare än 18°, 31°, 45° |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| (0, 0) | 338 | 14 295 | 85 189 | 3 419 | 17 121 | 19 006 | 4 809 | 0 | 40 746 | 73 734 m², 453 vägar, 352 korsningar | 24 vägar, 975 m | 37 560, 18 508, 6 910 av 260 671 |
| (-1, 0) | 13 | 21 865 | 122 598 | 8 058 | 14 720 | 17 700 | 5 573 | 2 841 | 41 562 | 115 293 m², 286 vägar, 162 korsningar | 38 vägar, 1 341 m | 29 068, 13 041, 5 542 av 331 959 |
| (0, 1) | 0 | 14 590 | 211 959 | 2 199 | 26 601 | 13 828 | 30 167 | 5 076 | 128 232 | 151 966 m², 954 vägar, 815 korsningar | 48 vägar, 1 536 m | 20 427, 2 058, 243 av 566 949 |
| (-1, -1) | 285 | 16 626 | 154 359 | 15 368 | 62 838 | 5 284 | 4 987 | 572 | 43 971 | 124 336 m², 603 vägar, 423 korsningar | 80 vägar, 2 010 m | 18 136, 6 419, 141 av 411 344 |
| (2, 0) | 2 766 | 2 842 | 40 095 | 93 | 5 531 | 6 841 | 21 547 | 1 479 | 86 674 | 26 904 m², 70 vägar, 26 korsningar | 1 väg, 93 m | 22 197, 1 188, 0 av 446 120 |

Ytorna för (2, 0) är desamma före och efter regeln om trottoar bara nära hus. Jag drar slutsatsen att domaren räknar planens klassade ytor och att regeln verkar på det som blir över i bygget; det är inte kontrollerat i koden. I bilden har landsvägarna inte längre trottoar utom nära husen.

**Husslagen** (blockens egna hus, 1 639 i fem block, och hur många varje regel fångar):

| Slag | (-1, 0) | (0, 0) | (-1, -1) | (0, 1) | (2, 0) | Summa | Varav per regel |
|---|---|---|---|---|---|---|---|
| `stone` | 221 | 33 | 60 | 388 | 1 | 703 | sammanbyggt i kvarter 685, `start_date` 18 |
| `classic20` | 88 | 56 | 39 | 74 | 0 | 257 | sammanbyggt med husdjup högst 11 m 255, `start_date` 2 |
| `old` | 69 | 47 | 33 | 59 | 38 | 246 | lågt hus 229, `start_date` 17 |
| `default` | 28 | 27 | 13 | 49 | 4 | 121 | ingen regel (7 %) |
| `modern` | 17 | 7 | 61 | 21 | 0 | 106 | platt tak, åtta våningar eller stort kontorshus 94, `start_date` 12 |
| `small` | 17 | 17 | 9 | 51 | 8 | 102 | under 40 m² 62, `building` 40 |
| `funkis` | 23 | 20 | 2 | 13 | 4 | 62 | fristående lamell 50, punkthus 10, `start_date` 2 |
| `wood` | 5 | 8 | 0 | 16 | 1 | 30 | trähusgata 20, `building:material` 10 |
| `church` | 4 | 3 | 2 | 3 | 0 | 12 | `building` eller `amenity` |

`start_date` avgör 51 av 1 639 hus (3 %). Resten är regler ur form och taggar, alltså gissningar: de är inte prövade mot något register över byggår, och (0, 1) visar svagheten (58 % `stone`: regeln tar varje sammanbyggt hus med minst tre våningar som är djupare än 11 m eller högre än fem våningar).

**Nåbarhet och sömmar.** Gångbara celler inne i hus: 0 i alla fem. Namngivna gator nådda: alla i fyra block; i (-1, -1) 31 921 av 32 084 (Grytgjutargången och tre bitar av Sergelgatan, sannolikt för att de går under hus och i nedre plan). OSM:s gångbara vägar: 29 520 av 29 592, 22 277 av 22 312, 40 497 av 41 411, 47 124 av 47 142 och 13 391 av 13 391; de 35 vägarna med missar i (-1, -1) är arkader, gårdar och gator under hus (Borgargården, Jakobsarkaden, Riksgatan, Klara Norra Kyrkogata). Sömmen mot Gamla stan hänger ihop för (0, 0) (86 m² gemensamt), (-1, 0) (166 m²) och (-1, -1) (181 m²), med 0,0 m höjdskillnad i median.

**Grannarnas nav kant i kant** (drivarens utskrift, ordagrant, står sist). Beviset som beställdes: det andra stycket i (0, 0), 11 778 celler (736 m²), möter gångbara celler i (-1, 0) och räknas som fogat. (0, 1) har 9 stycken med 29 191 celler utanför sitt största, varav 10 365 fogas av grannar. Kanten (-1, -1)|(-1, 0) har 0 celler gångbara på båda sidor och 829 bara i (-1, -1): Riddarholmens södra halva saknas i (-1, 0) (felet under steg 5). Fogningen lägger bara block mot block; Gamla stan och Skeppsholmen är inte med, så (-1, -1) och (2, 0) räknas som helt utanför världens största stycke fast (-1, -1) hänger ihop med Gamla stan.

**Bilderna jag har sett** (`slut_*.png`, samma ståndpunkter som i omgång 1 och de två svåra blocken):

- *Götgatan i spelet:* hus i flera färger och slag, asfalt med trottoarer i plattor, spelet i fasen `play` med 5 dinosaurier och 18 människor, bara 404 för `pvs/index.json` och `things.json`.
- *Katarinavägen:* berget är grått berg med en gräskant, körbanans kant är ren, kantstenen ljus, ett funkishus med balkonger till höger. Bergets textur har ett rutmönster överst.
- *Fasad nära:* två hus av olika slag, port med båge, butiksfönster; kantstenen syns knappt på nära håll.
- *Mariaberget ovanifrån:* tak i ärg, oxidrött, grått och svart. Två tak längst ner till vänster är fortfarande skrynkliga med 96 %.
- *(0, 0) och (0, 1) ovanifrån:* taken är hela. Kjoltaken gör stora kvarter till en platt mörk skiva; i verkligheten är de nockar runt en gård.
- *Medborgarplatsen:* körbana med raka kanter, plattor, grus och gräs.
- *Sergels torg:* fontänen är en stenlagd oval med kant, inte längre en grop. Plattan (det nedsänkta torget) är en gräsmatta med bergkant och staket: OSM har ingen yta där, och lutningsregeln gör berg av slänten. Moderna hus med fönsterband och platta tak. I ögonhöjd är fönsterbandens textur utdragen i lodräta ränder.
- *T-Centralen ovanifrån:* tegelbruna kontorshus med fönsterband. Ett stort tak nere till höger har en sågtandad kant och ett veck. Mitt i ett kvarter finns en vit ruta (en gård utan mark eller en yta utan material; inte undersökt).
- *Djurgården:* ensamma hus är låga, landsvägarna har trottoar bara i fläckar vid husen (fläckarna ser konstiga ut vid en korsning), tre bergremsor ligger i gräset, en stor inhägnad grå yta är inte undersökt. De tre bryggorna vid Biskopsudden (157 till 190 m, `man_made=pier`) är plankdäck. Testsidan ritar inget vatten, så de hänger i tomma luften där.

**Inte verifierat i omgång 2:** kantstenens lyft av figuren i spelet (filerna laddas utan fel, lyftet är inte mätt); bildtid och iPad; skyddsnätet är inte kört, och `smoke.mjs` kontroll av områdenas valfria filer är inte körd om efter att märket `dressing: true` sattes (den faller på en maskin utan länken `web/public/assets/world`); andra block än (0, 0) är sedda bara på testsidan; husslagens regler mot verkliga byggår; vad de skrynkliga taken och den vita rutan beror på; drivarens väntan på batteri (alla körningar gick på nätström); körningen av alla 59 block (uppskattning ur de fem: 1,4 s per del, alltså 4 till 6 timmar och 1 till 2 GB, en uppräkning och ingen mätning).

**Ändringar utanför `tools/innerstad/` i omgång 2:** `web/tests/region.html` två nya rader (leder `/assets/tex/` till mappen bredvid blocket när `bas=` är satt) och `web/src/region.js` en ändrad rad (`dressing: true` på raden för `block_0_0`).

### Smått

- **De sex missade gångvägarna i (0, 0):** alla sex går inne i byggnader utan `tunnel`, `indoor` eller `covered`. Vägarna 1523397944, 45, 46 och 53 (6,8 till 7,8 m, bara `highway=footway`) ligger inne i väg 634716658 (`building=train_station`, en våning, höjd 5: stationshallen vid Södra stadshuset). 1358623119 (2,8 m) ligger inne i väg 805500581 (`building=transportation`) och 1523409676 (4,9 m, `level=0`) inne i bostadshuset 108674501 (en passage under ett hus). Navet håller hus täta.
- **`things.json` för block:** inte gjort. `web/scripts/kollision_baka.mjs` går runt i själva spelet, och i spelet nås bara block (0, 0) (genom raden i `region.js`). För ett block i allmänhet krävs motorspårets strömmade värld. Blockens lösa saker (träd, räcken, murar) finns dessutom redan som väggar och träd i `city.json`.
- **Ingen PVS** är bakad för block.

## Omgång 3 (2027-01-01): alla landstycken, fönsterbanden, taken

Tre fel som stod i vägen för körningen av alla block, och ett fjärde som samordnaren såg under arbetet (ett tält över KF-huset). Allt nedan är byggt av drivaren ur committad kod `8c13fb3` (fryst som `de6554c56003`), på nätström. Vad som är mätt och vad som är läst eller sett står vid varje punkt.

### 1. Varje landstycke i ett block byggs

- **Förut:** `land = pieces[0]` i `step_plan`, alltså bara blockets största landstycke. **Nu:** alla stycken på minst 300 m² (`MIN_LAND`) som når in i blockets ruta. Mindre stycken (ett skär, en bit kaj) byggs inte. Planens rad skriver ut styckenas ytor.
- **Gångbar yta och nav.** Varje landstycke ger sitt största fria stycke. Hjältens nav behåller för varje sådant dess största sammanhängande del om den är minst 100 m² (`MIN_WALK`), och alltid den allra största. `city.json` har kvar `walkable` som en polygon (det största stycket) och får `walkable_pieces` för de andra; `blender/city_build.py` lägger ihop dem när marken byggs (2 nya rader, utan verkan när nyckeln saknas).
- **Starten och livet** (hjältens startpunkt, dinosauriernas zoner, folket) ligger på det största stycket i blocket.
- **Blockets domare** skriver ut styckena i stället för att räkna det första som det enda: raden `styckena i m2, störst först: […]; starten på det största: True`. Gatorna mäts mot gångbar mark i vilket stycke som helst. Flera stycken i ett block är inget fel: om de hänger ihop avgörs av grannblocken, broarna och de handbyggda områdena, alltså av drivarens fogning och av motorn.
- **Broar.** Land räknas som OSM-land plus däck: slutna ytor med `man_made=bridge`, bryggor och kajer, och varje `highway` med `bridge` som en remsa med vägens halva bredd plus 0,3 m. Styckena tas ur den summan, så två öar med en bro mellan sig inom zonen (rutan plus 96 m) är ett stycke, och brodäcket är mark och gångbart nav som en gata (höjden ur däckets ändar, som i omgång 1). En bro över en blockkant byggs av vart block fram till kanten; båda räknar samma remsa i marginalen, och drivarens kantkontroll säger om cellerna möts. Mot ett handbyggt område går blockets mark fram till områdets ytterring och navet 3 m in.
- **Drivarens fogning** lägger nu Gamla stans och Skeppsholmens nav över blocken (`REGION_NAVS` i `build_all.py`): där blockets nav och områdets nav är gångbara i samma cell hör de ihop, så ett block som hänger ihop bara genom ett handbyggt område räknas som fogat. Raderna `<block>|gamla_stan: cells walkable in both navs N` och `region <namn>: …`.

Mätt i de fem blocken (planens rad och blockets domare):

| Block | Landstycken i rutan, m² | Stycken i hjältens nav på minst 100 m², m² | Delar, förut |
|---|---|---|---|
| (-1, 0) | 629 917, 31 335 | 329 161 (Södermalm), 22 871 (Riddarholmens södra halva), 1 981 (västra kanten), 487 och 332 (södra kanten) | 180, 166 |
| (0, 0) | 403 792, 415, 326 | det största och tre till på 736, 429 och 355 m², alla fogade | 117, 111 |
| (-1, -1) | 779 309, ett stycke: Norrmalm med Helgeandsholmen och Strömsborg, hopfogade av brodäcken | 410 545, 792 (norra kanten) | 219, 219 |
| (0, 1) | 1 048 576, hela rutan | 565 124, 527, 431, 299, 256, 186 | 256, 256 |
| (2, 0) | 462 270, 31 322, 33 | 446 052 (Djurgården), 27 614 (stranden söder om Saltsjön, x 2 500 till 3 071, z 870 till 1 023) | 155, 137 |

- **Riddarholmen:** kanten `block_-1_-1|block_-1_0` har 828 gemensamma gångbara celler (i omgång 2: 0 gemensamma och 829 bara på norra sidan). Riddarholmens stycke i (-1, 0) möter både `block_-1_-1` och `gamla_stan`.
- **Helgeandsholmen och Strömsborg** ligger i (-1, -1). OSM:s holme Strömsborg (`place=islet`, 2 283 m²) ligger helt i blockets land. Punkterna Riksplan, Norrbro och Strömparterren ligger i blockets land och ingen av dem i Gamla stans ytterring; Riksdagshuset står som hus i planen. Gångbara celler inom 20 m från varje punkt hör till blockets största stycke (utskriften sist i avsnittet).
- **Stycken som inte är fogade med bara fem block byggda** ligger alla vid en kant mot ett block som inte finns än: 792 m² i (-1, -1) mot (-1, -2), 1 981, 487 och 332 m² i (-1, 0) mot (-2, 0) och (-1, 1), 27 614 m² i (2, 0) mot (2, 1), små stycken i (0, 1), och hela (2, 0), som saknar byggda grannar. Att de fogas när grannarna finns är inte visat; det är kantkontrollen i körningen av alla block som säger det.

### 2. Fönsterbanden

- **Fyndet** (läst i koden, sett i bild): ränderna i ögonhöjd vid Sergels torg var ingen utdragen textur. Bandfönstrens rutor var `glass`, som saknar textur i bygget. Spelet ritar ett rum bakom varje ruta (`web/src/look.js`, `WINDOW_GLSL`: rum på 3,2 m, persienner ur `lkNoise(uv * vec2(14.0, 0.5))`), och genom en ruta på 2 till 3 m utan poster, sedd i låg vinkel, blir rummets persienner och golv lodräta ränder. Atlasens ytor högre upp på huset drogs däremot ut på riktigt: en cell över fönstrets hela bredd.
- **Nu:** varje fönsterslag har en modul (`WIN_MODULE`: sten 1,15 m, funkis 1,6, band 1,6, trä 1,0). En atlasyta bredare än en och en halv modul delas i delar på ungefär en modul som var och en visar hela cellen, varannan spegelvänd. Bandfönstren nära marken får poster mellan rutor på högst en modul, och varje ruta är atlasens ritade ruta (facket `winface`) i stället för `glass`, så spelets rum ritas inte bakom dem.

### 3. Taken

Felen hade tre orsaker, och bara den första var ett trasigt nät.

**a. Pilotens nocktak på invecklade konturer** (det sågtandade vid T-Centralen). Gränsen mot den omskrivna rektangeln (80, 90, 96 %) är borta. I stället byggs pilotens tak i ett provnät och mäts (`roof_degenerate` i `region_block.py`, rattarna i `ROOF_T`):

| Skäl | Vad som mäts på det byggda taket | Gräns |
|---|---|---|
| `dips` | takytan ligger under takfoten | mer än 0,8 m |
| `steep` | ytor brantare än 60 grader | mer än 2 % av takets yta, minst 1 m² |
| `teeth` | takkantens höjd går upp och ned runt huset (summan av höjdskillnaderna längs kanten) | mer än fyra gånger takets höjd plus 2 m |
| `eave` | takkanten ligger mer än 0,8 m över takfoten | längs mer än 4,4 D + 2 m, där D är halva husets bredd tvärs nocken (två gavlar är 4 D) |

Ett tak som faller får kjoltak (`skirt: <skäl>`), ett funkishus platt tak (`flat: <skäl>`). Kjoltaket har ett eget prov där det byggs: toppen ska vara minst 25 % av ytan, i ett stycke (minst 80 % i det största) och i snitt minst 1,6 m bred; annars blir taket platt i takfotens höjd (`flat: no skirt fits`).

**b. Spiror och kupoler över konturer som inte bär en spets** (det svarta tältet över KF-huset vid Götgatans norra ände, sett av samordnaren i `?varld=1`). Takprovet mätte aldrig spiror och kupoler, och regeln gav varje kropp med `roof:shape` pyramidal, cone, dome eller onion en spets från tyngdpunkten, vilken form konturen än hade. KF-husets del 1558341258 (1 272 m², L-formad, 53 % av sitt konvexa hölje) blev ett tält över gården. Nu krävs att tyngdpunkten ser varje hörn av takfoten och att konturen saknar gård (`point_fits`). En kropp som inte klarar det tar reglerna som om den saknade `roof:shape`, och dess tak prövas som alla andra (räknas som `point_no_fit`).

**c. De skrynkliga taken vid Mariaberget var hela nät som spelet lyfte fel i backen**, av två skäl. Blocken saknade `terrain_houses.json`, så spelet läste husets nivå ur terrängens rutor på 1 m, där värdet inom en meter från en brandmur är en blandning av två hus nivåer. Och sedan omgång 2 låg plåttaken i putsens fack (ett ritanrop mindre), medan spelet bara bär fack med namn på `roof*` i hela stycken (`web/src/terrain.js`, `WHOLE_PIECES`): varje takkant över en brandmur tog grannens nivå. Nu skriver terrängsteget `terrain_houses.json` (varje hus kontur och en nivå, ingen lutning), och plåttaken ligger i ett eget fack `roofmetal` med putsens textur, strävhet och skala (1,38). Med strävheten 0,5 blev de svarta taken hälften så ljusa uppifrån (36 mot 20 i rött i bilden av Riddarholmen, mätt i bilderna), därför putsens 0,9. Priset är ett ritanrop till i varje del med plåttak.

Reservfallen per block (räknat i bygget, summerat över delarna):

| Block | Huskroppar | Prövade nocktak | Reservfall | `eave` | `teeth` | `steep` | `dips` | Kjol blev platt | Gård | Spets som inte bärs |
|---|---|---|---|---|---|---|---|---|---|---|
| (-1, 0) | 570 | 517 | 192 | 109 | 73 | 6 | 0 | 4 | 0 | 0 |
| (0, 0) | 255 | 213 | 95 | 61 | 31 | 1 | 0 | 2 | 0 | 2 |
| (-1, -1) | 347 | 240 | 89 | 46 | 37 | 5 | 0 | 1 | 0 | 1 |
| (0, 1) | 801 | 724 | 263 | 188 | 65 | 5 | 0 | 5 | 0 | 0 |
| (2, 0) | 66 | 62 | 6 | 4 | 2 | 0 | 0 | 0 | 0 | 0 |

Ritanrop per del efter att plåttaken fått sitt fack (målet är 12):

| Block | Median | Högst | Delar över 12 |
|---|---|---|---|
| (-1, 0) | 11 | 14 | 17 |
| (0, 0) | 10 | 15 | 13 |
| (-1, -1) | 9 | 14 | 5 |
| (0, 1) | 10 | 13 | 5 |
| (2, 0) | 5 | 15 | 6 |

### Bilderna, före och efter

Bilderna ligger utanför git, i `blender/cache/innerstad/bilder/`, tagna på testsidan med samma kamera före och efter (`tools/innerstad/bilder.mjs`). Alla efterbilder är tagna av slutbygget och sedda.

| Plats | Före | Efter | Vad som syns |
|---|---|---|---|
| Sergels torg i ögonhöjd, (-1, -1) | `r2/slut_m1m1_sergel_oga.png` | `r3/slut4_m1m1_sergel_oga.png` | rutor på en modul med poster emellan och ritade persienner, inga lodräta ränder |
| T-Centralen uppifrån, (-1, -1) | `r2/slut_m1m1_tcentralen_ovan.png` | `r3/slut4_m1m1_tcentralen_ovan.png` | det sågtandade taket är ett kjoltak. Kvar: den vita rutan i kvarteret i mitten, och på det stora taket nere till höger ett veck med en vit flisa och fransiga kanter mot gården |
| Mariaberget uppifrån, (-1, 0) | `r2/slut_m10_ovan.png` | `r3/slut4_m10_ovan.png`, närmare i `r3/slut4_m10_hornet.png` | inga skrynkliga tak i någon av de två bilderna. Mellanstegen visar vad som avgjorde: i `r3/efter_m10_hornet.png` (takprovet och husens nivåer, plåten kvar i putsens fack) är två tak fortfarande skrynkliga, i `r3/prov3_m10_hornet.png` (plåten i eget fack) är de hela |
| KF-huset uppifrån, (0, 0) | samordnarens bild ur `?varld=1` (tältet) | `r3/slut4_00_kfhuset.png` | platta tak på husets delar, inget tält |
| Riddarholmen uppifrån, (-1, 0) | södra halvan byggdes inte | `r3/slut4_m10_riddarholmen.png` | kyrkan med tornet, palatsen och kajen står |
| Helgeandsholmen uppifrån, (-1, -1) | ingen bild i omgång 2 | `r3/slut4_m1m1_helgeandsholmen.png` | Riksdagshuset står på holmen. **Fel kvar:** på den östra byggnaden ligger ett takplan tvärs över gården mellan kupolerna, och den halvrunda byggnadens tak har en rak remsa tvärs över bågen. Takprovet fällde inget av dem, och orsaken är inte utredd |

### Vad motorspåret behöver veta

- **`houseLevels: true` på varje blocks område.** `terrain.js` hämtar `terrain_houses.json` bara för områden med märket. På testsidan kommer märket från Gamla stans rad (sidan laddar blocket i Gamla stans ställe); i spelet står det nu på raden för `block_0_0` i `web/src/region.js` (ett ord tillagt). Utan märket skrynklas taken i backarna igen.
- **`walkable_pieces` i `city.json`:** ett block kan ha flera gångbara stycken; `walkable` är det största.
- **Ett ritanrop till per del med plåttak** (facket `roofmetal`). Det kan tas tillbaka genom att lägga tegeltaken i samma fack (en rad i `MERGE`), till priset av tegelmönstret.

### Utskrifterna, ordagrant

Drivaren:

```
[all] 2027-01-01 21:33:27 block_-1_0 ring 1 ok rc 0 delar 180 of 180 trianglar 2290415 glb 24.5 MB misslyckade 0 225 s kod de6554c56003
[all] 2027-01-01 21:36:04 block_0_0 ring 1 ok rc 0 delar 117 of 117 trianglar 1237508 glb 13.2 MB misslyckade 0 157 s kod de6554c56003
[all] 2027-01-01 21:42:57 block_-1_-1 ring 2 ok rc 0 delar 219 of 219 trianglar 1691043 glb 18.5 MB misslyckade 0 413 s kod de6554c56003
[all] 2027-01-01 21:51:36 block_0_1 ring 3 ok rc 0 delar 256 of 256 trianglar 3310407 glb 35.3 MB misslyckade 0 519 s kod de6554c56003
[all] 2027-01-01 21:54:45 block_2_0 ring 4 ok rc 0 delar 155 of 155 trianglar 381357 glb 5.0 MB misslyckade 0 189 s kod de6554c56003
[all] 5 blocks ok; not ok: []
```

Drivarens fogning:

```
[all] nav of 5 blocks laid edge to edge (1 s); world main piece 28502987 cells
[all]   block_-1_0: pieces 6, cells outside own main 410742, joined by neighbours 365930 (1 pieces), outside the world's main 44812; largest others [{'cells': 365930, 'm2': 22870.6, 'joined': True, 'meets': ['block_-1_-1', 'gamla_stan']}, {'cells': 31691, 'm2': 1980.7, 'joined': False, 'meets': []}, {'cells': 7799, 'm2': 487.4, 'joined': False, 'meets': []}]
[all]   block_0_0: pieces 4, cells outside own main 24322, joined by neighbours 24322 (3 pieces), outside the world's main 0; largest others [{'cells': 11778, 'm2': 736.1, 'joined': True, 'meets': ['block_-1_0']}, {'cells': 6857, 'm2': 428.6, 'joined': True, 'meets': ['gamla_stan']}, {'cells': 5687, 'm2': 355.4, 'joined': True, 'meets': ['gamla_stan']}]
[all]   block_-1_-1: pieces 3, cells outside own main 12780, joined by neighbours 0 (0 pieces), outside the world's main 12780; largest others [{'cells': 12675, 'm2': 792.2, 'joined': False, 'meets': []}, {'cells': 105, 'm2': 6.6, 'joined': False, 'meets': []}]
[all]   block_0_1: pieces 9, cells outside own main 29191, joined by neighbours 10365 (3 pieces), outside the world's main 18826; largest others [{'cells': 8427, 'm2': 526.7, 'joined': False, 'meets': []}, {'cells': 6890, 'm2': 430.6, 'joined': False, 'meets': []}, {'cells': 4791, 'm2': 299.4, 'joined': True, 'meets': ['block_0_0']}]
[all]   block_2_0: pieces 6, cells outside own main 443055, joined by neighbours 0 (0 pieces), outside the world's main 7579882; largest others [{'cells': 441818, 'm2': 27613.6, 'joined': False, 'meets': []}, {'cells': 769, 'm2': 48.1, 'joined': False, 'meets': []}, {'cells': 220, 'm2': 13.8, 'joined': False, 'meets': []}]
[all]   block_-1_0|gamla_stan: cells walkable in both navs 2728 (the hand-built region lies over the block's seam)
[all]   block_0_0|gamla_stan: cells walkable in both navs 3172 (the hand-built region lies over the block's seam)
[all]   block_-1_-1|gamla_stan: cells walkable in both navs 2901 (the hand-built region lies over the block's seam)
[all]   block_-1_0|block_0_0: edge cells walkable on both sides 1207, only first 6, only second 13
[all]   block_0_0|block_0_1: edge cells walkable on both sides 2133, only first 26, only second 20
[all]   block_-1_-1|block_-1_0: edge cells walkable on both sides 828, only first 1, only second 2
[all]   region gamla_stan: pieces 537, main piece 3066117 cells, in the world's main piece: True
[all]   region skeppsholmen: pieces 4, main piece 2529520 cells, in the world's main piece: False
```

Per block (planens rader, blockets domare, takprovet summerat över delarna) och navet vid Helgeandsholmen och Strömsborg:

```
== block_-1_0
  [block] land 916771 m2 in the zone (661252 m2 in the block) in 2 pieces, in the block: [629917, 31335] m2; owners ['gamla_stan', 'skeppsholmen'], seams [('gamla_stan', 507)] (0.2 s)
  [block] walkable 536759 m2 in 2 pieces [496463, 40296]; 81 pieces no street reaches (65147 m2, courtyards) (1.9 s)
  namngivna gator (city.json streets): 23520 av 23521 punkter inom 1,5 m från gångbar mark i något stycke; gator med missar: [('Hebbes bro', 1, 38)]
  styckena i m2, störst först: [329161, 22871, 1981, 487, 332, 1]; starten på det största: True
  starten gångbar: True; sammanhängande stycken i hjältens nav: 6; gångbara celler utanför startens stycke: 410742
  tak per huskropp (570): ridge 304, skirt: eave 106, skirt: teeth 68, flat 44, hipped 21, flat: teeth 5, skirt: steep 5, dome 5, flat: no skirt fits 4, spire 4, flat: eave 3, flat: steep 1
  byte glb    min 4780  median 130684  max 476156  summa 24.5 MB 
  ritanrop    min 3  median 11  max 14  summa 1811 | mål 12: 17 delar över
  trianglar   min 21  median 12472  max 49340  summa 2290415 | mål 60000: 0 delar över
  delar 180 of 180; ljus: ground
  roof test (summed over the tiles): {'tested': 517, 'eave': 111, 'teeth': 74, 'steep': 6, 'skirt_to_flat': 4, 'dips': 1}
  bodies 570 | fallbacks 192 {'skirt: eave': 106, 'skirt: teeth': 68, 'skirt: steep': 5, 'flat: teeth': 5, 'flat: no skirt fits': 4, 'flat: eave': 3, 'flat: steep': 1}
== block_0_0
  [block] land 601327 m2 in the zone (404533 m2 in the block) in 3 pieces, in the block: [403792, 415, 326] m2; owners ['gamla_stan', 'skeppsholmen'], seams [('gamla_stan', 350)] (0.2 s)
  [block] walkable 397600 m2 in 3 pieces [396653, 534, 414]; 40 pieces no street reaches (17270 m2, courtyards) (1.4 s)
  namngivna gator (city.json streets): 12422 av 12422 punkter inom 1,5 m från gångbar mark i något stycke; gator med missar: []
  styckena i m2, störst först: [259935, 736, 429, 355]; starten på det största: True
  starten gångbar: True; sammanhängande stycken i hjältens nav: 4; gångbara celler utanför startens stycke: 24322
  tak per huskropp (255): ridge 113, skirt: eave 60, flat 37, skirt: teeth 27, hipped 5, flat: teeth 4, dome 3, flat: no skirt fits 2, spire 2, flat: eave 1, skirt: steep 1
  byte glb    min 4676  median 103380  max 425016  summa 13.2 MB 
  ritanrop    min 3  median 10  max 15  summa 1069 | mål 12: 13 delar över
  trianglar   min 10  median 9472  max 42358  summa 1237508 | mål 60000: 0 delar över
  delar 117 of 117; ljus: ground
  roof test (summed over the tiles): {'tested': 213, 'eave': 61, 'teeth': 33, 'steep': 1, 'skirt_to_flat': 2, 'point_no_fit': 2}
  bodies 255 | fallbacks 95 {'skirt: eave': 60, 'skirt: teeth': 27, 'flat: teeth': 4, 'flat: no skirt fits': 2, 'skirt: steep': 1, 'flat: eave': 1}
== block_-1_-1
  [block] land 1047905 m2 in the zone (779309 m2 in the block) in 1 pieces, in the block: [779309] m2; owners ['gamla_stan', 'skeppsholmen'], seams [('gamla_stan', 403)] (0.4 s)
  [block] walkable 597655 m2 in 1 pieces [597658]; 52 pieces no street reaches (18802 m2, courtyards) (1.8 s)
  namngivna gator (city.json streets): 32084 av 32084 punkter inom 1,5 m från gångbar mark i något stycke; gator med missar: []
  styckena i m2, störst först: [410545, 792, 7]; starten på det största: True
  starten gångbar: True; sammanhängande stycken i hjältens nav: 3; gångbara celler utanför startens stycke: 12780
  tak per huskropp (347): ridge 132, flat 85, skirt: eave 46, skirt: teeth 37, hipped 19, spire 15, dome 7, skirt: steep 5, flat: no skirt fits 1
  byte glb    min 5816  median 59512  max 380504  summa 18.5 MB 
  ritanrop    min 3  median 9  max 14  summa 1807 | mål 12: 5 delar över
  trianglar   min 25  median 4056  max 38654  summa 1691043 | mål 60000: 0 delar över
  delar 219 of 219; ljus: ground
  roof test (summed over the tiles): {'tested': 240, 'teeth': 38, 'eave': 46, 'steep': 5, 'point_no_fit': 1, 'skirt_to_flat': 1}
  bodies 347 | fallbacks 89 {'skirt: eave': 46, 'skirt: teeth': 37, 'skirt: steep': 5, 'flat: no skirt fits': 1}
== block_0_1
  [block] land 1476600 m2 in the zone (1048576 m2 in the block) in 1 pieces, in the block: [1048576] m2; owners ['gamla_stan', 'skeppsholmen'], seams [] (0.3 s)
  [block] walkable 893387 m2 in 1 pieces [893385]; 79 pieces no street reaches (98645 m2, courtyards) (4.8 s)
  namngivna gator (city.json streets): 27414 av 27414 punkter inom 1,5 m från gångbar mark i något stycke; gator med missar: []
  styckena i m2, störst först: [565124, 527, 431, 299, 256, 186, 93, 27, 7]; starten på det största: True
  starten gångbar: True; sammanhängande stycken i hjältens nav: 9; gångbara celler utanför startens stycke: 29191
  tak per huskropp (801): ridge 428, skirt: eave 186, flat 72, skirt: teeth 64, hipped 33, skirt: steep 5, flat: no skirt fits 5, spire 5, flat: eave 2, flat: teeth 1
  byte glb    min 3948  median 134924  max 501564  summa 35.3 MB 
  ritanrop    min 2  median 10  max 13  summa 2505 | mål 12: 5 delar över
  trianglar   min 39  median 12439  max 55555  summa 3310407 | mål 60000: 0 delar över
  delar 256 of 256; ljus: ground
  roof test (summed over the tiles): {'tested': 724, 'eave': 189, 'teeth': 69, 'skirt_to_flat': 5, 'steep': 5}
  bodies 801 | fallbacks 263 {'skirt: eave': 186, 'skirt: teeth': 64, 'flat: no skirt fits': 5, 'skirt: steep': 5, 'flat: eave': 2, 'flat: teeth': 1}
== block_2_0
  [block] land 764669 m2 in the zone (493625 m2 in the block) in 3 pieces, in the block: [462270, 31322, 33] m2; owners ['gamla_stan', 'skeppsholmen'], seams [] (0.2 s)
  [block] walkable 734158 m2 in 3 pieces [624657, 97388, 12114]; 0 pieces no street reaches (0 m2, courtyards) (0.3 s)
  namngivna gator (city.json streets): 3909 av 3909 punkter inom 1,5 m från gångbar mark i något stycke; gator med missar: []
  styckena i m2, störst först: [446052, 27614, 48, 14, 10, 5]; starten på det största: True
  starten gångbar: True; sammanhängande stycken i hjältens nav: 6; gångbara celler utanför startens stycke: 443055
  tak per huskropp (66): ridge 55, flat 4, skirt: eave 4, skirt: teeth 2, hipped 1
  byte glb    min 4544  median 14692  max 126364  summa 5.0 MB 
  ritanrop    min 1  median 5  max 15  summa 929 | mål 12: 6 delar över
  trianglar   min 20  median 1125  max 12855  summa 381357 | mål 60000: 0 delar över
  delar 155 of 155; ljus: ground
  roof test (summed over the tiles): {'tested': 62, 'eave': 4, 'teeth': 2}
  bodies 66 | fallbacks 6 {'skirt: eave': 4, 'skirt: teeth': 2}
== nav of block_-1_-1 around points on the islets (walkable cells within 20 m, and how many of them in the main piece)
  Strömsborg (-439, -234): 11625, in the main piece 11625
  Norrbro (-68, -333): 25150, in the main piece 25150
  Strömparterren (-45, -367): 25326, in the main piece 25326
  Riksplan (-142, -255): 6159, in the main piece 6159
```

### Inte verifierat i omgång 3

- Skyddsnätet är inte kört, och spelet är inte startat i omgång 3: allt är sett på testsidan `web/tests/region.html`. `smoke.mjs` kontrollerar märket `houseLevels` mot filen på disk åt båda håll; det är inte kört.
- Att styckena vid blockkanterna fogas när grannblocken finns (ovan).
- Takprovets gränser är satta mot de fem blocken, inte mot alla 59. En tredjedel av huskropparna i (0, 1) får kjoltak, så stora kvarter är fortfarande mörka platta skivor uppifrån.
- Kvar att se över, utanför omgångens tre fel: den vita rutan i ett kvarter vid T-Centralen, trottoarlapparna på Djurgården, kantstenens lyft i spelet, `things.json` för block.

## Natten 2027-01-02: alla 59 block

Drivaren (`tools/innerstad/build_all.py`) gick från 2027-01-01 20:31 till 2027-01-02 01:57 med sex Blender åt gången, och tre block byggdes om efteråt (till 02:31). Tabellen mellan märkena ovan är drivarens, rad för rad.

| | |
|---|---|
| Block | 59 av 59 ok, 11 996 delar av 11 996, ingen misslyckad |
| Trianglar | 93,1 miljoner |
| Delarnas filer | 1 095 MB glb |
| Hus | 13 995 |
| Gångbar mark | 34,1 km² |
| Blockens egen tid, summerad | 14 459 s (4,0 h), median 212 s per block |
| Koden | 57 block ur `de6554c56003`, två ur `054318e302e8` (se nedan) |

Talen är räknade ur `src_assets/innerstad/world/blocks.json` (samordnarens uträkning).

**Tre fel som natten visade, och vad som är rättat.** Körningen slutade med "57 blocks ok; not ok: ['block_0_2', 'block_1_-4']".

1. **`block_1_-4` (Hjorthagen) föll i planen:** `AttributeError: 'LineString' object has no attribute 'exterior'` i `tools/slice/build_city.py` `clearance`. En skillnad mellan ytor kan lämna en linje bredvid ytorna; funktionen läser nu bara ytorna. Ombyggt: "block_1_-4 ring 5 ok rc 0 delar 234 of 234".
2. **`block_0_2` (Södermalm, Hammarby sjöstad) saknade en marks del, `t8_32`, efter tre försök:** `TopologyException: unable to assign free hole to a shell` när markens ytklasser dras ifrån delens yta (`region_block.py` `build_ground`). Räkningen försöks nu en gång till på lagade ytor (`make_valid`), och bara då. Ombyggt: "block_0_2 ring 3 ok rc 0 delar 249 of 249", och delens logg säger "t8_32_ground: difference refused by GEOS, tried again on repaired areas". Bilden uppifrån över platsen visar hel mark (samordnaren har sett den).
3. **`block_-2_-1` (Kungsholmen) skrev `NaN` i `city.json`:** två tvärsnitt av Kungsholms Strandstig hade ingen riktning (mittlinjen upprepade en punkt), strålen kom tillbaka som inte-ett-tal och räknades som en bredd, och gatans median och minsta bredd blev `NaN`. Python skriver och läser `NaN`; en webbläsare gör det inte, så hela världens `varld.json` (38,8 MB) gick inte att läsa. Det syntes först när `world_publish.mjs --dry` läste filen. Rättat i källan (`tools/slice/build_level.py` `widths`: en stråle som inte är ett tal är ingen mätning) och blocket ombyggt (gatan har nu median 6,5 m). Dessutom: `skar.py` skriver sina JSON-filer med `allow_nan=False` och stannar hellre än att skriva en fil ingen kan läsa, och `skar_kontroll.py` har en ny kontroll, "varje JSON-fil i snittet går att läsa i en webbläsare (inga NaN eller Infinity)".

**Följd av rättning 2:** `region_block.py` är en av drivarens två frysta filer, så kodens avtryck är nytt (`054318e302e8`). De 57 block som byggdes ur `de6554c56003` räknas därför som byggda ur annan kod, och nästa körning av drivaren utan `--blocks` bygger om alla 59 (omkring fyra timmar). Ändringen rör bara ett felfall, så de 57 blir inte annorlunda av en ombyggnad. Rättning 1 och 3 ligger i filer som inte fryses.

**Bilder** (samordnaren har sett dem, egen sond utanför repot, `?varld=1&trafik=1`, en bild i gatan och en uppifrån per plats): Drottninggatan, Odengatan, Karlavägen, Strandvägen, Hornsgatan, Götgatan, Sankt Eriksgatan, Hammarby Allé, Kungsholms Strandstig, Artemisgatan, Valhallavägen och Hantverkargatan. Alla tolv kom in utan sidfel och utan saknade filer, med hus, trädrader, vatten och bryggor, bilar och cyklister, och 18 människor. Inga hål i marken på de tolv platserna. Husen är regelns hus, inga landmärken: Drottninggatan och Sergels torgs omgivning känns inte igen på annat än gatans form.

**Inte sett eller mätt:** de 47 block som inte har en bild; höjderna (figurens höjd lästes som 0 på alla tolv platser, vilket inte är kontrollerat mot terrängen); bildtid i de nya blocken; iPad.

## Utskrifterna från slutbygget i omgång 2, ordagrant

Drivaren `tools/innerstad/build_all.py --blocks "0,0 -1,0 0,1 -1,-1 2,0"` ur committad kod `97fc935` (fryst som `602e9245ae84`), 2027-01-01 19:34 till 19:55, på nätström. Först drivarens egna rader, sedan varje blocks domare.

```
[all] 5 blocks in order; code 602e9245ae84
[all] 2027-01-01 19:37:47 block_-1_0 ring 1 ok rc 0 delar 166 of 166 trianglar 2211622 glb 23.5 MB misslyckade 0 202 s kod 602e9245ae84
[all] 2027-01-01 19:39:50 block_0_0 ring 1 ok rc 0 delar 111 of 111 trianglar 1229014 glb 13.1 MB misslyckade 0 123 s kod 602e9245ae84
[all] 2027-01-01 19:45:31 block_-1_-1 ring 2 ok rc 0 delar 219 of 219 trianglar 1639868 glb 18.1 MB misslyckade 0 341 s kod 602e9245ae84
[all] 2027-01-01 19:53:08 block_0_1 ring 3 ok rc 0 delar 256 of 256 trianglar 3301381 glb 35.1 MB misslyckade 0 457 s kod 602e9245ae84
[all] 2027-01-01 19:55:15 block_2_0 ring 4 ok rc 0 delar 137 of 137 trianglar 340677 glb 4.4 MB misslyckade 0 128 s kod 602e9245ae84
[all] nav of 5 blocks laid edge to edge (1 s); world main piece 18489629 cells
[all]   block_-1_0: pieces 5, cells outside own main 44812, joined by neighbours 0 (0 pieces), outside the world's main 44812; largest others [{'cells': 31691, 'm2': 1980.7, 'joined': False, 'meets': []}, {'cells': 7799, 'm2': 487.4, 'joined': False, 'meets': []}, {'cells': 5311, 'm2': 331.9, 'joined': False, 'meets': []}]
[all]   block_0_0: pieces 2, cells outside own main 11778, joined by neighbours 11778 (1 pieces), outside the world's main 0; largest others [{'cells': 11778, 'm2': 736.1, 'joined': True, 'meets': ['block_-1_0']}]
[all]   block_-1_-1: pieces 3, cells outside own main 12780, joined by neighbours 0 (0 pieces), outside the world's main 6581503; largest others [{'cells': 12675, 'm2': 792.2, 'joined': False, 'meets': []}, {'cells': 105, 'm2': 6.6, 'joined': False, 'meets': []}]
[all]   block_0_1: pieces 9, cells outside own main 29191, joined by neighbours 10365 (3 pieces), outside the world's main 18826; largest others [{'cells': 8427, 'm2': 526.7, 'joined': False, 'meets': []}, {'cells': 6890, 'm2': 430.6, 'joined': False, 'meets': []}, {'cells': 4791, 'm2': 299.4, 'joined': True, 'meets': ['block_0_0']}]
[all]   block_2_0: pieces 4, cells outside own main 1152, joined by neighbours 0 (0 pieces), outside the world's main 7137918; largest others [{'cells': 769, 'm2': 48.1, 'joined': False, 'meets': []}, {'cells': 220, 'm2': 13.8, 'joined': False, 'meets': []}, {'cells': 163, 'm2': 10.2, 'joined': False, 'meets': []}]
[all]   block_-1_0|block_0_0: edge cells walkable on both sides 1207, only first 6, only second 13
[all]   block_0_0|block_0_1: edge cells walkable on both sides 2133, only first 26, only second 20
[all]   block_-1_-1|block_-1_0: edge cells walkable on both sides 0, only first 829, only second 0
[all] blocks.json written; document table written
[all] 5 blocks ok; not ok: []
```

`block_-1_0`:

```
== TAL PER DEL (manifestet) ==
delar 166 of 166; ljus: ground
trianglar   min 20  median 12971  max 49396  summa 2211622   | Gamla stan median 16180 max 357625 summa 7550000 | mål 60000: 0 delar över
ritanrop    min 2  median 10  max 13  summa 1547   | Gamla stan median 21 max 245 summa 5716 | mål 12: 2 delar över
byte glb    min 3860  median 137272  max 475644  summa 23.5 MB   | Gamla stan summa 115.7 MB
byte ljus   min 0  median 3494  max 6982  summa 0.55 MB i 165 filer   | Gamla stan 21.4 MB i 611 filer
packad del  min 4264  median 141560  max 480096   | mål 500000: 0 delar över
Blender s   min 0.9  median 2.2  max 3.1  summa 358   | Gamla stan median 8.3
körningar 241, delar som behövde nytt försök 0 (0 extra försök), misslyckade []
== TAK, STAKET, FÖNSTER (räknat i bygget) ==
tak per huskropp (536): skirt: outline 280, ridge 193, flat 54, hipped 9
murar och staket, meter: fence 4276, hedge 209, retaining_wall 1713, wall 356
fönster som en yta (över första våningen ovan bottenvåningen): 38128
== HUSSLAG (planen, blockets egna hus) ==
stone       221 (47 %)  regel: sammanbyggt i kvarter: 219; osm: start_date: 2
classic20    88 (19 %)  regel: sammanbyggt, husdjup högst 11 m: 88
old          69 (15 %)  regel: lågt hus: 66; osm: start_date: 3
default      28 (6 %)  ingen regel: 28
funkis       23 (5 %)  regel: fristående lamell: 18; regel: fristående punkthus: 5
modern       17 (4 %)  regel: platt tak, åtta våningar eller stort kontorshus: 16; osm: start_date: 1
small        17 (4 %)  regel: under 40 m2: 10; osm: building: 7
wood          5 (1 %)  osm: building:material: 3; regel: lågt hus vid trähusgata: 2
church        4 (1 %)  osm: building eller amenity: 4
== MARK (planen) ==
ytor m2: planks 13, kerb 21865, asphalt 122598, setts 8058, paving 14720, rock 17700, gravel 5573, forest 2841, grass 41562
körbana 115293 m2 ur 286 vägar, 162 korsningar slutna; körfältslinjer på 38 vägar med lanes>=2: 447 streck, 1341 m färg
== LUTNING (gångbara celler mot höjdmodellen, ingen regel i navet) ==
gångbart 331959 m2; brantare än 18 grader 29068 m2, än 31 grader 13041 m2, än 45 grader 5542 m2; brantast 2.82 (stigning per meter)
== NÅBARHET (nav.png och city.json på disk) ==
starten gångbar: True; sammanhängande stycken i hjältens nav: 5; gångbara celler utanför startens stycke: 44812
namngivna gator (city.json streets): 22146 av 22146 punkter inom 1,5 m från nåbar mark; gator med missar: []
alla gångbara OSM-vägar i blocket (provpunkt varje meter, inom 1,0 m): 29520 av 29592; vägar med missar: 5
   miss: väg 107846759  (footway) 54 av 57 punkter, först vid [-897.493, 477.934]
   miss: väg 119648829  (footway) 12 av 12 punkter, först vid [-62.916, 793.641]
   miss: väg 1521238260  (footway) 2 av 12 punkter, först vid [-428.419, 895.551]
   miss: väg 1521238261  (footway) 2 av 15 punkter, först vid [-428.419, 895.551]
   miss: väg 1521238262  (footway) 2 av 12 punkter, först vid [-428.419, 895.551]
gångbara celler inne i hus (två celler innanför konturen): 0
== SÖMMEN mot gamla_stan (de två navmaskerna hoplagda) ==
från [-80.62, 3.12] (bara gamla_stans nav) till [-159.38, 297.62] (bara blockets nav): sammanhängande gångväg True
celler gångbara i båda maskerna: 2655 (166 m2), inom [-230.6, 266.6, -143.9, 292.4], mitt [-188.8, 275.2]
markhöjden i de gemensamma cellerna, blockets terräng minus gamla_stans (m): {'min': -0.0, 'median': 0.0, 'max': 0.0, 'owner_median': 1.31}
kortaste vägen 461.0 m (4-grannar); överlämningen sker mellan [-159.38, 286.12] och [-159.38, 288.38] (10 celler av vägen i båda maskerna)
```

`block_0_0`:

```
== TAL PER DEL (manifestet) ==
delar 111 of 111; ljus: ground
trianglar   min 9  median 9712  max 42118  summa 1229014   | Gamla stan median 16180 max 357625 summa 7550000 | mål 60000: 0 delar över
ritanrop    min 2  median 9  max 14  summa 947   | Gamla stan median 21 max 245 summa 5716 | mål 12: 5 delar över
byte glb    min 3740  median 106572  max 424548  summa 13.1 MB   | Gamla stan summa 115.7 MB
byte ljus   min 344  median 3426  max 6988  summa 0.38 MB i 111 filer   | Gamla stan 21.4 MB i 611 filer
packad del  min 4084  median 111530  max 428742   | mål 500000: 0 delar över
Blender s   min 1.1  median 2.2  max 2.9  summa 235   | Gamla stan median 8.3
körningar 111, delar som behövde nytt försök 0 (0 extra försök), misslyckade []
== TAK, STAKET, FÖNSTER (räknat i bygget) ==
tak per huskropp (255): skirt: outline 134, ridge 68, flat 42, spire 4, hipped 4, dome 3
murar och staket, meter: fence 2094, retaining_wall 383, wall 1329
fönster som en yta (över första våningen ovan bottenvåningen): 17136
== HUSSLAG (planen, blockets egna hus) ==
classic20    56 (26 %)  regel: sammanbyggt, husdjup högst 11 m: 55; osm: start_date: 1
old          47 (22 %)  regel: lågt hus: 46; osm: start_date: 1
stone        33 (15 %)  regel: sammanbyggt i kvarter: 31; osm: start_date: 2
default      27 (12 %)  ingen regel: 27
funkis       20 (9 %)  regel: fristående lamell: 18; osm: start_date: 1; regel: fristående punkthus: 1
small        17 (8 %)  regel: under 40 m2: 14; osm: building: 3
wood          8 (4 %)  regel: lågt hus vid trähusgata: 8
modern        7 (3 %)  regel: platt tak, åtta våningar eller stort kontorshus: 6; osm: start_date: 1
church        3 (1 %)  osm: building eller amenity: 3
== MARK (planen) ==
ytor m2: planks 338, kerb 14295, asphalt 85189, setts 3419, paving 17121, rock 19006, gravel 4809, grass 40746
körbana 73734 m2 ur 453 vägar, 352 korsningar slutna; körfältslinjer på 24 vägar med lanes>=2: 325 streck, 975 m färg
== LUTNING (gångbara celler mot höjdmodellen, ingen regel i navet) ==
gångbart 260671 m2; brantare än 18 grader 37560 m2, än 31 grader 18508 m2, än 45 grader 6910 m2; brantast 2.97 (stigning per meter)
== NÅBARHET (nav.png och city.json på disk) ==
starten gångbar: True; sammanhängande stycken i hjältens nav: 2; gångbara celler utanför startens stycke: 11778
namngivna gator (city.json streets): 12422 av 12422 punkter inom 1,5 m från nåbar mark; gator med missar: []
alla gångbara OSM-vägar i blocket (provpunkt varje meter, inom 1,0 m): 22277 av 22312; vägar med missar: 6
   miss: väg 1523397946  (footway) 8 av 8 punkter, först vid [47.055, 558.43]
   miss: väg 1523397953  (footway) 8 av 8 punkter, först vid [54.673, 556.592]
   miss: väg 1523397944  (footway) 7 av 7 punkter, först vid [54.673, 556.592]
   miss: väg 1523397945  (footway) 7 av 7 punkter, först vid [61.317, 554.887]
   miss: väg 1523409676  (footway) 4 av 5 punkter, först vid [79.262, 611.612]
   miss: väg 1358623119  (footway) 1 av 3 punkter, först vid [46.571, 598.478]
gångbara celler inne i hus (två celler innanför konturen): 0
== SÖMMEN mot gamla_stan (de två navmaskerna hoplagda) ==
från [-80.62, 3.12] (bara gamla_stans nav) till [153.62, 443.12] (bara blockets nav): sammanhängande gångväg True
celler gångbara i båda maskerna: 1380 (86 m2), inom [146.9, 429.6, 194.4, 453.1], mitt [171.9, 441.3]
markhöjden i de gemensamma cellerna, blockets terräng minus gamla_stans (m): {'min': -0.6, 'median': 0.0, 'max': 0.0, 'owner_median': 1.91}
kortaste vägen 700.0 m (4-grannar); överlämningen sker mellan [155.38, 432.38] och [155.38, 434.62] (10 celler av vägen i båda maskerna)
```

`block_-1_-1`:

```
== TAL PER DEL (manifestet) ==
delar 219 of 219; ljus: ground
trianglar   min 24  median 3982  max 38730  summa 1639868   | Gamla stan median 16180 max 357625 summa 7550000 | mål 60000: 0 delar över
ritanrop    min 3  median 8  max 12  summa 1656   | Gamla stan median 21 max 245 summa 5716 | mål 12: 0 delar över
byte glb    min 4848  median 59636  max 382264  summa 18.1 MB   | Gamla stan summa 115.7 MB
byte ljus   min 328  median 2618  max 7108  summa 0.63 MB i 219 filer   | Gamla stan 21.4 MB i 611 filer
packad del  min 5192  median 63520  max 382848   | mål 500000: 0 delar över
Blender s   min 1.4  median 2.1  max 11.0  summa 560   | Gamla stan median 8.3
körningar 219, delar som behövde nytt försök 0 (0 extra försök), misslyckade []
== TAK, STAKET, FÖNSTER (räknat i bygget) ==
tak per huskropp (347): skirt: outline 154, flat 84, ridge 77, spire 16, hipped 9, dome 7
murar och staket, meter: fence 1345, hedge 668, retaining_wall 249, wall 2422
fönster som en yta (över första våningen ovan bottenvåningen): 37069
== HUSSLAG (planen, blockets egna hus) ==
modern       61 (28 %)  regel: platt tak, åtta våningar eller stort kontorshus: 52; osm: start_date: 9
stone        60 (27 %)  regel: sammanbyggt i kvarter: 47; osm: start_date: 13
classic20    39 (18 %)  regel: sammanbyggt, husdjup högst 11 m: 38; osm: start_date: 1
old          33 (15 %)  regel: lågt hus: 25; osm: start_date: 8
default      13 (6 %)  ingen regel: 13
small         9 (4 %)  regel: under 40 m2: 6; osm: building: 3
church        2 (1 %)  osm: building eller amenity: 2
funkis        2 (1 %)  regel: fristående punkthus: 1; regel: fristående lamell: 1
== MARK (planen) ==
ytor m2: planks 285, kerb 16626, asphalt 154359, setts 15368, paving 62838, rock 5284, gravel 4987, forest 572, grass 43971
körbana 124336 m2 ur 603 vägar, 423 korsningar slutna; körfältslinjer på 80 vägar med lanes>=2: 670 streck, 2010 m färg
== LUTNING (gångbara celler mot höjdmodellen, ingen regel i navet) ==
gångbart 411344 m2; brantare än 18 grader 18136 m2, än 31 grader 6419 m2, än 45 grader 141 m2; brantast 1.56 (stigning per meter)
== NÅBARHET (nav.png och city.json på disk) ==
starten gångbar: True; sammanhängande stycken i hjältens nav: 3; gångbara celler utanför startens stycke: 12780
namngivna gator (city.json streets): 31921 av 32084 punkter inom 1,5 m från nåbar mark; gator med missar: [('Grytgjutargången', 7, 7), ('Sergelgatan', 59, 68), ('Sergelgatan', 50, 59), ('Sergelgatan', 47, 56)]
alla gångbara OSM-vägar i blocket (provpunkt varje meter, inom 1,0 m): 40497 av 41411; vägar med missar: 35
   miss: väg 112447792 Borgargården (pedestrian) 179 av 186 punkter, först vid [-867.114, -304.859]
   miss: väg 1275335453  (pedestrian) 163 av 171 punkter, först vid [-179.674, -314.451]
   miss: väg 757528915 Jakobsarkaden (footway) 88 av 89 punkter, först vid [-281.612, -505.507]
   miss: väg 1415384357  (pedestrian) 66 av 66 punkter, först vid [-909.182, -289.063]
   miss: väg 41117677 Riksgatan (pedestrian) 63 av 66 punkter, först vid [-186.166, -306.095]
   miss: väg 1278829901 Klara Norra Kyrkogata (unclassified) 40 av 40 punkter, först vid [-646.261, -879.542]
   miss: väg 47361941  (footway) 38 av 42 punkter, först vid [-882.5, -262.458]
   miss: väg 1416268747  (pedestrian) 25 av 25 punkter, först vid [-867.114, -304.859]
   miss: väg 1416268742  (footway) 19 av 19 punkter, först vid [-893.457, -295.335]
   miss: väg 1420764450  (footway) 19 av 20 punkter, först vid [-782.636, -583.651]
   miss: väg 40278485 Gustav Adolfs Torg (pedestrian) 18 av 203 punkter, först vid [-72.967, -510.953]
   miss: väg 739657793  (steps) 18 av 19 punkter, först vid [-500.541, -473.453]
gångbara celler inne i hus (två celler innanför konturen): 0
== SÖMMEN mot gamla_stan (de två navmaskerna hoplagda) ==
från [-80.62, 3.12] (bara gamla_stans nav) till [-151.12, -213.38] (bara blockets nav): sammanhängande gångväg True
celler gångbara i båda maskerna: 2901 (181 m2), inom [-320.4, -286.6, -0.1, -40.4], mitt [-196.5, -180.6]
markhöjden i de gemensamma cellerna, blockets terräng minus gamla_stans (m): {'min': -0.01, 'median': 0.0, 'max': 0.5, 'owner_median': 3.44}
kortaste vägen 287.2 m (4-grannar); överlämningen sker mellan [-146.12, -202.38] och [-146.12, -204.62] (10 celler av vägen i båda maskerna)
```

`block_0_1`:

```
== TAL PER DEL (manifestet) ==
delar 256 of 256; ljus: ground
trianglar   min 39  median 12322  max 55654  summa 3301381   | Gamla stan median 16180 max 357625 summa 7550000 | mål 60000: 0 delar över
ritanrop    min 2  median 9  max 12  summa 2284   | Gamla stan median 21 max 245 summa 5716 | mål 12: 0 delar över
byte glb    min 3948  median 134176  max 501924  summa 35.1 MB   | Gamla stan summa 115.7 MB
byte ljus   min 0  median 3416  max 7924  summa 0.85 MB i 255 filer   | Gamla stan 21.4 MB i 611 filer
packad del  min 4534  median 136800  max 504230   | mål 500000: 1 delar över
Blender s   min 1.3  median 2.5  max 4.1  summa 634   | Gamla stan median 8.3
körningar 256, delar som behövde nytt försök 0 (0 extra försök), misslyckade []
== TAK, STAKET, FÖNSTER (räknat i bygget) ==
tak per huskropp (801): skirt: outline 358, ridge 333, flat 78, hipped 27, spire 5
murar och staket, meter: fence 5391, hedge 145, retaining_wall 376, wall 904
fönster som en yta (över första våningen ovan bottenvåningen): 66156
== HUSSLAG (planen, blockets egna hus) ==
stone       388 (58 %)  regel: sammanbyggt i kvarter: 388
classic20    74 (11 %)  regel: sammanbyggt, husdjup högst 11 m: 74
old          59 (9 %)  regel: lågt hus: 55; osm: start_date: 4
small        51 (8 %)  regel: under 40 m2: 26; osm: building: 25
default      49 (7 %)  ingen regel: 49
modern       21 (3 %)  regel: platt tak, åtta våningar eller stort kontorshus: 20; osm: start_date: 1
wood         16 (2 %)  regel: lågt hus vid trähusgata: 10; osm: building:material: 6
funkis       13 (2 %)  regel: fristående lamell: 9; regel: fristående punkthus: 3; osm: start_date: 1
church        3 (0 %)  osm: building eller amenity: 3
== MARK (planen) ==
ytor m2: kerb 14590, asphalt 211959, setts 2199, paving 26601, rock 13828, gravel 30167, forest 5076, grass 128232
körbana 151966 m2 ur 954 vägar, 815 korsningar slutna; körfältslinjer på 48 vägar med lanes>=2: 512 streck, 1536 m färg
== LUTNING (gångbara celler mot höjdmodellen, ingen regel i navet) ==
gångbart 566949 m2; brantare än 18 grader 20427 m2, än 31 grader 2058 m2, än 45 grader 243 m2; brantast 1.35 (stigning per meter)
== NÅBARHET (nav.png och city.json på disk) ==
starten gångbar: True; sammanhängande stycken i hjältens nav: 9; gångbara celler utanför startens stycke: 29191
namngivna gator (city.json streets): 27414 av 27414 punkter inom 1,5 m från nåbar mark; gator med missar: []
alla gångbara OSM-vägar i blocket (provpunkt varje meter, inom 1,0 m): 47124 av 47142; vägar med missar: 4
   miss: väg 1395545693  (footway) 14 av 232 punkter, först vid [631.956, 1300.996]
   miss: väg 151885025  (footway) 2 av 54 punkter, först vid [113.198, 2047.834]
   miss: väg 1510479297  (footway) 1 av 2 punkter, först vid [310.506, 1893.375]
   miss: väg 1510479317  (footway) 1 av 2 punkter, först vid [328.583, 1881.607]
gångbara celler inne i hus (två celler innanför konturen): 0
```

`block_2_0`:

```
== TAL PER DEL (manifestet) ==
delar 137 of 137; ljus: ground
trianglar   min 22  median 1189  max 12399  summa 340677   | Gamla stan median 16180 max 357625 summa 7550000 | mål 60000: 0 delar över
ritanrop    min 1  median 5  max 12  summa 734   | Gamla stan median 21 max 245 summa 5716 | mål 12: 0 delar över
byte glb    min 3868  median 15260  max 125248  summa 4.4 MB   | Gamla stan summa 115.7 MB
byte ljus   min 130  median 1294  max 4982  summa 0.23 MB i 137 filer   | Gamla stan 21.4 MB i 611 filer
packad del  min 4082  median 16956  max 128720   | mål 500000: 0 delar över
Blender s   min 1.5  median 2.0  max 2.6  summa 273   | Gamla stan median 8.3
körningar 137, delar som behövde nytt försök 0 (0 extra försök), misslyckade []
== TAK, STAKET, FÖNSTER (räknat i bygget) ==
tak per huskropp (57): ridge 35, skirt: outline 17, flat 4, hipped 1
murar och staket, meter: fence 1115, retaining_wall 82, wall 555
fönster som en yta (över första våningen ovan bottenvåningen): 835
== HUSSLAG (planen, blockets egna hus) ==
old          38 (68 %)  regel: lågt hus: 37; osm: start_date: 1
small         8 (14 %)  regel: under 40 m2: 6; osm: building: 2
funkis        4 (7 %)  regel: fristående lamell: 4
default       4 (7 %)  ingen regel: 4
stone         1 (2 %)  osm: start_date: 1
wood          1 (2 %)  osm: building:material: 1
== MARK (planen) ==
ytor m2: planks 2766, kerb 2842, asphalt 40095, setts 93, paving 5531, rock 6841, gravel 21547, forest 1479, grass 86674
körbana 26904 m2 ur 70 vägar, 26 korsningar slutna; körfältslinjer på 1 vägar med lanes>=2: 31 streck, 93 m färg
== LUTNING (gångbara celler mot höjdmodellen, ingen regel i navet) ==
gångbart 446120 m2; brantare än 18 grader 22197 m2, än 31 grader 1188 m2, än 45 grader 0 m2; brantast 0.95 (stigning per meter)
== NÅBARHET (nav.png och city.json på disk) ==
starten gångbar: True; sammanhängande stycken i hjältens nav: 4; gångbara celler utanför startens stycke: 1152
namngivna gator (city.json streets): 3902 av 3902 punkter inom 1,5 m från nåbar mark; gator med missar: []
alla gångbara OSM-vägar i blocket (provpunkt varje meter, inom 1,0 m): 13391 av 13391; vägar med missar: 0
gångbara celler inne i hus (två celler innanför konturen): 0
```
