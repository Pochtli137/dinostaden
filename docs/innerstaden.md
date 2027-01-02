# Innerstaden: hela Stockholms innerstad som en strömmad värld

Kim 2027-01-01: "bygg hela stockholms innerstad. dinosar, människor och bilar och cyklar. vi återkommer till storyn och minigames i relation till det utbyggget."

Det här dokumentet är specen som bygget arbetar efter. Det som är mätt är märkt med källa. Designen är samordnarens, inte beslutad av Kim; valen som är Kims står sist.

## Vad som beställts, och hur det är läst

- **Hela innerstaden** går att gå, cykla och köra i, i ett stycke, utan att byta område.
- **Dinosaurier, människor, bilar och cyklar** finns överallt i den. Läsningen av "bilar och cyklar" (samordnarens): trafik som rör sig på gatorna, och fordon som hon kan ta, som cykeln, motorcykeln och bilen i Gamla stan i dag.
- **Berättelse, uppdrag och minispel** väntar. Världen byggs utan dem.
- Kims stående beslut gäller: inga vapen och ingen dör, ingen dimma, farterna och taken för dinosaurier, lokalt först.

## Hur stor innerstaden är (egen räkning ur OpenStreetMap 2027-01-01, en källa)

| Avgränsning | Yta med vatten | Hus | Vägar (OSM-linjer) |
|---|---|---|---|
| Gamla stan (stadsdelen) | 0,61 km² | 423 | 671 |
| Innanför tullarna: Gamla stan, Riddarholmen, Skeppsholmen, Norrmalm, Vasastaden, Östermalm, Kungsholmen, Marieberg, Fredhäll, Kristineberg, Stadshagen, Södermalm, Långholmen, Reimersholme | 22,2 km² | 9 330 | 20 000 |
| Därtill Djurgården, Ladugårdsgärdet, Norra Djurgården, Hjorthagen, Lilla och Stora Essingen (alla 20 stadsdelar i stadsdelsområdena Södermalm, Kungsholmen och Norra innerstaden) | 45,3 km² | 11 837 | 27 583 |

Den omslutande rutan är 10,8 x 8,1 km. Av husen har 74 % våningsantal (`building:levels`), 15 % höjd och 15 % takform i OSM. Träd som punkter: 5 051.

**Datat byggs för alla 20 stadsdelar. Ordningen utåt från Gamla stan:** Södermalms norra kant vid Slussen, Norrmalm söder om Centralen, resten innanför tullarna, sedan Djurgården, Gärdet, Hjorthagen och Essingeöarna.

## Vad dagens motor och kedja tål (inventeringen 2027-01-01, rader i koden på `f6af0f5`)

| Del | I dag | Vid innerstadens storlek |
|---|---|---|
| Navet (`web/src/city.js` `loadFullMask`, `labelIsland`) | hela öns mask i en matris (2 824 x 3 251 celler à 0,25 m, 9,2 MB) och etiketter över hela ön (cirka 70 MB) | rutan 10,8 x 8,1 km är 1,4 miljarder celler: går inte som en matris |
| Terrängen (`web/src/terrain.js:359-394`) | en textur och Float32-fält över hela området (728 x 835 à 1 m) | 87 miljoner celler |
| Synligheten (`pvs/index.json`) | ett fast rutnät per ö, bakat i Chrome på 17 till 32 min | 10 till 19 timmar om det skalas rakt |
| Områden (`web/src/game/area.js:133-225`) | ett i taget: `dropRegion` river allt, `enterRegion` bygger nytt, 2,2 till 7 s | ingen sömlös väg mellan områden finns |
| Delarna (`web/src/city.js:46-69`) | 64 m, laddas inom 150 m, släpps bortom 220 m, två i taget | det här skalar: delarna är redan strömmade |
| Byggkedjan | `build_city.py` (30 s) och Blender per del (median 8,3 s, en del 2 082 s); 18 handbyggda landmärken, 4 egna kedjor, 5 navpass | per del skalar; handarbetet gör det inte |
| Gamla stans tillgångar | 168 MB på disk, 996 filer; 214 MB hämtade på en promenad på 1 500 m | rakt skalat cirka 3,7 GB innanför tullarna |
| Minnet | GPU 678 till 942 MB, ljuskartor 440 MB för de laddade delarna | nya delar måste vara lättare än Gamla stans |
| Dinosaurierna | 30 zoner i `city.json`, 8 handlagda platser i `director.js:92-101` | zoner måste komma ur datat |
| Folket | 36 planer, vägpunkter var 7:e meter längs gatornas mittlinjer | skalar om vägpunkterna kommer per del |
| Fordonen | fyra handställda, ingen trafik finns | trafiken är ny |
| Koordinaterna | ett tangentplan kring Stortorget (59,32501 N, 18,07079 E), Gamla stan och Skeppsholmen i samma ram | felet i planet vid 5 km är av storleken millimeter (egen räkning d³/3R²) |

Delarna, ramen och reglerna för fasader bär (färgen på 408 av Gamla stans 900 fasader kommer redan ur regler, inte ur foton eller mätning). Det som inte bär är allt som laddas helt för ett område, bytet av område, och handarbetet.

## Designen

### 1. En värld, ett fönster som följer henne

Innerstaden är ett enda område, `innerstaden`, bakom växeln `?varld=1` tills Kim sagt sitt. Gamla stan och Skeppsholmen ligger i samma ram och deras byggda delar används som de är.

Allt som i dag laddas helt för en ö blir **bitar på disk och ett fönster i minnet**:

- Navet, terrängen, zonerna, vägpunkterna, vägnätet och sakerna i gatan sparas per bit (en bit är en del, 64 m).
- I minnet finns ett fönster kring henne (förslag 1 280 m i sida: 26 miljoner navceller, cirka 80 MB med etiketter). Matriserna är de samma som i dag, men deras origo flyttar när hon rör sig, och nya rader fylls ur bitarna.
- Det som lever (dinosaurier, folk, trafik) finns bara i fönstret, som i dag: dinosaurier släpps redan bortom 160 m och folk flyttas inom 110 m.

Skälet till fönstret framför en omskrivning till rena bitar: allt som läser navet i dag läser origo, bredd, höjd och cellstorlek. Med ett fönster står de läsarna kvar.

**Domaren för motorn:** Gamla stan själv serverad genom bitar och fönster ska gå igenom skyddsnätet och öppet spel med samma svar som i dag. Samma spel, samma tester, ny grund.

### 2. Kedjan: ett block i taget, helt ur data

- Världen byggs i block (förslag 1 024 m i sida, med marginal så att hus och gator vid kanten blir hela). Ett block går genom samma kod som Gamla stan och Skeppsholmen: plan och nav (`tools/slice/build_city.py`, `build_region.py`), delar i Blender (`build_city_tiles.py`), packning.
- Inget handarbete i ett block: inga landmärken, inga egna kedjor, inga navpass. Fasaderna görs av reglerna. Landmärken läggs på efteråt, ett i taget, som i Gamla stan.
- Höjderna: våningsantal ur OSM där det finns (74 %), annars grannarnas. Laserdata ger riktiga höjder och takformer och är en uppgradering som kräver Kims inloggning (se valen).
- Nya delar ska vara lättare än Gamla stans: inga inredda rum, delade material, och antingen inga ljuskartor eller ljus i hörnen. Målen sätts av provblocket (se rattarna nedan).
- Blender körs parallellt över kärnorna. Rakt skalat är det 10 timmar Blender i serie för området innanför tullarna (egen räkning ur 16 min per 0,57 km²).

**Domaren för kedjan:** ett provblock (Södermalm vid Slussen) med bilder som samordnaren tittar på, talen per del (trianglar, ritanrop, byte), och att varje gata går att nå till fots.

### 3. Långt håll

Gator som Götgatan och Sveavägen ger sikt på över en kilometer. Bortom de laddade delarna ritas hela innerstaden som lådor med tak och färg, i bitar om 320 m, som kulissens hus i dag (3 227 hus på 345 707 trianglar). Delarna under henne döljer sina lådor.

### 4. Livet

- **Dinosaurierna:** zoner ur datat per bit (torg, parker, breda gator), regissören oförändrad med Kims tak.
- **Folket:** vägpunkter per bit, samma planer.
- **Trafiken (ny):** bilar och cyklister som följer vägnätet ur OSM (körriktning, filer, cykelbanor), stannar för henne och för varandra, och flyr för dinosaurier. Ingen dör: en bil stannar, den kör inte på någon.
- **Fordon att ta:** parkerade cyklar och bilar som ställs ut av en regel nära henne, med samma klasser som i dag (`bike.js`, `vehicles.js`).

### 5. Leverans

Rakt skalat väger världen flera GB i tiotusentals filer. Den ligger inte i git, och den ryms inte i en deploy på Vercel: källfilerna i en deploy får väga högst 1 GB på Pro (100 MB på Hobby) och vara högst 15 000 (Vercels dokument Limits, läst 2027-01-01; dagens deploy är 478 MB i 2 800 filer). Världen behöver alltså en egen lagring som spelet hämtar bitar och delar från, till exempel Vercel Blob (0,023 dollar per GB och månad enligt Vercels guide, läst samma dag). Valet gjordes 2027-01-01, se Lagringen nedan.

#### Lagringen (Kim 2027-01-01: "lägg världen på egen lagring")

Världen ligger på en publik Vercel Blob-lagring, `dinostaden-varld` (`store_vvFpNK49ZRoR1T6v`, region `arn1`, Stockholm), kopplad till Vercel-projektet `dinostaden`. Valet av just Vercel Blob är samordnarens: samma konto och samma inloggning som deployen, inget nytt konto. Spelets deploy bär inte världen längre.

**Hur det hänger ihop**

- **En mapp per version.** `web/scripts/world_publish.mjs` räknar en version ur varje fils sökväg och innehåll (tolv hexsiffror) och laddar upp till `v/<version>/`. En mapp ändras aldrig efter att den skrivits, filerna cachas i ett år, och sist skrivs `_klar.json`; utan den är versionen inte publicerad. Samma värld ger samma version, så en andra körning laddar inte upp något.
- **Bygget bär adressen.** `web/scripts/deploy.sh` publicerar först (eller finner världen publicerad) och bygger med `VITE_WORLD_BASE`. `web/src/versions.js`, den enda platsen där spelets adresser får sin version, pekar varje `/assets/world/`-adress till mappen. En deploy hör alltså ihop med en bestämd värld: kod och värld blandas aldrig, och en äldre deploy fortsätter fungera så länge dess mapp ligger kvar.
- **Lokalt är inget ändrat.** Utan variabeln (utvecklingsservern, testservern, domarna) är världen länken `web/public/assets/world`. En testserver startad med `VITE_WORLD_BASE=<adress>` hämtar världen från lagringen.
- **Vad som skickas.** Snittet (`bitar/`, inte provsnitten), de block snittet nämner (`varld.json` `regions`), lagret för långt håll, de delade texturerna och trafikens nät. Inte drivarens logg och tabell, byggenas egna cachar och rapporter, eller block som är byggda men inte inskurna.
- **Inloggningen.** En kortlivad token (OIDC, 12 timmar) ur Vercel-CLI:ts egen inloggning; verktyget hämtar en ny när den gamla gått ut (`vercel env pull`). Den länkade katalogen är `blender/cache/innerstad/lagring/` (utanför git). CLI:t lade också en skrivnyckel för lagringen i katalogens `.env.local`; verktyget läser den inte.
- **Skydd.** Verktyget vägrar ladda upp medan blockdrivaren håller sitt lås, stannar om en fil ändras på disk under uppladdningen, och skriver aldrig över en fil i en version.

```
cd web && node scripts/world_publish.mjs            # publicera (eller finn den publicerad); sista raden är adressen
cd web && node scripts/world_publish.mjs --dry      # versionen och vad som skulle skickas
cd web && node scripts/world_publish.mjs --lista    # versionerna i lagringen
cd web && node scripts/world_publish.mjs --ta-bort <version>   # ta bort en version, bara på begäran
```

**Mätt 2027-01-01 (egna mätningar, en körning var om inget annat står)**

| Vad | Svar |
|---|---|
| Första versionen, `e0d99aca91b0` | 3 923 filer, 251,5 MB, samma filer som följde med i deploy 18 (versionen räknad ur kopian av deployen och ur den levande katalogen: lika); uppladdningen tog 326 s |
| Leveransen mot dagens deploy, fyra filer med `curl` | lagringen svarar med `access-control-allow-origin: *`, brotli för JSON, GLB och `.bin` (14 869 mot 14 860 byte, 164 696 mot 162 899, 256 119 mot 255 389), `cache-control: public, max-age=31536000`; svarstid vid kall cache 0,13 till 0,22 s |
| Spelet mot en testserver med lagringen, sju vyer i realtid | inga sidfel, inget svar över 400; 331 filer och 32 MB kom från lagringen, ingen världsfil från spelets egen adress |
| Samma sju vyer mot produktionens (världen i deployen) | bilderna lika: medelskillnad 1,5 till 1,8 av 255 per kanal, 0,01 till 0,27 % pixlar som skiljer mycket (folk, vatten, moln); samordnaren såg dem |
| Det byggda spelet (`DRY=1 sh scripts/deploy.sh`, serverat med `serve_dist.mjs`) | deployen 2 825 filer och 478 MB (med världen i deployen 6 748 och 738); röktestet "alla 17 kontroller gick igenom", "404: []"; världen som ovan |
| Genvägen `?shortcut=gotgatan` (blockets eget område, trottoarbilden läst genom en canvas) | spelar, inga sidfel; två valfria filer som blocken saknar svarar 404 (`things.json`, `pvs/index.json`), som i produktionen i dag |
| Produktionen efter deploy 19 (2027-01-01 23:53) | röktestet "alla 17 kontroller gick igenom", "404: []"; sju vyer: inga sidfel, 327 filer och 32 MB från lagringen, ingen världsfil från spelets egen adress; genvägen `?shortcut=gotgatan` spelar |

**Världen med alla 59 block, 2027-01-02:** version `a57dc310b79a`, 27 907 filer och 2 100,6 MB, publicerad 03:48 ("published a57dc310b79a: 2040 files sent, 85.7 MB, 204 s" i den andra körningen; den första stannade efter 42 minuter vid fil 25 832 av 27 907 på "This blob already exists": en skrivning vars svar gått förlorat låg redan i lagringen, och omförsöket nekades. `world_publish.mjs` frågar nu lagringen i det fallet och går vidare om filen där har rätt storlek). Uppladdningen tog 45 minuter i allt. `e0d99aca91b0` ligger kvar och är den produktionen läser tills nästa deploy. `varld.json` är 38,8 MB och 11,2 MB över nätet med brotli (curl mot lagringen, 1,7 s härifrån). Med uträkningen nedan: omkring 14 cent för uppladdningen och 5 cent i månaden för versionen (samordnarens uträkning ur listpriserna).

Dömt mot den versionen på trädet `894cd316d7fa` (samma spelkod som `d2a22d611796`, bara `world_publish.mjs` skiljer): `lagring_bevis` "domarens testserver bär lagringens adress", `varld_lagring` "varld_spel: 68 av 68 ok, 747 s". Samordnarens sond gick dessutom till tolv gator i de nya blocken med världen från lagringen: inga sidfel, inget svar över 400, titelbilden efter 11,0 s, varje plats inne på 0,7 till 9,9 s (den första med kall cache).

Deploy 20 (2027-01-02 13:05) läser den versionen. Samma tolv gator mot produktionen: inga sidfel, inget svar över 400, titelbilden efter 17,1 s, varje plats inne på 0,9 till 16,6 s (den första med kall cache).

**Vad det kostar** (Vercels dokument "Vercel Blob Pricing and Limits", uppdaterat 2026-12-16, primär källa; priserna är sidans förvalda region, Stockholm kan ligga annorlunda; uträkningarna är samordnarens)

| Post | Pris | Här |
|---|---|---|
| Lagring | 0,023 dollar per GB och månad | 0,25 GB i dag: under en cent i månaden; hela världen 1 till 2 GB: 2 till 5 cent per version som ligger kvar |
| Uppladdning | 5 dollar per miljon skrivningar | 3 923 filer: 2 cent; hela världen, omkring 25 000 filer: omkring 13 cent per publicerad version |
| Nedladdning | 0,05 dollar per GB, plus 0,06 per GB när cachen missar | de sju vyerna drog 32 MB: under en halv cent per sådan session |

Kontot är Pro, där förbrukningen dras från månadens kredit. Gränserna som rör oss: 75 skrivningar i sekunden, filer över 512 MB cachas inte (ingen fil är i närheten).

**Inte mätt:** en kall spelare i Sverige på mobilnät, iPad och Safari. Vad en riktig session i världen drar är inte mätt (de sju vyerna är ett hopp mellan fem platser, ingen promenad). Priserna för regionen Stockholm är inte avlästa.

**Kända svagheter:** bygget kopierar länkens hela innehåll till `web/dist` (över 1 GB, inget av det deployas; det kostar tid och disk vid varje bygge). Gamla versioner ligger kvar tills någon tar bort dem med `--ta-bort`.

## Stegen och deras domare

| Steg | Vad | Domare |
|---|---|---|
| 0 | Fakta och design (det här dokumentet) | |
| 1 | Data: OSM och höjder för alla 20 stadsdelar, världens rutnät | antalen mot OSM (11 837 hus), karta över täckningen |
| 2 | Motorn: bitar och fönster, Gamla stan serverad genom dem | skyddsnätet och öppet spel oförändrade; en ny domare som går 2 km och mäter hack och minne |
| 3 | Kedjan: blockbyggaren, provblocket Södermalm vid Slussen | bilder, talen per del, varje gata nåbar |
| 4 | Provet: `?varld=1`, från Stortorget över Slussen upp på Söder utan laddning, med dinosaurier och folk | en domare som går sträckan; samordnarens granskning i bild; Kim provar |
| 5 | Trafiken och fordonen att ta | en domare som räknar bilar och cyklar, att ingen kör på någon, att hon kan ta en cykel och en bil |
| 6 | Långt håll | bilder längs Götgatan och från Slussen; bildtiden |
| 7 | Utbyggnaden: alla block, i ordningen ovan | per block som steg 3; en domare som kör från tull till tull |
| 8 | Leverans och riktig iPad | laddtid, hämtade byte per kilometer, bildtid på en iPad |

Stegen 1, 2 och 3 går parallellt. Steg 4 är det första Kim kan prova.

## Gemensamt för spåren (bestämt av samordnaren, så att spåren kan gå parallellt)

- **Ramen** är spelets: tangentplanet kring Stortorget (`tools/pilot/views.py`), samma som Gamla stan och Skeppsholmen.
- **Bitar** (navet, terrängen och allt annat som hör till marken) är 64 m och ligger i ett rutnät med origo i ramens origo: bit (i, j) täcker x från 64·i till 64·(i+1) och z från 64·j till 64·(j+1). **Block** är 16 x 16 bitar, 1 024 m, i samma rutnät: block (bx, bz) är bitarna 16·bx till 16·bx+15. Husens delar (glb) får ligga i det rutnät deras byggare använder; de strömmas efter avstånd.
- **Gränssnittet mellan kedjan och motorn är dagens områdeskatalog** (det `build_region.py` skriver: `city.json`, `nav.png`, terrängen, `tiles/`, `manifest.json`). Kedjan skriver ett block som en sådan katalog. Motorns verktyg skär vilken områdeskatalog som helst till bitar. Inget nytt format förhandlas mellan spåren.
- **Ägande vid sömmarna:** där ett handbyggt område redan har mark (Gamla stan med Slussen och broarna, Skeppsholmen) gäller det; blocket tar vid där dess gångbara mark slutar, med överlapp hellre än glapp.
- **Var datat ligger:** allt stort ligger utanför git i `src_assets/innerstad/` (gemensamt för alla arbetsträd genom länken `src_assets`): `osm/` och `hojd/` (spår data), `world/block_<bx>_<bz>/` (spår bygge, områdeskataloger), `world/bitar/` (spår motor). Spelet når det genom länken `web/public/assets/world`, som git ignorerar.
- **Mål för en ny del om 64 m utanför Gamla stan** (förslag som provblocket prövar): högst 60 000 trianglar, högst 12 ritanrop, högst 0,5 MB packad. Gamla stans median är 16 180 trianglar och 21 ritanrop, dess största del 357 625 och 245.

## Grenar

`innerstaden` är samlingsgrenen (det här dokumentet och läget). Varje spår arbetar i ett eget arbetsträd på en egen gren ur den: `innerstad-data` (klart, `docs/innerstad-data.md`), `innerstad-motor`, `innerstad-bygge`, `innerstad-trafik`, `innerstad-fjarr`. Ett spår slås ihop med `innerstaden` när dess domare har svarat.

## Valen åt Kim (5 och 6 avgjorda 2027-01-01, resten öppna)

1. **Avgränsningen.** Datat hämtas för alla 20 stadsdelar. Ska Djurgården, Gärdet, Norra Djurgården, Hjorthagen och Essingeöarna byggas, eller räcker det som ligger innanför tullarna?
2. **Troheten.** Gatorna, husens lägen och höjderna är verkliga. Fasaderna i de nya kvarteren är regelgjorda, inte fotograferade, och landmärken (Stadshuset, Kaknästornet, Katarinahissen, Sergels torg) kräver handarbete ett i taget. Vilka som ska byggas först är Kims val.
3. **Riktiga höjder och takformer.** Lantmäteriets laserdata är öppna (CC0) men hämtas med en inloggning i Geotorget. Stockholms stads 3D-block ligger bakom inloggning på dataportalen. Samordnaren hämtar inte bakom inloggningar; ett konto är Kims.
4. **Trafiken.** Läsningen ovan (trafik som rör sig, och fordon att ta) är samordnarens.
5. **Grenen `hjalpen`** (sidouppdragen som huvudlinje): avgjort 2027-01-01, ihopslagen i `main` och ute (deploy 18), på Kims "allså slå ihop allt och deploya den senaste".
6. **Var världen ska ligga:** avgjort 2027-01-01, Kim: "lägg världen på egen lagring". Se Lagringen under Leverans.

## Overifierat

- Om dagens deploy redan ligger nära Vercels gräns på 1 GB när världen läggs utanför (478 MB i dag).
- En riktig iPad: ingen är mätt, varken i dag eller med världen.
- Om regelfasaderna håller bredvid Gamla stans: provblocket visar det.
- Höjderna ur våningsantal mot verkligheten.
