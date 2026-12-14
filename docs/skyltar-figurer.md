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

## Kvar: kräver beslut eller ombygge

Rangordnat efter hur mycket som syns.

1. **Hus nedsänkta i gatan eller utdragna (`sjunkna` 146 hus, `hojd` 159 skyltar).** Ett hus har en nivå, men gatorna runt det ligger olika högt. 146 hus ligger mer än 1,2 m från gatan utanför någon sida, 76 mer än 2 m och 22 mer än 4 m. Värst är kvarteren mellan Baggensgatan (x 145) och Österlånggatan (x 168): hus 1097511192 vid (148,35, 85,4) har gatan 8,81 m under sin nivå på andra sidan. Där är bottenvåningen nedsänkt i gatan på den höga sidan och utdragen på den låga, och skyltarna följer med: butiksbrädan "Original" (169,8, 93,05) har underkanten 11,14 m över gatan, "Old Town Lodge" (145,13, 135,76) ligger 4,02 m under den. Bilder: `fynd_hojd_original.png`, `fynd_hojd_old_town_lodge.png`. Platser: `teleport(173.15, 94.04, 286)` och `teleport(141.63, 135.78, 90)`, närmaste genväg `?shortcut=jarntorget`. Att flytta bara skylten vore fel, den sitter rätt på sin fasad. Rättningen är en nivå per fasad eller hus byggda i absoluta höjder (som Junotäppan), alltså ett beslut och ett ombygge av terrängen.
2. **Figurer på brant mark.** Regeln att varje hörn lyfts av marken under sig drar en figur snett i backar också utan trottoarkant: på 15,4 % av den gångbara marken lyfts ett huvud mer än 2 cm ojämnt (10 % lutning) och på 3,8 % mer än 5 cm. Värst: vid Slussen (215,38, 392,88) stiger marken 36,6 cm över ett huvuds bredd och figuren smetas ut uppför slänten (`figur_brant_mark_slussen_hel.png`; `?shortcut=slussen`, sedan `teleport(215.38, 392.88, 0)`). Mest brant gångbar mark, i kvarter om 16 m: vid (132, -270), (157, -228), (150, -240) och (122, -285) norr om slottet (10 cm över ett huvud), vid (-80, -187) och (-82, -161) väster om slottet (21 och 18 cm), vid (125, -112), (112, -154) och (169, -10), och vid (152, 144) söder om Köpmantorget; 297 kvarter har något av det. Rättningen är att en figur rider som en bit ovanför knäna: lyftet tas vid figurens egen plats i stället för vid varje hörn. Det kräver figurens plats i hörnprogrammet för varje nät och för allt den håller i (blastern, telefonen, cykeln), och ändrar hur fötterna står i trappor. Inte byggt: det är ett eget steg med egen domare (`figurer_sok.mjs --strikt`).
3. **Skeva tak och fasader kvar (4 298 m²).** Syns i `skylt_efter_05.png`: listen till höger om skylten "Österlånggatan 34" vid (149, 236) går fortfarande snett. Plåttak 2 024 m² och puts 1 556 m², där en takbit eller en fasad inte hör till ett enda hus i planen (landmärken över flera fotavtryck, hus utan egen nivå i `terrain_houses.json`). Delarna med mest: t2_4 (värst 1,70 m vid (168,8, 271,9)), t3_-3 (2,13 m vid (190,9, -134,5)), t0_-1 (0,76 m vid (45,9, -31,3)), t-3_-2 (1,43 m vid (-152,2, -76,0)), t0_3 (2,41 m vid (32,6, 192,5)). `node scripts/fasader_sok.mjs --del t2_4` ger platserna.
4. **Samma butik skyltad två gånger (`dubbel` 219).** Gatulivets hängskylt (`dressing.json`) och skyltarnas butiksbräda (`signs.json`) vet inte om varandra, och sitter upp till 4,67 m isär ("Gamla stans bokhandel" vid (-164,53, -10,42)). Syns i `skylt_efter_01.png` (Frövi) och `fynd_hojd_original.png`. Ett beslut: en av dem, eller båda med avsikt.
5. **Två plåtar i varandra (`skylt` 2).** Butiksbrädorna "Nail Houze" och "Jordnära" går 1,18 m in i varandra vid (-175,78, -10,55) och läses "NAIL HOUZENÄRA" (`fynd_skylt_nail_houze.png`, `teleport(-173.03, -12.72, 232)`, närmast `?shortcut=vasterlanggatan`); gatuskyltarna "Mynttorget" och "Högvaktstrappan" 6 cm vid (-70,15, -195,33) (`?shortcut=motorcykeln`). `build_signs.py` lägger två butiker i samma hus utan att se den andra brädan.
6. **Nätet större än datan säger (`form` 3).** Gatuskyltarna "Gåsgränd" (-200,27, 54,01) och "Yxsmedsgränd" (-122,4, 55,98) är 0,97 x 0,5 m respektive 1,2 x 0,56 m i nätet mot 0,73 x 0,4 och 1,03 x 0,4 m i datan. I bild (`fynd_form_gasgrand.png`) ser plåten hel ut men är större än grannarna. "STÄNGT" vid tunnelbanan (-179,04, 223,06) lutar med avsikt och är inget fel.
7. **Skeppsholmen** har ingen `terrain_houses.json` (planen saknas i cachen), så husen där läser den blandade nivån som förut. Inte räknat hur många brandväggar det gäller.

## Inte sökt

- Normaler: inget mått på vända eller trasiga normaler, varken på figurer eller hus.
- Folkets nät på avstånd (förenklade nät, instansering): lästa i koden, inte mätta. Sökningen i spelet mäter de figurer som har skinnade nät där den står.
- Flygödlan och svanödlan: testsidan hittar inga klipp hos dem (de laddas på annat sätt), så deras nät är inte mätta.
- Mormor och berättelsens figurer i sina scener, och djuren på gården i spelet: bara deras nät och klipp på testsidan, inte som spelet ställer dem.
- Titta-mot utanför sin gräns: mätt som skala och snedhet hos huvudbenet (0,00), inte som vinkel mot kroppen.
- Skeppsholmen och Kastellholmen: sökningarna läser `assets/city/`.
- iPad och Safari: allt är mätt i headless Chrome på en Mac. Kostnaden för `houseFix` vid laddning är mätt i Node, inte på en långsam enhet.
- Skyltarnas bild (`signs.bin`) är inte byggd om: skyltarna sitter där de satt, bara lyftet är ändrat.
