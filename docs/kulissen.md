# Kulissen från vattnet

Kim 2026-11-22, med en bild från färjan i skymningen: "varför ser det grått ut där på söder mälarstrand". Till höger i bilden låg Södermalms norra strand (Stadsgården, branten, Fjällgatan) som grå och grågröna slätter med bleka block och en stor grå klippa: kulissens yttre lager (`backdrop.glb`, vertexfärg på höjdmodellen, ingen textur) bortom närlagret på 320 m. I skymningen lyste det ljust mot den mörka himlen.

## Vad som byggs

`tools/backdrop/build_near.py` (närlagret) bygger nu mer än 320 m runt Stadsholmen (`near_zone`):

| Var | Hur |
|---|---|
| Runt Stadsholmen | som förut, 320 m |
| Skeppsholmen och Kastellholmen | hela öarna och 60 m runt (`ISLES`); när Skeppsholmens område är laddat skär kulissens hål bort dem |
| Stadsgården, branten, Katarinavägen, Fjällgatan | land inom 280 m från Saltsjön i rutan `SHORES[0]` |
| Söder Mälarstrand och Mariaberget | inom 150 m från vattnet väster om Slussen |
| Blasieholmen och Strömkajen | inom 160 m |
| Djurgårdens västra del (Allmänna gränd, Gröna Lund, Beckholmen) | inom 220 m |

Samma metod som förut: husen ur OSM med material ur Poly Haven, fönster, tak och Cycles-bakat ljus med öns sol och himmel (`blender/backdrop_bake.py`). Nytt:

- **Berg.** Branta ytor ur höjdmodellen (normalen under 0,8 uppåt) som inte ligger vid ett hus eller vid vattnet är berg: Poly Havens `lichen_rock` (CC0) som grått korn (`backdrop/tex/rock_detail.webp`) på en mörk granitgrå med mörkare strimmor där vattnet rinner (allmän kunskap och fotona, ingen källa för färgen). Bergen bakas per hörn som kronorna: en lodrät klippa får ingen plats i en ljuskarta sedd ovanifrån, och förut lånade den platåns solljus och lyste ljusgrå. Det som är brant vid hus och vatten är huggen sten som förut.
- **Träd.** OSM:s träd och trädrader, och kronor utströdda i skog (en per 60 m²) och parker och gräsmattor (en per 170 m²), som det yttre lagret gör: en knölig krona (ikosfär, 80 trianglar) på en stam. Ljuset bakas per hörn i Cycles (färgattribut, samma sol och himmel, skuggor från husen) och kronorna skuggar marken i ljuskartorna. Det yttre lagret lämnar sina egna träd i närlagrets land.
- **Marken.** 3 m rutor runt Stadsholmen, 6 m längre ut, delade till 1 till 1,5 m där det är brant.
- **Ljuskartornas täthet.** Halv täthet i delar som inte når 320 m från Stadsholmen (`Chunk.f`).
- **Fönster.** Husen bortom 320 m från Stadsholmen har fönstren i väggens plan, utan nischer (16 cm är under en pixel på det avståndet); rutans ram ritas i shadern.
- **Ett ritanrop per del.** Varje del (320 m-ruta) är en primitiv med ett material: materialets nummer ligger i COLOR_0:s alfa, texturerna i en atlas (`backdrop/tex/near_atlas.webp`, celler med inlindad kant så att varje cell får sin egen mipnivå, och längre bort sitt medel). Förut var det ett ritanrop per material och del. COLOR_0 är 8 bitar, uv 16 bitar: gltfpack lägger vägen tillbaka för uv i materialets texturer, som här saknas, så `pack` gör dem 0..1 över alla delar och `backdrop.json` `near.uv` säger hur spelet går tillbaka (uv0 flyttade i hela block om 32 rutor så att de spänner några hundra meter, inte kilometer).
- **Hålet** (området man står på) prövas mot ringarnas gränser först: med fler kulisspixlar på Skeppsholmens brygga kostade testet per pixel 2 ms (6,7 mot 5,1 ms i `serieMs`).
- **Gatlyktor.** OSM:s gatlyktor (`tools/backdrop/fetch_osm.py`, `osm_lamps.json`) och en per 30 m längs gator och gångvägar där OSM inte har någon inom 14 m (allmän kunskap om tätheten, ingen källa). `backdrop.json` `near.lamps`, ritade som ett sken var i ett ritanrop.

Ordningen: `fetch_osm.py` (en gång), `build_near.py geom`, `build_backdrop.py`, `blender -b -P blender/backdrop_bake.py` (med låset `/tmp/dinostaden-blender.lock`, cirka 3 minuter), `build_near.py pack`.

## Skymningen

Förut dämpades kulissen med samma kvot som Gamla stans väggar (`backdrop.js` `_dim`, en siffra), och under områdesbytet på färjan återställdes kvällen till dag i några bildrutor.

Nu bakas ljuset två gånger, med solen och utan (bara himlen). Ljuskartornas alfa och det yttre lagrets COLOR_0-alfa bär himlens andel av ljuset (medianen 0,8: det mesta av en strand ligger i skugga eller vänder sig från solen). På kvällen (`backdrop.js` `_sync`, ur områdets `Dusk`): solens andel går med solen, (1 − k)^1,5 som `dusk.js` dämpar solen, himlens andel ner till `BD_DUSK.SKY` (0,07 vid k = 1) och blåare (`BD_DUSK.TINT`). 0,2 som öns väggar gav ljusa stränder bredvid Gamla stans mörka hus i bilderna (de öppna stränderna får mer himmel än gränderna), 0,1 likaså. Fönstren tänds ett och ett med öns lyktor (`lanOn`), 42 % av dem, varmt; gatlyktorna likaså. Speglingen i vattnet ritar samma scen och följer med. Horisontringen dämpas som en medelyta.

Områdesbytet (`game/area.js`): kvällen nollställs inte längre när området rivs, den gamla `Dusk` får det nya områdets delar så fort de är på plats och lämnar över i `regionDrama()`; lyktorna slocknar inte och tänds om.

`?kvall=0.8` håller kulissens kväll för att titta, `?lyktor=0` utan gatlyktor, `?nara=0` utan närlagret.

## Bilder och kostnad

Bladet `blender/cache/kuliss/jamforelse.jpg` (`tools/backdrop/sheet_farja.py fore efter4`): före och efter, dag och kväll (k = 0,85), bredvid foton ur Wikimedia Commons (`src_assets/backdrop/commons/kallor.json`, licens och fotograf per bild; inget foto är taget från exakt samma punkt). Tittat på av agenten: Stadsgårdens brant är nu mörkgrå klippa med strimmor och hus ovanpå, Tullhuset (Fotografiska) rött vid kajen, Kastellholmen och Djurgården med träd; på kvällen mörka fasader, tända fönster, gatlyktor längs kajerna och speglingar i vattnet. Kvar som förut: det yttre lagret bortom stränderna (Beckholmen, Söders östra del bortom 280 m) är vertexfärg.

Kostnaden (headless Chrome på M3 Max, testservern; `GPUTID=0`, två körningar före och två efter):

| | Före | Efter |
|---|---|---|
| Kulissen över nätet (brotli som Vercel) | 8,7 MB: near.glb 3,2, backdrop.glb 4,5, ljuskartor 0,9 | 15,6 MB: near.glb 7,5, backdrop.glb 4,4, ljuskartor 3,1, atlas 0,5 |
| Trianglar i närlagret | 694 000 i 24 delar | 1 157 000 i 44 delar (1 198 träd, 1 751 lyktor) |
| Färjan, `serieMs` (CPU och GPU efter varandra) | 4,1 och 4,1 ms | 4,4 och 4,5 ms |
| Färjan, CPU p50, ritanrop | 3,8 till 4,0 ms, 113 | 4,2 ms, 127 |
| Skeppsholmens brygga, `serieMs` | 4,7 och 4,6 ms | 5,1 ms (6,7 före gränstestet för hålet) |
| Skeppsholmens brygga, CPU p50, ritanrop | 3,7 till 3,9 ms, 93 | 3,4 till 3,9 ms, 105 |
| GPU-minne på Skeppsholmen | 764 till 770 MB | 794 till 807 MB |

Kulissen laddas efter titeln (`boot.js`), så de 7 MB till väntar inte titeln, men på 4G (9 Mbit/s) kommer närlagret cirka 6 s senare än förut.

`web/scripts/kuliss_bilder.mjs` tar bilder från fasta vyer (kameran fäst med `__game.pinCam`), dag och kväll: från färjan som Kims bild, rakt mot Stadsgården, från Slussens brygga åt öster och väster, mot Blasieholmen, och från Skeppsholmens brygga mot Djurgården och Södermalm. `web/scripts/fart.mjs` har `brygga` (Skeppsholmens brygga, kameran fäst mot Djurgården), färjans mätning med kameran fäst mot kulissen och `GPUTID=0`.

## Gröna Lund

Kim 2026-12-14, med en bild från färjan (`blender/cache/artefakter/kim_farjan_grona_lund.png`): "gör om gröna lund så att det ser ut som gröna lund". Förut var parken det som närlagret gör av OSM:s hus: attraktionernas fotavtryck uppdragna till taggen `height` som släta pastellfärgade cylindrar och lådor, bakom en rad femvåningshus i Gamla stans färger.

### Källorna och året

Bilden gäller **säsongen 2026**. Lästa 2026-12-14:

| Källa | Slag | Vad den bär |
|---|---|---|
| gronalund.com, en sida per attraktion | primär | höjd, längd, fart, tillverkare, premiärår; att Vilda Musen är stängd 2026 |
| Wikipedia på svenska och engelska | sekundär | Jetlines rivning, Vilda Musens flytt, Fritt Falls tornhöjd, Ikaros fallhöjd, pariserhjulet |
| OpenStreetMap genom Overpass, 2026-12-14 21:14 UTC (ODbL) | primär för läget | attraktionernas platser, banornas plan, husen, bryggorna: `tools/backdrop/gronalund_data.json` (frågan står överst i `build_gronalund.py`) |
| Foton ur Wikimedia Commons (tabellen sist) | förlaga | form, färg och det som är mätt i bild; fotona ligger inte i repot |

Tre saker som lätt blir fel och som inte är byggda: **Jetline** (stängd 25 juni 2023, permanent 14 juni 2024, riven vintern 2025 till 2026; sv.wikipedia, som i sin tur har Aftonbladet 2025-11-07), **Vilda Musen** (gronalund.com: "håller stängt under 2026"; en.wikipedia: nedmonterad 2025 för rivningen av Jetline, åter 2027 som Vildare Musen på ny plats) och **pariserhjulet** (1967 till 2006; sv.wikipedia, listan över tidigare åkattraktioner). Fotot från Kastellholmen 2024 visar Jetline; fotot från april 2026 visar parken utan den.

### Vad som är byggt

| Attraktion | Mått (källa) | Form och färg (källa) | Plats | Förenklat eller påhittat |
|---|---|---|---|---|
| Eclipse | 121 m till toppen, 8 m kedjor, 24 åkande (gronalund.com; OSM `height` 121) | ljust fackverkstorn 4,6 m brett, förgylld glob av band, spira, mast och vimpel (fotona 2024 och 2026) | OSM väg 877287650 | Mätt i bild mot de 121 m: fackverket slutar vid 92 m, globen 94 till 103 m, spiran till 110 m. Parken anger åkhöjden 95 m, vilket inte går ihop med fotot; stjärnan i modellen stannar vid 86 m, under kragen. Tolv armar med 24 stolar |
| Fritt Fall | fallet 80 m (gronalund.com; OSM `height` 80), tornet 100 m (sv.wikipedia) | vitt torn med skena på två sidor, sexkantigt huvud, trumma och mast (fotona) | OSM väg 1122922291 | Mätt i bild: huvudet 77 till 82 m, trumman till 87 m, mastens topp cirka 105 m, alltså 5 m över Wikipedias siffra. Gondolerna är lådor |
| Ikaros | 95 m med en sol på toppen (gronalund.com), fallet 76 m (sv.wikipedia) | grått fackverkstorn med maskinhus och förgylld sol (fotona) | OSM väg 1122930534 | Solens sexton flammor är ögonmått; de två gondolerna är en del |
| Katapulten | 55 m (gronalund.com; OSM `height` 55) | vitt fyrkantigt torn, gult fackverk runt från cirka 14 till 42 m (mätt i bild), vitt huvud med två vimplar | OSM väg 1122927971 | Sätesringen är en låda |
| Insane | 35,5 m, 250 m bana (gronalund.com) | violetta ben och balkar som en hög port sedd från kortsidan, vit hissmast, vit räls vikt fram och tillbaka (fotona) | OSM väg 1312875532, en rak linje på 32,5 m | Vecken är raka sträckor med halvcirklar i ändarna, de riktiga dyker och rullar; 203 m räls i modellen; två vagnar som hålls upprätta |
| Monster | 34 m, 700 m, 90 km/h, de åkande hänger under rälsen (gronalund.com) | mörk räls på tjocka grå pelare; liften klättrar västerut till toppen vid vattnet intill färjebryggan (fotona 2024) | planen ur OSM:s vägar (578 m) | **Profilen är egen**, läst ur fotona och OSM:s `layer`: liften till 34 m, sedan backar på 16 till 24 m. Inversionerna är inte byggda, rälsen står upprätt hela vägen. 620 m och 17 pelare i modellen |
| Kvasten | 20 m, 400 m, 55 km/h (gronalund.com) | mörkröd räls på ljusa pelare (fotona) | planen ur OSM (365 m) | Profilen läst ur `layer` 0, 1 och 2; 19,3 m i modellen |
| Twister | 15 m över vattnet som högst, 480 m, trä (gronalund.com) | vit träställning på kajen med banan ovanpå (fotona) | planen ur OSM (461 m) | Profilen läst ur `layer`; ställningen är ett glest fackverk; 14,8 m i modellen |
| Kättingflygaren | 12 m, 44 åkande (gronalund.com: "du svävar över vattnet") | baldakin randig i blekgult och grönt över en målad pelare, på egen brygga (fotot från Kastellholmen) | OSM väg 116067382 | 16 stolar i stället för 44 |
| Kajen | tornen 21,5 m (mätt i bild) | två vita torn med gröna spetsar, klotlyktor på vita stolpar, mörkgröna flaggor (fotot från Kastellholmen) | tornens platser mätta i bild mot OSM:s hus | Ljusslingorna mellan stolparna är påhittade |
| Skylten GRÖNA LUND | | | på kajen söder om Kättingflygaren, vänd mot vattnet | **Påhittad.** Inget av fotona visar en skylt med parkens namn mot vattnet. Egna blockbokstäver, 3,6 m höga, gräddvita på en mörkgrön tavla; parkens logotyp och grafik är inte kopierade. `SIGN = False` i `build_gronalund.py` tar bort den |

Inte byggt: det låga inne i parken (Lyktan, Lilla Pariserhjulet, Pop-Expressen, Flygande Mattan, Tekopparna med flera) och scenernas riggar. Bedömningen att de inte bär silhuetten från vattnet är gjord i fotona, inte mätt. Parkens hus står kvar i närlagret men låga (en våning under 250 m², annars två, där OSM inget säger) och i parkens färger i stället för Gamla stans; åtta hus har fått det utseende fotona visar (`HOUSE_TAGS`). Kullen med träd bakom parken i fotona är hus i spelet, som förut.

### Vägen: egen lätt modell bredvid närlagret

Närlagret behåller marken, träden och husen. Attraktionerna är en egen modell, `gronalund.glb`, som `backdrop.js` lägger i kulissens grupp (`web/src/gronalund.js`). Skälen:

- Fackverk och räls får ingen plats i närlagrets ljuskartor, som är gjorda för väggar och tak sedda ovanifrån. Modellen bär ljuset per hörn i stället (solen och himlen som det yttre lagret räknar dem, utan skuggor: attraktionerna står över allt runt dem; alfa är himlens andel, så kvällen dämpar den som resten av kulissen).
- Rörelsen kräver en matris per del, och närlagret är en primitiv per ruta.
- Resten av kulissen rörs så lite som möjligt: bara rutan `n4_0` är ombyggd (nedan).

Ett nät, ett ritanrop: 15 130 trianglar, 149 kB. TEXCOORD_0 bär delens nummer och nattljusets nummer. `?tivoli=0` stänger av parken, `?tivolitid=<s>` håller attraktionernas klocka stilla för bilder.

### Rörelsen

Arton delar flyttas i hörnprogrammet av en matris var (`uPart`), uträknade en gång per bildruta och bara när nätet ritas (`onBeforeRender`). Inga skelett.

| Del | Rörelse |
|---|---|
| Eclipses stjärna | snurrar, stiger och sjunker, 100 s per tur |
| Fritt Falls två gondoler | lyfts och faller, 62 s, en halv tur isär |
| Ikaros, Katapulten | lyfts och faller, 70 och 48 s |
| Monster, Kvasten, Twister | ett tåg var längs banan, varvet 61, 52 och 50 s, långsamt över krönen och fort i sänkorna |
| Insane | två vagnar ner genom vecken, 40 s |
| Kättingflygaren | snurrar med baldakinen lutad 7 grader |

Tiderna är valda för ögat, inte hämtade ur en källa.

### Kvällen

Varje del har ett eget sken (`GLOW`) som tänds med öns lyktor: tornen varmt som i strålkastare, Katapulten blå, solen och globen i guld, skylten varm. 603 lampor längs banorna, på tornen, i kajens slingor och under skylten ritas som punkter i ett additivt ritanrop, tänds en och en och fladdrar svagt; om dagen ritas de inte alls. Förlagan är två nattfoton från Södermalm i mars 2018 (belysta torn, blå Katapulten, Twister tecknad i varma lampor, ljus längs kajen). De är tagna före Monster och med Jetline kvar: lampornas färger per attraktion 2026 är inte belagda.

### Närlagret: bara en ruta ombyggd

Cycles-bakningen går inte att upprepa bit för bit: en ny bakning ger nytt brus i varje rutas ljuskarta (medel 0,05 till 1,1 nivåer, p99 2 till 8) och i bladens och bergens ljus per hörn (upp till 18 av 255). För att resten av kulissen ska vara densamma har `build_near.py pack` ett läge som behåller rutor: `KEEP=<kopia av förra bygget med dump/> REBUILT=n4_0`. De 43 behållna rutorna får förra byggets ljuskartor och ljus per hörn, och varje triangel paras mot förra bygget; bygget stannar om en behållen ruta ändrats.

Kontrollen (`web/scripts/near_dump.mjs` och `tools/backdrop/near_same.py`, som jämför de packade filerna triangel för triangel som lagrade heltal: läge, uv0, uv1, färg): **43 rutor lika i varje triangel, 1 113 691 trianglar**; 43 av 44 ljuskartor byte för byte lika; `backdrop.glb` och atlasen byte för byte lika. Bara `n4_0` skiljer: 43 308 trianglar blev 27 420 när attraktionernas lådor försvann och husen blev låga.

### Referensfotona

Bara förlagor, inte i repot (kopior i worktreets `blender/cache/gronalund/referens/` med `kallor.json`).

| Foto (Wikimedia Commons) | Fotograf, licens | Datum | Använt till |
|---|---|---|---|
| "Gröna Lund, 11 augusti 2024.jpg" | Pellesten, CC BY 4.0 | 2024-08-11 | vyn från Kastellholmen: silhuetten, måtten i bild, kajen. Jetline står kvar i den |
| "Gröna Lund - 20260417 - 13.jpg" | AleWi, CC BY-SA 4.0 | 2026-04-17 | läget 2026 |
| "Gröna Lund and Djurgården ferry.jpg" | OleNeitzel, CC BY 4.0 | 2024-07-04 | sedd från vattnet, entrésidan |
| "Gröna Lund Stockholm night from Söderbergs trappor (39057119560).jpg" | chas B, CC BY 2.0 | 2018-03-17 | kvällen |
| "... Live Composite - night view from Söderbergs trappor with passing aircraft (25994793947).jpg" | chas B, CC BY 2.0 | 2018-03-17 | kvällen |
