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

### Nivåerna (som det är byggt)

| Nivå | Vad | Storlek |
|---|---|---|
| Disk | **Packar**, en per block (16 x 16 bitar) och slag: `nav/`, `mark/`. En bit i packen är egna komprimerade stycken. `liv/` är listorna per bit | Gamla stan 7,75 MB, Skeppsholmen 1,58 MB, båda 9,31 MB (mätt); av det är packarna 2,1 och 1,2 MB, resten `liv/` |
| Minnet, komprimerat | Packarna som de kom. En värld vars packar ryms i 48 MB hålls hel; en större hålls för fönstret plus 4 bitar (256 m) åt varje håll | Gamla stan 2,1 MB (mätt) |
| Minnet, fönstret | `nav.full` och markens fält (`base`, `top`, täckningen, `amb`, kantens fält), sammanhängande, origo på bitarnas rutnät. **Ett** fönster för navet och marken | 16 x 16 bitar (1 024 m): mask 16,8 MB, mark cirka 13 MB (räknat) |
| Minnet, navfönstret | som i dag (320 m) | oförändrat |

Att packarna ligger kvar komprimerade ger en **läsare för platser långt bort** (`nav.cellAt`, `nav.worldGet`): en bit packas upp när någon frågar om en cell utanför fönstret (de 48 senaste navbitarna hålls uppackade). Det används av det som i dag frågar hela ön om en plats: gömställena, folkets vägpunkter, sidouppdragens och uppdragens platser, sakernas fotavtryck.

Skälet till packar per block i stället för en fil per bit: fönstret är 256 bitar, alltså 256 till 768 hämtningar vid start mot 4 till 12.

### Fönstret (`web/src/bitar.js`, `BitNav` i `web/src/city.js`, `loadTerrainBits` och `shiftTerrain` i `web/src/terrain.js`)

- **Storlek:** nx x nz bitar. Standard 16 (1 024 m). `?fonster=<meter>` avrundas uppåt till hela bitar, minst 10 (640 m), högst 48. Skälet till 640 m: en del laddas inom 150 m från henne och måste ligga helt i fönstret när dess bakade nivåer räknas, och hon står upp till 48 m från fönstrets mitt.
- **En värld som ryms:** i en axel där världens utsträckning ryms i fönstret är fönstret utsträckningen och flyttar aldrig. Gamla stan ensam (12 x 14 bitar) ryms i standardfönstret: inga flyttar, och fälten är dagens (mätt: samma mask, ytor, mark, saker, folk och gömställen).
- **Läge och flytt:** annars ligger fönstrets hörn på `round(p/64 - n/2)` bitar. Det flyttar, ett helt antal bitar, när hon är mer än 0,75 bit (48 m) från dess mitt; efter flytten står hon högst en halv bit från mitten, så det pendlar inte (32 m hysteres).
- **Vad en flytt gör:** masken och markens fält skjuts i minnet (`copyWithin`), de inkommande bitarna packas upp och läggs in, ljuset ur marken (`amb`) räknas om för de inkommande bitarna, och markens och kantens texturer laddas upp hela. Skrivna bitar som lämnar fönstret sparas (64 kB per bit) och läggs tillbaka när de kommer in igen. Allt sker i flyttens bildruta. **Mätt (utforskande körning, inte ensam på maskinen, 45 flyttar över 2,4 km):** flyttens eget arbete 1,3 till 8,4 ms, och ingen bildruta runt en flytt över 16,8 ms.
- **Navfönstret ligger kvar:** navfönstret (320 m) håller sin absoluta plats när världens fönster flyttar; bara dess läge i världens fönster räknas om. Det som går (regissören, dinosaurierna, folket, följet, botarna) märker alltså ingen flytt: deras fält kastas bara när navfönstret självt flyttar, som i dag. Navfönstret kläms mot unionen av områdenas navrutor (för ett område: exakt dagens klämning, mätt: samma läge på sex platser).
- **Ett hopp** (teleport, färja): `level.ensureAt(x, z)` väntar på packarna kring platsen; nästa `recentre` ställer fönstret där och fyller det helt.
- **Tvingad plats** (`nav.recentre(x, z, true)`, gömställenas sökning): navfönstret ställs var som helst ur bitarna utan att världens fönster flyttar.
- **Utanför fönstret:** masken läses genom läsaren för platser långt bort. Marken kläms mot fönstrets kant, som dagens mot öns kant. Utanför varje områdes höjdmodell håller biten den närmaste cellen i närmaste områdes modell (skärverktyget fyller i det), så ett ensamt område ger exakt dagens höjder också utanför sin modell.

### Kända gränser

- **Det som ritas utanför fönstret lyfts fel.** Silhuetten av ön långt bort lyfts i programmet genom markens textur, som utanför fönstret är fönstrets kant. Med fönstret mindre än ön står alltså avlägsna silhuetter på fel höjd. Med standardfönstret över Gamla stan ensam händer det inte. För världen behövs en grov höjd för det avlägsna (per hörn ur packarna när silhuetten laddas, eller en grov textur över hela världen). Inte byggt.
- **En del laddas bara när hela dess ruta ligger i fönstret** och släpps när den lämnar det, eftersom dess bakade nivåer (`aLiftFix`) räknas ur fönstret när delen laddas.
- **Listorna läses hela:** väggar, rum, zoner, gator, saker, gatuliv och skyltar läses hela per område, och alla saker stansas vid laddningen. Det växer med världen; `liv/` finns per bit på disk för det men läses inte än.
- **Packar som kommer sent** (en värld över 48 MB): vägen finns (`store.listeners`, biten fylls i när packen kommit) men är inte provad, för ingen värld är så stor än.
- **`?lutning=0`** (platt mark) finns inte över bitar.

### Vad varje läsare gör när fönstret flyttar (som det är byggt)

| Läsare | Håller | Vid flytt |
|---|---|---|
| Navfönstret och allt som läser det | index, fält, etiketter per `nav.gen` | ingenting: navfönstret ligger kvar |
| `obstacles.js` | `orig`, `kept`, lådornas `cells` | index räknas i **världens** rutnät (`nav.worldKey`, `worldGet`, `worldSet`), inte i fönstrets, så de gäller över flyttar. Alla lådor stansas vid laddningen i filens ordning som i dag; bitar utanför fönstret blir sparade bitar. Mätt: samma lådor, celler, utelämnade och kapade som utan bitar |
| `doors.js`, `breakin.js` | skriver bitar i celler | skriver genom `nav.writeAt` och `nav.writeK`, som når vilken bit som helst; en skriven bit som lämnar fönstret sparas. Luckan i den första designen (en stängd dörr kom tillbaka som bakad) finns alltså inte |
| Etiketterna | per bit ur packarna, och ändringar (`setLabel`, dörrarnas nya ytor) i en tabell per världscell | inget: navfönstrets etiketter fylls ur bitarna varje gång det flyttar |
| `guide.js` | ett grovt rutnät över fönstret (`nav.coarse()`) och fältet | fältet byggs om mot samma mål när `nav.shiftGen` ändrats; ett mål utanför fönstret söks från den närmaste cellen i fönstret (inom 40 m). Mätt: ett spår begärt före sex flyttar ledde fram |
| `people.js` vägpunkter, `missions.js` `clearSpot`, `sido` `snap`, `kastell` `walkable`, `camera/common.js` `standGap` | en plats, ibland långt bort | läsaren för platser långt bort (`cellAt`, `worldGet`) |
| `farm.js` `FarmGrid` | en kopia av en ruta ur masken | `nav.copyRect` |
| `hide.js` | prövar varje hus en gång med navfönstret flyttat dit | oförändrad: den tvingade platsen läser ur bitarna. Mätt: samma 287 gömställen |
| Marken: delarnas bakade nivåer (`aLiftFix`) | per hörn, räknat när delen laddas | se Kända gränser |

### Synligheten i världen

Den bakade synligheten är per område och per del: den gäller från områdets egna bakade celler och för dess egna delar. I världen:
- **Nu:** med `?varld=1` är bakningen av (`pvs.js` läser ingenting för en nivå med `world`) och ocklusionsfrågorna (`occlusion.js`) gäller för alla delar. Det är regeln som redan gäller där bakningen inte bestämmer.
- **Sedan:** bakningen per handbyggt område används för det områdets delar när kameran står på dess bakade mark, och frågorna för övriga delar i samma bildruta. Blocken bakas inte: 10 till 19 timmar rakt skalat, och de byggs om ofta.

### Områdena och växlarna

| Växel | Vad |
|---|---|
| ingen | som i dag: ingenting av det här körs (`BITAR.on` är falskt, varje ändrad läsare tar sin gamla väg) |
| `?bitar=1` | varje område (Gamla stan, Skeppsholmen) serveras ur sin egen bituppsättning `bitar/<område>/`; områdesbytet på färjan är kvar. Listorna (`city.json` med flera) läses ur områdets katalog som i dag |
| `?fonster=<meter>` | tvingar fönstrets sida (minst 640 m), för att flytten ska ske inne i Gamla stan |
| `?varld=1` | området `innerstaden` (`region.js` `WORLD_REGION`): bituppsättningen `bitar/innerstaden/`, unionen av alla områdeskataloger verktyget fått. Inga uppdrag, ingen gård, ingen färja; dinosaurier och folk på |

Världen är vad indexet säger: `index.json` räknar upp områdena med deras kataloger, och motorn har ingen egen lista (`WORLD_REGION` är bara uppsättningens namn och att den är en värld). Ett block som kommer senare skärs in i uppsättningen och syns nästa gång sidan laddas.

**I världen** (`CityLevel` med `world`): nivåfilen är `varld.json`; varje område i indexet blir en del av nivån (`level.parts`) med eget manifest, egen laddare (delade texturer ur områdets katalog), egen skala för ljuskartorna och egna spegelmaterial; varje del (tile) vet sitt område, så två områden får ha delar med samma id. Sakerna läses ur varje områdes `things.json` och stansas som en lista. Silhuetterna laddas för alla områden. Kulissens hål är alla områdens konturer.

**Dataspårets index:** `src_assets/innerstad/world_compact.json` (192 x 144 bitar från bit -96, -96: land och vatten, stadsdel, hus, gata per klass, vilka bitar de handbyggda områdena täcker) säger vad som finns i verkligheten. Motorn läser det inte: vad som kan laddas avgörs av `bitar/<uppsättning>/index.json`, som skärverktyget skriver. Rutnätet är dataspårets (`tools/innerstad/world.py`): skärverktyget importerar det, kontrollen prövar att områdenas delar är dess bitar och att ramen har samma origo, och `bitar.js` vägrar ett index med annat rutnät.

**Hur spelet hittar världen:** `web/public/assets/world` är en länk till `src_assets/innerstad/world` (git ignorerar den; skapa den i en ny worktree med `ln -s ../../../src_assets/innerstad/world web/public/assets/world`). Testservern och `npm run dev` serverar genom länken. Ett produktionsbygge kopierar `public/`; `deploy.sh` ska inte ta med `assets/world` förrän frågan var världen ska ligga är avgjord (spec, val 6). Områdenas delar ligger kvar i `assets/city/` och `assets/regions/`, och indexet pekar dit.

## 3. Formaten

Allt under `src_assets/innerstad/world/bitar/<uppsättning>/`, skrivet av `tools/innerstad/skar.py` (Python: numpy och scipy finns redan i kedjan, PNG läses av PIL, och etiketterna är en rad i scipy; samma språk som `build_region.py`).

```
python3 tools/innerstad/skar.py --set gamla_stan web/public/assets/city
python3 tools/innerstad/skar.py --set skeppsholmen web/public/assets/regions/skeppsholmen
python3 tools/innerstad/skar.py --set innerstaden web/public/assets/city web/public/assets/regions/skeppsholmen
python3 tools/innerstad/skar_kontroll.py --set <samma argument>
```

Områdeskatalogerna ges i ägarordning (handbyggda först). Ett nytt block läggs till sist i raden för `innerstaden`.

**Rutnätet:** bit (i, j) täcker x från 64·i och z från 64·j (`world.py`). Navets celler är 0,25 m, markens 1 m, kantens 0,5 m, alla med origo i ramens origo. Gamla stans och Skeppsholmens fält ligger redan på de rutnäten (navets origo -364,25 och 520,0; markens -375 och 509), så skärningen är en kopia, ingen omsampling. Ett område vars origo inte ligger på rutnätet avvisas av verktyget.

**`index.json`:** version, uppsättningens namn, cellstorlekar, `extent` (bitarnas utsträckning `i0, j0, i1, j1`), `label_bits` och antal etiketter per bit, `regions` (id, katalog `base`, ordning, navets och markens rutor, kantens tal, startplats, vad katalogen har: `houseLevels`, `dressing`, `pvs`, `things`, `signs`), `blocks` (per block: vilka packar som finns, deras byte och vilka bitar de har).

**Pack (`nav/b<bx>_<bz>.bin`, `mark/b<bx>_<bz>.bin`):** huvud på 24 byte (`DBIT`, version 1, slag 1 nav eller 2 mark, bx, bz, antal tabeller), sedan per tabell en katalog med 256 poster (läge, längd; 0 = biten finns inte) i radordning, sedan ett zlib-stycke per post. Varje stycke packas upp för sig.
- **nav, tabell 0:** masken (256 x 256 byte, bitarna som i `nav.png`).
- **nav, tabell 1:** etiketterna: per gångbit i `label_bits` en palett till världens nummer (u32) och de lokala numren per cell (en byte, 255 = ingen yta; två byte om biten har fler än 254 ytor).
- **mark, tabell 0:** marken och husnivån som Float32 (64 x 64 vardera, samma tal som `loadTerrain` räknar: rå x skala + förskjutning) och täckningen (en byte per cell: vilket område cellen kommer ur, 0 = inget). En cell utan område håller den närmaste cellen i närmaste områdes modell.
- **mark, tabell 1:** trottoarkantens fält (128 x 128 byte).
Varje bit i utsträckningen har mark; navbitar finns där något område har celler.

**`liv/b<bx>_<bz>.json`:** per bit, det av listorna som ligger i den: väggar och kajkant (klippta vid bitens kant med sitt index i området), zoner, folkets platser, gatornas punkter, stjärnplatser, rummens id, sakernas lådor, och nycklarna till delens gatuliv, trottoarer och skyltar. **Skrivs av verktyget och kontrolleras, men motorn läser dem inte än.**

**`varld.json`:** unionens `city.json`, hopslagen av verktyget: väggarna med gatufasaderna först (så att `wall_groups.street` fortfarande är en gräns), index omräknade (`wall_house`, `photo_walls`), rum, zoner, gator, stjärnplatser och delar hopslagna, delarna märkta med sitt område (`region`), navets ruta är utsträckningen. Det är vad `?varld=1` läser i stället för ett områdes `city.json`. Den växer med världen och ska ersättas av `liv/` när motorn strömmar listorna.

**Sömmar:** områdena har en ordning (handbyggda först). En navcell tas ur det första området där den inte är 0. En markcell tas ur det första området vars ruta täcker den. Med bara Gamla stan och Skeppsholmen överlappar ingenting. **Öppet till steg 4:** markens regel låter Gamla stans ruta vinna över ett block i hela sin ruta, också över blockets hus vid Slussen; den ska prövas mot det första blocket.

**Kontrollen** (`tools/innerstad/skar_kontroll.py`): packarna läses tillbaka ur sina byte, sätts ihop och jämförs byte för byte med källans fält; etiketterna jämförs som uppdelning mot en egen räkning över hela källmasken; listornas bitar läggs ihop och jämförs med källans; celler utan område prövas mot närmaste områdes kantcell; rutnätet prövas mot `world.py`. En rad per kontroll, summan sist, slutkod 1 vid FEL.

## 4. Vad byggspåret behöver veta om områdeskatalogen

- Navets origo ska vara en multipel av 0,25 m, markens av 1 m, från ramens origo; annars avvisar skärverktyget katalogen. Delarnas rutnät är 64 m från samma origo (id `t<i>_<j>`, `world.py` `bit_id`).
- `city.json` behöver `nav` (cell, origin, w, h, png, bits, radius), `walls`, `wall_groups.street`, `boundary`, `interiors` (får vara tom), `spawn` (hero, dino_zones, people), `streets`, `tiles`. `terrain.json` med `scale`, `offset`, `x0`, `z0`, `w`, `h`, `bin`. `manifest.json` med delarnas lista.
- Två områden får ha delar med samma id (samma bit): motorn håller isär dem på området.
- Rummens id ska vara unika i världen (verktyget stannar annars).
- Ett block utan `pvs/` ritas med ocklusionsfrågorna. I världen är bakningen av för alla.
- En katalog kommer in i världen genom att den läggs till i raden till `skar.py --set innerstaden` och verktyget körs om (en halv minut för två områden); motorn har ingen lista att ändra.
- Höjdmodellen bör täcka hela katalogens delar: utanför modellen får marken närmaste kantcell, och en del som sticker ut utanför sin modell står då på kantens höjd.
- Ligger katalogen utanför `web/public/assets/` måste den nås av spelet under en adress: `base` i indexet är adressen motorn hämtar från, och verktyget skriver den ur katalogens sökväg under `web/public`. Ett block under `src_assets/innerstad/world/block_<bx>_<bz>/` nås genom länken som `/assets/world/block_<bx>_<bz>/`; **inte provat**, verktyget har bara körts på kataloger under `web/public/assets/`.

## 5. Läget

Kort läge och nästa steg står också i `TODO.md` under Spår motor.

- **Steg 0, design:** klart (`492c8d9`). Designen ändrades på tre punkter under bygget, alla beskrivna ovan: ett fönster i stället för två, sakernas index i världens rutnät i stället för omräkning vid flytt, och marken utanför en höjdmodell fylls av skärverktyget.
- **Steg 1, skärverktyget:** klart. `skar.py` och `skar_kontroll.py`, körda på Gamla stan, Skeppsholmen och båda. Kontrollens svar står under Domarna.
- **Steg 2, motorn på bitar bakom `?bitar=1` och `?fonster=`:** byggt. Växeln av tar den gamla vägen i varje ändrad fil.
- **Steg 3, `?varld=1`:** första beviset byggt: båda områdena i en värld med ett fönster, och hopp mellan dem.

### Domarna

DOMARNA

### Vad jag såg i bilderna (`blender/cache/varld/`, fönstret tvingat till 640 m)

BILDERNA

### Overifierat och känt fel

OVERIFIERAT

### Nästa steg, i ordning

1. Avlägsna silhuetters höjd utanför fönstret (se Kända gränser): en grov höjd för hela världen, eller lyftet per hörn ur packarna när silhuetten laddas.
2. Gatulivet och skyltarna per område i världen (`dressing.js` och `signs.js` läser i dag en katalog per nivå; i världen behöver de gå per `level.parts`, som delarna och sakerna redan gör).
3. Listorna per bit ur `liv/` i stället för `varld.json` och områdenas hela filer, så att laddningen inte växer med världen.
4. Pröva ett block ur byggspåret (en katalog under `src_assets/innerstad/world/block_<bx>_<bz>/`) i uppsättningen `innerstaden`: adressen genom länken, sömmen mot Gamla stan vid Slussen, markens ägarregel.
5. Packar som kommer sent (världen över 48 MB) med en uppsättning som är stor nog.
6. Synligheten i världen: bakningen per handbyggt område där kameran står på dess mark.
