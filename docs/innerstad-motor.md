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
- **Läge och flytt:** annars ligger fönstrets hörn på `round(p/64 - n/2)` bitar. Det flyttar när hon är mer än 0,75 bit (48 m) från dess mitt; efter flytten står hon högst en halv bit från mitten, så det pendlar inte (32 m hysteres). Sedan omgång 2 flyttar det ett steg på en bit i en axel åt gången; går hon snett blir det två steg i två bildrutor.
- **Vad en flytt gör (omgång 2, begränsad av hur den är byggd):** ett steg tar in en remsa av fönstret: nx eller nz bitar, 10 i ett fönster på 640 m, 16 i standardfönstret, högst 48. Remsan packas upp i förväg. Från att hon står 0,4 bit från mitten packas bitarna i den remsa som ett steg åt det hållet skulle ta in upp, två per bildruta (`BitNav._stage` i `city.js`, `Bitar.warmBit` i `bitar.js`: masken, markens två höjder som flyttal och som texturens halvflyttal, vems marken är och trottoarkanten, färdiga att kopiera), och steget väntar på sin remsa. Mellan 0,4 och 0,75 bit är det 22 m: i 7 m/s är det 190 bildrutor, och den största remsan tar 24. I stegets bildruta skjuts fälten i minnet (`copyWithin`), remsan kopieras in, skrivna bitar som lämnar fönstret sparas (64 kB per bit, högst en remsa) och läggs tillbaka när de kommer in igen, och markens och kantens texturer laddas upp hela. Ljuset ur marken (`amb`) för de nya bitarna räknas efter steget, en bit per bildruta (`terrainIdle`), eller genast om en del som byggs behöver det (`_ambAt`): de nya bitarna ligger vid fönstrets kant, minst 270 m från henne, och en del byggs inom 150 m.
- **Vad som ändå kan hamna i en bildruta:** ett hopp (teleport, färjan, eller ett steg direkt efter en förflyttning på en bit) fyller fönstret helt i en bildruta som förut. Det är en laddning, inte en promenad, och räknas för sig (`nav.shifts.jumps`). Ett steg vars remsa inte är uppackad när hon står 1,25 bit från mitten tas ändå (`shifts.forced`); det kan bara hända om en pack inte har kommit. **En pack som kommer sent** läses inte längre in i hela fönstret på en gång (det var upp till 256 bitar i en bildruta): blockets bitar i fönstret läses fyra per bildruta (`_refillSome`), och läsarna får besked (`shiftGen`) när blocket är klart. En hel pack packas aldrig upp: den hålls som den kom, och varje bit är en egen zlib-ström.
- **Räknarna** (`nav.shifts`, för domarna): `n`, `ms`, `maxMs`, `last`, `navMs`, `markMs` som förut, och `steps`, `jumps`, `forced`, `lastIn` och `maxIn` (bitar in i en flytt), `lastCold` (bitar som packades upp i själva flytten), `refilled`.
- **Navfönstret ligger kvar:** navfönstret (320 m) håller sin absoluta plats när världens fönster flyttar; bara dess läge i världens fönster räknas om. Det som går (regissören, dinosaurierna, folket, följet, botarna) märker alltså ingen flytt: deras fält kastas bara när navfönstret självt flyttar, som i dag. Navfönstret kläms mot unionen av områdenas navrutor (för ett område: exakt dagens klämning, mätt: samma läge på sex platser).
- **Ett hopp** (teleport, färja): `level.ensureAt(x, z)` väntar på packarna kring platsen; nästa `recentre` ställer fönstret där och fyller det helt.
- **Tvingad plats** (`nav.recentre(x, z, true)`, gömställenas sökning): navfönstret ställs var som helst ur bitarna utan att världens fönster flyttar.
- **Utanför fönstret:** masken läses genom läsaren för platser långt bort. Marken kläms mot fönstrets kant, som dagens mot öns kant. Utanför varje områdes höjdmodell håller biten den närmaste cellen i närmaste områdes modell (skärverktyget fyller i det), så ett ensamt område ger exakt dagens höjder också utanför sin modell.

### Kända gränser

- **Det som ritas utanför fönstret lyfts fel.** Ett områdes silhuett långt bort lyfts i programmet genom markens textur, som utanför fönstret är fönstrets kant. Med fönstret mindre än ön står alltså avlägsna silhuetter på fel höjd. Med standardfönstret över Gamla stan ensam händer det inte. **I världen laddas silhuetterna inte längre** när lagret för långt håll är på (se Långt håll i världen): lagret har sina egna höjder och läser inte fönstret. Felet finns kvar bara i världen med `?fjarr=0`, och är inte rättat där.
- **En del laddas bara när hela dess ruta ligger i fönstret** och släpps när den lämnar det, eftersom dess bakade nivåer (`aLiftFix`) räknas ur fönstret när delen laddas.
- **Listorna läses hela:** väggar, rum, zoner, gator, saker, gatuliv och skyltar läses hela per område, och alla saker stansas vid laddningen. Det växer med världen; `liv/` finns per bit på disk för det men läses inte än.
- **Packar som kommer sent** (en värld över 48 MB; världen är 23 MB med tre block och hålls hel): inläsningen är ombyggd till fyra bitar per bildruta och prövas i domaren genom att ett block sägs ha kommit sent (fönstret är detsamma efteråt). En riktig sen pack över ett långsamt nät är inte provad, och inte heller en värld som är större än gränsen.
- **En bit som delas av en byggd del och obyggt land** (vid en byggd rutas kant mot land utan block): lagret för långt håll döljer sin mark för hela biten när delen visas, så det obyggda landet i samma bit försvinner. Öar och block ger inte fallet i dag (blockens rutor är hela bitar, öarna har vatten runt sig utom i sömmarna där två områden delar biten), men Gamla stans norra kant mot Norrmalm är inte granskad för det.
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
| `?varld=1` | området `innerstaden` (`region.js` `WORLD_REGION`): bituppsättningen `bitar/innerstaden/`, unionen av alla områdeskataloger verktyget fått (öarna och blocken). Den gamla kulissen av, lagret för långt håll på. Inga uppdrag, ingen gård, ingen färja; dinosaurier och folk på, utom att inget jagar på Skeppsholmen |
| `?fjarr=0` | världen utan lagret för långt håll: då laddas områdenas egna silhuetter som förut, och kulissen är av ändå |

Världen är vad indexet säger: `index.json` räknar upp områdena med deras kataloger, och motorn har ingen egen lista (`WORLD_REGION` är bara uppsättningens namn och att den är en värld). Ett block som kommer senare skärs in i uppsättningen och syns nästa gång sidan laddas.

**I världen** (`CityLevel` med `world`): nivåfilen är `varld.json`; varje område i indexet blir en del av nivån (`level.parts`, med indexets post i `part.index`) med eget manifest, egen laddare (delade texturer ur områdets katalog), egen skala för ljuskartorna och egna spegelmaterial; varje del (tile) vet sitt område, så två områden får ha delar med samma id (Gamla stan och `block_0_0` har båda `t2_6` vid Slussen). `level.partAt(x, z)` säger vilket områdes ruta en plats ligger i, det första i indexets ordning.

- **Saker** (`things.json`) hämtas bara för områden där indexet säger `things` (blocken har ingen: förut frågade motorn och fick 404).
- **Gatumöbler och skyltar** byggs per område som har dem (`game/area.js`: `loadDressing` och `loadSigns` går över `level.parts`, varje `Dressing` och `Signs` får områdets egna delar och katalog, och spelet håller dem som en: `Several`). Gamla stan har båda; blockens `dressing.json` och `sidewalks.json` är i dag tomma skal med bara trottoarkantens fält, så där byggs ingenting (`dressing.js` tål nu ett skal utan texturer). Skeppsholmen har inga.
- **Inget jagar på Skeppsholmen** (Kims stående beslut): `WORLD_REGION.quiet = ['skeppsholmen']`. Regissören får inte ställa ett djur på en plats i ett tyst område och ingenting alls medan hon står i ett (`game/area.js` `regionDrama`, regissörens `spawn`), och zonerna väcker inget medan hon står där (`game/animals.js` `activateZones`). Skeppsholmen har inga egna zoner. Ett djur som redan jagar henne när hon kommer dit stoppas inte av regeln; i dag finns ingen väg dit till fots (bron går mot obyggt land), så fallet finns inte än. Brontosaurierna, väktaren och Kastellholmens äventyr är inte med i världen.
- **Färjan går inte i världen** och tavlan vid bryggan är kvar som den var. Se Läget.

### Långt håll i världen (`web/src/game/far.js`, lagret i `web/src/fjarr.js`)

I världen är den gamla kulissen av (`applyBackdrop` i `game/area.js` sätter `W.backdrop.group.visible = false`): med den dess horisontring, avspärrningar, öar och Gamla stans avlägsna silhuett. I dess ställe står fjärrspårets lager (`docs/innerstad-fjarr.md`):

- `farApply({ scene, camera, water })` (ur `applyBackdrop`): skapar lagret (`Fjarr.create({ params })`), lägger dess grupp i scenen, höjer kamerans bortre plan från 4 000 till lagrets 7 560 m och skalar vattnets plan 1,8 gånger.
- `farUpdate(camera)` (varje bildruta i `game/render.js`, efter vattnet och före ritningen): `fjarr.update(camera, covered)` och `fjarr.setEvening(k, lit)` ur `A.dusk` (eller `?kvall=`).
- `covered` är bitarna `[i, j]` för varje del i läget `shown`: lagrets hus och mark döljs bit för bit precis där en detaljerad del visas, och en del som strömmar in tar över sin bit i samma bildruta. Domaren ritar rakt ned över henne med och utan lagret och räknar bildpunkterna som skiljer.
- Områdenas egna silhuetter laddas inte när lagret är på: det avlägsna har en gestalt, inte två. Delarna tonas därför inte in mot sin silhuett utan står där när de är klara.
- **Spegelbilden:** lagret ritas i vattnets spegelpass, som kulissen gjorde (stränderna speglas). Fjärrspåret mätte 2,0 till 2,1 ms för det nära en strand på sin testsida. Att lämna lagret utanför spegeln är en rad i `waterReflect` (`game/render.js`) och är inte gjort.
- **Diset:** lagret har kulissens eget svaga dis mot luftens färg (`FJARR.HAZE = [1000, 6000, 0.5]`: börjar vid 1 000 m, högst hälften). Det är lämnat som kulissen har det i dag. Ingen dimma finns i scenen. Om det ska vara kvar är Kims sak.
- **Ingen rad i `fjarr.js` är ändrad.**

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

### Världen i ett kommando, gränsen i sömmarna och blockens datum (omgång 2)

```
python3 tools/innerstad/skar.py --varld            # öarna och alla färdiga block på disk blir uppsättningen innerstaden (27 s med tre block)
python3 tools/innerstad/skar_kontroll.py --varld   # snittets egen domare, mot det som ligger på disk nu
```

- **Vilka block:** varje `src_assets/innerstad/world/block_*` som har `city.json`, `nav.png` och `manifest.json`. Byggaren skriver manifestet sist, så ett block utan manifest byggs just nu och tas inte med. Öarna står först (de äger sömmarna), sedan blocken i namnordning.
- **Gränsen öppnas i sömmarna** (`open_boundary`): längs varje stycke av ett områdes `boundary` prövas var 0,25:e meter om världens mask är gångbar 0,75 m åt båda sidor och om ett annat område än styckets eget har gångbar mark på någon av sidorna. Där tas stycket bort; resten står kvar som kortare stycken. Ett staket eller en kajkant inne i ett område har bara sitt eget områdes mark omkring sig och rörs inte. Öppningar under 0,5 m görs inte. `varld.json` får den öppnade gränsen och listan `seams` (område, namn, plats, meter); motorn läser `varld.json` som förut.
- **Datumen:** indexets post per område har `manifest: { built, mtime, city, nav }` (manifestets eget datum och filernas ändringstider när snittet lästes) och `block` (blockets ruta). Kontrollen håller dem mot disken och säger "skär om" när ett block har byggts om eller kommit till sedan snittet.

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
- **Steg 2, motorn på bitar bakom `?bitar=1` och `?fonster=`:** byggt, **inte helt godkänt**: det öppna spelet och genomspelet ger samma svar med växeln på, men profilkontrollen faller med växeln på och bildtiden vid en flytt är inte godkänd (se Domarna). Växeln av tar den gamla vägen i varje ändrad fil och ger samma svar som förut.
- **Steg 3, `?varld=1`:** första beviset byggt: båda områdena i en värld med ett fönster, och hopp mellan dem.

### Domarna

Alla körda 2027-01-01 på nätström genom `web/scripts/domare.sh` mot committad kod, utom skärverktygets kontroll (Python, ingen webbläsare). Två träd: `6e4973eebf7a` (commit `dd43398`) och `8112694eb09e` (commit `8914415`), som skiljer sig från det första **bara** i `web/src/tests/genomspel.mjs` (genomspelets bot, se nedan). `oppet`, `oppet_bitar` och `varld` gick på det första trädet och är inte körda om på det andra. Maskinen var hårt lastad av andra spår under kvällen (last 3 till 45 i loggarnas huvud); det står vid varje svar där det spelar roll.

| Domare | Växel | Träd | Svar, ordagrant |
|---|---|---|---|
| `skar_kontroll.py` | | | "gamla_stan: 31 av 31 kontroller ok; packarna nav 0.55 MB, mark 1.60 MB, listorna 4.38 MB"; "skeppsholmen: 30 av 30 kontroller ok; packarna nav 0.39 MB, mark 0.78 MB, listorna 0.19 MB"; "innerstaden: 46 av 46 kontroller ok; packarna nav 0.93 MB, mark 2.37 MB, listorna 4.57 MB" |
| `skyddsnat` | av | `6e4973eebf7a` | "6 av 6 kontroller gick igenom på 121 s" |
| `skyddsnat` | av | `8112694eb09e` | körning 1 (last 20): "5 av 6 kontroller gick igenom på 140 s", felet `FEL  profil      39 s  inget utfall`; körning 2 (last 45): "6 av 6 kontroller gick igenom på 159 s" |
| `oppet` | av | `6e4973eebf7a` | "452 av 452 kontroller, 753 s" |
| `skyddsnat_bitar` (`VAXLAR='&bitar=1&fonster=640'`) | på | `6e4973eebf7a` | "5 av 6 kontroller gick igenom på 136 s", felet `FEL  genomspel   58 s  1 av 2 i en följd (58 s)` |
| `skyddsnat_bitar` | på | `8112694eb09e` | körning 1 (last 36): "5 av 6 kontroller gick igenom på 148 s", felet `FEL  profil      60 s  inget utfall`, genomspelet `ok   genomspel   49 s  5 av 5 i en följd (52 s, 60 s, 12 s, 87 s, 76 s)`; körning 2 (last 15): "5 av 6 kontroller gick igenom på 220 s", felet `FEL  profil      38 s (+98 s i kö)  inget utfall`; körning 3 (last 3,6): "5 av 6 kontroller gick igenom på 198 s", felet `FEL  profil      43 s (+50 s i kö)  inget utfall`, genomspelet 5 av 5 i båda |
| `oppet_bitar` (`EXTRA='&bitar=1&fonster=640'`) | på | `6e4973eebf7a` | "452 av 452 kontroller, 741 s" |
| `varld` (`SLOT_EXCLUSIVE=1`, last 19 till 25) | på | `6e4973eebf7a` | "varld_spel: 50 av 52 ok, 855 s" |

**Genomspelet med växeln på föll först, och felet låg i testets bot.** På `6e4973eebf7a`: "FEL  uppdrag 2: tiden slut i steg 1 (Led dem till Storkyrkoskolans ingång)". Boten i `src/tests/genomspel.mjs` räknar ett eget fält över hela ön ur `nav.full` och sparar det per mål; med ett tvingat litet fönster flyttar `nav.full`, och det sparade fältet lästes med fönstrets nya origo. Rättat i boten (fältet görs om när `nav.shiftGen` ändrats, och ett mål utanför fönstret söks från fönstrets kant). Inga krav i testet är ändrade, och utan växeln gör boten som förut. Efter rättningen: 5 av 5 uppdrag i en följd med växeln på, två körningar.

**Profilkontrollen är inte godkänd med växeln på.** På trädet `8112694eb09e` föll den i tre körningar av tre med växeln på, också när maskinen var lugn (last 3,6): `page.reload: Timeout 30000ms exceeded` på rad 76 i `src/tests/profil.mjs` (sidan laddas om mitt i uppdrag 3 och når inte "load" på 30 s). Med växeln av föll den en gång på samma träd ("inget utfall", loggen skrevs över innan jag läst den) och gick igenom en gång (26 av 26). På det förra trädet, vars spelkod är densamma, gick den igenom med växeln på (26 av 26, last 11) och av. **Orsaken är inte funnen.** Det kan vara att omladdningen med bitar tar längre tid än 30 s när platserna delas med andra (köerna 50 till 98 s i raderna ovan), eller något i bitarnas väg som håller sidan upptagen vid start från en sparad plats. Det finns alltså ingen körning med 6 av 6 med växeln på: på det första trädet föll genomspelet (botens fel), på det andra profilkontrollen.

**Domaren `varld`, de två felen, ordagrant:**
```
  bildtid: median 16.7 ms, 99:e percentilen 16.8 ms över 19636 bildrutor; utanför flyttarna 2 rutor över 50 ms, längsta 133 ms
  runt flyttarna (två rutor före till två efter): median 16.7 ms, längsta 66.7 ms; alla: 17 17 17 17 17 17 17 17 17 17 17 67 17 17 17 17 17 17 17 17 17 17 17 17 17 17 17 17 17 17 17 17 17 17 17 17 17 17 17 17 17 17 17 17
  flyttens eget arbete: 7.8 5.3 6.2 4.4 5.5 5.1 4.0 3.5 6.2 6.6 6.2 27.2 7.2 4.9 2.8 4.9 8.2 5.1 5.5 3.3 6.6 3.1 5.8 4.7 8.1 4.8 5.5 4.5 4.9 6.0 2.7 2.4 6.1 4.7 5.0 2.6 4.4 4.4 7.3 5.5 6.6 6.6 4.1 2.5 ms (navet 1.8 ms, marken 3.9 ms i snitt)
FEL  vandring: flyttens eget arbete ryms i en halv bildruta  längst 27.2 ms av 44, gränsen 8 ms
FEL  vandring: ingen flytt ger en bildruta över 50 ms  längsta 66.7 ms mot vandringens median 16.7 ms
```
En flytt av 44 tog 27,2 ms och gav en bildruta på 66,7 ms; de övriga 43 tog 2,4 till 8,2 ms och ingen av dem gav en bildruta över 17 ms. Maskinen var lastad (två bildrutor över 50 ms, längsta 133 ms, utan någon flytt i närheten), så körningen avgör inte om den långa flytten var flyttens eller maskinens. Gränserna sattes innan något var mätt och är inte flyttade. **Bildtiden vid en flytt är alltså inte godkänd.** Flyttens typiska arbete (5 ms, varav marken 3,9) ligger nära gränsen också på en lugn maskin (utforskande körning: längst 8,4 ms, ingen bildruta över 16,8 ms). Det som bör göras: packa upp de inkommande bitarna i förväg, en eller två per bildruta, och räkna markens ljus (`ambRect`) för dem innan flytten, så att flytten bara är minnesflytten; sedan samma domare på en maskin utan annan last.

**Resten av `varld` gick igenom** (50 kontroller): Gamla stan ur bitar ger samma navfönster, mask, ytor för de fyra gångbitarna, öns celler på 63 720 ställen, saker ("{"boxes":1905,"cells":33617,"left":8,"cuts":7}"), folkets vägpunkter (4253/1924/36) och gömställen (287) som utan bitar, både med hela ön i fönstret och med fönstret 640 m; marken, husnivån och trottoarkanten inom 150 m från henne inom 0,1 mm; en flytt syns inte i bilden (Slottsbacken: 32 bildpunkter av 921 600 skiljer mot 4 mellan två ritningar av samma bildruta, i den utforskande körningen); heapen med bitar ligger 17 till 66 MB **under** heapen utan vid varje prov ("skillnad med bitar mot utan vid varje prov: -64 -51 -66 -45 -43 -56 -17 MB"); 2 436 m vandring med 45 flyttar, pappersspåret ledde fram över 6 flyttar, dinosaurier (8 levande, 2 inom 120 m) och folk (19 av 36 gick) efter sista flytten, inga sidfel; världen: "område innerstaden: gamla_stan + skeppsholmen, 184 delar, bitar -6..18 x -6..7", inga uppdrag, hopp till Skeppsholmen ("4 delar inom 60 m: skeppsholmen:t15_-1 ..."), marken 2,20 m över vattnet, hopp tillbaka, inga sidfel.

**Två kontroller i domaren ändrades efter att jag sett data, och det ska sägas:** (1) minnets kontroll jämförde först tillväxten från start och föll med 41 MB mot gränsen 40, eftersom starten ligger 60 MB lägre med bitar; den jämför nu nivåerna prov för prov. (2) markens jämförelse i det lilla fönstret var först en hash och föll på sista siffran i flyttalen (ett fönster med annat origo avrundar olika); den jämför nu värdena inom 0,1 mm. Samma jämförelse hittade ett riktigt fel som rättades: bitar utanför världens utsträckning gav höjden 0 i stället för världens kant (upp till 8,3 m fel utanför ön).

**Ändrat i filer som inte är mina från början:** `web/src/tests/genomspel.mjs` (botens fält, ovan); `web/scripts/skyddsnat.mjs` (`VAXLAR`: växlar på varje kontrolls sida); `web/src/tests/profil.mjs`, `web/scripts/sido_bilder.mjs`, `web/scripts/oppet_spel.mjs` (lägger `EXTRA` till sidans adress). Inga krav ändrade i någon av dem.

### Vad jag såg i bilderna (`blender/cache/varld/`, fönstret tvingat till 640 m)

Tittade på med egna ögon; utforskande körningar på ocommittad kod före domarna, samma kod som sedan committades, och domaren `varld` skrev om dem på det committade trädet.

- **`vandring_flytt_0.png` till `vandring_flytt_3.png`, `vandring_90_slut.png`** (Gamla stan på bitar, fönstret 640 m, före och efter de första flyttarna och efter 2,4 km): gator, fasader, kullersten, skyltar, blomlådor, folk och uppdragsraden som vanligt. Jag ser inget som står fel, inga hål i marken och inga delar som saknas. Bilderna är tagna i trånga gator, så de visar inte det avlägsna.
- **`flytt_Slottsbacken_fore.png` och `_efter.png`** (samma bildruta före och efter att fönstret flyttats en bit under henne): jag ser ingen skillnad, och domaren räknar 32 bildpunkter av 921 600 som skiljer mot 4 mellan två ritningar av samma bildruta.
- **`varld_00_gamla_stan.png`** (världen, i en gränd i Gamla stan): husen, ljuset och marken är Gamla stans. **Fel som syns:** inga gatuskyltar och inget gatuliv (blomlådor, serveringar): i världen laddas varken `signs/` eller `dressing.json` (se Nästa steg 2). Ingen uppdragsrad, som beställt.
- **`varld_10_skeppsholmen.png`** (efter hoppet, på färjebryggan): bryggan, gräset, trädet och vattnet med kulissens stränder och Gröna Lund. **Fel som syns:** en svart tavla på två stolpar vid bryggan (troligen färjans tidtabell eller en skylt utan sin textur; jag har inte jämfört med samma plats utan världen), och ingen färja. Vattnet närmast är prickigt i ljusa streck; om det är som i det vanliga spelet vet jag inte.
- **`varld_12_skeppsholmen_mot_gamla_stan.png`** (västerut in över ön): gatan, de röda husen, det vita huset, staketen och träden. Ser rätt ut.
- **`varld_30_skeppsbron_mot_skeppsholmen.png`** (från Skeppsbron österut över vattnet): Skeppsholmen syns som silhuett: platta färgfält, svarta tak, mörka träd, mörk sockel mot vattnet. **Fel som syns:** silhuetten är grövre och mörkare än kulissens Skeppsholmen i det vanliga spelet (kulissens ö är bortskuren i världen och silhuetten står i dess ställe), ön ser platt ut (se Kända gränser: utanför fönstret lyfts silhuetten inte efter sin egen mark), och vattnet runt ön är ett mörkt prickigt fält.
- **`varld_11_skeppsholmen_gatt.png` och den första `varld_20_gamla_stan_igen.png`** togs efter en botvandring med kameran tryckt mot en vägg och säger ingenting; bilden efter hoppet tillbaka tas nu före vandringen.

### Overifierat och känt fel

- **Växeln på i ett riktigt spelpass för hand** är inte provat; allt är headless.
- **Avlägsna silhuetters höjd** med ett fönster mindre än världen: fel enligt koden, och det syns i `varld_30` som en platt ö. Inte rättat.
- **Världen saknar gatuliv och skyltar** (syns i bilderna). Inte rättat.
- **Väktaren, brontosaurierna och Kastellholmens saker finns inte i världen:** de hänger på områdets id (`skeppsholmen`) i `game/area.js`. Inte provat vad som ska gälla; beställningen säger bara dinosaurier och folk.
- **Dinosaurierna i världen** kommer ur Gamla stans zoner och fanns kring henne i Gamla stan (mätt: 5). Att regissören följer henne till en annan ö i världen är inte prövat, och Kims regel om inga jagande dinosaurier på Skeppsholmen är inte inbyggd i världen.
- **Packar som kommer sent** (värld över 48 MB): inte provat.
- **iPad och Safari:** inte provat. Fönstret laddar upp markens textur hel vid varje flytt (640 m: 1,6 MB, 1 024 m: 4 MB).
- **Minnet:** spelet växer cirka 800 MB i heap över 1,5 km vandring också med växeln av (mätt, utforskande körning). Det är inte bitarnas, men det är en fråga för en värld man går långt i.
- **Ett block i världen i spelet:** bara skärningen är provad (se nästa avsnitt), inte motorn.

### Nästa steg, i ordning

0. **Först:** varför `profil.mjs` inte når "load" efter omladdningen med växeln på (kör `EXTRA='&bitar=1&fonster=640' node src/tests/profil.mjs` ensam mot testservern och mät tiden för omladdningen med och utan växeln), och flytten spridd över bildrutor (uppackningen och `ambRect` i förväg) med domaren `varld` på en lugn maskin.
1. Avlägsna silhuetters höjd utanför fönstret (se Kända gränser): en grov höjd för hela världen, eller lyftet per hörn ur packarna när silhuetten laddas.
2. Gatulivet och skyltarna per område i världen (`dressing.js` och `signs.js` läser i dag en katalog per nivå; i världen behöver de gå per `level.parts`, som delarna och sakerna redan gör).
3. Listorna per bit ur `liv/` i stället för `varld.json` och områdenas hela filer, så att laddningen inte växer med världen.
4. Pröva ett block ur byggspåret (en katalog under `src_assets/innerstad/world/block_<bx>_<bz>/`) i uppsättningen `innerstaden`: adressen genom länken, sömmen mot Gamla stan vid Slussen, markens ägarregel.
5. Packar som kommer sent (världen över 48 MB) med en uppsättning som är stor nog.
6. Synligheten i världen: bakningen per handbyggt område där kameran står på dess mark.

## 6. Världen med block: sömmen vid Slussen (samordnarens besked 2027-01-01, efter att domarna startat)

Byggspåret har levererat `block_0_0`, `block_-1_0` och `block_0_1` som områdeskataloger under `src_assets/innerstad/world/`. Det här är vad som är mätt, vad som är bestämt och vad som är kvar. Ingenting av motorns del är byggt: domarna gick på trädet när beskedet kom, och en ändring under `web/` hade krävt alla fem domarna en gång till.

**Mätt (skärningen, inte motorn):** `python3 tools/innerstad/skar.py --set prov_slussen web/public/assets/city web/public/assets/regions/skeppsholmen src_assets/innerstad/world/block_0_0` gick igenom på 9,8 s: 3 områden, bitar -6..18 x -6..16, 463 navbitar, 575 markbitar, 12,04 MB; kontrollen svarade "prov_slussen: 61 av 61 kontroller ok". Blockets adress i indexet blev `/assets/world/block_0_0/` (genom länken). I de skurna etiketterna ligger Stortorget (-12, -3), Slussplan (160, 378), sömmens båda sidor (149,38, 429,62 och 431,88) och Götgatan vid z = 520, 650 och 1 000 i **samma gångyta** (yta 0 för hennes gångbit); Skeppsholmen är en annan (yta 29). Navets union hänger alltså ihop från Stortorget till Götgatan, som byggspåret mätte. Uppsättningen `prov_slussen` ligger kvar på disk; `innerstaden` är orörd (de två öarna), för domaren `varld` gick mot den.

**Samordnarens fyra punkter:**
1. **Gamla stan ritas inte inifrån ett block.** I `?varld=1` är varje område i uppsättningen en del av samma nivå: delarna strömmas efter avstånd oavsett område, och alla områdens silhuetter laddas. Mätt för de två öarna (bilderna ovan). Med blocket i uppsättningen bör Gamla stan synas från Slussen; **inte provat**.
2. **Gamla stans `boundary` är stängd i sömmen.** Bestämt: skärverktyget öppnar den, inte motorn. När `varld.json` slås ihop har verktyget unionens mask: en sträcka av ett områdes `boundary` tas bort (klipps) där unionens mask är gångbar på båda sidor om den. Motorn läser `varld.json` som förut. **Inte byggt.**
3. **Kulissen ritar sitt eget Södermalm på blockens mark.** Bestämt: i `?varld=1` ska den gamla kulissen vara av helt (i dag skärs bara områdenas konturer ur den, `game/area.js` `attachLevel`), och fjärrlagret kopplas in i dess ställe. Vad världen kan ge fjärrlagret i dag: `level.tiles` (varje del med `i`, `j` och `region`, alltså mängden bitar med detaljerade delar), `level.bits.index.extent` och `level.bits.index.regions`, och `nav.onShift` för fönstrets flyttar. **Inte byggt:** avstängningen av kulissen och en krok `level.coveredBits()`.
4. **`REGIONS.block_0_0` och genvägarna `gotgatan` och `sodermalm`:** behåll alla tre tills världen visar blocket och domaren går över sömmen. `REGIONS.block_0_0` är då sättet att se ett block ensamt; genvägarna ska sedan peka in i världen (en plats i världen är en koordinat: `level.ensureAt(x, z)` och ett hopp). När världen har sin egen väg in tas `REGIONS.block_0_0` bort. Mina ändringar i `region.js` ligger efter `DEFAULT_REGION` (`WORLD_REGION`, `startRegion`, `regionOf`, `regionAt`); byggspårets rader ligger före `FERRY_ROUTE`, så konflikten bör bli liten eller ingen.

**Trafikspåret** (`traffic.js`): det som gäller i fönstret är `groundAt`, `liftAt`, `curbAt` och navfönstret som i dag. Utanför fönstret svarar marken med fönstrets kant, så fordon ska hållas inom fönstret eller läsa höjden ur packarna (`level.bits.markBit(bx, bz)`). En cell var som helst i världen: `nav.cellAt(x, z)`. Beskedet om en flytt: `nav.onShift.push((nav) => ...)` (efter att fönstret flyttat; `nav.wbx`, `nav.wbz`, `nav.nx`, `nav.nz` är fönstret i bitar) och räknaren `nav.shiftGen`; navfönstrets egna flyttar är `nav.gen` som förut.

**Nästa bevis, i ordning** (vandringen Stortorget till Götgatan över sömmen i `?varld=1`):
1. Skär `innerstaden` med blocket: samma rad som ovan med `--set innerstaden`. Domaren `varld` kräver bara att minst två områden finns.
2. `skar.py`: öppna `boundary` i sömmar (punkt 2).
3. Motorn: sakerna läses bara för områden där indexet säger `things` (i dag frågar `loadBaked` varje område och får 404 för ett block); kulissen av i världen (punkt 3).
4. Domaren: en del `som` i `varld_spel.mjs` som går från Stortorget (-12, -3) till Götgatan (175, 650) med ett pappersspår, och prövar att delar ur båda områdena visas vid Slussen, att marken inte hoppar i sömmen (byggspåret: median 0,0 m i de delade cellerna) och att Gamla stan syns från blocket i en bild.
5. Sedan samma sak mot `block_-1_0` (sömmen x -230,6..-143,9, z 266,6..292,4) och `block_0_1`.

## 7. Gränssnittet för andra spår

Det här hålls stilla. Allt annat i `BitNav`, `Bitar` och `terrain.js` (fält som börjar med `_`, `nav.full`, `nav.shifts`, packarna) är motorns eget och får ändras.

| Vad | Hur | Vad som gäller |
|---|---|---|
| Delarna | `level.tiles[]`: `i`, `j` (biten, delen täcker x 64·i till 64·(i+1) och z likadant), `region` (områdets id), `id` (`t<i>_<j>`, bara unikt inom sitt område), `state`, `dist` (m från henne) | `state === 'shown'` betyder att delen ritas. Övriga lägen (`idle`, `loading`, `ready`, `failed`, `disposed`) är motorns |
| Indexets utsträckning | `level.bits.extent`: `{ i0, j0, i1, j1 }` i bitar, slutet utanför | Hela världen som har bitar. `level.bits.index.regions[]` har per område `id`, `base`, `order`, `nav { x0, z0, w, h }` (meter och celler på 0,25 m), `things`, `signs`, `dressing`, `pvs`, `houseLevels`, `manifest`, `block` |
| Områdena i nivån | `level.parts[]` (`id`, `base`, `index`, `manifest`) och `level.partAt(x, z)` | Bara i världen (`level.world`) |
| Besked om en flytt | `nav.onShift.push((nav) => { ... })` | Anropas efter att fönstret har flyttat, i samma bildruta. Fönstret är då `nav.wbx`, `nav.wbz` (första biten) och `nav.nx`, `nav.nz` (bitar) |
| Räknaren | `nav.shiftGen` | Ökar vid varje flytt av världens fönster, och när ett block som kom sent har lästs in. Den som håller något räknat ur fönstrets celler gör om det när talet har ändrats |
| En cell var som helst | `nav.cellAt(x, z)` | Maskens byte på platsen: ur fönstret om den ligger där, annars ur packarna (en liten läsare med minne för 48 bitar), 0 där världen inte har någon bit. Bitarna som i `nav.js` `BITS` (1 är hon) |
| Marken | `groundAt(x, z)`, `liftAt(x, y, z)`, `curbAt(x, z)` ur `terrain.js` | Rätt inom fönstret (från `nav.fx0`, `nav.fz0`, sidan `nav.nx * 64` och `nav.nz * 64` m). Utanför svarar de med fönstrets kant. En höjd utanför fönstret: `level.bits.markBit(bx, bz)` ger bitens `base`, `top` och `cover` (64 x 64) |
| Före ett hopp | `await level.ensureAt(x, z)` | Packarna kring platsen är inne när den är klar; nästa `recentre` ställer fönstret där |

Regler för den som bygger mot det: håll platser i meter i världens ram, inte i fönstrets celler, så behövs ingenting vid en flytt. Navfönstrets egna index (`nav.index`) byter mening när `nav.gen` ändras, som i dag. Fordon och annat som rör sig ska hållas inom fönstret eller läsa höjden ur `markBit`. Ingenting här finns utan `?bitar=1` eller `?varld=1`: utan växel är `nav.onShift`, `nav.shiftGen` och `nav.cellAt` odefinierade och `level.bits` saknas.
