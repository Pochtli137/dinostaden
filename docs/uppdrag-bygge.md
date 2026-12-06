# Uppdrag, fyrar och skymning: bygget (2026-10-29 kväll)

Byggt efter `docs/uppdrag.md` avsnitt 4, 5, 8, 10 och 11, av uppdragsagenten i workflowen `wf_a4843faa-b72`. Inget är ihopkopplat med `main.js` och inget är committat. Ihopkopplaren lägger in koden i avsnitt 7 nedan.

**Kort:** de nio uppdragen går att spela från Stortorget till båten vid Skeppsbron på testsidan `web/tests/uppdrag.html`, med fyrar i världen (strålkastare med rök, nödbloss, helikopter, båt, SOS-fönster, staty, radio, telefon, varm dörr, lykta), 14 nya ljud och en kväll som mörknar. En bot med teleport och odödlighet klarar alla nio, varje uppdrag går att dö i, börja om från sin kontrollpunkt och sedan klara, och helikoptern lyfter utan folket om ingen kommer med dem. Testet `web/tests/uppdrag.mjs` ger 20 av 20 både med regissörens ersättare och med den riktiga `director.js` (uppdrag 3 föll en gång av sex, se avsnitt 6).

Märkning: **mätt** (min körning), **tittat på** (bildrutor jag har sett), **oprovat**.

## 1. Filer

| Fil | Vad |
|---|---|
| `web/src/missions.js` | De nio uppdragen som data (`MISSIONS`), platserna ur nivåfilen (`places(level)`), körningen (`Missions`) och boten för `?uppdrag=test` (`missions.bot`) |
| `web/src/beacons.js` | Fyrarna (`Beacons`), tio sorter, och `loadMissionSfx(sound)` som laddar uppdragsljuden |
| `web/src/dusk.js` | Kvällen (`Dusk`): sol, himmel, exponering, ljuskartor, lyktor, strömavbrott |
| `web/tests/uppdrag.html` | Testsidan: hela ön, en styrd figur, tangenter för att hoppa mellan uppdrag |
| `web/tests/uppdrag-rig.js` | Ersättare för det andra bygger: regissören, `crowd.scripted` och följet, dinosauriernas `summon`, `scare`, `makeLeader`, `breach`. Används bara av testsidan |
| `web/tests/uppdrag.mjs` | Playwright-testet |
| `tools/audio/sfx/mission_sfx.py` | Ljuden: egen syntes, Kenneys träslag, `raptor_leader_call` ur spelets `raptor_call` |
| `web/public/assets/audio/sfx/mission_*.wav`, `manifest_uppdrag.json` | 14 ljudnamn, 21 filer, 5,0 MB |

## 2. Fyrarna (`beacons.js`)

Fem shaderprogram för alla fyrar tillsammans (rekvisita, glöd, ljusstråle, ljuspöl, partiklar), inga per fyr. **Mätt:** alla tio sorter i bild samtidigt gav 0 nya program. `beacons.warm(renderer, camera)` kompilerar dem vid laddningen. De två ljusen skapas i `main.js` med styrka 0 och flyttas bara: punktljuset går till det nödbloss som är närmast kameran, spotljuset till helikoptern och annars båten.

Nivåns ytor med ljuskarta tar inget realtidsljus (`level.js` skär bort det), så varje ljuspöl på gatan är en additiv dekal och varje synlig stråle en mesh. Ljusen lyser bara på figurerna.

| Sort | Vad | Ljud |
|---|---|---|
| `lamp` | Stativ med strålkastare och gult elverk. Dag: orange rökpelare, 40 partiklar. Från k 0,3: kon 0,35 till 1,6 m, 70 m hög, #DDEBFF, opacitet 0,10 / 0,35 / 0,45 efter avstånd, gungar ±3° på 0,1 Hz. Ljuspöl 2,5 m | `lamp_hum` inom 25 m |
| `flare` | Röd glöd som fladdrar 8 till 15 Hz, gnistor, låga, röd rök, ljuspöl, stickan krymper, sprakar de sista 10 s. Punktljuset med räckvidd 22 m | `flare_ignite`, `flare_burn` |
| `heli` | Enkel modell, rotorskiva, sökljus med stråle och pöl, röd och grön lanterna, vit blixt, damm under 12 m. `fly`, `hover`, `land`, `leave`, `aim`, `spool` | `heli_rotor`, `heli_flyby` |
| `boat` | Skrov, hytt med varma fönster, landgång, lanternor, däckets strålkastare, kölvatten. `dock` (med inglidning), `depart`, `horn` | `boat_engine`, `boat_horn` |
| `window` | Mörk ruta på andra våningen och en telefonlampa som blinkar ··· ––– ··· | `door_bang` inom 40 m |
| `statue` | Sockel 3 × 1,6 × 1,8 m, förenklad S:t Göran med draken, ljuspöl, två strålkastare och ett kallt sken runt ryttaren | |
| `radio` | Radio med antenn och blinkande röd lampa | `radio_static` inom 15 m |
| `phone` | Barnets telefon på trappan, en kall liten pöl | |
| `door` | Varmt gult i dörröppningen och en varm pöl på gatan: ett hus man kan gå in i | |
| `lantern` | Liten varm lykta över en dörr | |

**Avvikelser från designen, med skäl:**
- **Rökens stighastighet 1,8 m/s i stället för 1 m/s.** Med 1 m/s nådde pelaren cirka 25 m och syntes inte över taken från 200 m (bildruta). Med 1,8 m/s syns den (bildruta). Partiklarna tonas också långsammare uppåt.
- **Röken förvärms** när fyren läggs ut, så pelaren står där direkt (burken har "brunnit en stund").
- **Ljus och glorior behåller minst 3 px** på håll, så en lanterna på 200 m blir en punkt i stället för att försvinna.
- **Två sorter till, `door` och `lantern`.** Designens färgregel säger att varmt gult i en dörr betyder ett hus man kan gå in i. Uppdrag 2 (Slottsboden), 7 (Freden) och 3 (lyktan över kyrkporten) behöver den.
- **Ledaren står framför sockeln, inte på den.** Alla djur står på y = 0 i `dinos.js`.
- **Ljuden heter som i designen, filerna har prefixet `mission_`** och ligger i en egen manifest, eftersom `build.py` skriver om `manifest.json`.

## 3. Kvällen (`dusk.js`)

`set(k, s)`, `powerOut(x, z, r)`, `update(dt)`, `reset(k)`, `state()`. Solen `· (1 − k)^1,5` och varmare mot k 0,4, himlen mot (#2A3550, 0,35), himmel och dimma mot #1B2333, vattnets reflex ner, figurernas skuggfångare tonas med solen. Spelet skriver själv några av värdena (`applyVariantLight` vid fasadbyte, `indoorLight` varje ruta). `Dusk` minns vad den själv skrev senast, och hittar den något annat är det spelets nya bas. Därför ska `dusk.update` gå efter spelets ljuskod i rutan.

**Lyktorna:** `lanterns`-noden är en sammanslagen mesh per del. Varje lykta hittas som ett kluster av hörn (1 m-celler) och får attributet `aLan` (slump, mitt x, mitt z). Materialet `lampglass` får en kedjad `onBeforeCompile` som multiplicerar emissiven per lykta: tänd om slumptalet är under andelen tända (som stiger över 20 s när k passerar 0,45) och släckt innanför strömavbrottets växande cirkel (4 s). **Mätt:** 853 till 1 366 lyktor taggade beroende på vilka delar som var laddade. Alla `lampglass` delar ett program, nyckeln får tillägget `-lan`.

**Avvikelse från designen:** ljuskartorna går ner till 0,2 (väggar) och 0,07 (marken) och exponeringen till 0,5, i stället för 0,35 och 0,55. **Mätt:** med designens värden föll medelluminansen i bilden från 72 till 26 (sRGB) men bildrutan vid k 0,9 såg ut som en mulen dag. Gatstenen är bakad i full sol och bränns ut i AgX, så fyra gånger mindre ljus syntes knappt. **Tittat på:** med de nya värdena läses k 0,9 som blå timme. Den bakade solens skuggor ligger kvar på fasaderna, som designen varnade för (avsnitt 13).

## 4. Uppdragen (`missions.js`)

Platserna tas ur nivåfilen där den har dem: 16 platser ur `star_spots`, `interiors`, `streets` och kajkanten (`boundary`), 4 ur designen (helikopterplattan (80, −125), Storkyrkans gård (−15, −60), tornet (−25,9, 40, −80,4) och T. rex på Skeppsbron (265, 90)). Grändens övre och nedre ände, Prästgatans kontrollpunkt, Västerlånggatans patrullpunkter, Järntorgets mitt, Tullgrändens ändar och landgången räknas ur gatornas linjer och kajkanten. Kontrollpunkter och personer flyttas till närmaste gångbara ruta (rummens mittpunkter i Slottsboden, skolan och Freden låg i möbler, **mätt**).

Uppdragen följer tabellen i designens avsnitt 10.1. Det som är mitt eget:
- **Skärmen:** bara raden `#goal`. Längsta raden är 42 tecken (**mätt**). När helikoptern lyfter utan folket visas skälet på samma rad över skärmen Försök igen, ingen ny ruta.
- **Gömma sig (uppdrag 2):** avståndsregeln (bossen 60 m bort och lugn i 10 s) räknas först när bossen har varit inom 40 m eller jagat, eller efter 25 s. Annars klarades steget genom att springa iväg innan T. rex hann fram.
- **Bossar långt bort flyttas:** stadens nav är ett fönster på 320 m runt hjälten, och ett djur utanför kan inte gå. En boss som är mer än 110 m från där uppdraget vill ha den flyttas dit, utom synhåll (`relocate`). Utan det stod T. rex kvar vid Skeppsbron i uppdrag 3 (**mätt**).
- **Nya djur:** via regissörens `request('arrival', …)` (den riktiga `director.js` har den), `summon` skickar bara de som redan lever. Ledarens rop i uppdrag 5 och raptorerna från söder i uppdrag 9 använder `arrival`.
- **Belägringen i uppdrag 8:** triceratopsen vid 45 s och T. rex vid 75 s är belägringsgrupper med `breach: 'den-gyldene-freden'`, som `director.js` stöder.
- **Strömavbrottet:** gör regissören det (`request('power_out')` sant), gör uppdraget inget eget. Annars släcker `missions.js` själv.
- **Försök igen:** de som gått ombord på båten stannar ombord. Ett hopp (`start(i, 'jump')`, testerna och `?uppdrag=test`) börjar uppdraget som nytt.
- **`heroPose`:** `'pickup'` i 1 s när hon tänder blosset, ringer i klockan och tar radion. `main.js` lägger den på hjältens `pickup`.

## 5. Ljuden

| Namn | Källa | Längd |
|---|---|---|
| `lamp_hum`, `flare_burn`, `heli_rotor`, `boat_engine`, `radio_static` | egen syntes, loopar byggda cirkulärt (periodiskt brus, hela perioder) | 3 till 4 s |
| `flare_ignite`, `heli_flyby` (doppler), `boat_horn` (två toner i kvart), `power_down`, `radio_squelch` | egen syntes | 0,6 till 6 s |
| `door_bang`, `door_smash`, `facade_crumble` | egen syntes och Kenney Impact Sounds (CC0) | 1,4 till 3,2 s |
| `raptor_leader_call` | spelets `raptor_call` 5 halvtoner ner med varispeed, krediterna ärvs | 3 filer |

Normaliserade som `build.py` (BS.1770, sann topp under −1,2 dBTP). Licens per verk i `manifest_uppdrag.json`. **Mätt:** skarven i looparna ligger inom det vanliga steget mellan två sampel. **Tittat på:** spektrogrammen i `blender/cache/uppdrag_ljud_spektrogram.png`. **Oprovat:** ingen har lyssnat. `loadMissionSfx(sound)` registrerar dem genom ljudmotorns `registerBuffer` tills motorn läser manifesten själv.

**Krock att lösa:** regissörens agent har byggt egna `drama_door_smash` och `drama_facade_crumble` (`manifest_drama.json`). Ihopkopplaren väljer ett par och tar bort det andra. Mina heter som i designen (`door_smash`, `facade_crumble`).

## 6. Domarna

**Testet** (`cd web && node tests/uppdrag.mjs`, `DIRECTOR=real` för den riktiga regissören), **mätt** på M3 Max i headless Chrome:
- 20 av 20 med ersättaren i de fem senaste körningarna och 20 av 20 med `director.js` i en körning. Efter rättningen av uppdrag 9 (en flagga för ombordstigning som låg kvar mellan hoppen) föll uppdrag 3 en gång av sex körningar: T. rex nådde inte kyrkogården inom 360 s. Orsaken är inte hittad och felet har inte kommit tillbaka.
- Boten klarar uppdrag 1 till 9 på 244 s speltid (Nödblosset 47 s, Helikoptern 25 s, Klockan 39 s, Pharmarium 36 s, Draken, Radion och Barnet under 1 s var eftersom boten teleporterar, Källaren 90 s, Båten 6 s).
- Varje uppdrag: dör, resultatet blir `failed` med `hero_died`, Försök igen ställer henne på kontrollpunkten (under 1 m) på steg 0, och boten klarar sedan uppdraget.
- Uppdrag 4: står hon kvar på Västerlånggatan lyfter helikoptern efter 150 s med 0 ombord, och uppdraget misslyckas med "Helikoptern lyfte utan dem".
- Uppdrag 8: k 0,8, alla lyktor tända, strömavbrottet når 250 m.
- **Kostnaden** med alla tio sorter i bild på Stortorget vid k 0,7: +37 till +38 draw calls (512 till 549 med ersättaren, 628 till 666 med `director.js`), ms per ruta p50 +0,2, p95 −0,1 till +0,3 (tre mätningar), `beacons.update` 0,01 ms per ruta, 0 nya shaderprogram.

**Bildrutor tittade på** (kontaktark i `blender/cache/uppdrag_fyr_<sort>.png` och `uppdrag_skymning.png`, original i scratchpad `drama/uppdrag/`):
- Strålkastaren: röken syns på 20 m och över taken på 200 m, och strålen syns på 20, 80 och 200 m i skymning. Från 80 m i en smal gata syns bara en skymt av röken.
- Nödblosset: röd rök och röd pöl på 20 m, dag och kväll. Från 80 och 200 m skymdes det av husen i de vyer kameran fick.
- Helikoptern: tydlig på 20 m med sökljuset, i skymning med lanternor. Från 80 och 200 m var den skymd av husen runt Stortorget, där syns den inte förrän man är ute på torget eller hör den.
- Båten: skrov, lanternor och sökljus på 20 m. På 80 och 200 m bara lanternorna som små punkter.
- SOS-fönstret: blinken syns ovanför markisen på 20 m. På 80 och 200 m syns det inte (designen: inget på 200 m).
- Statyn: syns på 20 m, på 80 m nerför Köpmangatan bara strålkastarna som punkter.
- Skymningen vid k 0, 0,5 och 0,9 på Stortorget, Köpmangatan och Skeppsbron: läses som dag, solnedgång och blå timme, lyktorna tänds.

**Oprovat:**
- Ingen människa har spelat. Uppdragen är bara spelade av en bot som teleporterar, så tiderna och svårigheten är okända. Dramat är Kims och barnens dom.
- Följet (`crowd.scripted`, `escort`, `board`) är bara provat med min ersättare i `uppdrag-rig.js`, inte med `people.js`.
- `summon`, `scare`, `makeLeader` och `breach` är bara provade med ersättarna. Triceratopsen genom dörren och T. rex genom fasaden finns inte på riktigt förrän `dinos.js` eller `breakin.js` är inkopplad.
- Lyktornas nya program kompileras när `Dusk` skapas. Om det ger en hackande ruta är inte mätt.
- Safari, Firefox, iPhone och riktig GPU.

## 7. Integration

Integrationen står samlad i `docs/integration-drama.md`, tillsammans med regissörens och studsens. Den ersätter det som stod här. Det som ändrats sedan första versionen:
- **Följet finns:** `web/src/follow.js` (`extendCrowd(crowd, { hide, log })`) ger `crowd.scripted` och personernas `escort`, `stay`, `board` och `place` utan att ändra `people.js`. Ersättaren `ScriptedCrowd` i `uppdrag-rig.js` är borttagen.
- **Uppdragen slås på bara när följet finns:** `MISSIONS_ON = stad=hela && uppdrag !== '0' && crowd.scripted`.
- **Dusk skapas före Director**, och Director får `dusk` i konstruktorn.
- **Spela igen:** `resetBreaks(...)` före `resetRound()`. `missions.reset()` ställer själv henne på uppdrag 1.
- **Ljuden:** `loadMissionSfx(sound)` och `loadMissionSfx(sound, undefined, 'manifest_drama.json')`. `door_smash` och `facade_crumble` är borttagna ur uppdragens manifest, eftersom spelet spelar regissörens `drama_door_smash` och `drama_facade_crumble`. Uppdragens ljud är nu 12 namn i 17 filer.

## 8. Rättaren 2026-10-29 kväll (domarnas fynd)

Domarna gav sju fynd om uppdragen och koden runt dem. Alla är rättade utom fyrarnas synlighet, som är delvis rättad.

| Fynd | Rättning | Mätt eller provat |
|---|---|---|
| Följet saknades: uppdrag 4 misslyckades alltid, 7 hängde och 9 kraschade (blockerande) | `follow.js` på `people.js` Crowd. Följarna hittar runt väggar och genom dörrar med ett litet avståndsfält (14 m runt) när vägen inte är rak, och glider längs en axel när de tar i en vägg. En följare som gömt sig (`lost`) kommer ut när hon är inom 4 m och inget jagar inom 10 m från henne, eller av sig själv när inget jagat inom 15 m från henne eller dem på 6 s och hon är inom 25 m. Förut krävdes 3 m och 15 m, och under en belägring kom de aldrig ut. `missions.js` tål ett följe som saknas: uppdrag 9 hoppar över `null`, och ett eskortsteg utan följe räknas som klart (loggas `party_missing`). | `follow_walk.mjs`: hjälten går (4 m/s längs kortaste vägen, ingen teleport) och skjuter det som jagar inom 20 m, ingen `placePerson`. Uppdrag 4 klarat på 47 s med alla fem ombord, uppdrag 7 klarat på 21 s, uppdrag 9 klarat på 175 s med 6 ombord och den sjunde på väg (hon gick tillbaka till de gömda 15 gånger). Före rättningen av återkomsten stod uppdrag 9 kvar efter 300 s med alla sju gömda. |
| Uppdrag 3 hängde: T. rex hittade inte runt kvarteret till kyrkogården (blockerande) | I `breakin.js`: ett djur som är skickat (summon, inbrott, roam, skrämd) och inte hittar väg får ett större avståndsfält, 40 m runt, sedan 90 m, högst 300 m i sida, ett nytt fält per ruta för alla djur. Uppdrag 3:s vänta-steg flyttar T. rex till gården utom synhåll efter 60 s om den inte är där. | Domarens `p6_boss.mjs`: T. rex går från Stortorget runt kvarteret till gården på 25 s och uppdrag 4 börjar (förut 48 till 64 m bort efter 115 s). |
| Försök igen tog bort flockledaren i uppdrag 5 (blockerande) | `director.js` hoppar över `boss`, `leader` och `mission` när den rensar runt kontrollpunkten. `missions.js` märker bossarna (`d.boss = true`) och ledaren. | Domarens `probe_retry.mjs`: ledaren finns kvar, lever och är ledare efter Försök igen, både genom testsidan och genom `director.reset('retry')` (förut borttagen). |
| Brutna dörrar och fasader låg kvar efter Spela igen (större) | Ny `resetBreaks(level, { nav, fx, dinos, onNavChanged })` i `breakin.js`. Den tar bort triceratopsens celler ur navet (fönstret och öns rutnät), räknar om komponenterna, nollställer `_broken` och `_navPatched`, tömmer `BreakFx` och glömmer djurens vägar. En triceratops går in utan att ramma bara där navet är öppnat. | Domarens `probe_siege.mjs` med `resetBreaks`: belägringen av Den Gyldene Freden lade till 1 165 celler. Efter `resetBreaks` har 0 av dem bit 8 kvar, i fönstret och i `nav.full`. `_broken` är `null`, `_navPatched` falskt och hålen 0. |
| Spela igen började vid Tullgränd (större) | `missions.reset()` teleporterar till uppdrag 1:s kontrollpunkt. | Bevisat i koden, inte kört i `main.js`. Kontroll 5 i `integration-drama.md`. |
| Strömavbrottet uteblev tyst när regissören skapades före dusk (större) | `request('power_out')` svarar falskt utan dusk, så uppdraget släcker själv. Dusk skapas före Director i integrationen. | Enhetsprov i node: utan dusk `false`, med dusk `true` och `powerOut(1, 2, 250)` anropad. |
| Uppdragen slogs på fast följet saknades (större) | `MISSIONS_ON` kräver `crowd.scripted`, och följet finns nu. | |
| `ensureBoss` med `fresh` hoppade över flytten av en boss långt bort (mindre) | Flytten (`BOSS_FAR`, 110 m) gäller också regissörens boss. | Domarens `probe_m9.mjs`: bossen 24,8 m från kajen, rörde sig 86 m på 30 s och stod 27,9 m från landgången (förut 449 m bort, rörde sig 0 m). |
| En skjuten nivådinosaurie kunde återuppstå (mindre) | Regissörens städning av kroppar tar aldrig nivåns djur (`spawnIndex`). | Bevisat i koden. |

### Fyrarna leder bättre, men syns fortfarande sent

Domarens fynd var att fyrarna syns först 16 till 71 m före målet längs vägen dit. Två ändringar:
- **Pappret på vinden** (`beacons.js` sorten `trail`, `guide.js`): papperslappar och löv blåser längs gatan 2 till 9 m framför henne, åt det håll vägen till stegets mål går, och följer gatan runt hörnen. Vägen räknas över hela ön i rutor om 0,5 m. Det är tyst inom 18 m från målet, där fyren syns. Ingen panel, ingen pil. Det är det enda som syns från gränderna, där inget ovanför taken går att se.
- **Röken och strålen är högre:** röken lever 40 s i stället för 25 (cirka 70 m pelare), och strålen är 110 m i stället för 70.

Mätt:
- **Fyren själv** (domarens `p3_vag.mjs`, ögonhöjd, 16 riktningar, pappret dolt): uppdrag 6 syns nu från 194 m före målet (förut 43). De andra är oförändrade (16 till 71 m), eftersom deras mål inte är strålkastaren eller skyms av husen från gränderna.
- **Pappret i spelkameran** (18 rutor i uppdrag 1, 6 och 7, hon går vägen i 4 m/s): på i alla 14 rutor där hon var mer än 18 m från målet, med 5 till 11 lappar i luften. Av i de 3 rutor där hon var närmare, och i 1 ruta medan vägen till nästa steg byggdes. Guiden bygger vägen på 9 rutor, högst 3 till 4 ms per ruta, och den första beräkningen av grovrutnätet tar 12 ms en gång.
- `p3_vag.mjs` med pappret räknat är inte ett rättvist mått: proben teleporterar och stegar 0,2 s, så pappret hinner knappt komma.

Tittat på: `/private/tmp/claude-501/-Users-kimdahlroth/9cc5d559-8052-4027-890a-8c23be2cfb60/scratchpad/drama/rattare/trail/sheet_m1.png` och `m1_3.png` (dag, Västerlånggatan: lappar och löv framför henne på gatan) och `sheet_m6.png` (skymning: lapparna syntes knappt, så de har fått lite eget ljus i kvällen, `emissive` efter dusk). Efter ändringen av storlek och kvällsljus är rutorna tagna om i uppdrag 6 (k 0,5) och 9 (k 0,9): `m6b_*.png` och `m9b_*.png` i samma katalog. I `m9b_2.png` (Tullgränd, nästan natt) syns lapparna som ljusa flagor framför henne; på 11 till 14 lappar i luften i alla tolv rutor. Om barnen förstår att pappret visar vägen vet jag inte: det är Kims barn som är domaren.

### Testerna efter rättningen

- `node tests/uppdrag.mjs`: 20 av 20 med ersättarna och 20 av 20 med `DIRECTOR=real`. Med `director=real` använder testsidan nu riktiga `breakin.js` (`extendDino`, `BreakFx`), riktiga `people.js` Crowd med `follow.js` och regissörens Försök igen. `?rig=1` ger de gamla ersättarna för djuren.
- Fyrarnas kostnad med alla sorter i bild, pappret inräknat: +38 draw calls, p50 5,1 till 5,6 ms, 0 nya shaderprogram.
- Boten teleporterar fortfarande och flyttar följet med `placePerson`. Följet utan teleport är provat separat med `follow_walk.mjs`, i `/private/tmp/claude-501/-Users-kimdahlroth/9cc5d559-8052-4027-890a-8c23be2cfb60/scratchpad/drama/rattare/probe/`.

### Fortfarande oprovat

- Ingen människa har spelat. Svårighet, tider och om pappret läses som en väg är okända.
- Fyrarnas egen synlighet från gränderna är oförändrad i 7 av 8 uppdrag.
- Följets nya regler är provade med en bot som skjuter allt som jagar inom 20 m. En sämre skytt får fler gömda följare.
