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
