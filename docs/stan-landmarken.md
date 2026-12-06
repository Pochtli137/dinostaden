# Hela Gamla stan: landmärkena (2026-10-29)

Kims beställning: "vi vill ha HELA gamla stan. Som gamla stan ser ut!" Landmärkena är de byggnader man känner igen Gamla stan på. I dag är de OSM-klossar med pilotens generiska fasader. Slottet var till exempel ett hus med 14 våningar puts. Nu är de egna modeller som byggs i samma kedja som husen och bakas med samma ljuskartor. Inget är committat, och ingenting under `web/` är ändrat.

Märkning: **mätt** (min körning), **evidens** (foto eller OSM, källan står), **extrapolation** (räknat ur evidens), **gissning**.

## Slutsatsen först

- **14 landmärken** byggs ur OSM-måtten och referensfoton, en Blender-funktion per landmärke i `blender/landmarks/landmarks.py`. Elva är de beställda. Obelisken på Slottsbacken och Södra Bankohuset kom till eftersom de står mitt i bilden på två av referensfotona. Den smala versionen av Mårten Trotzigs gränd är valbar.
- **Silhuetten håller.** Från Katarinahissen står Tyska kyrkans spira och Storkyrkans torn där de ska i förhållande till varandra (sett, `skyline_0.png`). Spiran når 97,2 m, OSM anger 96 m till spiran.
- **Integrationen är provkörd utan bakning** i tre delar (`export.py --attach-test`): Storkyrkans del, Slottets östra del (som då saknar vanliga hus) och brunnens del. Byggt med bakning, gltfpack och spelet är det inte.
- **Ett nytt material**, `brick` (Poly Haven Brick Wall 09, CC0), för Riddarhuset, Tyska kyrkan och Schantzska huset. Det kräver en rad i manifestets `albedo_scale`.
- **Inga referensfoton följer med i spelet.** Texturerna är stadens egna detaljkartor, så inga nya krediter behövs utöver Poly Havens tegel.

## Vad som byggdes

| Fil | Vad |
|---|---|
| `blender/landmarks/kit.py` | Geometrin: prismor, tak (sadel, valm, pyramid, säteritak), rotationsytor med rund eller kantig sektion (tornhuvar, kupoler, kolonner), gesimser, balustrader, pilastrar, rusticering och fönster med smyg, spröjs, omfattning och fronton. Allt byggs i pilotens `MB` med pilotens materialplatser, så `convert_object()` gör samma exportmaterial som för husen |
| `blender/landmarks/landmarks.py` | Landmärkena, registret `REG`, `REPLACED` (OSM-id som piloten inte ska bygga), `TILE_OF`, `build()`, `build_low()` (silhuetten), `obstacles()` (kollision), `attach()` (för `city_build.py`) och `cut_tower()` |
| `blender/landmarks/preview.py` | Cycles-bilder från referensfotots vinkel, med de verkliga husen runt om byggda som `city_build.py` bygger dem. `--skyline` ger hela ön som silhuett från Katarinahissen |
| `blender/landmarks/export.py` | `src_assets/landmarks/<id>.glb` (för granskning, skeppas inte), `silhouette.json`, `placement.json`. `--attach-test <del>` provkör integrationen |
| `blender/landmarks/sheet.py` | Foto och rendering bredvid varandra |
| `blender/landmarks/refs.py` | Hämtar referensfoton från Commons till `src_assets/landmarks/refs/`, med licens per fil i `refs.json` |
| `blender/landmarks/tex.py` | Tegelkartan `src_assets/landmarks/tex/brick_detail.webp`, gjord som provsträckans detaljkartor |

Köra:

```
python3 -I blender/landmarks/tex.py                                          # tegelkartan (en gång)
/opt/homebrew/bin/blender -b -P blender/landmarks/export.py                  # GLB, silhouette.json, placement.json (30 s)
/opt/homebrew/bin/blender -b -P blender/landmarks/export.py -- --attach-test t1_-4
/opt/homebrew/bin/blender -b -P blender/landmarks/preview.py -- --lm storkyrkan --view 0 --samples 32
/opt/homebrew/bin/blender -b -P blender/landmarks/preview.py -- --skyline --view 0
python3 -I blender/landmarks/sheet.py UT.jpg FOTO RENDERING [FOTO RENDERING ...]
```

## Landmärkena

Trianglar är mätta i `export.py`. "Del" är delen landmärket byggs i, den del dess OSM-byggnad tillhör.

| Id | Del | Ersätter (OSM) | Höjd | Trianglar | Byggt ur |
|---|---|---|---|---|---|
| `storkyrkan` | t-1_-2 | way 8049504 | 65,4 m | 26 300 | Delarna i OSM: långhuset 26 m, sidoskeppen 18,5 och 17,5 m, tornet 49,5 m, lanterninen 44 till 63 m. Östfasaden mot Slottsbacken i fem fält med rosettfönster, portal med bronstavla, svängt krön och korset, strävpelare på långsidorna, rundbågiga fönster med masverk. Tornkroppen har urtavlor och klockvåning, och ovanpå sitter balustraden, den åttkantiga lanterninen, kupolen, guldklotet och korset |
| `tyska-kyrkan` | t0_1 | way 8049509 | 97,2 m | 13 100 | Tornet i tegel till 33 m med kvaderhörn i sandsten, en mörk klockvåning i koppar till 41,5 m, en grön huv med fyra urtavlor i takkupor och fyra hörnspiror, öppen lanternin med balustrad, spiran till 95 m, klot och tupp. Kyrkan har valmtak i koppar (16,5 m takfot, 8 m tak) |
| `slottet-ost`, `slottet-vast` | t1_-4, t-1_-4 | relation 550313 (ringarna −550313, −550304 och deras styckade delar) | 38,6 m | 89 000 + 79 900 | 15 byggnadsdelar ur OSM: huvudlängan med borggården (gesims 33 m, balustrad till 34,4 m, ett lågt koppartak till 38,6 m), flyglarna (22 m) och de låga delarna (8 till 11,5 m). Rusticerad sockel i sandsten, sju fönsterrader med omfattningar, och på våning 1 omväxlande trekants- och segmentfrontoner. Gesims och balustrad, rusticerade hörn. De tre genomgångarna i OSM är öppna valvportar med tak på 6,2 m. Slottet är delat i två halvor efter OSM:s två ringar, så att varje halva strömmas med sin del |
| `borshuset` | t0_-1 | relation 4080944 (−4080944, −4080953) | 31,6 m | 24 700 | Rusticerad bottenvåning i sandsten med rundbågiga fönster, laxrosa övervåning mellan pilastrar, gesims och balustrad. Mitt på sydfasaden en portik med fyra fristående kolonner, fyra halvkolonner ovanför och en fronton med ur. Lanterninen har trumma, grön huv, åttkantig lanternin med öppningar, kupol och guldspira |
| `stortorget-gavlar` | t-1_0 | way 406181935, 406181936 | 29,4 m | 9 200 | Schantzska huset: rött, fem våningar, trappgavel med knoppar, grå omfattningar och mörka murankare. Seyfridtzska huset: orange, fyra våningar, svängd gavel med oxöga och vita kanter. Branta sadeltak med nocken från torget och bakåt |
| `stortorgsbrunnen` | t0_0 | ersätter pilotens låda i `city_build.py` | 4,8 m | 900 | Åttkantig, rusticerad sandsten, lejonhuvuden med järnpipor över stenkar, gesims, attika och krön. Inom 3,5 m-rutan som stadens kollision redan har |
| `obelisken` | t0_-2 | ingen (OSM-nod 300162703) | 22 m | 80 | Granitnål på trappad sockel, 22 m (OSM) |
| `finska-kyrkan` | t1_-2 | way 108375145 | 17,6 m | 11 800 | Orangegul puts, vita fönsterbågar, tegeltak i rött. Den svängda gaveln sitter på östra flygelns norra gavel mot Slottsbacken, där Chris06 2023 visar den |
| `riddarhuset` | t-5_-2 | way 8049544 | 26 m | 15 700 | Tegel mellan sandstenspilastrar på varje fönsteraxel, två höga våningar över en låg bottenvåning, girlandfält, gesims och säteritak i ärgad koppar med statyer i hörnen |
| `sankt-goran` | t2_-1 | ingen (OSM-nod 1030332716) | 8,1 m | 800 | Stenpiedestal, 3,6 m (gissning). Ryttare med höjt svärd på en stegrande häst, draken under, i ärggrön brons. Grova volymer |
| `marten-trotzigs-grand` | t1_3 | ingen | 1 m | 800 | Svart sockel, 1,05 m hög, på alla väggar längs gränden och 36 trappsteg av granit, 3 cm höga |
| `marten-trotzigs-grand-smal` (valbar) | t1_3 | ingen | 16 m | 1 000 | Väggarna förs ut i gatan så att gränden blir 0,9 m på det smalaste, som pilotens `width()`. Kräver kollisionen i `placement.json` |
| `jarntorget` | t2_4 | relation 2213839 (−35421424, −35421433, Södra Bankohuset) | 27,5 m | 35 700 | Södra Bankohuset: rusticerad bottenvåning, portal, frontoner på våning 1, fem våningar och valmtak. Uteserveringar framför de sex kaféer och restauranger OSM har på torget, med bord, stolar, röda parasoller och låga staket |

### Färgerna

| Landmärke | Vägg | Detaljer | Tak | Källa |
|---|---|---|---|---|
| Storkyrkan | rosa (0,90; 0,66; 0,58) | vita | lanterninen rödbrun (0,44; 0,22; 0,18) | **Evidens:** ArildV 2025-03-29. Herzog 2016 och Holmstad 2013 visar ett ockragult torn med ärggrön koppar, så en renovering har skett mellan dem. Den är sedd men inte belagd i någon skriftlig källa |
| Tyska kyrkan | tegel (0,47; 0,25; 0,18) | sandsten | ärggrön koppar, mörk klockvåning | **Evidens:** Werner 2019, Wikivoyage 2009. OSM:s #CFA692 är ljusare än fotona |
| Slottet | brunröd (0,60; 0,39; 0,29) | sandsten (0,70; 0,58; 0,45) | mörk koppar | **Evidens:** Herzog 2016, Ellgaard 2006. OSM:s #A99177 är blekare |
| Börshuset | laxrosa (0,93; 0,65; 0,52) | sandsten (0,86; 0,78; 0,60) | koppar, lanterninen grön | **Evidens:** Bahnfrend 2019 |
| Schantzska huset | röd (0,75; 0,30; 0,20) | grå omfattningar | svart plåt | **Evidens:** Minga 2015, JVTT 2022, forskarens #984D3A |
| Seyfridtzska huset | orange (0,90; 0,55; 0,24) | vita | svart plåt | samma |
| Riddarhuset | tegel (0,55; 0,35; 0,25) | sandsten | ljust ärggrön | **Evidens:** Vågen 2015 |
| Finska kyrkan | orangegul (0,88; 0,58; 0,27) | vita | rött tegel | **Evidens:** Chris06 2023 |
| Södra Bankohuset | varmt gräddgul (0,90; 0,82; 0,62) | | koppar | **Evidens:** Ellgaard 2019, Lenz 2022. OSM:s #F5EED5 är blekare |

## Domaren: foto bredvid Cycles-bild

Varje landmärke är renderat med Cycles från ungefär samma vinkel som ett referensfoto och lagt bredvid fotot. Runt landmärket står de verkliga husen, byggda som `city_build.py` bygger dem men utan bakning, med exportmaterialen. Kontaktark i `/private/tmp/claude-501/-Users-kimdahlroth/9cc5d559-8052-4027-890a-8c23be2cfb60/scratchpad/utseende/landmarken/`:

- `kontakt_landmarken_A.jpg`: Storkyrkan (två vinklar), Tyska kyrkan (två) och silhuetten från Katarinahissen
- `kontakt_landmarken_B.jpg`: Slottet från Slottsbacken, från obelisken och från Strömmen, samt Börshuset
- `kontakt_landmarken_C.jpg`: Stortorgets gavlar (två), brunnen och Finska kyrkan
- `kontakt_landmarken_D.jpg`: Riddarhuset, S:t Göran, Mårten Trotzigs gränd och Järntorget (två)

Vad jag har sett i bildparen (sett, min bedömning; ingen blind betraktare har jämfört):

- **Känns igen:** Stortorgets gavelpar, Börshusets portik med lanternin, Riddarhuset, Tyska kyrkans spira i Tyska brinkens fond, Slottets fasad längs Slottsbacken med Storkyrkans front i fonden, och silhuetten från Katarinahissen.
- **Grovt men rätt till form:** Storkyrkans östfasad. Fältindelningen och tornet stämmer, men pilastrarna är enklare och voluterna saknas. Tyska kyrkans krona är mindre rik än fotot. Finska kyrkans gavel är spetsigare än i verkligheten.
- **Svagast:** S:t Göran är en grov figur, igenkännbar som ryttarstaty på piedestal och inte mer. Brunnen är blockig. Mårten Trotzigs gränd ligger i skugga, och den svarta sockeln syns knappt i bilden.
- **Kameravinklarna** är skattade för hand ur fotona. Där fotot är taget med lång brännvidd från långt håll (Storkyrkan 2025) skiljer sig perspektivet.

## Till monteringen (integration)

`city_build.py`, `build_city.py`, `build_city_tiles.py`, `build_silhouette.py` och `web/` är inte mina filer. Den exakta koden står i agentens svar till monteringen, och i korthet gäller detta:

1. **`blender/city_build.py`:**
   - Importera `landmarks` efter `level_slice`. Importen registrerar materialet `brick` i `LS.SPEC` och `LS.ALBEDO_SCALE`.
   - Dra bort `LM.REPLACED` från `LS.BUILD_IDS`. Grannarnas brandväggar blir rätt ändå, eftersom pilotens partiindex läser alla fotavtryck och inte bara de som byggs.
   - Delar där inget vanligt hus finns kvar (Slottets två delar) går den väg som bara bygger mark.
   - Pilotens brunn byggs inte.
   - Efter husens nivåindelning lägger `LM.attach(...)` in landmärkena: `lo` direkt och `mid`/`hi` i delens sammanslagna objekt.
   - Kopiera tegelkartan till `tex/`.
2. **`tools/slice/build_city_tiles.py`:** lägg `brick: 1.45` i manifestets `albedo_scale`. Annars blir teglet 1,45 gånger för mörkt i ljuskartan.
3. **`tools/slice/build_silhouette.py`:** hoppa över `osm_replaced` och lägg in landmärkenas låga versioner ur `silhouette.json` i sina delars noder.
4. **`tools/slice/build_city.py`:** lägg `obstacles` ur `placement.json` till fotavtrycken och väggarna, som brunnen läggs in. Det gäller obelisken, S:t Görans piedestal och uteserveringarnas staket. Den smala gränden får sin kollision bara om den väljs.
5. **Valfritt, tornen över dimman:** dimman ligger på 60 till 210 m, så Tyska kyrkans spira försvinner bortom 210 m. `silhouette.json` har därför också `towers` (tornens toppar, 12 100 trianglar). Med `attach(..., towers_separate=True)` byggs de inte i delarna. De läggs i stället som en nod `towers` i `silhouette.glb`, som `city.js` aldrig gömmer, och med ett material utan dimma. Det är inte provat i spelet.

## Krediter

- Tegelkartan bygger på Poly Haven "Brick Wall 09" (CC0), av Rob Tuytel och Matterfield. CC0 kräver ingen kredit, men raden kan stå bland de andra Poly Haven-texturerna.
- Referensfotona (Commons, licens per fil i `src_assets/utseende/commons/downloaded.json` och `src_assets/landmarks/refs/refs.json`) är förlagor och följer inte med i spelet.

## Fel i underlaget

- `src_assets/utseende/commons/tyska-kyrkan/Tyska_kyrkan_September_2019_01.jpg` föreställer Christinae kyrka i Göteborg, som också kallas Tyska kyrkan. Det står i filens egen beskrivning. Använd den inte.
- En fil från Commons märkt "Tyska kyrkan bell tower" (Chernov 2008) var Riddarholmskyrkan. Jag tog bort den efter nedladdningen.
- `src_assets/utseende/commons/storkyrkan/` visar tornet från 2012 och 2013, före renoveringen. Fotot från 2025 visar andra färger.
- Mårten Trotzigs gränd är 3 m bred i OSM-fotavtrycken och därmed i `city.json`. Den verkliga är 0,9 m (OSM `width`, pilotens `alley_setup`).

## Öppet

- **Ingen höjdskillnad.** Spelets mark är platt, så trappan i Mårten Trotzigs gränd är 3 cm höga steg. Den verkliga stigningen är cirka 5 m (extrapolation ur 36 steg på cirka 15 cm), och Slottsbacken och Köpmanbrinken lutar också. Det kräver ett höjdfält i navigeringen, kollisionen och marken.
- **Inget i spelet är sett.** Landmärkena är inte byggda med bakning och gltfpack. Ljuskartornas storlek för Slottets halvor är inte mätt (`lo` 21 400 trianglar i den östra), och ingen bildtid är mätt.
- **Trianglarna:** Slottets halvor har 89 000 och 80 000 trianglar. Den tyngsta delen hade förut 377 000. Spröjsen är redan borttagna ovanför 12 m. Om det behövs kan fönstren ovanför 15 m bli platta glasytor utan smyg.
- **Lejonen vid Lejonbacken** och statyerna i Slottets nischer saknas. Evert Taube på Järntorget saknas också, eftersom jag inte vet hur statyn ser ut. Statyn av Axel Oxenstierna framför Riddarhuset står utanför ön.
- **S:t Göran** är grov. En fri modell (CC0 eller CC BY) av en ryttarstaty med drake har jag inte letat efter. Det är nästa steg om den ska kännas igen på nära håll.
- **Storkyrkans pilastrar och voluter** på östfasaden är förenklade. Masverket i fönstren är två lansetter med rundbågar.
- **Uteserveringarna** är sommarläge. Staketen läggs efter OSM:s butiksnod och väggen. Café Järntorgets vägg är 0,45 m lång, så riktningen där är osäker.

## Källor

- OpenStreetMap (ODbL): byggnader och byggnadsdelar via `blender/cache/city_plan.json`. Obelisken (nod 300162703, 22 m), S:t Göran (nod 1030332716), Södra Bankohuset (relation 2213839) och Evert Taube (nod 418320423) ur `src_assets/gamla-stan/osm_gamla_stan_raw.osm`, hämtad 2026-10-28. Primär data, men höjderna är kartläggarnas.
- Wikimedia Commons, referensfoton, licens per fil:
  - **Storkyrkan:** ArildV 2025 (CC BY-SA 4.0), Holmstad 2013 och Ellgaard 2012 (CC BY-SA 3.0)
  - **Tyska kyrkan:** Wikivoyage 2009 (public domain), Werner 2019 (CC BY-SA 4.0), Ellgaard 2012 (CC BY-SA 3.0)
  - **Slottet:** Ellgaard 2006 och Halldin 2007 (CC BY-SA 3.0), Herzog 2016 (CC BY 4.0)
  - **Börshuset:** Bahnfrend 2019 och Vågen 2015 (CC BY-SA 4.0)
  - **Stortorget:** Minga 2015 (CC0), Jules Verne Times Two 2022 (CC BY-SA 4.0)
  - **Brunnen:** Ellgaard 2019 (CC BY-SA 4.0)
  - **Finska kyrkan:** Chris06 2023 (CC0)
  - **Riddarhuset:** Vågen 2015 (CC BY-SA 4.0)
  - **Köpmantorget:** Werner 2019 (CC BY-SA 4.0)
  - **Mårten Trotzigs gränd:** AleWi 2023 (CC BY-SA 4.0), Ellgaard 2013 (CC BY-SA 3.0)
  - **Järntorget:** Ellgaard 2019 (CC BY-SA 4.0), Lenz 2022 (CC0)
  - **Silhuetten från Katarinahissen:** BrightColours 2010 (public domain)

  Fotona är primära, en eller två per landmärke.
- Storkyrkans höjd, 66 m, är den vanligt angivna (Wikipedia, sekundär). Modellen når 65,4 m.
- Poly Haven, Brick Wall 09, CC0, 2,01 m i kvadrat (api.polyhaven.com/info/brick_wall_09).
