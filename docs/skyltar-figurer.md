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

**Ett fynd som CPU-måttet inte ser** (orsaken är hittad i räkning samma kväll, se nästa avsnitt). `fart.mjs` mäter också `serieMs`: bildrutor ritade för hand och stängda med `gl.finish`, ostrypt, alltså CPU och GPU i följd. I Slussens backe, med kameran där panoreringen slutar (rakt norrut, 2,6 m bakom henne), är grenen 2,3 till 3,1 ms dyrare:

| | `main` | grenen | grenen med `?rid=0` |
|---|---|---|---|
| Slussens backe, kameran norrut, folket runt henne | 8,5, 8,1, 8,2, 7,9 och 8,3 ms | 10,6, 11,0, 10,7, 10,8 och 10,6 ms | 8,0 och 8,4 ms |
| samma, spelets eget folk | 6,7 och 6,8 | 9,3 och 6,9 | |
| Slussens backe, kameran bakom henne uppför (286°) och nedför (106°) | 7,8 och 6,1 | 8,0 och 6,3 | |
| Stortorget | 8,9 och 8,7 | 8,9 och 8,6 | |

Med `?rid=0` försvinner skillnaden, så den kommer ur regeln. Med en del av i taget, på grenen i backen med kameran norrut: utan hjälten 7,8 ms (i stället för 10,6), när figurerna inte kastar skugga 7,8, utan skuggor 7,6, utan efterbehandling 7,0. Utan folket 10,7 och med regeln avslagen i uniformen 10,8, alltså ingen ändring. Det räcker att ett enda av hjältens nät kastar skugga (9,5 ms mot 7,4 när inget gör det), också med ett djupmaterial utan lyft och utan regeln. På `main` ger samma av och på 7,1 till 7,4 ms. Bilden i vyn är densamma på grenen och på `main` (sedd). JS-tiden skiljer inte, så tiden går åt på grafikkortets sida eller i webbläsarens grafikprocess. Orsaken var inte hittad när tiderna togs; räkningen som följde står i nästa avsnitt. "Utan folket" ovan är inget belägg åt något håll: folkets uppdatering visar dem igen i varje bildruta, så provet ritade lika många anrop som förut (sett i räkningen). Inte mätt på iPad, och det går inte att säga härifrån vad 2,5 ms på den här datorn blir där.

Datorn var inte ostörd under mätningen: en flik i Kims egen Chrome tog 45 till 49 % av en kärna, och en annan agent (`spark-fart`) körde headless-jobb genom `slot.sh` mellan serierna (inte under dem: serierna höll alla platser).

**Inte kört:** `husniva_tid.mjs` (vad `houseFix` kostar vid laddning, strypt fyra gånger). Datorn gick över på batteri innan det hanns med.

### Fyndet i serietiden: bildrutan bad om 97 pipelines och webbläsaren håller 96 (2026-12-21 kväll, batteri, bara räkningar)

Datorn gick på batteri, så inget i det här avsnittet är en tid. Allt är räknat i headless Chrome 159 genom `slot.sh`, i Slussens backe (226,2, 366,2) med kameran rakt norrut och hela folket runt henne, där `serieMs` skilde.

**Räkningen.** Medel över 60 stillastående bildrutor (alla 60 lika), GL-anropen avlyssnade i sidan:

| per bildruta | grenen | grenen, hennes skugga av | `?rid=0` | `?rid=0`, hennes skugga av |
|---|---|---|---|---|
| GL-anrop | 3 181 | 3 131 | 3 108 | 3 070 |
| ritanrop (`drawElements`, `drawArrays`) | 522 | 511 | 522 | 511 |
| trianglar | 1 616 136 | 1 592 406 | 1 616 136 | 1 592 406 |
| byten av bildbuffert | 23 | 23 | 23 | 23 |
| `useProgram` (olika program) | 214 (70) | 208 (68) | 199 (67) | 198 (65) |
| `linkProgram` | 0 | 0 | 0 | 0 |
| uniform-uppladdningar | 902 | 900 | 914 | 913 |
| `bindTexture` | 393 | 384 | 367 | 364 |
| texturer uppladdade (benen, 198 400 byte) | 31 | 31 | 31 | 31 |
| skuggkartan ritad om | 1 gång | 1 gång | 1 gång | 1 gång |
| skuggpasset: ritanrop, trianglar | 55, 269 260 | 44, 245 530 | 55, 269 260 | 44, 245 530 |
| skuggpasset: `useProgram` (olika program) | 22 (7) | 16 (5) | 5 (5) | 4 (3) |
| scenens pass: ritanrop, trianglar | 453, 1 346 862 | 453, 1 346 862 | 453, 1 346 862 | 453, 1 346 862 |
| program hos three (`renderer.info.programs.length`) | 140 | 140 | 140 | 140 |

Passen i ordning: skuggkartan (55 anrop), scenen i sitt mål med 4 prov (453), 12 pass för glöden med ett anrop var, ett anrop tillbaka på scenens mål, skärmen (1). Ritanropen, trianglarna, bytena av bildbuffert och uppladdningarna är lika med och utan regeln. Ingen textur laddas upp efter att den använts i rutan, och två rutor i följd är lika. Det som skiljer är programmen i skuggpasset: 22 byten mellan 7 program på grenen mot 5 byten mellan 5 med `?rid=0`.

**Skuggprogrammen.** Regeln gav varje märkt material ett eget djupmaterial: 36 djupmaterial bland 210 skuggkastare i vyn, mot 1 med `?rid=0`. Three behåller ett materials program från bildrutan det först ritades, och ljusens antal ingår i programmets nyckel. Folk som kom i bild vid olika tider höll därför olika programobjekt med samma shaderkod (`TERRAIN TERRAIN_RIDE USE_SKINNING USE_MAP DOUBLE_SIDED`, två eller tre objekt beroende på laddning), och hjältens fjorton nät drog in ett av dem i rutan.

**Orsaken: 97 pipelines mot en cache som håller 96.** Chrome och Safari ritar WebGL genom ANGLE:s Metal-lager. ANGLE håller en kontexts pipelines i en cache: den rymmer 128, och vid en miss med 96 eller fler i den kastas alla utom de 64 senast använda (`mtl_pipeline_cache.h`: `kMaxPipelines = 128`, `kGCLimit = 32`; `SizedMRUCache.h` `TrimCache`; läst i ANGLE:s och WebKits källkod 2026-12-21, primär källa). En pipeline är ett program i ett mål med ett hörnformat och ett blandningsläge: samma program i skuggkartan och i scenens mål är två. En bildruta som ber om högst 96 olika hittar alla i cachen. En som ber om 97 gör om de flesta i varje ruta, i webbläsarens grafikprocess, vilket är varför det syns i `serieMs` och inte i den strypta CPU-tiden.

| olika pipelines i rutan (nya per ruta enligt cachens regel) | grenen före rättningen | `?rid=0` |
|---|---|---|
| med hennes skugga | 97 (73 till 85) | 93 (0) |
| utan hennes skugga | 94 (0) | 91 (0) |
| utan hjälten | 88 (0) | 86 (0) |
| utan skuggor | 89 (0) | 88 (0) |
| utan efterbehandling | 88 (0) | 84 (0) |

Det är samma mönster som tiderna hade: dyrt bara med hennes skugga, skuggorna på, efterbehandlingen på och regeln på. De fyra extra på grenen: två dubbletter av det skinnade djupprogrammet, en variant för fasta nät i skuggpasset och en regelvariant av ett fast material i scenens pass. Belägget var räkningen och källkoden när detta skrevs. Tiden är mätt efteråt på nätström (avsnittet Mätt på nätström nedan): skillnaden är borta.

**Rättningen (`6cb7e9c`, `web/src/terrain.js`).** Alla figurer med samma mått delar ett djupmaterial (en persons, ett fordons, en sorts dinosauries), som de omärkta delar ett. Förut ett per material. `castWith()` ger en skuggkastare rätt djupmaterial också när materialets mått ändrats sedan sist (cyklisten som tar cykelns mått).

**Före och efter, samma räkning** (`web/scripts/pipelines.mjs`, som räknar en rutas pipelines som ANGLE nycklar dem och simulerar cachen):

| Slussens backe, kameran norrut | pipelines | nya per ruta | i skuggkartan |
|---|---|---|---|
| grenen före (`b7a6338`) | 97 | 73 till 85 | 8 |
| grenen efter (`6cb7e9c`) | 94 | 0 | 5 |
| grenen med `?rid=0` | 93 | 0 | 5 |
| `main` (`3e5da1d`) | 93 | 0 | 5 |

Åtta platser, åtta riktningar var, flest i någon riktning (rutor utan vattnets spegelbild):

| plats | grenen före | grenen efter | `main` |
|---|---|---|---|
| Stortorget | 90 | 86 | 84 |
| Västerlånggatan | 95 | 92 | 91 |
| Järntorget | 83 | 80 | 80 |
| Skeppsbron | 91 | 88 | 89 |
| Munkbroleden | 96 | 90 till 93 | 87 |
| Slussen | 84 | 81 | 80 |
| Trångsund | 89 | 86 | 85 |
| Slussens backe, hela varvet | 82 | 79 | 80 |

Före låg grenen 3 till 5 över efter i varje riktning. Talet rör sig med vilka som går förbi: Munkbroleden gav 90 i en körning och 93 i nästa, med 463 och 521 ritanrop. Gränsen efter räknaren visade sig sedan vara 94, inte 96 (mätt, avsnittet Mätt på nätström nedan): marginalen i de här vyerna är 1 på grenen och 3 på `main`, och i backen norrut 0 och 1.

**Samma bild.** Skuggkartan (2048 x 2048, 112 888 täckta texlar) och den färdiga rutan lästes tillbaka i samma stillastående ruta, med djupmaterialen som nu (5) och som förut (35): 0 texlar och 0 bildpunkter skiljer. Samma ruta ritad två gånger: 0 och 0. Kontrollen, folkets skuggor med en saks mått: 30 027 texlar och 1 132 bildpunkter skiljer, så jämförelsen ser ett fel när det finns. Bladet från backen är taget om med rättningen (`blender/cache/artefakter/skyltar/blad_figurer_slussens_backe_fore_efter_delat_djup.png`) och lagt bredvid det sparade: hjälten stilla, i steget och i brantaste slänten ser likadan ut (sett). `figurer_bilder.mjs` är inte upprepbar mellan körningar: ingen bild är lika bit för bit ens mellan två körningar av samma kod, och skriptet väljer den närmaste vuxna i folket, som blev en annan person i körningarna med rättningen. Bladets rutor med folket visar därför samma kvinna i en annan pose, och 14 av de 65 bilderna går inte att jämföra med den förra uppsättningen. Därför den exakta jämförelsen ovan.

**Fynd på `main`, inte rättat: vattnets spegelbild** (rättat i sak efter mätningen på nätström, se nedan). Spegelbilden ritas varannan ruta i ett eget mål utan prov, så varje program som ritar i den blir en pipeline till. Här stod först att en sådan ruta ber om 155 pipelines vid Skeppsbron mot vattnet (riktning 170) och 103 i Slussens backe (riktning 241). Det var bildrutor under spegelbildens uttoning: där har scenen över 250 ritanrop, spegelbilden tonar ut på 0,6 s och ritas sedan inte, och räknaren tog sina rutor för tidigt. I stadigt läge är det andra vyer som går över: Skeppsbron mot 125 grader (96) och Slussens backe mot 61 grader (105). Talen, tiden det kostar och ett sätt att få bort det står i avsnittet Mätt på nätström.

**Domarna** mot fryst kod. `main` (`3e5da1d`, med `husniva-404` ihopslagen) är inslagen i grenen (`4990096`); under `web/` ändrade inslagningen ingenting. Det slutliga webbträdet är `2efc6ddb820c` (commit `b1afc20`). Mot `f4d6d8d79f88`, där de förra domarna gick, skiljer `web/src/terrain.js` (djupmaterialen) och den nya `web/scripts/pipelines.mjs`.

| Domare | Träd | Slutrad |
|---|---|---|
| skyddsnätet | `1ca8797a9dc3` | "6 av 6 kontroller gick igenom på 122 s" |
| skyddsnätet, första körningen | `2efc6ddb820c` | "5 av 6 kontroller gick igenom på 120 s", "FEL  profil      41 s  inget utfall" |
| skyddsnätet, andra körningen (`OM=1`) | `2efc6ddb820c` | "6 av 6 kontroller gick igenom på 124 s", profil "26 av 26" |
| `pipelines.mjs` | `2efc6ddb820c` | "ok  pipelines: 0 frames without the mirror image over 96; 2 with it over 96" |
| `figurer_sok.mjs` | `2efc6ddb820c` | "ok  figurer_sok" |
| cykeln med fingrar | `2efc6ddb820c` | "32 av 32 kontroller, 127 s" |
| bilen | `2efc6ddb820c` | "39 av 39 kontroller, 183 s" |

Profilkontrollen föll en gång på `page.reload: Timeout 30000ms exceeded` (`profil.mjs:76`), efter att profilen skapats och molnet svarat, medan andra agenters domare gick i andra platser. Träden `1ca8797a9dc3` och `2efc6ddb820c` skiljer bara i `scripts/pipelines.mjs`, som kontrollen inte kör. Båda loggarna ligger kvar (`skyddsnat.1.log`, `skyddsnat.2.log`). Orsaken är inte utredd; en körning av två föll. På `1ca8797a9dc3` ligger också en fälld `pipelines.1.log`: räknaren tog då en ruta per riktning och föll på spegelbildens rutor, vilket rättades i `b1afc20`.

Inte körda om på `2efc6ddb820c` (körningarna pausades för batteriets skull): motorcykeln, sparkcykeln, `farja_dack.mjs`, Kastellholmen, väktaren, `skyltar_sok.mjs`, `fasader_sok.mjs`. De stod på `f4d6d8d79f88`; alla tolv är sedan körda på slutträdet `bc92008d2205` (nedan).

**Kvar till nätström** (kört samma kväll, nästa avsnitt). Kommandona står i `blender/cache/skyltar_verktyg/natstrom.sh` i grenens worktree (gitignorerad, vägrar gå på batteri). `pmset -g batt` ensamt före varje steg, och inget annat i maskinen under tidsmätningarna.

1. Servrarna: `zsh natstrom.sh servrar` startar testservern för grenen ur dess worktree och för `main` ur huvudkatalogen (bara läsning; vägrar om något är ocommittat under `web/` där), båda på 127.0.0.1, och skriver portar och PID.
2. `serieMs` i backen med kameran norrut, fem körningar var, `main` och grenen omväxlande (`zsh natstrom.sh serie`), från `web/`:
   `SLOT_EXCLUSIVE=1 URL=http://127.0.0.1:<port> THROTTLE=4 GPUTID=0 FOLK=nara SEK=10 VY=slussbacken TAG=serie_<main|gren>_<1..5> zsh scripts/slot.sh node ../blender/cache/skyltar_verktyg/fart_backe.mjs`
   (`fart.mjs` med vyn `slussbacken` tillagd; talet är `places.slussbacken.serieMs` i `blender/cache/fart/<TAG>.json`). Väntat om orsaken stämmer: grenen som `main`, 7,9 till 8,5 ms, i stället för 10,6 till 11,0.
3. `fart.mjs` strypt fyra gånger på skriptets egna platser, två körningar var, omväxlande (`zsh natstrom.sh fart`):
   `SLOT_EXCLUSIVE=1 URL=http://127.0.0.1:<port> THROTTLE=4 GPUTID=0 FOLK=nara SEK=10 VY=stortorget,vasterlanggatan,jarntorget,skeppsbron TAG=strypt_<main|gren>_<1|2> zsh scripts/slot.sh node scripts/fart.mjs`
4. `husniva_tid.mjs` på grenen (`zsh natstrom.sh husniva`):
   `SLOT_EXCLUSIVE=1 zsh scripts/slot.sh node scripts/husniva_tid.mjs --url http://127.0.0.1:<port> --strypt 4 --json ../blender/cache/fart/husniva_tid_gren.json`
5. De domare som inte körts om på `2efc6ddb820c`, från `web/`: `zsh scripts/domare.sh moto_tangent env FORDON=moto node scripts/fordon_spel.mjs`, `zsh scripts/domare.sh spark_pek env PEK=1 node scripts/spark_spel.mjs`, `zsh scripts/domare.sh farja_dack node scripts/farja_dack.mjs`, `zsh scripts/domare.sh kastell_pek env PEK=1 node scripts/kastell_spel.mjs`, `zsh scripts/domare.sh vaktare_pek env PEK=1 node scripts/vaktare_spel.mjs`, `EGEN=1 zsh scripts/domare.sh skyltar_sok node scripts/skyltar_sok.mjs`, `EGEN=1 zsh scripts/domare.sh fasader_sok node scripts/fasader_sok.mjs`.
6. `zsh natstrom.sh stopp` stoppar de två servrarna på sina PID.

### Mätt på nätström: tiden, gränsen, spegelbilden och slutdomen (2026-12-21 kväll)

`main` (`e67a564`, med sparkcykeln dubbelt så fort) är inslagen i grenen (`af6ac5b`). Slutträdet är `bc92008d2205` (commit `c6f1fc2`). Allt nedan är mätt på nätström med `SLOT_EXCLUSIVE=1`, grenen ur sitt worktree och `main` ur huvudkatalogen på var sin testserver, omväxlande. Datorn var inte ostörd: systemets egna processer (bildanalys, Spotlight, Meddelanden) tog två till fyra kärnor under de första mätningarna (last 3,3 till 7,5). Inget annat av projektets gick.

**De 2,3 till 3,1 ms är borta.** Slussens backe med kameran rakt norrut, hela folket runt henne, fem körningar var (`fart.mjs` med vyn tillagd, `THROTTLE=4 GPUTID=0 FOLK=nara SEK=10`):

| | körning 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|
| `main`, `serieMs` | 7,5 | 7,6 | 8,1 | 7,5 | 7,5 |
| grenen, `serieMs` | 7,5 | 7,6 | 7,5 | 7,4 | 7,5 |
| grenen med djupmaterialen som före rättningen, `serieMs` | 9,8 | 9,9 | 10,0 | | |
| `main`, CPU p50 strypt fyra gånger | 19,7 | 19,7 | 20,7 | 20,1 | 19,7 |
| grenen, CPU p50 strypt fyra gånger | 19,5 | 19,1 | 19,7 | 19,5 | 19,7 |
| grenen med djupmaterialen som förut, CPU p50 | 19,7 | 20,5 | 19,7 | | |

Kontrollen är tagen i samma sittning: rättningen `6cb7e9c` tillbakalagd i arbetsträdet (bara `terrain.js`), tre körningar, och sedan återställd. Rättningen tar alltså bort 2,3 till 2,5 ms, och grenen är som `main`.

**`fart.mjs` strypt fyra gånger** på skriptets egna platser, två körningar var, CPU p50 i ms (`serieMs` inom parentes):

| plats | `main` | grenen |
|---|---|---|
| Stortorget | 20,0 och 20,3 (7,5 och 7,6) | 19,5 och 19,3 (7,5 och 7,6) |
| Västerlånggatan | 20,5 och 20,9 (8,3 och 8,3) | 20,4 och 20,8 (8,3 och 8,2) |
| Järntorget | 20,3 och 19,7 (7,6 och 7,8) | 20,1 och 19,4 (7,6 och 7,3) |
| Skeppsbron | 19,9 och 19,6 (7,9 och 7,7) | 19,5 och 19,4 (7,8 och 7,6) |

Grenen är inte långsammare någonstans; skillnaderna (0,1 till 0,7 ms åt grenens håll) är mindre än vad två körningar av samma kod skiljer.

**Gränsen ligger vid 94 efter räknaren, inte 96.** Backen norrut med en pipeline till i taget: ett av hjältens skuggkastande nät i taget får ett eget djupmaterial med ett annat blandningsläge, som skriver samma bildpunkter. `serieMs`, median över fem varv (`blender/cache/skyltar_verktyg/troskel_tid.mjs`, utanför repot):

| pipelines efter räknaren | 93 | 94 | 95 | 96 | 97 | 98 | 99 | 100 |
|---|---|---|---|---|---|---|---|---|
| grenen, första sidladdningen | | 7,3 | 9,5 | 9,6 | 9,6 | 9,8 | 10,0 | 10,0 |
| grenen, andra | | 7,4 | 9,7 | 9,8 | 9,8 | 9,9 | 10,2 | 10,2 |
| `main` | 7,3 | | 9,6 | | 9,9 | 9,9 | 10,1 | |

Steget är 2,2 ms och ligger mellan 94 och 95; därefter kostar varje pipeline till 0,1 ms. Cachens regel säger 96, så cachen håller två som räknaren inte ser. Vilka är inte utrett (ANGLE:s egna för rensning och kopiering är en gissning). `pipelines.mjs` har därför `MAX` 94 och räknar med två osedda (`c6f1fc2`). Mätt i den här vyn; att de två är lika många överallt är antaget. Stegets läge är det starkaste belägget för orsaken: tiden följer antalet pipelines och inget annat som ändrades.

Det ändrar marginalerna i räkningen ovan. I den tyngsta kända vyn (backen norrut, kameran ställd för hand, inte en av domarens vyer) har grenen 94 och `main` 93: marginalen är 0 på grenen och 1 på `main`. I domarens 64 vyer har grenen flest 93 (Munkbroleden) och `main` flest 91 (Västerlånggatan). Grenen ligger alltså 0 till 3 pipelines över `main` i de tyngsta vyerna också efter rättningen (i backen norrut är den extra en regelvariant av ett fast material i scenens pass), och en vy som ber om en till kostar 2,2 ms på den här datorn.

**`husniva_tid.mjs` faller på sin egen gräns.** Strypt fyra gånger, grenen två körningar: "FEL husniva_tid: houseFix längsta nät under spel 71.5 ms (gräns 30 ms)" och "75.1 ms".

| | grenen | grenen igen | grenen med `?husniva=0` | `main` |
|---|---|---|---|---|
| laddningen: `houseFix` (längsta nät) | 1 113 ms (19,0) | 1 287 ms (25,2) | 7 ms | räknas inte |
| under spel, 168 delar: `houseFix` (längsta nät) | 4 375 ms (71,5) | 4 220 ms (75,1) | 30 ms | räknas inte |
| under spel: backarnas arbete (längsta nät) | 12 255 ms (213,3) | 12 956 ms (223,2) | 7 943 ms (159,6) | 13 262 ms (240,3) |
| längsta bildruta under spel | 266,6 ms | 266,7 ms | 216,7 ms | 266,7 ms |
| bildrutor över 50 ms | 259 | 219 | 230 | 288 |

`main` gör samma arbete sedan husens nivåer slogs ihop 2026-12-14 men räknar det inte (räknarna `fixMs` och `fixMax` finns bara på grenen), så `main`s "0 ms" är inget mått. Husens nivåer lägger 4,2 till 4,4 s arbete på sträckan och gör den längsta bildrutan 50 ms längre (267 mot 217 ms, strypt fyra gånger). Antalet bildrutor över 50 ms skiljer inte mer än körningarna sinsemellan. Gränsen 30 ms i skriptet sattes utan mätning. Inte rättat: det gäller spelet som det står på `main`, inte regeln om figurerna.

**Vattnets spegelbild i stadigt läge** (`spegel_tid.mjs` på `main`; `pipelines.mjs` efter `c6f1fc2`, som väntar en sekund innan den räknar, gav 96 och 105 på både `main` och grenen i en följd om tre platser):

| vy | spegelbildens ruta, pipelines | rutan däremellan |
|---|---|---|
| Skeppsbron mot 125 grader, hela folket runt henne | 96 | 57 |
| Skeppsbron mot 125 grader, spelets eget folk | 94 | 56 |
| Slussens backe mot 61 grader, hela folket | 105 | 61 |
| Slussens backe mot 61 grader, spelets eget folk | 103 | 60 |
| Skeppsbron mot 35 och 80, backen mot 106, 151 och 196 | 51 till 72 | 33 till 44 |
| Skeppsbron mot 170, backen mot 241 | ritas inte (scenen har 254 till 492 ritanrop, gränsen är 250) | 59 till 86 |

Talen rör sig med vad som står i bild. I domarens följd om åtta platser gav grenen 94 vid Skeppsbron mot 125 grader och 73 i backen mot 61 grader, mot 96 och 105 i följden om tre. Ritanropen skiljer också (i backen mot 16 grader 294 mot 407, och utan spegelbild 72 mot 90 pipelines), så något står i bild i den ena följden och inte i den andra. Vad är inte utrett; färjan vid kajen är en gissning, den går efter tidtabell och följderna är olika långa. Domaren ser alltså 64 vyer i ett ögonblick var, inte det tyngsta läget i varje vy.

**Vad det kostar** (`blender/cache/skyltar_verktyg/spegel_tid.mjs`, utanför repot; `main`, bildrutor ritade för hand, median över sju varv om 40 rutor). Tre lägen satta från sidan, utan ändring i spelets kod: spelet som det står; spegelbildens mål med 4 prov som scenens, så att de delar pipelines; utan spegelbild (vattnets läge `himmel`).

| vy (pipelines i spegelbildens ruta) | spelet: spegelruta, medel per ruta | delade pipelines: spegelruta, medel per ruta | utan spegelbild, medel per ruta |
|---|---|---|---|
| Skeppsbron 125, hela folket (96, över) | 9,0 och 7,50 ms | 6,7 och 6,05 ms | 5,34 ms |
| Skeppsbron 125, spelets eget folk (94, ryms) | 5,1 och 4,62 ms | 5,2 och 4,67 ms | 4,01 ms |
| Slussens backe 61, hela folket (105, över) | 9,6 och 7,75 ms | 6,8 och 6,09 ms | 5,33 ms |
| Slussens backe 61, spelets eget folk (103, över) | 8,2 och 6,53 ms | 5,4 och 4,89 ms | 4,25 ms |

Där spegelbildens ruta är över gränsen kostar det 2,3 till 2,8 ms i varje sådan ruta och 1,45 till 1,66 ms per bildruta i medel. Där den ryms (94) finns ingen skillnad, vilket är kontrollen. Med delade pipelines kostar spegelbilden 0,6 till 0,8 ms per bildruta över ingen spegelbild; som spelet står kostar den 2,2 till 2,4 ms där den är över. Under uttoningen (0,6 s efter att vyn blivit för tung) ber dess rutor om 100 till 155; det är ungefär 18 av dess rutor per gång (egen räkning: 0,6 s i 60 bilder per sekund, varannan ruta).

Sättet som prövades, spegelbildens mål med 4 prov, tar spegelbildens ruta från 96 till 58 och från 105 till 62 pipelines. Det ändrar bilden i vattnet (kanterna i spegelbilden blir mjukare) och är inte sett i bild. Inte gjort: det är Kims beslut.

**Slutdomen** på `bc92008d2205` (commit `c6f1fc2`), alla genom `domare.sh`, en körning var:

| Domare | Slutrad |
|---|---|
| skyddsnätet | "6 av 6 kontroller gick igenom på 127 s" (profil "26 av 26") |
| motorcykeln | "35 av 35 kontroller, 133 s" |
| sparkcykeln med fingrar | "44 av 44 kontroller, 184 s" |
| `farja_dack.mjs` | "17 av 17" |
| Kastellholmen med fingrar | "57 av 57" |
| väktaren med fingrar | "40 av 40 kontroller, 22 s" |
| cykeln med fingrar | "32 av 32 kontroller, 140 s" |
| bilen | "39 av 39 kontroller, 178 s" |
| `skyltar_sok.mjs` | "ok  skeva som spelet ritar nu: 0, formfel: 1" |
| `fasader_sok.mjs` | "ok  skeva trianglar nu: 28072 av 11632980" |
| `figurer_sok.mjs` | "ok  figurer_sok" |
| `pipelines.mjs` | "ok  pipelines: 0 frames without the mirror image over 94; 0 with it over 94" |

Profilkontrollen föll inte igen. `husniva_tid.mjs` är ingen av domarna och faller som ovan.

**Inte verifierat:** ingen iPad och ingen Safari (gränsen är läst i WebKits kopia av ANGLE, inte mätt där); att räknarens två osedda är lika många i varje vy; spegelbilden med 4 prov i bild.

## Husens nivåer frågas bara där området har filen (2026-12-21)

Deploy 14: varje laddning av Skeppsholmen gav 404 i konsolen på `/assets/regions/skeppsholmen/terrain_houses.json`. `terrain.js` hämtade filen i varje område, och Skeppsholmen har ingen. Utfallet i spelet var rätt (inga rättade husnivåer där), men domarnas "inga sidfel" föll mot produktionen.

**Rättningen.** Området märks i `web/src/region.js`: `houseLevels: true` på Gamla stan, samma mönster som `dressing: true` för `dressing.json` och `sidewalks.json`. `loadTerrain` frågar bara där märket står (`regionAt(base)`). Spelet ritar som förut: Gamla stan rättar 955 nät vid start och Skeppsholmen 0 (mätt efter rättningen; före den gav hämtningen på Skeppsholmen ingen fil, läst ur koden), och `skyltar_sok.mjs` och `fasader_sok.mjs` ger samma tal som före.

**Varför märket ligger i koden.** `build_terrain.py` skriver `terrain.json` från början vid varje ombyggnad, så en nyckel där hade försvunnit tyst nästa gång terrängen byggs. En tom fil med noll hus är en väg `houseFix` aldrig har gått. Märket i `region.js` rörs inte av en ombyggnad. Det ett märke kan göra fel är att säga något annat än mappen, och det fäller en kontroll åt båda håll: röktestet (`src/tests/smoke.mjs`, i skyddsnätet) håller varje områdes märken mot filerna på disk (`OPTIONAL_FILES` i `region.js`). Ett märke utan fil och en fil utan märke ger båda FAIL, utan att testet går till området. `house_levels.py` säger i sin utskrift att spelet bara läser filen där området är märkt. När `skyltar-hus` bygger filen för Skeppsholmen sätts märket i samma steg; glöms det faller röktestet.

**Testservern svarar 404 på filer som inte finns** (`appType: 'mpa'` i `web/src/tests/vite.test.config.mjs`). Förut svarade den `index.html` med 200 på varje okänd sökväg, så felet syntes inte lokalt. `/`, `index.html`, `krediter.html`, `/krediter` och `tests/*.html` svarar 200 som förut (prövat med curl), och skyddsnätet och alla domare ovan gick mot den nya servern. Före rättningen, mot den nya servern (träd `4288ef693d66`): väktaren med fingrar "39 av 40 kontroller, 20 s" med "FEL  inga sidfel  Failed to load resource: the server responded with a status of 404 (Not Found)", samma som mot produktionen. Efter (träd `f4d6d8d79f88`): "40 av 40 kontroller, 22 s". `vite.fore.config.mjs` (servern över en annan public-katalog) är orörd.

**Fler dolda 404.** Inga i domarna: skyddsnätets sex loggar, cykeln, bilen, motorcykeln, sparkcykeln, färjans däck, Kastellholmen och väktaren har inga 404 på det slutliga trädet, och röktestet skriver "404: []". Utanför domarna: `krediter.html` ger 404 på `/favicon.ico`, eftersom sidan saknar den ikonlänk `index.html` har. Inte rättat.

## Hus mellan två gator lutar tvärs över (2026-12-22, grenen `hus-nivaer`)

**Felet.** Ett hus har en nivå i höjdmodellen (`terrain.bin`, husens kanal), medianen av gatan runt det. Ett hus mellan en hög gata och en låg, som raderna mellan Baggensgatan och Österlånggatan (9 m på 23 m), har då den höga gatan långt över sin nivå och den låga långt under: på den ena sidan trycks bottenvåningen ihop och viks ner under gatan, på den andra dras den ut till flera gånger sin höjd, och skyltarna följer med.

**Två regler är prövade**, båda i `tools/terrain/house_levels.py --tilt`. Ett lutat hus får planet `yc + gx (x - cx) + gz (z - cz)` i stället för en nivå.

- **B, fri lutning** (`TILT_FREE=1`): planet passas mot marken vid foten av alla öppna sidor. 138 hus lutar, brantast 64 %.
- **C, lutning bara tvärs** (standard, grenens filer): planet lutar bara tvärs över huset, från den ena gatan till den andra, och är vågrätt längs gatorna. En sida räknas bara där man kan stå framför den (navets största sammanhängande mark, `city.json` `nav`), så en sluten gård säger ingenting. Ett hus med gatorna längs en linje, ett hus vars plan faller under 0,3 m och ett hus där minst 4 m gatufasad ändå skulle luta över 5 % (`LEAN_LEN`, `LEAN_MAX`) behåller sin nivå. 55 hus lutar, brantast 42 %.

Storkyrkan (rum med eget plant golv, `interiors[].flat`) behåller alltid sin nivå. Filens skala och markens kanal rörs inte. De rutor lutningen ändrar ligger med sina gamla värden i `terrain_level.bin` (index som Uint32, sedan värden som Uint16), och `terrain_houses.json` behåller husets enda nivå som `y` och får planet som `t: [yc, gx, gz]` och `c: [cx, cz]`. Verktyget går att köra om: samma filer byte för byte (kört).

**Växeln `?lutning=0`** hämtar `terrain_level.bin`, lägger tillbaka husens kanal och läser varje hus på sin enda nivå. Mätt i Node över 112 delar, 5 716 nät och 18 412 430 hörn, med C:s filer: "ok  ?lutning=0 mot main, nät för nät (delningen, aLiftFix, slag, liftFix, gränsernas klot, byte för byte): 0 nät skiljer". Med lutningen på flyttas inget hörn i 314 av de 388 olutade husen; i 74 flyttas 15 773 hörn, som är grannens tak och gavel över fotavtrycket eller ringen 2 till 4 m runt ett lutat hus, och 286 hörn i 10 nät får ett annat hus än på `main` (som mest 2,84 m, en lykta vid (0,74, 91,31)). "ok  oförklarade hörn: 0".

**Mätt** (Node; A är `main`, före). `web/scripts/hus_sok.mjs` är ny och räknar gatan vid fasadens fot, fasadens lutning, takets fall, rummens höjd, dörrarna, sakerna på väggarna och brandväggarnas kil, vid varje öppen sida och bara där man kan stå.

| Mått | A (`main`) | B fri | C tvärs |
|---|---|---|---|
| hus som lutar | 0 | 138 | 55 |
| hus över 1,2 m från gatan, där man kan stå | 116 | 8 | 69 |
| samma, över 2 m / över 4 m | 62 / 17 | 1 / 0 | 25 / 6 |
| värst där man kan stå (m) | 8,53 | 2,31 | 7,38 |
| `sjunkna` i `skyltar_sok.mjs` (varje öppen sida) | 140 | 10 | 93 |
| samma, mätt 1,2 m ut i gatan som före 2026-12-22 | 146 | 20 | 101 |
| `hojd` | 159 | 25 | 114 |
| `skev` nu, `form`, `skylt`, `stupror` | 0, 1, 0, 0 | 0, 1, 0, 0 | 0, 1, 0, 0 |
| `trappsteg` över 2 m | 73 | 21 | 75 |
| skeva trianglar nu (`fasader_sok.mjs`), m² | 28 072, 4 298 | 27 082, 4 118 | 27 645, 4 269 |
| (a) gatufasadsträckor man kan stå framför som lutar över 5 % / 10 % / 20 % | 0 | 229 / 77 / 10 | 0 / 0 / 0 |
| (a) samma i fasadmeter över 5 % | 0 | 2 612 | 0 |
| (a) vid varje öppen sida, över 5 % / 20 % | 0 | 393 / 24 | 16 / 4 |
| (b) tak som faller över 2 m / 4 m / 6 m över huset | 0 | 107 / 36 / 14 | 39 / 15 / 7 |
| (b) störst fall (m) | 0 | 9,4 | 8,56 |
| (c) rum där golvet faller över 0,3 m / 1 m (marken under) | 97 / 59 | 97 / 59 | 97 / 59 |
| (c) rum med höjd under 2,0 m någonstans / tak under golvet / över 4,0 m | 36 / 9 / 20 | 7 / 2 / 3 | 23 / 4 / 9 |
| (d) trösklar över 0,10 m från gatan (som mest 0,31 m) | 26 | 26 | 26 |
| (d) dörrar ritade lägre än 1,9 m / högre än 3,0 m (byggda 2,4) | 3 / 15 | 2 / 1 | 4 / 7 |
| (e) saker på väggar där väggen lutar över 5 % bakom saken (av 4 056) | 0 | 557 | 6 |
| (e) sakens ändar över 0,10 m isär mot väggens linjer | 0 | 124 | 1 |
| (f) brandväggar med steg över 2 m / över 4 m | 73 / 18 | 21 / 8 | 75 / 16 |
| (f) brandväggar där steget ändras över 1 m längs väggen (kil), störst | 0 | 55, 8,21 m | 39, 6,05 m |

**Sett i bild** (27 vyer, `web/scripts/hus_bilder.mjs`; bladen `blender/cache/artefakter/hus/blad3_samlat_01.png` till `09.png` med A, B och C sida vid sida, och `blad_samlat_*.png` med A och B):
- Butiksbrädan Original och Österlånggatan norrut: på `main` är dörren utdragen flera meter och buxbomskloten sträckta; med B och C står en vanlig dörr med brädan strax över. Old Town Lodge på Baggensgatan: på `main` står fönstren en trappa upp i gatunivå; med B är skyltfönstren skeva parallellogram, med C står de rakt. Raderna mellan Västerlånggatan och Prästgatan: lika rättade med B och C.
- B är sämre än `main` på tre ställen: hörnet Storkyrkobrinken och Prästgatan (skyltfönster och blomlådor lutar omkring 15° och möter den vågräta grannfasaden i vinkel), huset vid Mynttorgets ramp (22 % längs 33 m) och gårdssidan av huset vid (164, 67) (listen går på snedden). Med C är alla tre som på `main`.
- Taken från 45 m över Skeppsbron och över Västerlånggatans rad: med B och C lutar de lutade husens tak tvärs över huset och bildar en sammanhängande sluttande massa. Inga revor. Från färjan syns ingen skillnad i siluetten.
- Rummen Ölbaronerna och Original: golvet är en ramp före och efter (det följer marken), taket följer huset. På `main` ligger taket under golvet längst in, med B och C står rummet med väggar och tavlor. Cronan och Gamla Stans Lykta ligger i hus som C lämnar på en nivå.

**Sämre med C än på `main`:** taken på de 55 husen (ovan), 39 brandväggar med en kil över 1 m där ett lutat hus möter ett på en nivå, och en dörr till som ritas lägre än 1,9 m.

**Kvar efter C:** 69 hus över 1,2 m från gatan där man kan stå, värst huset vid Mynttorgets ramp (7,38 m) och husen vid Mårten Trotzigs gränd (5,0 m). 45 av de 61 hus regeln lämnar är hörnhus där lutningen skulle ge en lutande gatufasad. Ett verkligt hus där har vågräta våningar och en sockel som växer nerför backen, och en våning mer på den låga sidan. Det kräver hus byggda på absoluta höjder, eller hus delade i en främre och en bakre del med var sin nivå; båda är en ombyggnad i Blender.

**Synligheten (PVS)** är bakad på bilden med husen på en nivå och är inte bakad om. Med C:s filer skiljer bilderna med och utan `?pvs=0` under 0,4 % av bildpunkterna i vyerna utomhus, utom från färjan (12,6 %, vattnet rör sig). I vyn vid Gamla Stans Lykta skiljer ett block i gatans slut (`blender/cache/artefakter/hus/pvs_skillnad.png`). Samma jämförelse är inte gjord på `main`, så orsaken är inte visad. Baka om om lutningen slås ihop.

**`aLiftFix` i minnet** (mätt i webbläsare efter rundan Stortorget, Västerlånggatan, Skeppsbron och löpslingan, `fart.mjs`, två körningar var, med B:s filer): GPU-minne 1 127,3 och 1 127,3 MB mot 1 080,5 och 1 074,9 MB med `?husniva=0`; buffertarna 382,5 och 382,5 MB mot 335,7 och 330,2 MB. Attributet kostar alltså 47 till 52 MB i GPU-buffertar. JS-sidans ArrayBuffer-minne skiljer 94 till 113 MB; varför det är dubbelt så mycket är inte spårat. Ett mindre format måste bytas i alla stadens nät på en gång (delarna, siluetterna, skyltarna och gatulivet), eftersom attributets typ ingår i pipelinens nyckel och gränsen är 94 pipelines. Två vägar, ingen byggd: ett normaliserat Int16-par (halva minnet, upplösning under en millimeter över ±16 m, samma shader så när som på en skala) eller ett enda tal vikt på CPU:n som `mix(fix.x, fix.y, smoothstep(0.15, 3.5, y))` (algebraiskt lika, men bara där hörnets höjd på CPU:n är den shadern ser, vilket inte gäller instansade eller speglade nät).

**Domarna** på trädet `6f3fa75eb2cd`, genom `domare.sh`: `skyltar_sok` "ok  skeva som spelet ritar nu: 0, formfel: 1", `fasader_sok` "ok  skeva trianglar nu: 27645 av 11632980", `pipelines` "ok  pipelines: 0 frames without the mirror image over 94; 0 with it over 94". **Inte kört:** skyddsnätet, kameran, figurerna, cykeln, bilen, motorcykeln och färjans däck: datorn stod på batteri med locket stängt och sov utom korta uppvaknanden (`pipelines` tog 2 timmar 17 minuter).

## Kvar: kräver beslut eller ombygge

Rangordnat efter hur mycket som syns.

1. **Hus nedsänkta i gatan eller utdragna (`sjunkna` 146 hus, `hojd` 159 skyltar på `main`; delvis rättat på grenen `hus-nivaer`, avsnittet ovan: 55 hus lutar tvärs över, 69 hus kvar där man kan stå).** Det följande beskriver `main`. Ett hus har en nivå, men gatorna runt det ligger olika högt. 146 hus ligger mer än 1,2 m från gatan utanför någon sida, 76 mer än 2 m och 22 mer än 4 m. Värst är kvarteren mellan Baggensgatan (x 145) och Österlånggatan (x 168): hus 1097511192 vid (148,35, 85,4) har gatan 8,81 m under sin nivå på andra sidan. Där är bottenvåningen nedsänkt i gatan på den höga sidan och utdragen på den låga, och skyltarna följer med: butiksbrädan "Original" (169,8, 93,05) har underkanten 11,14 m över gatan, "Old Town Lodge" (145,13, 135,76) ligger 4,02 m under den. Bilder: `fynd_hojd_original.png`, `fynd_hojd_old_town_lodge.png`. Platser: `teleport(173.15, 94.04, 286)` och `teleport(141.63, 135.78, 90)`, närmaste genväg `?shortcut=jarntorget`. Att flytta bara skylten vore fel, den sitter rätt på sin fasad. Rättningen är en nivå per fasad eller hus byggda i absoluta höjder (som Junotäppan), alltså ett beslut och ett ombygge av terrängen.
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
