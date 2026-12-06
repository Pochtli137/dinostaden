# Mer fotorealistiskt och mer Gamla stan (2026-11-20)

Kim 2026-11-20: "gör spelet mer fotorealistiskt. och mer saker som får det att se mer som gamla stan, blommor och skyltar och lampor och mer texturer rent allmänt."

## Vad som gjordes

| Del | Fil | Vad |
|---|---|---|
| Himmel | `web/src/look.js` `makeSky` | En kupol i skärmfärger: sommarblått i zenit, ljusare nedåt, dimmans färg vid horisonten, moln och solens sken. Förut var himlen enfärgat beige. Mörknar med skymningen (`dusk.k`). `?himmel=0` ger den gamla. |
| Speglingar | `look.js` `skyEnv` | Bakningens himmel (Blenders zenit- och horisontstrålning ur manifestet) med mark och en ring av fasader upp till 52°, som PMREM. Glas och vatten speglar den i stället för RoomEnvironment (ett vitt rum). Figurerna har kvar sitt. |
| Rum bakom fönstren | `look.js` `WINDOW_GLSL`, `level.js` `glassMaterial` | Interior mapping: varje ruta har ett rum bakom sig, 3,2 m brett, en våning högt och 3 till 6,5 m djupt, med väggar, golv och tak i egna färger, en tavla på bakväggen i vissa rum och rullgardin i var fjärde. Under 2,7 m är det upplysta butiker. Glaset speglar efter Schlick (F0 0,04), och varje ruta lutar lite åt sitt håll som gammalt glas. |
| Vittring | `look.js` `WEATHER_GLSL`, `level.js` `addDitherHole`, `city.js` `WEATHER_KIND` | I albedot på puts, rustik, sockel, sten och list, efter husets färg: äldre och nyare färglager några meter stora, lagade fläckar, grov puts belyst ovanifrån, fukt och stänk upp till en meter och sotränder från lister och fönsterbleck. Gatstenen får fläckar av fukt och damm. Ljuset kommer fortfarande bara ur ljuskartorna, så allt nytt ligger i albedot. `?vittring=0` stänger av. |
| Efterbehandling | `look.js` `Post` | Bloom på det nästan vita (lyktor i skymning, sol i glas), lätt S-kurva och mättnad, kalla skuggor och varma högdagrar, vinjett och korn. Scenen ritas till ett mål som håller samma skärmbild som skärmen hade fått (tonmappad och sRGB-kodad av materialen, som three gör för ett XR-mål), så att dimman, himlen och skymningen behåller sina inställda värden. `?post=0` stänger av. |
| Gatuliv | `web/src/dressing.js`, `tools/dressing/build_dressing.py`, `city/dressing.json` | Fönsterlådor med pelargoner, petunior och murgröna (1 316), krukor vid butiksdörrarna (117), stockrosor i gränderna (205 grupper), stuprör där två hus möts (505), hängande skyltar på smidesarmar med butikernas riktiga namn (233) och väggarmatur där en gata saknat lykta i 16 m (721, utöver de 439 som fanns). `?gatuliv=0` stänger av. |

## Hur gatulivet placeras och belyses

- **Fönsterlådorna sitter under riktiga fönster.** Skriptet läser glasrutorna ur de okomprimerade delarna som Blender byggde (`blender/cache/city/<del>/<del>.glb`), slår ihop rutor som ligger i samma plan inom 0,12 m till fönster och behåller de som är 0,45 till 2,6 m breda och 0,7 till 3,2 m höga. Ett hus av fem har lådor på en hel våning, och 2,5 % av övriga fönster har en låda. Utåt är den sida där gatan ligger (gångbara ytan i `city.json`, jämn–udda-regeln över 113 ringar).
- **Ljuset kommer ur bakningen.** För varje sak slås väggen bakom upp i delens ljuskarta: närmaste triangel i samma plan, dess andra UV, texeln sRGB-avkodad gånger kartans skala och putsens albedoskala 1,38. Medianen över sju punkter runt fästet, svarta texlar (ytor bakningen aldrig såg) räknas inte. Saken får det som vertexfärg, så en låda i skuggan av en gränd är lika mörk som gränden. Mätt: 1 659 av 3 097 fästen fick ljus ur en ljuskarta.
- **Där väggen saknar ljuskarta** (noder vars bakning inte finns i manifestet, till exempel `k0`) lyser spelet väggen med sol och himmel i realtid utan skuggor från husen. Saken får då samma ljus för sin väggs normal: (sol · cos + halvsfär) / π. Det gällde 1 438 fästen.
- **Skymningen** mörkar sakerna som den mörkar ljuskartorna (`DUSK.LIGHTMAP`). De nya lyktornas glas tänds med öns egna (`lanternUniforms` ur `dusk.js`) och släcks av strömavbrottet.
- **Ritning:** en sammanslagen mesh per material och del (massivt, växter, skyltar, lyktglas), byggd första gången delen visas, högst en del per bildruta, och visad och dold med delen. Materialen går genom `addDitherHole`, så de lyfts på backarna som väggarna och skärs bort med fasaden när hon går in i ett hus.

## Domare

- **Bilder före och efter** från fasta platser: `node src/tests/vyer.mjs` (`TAG=namn`, `VY=plats,...`, `VIEWS='[[namn,x,z,riktning]]'` för egna platser). Bilderna ligger i `blender/cache/vy_<tag>_<plats>.png`. Före: `vy_fore_*`.
- **Vittringen mätt A/B** på Stortorget (`?vittring=0` mot på): medelskillnad 2 nivåer av 255 i första försöket, alltså osynlig. Efter förstärkningen och efter att den lagts på övervåningarnas noder utan ljuskarta (de fick den inte först) syns fläckar och fuktrand.
- **Testerna:** smoke 16 av 16, dörr 11 av 11, ihop 52 av 52 i andra körningen (den första föll på uppdragsboten, som stod 28 s mot en vägg vid helikoptern). Bildtiden under ihops promenad: p99 16,8 ms, max 50,1 ms, 9 rutor över 33 ms och 1 på minst 50 ms, CPU p95 11,1 ms.

## Overifierat och öppet

- Ingen människa har sett det i spelet. Mobil, Safari och Firefox är inte provade. Efterbehandlingen kostar en extra helskärmspass plus bloom, vilket inte är mätt på en svag GPU.
- Krukorna och stockrosorna är inga hinder: hon och dinosaurierna går igenom dem.
- Vita rutor i en del fönster är dörrmaterialet (luckor från Blender-bygget) och inte glaset.
- Hjältinnan stod till midjan på Skeppsbron: vattenplanet lyftes av backarna och lutade upp genom de låga gatorna. Lagat samma kväll (`terrSkip` på vattnet).

## Den större versionen

Fototexturen bär mest. `docs/stan-utseende.md` räknar med att en egen promenad med 360-kamera längs alla gator ger fototextur på nästan hela gatuplanet på tre morgnar, med kedjan som redan finns i `tools/phototex/`. Den slår allt i albedot.
