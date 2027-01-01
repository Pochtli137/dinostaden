# Innerstaden, spår motor: bitar på disk och ett fönster i minnet

Steg 2 i `docs/innerstaden.md`. Grenen `innerstad-motor`. Det här dokumentet är spårets: vad som laddas helt i dag, formaten på disk, hur fönstret hålls, vad varje läsare gör när det flyttar, och läget. Märkning: **mätt** (egen körning), **läst** (ur koden), **räknat**, **inte provat**.

## 1. Vad som laddas helt för ett område i dag (läst ur `f6af0f5`, storlekar räknade för Gamla stan)

| Struktur | Var | Storlek i minnet | Läsare |
|---|---|---|---|
| Navets mask `nav.full` (2 824 x 3 251 celler à 0,25 m) | `city.js` `loadFullMask`, `CityNav` | 9,2 MB | `CityNav.recentre` (kopierar navfönstret), `obstacles.js` (skriver, håller index i `orig`, `kept`, `cells`), `doors.js` `writeBit`, `breakin.js` `setBit`/`clearBit`, `people.js` `_okFull`, `missions.js` `clearSpot`, `farm.js` `FarmGrid`, `guide.js` `_grid`, `game/camera/common.js` `standGap`, `sido/index.js` `snap`, `sido/kastell.js` `walkable`, `hide.js` (flyttar navfönstret över varje hus) |
| Navets etiketter `nav.flab[bit]` (sammanhängande ytor per gångbit, Uint16, fyra bitar) | `CityNav.labelIsland` | 73 MB | `CityNav._windowLabels`, `setLabel`, `recountIsland`; `doors.js` `freshLabel`, `writeIslandLabel` |
| Navfönstret `nav.mask`, `nav.comp` (1 280 x 1 280 celler, 320 m) | `CityNav.recentre` | 1,6 MB + 6,6 MB per efterfrågad bit | allt som går: regissören, dinosaurierna, folket, följet, botarna. **Flyttar redan** (`nav.gen`), läsarna tål det |
| Väggarna `data.walls` (7 809), `boundary` (153) och deras rutnät à 4 m | `CityNav._buildBuckets` | cirka 1 MB | `los`, `ray`, `collide`, `wallsNear`; index används som identitet (`cutSkip`, `lowSkip`, `wall_groups.street`, `photo_walls`) |
| Terrängen: `base`, `top` (Float32), halvflyttalstextur, `amb` (728 x 835 à 1 m) | `terrain.js` `loadTerrain` | 7,9 MB + 2,4 MB på GPU | `groundAt`, `liftAt`, `houseFix`, `liftBounds`, alla program (`uTerr`) |
| Trottoarkantens avståndsfält (1 456 x 1 670 à 0,5 m) | `terrain.js` `loadCurb` | 2,4 MB + 2,4 MB på GPU | `curbAt`, alla program (`uCurb`) |
| Husens nivåer (443 hus) | `terrain_houses.json`, `houselevels.js` | liten | `houseFix` när en del laddas |
| `city.json` (1,2 MB): väggar, rum (101), zoner (30), gator (183, 20 231 punkter), stjärnplatser, delarnas lista | `CityLevel.load` | några MB | se tabellen i avsnitt 3 |
| `things.json` (1 008 lådor), `dressing.json`, `sidewalks.json` (2,9 MB), `signs/` (4,2 MB) | `obstacles.js`, `dressing.js`, `signs.js` | några MB | lådorna stansas i navet vid laddning; resten byggs per visad del |
| Den bakade synligheten `pvs/index.json` (178 x 204 celler à 4 m) + en fil per del | `pvs.js` | liten | `render.js`, `city.js` `_aheadCells` |
| Pappersspårets fält (hela ön à 0,5 m) | `guide.js` | 2,3 MB + 18 MB under sökning | `beacons.js` |
| Folkets fält (högst 16 à 3,3 MB), dinosauriernas fält | `people.js`, `game/animals.js` | cirka 60 MB | bundna till navfönstret, inte till ön: oförändrade |

Rutan 10,8 x 8,1 km är 1,4 miljarder navceller. Rakt skalat: masken 1,4 GB, etiketterna 11 GB.

## 2. Designen

Samordnarens förslag står: **bitar på disk, ett fönster i minnet med samma fält som i dag**. Två saker ur koden ändrar hur det byggs.

**Det som går läser redan ett fönster.** Regissören, dinosaurierna, folket, följet och botarna läser `nav.mask` (320 m), inte ön, och tål att det flyttar (`nav.gen`). Det som inte tål storleken är underlaget under navfönstret: `nav.full`, `nav.flab`, terrängens fält. Världens fönster läggs därför **under** navfönstret och heter som i dag (`nav.full`, `fw`, `fh`, `fx0`, `fz0`): de tolv läsarna i tabellen står kvar, och navfönstret flyttar som förut inom det. När världens fönster flyttar byts navfönstrets läge i det (`j0`, `i0`), inte dess innehåll, så det som går märker ingenting om inte navfönstret hamnar utanför.

**Etiketterna kan inte räknas i minnet.** `labelIsland` räknar hela ön vid laddningen (0,2 s i Gamla stan). De räknas i stället en gång av skärverktyget, över hela världen och över sömmarna, och sparas per bit. I minnet ligger de kvar per bit (lokalt nummer i en byte och en palett till världens nummer) och packas bara upp för de bitar navfönstret rör. Bara `CityNav` och två funktioner i `doors.js` läser dem. Följden: 73 MB blir cirka 10 MB, ingenting flyttas vid en flytt, och etiketterna är de samma som i dag (jämförs bara för likhet).

### Nivåerna

| Nivå | Vad | Storlek |
|---|---|---|
| Disk | **Packar**, en per block (16 x 16 bitar) och slag: `nav/`, `mark/`, `liv/`. En bit i packen är ett eget komprimerat stycke | Gamla stan: se avsnitt 6 |
| Minnet, komprimerat | Packarna för blocken inom räckhåll (fönstret plus 192 m), som de kom | hela innerstaden cirka 10 till 20 MB (räknat ur Gamla stans `nav.png`, 222 kB) |
| Minnet, fönstret | `nav.full` och terrängens fält, sammanhängande, origo på bitarnas rutnät | 16 bitar (1 024 m): mask 16,8 MB, terräng 13 MB |
| Minnet, navfönstret | som i dag | oförändrat |

Att packarna ligger kvar komprimerade ger en **läsare för platser långt bort**: en bit packas upp synkront (fflate ur three, cirka 0,2 ms) när någon frågar om en cell utanför fönstret. Det behövs av det som i dag frågar hela ön om en plats: gömställena (varje hus en gång), folkets vägpunkter, sidouppdragens och uppdragens platser.

Skälet till packar per block i stället för en fil per bit: fönstret är 256 bitar, alltså 256 till 768 hämtningar vid start mot 4 till 12.

### Fönstret

- **Storlek:** N x N bitar. Standard 16 (1 024 m). `?fonster=<meter>` tvingar navets fönster (minst 384 m); terrängens är aldrig mindre än 12 bitar (768 m), för en del laddas inom 150 m och dess bortre hörn ligger då upp till 240 m från henne, och en del som förbereds utanför terrängen får fel nivåer i sina hörn för gott (`houseFix`).
- **Läge:** centrerat på hennes bit, klämt mot världens utsträckning. En värld som ryms i fönstret (Gamla stan ensam, 12 x 14 bitar) fyller det och flyttar aldrig: då är fälten dagens, utfyllda till hela bitar.
- **När det flyttar:** när hennes bit ligger H bitar från fönstrets mittbit (H = 2, eller 1 när fönstret är mindre än 12 bitar). Då blir hennes bit mitten.
- **Utan hack:** flytten är en minnesflytt av masken (16,8 MB) och terrängens fält plus de nya remsorna. Remsornas bitar packas upp i förväg, två per bildruta, så fort hon lämnat mittbiten åt det hållet; flytten väntar tills de är uppackade. Inget hämtas eller packas upp i flyttens bildruta. Terrängens textur laddas upp hel (4 MB) i samma bildruta. Mätningen avgör om terrängen ska flytta en bildruta senare än navet.
- **Ett hopp** (teleport, färja): fönstret fylls om helt. Packarna måste vara hämtade: `level.ensureAt(x, z)` väntar på dem.
- **Utanför fönstret:** masken är 0 (inte gångbar), terrängen kläms mot fönstrets kant som dagens mot öns. Utanför världens bitar är terrängen 0 (havsnivå). Dagens öar har inte 0 runt hela kanten (Gamla stans kant når 15 m), så det som ritas lyft utanför en ö får en annan höjd än i dag; i Gamla stan ensam är det kulissen och färjan.

### Vad varje läsare gör när fönstret flyttar

| Läsare | Håller | Vid flytt |
|---|---|---|
| Navfönstret och allt som läser det | index, fält, etiketter per `nav.gen` | ingenting, om navfönstret ligger kvar i världens; annars flyttas det och `nav.gen` räknas upp som vid en vanlig flytt |
| `obstacles.js` | `orig`, `kept`, lådornas `cells` som index i `nav.full` | index räknas om (`shifted`); de skyddade platserna läggs ut igen; lådor vars hela prövade ruta nu ligger i fönstret stansas, i lådornas ordning. En låda stansas först när rutan `_cuts` läser ligger helt i fönstret, så beslutet om den stänger en väg fattas på samma celler som i dag |
| `doors.js`, `breakin.js` | skriver bitar i navfönstrets celler | inget: de skriver i celler nära henne. **Lucka:** en stängd dörr eller en inbruten port som lämnar fönstret kommer tillbaka som den bakades. Ägaren ska lägga ut den igen genom samma krok som lådorna |
| `guide.js` | ett grovt rutnät och fältet över hela ön | byggs om över fönstret när det flyttat; ligger målet utanför söker den mot den gångbara cellen i fönstret närmast målet |
| `people.js` vägpunkter | prövade en gång mot hela ön | läses genom läsaren för platser långt bort (obakade celler: en vägpunkt i en saks fotavtryck prövas inte bort utanför fönstret) |
| `hide.js` | prövar varje hus en gång med navfönstret flyttat dit | navfönstret kan ställas var som helst i de hämtade packarna; utanför världens fönster är cellerna obakade |
| `missions.js` `clearSpot`, `sido` `snap`, `kastell` `walkable`, `farm.js` | en plats, ibland långt bort | läsaren för platser långt bort |
| `camera/common.js` `standGap` | räknar index på nytt varje gång | inget |
| Terrängen: delarnas bakade nivåer (`aLiftFix`) | per hörn, räknat när delen laddas | en del laddas bara när dess ruta ligger i terrängens fönster och släpps när den lämnar det |
| Pågående vägar (fält under beräkning) | `job.gen` | som i dag: ett fält från före en navflytt kastas |

### Synligheten i världen

Den bakade synligheten är per område och per del: den gäller från områdets egna bakade celler och för dess egna delar. I världen:
- **Nu:** med `?varld=1` är bakningen av och ocklusionsfrågorna (`occlusion.js`) gäller för alla delar. Det är regeln som redan gäller där bakningen inte bestämmer.
- **Sedan:** bakningen per handbyggt område används för det områdets delar när kameran står på dess bakade mark, och frågorna för övriga delar i samma bildruta. Blocken bakas inte: 10 till 19 timmar rakt skalat, och de byggs om ofta.

### Områdena och växlarna

| Växel | Vad |
|---|---|
| ingen | som i dag: ingenting av det här körs |
| `?bitar=1` | varje område (Gamla stan, Skeppsholmen) serveras ur sin egen bituppsättning `bitar/<område>/`; områdesbytet på färjan är kvar. Listorna (`city.json` med flera) läses ur områdets katalog som i dag |
| `?fonster=<meter>` | tvingar fönstrets sida, för att flytten ska ske inne i Gamla stan |
| `?varld=1` | området `innerstaden`: bituppsättningen `bitar/innerstaden/`, unionen av alla områdeskataloger verktyget fått. Inga uppdrag, ingen gård, ingen färja; dinosaurier och folk på |

Världen är vad indexet säger: `index.json` räknar upp områdena med deras kataloger, och motorn har ingen egen lista. Ett block som kommer senare skärs in i uppsättningen och syns nästa gång sidan laddas.

**Hur spelet hittar världen:** `web/public/assets/world` är en länk till `src_assets/innerstad/world` (git ignorerar den). Testservern och `npm run dev` serverar genom länken. Ett produktionsbygge kopierar `public/`; `deploy.sh` ska inte ta med `assets/world` förrän frågan var världen ska ligga är avgjord (spec, val 6). Områdenas delar ligger kvar i `assets/city/` och `assets/regions/`, och indexet pekar dit.

## 3. Formaten

Allt under `src_assets/innerstad/world/bitar/<uppsättning>/`, skrivet av `tools/innerstad/skar.py` (Python: numpy och scipy finns redan i kedjan, PNG läses av PIL, och etiketterna är en rad i scipy; samma språk som `build_region.py`).

**Rutnätet:** bit (i, j) täcker x från 64·i och z från 64·j. Navets celler är 0,25 m, terrängens 1 m, kantens 0,5 m, alla med origo i ramens origo. Gamla stans och Skeppsholmens fält ligger redan på de rutnäten (navets origo -364,25 och 520,0; terrängens -375 och 509), så skärningen är en kopia, ingen omsampling. Ett område vars origo inte ligger på rutnätet avvisas av verktyget.

**`index.json`:** version, cellstorlekar, `extent` (bitarnas utsträckning), `label_bits` och antal etiketter per bit, `regions` (id, katalog, ordning, navets och terrängens rutor, vad katalogen har: `houseLevels`, `dressing`, `pvs`), `blocks` (vilka packar som finns, deras byte och vilka bitar de har).

**Pack (`nav/b<bx>_<bz>.bin`, `mark/b<bx>_<bz>.bin`):** huvud (`DBIT`, version, slag, bx, bz), en katalog med 256 poster (läge, längd; 0 = biten finns inte), sedan ett zlib-stycke per bit.
- **nav-bit:** masken (256 x 256 byte, bitarna som i `nav.png`), och per gångbit i `label_bits` de lokala numren (en byte per cell, 255 = inte gångbar; två byte om biten har fler än 254 ytor) och paletten till världens nummer (u32).
- **mark-bit:** marken och husnivån som Float32 (64 x 64 vardera, samma tal som `loadTerrain` räknar: rå x skala + förskjutning), täckningen (en byte per cell: vilket område cellen kommer ur, 0 = inget), och trottoarkantens fält (128 x 128 byte).

**`liv/b<bx>_<bz>.json`:** per bit, det av listorna som ligger i den: väggar och kajkant (klippta vid bitens kant med sitt index i området), zoner, folkets platser, gatornas punkter, stjärnplatser, rummens id, sakernas lådor, och nycklarna till delens gatuliv, trottoarer och skyltar. **Skrivs av verktyget och kontrolleras, men motorn läser dem inte än:** i det här steget läser motorn listorna hela per område.

**`varld.json`:** unionens `city.json`, hopslagen av verktyget: väggarna med gatufasaderna först (så att `wall_groups.street` fortfarande är en gräns), index omräknade (`wall_house`, `photo_walls`), rum, zoner, gator, stjärnplatser och delar hopslagna, delarna märkta med sitt område. Det är vad `?varld=1` läser i stället för ett områdes `city.json`. Den växer med världen och ska ersättas av `liv/` när motorn strömmar listorna.

**Sömmar:** områdena har en ordning (handbyggda först). En navcell tas ur det första området där den inte är 0. En terrängcell tas ur det första området vars ruta täcker den. Med bara Gamla stan och Skeppsholmen överlappar ingenting. **Öppet till steg 4:** terrängens regel låter Gamla stans ruta vinna över ett block i hela sin ruta, också över blockets hus vid Slussen; den ska prövas mot det första blocket.

**Kontrollen** (`tools/innerstad/skar_kontroll.py`): packarna läses tillbaka, sätts ihop och jämförs byte för byte med källans fält; etiketterna jämförs som uppdelning mot en egen räkning över hela källmasken; listornas bitar läggs ihop och jämförs med källans.

## 4. Vad byggspåret behöver veta om områdeskatalogen

- Navets origo ska vara en multipel av 0,25 m, terrängens av 1 m, från ramens origo. Delarnas rutnät är 64 m från samma origo (id `t<i>_<j>`).
- `city.json` behöver `nav` (cell, origin, w, h, png, bits, radius), `walls`, `wall_groups.street`, `boundary`, `interiors` (får vara tom), `spawn` (hero, dino_zones, people), `streets`, `tiles`. `terrain.json` med `scale`, `offset`, `x0`, `z0`, `w`, `h`, `bin`.
- Två områden får ha delar med samma id (samma bit): motorn håller isär dem på området.
- Rummens id ska vara unika i världen (verktyget stannar annars).
- Ett block utan `pvs/` ritas med ocklusionsfrågorna.

## 5. Läget

(fylls i per steg; se också `TODO.md` under Spår motor)

- **Steg 0, design:** det här dokumentet.
