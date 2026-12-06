# Rättningen efter domarna på hela ön (2026-10-30, workflow `wf_45dbeba4-b40`)

Tre domare (spelare, kod, prestanda) gav 13 fynd på den ihopkopplade ön: två blockerare, sex major och fem minor. Alla blockerare och major är rättade, liksom alla minor. Inget är committat och inget är deployat.

Märkning: **mätt** (min körning, headless Chrome med Metal på M3 Max), **tittat på** (bildrutor jag har sett), **räknat**, **inte provat**.

**Viktigt om tiderna:** från cirka 11.30 gick datorn på batteri (21 till 19 %) och processorn var strypt. En ren JavaScript-slinga med 10⁹ varv tog 5,8 s, där en M3 Max brukar ta under 1 s (mätt). Spelet gick då i 30 bilder/s med 18 ms CPU per ruta vid starten, mot 60 bilder/s och 4 ms i ihopkopplarens mätning. Bildtider och laddtider från passet säger därför inget om spelet på en dator med ström. Minne, megabyte, antal och bildrutor påverkas inte.

## Fynden och rättningarna

| Fynd | Rättning | Verifierat |
|---|---|---|
| BLOCKER hjälten och kameran i Storkyrkans östfasad på Slottsbacken | Meshen bränns in i navet: `tools/slice/mesh_nav.mjs` (sidan `web/tests/meshcut.html`) skär alla delars yttre mesh på 0,4, 1,0 och 1,7 m, `tools/slice/apply_mesh_nav.py` tar bort gångbitarna där en mesh är närmare än gångarens radie eller där cellen ligger inuti en mesh, och lägger 1,0 m-snitten som väggar | mätt, se nedan |
| BLOCKER 83,75 MB före titeln | ljudet som AAC och loopar efter titeln, figurerna packade, ljuskartor halverade, fotoatlas och skyltar efter titeln | mätt, se Laddningen |
| MAJOR Q med ryggen mot en fasad | bommen svänger ut åt sidan i stället för att lyfta rakt upp, och kameran går över hennes huvud under vändningen | mätt och tittat på |
| MAJOR F två gånger snabbt | bara det senaste fasadbytet skriver | mätt |
| MAJOR långa rutor i `_components` och `field` | öns områden räknas en gång vid laddningen, fälten räknas över flera rutor | mätt med pasta, se nedan |
| MAJOR renderingens CPU: material och uniform-arrayer | ett material per glTF-material och ljuskarta i delen, snittets data i en textur, delarnas matriser statiska | mätt antal, inte tid |
| MAJOR grafikminnet | ljuskartor på 512 px eller mer halverade, dinosauriernas och hudens texturer 1024 px | räknat och mätt i GPU-processen |
| MAJOR renderaren växer med 32 dinosaurier | orsaken är ljudmotorn (mätt), fördröjningsbuffertarna är nu så långa som sin fördröjning | mätt |
| MINOR krediterna över raden på titeln | gemensamt bottenblock | tittat på |
| MINOR målraden syns knappt | 16 till 20 px, fet, full färg och skugga | tittat på |
| MINOR en misslyckad del laddas aldrig igen | nya försök efter 2, 4 och 8 s, `failed` först efter fyra försök och då som konsolfel, `ready()` räknar inte `failed` som klar | mätt |
| MINOR p99 i promenaden var ett max över små segment | p99 över hela promenaden, ringen rymmer 4 000 rutor, ≥ 50 ms räknas | kodläst, körs i ihop |
| MINOR manifesten hämtas två gånger | `sound.js` ger sina manifest till motorn och musiken | mätt i nätverkslistan |

## Slottsbacken: meshen mot navet

Navet och väggarna kommer ur OSM:s fotavtryck, men flera modeller når utanför dem. Det gäller Storkyrkans strävpelare och östgavel (upp till 4 m), Slottets portaler och portarna in till Brantingtorget, som i modellerna är stängda fasader med dörrar.

**Vad verktyget gör:**
- Det skär alla 112 delars yttre mesh på tre höjder, utan rummen och fotovarianten.
- Det behåller snitt som når in i en hjältecell, totalt 4 055 snitt.
- En cell förlorar en gångares bit där ett snitt är närmare än gångarens radie. Den förlorar alla bitar där minst 8 av 16 riktningar först träffar en baksida (domarens prov, i plan).
- 1,0 m-snitten blir väggar (1 199), så siktlinjer, kulor och kameran ser dem.
- Celler inom 0,9 m från en dörr, en stjärnplats eller en spawn lämnas.

**Mätt:**
- 13 842 celler ändrades, varav 953 inuti en mesh. Hjältens yta minskade med 370 m².
- Domarens tre punkter (`protrude2.mjs`) är inte längre gångbara, och på rutans två ändpunkter träffas ingen mesh före navets vägg.
- Kontrollerna efteråt: starten, 20 av 20 stjärnplatser och 100 av 100 rum nås av hjälten (och raptorn för rummen). 30 av 30 dinosauriezoner och 120 av 120 personer står på startens område.
- Ett andra pass hittade 2 celler till. Efter det ger proben 0 hjälteceller i eller intill mesh utanför de skyddade punkterna.

**Följden:** Slottets inre borggård (6 886 m²) och Brantingtorget (938 m²) nås inte längre, eftersom portarna dit är stängda i modellerna. Fem personer och en dinosauriezon låg där och flyttades till närmaste punkt på startens område (20 till 47 m). Ska gårdarna gå att nå måste portalerna öppnas i Blender (`blender/landmarks/landmarks.py` för Slottet, husen kring Brantingtorget i `city_build.py`), och sedan körs verktyget om.

**Tittat på:** planbilder av ändringarna runt Storkyrkan, Slottet och Brantingtorget, och bildrutor inne i portalerna (svart, kameran inne i modellen) och framför Brantingtorgets port (stängd fasad med dörr).

**Kör om efter varje nytt bygge av ön** (`build_city.py` skriver om `city.json` och `nav.png`):
```
cd web && npx vite --config src/tests/vite.test.config.mjs --host 127.0.0.1 --port 5173 --strictPort
node tools/slice/mesh_nav.mjs blender/cache/mesh_nav_city.json /assets/city/
python3 -I tools/slice/apply_mesh_nav.py blender/cache/mesh_nav_city.json web/public/assets/city
# ett andra pass med --add om proben fortfarande visar heroCells > 0
```
**`city_next/` är redan körd** (samma resultat, 13 851 celler och 1 217 väggar, sedan 2 celler i ett andra pass, 0 kvar). Filerna före ligger i `blender/cache/mesh_nav_before/`.

**Domare i testerna:** `ihop.mjs` har kontrollen "ön: meshen går inte in i navet". Den kör proben och kräver 0 hjälteceller i eller intill mesh.

## Laddningen före titeln

| Del | Före | Nu |
|---|---|---|
| Ljudets engångsljud | 21,1 MB WAV | 2,3 MB AAC (`tools/audio/sfx/to_m4a.py`), WAV som reserv |
| Ljudets loopar (ambiens, sorl, stjärnan, hjärtslag) | 11,6 MB före titeln | efter titeln (`sound.loadRest()`) |
| Figurer | 20,8 MB | 11,0 MB (`tools/figures/pack_figures.py`: meshopt utan kvantisering, bilder över 1024 px nedskalade) |
| Ljuskartor (hela ön) | 34,8 MB | 20,0 MB (`tools/slice/shrink_lightmaps.py`) |
| Fotoatlas | före titeln även i puts | bara i fotoläget (R1 i `docs/integration-utseende.md`) |
| Skyltar | väntades in före titeln | efter titeln (R2) |
| Manifesten | hämtades två gånger | en gång |

`deploy.sh` stoppar om något engångsljud saknar en aktuell AAC-kopia, och packar figurerna.

**Kodläst, inte provat:** AAC i `decodeAudioData` i Safari och Firefox. Faller avkodningen tillbaka hämtas WAV-filen.

## Kameran: Q med ryggen mot en fasad

- **Bommen svänger åt sidan.** När bommen rakt bakåt har under 0,8 m söks vinklar upp till 70° åt båda hållen, i steg om 10°. Den minsta vinkeln med 1,2 m bom väljs, först på den sida bommen redan står. Mellan 0,8 och 1,2 m behålls vinkeln, så att den inte fladdrar. Svängen går i 240°/s och används inte när hon siktar. Lyftet över henne finns kvar där ingen sida har plats.
- **Svängen räknas med** i spärren för kamerans vridning (`yawBlock`). Den använde förut den osvängda linjen, och bommen pumpade mellan 0,15 och 0,5 m.
- **Under vändningen och 0,8 s efter** hålls kameran 0,95 m från hennes huvud. Där bommen dras in går kameran över henne, inte genom henne.

**Mätt:**
- Domarens fall vid Brunos Bildverkstad: förut låg ryggen på y −1,18 och huvudet på −1,08 (under bilden). Nu ligger ryggen på −0,38 och huvudet på −0,08, med svängen 70°.
- På (−62,6; 39,2) ligger ryggen på −0,38 och svängen på −40°.
- Toningen under vändningen är 1,0, mot 0,63 förut.
- Ny domare i `kamera.mjs`: 20 gatufasader över ön, ansiktet 0,5 m från fasaden, Q och 1 s. Alla 20 klarar sig: bröstet inom |ndc| 0,84 och toningen aldrig under 1,0.

**Tittat på:** före, mitt i och efter vändningen vid Brunos Bildverkstad, och efter vändningen 0,6 m längre bort. Hon och gatan syns i båda. Med 70° fyller dörrnischen halva bilden till höger.

## Strömningen: områden och fält

- **Områdena** (union-find) räknas en gång för hela öns rutnät vid laddningen, Uint16 per gångarbit, cirka 73 MB för de fyra bitarna (räknat). Efter en flytt av fönstret kopieras etiketterna genom fönstrets förskjutning. Det kostade förut 15 till 27 ms per bit i en ruta (domaren).
- **Inbrotten** skriver de nya cellernas etikett både i fönstret och på ön (`CityNav.setLabel`). Spela igen räknar om triceratopsens bit (`recountIsland`).
- **Avståndsfälten** räknas i steg om 200 000 celler per ruta för dinosaurierna och 150 000 för folket (`fieldJob`, `fieldStep`). Det gamla fältet används tills det nya är klart, med två buffertar per bit (Int16).

**Inte mätt med domarens profil:** promenaden med `perf.mjs MODE=profile` hann jag inte köra med strypt processor.

## Rendering

- **Material:** ett konverterat material per glTF-material och ljuskartsuppsättning i en del, inte ett per mesh. `bakedCount` och `lightmapped` räknar nu unika material.
- **Snittets data** (polygon, fronter, dörrar) ligger i en flyttalstextur på 48 × 1 i stället för uniform-arrayer. Material med samma program laddar då bara upp en textur när de byts.
- **Delarnas rötter** har `matrixWorldAutoUpdate = false` efter laddningen.

**Inte mätt:** tiden. Domarens mål (setProgram under 5 %, under 400 ritanrop på Stortorget) går inte att pröva med strypt processor. Mätt ritanrop vid starten 453 och på Stortorget 306.

## Minnet

- **Grafikminne:** öns ljuskartor 1 518 → 488 MB som RGBA8 med mipmaps för hela ön (räknat ur bildmåtten). Dinosauriernas bas- och normalkartor och hjältarnas hud är 1024 px i stället för 2048. GPU-processen mätt med footprint på Stortorget utan dinosaurier: 1 316 till 1 336 MB.
- **Renderaren med 32 dinosaurier**, halvering enligt domarens förslag (`mem32.mjs` i scratchpad):

| Läge | 0 djur | 32 jagar, 60 s | Bort med GC |
|---|---|---|---|
| Med ljudmotorn, före | 1 440 | 2 362 | 2 370 |
| Utan ljudmotorn | 1 131 | 1 096 | 1 101 |

Ljudmotorn är alltså orsaken. Varje engångsljud fick fördröjningsbuffertar på 1,5 s plus minst 1 s per spegelkälla, upp till 14 stycken, det vill säga cirka 17 s fördröjningslinje per röst. Nu är varje buffert så lång som sin fördröjning plus 20 ms. Efter rättningen: se TODO.md, Overifierat.

## Övrigt

- **F två gånger:** `_applyFacade` skriver bara om fasaden inte bytts under avkodningen. `_loadTile` kör om tills den senaste fasaden gäller, och en ljuskarta som kommer efter att delen släppts kastas. Domarens `p6_fasadrace.mjs`: se TODO.md.
- **Misslyckade delar:** ett nytt försök efter 2, 4 och 8 s. Efter fyra försök blir delen `failed` med `console.error`. `ready()` och `ladda.mjs` räknar inte `failed` som klar, och promenadkontrollen i `ihop.mjs` kräver 0 misslyckade.
- **R3** (mörkt glas) i `docs/integration-utseende.md` är inte inlagt. Det är ett utseendeval med en gissad faktor.

## Testerna efter rättningen

- **Mätt:** `npm run smoke` gav 16 av 16 (13.50, med alla ändringar), och Q-domaren 20 av 20.
- **Mätt, kamerasviten:** den är inte grön. En hel körning avbröts efter 15 körningar: `vägg` föll (0,47 m steg, ny), och `snurr` och `ö Stortorget` föll som förut. Regulatorn håller nu kameran stilla i upp till 12 rutor när det kortaste säkra steget är längre än dubbla taket. Fristående mätt efter det:
  - `ö Stortorget` 0,14 m och 0,203 m frigång (klarar sig).
  - `vägg` 0,27 m (faller). Ett 0,71 m putt ur voxlarna släpper på en ruta.
  - `snurr` 0,30 m och 0,16 m (faller).
  - `dörr runsten` inte körd.
- **Inte körd:** `npm run ihop`, med den nya mesh-kontrollen.
- **Tittat på:** boten springer Slottsbacken från (15; −71) till (−0,6; −119) på 8 bildrutor (`scratchpad/stan/rattare/sheet_sbw.png`). Ingen ruta är svart eller inne i en vägg, och hon syns i alla. I en ruta fyller Storkyrkans vita strävpelare vänstra halvan. Dessutom fem platser före och efter halveringen av ljuskartorna (`sheet_lm.png`), där ingen skillnad syns i 640 px.
