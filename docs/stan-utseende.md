# Hela Gamla stan: hur husen ser ut, och vad vi kan bygga dem ur (2026-10-29)

Kim 2026-10-29 kväll: "vi vill ha HELA gamla stan. Som gamla stan ser ut! Ge oss gatuskyltar." Den här rapporten gäller utseendet och skyltarna. Dinosaurierna ingår inte.

Märkning: **evidens** (mätt i data eller sett i en bild, med källa), **räknat** (följer av mätta tal), **extrapolation** (mätt på en del och utvidgat), **gissning** (allmän kunskap utan källa). Ramen är planens: x österut, y norrut, meter, origo 59,32501 N 18,07079 E. I `city.json` gäller z = −y.

## Slutsatsen först

1. **Mapillary räcker till fototextur på 39 % av bottenvåningarnas yta och 17 % av våningarna ovanför** [evidens, egen mätning över 2 300 fasader, med Mapillarys egna poser]. Bara 60 % av bilderna gick att passa in mot OSM, så den andel som går att baka utan spökbilder ligger troligen kring 25 % [extrapolation]. Resten måste byggas av mätta egenskaper. För 76 av 451 hus täcker fotot minst halva fasaden, och för 145 hus inte någon del.
2. **Den nuvarande pilotpaletten är fel för Gamla stan.** De uppmätta fasadfärgerna har medianmättnad C* 12 till 21, medan pilotpaletten ligger kring 33. Bara 10 av 225 uppmätta hus är så röda som pilotens rostfärg [evidens]. Gamla stan är ljus, grå, sandfärgad och benvit med inslag av ockra, laxrosa och några tegelröda hus. Pilotens slumpade palett ligger ΔE 36 från husens OSM-färg, och en konstant medelfärg ligger ΔE 16 ifrån.
3. **Taken är svarta.** Av de 130 hus som har takfärg i OSM är 96 svarta och 21 mörkgrå eller grå, 10 är ärgade och 3 röda. Piloten slumpar fram 30 % tegel och 20 % rödbrunt [evidens, OSM].
4. **Takkupor är regel.** Av de 202 hus som har `roof:levels` i OSM har 198 en våning i taket [evidens, OSM; att det betyder kupor är en tolkning].
5. **Gatuskyltar:** specen och datan för byggaren finns i `docs/stan-skyltar.md` (skyltforskaren, samma kväll, 1 025 lägen med uppmätta mått). Min `street_signs.json` (545 lägen) är en oberoende kontroll. Den andra rapporten nämner inte de mörkgröna skyltarna med vita versaler i antikva (Gåsgränd), som jag har sett i ett foto. Se avsnitt 5.
6. **Den större versionen är en egen promenad med 360-kamera längs alla gator,** inte splats och inte fler Mapillary-bilder. Tre morgnar och kedjan som redan finns i `tools/phototex/` ger fototextur på ungefär hela gatuplanet, och texturerna blir Kims egna i stället för CC BY-SA. Plan och tider står sist.

## Vad som byggdes

Allt ligger i `tools/utseende/` och läser bara. Inget i `web/` är ändrat.

| Steg | Skript | Ut | Tid |
|---|---|---|---|
| Metadata för 24 524 Mapillary-bilder inom 32 m från en gatufasad (pose, kamera, SfM-kluster) | `meta.py` | `src_assets/utseende/images_meta.json` | 65 s |
| Täckning per fasad | `coverage.py`, `coverage_map.py` | `coverage.json`, `docs/stan-utseende-tackning.png` | 10 s |
| Mapillarys egna objektdetektioner (lyktor, butiksskyltar, banderoller) | `features.py` | `features/points.json`, `signs.json` | 20 s |
| Huvudfasad per hus och de bästa bilderna, nedladdning | `pick.py` | `pick.json`, `img/` (1 190 bilder, 443 MB) | 100 s |
| Mapillarys 3D-rekonstruktioner inpassade mot stadens gatufasader (ICP), för hela ön | `align_all.py` | `poses.json`, `align_log.json`, `sfm/` (375 kluster, 89 MB) | 60 s |
| Rätade fasadfoton och mätning (färg, fönsteraxlar, takfot) | `rectify.py`, `sheet.py` | `facades/<vägg>.jpg`, `measure.json` | 40 s |
| En post per hus med källa per fält | `houses.py` | `houses.json` | 20 s |
| Gatuskyltarnas placering och text (kontroll mot `docs/stan-skyltar.md`), kvarter per hus | `signs.py` | `street_signs.json`, `kvarter` i `houses.json` | 10 s |
| Referensbilder från Wikimedia Commons med licens | `commons.py` | `commons/<landmärke>/`, `commons/downloaded.json` | 30 s |

Alla filer under `src_assets/utseende/` (600 MB, gitignorerat). Kör om i ordningen ovan med `python3 -I tools/utseende/<skript>.py`. `meta.py`, `features.py`, `pick.py` och `align_all.py` läser Mapillary-nyckeln ur `.env` och skriver aldrig ut den.

## 1. Täckning per fasad

Kartan: `docs/stan-utseende-tackning.png` (bottenvåningen till vänster, övre våningar till höger).

**Regeln** (`coverage.py`): varje gatufasad i `city.json` (2 526 väggar) delas i celler på 2 m längs väggen och fyra band uppåt: 0 till 2,6 m (skyltfönster), 2,6 till 4,8 m (det som `tools/phototex` bakar i dag), 4,8 till 9 m och 9 m till takfoten. En bild räknas för en cell om den har SfM-pose (`computed_rotation` och `sfm_cluster`), står på gatusidan inom 25 m, ser cellen under 70° från väggens normal, inget fotavtryck står emellan (planprov), cellen ligger i bilden (vanliga bilder och fisheye: rotation och brännvidd, 360: alltid) och bilden ger minst 25 px/m där. **Foto** betyder minst tre vyer och bästa vyn minst 50 px/m, så att människor kan medianfiltreras bort som i `bake.py`. **Tunt** betyder en eller två vyer.

**Resultat** [evidens, 23 284 bilder med pose]:

| | Yta | Foto | Tunt | Inget |
|---|---|---|---|---|
| Bottenvåning, 0 till 4,8 m | 93 153 m² | 38,8 % | 25,3 % | 35,9 % |
| Över 4,8 m | 238 853 m² | 16,6 % | 17,9 % | 65,6 % |
| Hela fasadytan | 332 005 m² | 22,8 % | 19,9 % | 57,3 % |

- **29 422 m² fasad är inte fasad:** 1 m eller mindre framför väggen står ett annat fotavtryck. Det är springor mellan två OSM-fotavtryck som nivån har som gatuväggar, till exempel mellan husen på Prästgatans östra sida. De är borträknade ovan och flaggade i `coverage.json` (`class` −1, `hidden_share`). Byggagenterna ska inte lägga fasad, fönster eller skyltar på dem [evidens].
- **Var fotona finns:** huvudgatorna (Västerlånggatan, Österlånggatan, Stora Nygatan), torgen, Skeppsbron och kajerna. Gränderna mellan Österlånggatan och Skeppsbron och det mesta ovanför 5 m saknar foto [evidens, kartan].
- **Hur gamla bilderna är** (fotoceller i bottenvåningen, ytviktat): 2026 31 %, 2023 23 %, 2024 19 %, 2016 11 %, resten 2014 till 2025 [evidens]. Butikerna på foton från 2014 till 2016 är ofta andra än i dag.
- **Per hus** (`houses.json` `coverage`): 76 hus har foto på minst halva fasaden, 180 på minst en fjärdedel och 145 inte alls.
- **Förbehåll:** täckningen räknas med Mapillarys pose, som ligger 1 till 3 m fel. Av de 1 190 bilder som valdes för mätningen kunde 719 (60 %) passas in mot OSM (nedan). Andelen foto som faktiskt går att baka utan spökbilder är därför lägre än 39 %. Hur mycket lägre vet jag inte. Gissningsvis hamnar den kring 25 % om 60 % gäller över hela ön [extrapolation].

**Inpassningen** (`align_all.py`) generaliserar `tools/phototex/align.py` till hela ön: varje rekonstruktions punkter 0,6 till 5 m över gatan passas mot stadens gatufasader, först stelt och sedan med skala om det passar bättre. Den godtas om skalan avviker under 6 %, vridningen under 5° och medianresidualen under 0,35 m. Resultatet blev 126 kluster inpassade, 68 underkända, 96 för små och 50 med för få punkter. Medianförflyttningen var 2,2 m och medianresidualen 0,22 m [evidens]. Utan inpassning hamnar en fasad på 4 m avstånd en meter fel i djup, och i den rätade bilden står portalen då på 7 m höjd i stället för 4 m. Det syns i `src_assets/utseende/facades/1803.jpg` före och efter (bladen i scratchpad).

## 2. Egenskaper per hus: `src_assets/utseende/houses.json`

En post per OSM-byggnad i stadsnivån (456). Varje fält har `source`: `osm`, `foto`, `mapillary-detektion`, `grannar` (median av husen inom 40 m som har fältet från osm eller foto) eller `regel` (stilregeln nedan).

| Fält | Innehåll | Källor, antal hus |
|---|---|---|
| `id`, `osm`, `name`, `label`, `addresses`, `kvarter` | OSM-id (negativt för relationer, som i `city_plan.json`), namn, adresser ur entré- och adressnoder, kvarter ur `place=city_block` | adress 405, kvarter 435 |
| `centroid`, `area_m2`, `tile`, `street_walls`, `main_walls` | läge, delen i `city.json`, gatufasaderna (index i `walls`), de en eller två fasader som mättes | alla |
| `coverage` | fasadyta och andel foto, tunt och inget | alla |
| `eave`, `levels`, `height` | takfot i meter, våningar | osm 319, grannar 115, foto 20. Kyrkor och slott har `levels.n = null` och takfoten från huvuddelen |
| `roof` | `shape`, `colour`, `material`, `levels`, och `colour_rule` när färg saknas | färg osm 130, form osm 105 |
| `dormers` | takkupor, `roof:levels >= 1` | osm 202, saknas 254 |
| `colour`, `colour_photo` | fasadfärg som hex. `colour_photo` har mätningens kvalitet | osm 77, foto 148, regel 231 |
| `window_axes` | fönsteraxlarnas avstånd i meter, och antal på huvudfasaden när det mättes | foto 40, grannar 379, regel 37 |
| `entrances` | portar: OSM-nod, läge, vägg, adress | 607 portar i 403 hus |
| `shops` | butiker, kaféer, restauranger med namn och typ, vägg och läge | 348 i 226 hus, 339 med namn |
| `lamps` | gatlyktor: OSM `highway=street_lamp` och Mapillarys detekterade lyktor (en per 4 m) | 439 i 223 hus |
| `detections` | Mapillarys objekt inom 3 m från husets fasad: butiksskylt, reklamskylt, banderoll eller flagga, lykta | 487 butiksskyltar, 197 reklamskyltar, 100 banderoller |
| `facade_photo`, `photo_credit` | rätade fasadfoton (`src_assets/utseende/facades/<vägg>.jpg`) och fotograferna för krediteringen | 555 väggar |
| `osm_tags` | `start_date`, `heritage`, `wikidata`, `wikimedia_commons` med flera | |

### Hur färgen mättes och hur bra den är

- **Metod** (`rectify.py`): fasaden rätas ur upp till tre bilder med den inpassade posen, 20 px/m från gatan till takfoten plus 3 m. Varje bild vitbalanseras mot gatstenen den ser (360: 30 till 60° nedåt, andra: nedersta 12 % av bilden), med förstärkningen begränsad till 0,85 till 1,18. Vyerna slås ihop med median. Putsen är det största Lab-klustret (k-means, k = 4) mellan 4 m och 0,6 m under takfoten. Mätningen godtas om bandet är sett till minst 10 %, under 10 % av det är himmel och vyerna inte skiljer sig mer än 18 % i ljushet.
- **Domare:** OSM:s `building:colour` som hexkod, som kartläggare satt för hand. 30 hus har både den och en godkänd fotomätning. Resultatet är medianen över 200 slumpade halveringar:

| Färg mot OSM (CIE ΔE76, median) | ΔE |
|---|---|
| Fotots färg som den ses | 16,9 |
| En konstant medelfärg (OSM-husens medel) | 16,2 |
| Fotot kalibrerat i a* och b* mot OSM | 19,0 |
| Pilotens palett, slumpad | 35,9 |

- **Läsning:** fotot slår inte en konstant färg i ΔE, men det fångar ljusheten. Fotots ljushet slår medelljusheten i 72 % av halveringarna (fel 9,5 mot 11,9), med korrelation 0,67. Kulören korrelerar 0,49 i a* och 0,50 i b* [evidens, n = 30]. En regression på ljusheten drog Schantzska huset från tegelrött (#984D3A) till laxrosa, så den används inte. Fotots färg används som den ses.
- **Ögonprov mot Commons:** Schantzska huset blir #984D3A, tegelrött, och Seyfridtzska huset #CB7F4B, orange. Båda stämmer med Commons-fotona av Stortorget (`src_assets/utseende/commons/stortorget/`) [evidens, ögonprov på två hus].
- **Förbehåll:** OSM-färgerna är kartläggarnas gissningar och en svag domare. Mulet ljus och dis gör fotofärgerna gråare än färgen i burken, så den mätta mättnaden är en undre gräns [gissning].

### Fönster och takfot ur fotona

- **Fönsteraxlar:** autokorrelation av de lodräta kanterna över de övre våningarna, period 1,7 till 4 m, och bara när styrkan är över 0,3 och posen inpassad. Det gav 40 hus. Jag räknade axlarna själv på nio rätade fasader, och sju stämde (2218, 1400, 642, 735, 1692, 1803, 2419 rätt; 2326 och 650 fel) [evidens, stickprov]. Uppmätt axelavstånd: median 2,25 m, kvartiler 1,94 och 2,61 m.
- **Takfot ur fotot** (högsta höjd där putsfärgen täcker en tredjedel av bredden): mot OSM-höjden på 54 hus blev medianfelet −0,8 m, MAD 1,8 m och 90:e percentilen 6,3 m [evidens]. Det duger bara som sista utväg och används bara där OSM saknar höjd och våningar (20 hus).
- **Fönsterrader:** kantprofilen gav inte pålitliga rader och används inte. Våningar kommer från OSM (319), grannar (115) eller takfoten.

## 3. Landmärken som måste stämma

Mått ur OSM (`blender/cache/city_plan.json`, byggnadsdelar). Referensbilderna ligger i `src_assets/utseende/commons/<mapp>/`, och licensen per fil står i `commons/downloaded.json`. De är förlagor och ska inte skeppas. Om en textur görs ur en av dem ska den krediteras per fil. Prioritet efter hur mycket spelaren ser landmärket och hur igenkännbart det är.

| Prio | Landmärke | OSM | Mått och form (OSM) | Fasadfärg | Täckning foto | Referens (licens) |
|---|---|---|---|---|---|---|
| 1 | **Storkyrkan**, tornet | way 8049504, tornet del 164754297 och 1551038619 | Kyrkan 68,8 × 40,6 m, långhuset 26 m med sadeltak. Tornet 16,8 × 15,0 m till 49,5 m, lanternin 44 till 63 m, pyramidtak, koppar (ärg) | OSM #F9DEC9. Commons visar tornet varmt ockragult till brungult [evidens, foto] | 9 % | `storkyrkan/`: Holger Ellgaard 2012 (CC BY-SA 3.0), Øyvind Holmstad 2013 (CC BY-SA 3.0) |
| 1 | **Stortorget, västra raden**: Schantzska huset (nr 20) och Seyfridtzska huset (nr 18) | way 406181935, 406181936 | Nr 20: 14,0 × 8,2 m, 5 våningar, trappgavel. Nr 18: 10,1 × 7,4 m, 4 våningar, svängd gavel med oxöga | Nr 20 tegelrött #984D3A med vita stenkvadrar i hörnen och murankare, nr 18 orange #CB7F4B (foto) | 20 % och 27 % | `stortorget/`: Kostandin Minga 2015 (CC0), Jules Verne Times Two 2022 (CC BY-SA 4.0). Piloten har gavlarna redan (`ROW` i `blender/pilot_gamla_stan.py`) |
| 1 | **Börshuset** (Svenska Akademien, Nobelprismuseet) | relation, id −4080944 och −4080953 | 39,6 × 38,5 m, takfot 24,5 m, 29 m till nocken, sadeltak koppar, mittlanternin | OSM "peachpuff". Commons: ljus sandsten och gulvit puts med kolonner [evidens, foto] | 22 % | `borshuset/`: Arild Vågen 2015 (CC BY-SA 4.0) |
| 1 | **Stortorgsbrunnen** | nod 1811685742, (5,8; −4,2) | Hindret är 3,5 × 3,5 m i `city.json`. Sandsten, åttakantig med lejonhuvuden [evidens, foto] | sandsten, gråbeige | se torget | `stortorgsbrunnen/`: Holger Ellgaard 2019 (CC BY-SA 4.0) |
| 1 | **Mårten Trotzigs gränd** | gatan i `city.json` | 0,9 m på det smalaste (OSM `width`), 36 steg. Svart målad sockel en meter upp på båda sidor, ljus puts ovanför, gatsten [evidens, foto] | ljusgul och vit puts | inget | `marten-trotzigs-grand/`: AleWi 2023 (CC BY-SA 4.0), Holger Ellgaard 2013 (CC BY-SA 3.0) |
| 2 | **Tyska kyrkan**, spiran | way 8049509, tornet del 362583468, spiran del 1551138486 | Kyrkan 35,6 × 29,1 m, takfot 16,5 m. Tornet 13,8 × 11,5 m till 41,5 m i rött tegel (#CFA692 i OSM), spiran 41,5 till 96 m, smal och kopparklädd, ärggrön, med tupp | rött tegel med sandstensdetaljer | 2 % | `tyska-kyrkan/`: Holger Ellgaard 2012 (CC BY-SA 3.0), Leonhard Lenz 2022 (CC0), Arild Vågen 2019 (CC BY-SA 4.0) |
| 2 | **Kungliga slottet**: fasaderna mot Slottsbacken (söder), Skeppsbron (öster) och Lejonbacken (norr) | relation, id −550313 | 144 × 141 m. OSM ger 39 m till taket (troligen till balustraden, utan takhöjd). Platt tak bakom balustrad, rusticerad bottenvåning, fönsteromfattningar och portaler i sandsten | OSM #A99177. Commons: brungul till grå sandstensputs [evidens, foto] | 7 % | `slottet-slottsbacken/`: Holger Ellgaard 2006 (CC BY-SA 3.0), Julian Herzog 2016 (CC BY 4.0). `slottet-skeppsbron/`: Jorge Láscar (CC BY 2.0, portal; vilken fasad är inte kontrollerat). `slottet-lejonbacken/`: Mats Halldin 2007 (CC BY-SA 3.0), lejonen Holger Ellgaard 2011 (CC BY-SA 3.0) |
| 2 | **Köpmantorget** med S:t Göran och draken | statyn nod 1030332716, (166,8; 12,2) | Bronskopia på hög stenpelare mitt på det lutande torget [evidens, foto]. Originalet står i Storkyrkan, nod 12514366764 | bronsgrön | | `kopmantorget/`: Manfred Werner 2019 (CC BY-SA 4.0) |
| 2 | **Järntorget** | gatorna 27345570 med flera, kring (136; −252) | Gatsten, uteserveringar med röda markiser, Södra Bankohuset (gulvitt palats med svängd fronton) i fonden [evidens, foto] | | Järntorget 78 har 76 % foto | `jarntorget/`: Holger Ellgaard 2019 (CC BY-SA 4.0) |
| 3 | **Riddarhuset** (ligger på ön, väster om Riddarhustorget) | way 8049544 | 58,1 × 17,6 m, takfot 21 m, 25,5 m. Säteritak i koppar, ärgat (`MediumAquamarine`). Rött tegel med sandstenspilastrar | OSM "brown" | 19 % | `riddarhuset/`: Svante Tirén 2011 (CC BY-SA 3.0) |
| 3 | **Finska kyrkan** (Slottsbacken 2C) | way 108375145 | 32,2 × 20,7 m, takfot 11,5 m, 16 m. Tegeltak, rött | OSM "yellow". Commons: gul puts [evidens, foto] | 28 % | `finska-kyrkan/`: Mats Halldin 2007 (CC BY-SA 3.0) |

Alla mått är OSM:s och inte kontrollerade mot ritningar. För kyrkorna och slottet går `levels` inte att använda. Byggagenterna ska bygga dem som egna modeller ur byggnadsdelarna (`parts` i `city_plan.json`), inte som vanliga hus.

## 4. Stilguide: vad som gör att det ser ut som Gamla stan

### Vad RE4-kameran ser

Kameran står 2,6 m bakom hjälten och cirka 1,75 m upp, med 55° vertikalt synfält och −6° pitch (`docs/re4-kamera.md`). Bildens överkant ligger då 21,5° över horisonten. En fasad d meter fram syns upp till cirka 1,75 + 0,39·d m: 5,7 m på 10 m avstånd, 9,6 m på 20 m och 13,5 m på 30 m [räknat]. Fasaderna närmast hjälten syns alltså bara till bottenvåningen och första våningen. Takfoten och taken syns i gatans fond, 30 m bort och längre, på torgen och längs kajerna. **Arbetsordningen följer av det:** bottenvåningen först (portaler, skyltfönster, skyltar, lyktor, sockel, stuprör), sedan fönsterrytmen på våningarna 1 och 2, sedan takfotens siluett mot himmelsremsan i gränderna, och sist taken.

### Palett, uppmätt

Klustrade (k-means, k = 8) över de 225 hus som har färg från OSM eller foto [evidens]. Färgerna är sRGB, och antalet är antalet hus:

| Ton | Hex | Lab (L, a, b) | Hus |
|---|---|---|---|
| Ljusgrå kalkputs | #CFCAC0 | 81, 0, 5 | 51 |
| Sandbeige | #DCC6A6 | 81, 3, 19 | 51 |
| Grå sten och skuggad puts | #A49C92 | 65, 1, 6 | 42 |
| Benvit och gräddvit | #F0E9D5 | 92, −1, 11 | 29 |
| Ockragul | #E5C07E | 80, 5, 38 | 20 |
| Ljus laxrosa och terrakotta | #D19C86 | 69, 17, 19 | 17 |
| Tegelröd och rödbrun | #9C5B3D | 46, 24, 29 | 10 |
| Vinröd och plommon | #835362 | 41, 22, 0 | 5 |

Medianljusheten är L* 79 och medianmättnaden C* 15. Pilotens palett (`PALETTE` i `blender/pilot_gamla_stan.py` och `tools/slice/build_city.py`) har C* 21 till 52 och fyra av sju färger mörkare än L* 70 [evidens]. **Regel:** byt pilotpaletten mot tabellen och dra efter antalet hus. Grannar ska skilja sig med ΔE över 10. Den gråa tonen (#A49C92) är delvis skugga i fotona och bör bara ges till hus med stenfasad (Slottet, Börshuset, bankhusen) [gissning].

**Detaljernas färger** [evidens, sedda i de rätade fasaderna och Commons-fotona, inte mätta]: fönsterbågar vita eller benvita, hos äldre hus ibland mörkgröna eller mörkbruna. Fönsterbleck och takfotsplåt svarta. Portar i ek, oljad och brun, eller målade mörkgröna och mörkbruna. Omfattningar och listverk i en ljusare ton av putsen eller i sandsten.

### Proportioner [evidens om inget annat står]

- **Våningar:** 4 i 277 hus, 5 i 73, 3 i 41, 2 i 27 och 6 i 23. Takfoten ligger vanligen 13 till 16 m upp (OSM).
- **Bottenvåning:** 3,6 till 4 m, högre än de övre våningarna, som är cirka 3,1 m. Det är pilotens antagande, och de rätade fasaderna motsäger det inte [extrapolation].
- **Fönsteraxlar:** 2,25 m i median, kvartiler 1,94 och 2,61 m (40 hus). Smala gatuhus har 2 till 3 axlar, palats 7 till 9.
- **Fönster:** tvåluftsfönster med spröjs, tre rutor per luft, i putsade nischer. Takkupor i rad med fönsteraxlarna [sett i de rätade fasaderna 602, 2382, 1331].
- **Gator:** 2 till 6 m mellan fasaderna, och smalast är gränderna, 0,9 till 2 m (`docs/stan-karta.md`).

### Detaljerna som säger Gamla stan

Sedda i 32 rätade fasader (`/private/tmp/claude-501/-Users-kimdahlroth/9cc5d559-8052-4027-890a-8c23be2cfb60/scratchpad/utseende/forskaren/tally1.jpg`, `tally2.jpg`) och i Commons-fotona. Andelarna är grova ögonmått på de fasader som gick att läsa, cirka 20 [evidens, stickprov, inte räknat i data]:

- **Takfotsgesims**, ett kraftigt list under taket, på nästan alla. **Gördelgesims** över bottenvåningen på ungefär hälften.
- **Fönsteromfattningar** (putsade ramar, ibland med överstycke) på ungefär hälften. Palatsen har dem i sten.
- **Takkupor** på de flesta, se OSM ovan.
- **Murankare** i smide (S-, I- eller rosettformade) syns tydligt på Schantzska huset och på flera 1600-talshus. Hur vanliga de är vet jag inte [gissning: på hus med `start_date` före 1700].
- **Portaler:** rundbågiga eller raka i sten, med pardörr och överljus (1803 och 650 i fasadfotona).
- **Skyltar på arm** i smide ut över gatan, plus platta skyltar över skyltfönstren. Mapillary hittar 487 butiksskyltar och 197 reklamskyltar inom 3 m från en fasad [evidens, detektion]. Namnen finns i `shops` (OSM).
- **Lyktor:** svarta lyktor på vägg- eller hörnarm, 439 lägen i `lamps` (OSM 128 plus Mapillarys detektioner). Piloten hänger dem på 4,45 m. Den höjden är inte kontrollerad [gissning].
- **Markiser:** randiga över fönster (Ledamotshuset) och röda eller mörka över kaféer och restauranger (Järntorget, Mälartorget) [evidens, foto]. Lägg dem bara där `shops` har `amenity=cafe` eller `restaurant`.
- **Flaggor och banderoller:** 100 detekterade [evidens, detektion].
- **Stuprör** i plåt från takfoten till gatan på nästan varje hus, ofta i hörnen [sett].

### Smuts och ålder [sett, inte mätt]

- **Sockeln** är mörkare än putsen: grå sten, svart målad eller nedsmutsad upp till 0,4 till 1 m. Mårten Trotzigs gränd har svart sockel upp till cirka en meter.
- **Rinnspår** under fönsterbleck och stuprörsfästen.
- **Putsen** har fläckar och lagningar i bottenvåningen, är jämnare högre upp, och slits mest vid hörnen.
- **Graffiti och klistermärken** på bottenvåningen i gränderna.
- **Gatstenen** är ljusgrå granit, ojämn och nött blank i mitten av huvudgatorna. Kajerna och torgen har storgatsten (OSM `surface=sett`).

### Ljuset i gränderna

Mapillary-bildernas automatiska exponering gör att ljuset inte går att mäta absolut ur dem. I fotona får gatan i gränderna himmelsljus uppifrån och mest reflexer från fasaderna. Fasaderna är ljusare högre upp, och solen når bara takfötterna. Bottenvåningen ligger i jämn skugga med varma skyltfönster [sett i panoramabilderna, till exempel `src_assets/utseende/img/958349090455672.jpg`]. Det stämmer med piloten, som lägger solen 29° upp. Jag har inget bättre tal än det.

## 5. Gatuskyltarna

**Specen för byggaren är `docs/stan-skyltar.md`.** Skyltforskaren har mätt skyltarna i den metriska fototexturen: 0,62 × 0,23 m, mitten 3,2 m upp, Futura Condensed, vit platta med svart streck. Hen har också tagit fram 1 025 lägen i `src_assets/skyltar/streets.json`. Mitt arbete här är en oberoende kontroll och två tillägg:

- **Mörkgröna skyltar med vita versaler i antikva** finns också. Jag har sett en: Gåsgränd, på hörnhuset mot Västerlånggatan, strax under gördelgesimsen (bruno360 2026, Mapillary 958349090455672) [evidens, ett foto]. Hur många det finns vet jag inte. Den andra rapporten tar upp vita standardskyltar och blå emalj, men inte den här typen. Om fler hittas ska de gränderna få den mörkgröna typen.
- **Min placering** (`src_assets/utseende/street_signs.json`, `signs.py`) ger 545 skyltar på 98 gator, med samma princip: hörnväggen längs gatan, inom 9 m från varje korsning och ände, och text i två rader ur OSM, till exempel `["Ankargränd", "1-5 kv. Ajax"]`. Den har färre lägen än skyltforskarens eftersom jag tar högst en vägg per sida och korsning. Höjden 3,0 m i min fil ska ersättas med skyltforskarens uppmätta 3,2 m. Filen kan användas för att se om de två placeringarna skiljer sig, men byggaren ska följa `docs/stan-skyltar.md`.
- **Kvarteret per hus** (`kvarter` i `houses.json`, ur 94 `place=city_block`-noder, 435 av 456 hus) kan återanvändas för skylttexten och husnumren.

## 6. Regler för byggagenterna (fallback)

1. **Väggar med `class` −1** i `coverage.json` (springor) får ingen fasad, bara puts i grannens färg.
2. **Fototextur** bara där cellen är `foto` och vyerna kommer från en inpassad rekonstruktion (`poses.json` `aligned`). Generalisera `tools/phototex/bake.py` till väggarna i `coverage.json` med poserna ur `align_all.py`. En sekvens per vägg, den nyaste, som i dag. Ta inte med foton från före 2020 på bottenvåningar med butik, eftersom butikerna har bytts.
3. **Fasadfärg:** `colour.hex` i ordningen osm, foto och sedan regel. Regel betyder att färgen dras ur paletten i avsnitt 4 efter antal, med ΔE över 10 mot grannarna i `colour.neighbours`. Använd aldrig pilotpaletten. Fotofärgen ska få samma ton på hela fasaden, inklusive bottenvåningen, och sockeln görs 15 till 25 % mörkare.
4. **Våningar och takfot:** `levels.n` och `eave.m`. Där de är `null` (kyrkor, slottet) byggs landmärket ur byggnadsdelarna.
5. **Fönster:** axelavståndet `window_axes.period_m` (foto, annars grannar, annars 2,25 m). Antalet per våning är fasadens längd minus 0,6 m, delat med avståndet, avrundat. Tvåluftsfönster med spröjs och vita bågar, och 0,15 m djupa nischer.
6. **Tak:** `roof.colour` om den finns, annars svart falsad plåt (`colour_rule`). Formen tas ur `roof.shape`, och annars sadeltak med nocken längs gatan (pilotens regel). Takkupor när `dormers.present` är sant eller saknas (198 av 202 taggade hus har dem), i rad med fönsteraxlarna.
7. **Bottenvåning:** portar på `entrances` (läge längs väggen, adressen som husnummer), skyltfönster och skylt med det riktiga namnet för varje post i `shops`. Markis bara för kaféer och restauranger. Lyktor på `lamps`, svarta, på vägg eller hörnarm.
8. **Gatuskyltar** enligt `docs/stan-skyltar.md`. Lägg till den mörkgröna typen där den har setts.
9. **Landmärkena** i avsnitt 3 byggs som egna modeller i prioritetsordning, med referensbilderna bredvid.

## 7. Den större versionen: egen markfångst

**Vad målet borde vara:** varje bottenvåning i spelytan ska gå att känna igen från ett foto taget där (samma mål som i `docs/pilot-gamla-stan.md`). Med Mapillary når vi högst 39 % av den ytan, i bilder från tre fotografer och tolv år.

**Rekommendation: en 360-promenad som matas in i kedjan som redan finns,** inte splats. Kedjan `fetch`, `align`, `bake` i `tools/phototex/` och `align_all.py` här är byggd för 360-bilder med OpenSfM-poser. Kims egna bilder kan gå samma väg. Splats bakar in ljuset, går inte att skära bort när man går in i ett hus, ger ingen kollision och är tunga i en webbläsare på en svagare dator [gissning, allmän kunskap]. Fototextur på Blender-fasader behåller ljuskartorna, kollisionen och interiörerna.

| Steg | Vad | Tid | Kostnad |
|---|---|---|---|
| Kamera | 360-kamera med 8K-video (Insta360 X4 eller X5, eller motsvarande) på en 2 till 3 m stång. Alternativet är en iPhone, men då krävs två till tre varv per gata (båda sidor, och uppåt) | | cirka 5 000 till 7 000 kr att köpa, eller hyra [gissning, priserna inte kontrollerade] |
| Fångst | Alla gator och gränder i gångtakt, cirka 1 m/s. Gatunätet är cirka 20 km centrumlinje inklusive torg och kajer (`city.json`), cirka 12 till 15 km att gå med vändningar [räknat ur `city.json`, extrapolation om gångvägen]. Gör det i gryningen en mulen dag, när gatorna är tomma och skuggorna mjuka | 3 morgnar à 2 till 2,5 timmar | 0 kr |
| Bilduttag | En bild var 0,7 m ur videon, cirka 20 000 panoramabilder | 1 timme maskintid | 0 kr |
| SfM | OpenSfM, samma format som Mapillarys rekonstruktioner, lokalt på M3 Max. Eller laddas upp till Mapillary, som räknar gratis men gör bilderna CC BY-SA | 1 till 2 dygn maskintid [gissning] | 0 kr |
| Inpassning och bakning | `align_all.py`, och `bake.py` generaliserad till hela ön | agenttid en halv dag, maskintid 1 timme [extrapolation från 25 s per vy] | |
| Människor | Ansikten och personer suddas eller medianfiltreras bort (GDPR). Medianen över nio vyer tar redan bort de flesta | ingår | |

**Vad det ger jämfört med i dag** [extrapolation]:
- **Bottenvåningar med foto:** från 39 % till nästan allt som går att gå till. Gränderna får tre till fem vyer per cell i stället för noll.
- **Övre våningar:** från 17 % till ungefär hälften. I en gränd på 3 m ser kameran våningarna ovanför 6 m i över 70° vinkel. Där räcker inte heller egen fångst, och de bygger fortfarande på mätta egenskaper, som nu med en färg mätt under samma ljus överallt.
- **Ett enda datum och ett enda ljus** i stället för tolv års skyltbyten.
- **Licensen:** egna bilder är Kims (byggnader får avbildas fritt enligt 24 § upphovsrättslagen, se `docs/gamla-stan-data.md`). Texturerna behöver då inte delas under CC BY-SA. Det krävs att bilderna inte laddas upp till Mapillary.
- **Domaren:** samma vy från RE4-kameran på tio platser, renderad med Mapillary-textur och med egen textur, bredvid ett foto taget på platsen. Kim väljer blint.

**Mindre steg först:** en morgon på Västerlånggatan och Mårten Trotzigs gränd, cirka 600 m. Kör kedjan och jämför med provsträckans Mapillary-fasader. Det tar en morgon och en kväll och avgör om resten är värt tre morgnar.

## Till ihopkopplingen (integration)

- **Spelkoden behöver inte ändras för utseendet.** Allt i den här rapporten byggs i Blender (`blender/city_build.py` och piloten) ur `houses.json`. Det kommer ut som GLB-noder med samma extras och samma manifestformat, så `city.js` läser det som förut. Gatuskyltarna följer `docs/stan-skyltar.md`, och vad de kräver av spelkoden står där.
- **Krediterna:** `web/krediter.html` läser i dag bara provsträckans manifest. Om stadens manifest (`assets/city/manifest.json`, som har `credits` i samma format) ska visas behövs den här ändringen:

```js
// web/krediter.html, ersätt raden med Promise.all och loopen under "Karta, fasader och texturer"
const [level, city, sfx, music] = await Promise.all([get('/assets/level/manifest.json'), get('/assets/city/manifest.json'), get('/assets/audio/sfx/manifest.json'), get('/assets/audio/music/manifest.json')]);
let html = '';

html += '<h2>Karta, fasader och texturer</h2><ul>';
const mapCredits = new Map();
for (const c of [...((city && city.credits) || []), ...((level && level.credits) || [])]) if (!mapCredits.has(c.title)) mapCredits.set(c.title, c);
for (const c of mapCredits.values()) {
  html += `<li><span class="w">${link(c.url, c.title)}</span><br>${esc(c.author)} · ${lic(c.license)}${c.note ? `<br><span class="m">${esc(c.note)}</span>` : ''}</li>`;
}
```

- **Poster i stadens manifest** (`credits`), som byggagenten lägger in när verken används:
  - Fototextur utöver provsträckan: `{"title": "Fasadfoton (hela ön)", "author": "<fotograferna ur houses.json photo_credit för husen som fått foto>", "url": "https://www.mapillary.com", "license": "CC BY-SA 4.0", "note": "Texturerna är härledda ur Mapillary-bilderna och delas under samma licens"}`. Alla 23 fotografer i mätningen är: haxpett, bruno360, andreas_p, graharg, traveller, jopparn, cyklistbloggen, valteris, agatefilm, quickness805, ainali, peterneubauer, stens51, bernardvoyageur, jenmalone666, salgo601, giskoe, jesolem, tomasmalmsten, maras68, sandrauddback, gyllen och batyrmastyr.
  - Gatunamn, adresser och kvarter: OSM-raden finns redan, och dess titel kan utökas med "gatunamn, adresser och kvarter".
  - Commons-bilderna är förlagor och skeppas inte. Görs en textur ur någon av dem (till exempel S:t Göran) krediteras filen med upphovsperson och licens ur `src_assets/utseende/commons/downloaded.json`.

## Rättningen efter domarna (2026-10-29 natt, rättaren)

Fotodomaren jämförde 20 bildpar (Mapillary-foto mot spelet från samma pose) och fann fel kulör i 12 av 20 par, kajer utan asfalt och valmade tak byggda som gavlar. Det här är vad som ändrades i utseendet. Skyltarnas del står i `docs/stan-skyltar-bygge.md` och monteringen i `docs/integration-utseende.md`.

### Fasadfärgen mäts i alla inpassade bilder, inte i en

**Ny:** `tools/phototex/city_colours.py` (13 s med 6 processer). Varje hus mäts i alla 1 445 Mapillary-bilder som `city_align.py` gav en pose, med samma strålgång som domarens `colours.py`:
- punkter på husets fria fasadkanter var 0,5 m, från 4,6 m till 0,8 m under takfoten (över butiksfönstren, under taket), 3 till 25 m från kameran och högst 72° från väggens normal, utan någon fotavtryckskant emellan
- per bild den ljusare 60 % av husets punkter (fönstren är den mörka resten), medianen i Lab
- per bild en relativ vitbalans: gatan runt kameran (2,5 till 9 m) flyttas till medianen av alla bilders gata
- per hus medianen över sekvenserna (en röst per sekvens: en sekvens är ett ljus och en kamera)

Ut: `src_assets/utseende/measured_colours.json` med värdet per sekvens, så att en domare kan lämna sitt fotos sekvens utanför. **Mätt:** 1 029 bilder gav minst ett hus, 178 hus fick en färg, 110 av dem ur minst två sekvenser.

**Regeln i `blender/city_facades.py`** (källan står i `house_colours.json`):
1. OSM:s namn `brown`, `grey` eller `stone` på slott, kaserner och offentliga stenhus utan `building:material=brick` blir sten (`#A49C92`). Det gäller Yttre borggårdens två hus, som domaren såg som grå sten (C* 3) och spelet gav brun puts.
2. Den mätta färgen när den bär: minst två sekvenser med spridning under 10 i a*b*, eller tre bilder i en sekvens vid L* 50 och uppåt. Den slår ett OSM-namn (`red`, `yellow`) från tre bilder och ett OSM-hex bara från tre sekvenser.
3. OSM-hex, sedan den gamla enbildsfärgen, sedan regeln.

Den mätta färgen lyfts i ljushet som förut (L* mot vitt med 0,57) men får behålla sin kroma. Enbildsfärgerna lyfts nu alla, också de mörka (domarens fynd 2: Köpmantorget 10 mätte L* 45 i en skuggad bild och blev mörkt rödbrunt där fotot visar klart orange). Köpmantorget 10 är nu `#E59479` (L* 69, C* 39, kulör 44°), fotot mäter L* 67, C* 42, kulör 46°.

**Utfall (mätt):** 124 hus mätta, 52 OSM-hex, 52 enbildsfoto, 2 sten och 226 regel (förut 77 OSM, 148 foto, 231 regel).

**Holdout (mätt, domarens 51 husobservationer, `blender/cache/rattaren/holdout.py`, domarens fil `judge_foto/colours.json` bredvid):** för varje observation mättes huset utan den sekvens domarens foto kommer ur. Det gick för 25 av 51. Spelets a*b* är i domarens bilder 0,51 gånger datans (regression över alla 51). Med det som modell för renderingen:

| Kromafaktor på den mätta färgen | Median ΔE_ab mot fotot | Över 10 | Bättre än den gamla färgen |
|---|---|---|---|
| 1,0 (vald) | 4,7 | 3 av 25 | 19 av 25 |
| 1,5 | 5,5 | 2 | 17 |
| 1,97 (renderingens invers) | 5,1 | 6 | 15 |
| Gamla färgerna, samma modell | 6,7 | 2 | |
| Gamla färgerna, renderat (domarens mätning) | 6,4 | 5 | |

Faktorn 1,0 valdes för att den är det enklaste valet och också gav lägst median. Med 25 observationer är skillnaden mellan 1,0 och 1,97 inom bruset (gissning: en eller två observationer flyttar medianen 0,5). Den externa domaren är omrenderingen nedan.

### Asfalt på körbanorna

**Ny:** `tools/slice/build_asphalt.py` läser OSM:s vägar och cykelbanor med `surface=asphalt` (inte gågator, broar eller tunnlar), buffrar dem efter `width`, `lanes` eller typ och skär dem mot ön. **Mätt:** 163 vägar, 26 705 m² asfalt runt ön: Skeppsbron, Slottskajen, Slottsbacken, Myntgatan, Riddarhustorget, Munkbroleden och Kornhamnstorg. Bredderna utan tagg är gissningar (tertiary 6,5 m, cykelbana 2,2 m). `level_slice.build_ground` fick en tredje zon och materialet `ground_asphalt` (Poly Haven Asphalt 02, Rob Tuytel, CC0, 3 m-ruta). `city_build.py` kopierar texturen till `tex/`. Provsträckan bygger som förut.

Vattnet fanns redan (`city.js` `_buildWater`, 1,35 m under gatan). Det domaren såg som "gatsten till horisonten" på Skeppsbron var kajens bredd längs gatan, inte avsaknad av vatten (sett i `pair_2.jpg`: kameran tittar söderut längs kajen).

### Valmade tak

`blender/city_roofs.py` `install_hips(P)`, inkopplad i `city_facades.install`. Hus med OSM `roof:shape=hipped` (21 st) får z = takfot + profil(min(avstånd in från långsidan, avstånd in från gaveln)): gavlarna lutar med samma profil som sidorna. Taket byggs som plana bitar (sidorna delade vid profilens brytlinjer, ändarna som två 90°-kilar från nockens ändar), väggarnas överkant och skorstenarna följer, och takkuporna hålls borta från valmen. **Sett:** Ryningska palatset och Stora Nygatan 2B i en provbild ur Blender (`blender/cache/rattaren/hip_t-4_-1.png`).

### Inte rättat

- **Logårdens stödmur och balustrad, Yttre borggårdens mur med valvport:** inte byggda. De kräver väggar i `city.json` för kollisionen, och varje ny vägg flyttar rummens väggindex igen (monteringens fynd 1). Det bör göras tillsammans med nästa ombygge av `city.json`.
- **Mindre gatsten och rännsten i gränderna:** inte gjort. `cobblestone_floor_08` i 2 m-rutor är större än smågatstenen (domaren, par 9).
- **Skyltfönster och portaler som moduler per butikstyp:** inte gjort. Den korta vägen, mörkt glas i dagsljus, är spelkod (`level.js` `glassMaterial`) och står som exakt kod i `docs/integration-utseende.md`, rättningen R3.

## Öppet och overifierat

- Täckningen räknas med Mapillarys oinpassade pose. Andelen som faktiskt går att baka är inte mätt.
- Fasadfärgen är prövad mot 30 OSM-färger och två hus med ögonprov. Den slår inte en konstant färg i ΔE. Efter rättningen mäts den i alla inpassade bilder (se Rättningen), prövad i en holdout på 25 husobservationer, inte i en omrendering av hela ön.
- Murankare och sockelns höjd är gissningar eller enstaka observationer. Hur vanliga de mörkgröna gatuskyltarna är vet jag inte.
- Fönsterrader ur fotona fungerade inte. Våningarna kommer från OSM och grannar.
- Riddarhuset, Slottet och Börshuset har OSM-färger som namn eller grova hexkoder. De är inte jämförda med fotona.
- Ingen människa har jämfört de rätade fasaderna med verkligheten utom mig, på ett trettiotal bilder.

## Källor

- Mapillary, bilder och objektdetektioner, CC BY-SA 4.0: graph API och vektortiles `mly1_public`, `mly_map_feature_point`, `mly_map_feature_traffic_sign`, hämtade 2026-10-29. Primär data.
- OpenStreetMap, ODbL: `src_assets/gamla-stan/osm_gamla_stan_raw.osm` (hämtad 2026-10-28), via `blender/cache/city_plan.json`. Primär data, men kartläggarnas färger och höjder är bedömningar.
- Wikimedia Commons, licens per fil i `src_assets/utseende/commons/downloaded.json`, hämtade 2026-10-29. Primära foton, en eller två per landmärke.
- Kameramåtten ur `docs/re4-kamera.md` (skattade där).
