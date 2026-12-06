# Hela Gamla stan: kartan (2026-10-29)

Kim 2026-10-29: "bygg hela gamla stan tack", och tidigare "man ska kunna gå överallt". Provsträckan (Västerlånggatan, Kåkbrinken, Prästgatan) blir hela Stadsholmen. Gränsen är vattnet och kajkanten, inga osynliga väggar i grändmynningarna.

Allt byggs av `python3 -I tools/slice/build_city.py` på cirka 30 s, ur samma OSM-utdrag som provsträckan (`src_assets/gamla-stan/osm_gamla_stan_raw.osm`, ODbL). Nivåfilen har samma format som provsträckans, så spelet läser den med samma kod.

Märkning: **mätt** (min körning, ur filerna), **räknat**, **påhittat**.

## Ut

| Fil | Innehåll |
|---|---|
| `web/public/assets/city/city.json` | 1,1 MB. Väggar, kajkanten som osynlig vägg, gångytan, navigeringen, start och spawnzoner, 20 gömställen, 100 rum, gatubredder, delarna |
| `web/public/assets/city/nav.png` | 2824 × 3251 rutor à 0,25 m, gråskala, värdet är bitmasken (hjälte 1, raptor 2, T. rex 4, triceratops 8). 189 kB |
| `blender/cache/city_plan.json` | det Blender bygger per del: fotavtryck (med husgenomgångarna utskurna), kulör per hus, kajkanten, gatulinjer |
| `blender/cache/city_plan.png` | planen att titta på |
| `tools/slice/checks_city.json` | kontrollerna nedan |

## Ön och husen

- **Ön** är OSM-relationen 2017429 (Stadsholmen), 344 655 m² (räknat ur polygonen).
- **Husen:** 456 fotavtryck. Provsträckans geojson räckte inte: den slutar vid 18,0665 E och saknar relationer, så Slottet, Riddarhuset, Bondeska palatset och de stora kvarteren längs Skeppsbron fattades. Nu läses alla `building` och `building:part` direkt ur OSM-utdraget, både vägar och multipolygoner. Relationerna får negativa id, -(16 · relations-id + ring), eftersom Blender håller id i 32 bitar.
- **Gårdar:** en relation med en innergård över 20 m² delas i två bitar genom gården, nord till syd, så att gården blir öppen mark och biten blir en enkel polygon som piloten kan bygga. Så nås Brantingtorget och Slottets inre borggård genom sina genomgångar.
- **Husgenomgångar:** 20 OSM-vägar skärs igenom 13 hus, 2,0 m breda (2,4 m för körbara). Det är `tunnel=building_passage` och de namngivna gränderna som går under ett hus med `tunnel=yes` (Yxsmedsgränd, Stora Hoparegränd, Skeppar Olofs gränd). Huset delas i bitar, och genomgången är öppen hela vägen upp: piloten bygger inga valv. Det är en förenkling som syns.
- **Slottet och kyrkorna** är stängda block. Gatorna runt dem och Slottets gårdar går att gå på.
- **Stortorgsbrunnen** står som ett hinder på 3,5 × 3,5 m (pilotens mått).

## Gångytan

- **Yta:** 198 211 m² i ett stycke (mätt). 86 bitar utan förbindelse med gatorna, sammanlagt 9 464 m², är innergårdar som ingen gata eller genomgång når. De är inte med.
- **Väggar:** 2 526 husväggar längs gångytan (delade vid dörrarna) och 2 661 väggar i rummen, 5 187 i nivåfilen.
- **Kajkanten:** 153 sträckor, 2 558 m. Det är den enda osynliga väggen, och den står där marken slutar. Broarna är inte med.
- **Gatubredder:** 109 namngivna gator och gränder, mätta i 183 bitar som i provsträckan: strålar vinkelrätt mot en mittlinje som byggs ur fasaderna, var 0,5 m. Vattnet räknas som hinder, så bredden på en kaj blir avståndet till kajkanten. Smalast är Räntmästartrappan (1,48 m), Solgränd (1,87 m) och Klockgjutargränd, Kolmätargränd och Stenbastugränd (2,0 m). Bredderna är OSM:s, inte verklighetens: Mårten Trotzigs gränd är 0,9 m på riktigt men 3 m mellan OSM:s fotavtryck.

## Navigeringen

- **Rutorna:** 0,25 m som i provsträckan. Grändernas bredd ner till 1,5 m och hjältens radie 0,35 m kräver det, och en grövre ruta skulle stänga de smalaste gränderna. Hela ön blir 9,2 miljoner rutor, 9 MB i minnet som en byte per ruta och 189 kB som PNG.
- **Avståndet till kanten** räknas först med ett avståndsfält över rastret och sedan exakt mot polygonens kanter där det är under 2,4 m. Alla bitbeslut ligger under 2,2 m (T. rex 1,75 m).
- **Bitarna** som i provsträckan:

| Gångare | Radie | Rutor (mätt) | Regel |
|---|---|---|---|
| hjälte | 0,35 m | 3 197 873 | överallt, in i alla rum |
| raptor | 0,5 m | 3 121 411 | överallt, in i alla rum |
| triceratops | 1,1 m | 2 764 420 | gatorna, inga rum |
| T. rex | 1,6 m | 2 420 589 | där en skiva på 3,5 m får plats, aldrig i en gränd, inga rum |

  T. rex hålls ute ur gränderna med en zon 4 m runt varje gata vars namn innehåller "gränd", minus 3 m runt alla andra gator (så att korsningen med huvudgatan inte stängs). T. rex och triceratops behåller bara sin största sammanhängande yta.

## Kontrollerna (`tools/slice/checks_city.json`)

| Kontroll | Resultat (mätt) |
|---|---|
| Hjältens start gångbar | ja |
| **Varje gata och gränd nåbar:** varje OSM-väg på ön provad var 1 m, en ruta i hjältens område inom 1,0 m | 26 075 av 26 263 punkter (99,28 %), 524 av 538 vägar helt |
| Vägar som inte provas (broar, tunnlar under jord, inomhus) | 40 stycken, 1 296 m |
| Gömställen nåbara från starten | 20 av 20 |
| Dinosauriezoner på sin bit | 30 av 30 |
| Människor på hjältens yta | 120 av 120 |
| Rum som hjälten och raptorn når | 100 av 100 |
| Rum med rutor för T. rex eller triceratops | 0 |
| Husväggar in i gångytan | 0,000 m |
| Kajkanten in i gångytan | 0,097 m (avrundningen när kajens raka bitar slogs ihop) |
| Provsträckans 31 fotoväggar på stadens gatufasader | 31, varav 29 exakt och väggarna 12 och 13 1,2 m från: Yxsmedsgränd är nu öppen genom huset mellan dem |

**De 14 vägar som inte nås helt** är ritade genom husen i OSM: Slottsbacken (38 av 528 punkter inne i Slottets fotavtryck), Högvaktsterrassen (2 av 373), Klockgjutargränd och Kolmätargränd (2 till 3 punkter vid en genomgång), två gångvägar inne i Slottet, och sju korta gångvägar inne i huset vid Slussen (−200, 210). Alla missade punkter utom tre ligger inne i ett fotavtryck. Jag har tittat på planen med kryssen: inget av dem är en gata man ser från gatan.

## Gömställena

Stjärnan läggs på hjältens gångbara mark närmast platsen, som i provsträckan.

| id | Plats | Från platsen | Källa |
|---|---|---|---|
| `runstenen`, `7-eleven-bedoirsgrand`, `kryp-in`, `sol-art`, `pane-fresco` | provsträckans | 0,55 till 2,85 m | provsträckans regler |
| `stortorgsbrunnen` | i brunnskaret, 2 m från brunnens mitt mot starten | 0,3 m (brunnen är ett hinder) | TODO.md |
| `jarnpojken` | bredvid statyn på Bollhustäppan | 0,82 m | TODO.md |
| `marten-trotzigs-grand` | i gränden | 0 | TODO.md |
| `tyska-brunnen`, `sankt-goran`, `evert-taube`, `branda-tomten`, `lejonbacken`, `obelisken` | vid platsen | 0 | TODO.md |
| `storkyrkan` | vid kyrkans vägg närmast koordinaten. Kyrkan är ett stängt block, så Sankt Göran-skulpturen inne går inte att nå | 0,55 m | TODO.md |
| `sol-art-inne`, `7-eleven-inne`, `kryp-in-inne` | provsträckans rum, längst in | 101, 137 och 173 steg från dörren | provsträckans regler |
| `storkyrkoskolan-inne` | i klassrummet längst in i Storkyrkoskolan | 125 steg, syns inte från dörren | TODO.md |
| `den-gyldene-freden-inne` | längst in i Den Gyldene Freden | 126 steg, syns inte från dörren | TODO.md |

Koordinaterna i tabellen i TODO.md används som de står. För runstenen vet vi sedan provsträckan att tabellens punkt är presentbutiken Runstenen, så där gäller provsträckans plats. De andra har jag inte kontrollerat mot foto.

## Rummen

- **Taket är 100 rum** (valt). Ön har 251 möjliga rum: hus med en namngiven butik, ett kafé, en restaurang eller en skola i OSM och en gångbar gata framför dörren. Provsträckans 20 rum gav 32 000 möbelytor och en ljuskarta. 100 rum blir cirka 160 000 möbelytor över ön, och i en del på 64 m står högst 7 rum. Fler rum gör inte ön roligare att gömma sig i men gör varje del tyngre att ladda.
- **Urvalet:** provsträckans 20 rum, Storkyrkoskolan och Den Gyldene Freden alltid. Resten sprids över ön med längsta avstånd till de redan valda, ett rum per hus först.
- **Fördelning (mätt):** 36 restauranger, 28 presentbutiker, 16 kaféer, 7 gallerier, 5 klädbutiker, 2 närbutiker, 2 skolor (Storkyrkoskolan och Estniska skolan), 2 växlingskontor, 2 smyckesbutiker.
- **Storkyrkoskolan** (OSM-nod 1782015598): kapprummet närmast dörren med klädhängare och bänkar, klassrummet längst in med bänkar i rader, katedern och teckningar på väggarna. Påhittat.
- **Dörrarna, rummen och möblerna** byggs exakt som i provsträckan (`docs/slice-interiorer.md`). Hus som en genomgång skär igenom får inget rum.
- Rummens id är provsträckans där rummet fanns där, annars butikens namn, och vid krock med husets id efter.

## Spawnzoner

`spawn.dinos` är de fem zoner som ligger närmast starten men minst 30 m bort, i provsträckans blandning (3 raptorer, 1 T. rex, 1 triceratops), så att spelet utan ändring startar som förut. `spawn.dino_zones` har alla 30 över ön: 18 raptorer, 7 triceratops och 5 T. rex. De är utspridda med längsta avstånd (minst 25 m mellan raptorer och 40 m mellan de stora) och ligger där gångaren har minst 0,4 m marginal. `spawn.people` har 120 platser på gatorna, minst 8 m isär. `level.spawnsNear(kind, x, z, r)` i `web/src/city.js` ger dem inom en radie. Aktiveringen inom cirka 120 m kodas i `main.js` av ihopkopplingen.

## Delarna

Ön delas i rutor på 64 m (Three.js-ramen, del `t<i>_<j>` täcker x från 64i och z från 64j). 112 delar har mark eller hus. Ett hus hör till den del där dess inre punkt ligger, och ett rum till sitt hus. Provsträckans fotoväggar ligger i fyra delar: `t-2_-1`, `t-2_0`, `t-1_0` och `t-1_1`.

## Kör om

```
python3 -I tools/slice/build_city.py          # city.json, nav.png, city_plan.json, checks_city.json (30 s)
python3 -I tools/slice/city_route.py          # gångvägen över ön för strömningstestet
```

## Öppet

- Höjder saknas, som i provsträckan. Trappor och backar (Kåkbrinken, Slottsbacken) är plana.
- Genomgångarna är öppna hela vägen upp genom huset.
- Kajkanten är OSM:s strandlinje. Bryggor och trappor ner till vattnet finns inte.
- Bredderna är OSM:s. Bara Västerlånggatan är jämförd med foto (i provsträckan).
