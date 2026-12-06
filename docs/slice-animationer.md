# Provsträckan: animationer (2026-10-28)

## Leverans

| Fil | Vad |
|---|---|
| `web/public/assets/anims/hero_girl_clips.glb`, `hero_boy_clips.glb` | Hjältens skelett (bara noder, ingen mesh) och 24 klipp med spår på hjältens egna bennamn. 0,84 MB per fil. |
| `web/public/assets/anims/speeds.json` | Markfart och timeScale per klipp, dinosauriernas skala och mått, skottets tidpunkter och referensen för lagerkorrigeringen (nedan). |
| `tools/anims/build_clips.py` | Bygger klippfilerna ur UAL1 utan Blender (numpy, skriver om glTF direkt), cirka 1 s. |
| `tools/anims/measure.py` | Mäter fötter, markfart, loopskarvar och siktet, skriver `speeds.json` och `blender/cache/anims_measure.json`. |
| `tools/anims/three_check.mjs` | Spelar klippen i three.js (r172) med AnimationMixer och mäter sulorna med three.js egen skinning. Ut: `blender/cache/anims_three_check.json`. |
| `blender/anims.py`, `tools/anims/sheets.py` | Kontaktark med Workbench: `blender/cache/anims_<hjälte>_<klipp>.png`, 32 st. |
| `tools/anims/gltfio.py` | Gemensam glTF-läsning, kvaternioner, klippsampling som three.js och linjär skinning. |

Köra om, i ordning:

```
python3 tools/anims/build_clips.py
python3 tools/anims/measure.py
node tools/anims/three_check.mjs
blender -b --factory-startup -P blender/anims.py -- girl boy full
python3 tools/anims/sheets.py
```

Klippen: `idle walk jog sprint pistol_idle pistol_aim pistol_shoot hit death dance pickup roll` samt `<namn>_lower` och `<namn>_upper` av `idle walk jog sprint pistol_aim pistol_shoot`. Källa: Quaternius Universal Animation Library 1, CC0 1.0 (`~/Projects/_assets/quaternius/ual1/.../License.txt`). Inga nedladdningar gjordes.

## Så är klippen gjorda

- **Överkroppen** (spine_01 och uppåt) spelar klippets ändring från UAL1:s vila ovanpå hjältens egen vila, `q = q_hjälte_vila · q_ual_vila⁻¹ · q_klipp`, alltså vilopose-fixen från TODO.md. Hållningen, siktet och greppet blir hjältens.
- **Benen** gjordes annorlunda, för fixen räckte inte där. Hjältarnas knän är 4° mer böjda i vila än UAL1:s (8,2° mot 4,2°, räknat ur nodernas rotationer). Med fixen blev de 4° mer böjda i varje bildruta, och i joggens markkontakt svävade foten 2,0 till 2,4 cm (mätt). Därför tar bäcken, lår och vader klippets rotationer rakt av, så att benen böjs exakt som UAL1:s. Fötter och tår vrids i världen som UAL1:s, `q = O_förälder⁻¹ · q_klipp · O` med `O = W_ual_vila⁻¹ · W_hjälte_vila`, så att sulan ligger plant när UAL1:s gör det.
- **Höften** flyttas som förskjutning från vilan och skalas med benlängden (lår plus vad): k = 1,0556 för tjejen och 1,0697 för killen (räknat).
- **Marken:** vid varje nyckel i klippen där fötterna bär kroppen lyfts eller sänks bäckenet, så att hjälten lägsta sulpunkt hamnar på k gånger UAL1:s egen, och aldrig under 0. I death och roll används hela kroppens lägsta punkt i stället, för kroppens tjocklek växer inte med benen. Korrektionen ligger mellan −3,6 och +1,9 cm runt viloförskjutningen i gångklippen (mätt).
- **Interpolationen:** UAL1 har 30 nycklar per sekund. Mellan två nycklar svänger foten i en båge under marken, upp till 3,8 cm i sprintens markkontakt. Detta gäller även UAL1:s egen docka (mätt: −3,8 cm i sprinten och −2,6 cm i walk). I walk, jog, sprint och roll samplas därför benen om till 120 nycklar per sekund, och knät böjs med tvåbens-IK där sulan annars går under marken. Foten behåller sin vridning.
- **Höger hand håller alltid pistolen.** Pistolen sitter på `hand_r`, så klippen utan pistol fick fingrarna från Pistol_Aim_Neutral. I källan skiljer sig fingrarna upp till 78° (mätt).
- **Looparna** sluter exakt: sista nyckeln är lika med den första. Källans fel vid skarven, upp till 0,5°, är utspritt över klippet.
- **Lagren:** `_lower` innehåller bäckenet (rotation och förflyttning), lår, vader, fötter och tår, alltså 11 spår. `_upper` har spine_01 och allt ovanför, 43 spår. Varje ben drivs av exakt ett av lagren.

## Kontroller (domare: mätning, three.js, bilder)

**Fötterna.** Mätt med `measure.py` med 240 sampel per sekund. Resultatet är korskollat i three.js (`three_check.mjs`, 49 sampel per klipp), och de två stämmer inom samplingens upplösning.

| Klipp | Tjej: lägsta sulpunkt | Kille: lägsta sulpunkt | I markkontakt (median) | Krav |
|---|---|---|---|---|
| idle | 0,00 cm hela loopen | 0,00 cm hela loopen | 0,0 cm, båda fötterna | uppfyllt |
| jog | −0,10 cm | −0,11 cm | 0,0 cm | uppfyllt |
| sprint | −0,50 cm | −0,52 cm | 0,0 cm | uppfyllt |
| walk | −0,01 cm | −0,02 cm | 0,05 till 0,1 cm | (ej krav) |
| death, roll | −0,55 och −0,70 cm | −0,59 och −0,72 cm | | (ej krav) |

"Svävar inte": i idle ligger den andra foten 0,25 cm (tjej) och 0,08 cm (kille) över marken. I jog och sprint är medianen av fotens lägsta punkt under markkontakten 0,0 cm (mätt).

**Looparna.** Största förflyttning av någon vertex mellan första och sista bildrutan är 0,0 mm i alla loopar och lagerklipp, för båda hjältarna (mätt).

**three.js.** I alla 48 klipp hittar 54 av 54 spår sitt ben. Inga varningar från PropertyBinding. Inget spår förekommer i både `_lower` och `_upper`, och inget spår från helklippet saknas (mätt, `anims_three_check.json`).

## Markfart och timeScale

Markfarten är hur fort den stående fotens kontaktpunkt rör sig bakåt. Kontaktpunkten är fotens lägsta vertex vid varje sampel, och farten är medianen över markkontakten. Det är den fart kroppen ska flyttas med för att foten ska stå still. Glidningen är hur långt kontaktpunkten ändå rör sig per markkontakt vid den farten. Allt är mätt, och timeScale är räknat som spelets fart delat med markfarten.

| Hjälte, klipp | Markfart vid timeScale 1 | Spelets fart (TODO.md) | timeScale | Glidning per markkontakt |
|---|---|---|---|---|
| tjej walk | 1,14 m/s | | | 3 till 5 cm |
| tjej jog | 6,12 m/s | 5,0 m/s | **0,82** | 0,7 till 1,6 cm |
| tjej sprint | 9,26 m/s | 7,5 m/s | **0,81** | 2 till 5 cm |
| kille walk | 1,15 m/s | | | 4 till 4,5 cm |
| kille jog | 6,27 m/s | 5,0 m/s | **0,80** | 0,8 till 1,8 cm |
| kille sprint | 9,40 m/s | 7,5 m/s | **0,80** | 0,5 till 3,9 cm |

UAL1:s egen docka ger 5,96 m/s i jog och 8,74 m/s i sprint (mätt). Hjältarnas högre värden följer av deras längre ben. **Ett och samma timeScale, 0,8, fungerar för båda hjältarna med högst 2 % fel.**

## Spring och sikta samtidigt: korrektion som spelkoden måste göra

Lagren spelar rätt, men om överkroppen tas från `pistol_aim_upper` och benen från ett annat klipp pekar pistolen fel. Överkroppen sitter på bäckenet, och bäckenet i gångklippen är vridet och framåtlutat jämfört med siktklippets. Uppmätt riktning på `Muzzle` (gir och lutning, tjej):

| Ben | Utan korrektion | Med korrektion |
|---|---|---|
| idle_lower | 1,5°, −1,9 till −0,2° | 1,5°, −0,3° |
| walk_lower | 13 till 17°, −6° | 1,5°, −0,3° |
| jog_lower | 15°, −12 till −10° | 1,5°, −0,3° |
| sprint_lower | 16 till 17°, **−29 till −26°** | 1,5°, −0,3° |

Pistol_aim har själv 1,5° och −0,3°. Killen ger samma mönster, med sprinten på −26 till −23° utan korrektion.

Korrektionen görs i spelkoden efter `mixer.update(dt)`, bara när ben och överkropp kommer från olika klipp. Referensen står i `speeds.json` under `heroes.<hjälte>.layering.upper_pelvis_ref` och är samma för pistol_aim_upper och pistol_shoot_upper.

```js
const ref = new THREE.Quaternion().fromArray(speeds.heroes[hero].layering.upper_pelvis_ref.pistol_aim_upper);
const tmp = new THREE.Quaternion();
// efter mixer.update(dt):
spine01.quaternion.premultiply(tmp.copy(pelvis.quaternion).invert().multiply(ref));
```

Korrektionen håller överkroppen i siktklippets riktning i världen, medan bäckenet följer benen. Kontaktarken `anims_<hjälte>_{walk,jog,sprint}_aim.png` och `jog_shoot.png` är renderade med korrektionen.

**Skottet** (`pistol_shoot`, 0,633 s): rekylen börjar vid 0,029 s, och pipan står som högst vid 0,167 s, 15,6° (tjej) och 18,7° (kille) över siktet. Den är tillbaka inom 10 % av rekylen vid 0,41 s (mätt). Pistolen skjuter 4 skott/s, alltså ett var 0,25 s. timeScale 1,65 på pistol_shoot ger en hel rekyl per skott (räknat: 0,41 / 0,25). Mynningsflamma och ljud hör till cirka 0,03 s in i klippet.

## Dinosaurierna: mätt vid föreslagen skala

Mätt med samma metod på `raptor.glb`, `trex.glb` och `trike.glb` som de är (filerna är inte ändrade). Skalan sätts på noden i spelet.

| | Skala | Längd, bredd, höjd i idle | Högsta punkt i attack | Walk, markfart | Run, markfart | Spelets fart | timeScale run |
|---|---|---|---|---|---|---|---|
| Raptor | 0,64 (TODO.md) | 2,59, 0,50, 1,16 m | 1,37 m | 0,97 m/s | 3,15 m/s | 6,5 m/s | **2,06** |
| T-rex | 0,8 (mitt val) | 7,50, 1,89, 3,55 m | 3,70 m | 3,71 m/s | 6,52 m/s | 5,5 m/s | **0,84** |
| Triceratops | 0,8 (mitt val) | 5,20, 1,42, 2,10 m | 2,20 m | 0,72 m/s | 3,68 m/s | 9,0 m/s | **2,44** |

Längden är mätt över alla bildrutor i idle, så svansens svängning räknas med. Därför blir raptorn 4,05 m vid skala 1, mot 3,75 m i dinosauriernas rapport.

**Varför 0,8 för T-rex och triceratops:**
- **Kameran.** Spelkamerans överkant är vågrät på 4,5 m höjd (`docs/pilot-gamla-stan.md`), och inget ovanför syns. T-rex huvud når 4,44 m i idle och 4,62 m i attack vid skala 1 (mätt), alltså vid och över kanten. Vid 0,8 ligger huvudet på 3,55 m och 3,70 m och syns hela tiden. T-rex är då dubbelt så hög som hjälten (1,8 m).
- **Gatan.** Västerlånggatan är 4–5 m enligt uppdraget och 5,3–6 m vid nr 29–35 enligt OSM-fotavtrycken (pilotrapporten). T-rex är 1,89 m bred och lämnar 1,0 till 2,0 m på var sida, så hjälten kan smita förbi. Den ryms inte i gränder under cirka 2,4 m, och det stämmer med regeln att T-rex inte går in i gränder. Triceratopsen är 1,42 m bred, så man kan hoppa åt sidan för en rusning. Med 5,2 m längd kan den vända där gatan är 5,3–6 m bred.
- **Farten.** T-rex får timeScale 0,84, nära klippets eget tempo. Vid skala 1 skulle det bli 0,67 och se ut som slowmotion.
- **Det som inte går ihop:** T-rex är 7,5 m lång och kan inte vända i en 4–5 m bred gata utan att huvud eller svans går genom väggarna. Spelet behöver låta den vända på torg och i korsningar, eller backa.

## Fynd som kräver beslut

1. **Dinosauriernas fötter glider, oavsett timeScale.** I källklippen accelererar den stående foten under markkontakten i stället för att stå still. T-rex run går från 0 till 12 m/s under en och samma kontakt (mätt vid skala 1). Glidning per markkontakt vid bästa fart (mätt):

   | | Walk | Run |
   |---|---|---|
   | Raptor | 22–24 cm | 14–28 cm |
   | T-rex | 6–46 cm | 44–77 cm |
   | Triceratops | 22–72 cm | 17–76 cm |

   Dinosauriernas rapport angav en fart per klipp, till exempel T-rex run 7,92 m/s, som ett medel av förflyttningen. Det döljer att foten inte står still. Lösningen är att tidsförvränga deras walk och run så att den stående foten rör sig med jämn fart, eller att låsa fötterna med IK. Det ligger i `blender/dinos.py`, som inte är min fil.
2. **Raptorn vid 0,64 behöver timeScale 2,06** för 6,5 m/s. Då blir det 7,6 steg/s, och huvudet når 0,96 m, i midjehöjd på hjälten (räknat ur huvudhöjden 1,50 m i `docs/agent-dinos.md`). Vid skala 0,8 krävs timeScale 1,65, och vid 1,0 krävs 1,32 (räknat). Triceratopsen behöver 2,44 vid 0,8 och 1,96 vid 1,0 för 9 m/s. Antingen godtar Kim snabba ben, eller så ändras skalan eller farten.
3. **Joggen är ett skuttande lopp.** Varje fot har markkontakt bara 12–16 % av cykeln, steget är 2,9 m och bäckenet gungar 26 cm (mätt). I kontaktarket syns långa svävfaser med benen i spagat. Det läses som ett vuxet, studsande lopp, inte som ett joggande barn. Vid timeScale 0,8 blir svävfasen ännu längre. Ett annat joggklipp, till exempel ur UAL2 (finns lokalt), har jag inte provat.
4. **Pistolen syns knappt bakifrån.** I spelkameran (`anims_<hjälte>_jog_aim_full.png`) skymmer huvud och rygg pistolen när den hålls fram med båda händerna. Bara pipans spets syns ovanför huvudet. Det som visar att hjälten skjuter blir mynningsflamman, ljudet och målringen.
5. Hjältarna ser fortfarande ut som unga vuxna i rörelse. Det är en öppen fråga sedan tidigare (`docs/agent-heroes.md`).

## Granskning bildruta för bildruta (bilderna avgör)

Kontaktarken har sidovyn överst, där markens rutor rullar med klippets markfart, och spelkameran nederst i 1080p-storlek. Det här såg jag:
- **jog_aim och sprint_aim:** benen springer medan överkroppen håller pistolen framåt med båda händerna i ögonhöjd. Pipan pekar vågrätt framåt i alla åtta bildrutorna. Vid t = 0,12 s i joggen är foten i markkontakt med djupt böjt knä och skugga under sulan. Vid t = 0,35 s svävar båda fötterna. Det läses som en person som springer och siktar, men skuttande (punkt 3).
- **jog:** armarna pendlar, och pistolen sitter i höger hand med pipan framåt och nedåt.
- **death:** hjälten faller bakåt och ligger plant på marken från t = 1,37 s utan att sjunka igenom.
- **roll:** framåtkullerbytta upp till stående, med pistolen kvar i handen.
- Inga klipp har armar eller kläder som går genom kroppen i de bildrutor jag tittat på. Jag har inte granskat varje bildruta i alla 32 ark.

## Inte gjort

- Ingen video. Dinosaurierna renderades inte, de mättes bara.
- Klippen är inte provade i spelet, för spelkoden fanns inte än.
- walk, pickup och dance kontrollerades bara med siffror och kontaktark, inte mot kravet.
