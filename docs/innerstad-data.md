# Innerstaden, spår data (steg 1)

Källorna för hela innerstaden, hämtade så att de går att hämta om, plus världens rutnät och sammanställningen per block och bit som spåren motor och bygge läser. Specen är `docs/innerstaden.md`. Läget 2027-01-01: allt i steg 1 finns på disk och `tools/innerstad/verify.py` går igenom. Mätt och härlett hålls isär: det som står under "Domarna" är utskrifter, det som står under "Overifierat" är inte prövat.

## Vad som finns

Koden ligger i `tools/innerstad/` (i git). Datan ligger i `src_assets/innerstad/` (gitignorerat, delat mellan arbetsträden genom länken), 827 MB.

| Var | Vad | Storlek |
|---|---|---|
| `osm/districts.json` | De 20 stadsdelarnas relationer med geometri (Overpass `out geom`) | 115 kB |
| `osm/cells/cell_<bx>_<bz>.json`, `index.json` | All OSM per cell (ett block, 1 024 m), 76 celler: 439 676 noder, 80 158 linjer, 3 924 relationer | 147 MB |
| `osm/extract/Stockholm.osm.gz` | BBBikes utdrag av Stockholm, orört | 119 MB |
| `osm/cells_extract/` | Alla 76 celler skurna ur utdraget (för jämförelsen) | 109 MB |
| `osm/extract_vs_overpass.json` | Utdraget mot Overpass i de 28 celler som båda gav | 12 kB |
| `osm/overpass_counts.json` | Overpass egna antal per stadsdel och för unionen | 4 kB |
| `osm/derived/water.json`, `buildings.json`, `counts.json` | Vattnets ytor, husens sammanställning, antalen | 8 MB |
| `hojd/mapterhorn/16_<x>_<y>.webp` | 875 Terrarium-rutor, z16 | 47 MB |
| `hojd/block_<bx>_<bz>.npy`, `index.json` | Höjder i ramen, 1 m, 76 block (79,8 miljoner värden) | 304 MB |
| `world.json`, `world_compact.json` | Sammanställningen per block och bit | 1,6 MB, 259 kB |
| `vagnat/block_<bx>_<bz>.json`, `index.json` | Vägnätet som graf per block, 76 filer | 34 MB |
| `karta/tackning.png`, `ring1.png`, `ring2.png` | Kartan över täckningen och två närbilder | 3 MB |

Området: de 20 stadsdelarnas union är 45,47 km² (innanför tullarna 22,27 km²), med 300 m marginal 55,56 km². Det rör 76 block, i rutan block x −6..5 och z −6..2 (108 block, 32 av dem är inte hämtade). I de hämtade cellerna finns 18 272 hus, 38 512 highway-linjer och 6 756 trädnoder; i stadsdelarna 11 832 hus, 27 054 highway-linjer och 5 051 träd.

## Köra om

```
python3 -I tools/innerstad/fetch_osm.py --districts   # stadsdelarnas gränser
python3 -I tools/innerstad/fetch_osm.py               # cellerna genom Overpass, en i taget, går att återuppta
python3 -I tools/innerstad/fetch_extract.py           # fyller de celler Overpass inte gav, ur ett nedladdat utdrag
python3 -I tools/innerstad/fetch_osm.py --counts      # Overpass egna antal (domaren)
python3 -I tools/innerstad/hojd.py                    # höjdrutorna och blocken
python3 -I tools/innerstad/build_world.py             # world.json, vattnet, husen, antalen
python3 -I tools/innerstad/build_roads.py             # vägnätet
python3 -I tools/innerstad/karta.py                   # kartan (--box X0 Z0 X1 Z1 --scale M --name N för en närbild)
python3 -I tools/innerstad/verify.py                  # alla kontroller ur filerna på disk, slutar med fel om någon faller
```

Stegen efter hämtningarna går på sekunder (`build_world.py` 5 s, `build_roads.py` 8 s, mätt). Hämtad data är otillförlitlig: den tolkas (JSON, expat, Pillow), ingenting ur den körs.

## Hur det hämtades

**OSM genom Overpass, och när Overpass vägrade.** `fetch_osm.py` frågar en cell i taget (`node(b); way(b); rel(b);` och alla noder i de linjerna, `out body`), med generisk User-Agent, paus mellan frågorna och väntan som växer vid 429, 502, 503 och 504. overpass-api.de gav 20 celler och svarade sedan 429 och därefter "Connection refused" på hela värden. overpass.private.coffee svarade 504 ("too busy") även på en liten fråga. overpass.openstreetmap.fr gav 8 celler och vägrade sedan också anslutningen. Jag slutade fråga. Varför de vägrade är inte fastställt; min gissning är att helcellsfrågorna (1 till 9 MB per svar) slog i en gräns per adress.

De återstående 48 cellerna är skurna ur BBBikes veckoutdrag av Stockholm (`https://download.bbbike.org/osm/bbbike/Stockholm/Stockholm.osm.gz`, en hämtning, 119 MB, ändrad 2026-12-27, nyaste ändringen i filen 2026-12-25T20:53:31Z). `fetch_extract.py` strömläser XML-filen och skriver cellerna i samma form som Overpass svar, så allt nedströms läser dem oförändrat. `cells/index.json` säger per cell vilken källa den har (`source`: `overpass` eller `extract`), servern, datats tid, storlek och sha256. De 28 Overpass-cellerna är de centrala (block x −3..2, z −3..1 utom två: ring 1 och 2, 21 av 33 block i ring 3 och tre block i ring 4 och 5); utdragets celler ligger runt om (12 block i ring 3, alla i ring 6 och 7, de flesta i ring 4 och 5 och marginalen) och är fem till sju dagar äldre. Där samma element finns i två versioner vinner Overpass (`osmdata.load` läser utdraget först).

Utdraget mot Overpass, mätt i de 28 celler som båda gav: av 225 864 noder finns 50 bara hos Overpass och 24 bara i utdraget, av 50 250 linjer 38 respektive 3, av 5 440 relationer 8 respektive 3; 54 linjer har ändrad nodlista och 69 ändrade taggar. Skillnaden är alltså under en promille.

En fjärde Overpass-instans (maps.mail.ru) svarade på de två räknefrågorna efter var sin 504. Den är inlagd som server 3. Vill man ha alla celler ur en och samma färska ögonblicksbild: `python3 -I tools/innerstad/fetch_osm.py --server 3 --replace-extract`. Det är inte gjort, eftersom tre instanser redan hade vägrat och antalen stämmer ändå.

**Höjder.** Lantmäteriets Markhöjdmodell Nedladdning grid 1 genom Mapterhorns öppna Terrarium-rutor (z16, 512 px, `https://tiles.mapterhorn.com/16/<x>/<y>.webp`), samma källa och samma avkodning som `tools/terrain/build_terrain.py`. 875 rutor, ingen saknades. Inget bakom inloggning är hämtat (Geotorget och Stockholms dataportal är Kims beslut).

**Licenser.** OSM: ODbL 1.0, © OpenStreetMap-bidragsgivare; gäller både Overpass-svaren och BBBikes utdrag. Höjderna: CC0 (Lantmäteriet), Mapterhorn ber om ett omnämnande. ODbL kräver att spelet nämner källan där datan används. `web/krediter.html` nämner i dag OSM med raden "Utsikten från Gamla stan ... Husen, broarna, parkerna och träden runt Stadsholmen" och genom stadens manifest (`credits` i `city.json`). Den texten täcker inte en byggd innerstad: när världen publiceras behövs en rad som säger att innerstadens hus, gator, vatten och träd kommer ur OpenStreetMap (ODbL), eller att varje blocks manifest bär sin `credits` som Gamla stans gör. Samordnaren lade raden "Stockholms innerstad" på sidan 2027-01-01 (på grenen `innerstaden`). Utdragets XML bär kartläggarnas användarnamn på varje element; de kopieras inte in i cellerna och ingenting av det ligger i git.

## Ramen och rutnäten: `tools/innerstad/world.py`

Ramen är spelets: tangentplan i Stortorget (59,32501 N, 18,07079 E), x öster, y upp, z söder. Konstanterna importeras ur `tools/pilot/views.py` och kontrolleras vid import, de är inte avskrivna. Ramen är likformig i lat och lon (56 932,732 m per grad lon, 111 400,740 m per grad lat), så en ruta i ramen är exakt en ruta i lat och lon.

- `ll2xz(lat, lon)`, `xz2ll(x, z)`, `bbox_ll(x0, z0, x1, z1)` (syd, väst, norr, öst).
- Bit (i, j) täcker x 64 i..64 (i+1), z 64 j..64 (j+1), samma rutnät som de befintliga delarna `t<i>_<j>`: `bit_of`, `bit_bounds`, `bit_id`.
- Block (bx, bz) är 16 × 16 bitar, 1 024 m: `block_of`, `block_of_bit`, `block_bounds`, `block_bits`, `block_id` (`block_<bx>_<bz>`), `blocks_in`.
- `DISTRICTS` (namn, relation, `tull`, `ring`), `districts()` (polygoner i ramen), `union(tull_only)`, `area()` (unionen med 300 m marginal), `cells()` (blocken som rör området, inifrån och ut), `extent()`.
- Sökvägarna: `DATA`, `OSM`, `OSM_CELLS`, `HOJD`, `ROADS`, `WORLD_JSON`, `WORLD_COMPACT`.

## OSM-cellerna och hur de skiljer sig från de befintliga byggarna

En cell är Overpass JSON (`out body`): `{"osm3s": {"timestamp_osm_base": ...}, "elements": [...]}` med noder (`id`, `lat`, `lon`, `tags`), linjer (`id`, `nodes`, `tags`) och relationer (`id`, `members` med `type`, `ref`, `role`, `tags`). I en cell finns noderna i rutan, varje linje och relation som rör rutan, och alla noder i de linjerna. Linjer är alltså hela och finns i varje cell de rör. Relationer är medlemslistor: en medlemslinje som inte rör cellen finns inte i den.

Skillnaden mot det som finns: `tools/slice/build_region.py` och `build_level.py` läser OSM-XML (`osm_raw.osm` ur OSM-API:ts kartanrop), `tools/backdrop/fetch_osm.py` läser Overpass JSON med `out geom`. Jag valde JSON med `out body` för att en cell ska vara hela sanningen om sin ruta (alla element med alla taggar, inte ett urval per fråga), för att id:n ska gå att följa mellan celler, och för att API:ts kartanrop har ett tak på 50 000 noder per fråga. För att de befintliga byggarna ska kunna läsa datan oförändrat skriver `osmdata.py` samma XML som de redan läser:

```
python3 -I tools/innerstad/osmdata.py --block 0 0 --margin 128 --out /sökväg/block_0_0.osm
python3 -I tools/innerstad/osmdata.py --box X0 Z0 X1 Z1 --out /sökväg/ruta.osm
```

`verify.py` läser ett sådant utsnitt med `build_region.load_osm`:s kod och finner inga `nd` utan nod. I Python: `osmdata.load()` (alla celler), `osmdata.load_box(x0, z0, x1, z1)` (cellerna som rör rutan, med multipolygonernas medlemslinjer kompletterade ur grannceller upp till 400 medlemmar), `D.nodes`, `D.ntags`, `D.ways`, `D.rels`, `D.xz(nid)`, `osmdata.assemble(D, rid)` (en multipolygon som yta, och om den är hel), `osmdata.street_class(tags)`.

`building:part` (5 844 linjer i cellerna, med höjder och takformer) ligger i cellerna men räknas inte som hus i `buildings.json`. Av de 11 832 husen i stadsdelarna har 8 715 `building:levels`, 1 763 `height` och 1 808 `roof:shape`.

## Höjderna: `tools/innerstad/hojd.py`

`hojd/block_<bx>_<bz>.npy` är float32 med formen (1025, 1025): `H[j, i]` är markens höjd i meter (RH2000) i x = 1024 bx + i, z = 1024 bz + j. Kanten delas med grannblocket och är lika där. `hojd.read(x0, z0, x1, z1)` ger `(H, xa, za)` för en ruta över flera block, `hojd.sample(x, z)` ger bilinjära värden för punkter. Höjdmodellen är mark utan hus och utan broar, och vatten ligger nära 0.

## `world.json` och `world_compact.json`

`world.json`: `frame`, `extent` (rutan i block och bitar), `districts` (per stadsdel: `k`, namn, relation, `tull`, `ring`, yta, markyta, hus, highway-linjer, träd), `regions` (de handbyggda områdena med gränser och navets ruta), `totals`, `ring_rule`, `notes` (vattnets härledning, hus i vatten), `blocks` och `bits`.

Per block: `bx`, `bz`, `id`, `bounds`, `fetched`, `ring`, `ring_why`, `order` (plats i byggordningen, 0 först), `dist`, `land`, `water` (andelar), `district` (den med störst andel), `districts`, `district_land`, `buildings`, `built` (andel bebyggd yta), `street_m` (`car`, `foot`, `cycle`, `steps`, `other`), `trees`, `tree_row_m`, `green`, `square`, `hand` (antal handbyggda delar per område), `hand_walk_m2`, `height` (min, max, medel).

Per bit (`bits.fields` och `bits.rows`, 19 456 rader, bara bitarna i hämtade celler): `i`, `j`, `land`, `district` (index i `districts`, 0 är ingen), `buildings` (hus med sin punkt i biten), `built`, `car_m`, `foot_m`, `cycle_m`, `steps_m`, `other_m`, `trees`, `tree_row_m`, `green`, `square`, `hand` (index i `regions`, 0 är ingen), `hand_walk` (andel av biten som är gångbar i det handbyggda navet).

`world_compact.json` är samma sak i platta listor rad för rad (j, sedan i) över hela rutan (192 × 144 bitar, första biten är (−96, −96)): `fetched` (0 eller 1), `district` och `hand` (index, 0 är ingen), `land` (hela procent, −1 där cellen inte är hämtad), och `block_ring` per block (12 × 9, −1 är ingen ring). Den är tänkt för motorn.

**Gatornas klasser.** `car` är allt bilar kör på (motorway till service, living_street), `foot` är footway, pedestrian, path, `cycle` är cycleway, `steps` trappor, `other` resten (track, construction, platform med flera). Metrarna räknar också det som ligger under jord: av bilgatorna i cellerna är 41 km (4,0 %) tunnel eller lager under 0, av gångvägarna 23 km (2,1 %) och av trapporna 7,7 km (17,8 %, mest tunnelbanans och Sergels torgs gångar). Den som bygger ytan filtrerar på `tunnel`, `layer`, `indoor` och `level`, som finns kvar på kanterna i vägnätet.

**Ringarna.** Ring 1 är blocken som bär handbyggda delar av Gamla stan och har minst 2 % mark i Södermalm: (−1, 0) och (0, 0), Södermalms norra kant vid Slussen. Ring 2 är blocken med minst 2 % mark i Norrmalm söder om Centralens latitud (59,3303 N): (−1, −1) och (0, −1). Övriga block får den lägsta ringen bland de stadsdelar som har minst 2 % mark i blocket: 3 innanför tullarna, 4 Djurgården, 5 Ladugårdsgärdet, 6 Hjorthagen och Norra Djurgården, 7 Essingeöarna. Utan mark i någon stadsdel: ingen ring (marginal). Inom en ring går ordningen inifrån och ut. Utfallet: 2, 2, 33, 5, 7, 8 och 2 block i ringarna 1 till 7, och 49 utan ring. Norra Djurgården nämns inte i specens ordning; att den läggs med Hjorthagen är mitt antagande.

**De handbyggda områdena.** Gamla stan (`web/public/assets/city`, 112 delar, 191 770 m² gångbart) och Skeppsholmen med Kastellholmen (`web/public/assets/regions/skeppsholmen`, 72 delar, 158 095 m²). `hand` märker bitarna som är handbyggda delar, `hand_walk` säger hur mycket av biten navet täcker. Helgeandsholmen och Strömsborg hör till stadsdelen Gamla stan men är inte handbyggda: biten (−2, −5) på Helgeandsholmen har `hand` 0, och bitar i kanten har låg `hand_walk`.

**Vattnet.** OSM har ingen enda vattenyta här. Saltsjön är `natural=coastline` (linjer med land till vänster), Mälaren är en multipolygon med 1 763 medlemslinjer av vilka 92 rör cellerna, och resten är hela ytor. `build_world.py` skär det hämtade området i ytor längs linjerna, röstar fram hav ur kustlinjens sidor, färgar Mälarens ytor tvärs över delade kanter med frön ur slutna ringar, och lägger till de hela ytorna. Utfallet: 81 ytor, 22,9 km² vatten av 79,7 km² hämtat; kustlinjen 98 linjer, 24 ytor varav 2 hav (14,07 km²), ingen yta med både hav och land; Mälaren 19 ytor, 14 frön, ingen motsägelse, 7,0 km². Mot höjderna: 0,20 % av vattenpunkterna ligger över 2 m och 0,12 % av landpunkterna under 0,5 m. Broar är inte land: under en bro är det vatten, och bron finns som kanter med `bridge` i vägnätet (och 107 `man_made=bridge` i cellerna). 115 hus har sin punkt i vatten; de jag tittade på är mest husbåtar (`building=houseboat`) och fartyg vid kaj.

`osm/derived/water.json`: `polygons` som listor av ringar (första ringen ytterkant, resten hål) i ramen (x, z). `osm/derived/buildings.json`: per hus `id` (`w<linje>` eller `r<relation>`), `c` (punkt i huset), `bit`, `district`, `levels`, `height`, `tags` och `rings` (konturen som polygoner i ramen, första ringen ytterkant, resten gårdar).

## Vägnätet: `vagnat/block_<bx>_<bz>.json`

En graf per block i ramen. En nod är en OSM-nod där highway-linjer möts eller slutar (id är OSM-nodens). En kant är biten av en linje mellan två grafnoder (id `<linje>:<n>`). En kant som korsar en blockgräns finns hel i båda blocken med samma id, så blocken fogas ihop på id.

- `nodes`: `[id, x, z, y_mark, {taggar}?]` (taggar till exempel `highway=crossing`, `traffic_signals`, `turning_circle`).
- `edges`: `id`, `a`, `b`, `way`, `class` (som ovan), `highway`, `name`, `oneway` (1 med linjens riktning, −1 mot, 0 dubbelriktad), `lanes`, `maxspeed` (km/h), `width` (m), `bridge`, `tunnel`, `layer`, `car`, `bike`, `foot` (får färdas där), `bus_only`, `area`, `tags` (råa taggar som behålls: `surface`, `lit`, `sidewalk`, `cycleway:*`, `parking:*`, `turn:lanes`, `level`, `indoor`, `incline`, `step_count` med flera), `len` (m), `pts` (linjens punkter från a till b), `via`.
- `nets`: `car`, `bike`, `foot` som listor av index i `edges`. `cycleways` och `footways` är index till cykelbanorna och gångvägarna för sig.
- `areas`: gångytor och torg som polygoner (`way`, `highway`, `name`, `surface`, `m2`, `pts`). `rails`: spår (`railway`, `name`, `service`, `bridge`, `tunnel`, `layer`, `pts`). `points`: hållplatser, cykelställ, parkeringar, bänkar, tunnelbaneuppgångar, färjelägen, ortnamn (`kind`, `p`, `osm`, `name`).
- `vagnat/index.json`: per block antal, och hur näten hänger ihop.

I allt: 54 635 noder, 76 266 kanter; 1 041 km bilgata, 1 128 km gångväg, 278 km cykelbana, 43 km trappor. Av bilgatornas längd har 72 % `maxspeed`, 30 % `lanes`, 4 % `width` och 78 % ett namn (mätt över alla 26 283 bilkanter); trafiken får härleda bredd och fart ur klassen där taggen saknas. 9 913 av bilkanterna är enkelriktade. I de 20 stadsdelarna ligger 99,2 % av bilnätets längd och 99,4 % av gångnätets i en sammanhängande del. Cykelnätet (allt där cykel får färdas) ligger till 95,2 % i en del och har 246 delar. Över alla celler är talen lägre (bil 92,8 %) eftersom marginalen bär bitar av Lidingö, Nacka, Solna och Bromma vars förbindelser ligger i celler som inte är hämtade.

## Domarna

**Antalen.** Overpass räknar en linje eller relation till en yta när någon av dess noder ligger i ytan. Samordnarens tal (11 837 hus, 27 583 highway-linjer, 5 051 träd) är summan av 20 frågor, en per stadsdel, så en gata som korsar en gräns räknas två gånger. Räknat på samma sätt ur mina celler: 11 836, 27 580 och 5 051. Varje element en gång: 11 832 hus, 27 054 highway-linjer, 5 051 träd, mot Overpass egna 11 833, 27 054 och 5 051 samma dag. Per stadsdel är 57 av 60 tal lika. De tre som skiljer sig: ett hus i Vasastaden (det är också det enda som skiljer unionens hus), och tre highway-linjer i grannarna Kungsholmen och Stadshagen. Unionens highway-linjer är exakt lika, så linjerna finns hos mig men räknas av Overpass till en stadsdel till. Kungsholmens celler är alla från Overpass, så utdragets ålder förklarar inte de linjerna; min gissning är noder som ligger i själva gränsen. Det är inte utrett.

**Ramen.** Husväggarnas ändar i Gamla stans `city.json` mot samma OSM-hus i cellerna: median 0,000 m, 90 % inom 0,001 m, 98,8 % inom 1 m, störst 3,81 m (384 hus, 4 150 väggändar). Skeppsholmen: alla 974 väggändar inom 0,001 m. De få som avviker i Gamla stan är hus som ändrats i OSM sedan ön byggdes eller som byggts om för hand; det är min tolkning, inte mätt hus för hus.

**`python3 -I tools/innerstad/verify.py`**, ordagrant 2027-01-01 (39 kontroller, slutkod 0):

```
OK  ramen: world.py mot tools/terrain/build_terrain.py (to_game): största skillnad 9.09e-13 m
OK  rutnätet: bit (0, 0) börjar i origo, block = 16 bitar
OK  OSM: alla celler finns på disk: 76 av 76
    76 celler, 147 MB, 439676 noder, 80158 linjer, 3924 relationer; data från 2026-12-25T20:53:31Z till 2027-01-01T15:01:02Z; servrar ['download.bbbike.org (utdrag)', 'overpass-api.de', 'overpass.openstreetmap.fr']
OK  OSM: varje linje har alla sina noder: 0 noder saknas
OK  OSM: ett utsnitt som OSM-XML läses som build_region.py läser sin osm_raw.osm: rutan x -200..400, z 300..900 (Slussen): 5841 noder, 1111 linjer, 235 relationer, 159 hus, 0 nd utan nod
    mina antal, summan av de 20 stadsdelarna (som samordnaren räknade): {'buildings': 11836, 'building_ways': 11616, 'building_relations': 220, 'highway_ways': 27580, 'trees': 5051}
    mina antal, varje element en gång över de 20 stadsdelarna: {'buildings': 11832, 'building_ways': 11612, 'building_relations': 220, 'highway_ways': 27054, 'trees': 5051}
    mina antal, de 20 stadsdelarna som en yta (med gator som ligger i en gräns mellan två): {'buildings': 11832, 'building_ways': 11612, 'building_relations': 220, 'highway_ways': 27136, 'trees': 5051}
OK  antal mot samordnarens Overpass-räkning: hus: mitt 11836, samordnarens 11837 (-0.01 %)
OK  antal mot samordnarens Overpass-räkning: highway-linjer: mitt 27580, samordnarens 27583 (-0.01 %)
OK  antal mot samordnarens Overpass-räkning: träd: mitt 5051, samordnarens 5051 (+0.00 %)
    Overpass själv (2027-01-01T15:09:05Z): unionen {'buildings': 11833, 'building_ways': 11613, 'building_relations': 220, 'highway_ways': 27054, 'trees': 5051}; summan av stadsdelarna {'buildings': 11837, 'highway_ways': 27583, 'trees': 5051}
OK  antal mot Overpass i dag, unionen: hus: mitt 11832, Overpass 11833 (-0.01 %)
OK  antal mot Overpass i dag, unionen: highway-linjer: mitt 27054, Overpass 27054 (+0.00 %)
OK  antal mot Overpass i dag, unionen: träd: mitt 5051, Overpass 5051 (+0.00 %)
OK  antal per stadsdel mot Overpass i dag: 57 av 60 tal är lika, största avvikelse över tre 0.00 %; skiljer sig: Vasastaden buildings 1807 mot 1808; Kungsholmen highway_ways 1336 mot 1338; Stadshagen highway_ways 641 mot 642
OK  build_world.py räknar som verify.py (två räkningar av samma celler): lika
OK  ramen mot Gamla stans city.json (husväggarnas ändar mot samma OSM-hus i cellerna): 384 hus av 452, 4150 väggändar: median 0.000 m, 90 % inom 0.001 m, 99 % inom 1.082 m, störst 3.81 m, 98.8 % inom 1 m
OK  ramen mot Skeppsholmens city.json (husväggarnas ändar mot samma OSM-hus i cellerna): 63 hus av 67, 974 väggändar: median 0.000 m, 90 % inom 0.000 m, 99 % inom 0.001 m, störst 0.00 m, 100.0 % inom 1 m
OK  höjder: ett block per cell: 76 av 76
OK  höjder: rätt form och inga hål: 0 block med fel form eller NaN
OK  höjder: grannblock är lika i sömmen: största skillnad 0.0000 m
OK  höjder: inga rutor saknas hos källan: 875 rutor på disk, 0 block med saknade rutor
OK  höjder: Stortorget (15,1 m i docs och minnet från 2026-11-01): 15.22 m
OK  höjder: mot build_terrain.py ground_mh i 400 punkter i Gamla stan: median 0.003 m, 99 % inom 0.041 m, störst 0.14 m
OK  vattnet (OSM) mot höjderna: vatten ligger lågt: 38267 punkter i vatten (8 m från strand): median 0.09 m, 0.20 % över 2,0 m
OK  vattnet (OSM) mot höjderna: land ligger inte i vattennivå: 97827 punkter på land (8 m från strand): median 15.94 m, 0.12 % under 0,5 m
OK  world.json: alla block i rutan och alla bitar i de hämtade cellerna: 108 block, 76 hämtade, 19456 bitar
OK  world.json: bitarnas summor är blockens: 0 block stämmer inte
OK  world.json: träden i blocken är trädnoderna i cellerna: 6756 mot 6756
OK  world.json: metrarna bilgata är bilgatornas längd i cellerna: 1006.5 km mot 1006.5 km (+0.00 %)
OK  world.json: varje block med mark i en stadsdel har en ring, ring 1 och 2 finns: block per ring: 1: 2, 2: 2, 3: 33, 4: 5, 5: 7, 6: 8, 7: 2, None: 49
OK  world.json: de handbyggda områdenas delar är märkta: gamla_stan 112 av 112 delar, skeppsholmen 72 av 72 delar
OK  vattnet: Mälaren (relation 1433877) färgad utan motsägelse: 92 av 1763 linjer här, 19 ytor, frön: rings (14), 7.0 km² vatten
OK  vattnet: kustlinjen ger inga ytor med både hav och land: 98 linjer, 24 ytor, 2 hav, 14.07 km²
OK  vattnet: få hus står i vatten: 115 av 18146 hus har sin punkt i vatten
OK  world_compact.json finns: 259 kB
OK  vägnätet: en graf per cell: 76 av 76
OK  vägnätet: varje kant börjar och slutar i sina noder: 78590 kanter i filerna (76016 olika), 0 utan nod, 0 som inte möter noden; 34 MB
OK  vägnätet: varje highway-linje i cellerna finns som kanter: 38512 av 38512 linjer, 0 saknas
OK  vägnätet: kanternas längder är linjens, för varje linje som ligger helt i cellerna: 37688 linjer, största skillnad 0.035 m; kanter per klass: car 1041.0 km, foot 1128.4 km, cycle 277.9 km, steps 43.1 km, other 61.7 km
    näten över alla celler (marginalen har lösa bitar vars förbindelser ligger i celler som inte är hämtade): car: 984.9 km, 151 delar, största 92.8 %; bike: 1351.0 km, 456 delar, största 95.2 %; foot: 2232.4 km, 180 delar, största 97.3 %
OK  vägnätet: bilnätet och gångnätet hänger ihop i de 20 stadsdelarna (minst 98 % av längden i en del): car: 582.0 km, 64 delar, största 99.2 %; bike: 800.4 km, 246 delar, största 95.2 %; foot: 1446.6 km, 82 delar, största 99.4 %
OK  kartan över täckningen finns: src_assets/innerstad/karta/tackning.png

alla kontroller gick igenom
```

## Kartan: vad jag såg

`karta/tackning.png` (4 m per pixel, hela rutan), `ring1.png` och `ring2.png` (1 m per pixel), lästa som bilder.

Det som stämmer: stränderna runt alla öar, Riddarfjärden, Saltsjön, Brunnsviken, Lilla Värtan, Årstaviken, Hammarby sjö, Karlbergskanalen och Djurgårdsbrunnskanalen är vatten och ingenting annat är det; de 20 stadsdelarnas gränser och namn ligger rätt; gatunätet följer kvarteren; spåren vid Centralen och norrut syns; de handbyggda områdenas gångbara mark (gult) fyller precis mellanrummen mellan mina huskonturer på Gamla stan, Skeppsholmen och Kastellholmen; ring 1 och 2 står på de fyra mittblocken.

Det som ser fel ut eller kräver att man vet om det:

- Broar syns bara som linjer över vatten. Det finns ingen markyta under Norrbro, Vasabron, Strömbron, Skeppsholmsbron, Centralbron eller Slussen: bygget måste göra bron ur kanterna.
- Vid T-Centralen och Sergels torg ligger ett gytter av trappor och gångar ovanpå kvarteren. Det är underjordiska gångar ritade i samma plan som gatan.
- Ljusa fält utan grönt är ytor utan någon av mina gröna taggar. Det stora vid Loudden är `landuse=construction` (kontrollerat); övriga ljusa fält har jag inte slagit upp.
- Mörka prickar i vattnet längs Söder Mälarstrand, vid Riddarholmen och Strömkajen är husbåtar och fartyg taggade som hus.
- Helgeandsholmen och Strömsborg ligger innanför Gamla stans handbyggda gränsruta men saknar gul mark: de är inte byggda.
- Block (−4, 0) står som ring 3 fast Lilla Essingen ligger i det, eftersom Marieberg och Fredhäll har mark där; regeln tar lägsta ringen. Block (2, −2) är ring 3 av samma skäl (Östermalms kant) fast det mesta är Gärdet.
- Vid Slussen ligger en torgyta som en ram ut över vattnet söder om Gamla stan. Jag läser den som OSM:s bild av det nya Slussen; höjdmodellen har samtidigt ett schakt på −6,2 m där. OSM och höjderna beskriver alltså olika tillstånd av bygget.

## Overifierat och kända luckor

- Varför Overpass vägrade är inte fastställt.
- De 48 cellerna ur utdraget är fem till sju dagar äldre än de 28 från Overpass. Skillnaden är mätt i de 28 gemensamma cellerna, inte i de 48.
- Höjdmodellen är mark: inga hus, inga broar, och under jord finns ingenting. Lägsta värden är schakt och dockor (−10,5 m i Beckholmens docka, −6,2 m i Slussens schakt, −4,7 m i Galärvarvets docka), inte fel. Takhöjder och takformer finns bara som OSM-taggar (`height` på 15 % av husen).
- Vattnets härledning är prövad mot höjderna och mot kartbilden, inte mot en oberoende vattenyta.
- 10 gröna ytor och torg som är multipolygoner med medlemmar utanför cellerna är överhoppade i rastren.
- `maxspeed`, `lanes` och `width` är ofullständiga i OSM; vägnätet fyller inte i dem.
- Ingen byggare har ännu byggt ett block ur den här datan. Att XML-utsnittet läses felfritt är prövat, inte att `build_region.py` bygger rätt av det.
- Kreditraden för innerstaden i `web/krediter.html` är inte skriven.

## Vad de andra spåren behöver veta

- Läs ramen och rutnäten ur `tools/innerstad/world.py`, skriv inte av konstanterna.
- Bygget: `osmdata.load_box` ger ett block med marginal som Python-objekt, `osmdata.py --block` ger samma sak som den XML `build_region.py` läser. Linjer är hela, så klipp mot blocket själv. Höjder med `hojd.read`. Filtrera bort `tunnel`, `layer < 0`, `indoor` när ytan byggs. Husbåtar är taggade som hus. `building:part` finns i cellerna.
- Motorn: `world_compact.json` har land, stadsdel, handbyggt och ring som platta listor över 192 × 144 bitar med första biten (−96, −96). Bitar i celler som inte är hämtade har `fetched` 0 och `land` −1.
- Trafiken: näten fogas ihop över blockgränser på kantens id; samma kant finns i båda blocken. `oneway` −1 betyder mot linjens riktning. `car` på en gågata är sant bara när OSM uttryckligen tillåter fordon.
