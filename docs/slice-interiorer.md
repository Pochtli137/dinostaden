# Provsträckan: husen man kan gå in i (2026-10-29)

Kim 2026-10-29: "man ska kunna gå in i husen". Varje hus på spelytan som har en namngiven butik, ett kafé, en restaurang eller ett växlingskontor i OSM har nu en öppen dörr mot gatan och en bottenvåning man kan gå in i. Det är 20 rum i 18 hus.

Märkning: **mätt** (min körning), **räknat**, **påhittat** (det finns ingen data om hur husen ser ut inuti).

## Vad som finns

| Rum | Sort | OSM-hus | Rum m² | Bakre rum m² | Möbler | Raptorn når bakre rummet |
|---|---|---|---|---|---|---|
| Theodore's Home | souvenir | 40287801 | 121,7 | 59,8 | 17 | ja |
| Germania | clothes | 40287803 | 235,1 | 84,9 | 35 | ja |
| 7-Eleven | convenience | 41075898 | 245,5 | 132,7 | 28 | ja |
| Kryp In | restaurant | 41078582 | 202,3 | 81,2 | 25 | ja |
| Giovanni | clothes | 41078584 | 66,8 | 32,8 | 10 | ja |
| Runsten | cafe | 406181937 | 240,2 | 135,7 | 26 | ja |
| Art and Craft | gallery | 1097711779 | 92,0 | 51,8 | 20 | ja |
| Sara's Art and Coffee | cafe | 1097711799 | 43,2 | 22,5 | 4 | ja |
| Sol Art | gallery | 1097711799 | 172,9 | 88,1 | 34 | ja |
| Epall | souvenir | 1097711805 | 109,5 | 54,8 | 11 | ja |
| Pane Fresco | restaurant | 1097711807 | 206,2 | inget | 22 | |
| Brunos Bildverkstad | gallery | 1097711816 | 60,7 | 31,4 | 19 | ja |
| Växlingskontor | exchange | 1097711820 | 51,9 | 25,1 | 8 | ja |
| Poizen | souvenir | 1097711820 | 51,1 | 27,6 | 10 | ja |
| Krans | cafe | 1097711825 | 75,1 | 41,4 | 16 | nej, bara hjälten |
| Kåkbrinken | cafe | 1097711831 | 84,4 | 44,0 | 5 | ja |
| Ewa i Walla | clothes | 1097711832 | 105,3 | 55,6 | 23 | ja |
| Presentbutik | souvenir | 1097711834 | 46,2 | 23,1 | 8 | ja |
| Money Change | exchange | 1097711835 | 118,1 | 60,9 | 20 | ja |
| Le Mirage | souvenir | 1097711836 | 91,6 | 46,8 | 23 | ja |

Siffrorna är mätta ur `tools/slice/checks.json`. Två hus har två butiker sida vid sida: Sol Art och Sara's Art and Coffee, och Poizen och växlingskontoret. Huset 41075897 har ingen butik mot spelytan, och 1097711833 har ingen butik alls.

## Hur rummen byggs (`tools/slice/build_level.py`)

- **Dörren:** butikens OSM-nod projicerad på närmaste fasad mot spelytan, 1,4 m bred och 2,4 m hög. Där gatan framför inte är gångbar flyttas dörren längs fasaden till närmaste läge där den är det. En OSM-entré inom 2 m från det läget används i stället, men det hände inte för någon av de 20 (mätt: alla har källan "shop node"). Var dörren sitter i verkligheten vet jag alltså inte.
- **Rummet:** husets fotavtryck, rensat på samma sätt som piloten rensar det, minskat med väggens 0,5 m. Rummet är högst 18 m djupt räknat från dörrens fasad. Är det djupare än 10 m får det en mellanvägg (0,15 m) med en öppning på 1,4 m mot ett bakre rum: förråd, lager eller kök.
- **Två butiker i ett hus:** när två butiker har dörrar minst 4,5 m isär delas huset på mitten mellan dörrarna, med en vägg på 0,3 m.
- **Möblerna** läggs ut efter OSM-sorten och är påhittade:
  - galleri (Sol Art, Art and Craft, Brunos Bildverkstad): inramade tavlor, socklar med skulpturer, bänk och disk, och i förrådet tavlor lutade mot väggen och lådor
  - souvenirbutik: väggar med hyllor, varubord och disk
  - klädbutik: klädställ längs väggarna, runda ställ, spegel och disk
  - närbutik (7-Eleven): kyldiskar längst in, hyllrader på djupet, disk vid dörren
  - kafé och restaurang: bord med stolar (restaurangen med vit duk och ljus), bardisk med kaffemaskin och bakelsedisk, kök längst in
  - växlingskontor: diskar och väntbänk
  - Möblerna placeras bara där resten av rummet förblir en enda gångbar yta med minst 1 m breda gångar. Bakom dörren och runt öppningen i mellanväggen hålls en zon fri.
- **Gångbarheten:** hjälten (bit 1) och raptorn (bit 2) får rutor i dörren och rummen. Triceratopsen (8) och T. rex (4) behåller exakt sina gatubitar, och inga rutor inne i husen. Möblerna är hinder för alla. Möbler från 1,7 m (hyllor, kyldiskar, klädställ) blir väggsegment, så de skymmer sikt och tar emot skott.
- **Väggarna i nivåfilen:** fasaderna delas vid dörrarna, och rummens väggar, dörrsmygarna, mellanväggarna och de höga möblerna läggs till. `wall_groups.street` anger hur många av `walls` som är gatufasader (89). Resten är rummens (714).
- **Kameran ovanifrån:** se `setInside` nedan.

Rummens tak är 3 m höga, och golvet ligger 3 cm över gatan. Kryp In ligger i verkligheten i ett välvt källarvalv, men spelkameran står alltid över 3 m och ser aldrig taket. Därför finns inga valv.

## Nivåfilen: `interiors`

En post per rum i Three.js-ramen:

| Fält | Innehåll |
|---|---|
| `id`, `name`, `kind`, `osm_node`, `house` | butiken ur OSM och husets OSM-id |
| `poly` | golvet: rummen plus dörrens del innanför fasadlinjen (det `interiorAt` testar) |
| `door` | dörröppningens två ändar på fasadlinjen |
| `inward` | enhetsvektorn in i huset |
| `floor_y`, `ceiling`, `wall_t`, `door_h` | 0, 3, 0,5 och 2,4 m |
| `rooms` | `front` och eventuellt `back`, var och en med sin polygon |
| `partition` | mellanväggens linje, öppningen och tjockleken, eller `null` |
| `hide_poly` | husets fotavtryck plus 0,6 m: det som skärs bort ovanför taket |
| `front` | husets fasader mot gatan, `[x1, z1, x2, z2]`. Inåt är `(dz, -dx)/L` |
| `furniture` | typ, rum, mittpunkt, axlar (`ax` längs väggen, `ay` in i rummet), mått och slumpfrö |
| `area_m2`, `door_source` | rummets yta och varifrån dörrens läge kom |

`star_spots` har nu åtta platser. Tre av dem ligger inne och har fältet `indoor` med rummets id:

| id | Plats | Steg från dörren | Syns från dörren |
|---|---|---|---|
| `sol-art-inne` | Sol Art, längst in i förrådet | 99 | nej |
| `7-eleven-inne` | 7-Eleven, längst in i lagret | 105 | nej |
| `kryp-in-inne` | Kryp In, längst in i köket | 198 | nej |

Platsen är den ruta i rummet som hjälten når och som ligger längst bort från dörren i steg (bredden först, fyra grannar), utom synhåll från dörren. Från platsen och 1,5 m söderut måste vägen vara fri, eftersom testerna ställer hjälten där och låter henne gå norrut.

## Blender (`blender/interiors.py`, `blender/level_slice.py`, `blender/pilot_gamla_stan.py`)

- **Fasaderna:** piloten tar emot dörrarna i `OPEN_DOORS`. Där en dörr sitter får bottenvåningen ett hål i stället för sin kolumn, och i puts även en karm i butiksfärgen och ett trappsteg. Butikens skylt hamnar över dörren. I fotovarianten skärs fotokvadraterna runt hålet. Fotot ligger cirka 6 m fel längs gatan, så den målade dörren i fotot hamnar inte vid hålet. Det felet fanns redan (m6 i domarnas lista).
- **Tre meshar:**
  - `interiors`: golv, väggar, dörrsmygar och mellanväggar, sammanslagna och med en egen ljuskarta (1088 px, 12,1 px/m, 76 % fyllnad, mätt).
  - `int_props`: möbler, dörrblad, sockellister och lampskärmar, 32 082 ytor. De var för många små delar för en ljuskarta: första försöket gav en atlas på 4096 px med 3 % fyllnad och 6,7 px/m. Cycles bakar därför ljuset in i vertexfärgerna (`bake_vertex`, sol och puts) som färg gånger irradians gånger albedo-skalan. Spelet visar dem oupplysta, och det blir samma produkt som en ljuskarta ger.
  - `int_caps`: väggarnas snittyta i takhöjd, mörk och utan ljuskarta. Den syns bara när huset är bortskuret.
- **Ljuset:** 121 varma punktljus (70 W, färgen 1,0, 0,74, 0,48) under lampskärmarna, ett rutnät med 3,4 m mellanrum. Tak finns bara i bakningen, så att ljuset studsar. Dagsljuset kommer in genom dörren, och lampljuset faller ut på gatan framför den.
- **Förhandsbilder i Cycles utan bakning:** `blender -b -P blender/level_slice.py -- --preview sol-art,kryp-in` (eller `all`) skriver `blender/cache/interior_<id>.png` och exporterar ingenting.

## Spelet (`web/src/level.js`)

- `level.interiors`: posterna ur nivåfilen.
- `level.interiorAt(x, z)`: rummet vid punkten eller `null`. Först en rektangel, sedan ett korsningstest.
- `level.setInside(it | id | null)`: skär bort huset. I shadern kasseras allt inom `hide_poly` över 3,05 m (övervåningar, tak) och bandet längs husets gatufasader. Bandet går 0,25 m ut och 0,65 m in, alltså genom muren och rummets egen främre vägg, och 1,4 m ut över 2 m (skyltar, markiser, lyktor). Golvet och gatan under 3,5 cm rörs inte. Det gäller alla nivåns material via `addDitherHole`, så rutmönsterhålet fungerar som förut. Hus med två butiker skärs bort som ett.
- `level.update(dt)`: tonar in och ut på cirka 0,25 s med samma Bayer-mönster som hålet. Anropas den inte går bortskärningen på direkt.
- `level.isCutAway(x, y, z)`: samma test i JS, för kamerans kollisionsproxy.

**Ett fel som fanns sedan tidigare är rättat.** `addDitherHole` hoppade över en ljuskartsklon av ett glTF-material som redan hade patchats för en mesh utan ljuskarta, eftersom klonen ärver `userData.dither` men inte `onBeforeCompile`. Därför fick de flesta fasadmaterial varken rutmönsterhålet eller bortskärningen, och skylten över Sol Arts dörr stod kvar. Nu sitter märket på själva kroken. Programnyckeln tar också med den tidigare nyckeln, så att glasets skyltfönsterglöd inte delar program med andra material.

## Mätt

| | Före | Efter |
|---|---|---|
| Trianglar, alla noder i varianten (manifest) | puts 818 514, foto 784 340 | puts 881 247, foto 848 870 |
| Primitiver, drawcalls om allt syns (manifest) | puts 236, foto 259 | puts 248, foto 271 |
| `level.html` från pilotposen, puts (renderer.info) | 201 drawcalls, 805 827 trianglar | 213 drawcalls, 869 043 trianglar |
| `level.html` inne, bortskuret (7-Eleven, Kryp In foto, Brunos) | | 124, 109 och 111 drawcalls |
| Spelet från pilotposen, med figurer | | 229 drawcalls, 1,00 M trianglar |
| Spelet inne (Sol Art, 7-Eleven, Kryp In, Germania, Runsten) | | 117 till 183 drawcalls, 0,94 till 0,97 M trianglar |
| `vasterlanggatan.glb` | 56 159 040 byte | 60 274 448 byte |
| Ljuskartorna (`du`) | 28,4 MB | 34,1 MB, varav rummen 2 × 1,2 MB |
| Ljuskartornas GPU-minne, puts sol (manifest) | 104,9 MB | 108,9 MB |
| `vasterlanggatan.json`, `nav.png` | 12 kB, 3,5 kB | 136 kB, 11,7 kB |
| Navrutnätet | 229 × 332 | 354 × 442 (samma 0,25 m-gitter, större för husen) |
| Nivåbygget | 126 s | 209 s |

**Kontrollerna i `build_level.py`** (mätt, ur de skrivna filerna):
- Gatan är oförändrad:
  - `walkable`, `boundary`, `spawn`, `streets`, `buildings` och `photo_walls` är identiska med förut.
  - T. rex och triceratops har exakt samma rutor.
  - Hjälten och raptorn har bara fått rutor, inga förlorat. På gatan är det 80 nya rutor, alla inom 0,7 m från en dörr.
- Alla 8 gömställen nås från hjältens start.
- Alla 20 rum nås av både hjälten och raptorn, och inget rum har rutor för T. rex eller triceratops.
- Husväggar in i gångytan: 0,000 m. Rummens väggar in i rummens fria golv: 0,000 m.
- Fotoväggarna ligger på nivåns gatufasader, 31 av 31, med största avvikelse 6 mm (förut 0,6 mm). Dörrarna delar fasaderna, och kontrollen fogar ihop dem igen på ett 1 cm-gitter.

**Testerna mot port 5192** (mätt):
- `npm run smoke` gav 12 av 12. Med seed 1 hamnar stjärnan nu i `sol-art-inne`, och hjälten plockar upp den inne i förrådet.
- `npm run ihop` gav 18 av 18, med vinsten "Den låg vid Sol Art, längst in i förrådet."

**Bilder** (sett):
- Cycles: `blender/cache/interior_*.png`.
- Spelet och testsidan: scratchpad. Hjälten går in genom dörren till Sol Art, och huset skärs bort så att galleriet syns ovanifrån.

## Öppet

- **Kameran inne** hör till kameradelen.
  - I 7-Eleven stod kameran utanför och skymdes av rummets sidovägg.
  - I Runsten kom den så nära att snittytan fyllde överkanten av bilden.
- **Figurerna inne** lyses av solen och himlen som ute. Spelet bör dämpa solen och lägga till ett varmt ljus där inne (se integrationsanteckningen).
- **Raptorn** når inte det bakre rummet hos Krans, bara hjälten.
- **Grannhusens brandväggar:** när huset är bortskuret kan man ovanför 3 m se in i grannhusets ihåliga skal. Piloten tar bort brandväggarnas ytor mot grannen. Det syns i en smal remsa och är inte rättat.
- **Ekot inne** räknas ur rummets väggar som en smal gata. En egen rumszon kräver en ändring i `audio/engine.js`, som jag inte äger.
- **Kollisionen** går igenom 803 väggsegment mot 79 förut. Jag har inte mätt vad det kostar per bildruta.
- **Ingen människa har gått in i husen.** Webbläsarna utöver Chrome är inte provade.
- **Dörrarnas lägen** är butiksnoder projicerade på fasaden, inte dörrar som har setts på foto.
