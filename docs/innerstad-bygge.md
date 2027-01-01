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
```

| Steg | Gör | Skriver |
|---|---|---|
| `plan` | OSM för rutan plus marginal, mark och vatten, hus, gator, ytor, träd, barriärer, gångbar yta, nav | `city.json`, `nav.png`, `tex/`; i cachen `city_plan.json`, `houses.json`, `checks.json`, `city_plan.png` |
| `terrain` | höjdmodellen i Gamla stans nollplan | `terrain.json`, `terrain.bin` |
| `tiles` | Blender en gång per del på 64 m, parallellt, nytt försök vid krasch, hoppar över byggda delar; gltfpack och ljuskartor | `tiles/`, `lm/`, `manifest.json` |
| `check` | domarna: tal per del, nåbarhet, sömmen | `judges.json` |

Blocket hamnar i `src_assets/innerstad/world/block_<bx>_<bz>/` (inget stort i git). Mellanfilerna ligger i `blender/cache/regions/block_<bx>_<bz>/` och OSM-hämtningen i `blender/cache/innerstad/osm/`. Spelet når blocken genom länken `web/public/assets/world` -> `../../../src_assets/innerstad/world` (gitignorerad).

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

Blocket tar över söder om den ringen: OSM:s land och brodäck (Slussbron och kajdäcken) minus Gamla stans ring. Sömdomaren lägger ihop de två navmaskerna och går från Gamla stans start till blockets. Utfallet står under Domarna.

Öppet, och inte blockbyggarens sak att lösa ensam: höjden. Höjdmodellen är en markmodell, så ett brodäck får vattnets eller kajens höjd om inte bron finns i modellen. Gamla stan har byggt sitt Slussen för hand (`docs/munkbroleden-slussen.md`). Höjdskillnaden mellan de två terrängerna i sömmens celler mäts av domaren.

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

Samma källa som Gamla stan och Skeppsholmen: Lantmäteriets markhöjdmodell 1 m genom Mapterhorns Terrarium-rutor (z16, CC0, ingen inloggning), lästa ur dataspårets `src_assets/innerstad/hojd/mapterhorn/` när alla rutor finns där, annars hämtade till cachen. Två kanaler som förut (mark, hus). **Nollplanet är Gamla stans** (`ref_m` ur dess `terrain.json`, 1,31 m), inte blockets egen lägsta gata, så att alla block och Gamla stan delar ett plan och ingen kant uppstår mellan dem.

Block (0, 0), mätt: gatornas höjd över nollplanet p5 0,07 m, median 25,21 m, p95 41,24 m, högst 46,99 m. Lutning på gångbar mark: median 5,7 %, p90 48,5 %, p99 212,8 %. Det är Södermalms bergskant: navet är plant och vet inget om lutning, så en figur kan gå uppför en klippa där OSM inte har ritat klippkanten. Öppet.

## Ljus

Tre lägen finns för att valet ska göras med tal:

| Läge | Vad |
|---|---|
| `full` | som Gamla stan: fasader och mark under 5 m får ljuskartor (10 respektive 4 px/m), resten utan |
| `ground` | en ljuskarta per del, bara på marken (2 px/m); alla hus, träd och barriärer i delen i ett objekt utan ljuskarta, materialen hopslagna per textur |
| `none` | ingen bakning alls |

Talen och beslutet står under Domarna när provdelen är byggd på alla tre sätten.

## Ändringar utanför `tools/innerstad/`

Tre miljövariabler, alla utan verkan när de inte är satta:

| Fil | Rad | Vad |
|---|---|---|
| `tools/slice/build_city_tiles.py` | 2 nya | `DINO_REGION_ASSETS`: områdets mapp ligger någon annanstans än `web/public/assets/regions/<id>` |
| `blender/city_build.py` | 2 nya | samma variabel |
| `blender/city_build.py` | 7 nya, 1 ändrad | `DINO_REGION_MODULE`: områdets Blender-modul ges som en fil i stället för `blender/region_<id>.py` |
| `blender/pilot_gamla_stan.py` | 1 ändrad | `DINO_REGION_SRC`: områdets OSM-utdrag ligger någon annanstans än `src_assets/regions/<id>` |

Kontroll: Skeppsholmens plansteg (`tools/slice/build_region.py`) kört före och efter ändringen ger samma filer, sha256 `262a1638…` för `city.json`, `0c8b1d4c…` för `nav.png`, `0197bb26…` för `city_plan.json`. Plansteget läser ingen av de ändrade filerna. Körningen gjordes med en omdirigering av den enda fil steget skriver i `src_assets` (`osm_buildings.geojson`), eftersom huvudkatalogen är skrivskyddad för spåret.

Iakttaget på vägen: den incheckade `city.json` för Skeppsholmen (`0bcd85f9…`) är inte den plansteget skriver; nyckeln `interiors` skiljer. Ett senare steg i Skeppsholmens kedja lägger alltså till något där. Det rör inte blocken.

## Dataspåret

Blockbyggaren hämtar i dag själv OSM för rutan plus marginalen, ett Overpass-anrop per block, cachat på disk, med den allmänna User-Agent `dinostaden-build/1.0` och inga personuppgifter. Dataspåret levererar under tiden samma data i celler (`src_assets/innerstad/osm/cells/`) med en läsare i sin gren. Bytet är en funktion: `fetch_osm` och `load_osm` i `build_block.py` ersätts av dataspårets läsare när grenarna slås ihop; resten av plansteget läser bara noder, vägar och relationer.

## Domarna

Fylls i efter bygget: tal per del mot Gamla stans och mot målen, nåbarheten, sömmen, bilderna.
