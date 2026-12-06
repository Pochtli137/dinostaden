# Provsträckan: kartan (2026-10-28)

Planbilden är `blender/cache/slice_plan.png`. Nivåfilen är `web/public/assets/level/vasterlanggatan.json` (12 kB) och navigeringen `web/public/assets/level/nav.png` (229 × 332 rutor). Allt byggs av `python3 -I tools/slice/build_level.py` på ungefär en sekund och ur OSM-utdraget i `src_assets/gamla-stan/`, utan Blender. Kontrollerna skrivs till `tools/slice/checks.json`.

## Viktigast: väggarna 20, 22 och 26 är inga okända gränder

Uppdraget sa att fotoväggarna 20, 22 och 26 är öppna gränder som OSM har stängt. Det stämmer inte. Luckorna är Kåkbrinken öster om Västerlånggatan (20 och 23), Kåkbrinken väster om Västerlånggatan (22) och Bedoirsgränd (26). OSM har redan alla tre gränderna, men på ett annat ställe än fotona. Det är fotona som ligger fel: de hamnar ungefär 6 m för långt mot nordnordväst längs gatan.

- **Gatuskyltarna** (sett på foto, `tools/phototex`-bilderna omprojicerade): hörnhuset vid luckan i vägg 20 har skylten "Kåkbrinken" och "Västerlånggatan 43–57", och huset norr om luckan har "Västerlånggatan 19–41". Vid vägg 22 sitter skylten "Kåkbrinken" på Brunos Bildverkstads hus. Vid vägg 26 står 7-Eleven på Bedoirsgrändens södra hörn, precis som i OSM.
- **Mätt med `python3 -I tools/slice/check_photo_shift.py`:** båda rekonstruktionerna flyttas längs gatans mittlinje och poängsätts med andelen väggpunkter (0,8 till 3,5 m upp) som ligger inom 0,3 m från en OSM-vägg.
  - bruno360 2026 (21 panoramor) går från 63,8 % som inpassad till 68,7 % flyttad +6,00 m mot sydsydost.
  - graharg 2023 (49 panoramor) går från 59,3 % till 65,3 % vid +5,75 m.
  - Två oberoende rekonstruktioner har alltså samma topp med 0,25 m mellan sig.
- **Efter flytten på +6 m** hamnar luckornas mitt nära OSM:s gränder (mätt, avstånd till grändens mittlinje):

  | Vägg | Gränd | Avstånd |
  |---|---|---|
  | 20 | Kåkbrinken öster | 1,06 m |
  | 23 | Kåkbrinken öster | 0,05 m |
  | 22 | Kåkbrinken väster | 0,23 m |
  | 26 | Bedoirsgränd | 0,32 m |
  | 29 | Skräddargränd | 0,07 m |

  Bild: `blender/cache/slice_photo_shift.png`, med kurvorna och planen före och efter flytten.
- **Ytterligare en kontroll** (sett): vid den inpassade platsen för Västerlånggatan 29 visar fotot växelkontoret Money Change. OSM har det cirka 7 m längre mot sydsydost.
- **Varför ingen av de tidigare kontrollerna såg det:** gatan är nästan rak, så om fotona glider längs gatan passar väggarna lika bra. Bara gränderna och husknutarna avgör läget. En rak förskjutning i stället för en längs mittlinjen ger toppen vid 0, eftersom gatan svänger 5 till 12°. Den kontrollen gjorde jag först, och den var missvisande.

**Följden för kollisionen:** jag har inte öppnat 20, 22 eller 26. Hade de öppnats skulle spelet få två Kåkbrinken öster, två Kåkbrinken väster och två Bedoirsgränd. Nivådelen ska bygga de väggarna stängda, som OSM har dem.

**Följden för provfasaden (gissat utifrån mätningen, inte provat):** varje fototextur visar fasaden ungefär 6 m längre mot sydsydost än väggen den sitter på. Därför ligger gränderna målade på 20, 22 och 26. Det rättas i `tools/phototex/align.py`, som jag inte äger. Sök längs mittlinjen före ICP eller lås rekonstruktionen mot gränderna, baka om och kör `check_photo_shift.py` igen. Toppen ska då ligga nära 0.

## Runstenen

- **Tabellkoordinaten i TODO.md är fel.** 59.325099, 18.070211 (x −32,96, z −9,91) är presentbutiken "Runstenen" (OSM-nod 4942564399, shop=gift) vid Trångsund, 0,0 m från noden. Den ligger 43,3 m från runstenen och 42,4 m från korsningen Prästgatan/Kåkbrinken (räknat).
- **Runstenen U 53** är OSM-nod 1949938879 (59.3247259, 18.0699988, x −45,05, z 31,65). Den ligger 3,0 m från korsningsnoden 574256, och det är den jag använder.
- **Stjärnans plats:** OSM-noden står 1,5 m ute i Prästgatan. Enligt sv.wikipedia är stenen inmurad i husknuten i korsningen, med den ristade ytan mot Prästgatan. Wikimedia Commons sorterar den under kvarteret Atlas, och Atlas-noden i OSM ligger sydost om korsningen. Stjärnan ligger därför vid Prästgatefasaden på huset sydost om korsningen (OSM 1097711779), 0,55 m ut från väggen. Det är en slutsats ur de två källorna, och stenen syns inte i något foto jag har.

## Spelytan

- **Yta:** 682 m² gångyta (räknat), som en enda ring med 67 hörn. Hjälten kommer åt 572 m² (räknat ur rutnätet).
- **Västerlånggatan** går från strax norr om Sven Vintappares gränd (z −10,8) till strax söder om Skräddargränd (z 71,1). Det täcker alla 31 fotoväggar.
- **Kåkbrinken** går hela vägen från Västerlånggatan upp till Prästgatan.
- **Prästgatan** går 18 m norrut och 20 m söderut från runstenens läge längs gatan. Norrut slutar den före Solgränd, som mynnar vid 20 m.
- **Osynliga väggar:** 10 stycken. `boundary` och `boundary_names` har samma ordning. Varje vägg är ett tvärsnitt från fasad till fasad, och gränderna stängs 1,2 m in från mynningen.

| Osynlig vägg | Längd (räknat) |
|---|---|
| Västerlånggatan norr | 5,6 m |
| Västerlånggatan söder | 4,9 m |
| Prästgatan norr | 2,8 m |
| Prästgatan söder | 3,7 m |
| Sven Vintappares gränd | 3,7 m |
| Didrik Ficks gränd | 2,4 m |
| Kåkbrinken väster om Västerlånggatan | 3,7 m |
| Bedoirsgränd | 4,5 m |
| Skräddargränd | 3,6 m |
| Kåkbrinken mot Stortorget | 2,5 m |

- **Gränderna är raka.** Kameran ser därför in förbi alla stängningar. Ingen av gränderna har ett ställe där slutet döljs, så alla stängs vid mynningen.
- **Yxsmedsgränd** mynnar genom en husgenomgång mellan fotoväggarna 12 och 13 (OSM-väg 166367604, tunnel). Huset täcker den i OSM, så kollisionen är stängd vid fasaden. Nivådelen kan bygga valvet öppet, men det går inte att gå in.
- **Husväggar:** 69 kanter ur fotavtrycken längs spelytan, med oputsade OSM-kanter. Fotavtryck som ligger närmare varandra än 0,5 m slås ihop för gångytan och navigeringen.
- **Hus:** 84 OSM-id (`building`, inte `building:part`) inom 45 m från gångytan. Nivådelen hittar delarna inuti dem som piloten gör.

## Gatubredder

Mätt i två varv var 0,5 m:
1. Vinkelrätt mot OSM:s gatulinje går två strålar ut till fotavtrycken. Mittpunkterna mellan träffarna jämnas ut över ±2 m till en egen mittlinje.
2. Strålarna skickas igen, nu vinkelrätt mot den nya mittlinjen.

En station där ena sidan går ut i en tvärgata räknas som mynning och lämnas utanför median och minimum. Det gäller stationer utan träff inom 10 m, eller där sidan är 1,5 m längre än sin lokala median över ±5 m. Gränderna är mätta från mynningen och 15 m in, alltså även bortom den osynliga väggen, eftersom det är så långt ljudet och blicken når.

| Gata | Median | Minst | p10 till p90 | Mätt sträcka | Mynningsstationer |
|---|---|---|---|---|---|
| Västerlånggatan | 5,27 m | 4,94 m | 4,99 till 5,68 m | 93 m | 36 av 187 |
| Kåkbrinken (Västerlånggatan till Prästgatan) | 3,12 m | 3,10 m | 3,11 till 3,16 m | 16,5 m | 10 av 34 |
| Prästgatan | 3,62 m | 2,43 m | 2,52 till 3,69 m | 38,6 m | 7 av 78 |
| Sven Vintappares gränd | 3,68 m | 3,64 m | | 14,5 m | |
| Didrik Ficks gränd | 2,93 m | 2,33 m | | 14,5 m | |
| Kåkbrinken väster om Västerlånggatan | 3,99 m | 3,68 m | | 14,5 m | |
| Bedoirsgränd | 4,35 m | 4,16 m | | 15 m | |
| Skräddargränd | 4,12 m | 3,55 m | | 15 m | |
| Kåkbrinken mot Stortorget | 2,38 m | 2,36 m | | 15 m | |

- **Prästgatan** är två gator i en: cirka 2,5 m norr om Kåkbrinken och 3,6 till 3,7 m söder om den. Använd bredden per hörn.
- **Bredden per hörn** står i `streets[].widths`, en per hörn i `polyline` med 1 m mellan hörnen. Värdet är `null` vid mynningar.
- **Domare för bredderna:** bredderna är OSM:s, inte verklighetens. Fotona ger samma bredd på Västerlånggatan, med en kvot på 1,007 för 2026 och 1,022 för 2023 (mätt per 5 m, `check_photo_shift`-datan). Gränderna och Prästgatan har ingen sådan kontroll.

## Navigeringen

- **Rutorna:** 0,25 m stora. Rad i spänner z0 + i·0,25 till z0 + (i+1)·0,25, och kolumn j spänner x0 + j·0,25 på samma sätt, med `origin` = [x0, z0] = [−89,75, −11,25]. R-kanalen är bitmasken, och G och B är 0. PNG:n saknar alfa och gamma, och den läses tillbaka i skriptet och ger samma bitar.
- **Radier:** en bit sätts där rutans mittpunkt ligger minst radien från gångytans kant. Avståndet är exakt mot polygonen, med de osynliga väggarna medräknade. Radierna står i `nav.radius`: hjälte 0,35, raptor 0,5, triceratops 1,1 och T. rex 1,6 m.
- **T. rex** får bara vara på Västerlånggatan. Den är avskuren vid varje grändmynning och vid Kåkbrinkens mynning, och bara där en skiva på 3,5 m får plats runt den. Kåkbrinken (3,1 m) och Prästgatan är därmed stängda för den.
- **Antal rutor:** hjälte 9 158, raptor 8 408, triceratops 5 478 och T. rex 3 085.

## Startpunkter och gömställen

**Hjälten** står i pilotposen (−80,53, 3,03) med kursen 154,3°. Rutan har alla fyra bitarna (15), och avståndet till väggen är 2,71 m.

| Dinosaurie | Plats | Avstånd till hjälten | Yta den når | Avstånd till hjältens start från dess område |
|---|---|---|---|---|
| raptor | (−42,63, 36,38), Prästgatan söder om runstenen | 50,5 m | 525 m² | 0,13 m |
| raptor | (−46,38, 61,63), Västerlånggatan, södra änden | 67,8 m | 525 m² | 0,13 m |
| raptor | (−53,13, 19,38), Prästgatan, norra delen | 31,9 m | 525 m² | 0,13 m |
| T. rex | (−57,38, 46,13), Västerlånggatan mellan Kåkbrinken och Bedoirsgränd | 48,9 m | 193 m² | 0,13 m |
| triceratops | (−53,38, 33,63), Kåkbrinken under Prästgatan | 40,9 m | 338 m² | 0,13 m |

Alla siffror är mätta ur filerna. 0,13 m betyder att hjältens startruta ligger i samma sammanhängande område, 4-grannar.

Gömställena ligger 0,55 m från väggen och nås alla från hjältens start (flood fill i navrutnätet). Positionen har höjden 0, eftersom gatans lutning inte finns i kartan.

| id | Namn (OSM) | Plats | Varifrån |
|---|---|---|---|
| `runstenen` | Runstenen U 53 (Upplands runinskrifter 53) | (−44,24, 31,18) | se ovan |
| `jakob-sauers-hus` | Jakob Sauers hus, Västerlånggatan 29 | (−83,31, −7,58) | entrénoden 1779515399. Namnet kommer ur dess Commons-tagg. Porten har jag inte sett på foto. |
| `brunos-bildverkstad` | Brunos Bildverkstad, Västerlånggatan 36 | (−65,05, 36,47) | entrénoden 8503752099. Butiken, porten med "36" och järngrinden syns på 2026-fotona. |
| `7-eleven-bedoirsgrand` | 7-Eleven, hörnet Västerlånggatan och Bedoirsgränd | (−56,27, 52,26) | husknuten på OSM 41075898 och butiksnoden 1779515460. Syns på 2026-fotona. |

## Kontroller (ur de skrivna filerna, i Three.js-ramen)

| Kontroll | Resultat |
|---|---|
| Hjältens start gångbar | ja, bitarna 15 |
| Gömställen nåbara från starten | 4 av 4 |
| Dinosauriernas starter på sin bit och i hjältens område | 5 av 5 |
| Husväggar in i gångytan | 0,000 m |
| Osynliga väggar in i gångytan | 0,000 m |
| Fotoväggar som ligger på en husvägg i nivåfilen efter (x, −y) | 31 av 31, största avvikelse 0,6 mm |

Gångytans polygon är giltig.

## Fält utöver kontraktet

Alla läsare kan strunta i dem.

| Fält | Innehåll |
|---|---|
| `boundary_names` | namnet på varje osynlig vägg |
| `nav.radius` | radien per gångare |
| `streets[].widths` | bredden per hörn |
| `streets[].kind` | `gata` eller `gränd` |
| `streets[].section` | anger vilken del av Kåkbrinken det gäller |
| `star_spots[].osm_node` | OSM-noden |
| `source` | ODbL-attribution |

## Kör om

```
python3 -I tools/slice/build_level.py        # nivåfilen, nav.png, slice_plan.png, tools/slice/checks.json
python3 -I tools/slice/check_photo_shift.py  # fotonas läge längs gatan, blender/cache/slice_photo_shift.png
```

## Öppet

- Fototexturerna behöver passas in igen, cirka 6 m längs gatan (se första avsnittet). Tills dess visar foto-läget (tangent F) gränder på husväggar.
- Gatornas lutning finns inte i kartan. Kåkbrinken heter "brink" och stiger, men hur mycket vet jag inte. Gömställena och starterna har höjden 0.
- Bredderna i gränderna och på Prästgatan är bara OSM:s. Där finns inga foton att jämföra mot.
