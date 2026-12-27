# Minispelen på gården (punkt 15, första omgången 2026-11-21)

Minispelen är fristående moduler som kopplas in på gården på Skeppsholmen när gården och färjan finns. Inga vapen. Varje spel ska gå att förstå på tio sekunder: stora pictogram i stället för text, tydlig återkoppling (bock, kryss, ljud, kantblink), poäng som 0 till 3 stjärnor.

## Spela dem nu

`web/tests/minispel.html` (Vite, t.ex. `npx vite --config src/tests/vite.test.config.mjs --port 5185`):

| Adress | Vad |
|---|---|
| `/tests/minispel.html` | meny med spelen |
| `?spel=baka` (agg, mjolka, ploja, valla, gris, eller vilken fil som helst i `src/minigames/`) | ett spel; knappen nere till höger spelar igen |
| `?spel=djur` | gårdens djur sida vid sida, klippen växlar varannan sekund (`&klipp=walk` håller ett) |
| `&bot=bra` / `&bot=dalig` | en bra och en dålig bot spelar |
| `&manuell=1` | ingen egen loop, `window.__mg.step(n)` driver (headless) |

Bilder headless: `web/scripts/slot.sh node web/scripts/minispel_bilder.mjs <spel> <bra|dalig|ingen>` (från `web/`, `SER=1` ger ett kontaktark), till `blender/cache/minispel/`.

## Gränssnittet

`web/src/minigames/`:

| Fil | Vad |
|---|---|
| `index.js` | `GAMES` (namn, plats) och `MinigameRunner`: laddar spelet, äger input, skärmen och ljuden, sparar kamerans läge och lämnar tillbaka det, visar stjärnorna, sedan `finished` och `result` |
| `base.js` | `MiniGame`, som varje spel ärver: `start(ctx)` bygger scenen i en grupp vid `ctx.origin` (vriden `ctx.heading`), `update(dt, input)`, `done`, `end()` ger `{ stars, score, passed, time, detail }` och tar bort scenen. Egen kamera med `cam(pos, target, k, dt, fov)` i spelets koordinater |
| `kit.js` | `MiniInput` (tangenter, mus och pek i en ögonblicksbild per bildruta), `Hud` (stegpictogram, rad med ikoner, solklocka, poppar på platsen, kantblink, knappar för fingrar, stjärnorna), `ICON` (SVG), `Sfx` (liten syntes, inga filer), `loadAnimal(id)`, `loadHeroine()` (utan pistol), `Bits` och `Puffs` (partiklar), `pbr()` (Poly Haven-texturerna i `/assets/tex`) |
| `<spel>.js` | spelen |

`ctx` till runnern: `{ scene, camera, origin, heading, full, sound, parent, inputEl, bot, rng, log }`. `full: true` betyder att spelet tar med eget golv och egna väggar (testsidan); på gården blir det `false` och bara spelets saker byggs. `bot: 'bra' | 'dalig'` låter spelets `botInput()` styra.

### Stegtypen `minigame` i `missions.js`

```js
{ line: 'Baka kakor i köket', type: 'minigame', game: 'baka', need: 1 }
```

Steget startar spelet genom `minigame(game, step)`, som `Missions` får i konstruktorn, och är klart när spelet är slut med minst `need` stjärnor (annars spelas det igen). Bästa stjärnorna per spel sparas i `persist.minigames`. Utan `minigame` i konstruktorn loggas `minigame_missing` och steget räknas som klart, som `party_missing`. Missionsboten (`?uppdrag=test`) hoppar över spelet med två stjärnor. `_clearWorld` och stegbyte avbryter ett pågående spel (`cancel()`).

I `main.js`, när gården finns (inte gjort, gården byggs av en annan agent):

```js
minigame: (game) => {
  const run = new MinigameRunner({ scene, camera, origin: farm.spot(game), heading: farm.heading(game), full: false, sound, parent: document.body, inputEl: canvas, log });
  run.start(game);
  G.minigame = run;          // loopen: run.update(dt) i stället för hjältens styrning och RE4-kameran, tills run.finished
  return run;
}
```

## Spelen

### Baka kakor (`baka.js`, köket)

Fyra steg, pictogrammen överst (skål, kavel, form, ugn), ungefär en minut:

1. **Blanda**: rör runt skålen med musen eller fingret, eller slå ← → (eller mellanslag) snabbt. Mjöl, socker, smör och ägg blir deg medan man rör, och degen växer upp ur skålen. Sex varv.
2. **Kavla**: dra upp och ner, eller ↑ ↓. Degen blir platt tills den når den streckade ringen på bänken.
3. **Stick ut**: formen följer musen; klicka eller peka där stjärnan ska vara, eller pilar och mellanslag. Sju stjärnor får plats. Formen blir rödaktig där det inte går (redan utstucket eller utanför degen), och ett försök där ger kryss.
4. **Ugnen**: kakorna bryns bakom ugnsluckans glas; mätaren överst går från ljus deg till bränt, och guldzonen har en stjärna. Ett pling när de närmar sig gyllene. Mellanslag, klick eller peka tar ut dem.

Poäng: 20 % blandningens tid, 15 % kavlingens tid, 30 % antal stjärnor (minus 3 % per miss), 35 % hur nära gyllene. Stjärnor vid 0,12, 0,5 och 0,82. Bra bot: 3 stjärnor (0,98). Dålig bot: 1 stjärna (0,17).

### Samla ägg (`agg.js`, ladan)

Tretton höhögar, åtta ägg, 30 sekunder (solen uppe till höger). Hon springer in i en hög och den yr upp; ägget flyger upp och fyller raden av ägg överst. Högar med ägg glimmar ibland, de tomma har en kyckling som springer ut. Tre hönor går omkring och flyr kacklande. Pilar eller WASD, eller håll fingret eller musen där hon ska springa. Poäng: ägg av åtta. Stjärnor vid 3, 6 och 8 ägg. Bra bot (närmaste högen): 8 ägg på 6 s. Bot som vandrar på måfå: 3 ägg, 1 stjärna.

### Mjölka (`mjolka.js`, båset)

Två stora knappar nere är händerna (← och → på tangentbordet). En gul ring krymper runt den som ska tryckas härnäst; tryck när den når knappen. Vänster, höger, vänster ... 32 slag från 72 till 100 slag i minuten, ungefär 25 sekunder, med ett tyst tick på varje slag. På slaget sprutar mjölk ur spenen ner i hinken och hinken fylls; fel hand eller fel tid ger kryss, röd kant och kon vrider på huvudet (klippen `hit_left`, `hit_right`). Juvret är eget (modellens är litet). Poäng per slag: 1 inom 0,12 s, 0,6 inom 0,24 s, annars 0. Bra bot 3 stjärnor, slumpbot 0,25 (1 stjärna vid 0,22).

### Plöja (`ploja.js`, åkern)

Ombyggt 2026-12-06 (Kim: "traktorspelet funkar inte alls. gör det enkelt top down bara och att man tydligt ser vart man ska plöja"). Åkern ses rakt uppifrån och fyller skärmen, 10 gånger 6 rutor på 2,4 m. Traktorn (byggd i koden, röd med plog bakom) kör dit man styr: piltangenter eller WASD som skärmen visar dem, eller ett finger eller musen som hålls där den ska. Den står still när inget trycks. Rutor den kör över plöjs: oplöjd stubb är gul, plöjd jord mörkbrun med fåror, och en vit ring med röd kant pulserar på nästa ruta att plöja (den närmaste som är kvar, hellre längs raden än tvärs över, hellre framför nosen än bakom). Det som är kvar att göra är det gula som är kvar; ingen räknare och ingen panel. Kanten stoppar traktorn mjukt (den glider längs den), inget kan misslyckas och inget kan fastna. Spelet är klart när inget gult är kvar. Stenarna, backen och den vita linjen från förra versionen är borta.

Poäng: bara tiden från första rörelsen. Tre stjärnor inom 45 s, två inom 80 s, annars en; en plöjd åker ger aldrig noll. Rattarna i `PLOJA` överst i filen (rutor, fart, hur nära rutans mitt plogen måste gå, stjärntiderna, färgerna, kamerans höjd). På gården (`full: false`) lyfts hela scenen 30 m (`PLOJA.LIFT`) och kameran klipper allt som ligger högre än 8 m över åkern, så inget av gårdens egna saker hamnar mellan kameran och åkern. Scenen hålls också utanför backarnas lyft (`terrSkip`, `terrain.js`): backarna böjde annars de platta skivorna olika mycket och drog isär bilden och fingrets träffpunkt. Den följer i stället kamerans lyft själv (`by`, mätt vid varje ritning), så bilden är den platta som spelet räknar med. `state()` säger var traktorn, markeringen och en plöjd och en oplöjd ruta är på skärmen (`scr`), för spelkontrollen.

Spelkontrollen `web/scripts/ploja_spel.mjs` spelar det som ett barn, med tangenter eller fingrar (`PEK=1`), först på testsidan och sedan på gården i spelet: se filens huvud.

Mätt 2026-12-09 på grenen `traktor-main`, före är `origin/main` `9fad95d`:

| Domare | Före | Efter |
|---|---|---|
| `ploja_spel.mjs`, tangenter 1280 x 720 | 16 av 37 | 41 av 41, inga sidfel |
| `ploja_spel.mjs`, fingrar 1180 x 820 | 14 av 31 | 35 av 35, inga sidfel |
| `gard_spel.mjs START=4 UPPDRAG=4`, tangenter och fingrar | ok gard_ploja, 1 stjärna | ok gard_ploja, 3 stjärnor |
| `gard_spel.mjs`, alla sju med tangenter | 2 av 7 (fastnar i ladan på väg till köket, före Åkern) | 2 av 7 (samma ställe) |
| `skyddsnat.mjs` | 6 av 6 | 6 av 6 |

Det som var fel i det gamla spelet, ur domarens bilder (`docs/ploja/fore.jpg`): traktorn körde själv och gick bara att vrida, så den som styrde fel körde ut ur åkern och raden tog aldrig slut (testsidan med tangenter: inte klart efter 240 s); med fingrar gav en genomkörd åker 0 stjärnor, och uppdraget kräver en, så spelet började om; på gården låg kameran lågt bakom traktorn i en backe och hamnade under marken; ingenting visade vad som var plöjt eller var man skulle. Efter: `docs/ploja/efter_1280x720.jpg` och `docs/ploja/efter_1180x820.jpg` (start, mitt, klart på testsidan och på gården).

### Valla får (`valla.js`, hagen)

Man är hunden, med en ljus ring under. Sex får flyr från hunden och håller ihop; fållan i hörnet har öppen grind och en glödande ring i mitten. Ett får i fållan stannar där, grinden slår igen när alla är inne. 60 sekunder. Pilar eller håll fingret där hunden ska springa. Poäng: 85 % får inne, 15 % tid kvar. Bra bot (ställer sig bakom fåret längst från grinden) alla sex på 13 s. Bot som springer rakt in i flocken delar den och får in 0.

### Fånga grisen (`gris.js`, gården)

Grisen springer undan, svänger tvärt när hon kommer nära och blir trött efter en rusning. Dyk med mellanslag eller den stora knappen; en miss gör att hon ligger kvar en stund i gyttjan. Tre gånger på 60 sekunder; grisen sliter sig efter varje fångst, rusar mot mitten och är lite snabbare nästa gång. Gyttjepölen bromsar henne. Poäng: 60 % fångster, 40 % tid kvar. Bra bot 3 stjärnor (24 s), bot som dyker på måfå 2.

### Lyktan (`lykta.js`, Kastellholmen)

Ett runt ljus över något halvt dolt; det ljuset hittar räknas. Musen eller fingret där ljuset ska vara, eller pilarna. I Larmet på Kastellet: simmare i kvällsdiset från östra klippan, sedda genom kikaren. Inställningarna (`seconds`, `radius`, `speed`, `hold`, `n`, `swim`) kommer från uppdragets `game` eller `DEFAULTS` i filen. Poäng: 0,2 för att spela, 0,5 gånger andelen hittade, 0,3 gånger andelen tid kvar när alla är hittade. Stjärnor vid 0,2, 0,5 och 0,8. Varianten `vrak` (vraket uppifrån genom grumligt vatten) togs bort 2026-12-14, när dyket ersatte den; botarnas siffror som stod här gällde den varianten, och kikarens egna är inte mätta på testsidan sedan dess.

### Ordna (`ordna.js`, Kastellholmen)

Några kort ligger huller om buller och tas i rätt ordning, ett i taget: ← → och mellanslag, siffrorna, eller ett tryck på kortet. Fel kort skakar och säger ett ord, och det rätta hoppar; efter 6 s hoppar det av sig självt. Ingen klocka. Tre scener: `artal` (årtalen på en tidslinje), `segel` (seglen på en mast, det största längst ner, seglet fälls ut när det väljs), `salut` (salutkanonen: krut, förladdning, laddstake, eld; en smäll per omgång). Korten i rätt ordning står i uppdragets fil (`rounds`), spelet blandar dem. Poäng per kort 1 rätt första gången, 0,5 efter ett fel, 0,25 efter fler; spelets poäng 0,2 + 0,8 gånger medel. Stjärnor vid 0,25, 0,6 och 0,85. Bra bot 3 stjärnor (1,0); bot som väljer på måfå 2 stjärnor (0,65 till 0,73).

### Mata svanödlan (`svanodla.js`, färjan)

Svanödlan har kommit upp bredvid Djurgårdsfärjan (`docs/skargarden.md`, Svanödlan) och lägger halsen in över relingen. ← → flyttar ringen dit tårtbiten ska och mellanslag kastar, eller ett tryck där den ska, eller knapparna. Hennes huvud vaggar och går mot en bit i luften. Åtta bitar; fångad "Mums!", miss "Plask!". Poäng 0,15 + 0,85 gånger andelen fångade, stjärnor vid 0,25, 0,55 och 0,85. Bra bot 8 av 8 (3 stjärnor), dålig bot 2 till 4 av 8 (1 till 2 stjärnor). På testsidan bygger spelet sin egen bit däck, vatten och svanödla.

### Takten (`takt.js`, Kastellholmen)

Vänster, höger, i takt: en ring sluter sig om den hand som står på tur, tryck när den når knappen (← →, de två knapparna, eller ett tryck på skärmens vänstra eller högra halva). Tre scener: `flagga` (örlogsflaggan på Kastellet hissas hand över hand, ett skepp glider förbi och skjuter två skott), `marsch` (i takt med vakten över bron, skorna uppifrån), `klocka` (paviljongens klocka). Antal slag och takt (`beats`, `bpm0`, `bpm1`) kommer från uppdragets `game`. Poäng per slag 1 inom 0,13 s, 0,6 inom 0,27 s; spelets poäng 0,15 + 0,85 gånger medel; stjärnor vid 0,25, 0,55 och 0,85. Bra bot 1,0; bot som trycker på måfå 0,39 till 0,55 (1 till 2 stjärnor).

Testsidan tar varianten i adressen: `?spel=ordna&variant=segel`, `?spel=takt&variant=marsch`.

### Dyket (`dyk.js` och `src/dyk/`, vraket vid Kastellholmen)

Äventyret Vraket utan namn (`docs/kastellholmen.md`, avsnittet Dyket, där allt om känslan, djuren och mörkret står). Hon simmar själv ner till vraket i mörkt vatten med en lampa och lyser på Majas fem gula flaggor; i vattnet finns raptorer vid ytan och en havsödla som kommer närmare ju längre hon stannar och ju längre från vraket hon simmar. Lampan på dess huvud vänder den. Når något henne tas hon upp till kajen, flaggorna hon hittat är kvar, och hon kan dyka igen. W simmar dit hon tittar, S bakåt, A och D vrider, mellanslag och C upp och ner, musen tittar; med fingrar en spak under vänster tumme, höger tumme tittar, två knappar upp och ner. Ingen klocka och ingen luftmätare. Poäng: 1 med alla fem utan att något nått henne, 0,7 om det hänt en gång, 0,4 annars; stjärnor vid 0,25, 0,55 och 0,85.

Tre saker skiljer det från de andra minispelen:

- **Egen scen.** Spelet bygger en egen `THREE.Scene` med egen kamera och ger den till ramverket med `this.stage(scene, camera)` (`base.js`). Så länge den är satt ritar spelet den i stället för världen (`game/render.js`), genom samma efterbehandling. `stage(null)` ger världen tillbaka. På testsidan ritas den direkt.
- **Lämnar sig självt.** Sätter spelet `this.out` (här: något har nått henne) lämnar runnern som om krysset tryckts (`index.js`), utan resultat och utan stjärnor.
- **Minns mellan försöken.** Det hon hittat ligger i äventyrets `M.flags.dyk` (på testsidan i `ctx.spot`), inte i spelet.

Hjälpfilerna ligger i `web/src/dyk/` och inte i `minigames/`, för att runnern laddar varje fil i `minigames/` som ett spel. Testsidan: `?spel=dyk` (`&hjalte=kille` för killen). Botarna: `bra` tar flaggorna i tur och ordning, lyser på havsödlan när den kommer och går upp vid stegen; `dalig` simmar rakt ut över djupet förbi aktern och blir tagen.

### Flygturen (`flygtur.js` och `src/flygtur/`, från Kastellets torn)

Äventyret Flygturen (`docs/kastellholmen.md`, avsnitt D, där allt om flygningen, rattarna och källorna står). Hon sitter på en stor flygödla som kastar sig ut från trapptornets krön och flyger över Skeppsholmen och Kastellholmen till en guldstjärna över en av områdets riktiga stjärnplatser och hem till tornet, där ödlan själv landar. A och D eller pilarna svänger, W, pil upp eller mellanslag stiger, S, pil ner eller C sjunker; med fingrar en spak där vänster tumme landar. Ingen klocka, ingenting att krocka med, och efter 70 s hittar ödlan vägen själv. Varje landning ger poäng 1 och tre stjärnor (`thresholds` 0,2, 0,4 och 0,6): ingen kan misslyckas.

Fyra saker skiljer det från de andra minispelen:

- **Det spelas i världens egen scen, över hela ön.** Allt spelets eget ligger i en grupp med sanna höjder (`userData.terrSkip`), och kameran ställs så mycket lägre som kullarna lyfter den (hon står gömd hos Ebba och `game/render.js` lyfter kameran med marken under henne).
- **Världen går vidare under henne.** Spelet sätter `world` (`sido/index.js` `get world()`), och då uppdaterar `game/update.js` gårdens djur och färjan också medan minispelet har bilden. Spelets `lead()` ger en punkt 130 m framför henne som öns delar laddas runt (`city.js` `setLead`, som för fordonen).
- **Det lånar en figur ur världen.** Flygödlan på tornet (`tornodla.js`) lånas ut när spelet börjar och lämnas tillbaka när det slutar eller lämnas (`lend`, `back`).
- **Minns mellan försöken.** Stjärnan hon tagit ligger i äventyrets `M.flags.flygtur` (på testsidan i `ctx.spot`), som dykets.

Hjälpfilen ligger i `web/src/flygtur/` och inte i `minigames/`, av samma skäl som dykets. Testsidan: `?spel=flygtur` (`&hjalte=kille`), med en rund ö och ett torn i stället för Skeppsholmen och en enda stjärnplats. Botarna, mätt 2026-12-27: `bra` flyger till stjärnan och hem och landar efter 35 s; `dalig` styr inte alls, hjälps av ödlan från 70 s och landar efter 137 s. Båda får tre stjärnor, som det är tänkt. I spelet sköter `kastell_spel.mjs` flygningen med riktiga tangenter eller med spaken.

### Meta (`meta.js`, kajen vid Mälartorget)

Sidouppdrag 14 (`docs/sidouppdrag.md`): fiskarna simmar förbi i fyra led, Olle vill ha en sort i taget (bubblan), och hon lägger flötet framför rätt fisk med pilarna eller ett finger på vattnet. Rätt fisk i hinken, fel fisk tillbaka i sjön. Rattarna i `METE` överst i filen. Botar på testsidan (`?spel=meta`, fyra frön): bra 0,93 till 1,0 (3 stjärnor), dålig 0,60 till 0,76 (2 stjärnor).

### Sushi (`sushi.js`, disken inne på Mogges)

Sidouppdrag 15 (`docs/sidouppdrag.md`): hon står vid disken och gör det gästerna beställt. Lappen visar den färdiga biten. Hon tar sakerna ur fem skålar i den ordning de läggs: nigiri är ris och sedan fisken (lax eller räka), maki är sjögräs, ris, fyllning (lax eller gurka), sedan rulla och skär tre snitt. ← → väljer skål och mellanslag tar, eller siffrorna 1 till 5, eller ett finger på skålen; rulla och skär med mellanslag eller ett finger var som helst. Fel sak studsar tillbaka och rätt skål lyser; rätt skål lyser av sig själv efter 5 s. De två första lapparna visar också ordningen som små bilder. Klockan ger bara bonus, alla sex bitar blir alltid klara. Poäng: 0,25 + 0,5 x andelen rätt på första försöket + 0,25 x tidsbonus (hel inom 40 s, ingen efter 110 s); stjärnor vid 0,25, 0,55 och 0,85. rattarna `SUSHI` överst i filen. Maten och disken kommer ur `sido/sushibar.js`. Testsidan: `?spel=sushi`.

### Lämna ett minispel

Kim 2026-12-06: "man måste kunna escapa ett minigame". Det ligger i ramverket och gäller alla minispel: Escape på tangentbordet, eller krysset i övre vänstra hörnet (64 px, samma runda knapp som spelens egna, `Hud.closeButton` i `kit.js`), lämnar spelet när som helst innan stjärnorna visas. `MinigameRunner.leave()` i `index.js` sätter `left`, avbryter utan resultat och lämnar tillbaka kameran. Escape stannar i runnern (fångas före spelets egna tangenter), så pausskärmen öppnas inte samtidigt. Före 2026-12-06 gjorde Escape ingenting i ett minispel: fasen är `minigame` (eller `ferry` för svanödlan) och pausen lyssnar bara i fasen `play`.

Vad som händer sedan avgör den som startade spelet:

- **Gården** (`farm.js`, `missions.js`): hon står där hon stod hos Mormor, uppdraget går tillbaka till samtalet med Mormor (triangeln över henne), ingen stjärna sparas. Samtalet börjar inte om av sig självt medan hon står kvar (annars vore hon inne i spelet igen efter sex sekunder); E eller ett tryck på Mormor börjar det, och har hon själv gått 2,5 m från där hon ställdes gäller de vanliga sex sekunderna hos Mormor igen (`farm_talk.js` `again`, `AGAIN_AWAY`).
- **Sidouppdragen** (`sido/index.js`): hon står där hon stod. Är steget före minispelet ett samtal går uppdraget tillbaka till det (personen har triangeln). Annars släpps hela uppdraget (`cancel('left')`) och den som gav det har det att ge igen. Inget vykort, inget sparat. Undantaget är ett minispelssteg med `comeBack` (Flaggkuppens hissning, som kommer efter smygandet): äventyret står kvar i samma steg utan spel, målraden säger "Kom tillbaka till Kastellets port och hissa flaggan", flaggstången är tom igen, och hissningen börjar om när hon gått 4 m från där hon ställdes och står inom 3 m från porten (`FLAGGKUPPEN.IGEN`). Sedan 2026-12-11 också Metet vid fiskaffären ("Kom tillbaka till kajen och meta åt Olle", 4 m bort, inom 3 m från platsen på kajen, `FISKAFFAREN.IGEN`) och Järnpojken ("Kom tillbaka till Järnpojken och ge honom mössan", 4 m bort, inom 1,6 m från platsen framför honom, `IGEN` i `quests/jarnpojken.js`; Tyra och morfar står på Slottsbacken igen tills spelet börjar om). Ett minispel som är uppdragets första steg släpper fortfarande uppdraget: den som gav det har det att ge igen, och inget gjort steg går förlorat.
- **Svanödlan** (`svanodla.js`): hon står där hon stod på däck och svanödlan väntar vid relingen med triangeln. Matningen börjar igen när hon gått från relingen och kommit tillbaka; gör hon inte det inom 12 s dyker svanödlan och färjan går vidare. Inget räknas som sett.
- **Uppdragsmotorn** (`missions.js`): ett lämnat minispel loggas som `minigame_left`. Med ett samtal som steget före startas det steget om och `flags.leftGame` sätts; utan ett sådant sätts `leftGame` på uppdraget och det står still tills ägaren tar hand om det. Har steget `comeBack: { away, back, line, left(M) }` står uppdraget kvar i steget (`mgAway`) och spelet startas igen när hon gått `away` m från där hon ställdes och står inom `back` m från stegets plats.

Domaren `web/scripts/minispel_lamna.mjs` startar vart och ett av minispelen i `src/minigames/`, lämnar med Escape, startar igen och lämnar med krysset (musklick, eller finger med `PEK=1`), på testsidan och i spelet (gårdens sex, varje sidouppdrags första minispel, svanödlan, Kastellholmens tre äventyr): se filens huvud.

Mätt 2026-12-09 på `traktor-main`: 383 av 383 med Escape och musklick på krysset (1280 x 720) och 383 av 383 med Escape och finger på krysset (1180 x 820), inga sidfel. Före (`origin/main`): 100 av 233, och i alla 21 spelen står spelet kvar i läget `play` efter Escape, inte pausat. Krysset i tolv av spelen: `docs/ploja/kryss.jpg`.

Flaggkuppen (2026-12-11): hissningen har smygandet som steget före, inte ett samtal, så hela äventyret släpptes när man lämnade den och smygandet fick göras om. Domaren kräver nu att Kastellholmens äventyr står kvar efter Escape och efter krysset (vid samtalet före spelet, eller i spelets eget steg): `DEL=kastell` gav 43 av 45 före rättningen (de två om Flaggkuppen föll: "inget äventyr igång: hela äventyret släpptes") och 45 av 45 efter. Hela domaren på `main` före: 383 av 383.

Fiskaffären och Järnpojken (2026-12-11, grenen `lamna`): samma mönster, ett `reach`-steg före spelet, så den som lämnade metet eller Järnpojken fick ta uppdraget på nytt och gå vägen en gång till. Domaren kräver nu samma sak av Gamla stans sidouppdrag som av Kastellholmens äventyr: efter Escape och efter krysset går inget gjort steg förlorat (uppdraget är vid samtalet före spelet, står kvar i spelets steg, eller spelet är uppdragets första steg och den som gav det har det att ge igen). För ett steg med `comeBack` också att målraden är stegets `comeBack.line` och att spelet inte börjar om medan hon står kvar (300 bildrutor). Dessutom läser domaren steglistorna för varje minispelssteg i varje uppdrag, också dem den inte spelar: ett samtal före, första steget eller `comeBack`.

| `minispel_lamna.mjs` mot fryst kod (`domare.sh`) | Före (`38e15bb`, domaren ensam på `main` `4d7c482`) | Efter (`34956cc`) |
|---|---|---|
| `DEL=sido`, musklick på krysset, 1280 x 720 | 137 av 143, inga sidfel | (ingår i raden under) |
| `DEL=sido PEK=1`, finger på krysset, 1180 x 820 | inte körd | 151 av 151, inga sidfel |
| hela, musklick på krysset, 1280 x 720 | inte körd med de nya kontrollerna (383 av 383 med de gamla) | 437 av 437, inga sidfel |
| `skyddsnat.mjs` | inte körd | 6 av 6 |

De sex som föll före: steglistan för `jarnpojken` ("steg 1 jarnpojken efter reach") och för `fiskaffaren` ("steg 1 meta efter reach"), och "uppdraget står kvar" efter Escape och efter krysset för var och en av dem ("inget uppdrag igång: hela uppdraget släpptes"). De nio andra sidouppdragen med minispel i Gamla stan föll inte: åtta har spelet som första steg, och Mogges sushi har ett samtal före. Kastellholmens tre har enligt steglistorna ett samtal före vart och ett av sina minispel, utom Flaggkuppens hissning som har `comeBack`.

Inte provat: i ett uppdrag med flera minispel lämnas bara det första av domaren (de senare är bara lästa ur steglistan). Domaren hoppar bort och tillbaka; ingen har gått de 4 metrarna, och att gå ifrån och komma tillbaka är inte prövat med ett barn. Järnpojken: Tyra och morfar flyttas till Slottsbacken i samma ögonblick som spelet lämnas, inte sett i bild.

### Gemensamt

- Inga vapen: hjältinnan laddas utan pistolens delar (`loadHeroine`), och 15-åringen (`hero_girl15.glb`) används när den finns.
- Pek: knapparna är `Hud.button` (pointer events), att röra sig är `steer()` (fingret hålls där man vill), blandningen är ett varv runt skålen. Provat med syntetiska touchhändelser på en sida i iPads storlek (1024 × 768): alla sex reagerar. Bilder `blender/cache/minispel/ipad_*.png`.
- Ljud: syntes i `Sfx` (pling, plopp, prassel, mjölkstråle, traktormotor, enkla djurläten). Spelets `sound.js` används inte än.
- Texturer: Poly Haven (CC0) ur `/assets/tex` och fyra nya i `/assets/minigames/tex` (`tools/minigames/fetch_tex.py`).

## Overifierat

- Plöjningen uppifrån och vägen ut ur minispelen (2026-12-09) är spelade av domare i Chrome med tangenter och syntetiska fingrar, inte av ett barn och inte på en riktig iPad. Mormors inspelade fråga vid åkern säger fortfarande "Kör traktorn längs fårorna. Rakt som en linjal, okej?" (`FARM_TALKS` och röstfilen), fast spelet nu är att plöja hela åkern.
- Ingen människa har spelat dem; poängtrösklarna är satta efter två botar per spel, inte efter ett barn.
- Riktig iPad och Safari är inte provade, bara syntetisk touch i Chrome. Ljudet i Safari (AudioContext efter första tryck) inte provat.
- Inkopplingen i `main.js` finns inte: gården saknas. Stegtypen `minigame` är provad i Node med en låtsasrunner (spelas om vid 0 stjärnor, går vidare vid 2, utan `minigame()` räknas steget som klart).
- Med `full: false` (på gården) är bara Baka byggd så att köket kan bytas mot gårdens; de andra bygger sin egen mark även då, och behöver gårdens platser och höjder när den finns.
- Djurlätena är syntetiska och enkla; inspelade CC0-läten är inte letade.
- Bilderna från testsidan: `blender/cache/minispel/<spel>_<bra|dalig>_*.png` och kontaktarken `<spel>_<bot>_ark.png`.

## Djuren

Quaternius, CC0, hämtade till `src_assets/animals/`, packade med `tools/figures/pack_animals.py` till `web/public/assets/animals/<id>.glb` (meshopt, klippen omdöpta) och `animals.json` (namn, höjd, källa, klipp). Alla tittar mot +Z.

| id | Djur | Källa | Klipp |
|---|---|---|---|
| `ko` | ko | Ultimate Animated Animal Pack, Cow | idle, idle_2, idle_headlow, eating, walk, gallop, gallop_jump, jump, kick, headbutt, hit_left, hit_right, death |
| `hast` | häst | Ultimate Animated Animal Pack, Horse | som kon |
| `hund` | hund (shiba) | Ultimate Animated Animal Pack, ShibaInu | idle, idle_2, idle_headlow, eating, walk, gallop, gallop_jump, jump, attack, hit_left, hit_right, death |
| `gris` | gris | Cube World Kit, Pig | idle, eating, walk, gallop (Run), jump_start, jump_loop, headbutt, death |
| `far` | får | Cube World Kit, Sheep | som grisen |
| `hona` | höna | Cube World Kit, Chicken | idle, peck, gallop (Run), attack, death |
| `kyckling` | kyckling | Cube World Kit, Chick | som hönan |
| `katt` | katt | Cube World Kit, Cat | som grisen |

Två stilar: Ultimate-packens djur är lågpolygonala med platta färger, Cube World-djuren är kantiga som Minecraft. Ultimate-packen har ingen gris, inget får och ingen höna. Farm Animal Pack (2019) har gris och får, men bara med Idle och Jump, så de används inte. Bilder: `blender/cache/minispel/djur_ingen_001.png`.
