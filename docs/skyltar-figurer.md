# Förvridna skyltar, fasader och ansikten (2026-12-14)

Kim 2026-12-14: "spelet har allmänna fula artefakter, typ att man clippar genom väggar om man står i ett hörn och ibland blir ansikten och vägskyltar distortade OCH allmänna ryckigheter uppstår." Exemplet: hörnet Skomakargatan och Stortorget, kv. Atlas (`blender/cache/artefakter/kim_skylt_skomakargatan.png`), där gatuskylten "Skomakargatan 22-28" ligger som en lång sned remsa över fasaden. Det här dokumentet gäller skyltarna, fasaderna och figurerna. Kameran genom väggar och ryckigheten har egna dokument.

Båda felen har samma rot: backarna. Spelet är platt och bara bilden reser sig (`web/src/terrain.js`): varje hörn lyfts i hörnprogrammet av det som står under just det hörnet. Där det som står under ändrar sig tvärt dras saken snett.

## Skyltar och fasader: husens nivå lästes ur rutor på en meter

Stadens hörn lyfts av en textur med två kanaler i rutor på 1 m: marken och husets nivå. Ett hus har en nivå (gatans median utanför det), och texturen läses bilinjärt. Inom en dryg meter från en brandvägg blev läsningen därför en blandning av två hus nivåer, och står grannarna olika högt drogs allt där snett i sitt eget plan: skylten, fasadens sista meter, fönster, lister, takfoten.

Mätt i exemplet (ur `terrain.bin` och `city_plan.json`): det gula huset 41078582 står på 12,86 m och det grå 1097711779 på 11,26 m, och de möts i hörnet (-19,37, 24,3). Längs skyltens 1,08 m gick lyftet från 12,86 till 11,35 m, alltså 1,5 m på 1,08 m (54 graders lutning).

De tunna mörka linjerna över fasaden var två saker. Listerna och fönsterbågarna var delens egna, dragna snett av samma läsning (prövat genom att släcka skyltarna och gatulivet: linjerna stod kvar). Den långa sneda strimman över fönstret var rummens snittyta (`int_cut`, locket över husets rum på 3,00 m): dess hörn i brandväggens hörn tog grannens nivå, så triangeln tippade ut genom fasaden (funnet med en stråle genom bildpunkterna (500, 290) och (560, 333) i exempelvyn, räknad i Node mot delens geometri; efter rättningen träffar samma strålar fönsterbågen och glaset).

Hur vanligt: 476 brandväggar mellan två hus i planen; husens nivåer skiljer mer än 0,1 m vid 435, mer än 0,5 m vid 282, mer än 1 m vid 161 och mer än 2 m vid 73 (störst 9,21 m).

### Rättningen: varje hörn står på sitt hus nivå

- `tools/terrain/house_levels.py` skriver `web/public/assets/city/terrain_houses.json`: varje hus fotavtryck och nivå, läst ur `terrain.bin` med samma rastrering som `build_terrain.py`. 443 hus, 13 utelämnade (12 utan rutor, ett med olika nivå i rutorna). **Körs efter varje `build_terrain.py`.**
- `web/src/houselevels.js` (ingen three.js, delas av spelet och sökningarna): vilket hus en punkt hör till, och om en läsning är en blandning av husets och grannarnas nivåer.
- `terrain.js` `houseFix`: när en del laddas får varje hörn i en ruta där läsningen blandar sitt hus nivå, genom hörnattributet `aLiftFix` (nivån minus texturens läsning, läggs till i hörnprogrammet). Huset väljs under en punkt 0,25 m innanför hörnet, bakom ytans normal. Tak och rummens snittytor (`WHOLE_PIECES`) hänger ut över eller når fram till grannens fotavtryck, så de rider i hela sammanhängande bitar på huset under bitens mitt, när minst 70 % av bitens trianglar vid brandväggen är överens och hörnet ligger inom 2 m från det huset; annars gäller regeln per hörn.
- `signs.js`: en skylt lyfts som en bit, på sitt hus nivå och marken vid skyltens mitt. `dressing.js`: blomlådor, hängskyltar, lyktor och stuprör hänger på sitt hus nivå.
- `tools/dressing/pipes_off_signs.py`: ett stuprör som går tvärs över en skyltplåt tas bort ur `dressing.json` (i exemplet gick röret genom plåten "Stortorget"). 21 rör av 505. **Körs efter `build_dressing.py` och efter `build_signs.py`.**
- `?husniva=0` stänger av alltihop och ger spelet som det var (för bilder före).

Kostnaden när en del laddas, mätt i Node över alla 112 delar: 7,5 ms per del, längsta nät 29 ms (22 till 39 ms mellan körningarna). Regeln med hela bitar för alla material prövades och valdes bort: 67 ms per del. I spelet går arbetet per nät under delarnas budget per bildruta (`HILLS_MS`). Inte mätt på iPad.

## Ansikten: trottoarkanten gick rakt genom figuren

Figurer lyfts också per hörn, av marken under hörnet plus trottoarkanten (`curb.png`), och kanten var ett steg på 12 cm över 10 cm. Stod en figur tvärs över kanten gick steget rakt upp genom kroppen: halva ansiktet 12 cm högre än den andra halvan.

Mätt och sett: hjälten ställd tvärs över en trottoarkant vid (-224,63, -69,13). Med den gamla regeln (`?kant=skarp`) lyfts huvudets 2 413 hörn 12,4 cm olika, och bilden visar ansiktet och tröjan kluvna (`ansikte_kant_fore_nara.png`, `ansikte_kant_fore_hel.png`). Med den nya 1,3 cm, och ansiktet är helt (`ansikte_kant_efter_nara.png`, `ansikte_kant_efter_hel.png`). På hela ön: värsta kanten under ett huvud 19,5 cm förut, 3,0 cm nu.

Rättningen: kantens bredd växer med höjden över marken (`terrain.js` `CURB_*`, uniformen `uCurbW`): 5 cm vid fötterna som förut, 1,2 m från 0,8 m höjd. Fötterna står på var sin nivå och kroppen glider över kanten. Samma regel i `curbAt` och `figureLift` (det som speglar hörnprogrammet i koden). `?kant=skarp` ger den gamla regeln.

Det som prövades och inte gav något:

| Misstanke | Hur prövad | Utfall |
|---|---|---|
| Lägena lagras för grovt (meshopt) | läst ur GLB-filerna | figurernas lägen är 32 bitars flyttal, ingen kvantisering |
| Ett klipp eller en övergång sträcker nätet | `web/tests/figurer.html`: 28 figurer varav 26 med klipp, 12 894 poser (varje klipp i 12 lägen, 4 176 poser, och varje par av klipp till hälften i 3 lägen) | huvudets hörn rör sig som mest 2,6 % av huvudets storlek (hunden, `death`); en kant i ett huvud är som mest 38 % fel (tjejens kullerbytta, vid nacken). Kanter sträckta mer än 3 gånger finns i 2 109 poser i ett klipp, alla vid leder som böjs (värst 7,7 gånger, folkets `sprint`, ett böjt knä). De värsta är sedda i bild (`nu_figur_*.png`): inget förvridet |
| Huvudbenet skalas eller vrids snett av spelet (titta-mot, skalning) | i spelet: hjälten och folket på fyra platser, 120 bildrutor på varje, 36 figurer, 7 556 mätningar | 0,00 % skillnad mellan huvudbenets tre led, 0,00 grader snett |
| Skalade ben | samma testsida | bara hönan och kycklingen: 14 % i `attack` (de har inget huvudben) |

## Sökningarna

Alla körs från `web/`. De två första läser bara filer.

| Skript | Vad det söker | Hur |
|---|---|---|
| `node scripts/skyltar_sok.mjs` | 1 792 skyltar (gatuskyltar, husnummer, butiksbrädor, tunnelbana) och 2 749 saker ur gatulivet | Räknar varje sak som spelet ritar den på backarna: `skev` (ändarna lyfts olika, före och nu), `form` (nätet mot datans mått), `hojd` (under 2,0 m eller över 6 m över gatan), `stupror` (stuprör över plåten), `skylt` (två plåtar i varandra), `dubbel` (samma butik skyltad av både gatulivet och skyltarna), `trappsteg` och `sjunkna` (husen mot sina gator). Varje fynd har plats och en `teleport(x, z, riktning)` för `window.__game`. `--scen --url <server>` skjuter strålar mot de byggda delarna i spelet (`luft`, `hal`, `vagg`), `--bilder N --slag skev,form --vad gatuskylt,butik` tar bilder av de värsta, `--husniva 0` av spelet som det var. Slutkod 1 om något är skevt som spelet ritar det nu. |
| `node scripts/fasader_sok.mjs` | Alla 112 delars trianglar på husen över 1,2 m | Läser delarna som spelet gör (samma `subdivideLong` och `houseFix`) och räknar trianglar vars hörn står på husnivåer mer än 5 cm isär, före och nu, per material och per del. `--del t-1_0` en del med platser. Slutkod 1 över 1 %. |
| `zsh scripts/slot.sh node scripts/figurer_sok.mjs --url <testservern>` | Figurernas nät och backarna under dem | Del 1 (`web/tests/figurer.html`): varje figurs klipp och varje par av klipp till hälften, mätt mot viloläget (huvudets hörn i huvudbenets ram, kanter i huvudet, sträckta kanter, skalade ben, hur lägena lagras). Del 2 i spelet: huvudbenets skala och snedhet hos hjälten och folket som spelet ställer dem, hur ojämnt ett huvudbrett spann (0,2 m) lyfts på hela öns gångbara mark på tre höjder, och hjältens huvud tvärs över en trottoarkant och där marken är brantast. `--bilder N` tar bilder, `--extra '&kant=skarp'` mäter den gamla regeln, `--plats x,z,dx,dz` en given plats, `--strikt` fäller också på markens lutning. |

## Det som mättes (2026-12-14)

Bilderna ligger i `blender/cache/artefakter/skyltar/` (gitignorerat, i grenens worktree). `teleport(x, z, riktning)` är `window.__game.teleport` i konsolen.

**Skyltar och gatuliv** (`skyltar_sok.mjs`, 1 792 skyltar och 2 749 saker ur gatulivet):

| Slag | Före | Nu | Vad |
|---|---|---|---|
| `skev` | 737 | 0 | Ändarna lyftes olika: stuprör 337, blomlåda 110, lykta 108, gatuskylt 108, butiksbräda 35, husnummer 26, hängskylt 11, tunnelbana 2. Över 0,3 m: 269, över 1 m: 68. Värst ett stuprör 7,51 m från sitt hus nivå vid (163,36, 131,5). Med de 21 rör som sedan togs bort var det 749. |
| `stupror` | 21 | 0 | Stuprör tvärs över en skyltplåt, borttagna ur `dressing.json`. |
| `form` | 3 | 3 | Se Kvar. |
| `skylt` | 2 | 2 | Se Kvar. |
| `hojd` | 159 | 159 | Se Kvar. |
| `dubbel` | 219 | 219 | Se Kvar. |
| `luft`, `vagg`, `hal` | | 56, 63, 13 | Bara med `--scen`, körd en gång över hela ön (1 792 plåtar, 14 minuter). **Kandidater, inte fynd:** tre av tre `luft` som setts i bild sitter på sin vägg (`scen_luft_slottsbacken_falskt.png`, `scen_luft_trangsund_falskt.png`), alla 63 `vagg` har exakt samma mått (0,33 m) och `hal` är inte sedda i bild. Strålarna träffar alltså inte alla väggar; orsaken är inte utredd. |

Sett i bild före (`?husniva=0`) och efter på åtta gatuskyltar (`skylt_fore_*.png`, `skylt_efter_*.png`) och i exemplet (`exempel_fore_a.png`, `exempel_fore_b.png`, `exempel_efter_a.png`, `exempel_efter_b.png`): skylten "Skomakargatan 22-28" är en rak rektangel, listen och fönstret raka, strimman över fönstret borta, röret borta från "Stortorget".

**Fasader och tak** (`fasader_sok.mjs`, 11 632 980 trianglar på husen i 112 delar):

| | Skeva trianglar | Yta | Värst |
|---|---|---|---|
| Före | 509 285 (4,38 %) | 105 481 m² | 9,19 m vid (161,0, 81,3) |
| Nu | 28 072 (0,24 %) | 4 298 m² | 9,13 m vid (158,4, 87,0), plåttak |

Per material före och nu, i m²: puts 66 102 och 1 556, plåttak 26 367 och 2 024, lister 3 602 och 306, rustik 3 440 och 164, rumssnitt 1 604 och 11, glas 1 363 och 34, smide 1 207 och 164, bågar 684 och 13.

**Figurer** (`figurer_sok.mjs`): tabellen under Ansikten ovan, och backarna under figurerna på hela öns gångbara mark (3 056 893 rutor om 0,25 m, ett huvudbrett spann på 0,2 m):

| | Den gamla regeln | Nu |
|---|---|---|
| Hjältens huvud tvärs över en trottoarkant | 12,4 cm | 1,3 cm |
| Värsta trottoarkant under ett huvud (1,6 m höjd) | 19,5 cm | 3,0 cm |
| Rutor där kanten lyfter ett huvud över 2 cm ojämnt | 34 012 | 22 208 (som mest 3,0 cm) |
| Rutor där markens lutning gör det | 452 145 (14,8 %) | 470 060 (15,4 %), se Kvar |

## Figurer i backar: det över knäna rider som en bit (2026-12-21)

Regeln att varje hörn lyfts av marken under sig skjuvade en figur i varje backe. Nu lyfts allt ovanför knäna av marken under figurens rot, fötterna står kvar på sin egen mark och underbenen tar upp skillnaden (`terrain.js` `rideAs`, uniformen `uRide`). Växeln `?rid=0` ger spelet som det var.

**Bara märkta figurer rider.** Det påbörjade steget (`94170b8`) lät varje skinnat nät rida som en människa. Mätt i spelet: väktaren på Kastellholmsbron (20 m, liggande) hamnade då 91 cm under bron, och gårdens djur flyttades upp till 11 cm (kon). Nu gäller regeln bara det som `rideAs()` märkt:

| Figur | Regel |
|---|---|
| Hjälten, folket, följarna, sidouppdragens figurer | det över 0,45 m som en bit på marken under roten, under 0,12 m på egen mark, mjuk övergång däremellan |
| Gamla stans dinosaurier (raptor, tyrannosaurie, triceratops) | som en bit på ett plan genom marken runt dem (22 % av längden åt varje håll): de lutar med backen som förut, fötterna på egen mark |
| Cykeln, motorcykeln, bilen, sparkcykeln och hon på dem | hela fordonet på ett plan genom marken en halv hjulbas åt varje håll |
| Väktaren, brontosaurierna, gårdens djur, flygödlorna, svanödlan, minispelens figurer | omärkta: hörn för hörn som förut |

**Dinosaurierna lutar, de hålls inte plant.** Hållna plant (stegets första form) drogs svansen ner i backen bakom dem. Mätt i Slussens backe (27 %), varje klipp i 30 lägen: raptorn 11 till 12 cm under marken med svansen uppför, tyrannosaurien 6 till 14 cm, triceratopsen 15 till 20 cm. Lutande: 0 cm mer än utan regeln i alla klipp och riktningar. Priset: i en jämn backe ser de ut som förut (tyrannosauriens huvud lyfts 15 till 20 cm snett före och 17 till 19 cm efter, hela djuret lutar). Vinsten för dem ligger vid kanter och gupp: tyrannosauriens huvud över trottoarkanten 5,1 cm snett före, 2,6 efter; raptorns 1,2 före, 0,5 efter.

**Saker i handen följer handen.** Telefonen och glassen i berättelsen ställs av egen kod och lyftes av marken under saken. I backen (27 %) skiljer det 6,3 cm mot handen som nu rider med kroppen. De lyfts nu som hennes hand (`boot.js` `heroLift`, `terrain.js` `rideLiftOf`), och äpplet i handen i sidouppdraget följer hennes lyft (`rideWith`).

**Mätt** (`figurer_sok.mjs`, hela ön, 3 056 893 gångbara rutor om 0,25 m; före är samma kod med `--extra '&rid=0'`):

| Mått | Före | Efter |
|---|---|---|
| Ett huvud (1,6 m) lyft över 5 cm ojämnt | 3,78 % av marken | 0,00 % |
| Ett huvud lyft över 2 cm ojämnt | 16,10 % | 0,00 % |
| Värsta spannet över ett huvuds bredd | 63,7 cm vid (214,63, 400,63) | 0,0 cm |
| Hjältens huvud i brantaste slänten (215,38, 392,88), 2 413 hörn | 36,6 cm | 0,0 cm |
| Hjältens huvud tvärs över trottoarkanten (-224,63, -69,13) | 1,3 cm | 0,0 cm |
| Kvarter om 16 m där marken ensam ger över 5 cm på ett huvud | 297 | 0 |

Det underbenen tar upp i stället (en fot 0,15 m från roten): under 2 cm på 83,36 % av marken, 2 till 5 cm på 12,15 %, 5 till 10 cm på 4,23 %, över 10 cm på 0,25 %; värst 50,5 cm vid (214,63, 400,63). Vid Slussen lutar 3,7 % av den gångbara marken över 20 % och 16 m² över 100 %.

Varje klipp hos hjälten (36) och en ur folket (8) i 13 lägen, uppför, nedför och tvärs i backen: inget hörn dras mer än 2 cm längre under marken med regeln än utan.

**Sett i bild** (`web/scripts/figurer_bilder.mjs`, bilderna i `blender/cache/artefakter/skyltar/rid/` i grenens worktree, bladet `blender/cache/artefakter/skyltar/blad_figurer_slussens_backe_fore_efter.png`):

- Hjälten i Slussens backe (226,2, 366,2), 27 %: stilla tvärs och uppför, springande uppför, nedför och tvärs. Före lutar kropp och huvud med backen (huvudet 4,5 till 6,3 cm snett), efter står han rak med helt ansikte. Fötterna står på marken i alla bildrutor, ingen fot svävar eller sjunker (hörn under marken högst 0,1 cm). Underbenen tar upp 2 till 10 cm; ingen bild visar ett ben som ser utdraget ut i den backen.
- En ur folket (p03): samma, huvudet 6,1 till 8,2 cm snett före och 0 efter, underbenen upp till 13 cm nedför.
- Brantaste slänten (109 %): före är huvudet utsmetat 40,8 cm uppför slänten, efter är huvudet helt och kroppen rak, men ett underben dras ut 26 cm och det andra trycks ihop 22 cm. Det syns (`efter_brant_hjalte_upp_hel.png`).
- Dinosaurierna: lika före och efter i den jämna backen, som regeln avser.
- Cykeln, motorcykeln och bilen i backen och sparkcykeln i en backe på 48 % på Skeppsholmen, stilla och i fart, tvärs och uppför: lika före och efter, händer och fötter på sina platser, hjulen på marken.
- Trottoarkanten: ansiktet helt före och efter.
- Väktaren på bron: 0 av 13 material rider, bilden lika.

**Sett och inte rättat:**

- I berättelsens bild av telefonen ligger ett finger över skärmen (killen). Det gör det på plan mark också, med regeln och med `?rid=0`; i backen doldes det förut av att bilden skjuvades. Felet hör till telefonens grepp (`story.js` `_openFingers`) och fanns före steget; `main` självt är inte prövat (`rid/efter_telefon_berattelsen_2.png`, `rid/plan_mark/`).
- Skumpilen startar vid pipan i den platta världen och lyfts sedan av marken under pilen. I en backe på 27 % med pipan en halv meter framför henne blir det upp till 13 cm fel i höjd i första bildrutan. Räknat, inte sett.

### Domarna och bildtiden på det slutliga trädet (2026-12-21, nätström)

`main` (`80ffa3b`) är inslagen. Trädet är `f4d6d8d79f88` (commit `e54af23`), med rättningen av `terrain_houses.json` och testserverns 404 nedan. Mot trädet `bf32e30d0e01`, där sökningarna först gick, skiljer under `web/` fem filer (`src/dyk/scen.js`, `src/region.js`, `src/terrain.js`, `src/tests/smoke.mjs`, `src/tests/vite.test.config.mjs`), så de tre sökningarna är körda om. De ger samma tal som förut.

| Domare | Slutrad |
|---|---|
| skyddsnätet | "6 av 6 kontroller gick igenom på 122 s" (röktestet 17 av 17, en kontroll till, se nedan) |
| cykeln med fingrar | "32 av 32 kontroller, 130 s" |
| bilen | "39 av 39 kontroller, 171 s" |
| motorcykeln | "35 av 35 kontroller, 130 s" |
| sparkcykeln med fingrar, tre körningar | "36 av 38 kontroller, 116 s", "38 av 38 kontroller, 105 s", "37 av 38 kontroller, 113 s" |
| `farja_dack.mjs` | "17 av 17" |
| Kastellholmen med fingrar (går in i dyket) | "57 av 57" |
| väktaren med fingrar | "40 av 40 kontroller, 22 s" |
| `figurer_sok.mjs` | "ok  figurer_sok" |
| `skyltar_sok.mjs` | "ok  skeva som spelet ritar nu: 0, formfel: 1" |
| `fasader_sok.mjs` | "ok  skeva trianglar nu: 28072 av 11632980" |

**Sparkcykelns "fastnade aldrig" är marginell på `main` också.** En körning med fingrar på en ögonblicksbild av `main` (`3b00d98`, träd `242b7355cfa2`) gav "37 av 38 kontroller, 110 s" med "FEL  fastnade aldrig  2 gånger stilla över 1 s med gasen i, längsta stund stilla 1.00 s, dunsar 3", vid (960,6, 139,8), samma plats som på grenen. Av grenens åtta körningar (tre träd) faller kontrollen i de sex där väktaren stoppar henne 8,9 m ut på bron och går igenom i de två där hon stoppas 6,1 m ut (0,90 s). Steget ändrar bara hur figurerna ritas och gör henne varken långsammare eller mer stillastående. Kontrollen utreds på `spark-fart`.

**En gång av åtta föll "aldrig i en sak"** (första körningen på det slutliga trädet: "1 lägen med ett hjul eller mitten i en sak [[960.47,139.97]]", vid väktaren, 21 cm från platsen där hon brukar stå stilla). Det har inte hänt i någon annan körning. Grenen ändrar ingen spellogik på Skeppsholmen, så sambandet är inte visat åt något håll. Hör till samma stopp vid väktaren som `spark-fart` utreder.

**Bildtiden** (`fart.mjs` med `SLOT_EXCLUSIVE=1 THROTTLE=4 GPUTID=0 FOLK=nara SEK=10`, grenen `f4d6d8d79f88` mot `main` `4988156f35b7`, omväxlande, hela folket på 36 inom 24 m från henne). Slussens backe (226,2, 366,2) finns inte bland skriptets vyer; den är mätt med en kopia av skriptet utanför repot med en vy till.

| Vy | `main`, CPU p50 | grenen, CPU p50 | grenen minus `main` | två körningar av samma kod skiljer |
|---|---|---|---|---|
| Slussens backe | 24,9 och 24,2 ms | 23,8 och 24,2 ms | −0,55 ms | 0,7 och 0,4 ms |
| Stortorget | 24,5 och 23,4 ms | 24,1 och 23,2 ms | −0,30 ms | 1,1 och 0,9 ms |
| Slussens backe, två körningar till | 24,0 och 23,1 ms | 24,4 och 23,6 ms | +0,45 ms | 0,9 och 0,8 ms |

Över fyra körningar var i backen: `main` 24,05 ms, grenen 24,00. Gränsen 0,3 ms är inte passerad, men två körningar av samma kod skiljer 0,4 till 1,1 ms, så mätningen skiljer inte 0,3 ms från noll. Med spelets eget folk i backen (ingen inom 40 m): 16,0 och 16,1 mot 16,0 och 15,9.

**Ett fynd som CPU-måttet inte ser, olöst.** `fart.mjs` mäter också `serieMs`: bildrutor ritade för hand och stängda med `gl.finish`, ostrypt, alltså CPU och GPU i följd. I Slussens backe, med kameran där panoreringen slutar (rakt norrut, 2,6 m bakom henne), är grenen 2,3 till 3,1 ms dyrare:

| | `main` | grenen | grenen med `?rid=0` |
|---|---|---|---|
| Slussens backe, kameran norrut, folket runt henne | 8,5, 8,1, 8,2, 7,9 och 8,3 ms | 10,6, 11,0, 10,7, 10,8 och 10,6 ms | 8,0 och 8,4 ms |
| samma, spelets eget folk | 6,7 och 6,8 | 9,3 och 6,9 | |
| Slussens backe, kameran bakom henne uppför (286°) och nedför (106°) | 7,8 och 6,1 | 8,0 och 6,3 | |
| Stortorget | 8,9 och 8,7 | 8,9 och 8,6 | |

Med `?rid=0` försvinner skillnaden, så den kommer ur regeln. Med en del av i taget, på grenen i backen med kameran norrut: utan hjälten 7,8 ms (i stället för 10,6), när figurerna inte kastar skugga 7,8, utan skuggor 7,6, utan efterbehandling 7,0. Utan folket 10,7 och med regeln avslagen i uniformen 10,8, alltså ingen ändring. Det räcker att ett enda av hjältens nät kastar skugga (9,5 ms mot 7,4 när inget gör det), också med ett djupmaterial utan lyft och utan regeln. På `main` ger samma av och på 7,1 till 7,4 ms. Bilden i vyn är densamma på grenen och på `main` (sedd). JS-tiden skiljer inte, så tiden går åt på grafikkortets sida eller i webbläsarens grafikprocess. **Orsaken är inte hittad.** Nästa prov, som inte hanns med: räkna en bildrutas GL-anrop, byten av bildbuffert och uppladdade byte med och utan hjältens skugga, på grenen och på `main`. Inte mätt på iPad, och det går inte att säga härifrån vad 2,5 ms på den här datorn blir där.

Datorn var inte ostörd under mätningen: en flik i Kims egen Chrome tog 45 till 49 % av en kärna, och en annan agent (`spark-fart`) körde headless-jobb genom `slot.sh` mellan serierna (inte under dem: serierna höll alla platser).

**Inte kört:** `husniva_tid.mjs` (vad `houseFix` kostar vid laddning, strypt fyra gånger). Datorn gick över på batteri innan det hanns med.

## Husens nivåer frågas bara där området har filen (2026-12-21)

Deploy 14: varje laddning av Skeppsholmen gav 404 i konsolen på `/assets/regions/skeppsholmen/terrain_houses.json`. `terrain.js` hämtade filen i varje område, och Skeppsholmen har ingen. Utfallet i spelet var rätt (inga rättade husnivåer där), men domarnas "inga sidfel" föll mot produktionen.

**Rättningen.** Området märks i `web/src/region.js`: `houseLevels: true` på Gamla stan, samma mönster som `dressing: true` för `dressing.json` och `sidewalks.json`. `loadTerrain` frågar bara där märket står (`regionAt(base)`). Spelet ritar som förut: Gamla stan rättar 955 nät vid start och Skeppsholmen 0 (mätt efter rättningen; före den gav hämtningen på Skeppsholmen ingen fil, läst ur koden), och `skyltar_sok.mjs` och `fasader_sok.mjs` ger samma tal som före.

**Varför märket ligger i koden.** `build_terrain.py` skriver `terrain.json` från början vid varje ombyggnad, så en nyckel där hade försvunnit tyst nästa gång terrängen byggs. En tom fil med noll hus är en väg `houseFix` aldrig har gått. Märket i `region.js` rörs inte av en ombyggnad. Det ett märke kan göra fel är att säga något annat än mappen, och det fäller en kontroll åt båda håll: röktestet (`src/tests/smoke.mjs`, i skyddsnätet) håller varje områdes märken mot filerna på disk (`OPTIONAL_FILES` i `region.js`). Ett märke utan fil och en fil utan märke ger båda FAIL, utan att testet går till området. `house_levels.py` säger i sin utskrift att spelet bara läser filen där området är märkt. När `skyltar-hus` bygger filen för Skeppsholmen sätts märket i samma steg; glöms det faller röktestet.

**Testservern svarar 404 på filer som inte finns** (`appType: 'mpa'` i `web/src/tests/vite.test.config.mjs`). Förut svarade den `index.html` med 200 på varje okänd sökväg, så felet syntes inte lokalt. `/`, `index.html`, `krediter.html`, `/krediter` och `tests/*.html` svarar 200 som förut (prövat med curl), och skyddsnätet och alla domare ovan gick mot den nya servern. Före rättningen, mot den nya servern (träd `4288ef693d66`): väktaren med fingrar "39 av 40 kontroller, 20 s" med "FEL  inga sidfel  Failed to load resource: the server responded with a status of 404 (Not Found)", samma som mot produktionen. Efter (träd `f4d6d8d79f88`): "40 av 40 kontroller, 22 s". `vite.fore.config.mjs` (servern över en annan public-katalog) är orörd.

**Fler dolda 404.** Inga i domarna: skyddsnätets sex loggar, cykeln, bilen, motorcykeln, sparkcykeln, färjans däck, Kastellholmen och väktaren har inga 404 på det slutliga trädet, och röktestet skriver "404: []". Utanför domarna: `krediter.html` ger 404 på `/favicon.ico`, eftersom sidan saknar den ikonlänk `index.html` har. Inte rättat.

## Kvar: kräver beslut eller ombygge

Rangordnat efter hur mycket som syns.

1. **Hus nedsänkta i gatan eller utdragna (`sjunkna` 146 hus, `hojd` 159 skyltar).** Ett hus har en nivå, men gatorna runt det ligger olika högt. 146 hus ligger mer än 1,2 m från gatan utanför någon sida, 76 mer än 2 m och 22 mer än 4 m. Värst är kvarteren mellan Baggensgatan (x 145) och Österlånggatan (x 168): hus 1097511192 vid (148,35, 85,4) har gatan 8,81 m under sin nivå på andra sidan. Där är bottenvåningen nedsänkt i gatan på den höga sidan och utdragen på den låga, och skyltarna följer med: butiksbrädan "Original" (169,8, 93,05) har underkanten 11,14 m över gatan, "Old Town Lodge" (145,13, 135,76) ligger 4,02 m under den. Bilder: `fynd_hojd_original.png`, `fynd_hojd_old_town_lodge.png`. Platser: `teleport(173.15, 94.04, 286)` och `teleport(141.63, 135.78, 90)`, närmaste genväg `?shortcut=jarntorget`. Att flytta bara skylten vore fel, den sitter rätt på sin fasad. Rättningen är en nivå per fasad eller hus byggda i absoluta höjder (som Junotäppan), alltså ett beslut och ett ombygge av terrängen.
2. **Figurer på brant mark: rättat 2026-12-21** (avsnittet ovan). Kvar av det: underbenen dras ut eller trycks ihop där marken lutar mycket (över 10 cm på 0,25 % av marken, 26 cm i brantaste slänten vid Slussen), och dinosaurierna lutar med backen som förut.
3. **Skeva tak och fasader kvar (4 298 m²).** Syns i `skylt_efter_05.png`: listen till höger om skylten "Österlånggatan 34" vid (149, 236) går fortfarande snett. Plåttak 2 024 m² och puts 1 556 m², där en takbit eller en fasad inte hör till ett enda hus i planen (landmärken över flera fotavtryck, hus utan egen nivå i `terrain_houses.json`). Delarna med mest: t2_4 (värst 1,70 m vid (168,8, 271,9)), t3_-3 (2,13 m vid (190,9, -134,5)), t0_-1 (0,76 m vid (45,9, -31,3)), t-3_-2 (1,43 m vid (-152,2, -76,0)), t0_3 (2,41 m vid (32,6, 192,5)). `node scripts/fasader_sok.mjs --del t2_4` ger platserna.
4. **Samma butik skyltad två gånger (`dubbel` 219).** Gatulivets hängskylt (`dressing.json`) och skyltarnas butiksbräda (`signs.json`) vet inte om varandra, och sitter upp till 4,67 m isär ("Gamla stans bokhandel" vid (-164,53, -10,42)). Syns i `skylt_efter_01.png` (Frövi) och `fynd_hojd_original.png`. Ett beslut: en av dem, eller båda med avsikt.
5. **Två plåtar i varandra: rättat** (`5b15a43`, `skylt` 2 till 0 i `skyltar_sok.mjs`). `build_signs.py` jämför nu höjderna som spelet ritar dem mot plåtar på en annan vägg; "Högvaktstrappan" flyttar 0,2 m från "Mynttorget", "Nail Houze" 1,5 m från "Jordnära", tolv butiksbrädor till 0,1 till 3,4 m. De 13 berörda delarna i `signs.bin` är ombyggda med `tools/signs/transplant_tiles.py`. Inte sett i bild.
6. **Nätet större än datan säger (`form` 1 nu).** Kvar är "STÄNGT" vid tunnelbanan (-179,04, 223,06), som lutar med avsikt och är inget fel.
7. **Skeppsholmen** har ingen `terrain_houses.json` (planen saknas i cachen), så husen där läser den blandade nivån som förut. Inte räknat hur många brandväggar det gäller. Sedan 2026-12-21 frågar spelet inte efter filen där (märket `houseLevels` i `region.js`, avsnittet ovan); när filen byggs sätts märket i samma steg.

## Inte sökt

- Normaler: inget mått på vända eller trasiga normaler, varken på figurer eller hus.
- Folkets nät på avstånd (förenklade nät, instansering): lästa i koden, inte mätta. Sökningen i spelet mäter de figurer som har skinnade nät där den står.
- Flygödlan och svanödlan: testsidan hittar inga klipp hos dem (de laddas på annat sätt), så deras nät är inte mätta.
- Mormor och berättelsens figurer i sina scener, och djuren på gården i spelet: bara deras nät och klipp på testsidan, inte som spelet ställer dem.
- Titta-mot utanför sin gräns: mätt som skala och snedhet hos huvudbenet (0,00), inte som vinkel mot kroppen.
- Skeppsholmen och Kastellholmen: sökningarna läser `assets/city/`.
- iPad och Safari: allt är mätt i headless Chrome på en Mac. Kostnaden för `houseFix` vid laddning är mätt i Node, inte på en långsam enhet.
- Skyltarnas bild (`signs.bin`) är inte byggd om: skyltarna sitter där de satt, bara lyftet är ändrat.
