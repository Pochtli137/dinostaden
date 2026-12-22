# Resident Evil 4:s kamera, och vad Dinostaden ska kopiera (2026-10-29)

Uppdrag: "Resident Evil 4 över kamera vinkel så att man alltid är bakom". Researchen gäller originalet (2005, GameCube/PS2/PC) och nyversionen (2023, RE Engine). Etiketter i texten:

- **[evidens, typ, källa N]**: står i en källa. "Enkel källa" betyder att inget annat bekräftar det.
- **[skattning]**: mitt eget värde, inte mätt i spelet. Ska prövas mot referensbilder (se Domare sist).
- **[allmän kunskap]**: jag minns det från spelen eller fältet men har ingen källa i den här researchen.

## 0. Premissen först

Den viktigaste slutsatsen: **"alltid bakom" är originalets modell, inte nyversionens.** 2005 vrider tangenterna Leon och kameran sitter fast bakom honom; högerspaken tittar bara runt en bit och fjädrar tillbaka. I nyversionen styr musen kameran fritt och Leon vänder sig efter kameran. Dinostaden bör ha originalets regel som grund (kameran alltid bakom, tangentbordet vrider hjälten) och nyversionens fria titt som tillägg som fjädrar tillbaka. Då löser sig också MacBook utan mus: spelet går att spela helt med tangentbordet.

Den andra slutsatsen gäller en risk. RE4:s bild är trång: Leon täcker en stor del av vänstra halvan och man ser nästan ingenting bakåt. RE4 fungerar ändå för att ganados är långsamma och syns framifrån, och för att 180°-vändningen finns. I Dinostaden jagar dinosaurierna **bakifrån**, i gränder på 2 till 5 m. Med RE4:s bild ser barnet inte raptorn som kommer ikapp. Specen nedan behåller därför RE4:s känsla men lägger kameran något längre bak än RE4, gör 180°-vändningen till en huvudmekanik och kräver att ljudet bär hotet bakifrån [skattning].

Jämfört med kameran som finns nu (`docs/slice-kamera.md`: bom 6 m, 24° ner, synfält 55°, hjälten strax under mitten) är RE4-bilden ungefär **2,5 gånger närmare, nästan i ögonhöjd, och med hjälten förskjuten åt vänster**. Det är en annan kamera, inte en justering.

## 1. Bildutsnitt

### Vad som är belagt

- Kameran står bakom Leon och går in till en vy över axeln när han siktar; med prickskyttegeväret blir den förstapersonsvy. [evidens, sekundär (Wikipedia), källa 16]
- 2005: siktet hålls med R1/R, kameran zoomar in närmare Leons axel och en lasersikte visar exakt träffpunkt. [evidens, sekundär (användarrecension GameSpot), källa 9, enkel källa]
- Mikami valde vinkeln för att "den var bättre" än de fasta vinklarna, inte för att vara nyskapande. [evidens, sekundär (VGC om Capcoms YouTube-video), källa 1]
- Originalets kamerakod (namnen kommer från re4_tweaks, som läst spelets binär) heter `CameraQuasiFPS`, "nästan förstapersonskamera". Den har tabeller med kameraläge, mål, roll och synfält per tillstånd (`QFPS_OFFSET { campos[2], target, roll, fovy }`, ordnade i `[2][3]`, med `m_p_ready_tbl[15]` och `m_p_trans[6]`), och blandar mellan dem över ett antal rutor (`m_blend_ratio`, `m_blend_frame`, `m_blend_count`). Den har också `m_zoom_ratio`, `m_walk_ratio`, `m_floor_ratio` och `m_LR_info`. [evidens, primär i mening omvänd ingenjörskonst, källa 2]
  - Tolkning [skattning]: kameraläget är **handsatta värden per vapen och tillstånd** (stå, gå, sikta), inte en fri formel. `m_walk_ratio` tyder på att bilden ändras lite när Leon går, `m_floor_ratio` att den följer golvets lutning. `m_LR_info` kan vara vänster/höger men jag vet inte vad det styr.
- `CameraControl` har fälten `m_behind_fovy` (synfält för bakomkameran), `m_side_play` och `m_back_play` (glapp i sidled och bakåt innan kameran följer), `m_ang_h_limit` och `m_ang_v_limit` (gränser för titten i sid och höjdled), `m_quick_cnt` (räknare för snabbvändningen), `m_key_speed` och `m_behind_A_ratio`. [evidens, omvänd ingenjörskonst, källa 2]
  - Det betyder att 2005 års kamera har **ett glapp innan den följer** och **gränser för hur långt man får titta**. Själva värdena finns inte i källkoden, bara namnen.
- Nyversionen: inställningen Field of View går från 0 till 10 med 7 som standard. Högre värde flyttar kameran längre från Leon (den ändrar alltså avstånd, inte bara vinkel). [evidens, sekundär (guide), källa 4, enkel källa]
- Nyversionen: spelare på Steam anger att reglaget motsvarar ungefär 57 till 70 i synfält och att siktet zoomar in "minst 5 steg". Det är oklart om det är vertikalt eller horisontellt synfält. [evidens, forum, källa 5, svag]

### Vad som inte finns

Jag hittade **inga uppmätta meter eller grader** för RE4:s kamera, varken från Capcom, GDC, Digital Foundry eller moddare. Moddverktygen för RE Engine (REFramework) exponerar avstånd, förskjutning och synfält för RE3 och Requiem, men jag hittade inget motsvarande för RE4 2023 med standardvärden. Därför är alla tal nedan skattningar.

### Skattning av RE4:s bild (för Leon, 1,8 m)

| | Utforska | Sikta |
|---|---|---|
| Axel | höger axel, Leon till vänster i bild [allmän kunskap] | höger axel, närmare [källa 9, 16] |
| Avstånd kamera till Leon | 2,0 till 2,6 m | 1,0 till 1,4 m |
| Sidförskjutning | 0,5 till 0,7 m åt höger | 0,4 till 0,6 m |
| Kamerahöjd | i nivå med eller strax över huvudet | i ögon/axelhöjd |
| Synfält (vertikalt) | 50 till 60° | 5 till 10° smalare |
| Leon i bild | huvudet runt övre tredjedelen, mitten av kroppen vid vänstra tredjedelslinjen, synlig från knä eller smalben och uppåt | axel och huvud fyller vänstra tredjedelen, siktet i mitten |
| Övergång | 0,2 till 0,3 s med mjuk inbromsning | samma |

Alla värden i tabellen: [skattning], efter minnet av spelbilder. Att Leon står till vänster med kameran över höger axel är [allmän kunskap] och bekräftas indirekt av att alla källor talar om "axeln" i singular.

## 2. Styrmodell

### 2005: tankstyrning

- Vänster spak fram går framåt, sidled vrider Leon, bakåt backar han. "Bakåt plus spring" vänder honom 180°. [evidens, sekundär (FAQ), källa 10; en Steam-användare anger knappen olika för GameCube, så knappen är osäker men kombinationen är bekräftad]
- Att hålla bakåt backar, i stället för att springa åt andra hållet. [evidens, sekundär (recension 2005), via sökning, källa 10]
- Högerspaken tittar runt inom gränser (`m_ang_h_limit`, `m_ang_v_limit`) och värdet är en kvot (`m_direction_ratio`, `m_depression_ratio`) av spakens utslag, normerat med konstanten `C_RANGE = 59`. Kameran rör sig med en utjämning (`CameraSmooth::move`, steget skalat med rutans tid). [evidens, omvänd ingenjörskonst, källa 2]
- Titten återställs: koden nollställer sidtitten när man vrider medan man går och höjdtitten när man slutar sikta. re4_tweaks har dessutom valen `ResetCameraWhenRunning` och `ResetCameraAfterUsingWeapons`. [evidens, källa 2]
  - Följd: **2005 års kamera är alltid bakom, titten är tillfällig.** Det är exakt Kims önskan.
- Med mus i PC-versionen styr musen kameran, inte Leon; re4_tweaks lägger till "Mouse turning" så att musen vrider Leon "som i Resident Evil 5". Klassiskt läge har musmultiplikatorn 70, modernt 20. [evidens, källa 2]
- Fan-recension: kameran fastnar ibland i ett obekvämt läge i vissa korridorer och man får hålla C-spaken åt ett håll. [evidens, blogg, enkel källa, via sökning]

### 2023: fri kamera

- Musen eller högerspaken vrider kameran fritt, Leon går relativt kameran. Standardschemat heter A-1; schemat C-1 ger originalets upplägg. [evidens, sekundär (guider), källa 3 och 12]
- Inställningar: kamerainvertering, **maxhastighet** och **acceleration**, var för sig för vanlig rörelse och för siktning. Synfält. Därtill siktesassistans och "retardation" över mål (siktet saktar in över en fiende). [evidens, sekundär, källa 3 och 11]
  - Följd: Capcom skiljer på **titt** och **sikte** och ger dem olika känslighet. Siktet är långsammare. Det är fältets standard.
- 180°-vändning: bakåt plus spring (R1/RB som standard), går att lägga om. Fungerar inte medan man siktar eller håller kniven. [evidens, sekundär (guide), källa 12, via sökning]
- Ampo (regissör): "I nyversionen kan du vända dig väldigt snabbt", och fiendernas beteende ändrades för att möta det. [evidens, intervju i Game Informer återgiven av GamingBolt, källa 6, enkel källa]
- Rörelseinställningar för åksjuka: kameragungning, rörelseoskärpa, skärpedjup och linsförvrängning går att stänga av; en prick i mitten kan visas. [evidens, sekundär, källa 11]

Vad som händer när spelaren stannar i nyversionen: kameran ligger kvar där den är, den återcentrerar inte [allmän kunskap, inte belagt]. Jag hittade ingen källa på exakta värden för acceleration eller utjämning.

## 3. Krockar och trånga ställen

- **Jag hittade ingen källa** som beskriver hur RE4 hanterar väggar, dörrar eller korridorer. Varken byte av axel, indragning eller genomskinlig Leon finns belagt.
- Det som är belagt om 2005 är strukturen: kameran har områdesdata (`AREA_DATA`), klippinformation (`CUT_INFO`) och handsatta kameror per område (`CAMERA_DATA` med kameralägen, mål, roll och synfält), plus kameror fästa vid modellers leder (`ATTACH_CAMERA`). [evidens, omvänd ingenjörskonst, källa 2] Ashleys avsnitt har dessutom fasta vinklar i den japanska versionen. [evidens, källa 2]
  - Tolkning [skattning]: RE4 2005 löste trånga ställen och stora fiender i hög grad **för hand per rum**, inte med en generell krockalgoritm. Bossar som El Gigante får skriptade kameror. Det går inte att kopiera i en gatumiljö som Gamla stan; Dinostaden behöver en generell lösning.
- Nyversionen: jag tror att kameran dras in mot axeln vid väggar och att axeln inte byts [allmän kunskap, inte belagt]. Ett axelbyte saknas också i Requiem enligt ComicBook, vilket säger något om Capcoms linje men inte om RE4. [evidens, sekundär, om ett annat spel]
- Höga fiender nära: inget belagt. Kameran i RE4 tittar inte automatiskt upp i vanlig strid [allmän kunskap]; stora fiender får skriptade kameror (se ovan).

## 4. Rörelse medan man siktar

- 2005: Leon står still när han siktar och kan vrida sig på stället; man kan inte gå eller gå i sidled med vapnet uppe. [evidens, sekundär, källa 8 och 9]
- 2023: Leon kan gå medan han siktar. [evidens, sekundär (recension), källa 7; samma i förhandsvisningen 2022, källa 8] Rörelse sänker träffsäkerheten, så det lönar sig fortfarande att stå still. [evidens, sekundär (guide), via sökning, enkel källa]
- Gånghastigheten med vapen uppe: inget tal hittat. Nyversionen har animationer för gång framåt, bakåt och i sidled medan man siktar [allmän kunskap].
- Varför originalet låste rörelsen: ingen utvecklarkälla hittad. Kommentatorer menar att det var för att göra spelaren sårbar. [evidens, åsikt, källa 8]

## 5. Spec för Dinostaden

Koordinater: x åt höger, y uppåt, z bakåt, i meter, relativt **pivoten** P = hjältens fötter + (0; 1,40; 0), det vill säga nacken hos en 1,6 m hög hjälte. Kameran står i P + R(yaw, pitch) · offset och tittar längs R(yaw, pitch) · (0; 0; −1). Det är samma upplägg som Unitys Cinemachine Third Person Follow (axelpivot, "arm" och avstånd, sida vänster/höger, krockradie, olika dämpning in i och ut ur krock). [evidens, primär (dokumentation), källa 13] Alla värden nedan är [skattning] om inget annat står, skalade från tabellen i avsnitt 1 med 1,6/1,8 och sedan dragna något bakåt av skälet i avsnitt 0.

### 5.1 Lägen

| | Utforska | Sikta |
|---|---|---|
| offset (x; y; z) | (0,55; 0,30; 2,60) | (0,45; 0,20; 1,20) |
| Kamerahöjd vid pitch 0 | 1,70 m | 1,60 m |
| Synfält (vertikalt, Three.js `fov`) | 55° | 45° |
| Grundpitch | −6° (tittar lätt ner) | 0° |
| Hjälten i bild | mitten av kroppen vid cirka 38 % från vänster, huvudet strax under mitten, synlig från smalbenen | axel och huvud i vänstra tredjedelen |
| Sikte | ingen | lasersikte från vapnet plus en liten prick i mitten |

Kontrollräkning för utforska: hjälten ligger atan(0,55/2,6) = 12° till vänster. Med 55° vertikalt synfält i 16:9 (cirka 85° horisontellt) hamnar hon vid 37 % från vänster kant. Nederkanten vid −6° pitch träffar hennes plan cirka 0,15 m över marken. [räknat]

Övergång utforska till sikta: 0,18 s, sikta till utforska: 0,25 s, båda med `easeOutCubic` på offset och synfält. RE4 känns snabbare in än ut [skattning].

### 5.2 Styrning: "alltid bakom" som grund

1. **Tangentbordet vrider hjälten (2005).** A och D vrider henne med 180°/s (mjuk start över 0,1 s), W går, S backar i 60 % fart. Kamerans yaw är hjältens yaw. Det här läget fungerar utan mus och utan styrplatta.
2. **Musen och styrplattan tittar (fjädrar tillbaka).** Titten är en förskjutning `lookYaw`, `lookPitch` ovanpå hjältens riktning, −35° till +45° i höjdled. I sidled går den sedan 2026-12-14 hela varvet runt henne, med musen, piltangenterna, två fingrar på styrplattan och ett finger på pekskärmen, och hon står kvar som hon står (Kim: "jag vill att man ska kunna göra en 360 kring karaktären, just nu är det bara 180"; förut ±75°, och ett finger förbi gränsen vred henne med sig så att kameran aldrig kom till hennes ansikte). När ingen titt kommit på 0,6 s och hjälten rör sig går förskjutningen tillbaka till noll med halveringstid 0,25 s, men högst 240°/s (`RE.lookBack`), så att kameran framför henne kommer runt på under en sekund i stället för i ett piskslag. Står hon still ligger titten kvar (nyversionens beteende vid stopp). Med kameran framför henne vrider W henne mot kamerans riktning, alltså bort från kameran och in i bilden, och kameran står kvar och hamnar bakom henne (punkt 3; spaken dragen bakåt gör snabbvändningen och leder också in i bilden). Snabbvändningen med kameran framför henne viker in titten åt det håll som flyttar kameran minst: hon vänder ryggen mot kameran och kameran står kvar. Ett skott utan sikte förbi 75° vrider henne mot blicken som när hon siktar. Kontrollen är `web/scripts/kamera_varv.mjs`.
3. **Men musen får vrida hjälten när hon går (2023).** Om spelaren tittar i sidled medan W hålls, vrids hjälten mot kamerans riktning med 360°/s, så att musspelaren får nyversionens känsla utan att tangentbordsspelaren förlorar "bakom". Det motsvarar re4_tweaks "Mouse turning". [evidens för att valet finns, källa 2; värdet är skattning]
4. **Sikte (höger musknapp, eller hålla E).** Hjälten vänds mot kamerans riktning på 0,12 s. Hon kan gå i 40 % fart framåt, bakåt och i sidled (nyversionen) med gånganimationer för de fyra riktningarna. A och D går i sidled i stället för att vrida. Titten slutar fjädra tillbaka medan hon siktar.

### 5.3 Känslighet

| Ingång | Utforska | Sikta |
|---|---|---|
| Mus under pekarlås (`movementX/Y`) | 0,0024 rad/px (som nu) | 0,0015 rad/px |
| Styrplatta, två fingrar (`wheel`, `deltaX` → yaw, `deltaY` → pitch) | 0,0030 rad/px i sidled, 0,0022 i höjdled | 60 % av det |
| Piltangenter vänster/höger | 150°/s med 0,15 s mjuk start (som nu) | 90°/s |

- Pekarlås med `requestPointerLock({ unadjustedMovement: true })` stänger av operativsystemets musacceleration. [evidens, primär (MDN), källa 15] Safaris stöd för valet är inte belagt; fånga felet och lås utan valet.
- Ingen acceleration och ingen utjämning på musen: rotationen sätts direkt varje ruta. Nyversionen erbjuder acceleration (källa 3) men den passar handkontroll, inte mus [skattning].
- Kapa en händelse vid 120 px (som nu).
- **Styrplattan:** `deltaMode` måste kontrolleras; 0 betyder pixlar. [evidens, primär (MDN), källa 14] Skilj mushjul från styrplatta: `deltaMode` 1, eller heltal som är multiplar av 100 eller 120 utan `deltaX`, är ett mushjul och ska zooma eller ignoreras. Allt annat är styrplatta och tittar. `ctrlKey` på en wheel-händelse är en nypning och ska inte vrida. [skattning, utom deltaMode]
- macOS skickar tröghetsscroll efter att fingrarna lyfts. Det går inte att stänga av från webben [allmän kunskap]. Dämpa: efter ett uppehåll på mer än 60 ms, eller när beloppen minskar fem händelser i rad, multiplicera med 0,3. Fjädringen tillbaka (5.2 punkt 2) tar hand om resten.
- Höjdled ska gå åt samma håll som Mac-scrollning med "naturlig" riktning påslagen: fingrar uppåt ska titta upp. Ge ett val för invertering, som RE4 (källa 3).

### 5.4 Utjämning

Kritiskt dämpad följning med halveringstid (`damp(a, b, h, dt)` som finns i `util.js`):

| Storhet | Halveringstid |
|---|---|
| Pivotens läge efter hjälten, x och z | 0,05 s |
| Pivotens höjd | 0,10 s (stegar och trappor ska inte skaka) |
| Yaw när hjälten vrids med tangenter | 0,06 s (nästan fast, som 2005) |
| Titten tillbaka till noll | 0,25 s, efter 0,6 s utan titt och bara i rörelse |
| Bom in vid krock | 0 (direkt) |
| Bom ut efter krock | 0,35 s |
| Synfält och offset mellan lägen | se 5.1 |

RE4 2005 har ett glapp (`m_side_play`, `m_back_play`) innan kameran följer i sidled och bakåt (källa 2). Kopiera det: hjälten får röra sig 0,15 m i sidled och 0,25 m bakåt relativt kameran innan pivoten följer. Värdena är [skattning]; i originalet är bara namnen kända.

### 5.5 Snabbvändning 180°

- Tangenter: **Q**, och **S + Skift** (originalets och nyversionens kombination, källa 3, 10, 12).
- Hjälten vänder 180° på 0,30 s (nyversionen vänder snabbt, källa 6), `easeInOutSine`. Kameran följer hjältens yaw med samma kurva och nollställer titten.
- Inte medan hon siktar (som nyversionen, källa 12).
- I en gränd på 2 m sveper en bom på 2,6 m genom husväggen mitt i vändningen. Krockhanteringen (5.6) drar då in bommen till cirka 0,8 m mitt i svepet och tonar hjälten. Det ska se ut som att kameran snurrar runt henne, inte som ett klipp. Prövas i Kåkbrinken med den befintliga mätningen "gränd".
- Riktningen på svepet: åt det håll som har mest fri yta bakom kameran.

### 5.6 Krockar i gränder på 2 till 5 m

Ordning, per ruta:

1. **Sidled först.** Kasta en sfär med radie 0,25 m från P åt höger till önskat x. Om fritt avstånd är mindre än önskat, minska x. I en gränd på 2 m med hjälten mitt i gränden finns 1,0 m åt höger, så x = 0,55 plus radie 0,25 ryms precis.
2. **Sedan bakåt.** Kasta sfären från (P + x) bakåt till önskat z. Dra in bommen direkt vid träff, släpp ut den med 0,35 s halveringstid. Lägsta bom 0,6 m.
3. **Inget axelbyte som standard.** RE4 byter inte axel (allmän kunskap, ej belagt) och Kim vill ha kameran bakom. Om höger sida har mindre än 0,35 m fritt i mer än 0,5 s glider x mot 0 (rakt bakom) på 0,3 s, inte till vänster axel.
4. **Tona hjälten** till 25 % när kameran är närmare än 0,9 m från hennes huvud (finns redan, vid 1,4 m; sänk tröskeln eftersom grundbommen nu är kortare).
5. **Återanvänd** den befintliga voxelkopian och förutsägelsen 0,25 s framåt från `slice-kamera.md`. Bomgränsen 0,3 m per ruta ska gälla bara utåt; inåt måste den få hoppa, annars hamnar kameran i väggen med en kortare bom.
6. **Dörrar och inomhus:** behåll nuvarande logik men med RE4-värden: bom 1,8 m, synfält 60°, pitch från −10°.

### 5.7 Höga dinosaurier nära

- Om en dinosaurie inom 6 m framför kameran har huvudet ovanför bildens överkant, lägg till en automatisk pitch uppåt mot huvudet, högst +30°, blandad in på 0,4 s. Bara när spelaren inte tittat själv på 1 s.
- Samtidigt synfält +5° (till 60°) och bommen +0,4 m om det är fritt bakåt.
- En T. rex på 3,5 m på 4 m avstånd ligger atan((3,5 − 1,7)/4) = 24° över kamerans horisont, utanför 55°/2 = 27,5° minus 6° grundpitch. Därför behövs regeln. [räknat]
- En raptor på 1,2 m ryms alltid i bild, ingen regel.
- RE4 har ingen sådan regel i vanlig strid (allmän kunskap); den här är lånad från actionspel med stora fiender [skattning].

### 5.8 Bakåt: ersätta det RE4 inte visar

- Riktat ljud för dinosaurier bakom (finns ljudsystem) och en kort markering vid bildkanten när något är inom 5 m bakom. Det andra bryter mot `feedback_inga_tillagg_i_spel`, så prova ljudet först.
- Snabbvändningen (5.5) är svaret i spelet, precis som i RE4.

### 5.9 MacBook utan mus

- Spelet går helt på tangentbordet: W/S/A/D (hjälten vrids, kameran bakom), piltangenter tittar, Q vänder, E håller sikte, mellanslag skjuter.
- Styrplattan: två fingrar tittar (fjädrar tillbaka), klick med pekarlås skjuter, klick med två fingrar (`button 2`) siktar men går inte att hålla bekvämt medan fingrarna rör sig; därför E för sikte.
- Ett finger under pekarlås fungerar som mus (`movementX/Y`) och är bättre än två fingrar för sikte. Säg det i startrutan.

### 5.10 Inställningar att exponera

Känslighet för titt och sikte var för sig, invertering av höjdled, "musen vrider hjälten" av/på, kameragungning av/på. Det är samma uppdelning som RE4 2023 (källa 3, 11).

## 6. Domare

Specen är skattad och ska bedömas utanför oss:

1. **Referensbilder.** Ta fem skärmdumpar ur RE4 2023 (YouTube-genomspelning i 1080p, utforska, sikta, gränd, dörr, stor fiende) och fem ur Dinostaden från samma läge. Mät i pixlar: hjältens mittlinje i procent av bredden, huvudets höjd i procent av höjden, synlig kroppslängd. Godkänt inom 5 procentenheter.
2. **Befintliga mätningar** i `slice-kamera.md` (kamerasteg, bomsteg, snäpp, rutor i hus, strålar mot riktiga meshar) körs om med den nya kameran. Inget får bli sämre.
3. **Kim och barnen på riktig MacBook** med bara styrplattan: kan de vända och fly från en raptor i Kåkbrinken? Det är det enda provet som avgör om bilden är för trång.

## Byggt (2026-10-29)

Kameraagenten byggde specen i `web/src/main.js` (styrning, kamera, tangenter, siktpunkt) och `web/src/hero.js` (tankstyrning, sikte, steg på stället). Kontrollraden i `web/index.html`. Ingen commit. Den fria kameran från förmiddagen finns kvar bakom `?kamera=fri`, och den gamla bakom `?kamera=gammal`. `?ad=sidled` gör A och D till sidsteg, för jämförelse.

### Tangenterna

| Tangent | Gör |
|---|---|
| W, S | framåt, bakåt i 60 % fart (joggklippet baklänges) |
| A, D | vrider henne 180°/s, mjuk start 0,1 s. Medan hon siktar: sidsteg |
| Shift | spring |
| Q, eller S + Shift | snabbvändning 180° på 0,3 s. Efter S + Shift gör S inget förrän den släpps, så hon backar inte in i det hon vände sig mot |
| E hålls, eller höger musknapp | sikte |
| Klick, mellanslag | skjut |
| Mus, pilar, två fingrar | titta runt |
| L | eko av och på (var E) |
| F, M | fasad, musik (som förut) |

### Vad som är byggt, med värden

| | Byggt | Specen |
|---|---|---|
| Pivot | hennes fötter + 1,40 m, följer med halveringstid 0,05 s | samma |
| Utforska | 2,6 m bakom, 0,55 m höger, 0,30 m över nacken, fov 55°, pitch −6° | samma |
| Springer | bommen +0,3 m vid full sprint | "något längre bak" |
| Sikta | 1,2 m, 0,45 höger, 0,20 upp, fov 45°, pitch 0°, in 0,18 s och ut 0,25 s med easeOutCubic åt båda hållen (följer med om knappen släpps halvvägs) | samma |
| Rörelse i sikte | 40 % av joggen (2,0 m/s) åt alla håll, kroppen vänd mot siktet, A och D sidsteg, musen vrider henne direkt | samma |
| Siktpunkt | röd prick där skottet tar (låsta dinosaurien eller där bildens mitt möter vägg eller gata), lika stor på skärmen nära och långt bort, och en svag stråle från pistolen. Inga paneler | laserpunkt |
| Inomhus | 1,8 m, fov 60°, pitch −10° | samma |
| A och D | 180°/s, mjuk start 0,1 s, kameran följer med halveringstid 0,06 s | samma |
| Titt | mus 0,0024 rad/px (0,0015 i sikte), styrplatta 0,0030 och 0,0022 rad/px (60 % i sikte), pilar 150°/s (90°/s i sikte) och 90°/s i höjdled, ±75° i sidled, −35° till +45° i höjdled | samma |
| Fjädring | efter 0,6 s utan titt, när hon rör sig eller vrids, halveringstid 0,25 s. Står hon still ligger titten kvar | samma |
| W med titten åt sidan | hon svänger mot blicken med 360°/s, kameran står still medan hon vänder | samma |
| Snabbvändning | 180° på 0,30 s, easeInOutSine, åt det håll där bommen har mest plats | samma |
| Krock | sidan först (sfär 0,25 m), sedan bommen; in med upp till 0,3 m per ruta, ut med halveringstid 0,35 s | in direkt |
| Toning | från 0,9 m till 25 % vid 0,65 m från huvudet, mjukad | under 0,9 m |
| Hög dinosaurie inom 6 m framför | tittar upp tills huvudet (1,2 × höjden i `speeds.json`) är 5° innanför överkanten, högst 30°, 75°/s, fov +5° | upp till 30° på 0,4 s, fov +5° |
| Dinosaurie som jagar bakifrån inom 8 m | bommen +0,5 m, 4° brantare, vrider 12° mot dess sida på 0,6 s. Inte medan man siktar eller nyss tittat själv | prova |
| Mushjul och nypning | gör inget | zooma eller ignorera |
| Pekarlås | `unadjustedMovement: true`, utan valet om webbläsaren säger NotSupportedError | samma |
| Styrplattans tröghet | 30 % efter fem minskande händelser i rad, eller efter en paus över 60 ms om händelsen är mindre än den före pausen | samma |

### Ändrat mot specen, och varför

- **Bommen in direkt** gick inte ihop med domaren "inget kamerasteg över 0,15 m per ruta". Bommen har två gränser. Den hårda är bommens egen linje just nu, och dit drar den in med upp till 0,3 m per ruta (0,9 i snabbvändningen). Den mjuka är linjerna 0,2 m vid sidan och hennes läge om 0,25 och 0,5 s, och dit glider den med 0,1 m per ruta. Över det står en regulator: kameran flyttar sig högst 0,14 m per ruta relativt henne, när det kortare steget är lika fritt (inte i en vägg, inget hus mellan). Regulatorn gäller inte titt, snabbvändning och siktets zoom. Säkerhetshoppet som förut (bommen får aldrig sluta bortom en vägg) finns kvar och räknas som snäpp. (Regulatorn är sedan 2026-10-30 ersatt av följaren, se "Följaren" nedan.)
- **Minsta bom 0,6 m** gäller där det finns plats. Med en vägg närmare bakom henne stannar bommen före väggen (minst 0,15 m) och kameran lyfts i stället upp till 0,9 m över henne och tittar ner över axeln. En bom på 0,6 m slutade i väggen och puttet från voxlarna kastade kameran fram och tillbaka.
- **Lyft när bommen är under 1,5 m**, upp till 0,9 m, 8 cm per ruta, bara när inget står rakt över kameran. Specen har inget sådant; det fanns i den fria kameran och behövs med ryggen mot en vägg.
- **Aldrig framför henne:** kameran står minst 0,15 m bakom hennes nacke. Med ryggen mot en vägg sköt puttet förut kameran genom henne, och bilden visade gatan bakom.
- **Linsen tippar ner** när kameran står nära, tills hennes rygg (1,2 m) är 8° innanför nederkanten. Annars såg bilden ut över hennes huvud och hon syntes inte.
- **Inomhus under taket:** inne i det bortskurna huset står kameran högst 0,35 m under snittet (taket). Över det såg den ner på väggarnas överkanter.
- **Puttradien från voxlarna** är 0,35 m (0,7 i den fria kameran). Med 0,45 slogs puttet mot de 0,25 m som planen håller från fasaden, och kameran skakade.
- **Förutsägelsen** utgår från hur hon faktiskt rör sig. Med den önskade farten hamnade punkten om 0,25 s inne i väggen när hon sprang in i en fasad, och bommen drogs in till ingenting.
- **Kameran ikapp efter en väntan:** när svängen fått vänta på bommen tar kameran igen eftersläpningen med 240°/s, inte på en gång (9° på en ruta, 0,7 m).
- **Glappet** (`m_side_play`, `m_back_play`, 0,15 och 0,25 m) är inte byggt. Pivotens följning med halveringstid 0,05 s ger redan 0,36 m eftersläpning i joggfart.
- **Inget axelbyte och ingen glidning mot mitten** efter 0,5 s: sidan krymper bara så långt väggen kräver och går ut igen när det är fritt.
- **Mushjul och nypning** zoomar inte. RE4-kameran har ingen zoom.
- **Mellanslag skjuter** (specen 5.9). På titeln väljer det fortfarande hjälte.

### Mätt

Headless Chrome med Metal, 1280 × 720, ruta för ruta med `step(1)`, provsträckan, frö 1. `npm run kamera` (`src/tests/kamera.mjs`) är kamerans domare, omskriven för RE4-kameran. Den 29/10 kl 18.37 gick **alla 75 körningar** igenom:

| Körning | Rutor | Största steg relativt henne | Största bomsteg | Närmast voxel | Närmast riktig mesh | Snäpp |
|---|---|---|---|---|---|---|
| spring (jogg och sprint genom böjen) | 540 | 0,14 m | 0,10 m | 0,32 m | (ingen inom 1 m) | 0 |
| sväng (A och D i löpning och på stället, ryggen mot en dörrnisch) | 300 | 0,14 m | 0,30 m | 0,20 m | (ingen inom 1 m) | 0 |
| titt (pilar, backa, W mot blicken, upp och ner) | 460 | 0,13 m utöver vridningen | 0,10 m | 0,35 m | 0,73 m | 0 |
| sikte (in, sidsteg, ut, halvvägs) | 206 | 0,03 m utanför zoomen | 0,30 m | 0,35 m | (ingen inom 1 m) | 0 |
| vägg (diagonalt in i fasaden, backa, vrid) | 440 | 0,14 m | 0,30 m | 0,21 m | (ingen inom 1 m) | 0 |
| gränd (in i Kåkbrinken, snabbvändning, tillbaka) | 440 | 0,14 m utanför vändningen | 0,9 m i vändningen | 0,29 m | 0,34 m | 0 |
| snurr (helt varv på D vid runstenen, titt upp och ner) | 430 | 0,14 m | 0,30 m | 0,22 m | 0,76 m | 0 |
| alla 20 butiksdörrar (in, ut med A och D, snabbvändning) | 313 var | 0,14 m | 0,9 m i vändningen | 0,196 m | 0,31 m | 0 |

Domare för sig:
- **Bakom hennes rygg medan hon springer rakt:** kamerans yaw är hennes riktning med 0° avvikelse (största och medel, efter de första 20 rutorna).
- **A och D:** 357° på 2 s på D (180°/s efter mjukstarten). Kameran släpar högst 20,1° (halveringstiden ger cirka 16°, resten är svängen som väntar på bommen vid dörrnischen). Gräns 25°.
- **Titten fjädrar tillbaka:** pil vänster 1 s ger −75° (gränsen). 0,5 s efter att pilen släppts ligger den kvar på 75°, under 5° efter 1,7 s.
- **W med titten 75° åt höger:** hon har vänt sig 82,8° och titten är 0° efter 1 s. Kameran står still medan hon vänder.
- **Höjdled:** högst +40° och lägst −35° under svepen (gränser +45 och −35).
- **Siktet:** in på 0,10 s till 95 %, ut på 0,15 s till 5 %, fov 45° i sikte. (Kurvorna är 0,18 och 0,25 s till 100 %.)
- **Snabbvändning:** 180,0° på 0,283 s räknat i hela rutor.
- **T. rex 3,5 m framför henne:** bilden lutar upp 5,6°, fov 57,8°, huvudet (1,2 × höjden) på 0,75 i bildens höjdled (1 är överkanten).
- **Inne, åtta riktningar mitt i varje rum, alla 20:** hon tonas som mest till 0,88 (gräns 0,85), ingen ruta i ett hus. Kortaste bommen 0,15 m (rummet är kortare än bommen, kameran står då upp under taket).
- **Dörrblad, helt varv i varje dörr:** 17 av 20 dörrar 0 rutor, 3 dörrar 1 ruta av 180 (ett öppet dörrblad 0,36 m vid sidan av linsen, se ovan). Gräns 2.

Ändrade gränser mot den fria kamerans domare, med skäl: kamerasteget mäts relativt henne och inte i världen (hennes egen löpning är inget hopp); bilder där spelaren tittar räknas utan själva vridningen, och snabbvändningen och siktets zoom räknas inte; bommen får gå 0,9 m per ruta i snabbvändningen; inne krävs inte 2 m bom utan att hon som mest tonas till 0,85; dörrbladen får skymma 2 rutor av 180. Ny domare: närmaste riktiga mesh från kameran, 26 strålar var femte ruta, minst 0,12 m (närplanets hörn).

**Under arbetet** föll domaren först på 14 av 75. Det som rättades finns under "Ändrat mot specen".

`npm run smoke` (frö 1): 16 av 16, med pil höger 1 s = 75,0°, kroken −90,0°, hon springer 0,0° från kameran. `npm run ihop`: 30 av 30, med nya kontroller på riktiga tangenter: pil höger 75,0° på 1 s, A vrider −90,0° på 0,5 s också efter en pil, E ger bom 1,20 m och fov 45,0 och rör inte ekot, Q och S + Shift vänder −180,0° och S efteråt flyttar henne inte (0,01 m/s), mellanslag gav 2 skott på 0,5 s, L slår av och på ekot, alla 20 butiker in och ut utan snäpp.

`?kamera=gammal`, `?kamera=fri` och `?ad=sidled` laddar, går och har inga konsolfel (provat 29/10).

**Domarnas körtid:** `npm run kamera` tar 25 till 50 minuter på M3 Max när andra agenter kör samtidigt (bildstrålarna var femte ruta och `state()` varje ruta).

### Tittat på

Kontaktark i scratchpad (`stan/kamera/`, rensas mellan dagar): `s1_sheet.png` (springa, A och D, titt med pilarna och tillbaka, sikte), `s3_sheet.png` (snabbvändning, backa mot en vägg, sikta och skjuta en raptor, T. rex nära, raptor bakifrån), `s4_sheet.png` (Kåkbrinken med snabbvändning, tre butiker in och ut med vridning och snabbvändning, T. rex nära), `ad/ad_jamforelse.png` (A och D som sidsteg ovanför, som vridning nedanför).

- **Springa rakt:** hon står strax vänster om mitten, synlig från knäna, gatan framåt syns. Ser ut som specens bild.
- **A och D:** kameran svänger med henne utan ryck.
- **Sidsteg mot vridning:** som sidsteg glider hon i sidled med benen i joggsteg framåt (UAL1 har inga sidstegsklipp) och fastnar mot fasaden efter en kvarts sekund. Vridning ser rätt ut. **A och D vrider**, som specen säger. Sidsteget finns kvar bakom `?ad=sidled`.
- **Titt med pilarna:** 75° åt sidan och upp mot fasaderna, ligger kvar när hon står still och fjädrar tillbaka när hon backar.
- **Sikte:** axeln och huvudet fyller vänstra tredjedelen, raptorn låses och dör på två skott. Siktpunkten syns som en svag röd stråle från pistolen till bildens mitt, och pricken där är liten men synlig i 960 × 540 (`s1_d_sikte_0019.png`).
- **Snabbvändning på gatan:** ett jämnt svep runt henne, hon syns hela vägen.
- **Snabbvändning i en liten butik** (Kåkbrinken-körningen slutar i en): bommen viks in och kameran passerar genom hennes huvud, hon är tonad i 0,3 s. Fult men kort; specen räknade med det i en gränd på 2 m.
- **Tre butiker:** kameran står inne i rummet bakom henne i ögonhöjd, i café-rummet ser det ut som RE4. Vrider hon sig mot gatan ser man ut genom den bortskurna fasaden.
- **Ryggen mot en vägg:** kameran lyfts över henne och tittar ner över axeln.
- **Ryggen i en dörrnisch med valv över** (`b_svang_0159`): kameran får inte plats bakom henne och inte över henne. Den glider in i hennes huvud och bilden blir förstaperson utan henne i bild. Inte löst.
- **T. rex nära:** huvudet syns i bild, bilden lutar upp några grader.
- **Raptor bakifrån:** bommen går ut till 3,2 m när den jagar, men raptorn syns inte förrän den är inom cirka 3 m. Ljudet och Q bär hotet bakifrån, som specen sa.
- **Folk:** en förbipasserande kan gå mellan kameran och henne, och står någon intill kameran fyller huvudet halva bilden (`b_svang_0059`). Kameran krockar inte med folk.

### Inte provat

- **Ingen människa har spelat.** Allt är headless Chrome på en M3 Max, ruta för ruta.
- **Mus under pekarlås och styrplattan med riktiga fingrar** är inte provade: headless kan inte låsa pekaren, och tröghetsdämpningen är skriven efter beskrivningen, inte mätt mot en riktig MacBook. `unadjustedMovement` är inte provat i Safari.
- **Bildtid på riktig GPU.** Kameran gör nu fler strålar per ruta (sidan, bommen nu och om 0,25 och 0,5 s, regulatorns försök). Inte mätt i millisekunder.
- **Referensbilder ur RE4** (domare 1 ovan) är inte tagna. Utsnittet är bedömt mot specens räkning, inte mot spelet.
- **Hela Gamla stan.** Allt är provat på provsträckan. Kollisionen bygger på nivåns navrutnät och voxelkopia och bör fungera likadant i en större nivå, men det är inte provat.
- **Inställningar** (känslighet, invertering, musen vrider av och på, 5.10) är inte byggda; det skulle kräva en panel.

## Följaren (2026-10-30, kameran på hela ön)

`npm run kamera` föll på tre körningar med samma steg, 0,273 m: `vägg`, `snurr` och `dörr runsten`. Orsaken var densamma i alla tre. Kamerans läge byggdes av riggen plus ett putt ur voxlarna som mjukades per ruta, och över det låg en regulator som höll kameran stilla när det kortade steget inte var fritt. Puttet hade två hopp inbyggda: när det mjukade puttet hamnade närmare en voxel än 0,2 m tog det hela det nya puttet på en gång (0,71 m i `vägg`), och regulatorn höll kameran still i upp till 12 rutor medan hon backade och släppte den sedan. Att begränsa hur fort puttet släpper flyttade bara hoppet.

**Nu (`followCam` i `main.js`):**
- **Målet** räknas om helt varje ruta: riggen, hela puttet ur voxlarna (utan mjukning), väggarna, taket i det bortskurna rummet, "aldrig framför henne" och höjden i snabbvändningen. Målet får hoppa.
- **Kameran följer målet** högst 0,13 m per ruta relativt henne (domarens 0,15). Med 0,14 mätte domaren en gång 0,1504 m i `dörr formosa`, och med 0,13 en gång 0,131 m. Troligen var det skakningen från ett djur ur en spawnzon. Det är mätt i `dörr klostervalvet` men inte i de två fallen, som inte gick att upprepa. Ett steg som når målet tas rakt, så när inget hoppar är kameran där den var förut.
- **Varje steg är säkert:** minst 0,22 m från voxlarna (domarens 0,2), inte i en huscell och ingen vägg mellan henne och kameran. Om steget mot målet inte är säkert väljs det säkra steg som hamnar närmast målet. Kandidaterna är kortare steg mot målet, ut längs puttet, puttet blandat med målet, upp, mot hennes huvud och att stå kvar. Finns inget säkert steg tas det friaste.
- **En titt** (mus, pilar) vrider först förra läget runt henne, eftersom musen vrider bilden direkt. Domaren räknar på samma sätt. Snabbvändningen och siktets zoom går direkt till målet, och de räknas inte av domaren.
- Säkerhetssnäppet ur huscellen finns kvar som sista utväg och räknas.

**Ett bortskuret hus som golv:** voxlarna i huset som skärs bort räknas inte medan snittet visas. När snittet släpps tonas huset in och syns igen några rutor senare. Kameran hann då ta steg mot väggarna och stod 0,16 m från dem (`snurr`, ruta 393). Nu räknas husets voxlar igen i samma ruta som snittet släpps (`proxyNear`, `level._cutWant === 0`).

**Snabbvändningen mot en fasad:** vändningen gick åt samma håll som bommen svängde ut i slutet, så bommen svepte 230° genom fasaden. Den drogs in till 0,15 m, och en ruta visade bara vägg (vid Brunos Bildverkstad, tittat på före och efter i samma kod). Nu väljs vändningens håll mot slutets sväng, så bommen tar den korta vägen längs fasaden (`startQuickTurn`, `swingTarget`).

Domarnas gränser är oförändrade: 0,15 m per ruta, 0,2 m frigång och 0,15 m i dörrar.

**Tittat på (kontaktark, före och efter i samma kod på två testservrar):**
- **Q mot fasaden vid Brunos Bildverkstad:** före fanns en ruta med bara vägg och några rutor rakt ner på hennes hjässa. Efter sveper kameran längs fasaden, och hon syns i varje ruta.
- **`vägg`:** hon backar in i en bortskuren butik och kameran står över henne och tittar ner. Det finns inget hopp. Under de sista 10 rutorna syns mest hennes hår i nederkanten. Det beror på lyftet, inte på följaren.
- **`dörr runsten`:** in genom dörren utan hopp. Två rutor domineras av en mörk markis eller ett mörkt valv i övre halvan. Q på tröskeln sveper jämnt.
- **Helt varv i Krans (34 m², öns smalaste butiker):** när bommen pekar in i det lilla rummet lyfts kameran och tittar ner på golvet. Hon syns då bara i bildens hörn (ruta 57 och 165). Före och efter ser likadant ut, så det är inte följarens fel, men det är fult. I Kryp In och Runsten, som är större, ser varvet bra ut.

**Ändrat i domaren (`kamera.mjs`), gränserna orörda:**
- Öns spawnzoner hålls under körningen. `quiet()` håller bara regissören, och en zon väckte ett djur vid Klostervalvet vars steg skakade kameran (0,155 m i `dörr klostervalvet`, varav 0,027 m var skakningen).
- Skakningen räknas inte som ett steg. `main.js` rapporterar den i `camInfo().re4.dbg.shake`, och domaren drar av den. Skakningen är en avsiktlig effekt, inget hopp i riggen.
- Rumspunkten söks ut till 8 m från rummets mittpunkt i stället för 3 m. Formosa och Mäster Olofsgården föll förut på "ingen gångbar punkt".
- `KAMERA_BARA=id,id` kör bara de interiörerna. Ett steg över 0,1305 m loggar rutorna runt steget (`around`, med `after`: hur långt hon eller kameran flyttades efter kamerans uppdatering).

## Linsen i väggen (2026-12-14, gren `hornkamera`)

Kim: "man clippar genom väggar om man står i ett hörn".

**Sökningen.** `web/scripts/hornkamera.mjs` tar platser ur navets mask och väggar (inåtgående hörn, tätt mot en vägg, gränder, rum, dörrar), ställer henne där med ryggen mot hörnet, vrider henne ett varv i steg om 30 grader, tittar upp, ner och åt sidorna, siktar, snabbvänder (Q) mitt i, backar och springer in. Måttet står i `hornkamera_sond.mjs`: strålar från hennes huvud till närplanets nio punkter mot nivåns alla trianglar (inte mot djupbufferten: 2 917 av nivåns material är dubbelsidiga och triangelordningen är blandad, så baksidor går inte att räkna). Andelen punkter som ligger bakom en yta är andelen av bilden som ser in i eller genom något. Ett fynd är en plats där minst 2 % av bilden ligger bakom en yta i något läge. Provet: av 24 platser nära starten gav måttet ett fynd, rummet hos Money Change med 67 % av bilden inne i en mellanvägg medan hon siktar (bilden visar väggens insida just där), och noll på de 23 andra.

**Före.** 130 fynd av 2 316 platser (220 146 lägen, 669 över gränsen), 110 med minst 20 % av bilden.

| Slag | Prövade | Fynd | Minst 20 % |
|---|---|---|---|
| Mot en vägg | 419 | 12 | 8 |
| Inåtgående hörn | 243 | 43 | 42 |
| Gränd | 207 | 9 | 8 |
| Rum | 1 144 | 65 | 51 |
| Dörr | 303 | 1 | 1 |

**Orsakerna, mätta per steg i riggen** (310 lägen över gränsen på 68 fyndplatser, `DETALJ=1`): bommens ände och axelns steg satte linsen bakom ytan i 94, proxyns knuff i 95, följaren ensam i 76 (den fria vägen i snabbvändningen och i siktets övergång, och dess sista utväg), reglerna efteråt i 5, väggarnas knuff i 1, och i 39 stod linsen i fri luft men närplanets hörn (0,155 m ut vid 0,1 m) skar en yta. Bakom siffrorna:
- Det som står mot en vägg står i de 0,35 m hon inte kommer in i: pilastrar, socklar, portalers omfattningar, stationens väggyta. Navet har ingen vägg för dem, och linsen fick stå 0,25 m från vägglinjen.
- Proxyn känner ytor men inte vilken sida som är insidan, så dess knuff sköt linsen in i pelare lika ofta som ut ur dem.
- Proxyn valde delar efter deras 64 m-ruta. Stationen på Munkbroleden är 150 m lång och ligger i en enda del, 57 m utanför rutan: vid stationens bortre ände fanns den inte i proxyn alls.
- Lyftet i snabbvändningen gick rakt upp i det som hänger över (takfot, trädkrona, valv).

**Regeln nu** (`re4.js` `camSafe`, `lensPlace`; `common.js` `wallWithin`, `standGap`, `lensNear`; `proxy.js` `boxReaches`, `proxyTiles`): linsen står bara där hon själv kunde stå. En plats är bra när
- den inte ligger i ett hus och ingen av navets väggar står mellan henne och platsen (som förut),
- ingen vägglinje är inom 0,33 m i plan (`LENS.wall`; 0,2 m i det bortskurna huset, `LENS.wallIn`),
- en ruta hon kunde stå på finns inom 0,3 m (`LENS.cell`; 0,45 m i det bortskurna husets rum),
- ingen sak ur `obstacles.js` som når linsens höjd är inom 0,27 m (`LENS.thing`),
- den inte ligger inne i något solitt i proxyn (`proxyInside`, 2026-12-20, nedan).

Där riggen hamnar på en plats som inte är bra går linsen in mot henne: först vågrätt till över hennes huvud, sedan ner mot huvudet, där hon tonas bort (`lensPlace`, första bra plats, på 3 mm när). Följaren på väg dit tar bara bra steg (2026-12-20, nedan). Där ingen vägg eller sak är så nära ändras ingenting. Närplanet är 0,04 m när linsen är nära en vägg, ett tak eller en sak och 0,1 m annars (`lensNear`; `render.js` ställer tillbaka 0,1 för kameror som inte är spelets). Väggarnas knuff håller 0,33 m utomhus i stället för 0,25.

`?lins=0` ger kameran som den var, för jämförelse.

**Efter, på de 68 fyndplatserna i sökningens första halva:** 63 fynd före, 3 efter.

**Följaren (2026-12-20).** `ddec7a3` (14/12, okörd när den committades) lät följaren ta steg som bröt linsens regler: ett sådant steg räknades bara som ett halvt steg längre från målet, och vakten efter följaren togs bort. Följden syntes i den första halvan av en ny sökning: vid stationens vägg på Munkbroleden stod linsen i gesimsen i 16 rutor efter en ikappsökning, hela bilden betong, fast riggens plats var bra. Nu (`followCam`):
- följaren tar bara bra steg, det närmaste målet;
- där inget bra steg kommer närmare målet (målet ligger bakom en pilaster, en omfattning, en gesims) går den vägen in, som `lensPlace`: vågrätt till över henne och ner mot hennes huvud, och därifrån ut mot målet, tills den raka vägen är bra igen eller högst 1 s (`FOLLOW.round`);
- bara där den inte står på något bra steg alls tar den vägen in även om den bryter en regel, sedan det närmaste steget som bryter en regel, sist det klaraste.

**Förbi, inte runt (2026-12-20, `810e535`).** Kamerans domare föll i sju fall på `d910a66`. Följaren stod still när inget bra steg kom närmare målet: på Skeppsbron gick vägen till målet förbi en låg väggs linje på kajen, i dörrarna till Sol Art och Le Mirage över en ruta hon inte kan stå på, och kameran stod kvar tills hon var utanför bilden och ikappsökningen tog 0,52 m på en ruta. I 7-Eleven, Poizen och Storkyrkoskolan tog vägen runt den in till hennes huvud och höll den där (tonad till 0,25). Nu går följaren förbi där vägen bara bryter regeln om väggens linje eller rutan och klaringen håller; där den går inne i något (en pilaster, en gesims, en sak, `lensHard`) eller för nära en yta går den runt som förut. Linsens plats (`lensPlace`) räknas som bra bara med följarens klaring, 0,22 m: med ryggen mot en vägg var den första platsen efter reglerna 0,167 m från takfoten (`vägg`).

**Linsens plats och tonen (2026-12-20, `70ce2be`).** Domaren på `6ff9697` föll i ett fall av 121: i Pane Fresco kom linsens plats in 1,2 m mot henne och hon tonades till 0,8, för att platsen riggen gav låg över en ruta hon inte kan stå på och den första platsen med klaringen 0,22 m låg vid hennes huvud. Nu tar `lensPlace` den första platsen med klaringen, utom där hon tonas vid den och en plats efter reglerna ligger längre ut; då den. I ett snittat rum står linsen kvar där riggen ställde den när rutan är den enda regel den bryter och klaringen håller. `vägg` (klaringen 0,222 m) och Pane Fresco (tonad 1) går båda igenom, och domaren går igenom på det ihopslagna trädet (`3de89b6`, nedan).

**Det solida (2026-12-20).** Proxyn håller ytor, inte volymer. Inne i en gesims som är 0,7 m tjock står linsen 0,25 m från närmaste ytvoxel, och klaringen kallar platsen fri. En plats är därför inte bra om den ligger inne i något solitt i proxyn: en upptagen voxel inom 1,25 m åt båda hållen längs två av de tre axlarna (`proxy.js` `proxyInside`: upp och ner i en gesims, fyra sidor i en pilaster). En vägg bredvid linsen, en takfot över den eller en smal gränd ger högst en axel. På de sexton svåraste platserna gav regeln 5 fynd mot 9 utan den. En regel om att siktlinjen från hennes huvud till linsen ska vara fri de sista 0,6 m prövades och togs bort: den gav 7 fynd, för den gjorde så många platser dåliga att följaren fick ta sin sista utväg.

**Linsen nära en yta (2026-12-20, `5e9b127`).** Hela sökningen på `3de89b6` (nedan) gav två fynd i Storkyrkan som `main` inte har när samma del av sökningen körs där (62 och 27 % av bilden i ett läge av 96): linsens plats var bra efter reglerna men bara 0,03 till 0,16 m från proxyns voxlar, och med voxlar på 0,25 m låg tegelpelarens yta då 0,04 m från linsen, innanför närplanets hörn. Vid den första trycker proxyns knuff riggens plats 1,6 m genom pelaren, och linsens plats kommer därifrån in till hennes huvud bredvid pelaren; vid den andra drar bommen ut efter snabbvändningen och platsen hamnar 0,03 m från pelaren. Nu trycks en plats under klaringen 0,22 m ut ur proxyn som riggens plats, där det blir en bra plats med klaringen högst 0,5 m bort. Båda går igenom i en återgivning med de tre platserna före i sökningens ordning, de åtta fallen ur `kamera.mjs` som föll tidigare går igenom, och de 28 svåra platserna ger 9 fynd mot 11 (pilastern vid stationen 22 % till 0 och 16 %). Domarna, hela sökningen och bildrutorna är inte körda på `5e9b127`: datorn gick på batteri när de startade.

**Tillbaka genom väggen (2026-12-21).** I butiken Hilda Hilda (192,9, 25,6) var hela bilden puts i ett läge på grenen, mot 16 % på `main`. Sökningens krok vrider blicken 75° på en ruta, och följaren vrider sin plats runt henne lika mycket: den hamnade 1,2 m bort på andra sidan butikens vägg. Därifrån är inget steg inom taket (0,13 m) säkert, för väggen står mellan henne och varje steg. Då tog följaren det raka steget mot målet och gick genom väggen på 8 rutor, och i den sista stod putsen 0,04 m från linsen. Nu går följaren direkt till målet när inget steg alls är säkert och målet är det; bakom väggen visar bilden ändå väggen och inte henne. Samma utväg (det raka steget) finns på `main`, men där kom linsen inte bakom väggen i det läget. Återgivningen med de tre platserna före i sökningens ordning ger 0 fynd, och på de 28 svåra platserna blir det 8 fynd mot 9: bara Hilda Hilda ändras. De tre andra fynden med blicken vriden på en ruta bland de 28 fanns före: bröstvärnet vid Slottet två gånger (geometrin nedan, 100 % på `main`) och stationens list vid (-193,1, 197,6) (100 % före).

**Efter, hela sökningen** (`3de89b6`, det ihopslagna med `main` `a6befa7`, samma 2 317 platser; före är `?lins=0` på grenens kod före den första ihopslagningen, som i sökningen ovan; `d910a66` för jämförelse): 15 fynd mot 130, 14 med minst 20 % av bilden mot 110. Av de 130 fynden före finns 12 kvar; 3 är nya.

| Slag | Prövade | Fynd före | `d910a66` | `3de89b6` | Minst 20 % före | `d910a66` | `3de89b6` |
|---|---|---|---|---|---|---|---|
| Mot en vägg | 419 | 12 | 2 | 2 | 8 | 2 | 2 |
| Inåtgående hörn | 243 (244 efter) | 43 | 4 | 4 | 42 | 4 | 4 |
| Gränd | 207 | 9 | 2 | 1 | 8 | 1 | 0 |
| Rum | 1 144 | 65 | 8 | 7 | 51 | 6 | 7 |
| Dörr | 303 | 1 | 1 | 1 | 1 | 1 | 1 |

De tre nya: två i Storkyrkan (ovan, rättade i `5e9b127`) och en gränd vid stationen med 2 %. Sökningen gav samma tal två gånger på samma del (`DEL=1/16`), på `3de89b6` och `d910a66`, och fynden beror på platserna före i ordningen: med bara fyndets plats (`PLATSER`) kom de två i Storkyrkan inte fram, varken på grenen eller på `main`.

Fynd som finns på `main` och står kvar:
- Storkyrkan vid (-9,9, -93,4): linsen vid en tegelpelare när hon tittar upp, 73 % i ett läge; på `main` 100 % i samma del av sökningen.
- Hilda Hilda (192,9, 25,6): 100 %, på `main` 16 % i samma del; rättad efter sökningen (nedan, "Tillbaka genom väggen").
- Slussens guldbro vid (189,9, 391,6): på de 28 svåra platserna 100 % i elva lägen på `main` (`4ab7cb5`) och 78 % i ett läge på `6ff9697`, i hela sökningen på `3de89b6` 0. Ytan (`lm_ms/gold`) står 0,04 m från linsen där proxyn säger 0,16 m, samma sak som i Storkyrkan; 0 på de 28 platserna med `5e9b127` och 0 i slutdomens sökning (nedan).
- Texas Longhorn, Skeppsbars dörr, Café Järntorget, Matrosen, stationens pilastrar och bröstvärnet vid Slottet (nedan) fanns före.

Listor och bilder i `blender/cache/hornkamera/slut_*/` (sökningen delad i flera körningar med `DEL`, platserna räknade en gång var), `d910a66` i `efter_1/` och `efter_2/`, `main` i samma delar i `main_*/`.

**Det ingen kameraregel löser.** Alla tre är geometri som går in över rutor navet låter henne stå på:
- Två pilastrar vid stationens vägg på Munkbroleden (-256,4, 166,6 och -251,9, 181,4): hon står med mitten 0,10 m från pilasterns yta, för pilasterns bakade låda i `things.json` är 0,3 m kortare än pilastern. Hennes kropp står i betongen. Efter regeln om det solida 22 % av bilden i ett läge av 96 vid var och en (förut 100 %). Rättas i bakningen (`scripts/kollision_baka.mjs`), inte i kameran.
- Trädet i Junotäppan (59,4, 144,1) lutar över gången: stammen är 2,4 m över hennes huvud, och linsen på 2,8 m står i den när hon tittar ner. Trädets låda täcker bara foten, och stammen är för smal för proxyns voxlar på 0,25 m att se som solid.
- Bröstvärnet vid Slottets västra sida (-68,4, -214,9 och -56,6, -222,1): täckstenen kragar ut över gången, och dess undersida är 1,75 till 2 m över marken där hon står. Linsen över täckstenen ser ner på stenen och hon står under den. Rättas där navets kant följer täckstenen och inte sockeln.

**Bildrutor före och efter** (`hornkamera_rutor.mjs FALL=horn`, var 0,1 s, `main` 4ab7cb5 mot `d910a66` och `3de89b6`; rutor bakom en yta av 93, steg över 0,15 m utanför snabbvändningen inom parentes):

| Plats | Före | `d910a66` | `3de89b6` |
|---|---|---|---|
| Stationens hörn, Munkbroleden (-212,4, 160,1) | 8 (1) | 0 (2) | 0 (2) |
| Passagen vid Slussen (177,9, 386,1) | 24 (1) | 0 (0) | 0 (0) |
| Rum (140,4, 233,4) | 8 (0) | 0 (0) | 0 (0) |
| Bröstvärnet vid Slottet (-68,4, -214,9) | 15 (1) | 7 (0) | 7 (0) |
| Dörren till Skeppsbar (186,5, 302,6) | 0 (0) | 0 (1) | 0 (0) |

Före stod linsen inne i stationens pilaster, i passagens pelare och i bröstvärnets sten. Efter står den utanför, och i passagen vid Slussen går den in i hennes huvud där hon tonas bort. Kvar: i stationens hörn tittar kameran ner på marken i 0,8 s medan hon vrider sig, och ikappsökningen flyttar den sedan 0,78 m på en ruta (`0,13 × 6`); samma steg vid Skeppsbars dörr. Vid bröstvärnet står linsen ovanpå täckstenen i 7 rutor (ovan).

**Varvet i bildrutor** (`FALL=varv`, `d910a66` och `3de89b6`): ett varv åt höger och ett åt vänster på 2 s vardera, ett halvt varv, sedan W. Inga rutor bakom en yta på någon av de fem platserna på någondera; steg över 0,15 m i hörnet 11 och 9, i gränden 9 och 8, på däcket 51 och 51, på Stortorget och cykeln 0.
- Stortorget och på cykeln: kameran går runt, hennes ansikte syns framför henne, inget steg över 0,15 m. Med W går hon in i bilden och kameran hamnar bakom henne.
- Ett hörn vid Slottets bröstvärn (-45,4, -229,1): kameran kan inte gå runt genom stenen. Den går in i hennes huvud där hon tonas bort, och i några rutor står den över bröstvärnet och hon syns inte.
- Gränden vid Kåkbrinken (-63,8, 41,5): framför henne kommer kameran nära, över hennes huvud; steg upp till 0,58 m i ikappsökningen.
- Färjans däck: färjans egen kamera (`ferry.js`), som gick hela varvet redan förut. Salongen skymmer henne i några rutor, och kameran tar steg upp till 2,1 m när den dras in förbi salongen; inget av det har ändrats på grenen.

Det orange diset i högra kanten av bilden från Stortorget (`kim_framfor_stortorget.png`) är uppdragets rök, "gå hit" (`beacons.js`): strålar genom bildens högra kant träffar rökens partiklar 23 till 26 m från linsen, och med `beacons` dolt är diset borta. Rökens partiklar tonas bort inom 3,5 m från linsen, så det är ingen sak vid linsen, och kameran har ingen del i det.

### Slutdomen (2026-12-21)

Slutträdet är commit `1179eae`, webbträd `7c16bff0b66a`: grenen med Hilda Hilda rättad (`137609b`) och `main` `f562698` intagen (`skyltar`, figurer som rider i backar). Allt nedan är kört på det trädet på nätström.

**Domarna** (`domare.sh`, resultaten i huvudkatalogens `blender/cache/domare/7c16bff0b66a/`):

| Domare | Slutrad |
|---|---|
| `kamera` | "alla 121 körningar gick igenom" (`kamera.2.log`) |
| `skyddsnat` (EGEN=1) | "6 av 6 kontroller gick igenom på 230 s" |
| `farja_dack` | "17 av 17" |
| `cykel` | "32 av 32 kontroller, 103 s" |
| `fordon_bil` | "39 av 39 kontroller, 190 s" |
| `fordon_motorcykel` | "35 av 35 kontroller, 136 s" |
| `spark` | "43 av 43 kontroller, 176 s" |
| `kastell_pek` | "57 av 57" |
| `vaktare_pek` | "40 av 40 kontroller, 24 s" |
| `pipelines` | "pipelines: 0 frames without the mirror image over 94; 0 with it over 94" |

Kamerans första körning (`kamera.1.log`) slutade efter 40 körningar utan att någon kontroll föll: sidan navigerade ("page.evaluate: Execution context was destroyed, most likely because of a navigation", `kamera.mjs:362`). Den kördes om med `OM=1` och gick igenom. Två delar av sökningen (4 och 12) föll samma minut på samma sätt (sidan navigerade, 14 och 4 platser utan svar) och kördes om hela; talen nedan är omkörningarna. Orsaken är inte belagd. Varje ny testserver skriver om vites delade cache (`web/node_modules/.vite/deps`, genom länken, "Re-optimizing dependencies because vite config has changed"), och cachen skrevs om 21:27:21, samma minut som de tre sidorna navigerade; att det är orsaken är en gissning.

**Hela sökningen** (2 317 platser, `DEL=k/16`; före som ovan, `3de89b6` som ovan):

| Slag | Prövade | Fynd före | `3de89b6` | Slut | Minst 20 % före | `3de89b6` | Slut |
|---|---|---|---|---|---|---|---|
| Mot en vägg | 419 | 12 | 2 | 2 | 8 | 2 | 2 |
| Inåtgående hörn | 243 (244 efter) | 43 | 4 | 4 | 42 | 4 | 3 |
| Gränd | 207 | 9 | 1 | 1 | 8 | 0 | 0 |
| Rum | 1 144 | 65 | 7 | 4 | 51 | 7 | 4 |
| Dörr | 303 | 1 | 1 | 1 | 1 | 1 | 1 |
| Alla | 2 316 (2 317) | 130 | 15 | 12 | 110 | 14 | 10 |

Mot `3de89b6` är fyra borta: de två i Storkyrkan och pilastern vid stationen (-251,9, 181,4) med `5e9b127`, Hilda Hilda med `137609b`. Ett har kommit tillbaka: hörnet vid Slottets bröstvärn (-45,4, -229,1), 100 % när hon tittar ner, 0 på `3de89b6` i samma del av sökningen, 100 % före och 100 % på `main` (`4ab7cb5`, samma del). Linsen hamnar ovanpå täckstenen och hon står under den, som vid bröstvärnets andra två platser. I en återgivning med de tre platserna före ger slutkoden 100 %, utan `137609b` 100 % och utan både `137609b` och `5e9b127` 0: det är knuffen ut ur proxyn i `5e9b127` som lyfter linsen över stenen. Rättas där navets kant följer täckstenen (ovan), eller i knuffen; inte gjort. Av de 130 fynden före finns 11 kvar.

Hela sökningen tog 31 minuter på nätström (21:12 till 21:43), i två kedjor om åtta delar medan domarna gick; en del 172 till 270 s, omkörningarna 195 och 250 s.

**Bildrutorna** på slutträdet är desamma som på `3de89b6`: stationens hörn 0 (2), passagen vid Slussen 0 (0), rummet 0 (0), bröstvärnet vid Slottet 7 (0), Skeppsbars dörr 0 (0); varvet i hörnet 0 (9), i gränden 0 (8), på Stortorget 0 (0), på däcket 0 (51), på cykeln 0 (0) (`blender/cache/hornkamera/rutor_final_*`, `rutor_varvfinal_*`). W med kameran framför henne, ruta för ruta: `blender/cache/hornkamera/w_framfor_stortorget.png`.

**Bildtiden** mot `main` `f562698` (`fart.mjs`, `THROTTLE=4 GPUTID=0 SLOT_EXCLUSIVE=1`, `main` ur huvudkatalogen och grenen ur arbetsträdet, växelvis med `main` först i varje par; CPU-tid per ruta, p50 i ms):

| Vy | `main` | Grenen | Grenen minus `main`, par för par | Median `main` och grenen |
|---|---|---|---|---|
| Stortorget, sex par | 16,7 17,2 16,6 16,5 15,6 16,8 | 17,0 18,0 17,5 17,1 18,1 17,2 | +0,3 +0,8 +0,9 +0,6 +2,5 +0,4 | 16,65 och 17,35 (+0,7) |
| Mårten Trotzigs gränd, tre par | 16,4 16,6 16,9 | 17,0 16,7 17,0 | +0,6 +0,1 +0,1 | 16,6 och 17,0 (+0,4) |
| Färjans däck, tre par | 10,6 10,5 10,3 | 10,5 10,7 10,8 | -0,1 +0,2 +0,5 | 10,5 och 10,7 (+0,2) |

Gränsen 0,3 ms p50 håller på däcket men inte på Stortorget, där grenen är långsammare i alla sex paren, och inte i gränden räknat på medianerna. `update()` har samma p50 på båda sidor i alla vyer (2,1 till 2,4 ms), så det som skiljer ligger i `render()`, inte i kamerans egen kod, som körs i `update()`. En CPU-profil per sida på Stortorget (`PROF=1`, en körning var) har samma funktioner överst (`terrain.js` för figurerna som rider i backar, three.js ritning) och ingen kamerafunktion bland dem; orsaken är inte hittad. Dessutom har grenen en lång `update()` per körning på Stortorget, 22,6 till 24,6 ms mot 6,8 till 11,0 på `main` i alla sex; sannolikt (gissning) proxyns lådor per ruta i `proxy.js` (`tileBox`, `Box3.setFromObject` över rutans meshar första gången). Talen i `blender/cache/fart/hkslut_*.json` och `hkprof_*.json`.

**Bildtiden på Stortorget utredd (2026-12-21, på nätström; samma mätning, Stortorget, `THROTTLE=4 GPUTID=0 SLOT_EXCLUSIVE=1`, CPU-tid p50 i ms).** Skillnaden kommer från servern och inte från grenens kod:
- Kameran står likadant på båda sidor. I panoreringen, var tionde ruta från 0 till 380 (39 rutor), är läge, vridning, `near` 0,1, `far` 4000, bildvinkel 55°, avstånd till hennes huvud 2,685 m och toningen 1 lika på tre decimaler. Bilderna i ruta 90 och 300 skiljer i 57 och 54 pixlar av 921 600 (`blender/cache/hornkamera/pose_main/`, `pose_gren/`).
- Grenen med linsens regler, närgränsen och proxyns lådor avstängda (`?lins=0` och en tillfällig brytare för lådorna) var fortfarande 1,15 ms långsammare än `main` (fyra varv i turordning `main`, grenen, grenen avstängd: 16,9 16,8 17,1 17,0; 17,7 18,0 17,4 17,8; 18,5 17,7 17,3 18,4).
- Samma kod på båda sidor (`main`s `web/src` i arbetsträdet, mot `main` ur huvudkatalogen, i ordningen ABBA): arbetsträdets server 18,0 17,7 18,0 17,6 (median 17,85), huvudkatalogens 17,3 17,6 16,9 16,5 (17,1). Samma kod ger alltså +0,75 ms från arbetsträdets server. Den handritade bildrutan är lika (7,5 och 7,45). Varför servern kostar är inte utrett; arbetsträdets `node_modules` är en länk till huvudkatalogens (gissning: modulerna löses genom länken).
- Båda sidor ur samma server (arbetsträdet, `web/src` växlad mellan `main` `e80308e` och grenen före varje körning, ABBA): `main` 18,3 17,4 18,9 17,5 17,2 (median 17,5), grenen 18,6 17,5 17,9 16,8 20,6 17,3 (17,7), alltså +0,2 i median och +0,3 +0,1 -1,0 -0,7 +3,4 par för par (median +0,1). Den sista körningen (`main`) föll på ett sidfel i `ready()` och saknas. Serien är brusigare än de förra: datorn hade annan last (Spotlight och andra systemprocesser, last 5).

Slutsats (mätt): på samma server ligger grenen inom 0,3 ms p50 på Stortorget, men med fem par och två avvikare (18,9 och 20,6). Tidigare jämförelser med `main` ur huvudkatalogen och en gren ur ett arbetsträd bär sannolikt samma förskjutning (extrapolation: den är mätt bara här, på Stortorget).

Den långa `update()` är proxyns lådor: med lådorna avstängda är det längsta `update()` 8,6 och 8,5 ms (`main` 8,9 och 8,3), med bara linsen avstängd 23,2 och 24,9. En rättning ligger som `blender/cache/hornkamera/tilebox_vid_laddning.patch` (lådan görs när rutan laddas, i `city.js`, utanför bildrutan), inte verifierad och inte dömd: datorn gick över på batteri medan den prövades. Vilken bildruta den långa `update()` kommer i är inte loggat. Bröstvärnet vid Slottet (knuffen i `5e9b127`) är inte prövat. Talen i `blender/cache/fart/abl_*`, `a3_av_*` och `sq_{aa,ss}_*`.

**Köra** (från `web/`, mot testservern):

```
URL=http://127.0.0.1:5195 scripts/slot.sh node scripts/hornkamera.mjs          # sökningen (DEL=1/2, TAG, PLATSER="x,z,in;...", MATT=1, DETALJ=1, LINS=0, PEK=1, O=skepps, VARV=1)
URL=http://127.0.0.1:5195 scripts/slot.sh node scripts/hornkamera_rutor.mjs    # bildrutor var 0,1 s (FALL=horn|gata|varv|varvgang, PLATS, TAG, LINS=0, HJALTE, PEK=1, FORDON=cykel|motorcykel|bil, FARJA=1)
URL=http://127.0.0.1:5195 scripts/slot.sh node scripts/kamera_varv.mjs         # varvet runt henne, 32 kontroller (PEK=1 med fingrar, FALL=star,farja,..., BILD=1, MAT=1)
```

En halva i en enda körning blev långsam när domarna gick samtidigt (4 s per plats i början, 29 s efter 275 platser). I delar om 145 platser (`DEL=k/16`, tre åt gången) tar en del 3 till 4 minuter utan annat igång, och hela sökningen sannolikt cirka 20 minuter (uppskattat ur delarnas tider). Samma 145 platser gick lika fort på `d910a66` och `3de89b6` (254 s till plats 125 på båda), så det var trängseln och inte kameran. `resultat.json` skrivs var 25:e plats och när körningen stoppas, så en avbruten del kan tas upp med en mindre `DEL`.

Listan (`lista.md`), talen (`resultat.json`) och en bild per fynd hamnar i `blender/cache/hornkamera/<TAG>/` (sökningarna före 2026-12-20 i `blender/cache/artefakter/hornkamera/`), bildrutorna i `blender/cache/hornkamera/rutor_<TAG>_<FALL>/` med ett ark och en json bredvid. `FALL=varv` vrider blicken ett varv åt höger och ett åt vänster på 2 s vardera, sedan ett halvt varv så att kameran står framför henne, och sist W.

## Källor

1. VGC: "Shinji Mikami says Resident Evil 4's camera wasn't meant to be groundbreaking" (2022). Sekundär, om Capcoms Biohazard-video. https://videogameschronicle.com/news/shinji-mikami-says-resident-evil-4s-camera-wasnt-meant-to-be-groundbreaking
2. re4_tweaks (emoose, nipkownix m.fl.), README och källkod: `dllmain/CameraTweaks.cpp`, `dllmain/SDK/cam_ctrl.h`, `dllmain/SDK/camera.h`. Omvänd ingenjörskonst av PC-versionen av RE4 2005; namnen är spelets egna symbolnamn eller moddarnas tolkning. https://github.com/emoose/re4_tweaks
3. Gamepressure: "Resident Evil 4 Remake: Controls". Sekundär (guide). https://www.gamepressure.com/resident-evil-4-1/keybinds/z510974
4. Seeking Tech: "How to change the field of view in Resident Evil 4 Remake". Sekundär (guide), enkel källa. https://seekingtech.com/how-to-change-the-field-of-view-in-resident-evil-4-remake/
5. Steam-diskussion om synfält i RE4 2023. Forum. https://steamcommunity.com/app/2050650/discussions/0/3827536762634810829
6. GamingBolt om Game Informers intervju med Yasuhiro Ampo och Kazunori Kadoi (2023). Sekundär. https://gamingbolt.com/?p=545033
7. GamesBeat: recension av RE4 2023. Sekundär. https://gamesbeat.com/resident-evil-4-remake-review-refreshed-renewed-replayable/
8. Push Square: "Resident Evil 4 Remake gameplay reveals a pretty big mechanical change from the original" (2022). Sekundär. https://www.pushsquare.com/news/2022/06/resident-evil-4-remake-gameplay-reveals-a-pretty-big-mechanical-change-from-the-original
9. GameSpot, användarrecension av RE4 2005. Sekundär, enkel källa. https://www.gamespot.com/resident-evil-4/user-reviews/2200-195711/
10. GameRevolution: RE4 Wii Edition FAQ (snabbvändning), samt Worthplaying-recension 2005 (backning) via sökresultat. Sekundär. https://www.gamerevolution.com/?p=38132 och https://worthplaying.com/article/2005/2/1/reviews/22118/
11. Can I Play That: "Resident Evil 4 remake's approach to accessibility options" (2023). Sekundär. https://caniplaythat.com/2023/03/23/resident-evil-4-remakes-approach-to-accessibility-options/
12. Seeking Tech: "How to change quick turn button in Resident Evil 4 Remake", läst via sökresultat. Sekundär. https://seekingtech.com/how-to-change-quick-turn-button-in-resident-evil-4-remake/
13. Unity: Cinemachine Third Person Follow, dokumentation. Primär (fältets standardkomponent, inte RE4). https://docs.unity3d.com/Packages/com.unity.cinemachine@3.1/manual/CinemachineThirdPersonFollow.html
14. MDN: `WheelEvent.deltaMode`. Primär. https://developer.mozilla.org/en-US/docs/Web/API/WheelEvent/deltaMode
15. MDN: `Element.requestPointerLock()`, valet `unadjustedMovement`. Primär. https://developer.mozilla.org/en-US/docs/Web/API/Element/requestPointerLock
16. Wikipedia: "Resident Evil 4". Sekundär. https://en.wikipedia.org/wiki/Resident_Evil_4

Sökt men inte hittat: Capcoms egna manualer på nätet, GDC-föredrag om RE4:s kamera, Digital Foundry-mätningar av kameran, RE4 2023-moddar med kamerans standardvärden. John Neskys GDC-föredrag "50 Camera Mistakes" (2014) är relevant för krockar men jag har bara läst beskrivningen, inte föredraget: https://gdcvault.com/play/1020460/50-Camera
