# Hela Gamla stan: Blender i delar, ljuskartor och komprimering (2026-10-29)

Kartan och kontrollerna står i `docs/stan-karta.md`, strömningen i spelet i `docs/stan-stromning.md`.

Märkning: **mätt** (min körning), **räknat**, **sett** (jag har tittat på bilden), **inte provat**.

## Kedjan

```
python3 -I tools/slice/build_city.py                 # kartan: city.json, nav.png, blender/cache/city_plan.json (30 s)
python3 -I tools/slice/build_city_tiles.py all       # alla delar i Blender, en i taget, gltfpack, WebP, manifest.json
python3 -I tools/slice/build_silhouette.py           # silhuetten (1 s)
```

`build_city_tiles.py` tar delarna närmast starten först, loggar tiden per del i `blender/cache/city/build_log.jsonl` och tar `--skip-built` (bygg bara det som saknas), `--post-only` (bara komprimeringen och manifestet, utan Blender) och en lista med del-id i stället för `all`. En del byggs om för sig med `blender -b -P blender/city_build.py -- --tile t-2_0`.

## En del i Blender (`blender/city_build.py`)

Skriptet återanvänder provsträckans byggare (`blender/level_slice.py`, som i sin tur kör piloten `blender/pilot_gamla_stan.py`) genom import och byter ut provsträckans nivåfil mot delens bit av staden. Samma hus, material, nivåer och bakning som i provsträckan, med de här skillnaderna, alla med avsikt:

- **Husen** kommer ur planen (rå OSM med relationer och genomgångar), inte ur pilotens geojson. Kulören per hus kommer också ur planen, så att samma hus har samma färg i alla delar och i silhuetten.
- **Grannarna kastar skugga.** Utan dem fick en dels mark och fasader ingen skugga från husen i grannrutan, och ljuset hoppade vid varje delkant. Husen inom 45 m runt delen byggs som enkla block upp till takfoten och halva taket, med marken runt omkring, bara för bakningen och aldrig exporterade. Solen står 29° upp, så ett 16 m högt hus kastar cirka 30 m skugga (räknat).
- **En ljussättning, sol.** Provsträckan bakade också mulet ljus för fotofasaden. I staden visas fotofasaden (bara i de fyra delarna med provsträckans 31 fotoväggar) i samma sol, och alla andra hus är puts i båda lägena.
- **Ljuskartornas täthet** är 10 px/m på marken och fasaderna under 5 m (provsträckan 20), 10 px/m i rummen (12) och 4 px/m i mellannivån. Atlaserna fylls ändå bara till cirka 30 %. De laddade delarnas ljuskartor tar därför cirka 440 MB grafikminne i snitt (räknat ur manifestet, se `docs/stan-stromning.md`).
- **Kajkanten:** en granitvägg från gatan 1,6 m ner mot vattnet längs kajkanten, utan ljuskarta. Vattnet är ett plan i spelet.
- **Stortorgsbrunnen** byggs med pilotens modell i den del den står i.
- **Möblernas ljus** bakas in i vertexfärgerna som i provsträckan. Färgerna delas med 99,9-percentilen av sitt största värde (lampskärmarna går upp till cirka 80) och klipps där, så att de ryms i [0, 1] efter gltfpack. Faktorn står i nodens extras som `vc_scale`.
- **Ut:** GLB med extras per nod: `variant` (puts eller foto), `lm` (ljuskartorna som en lista med lighting, variant och fil) och `vc_scale`. Ljuskartorna sparas som float16 i `.npy`.

## Komprimering (`tools/slice/build_city_tiles.py`)

- **Geometrin:** gltfpack 1.3.0 genom `npx` med fast version, `-cc -ce ext -kn -km -ke -tr -vp 14 -vtf -kv -vc 16`. Meshopt-komprimering (EXT_meshopt_compression), positioner kvantiserade till 14 bitar, färger till 16 bitar, nodnamn, material och extras kvar, bilderna som referenser.
- **Texturkoordinaterna är flyttal.** gltfpack kvantiserar alla UV-kanaler i en primitiv med samma intervall. Ljuskartans UV ligger i [0, 1] men texturens UV i meter delat med rutans storlek, upp till 180, så ljuskartan fick 0,011 per steg, ungefär 11 texlar i en karta på 1024 px (mätt på `t-2_0` med en markör som höll kvar TEXCOORD_1). Det går inte att använda. Flyttal gör GLB:n cirka dubbelt så stor: `t-2_0` blev 4,8 MB mot 2,2 MB (mätt). Utan `-kv` slänger gltfpack TEXCOORD_1 helt, eftersom ingen glTF-textur använder den.
- **Ljuskartorna:** 8 bitar som WebP (kvalitet 90). Värdet är irradians delad med en skala och sRGB-kodad. Skalan är 99,9-percentilen av den ljusaste kanalen per karta och står i manifestet. Spelet lägger texturen som `SRGBColorSpace`, så grafikkortet avkodar den, och ljuskartans intensitet blir π · albedo_scale · skala. Det är "8 bitar med avkodning", men avkodningen sker i hårdvaran och inte i en egen shader. RGBM behövdes inte: sRGB-kurvan ger cirka 0,03 % av skalan per steg i mörkret och cirka 1 % i det ljusaste (räknat). Felet efter WebP och 8 bitar mäts per karta i manifestet (`mean_rel_err`).
- **Texturerna** är provsträckans WebP i `city/tex/` och `city/phototex/`, delade av alla delar (en kopia i grafikminnet).

## Mätt per del och för hela ön

| | Värde (mätt) |
|---|---|
| Delar | 112 (64 m), alla byggda |
| Blendertid, alla delar efter varandra | 16 min (1 000 s med komprimeringen), längst 39 s (`t-2_0`, provsträckans tätaste del med båda fasaderna och 7 rum) |
| Misslyckade | 1 (`t4_0` kraschade i Blender utan felmeddelande efter grannblocken, gick igenom på andra försöket) |
| Trianglar, hela ön | 7,7 miljoner, som mest 377 000 i en del |
| GLB före gltfpack | 481 MB |
| GLB efter gltfpack | 110 MB (4,4 gånger mindre), som mest 4,9 MB i en del |
| Ljuskartor, WebP | 30,8 MB, 435 kartor, högst 2048 px |
| Ljuskartornas fel efter 8 bitar och WebP | median 5,7 % av värdet per texel (texlar över 2 % av skalan), som mest 9,7 % i en karta; 0,08 % av texlarna klipps över skalan (median per karta) |
| Silhuetten | 181 kB, 24 551 trianglar |
| `city.json`, `nav.png`, `manifest.json` | 1,1 MB, 194 kB, 168 kB |
| Delade texturer | 0,9 MB (`tex/`) och 0,8 MB (`phototex/`) |
| **Hela ön på disk** | **139 MB, 589 filer** |

Ljuskartorna var först upp till 4096 px (Slottets kvarter). När en sådan laddades upp stod grafikkortet still i cirka 110 ms, samma ställe i två promenader (mätt, `docs/stan-stromning.md`). Nu skalas de ner till 2048 px i komprimeringen, och Slottets fasader har halva tätheten.

**Sett:** delen `t-2_0` från spelets gamla kamera, från Resident Evil 4-höjden och inifrån Brunos Bildverkstad innan resten byggdes, sedan tio platser över ön och 16 bildrutor från en promenad på 1 500 m (`docs/stan-stromning.md`). Inga skarvar i ljuset syns vid delkanterna efter grannblocken. Före grannblocken byggdes bara den första delen, och skarvarna har jag inte sett, bara räknat ut.

## Kör om en del och titta på den

```
blender -b -P blender/city_build.py -- --tile t-2_0      # 40 s för den tyngsta
python3 -I tools/slice/build_city_tiles.py t-2_0 --post-only
cd web && npx vite --host 127.0.0.1 --port 5192 --strictPort
node tools/slice/city_shots.mjs vasterlanggatan          # bilden i scratchpad, se docs/stan-stromning.md
```

## Öppet

- Över 5 m har fasaderna ingen ljuskarta (provsträckans nivå "hi"), bara realtidsljus utan skuggor. Med provsträckans kamera syntes de aldrig. Resident Evil 4-kameran ser dem: de blir jämnt ljusa men har inga skuggor. Jag har sett det i bildrutorna, och det är inte rättat.
- Ingen KTX2. Texturerna är få och delade (cirka 2 MB), så det är ljuskartorna och geometrin som väger.
- Genomgångarna är öppna hela vägen upp genom huset, utan valv.

## Junotäppan och Storkyrkoskolans gård (2026-11-21)

Kim: "du måste fixa junotäppan och hela storkyrkoskoleområdet, det ser helt fel ut". Gården var gatsten i ett med Prästgatan, ett öppet torg på cirka 2 000 m² utan murar, träd eller lekplats, och skolan var ett vanligt hus med skyltfönster och hängskylt. Nu byggs den ur en beskrivning, med källorna i modulens huvud (OSM, Lantmäteriet, Mapillary, Commons):

```
python3 -I tools/slice/junotappan.py                 # blender/cache/junotappan.json: gården, nivåerna, murarna, grindarna, trapporna, träden, lekplatsen
python3 -I tools/terrain/build_terrain.py            # lekplatsen (10,8 m) och terrassen (12,5 m) var för sig, steget vid muren en ruta brett
python3 -I tools/terrain/house_levels.py             # terrain_houses.json: husens nivåer var för sig, efter varje build_terrain.py (docs/skyltar-figurer.md)
python3 -I tools/slice/junotappan_nav.py             # blender/cache/junotappan_nav.json, en sond i mesh_nav-formatet
python3 -I tools/slice/apply_mesh_nav.py blender/cache/junotappan_nav.json web/public/assets/city --add
python3 -I tools/phototex/city_tiles.py t1_2,t0_2,t1_3,t1_1 --assets blender/cache/juno_stage --cache blender/cache/juno_city
python3 -I tools/slice/swap_tiles.py blender/cache/juno_stage t1_2,t0_2,t1_3,t1_1
python3 -I tools/dressing/build_dressing.py          # efter att de nya råa delarna kopierats till blender/cache/city/<del>/
python3 -I tools/dressing/pipes_off_signs.py         # stuprör tvärs över en skyltplåt tas bort; efter build_dressing.py och efter build_signs.py
```

- **Landmärken** i `blender/landmarks/junotappan.py`: `junotappan` (murar, räcken, grindstolpar, stödmuren och trapporna, rabatten, klätterställning, gungor, sandlåda, bord), `junotappan-trad` (tolv träd, bakas hela med full ljuskarta) och `storkyrkoskolan` (ersätter OSM way 442728133: vita delen med loggia och kolonner, gula delen med entrén och urtornet).
- **Absoluta höjder:** gårdens delar byggs i meter över kajerna och flyttas ner med det lyft spelets shader lägger på (terrain.js), så att en mur står på gatan och håller terrassen. Terrängen måste därför byggas före delarna.
- **Navet:** murarna, stödmuren, trappornas vangar, stammarna och klätterställningen läggs på som ett tredje mesh_nav-pass (`pass_tools` i city.json). Om `build_city.py` körs om måste passet köras igen.
- **Gissat:** grindarnas bredd, trappornas läge, trädens platser och lekplatsens utrustning. Skolans våningshöjder och delning läses ur tre foton, inte uppmätta.
- **Väggen i klassrummet (rättad 2026-11-22).** Skolan byggs som två delar, vit och gul, och `facade()` byggde en vägg längs delningen från marken till takfoten. Delningen går tvärs genom klassrummet där radion ligger, 8 m från radion: rummet såg ut att ta slut där, öppningen till kapprummet låg bakom väggen, hon gick rakt igenom den (den finns inte i navet) och kameran fick inte följa efter (Kim: "det är svårt att komma ut ur radiorummet"). Nu börjar väggen vid den gula delens tak (13,8 m), där den vita delen reser sig över den. Mätt längs vägen från radion ut på gatan: hon syntes inte i 146 av 368 bildrutor före (104 av dem bakom den väggen), 7 efter (kameran i öppningens smyg när hon svänger runt hörnet). Bilder i `blender/cache/skoldorr/`. Delen `t1_2` byggd om och bytt in med `python3 -I tools/phototex/city_tiles.py t1_2 --assets blender/cache/skolvagg/stage --cache blender/cache/skolvagg/city` och `python3 -I tools/slice/swap_tiles.py blender/cache/skolvagg/stage t1_2`; den råa delen kopierad till `blender/cache/city/t1_2/`.

## Tunnelbanan Gamla stan och Munkbroleden (2026-12-01)

Kim: "det ligger ett stort hus där munkbroleden nu ligger". Huset var OSM way 23745132, `building=roof` (taket över tunnelbanestationens plattformar), rest som ett 150 m långt hus. `build_city.py` tar inte längre med tak som hus, och stationen står där som landmärket `tunnelbanan`, stängd, med tre uppgångar på OSM:s platser. Källor, vad som byggdes, kedjan och avvikelserna står i `docs/tunnelbanan.md`. Allt i ordning:

```
tools/slice/tunnelbanan_bygg.sh          # planen, terrängen, navet, asfalten, sex delar, trottoarer, gatuliv, skyltar, silhuett (3 min)
```

- **Landmärke utan OSM-hus:** `landmarks.py` har `ground_cuts()` (delbygget lägger ingen gata där landmärket har egen mark) och `occluder_blocks()` (grannarnas bakning får stationens skugga, eftersom den inte finns bland planens hus).
- **Absoluta höjder som Junotäppan**, och terrängen formas under stationen (`build_terrain.py` `apply_station`): delbygget kastar det som ligger under marken.
- **Navet:** fjärde passet i `mesh_nav.pass_tools` (`tools/slice/tunnelbanan_nav.py`). Om `build_city.py` körs om måste passen köras igen.
- **Efter varje ombyggnad av delar:** `python3 -I tools/slice/manifest_totals.py` räknar om manifestets summor (`swap_tiles.py` lämnar dem).

## Tavlor i dörröppningarna (2026-11-22)

`Layout.fits` i `tools/slice/build_level.py` släppte tavlor och speglar förbi spärrzonerna: rummets kant går rakt över öppningen i mellanväggen och väggplatserna sorteras med den närmaste öppningen först, så i 44 av 100 rum hängde en tavla (1,15 till 2,4 m upp) eller en spegel mitt i öppningen mellan främre och bakre rummet, i skolan över 1,2 av öppningens 1,4 m. Hon gick igenom dem. Nu prövas spärrzonerna först för allt. `python3 -I tools/slice/drop_hung_in_openings.py [stadens mapp]` tar samma regel på det som redan är byggt: 52 tavlor och speglar ur `city.json` och ur 27 delars möbelmesh (`tools/slice/glb_drop_boxes.mjs` skriver bara om indexströmmen, med meshoptimizer 0.22.0 som utvecklingsberoende i `web/`), och en tavla över köksdörren på Skeppsholmen. Möblerna har ingen ljuskarta, så det är vad en ombyggnad med den nya regeln skulle rita, utom tavlornas svaga skugga i de bakade väggarna. En andra körning hittar inget.
