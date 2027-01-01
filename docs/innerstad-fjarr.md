# Innerstaden på långt håll (spår långt håll, steg 6)

Grenen `innerstad-fjarr`. Läget 2027-01-01 kväll: lagret är byggt för hela innerstaden med marginal, modulen och testsidan finns, domarna är körda. Inget är inkopplat i spelet: det gör den som håller ihop spåren.

## Vad lagret är

Hela innerstaden som enkla, sanna former: varje hus som en låda med tak och färg på sin riktiga plats och höjd, marken med sina höjder, gator, torg, grönt och vatten inmålat, broar som däck, träd. Det är vad hon ser bortom de detaljerade delarna (som bara laddas inom 150 m), och vad hon ser av ett kvarter som inte är byggt i detalj än.

Två nivåer, båda lagda på världens rutnät (`tools/innerstad/world.py`, en bit = 64 m):

| | Nära | Fjärran |
|---|---|---|
| Bitens sida | 320 m (5 bitar) | 1 280 m (20 bitar, 4 x 4 närbitar) |
| Antal bitar | 806 | 62 |
| Hus | fotavtryck förenklat 0,25 m, tak (platt, brutet sadeltak, spets, kupol, lök), fönsterrader | fotavtryck förenklat 1,2 m, lock (sadeltak blir lock på halva takhöjden), torn och spiror kvar |
| Mark | gitter 8 m, klippt vid strandlinjen med kjol under vattnet | gitter 32 m |
| Markbild | 320 px webp, 1 m per bildpunkt | 320 px webp, 4 m per bildpunkt |
| Träd | OSM:s träd (30 trianglar), skogens kronor var 14:e meter (10 trianglar) | skogens kronor var 30:e meter (16 trianglar) |
| Broar | däck, pelare, räcke på gång- och spårbroar | däck |
| Laddas | inom 640 m från kameran, släpps bortom 800 m | inom 7 000 m, behålls |

En närbit som visas döljer sin del av fjärrbiten. Närbitarnas kanthöjder är lagda på fjärrnivåns gitter så att nivåerna möts.

Ljuset är bakat i hörnfärgerna (öns sol och himmel, samma räkning som kulissens bortre lager: sol med skuggmarsch över ett höjdfält på 2 m, himlens öppenhet i åtta riktningar, studs från marken). Färgerna är strålning och tonmappas som delarna. Inga texturer per hus: fönster, bottenvåningens rutor och en mörkare sockel ritas i fragmentskuggaren ur väggens uv (fack och våningar) och tonas bort med avståndet.

Byggt med ren Python (shapely, numpy, Pillow, gltfpack för packningen), inte Blender: att dra upp 18 000 fotavtryck till lådor är räkning, och Blender lägger inget till. Ett helt bygge tar 40 till 60 sekunder på tolv processer.

## Regler

**Höjd**, i den här ordningen: taggen `height` (från lägsta mark under huset, som OSM räknar); annars `building:levels` genom en tabell som mäts ur de hus som har båda taggarna (3 våningar 16,5 m, 4: 20,0, 5: 24,0, 6: 25,5, 7: 27,0, 8: 27,5); annars hustypens regel (kyrka, skola, skjul, garage och så vidare); annars medianen av de 12 närmaste husen inom 150 m (högst 3 m + 0,12 x ytan, så att en kiosk inte får grannarnas höjd); annars stadsdelens median eller villaregeln utanför stenstaden.

**Form**: `building:part` där delarna täcker minst 60 % av husets yta (då ritas bara delarna), annars fotavtrycket plus delarna. Delar utan hus och `man_made`-torn och skorstenar med höjd ritas som egna kroppar (Kaknästornet är 16 delar utan något hus i OSM). Ett hus av flera skilda kroppar (en relation) ställer varje kropp på sin egen mark.

**Inte hus**: båtar och husbåtar taggade som byggnader i vattnet (77), under jord (3), broar taggade som hus (8).

**Färg**, bestämd av husets id: `building:colour` och `building:material` där de finns, annars en palett per tid och stadsdel i samma familj som Gamla stans uppmätta fasader (`docs/stan-utseende.md`): Gamla stans egen, stenstaden 1880 till 1930 varmare, funkis ljus puts, miljonprogram och senare grått, tegel och glas. Tak: `roof:colour` och `roof:material`, annars svart plåt, grått, ärg och tegelrött i Gamla stans uppmätta andelar. Koppar blir ärg, guld blir guld.

**Mark**: höjdmodellen (`hojd.py`, mark utan hus och broar), målad ur OSM: gator i sin bredd efter klass, torg, gångytor, parker, skog, berg, spår, vatten. Under hus fylls bilden med den öppna markens färg runtom, annars smetar mipnivåerna svart över gatorna.

**Broar**: däck ur OSM:s brolinjer. OSM har inga höjder: höjden tas ur marken där bron möter en markväg och jämnas ut däremellan. Tre höga broar har dessutom ett krön: Västerbron 30,0 m, Tranebergsbron 28,5 m, Liljeholmsbron 17,5 m (däckets höjd i RH2000 över farleden), lagt som en kurva längs hela bron.

## Filer

| Vad | Var |
|---|---|
| Bygget | `tools/innerstad/build_fjarr.py` (`python3 -I tools/innerstad/build_fjarr.py [--only qi,qj] [--jobs N] [--fresh]`) |
| Reglerna (höjd, tak, färg, gatubredd) | `tools/innerstad/fjarr_rules.py` |
| Domarna utan webbläsare | `tools/innerstad/verify_fjarr.py` (läser de packade filerna genom `web/scripts/fjarr_dump.mjs`) |
| Modulen | `web/src/fjarr.js` |
| Testsidan | `web/tests/fjarr.html` |
| Bilderna | `web/scripts/fjarr_bilder.mjs` (`TAG`, `VY`, `EXTRA`) |
| Bildtiden | `web/scripts/fjarr_fart.mjs` (`DEL=ensam,spel`) |
| Det byggda (inte i git) | `src_assets/innerstad/world/fjarr/`, i spelet `/assets/world/fjarr/`: `index.json` (36 kB), `n<i>_<j>.glb/.webp` (806), `f<i>_<j>.glb/.webp` (62), `hus.json` (4,4 MB, varje hus med bit, höjd och källa: för domare och verktyg, spelet läser den inte), `report.json`, `_cache/` |
| Bilderna jag tittat på (inte i git) | `blender/cache/fjarr/` i den här arbetskatalogen: `v4_<plats>.png` (21 platser), `v5_*.png`, `v4_kvall_*`, `v4_tackt_*`, `v4_tacktmark_ovan.png`, `spel_*.png`, arken `sheet_*.jpg` |

## Gränssnittet i `web/src/fjarr.js`

```js
const fjarr = await Fjarr.create({ base, params, ring })   // läser index.json; null om den saknas eller ?fjarr=0
scene.add(fjarr.group)
camera.far = Math.max(camera.far, fjarr.far)               // 7 560 m: siktgränsen plus ringen
fjarr.update(camera, covered)                              // varje bildruta
fjarr.setEvening(k, lit)                                   // 0 dag .. 1 natt, och hur många fönster som lyser
fjarr.settled()                                            // sant när inget laddas
fjarr.stats()                                              // { near: { shown, ... }, far: { shown, ... }, failed, ... }
fjarr.dispose()

Fjarr.bitsWithin(x, z, r)                                  // bitarna inom r meter från en punkt
const f = await Fjarr.attach({ scene, camera, covered })   // allt ovan i ett anrop, hakar på scene.onBeforeRender; f.detach()
```

`covered` säger var detaljerade delar visas: en uppräkning av bitar `[i, j]` eller lådor `{ x0, z0, x1, z1 }` i meter, eller `{ houses, ground }` för att dölja husen och marken var för sig, eller `null`. Ett hus döljs helt med den bit dess punkt ligger i (`bit` i `buildings.json`). Döljandet går genom en mask, en texel per bit, som läses i hörnskuggaren: att byta mängd kostar en liten texturuppladdning, ingen geometri byggs om. Ingenting i modulen vet något om Gamla stan.

URL-växlar: `fjarr=0`, `fjarrnara=<m>`, `fjarrsikt=<m>`, `horisont=0`.

**Dis**: lagret har samma svaga dis mot luftens färg som kulissens bortre lager har i dag (`FJARR.HAZE = [1000, 6000, 0.5]`, kulissens egna tal: börjar vid 1 000 m, full vid 7 000 m, högst hälften). Ingen dimma i scenen. Om Kims "ingen dimma, någonstans" ska läsas så att också detta ska bort sätts tredje talet till 0; då står husen 6 km bort lika skarpa som de nära.

Där datat tar slut står en låg ring av två åsar vid siktgränsen och följer kameran.

## Att koppla in i spelet, och vad som får ge sig

Provat genom `Fjarr.attach` i det riktiga spelet (`fjarr_fart.mjs`, `DEL=spel`): lagret ritas runt Gamla stan bortom kulissens 1 700 m (`covered = Fjarr.bitsWithin(-11.3, 50.5, 1700)`), utan sidfel. Spelets egna filer är inte rörda, så det finns ingen växel i spelet: några rader i `game/area.js` eller `update.js` borde räcka (inte provat). Det som får ge sig:

- Kamerans bortre plan 4 000 m blir 7 560 m. Djupets upplösning med närplanet 0,1 m är inte granskad på håll.
- Kulissens horisontring (`horisont`) stängs av, lagret har sin egen vid siktgränsen.
- Vattnets plan (9 km) skalas 1,8 gånger så att det når siktgränsen.
- Vattnets spegelbild ritar lagret en gång till nära en strand: mätt 2,0 till 2,1 ms på testsidan. Lagret kan lämnas utanför spegelpasset.
- Skymningen: den som äger `dusk.js` anropar `setEvening`.
- Den bakade synligheten känner inte lagret: det ritas alltid (three.js klipper per bit mot synfältet).
- Sömmen mellan kulissens ytterkant och lagrets innerkant (upp till en bit, 64 m) är inte granskad på nära håll.

## Domarna

Alla körda 2027-01-01 på nätström (`pmset -g batt`: "Now drawing from 'AC Power'" före varje körning). Maskinen var belastad av de andra spåren under mätningarna (last 13 till 23), så de absoluta tiderna är snarare för höga än för låga.

### 1. Antal (`python3 -I tools/innerstad/verify_fjarr.py`, sista bygget)

```
hus i datat (buildings.json): 18272; med punkten i ett hämtat block: 18145 (world.json räknar 18146); i de 20 stadsdelarna: 11832
inte hus i lagret: {'boats': 77, 'underground': 3, 'bridges_as_buildings': 8, 'empty': 0} (båtar och husbåtar, under jord, broar taggade som hus, utan yta): 88
hus i lagret: 18057 av 18145 (88 borta, 88 förklarade); i stadsdelarna 11801 av 11832
  varje hus i lagret finns i datat: True; i vattnet (punkten i vatten) byggda som hus: 38 av 115 (77 av dem båtar, inte byggda)
höjdens källa: taggen height 2240; building:levels genom tabellen 8695; hustypens regel 4533; grannarnas median 1674; stadsdelens median 915 (summa 18057)
  i stadsdelarna: taggen height 1748; building:levels genom tabellen 7347; hustypens regel 1382; grannarnas median 987; stadsdelens median 337
  tabellens fel där ett hus har både våningar och höjd (1528 hus): median 2.0 m, 90:e percentilen 6.5 m, snitt -0.6 m
husdelar utan hus som ritas ändå (torn, skorstenar, Kaknästornet): 42
tak: {'pitched (rule)': 9234, 'flat (rule)': 5029, 'pitched (roof:shape)': 2918, 'flat (roof:shape)': 694, 'point (roof:shape)': 151, 'dome (roof:shape)': 30, 'onion (roof:shape)': 1}
fasadfärgens källa: {'house': 1239, 'building:colour': 1379, 'rule': 15289, 'building:material': 150}; takfärgens: {'rule': 15929, 'roof:colour': 1962, 'roof:material': 166}
husdelar (building:part): 5889 i datat, 79 utan hus; husens form: {'parts': 1273, 'outline': 16663, 'outline+parts': 121}
nära (320 m): 806 bitar (0 filer saknas), hus 18057
  trianglar per bit: min 9, median 4380, max 14633, summa 3340693
  byte per bit (glb + bild): min 2392, median 48912, max 216934, summa 40988254
  varav husens trianglar 1441694, markens 1898999; glb 34919752 byte, bilder 6068502 byte
fjärran (1280 m): 62 bitar (0 filer saknas), hus 18057
  trianglar per bit: min 724, median 11446, max 30532, summa 759968
  byte per bit (glb + bild): min 14546, median 160898, max 438746, summa 10797116
  varav husens trianglar 610662, markens 149306; glb 10142308 byte, bilder 654808 byte
broar: {'ways': 958, 'stretches': 7094}; träd: {'osm': 8290, 'woods_near': 56947, 'woods_far': 12449}
kulissen i dag (docs/kulissen.md): 3 227 hus på 345 707 trianglar, 26 MB på disk, 15,6 MB över nätet
```

Mot kulissen: fjärrnivån ensam har 5,6 gånger så många hus på 2,2 gånger så många trianglar och 10,3 MB. Båda nivåerna tillsammans är 51,8 MB på disk, men ingen laddar allt: se punkt 4.

Höjdens källa i klartext: 12 % av husen har en mätt höjd, 48 % en höjd ur våningstalet, 40 % en gissning (typ, grannar eller stadsdel). I stadsdelarna är gissningarna 23 %.

### 2. Sanning: höjder vid kända hus

```
hus                                      OSM-id  taggad m  lagret m  skillnad  källa i lagret / taggen som jämförs
Stockholms stadshus                      r29368     106.0     106.0      -0.0  levels / högsta delens tagg
Kaknästornet                         w593144774     155.0     150.7      -4.3  delar / högsta delens tagg (inget hus i OSM)
Katarina kyrka                        w37079169      64.5      64.5      -0.0  height / husets tagg
Högalidskyrkan                         r1257127      68.5      70.2      +1.7  height / husets tagg
Engelbrektskyrkan                     w21572801      65.0      65.0      -0.0  kind / högsta delens tagg
Skatteskrapan                         w37046494      85.5      85.5      +0.0  height / husets tagg
Wenner-Gren Center                    w23511958      74.0      74.0      +0.0  height / husets tagg
Söder Torn                            w37299689      86.0      86.0      -0.0  height / husets tagg
DN-skrapan                           w247981011      84.0      84.0      +0.0  height / husets tagg
Storkyrkan                             w8049504      63.0      63.0      -0.0  height / husets tagg
Riddarholmskyrkan                     w23841420      87.0      87.0      -0.0  height / husets tagg
Tyska kyrkan                           w8049509      96.0      96.0      +0.0  height / husets tagg
Klara kyrka                          w163637452     116.0     116.0      +0.0  height / husets tagg
Sofia kyrka                         w1350868500      78.0      78.0      +0.0  height / husets tagg
Oscarskyrkan                          w32137548      76.0      76.0      +0.0  height / husets tagg
Hedvig Eleonora skola               w1284697726      26.0      26.0      -0.0  height / husets tagg
Sankt Johannes kyrka                  w42037293      86.5      86.5      -0.0  height / husets tagg
Norra kungstornet                    w121566299      60.0      60.0      +0.0  height / husets tagg
Folksamhuset                          w42672700      80.0      80.0      +0.0  height / husets tagg
Gustaf Vasa kyrka                     w35275663      30.0      30.0      +0.0  kind / högsta delens tagg
Nordiska museet                      w348345482      64.0      64.0      -0.0  height / husets tagg
Adolf Fredriks kyrka                  w42038493      43.5      43.5      -0.0  height / husets tagg
Maria Magdalena kyrka                w156840831      45.0      45.0      +0.0  height / husets tagg
23 hus: skillnadens median 0.0 m, största 4.3 m; inom 1 m: 21, inom 3 m: 22
  (lagrets höjd: högsta packade hörn inom fotavtrycket minus lägsta mark under huset; taggen height räknas i OSM från marken)
```

Vad domaren visar och inte visar: för hus med höjdtagg visar den att taggen överlever hela vägen in i den packade filen. De 15 800 husen utan höjdtagg kan den inte döma; där är tabellens eget fel måttet (median 2,0 m, var tionde hus mer än 6,5 m fel). Hötorgsskraporna har inget namn i OSM och står inte i tabellen; den nordligaste (w121854817) har taggen 72 m.

Kaknästornet, 4,3 m: förklarat. Tornets 16 delar delar en mark, den lägsta under hela gruppen (18,6 m i spelets höjd, sockelbyggnaden ligger i en sluttning), och domaren mäter från marken vid själva skaftet (22,8 m). Toppen står på 173,6 m i spelets höjd. Högalidskyrkan, 1,7 m: samma sak i mindre skala (huset är en relation på en kulle).

### 3. Sanning: lagrets hus mot Gamla stans riktiga delar

```
hus i Gamla stans delar: 418; av dem i lagret: 418; saknas i lagret: []
(a) delarnas vägghörn mot fotavtrycket lagret byggts av, största avstånd per hus: median 0.00 m, 95:e percentilen 0.73 m, största 15.85 m; hus inom 1 m: 397 av 416
    de sämsta: r34394 15.9 m (Stockholms slott), r229837 4.6 m (Förvaltningshuset), w1097511216 3.8 m (-), w526577871 3.5 m (Wichmannska huset), w1097581332 3.4 m (-), w41080558 3.2 m (-)
(b) det packade lagrets vägghörn (18802 hörn i bitarna n-1_-1, n-1_0, n-2_-1, n0_-1, n0_0) mot samma fotavtryck och deras husdelar: median 0.3 cm, 99:e percentilen 1.6 cm, största 231.4 cm; inom 0,3 m: 99.9 %
    (packningen lägger hörnen på ett gitter om ungefär 2 cm, och fotavtrycken förenklas med 0,25 m i närnivån)
```

19 av 416 hus skiljer mer än en meter mellan Gamla stans delar och det fotavtryck lagret byggts av. Det är delarna som avviker från dagens OSM (slottet är byggt för sig, och några hus har ritats om i OSM sedan ön byggdes), inte lagret från sitt data: (b) visar att lagret ligger på sitt fotavtryck inom centimetrar.

### 4. Byte per gången kilometer

```
fjärrnivån, allt på en gång: 10797116 byte (10.3 MB), 62 bitar
Skanstull - Götgatan - Slussen - Gamla stan - Sveavägen - Odenplan: 4.68 km; vid start 21 bitar, 1434088 byte; på vägen 71 nya bitar, 5376302 byte = 1123 kB per km
Hornstull - Hornsgatan - Slussen - Strandvägen - Karlaplan: 4.59 km; vid start 23 bitar, 1173430 byte; på vägen 70 nya bitar, 5688492 byte = 1210 kB per km
inne i Gamla stan: Slussen - Västerlånggatan - Norrbro: 0.87 km; vid start 22 bitar, 1555360 byte; på vägen 14 nya bitar, 1141244 byte = 1282 kB per km
  (filernas storlek på disk: glb med meshopt och bilden som webp; över nätet blir de knappast mindre)
```

Budgeten i klartext: 10,3 MB en gång (mot kulissens 15,6 MB i dag), 1,2 till 1,6 MB där hon startar, sedan 1,1 till 1,3 MB per kilometer. Räknat ur filstorlekarna och laddningsreglerna, inte mätt i en webbläsares nätverkslogg.

### 5. Bildtid

Metoden i `web/scripts/fart.mjs` (ABL): rutor ritade för hand, var och en stängd med `gl.finish` och en läst bildpunkt, processorn bromsad 4 gånger, 1280 x 720, 120 rutor, `SLOT_EXCLUSIVE=1`, mot committad kod genom `domare.sh` (träd `014cbdcfdbe1`, commit `8f1239e`).

Lagret ensamt (testsidan, kameran vrids 60 grader över rutorna), `domare.sh fjarr_fart_ensam`:

```
{"del":"lagret ensamt","plats":"slussen_hog","serieMs":4,"p95":5.2,"anrop":96,"trianglar":476309,"nara":19,"fjarran":62,"throttle":4}
{"del":"lagret ensamt","plats":"gotgatan","serieMs":3.1,"p95":4.8,"anrop":64,"trianglar":264212,"nara":22,"fjarran":62,"throttle":4}
{"del":"lagret ensamt","plats":"skeppsbron","serieMs":5.5,"p95":6.8,"anrop":132,"trianglar":597744,"nara":24,"fjarran":62,"throttle":4}
{"del":"lagret ensamt","plats":"vasterbron_ost","serieMs":6.1,"p95":8.8,"anrop":216,"trianglar":1133303,"nara":21,"fjarran":62,"throttle":4}
{"del":"lagret ensamt","plats":"sveavagen","serieMs":5.2,"p95":6.1,"anrop":84,"trianglar":386211,"nara":20,"fjarran":62,"throttle":4}
{"del":"lagret ensamt","plats":"odenplan","serieMs":5.7,"p95":6.6,"anrop":105,"trianglar":512235,"nara":25,"fjarran":62,"throttle":4}
{"del":"lagret ensamt","plats":"kaknas","serieMs":6.5,"p95":13,"anrop":230,"trianglar":1326265,"nara":23,"fjarran":62,"throttle":4}
{"del":"lagret ensamt","plats":"ovan","serieMs":5.5,"p95":6.4,"anrop":94,"trianglar":480670,"nara":18,"fjarran":62,"throttle":4}
{"del":"lagret ensamt, utan spegelbild","plats":"slussen_hog","serieMs":4.1,"p95":5.5,"anrop":96,"trianglar":476309,"nara":19,"fjarran":62,"throttle":4}
{"del":"lagret ensamt, utan spegelbild","plats":"gotgatan","serieMs":3.1,"p95":4.4,"anrop":64,"trianglar":264212,"nara":22,"fjarran":62,"throttle":4}
{"del":"lagret ensamt, utan spegelbild","plats":"skeppsbron","serieMs":3.5,"p95":5.2,"anrop":73,"trianglar":298943,"nara":24,"fjarran":62,"throttle":4}
{"del":"lagret ensamt, utan spegelbild","plats":"vasterbron_ost","serieMs":4.1,"p95":5.3,"anrop":113,"trianglar":561662,"nara":21,"fjarran":62,"throttle":4}
{"del":"lagret ensamt, utan spegelbild","plats":"sveavagen","serieMs":3.7,"p95":5,"anrop":84,"trianglar":386211,"nara":20,"fjarran":62,"throttle":4}
{"del":"lagret ensamt, utan spegelbild","plats":"odenplan","serieMs":4,"p95":5.4,"anrop":105,"trianglar":512235,"nara":25,"fjarran":62,"throttle":4}
{"del":"lagret ensamt, utan spegelbild","plats":"kaknas","serieMs":4.4,"p95":5.6,"anrop":123,"trianglar":649755,"nara":23,"fjarran":62,"throttle":4}
{"del":"lagret ensamt, utan spegelbild","plats":"ovan","serieMs":4,"p95":5.4,"anrop":94,"trianglar":480670,"nara":18,"fjarran":62,"throttle":4}
{"del":"bara fjärrnivån","plats":"slussen_hog","serieMs":3.8,"p95":4.7,"anrop":80,"trianglar":433949,"nara":0,"fjarran":62,"throttle":4}
{"del":"bara fjärrnivån","plats":"gotgatan","serieMs":2.9,"p95":4.1,"anrop":47,"trianglar":213826,"nara":0,"fjarran":62,"throttle":4}
{"del":"bara fjärrnivån","plats":"skeppsbron","serieMs":3.2,"p95":4.6,"anrop":60,"trianglar":262790,"nara":0,"fjarran":62,"throttle":4}
{"del":"bara fjärrnivån","plats":"vasterbron_ost","serieMs":3.8,"p95":5,"anrop":93,"trianglar":532881,"nara":0,"fjarran":62,"throttle":4}
{"del":"bara fjärrnivån","plats":"sveavagen","serieMs":3.3,"p95":4.8,"anrop":65,"trianglar":319434,"nara":0,"fjarran":62,"throttle":4}
{"del":"bara fjärrnivån","plats":"odenplan","serieMs":3.5,"p95":5,"anrop":81,"trianglar":438187,"nara":0,"fjarran":62,"throttle":4}
{"del":"bara fjärrnivån","plats":"kaknas","serieMs":3.9,"p95":4.8,"anrop":100,"trianglar":595080,"nara":0,"fjarran":62,"throttle":4}
{"del":"bara fjärrnivån","plats":"ovan","serieMs":3.8,"p95":4.5,"anrop":82,"trianglar":440436,"nara":0,"fjarran":62,"throttle":4}
```

Tiden är hela rutan på testsidan: himlen, vattnet och efterbehandlingen ingår. Utan spegelbild 3,1 till 4,4 ms, 64 till 123 ritanrop och 264 000 till 650 000 trianglar i synfältet. Spegelbilden dubblar lagret där den ritas (Skeppsbron, Västerbron, Kaknäs): 2,0 till 2,1 ms mer, upp till 6,5 ms, 230 anrop och 1,3 miljoner trianglar. På Sveavägen, Odenplan och uppifrån skiljer 1,5 ms med samma antal anrop: spegelpassets fasta kostnad eller brus från maskinens last, mätningen skiljer dem inte åt.

Lagret ovanpå Gamla stan i spelet, vid öns vidaste vyer, tre omgångar utan och med om vartannat, `domare.sh fjarr_fart_spel`:

```
{"del":"spelet","plats":"skeppsbron","utanMs":10.6,"medMs":12.9,"skillnadMs":2.4,"omgangar":[[10.7,12.9],[10.6,13],[10,12.4]],"anropUtan":61,"anropMed":121,"trianglarUtan":1,"trianglarMed":1,"fjarran":62,"nara":19,"throttle":4}
{"del":"spelet","plats":"slussen","utanMs":9.8,"medMs":11.3,"skillnadMs":1.8,"omgangar":[[9.9,11.3],[9.8,11.6],[8.7,10.6]],"anropUtan":90,"anropMed":134,"trianglarUtan":1,"trianglarMed":1,"fjarran":62,"nara":22,"throttle":4}
{"del":"spelet","plats":"stortorget","utanMs":26.8,"medMs":29.4,"skillnadMs":2.6,"omgangar":[[21,29.2],[26.8,29.4],[27.8,30.3]],"anropUtan":339,"anropMed":398,"trianglarUtan":1,"trianglarMed":1,"fjarran":62,"nara":19,"throttle":4}
```

Lagret lägger 1,8 till 2,6 ms och 44 till 60 ritanrop på en ruta i spelet. `trianglar` är 1 i de raderna: räknaren lästes efter efterbehandlingens enda triangel, ett fel i mitt skript, så trianglarna i spelets vy är inte mätta. Stortorgets första omgång (21 mot 29,2) är brus från maskinens last; de två andra ger 2,5 och 2,6.

Inte mätt: en iPad. Allt ovan är en Mac med bromsad processor, och grafikkortet är inte bromsat.

### 6. Bilderna

Tagna genom headless Chrome (`slot.sh`, servern på 127.0.0.1), 1280 x 720, och sedda med egna ögon. `v4` är tagna före de två sista ombyggnaderna (krönets kurva, tornens tak), som bara ändrar broar och spetsiga torn; Västerbron, Stadshuset, Slussen, Fjällgatan och Odenplan är tagna om efteråt.

Staden går att känna igen:

- **Slussen mot norr, från Katarinahissens höjd**: Gamla stan som en ö med sina spiror, Stadshuset till vänster, stadens höga hus och fler spiror bakom, ett smalt torn i förgrunden (sannolikt Katarinahissen), mörkblått vatten med vågor.
- **Skeppsbron mot öster**: Skeppsholmen med kyrkans kupol, de långa gula husen, det röda, spegelbilden i vattnet.
- **Västerbrons krön**: österut Norr Mälarstrands husrad i pastell med spegelbild och stadens spiror bakom, västerut Långholmens skog och Mariebergs höghus.
- **Sveavägen från Sergels torg**: Hötorgsskrapans glasskiva till vänster, gatan rak mot norr med fasadrader.
- **Fjällgatan**: över vattnet till Skeppsholmen, Kastellholmen med det röda Kastellet, Gamla stans spiror.
- **Kaknästornets höjd**: Gärdets gröna fält med sina gångar, staden bakom ända till horisonten.
- **Rakt uppifrån, 900 m**: läses som Stockholm: öarna, broarna, Östermalms rutnät, parkerna.
- **Stadshuset från vattnet**: tegeltorn med kopparhuv och gyllene topp, tre småtorn med ärgade lökar, spegelbild.
- **Kvällen** (`kvall=0.8`): mörk himmel, en del av fönstren lyser varmt.
- **Döljandet** (`tackt=gamla`): Gamla stans hus borta, resten kvar; med `tacktmark=1` också marken, vattnet syns där ön var.

Det som ser fel eller svagt ut:

1. **Marken på nära håll är en suddig bild.** En bildpunkt är en meter: gator blir grå fält med ljusa och mörka moln, inga kantstenar, inga linjer. Från gatan i en stadsdel utan detaljerade delar (Kungsgatan, Odenplan, Götgatan) är det här det svagaste. På håll och uppifrån är marken bra.
2. **Fönstren är stora grå rutor, likadana på alla hus**, och bottenvåningen stora grå fyrkanter, inga portar. På 100 m och mer ger de rätt rytm, på 20 m ser husen ut som en leksaksmodell.
3. **Skogens träd är tält**: Långholmen och Skeppsholmen i fjärrnivån är pyramider i rad. Kulissens träd är rundare. OSM:s enstaka träd (alléerna) ser bra ut.
4. **Slussen är en blek kulle.** Höjdmodellen visar bygget och OSM de nya vägarna; marken blir nästan vit i solen och knölig.
5. **Ljusa fasader i sol bränner ut mot vitt** (förgrunden vid Slussen).
6. **Broarna är nakna grå skivor.** Vägbroar har inga räcken (parallella däck stod med väggar emellan), och en tunn ljus linje syns i skarven mellan däck på Västerbron. Från däcket fyller den grå skivan halva bilden.
7. **En prickig mörk rand längs stränderna** på håll (Fjällgatan, Slussen): vattnets egen strandräkning mot markens kjol under ytan. Inte z-strid på ytan, men det syns.
8. **Tyska kyrkans spira är en tegelpelare med en liten mörk topp**: taggarna ger hela delen tegelfärg och taket en låg höjd. Samma risk för andra kyrkor med sparsam taggning.
9. **Ett träd står genom en kiosk** på Kungsgatan (OSM:s träd mot ett litet hus).
10. **Götgatsbacken bular**: marken på 8 m gitter mellan husrader ger en rundad rygg, och husens fötter står på sin lägsta mark så en sockel syns i backen.

Inte sett: hus som svävar, hus i vattnet, hål i marken, saknade broar, z-strid vid vattnet, världens kant från gatunivå (ringen täcker den; rakt uppifrån syns var datat slutar).

Vad som skulle lyfta mest: marken på nära håll (gatans yta, kantsten och trottoar som geometri eller en skarpare bild inom 100 m), sedan två eller tre fönstertyper per tid med port i bottenvåningen, sedan rundare skog.

## Overifierat

- **Broarnas krön.** Segelfri höjd enligt sekundära källor: Tranebergsbron 25,2 m (Wikipedia och en brolista från SMBF 2007, överens), Liljeholmsbron 14,7 m fasta spannet (SMBF och trafikkontoret, överens), Västerbron 26 m enligt Wikipedia men 23,2 m i SMBF:s lista (källorna går isär). Däckets höjd över det (2 till 4 m balk och vattenstånd) är min gissning. Wikipedia anger Tranebergsbron som 32 m hög, vilket kan betyda att däcket ligger några meter högre än lagrets 28,5.
- **Övriga höga broar har inget krön**: Skanstullsbron, Johanneshovsbron (32 m segelfri höjd), Årstabroarna, Essingeleden, Centralbron tar sin höjd ur marken i ändarna och är sannolikt för låga eller för plana. Inte granskat i bild.
- **iPad**: ingen mätning.
- **Nätet**: byte per kilometer är räknat ur filerna, inte mätt.
- **Djupet** med bortre planet på 7 560 m och närplanet 0,1 m i spelet.
- **Sömmen mot kulissen** på nära håll, och lagret i spelet medan hon rör sig (bara stående vyer är provade).
- **Kvällen i spelet**: `setEvening` är bara sedd på testsidan.
- **Husen utan höjdtagg** (88 % av alla): måttet är tabellens fel, ingen yttre källa.

## Nästa steg

1. Koppla in `Fjarr.attach` i spelet bakom en växel (den som äger `game/area.js`), med de delar som är laddade som `covered`.
2. Marken på nära håll.
3. Fönstertyper och portar.
4. Rundare skog i fjärrnivån.
5. Krön på de övriga höga broarna, och räcken som inte blir väggar.
6. Mät på en iPad.
7. Rätta trianglräknaren i `fjarr_fart.mjs` (läs före efterbehandlingen).
