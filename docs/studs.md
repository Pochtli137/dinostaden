# Studsen: varför figurerna hoppar fram och hur det rättas (2026-10-29)

Kim 2026-10-29 kväll: "karaktärerna studsar fram istället för att springa normalt. fixa det. är kameran verkligen annorlunda?"

## Svaret i korthet

Studsen kommer från springklippet, inte från kameran, bildfrekvensen eller farten. Quaternius UAL1:s `Jog_Fwd_Loop` är ett skutt. Höften åker 25 cm upp och ner, och varje steg är 2,85 m långt. Spelet spelade klippet i 82 % fart för att fötterna skulle stå still vid 5 m/s. Det gav 105 steg i minuten med 25 cm guppning, alltså ett långsamt hoppande i stället för löpning. Folket använder samma klipp när de flyr. Där var det ännu långsammare: 72 till 100 steg i minuten, och de "hoppade på stället" de första stegen när de startade.

Rättningen bygger om spring- och sprintklippen med kortare steg och mindre guppning, så att spelet spelar dem snabbare. Folket går också sina första steg i stället för att jogga i slowmotion. Hjälten guppar nu 10 cm i 164 steg i minuten (förut 25 cm i 105). Farten, styrningen och kameran är oförändrade.

Kameran är annorlunda än originalet, men måttligt: närmare, lägre och med henne längre ner i bilden. Se sista avsnittet.

## Hur det mättes

Allt mättes i en worktree av live-versionen 8191e75 (provsträckan, port 5201). Per ruta användes `window.__game.step(1, dt)`, och höft, huvud, fötter och kamera lästes ur scenen (`?debug=1`). Hjälten sprang rakt ner för Västerlånggatan från startpunkten. Folket gick först lugnt i 6 s och flydde sedan från skott, eftersom skott skrämmer folket i 8191e75. Bildrutorna togs i följd både från sidan och ur spelkameran. Från sidan var allt utom figuren dolt mot ett rutnät, och en röd linje låg på fast höjd. Klippen mättes också direkt, i hjältens egen klippfil och i UAL1-källan.

| Kandidat (ur uppdraget) | Mätt | Slutsats |
|---|---|---|
| Höftens höjd guppar mer än klippet (rotrörelse dubbelt) | I spelet guppar höften 25,0 cm och huvudet 23,8 cm. Hjältens klipp har 25,0 cm och UAL1-källans `DEF-hips` har 24,5 cm. Skillnaden är benlängdsfaktorn k = 1,056. | Inget läggs på. Guppet finns i källan. |
| Farten pendlar ruta för ruta | Hjälten håller exakt 5,00 m/s i 180 rutor. Folkets fart stiger jämnt från 0 till 4,6 m/s, utan pendling ruta för ruta. | Ingen orsak. |
| Klippets tidsskala mot markfarten (glid eller trampande) | Glidningen är 1,8 till 1,9 cm per kontakt, alltså fötterna står still. Men timeScale är 0,82 för jogg och 0,81 för sprint, och för folket 0,63 till 0,85. | **Orsaken.** Stegen är rätt långa för klippet men alldeles för långa och för få för farten. |
| Blandningen mellan klipp flippar (legDir, backning) | `dom` är `jog` i alla 180 rutor, och legDir är konstant. | Ingen orsak. |
| Kameran guppar med hjälten | Kamerans höjd varierar 0,000 m när hon springer rakt. Den följer bara x och z. | Inte kameran. |
| Bildfrekvens 30, 60 och 120 Hz och varierande dt | Höftens guppning är 24,7, 25,0 och 25,0 cm. Med varierande dt (0,85 till 1,15 rutor, hack på 2 och 3 rutor) blir den 24,9 cm. | Inte bildfrekvensen. |
| Lerp mot målet överskjuter | `damp` är exponentiell och kan inte överskjuta. Farten håller 5,00. | Ingen orsak. |
| Folket: farthinder, kapslar, styrning | Under starten valdes joggklippet redan vid 0,3 m/s, med timeScale 0,15 till 0,6 (flykt väljer klipp efter tillstånd, inte efter fart). | **Orsak nummer två, bara folket.** |

### Siffrorna före rättningen (8191e75)

| | Höftens gupp | Steg/min | Steglängd | Båda fötterna i luften |
|---|---|---|---|---|
| Hjälten, jogg 5 m/s (timeScale 0,82) | 25,0 cm | 105 | 3,0 m | 70 % av rutorna |
| Hjälten, sprint 7,5 m/s (0,81) | 14,5 cm | 139 | 3,2 m | 66 % |
| Folk på flykt, 3,6 till 4,6 m/s (0,63 till 0,85) | 25 cm | 72 till 101 | | |
| Folk som går | 5 cm | normalt | | 0 % |

Som jämförelse har verklig löpning i 5 m/s ungefär 6 till 10 cm vertikal svängning och 160 till 180 steg i minuten. Det är allmän kunskap om löpteknik (Garmins löpdynamik och biomekaniklitteratur), inte en källa jag har hämtat här. Klippets markfart vid timeScale 1 är 6,1 m/s för jogg och 9,3 m/s för sprint (`speeds.json`). Spelet kör henne i 5 och 7,5 m/s.

## Rättningen (`docs/studs-fix.patch`, mot 8191e75)

1. **`tools/anims/build_clips.py`, ny `reshape_run()`**, körs för `Jog_Fwd_Loop` och `Sprint_Loop` efter omriktningen och före den befintliga IK-lyftningen. Varje klipp samplas om till 120 nycklar per sekund.
   - **Kortare steg:** fötternas väg i förhållande till höften förkortas längs löpriktningen. Joggen förkortas till 0,6 och sprinten till 0,765. Fötternas höjd behålls exakt, och så gör fotens vridning i världen. Benen böjs dit med tvåbens-IK.
   - **Mindre gupp:** höftens höjd skalas med 0,36 för joggen och 0,55 för sprinten. Mittpunkten ligger halvvägs mellan medelhöjden och toppen, så att hon inte springer hukad. Höften hålls så låg att varje ben når sin fot, med högst 98,5 % av benlängden.
   - **Knäts riktning:** knät följer sin egen böj, men där benet är nästan rakt följer det löpriktningen. Den första versionen lät knät vända mellan två nycklar där benet var rakt, och då gick sulan 2,7 till 6,9 cm ner i marken mellan nycklarna. Det är rättat och mätt, se nedan.
2. **`tools/anims/build_people_clips.py`:** samma `reshape_run()` för folkets klipp.
3. **`web/src/hero.js`:** taket på timeScale höjs från 1,2 till 1,6 för jogg och från 1,1 till 1,4 för sprint. De nya klippen spelas i 1,27 och 1,04, och med det gamla taket hade joggen fastnat på 1,2 med glidande fötter.
4. **`web/src/people.js`:** en flykt börjar gående och springer när farten är förbi vad gångklippet kan visa vid personens storlek, `top = min(2,6, 1,9 × gångens markfart × skala)`. Det blir cirka 1,4 m/s för ett barn och 2,0 till 2,6 m/s för en vuxen. När personen väl springer bestämmer flykten, och den går bara igen under `min(1,2, top/2)`. Över 6,5 m/s sprintar de som förut, och äldre går som förut. (Rättat efter domaren 2026-10-29 kväll, se nedan. Första versionen hade fasta trösklar, 2,6 och 2,0 m/s.)

`measure.py` skriver de nya markfarterna i `speeds.json`, och `build_people_clips.py` skriver dem i `people/clips.json`. Spelet räknar timeScale ur dem som förut, så ingen fart i spelet ändras.

### Siffrorna efter rättningen (samma mätning)

| | Höftens gupp | Steg/min | Steglängd | Fotglid per kontakt (spelet) |
|---|---|---|---|---|
| Hjälten, jogg 5 m/s (timeScale 1,27) | **9,8 cm** (förut 25,0) | **164** (105) | 1,9 m (3,0) | 2,2 cm (1,9) |
| Hjälten, sprint 7,5 m/s (1,04) | **8,4 cm** (14,5) | **179** (139), se not | 2,5 m (3,2) | median 3,1 till 5,1, högst 6,6 till 11,9 cm (förut median 6,0 till 6,8, högst 16,2 till 30,1) |
| Folk på flykt (0,96 till 1,5) | **10 till 13 cm** (25) | **107 till 183** (72 till 101) | | |
| Folk som går | 5 cm (oförändrat) | oförändrat | | |

Ur `measure.py` (klippen själva): jogg 3,93 m/s markfart (förut 6,12), med glid 0,8 och 1,6 cm per kontakt (förut 0,7 och 1,6). Sprint 7,23 m/s (förut 9,26), med glid 4,7 cm höger (förut 5,0) men 9,5 cm vänster (förut 2,4). Det vänstra värdet kommer av att tån snuddar marken (0 till 3 mm) under cirka 17 ms före isättningen och räknas som kontakt. I spelet gav det högst 6,6 cm i min körning och 8,8 och 11,9 cm i domarens två. Lägsta sulpunkt: jogg −0,03 cm och sprint −0,12 cm, alltså inget under marken.

Samma resultat vid 30 Hz (9,0 cm), 120 Hz (9,6 cm) och varierande dt (9,8 cm).

**Not om kadensen (domaren 2026-10-29):** joggens steg per minut följer ur timeScale och klippets cykel på 0,9333 s: 2 × 0,817 / 0,9333 × 60 = 105 före och 2 × 1,272 / 0,9333 × 60 = 164 efter. Domaren mätte samma tal ur höftens passager genom medelhöjden, vid alla fyra dt-lägen. Min första siffra (100 och 159) räknade fotisättningar med en tröskel som missade steg, alltså cirka 5 % för lågt. Sprintens 139 och 179 är räknade på samma sätt och troligen lika mycket för låga. Slutsatsen om orsaken påverkas inte.

**Not om sprintens fotglid:** min körning gav median 3,2 och högst 6,6 cm. Domaren mätte samma raka sträcka i 7,5 m/s två gånger och fick median 3,1 och 5,1 cm och högst 8,8 och 11,9 cm, mot median 6,8 och högst 16,2 före. Det är bättre än före, men vänsterfoten är sämre i själva klippet (`people/clips.json`: 10,65 cm per kontakt, förut 2,41), av tåsnuddet före isättningen. Det är inte rättat.

### Tester

- I worktreen (8191e75 plus patchen): `npm run smoke` 16 av 16 och `npm run ihop` 27 av 27. "gick 10 s" hör nu 114 steg, eftersom stegljuden följer den nya kadensen.
- I en worktree av `ce2b3d4` (mellanläget med RE4-kameran och gömma sig) plus patchen enligt integrationen nedan: `npm run smoke` 16 av 16. Probet ger samma siffror som ovan, 9,8 cm och 164 steg/min (mitt probe sa 159, se noten om kadensen). RE4-kamerans höjd varierar 1 till 4 mm när hon springer, så kameran för inte heller där guppet vidare. Klippfilen behåller `crouch_idle` och `crouch_walk` (30 klipp).
- `npm run kamera` är inte körd.

### Bildrutor (tittade på, i scratchpad, rensas)

Katalog: `/private/tmp/claude-501/-Users-kimdahlroth/9cc5d559-8052-4027-890a-8c23be2cfb60/scratchpad/drama/studs/sheets/`
- `sidan_fore_efter.png`: hjälten från sidan, var annan ruta. Före syns långa svävande skutt med benen i spagat och sedan en djup hukning där huvudet sjunker 24 cm. Efter är stegen korta och tätare, och huvudet ligger nästan stilla.
- `spelkamera_fore_efter.png`: samma sak ur spelkameran. Före åker hon upp och ner i bilden, efter ligger hon stilla.
- `sprint_fore_efter.png`: sprinten från sidan.
- `folk_fore_efter.png`: samma person (id 13) flyr från skott. Före skuttar personen i slowmotion med spagat och hukning. Efter går personen några steg och springer sedan med korta steg.
- `hojd_fore_efter.png`: huvudets och fotens höjd per ruta, före och efter.

## Det som inte är rättat eller provat

- **Svävtiden:** båda fötterna är fortfarande i luften i cirka 65 till 69 % av rutorna, eftersom fötternas höjder är klippets. Tiden i luften per steg sjönk från cirka 0,43 till 0,26 s, men verklig löpning ligger nära 0,1 till 0,15 s (allmän kunskap, ingen hämtad källa). Ska den ner krävs en omtajmning av klippets faser, alltså längre markkontakt, eller ett annat springklipp. UAL1 och UAL2 har inga andra (sökt: bara `Jog_Fwd_Loop`, `Sprint_Loop` och gång).
- **Armarna** svänger lika långt som förut men 27 % fortare i joggen. Det är inte bedömt.
- **Hållningen:** benen är fortfarande ganska böjda (klippets eget), och höftens medelhöjd i joggen är 0,90 m mot 0,92 i gång.
- **Folkets fart** sjunker ibland under flykten när de väjer. Med de första fasta trösklarna föll fyra av sju flyende tillbaka till gång mitt i flykten (domaren, 300 rutor), inte en gång i 90 som jag skrev. Det är rättat, se Rättaren nedan.
- **Gamla som flyr** går fortfarande `walk_formal` i timeScale 1,6. Det är oförändrat.
- **Ingen människa har sett det.** Domaren är Kim som spelar. Siffrorna ovan och jämförelsen med verklig löpning är det enda yttre måttet. Allt är provat i headless Chrome på M3 Max.

## Rättaren 2026-10-29 kväll (domarnas fynd)

Domaren gav fem fynd om studsen: ett större och fyra mindre.

| Fynd | Gjort | Mätt |
|---|---|---|
| Svävfasen är kvar (större) | **Inte rättat**, se nedan | |
| Folkets gångfönster följer inte storleken: barnet gled i gång vid timeScale-taket 2,2 | Rättat i `people.js` (patchen): `top` ur gångens markfart och skalan | 7 flyende personer i worktree av 8191e75 plus patchen, 300 rutor: gång högst timeScale 1,90 (barnet 1,90), 0 rutor med gång i 2,15 eller mer (förut barnet 2,2 i två perioder) |
| Folket föll tillbaka till gång mitt i flykten | Rättat: flykten bestämmer när de väl springer | 0 av 7 gick igen efter att ha börjat jogga (förut 4 av 7). Byten av klipp per flykt: 1 till 2 (gång, jogg, huk), förut 3 till 5. Joggens lägsta timeScale i en väjning: 0,30 till 0,62 |
| Sprintens fotglid i spelet underskattat | Siffran rättad ovan | |
| Kadensen underräknad med cirka 5 % | Rättat ovan till 105 och 164 | |

Mätningen är domarens `probe.mjs` (personerna) körd mot worktreen på port 5207. Personfilerna ligger i `/private/tmp/claude-501/-Users-kimdahlroth/9cc5d559-8052-4027-890a-8c23be2cfb60/scratchpad/drama/rattare/studs/out/rattad/`. Jag har inte tittat på bildrutor av den nya gångregeln, bara på siffrorna.

**Svävfasen (domarens större fynd) är inte rättad.** Båda fötterna är i luften i 65 till 72 % av rutorna, och klippets markkontakt är 0,125 av cykeln per fot. Verklig löpning i den farten har ungefär 30 till 40 % sväv (allmän kunskap, ingen hämtad källa). Domarens förslag var att först låta Kim spela och fråga uttryckligen om skuttet, och om det inte räcker sträcka markfasen med en tidsförvrängning av benkanalerna per fot och IK mot en fast fot. Jag har gjort det första och inte det andra, av två skäl:
- Med joggens markfart 3,93 m/s och cykeln 0,93 s betyder en markfas på 0,3 av cykeln att höften flyttar sig cirka 1,1 m medan foten står still. Benet når då 0,55 m framför och bakom höften. Med höftens höjd i klippet (0,90 m) är det mer än benets längd tillåter utan att sänka höften eller korta markfasen igen, och då kommer guppet tillbaka. Det är räknat på klippets mått, inte provat.
- Det kräver en ny omgång bildrutor och mätningar av hela studsrättningen, och den rättningen har ingen människa sett än.

Därför: Kim spelar studsrättningen först och säger om det fortfarande ser ut som skutt. Gör det det är nästa steg antingen domarens tidsförvrängning eller ett annat springklipp utanför UAL1 och UAL2.

## Är kameran verkligen annorlunda? (Kims fråga)

Ja, men måttligt, och inte mot Resident Evil 4. Det är samma sorts kamera, snett ovanifrån och bakifrån, flyttad närmare och lägre, med henne längre ner i bilden. Mätt från samma läge och med samma inmatning i båda versionerna (f669607 på port 5202, 8191e75 på 5201, 1280 × 720):

| | Original f669607 | Live 8191e75 |
|---|---|---|
| Avstånd bakom henne | 7,0 m (7,5 i jogg) | 5,5 m (5,9 i jogg) |
| Kamerans höjd | 4,5 m | 3,9 m |
| Lutning nedåt | 25° | 17° stilla, 11° i jogg (siktet leder 0,4 s framåt) |
| Bildvinkel | 50° | 55° |
| Hennes höjd i bild | 148 px | 172 px (+16 %) |
| Fötterna i bilden | 64 % ner (mitt i bild) | 82 % ner stilla, 89 % i jogg |
| Vridning | mus | mus, pilar, styrplatta, lutning och zoom, och efter 1 s glider den in bakom löpriktningen |

Det som syns: i originalet står hon mitt i bilden och man ser mest gatsten. I live står hon nere vid kanten och man ser gatan och fasaderna framåt. Hon är en sjättedel större, och kameran ligger närmare gatans höjd. Det är skillnaden, och den är lätt att missa. Jämförelsen finns i `/private/tmp/claude-501/-Users-kimdahlroth/9cc5d559-8052-4027-890a-8c23be2cfb60/scratchpad/drama/studs/kamera_jamforelse.png` (originalet hade inget folk på gatan). RE4-kameran över axeln (2,6 m bakom nacken) finns i `ce2b3d4` och är inte deployad. Med den kommer hon mycket närmare, och då hade guppet på 25 cm synts ännu mer.

## Integration i den pågående koden (efter `ce2b3d4`)

Patchen gäller 8191e75. I `ce2b3d4` har `hero.js` en ny `walk`-rad (`pivot`) precis ovanför de ändrade raderna, så hero.js-hunken går inte rent. Resten går rent (provat med `git apply --check` och i en worktree):

```
cd ~/Projects/dinostaden
git apply --exclude=web/src/hero.js docs/studs-fix.patch
sed -i '' 's/      jog: dir \* clamp(s \/ this.sp.jog, 0.55, 1.2),/      jog: dir * clamp(s \/ this.sp.jog, 0.55, 1.6),   \/\/ reshaped run clips play at about 1.27 (docs\/studs.md)/; s/      sprint: dir \* clamp(s \/ this.sp.sprint, 0.6, 1.1),/      sprint: dir * clamp(s \/ this.sp.sprint, 0.6, 1.4),/' web/src/hero.js
python3 tools/anims/build_clips.py
python3 tools/anims/measure.py
python3 tools/anims/build_people_clips.py
```

De tre skripten skriver om `hero_girl_clips.glb`, `hero_boy_clips.glb`, `people_female_clips.glb`, `people_male_clips.glb`, `anims/speeds.json` och `people/clips.json`. Det tar cirka 10 s. Med `ce2b3d4:s` `build_clips.py` blir det 30 klipp, med hukklippen kvar. I `speeds.json` ändras bara jogg- och sprintraderna. Kör sedan `npm run smoke` och `npm run ihop`. Kontroll: `build_clips.py` ska skriva `jog reshaped: hips bounce 25.0 -> 9.9 cm`, och `speeds.json` ska ha jogg 3,932 m/s med timeScale 1,272.

Felet gäller inte kameran, och `main.js` behöver ingen ändring.
