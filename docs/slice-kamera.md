# Kameran (2026-10-29)

Kim 2026-10-29: "kameran ska vara bättre" och "man ska kunna vrida kameran bättre". Del: kamera och styrning i `web/src/main.js`, kontrollraden i `web/index.html` och `web/src/style.css`. Ingen commit, ingen deploy.

Den gamla kameran finns kvar bakom `?kamera=gammal`, med sina gamla kontroller, för jämförelse. Jämförelsebladet ligger i `blender/cache/kamera_jamforelse.png`: fem ögonblick, samma frö och samma tangenter, förut till vänster och nu till höger.

## Vad som ändrats

**Bilden.** Kameran kretsar runt en punkt vid hjältens axlar (1,45 m): 6 m ut, 24° ner, och vinklas sedan upp 7°. Förut stod den på fast 4,5 m höjd, 7 m bakom, och siktade på 1,2 m med 50° synfält. Nu syns gatan framåt och fasaderna upp till takfoten, och hjälten står strax under mitten. Synfältet är 55°. Siktet leder 0,4 s in i rörelseriktningen, högst 2,2 m. Värdena valdes ur bildrutor (sett i bilderna).

**Vrida.**
- Musen, eller ett finger på styrplattan under pekarlås, vrider i sidled och höjdled. Känsligheten är 0,0024 rad per pixel. En händelse kapas vid 120 px, eftersom Chrome ibland skickar ett enstaka jättevärde under pekarlås.
- Höger musknapp vrider utan lås. Esc släpper pekaren.
- Två fingrar i sidled på styrplattan vrider. Två fingrar upp och ner zoomar, och nypning zoomar också. Mushjulet zoomar.
- Pil vänster och höger vrider kameran med 150° per sekund och mjuk start. A och D går fortfarande i sidled. Pil upp och ner går fram och bak som förut.
- Höjdvinkeln går från 8° till 60°, och bommen från 2,4 m till 10,5 m.
- Siktet vänder direkt. Bilden följer efter med cirka 70 ms och högst 720° per sekund.

**Följer efter.** En sekund efter senaste manuella vridningen glider kameran in bakom hjältens löpriktning medan hon springer. Den rör sig högst 110° per sekund och tonas in under en halv sekund. Kameran följer inte när hon skjuter eller nyss har skjutit (0,8 s), inte vid låsning på en dinosaurie, inte när hon backar och inte när hon springer mer än 100° från blickriktningen. Medan samma tangenter hålls ligger hennes styrriktning kvar, så hon springer rakt medan kameran svänger in. När tangenterna ändras blir kamerans riktning styrriktning igen. Manuella vridningar styr henne som förut.

**Krockar.**
1. Husväggarna i plan (som förut) kortar bommen. Det gäller både hennes läge nu och om 0,25 s, och för vridningen som återstår, så att bommen börjar dras in innan ett hörn korsar den.
2. En voxelkopia av nivåns meshar, med 0,25 m rutor från 0 till 11 m höjd, puttar ut kameran till 0,7 m från närmaste voxelmitt. Kopian omfattar lyktor, skyltar, markiser, takfötter, interiörer och båda fasadvarianterna. Kopian byggs i skivor om 12 ms efter laddningen (916 ms väggtid, 369 meshar, mätt). Den byggs om när antalet meshar i nivån ändras, och noder med `userData.cameraIgnore` hoppas över.
3. Bommen flyttar sig högst 0,3 m per ruta. Ett större hopp sker bara vid snäpp (start, teleport, eller en kamera som annars skulle hamna i ett hus), och det räknas i `camera.snaps`.
4. Kameran står aldrig i en husruta. Står den ändå där dras den in längs bommen och räknas som snäpp.
5. Kommer kameran närmare än 1,4 m från hjältens huvud (i en dörröppning eller en återvändsgränd) tonas hon ner till 25 %.

**Inomhus.** Koden anropar `level.interiorAt(x, z)` och `level.setInside(interiör | null)` bara om de finns (`typeof === 'function'`). Inne går bommen till 3 m, höjdvinkeln till minst 40° och synfältet till 60°. Övergången börjar 0,35 s innan hon når dörren. `setInside(interiör)` anropas när hon kommer in. `setInside(null)` anropas först när både hon och kameran är ute, så huset stängs inte runt kameran.

## Mätt

Skripten körs i headless Chrome med Metal, 1280 × 720, ruta för ruta med `step(1)`, och loggar kameran varje ruta. Nivån byggdes om av en annan agent under arbetet. Siffrorna nedan är från den nya nivån med interiörer.

| Körning | Rutor | Största kamerasteg | Största bomsteg | Snäpp | Rutor i hus | Närmaste voxelmitt |
|---|---|---|---|---|---|---|
| spring längs Västerlånggatan genom böjen | 540 | 0,37 m | 0,30 m | 0 | 0 | 0,69 m |
| vrid: pilar, en vridning på 120° på en ruta, höjdvinkeln upp och ner | 451 | 1,05 m (120° på en ruta) | 0,30 m | 0 | 0 | 0,23 m |
| vägg: diagonalt in i fasaden och bakåt | 520 | 0,59 m | 0,30 m | 0 | 0 | 0,30 m |
| gränd: in i Kåkbrinken, 180° på en ruta och ut | 661 | 0,38 m | 0,30 m | 0 | 0 | 0,48 m |
| följ: sidled och diagonalt | 400 | 0,32 m | 0,30 m | 0 | 0 | 0,70 m |
| zoom ut och in under löpning | 302 | 0,38 m | 0,30 m | 0 | 0 | 0,70 m |
| snurr vid runstenen med 240°/s och låg och hög vinkel | 542 | 0,43 m | 0,27 m | 0 | 0 | 0,60 m |

Kamerasteg över 0,3 m kommer från vridningen. Bommen själv rör sig högst 0,3 m per ruta.

**Samma tangenter med `?kamera=gammal`:**
- Bommen hoppade upp till 6,3 m på en ruta, i följ och i gränd.
- Kameran stod i en husruta i 12 rutor, i vrid.
- Den gamla kameran har ingen höjdvinkel och ingen zoom, så de delarna styrs inte där.

**Extern domare för klippning.** Domaren strålar i 26 riktningar från kamerans läge mot nivåns riktiga meshar, alltså inte mot voxelkopian:
- **Ny kamera:** närmaste yta låg 0,25 m bort, en innervägg i en dörröppning under vrid. Före sista rättningen var det 0,12 m: en växande putt verkar nu direkt och tonas bara ut.
- **Gammal kamera:** 0,14 m från en lykta i gränd.
- **Hålmarginal:** närplanets hörn ligger 0,11 m ut, med 55° synfält.

**Följ efter:** Med vänster och framåt hållet hade kameran svängt 39° efter 1,7 s och 44° efter 2,5 s, och målet är 45° (löpriktningen). Rörelsen syns som en jämn sväng i bildrutorna.

**Inomhus** är provat med en ersättare för API:t: en sträcka av Västerlånggatan räknas som "inne".
- Bommen gick från 6 m till 3 m och höjdvinkeln från 24° till 40°.
- `setInside` anropades två gånger, `prov` och sedan `null`.
- Största kamerasteg var 0,21 m och största bomsteg 0,12 m.
- Det riktiga API:t fanns inte i `level.js` när jag mätte.

**Testerna mot port 5194:**
- `npm run ihop` gav 18 av 18.
- `npm run smoke` med frö 4 gav 12 av 12, och pilotposen gav kameran (−83,566, 4,5, −3,278) med fov 50, som förut.
- Med frö 1 och 2 faller "stjärnan upplockad" med båda kamerorna, alltså samma sak med `?kamera=gammal`. Stjärnan ligger då på ett nytt gömställe inomhus, och rutan 1,5 m söder om stjärnan, där röktestet ställer hjälten, går inte att gå på. Det gäller `sol-art-inne`, `7-eleven-inne`, `kryp-in-inne` och `pane-fresco`. Röktestet behöver rättas, inte kameran.

## Testkrokar

`window.__game`:
- `turnCamera(grader, höjdgrader)` räknas som en manuell vridning.
- `zoomCamera(faktor)` zoomar.
- `camInfo()` ger kamerans läge, yaw, styrriktning, höjdvinkel, bom, avstånd till voxelkopian, husruta, snäpp och följvikt utan avrundning.
- `setInput` tar också `turnLeft` och `turnRight`.
- `state().camera` har nu `mode`, `pitch`, `zoom`, `inside`, `proxy` och `snaps`.
- `pose('pilot')` använder alltid den gamla kameran.

## Inte verifierat

- **Ingen människa har vridit kameran.** Det gäller musen under pekarlås, styrplattans två fingrar och nypning på en riktig MacBook, och känslan i känsligheterna (0,0024 rad/px, 0,0035 rad per pixel svep, zoom 0,0022 per pixel). Headless kan inte låsa pekaren, och hjulhändelserna är inte provade med riktiga fingrar.
- Att ett sidledssvep inte bläddrar bakåt i historiken i Chrome och Safari. `overscroll-behavior: none` och `preventDefault` på hjulet ska stoppa det.
- Inomhus med det riktiga `interiorAt` och `setInside`.
- Bildfrekvens på riktig GPU. Kameran gör cirka 15 strålar i planet och 3 × 343 voxeluppslag per ruta, och det är inte mätt i millisekunder.
- Safari och Firefox.

## Tunna trådar

De nya trådarna över gatan ligger i voxelkopian. Kameran passerar under eller över dem med en mjuk putt. En tråd i exakt kamerahöjd kan ge en kort nedåtböj i bilden.

## Ihopkopplingen 2026-10-29

Interiörerna, folket och kameran sitter nu ihop i `main.js`. Det som ändrades i kameran när den mötte de riktiga dörrarna:

- **Svängen väntar på bommen.** En snabb vridning ut ur en dörröppning svepte linjen in i karmen innan bommen hunnit dra in sig (0,3 m per ruta), och bommen snäppte in 0,4 till 0,5 m. Nu halveras yaw-steget upp till fyra gånger om linjen möter en vägg närmare än bommen hinner till, och går det ändå inte väntar svängen en ruta. Väggens gräns läggs då i bommens mål, så att svängen fortsätter.
- **Bredare gräns.** Bommens gräns provas med tre parallella linjer, 0,2 m åt var sida, och inte bara en. En tunn linje som snuddar en karm hoppar mellan karmen och rummet bakom när pivoten glider några centimeter.
- **Framåtblicken** över yaw som återstår provas var tionde grad i stället för på tre ställen.
- **Huset skärs bort så länge kameran står nära det bortskurna,** alltså inom tryckradien 0,7 m från en voxel i det bortskurna. När huset stängdes direkt kom väggarna tillbaka innanför radien i en enda ruta, och kameran stod 0,06 m från dem.
- **Kameran får stå över bortskurna väggar,** till exempel mellanväggen mellan Sara's Art and Coffee och Sol Art. Där räknades den förut som inne i ett hus och drogs in fyra rutor i rad.
- **Voxelkopian** hoppar över voxlar som är bortskurna just nu (`level.isCutAway`), och `int_caps` ligger utanför den.
- **Ljuset på figurerna** dämpas inne: solen till 20 %, himlen till 50 %, och en varm lampa (0xffbe7a) följer hjälten. Lampan finns i scenen från början, så att inget byggs om vid dörren.

`npm run kamera` (`src/tests/kamera.mjs`) är kamerans domare: de sju körningarna ovan och alla 20 butiksdörrar (in, ut och en halv vändning på trappsteget). Gränserna är bomsteg högst 0,3 m per ruta, ingen ruta i ett hus, inga snäpp och minst 0,2 m till närmaste voxel (0,15 m i en dörr). Den 29/10 gick alla 27 igenom. Närmast kom kameran Kryp In, 0,175 m från en voxelmitt i dörren, och bilden där är ren.

## Domarnas fynd rättade 2026-10-29 kväll

Kim: "man ska kunna vrida kameran bättre". Domarna (bild, kod, prestanda) hittade att kameran inomhus hamnade i hennes huvud i ungefär var fjärde riktning, och att den gjorde det i trånga gator när man vred den åt sidan.

- **Inomhus lyfter kameran i stället för att korta bommen.** Bommens gräns i planet räknade möblernas rutor och rummets egna väggar som väggar i full höjd, fast kameran står över den bortskurna höjden. Nu, medan hon är i ett bortskuret hus, räknas inte möblerna i husets rum och inte den bortskurna gatufasaden. Mellanväggar, väggen mot husets massiva del och grannhuset stoppar fortfarande bommen, och då lyfts kameran i stället: lutningen går upp mot 88°, rakt över henne när hon står mot väggen, så att bommen behåller sina 3 m. Kameran står alltid minst 0,35 m över den bortskurna höjden och håller 0,15 m från väggarna i planet i stället för 0,5 m. Mätt: i alla 20 butiker, åtta riktningar från rummets mitt, är kortaste bommen 2,99 m och hon tonas aldrig (förut under 1 m i 13 av 56 riktningar). Vid ett helt varv i 2° per ruta efter att ha gått in är kortaste bommen 2,0 m i alla 20 (förut 0,4 m i 18 av 20).
- **Ute lyfts kameran när fasaderna håller bommen under 1,8 m.** Den stiger upp till 1,9 m över pivoten (3,35 m) och tittar ner förbi hennes axel, siktet flyttas 1 m framåt och vidvinkeln ökar med 10°. Lyftet går högst 8 cm per ruta och stannar under skyltar och lyktor. Mätt på de två gatupunkterna ur domarens svep: kameran står 3,2 till 3,4 m upp i de korta riktningarna, och hon tonas inte (förut 1,7 till 1,9 m och 25 %). Det ersätts av Resident Evil 4-kameran (TODO punkt 4).
- **Dörrbladen skärs bort med huset.** En pelare genom varje dörröppning, från smygen 1,2 m in i rummet och upp till 2,5 m, är med i det som skärs bort (`uDoor` i `level.js`, och `isCutAway`). Mätt: ingen stråle från kameran till hennes bröst träffar möbler eller dörrblad under ett helt varv i någon av de 20 dörröppningarna (förut 3 till 7 rutor av 180 i fem butiker).
- **Kameran som går in först skär huset direkt,** utan toning, och huset skärs redan när bommens ände är inne. Förut tonades fasaden fram en kvarts sekund medan kameran stod inne i den.
- **Puttet från voxlarna** byter inte sida mitt i en lykta (det startar från förra rutans putt när bommens ände är inne i något), och ett putt som skulle lämna kameran närmare än 0,2 m tas helt på en gång.
- **Klicket som låser musen skjuter inte.** Det första klicket efter Escape tar bara musen. Nekar webbläsaren låset skjuter klicket som förut.
- **Pilarna släpper bara vridningen.** Att släppa vänsterpilen stoppade A-sidsteget medan A hölls nere.

Nya domare i `kamera.mjs`: åtta riktningar mitt i varje rum i alla 20 butiker (bom minst 2 m, hon tonas aldrig) och ett helt varv i varje dörröppning (ingen möbel eller dörrblad mellan kameran och henne). 67 av 67 gick igenom den 29/10 kväll.
