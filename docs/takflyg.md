# Takflyg: anfall i luften, landa på Gamla stans tak, uppdrag där uppe

**Ett prov bakom växeln `?takflyg=1`. Utan växeln är spelet som förut.** Inget är beslutat förrän Kim har sett det.

**Kim 2026-12-27**, på frågan vad som får ett barn som har flugit tre gånger och redan har stjärnan att flyga en fjärde: "att hon blir anfallen av dinosar i luften och kan landa på hustak i gamla stan och där uppe är det fler uppdrag."

Tre saker står i meningen: anfall i luften, flygningen når Gamla stan och hon kan landa på taken där, och uppdrag på taken. Allt annat i det här dokumentet är agentens val och står som rattar överst i filerna.

Påståenden är märkta **mätt** (en siffra ur en körning), **sett** (agenten har tittat på bilden) eller **antaget**.

## Steg 0: mätt innan något byggdes

Mätt med `web/scripts/takflyg_matt.mjs` (samma sätt som `web/scripts/flygtur_fart.mjs`: `SLOT_EXCLUSIVE=1`, nätström, 1280 x 720, processorn bromsad 4 gånger som ersättning för en iPad) på `main` (`9872385`), på en Mac. Siffrorna ligger i `blender/cache/takflyg/matt_steg0.json`. En bromsad Mac är ett ersättningsmått: ingen riktig iPad är mätt.

### Bildtiden från luften över Gamla stan

Kameran flögs i 13 m/s (flygningens marschfart) över ön och tittade framåt och lite neråt som flygningens kamera. Processortid per bildruta, median och 95:e percentilen, och ritanrop:

| Var | Bromsad 4 gånger | Obromsad | Ritanrop, median och högst |
|---|---|---|---|
| Från öster mot väster, 55 m över havet | 33,1 ms (p95 54,1) | 14,4 ms | 1173, 2310 |
| Från söder mot norr, 40 m | 22,3 ms (p95 77,6) | 8,2 ms | 218, 3856 |
| Från norr mot söder, 75 m | 26,0 ms (p95 83,6) | 8,6 ms | 363, 4108 |
| Stilla över Stortorget, 45 m | 53,9 ms | 12,9 ms | 2104 |
| Stilla öster om ön på 75 m med hela ön i bild | 91,1 ms | 22,7 ms | 4360 |
| Jämförelse: Flygturen över Skeppsholmen (`docs/kastellholmen.md` D) | 22,9 ms | | 493 |
| Jämförelse: på marken, Stortorget | 16,5 ms | | 358 |
| Jämförelse: på marken, Skeppsbron | 11 ms | | |

**Mätt:** med hela ön i bild är bildtiden fyra gånger Flygturens (91 mot 23 ms bromsat) och antalet ritanrop nio gånger så stort (4360 mot 493). På en Mac utan broms går det i 60 bilder i sekunden nästan hela tiden. **Antaget:** på en iPad blir flygningen över Gamla stan ryckig, kring 10 till 20 bilder i sekunden när mycket av ön syns. Orsaken är att ön är byggd för att ses från gatan: varje del ritas med alla sina fasader, skyltar och fönster, och den bakade synligheten (`pvs.js`) gäller bara från gatan.

**Vägen runt (inte byggd):** en egen detaljnivå för luften. Varje del av ön slås ihop till ett eller två nät utan skyltar och gatuliv och ritas så när kameran är över taken, och bara delarna närmast laddas fullt. Det är ett bygge i `tools/` och `web/src/city.js`, av samma slag som kulissen (`docs/kulissen.md`). Ingen dimma: den är förbjuden överallt.

### Bytet av område i luften

Spelet har ett område i taget; Skeppsholmen rivs när Gamla stan byggs (`web/src/game/area.js`). Mätt från att bytet börjar till att ön står:

| Byte | Bromsad 4 gånger | Obromsad |
|---|---|---|
| Skeppsholmen till Gamla stan | 7039 ms, längsta bildruta 892 ms | 2181 ms, längsta bildruta 345 ms |
| Gamla stan till Skeppsholmen | 4400 ms | 1505 ms |

**Sett** (`blender/cache/takflyg/steg0_byte_gamla.png`, `steg0_byte_skepps.png` och bildserierna `byte_*.png`): under bytet står bilden inte svart, men ön man lämnar byter utseende från riktiga hus till kulissens grova block, och ön man kommer till ritas först som block och får sina fasader efter några sekunder. Bilden hackar till en gång, knappt en sekund bromsat.

**Följden för provet:** bytet görs över Strömmen, där det närmaste man ser är vatten, och flygningen fortsätter under tiden. På en långsam maskin vänder flygödlan tillbaka över vattnet tills ön står (`TAKFLYG.HOLD_W`, `HOLD_E`).

### Gamla stan sedd på håll

**Sett:** från Skeppsholmen ritades Gamla stan inte alls när spelet börjat på Skeppsholmen (med en genväg): kulissen och öns siluett byggs bara när man kommit med färjan. Med växeln byggs siluetten alltid (`web/src/game/area.js` `farSilhouette`). Siluetten är grova block utan tak och fönster: på 400 m håll läses den som en stad, närmare än 200 m ser den fel ut tills delarna har laddats.

### Taken

Bakade med `web/scripts/tak_baka.mjs` (`ALLT=1`) ur dagens stad, hela ön, och räknade med `web/scripts/tak_karta.mjs` (kartan `blender/cache/takflyg/tak_karta.png`):

| | Mätt |
|---|---|
| Takyta på ön | 137 135 m2 (13,7 ha), 2 194 247 rutor om 0,25 m |
| Lutning 0 till 12 grader | 24,9 % |
| 12 till 25 grader | 7,2 % |
| 25 till 40 grader | 18,6 % |
| 40 till 56 grader | 45,2 % |
| Över 56 grader (hon glider) | 4,0 % |
| Hon kan gå där (under 56 grader) | 95,9 % (egen summa av raderna ovan) |
| Flygödlan kan sätta fötterna där (under 38 grader) | 52,2 % |
| Plats att landa: under 38 grader, ett och samma tak 1,1 m runt fötterna och en fast plats för henne 1,7 till 2,6 m bredvid | 41 809 m2 (30,5 %), 2211 platser, 198 på minst 20 m2 |
| Filer | 94 delar, 12,3 MB råa, 1,43 MB med gzip, 1,02 MB med brotli; laddas del för del |
| Bakningen | 133 s |

De största platserna att landa på (**mätt**): vid Riddarhustorget och Mynttorget (2354 m2, 23,5 m över havet), vid Munkbroleden (1597 m2, 11,7 m), Börshuset vid Stortorget (1329 m2, 33,1 m), Slottets flyglar (1090 och 1082 m2, omkring 50 m) och ett lågt tak på Skeppsbrokajen (893 m2, 5,6 m). **Sett** i kartan: många tak i modellen är platta upptill, och Skeppsbrons husrad har stora ytor att landa på.

Höjdkartan som ger flygningens golv och gräns över Gamla stan (`web/scripts/flyghojd_bake.mjs` med `REGION=gamla_stan`): 369 x 422 rutor om 2 m, 156 kB, högsta punkt 97,2 m (kyrktornen står över flygningens tak på 75 m).

### Vad siffrorna betyder för provet

Ingen siffra gör provet meningslöst på en Mac. Bildtiden på iPad är det som avgör om det här kan bli mer än ett prov, och den kräver detaljnivån för luften ovan.
