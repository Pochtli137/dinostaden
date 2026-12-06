# Cykeln (2026-12-01)

Kim 2026-12-01: "fixa så att man kan få en cykel vid cykelaffären och cykla runt på den."

Märkning: **mätt** (min körning, headless Chrome på M3 Max), **sett** (bilder jag tittat på), **val** (mitt beslut, går att ändra), **inte prövat**.

## Vad som finns

- **Affären.** Skylten "Gamla Stans Cykel" sitter på Lilla Nygatan 10 (`city/dressing.json`, fasaden med tre skyltfönster och porten nr 10 till höger). Tre cyklar står snett på rad under skylten och är affärens (en mesh per material för alla tre, lacken i hörnfärgerna, tre ritanrop). Den fjärde står för sig i radens ände, nästan längs gatan, och är hennes.
- **Ta den.** Inom 2,1 m från cykeln visas tangenten E bredvid den (samma ruta som vid dem man pratar med); E tar den. Med fingrar: ett tryck på cykeln (i skärmens högra halva; den vänstra är spakens, och en tumme som landade nära cykeln satte henne på den av misstag), eller knappen Cykla som dyker upp bredvid Skjut (som dörrens knapp). Gratis, inget uppdrag, från start.
- **Cykla.** W trampar (7,5 m/s), Shift eller spaken långt ut ger högsta fart (10 m/s; hon springer 7,5 och joggar 5,0). A och D eller spaken svänger: i en båge som blir vidare med farten, cykeln lutar inåt. S bromsar och backar sedan med fötterna. Släpper hon gasen rullar cykeln. Uppför går det trögare, nerför fortare (högst 11 m/s). Stilla sätter hon ner vänsterfoten.
- **Av.** E igen, eller knappen Kliv av. I fart bromsar hon först. Cykeln står kvar på sitt stöd där hon ställde den och tas igen med E.
- **Hjälpen.** Framför en vägg bromsar cykeln själv så att hon hinner stanna (ner till 2,2 m/s). Mot en vägg i sned vinkel vrids cykeln längs den i stället för att stanna.
- **Ringklockan.** Skjutknappen (mellanslag, klick, pekknappen som då heter Plinga) ringer. Blastern är borta ur handen medan hon cyklar.

## Valen

| Fråga | Val | Varför |
|---|---|---|
| Minns cykeln sin plats i profilen? | Nej, bara under spelomgången | Profilen sparar inte var hon står (Fortsätt börjar vid uppdragets start), så en sparad cykelplats hade legat långt från henne. Efter en omladdning står cykeln vid affären. Inget i `save.js` är ändrat |
| En ny cykel | Hennes cykel är alltid en och samma. Står den inte vid affären och hon går dit, tar E "en ny": cykeln flyttas till sin plats i raden i nästa färg | Hon kan aldrig bli utan, och det finns aldrig två att hålla reda på |
| Följe (Pharmarium, barnet i gränden, Källaren) | Cykeln går inte att ta medan någon följer henne, och börjar ett följe gå med henne kliver hon av | Uppdragen handlar om att hålla ihop följet; det går 5 m/s och hade tappats direkt |
| Folk på gatan | Den som står i vägen (inom 7 m framför och cykelns bredd) får en ringning och kliver åt sidan med 1,5 m/s, och cykeln bromsar till 2 m/s förbi | Det snälla: ingen körs igenom och ingen skräms |
| Dinosaurier | Jagar som vanligt. Ett bett: hon sitter kvar och tappar halva farten (`BITE_OFF: true` tar henne av i stället) | Få och lätt gäller. Först tog ett bett henne av cykeln: i tre minuters fri lek runt slingan hände det 15 gånger, varje gång bredvid djuret som bet (`scripts/cykel_regi.mjs`). Alla djur springer långsammare än hennes jogg (`docs/regi.md`), så cykeln gör det lättare att komma undan |
| Dörrar och hus | Rakt mot en öppen dörr bromsar cykeln, och hon kliver av utanför. Cykeln kommer aldrig in i ett hus | |
| Färjan | Inom 5 m från landgången kliver hon av; cykeln stannar på kajen | Cykeln hör till Gamla stan i den här leveransen |
| Samtal, minispel, berättelsens stunder | Hon är av cykeln i samma bildruta som scenen tar över | |
| Kameran vid påstigning | Klipper till bakom henne | Lämnad att svänga själv gick den genom fasaden bredvid |
| Toppfart | 10 m/s (1,33 gånger löpfarten), 11 nerför | Se Strömningen nedan: delarna hinner med. Högre än så blir svårt i gränder på 2,4 m |
| Med fingrar | Tummen av spaken bromsar (2,6 m/s²) | Skärmen har ingen bromsknapp, och en nioåring släpper när det går för fort |
| Parkerad cykel | En mjuk cirkel (0,4 m) som hon går runt; folk och dinosaurier går igenom den | Den kan aldrig stänga en gränd |
| Modell | Egen, byggd i Blender | Se nedan |
| Ljud | Egen syntes | Se nedan |

## Rattarna

Allt som känns står överst i `web/src/bike.js`, i `BIKE`, med en rad svenska per värde: farterna (`CRUISE`, `TOP`), hur fort den tar fart och rullar ut (`ACCEL`, `ROLL`, `DRAG`, `BRAKE`), svängen (`GRIP`, `TURN_MAX`, `LEAN_MAX`), backarna (`HILL`), hjälpen framför väggar och folk, kroppens lutning, växeln (`GEAR`), var cyklarna står vid affären och lackens färger (`COLOURS`).

## Hur den är byggd

- **Modellen** (`blender/cykel.py`, ut `web/public/assets/cykel.glb`, 218 kB, 7 900 trianglar): en svensk stadscykel med låg ram, hela skärmar, kedjeskydd, pakethållare, flätad korg, ringklocka och ljusa däcksidor. Letat först 2026-12-01: Poly Pizza har ett tiotal cyklar, de flesta Poly by Googles (CC BY, inte CC0), och alla är en enda mesh. Spelet behöver hjulen, veven, pedalerna, styret och sadeln som egna delar och punkterna där händer, fötter och säte ska vara, så den är byggd från grunden som svanödlan. Jag laddade inte ner och granskade varje träff; att ingen CC0-modell med lösa delar finns är alltså **inte prövat** fullt ut. Färgerna är vertexfärger på tre material (lack, mjukt, metall); lacken är vit i filen och färgas i spelet.
- **Hennes pose.** Det finns inget cykelklipp. Hennes stående klipp (`stand`) är grunden, och varje bildruta läggs posen på i `bike.js` `_pose`: sadeln skjuts längs sadelröret efter hennes benlängd (benet 93 % sträckt i pedalens bottenläge), höfterna sätts på sadeln, bålen lutar fram (17 grader, 11 till i högsta fart, och mer när styret är vridet så långt att armen inte räcker), fötterna följer pedalerna och händerna håller handtagen med tvåbens-IK (som telefonen i `story.js`), fingrarna kröks runt greppet. Benen går alltså runt exakt med veven, 2,6 hjulvarv per trampvarv. Båda hjältarna, utan egna värden. Benen som posen rört läggs tillbaka före nästa mixning (`restore`).
- **Fysiken** (`ride`): fart längs cykelns riktning, girhastighet högst `GRIP / fart`, lutning `atan(fart · gir / g)`. Kollision som hennes egen (navets cirkel och rutor) plus en cirkel vid varje hjul mot väggarna; en vägg som knuffar ett hjul åt sidan vrider cykeln längs väggen.
- **Styrningen** (`before`, `controls`): kamerans kontroller (`camera/re4.js`) får bara blicken medan hon cyklar. Tangenterna och spaken styr cykeln i `bike.js`, och det testbotarna vrider henne (`__game.auto`) blir cykelns önskan som den följer i sin egen båge.
- **Inkopplingen:** `game/update.js` (styrningen, `ride` i stället för `hero.update`, `guard` först i bildrutan), `game/boot.js` (laddningen, ljudens manifest), `game/touch.js` och `index.html` (knappen), `people.js` (steget åt sidan, tre rader), `game/hooks.js` (`__game.bike()`, `bikeAct()`, `cykeln()`).
- **Ljuden** (`tools/audio/sfx/cykel_sfx.py`, `manifest_cykel.json`): ringklocka (tre varianter), däck mot kullersten (loop, nivån följer farten), frihjulets tickande när hon rullar, en duns mot vägg. Allt egen syntes. Kenneys paket har ingen ringklocka och Freesound kräver inloggning. Ingen har lyssnat på dem: **inte prövat**.

## Domare

`web/scripts/cykel_spel.mjs` spelar det med riktiga tangenter (`PEK=1` med fingrar, `HJALTE=kille`): till fots från start till affären (141 m), på cykeln, en slinga på 540 m (Lilla Nygatan, Kåkbrinken upp till Stortorget: 5,5 m stigning på 43 m i en gränd som är 2,4 m bred, runt torget, ner igen, Västerlånggatan, Yxsmedsgränd, hem), av, in genom dörren till The Hairy Pig och ut, på igen, och en ny cykel vid affären. Var 0,05:e sekund av färden prövas att linjen från förra läget är fri från väggar, att hjulen står på hennes sida om väggarna och att marken går att stå på. Sedan med spelets krokar: skjutknappen, ett bett, följe, rakt mot en dörr, någon som står i vägen, färjans landgång.

`web/scripts/cykel_regi.mjs` jämför regissören med henne till fots och på cykel: tre minuters fri lek runt slingan, boten styr.

**Mätt** (testservern 5262, sista koden): med tangenter 31 av 31 kontroller för tjejen och 31 av 31 för killen, med fingrar 31 av 31. Ur tangentkörningen:

| | |
|---|---|
| Farten | cykeln som mest 11,0 m/s (nerför), 10 på plan mark; hon springer 7,5: 1,33 till 1,47 gånger |
| Slingan | 533 m på 56 s speltid, 1 315 lägen prövade |
| Genom en vägg | 0 steg, 0 lägen med ett hjul bortom en vägg, 0 lägen på mark hon inte kan stå på |
| Fastnat | 0 gånger stilla över 1 s med gasen i (längst 0,1 s), 2 till 6 dunsar mot väggar per varv |
| Backen | 5,5 m upp på 43 m i Kåkbrinkens smala del på 6,7 s (6,5 m/s); ner 9 till 10 m/s i snitt |
| Fötter och händer | 0,0 cm från pedalerna och handtagen som mest, hela vägen (IK:n når alltid) |
| Cykeln kvar | på centimetern där hon lämnade den efter dörren in och ut |
| Någon i vägen, öppen gata | ringde 1 gång, 6,4 ner till 2,0 m/s förbi, närmast 1,57 m från cykelns mitt, personen klev 1,6 m åt sidan |
| Någon i vägen, gränd 2,36 m | ringde 2 gånger, 2,0 m/s förbi, närmast 0,66 m, aldrig stilla |
| Ett bett | 5,6 till 2,9 m/s, hon sitter kvar |
| Dörr, följe, landgång | av cykeln med rätt orsak i loggen; cykeln kvar utanför dörren och 6,3 m från landgången |
| Sidfel | inga |

Det körningarna hittade på vägen, och som är lagat: spakens tumme som landade nära cykeln satte henne på den (trycket på cykeln gäller nu bara i skärmens högra halva); någon som stod i en gränd stoppade henne för gott (cykelns cirkel mot folket var större än den de går undan för); med fingrar rullade cykeln 18 m förbi dit hon skulle (tummen av spaken bromsar nu); händerna nådde inte handtagen med styret vridet (bålen lutar efter); kameran efter påstigningen (lämnad att svänga själv gick den genom fasaden och visade en sekund mark och vägg: den klipper nu till bakom henne, och hennes cykel står längs gatan i radens ände, där det finns plats bakom).

Regissören (**mätt**, `cykel_regi.mjs`, tre minuters fri lek runt slingan, boten styr och skjuter aldrig): till fots kom 9 dinosaurier, på cykel 9; flest levande 5 och flest inom 120 m 4 i båda, flest jagande samtidigt 2 i båda. Taken håller. På cykeln blev hon biten 5 gånger på tre minuter och satt kvar.

Bilderna ligger i `blender/cache/cykel/<tangent|pek>[_kille]/`; `python3 -I tools/figures/cykel_blad.py` gör blad av dem (påstigning, ett trampvarv, en sväng och avstigning från sidan och bakifrån, och spelets egen kamera var halv sekund längs slingan).

**Sett** i bladen: hon sitter på sadeln med händerna på handtagen och fötterna på pedalerna, benen går runt med veven, hjulen snurrar, cykeln och hon lutar inåt i svängen, vid stopp står vänsterfoten i marken, påstigningen och avstigningen glider utan hopp. Kameran ligger bakom henne genom gränderna. Efter påstigningen ligger kameran bakom henne längs gatan från första bilden.

## Bildtid och strömning

**Bildtiden** (**mätt**: `web/scripts/fart.mjs`, `THROTTLE=4 GPUTID=0`, `SLOT_EXCLUSIVE=1`, 1280 x 720, två varv om vartannat; före är master `4df9101` serverad ur en export av samma commit). CPU per bildruta p50/p95 i ms och bildrutor över 33 ms:

| | Före | Efter |
|---|---|---|
| Västerlånggatan, stående | 21,0/24,8 (27 av 348) och 23,4/32,5 (39 av 298) | 22,7/32,8 (34 av 312) och 22,2/25,6 (27 av 333) |
| Lilla Nygatan vid affären, stående (`VY=lillanygatan`) | 23,7/29,6 (37 av 327) och 25,9/31,0 (53 av 302) | 22,3/30,4 (42 av 328) och 23,0/30,7 (42 av 319) |
| CPU och GPU efter varandra (`serieMs`), Västerlånggatan och affären | 7,7 och 7,6; 8,1 och 8,2 | 8,1 och 8,0; 7,9 och 7,7 |
| Slingan springande, 40 s (`lopslinga`, boten) | 22,7/35,1 (365 av 1 290) och 24,0/36,8 (418 av 1 204) | 24,2/36,7 (396 av 1 222) och 25,0/37,2 (418 av 1 176) |
| Slingan cyklande, 40 s (`cykelslinga`) | finns inte | 23,7/34,0 (283 av 1 309) och 24,0/34,9 (279 av 1 284) |

Skillnaderna före och efter är mindre än mellan två varv av samma kod. Cyklarna vid affären är tre ritanrop, hennes cykel nitton. Att cykla kostar inte mer per bildruta än att springa samma slinga.

**Strömningen** (**mätt**: samma skript, `tiles`: avståndet från henne till närmaste del som inte visas, varje bildruta; delarna laddas inom 150 m):

| | Springande 7,5 m/s | Cyklande |
|---|---|---|
| Slingan (Kåkbrinken, Stortorget, Yxsmedsgränd), 4x strypt CPU, lokal server | närmaste ovisade del 127 till 130 m | 121 till 122 m (toppfart 10,7 m/s) |
| Stora Nygatan från ände till ände, 42 s rakt genom delar hon inte varit nära (`RAKA=1`), lokal server | 103 m (315 m) | 109 m (385 m, snitt 9,2 m/s) |
| Samma med nätet strypt till 9 Mbit/s och cachen av (`SLINGA_MBIT=9`) | 79 m; en ovisad del inom 100 m i 201 av 2 513 bildrutor | 63 m; inom 100 m i 702 av 2 510 bildrutor (403 m, snitt 9,6 m/s) |

Ingen del saknades inom 60 m i någon körning. På snabbt nät hinner strömningen med i cykelfart med samma marginal som till fots. På 9 Mbit/s och kall cache, längs öns längsta raka gata, krymper marginalen från 79 till 63 m; där står husens silhuetter tills delen kommit, så det syns som att detaljerna kommer senare längst bort i gatan, inte som hål. Därför är toppfarten kvar på 10 m/s (**val**); `TOP` i `BIKE` sänker den. En körning per fall på det strypta nätet: skillnaden 79 mot 63 m är **inte prövad** för spridning.

**Den förberäknade synligheten** slås upp per ruta där kameran står (`pvs.js`) och har ingen fördröjning som beror på farten; ocklusionsfrågorna där bakningen inte gäller svarar en eller två bildrutor senare, 0,3 m i cykelfart. **Sett**: i bladen av spelets egen kamera var halv sekund längs slingan (cirka 120 bilder per körning) saknas inget hus och ingen del dyker upp framför henne. Bildruta för bildruta med ockluderingen av och på i cykelfart (`scripts/ocklusion.mjs`) är **inte prövat**.

## Skeppsholmen

Cykeln stannar i Gamla stan. Det här skulle krävas:

- **Med på färjan.** Däcket är en egen ram som rör sig (`ferry.js` `deckClamp`, `_onDeck`): cykeln behöver en plats på däck som följer färjan, hon leder den ombord (en gående pose med händerna på styret, som inte finns), och `enterRegion` får inte riva den. Cykeln ligger redan i `W` och överlever områdesbytet; det som saknas är platsen på däck och ledandet. Uppskattat en halv dags arbete, mest för posen.
- **En cykel på gården.** Enklare: en cykel till som står vid ladan. `Bike.on` släpper in ett område till, och platsen läggs i gårdens data (`farm.js`). Det som måste prövas: gårdens djur och hund (de flyr eller följer henne efter fart), minispelens platser (hon ska kliva av vid dem som vid samtal, vilket `guard` redan gör), vallningen i Skymningen (ska cykeln få valla djur?), bron till Kastellholmen och smygandet i Flaggkuppen (där bör den inte gå att ta). Navet på ön har egna bitar för djuren men hjältens bit fungerar som i Gamla stan. Strömningen och den förberäknade synligheten finns där också och måste mätas i cykelfart på öns öppna ytor, där hon ser längre.

## Inte prövat

- Ingen riktig iPad, ingen Safari, inget barn. Styrningen med spaken är prövad med CDP-fingrar som trycker som skriptet vill, inte som en nioåring.
- Ljuden är mätta i nivå men inte lyssnade på.
- Cykeln medan ett uppdrag pågår är prövad genom reglerna (följe, bett, scen som tar över), inte genom att cykla ett helt uppdrag.
- Kameran när hjälten tonas bort nära linsen: cykeln tonas inte med henne.
- Skymningen: cykeln har ingen egen lykta som tänds.
