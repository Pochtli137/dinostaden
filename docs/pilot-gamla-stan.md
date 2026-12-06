# Pilot: Gamla stan från spelkameran, Google mot Blender (2026-10-28)

Jämförelsebladet: `blender/cache/pilot_compare.png` (Google till vänster, Blender i mitten, Mapillary-foto till höger, en rad per plats och en extra rad sist). Enskilda bilder: `blender/cache/pilot_<vy>_google.png` och `pilot_<vy>_blender.png` för `stortorget`, `vasterlanggatan`, `trotzig` och extra `stortorget_upp`.

## Beslut för Kim först: kameravinkeln avgör vilken kartkälla som spelar roll

Spelkameran som den är specad (7 m bakom hjälten, 4,5 m upp, riktad mot en punkt 1,2 m över fötterna, 50° vertikalt synfält) lutar 25,2° nedåt. Halva synfältet är 25°, så bildens överkant ligger 0,24° under horisonten. Följden (geometri, inte gissning): **inget som ligger högre än kameran, 4,5 m över hjältens fötter, syns någonsin i spelvyn.** Gavlar, takfötter, tak och allt ovanför bottenvåningen och nedre delen av andra våningen hamnar utanför bilden, på alla avstånd. Det syns i alla tre spelvyerna: överkanten skär husen strax ovanför bottenvåningen.

Beläggen är den extra raden i bladet (`stortorget_upp`): samma kameraplats, men riktad mot gavlarna 12 m upp. Där känns Googles rad igen direkt (Schantzska husets röda trappgavel, Seyfridtzska husets svängda gavel), medan samma hus i spelvyn bara är suddiga bottenvåningar.

Vad valet betyder:

| Om kameran | Det som syns | Vad som avgör kartkällan |
|---|---|---|
| behålls som nu | marken och bottenvåningarna, 4 till 40 m bort | gatuplanet: portar, skyltfönster, gatsten, gränder under 1 m. Där är Google svagast (se nedan) |
| får lutas uppåt av spelaren (musen styr även lutning) | även fasader, gavlar och tak när man tittar upp | både gatuplan och fasader; Google håller på 20 till 40 m för fasader men inte i gränderna |
| görs flackare med samma avstånd, till exempel riktad 3,5 m upp | på 19 m syns upp till cirka 10 m (räknat: överkanten +16,9°) | fortfarande inga gavlar på Stortorget; fötterna hamnar precis i bildens nederkant |

Med en tredjepersonskamera 7 m bakom och 50° synfält syns gavlarna i praktiken bara om kameran tittar uppåt förbi hjälten. Frågan Kim behöver svara på är alltså om spelet ska låta spelaren titta upp. Svaret avgör om tak och gavlar är värda arbete, och hur mycket Googles styrka (fasader på håll) betyder.

## Vad jag byggde

- **Blender-piloten** `blender/pilot_gamla_stan.py` (Blender 5.2, Cycles på Metal, AgX med Medium High Contrast). Bygger bara det kameran ser, 62 till 75 m runt hjälten, ur OSM:s fotavtryck och höjder (`src_assets/gamla-stan/`). Varje hus får en fasad i Gamla stans stil: puts i ockra, rostrött, gult, laxrosa, beige och ljusgrönt (grannar får olika färg), fönsterrutnät med vita, indragna bågar i två lufter med spröjs (sex rutor), plåtfönsterbleck, putsade omfattningar på ungefär hälften av husen, högre bottenvåning med rundbågiga portaler i sten (slutsten, sockelstenar, panelade pardörrar, överljus), skyltfönster, källarfönster med galler, rusticerad bottenvåning på en del hus, sockel i sten, gördelgesims och takfotsgesims i tre steg, hörnkedjor på några. Tak: brant sadeltak (40 till 50°) eller mansardtak efter OSM:s `roof:shape`, nock längs gatan om inget annat är taggat, plåttak (svart, rödbrunt, ärggrönt med falsar) eller tegel, takutsprång, skorstenar. Stortorgets rad 18 till 22 har egna höga gavlar (trappgavel och svängda gavlar med oxöga). Gatlyktor på konsol var 14 till 19 m på 4,45 m höjd, skyltar med de riktiga namnen ur OSM (fasadskylt eller utstickande skylt på järnarm), markiser över en del kaféer, bänkarna på Stortorget där OSM har dem, Stortorgsbrunnen som en enkel stenbrunn, gatunamnsskylt och minnesplaketten i Mårten Trotzigs gränd, och gränden med 36 trappsteg. Marken följer OSM:s `surface`: gatsten på Stortorget (Poly Haven `cobblestone_square`, 1 m ruta), granithällar på Västerlånggatan (`granite_tile_03`), kullersten i gränden (`cobblestone_floor_001`). Alla texturer är CC0 från Poly Haven, hämtade via API:t till `src_assets/polyhaven/`. Sol: sen eftermiddag från 238°, 29° över horisonten, varm färg, 3° solskiva för mjuka skuggkanter; himlen är Blenders fysikaliska himmel (Multiple Scattering).
- **Google-sidan** `tools/pilot/google_view.html` och `tools/pilot/google_shots.cjs` (koordinatorns sida, anpassad av mig): Three.js 0.170 och `3d-tiles-renderer` 0.4.28 strömmar Cesium ion asset 2275207. Tokenen läses vid körning från `~/Projects/wipeout/stockholmwipeout/config.js` (eller `?ion=` i adressen) och finns inte i det här repot (sökt: ingen token i repot). Marken under hjälten hittas med en stråle nedåt i tiles, kameran placeras exakt som i Blender, sidan väntar tills inga tiles laddas, skärmdump 1280×720. Googles och dataleverantörernas attribution ligger kvar nere till vänster ("Google · Google; Airbus · Cesium ion"). Inget sparas till disk utom skärmdumparna; ingen geometri härleds ur tiles. Servern körs bara på 127.0.0.1.
- **Gemensamma poser** `tools/pilot/views.py` skriver `tools/pilot/views.json`, som Blender, Google-sidan och fotoskriptet läser.
- **Verklighetsfoton** från Mapillary (koordinatorns `tools/pilot/reference_photos.py`, och för Stortorget två foton jag letade fram), samt bladet `tools/pilot/compare_sheet.py`.
- Samma hjälte i båda: `hero_girl_clips.glb` i poseringen `Pistol_Idle_Loop`, skalad till 1,7 m.

## Platserna och koordinaterna

Lokalt koordinatsystem: meter, x österut, y norrut, origo 59,32501 N 18,07079 E (Stortorgets mitt). Omräkningen är WGS84:s lokala tangentplan i origo: x = Δlon · N · cos(lat0), y = Δlat · M, med krökningsradierna N och M vid lat0. Felet är långt under 1 cm inom Stadsholmen. Google-sidan räknar i stället lat/lon till jordcentrerade koordinater genom tileset:ens egen ellipsoid, så ingen axel behöver gissas.

| Vy | Hjälte lokalt (x, y) | Hjälte lat, lon | Riktning | Kamera lokalt (x, y, z) | Near | Marken i Google (ellipsoidhöjd) |
|---|---|---|---|---|---|---|
| Stortorget | (−16,0; 3,2) | 59,325039; 18,070509 | 251,8° (VSV) | (−9,35; 5,39; 4,5) | 0,1 m | 38,5 m |
| Västerlånggatan | (−80,53; −3,03) | 59,324983; 18,069376 | 154,3° (SSO) | (−83,57; 3,28; 4,5) | 0,1 m | 32,1 m |
| Mårten Trotzigs gränd | (107,05; −239,14) | 59,322863; 18,072670 | 17,7° (NNO) | (104,92; −245,81; 4,5) | 4,0 m | 32,0 m |
| Extra: Stortorget upp | som Stortorget | som Stortorget | 251,8° | som Stortorget, riktad mot (−27,4; −0,5; 12,0) | 0,1 m | 38,5 m |

- **Stortorget:** 12 m framför Stortorget 18 (Seyfridtzska huset), vinkelrätt mot raden. Uppdraget sa "titta österut", men raden 14 till 22 står på torgets **västra** sida och vänder fasaden österut (OSM:s adressnoder för nr 18 och 20 ligger på x ≈ −25). Hjälten tittar därför västsydväst.
- **Västerlånggatan:** mitt emellan OSM-fotavtrycken mellan nr 29 och 35, längs gatan mot sydsydost. Gatan är 5,3 till 6 m bred där enligt fotavtrycken.
- **Mårten Trotzigs gränd:** 2,5 m in från korsningsnoden mitt i Västerlånggatan, där grändens högra vägg börjar, tittande upp längs gränden. Kameran hamnar då 2 m inne i huset på andra sidan Västerlånggatan. Båda renderarna klipper bort allt närmare än 4 m (står för spelets ditherhål). Marken i bild börjar 5,3 m från kameran, så inget annat klipps.

## Cesium ion-sessioner

- Min körning: **1 sidladdning, 1 anrop till ion:s endpoint** för alla fyra vyerna (räknat i skriptet, `blender/cache/pilot_google_log.json`). Varje vy tog 5 till 8 s att landa efter flytten.
- Koordinatorns testkörning i kväll med de gamla poserna använde minst en session till, och researchens mätning tidigare i dag tre (en per punkt, enligt `docs/gamla-stan-data.md`). Totalt i dag alltså minst fem, på en gratiskvot som redan var överskriden.

## Renderingstider (Blender)

Apple M3 Max, 40 GPU-kärnor, Cycles Metal, 256 sampel med adaptiv sampling och OpenImageDenoise, 1280×720.

| Vy | Bygge | Rendering | Totalt | Ytor | Hus |
|---|---|---|---|---|---|
| Stortorget | 2,1 s | 9,3 s | 11,8 s | 475 885 | 67 |
| Västerlånggatan | 2,7 s | 12,8 s | 16,0 s | 625 012 | 97 |
| Mårten Trotzigs gränd | 12,8 s | 12,1 s | 25,3 s | 367 826 | 46 |
| Extra: Stortorget upp | 2,0 s | 7,9 s | 10,4 s | 475 885 | 67 |

Hela kedjan för alla fyra tar under en och en halv minut, så en ändring i skriptet kan provas på minuten.

## Bildparen, läst ruta för ruta

### Stortorget

- **Google:** torget är en slät beigegrå yta utan en enda gatsten. Raden står längst upp i bild, och bottenvåningarna är begravda under stora klumpar: kaféernas uteserveringar, markiser och parasoller har smält ihop med husen (de orange och beige blocken), och nere till höger ligger en stor vit klump som inte går att identifiera (ett stånd eller tält, gissning). Fasaderna ovanför syns bara som utsmetade färgfält. Rätt hos Google: husens färger, och att det faktiskt står uteserveringar där.
- **Blender:** gatstenen är skarp på 7 m, portalerna med slutsten och skyltarna med de riktiga namnen (Chokladkoppen, Runstenen) går att läsa, fönstren har djup. Fel: torget är tomt och för rent. Fotot visar uteserveringar framför nr 18 och 20, markiser, folk, vykortsställ och ojämnare, större gatsten; Blender har inget av det. Skyltfönstren ser ut som frostat, varmt glas snarare än butiker. Gatstenen läses som en jämn matta. Schantzska husets sandstensdekor och dess portal saknas. Springan mellan nr 16 och 18 kommer från OSM (fotavtrycken lämnar en passage); i Googles bild syns en mörk springa på samma ställe, men om det är en passage eller en nisch går inte att avgöra här.
- **Foto:** graharg 2023, fisheye från torget 26 m från raden, alltså inte spelkamerans plats.

### Västerlånggatan

- **Google:** bryter ihop helt. Gatan blir en blågrå kanjon av utdragna trianglar utan en enda igenkännbar fasad, port, skylt eller gatsten, och ett svart hål sitter i högra väggen. Bredden stämmer ungefär, men väggarna buktar.
- **Blender:** läses som gatan: rätt bredd, svag kurva, lyktor på konsol, utstickande skyltar med riktiga namn (Money Change, Theodore's Home), en solfläck där gatan öppnar sig. Fel jämfört med fotot: fasaderna är för lika (nästan bara beige och sandfärgat) och för släta. Den riktiga gatan är full av varor utanför butikerna, flaggor, markiser, skyltar i flera lager, stuprör och folk, och bottenvåningarna är nästan bara butiksfönster, ljusa inifrån. Mina hällar läses som ett modernt rutnät; på fotot är beläggningen ljusare och mer oregelbunden.
- **Foto:** bruno360 2026, 360° omprojicerad från nästan samma plats.

### Mårten Trotzigs gränd

- **Google:** gränden finns inte. Hela bilden är suddig textur utan väggar, och ett mörkt diagonalt band går tvärs över bilden (huset bakom kameran, klippt av near-planet på 4 m). Det stämmer med mätningen i `docs/gamla-stan-data.md`: trianglar på cirka 1,5 m sväljer en gränd på 0,9 m.
- **Blender:** grändens mynning finns, 0,9 till 1,15 m bred, med kullersten i mynningen, restaurangskylten Mårten Trotzig och en lykta. Fel: från 7 m bakom och 4,5 m upp syns bara de första metrarna av gränden som en mörk springa, och trapporna (från 13 m in) går inte att se. Väggarna är släta och bleka; på fotot är de täckta av graffiti. Gatunamnsskylten och plaketten är för små för att läsas på det här avståndet. Den svarta kilen nere till vänster är huset bakom kameran, klippt av near-planet precis som i Google.
- **Foto:** ainali 2016, 360° inne i gränden, alltså inte från spelkameran. Det visar den verkliga bredden, graffitin, stenhällarna och trappstegen.

### Extra: gavlarna (inte spelkameran)

- **Google:** raden känns igen: Schantzska husets röda trappgavel med vit dekor, Seyfridtzska husets svängda gavel med oxöga, nr 16 och 14 med vanliga tak och takkupor. Fönstren går att räkna men är mjuka, silhuetterna taggiga, och himlen saknas (mörkgrått är där Googles data tar slut; ett spel skulle lägga en himmel där).
- **Blender:** rena färger och former, gavlarna byggda efter fotona. Fel: dekoren saknas (Schantzska husets sandstensornament och portal), nr 16 har en rak gavel mot torget i stället för sitt tak med kupor, proportionerna kommer från OSM:s våningsantal och är ungefärliga.
- **Foto:** ainali 2016, 360° från torgets östra sida 55 m bort, omprojicerad mot gavlarna.

## Avvikelser från uppdraget och vad som är gissat

- **Riktningen på Stortorget** är västsydväst, inte öster (se ovan).
- **Grändens bredd:** OSM:s fotavtryck lämnar Mårten Trotzigs gränd 3,1 m bred. Jag fyllde ut västra sidan så att den blir 1,15 m vid mynningen, 0,9 m på mitten och 1,2 m upptill, efter OSM:s egen `width=0.9` och grändens kända smalaste mått. Profilen längs gränden är min gissning.
- **Höjdskillnaden i gränden:** ingen höjdmodell användes. 36 steg à 13 cm (OSM:s `step_count`) plus två svaga lutningar ger 5,7 m upp till Prästgatan, uppskattat.
- **Raden 14 till 22:** jag gissade först färger och gavlar ur allmän kunskap, och tre av fem blev fel. Rättat efter två Mapillary-foton (graharg 2023, ainali 2016): 22 grön med svängd gavel, 20 tegelröd med trappgavel, 18 orange med svängd gavel, 16 gul och 14 laxrosa utan höga gavlar. Googles bild användes inte som förlaga, eftersom villkoren förbjuder att härleda något ur den.
- **Höjder:** OSM:s `height` där den finns (Västerlånggatan och gränden), annars `building:levels` med 4 m bottenvåning och 3,1 m per våning.
- **Exponeringen** är satt per vy (+0,7, +0,9 och +1,5 steg) som en kameras autoexponering, så att putsen i skugga hamnar i mellantonerna. Med samma exponering överallt blir gränden nästan svart.
- **Ljuset:** sen eftermiddag gör att raden på Stortorget och gatuplanet på Västerlånggatan ligger i skugga, vilket stämmer med hur platserna faktiskt ligger mot solen. Googles bilder har dagsljuset från flygningen inbakat.
- **Brunnen** finns i scenen men hamnar bakom kameran i Stortorgsvyn.

## Licenser och lagring

- OSM-data: © OpenStreetMap contributors, ODbL.
- Poly Haven-texturer: CC0.
- Mapillary-foton (CC BY-SA 4.0, bara som referens i bladet): graharg (id 296742629570996, 2023), bruno360 (id 1475533863518389, 2026), ainali (id 536305600695818 och 902202370560629, 2016). Krediterna ligger i `blender/cache/pilot_photo_credits.json`.
- Googles skärmdumpar ligger bara i `blender/cache/` (gitignorerat) som jämförelsematerial med attributionen synlig. De ska inte publiceras eller användas som underlag för något som byggs.

## Domaren

Ingen av oss ska bedöma bilderna åt Kim. Domaren är den högra kolumnen: riktiga foton från samma platser. Ett skarpare test är att Kim tittar på Google- och Blender-rutorna blandade och utan etiketter och väljer vilken som liknar fotot mest. Fotona står inte exakt där spelkameran står (de närmaste som finns i Mapillary), vilket varje ruta anger.

## Kör om

```
/opt/homebrew/bin/blender -b -P blender/pilot_gamla_stan.py -- --view all            # Blender, cirka 1,5 min
cd ~/Projects && python3 -m http.server 8841 --bind 127.0.0.1 &                      # bara lokalt
node dinostaden/tools/pilot/google_shots.cjs                                          # en ion-session
python3 -I dinostaden/tools/pilot/compare_sheet.py                                    # bladet
```

Felsökningskameror: `--cam top` (plan uppifrån) och `--cam eye` (hjältens ögonhöjd), `--quick` för halv upplösning.

## Den större versionen

Piloten mäter källor mot varandra, men spelvyn visar bara gatuplanet, och där saknar Blender det som gör fotona levande: uteserveringar, varor, skyltar i lager, stuprör, graffiti, folk. Ett mål som en ledande studio hade satt är "varje bottenvåning i spelytan går att känna igen från ett foto taget där", och det kräver en pipeline som läser bottenvåningarna ur foton (Mapillary eller egen fångst) per fastighet, inte fler procedurregler.
