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
| `?varld=1` | området `innerstaden` (`region.js` `WORLD_REGION`): bituppsättningen `bitar/innerstaden/`, unionen av alla områdeskataloger verktyget fått (öarna och blocken). Den gamla kulissen av, lagret för långt håll på. Inga uppdrag och ingen gård; färjan går; dinosaurier och folk på, utom att inget jagar på Skeppsholmen |
| `?fjarr=0` | världen utan lagret för långt håll: då laddas områdenas egna silhuetter som förut, och kulissen är av ändå |

Världen är vad indexet säger: `index.json` räknar upp områdena med deras kataloger, och motorn har ingen egen lista (`WORLD_REGION` är bara uppsättningens namn och att den är en värld). Ett block som kommer senare skärs in i uppsättningen och syns nästa gång sidan laddas.

**I världen** (`CityLevel` med `world`): nivåfilen är `varld.json`; varje område i indexet blir en del av nivån (`level.parts`, med indexets post i `part.index`) med eget manifest, egen laddare (delade texturer ur områdets katalog), egen skala för ljuskartorna och egna spegelmaterial; varje del (tile) vet sitt område, så två områden får ha delar med samma id (Gamla stan och `block_0_0` har båda `t2_6` vid Slussen). `level.partAt(x, z)` säger vilket områdes ruta en plats ligger i, det första i indexets ordning.

- **Saker** (`things.json`) hämtas bara för områden där indexet säger `things` (blocken har ingen: förut frågade motorn och fick 404).
- **Gatumöbler och skyltar** byggs per område som har dem (`game/area.js`: `loadDressing` och `loadSigns` går över `level.parts`, varje `Dressing` och `Signs` får områdets egna delar och katalog, och spelet håller dem som en: `Several`). Gamla stan har båda; blockens `dressing.json` och `sidewalks.json` är i dag tomma skal med bara trottoarkantens fält, så där byggs ingenting (`dressing.js` tål nu ett skal utan texturer). Skeppsholmen har inga.
- **Inget jagar på Skeppsholmen** (Kims stående beslut): `WORLD_REGION.quiet = ['skeppsholmen']`. Regissören får inte ställa ett djur på en plats i ett tyst område och ingenting alls medan hon står i ett (`game/area.js` `regionDrama`, regissörens `spawn`), och zonerna väcker inget medan hon står där (`game/animals.js` `activateZones`). Skeppsholmen har inga egna zoner. Ett djur som redan jagar henne när hon kommer dit stoppas inte av regeln; i dag finns ingen väg dit till fots (bron går mot obyggt land), så fallet finns inte än. Brontosaurierna, väktaren och Kastellholmens äventyr är inte med i världen.
- **Färjan går i världen** (Kims stående beslut: den går hela tiden) och bär henne i samma värld, utan områdesbyte. Bryggan som gäller är den av ruttens två som ligger närmast henne (`pierHere` i `game/ferryflow.js`), båda bryggorna passas mot världens kajkant, tidtabellen går där, tavlan vid bryggan ritas, och överfarten frågar bara efter packarna kring den andra bryggan. Fönstret följer färjan i steg. Vid landstigningen börjar rundan om som i det vanliga spelet; sparandet rörs inte i världen. Simödlan och flygödlan vid färjan är inte med. Utan växel är allt som förut: för ett område med egen brygga är `pierHere()` områdets id.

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

Kort läge och nästa steg står också i `TODO.md` under Spår motor. Omgång 1 (2027-01-01 till eftermiddagen) byggde skärverktyget, motorn på bitar och den första världen med två öar. Omgång 2 (kvällen) står här: profilkontrollen, flytten, blocken och långt håll i världen, minnet och färjan.

- **Steg 0 till 2** (design, skärverktyg, motorn på bitar bakom `?bitar=1` och `?fonster=`): klart och dömt. Skyddsnätet med växeln på visar "6 av 6" i omgång 2.
- **Profilkontrollens omladdning (punkt 1): orsaken är inringad men inte funnen.** Sju fall under dagen. Vad som är visat: felet är inte bitarnas (tre av fallen i omgång 2 kom med växeln av eller både med och utan), det sitter inte i en viss omladdning (den första sex gånger, den utan nät en gång), testserverns beroendecache rördes inte, och sidan väntar inte på någon resurs från en annan värd. Sedan testet fick säga vad det väntade på (fallet 20:47 på träd `8064750d9244`): "omladdningen (A, omladdningen före Fortsätt) hängde efter 35 s: sidan huvudtråden svarar inte på 5 s; testservern: / 200 på 16 ms, /src/main.js 200 på 2 ms; 1 öppna förfrågningar: 30 s document". Det är alltså den gamla sidans huvudtråd som står still när omladdningen begärs. Servern och nätet är det inte. Alla fall kom när flera domare gick samtidigt (andra spårs, och 20:43 mina egna två världsdomare bredvid skyddsnätet, då båda skyddsnäten föll); kört för sig gick skyddsnätet igenom varje gång i omgång 2. Vad tråden gör är inte känt: sidan har ingen synkron nätfråga och bara en liten `pagehide`-lyssnare (`ryck.js`). En gissning, inte mätt: ett synkront anrop mot grafikkortet efter hoppet till kontrollpunkten (uppladdning eller programlänkning) som står i kö bakom de andra webbläsarnas arbete. Nästa fall skriver trådens stack (testet pausar sidan med Debugger.pause). Tidsgränsen är orörd och inget försöks om.
- **Flytten (punkt 2):** ombyggd och dömd, se Vad en flytt gör. Mätt ensam på maskinen med last 2,1: flyttens eget arbete 0,8 till 1,4 ms (förut 2,4 till 8,4 och en på 27,2), och ingen bildruta runt en flytt över 16,8 ms.
- **Blocken och långt håll i världen (punkt 3):** byggt och dömt: snittet av världen i ett kommando med gränsen öppnad i sömmarna, kulissen av, lagret in, saker bara där indexet säger, gatumöbler och skyltar per område, promenaderna över tre sömmar längs pappersspår.
- **Minnet (punkt 4):** två hållare funna och rättade, se nästa rubrik.
- **Världens utseende (punkt 5):** en vattenyta (kulissen är av och lagret ritar inget vatten), Skeppsholmens avlägsna gestalt kommer ur lagret, skyltar och gatumöbler finns, färjan går och bär henne, tavlan vid bryggan är ritad, inget jagar på Skeppsholmen. Uppdrag, sidouppdrag, väktaren, simödlan och flygödlan vid färjan och Kastellholmens äventyr är inte med i världen.
- **Gränssnittet för andra spår (punkt 6):** avsnitt 7.

### Världen med alla 59 block (2027-01-02, samordnaren)

Efter nattens bygge (`docs/innerstad-bygge.md`, Natten 2027-01-02) är världen skuren av de två öarna och alla 59 block: 61 områden, 12 180 delar.

| | Med fem områden (2027-01-01) | Med 61 områden |
|---|---|---|
| `skar.py --varld` | 27 s med tre block | 5 min 15 s |
| `varld.json` | 5,1 MB | 38,8 MB (11,2 MB över nätet från lagringen, brotli, mätt med curl); gatorna är 62 % av den |
| Snittets mapp `bitar/innerstaden` | 31 MB | 259 MB (nav 44 MB, mark 149 MB, listorna 38 MB) |
| Hela världen på lagringen | 251,5 MB, 3 923 filer | 2 100,6 MB, 27 907 filer |
| Till titelbilden med `?varld=1`, lokalt | inte mätt då | 8,5 och 9,4 s (två körningar); utan växeln 2,9 s |
| JS-minnet efter tvingad skräpsamling, åtta sekunder in i spelet | inte mätt så | 203 MB med `?varld=1`, 105 MB utan |

**Domarna på trädet `d2a22d611796`, mot det nya snittet:**

- `varld_som` (`DEL=lika,varld,som,farja BILDER=1`, 02:47, inte ensam): "varld_spel: 68 av 68 ok, 739 s". Ur den: "hon gick från Stortorget till Götgatan längs spåret  783 m på 123 s, 12 flyttar av fönstret", "marken hoppar inte under henne i blockkanten  257 steg, största steg i marken 0.03 m", "dinosaurier och folk vid Stortorget  14 dinosaurier inom 150 m, 17 människor inom 130 m" (fler djur än förut: antalen ändrades samma natt, `docs/regi.md`).
- `skar_kontroll.py --varld`: "innerstaden: 994 av 994 kontroller ok; packarna nav 44.38 MB, mark 148.90 MB, listorna 38.34 MB", 1 min 43 s.

**Tre saker som storleken visade:**

1. **Ett `NaN` i ett blocks `city.json` gjorde hela `varld.json` oläslig för en webbläsare.** Källan är rättad, snittet skriver nu strikt JSON eller stannar, och snittets domare läser varje JSON-fil strikt (`docs/innerstad-bygge.md`).
2. **Snittets domare klarade inte 59 block i minnet.** Den höll alla etikettbilder över hela utsträckningen på en gång (1,7 miljarder celler, 14 GB per etikett) och växlade 32 GB till disk utan att bli klar på 17 minuter. Den sätter nu ihop en etikett i taget ur packarna och jämför paren som ett tal per cell. Samma kontroll, samma svar för etikett 1 som den gamla hann skriva ("586 ytor, indexet säger 586, 586 par").
3. **`varld.json` läses i ett stycke vid start och har vuxit åtta gånger.** Det kostar omkring sex sekunder till titelbilden och omkring 100 MB minne på den här maskinen. Gatornas punkter (en per meter, med bredd) är 62 % av filen. Att dela den per block, som listorna redan är, är nästa steg om världen ska starta fort på en iPad. Inte gjort.

**Egna bilder ur tolv nya block** står i `docs/innerstad-bygge.md`. **Inte mätt:** en promenad långt in i de nya blocken (domarens promenader går över Slussen, längs Götgatan till Medborgarplatsen och in i blocket väster om Slussen), bildtid i de nya blocken, minnet efter en lång promenad, iPad.

### Minnet: vad som växte och varför (omgång 2)

Mätt i det vanliga spelet utan växlar, i verklig tid, efter tvingad skräpsamling (`varld_spel.mjs` delen `vad`, domaren `varld_vad` på träd `88704a5ca95b`): 792 MB vid start, 1 347 MB efter 509 m, 1 513 MB efter 1 010 m, 1 576 MB efter 1 510 m, sedan 1 578, 1 622 och 1 593 MB efter 2, 2,5 och 3 km, 1 601 MB efter 30 s stilla och 1 606 MB åter vid starten. Det planade alltså ut vid 1,6 GB, och det var kvarhållet, inte skräp som väntade: före samlingen låg högen 30 till 600 MB högre.

- **Vad det var:** V8:s egna objekt är 75 till 119 MB hela vägen. Resten är buffertarnas lagring, och den är geometriernas fält: 458 MB vid start (3 167 geometrier) och 1 196 MB när det planat ut (7 830 geometrier, samma tal i varje senare mätning). Av dem var 2 500 till 4 400 geometrier (435 till 706 MB) släppta med `dispose()` men kvar i minnet: näten i delar som strömningen hade släppt, utanför scenen. Talet 7 830 är hela öns delar en gång: varje del som någon gång laddats låg kvar.
- **Vad som höll dem, först:** högens egen bild (HeapProfiler, `VAD_HALL=520`) med tre släppta delars träd märkta. Kortaste kedjan från en rot gick genom `_pxRoot` i delens post i `level.tiles`: `tileBox` i `web/src/game/camera/proxy.js` (kamerans närmevärde för husen omkring henne) mindes vilken rot den hade räknat delens låda för genom att spara roten själv. `_dispose` i `city.js` nollar `t.root`, men minnet låg kvar. Rättat utan växel: minnet sparar rotens `id` (ett tal som three.js aldrig återanvänder).
- **Det räckte inte, och min första läsning var fel:** domaren `varld_vad` på träd `c6c8f2e34ab2` (bara kamerans minne rättat) gav samma tal som före: 786 MB vid start, 1 623 MB efter 1,5 km, 1 583 MB efter 3 km. Listan över vad som pekade på trädet var kapad vid tolv rader och fylld av barnens `parent`, så jag skrev "den enda" om en av två.
- **Vad som höll dem, sedan:** den andra sökningen (utan `parent`, varje hållare med sin egen kedja) visade posten per del i `PVS.cache` i `web/src/pvs.js` (`{ root, cell, hide: [nät], whole }`), som aldrig togs bort när delen släpptes. Posten tas nu bort när delen saknar rot; den byggs som förut när delen kommer tillbaka.
- **Varför det spelar roll för innerstaden:** på Gamla stan var taket hela ön, 1,6 GB. I världen finns ingen sådan gräns: med fem block är det 1 000 delar och med sexton över 3 000.
- **Efter båda rättningarna** (domaren `varld_vad` på träd `8064750d9244`): "i summa: 785 MB vid start, 1226 MB efter 1510 m, 1007 MB efter 3010 m, 1020 MB åter vid starten". Mätning för mätning 785, 1 008, 877, 1 226, 977, 1 102 och 1 007 MB, och 1 009 MB efter 30 s stilla. Högen följer nu delarna som är laddade (3 167 till 5 994 levande geometrier) i stället för att hålla hela ön: 1 007 MB efter 3 km mot förut 1 593. Kvar: 663 geometrier (95 MB) som är släppta men kvar i varje mätning från 500 m, samma antal hela vägen, alltså ingen tillväxt; vad som håller dem är inte undersökt. I världen är den bakade synligheten av, så där var kamerans minne den enda av de två.

**Ändrat i filer som inte är mina från början:** omgång 1: `web/src/tests/genomspel.mjs` (botens fält), `web/scripts/skyddsnat.mjs` (`VAXLAR`: växlar på varje kontrolls sida), `web/src/tests/profil.mjs`, `web/scripts/sido_bilder.mjs`, `web/scripts/oppet_spel.mjs` (lägger `EXTRA` till sidans adress). Omgång 2: `web/src/tests/profil.mjs` (omladdningarna säger vad de väntade på), `web/src/game/area.js`, `animals.js`, `render.js`, `hooks.js`, `ferryflow.js`, `round.js`, `update.js` och `camera/proxy.js`, `web/src/obstacles.js`, `occlusion.js`, `pvs.js`, `dressing.js` (världens områden, tystnaden på Skeppsholmen, lagret, färjan, minnet), `web/src/region.js` (`WORLD_REGION.quiet`, märket `dressing` på `block_0_0`). Inga krav ändrade i något test. `web/src/fjarr.js` är orörd.

**Egna kontroller ändrade efter att jag sett data** (sagt öppet): snittets kontroll av antalet gränsstycken byttes mot längden (kvar plus öppnat är områdenas) och en oberoende läsning av att inget kvarvarande stycke står mellan två områdens gångbara mark; vandringens tidskontroller räknas bara ensam på nätström med last under 8 och skrivs annars ut som "räknas inte"; ett steg på en bit direkt efter en förflyttning räknas som hopp och inte som tvingat steg (kontrollen "0 tvingade steg" föll först på det).

### Domarna, omgång 2

Genom `web/scripts/domare.sh` på committad kod; loggarna i `blender/cache/domare/<träd>/` i huvudkatalogen.

**Träd `88704a5ca95b` (commit `e5a06ac`):**

- `varld_vandring` (19:26, last 2,10, ensam om maskinens platser): "varld_spel: 15 av 15 ok, 455 s". "bildtid: median 16.7 ms, 99:e percentilen 16.8 ms över 19696 bildrutor; utanför flyttarna 1 rutor över 50 ms, längsta 67 ms", "runt flyttarna (två rutor före till två efter): median 16.7 ms, längsta 16.8 ms", "flyttens eget arbete: 0.8 till 1.4 ms (navet 0.8 ms, marken 0.3 ms i snitt)", "flyttarna: 45 steg, 1 hopp, 0 tvingade; bitar in per flytt: 10 (44 gånger); uppackade i flytten: 0 (44 gånger); uppackade i förväg 471", "en sen pack läses in några bitar per bildruta, och fönstret är detsamma efteråt: block 0,0: 32 bitar över 8 bildrutor, flest 4 i en ruta, masken lika, marken lika". Delen `tid`: "Slussen: med lagret median 16.7 ms (95:e 18.3), utan 16.7 ms (95:e 18.1)", "Skeppsbron: med lagret median 16.7 ms (95:e 18.7), utan 16.6 ms (95:e 18.4)", "Götgatan: med lagret median 16.7 ms (95:e 18.3), utan 16.6 ms (95:e 18.5)".
- `skyddsnat_bitar` (19:34, växlar `&bitar=1&fonster=640`): "6 av 6 kontroller gick igenom på 130 s" (smoke 17 av 17, kedja, profil 26 av 26, genomspel 5 av 5 i en följd, vyer 5 av 5, sido 115 av 115).
- `skyddsnat` (19:36, utan växlar, last 18): "5 av 6 kontroller gick igenom på 491 s": "FEL profil 52 s (+369 s i kö) inget utfall" (`page.reload: Timeout 30000ms exceeded` på `profil.mjs:138`, omladdningen utan nät), de övriga fem ok.
- `varld_som` (19:44, last 63, inte ensam): "varld_spel: 60 av 60 ok, 523 s" (delarna `lika` 27, `varld` 12, `som` 21). Ur `som`: "hon gick från Stortorget till Götgatan längs spåret: 783 m på 115 s, 12 flyttar av fönstret, utan spår 0 av 450 frågor, står på 170,647", "vid Slussen visas delar ur båda områdena: block_0_0, gamla_stan", "marken hoppar inte under henne i sömmen vid Slussen: 226 steg i sömmen, största steg i marken 0.01 m", "hon gick vidare från Götgatan till Medborgarplatsen, över blockkanten vid z 1 024: 635 m på 87 s, 11 flyttar, står på 152,1183", "största steg i marken 0.03 m", "hon gick från Gamla stan in i block_-1_0 längs spåret: 719 m på 98 s, 11 flyttar, står på -428,717", "lagret ritar ingenting där detaljerade delar visas: 0 av 57600 bildpunkter skiljer med lagret av" (Stortorget och Götgatan), "lagret för långt håll är på: bortre plan 7560 m, vattnet x 1.8, fjärran 62 av 62, nära 19 av 806, 0 misslyckade, 12.3 MB", "gatuskyltar och gatumöbler finns i världen vid Stortorget: 29 skyltnät, 148 möbelnät", "dinosaurier och folk vid Stortorget: 6 dinosaurier inom 150 m, 15 människor inom 130 m", "på Götgatan: 2 dinosaurier, 13 människor", "vid Medborgarplatsen: 0 dinosaurier inom 150 m, 14 människor inom 130 m" (utskrift, ingen kontroll), "på Skeppsholmen jagar ingenting: 0 dinosaurier på ön, 0 inom 150 m, regissörens ankomster 16 → 16", "sidan kastade inga fel".
- `varld_vad` (19:53): "varld_spel: 1 av 1 ok, 502 s"; talen står under Minnet ovan.

**Snittet av världen** (20:07, de fem färdiga blocken med manifest 19:37 till 19:55): "innerstaden: 7 områden, bitar -17..48 x -17..32, 30 block, 1403 navbitar, 3300 markbitar, etiketter {1: 556, 2: 579, 4: 50, 8: 33}, 31.24 MB, 30.2 s" och kontrollen "innerstaden: 129 av 129 kontroller ok; packarna nav 3.84 MB, mark 14.41 MB, listorna 7.95 MB".

**Träd `c6c8f2e34ab2` (commit `c02d1fb`: minnet rättat, färjan i världen, `innerstaden` med trafiken intagen, världen omskuren):**

- `fart_fjarr_pa` och `fart_fjarr_av` (20:09 och 20:10, last 1,7, ensam, processorn strypt fyra gånger, `VY=skeppsbron,slussen`, världen med och utan `&fjarr=0`): Skeppsbron "cpu p50 9.5, p95 16.3" med lagret mot "p50 8.7, p95 13.6" utan, ritanrop 262 mot 254; Slussen "p50 8.7, p95 12.5" mot "p50 7.8, p95 11.5", ritanrop 216 mot 184; "inga sidfel" i båda.
- `varld_vandring` (20:10, last 1,83, ensam): "varld_spel: 15 av 15 ok, 467 s". "bildtid: median 16.7 ms, 99:e percentilen 16.8 ms över 20303 bildrutor; utanför flyttarna 0 rutor över 50 ms, längsta 17 ms", "runt flyttarna (två rutor före till två efter): median 16.7 ms, längsta 16.8 ms", "flyttens eget arbete ryms i en halv bildruta: längst 1.4 ms av 44, gränsen 8 ms", "flyttarna: 45 steg, 1 hopp, 0 tvingade". Delen `tid`: "Slussen: med lagret median 16.7 ms (95:e 18.3), utan 16.7 ms (95:e 18.3)", "Skeppsbron: med lagret median 16.7 ms (95:e 18.5), utan 16.6 ms (95:e 18.8)", "Götgatan: med lagret median 16.7 ms (95:e 18.5), utan 16.6 ms (95:e 18.5)".
- `skyddsnat_bitar` (20:18, last 20): "6 av 6 kontroller gick igenom på 138 s". `skyddsnat` (20:21, utan växlar): "6 av 6 kontroller gick igenom på 120 s".
- `varld_som` (20:23, inte ensam, världen med sju områden): "varld_spel: 68 av 68 ok, 706 s" (`lika` 27, `varld` 12, `som` 21, `farja` 8). Ur `farja`: "färjan går efter tidtabell i världen, och tavlan vid bryggan närmast henne är ritad: fas docked, vid gamla_stan, här gamla_stan, trafik true, avgår om 26.8 s, tavlan "GÅ OMBORD|till Skeppsholmen|går|om 30 sek|27"", "hon går ombord vid Skeppsbron och stiger i land på Skeppsholmen i samma värld: 81 s, hon står på 1036,2 (skeppsholmen), 12 m från bryggan; fönstret 23 steg, 1 hopp, 0 tvingade", "efter överfarten jagar ingenting på Skeppsholmen: 0 dinosaurier på ön, 0 inom 150 m, 20 s efter landstigningen", "och tillbaka: ombord på Skeppsholmen, i land vid Skeppsbron: 80 s, hon står på 282,224 (gamla_stan), 12 m från bryggan; fönstret 23 steg, 0 hopp, 0 tvingade".
- `varld_trafik` (20:23, `&trafik=1` på varje sida, delen `som`): "varld_spel: 21 av 21 ok, 416 s", med "inga filer efterfrågades som inte finns" och "sidan kastade inga fel".
- `varld_vad` (20:23): "varld_spel: 1 av 1 ok, 510 s"; högen oförändrad (se Minnet).

**Träd `8064750d9244` (commit `4d09ebb`: synlighetens minne släpper en släppt del):**

- `varld_vad` (20:43): "varld_spel: 1 av 1 ok, 514 s"; talen under Minnet.
- `varld_lika` (20:43): "varld_spel: 27 av 27 ok, 44 s".
- `skyddsnat_bitar` och `skyddsnat` (20:43 till 20:48, körda samtidigt som de två domarna ovan, last 22): "4 av 6 kontroller gick igenom på 131 s" och "4 av 6 kontroller gick igenom på 142 s". Båda: "FEL smoke: 1 av 17 föll: områdenas valfria filer stämmer med region.js" ("block_0_0: terrain_houses.json finns, men området saknar märket houseLevels": byggaren började skriva filen 20:33) och "FEL profil: inget utfall" (omladdningen, se Läget).

**Träd `b784be90de1e` (commit `6d113c1`: märket `houseLevels` på `block_0_0`, och den hängda omladdningen säger var huvudtråden står):**

- `skyddsnat_bitar` (20:53, last 25, kört för sig): "6 av 6 kontroller gick igenom på 132 s". `skyddsnat` (utan växlar, direkt efter): "6 av 6 kontroller gick igenom på 128 s; loggarna i ../blende".
- Världens domare är inte körda om på de två sista träden. Skillnaden mot `c6c8f2e34ab2` är raden i `pvs.js` (synligheten är av i världen), märket i `region.js` och testernas utskrifter.

### Vad jag såg i bilderna, omgång 2 (`blender/cache/varld/som_*.png` och `farja_*.png`)

Tittade på med egna ögon, som kontaktark. Bilderna är från utforskande körningar på samma kod som sedan committades; domarna skrev om dem på de committade träden.

- **Stortorget** (`som_00`): kullersten, brunnen, fasader, butiksskyltar och blomlådor, som det vanliga spelet. Inga människor eller dinosaurier i just den bilden (domaren räknar 15 och 6 omkring henne).
- **Ut ur Gamla stan mot Slussen** (`som_vandring_gotgatan_04`, `_05`): Gamla stans vita hus med träportar närmast, asfalt, sedan Slussens gyllene däck med glasade väggar, ett trädäck och räcken. Södermalms hus bortom är lagrets: ljusa lådor med fönsterprickar. Marken är hel över sömmen, ingen kant och inget hål.
- **Götgatan** (`som_20`, `som_21` uppifrån, `som_vandring_gotgatan_07`): hon står på en grusremsa vid en mörkgrön vägg, gatan är stenlagd, till höger en brant med bergtextur och en grön remsa. **Fel som syns:** blockets hus är mycket mörkare än lagrets hus runt om (mörk oliv och tegel med svarta tak mot lagrets ljusa pasteller med orange tak), så gränsen mellan detaljerat och långt håll syns som ett mörkt kvarter i en ljus stad, tydligast uppifrån. Det är blockens material och ljus mot lagrets färger, inte motorns, men det är det första man ser.
- **Medborgarplatsen** (`som_30`, `som_vandring_medborgarplatsen_03`): asfalt med sprickor, långa mörka tegelfasader, ett högt hus längst bort. **Fel som syns:** ett svart träd (stam och krona mörka) och samma fasad upprepad långt.
- **Mot block_-1_0** (`som_40`, `som_vandring_block_-1_0_02`, `_03`): en gränd ut ur Gamla stan, sedan en gata med hus i gult, rött och grått och ett öppet stenlagt torg med gräs. I `_03` syns två dinosaurier på gatan framför henne, så de finns i blocket också för ögat.
- **Från blocket mot Gamla stan** (`som_50`) och **Slussen uppifrån** (`som_51` norrut, `som_52` söderut, `som_53`): Gamla stans detaljerade hus syns över vattnet från blocket, med lagrets stad bakom. **Fel som syns:** blockets mark vid Slussen är stora gräsytor med fyrkantiga vattenbassänger där det i verkligheten är kaj och slussränna; och söderut står ett ensamt mörkt detaljerat kvarter bland lagrets ljusa hus (samma fel som på Götgatan).
- **Skeppsbron österut** (`som_60`): Skeppsholmen ur lagret med gröna träd, röda och gula hus och kyrkans kupol, speglad i vattnet. Den mörka platta silhuetten och det prickiga vattnet från omgång 1 är borta. Längst till vänster står lagrets hus bleka i diset.
- **Utanför alla byggda block** (`som_61` norr om Gamla stan, `som_62` öster, `som_63` söder): lagrets stad som en modell: hus som lådor med tak, parker med enkla träd, broar som grå skivor. Sammanhängande, inga hål. En vit prickad linje i vattenbrynet i `som_61` och en liten vit form i vattnet i `som_62` kan jag inte förklara.
- **Skeppsholmen** (`som_70`, `som_71`, `farja_ut_4_i_land`): stigen, de röda husen, det vita huset och träden som i det vanliga spelet. I `som_71` (före färjan i världen) stod tavlan vid bryggan svart. I `farja_ut_5_tavlan_vid_bryggan` är den grön och säger "GÅ OMBORD till Gamla stan, går om 25 sek" med urtavlan, och färjan ligger vid bryggan.
- **Överfarten** (`farja_ut_1` till `_3`): hon står på däck, vattnet är en yta, stränderna omkring är lagrets med speglingar, och Skeppsholmens träd kommer närmare. Jag ser inget fel i dem. `farja_hem_4_i_land`: Skeppsbrons kullersten och Gamla stans fasader.
- **Inte tittat på:** kvällen med lagret, världen med `?fjarr=0`, blocken efter byggarens andra omgång (kantsten och trottoarer) och promenaden med trafiken på.

### Domarna, omgång 1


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

### Vad jag såg i bilderna, omgång 1 (`blender/cache/varld/`, fönstret tvingat till 640 m)

Tittade på med egna ögon; utforskande körningar på ocommittad kod före domarna, samma kod som sedan committades, och domaren `varld` skrev om dem på det committade trädet.

- **`vandring_flytt_0.png` till `vandring_flytt_3.png`, `vandring_90_slut.png`** (Gamla stan på bitar, fönstret 640 m, före och efter de första flyttarna och efter 2,4 km): gator, fasader, kullersten, skyltar, blomlådor, folk och uppdragsraden som vanligt. Jag ser inget som står fel, inga hål i marken och inga delar som saknas. Bilderna är tagna i trånga gator, så de visar inte det avlägsna.
- **`flytt_Slottsbacken_fore.png` och `_efter.png`** (samma bildruta före och efter att fönstret flyttats en bit under henne): jag ser ingen skillnad, och domaren räknar 32 bildpunkter av 921 600 som skiljer mot 4 mellan två ritningar av samma bildruta.
- **`varld_00_gamla_stan.png`** (världen, i en gränd i Gamla stan): husen, ljuset och marken är Gamla stans. **Fel som syns:** inga gatuskyltar och inget gatuliv (blomlådor, serveringar): i världen laddas varken `signs/` eller `dressing.json` (se Nästa steg 2). Ingen uppdragsrad, som beställt.
- **`varld_10_skeppsholmen.png`** (efter hoppet, på färjebryggan): bryggan, gräset, trädet och vattnet med kulissens stränder och Gröna Lund. **Fel som syns:** en svart tavla på två stolpar vid bryggan (troligen färjans tidtabell eller en skylt utan sin textur; jag har inte jämfört med samma plats utan världen), och ingen färja. Vattnet närmast är prickigt i ljusa streck; om det är som i det vanliga spelet vet jag inte.
- **`varld_12_skeppsholmen_mot_gamla_stan.png`** (västerut in över ön): gatan, de röda husen, det vita huset, staketen och träden. Ser rätt ut.
- **`varld_30_skeppsbron_mot_skeppsholmen.png`** (från Skeppsbron österut över vattnet): Skeppsholmen syns som silhuett: platta färgfält, svarta tak, mörka träd, mörk sockel mot vattnet. **Fel som syns:** silhuetten är grövre och mörkare än kulissens Skeppsholmen i det vanliga spelet (kulissens ö är bortskuren i världen och silhuetten står i dess ställe), ön ser platt ut (se Kända gränser: utanför fönstret lyfts silhuetten inte efter sin egen mark), och vattnet runt ön är ett mörkt prickigt fält.
- **`varld_11_skeppsholmen_gatt.png` och den första `varld_20_gamla_stan_igen.png`** togs efter en botvandring med kameran tryckt mot en vägg och säger ingenting; bilden efter hoppet tillbaka tas nu före vandringen.

### Overifierat och känt fel (efter omgång 2)

- **Profilkontrollens omladdning:** orsaken inte funnen (se Läget).
- **Lagrets kostnad på grafikkortet** är inte mätt (`fart.mjs` med `GPUTID=0`; verktyget säger självt att tidmätaren är opålitlig i Chrome på Metal). Mätt är processorns tid per bildruta, strypt fyra gånger, ensam med last 1,7 (träd `c6c8f2e34ab2`): Skeppsbron median 9,5 ms med lagret mot 8,7 utan (95:e 16,3 mot 13,6; 262 mot 254 ritanrop), Slussen 8,7 mot 7,8 ms (95:e 12,5 mot 11,5; 216 mot 184 ritanrop). Jämförelsen är lagret mot områdenas silhuetter (`?fjarr=0` laddar dem), inte lagret mot ingenting. Domarens del `tid` (median med och utan lagret) ligger på skärmens takt 16,7 ms och kan inte visa en kostnad under den.
- **Djupets upplösning** med det bortre planet på 7 560 m är inte granskad.
- **Kvällen med lagret** (`setEvening` anropas ur skymningen) är inte tittad på.
- **En ensam bildruta över 50 ms** under vandringen (67 ms, utanför flyttarna) är inte förklarad.
- **Blocken byts under mig:** domaren `varld_som` på träd `88704a5ca95b` gick medan byggaren skrev om blocken (block_-1_0 hade 241 delar när världen skars och 166 när domaren gick). Snittet gjordes om 20:07 av de fem färdiga blocken, och världens domare på träd `c6c8f2e34ab2` gick mot det. Byggaren har sedan byggt om alla fem blocken igen (manifest 20:33 till 20:48, Blender gick fortfarande 20:52), så snittet är gammalt igen och ska göras om när byggaren är klar (ett kommando, och kontrollen säger till). Blockens nya `terrain_houses.json` är inte med i det snittet.
- **Världen över 48 MB:** snittet är 31 MB med fem block och hålls helt i minnet. Med fler block går det över gränsen, och då kommer packar sent på riktigt. Den vägen är prövad bara genom att domaren säger att ett block kom sent.
- **Blockens gatumöbler:** blockens `dressing.json` och `sidewalks.json` var tomma skal när jag läste dem; byggaren skriver dem på riktigt sedan 19:37. Att de byggs och syns i världen är inte tittat på.
- **Trafiken i världen:** promenaderna över sömmarna med `&trafik=1` gick igenom (`varld_trafik`, 21 av 21, inga sidfel och inga saknade filer), men domaren läser inte trafikens eget läge: om fordon körde i blocken, och hur de tar fönstrets flytt, är inte tittat på. Vad världen ger trafiken står i avsnitt 7.
- **Ett djur som jagar henne när hon går ombord** följer inte med (rundan börjar om vid landstigningen, som i det vanliga spelet). Ett djur som jagar henne över en framtida bro till Skeppsholmen stoppas inte av regeln.
- **`REGIONS.block_0_0` och genvägarna `gotgatan` och `sodermalm`** är kvar som de var (märket `dressing` är satt). Att peka genvägarna in i världen är inte gjort.
- **Listorna läses hela** (`varld.json` och områdenas filer, 8 MB med fem block) och växer med världen; `liv/` per bit läses inte än.
- **Synligheten i världen** är ocklusionsfrågorna för alla delar; bakningen per handbyggt område används inte där.
- **iPad och Safari:** inte provat. Ett riktigt spelpass för hand i världen är inte gjort; allt är headless.

### Nästa steg, i ordning

1. Profilkontrollen: nästa fall läses ur testets egen utskrift; spara testserverns logg vid fel i `domare.sh`.
2. Listorna per bit ur `liv/` i stället för `varld.json` och områdenas hela filer.
3. Världen över 48 MB: packar som kommer sent över ett riktigt nät, och vad som hålls i minnet.
4. Blockens ljus och material mot lagrets färger (bygg- och fjärrspåren): det mörka kvarteret i den ljusa staden.
5. Genvägarna in i världen, och `REGIONS.block_0_0` bort när ingen längre behöver se ett block ensamt.
6. Synligheten i världen: bakningen per handbyggt område där kameran står på dess mark.
7. Kvällen och djupets upplösning med lagret, och världen på en riktig iPad.

## 6. Världen med block: sömmen vid Slussen (samordnarens besked 2027-01-01, efter att domarna startat)

**Läget efter omgång 2:** allt i det här avsnittet som står som inte byggt är byggt och dömt (snittet öppnar gränsen, kulissen är av, lagret är inne, sakerna läses där indexet säger, domarens del `som` går över tre sömmar). Texten nedan står kvar som den skrevs före bygget.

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
