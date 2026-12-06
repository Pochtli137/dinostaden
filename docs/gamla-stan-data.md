# 3D-data för Gamla stan (Stadsholmen) till Dinostaden

Research 2026-10-28. Frågan: vilken källa ger högst trohet mot riktiga Gamla stan sedd från en tredjepersonskamera 6 till 8 m bakom och ovanför hjälten (35 till 55° nedåt), i gränder ner till knappt en meters bredd, med gångbara och kolliderbara gator och ingångar i bottenvåningar.

## Slutsatsen först

Ingen färdig källa klarar kameran. Allt som finns är flygfotograferat, och flygdata tar slut ungefär där spelet börjar: vid gatunivå i en smal gränd. Den enda vägen till "ser ut som riktiga Gamla stan" på 7 m avstånd är att fånga gatorna själv från marken (Gaussian splats eller fotogrammetri), och använda öppna fotavtryck och höjddata som skelett för kollision och navigering. Byggnader får fritt avbildas enligt 24 § upphovsrättslagen, så den egna fångsten blir fri att publicera som statiska filer.

## Mätning: Googles 3D Tiles i Gamla stan (evidens, egen primärmätning)

Jag hämtade den finaste nivån (löv utan barn) av Google Photorealistic 3D Tiles via Cesium ion (asset 2275207, stockholmwipeouts token, en session och åtta förfrågningar per punkt) på tre ställen och mätte texeltäthet och mesh. Filerna raderades efteråt eftersom Googles villkor förbjuder lagring.

| Plats | Lövets storlek | geometricError | Trianglar | Textur | Effektiv texeltäthet |
|---|---|---|---|---|---|
| Stortorget | 21 × 39 × 38 m | 2,0 m | 1 709 | 256×512 + 256×256 JPEG | 16,2 cm/px |
| Mårten Trotzigs gränd | 32 × 39 × 38 m | 2,0 m | 2 638 | 256×512 + 256×256 JPEG | 16,3 cm/px |
| Västerlånggatan | 20 × 39 × 38 m | 2,0 m | 2 534 | 512×512 JPEG | 16,2 cm/px |

Ungefär 3 000 m² yta (mark plus fasader) per 40 m-ruta, alltså cirka 1,2 m² per triangel och kantlängder kring 1,5 m. Texeltätheten räknad som yta delad med använda texlar i UV-rymden.

Vad det betyder för kameran (extrapolation): med 50° vertikalt synfält på 7 m avstånd täcker 1080 skärmpixlar ungefär 6,5 m, alltså 0,6 cm per skärmpixel. En Google-texel på 16 cm blir då ungefär 27 skärmpixlar bred. Fasaderna blir suddiga färgfält, och med 1,5 m trianglar kollapsar en 90 cm bred gränd som Mårten Trotzigs gränd till en skåra eller försvinner. Google bekräftar själva att meshen är "less precise ... at the pedestrian-scale", med markiser och parkerade bilar smälta in i meshen ([Googles FAQ, primär men blogg](https://mapsplatform.google.com/resources/blog/commonly-asked-questions-about-our-recently-launched-photorealistic-3d-tiles/)).

Skripten ligger i `tools/research/google_tiles_leaf_probe.py` och `tools/research/glb_texel_density.py` (mätningen kan upprepas på valfri koordinat: `python3 -I google_tiles_leaf_probe.py ut.glb LAT LON`, radera filen efteråt).

## Rankad tabell, bäst för spelet först

| # | Källa | Vad det är | Upplösning och trohet | Täckning | Licens | Åtkomst och kostnad | Format | På 7 m och 45° i en gränd |
|---|---|---|---|---|---|---|---|---|
| 1 | Egen markfångst (Gaussian splats eller fotogrammetri) | Video eller foton från gatunivå, iPhone eller 360-kamera, bearbetat till splats eller texturerad mesh | Millimeter till ett par cm per pixel på fasader, beroende på avstånd och kamera (allmän kunskap, ingen källa i denna research) | Exakt de gator du fångar | Egen. Byggnader får fritt avbildas ([24 § URL, lagen.nu](https://lagen.nu/1960:729#P24)). Människor i bild måste tas bort eller suddas (GDPR, gissning om omfattning) | Gratis verktyg finns, kostar fångsttid. Ingen drönare: spridning av bilder tagna från luftfartyg kräver tillstånd enligt lag 2016:319 ([Lantmäteriets info](https://www.lantmateriet.se/contentassets/a9d79937be40471c9f88667eed46e234/info-om-ny-lag-och-foreskrifter.pdf)) | .ply/.spz (splats), .glb (mesh) | Bäst av alla. Tak och övre våningar blir svagare än gatuplanet, men kameran tittar nedåt mot gatan |
| 2 | Google Photorealistic 3D Tiles via Cesium ion | Flygfotogrammetri, strömmade 3D Tiles | Uppmätt 16 cm/px, trianglar runt 1,5 m, finaste nivå geometricError 2 m (se mätningen ovan) | Hela Stadsholmen | Bara strömning. "must not pre-fetch, index, store, or cache any Content", offline förbjudet, inga 3D-objekt får "extracted, traced, or otherwise derived" ur tiles ([Googles policyer, primär](https://developers.google.com/maps/documentation/tile/policies)). Attribution med Google-logga och tredjepartskällor | Ion Community gratis 1 000 rotanrop per månad, bara icke-kommersiellt; Commercial 149 USD/mån för 5 000; Premium 499 USD/mån för 10 000 ([Cesiums prissida, primär](https://cesium.com/platform/cesium-ion/pricing/)). Direkt via Google stängt för EES-projekt efter 8/7 2025 (Kims egen erfarenhet 2026-10-09) | 3D Tiles (glTF, KHR_materials_unlit) | Bra uppifrån och på torgen, dåligt i gränderna. Kan inte bära kollision (får inte härledas) och måste alltid strömmas med kvot |
| 3 | Stockholms stad 3D-byggnader LOD2 + laserdata | Stadens objektmodell med takformer, och stadens egen flygburna laser | Laser minst 16 punkter/m² (2021 till 2025), 12 punkter/m² (2017 till 2019) ([kartor.stockholm, primär](https://kartor.stockholm/kartor-geodata/)). LOD2 utan fasadtextur | Innerstaden ingår i LOD2 | Inte öppna data. Beställs, villkor för publicering i spel okända | Beställningsblankett, pris enligt stadsbyggnadsnämndens taxa, geodataservice@stockholm.se, 08-508 27 330 | LOD2: okänt format (CityGML eller liknande, gissning). Laser: LAS/LAZ (gissning) | Bästa geometrin för takfot, takformer och gatubredd. Ger skelett för kollision, inte utseende |
| 4 | OpenStreetMap | Fotavtryck, byggnadsdelar, gator, butiker | Se mätningen nedan. Fotavtryck per hus, inte per kvarter | Hela Stadsholmen | ODbL, statiska filer tillåtna med attribution "© OpenStreetMap contributors" och share-alike på databasen | Gratis, inget konto | .osm, GeoJSON | Bästa gatunätet och ingångarna (287 butiker, kaféer och restauranger som noder). Höjder ofullständiga. Klossar från OSM2World eller Blosm ger exakt den look Kim redan avvisat |
| 5 | Lantmäteriet öppna geodata | Byggnader (vektor), Ortofoto, Markhöjdmodell 1 m, Laserdata Skog | Ortofoto 0,16 m, senast flugen 2025-05-31 över Gamla stan. Laserdata Skog 1,6 punkter/m² i rutan över Gamla stan, flugen 2021-03-23. Markhöjdmodell 1 m grid (2022 och 2023) | Hela landet | CC BY 4.0 (STAC-katalogernas licensfält, primär). Ortofoto och byggnader prövas mot GDPR och kräver särskilda användningsvillkor ([avgiftsdokumentet 2026-10-20, primär](https://www.lantmateriet.se/globalassets/geodata/geodataprodukter/avgifter_och_leveransinformation_for_geodata.pdf)). Laserdata Skog har licensen "other" i katalogen | 0 kr. Kräver Geotorget-konto och beställd åtkomst: nedladdningarna svarar 401 med Basic auth utan inloggning (testat) | GeoPackage, COG, COPC-LAZ | Ortofotot duger till kartlayout och markfärg, inte till marktextur på 7 m. 1,6 punkter/m² ger bara grova tak. Laserdata NH (0,5 till 1 punkt/m²) kostar och är sämre |
| 6 | Stockholms stad 3D-byggnader LOD1 generaliserade | Klossar från laserdata, hela kommunen | LOD1, platta tak | Hela staden | Enligt kartor.stockholm "öppna geodata", men licensen syns inte (metadatasidan kräver inloggning, en OSM-tråd från 2022 hittade bara "Licens behövs") | dataportalen.stockholm.se | Okänt | Sämre än OSM i Gamla stan för spelets behov |
| 7 | Färdig Stockholmsmesh från 3dcadbrowser (2024) | Säljs som "AI photogrammetry", 290 rutor, 75 miljoner polygoner | Nominellt 4096² per 317 m-ruta, alltså cirka 7,7 cm/px (min räkning ur sidans siffror) | 59,305 till 59,354 N, 18,021 till 18,116 E, täcker Gamla stan | "Royalty-Free", men "redistribution of source files is not allowed". Okänd ursprungsdata, kan vara härledd ur Google-tiles (gissning) | Betalkonto, pris visas inte ([produktsidan, enda källa](https://www.3dcadbrowser.com/3d-model/stockholm-city-sweden-2024)) | FBX, OBJ, .blend | Fortfarande flygdata, samma gatuproblem. Juridisk risk att skeppa den som glb i en publik webbklient |
| 8 | Sketchfab | Enskilda modeller | Stadsbyggnadskontoret (`sbk3dteam`) har Stortorgsbrunnen, Stadshuset m.fl. Stadsmuseet har fasadskulpturer. `Hullken` har en portal i Gamla stan (404 000 trianglar, telefonskanning) | Enstaka objekt | Stortorgsbrunnen och stadsmuseets modeller: ingen licens, inte nedladdningsbara. Hullkens portal: CC BY-SA 4.0, nedladdningsbar. norlinmartins Storkyrkan, Tyska kyrkan, Börshuset, Riddarhuset: lågpoly, butikslicens | Sketchfab-API, sökt 2026-10-28 | glb | Hullkens portal visar att telefonskanning räcker för en portal. Övrigt går inte att använda utan att fråga ägaren |
| 9 | Maxar/Vantor, Apple, Bing, Mapbox | Kommersiella eller stängda | Vantor HD-tier 15 cm (sekundär källa). Ingen Stockholmstäckning hittad | Okänd | Apple Flyover och Bings 3D har inget exportbart erbjudande (allmän kunskap). Mapbox har bara extruderade klossar | Säljkontakt | Varierar | Inget bättre än Google på gatunivå, flygdata allihop |

## OSM-mätning (evidens, egen primärmätning)

Rådata hämtad från OSM:s huvud-API 2026-10-28 för bbox 59.3200,18.0640 till 59.3290,18.0780 (Overpass var överbelastat). Byggnader räknade med centroid inom 59.3218 till 59.3282, 18.0665 till 18.0765, alltså Stadsholmen plus en flik av Helgeandsholmen.

| Tagg | Byggnader (382) | Byggnadsdelar (173) |
|---|---|---|
| `height` | 100 (26 %) | 169 (98 %) |
| `building:levels` | 241 (63 %) | 25 |
| `roof:shape` | 93 (24 %) | 122 |
| `roof:height` | 63 | 118 |
| `roof:colour` | 116 | 0 |
| `building:colour` | 51 | 3 |
| `building:material` | 9 | 3 |

Takformer: gabled 54, gambrel 54, hipped 45, skillion 36, pyramidal 16. Gator: 251 pedestrian, 311 footway, 45 steps i bboxen. 287 noder med butik, kafé, restaurang eller bar inom Stadsholmen, vilket är den naturliga listan över ingångar.

Filer:
- `src_assets/gamla-stan/osm_gamla_stan_raw.osm` (5,3 MB, hela bboxen, ODbL)
- `src_assets/gamla-stan/osm_stadsholmen_buildings.geojson` (555 byggnader och delar med alla taggar)
- Skript: `tools/research/osm_building_tag_stats.py`

## Rekommendation

Fånga spelets gator själv och bygg skelettet av öppna data.

1. **Utseende:** Gaussian splats från marken för de fem platserna (Västerlånggatan, Stortorget, Mårten Trotzigs gränd, Skeppsbron, Slottsbacken). Fånga i gryningen när gatorna är tomma. Renderas i Three.js med en splat-renderare (Spark eller mkkellogg/GaussianSplats3D, verktygsval overifierat i denna research). Bottenvåningarnas dörrar blir portaler till Blender-interiörerna.
2. **Kollision och navigering:** OSM-fotavtryck och gatunät som grund, med höjder från Stockholms stads LOD2 och laser (16 punkter/m²) om staden släpper dem för publicering, annars Lantmäteriets Markhöjdmodell för marken och OSM-höjderna. Kollisionen är osynliga lådor och golv, splatsen syns.
3. **Google-tiles:** Släpp dem i Dinostaden. På 7 m avstånd i gränderna förlorar de mot egen fångst, de kräver strömningskvot för evigt och får inte användas till kollision. Behövs en horisont bakom spelytan räcker en låg splat eller ett skyboxfoto.

**Domare utanför oss:** samma kameravinkel (7 m, 45°) i Mårten Trotzigs gränd och på Stortorget, renderad från (a) Google via ion och (b) egen splat, visad bredvid ett foto taget på plats. Kim väljer blint vilken som ser ut som riktiga Gamla stan. Mätbart komplement: texeltäthet i cm/px med `glb_texel_density.py`.

**Nästa konkreta steg:**
1. Pilot på en kväll: filma Mårten Trotzigs gränd och halva Stortorget med iPhone (långsamt, två höjder, överlapp), bearbeta till splat, ladda i en tom Three.js-scen med kameran på 7 m och 45°. Kostar ingenting utom tid.
2. Skicka beställningsblanketten till geodataservice@stockholm.se för 3D-byggnader LOD2 och laserdata 2025 över Stadsholmen, och fråga uttryckligen om publicering som statiska filer i ett publikt webbspel. Blankett: https://kartor.stockholm/siteassets/kartor-och-lantmateri/blanketter-och-andra-dokument/bestallningsblankett-geodata-och-kartor.pdf
3. Skapa Geotorget-konto (https://geotorget.lantmateriet.se) och beställ åtkomst till Byggnader, Ortofoto Nedladdning och Markhöjdmodell. Rutorna över Gamla stan: ortofoto `o65775_6750_25_mr25`, `o65800_6750_25_mr25`, `o65775_6725_25_mr25`, `o65800_6725_25_mr25` (2025), höjdmodell `657_67` och `658_67`, byggnader för kommun 0180. STAC: `https://api.lantmateriet.se/stac-bild/v1`, `stac-hojd/v1`, `stac-vektor/v1` (katalogerna är öppna, filerna kräver inloggning).

## Den större versionen

Målet "en karta av Gamla stan" är för litet. Ett ledande studio-team hade satt målet "varje gränd i spelet går att känna igen från ett foto taget där", och det kräver markfångst av hela spelytan, inte en bättre flygdatakälla. Med en pipeline (fånga, splat, komprimera, placera kollision från OSM) blir varje ny gata en kvälls promenad i stället för ett modelleringsjobb, och spelet kan växa till Riddarholmen och Södermalm med samma metod.

## Öppna frågor och sådant som inte kunde verifieras

- **Stockholms stads LOD2:** format, detaljnivå i Gamla stan, pris enligt taxan och om publicering i ett spel tillåts. Metadatasidorna på dataportalen kräver inloggning.
- **Stockholms stads LOD1:** licensen. Kartor.stockholm säger öppna geodata, dataportalen visar ingen licens utan inloggning.
- **Stadens egna ortofoton och snedbilder:** upplösning okänd, säljs via Kartbutiken. Snedbilder nämns inte på sidan.
- **Lantmäteriets särskilda villkor:** den exakta texten om GDPR-prövning och om den hindrar publicering av ortofoto i ett spel är inte läst. Avtalsvillkoren (version 1.4, 2025-11-07) säger CC BY 4.0 för högvärdesdataset enligt en sökträff, inte läst i sin helhet.
- **Byggnader Nedladdning, vektor:** om attributen innehåller höjd. Gissning: nej, bara fotavtryck och ändamål.
- **Google-mätningen** gäller tre punkter. Andra delar av Gamla stan kan ha annan ålder på flygningen men knappast finare nivå än geometricError 2 m.
- **Splat-filstorlek och prestanda på mobil** för fem platser är inte mätt. Piloten avgör det.
- **Ljus i splats:** fångsten bakar in dagens ljus. Om spelet behöver dynamiskt ljus (natt, ficklampor) blir texturerad mesh via fotogrammetri bättre än splats. Det beslutet hör till piloten.
- **Mapillary** (gatubilder, CC BY-SA enligt allmän kunskap) kunde ge fasadtexturer utan egen fångst, men täckning och licens i Gamla stan är inte kontrollerad och kräver API-token.
- **Riksantikvarieämbetet, Kungliga slottet, Storkyrkan:** inga öppna skanningar hittades. Stadsmuseets och stadsbyggnadskontorets Sketchfab-modeller är inte nedladdningsbara, de kan begäras av ägarna.
