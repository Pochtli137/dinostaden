# Rättning av provsträckan efter domarna (2026-10-29, 01.21–02.15)

Varje fel är återskapat med domarens eget skript eller en kopia av det innan det rättades, och efteråt mätt på samma sätt. Märkning: **mätt** (körning efter rättningen), **räknat** (ur kod eller mätvärden), **gissat**. Domarens skript ligger kvar orörda. Mina kopior och utdata ligger i scratchpad-katalogen `fix/` (jc: kodtester, ja: ljudtester, jg: spelbotar).

## Översikt

| Fel | Läge | Domare och mätning |
|---|---|---|
| bild-M1 kamerans indragning | rättat | judge_run.mjs run puts: största tapp på en bildruta 1,02 m (förut 2,89), kameran aldrig under 4,5 m (förut 1,95 m) |
| bild-M2 kameran i och bakom hus | rättat | samma körning: kameran utanför gångbar yta i 1 bildruta (förut 60) |
| bild-M3 raptorn biter aldrig | rättat | probe_raptor.mjs: biter en joggande hjälte efter 5,5 s (hälsa 100 → 88) |
| bild-M4 raptorn dold bakom hjälten | rättat | probe_raptor: stannar 1,70 m från hjälten, huvudet 0,84 m (förut 1,16 / 0,30) |
| bild-M5 fotovariantens släta väggar | ej rättat | se nedan |
| bild-M6 puts för ljus, utbränd himmel | rättat | compare.py: puts 0,469 (förut 0,499), vita pixlar 0,00 % (förut 0,51 %) |
| bild-M7 igensatta skyltfönster | delvis | rutorna lyser varmt nerifrån och upp, men utan Cycles fläckmönster |
| bild-M8 T. rex står kvar | rättat | dino_run.mjs: T. rex går fram till 2,8 m och biter (förut 9,7 m i 19 s) |
| spel-SP-1 raptorer fastnar i hörn | rättat | d1.js: raptorn springer iväg direkt (förut stilla i 4 s); naivfast frö 2–6: 0 fastnade (förut 1–5) |
| spel-SP-2 stjärnan hittas utan att leta | rättat | naiv bot vinner 3 av 5 frön inom 300 s, efter 128–291 s (förut 5 av 5 efter 79–149 s) |
| spel-SP-3 röstbudgeten | rättat | stress 1: 3 budgettak (förut 68), bara fotsteg stulna |
| spel-SP-4 hero_hurt tappas | rättat | stress 1: 25 av 25 träffar hörs, raptor_attack 17 av 17 |
| spel-SP-5 dinosauriernas fotglidning | delvis | klippen följer verklig fart, inte mätt med domarens slideDino |
| spel-SP-6 och kod-D8 texturläcka | rättat | death 1: 78 texturer hela körningen (förut 78 → 93) |
| spel-SP-7 spårljus genom husknutar | rättat i bild | spåret ritas från axeln när mynningen är skymd; domarens mått räknar mynningen och ger 2 (förut 3) |
| spel-SP-8 lås bakåt | rättat | flee 1: 0 lås bakåt och 0 lockon-ljud (förut 10 och 28); stress 1: 1 (förut 3) |
| ljud-LJ-1 eko maskerat av efterklang | delvis | fladdret ligger 30 dB (gata) och 8,6 dB (gränd) över efterklangen i 50–150 ms (förut 13,5–16 dB under); cepstrumtoppen i hela 0–600 ms syns ännu inte |
| ljud-LJ-2 hörn och skymning | delvis | nivån rättad: våt puls 14,9 dB över skymt direktljud (förut 37,1); riktningen är fortfarande diffus |
| ljud-LJ-3 och kod-D2 trappsteg i lagren | rättat | Chrome-rendering: största ändring per sampel 0,0004 (förut 0,83) |
| ljud-LJ-4 och kod-D3 ljud i luften | rättat | kyrkklockan skymd i 0 av 243 punkter (förut 233), måsar på ny höjd 0 % (förut 78 %) |
| ljud-LJ-5 toppar | rättat | 30 s jakt: true peak −1,7 dBFS, 0 sampel över −1 dBFS (förut −0,1 och 348) |
| ljud-LJ-6 T-rex-vrålet | rättat | vrålet 12,0 LU över musiken (förut 4,9) |
| ljud-LJ-7 dubbel dämpning i loopar | rättat | kod: sändningen tas före avståndet |
| ljud-LJ-8 och kod-D5 krediter | rättat | `web/krediter.html`, 29 poster, länkad från titel, död och vinst |
| kod-D1 två musikkandidater | rättat | race.mjs: current = hybrid, ingen sequencer igång |
| kod-D4 snabba F | rättat | kod: generationsnummer, kartorna sätts samlat |
| kod-D6 musiken börjar om | rättat | kod: samma kandidat lyfts ur duckningen |
| kod-D7 ljudnoder kopplas aldrig från | rättat | kod: noderna kopplas från 1,6 s efter slut |
| kod-D9 upplåsning utan gest | rättat | kod: upplåst först när kontexten kör |
| bild-m1 söm i marken, bild-m2 strimmor | ej rättat | se nedan |
| bild-m3 takfoten | rättat | kameran hålls 0,5 m från fasaderna; f846–850 utan takfot i bild |
| bild-m4 stjärnan och runstenen | delvis | stjärnan är guldmetall, ledtråden ändrad; ingen runsten i nivån |
| bild-m5 hjältens vridning och glid | rättat | vridning högst 540°/s stillastående, snabbare inbromsning; inte mätt om |
| bild-m6 suddigt foto nära | delvis | kameran står inte längre i axelhöjd; omtagningen av align.py återstår |

## Kamera (bild-M1, M2, m3), `web/src/main.js` updateCamera

- **Gräns för bommen:** husväggar, `boundary`-linjerna och navrutnätet. En cell utan bitar, alltså närmare en vägg än 0,35 m eller utanför den gångbara ytan, räknas som vägg.
- **Svepet:** kameran släpar efter siktet (tidskonstant cirka 70 ms) och tittar framåt längs svängen, så indragningen börjar före hörnet. Bommen dras in med dämpning 12 och får som mest gå 0,3 m in i 0,35-metersremsan framför en vägg.
- **Höjden:** 4,5 m även när bommen är kort. Vid en återvändsgränd blir bommen kortare än 1,6 m i stället för att gå ut ur gatan, och då tittar kameran rakt ner.
- **Pilotposen:** oförändrad, (−83,566; 4,5; −3,278). Mätt med smoke-testet.
- **Mätt i judge_run.mjs run puts:**
  - Värsta tappen på en bildruta: 1,02 / 0,95 / 0,93 m, mot 2,89 / 2,47 / 1,84 m förut.
  - Kameran utanför den gångbara ytan i 1 bildruta, mot 60 förut.
  - Lägsta höjd 4,5 m, mot 1,95 m förut.
  - Bildrutor med kameran närmare hjälten än 4 m (3D, till siktpunkten): 72, mot 69 förut. De finns kvar, men ses nu uppifrån. Domare: bild, se kontaktarket nedan.

## Dinosaurier (bild-M3, M4, M8, spel-SP-1, SP-5)

- **`nav.js` steer:** nedstigningen följer samma förbud mot att skära hörn som `field()`. Syns ingen cell i nedstigningen tar den första steget, så den egna cellen kommer aldrig tillbaka som mål.
- **`dinos.js`, rörelse och anfall:**
  - Ett mål på den egna cellen betyder gå vidare.
  - `_unstick` räknar med avsedd jaktfart.
  - Kroppen stannar vid front + 0,85 m.
  - Räckvidden är 1,35 m (T. rex 1,6).
  - Under anfallet fortsätter djuret framåt i jaktfart fram till bettet, ett utfall.
- **`dinos.js`, animation:** klippen styrs av den verkliga förflyttningen. Under halva löpfarten byts löpklippet mot gång (SP-5). Domarens slideDino-mått är inte omkört.
- **M8:** T. rex-felet försvann med SP-1-rättelsen. **Mätt** i dino_run.mjs: T. rex på 2,8 m i läget chase från 5 s, och hjälten tappar hälsa av bett.
- **Följd (mätt):** de naiva botarna dör nu oftare, 0–18 gånger per körning mot 0–4 förut, eftersom raptorerna biter enligt reglerna. Svårighetsgraden behöver Kims öga.

## Stjärnan (spel-SP-2)

- **Borttaget:** Jakob Sauers hus (12 m gångväg från start, i sikt) och Brunos Bildverkstad (40 m, i sikt).
- **Tillagt:** tre verkliga platser ur OSM, alla med nod i `vasterlanggatan.json` och `tools/slice/build_level.py` STARS. Gångvägen från start är räknad i navrutnätet:

| Plats | OSM-nod | Gångväg | Sikt från start |
|---|---|---|---|
| Kryp In, Prästgatan | 1778676726 | 68 m | nej |
| Sol Art, Västerlånggatan | 12554462218 | 62 m | nej |
| Pane Fresco, Västerlånggatan | 4835400751 | 82 m | ja, 76 m |

- **Läget i JSON:** närmaste hjältecell till noden. En ombyggnad av kartan placerar dem i stället enligt listan.
- **Klingandet:** startar inom 12 m (förut 14).
- **Mätt med naivfast frö 2–6:** se tabellen.

## Ljudmotorn (`web/src/audio/engine.js`, `geometry.js`, `reverb.js`)

- **SP-3, röstbudgeten:**
  - Prioritet per ljudnamn: fotsteg, andning och hylsor 0,5; död, anfall, rusning, vrål och skrik 4,5; i övrigt kategorin. Ett ljud kan sätta `priority` i manifestet.
  - Motorn stjäl lägsta prioritet först, sedan den tystaste rösten vid lyssnaren och sist den äldsta.
  - Högst 3 samtidiga röster per fotstegsljud.
  - Domarens instrumentering anropade `_admit` med två argument och räknade stölder med den gamla regeln. Kopian i `fix/jg/judge_inpage.js` skickar alla argument vidare och läser motorns egen stöldlogg.
- **SP-4:** `opts.force` spelar ett ljud inom `min_interval_ms`, med 60 % nivå. Används för hero_hurt och dinosauriernas anfall.
- **LJ-4/D3, skymning i höjdled:** en källa över takfoten (14 m + 1) skuggas inte. En skymd källa under takfoten tar den kortaste av hörnvägen och vägen över taken (`Walls.roofPath`, övre konvexa höljet över fasadkanterna).
  - Spelet lägger måsar och vind på 16–24 m, och duvor och skylt på en fasad i sikt (`facadePoint`).
  - **Mätt med occl2.mjs** genom motorns riktiga `_directPath`: kyrkklockan skymd i 0 av 243 punkter, måsar på den nya höjden i 0 %. Måsar på den gamla höjden 10–14 m är skymda i 78 %, med −19,9 dB. Det är rätt så länge de står bakom ett tak.
- **LJ-1, efterklangen:**
  - Den sena efterklangen ligger 14 dB under diffusteorins nivå (`LATE_TRIM` 0,2).
  - Den börjar efter en fri väglängd plus tre fladderperioder, och byggs upp över minst 200 ms.
  - **Mätt** (pilotposen, energi relativt direktljudet i 50–150 ms): fladder −19,8 dB, efterklang −45,7 dB. Förut var det fladder −19,7 och efterklang −3,7.
  - **Mätt** (Kåkbrinken, samma fönster): fladder −20,1, efterklang −26,5.
  - **Inte nått:** cepstrumtoppen vid 2w/c i hela fönstret 4–600 ms är 1,2 i pilotposen och 1,5 i Kåkbrinken. Kontrollen med bara efterklang ger 1,0 och 1,9. Där dominerar de första reflexerna 4–50 ms och efterklangen efter 150 ms, så periodiciteten syns inte i helheten.
  - **Nytt kriterium** i `web/tests/acoustics.html` (`masking`): där motorn renderar fladder ska fladdret ligga minst 3 dB över efterklangen i 50–150 ms. Mätt: Västerlånggatan +30,1 dB, Kåkbrinken +8,6, öppen +27,3, alla godkända. Korsningen har inget fladder och prövas inte.
  - **T60 och nivå per zon (mätt, T20):** gränd 1,94 s, gata 2,30–2,41 s. Förut 1,61 mot 1,69 s.
- **LJ-2, hörn:** sändningen till efterklangen dämpas med skymningen upphöjd till 0,75. **Mätt** i hörnfallet (samma hörn som domaren, Kåkbrinken 11): den våta pulsen ligger 14,9 dB över det skymda direktljudet, förut 37,1. Mot samma puls oskymd i fritt fält ligger den −4,3 dB, förut +18,0. IACC är 0,22, så ljudet är fortfarande riktningslöst. Någon riktad portal är inte byggd.
- **LJ-5, toppar:**
  - En förstärkning efter kompressorn tar bort dess egen makeup (1/1,136).
  - En mjuk klippare (WaveShaper, 4x översampling) är linjär under −3,1 dBFS och når aldrig −1,1 dBFS.
  - **Mätt** i 30 s jakt: true peak −1,7 dBFS för dovregubben och −1,7 för hybrid, 0 sampel över −1 dBFS.
  - Utgången är tystare än förut: −16,6 LUFS integrerat mot −14,6.
- **LJ-6, T-rex:**
  - `ref_m` i manifestet anger avståndet med full nivå per ljud. Värden: trex_roar 10 m och +6 dB, trex_attack och trex_growl 6 m och +4 dB, raptor_shriek 3 m och +3 dB, trike_bellow 4 m och +3 dB.
  - Musikbussen sänkt 2 dB (0,8 → 0,63).
  - Musiken duckas 4 dB under vrål, rusning och skrik.
  - **Mätt, marginal över musiken (dovregubben):** trex_roar +12,0 LU (förut +4,9), trex_attack +10,4 (förut +7,6), pistol_shot +15,9 (förut +15,0).
- **LJ-7:** loopens sändning tas från rösten före avståndsförstärkningen, med samma nivå som engångsljuden (`_revLevel`).
- **D7:** varje engångsröst sparar sina noder och kopplar från dem 1,6 s efter slut.
- **D9:** `unlock()` spelar den tysta bufferten vid varje anrop tills kontexten kör. Motorn räknas som upplåst först när `ctx.state` är `running`, och `resume()` har en catch.

## Musiken (`web/src/audio/music.js`, `sequencer.js`)

- **D1:** varje `setMusic` får ett löpnummer. Ett inaktuellt anrop kopplar ner det det byggt, och bytet tar bort det som är aktuellt i bytesögonblicket. Sequencerns avkodade samplingar cachas per kontext. **Mätt** med race.mjs: wantId hybrid, current hybrid, ingen sequencer-timer. Förut stod current kvar på dovregubben.
- **D2/LJ-3:**
  - Lagren glider med `setTargetAtTime` från nästa taktslag, utan `cancelScheduledValues`.
  - Bussen startar på 0, eftersom en gain-nod börjar på 1.
  - **Mätt** i Chrome (run_judge stems): största ändring per sampel 0,0004, inga hopp över 0,05. Förut 0,83 och 8–12 hopp.
  - **Mätt** med ramps.mjs, med en spec-modell av setTargetAtTime som jag lagt till i kopian: största steg 0,005 per ms.
- **D6:** dödsstingern tystar bussen men låter kandidaten gå. Försök igen och Spela igen lyfter samma kandidat i stället för att bygga en ny.

## Nivå och ljus (`web/src/level.js`, `main.js`)

- **D4:**
  - `setFacade` är asynkron med ett generationsnummer. Ljuskartorna laddas färdigt och sätts samlat, och noderna byts samtidigt.
  - Solen, exponeringen och dimman byts när det är klart.
  - Alla EXR-filer avkodas i bakgrunden efter start.
  - Inte omkört med facade.mjs, som bygger på det gamla synkrona API:t. Smoke-testets F/E/M-kontroll är godkänd.
- **M6:**
  - Himlen och dimman ritas efter tonmappningen. HDR-horisonten (2,95; 3,68; 4,21) blev därför vit.
  - De har nu Cycles-bildens himmel i sRGB (223, 215, 203), **mätt** som den ljusaste halva procenten av de översta 300 raderna.
  - Puts får exponeringen × 0,82.
  - **Mätt** med compare.py: puts 0,469 (Cycles 0,250, facit 0,447), foto 0,518 (Cycles 0,402). Inga vita pixlar.
- **M7:**
  - Glaset fick ett eget material utan ljuskarta. Den första versionen var svart, eftersom GLB:n saknar normaler och materialet måste vara flatskuggat.
  - Rutorna i bottenvåningen (y under 3,3 m) lyser varmt och starkare uppåt. Värdena är **gissade** och jämförda med Cycles i bild.
  - Butiksrutorna ser upplysta ut, men utan Cycles fläckmönster. Även vanliga fönster i bottenvåningen lyser, eftersom glaset är ett enda nät per kvarter.
  - Att glaset ligger förskjutet mot ramen är inte rättat. Det sitter i GLB:n.
- **m4:**
  - Stjärnan är polerad guldmetall med envMap.
  - Runstenen finns inte i nivån. Ledtråden lyder nu "I husknuten där runstenen U 53 sitter i muren, hörnet Prästgatan och Kåkbrinken", i JSON och i build_level.py.

## Spel i övrigt (`main.js`, `hero.js`)

- **SP-6/D8:** `resetRound` återanvänder rundans Dino-objekt. Andra frigörs med `Dino.dispose()`, som tar skelettet och de klonade materialen.
- **SP-7:**
  - Mynningen dras tillbaka ur en vägg.
  - Är linjen från mynningen till målet skymd ritas spåret från axeln, så inget spår korsar en fasad i bild.
  - Domarens mått `shotThroughWall` räknar från den verkliga mynningen och ger 2 i stress 1 och 0 i toggles 1. Förut var det 3 och 2.
- **SP-8:**
  - Närundantaget gäller bara inom ±90°, och vid bitavstånd (front + 1,25 m) eftersom djuren nu stannar längre bort.
  - Ett första försök med sikt från mynningen gjorde att smoke-testets raptor inte gick att träffa i en husknut. Det är ändrat enligt SP-7 ovan. Smoke: 12 av 12 godkända.
- **m5:** vridningen är högst 540°/s stillastående och 1080°/s i rörelse. Inbromsningen har dämpning 22 mot 12 förut. Gångklippet följer farten ner till 0,25.

## Krediter (LJ-8, D5)

- **`web/krediter.html`:** byggs ur de tre manifesten. Per verk visas titel med länk, upphovsperson, licens med länk och vilka spelljud som är gjorda av verket. MacLeods attributionsrad visas ordagrant.
  - **Mätt:** 29 poster, ingen vågrät rullning i 390 px bredd.
  - Sidan är länkad från titelns krediteringsrad och från döds- och vinstskärmen, och finns med i `vite build`.
- **sfx-manifestet:**
  - 9 ljud som bygger på CC BY-SA har fått `derivative_license: CC BY-SA 4.0` och `derivative_note`.
  - Alligatorn har upphovsperson U.S. Fish and Wildlife Service och licens Public domain (PD-USGov-FWS). Källa: Commons-wikitexten i domarens katalog.
- **Musikmanifestet:** egna krediter med tom url pekar på sitt skript i `tools/audio/music/`.

## Inte rättat

- **bild-M5 (fotovariantens släta väggar):**
  - Felet sitter i hur `pilot_gamla_stan.py` bygger husen med `--phototex` och kräver en ombyggnad av nivån med nya bakningar. Det tar 126 s plus ljuskartor (**räknat** ur manifestet).
  - Jag hann inte ta reda på varför väggar utan foto tappar fönster och lyktor.
  - Ett spår, **gissat**: `build_facade` drar slumptal i en annan ordning när fotodelar hoppas över, och fotohusen klassas som `var` i sin helhet.
- **bild-m1 och m2 (söm i marken, strimmor på blecken):** kräver Cycles-bakning i nivådelen. Inte påbörjat.
- **bild-m6:** omtagningen av `align.py` återstår. Närbilderna är färre i axelhöjd, eftersom kameran ligger kvar på 4,5 m.
- **LJ-1 och LJ-2, de delar som återstår:**
  - Periodiciteten i hela fönstret 0–600 ms. Att nå den kräver att de första reflexerna och efterklangen efter 300 ms dämpas mer.
  - Den riktade efterklangen runt hörn.

## Artefakter

- `blender/cache/slice_compare.png`: pilotposen efter rättningen.
- `blender/cache/slice_run_puts.jpg|mp4|_log.json` och `slice_run_foto.*`: omkörda med domarens judge_run.mjs, frö 7.
- `web/public/assets/audio/demo/rattad_*.wav`: samma lägen som domarens domare_*.wav (skott i pilotposen och Kåkbrinken, T-rex runt hörnet, 30 s jakt).
- `web/public/assets/audio/demo/acoustics_result.json` och `eko_*.wav`: acoustics.html med det nya kriteriet.
- `web/krediter.html`.
