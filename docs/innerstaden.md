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

Rakt skalat väger världen flera GB i tiotusentals filer. Den ligger inte i git, och den ryms inte i en deploy på Vercel: källfilerna i en deploy får väga högst 1 GB på Pro (100 MB på Hobby) och vara högst 15 000 (Vercels dokument Limits, läst 2027-01-01; dagens deploy är 478 MB i 2 800 filer). Världen behöver alltså en egen lagring som spelet hämtar bitar och delar från, till exempel Vercel Blob (0,023 dollar per GB och månad enligt Vercels guide, läst samma dag). Valet görs när provblocket har gett talen.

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

## Valen åt Kim (inget är beslutat)

1. **Avgränsningen.** Datat hämtas för alla 20 stadsdelar. Ska Djurgården, Gärdet, Norra Djurgården, Hjorthagen och Essingeöarna byggas, eller räcker det som ligger innanför tullarna?
2. **Troheten.** Gatorna, husens lägen och höjderna är verkliga. Fasaderna i de nya kvarteren är regelgjorda, inte fotograferade, och landmärken (Stadshuset, Kaknästornet, Katarinahissen, Sergels torg) kräver handarbete ett i taget. Vilka som ska byggas först är Kims val.
3. **Riktiga höjder och takformer.** Lantmäteriets laserdata är öppna (CC0) men hämtas med en inloggning i Geotorget. Stockholms stads 3D-block ligger bakom inloggning på dataportalen. Samordnaren hämtar inte bakom inloggningar; ett konto är Kims.
4. **Trafiken.** Läsningen ovan (trafik som rör sig, och fordon att ta) är samordnarens.
5. **Grenen `hjalpen`** (sidouppdragen som huvudlinje) är byggd och dömd men inte ihopslagen. Innerstaden byggs ur `main`.
6. **Var världen ska ligga.** Den ryms inte i en deploy på Vercel (högst 1 GB och 15 000 filer); en egen lagring kostar lite men är ett konto och ett val.

## Overifierat

- Om dagens deploy redan ligger nära Vercels gräns på 1 GB när världen läggs utanför (478 MB i dag).
- En riktig iPad: ingen är mätt, varken i dag eller med världen.
- Om regelfasaderna håller bredvid Gamla stans: provblocket visar det.
- Höjderna ur våningsantal mot verkligheten.
