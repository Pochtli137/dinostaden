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

## Prova

```
cd web && npx vite --config src/tests/vite.test.config.mjs --port 5271 --strictPort --host 127.0.0.1
http://127.0.0.1:5271/?takflyg=1&shortcut=flygturen&hjalte=tjej
```

Genvägen börjar på Kastellets torn. I ett vanligt spel med `?takflyg=1` är det Ebbas äventyr Flygturen på Kastellholmen som har blivit längre. Flyg västerut över vattnet mot Gamla stan; guldtriangeln visar stjärnan på Börshusets tak vid Stortorget.

## Vad provet innehåller

### 1. Flygningen når Gamla stan

- Med växeln är Flygturens spel `takflyg` i stället för `flygtur` (`web/src/minigames/takflyg.js` ärver `flygtur.js`; `web/src/sido/index.js` byter namnet). Tornet, starten, styrningen, kameran och landningen på tornet är Flygturens egna.
- Golvet och gränsen kommer ur båda öarnas bakade höjdkartor, hopsatta vid x 450 mitt i Strömmen (`web/src/takflyg/falt.js`, rattarna i `TAKFALT`). Gränsen går 190 m utanför land runt alla tre öarna.
- Över Strömmen byggs den andra ön under henne (`web/src/takflyg/index.js` `swap`): flyger hon västerut förbi x 430 byggs Gamla stan, österut förbi x 470 byggs Skeppsholmen. Flygningen går vidare under tiden; tills ön står vänder flygödlan tillbaka över vattnet vid x 385 och x 500.
- Flygningen är ett minispel i ett äventyr på Skeppsholmen, och det rivs med ön. `TakflygHost` (`W.takflyg`, skapas bara med växeln) bär flygningen över bytet och lämnar tillbaka den till äventyret när Skeppsholmen står igen, så att landningen på tornet, spelets stjärnor och Ebba är som förut.

### 2. Anfall i luften

Flygödlor, inte dinosaurier på marken: samma figur som över färjan, mindre (7,3 m mellan vingspetsarna mot 11,55 m för den hon rider) och mörkröd (`web/src/takflyg/anfall.js`, rattarna i `ANFALL`).

- Bara över Gamla stan (väster om x 410), aldrig över Skeppsholmen, Kastellholmen eller vattnet däremellan. En i taget. Den första 5 till 9 s efter att hon kommit in över ön, sedan 20 till 30 s efter att den förra flugit iväg, och ingen de första 8 s efter att hon lyft från ett tak.
- Den syns och hörs i förväg: den kommer in i bild 100 m bort och korsar hennes väg med ett skrin (2,6 s), svänger in mot henne med ett skrin till (1,3 s) och dyker sedan mot den plats där hon är om hon flyger rakt fram (2,6 s). Den har en egen skugga på taken.
- Den följer inte en sväng: svänger hon medan den dyker missar den. Den följer aldrig upp eller ner: dyker eller stiger hon 4,5 m missar den också. Flyger hon rakt fram når den henne.
- När den når henne: bilden blinkar rött och skakar som när hon blir biten på gatan (`G.hurtFlash`, ljudet `hero_hurt`), flygödlan kränger en sekund, tappar höjd och glider själv ner till närmaste tak och landar. Hälsan rörs inte, stjärnan är kvar, ingen svart bild. På taket kommer ingen åt henne.
- Inga vapen, ingen dör, inget blod.

### 3. Landa och gå på tak

Flygödlan sätter sig på ett tak på tre sätt, alla med samma landning som på tornet (flygödlan flyger själv, raden säger "Hon landar själv. Håll i dig!", efter en träff "Hon landar på ett tak. Håll i dig!"):

- nära stjärnan (75 m): den tar över och landar 14 till 30 m från stjärnan på samma tak;
- när hon håller spaken neråt så lågt den flyger (0,6 s) över ett tak där den får plats;
- när en anfallare har nått henne: närmaste tak inom 160 m.

På taket står hon bredvid flygödlan och spelet är det vanliga: hon går med samma tangenter och samma spak i sina vanliga farter, med kameran bakom sig (`web/src/game/camera/roof.js`; bilden klipper dit, för när kameran gled in från flygningens kamera gick den genom flygödlans huvud). Reglerna (`web/src/roofs.js`, rattarna i `ROOF`): hon går på tak under 56 grader och glider nerför brantare, tar ett steg på högst 0,7 m upp och 0,8 m ner, och takfoten är en vägg. Inga hopp och inga stuprör. Flygödlan väntar hopfälld och vänder sig mot det håll där det är fritt att lyfta. Vid den visas E (med finger: knappen som sidouppdragen använder, med ordet "Flyg"), och då sitter hon på ryggen och den lyfter. Ingen ny ruta.

### 4. Ett uppdrag på taken

En guldstjärna på **Börshusets tak vid Stortorget** (10, -33, 33,7 m över havet). Raden säger "Stjärnan: Börshusets tak, vid Stortorget", flygödlan landar på taket, raden säger "Gå till stjärnan", hon går dit och tar den, raden säger "Du har stjärnan! Flyg hem till tornet". Inga nya röster, inga nya figurer. Platserna står i `TAKFLYG.STARS`; fler riktiga platser läggs till där.

## Provets egen flygning, mätt

Mätt med `web/scripts/takflyg_fart.mjs` på det byggda provet (`SLOT_EXCLUSIVE=1`, nätström, 1280 x 720, en Mac, processorn bromsad 4 gånger; siffrorna i `blender/cache/takflyg/fart_prov.json`). Processortid per bildruta, median och 95:e percentilen:

| Var | Bromsad 4 gånger | Obromsad | Ritanrop, median |
|---|---|---|---|
| Över Strömmen medan Gamla stan byggs | 13,5 ms (p95 16,6) | | 352 |
| In över Skeppsbron på 55 m | 37,6 ms (p95 43,2) | 12,7 ms | 1779 |
| Längs Västerlånggatan på 50 m | 44,6 ms (p95 52,8) | 12,8 ms | 1779 |
| Lågt över taken vid Österlånggatan | 45,0 ms (p95 51,9) | 13,0 ms | 1774 |
| In över Skeppsbron med en anfallare | 56,8 ms (p95 65,6) | | 2522 |
| Till fots på Börshusets tak, vyn panoreras | 41,1 ms (p95 51,8) | | 1382 |
| Jämförelse: Flygturen över Skeppsholmen | 22,9 ms | | 493 |

- **Mätt:** bromsat ligger provets flygning över Gamla stan på 38 till 57 ms per bildruta, det vill säga 15 till 20 bilder i sekunden, mot Flygturens 22,9 ms. Obromsat håller den 60 bilder i sekunden utan en enda bildruta över 33 ms. Raden med anfallaren mättes sist, med fler delar av ön laddade (41 mot 24): skillnaden mot raden utan anfallare är mest det, inte anfallaren (antaget av ritanropen).
- **Mätt:** bytet i luften tog bromsat 6,5 s (obromsat 2,2 till 2,6 s i domarens körningar). Längsta bildrutan under bytet var 0,73 s, och 15 bildrutor tog över 50 ms. Hon hann till x 360 innan ön stod; flygödlan hölls kvar över vattnet av spärren vid kajen och flög vidare när ön var klar.
- **Antaget:** en riktig iPad är inte mätt. Bromsningen är en ersättning, och siffrorna säger att flygningen över Gamla stan behöver luftens egen detaljnivå (Steg 0) för att gå jämnt där.

## Domarna

Körda genom `web/scripts/domare.sh` mot committad kod, webbträdet `e658d21ff35d` (svaren ligger i huvudkatalogens `blender/cache/domare/e658d21ff35d/`). Svaren ordagrant:

| Domare | Kommando | Svar | `main` (`1dc200e780a1`) |
|---|---|---|---|
| `takflyg_tangent` | `node scripts/takflyg_spel.mjs` | "41 av 41", "inga sidfel" | finns inte |
| `takflyg_pek` | `env PEK=1 node scripts/takflyg_spel.mjs` | "41 av 41", "inga sidfel" | finns inte |
| `takflyg_realtid` | `env REALTID=1 node scripts/takflyg_spel.mjs` | "41 av 41", "inga sidfel", "väggklocka 234 s, realtid" | finns inte |
| `kastell` | `node scripts/kastell_spel.mjs` | "101 av 101", "inga sidfel" | "101 av 101" |
| `kastell_pek` | `env PEK=1 node scripts/kastell_spel.mjs` | "103 av 103", "inga sidfel" | "103 av 103" |
| `flygodlor` | `node scripts/flygodlor_spel.mjs` | "flygödlorna (tangenter): 28 av 28", "inga sidfel" | "28 av 28" |
| `skyddsnat` | `node scripts/skyddsnat.mjs --url {URL}` | "6 av 6 kontroller gick igenom på 124 s" | 5 av 6, 6 av 6 och 6 av 6 (tre körningar; `profil` är brusig där) |

Domaren `takflyg_spel.mjs` spelar hela kedjan: tornet, över vattnet, Gamla stan byggs i luften, en anfallare som kommer av sig själv och undviks med en sväng, en som undviks med ett dyk, landningen vid stjärnan, till fots till stjärnan, tillbaka till flygödlan, upp igen, en anfallare som når henne, nödlandningen, upp igen, hem över vattnet, Skeppsholmen byggs igen, landningen på tornet och Ebba. Anfallare två och tre kallas fram med testkroken `anfall.now()` (den första kommer av sig själv), och över Gamla stan styr domaren efter spelets egen bot och håller höjden själv. Ur körningen i realtid: "anfallen: 1: miss, sedd 103.0 m bort, närmast 22.0 m, 2 skrin; 2: miss, sedd 103.1 m bort, närmast 11.4 m, 2 skrin; 3: hit, sedd 103.1 m bort, närmast 4.2 m, 2 skrin" och "byten: gamla_stan 2211 ms; skeppsholmen 1621 ms".

Varje domare är körd en gång på det här trädet. På det förra trädet (`9b4dc3556d21`, samma spelkod utom kamerans klipp på taket) gav de sex domarna utom realtidskörningen samma svar, med skyddsnätet 6 av 6 på 125 s.

**Sett i bild, i realtid** (`blender/cache/takflyg/kim_takflyg.png`, 16 bildrutor ur domarens körning i realtid, och bildserierna i `blender/cache/takflyg/serie/`): anfallet läses (en röd flygödla kommer in från sidan, korsar, svänger in och dyker; vid träffen blir bilden röd och den röda är rakt framför henne), nödlandningen läses (flygödlan kränger, sjunker, bromsar med vingarna och sätter sig på en nock), starten från taket går fritt över husen, och Börshusets tak med stjärnan läses som ett tak med utsikt. Det som ser dåligt ut står under Vad som ser fel ut.

Titeln "UPPDRAG 1 AV 7, ÄGGEN" i bladets första bildruta hör till genvägen `?shortcut=flygturen`: den visas likadant utan växeln (mätt: `__game.titles()` ger samma enda titel med och utan `takflyg=1`).

## Val som agenten har gjort åt Kim

| Val | Varför | Ratt |
|---|---|---|
| Anfallarna är flygödlor, inte "dinosar" | bara de kan vara i luften, och figuren finns | `ANFALL` |
| Träffad betyder nödlandning på närmaste tak, inget förloras | samma ton som resten: ingen dör, ingen svart bild | `TAKFLYG.WOBBLE_S`, `NEAR_R` |
| Hälsan rörs inte av en träff | hälsan hör till gatans spel; en träff i luften kostar tid, inte liv | `takflyg/index.js` `hurt` |
| Flygödlan landar själv, hon styr aldrig ner den för hand | som på tornet; ett barn med en tumme kan inte sätta ner den på ett tak | `TAKFLYG.STAR_LAND_R`, `LOW_S` |
| På taket är spelet det vanliga, inte minispelet | reglerna för att gå finns redan; flygödlan är inte ett fordon i provet | se Fullt bygge |
| Gatans spel väntar medan hon är i luften och på taken | annars jagas en osynlig hjälte på gatan under flygningen | se nedan |
| Stjärnan ligger på Börshuset | en riktig plats, mitt på ön, med ett stort tak att gå på | `TAKFLYG.STARS` |
| Taken är bakade för hela ön | 1,43 MB med gzip; då går det att landa var som helst där det är plant | `tak_baka.mjs` |
| Steget hon tar på tak är 0,7 m (hustaksarbetet hade 0,5 och ett hopp) | utan hopp kom hon inte över kanten mellan Börshusets takfall och dess platta topp (0,5 till 0,6 m) | `ROOF.STEP` |

## Vad som händer med spelet på marken

- Områdets uppdrag står stilla och säger inte sitt namn över bilden medan flygningen pågår. Regissören skickar inga dinosaurier, och de som rundan börjar med tas bort när ön byggs under henne. Folket går på gatorna som vanligt.
- På taket: ingen dinosaurie ser henne eller biter (`hero.aloft`), dörrar, fordon, samtal och blastern är av, rummen under henne räknas inte som att hon är inne. Sidouppdragens trianglar över folk på gatan visas inte (de lyste igenom taket under henne).
- Lämnar hon flygningen över Gamla stan (krysset eller Escape) står hon på Skeppsbron och gatans spel går vidare.
- **Kostnad:** ett område som byggs om börjar sitt pågående uppdrag från uppdragets början, som när man tar färjan. Flyger hon till Gamla stan och hem igen mitt i ett av gårdens uppdrag börjar det uppdraget om. Utan växeln rör Flygturen inte gårdens dag.

## Vad som ser fel ut och vad som inte är gjort

- **Takytorna på nära håll är platta färgade ytor** utan tegel eller plåt (sett: `blender/cache/takflyg/kim_takflyg.png`, bilderna på Börshusets tak). Inte åtgärdat. En åtgärd kräver takmaterial i stadens bygge: en kaklad textur per takslag (tegel, plåt, koppar) med normalkarta, lagd på takens ytor i `tools/slice`, och nockar och takfot som geometri där man går.
- **Gamla stan är grova block tills delarna har laddats** (sett: `blender/cache/takflyg/byte_i_flygningen.png`, bromsat 4 gånger). När bytet är klart står bara de fyra delarna närmast Skeppsbron; resten av ön är färgade lådor på en brun platta och blir riktiga hus del för del medan hon flyger in. På en snabb Mac hinner det mesta laddas innan hon når kajen, på en långsam maskin flyger hon in över lådorna i flera sekunder. Att hålla kvar henne över vattnet tills allt är laddat prövades inte: det tog upp till en minut bromsat. Vägen runt är luftens detaljnivå (Steg 0): då finns en riktig, enkel bild av ön från första bildrutan. Ingen dimma.
- **Bildtiden:** 15 till 20 bilder i sekunden över Gamla stan på en bromsad Mac (se Provets egen flygning, mätt). En riktig iPad är inte mätt.
- **Flygödlans huvud hänger över henne** när hon just har stigit av (sett). Inte åtgärdat.
- **Anfallaren är liten i bilden** när den först syns på 100 m håll, omkring 50 bildpunkter bred i 1280 x 720 (sett). Skrinet bär varningen; mot himlen syns den, mot hustaken är den svårare att se.
- **Röken från nödblosset på Stortorget** (Gamla stans första uppdrag, som väntar) syns från luften och från Börshusets tak (sett).
- **Tangentraden längst ner** visar gatans tangenter också på taket (sikta, skjut, dörr, fasad), fast de inte gör något där (sett).
- **Håller hon spaken neråt mot stjärnans triangel på långt håll** landar flygödlan på ett tak på vägen, och då måste hon trycka Flyg igen (sett med spelets egen bot). Kan vara rätt eller fel; det är så "landa på hustak" fungerar i provet.
- Träffas hon där inget tak finns inom 160 m kränger flygödlan bara och flyger vidare.
- **Inte prövat:** Ebbas "en tur till" med växeln, att lämna flygningen mitt i ett byte av område, en riktig sparad profil, en riktig iPad (fingrarna är prövade med pekhändelser i en skrivbordswebbläsare).
- Bara en stjärnplats. Storkyrkans och Slottets tak är bakade och går att landa på men har inget uppdrag.

## Vad ett fullt bygge kräver, med flygödlan som fordon

1. **En detaljnivå för luften** (se Steg 0), annars håller inte bildtiden på iPad.
2. **Inget byte av område i luften.** Bytet tar 2 till 7 s, visar block och startar om områdets uppdrag. Ett fordon som korsar vattnet behöver att öarna finns samtidigt (i luftens detaljnivå) eller att ett område kan byggas om utan att dess uppdrag börjar om.
3. **Flygödlan som en sak i världen**, som cykeln (`web/src/bike.js`): hon stiger på och av var som helst där den får plats, den står kvar där hon lämnade den och sparas. I provet är flygningen ett minispel med egen kamera och egen styrning som lånar ut henne till det vanliga spelet på taket.
4. **Höjd i hela spelet:** uppdragens motor, markörerna, folket, kameran mot väggar, blastern och sparningen räknar i dag med att hon står på marken. Provet har lagt höjden i hjälten (`hero.alt`) och stängt av resten på taket.
5. **Takytor som tål att ses nära** (se ovan) och tak som är byggda för att gå på: i dag är de vad stadens modell råkar ha.
6. **Uppdrag på taken** i uppdragens egen form, med figurer och röster, på riktiga platser.
7. **Ett beslut om regeln** "Ingen flygning över riktiga Stockholm" (`CLAUDE.md`): provet flyger över Gamla stan.

## Koden

| Fil | Vad |
|---|---|
| `web/src/minigames/takflyg.js` | flygningen över tre öar: bytet, stjärnan på taket, landningarna, starten från ett tak; rattarna i `TAKFLYG` |
| `web/src/takflyg/index.js` | `TakflygHost`: bär flygningen över bytet av område, taket som vanligt spel, E och knappen; rattarna i `TAKHOST` |
| `web/src/takflyg/falt.js` | golv och gräns ur båda öarnas höjdkartor; `TAKFALT` |
| `web/src/takflyg/anfall.js` | anfallarna; `ANFALL` |
| `web/src/roofs.js`, `web/src/game/camera/roof.js` | taken som golv och kameran på taket; `ROOF`, `RC` |
| `web/scripts/tak_baka.mjs`, `tak_karta.mjs`, `flyghojd_bake.mjs` | bakningarna; **baka om efter varje ombyggnad av Gamla stans delar** |
| `web/scripts/takflyg_spel.mjs` | domaren: hela kedjan med tangenter och med fingrar (`PEK=1`) |
| `web/scripts/takflyg_matt.mjs`, `takflyg_fart.mjs` | mätningarna i steg 0, och bildtiden i provets egen flygning |
| `tools/takflyg_blad.py` | bladet till Kim ur domarens bilder (`REALTID=1`): `blender/cache/takflyg/kim_takflyg.png` |

Krokar i delad kod, alla utan verkan utan växeln: `game/boot.js` (skapar `W.takflyg`), `game/update.js` (bildrutan är flygningens när den bär den; taket), `game/area.js` (siluetten), `game/hooks.js` (snabbläget väntar på bytet), `game/camera/index.js`, `game/touch.js`, `game/input.js`, `sido/index.js`, `hero.js` (`alt`, `rise`, `aloft`), `dinos.js`, `level.js`, `bike.js`.
