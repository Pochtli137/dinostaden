# Gården lever: djuren, dagens uppdrag och skymningen (backlog 14 till 16, 2026-11-21)

Planen står i `docs/skargarden.md`, ön och gården i `docs/skeppsholmen.md`, minispelen i `docs/minispel.md`.

## Vad som är byggt

| Fil | Vad |
|---|---|
| `web/src/farm.js` | `Farm`: de 22 djuren på sina startplatser i `city.json` `farm.animals`, rörelsen i hagarna, reaktionerna på henne, lätena, minispelen på gårdens platser och djuren in i ladan på kvällen |
| `web/src/farm_missions.js` | `MISSIONS_GARD` (sju uppdrag i `missions.js`-format, `region: 'skeppsholmen'`), `gardPlaces(level)` (platserna ur `city.json`), `GUESTS` (folket från båten) |
| `web/src/main.js` | Gården byggs i `regionDrama()` när nivån har `farm`, rivs i `dropRegion()`; se Inkopplingen |
| `web/src/missions.js` | Två små tillägg: `places` i konstruktorn (ett annat områdes platser) och `s.bot` (ett steg med egen bot för `?uppdrag=test`) |
| `web/src/save.js` | Schema 3: `regions.<id>` (gårdens kontrollpunkt, klarade uppdrag, `done`) och `minigames` (bästa stjärnor per spel); `checkpointIn(profil, område)` |
| `web/src/minigames/{agg,mjolka,valla,gris}.js` | Med `full: false` läggs ingen egen mark: ladans golv, fårhagens gräs och gårdsplanens grus syns i stället |
| `web/src/spark.js` | Sparkcykeln vid mormors hus (2026-12-14, `docs/fordon.md` Sparkcykeln). I `farm.js`: `bodies()` (djuren som kroppar för den som åker), och i `_separate` att ett djur kliver åt sidan för sparkcykelns plingning och ut ur hjulens linje (`FARM.RIDE_GAP`, `RIDE_STEP`). Till fots är inget ändrat |
| `web/scripts/gard_bilder.mjs`, `web/scripts/gard_planer/` | Spela gården headless och ta bilder (ingen testsvit): `oversikt`, `spel`, `skymning`, `kedja` |

### Djuren (punkt 14)

Ko, häst (två av varje i kohagen), sex får, tre grisar, åtta höns och en hund, Quaternius CC0 (`docs/minispel.md`, Djuren). Varje djur betar, står eller går till en ny punkt i sin hage på sin navbit (`small` 16 för får, gris, höns och hund, `large` 32 för ko och häst), som `farm.js` kopierar en gång ur öns hela navkarta (`CityNav.full`) över gårdens rektangel, så djuren rör sig oberoende av navfönstret. Staketen saknar bitarna, så hagen håller djuren av sig själv.

- Höns flaxar undan när hon kommer nära (springer, `farm_hen_flap`), får tar några steg bort, kor, hästar och grisar vänder sig mot henne och står still, ibland med ett läte.
- Hunden går omkring på gårdsplanen; inom 8 m följer den henne en bit (25 s eller 45 m från sin plats), skäller ibland och går sedan hem.
- Varje djur låter då och då när hon är inom 45 m (`manifest_gard.json`).
- Per bildruta: några multiplikationer per djur; mixern varje bildruta inom 70 m från kameran, var fjärde till 140 m, sedan ingen. Breddförst-fälten bara på kvällen.

### Lätena

Inspelade CC0-ljud från BigSoundBank (Joseph Sardin, "Rooster Song" av DenisChardonnet), licens per verk i `web/public/assets/audio/sfx/manifest_gard.json` och på `krediter.html`, byggda av `tools/audio/sfx/farm_sfx.py`: `farm_cow` (5), `farm_horse` (5), `farm_sheep` (5), `farm_hen` (4), `farm_hen_flap` (3), `farm_dog` (4), `farm_rooster` (4, i gryningen), `farm_chick` (5, används inte än). 4,3 MB. **Grisen saknas:** ingen CC0-inspelning av en riktig gris hittades (BigSoundBanks grisar är härmade med munnen, OpenGameArt och Wikimedia Commons hade ingen); grisarna är tysta tills en finns. Mätt: alla laddas i spelet och spelas när hon går förbi. Inte lyssnat på.

### Dagens uppdrag (punkt 15)

Mormor (folkets `p07`, äldre kvinna) står där varje uppgift görs och ger den på målraden. Ordningen är en dag:

| # | Uppdrag | Plats | Minispel | Mormor |
|---|---|---|---|---|
| 1 | Äggen | Ladan (bakre rummet) | `agg` | Hönsen har gömt äggen i höet! |
| 2 | Mjölkningen | Ladan (främre rummet) | `mjolka` | Vänster, höger, i takt! |
| 3 | Kakorna | Köket (bänk mot bakre väggen) | `baka` | Ägg, mjölk, mjöl och smör! |
| 4 | Åkern | Åkern, uppifrån | `ploja` | Plöj hela åkern! |
| 5 | Grisen | Gårdsplanen | `gris` | Grisen har rymt! Fånga den! |
| 6 | Fåren | Fårhagen | `valla` | Spring runt fåren, inte rakt på! |
| 7 | Skymningen | Gården och ladan | (ingen) | Solen går ner. Djuren måste in! |

Varje dagsuppdrag: gå till Mormor, minispelet på sin plats, hennes tack i 3,5 s. Sedan 2026-11-22 (Kim: en triangel över den som har ett uppdrag, och de pratar på riktigt) står guldtriangeln (`sido/marker.js`) över henne när hon har en uppgift. Inom 3,2 m från Mormor och i samma rum (ladan eller ute, `GARD.MEET_R`) börjar E, ett tryck på henne eller på triangeln ett samtal som i Gamla stans sidouppdrag (`farm_talk.js`, `sido/talk.js`): kameran över axeln, textrutan, hennes röst (`voices.js`, Mormors repliker i `farm_missions.js` `FARM_TALKS`, båda svaren säger ja). Inte förrän uppdragets titel har gått (2,6 s, `GARD.TITLE_S`); står hon kvar hos Mormor i 6 s utan att trycka börjar samtalet ändå (`GARD.ASK_HOLD`), för spelare och skript lika. När samtalet är slut börjar minispelet. Skymningens första steg är ett samtal med henne på samma sätt. Under automatisering (`navigator.webdriver`, utan `?pratauto=0`) går varje replik vidare av sig själv, så bildskripten i `web/scripts/gard_planer/` går igenom utan tangenter. Under spelet är hon osynlig och står vid spelets plats (strömningen, genomskärningen och ljudet följer henne), gårdens egna djur som spelet har själv kliver åt sidan (fåren och hunden i Fåren, en ko i Mjölkningen, en gris i Grisen), och `G.phase` är `minigame` (ingen musfångst, inga spelknappar). Spelets kamera lämnas tillbaka efter stjärnorna, och hon står vid utgången. Folket som gick ombord i Båten står runt vårdträdet på dagen och i köket på kvällen.

Platserna räknas ur `city.json` (`gardPlaces`): ladans rum, köksväggen längst in från dörren, åkerns fåror, fårhagens kant och grind, grisstians grind. Uppdrag 1 börjar vid färjeläget.

### Skymningen (punkt 16)

Inga vapen och inga jagande dinosaurier (Kim 2026-11-30: "ta bort alla dinosaurier från skeppsholmen"; till dess kom tre raptorer från stranden och hon gömde sig i höet). Sedan 2026-12-06 betar tre brontosaurier ur träden på ön, utanför gården; de jagar ingen och djuren bryr sig inte om dem (`docs/skeppsholmen.md`). Kvällen mörknar (`dusk` 0,55 till 0,72, sedan 0,88 när porten ska stängas).

1. Mormor vid ladan: "Solen går ner. Djuren måste in!" I samtalet säger hon vad som ska göras: "Gå ut till hagarna och hämta dem, så följer de dig hit." Hon går in och håller en lykta i porten.
2. "Hämta djuren i hagarna: n av 22" så länge något djur väntar, sedan "Led djuren till ladan: n av 22" (`GARD.LINE_FETCH`, `LINE_LEAD`; raden blinkar inte när bara siffran ändras). Pappersspåret blåser till närmaste djur som väntar och till ladan när inget väntar längre (stegets `way(M)`, `missions.js`). Djuren väntar i hagarna och vänder sig mot henne inom 45 m (`FARM.WATCH_R`); när hon kommer inom 18 m (`FARM.CALL_R`, 6 m till 2026-12-01) följer djuret och resten av dess hage efter henne, också över staketet (ett fält mot henne per bit, var halva sekund, så långt ut som den följare som är längst bort), i galopp om hon springer. Följarna går vidare dit hon stod medan Mormor pratar. Nära ladans port (16 m) eller när hon själv är i ladan går de in av sig själva och ställer sig på var sin plats (de stora i främre rummet). Längre än 80 m från henne (`FARM.LOST_R`) stannar ett djur och väntar, och spåret leder tillbaka till det.

Varför (Kim 2026-12-01: "djuren följer inte efter när man ska leda dom till ladan"): följandet fungerade för den som gick in genom grinden ända fram till ett djur, gående eller springande (prövat med riktiga tangenter i alla fyra hagar). Men raden sade "Led djuren till ladan" från början, inget spår blåste, och från staketet hände ingenting (djuren stod 7 till 26 m bort, gränsen var 6 m). Två riktiga fel fanns också: ett djur som kallades över staketet där grinden låg mer än 60 m bort längs vägen (hästen vid kohagens södra staket) fick hela hagen att byta till att följa och sedan stå still för gott, eftersom fältet mot henne slutade vid 60 m; och varje följare tappades i samma stund som ett samtal eller minispel började (gården uppdateras då utan hjältinna). Domaren är `gard_spel.mjs`, som spelar kvällen blint.
3. När alla är inne, eller efter 240 s: "In i ladan och stäng porten för natten (R)". Djur som är kvar ute springer in själva. Steget är klart när hon är i ladan med porten stängd.
4. "Mormor: God natt, alla djur." 4 s natt.
5. "Mormor: Gryningen! Djuren är trygga." Ljuset tillbaka, tuppen gal, slutskärmen "Djuren är trygga".

`farm.bite` och `farm.clearRaptors` ligger kvar oanvända i `farm.js`, liksom raptorbitarna i Skeppsholmens nav.

### Sidouppdrag mitt i dagen (2026-12-14)

Kim 2026-12-14: "jag vill att alla saker ska vara spelbara innan man klarat alla mormors." Kastellholmens tre äventyr
(`docs/kastellholmen.md`) kan tas var gårdens dag än står, och utan att den har spelats. De sju uppdragen har
`sideOpen: true`, som sidouppdragens `open()` läser (`sido/index.js`); förut var bara första steget av Äggen öppet
(`SIDE.OPEN` `gard_agg`). Det går till som i Gamla stan när ett sidouppdrag tas under ett vanligt uppdrag
(`docs/sidouppdrag.md`): gårdens uppdrag körs inte medan sidouppdraget pågår (`game/update.js` anropar inte
`A.missions.update`), så dess klocka, dess räkning och dess pappersspår står stilla, målraden är sidouppdragets, och
när sidouppdraget är klart eller lämnat står gårdens rad där igen och dagen fortsätter från samma steg. Gårdens djur
rör sig som vanligt under tiden.

En sak är gårdens egen: **Mormor väntar.** Hennes triangel, E, trycket på henne och samtalet som annars börjar av
sig självt efter 6 s är av medan ett sidouppdrag pågår (`farm_talk.js` `held`). Triangeln betyder att hon har en
uppgift att ge nu, och det har hon inte förrän äventyret är slut; utan spärren kunde hennes samtal hållas mitt i ett
äventyr, och minispelet började då i samma stund som äventyret tog slut, var hon än stod.

| Steg i gårdens dag | Ett sidouppdrag taget där |
|---|---|
| Mormors samtal, första steget i vart och ett av de sju | uppdraget står kvar på samtalet; Mormor är utan triangel under tiden och har den igen efteråt |
| Minispelet | går inte att ta: minispelet har bilden. Lämnar hon minispelet står uppdraget på Mormors samtal igen, och då går det |
| Mormors tack, 3,5 s | klockan står; resten av tacket går när sidouppdraget är slut, och nästa uppdrag börjar av sig självt |
| Skymningen, hämta djuren (240 s innan de sista springer in själva) | klockan och räkningen står. Djur som är inne i ladan stannar där; djur som följde henne väntar där de var när hon kom längre bort än 80 m (`FARM.LOST_R`) och följer igen när hon hämtar dem; ett djur som redan var på väg in i ladan går in. Hunden ropas till henne när kvällen börjar och är i ladan inom några sekunder |
| Skymningen, in i ladan och stäng porten | står kvar med alla djuren inne och porten öppen; ljuset fortsätter mot kvällens 0,88 |
| Natten (4 s) och gryningen (6 s) | klockan står. Hon står då i ladan med porten stängd, så dit når bara ett skript |

Inget steg är spärrat i koden. Två går ändå inte att nå: under ett minispel är hon inte ute i världen, och under
natten och gryningen står hon inne i ladan med porten stängd.

Ett påbörjat äventyr lämnas inte med en knapp. Det står kvar tills det är klart; att lämna ett av dess minispel
(Escape eller krysset) ställer det på samtalet före (Flaggkuppens hissning väntar i stället på att hon kommer
tillbaka till porten), och färjan till Gamla stan eller en omladdning avbryter det helt, så att den som gav det
har det att ge igen. Så länge äventyret pågår har Mormor ingen triangel.

Larmet på Kastellet har sin egen kväll: den tar ljuset till minst 0,5 och lämnar tillbaka
det dit gårdens uppdrag hade det på väg (`dusk.goal`), så gårdens skymning är densamma efteråt.

Domaren `web/scripts/oppet_spel.mjs` spelar det: scenen `dag` är gårdens dag från Äggen till gryningen med ett
äventyr mitt i tre av stegen (före Mormors samtal i Mjölkningen, i hennes tack efter Kakorna, och i Skymningen med
några djur inne och andra i hälarna), scenen `kvall` är Skymningen med ett äventyr från en hage med djur i hälarna
och ett till när alla djur är inne och porten står öppen, och scenen `halv` är en profil stoppad mitt i dagen,
omladdad, med ett äventyr mitt i Kakorna. Varje gång jämförs gårdens uppdrag, steg och klocka på hundradelen före
och efter äventyret.

### Sparandet

`save.js` schema 3. Uppdrag med en lista som har `region` (gårdens) skrivs i `profil.regions.skeppsholmen` (`checkpoint`, `completed`, `done`), inte i Gamla stans kontrollpunkt. `minigame_done` skriver bästa stjärnor per spel i `profil.minigames`. Fortsätt på Skeppsholmen börjar på gårdens kontrollpunkt (`checkpointIn` i `main.js` `startAway`). Framstegstalet för molnets konfliktregel räknar gårdens klarade uppdrag med.

### Sparkcykeln vid mormors hus (2026-12-14)

En mekanisk sparkcykel står mot boningshusets vägg intill köksdörren. Hon tar den med E som cykeln i Gamla stan och åker över Skeppsholmen; allt om den står i `docs/fordon.md` under Sparkcykeln. Det som rör gården:

- **Djuren.** Ett djur rakt framför sparkcykeln får en plingning och kliver åt sidan, och sparkcykeln saktar in förbi det. Ett djur som inte kan kliva undan håller sparkcykeln utanför sig: hon åker aldrig igenom ett djur. Mätt med en ko, ett får och en höna (`web/scripts/spark_spel.mjs`).
- **Uppdragen.** Hon är av sparkcykeln i samma bildruta som ett samtal eller ett minispel tar över, och den går inte att ta medan gården äger scenen. Vid köket, ladan och hönshuset kliver hon av utanför dörren.
- **Inte prövat:** Skymningen och dagens uppdrag spelade med sparkcykeln mellan platserna.

## Genomspelad som ett barn (2026-11-22)

Kim efter att ha spelat: "minispelen på skeppsholmen funkar inte. man kommer inte in i dom och jag tror vi hoppade över flera i början." Kedjan i skyddsnätet (`kedja.mjs`, uppdragsboten) teleporterar och hoppar över varje minispel, och minispelen var prövade på sin egen testsida, så ingen hade spelat gården som en människa. `web/scripts/gard_spel.mjs` gör det: från färjans landning med berättelsen på, riktiga tangenter eller fingrar, inga teleporter, varje minispel spelat till slut.

Vad som var fel, med bevis:

1. **Spelet frös i ett minispel.** När gårdshunden följde efter henne (den gör det inom 8 m, och den går på gårdsplanen där ladan, köket och grisen ligger) och ett minispel började, läste `Animal._dog` `hero.heading` medan minispelet ägde bildrutan (`Farm.frame` skickar ingen hjälte). `update()` kastade, och loopen i `update.js` (`requestAnimationFrame` efter `update`) kom aldrig fram: spelets klocka stod still på minispelets första bildruta. Bevis: genomspelningen före lagningen dog båda gångerna (tangenter och fingrar) på `TypeError: Cannot read properties of null (reading 'heading')` vid Mjölkningen, och i realtid med hunden efter henne stod klockan på 44,63 s i fyra sekunder efter att Mjölkningen börjat (efter lagningen 44,61, 46,87, 48,37). Lagat i `_dog` (hunden går hem när hon inte finns), och loopen loggar nu ett fel i en bildruta i stället för att stanna.
2. **Två uppdrag gick förbi utan Mormor.** Äggen och Mjölkningen hade steget "nå ladan" (`inside: 'ladan'`): var som helst i ladan i 2,2 s räckte. Äggens spel började när hon kom in genom porten, 11 m från Mormor som hon aldrig såg, och Mjölkningen började samma sekund som tacket för äggen var slut, under uppdragets titel. Inget på skärmen sa att man skulle stå still hos Mormor. Lagat: Mormor ska mötas (inom 3,2 m och i samma rum), och E eller ett tryck på henne eller triangeln börjar samtalet före spelet (`farm_talk.js`), inte förrän titeln har gått; står hon kvar 6 s börjar det ändå. (Grenen visade först spelets namn över hennes huvud; vid ihopslagningen med triangeln och samtalet blev triangeln det enda sättet, med den här regeln.)
3. Efter Åkern och Fåren stod hon i Mormor (utgången var Mormors egen plats). Nu 1,6 m från henne, vänd mot henne.
4. Tacket efter Fåren sa "Alla sex!" även när fem kom in; nu "In i hagen!".

Efter lagningen, från landningen med berättelsen på och utan sidfel: tangenter 7 av 7, fingrar i iPadens storlek 7 av 7, Fortsätt ur en profil som avbröts efter Mjölkningen 7 av 7 (började i Kakorna), Båten och båten över 7 av 7. Loggar och bilder i `blender/cache/gard_spel/` (`*_fore` före, `*_efter` efter, `frys_*.txt` klockan i realtid). Spaken i ladan: en genomspelning med automatisk tumme fastnade tills den snärtade spaken bakåt och lyfte tummen (`re4.js` `stickFlip`; inte ändrat, gäller hela spelet).

**2 av 7 sedan kollisionerna (rättat 2026-12-11).** `gard_spel.mjs` med alla sju stannade efter Mjölkningen: med tangenter stod hon mot ladans vägg bredvid porten (972,2, -16,5), med fingrar mot kökets yttervägg (994,1, -30,5), och Kakorna kom inte fram på 4 min. Felet var botens väg, inte spelet. Boten planerar på rutor som har alla fyra grannar fria (en rutas marginal). Köksdörren är tre rutor bred, och sedan de två sakerna vid dörrposterna är fasta (`things.json`, lådorna vid 1004,99, -33,23 och 1003,49, -32,98, kollisionerna 2026-12-05) går hennes rutor genom öppningen med en krök där ingen ruta har alla fyra grannar. Botens fält bröts, den fick ingen väg alls och gick rakt mot målet. Spelets egna lappar blåste rätt hela tiden (86 grader mot botens 56), och hennes rutor hänger ihop genom dörren (63,5 m väg utan marginal). Nu räknar boten, när ingen väg med marginal finns, en väg över alla hennes rutor där en ruta utan marginal kostar 64 med, och loggar "vägen dit har ett trångt ställe". Efter: 7 av 7 med tangenter och 7 av 7 med fingrar, in genom köksdörren och ut igen med riktiga tangenter och med spaken. Att en tre rutor bred dörr med en krök är lätt för ett barn på en iPad är inte prövat.

## Inkopplingen i main.js

```js
import { Farm } from './farm.js';
let farm = null;
// regionDrama(): uppdragen också där nivån har en gård
MISSIONS_ON = STAD_HELA && (region.missions || !!level.data.farm) && ...;
if (level.data.farm) { farm = new Farm({ scene, level, sound, log, rng, remove: removeDino }); farm.load(); farm.guests = G.boarded || null; }
missions = new Missions({ ..., ...(farm ? farm.missionOptions({ camera, canvas, doors, log, hero: () => hero, teleport, setPhase }) : {}) });
// dropRegion()
if (farm) { farm.dispose(); farm = null; }
// update(), efter färjans fas: ett minispel äger bildrutan
if (farm && farm.owns) { farm.frame(dt, { t: G.t, camera }); missions.update(...); level, dusk, ljud; return; }
// update(), före folket
if (farm) farm.update(dt, { t: G.t, hero, camera });
// damageHero(), efter immortal
if (farm) { farm.bite(dino); return; }
```

Dessutom: `boardFromBoat()` sparar vilka som gick ombord (`G.boarded`), `heroWeapons()` gömmer "sikta" och "skjut" i tangentraden där området saknar vapen, och slutskärmen säger "Djuren är trygga" på gården.

## Titta

```
cd web && npx vite --config src/tests/vite.test.config.mjs --port 5186 --strictPort
scripts/slot.sh node scripts/gard_bilder.mjs scripts/gard_planer/oversikt.mjs          # djuren (EXTRA='&uppdrag=0')
EXTRA='&minibot=bra' SPEL=0,1,2 scripts/slot.sh node scripts/gard_bilder.mjs scripts/gard_planer/spel.mjs
scripts/slot.sh node scripts/gard_bilder.mjs scripts/gard_planer/skymning.mjs          # kvällen, hon går själv (auto)
FARJA=0 EXTRA='&uppdrag=test' scripts/slot.sh node scripts/gard_bilder.mjs scripts/gard_planer/kedja.mjs   # Båten till morgonen
scripts/slot.sh node scripts/gard_spel.mjs                    # som ett barn: tangenter, inga teleporter, minispelen spelade (PEK=1 fingrar, FORTS=1 Fortsätt, VAG=baten)
```

Skriptet startar i Gamla stan med `?farja=1&farjetid=12` och åker färjan (`__game.ferry`) innan planen börjar. Bilderna hamnar i `blender/cache/gard/`. `?minibot=bra|dalig` låter minispelens botar spela inne i spelet. Testkrokar: `__game.farm()`, `__dbg.farm`.
