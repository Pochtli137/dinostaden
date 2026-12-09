# Provsträckan: folket på gatan (2026-10-29)

Del: andra människor i staden (Kim 2026-10-29: "det ska finnas andra människor"). Ingen commit, ingen deploy. `main.js` är inte ändrad: kopplingen in i spelet står sist, under **Koppla in i main.js**.

## Leverans

| Fil | Vad |
|---|---|
| `blender/people.py` | Tolv varianter ur Quaternius Universal Base Characters (CC0), klädda med `heroes.py`:s kläder och texturverktyg. Ut: `web/public/assets/people/p01.glb` … `p12.glb` och `people.json` |
| `tools/anims/build_people_clips.py` | Klippen ur UAL1 genom hjältarnas kedja i `build_clips.py`, plus mätning av markfart och fotglid. Ut: `web/public/assets/anims/people_female_clips.glb`, `people_male_clips.glb` och `web/public/assets/people/clips.json` |
| `web/src/people.js` | `loadPeople()` och `class Crowd`: beteende, styrning på navrutnätet, kollision, ljud och detaljnivå |
| `web/tests/folk.html` | Testsidan: nivån, folket och en raptor som går att placera |
| `tools/audio/sfx/fetch_people.py`, `tools/audio/sfx/people_sfx.py` | Hämtning av inspelningarna och recepten för fem ljudnamn. `build.py` tar in recepten i sin tabell |
| `web/public/assets/audio/sfx/people_*.wav` | 17 filer, 3,0 MB, i `manifest.json` med licens per verk |
| `web/krediter.html` | En rad för folket. Ljuden krediteras automatiskt ur manifestet |

Köra om, i ordning (cirka 3 minuter):

```
blender -b --factory-startup -P blender/people.py            # alla tolv, cirka 2 min
python3 tools/anims/build_people_clips.py                    # klippen och clips.json, 4 s
python3 -I tools/audio/sfx/fetch_people.py                   # bara första gången
python3 -I tools/audio/sfx/build.py people_scream_woman people_scream_man people_scream_child people_gasp people_murmur
```

## Människorna

Tolv varianter, arton personer på gatan (trettiosex i Gamla stan sedan 2026-12-06, se Dubbelt så mycket folk):

| Id | Vem | Hår, kläder | I spelet |
|---|---|---|---|
| p01 | turist, kvinna | blond knut, gul t-shirt, jeansshorts, ryggsäck | mamma med p09 |
| p02 | turist, man | rakat, röd piké, kakishorts, keps, kulmage | pappa med p10, och ensam |
| p03 | kvinna i regnjacka | långt svart hår, senapsgul regnjacka med blixtlås | i en pratklunga, och ensam |
| p04 | man med skägg | rött hår och skägg, grön stickad tröja, grå jeans | i en pratklunga, och ensam |
| p05 | butiksägare, kvinna | kort hår, vit blus, vinrött förkläde | vid en butiksdörr |
| p06 | butiksägare, man | rakat, skägg, randig tröja, grönt förkläde | vid en butiksdörr |
| p07 | äldre kvinna | grå knut, lila kofta med knappar, kulmage | med p08, framåtlutad |
| p08 | äldre man | vitt skägg, mössa, rutig tweedkavaj, kulmage | med p07, och ensam |
| p09 | flicka | mörka knutar, randig tröja, lila byxor | med p01 |
| p10 | pojke | rakat, grön t-shirt, blå shorts, röda skor | med p02 |
| p11 | kvinna i rutig skjorta | ljust långt hår, rutig skjorta, jeans, ryggsäck | i en pratklunga |
| p12 | man i kostym | bena, mörk kostym, slips | i en pratklunga, och ensam |

**Så skiljer de sig från hjältarna:** vuxna huvuden (1,0 mot hjältarnas 1,1), tre hudtoner (ljus, mellan som blandning, mörk), alla sex frisyrerna och skägg, egna tygmönster (enfärgat, ränder, rutor, stickat, förkläde, blixtlås, knappar, kavaj med slag), korta eller långa ärmar, shorts eller långbyxor, kulmage, keps, mössa och ryggsäck. Barnen har huvudet 1,2 och skalan 0,62 och 0,66. Längden varieras per person i spelet: kvinnor 0,90 till 0,97, män 0,92 till 1,0 och de äldre 0,95 av det. Vuxna blir 1,60 till 1,85 m (räknat ur `people.json`:s 1,78 till 1,87 m i vila).

**Lätta:** varje person är en mesh med ett material, alltså ett ritanrop och ett skuggritanrop. Hud, kläder, hår och ögon ligger i en atlas på 1024 px (färg, normal, grovhet och metall). Mätt: 6 991 till 6 995 trianglar per variant (från 17 926 till 21 114) och 0,44 till 0,53 MB per fil, 5,6 MB för alla tolv. Skelettet är källans, orört. Det är kontrollerat: alla 66 bens vila är lika med `hero_girl.glb` och `hero_boy.glb` på 0,0.

## Dubbelt så mycket folk i Gamla stan (Kim 2026-12-06)

Kim: "ungefär dubbelt så mycket folk på gator och torg". `people.js` `PLAN` är de arton som förut. I Gamla stan läggs `PLAN_BUSY` till: arton till ur samma tolv varianter (två butiksägare, två pratklungor, tre par med en som leder, fem ensamma), så att det går 36 där. `game/area.js` skickar `busy` bara för Gamla stan; Skeppsholmen har sina arton. Inga nya modeller, klipp eller ljud.

Uppdragen och sidouppdragen räknar inte gatans folk: följet i uppdragen är `crowd.scripted`, sidouppdragens personer är egna (`sido/npc.js`) och inget minispel läser `crowd.people`. Skyddsnätet 6 av 6 före och efter (genomspel 5 av 5, sido 115 av 115).

**Mätt på main 2026-12-09 (`scripts/gatuliv.mjs`: hon står still 180 s per plats utan uppdrag, tre frön, medel; före är `9fad95d`):**

| | Stortorget före | efter | Västerlånggatan före | efter | Järntorget före | efter |
|---|---|---|---|---|---|---|
| Folk i området | 18 | 36 | 18 | 36 | 18 | 36 |
| Inom 40 m, medel (högst) | 0,83 (6) | 6,35 (11) | 3,35 (7) | 2,76 (8) | 0,01 (1) | 0,08 (3) |
| Inom 75 m, medel (högst) | 4,02 (6) | 12,66 (14) | 11,32 (14) | 18,13 (22) | 4,98 (8) | 5,34 (13) |
| Andel där gatan är smalare än 3 m | 0,68 | 0,56 | 0,53 | 0,50 | 0,09 | 0,08 |
| Avstånd till närmaste andra, p10 och p50 | 12,4 och 29,5 m | 8,8 och 19,0 m | 4,0 och 17,4 m | 5,9 och 16,9 m | 10,1 och 23,0 m | 10,2 och 22,1 m |
| Största klunga (sällskap inom 2,5 m av varandra), högst | 3 | 2 | 2 | 2 | 2 | 1 |

Folket klumpar sig inte i gränderna: andelen på smal gata är densamma eller lägre, och den största klungan är inte större. Vid Järntorget syns fördubblingen knappt när hon står still: folket ställs ut runt startplatsen och flyttas sedan till punkter 60 till 110 m från henne, så inom 75 m av en plats långt från starten är det få både före och efter.

**Bildtid (`scripts/fart.mjs`, 1280 x 720, processorn strypt fyra gånger som iPad-ersättning, cpu p50 i ms; andra agenter körde samtidigt, last 4 till 60):**

| | Stortorget före | efter | Västerlånggatan före | efter | Järntorget före | efter |
|---|---|---|---|---|---|---|
| Som platsen är, folk inom 40 m | 0 | 6 | 0 | 6 till 9 | 0 | 0 |
| cpu p50 | 24,2 (59,9 under last 60) | 28,7 och 29,5 | 22,9 och 26,0 | 29,0 (159,7 under last) | 24,1 och 26,1 | 22,7 (en omgång inte mätt) |
| Hela folket ställt inom 24 m (`FOLK=nara`), last 4 till 9 | 25,3 och 26,2 | 29,4 och 30,5 | 25,9 och 27,8 | 30,1 och 29,5 | 21,3 och 22,4 | 25,7 och 25,2 |
| Posade i bild, av alla | 3 av 18 | 7 av 36 | 5 av 18 | 9 av 36 | 2 av 18 | 10 av 36 |

Där folk står nära kostar fördubblingen 3 till 5 ms cpu p50 med fyra gångers strypning (ostrypt ungefär en fjärdedel), alltså över 1 ms på en iPad. Där ingen är nära (Järntorget som platsen är) syns ingen skillnad. `update()` står för 0,4 ms av det; resten är ritningen av fler skinnade figurer (ett ritanrop och ett skuggritanrop var, 7 000 trianglar). Antalet är inte sänkt. Det som kan göra dem billigare: en lättare modell på håll (2 000 trianglar bortom 20 m), ingen skugga från folk bortom 25 m, posering i halv takt mellan 20 och 45 m, eller högst åtta posade åt gången med de närmaste först. Inget av det är gjort eller mätt.

## Klippen

`idle talk walk walk_formal jog sprint crouch startle` ur UAL1 (`Idle_Loop`, `Idle_Talking_Loop`, `Walk_Loop`, `Walk_Formal_Loop`, `Jog_Fwd_Loop`, `Sprint_Loop`, `Crouch_Idle_Loop`, `Hit_Chest`), genom samma kedja som hjältarnas: `rigify_to_ue`, vilopose-fixen för överkroppen, benen rakt av, fötterna vridna i världen, bäckenet satt mot marken per nyckel och tvåbens-IK med 120 nycklar per sekund. Skillnaden är att höger hand inte knyts runt en pistol. Eftersom skeletten är hjältarnas byggs klippen på hjältarnas skelett och skor och spelar på alla varianter av samma kön. 0,5 MB per fil.

Mätt med `measure.py`:s metod (240 sampel per sekund, fotens lägsta vertex):

| Klipp | Markfart, kvinna | Markfart, man | Glid per markkontakt | Lägsta sula |
|---|---|---|---|---|
| walk | 1,140 m/s | 1,151 m/s | 3,3 till 5,0 cm | −0,02 cm |
| walk_formal | 1,100 m/s | 1,118 m/s | 1,6 till 4,4 cm | −0,02 cm |
| jog | 6,121 m/s | 6,268 m/s | 0,7 till 1,8 cm | −0,11 cm |
| sprint | 9,260 m/s | 9,396 m/s | 0,5 till 5,0 cm | −0,52 cm |

`people.js` sätter timeScale = farten personen faktiskt rör sig med delat med markfarten gånger skalan.

## Beteendet

- **Promenerar** längs gatorna mellan 39 punkter på gatornas mittlinjer (var 7:e meter). De styr på navrutnätets hjältebit med avståndsfält som delas av alla.
- **Tittar i skyltfönster:** vid 30 punkter framför fotofasaderna står de 4 till 12 s vända mot fönstret.
- **Par och familjer:** barnet eller den andra går bredvid den som leder, stannar med den och vänder sig mot den, och de turas om att prata.
- **Pratklungor** med två och tre personer står i ring och turas om med `talk` och `idle`, med ett sorl om lyssnaren är inom 28 m.
- **Butiksägarna** står vid sin dörr och vänder sig ibland.
- **Rädsla:** de blir rädda av en levande dinosaurie inom 18 m med fri sikt, en jagande (rytande) dinosaurie inom 25 m, ett skott inom 25 m, eller en granne inom 7 m som springer förbi. Då rycker de till (0,35 till 0,7 s), skriker eller flämtar och springer:
  - Finns `level.interiors` och `level.interiorAt` springer de in genom närmaste dörr som inte ligger mot hotet, högst fem per hus, och hukar sig där.
  - Annars springer de till den gatupunkt som ligger längst från hotet utan att passera det, och hukar sig med ryggen mot det.
  - De äldre skyndar med snabb gång (1,7 till 1,95 m/s), barnen springer 3,9 till 4,3 m/s och de vuxna 4,4 till 5,2 m/s.
  - Efter 15 s utan hot går de hem igen. Kommer hotet inom 8 m när de hukar springer de vidare.
- **Ingen skada:** dinosaurierna gör dem inget, kulorna går inte i dem och låsningen ser dem aldrig. `people.js` rör inte `findTarget` eller `shoot`.
- **Kollision:**
  - Folk håller sig ur varandra, ur hjälten och ur dinosauriernas kroppar (`bodyPush`). Hjälten och dinosaurierna går före, folket kliver undan.
  - Väggarna tas med `nav.collide` och rutnätet som för hjälten, så de kommer aldrig utanför gränsen.
  - `bodies()` ger cirklar med `bodyPush` som hjälten kan krocka med.

## Kontroller (domare: bildrutor, mätning i webbläsaren, ljuddomaren)

Allt är mätt i `web/tests/folk.html` i headless Chrome med Metal, 1280 × 720, steg för steg med `__folk.step`. Skripten och bilderna ligger i scratchpad (`…/scratchpad/folk/`).

- **Bildrutor jag tittat på:**
  - Raden med alla tolv.
  - Ansikten på nära håll.
  - Pratklungan, en familj som går, ryckningen, flykten och de hukande.
  - Gång från sidan i åtta bildrutor, där foten står kvar mot gatstenen i tre rutor i följd.
- **Fotglid i spelet**, mätt på de renderade skeletten efter sista ändringen: hur långt tåbenet flyttar sig under varje markkontakt.
  - Lugn gång: median 1,9 till 3,2 cm för vuxna, alltså klippets eget glid.
  - Barnet som följer sin förälder: 12,3 cm. En vuxen hade 27 cm på en enda kontakt, när den började gå ur stillastående. Det beror troligen på övertoningen från idle, men det är inte undersökt.
  - Flykt med jogg: median 2,6 till 9,2 cm.
  - De äldres snabba gång: 3,9 till 7,0 cm vid timeScale 1,5 till 1,9.
  - Kroppen vänds dit den faktiskt rör sig, även när den glider längs en vägg, och timeScale får gå ned till 0,15 när någon startar.
- **90 s spel** (5 400 rutor: lugnt, ett skott efter 20 s, en raptor som jagar genom folket efter 30 s), kört två gånger, sista gången efter alla ändringar:
  - 0 rutor utanför rutnätet och 0 steg genom en husvägg (siktlinje mellan två rutor).
  - 0 överlapp mellan personer (under 60 % av radiesumman).
  - Största förflyttningen per ruta var 0,086 m.
- **Raptorn genom folket** (2 400 rutor): 0 djupa överlapp med kroppen och 16 lätta beröringar, och folket var aldrig närmare än 0,50 m från dess mitt.
- **Dörrvägen**, provad med ett påhittat hus via `__folk.fakeInterior`: sju personer sprang till dörren och in, och fyra hukade inne efter 2,5 s. Taket på fem per hus lades till efter provet och är inte provat.
- **Ljuden i en panik:**
  - När raptorn kom: 2 flämtningar och 1 skrik samtidigt.
  - Sedan kvinna, barn och man med 0,1 till 1 s mellanrum. Högst tre starter per sekund, förskjutna.
  - Stegen är hjältens steg med gain 0,22 när de går och 0,45 när de springer, från de tre närmaste inom 14 m.
- **Ljuddomaren** (`measure.py`): 150 filer och 47 namn, 27,80 MB, högsta true peak −1,1 dBTP, "Alla kontroller godkända". De 42 tidigare posterna i manifestet är oförändrade (jämfört fält för fält).
- **Kostnad** med 18 personer (`__folk.perf`, 240 rutor, efter sista ändringen):

  | Vy | Folkets uppdatering, CPU | Rendering med folk | Rendering utan folk |
  |---|---|---|---|
  | Pratklungan i mitten | 0,46 ms medel, 0,7 ms p95 | 0,91 ms, 157 ritanrop | |
  | Västerlånggatan söderut | 0,63 ms medel, 0,8 ms p95 | 1,14 ms, 232 ritanrop | 0,78 ms, 214 ritanrop |
  | Raptor som jagar, alla flyr | 0,82 ms medel, 0,9 ms p95 | 1,34 ms | |

  Renderingen är mätt med `gl.finish()` i headless Chrome på Metal. Folket kostar alltså cirka 0,4 ms och 18 ritanrop mer i samma vy. På riktig GPU och mobil är det inte mätt.

  - **Mixrarna:** 9 till 11 personer animeras fullt (inom 45 m och i bild), 5 till 8 var fjärde ruta och resten inte alls.
  - **Toppar på 8 till 20 ms** kommer i enstaka rutor. De beror nästan alltid på ljudmotorns `play()`, mätt metod för metod. Ett första skrik tog 19 ms, och enstaka steg tog upp till 8,9 ms (medianen var 0,1 ms). Ett pistolskott tar 7,7 ms i median. Övriga toppar har ingen metod i folket som förklarar dem. Det är troligen skräpsamling, men det är inte bekräftat.
  - **Avståndsfälten:** ett fält tar 1,28 ms. En ny flykt får räkna högst två nya fält per ruta. Fälten för de 39 gatupunkterna räknas i förväg, ett var tredje ruta, och sparas som Int16 (högst 72, cirka 11 MB).
  - **Bindningarna:** varje persons klipp binds en gång när personen skapas, så att den första flykten inte bygger bindningar för tio personer i samma ruta.

## Ljuden

| Namn | Filer | Källa | Licens |
|---|---|---|---|
| `people_scream_woman` | 4 | UncleSigmund "ahhh" (Commons) och `Scream-e.wav` (Raspberry Pi Foundation, Andy Oakley) | CC0 och CC BY-SA 4.0 |
| `people_scream_man` | 3 | `NOW screaming.ogg`, tre utsnitt av ett långt rop | CC0 |
| `people_scream_child` | 5 | `Douzen kids on playground.ogg`, lekplatsskrik, samt `Scream-c.wav` och `Scream-d.wav` | public domain och CC BY-SA 4.0 |
| `people_gasp` | 4 | egen syntes: andning genom vokalformanter och ett kort tonande slut | egen |
| `people_murmur` | 1 loop, 20 s | `Restaurant ambience.ogg` och `Festival concert people crowd.ogg`, lågpassade under 2,6 kHz | public domain |

Kategorin heter `people` och har målet −18 LUFS (momentan max), och sorlet −30 LUFS integrerat. `build.py` skriver nu `derivative_license` för varje ljud som bygger på ett CC BY-SA-verk, så att `krediter.html` visar det.

**Avsteg att känna till:** ljudrapporten (`docs/slice-ljud.md`) hade regeln "inga röster". Uppdraget här bad uttryckligen om skrik och flämtningar, så skriken är röster. Det finns inga ord, ingen smärta och inget våld i dem. Kim avgör om regeln ska gälla folket.

**Ingen har lyssnat.** Jag har bara sett spektrogram: övertonerna ligger där en kvinnas, en mans och ett barns skrik ska ligga (grundton cirka 1 kHz, 170 till 350 Hz och 1,0 till 1,4 kHz, mätt). Om de låter skrämda eller komiska avgör örat. Wilhelmskriket valdes bort med flit.

## Koppla in i main.js

Det här är kameradelens fil just nu, så jag har inte ändrat den. Exakt det som behövs:

```js
// importer
import { Crowd, loadPeople } from './people.js';

// bland de globala
let crowd = null;
const heard = [];            // skott den här rutan: {x, z, t}

// i boot(), efter att kinds och hjältarna är laddade (folket kan laddas parallellt med dem)
const people = await loadPeople('/assets/', gltfLoader);
if (people) {
  for (const v of Object.values(people.variants)) envOnFigures(v.gltf.scene, false);
  crowd = new Crowd(scene, people, level, rng);
}

// i start(kind), före resetRound(): folket föds långt från hjälten och dinosaurierna
if (crowd && !crowd.people.length) {
  const s = level.data.spawn;
  crowd.spawn([{ x: s.hero.pos[0], z: s.hero.pos[1] }, ...(s.dinos || []).map((d) => ({ x: d.pos[0], z: d.pos[1] }))]);
}

// i resetRound(keepDead), sist: alla hem och lugna igen
if (crowd) crowd.reset();

// i shoot(), bredvid "for (const d of dinos) d.hear(...)"
heard.push({ x: hero.pos.x, z: hero.pos.z, t: G.t });

// i update(dt): hjälten krockar med folket
const steps = hero.update(dt, G.t, playing ? input : {}, {
  nav: level.nav, camHeading: G.camHeading, aimHeading, target: G.target, frozen: !playing, pickup: G.pickup,
  bodies: crowd ? dinos.concat(crowd.bodies()) : dinos,
});

// i update(dt), EFTER updateCamera(dt) så att frustumet är rutans kamera,
// och före sound.setListener/sound.update
if (crowd && G.phase !== 'title') {
  crowd.update(dt, { t: G.t, hero, dinos, sound, nav: level.nav, heard: heard.splice(0), camera, listener: { x: hero.pos.x, z: hero.pos.z } });
}
```

- **Dinosauriernas ctx behöver inget.** De knuffas inte av folket, utan folket kliver undan i `crowd.update`. `dinos.js` ändras inte.
- **Låsning och kulor:** `findTarget()` och `shoot()` ser bara `dinos`, så folket kan aldrig bli mål. Lägg inte in `crowd.bodies()` i dem.
- **`window.__game.state()`** kan få `people: crowd ? crowd.state() : null` för testerna, och `__dbg` kan få `get crowd() { return crowd; }`.
- **Krediteringsraden** i spelet (`writeCredits`) kan få "Folk: Quaternius (CC0)". Det är frivilligt, eftersom raden redan säger "Figurer: Quaternius (CC0)".
- **Interiörerna:** `people.js` läser `level.interiors` (array eller objekt) och kräver att `level.interiorAt` finns. Dörren läses ur `door`, `entrance`, `doorPos` eller `doors[0]`, som `[x, z]`, `[x, y, z]` eller `{x, z}`. Gömstället läses ur `hide`, `inside`, `center`, `centre`, `spawn` eller `spots[0]`. Båda måste ligga på rutor med hjältebiten i `nav.png`, annars kommer ingen in.
- **Ladda inte om** `people.js` per runda. `crowd.dispose()` frigör skeletten om folket ska bort.

## Inte gjort eller inte verifierat

- **Inte i spelet:** inget är provat i `index.html`, eftersom `main.js` inte är min. Provat bara i `tests/folk.html`.
- **Riktiga interiörer:** dörrvägen är bara provad med ett påhittat hus mitt på gatan.
- **Ingen har lyssnat på ljuden** eller spelat. Om skriken är för många eller för höga i en riktig panik avgör Kim. Gain och tak står i `people_sfx.py` och `Crowd.shout`.
- **Samma kläder två gånger:** sex av arton personer delar variant med någon annan, till exempel två män i röd piké. På håll i en flykt kan två lika synas samtidigt (sett i en bild). Fler varianter kostar cirka 10 s Blender och 0,5 MB styck.
- **Återvändsgränder:** i provsträckan finns bara Västerlånggatans södra ände att fly till när hotet kommer norrifrån. Där samlas upp till tio hukande i en klump (sett i bild).
- **Barnens steg** glider mer (median 7,8 cm), eftersom de följer en förälder som ändrar fart.
- **Förklädet** på p05 har en ojämn överkant där blusen lyser igenom (sett i bild).
- **Kroppsformen:** superhjältekropparna ger breda axlar även under kläderna. Kulmagen hjälper för några, men alla ser vältränade ut.
- **Inte provat:** bildfrekvens på riktig GPU och mobil, Safari och Firefox.
- **En 404 i konsolen** på testsidan. Det är troligen `favicon.ico`, men jag har inte bekräftat det.
