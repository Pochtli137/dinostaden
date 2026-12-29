# Lås: vad som kräver något annat (2026-12-14)

**Not 2026-12-29 (grenen `hjalpen`, inte ihopslagen, `docs/hjalpen.md`):** med sidouppdragen som huvudlinje finns ett nytt villkor och inget nytt lås. Mormors sms "Nu kan du komma" och kajscenen kräver fem klara sidouppdrag i Gamla stan (vilka fem som helst) och att hon inte redan varit på Skeppsholmen. Färjan går ändå hela tiden: den som tar den före fem klara kommer över som förut, utan sms och utan kajscen. Ordningen bland de tolv är en uppmaning, inget lås. Från sms:et tills hon gått ombord vilar tidtabellen vid Slussen (kajscenen har sin egen båt, som i Båten). Kvällens fem med sin ordning finns bakom `?uppdrag=kvall`.

Kim 2026-12-14: "jag vill att alla saker ska vara spelbara innan man klarat alla mormors." Här står varje ställe i
spelet där en sak kräver att något annat är gjort: profilens flaggor, uppdragens ordning, sidouppdragens villkor,
färjan, fordonen, väktaren, vykorten. Först de lås som hängde på mormors uppdrag (gårdens dag på Skeppsholmen) och
som är borta sedan 2026-12-14, sedan de som står kvar och inte hänger på mormor. Radnumren gäller grenen `oppet`
den dagen; sökvägarna är under `web/src/`.

Domaren för det öppnade är `web/scripts/oppet_spel.mjs` (`cd web && zsh scripts/domare.sh oppet node
scripts/oppet_spel.mjs`).

## Lås som hängde på mormors uppdrag: före och efter

| Sak | Före 2026-12-14 | Var det stod | Efter |
|---|---|---|---|
| Vraket utan namn (Sixten vid bron) finns | bara när gårdens dag var spelad en gång: profilens `regions.skeppsholmen.done`, eller utan profil att gårdens uppdrag stod på `won`, eller att området saknade uppdrag (`?uppdrag=0`) | `sido/quests/vraket.js` `when: farmDayDone(side)`, `sido/kastell.js` `farmDayDone` | finns alltid: `when` är borta |
| Flaggkuppen 1990 (Folke på bänken) finns | bara när Vraket utan namn var klart, alltså först efter gårdens dag | `sido/quests/flaggkuppen.js` `when: questDone(side, 'vraket')` | finns alltid |
| Larmet på Kastellet (flaggkonstapeln vid porten) finns | bara när Flaggkuppen var klar, alltså sist i kedjan | `sido/quests/larmet.js` `when: questDone(side, 'flaggkuppen')` | finns alltid |
| Ett sidouppdrag på Skeppsholmen kan tas | bara i gårdens allra första steg (Äggen innan hon pratat med mormor), eller när gårdens dag var klar eller avstängd. Det gällde utöver raderna ovan: även med alla tre äventyren framme gick inget att ta mitt i dagen | `sido/index.js` `SIDE.OPEN.gard_agg = [0]` och `open()` | i varje steg av alla sju uppdragen: de har `sideOpen: true` (`farm_missions.js` rad 253 och 311), som `open()` läser (rad 199) |
| Växeln `?kastell=alla` | öppnade alla tre äventyren för prov, men inte spärren i raden ovan | `sido/kastell.js` `ALL_OPEN` | tas emot utan verkan (gamla skript och länkar bär den); `?kastell=0` bygger fortfarande ön utan sakerna |

Tre saker läser fortfarande hur långt gårdens dag har kommit, men låser ingenting:

| Sak | Villkor | Var |
|---|---|---|
| Mormors tips på slutskärmen ("Det ligger ett gammalt skepp under vattnet vid Kastellholmen. Gå över bron och fråga Sixten!") | visas efter gårdens gryning tills Vraket utan namn är klart. Texten är sann som förut; den var förut beskedet att äventyret öppnats och är nu en påminnelse | `game/update.js` rad 274 till 275 |
| Mormor på bryggan (berättelsens stund) | spelas en gång, och bara innan gårdens dag har börjat | `story.js` `_bryggaDue` rad 308 |
| Gårdens uppdrag stängs av när dagen är klar och man kommer med färjan | profilens `regions.skeppsholmen.done`: ön blir fri att gå på | `game/round.js` `resumeMissions` rad 51 till 52 |

## Lås som står kvar och inte hänger på mormor

Inget av detta är ändrat. Det som Kim kan vilja ta ställning till står först.

| Sak | Villkor | Var | Hänger på |
|---|---|---|---|
| Ett sidouppdrag i Gamla stan kan tas | bara i första steget av Nödblosset (innan blosset tänds) och i första steget av Pharmarium (innan hon går in), samt när de fem uppdragen är klara eller avstängda. Under resten av Nödblosset och Pharmarium och under hela Radion, Källaren och Båten ropar ingen | `sido/index.js` `SIDE.OPEN = { nodblosset: [0], pharmarium: [0] }` rad 58, `open()` rad 192 | Gamla stans fem uppdrag |
| Inget sidouppdrag medan något jagar henne | en jagande dinosaurie inom 40 m stänger alla; de som ger uppdrag hukar | `sido/index.js` `SIDE.HUNT_R`, `open()` | dinosaurierna |
| Dukningen på Den Gyldene Freden | kocken står inte där medan uppdraget Källaren pågår (det har huset) | `sido/quests/freden.js` `when: !kallaren(side)` rad 49 | Gamla stans fjärde uppdrag |
| Ett sidouppdrag i taget | medan ett pågår svarar bara dess egna personer, och ett nytt kan inte tas förrän det är klart eller lämnat | `sido/index.js` `open()`, `interact()`, `accept()` rad 373 | sidouppdragen själva |
| Äpplet hos Bashqim | korgen bjuds först när hans uppdrag är klart, ett äpple per besök | `sido/quests/bashqim.js` rad 83 till 85, `sido/apple.js` | ett sidouppdrag |
| Kastellholmsbron | väktaren ligger i vägen tills hon skrivit om dess program i styrlådan; ingenting med mormor eller uppdragen att göra | `vaktare.js` `VAKT.start` rad 77, `passable` rad 204 | gåtan på plats (ska stå kvar) |
| Gamla stans fem uppdrag i ordning | nästa börjar när det förra är klart | `gamla_missions.js` rad 442, `missions.js` `_nextStep` | ska stå kvar |
| Gårdens sju uppdrag i ordning | Äggen, Mjölkningen, Kakorna, Åkern, Grisen, Fåren, Skymningen; varje minispel börjar efter mormors samtal | `farm_missions.js` rad 383 | ska stå kvar |
| Ett minispel i ett uppdrag måste klaras | minst en stjärna (stegets `need`), annars börjar det om | `missions.js` rad 544 | minispelet |
| Färjan vid Slussen under Båten | medan sista uppdragets egen båt ligger vid kajen är det den som ligger där, inte tidtabellens färja | `game/ferryflow.js` `placeFerry` rad 30 till 31 | Gamla stans femte uppdrag |
| Färjan i övrigt | går hela tiden från första uppdraget; bara `?farja=0` stänger den | `game/ferryflow.js` `skeppsholmenOpen` | inget (ska stå kvar) |
| Fortsätt i ett annat område än Gamla stan | profilen måste ha gått i land där en gång (`areas`), vilket första färjeturen ger | `game/round.js` `awayRegion` rad 254, rad 39; `save.js` rad 32 och 141 | en färjetur |
| Cykeln, motorcykeln och bilen | finns bara i Gamla stan; går inte att ta med folk i följe (Pharmariums och Källarens eskorter), inne i hus eller medan ett samtal eller minispel har bilden | `bike.js` `on` rad 367, `blocked()` rad 379 | området, eskortstegen |
| Blastern | bara i Gamla stan, ingen på Skeppsholmen | `region.js` `weapons`, `game/area.js` rad 229, `game/update.js` rad 224 | området (Kims beslut) |
| Tyrannosaurien | kommer först från tredje uppdraget (Radion), högst två från det femte | `missions.js` rad 233, `director.js` rad 370 till 372 | Gamla stans uppdrag |
| Guldstjärnans plats | ligger inte på en plats som ett uppdrag använder medan uppdragen är på | `game/round.js` rad 104 till 107 | Gamla stans uppdrag |
| Berättelsens stunder | var och en spelas en gång per profil; sms:en kommer efter Pharmarium och efter Radion, kajen i Båten | `story.js` `due` rad 264, `interlude` rad 289 | Gamla stans uppdrag |
| Vykorten i albumet | bara kort hon har fått går att öppna; albumet öppnas med V i spel | `sido/index.js` `cards()`, rad 558, `sido/vykort.js` | sidouppdragen |
| Kastellholmens dinosaurier | finns bara som figurer i Larmets scener medan det äventyret pågår | `sido/quests/larmet.js`, minispelen | ett sidouppdrag (Kims beslut) |
| Flygturen från Kastellets torn (Ebba vid trapptornet, 2026-12-26) | inget villkor: finns från början som de tre andra äventyren. Flygödlan sitter på tornet hela tiden. Flygningen börjar efter samtalet med Ebba; lämnar hon den mitt i står äventyret kvar på samtalet och en tagen stjärna är tagen. När äventyret är klart bjuder Ebba på fler turer, utan stjärna | `sido/quests/flygturen.js`, `minigames/flygtur.js`, `tornodla.js` | bron (väktaren), som allt på Kastellholmen |

Dörrar, gömställen och interiörer (Pharmarium, skolan, Den Gyldene Fredens källare, Storkyrkan) har inget villkor i
koden: de går att gå in i när som helst. Brontosaurierna, flygödlorna, flygödlan på Kastellets torn och svanödlan vid
färjan har inga villkor som rör uppdrag.

## Växlar som går förbi ett lås

`?uppdrag=0` (inga uppdrag, sidouppdragen alltid öppna), `?shortcut=<namn>` (rakt till en plats eller ett uppdrag;
`?shortcut=flygturen` börjar i flygningen från Kastellets torn), `?vaktare=0` (ingen väktare), `?sido=0`, `?farja=0`,
`?kastell=0`, `?tornodla=0` (ingen flygödla på tornet). Testkrokarna `__game.mission(i)`,
`__game.ferry(to)` och `__game.enterRegion(id)` hoppar förbi ordningen i skripten.
