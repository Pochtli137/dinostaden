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
| Dinosaurier | Jagar som vanligt. Ett bett: hon sitter kvar och tappar halva farten (`BITE_OFF: true` tar henne av i stället). Ett djur hålls utanför hjulen, inte bara utanför henne (2026-12-14, se nedan) | Få och lätt gäller. Först tog ett bett henne av cykeln: i tre minuters fri lek runt slingan hände det 15 gånger, varje gång bredvid djuret som bet (`scripts/cykel_regi.mjs`). Alla djur springer långsammare än hennes jogg (`docs/regi.md`), så cykeln gör det lättare att komma undan |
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
- **Fysiken** (`ride`): fart längs cykelns riktning, girhastighet högst `GRIP / fart`, lutning `atan(fart · gir / g)`. Kollision som hennes egen (navets cirkel och rutor) plus en cirkel vid varje hjul mot väggarna; en vägg som knuffar ett hjul åt sidan vrider cykeln längs väggen. Mot djur dessutom sex cirklar längs hjulen (`GEO.WHEELS`, 2026-12-14).
- **Styrningen** (`before`, `controls`): kamerans kontroller (`camera/re4.js`) får bara blicken medan hon cyklar. Tangenterna och spaken styr cykeln i `bike.js`, och det testbotarna vrider henne (`__game.auto`) blir cykelns önskan som den följer i sin egen båge.
- **Inkopplingen:** `game/update.js` (styrningen, `ride` i stället för `hero.update`, `guard` först i bildrutan), `game/boot.js` (laddningen, ljudens manifest), `game/touch.js` och `index.html` (knappen), `people.js` (steget åt sidan, tre rader), `game/hooks.js` (`__game.bike()`, `bikeAct()`, `cykeln()`).
- **Ljuden** (`tools/audio/sfx/cykel_sfx.py`, `manifest_cykel.json`): ringklocka (tre varianter), däck mot kullersten (loop, nivån följer farten), frihjulets tickande när hon rullar, en duns mot vägg. Allt egen syntes. Kenneys paket har ingen ringklocka och Freesound kräver inloggning. Ingen har lyssnat på dem: **inte prövat**.

## Domare

`web/scripts/cykel_spel.mjs` spelar det med riktiga tangenter (`PEK=1` med fingrar, `HJALTE=kille`): till fots från start till affären (141 m), på cykeln, en slinga på 540 m (Lilla Nygatan, Kåkbrinken upp till Stortorget: 5,5 m stigning på 43 m i en gränd som är 2,4 m bred, runt torget, ner igen, Västerlånggatan, Yxsmedsgränd, hem), av, in genom dörren till The Hairy Pig och ut, på igen, och en ny cykel vid affären. Var 0,05:e sekund av färden prövas att linjen från förra läget är fri från väggar, att hjulen står på hennes sida om väggarna och att marken går att stå på. Sedan med spelets krokar: skjutknappen, ett bett, följe, rakt mot en dörr, någon som står i vägen, färjans landgång.

`web/scripts/cykel_regi.mjs` jämför regissören med henne till fots och på cykel: tre minuters fri lek runt slingan, boten styr.

**Mätt** (testservern 5262, koden 2026-12-01; sedan 2026-12-14 är kontrollerna 32, se "Cykeln och en dinosaurie i vägen"): med tangenter 31 av 31 kontroller för tjejen och 31 av 31 för killen, med fingrar 31 av 31. Ur tangentkörningen:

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

## Cykeln och en dinosaurie i vägen (2026-12-14, grenen `cykeldino` från main `06130e4`)

Kim 2026-12-14: cykeln ska få samma rättning mot djur som motorcykeln fick (`docs/fordon.md`, Rättat 2026-12-14).

**Felet fanns** (**mätt**). Cykeln hade bara hennes cirkel på 0,33 m vid mitten mot kroppar. Däcken slutar 0,895 m framför cykelns mitt och 0,875 m bakom (lästa ur modellen i spelet: naven 0,56 m fram och 0,54 m bak, däckets radie 0,335 m; samma tal som `blender/cykel.py` `AX_F`, `AX_R`, `WHEEL_R`). En raptor som mötte henne nos mot nos stod med huvudet över korgen och framhjulet.

**Måttet:** avståndet mellan hjulens linje, från framdäckets spets till bakdäckets, och djurets kropp (kapseln längs ryggraden som spelet håller saker ur, `dinos.js` `bodyPush`, 0,5 m bred). 0 eller mindre är ett hjul i djuret. Motorcykelns domare mäter sin linje mellan naven (`MOTO_GEO.FRONT` 0,74 och `REAR` 0,70 är navens lägen i `blender/fordon.py`, `M_AXF` och `M_AXR`, inte däckens spetsar som `docs/fordon.md` skriver); cykelns mäts till däckens spetsar, och provet skriver också måttet från nav till nav så att de två går att jämföra.

**Ändringen** (`ff04421`): `bike.js` `GEO.WHEELS`, sex cirklar på 0,25 m längs hjulen (0,75, 0,52 och 0,30 m fram, 0,30, 0,52 och 0,73 m bak), så att de yttersta når 0,1 m förbi däckens spetsar. De går genom motorcykelns kod: `ride` flyttar cykeln ur ett djur som rör dem och `shell` låter djuret backa ur dem (`dinos.js` `_move`). Bara djur. Folket, väggarna, gränderna, av- och påstigningen och alla farter i `BIKE` är orörda. Bilen ärver `GEO` men har `PUSH`, och `WHEELS` läses aldrig för den.

**Eget prov** (`FORDON=bike` i `web/scripts/moto_dino_prov.mjs`, samma 40 lägen som motorcykelns prov: de tio första raptorn 30 m rakt fram på Stora Nygatan, de trettio andra 22 till 38 m fram och upp till 1,5 m åt sidan; folket inom 45 m borttaget; trampar för fullt utan att styra tills djuret är 3 m bakom). En körning per sida:

| | Före (`e3d336f`, spelet som main `06130e4`) | Efter (`ff04421`) |
|---|---|---|
| Förbi inom 13,3 s | 40 av 40 | 40 av 40 |
| Hjulens linje i djurets kropp (0 m eller mindre) | 35 | 0 |
| Hjulens linje till djurets kropp, minst | -0,24 m (-0,24 till 0,03) | 0,10 m (0,10 till 0,26) |
| Från nav till nav i djurets kropp | 33 (-0,21 till 0,22 m) | 0 (0,23 till 0,26 m) |
| Längst tid med ett hjul i djuret | 3,1 s | 0 s |
| Tid förbi, median (värst) | 6,5 s (9,7 s) | 6,2 s (7,6 s) |
| Under 2 m/s framför djuret, median (värst) | 1,6 s (3,9 s) | 1,2 s (1,8 s) |
| Över 3 s under 2 m/s | 1 | 0 |
| Lägsta fart inom 5 m, median | 0,7 m/s | 0,0 m/s |
| Biten (hälsan lägre vid slutet) | 27 | 25 |
| Djuret tröttnade (tre bett) | 0 | 0 |

Skillnaden i känslan (**mätt**, inte bedömt i spelets kamera): före kröp cykeln i 0,7 till 1,4 m/s med djurets huvud över framhjulet; efter står den stilla (0 m/s) nos mot nos i ungefär en sekund medan djuret går runt framhjulet, och rullar sedan. Hon står alltså kortare tid framför djuret än förut (median 1,2 mot 1,6 s) och kortare än motorcykeln (1,6 s). Skillnaden 27 mot 25 bitna är inom vad en körning om 40 kan skilja; samma försök ger olika förlopp från körning till körning.

**Sett** (bilder uppifrån var 0,1 s av provets första läge, `SPAR=0 BILDER=`; bladen i `blender/cache/cykel/cykeldino/`, gitignorerat): före (`fore_nos_mot_nos.jpg`) ligger raptorns huvud över korgen och framhjulet i fem rutor i rad (3,63 till 4,03 s), och glider sedan ut åt hennes högra sida. Efter (`efter_nos_mot_nos.jpg`) stannar nosen vid framdäckets spets (3,53 till 3,93 s), djuret går runt hjulet till höger om henne och står med nosen intill korgens sida när hon rullar förbi. Inget hopp. Nosen rör korgens kant och hennes högra hand i de sista rutorna (4,53 till 4,73 s): korgen är bredare än hjulens linje, och djurets huvud når längre fram än kapseln (som slutar vid 0,8 av räckvidden).

**Domaren:** `cykel_spel.mjs` har kontrollen "en dinosaurie i vägen: hjulen går aldrig in i djuret, och hon kommer förbi" (32 kontroller i stället för 31): raptorn 30 m fram på Stora Nygatan som i motorcykelns domare, folket kvar på gatan, gräns 0,05 m.

**Domare mot fryst kod** (`domare.sh`, träd `45750253bd95`, commit `ff04421`), slutraderna ordagrant:

- Cykeln med tangenter, tre gånger: "32 av 32 kontroller, 103 s", "32 av 32 kontroller, 119 s", "32 av 32 kontroller, 179 s". Kontrollen: "ok   en dinosaurie i vägen: hjulen går aldrig in i djuret, och hon kommer förbi  närmast 0.13 m mellan hjulens linje (0.892 m fram, 0.875 m bak) och djurets kropp, mitt till mitt 1.29 m, förbi efter 6.4 s, farten 9.7 ner till 0.0 m/s förbi, under 2 m/s framför djuret 1.1 s, hälsan orörd"; i de två andra 0.11 och 0.15 m, förbi efter 6.5 och 5.8 s, under 2 m/s 1.2 och 0.3 s, hälsan orörd och minus 6.
- Cykeln med fingrar (`PEK=1`): "32 av 32 kontroller, 211 s", kontrollen "närmast 0.11 m", "förbi efter 6.5 s", "under 2 m/s framför djuret 1.3 s, hälsan orörd".
- Samma domare på spelet före ändringen (`e3d336f`, träd `902b938d188e`), en gång: "31 av 32 kontroller, 135 s", med "FEL  en dinosaurie i vägen: hjulen går aldrig in i djuret, och hon kommer förbi  närmast -0.11 m mellan hjulens linje (0.892 m fram, 0.875 m bak) och djurets kropp, i djuret 0.6 s, mitt till mitt 1.29 m, förbi efter 6.3 s, farten 9.6 ner till 0.8 m/s förbi, under 2 m/s framför djuret 1.1 s, hälsan orörd".
- Motorcykeln: "35 av 35 kontroller, 157 s" ("närmast 0.11 m mellan hjulens linje och djurets kropp"). Bilen: "39 av 39 kontroller, 201 s". Skyddsnätet: "6 av 6 kontroller gick igenom på 185 s".

**Inte prövat, och kvar:**
- Mötet nos mot nos håller fortfarande cykeln stilla en dryg sekund (median 1,2 s under 2 m/s, värst 1,8 s i 40 försök), och hon blir biten i 25 av 40. Ingen regel flyttar cykeln i sidled förbi ett djur (bilens `SIDESTEP`); ingen är tillagd.
- Ett djur som står stilla tvärs över gatan (`STILLA=90`), triceratops och T. rex, två djur, ett djur mellan cykeln och en vägg eller i en gränd på 2,4 m (djuret backar ur cirklarna; vad som händer när det inte kan backa), ett djur bakifrån eller från sidan: inte körda för cykeln.
- Korgen och styret är bredare än hjulens linje, och nosen når dem (sett ovan). Inte mätt, inte ändrat.
- Motorcykelns cirklar når 0,85 m fram och 0,83 m bak, och dess däck slutar 1,05 m fram och 1,01 m bak (naven plus däckets radie 0,31 m): de yttersta 0,2 m av dess däck är utanför cirklarna. Inte mätt i prov, inte sett i bild, inte ändrat.
- En körning om 40 per sida. Spelets egen kamera, en riktig iPad och ett barn som styr själv är inte prövade.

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

Cykeln stannar i Gamla stan. Sedan 2026-12-14 står en sparkcykel vid mormors hus på gården, byggd på cykelns klass och med cykelns farter (`docs/fordon.md`, Sparkcykeln); det som den vägen löste är `Bike.on` per område (`C.REGION`) och gårdens djur. Det här skulle krävas för cykeln själv:

- **Med på färjan.** Däcket är en egen ram som rör sig (`ferry.js` `deckClamp`, `_onDeck`): cykeln behöver en plats på däck som följer färjan, hon leder den ombord (en gående pose med händerna på styret, som inte finns), och `enterRegion` får inte riva den. Cykeln ligger redan i `W` och överlever områdesbytet; det som saknas är platsen på däck och ledandet. Uppskattat en halv dags arbete, mest för posen.
- **En cykel på gården.** Enklare: en cykel till som står vid ladan. `Bike.on` släpper in ett område till, och platsen läggs i gårdens data (`farm.js`). Det som måste prövas: gårdens djur och hund (de flyr eller följer henne efter fart), minispelens platser (hon ska kliva av vid dem som vid samtal, vilket `guard` redan gör), vallningen i Skymningen (ska cykeln få valla djur?), bron till Kastellholmen och smygandet i Flaggkuppen (där bör den inte gå att ta). Navet på ön har egna bitar för djuren men hjältens bit fungerar som i Gamla stan. Strömningen och den förberäknade synligheten finns där också och måste mätas i cykelfart på öns öppna ytor, där hon ser längre.

## Inte prövat

- Ingen riktig iPad, ingen Safari, inget barn. Styrningen med spaken är prövad med CDP-fingrar som trycker som skriptet vill, inte som en nioåring.
- Ljuden är mätta i nivå men inte lyssnade på.
- Cykeln medan ett uppdrag pågår är prövad genom reglerna (följe, bett, scen som tar över), inte genom att cykla ett helt uppdrag.
- Kameran när hjälten tonas bort nära linsen: cykeln tonas inte med henne.
- Skymningen: cykeln har ingen egen lykta som tänds.
