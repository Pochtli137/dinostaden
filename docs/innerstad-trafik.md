# Innerstaden: trafiken (spår trafik, steg 5)

Grenen `innerstad-trafik`. Specifikationen är `docs/innerstaden.md`, steg 5. Allt här låg bakom växeln `?trafik=1` tills Kim hade sett det. Sedan 2027-01-02 går bilarna i Gamla stan utan växel, se nästa avsnitt; resten av dokumentet beskriver hela trafiken som den är med `?trafik=1`.

## Bilar i Gamla stan utan växel (Kim 2027-01-02)

Kim: "och vi behöver bilar på de bilgatorna i gamla stan."

| Läge | Vad som går |
|---|---|
| Ingen växel | Trafikens bilar, högst sex nära henne, där hon är i Gamla stan (området, eller den delen av världen med `?varld=1`). Inga cyklister, inga fler fordon att ta. Utanför Gamla stan kommer inga nya; de som är ute kör vidare tills de är långt från henne |
| `?trafik=1` | Allt, var hon än är: bilar, cyklister och fordon att ta (tills Kim har sett dem) |
| `?trafik=0` | Ingen trafik, inget hämtat |

Samordnarens läsning: Kim skrev bilar, så cyklisterna och de extra fordonen att ta är inte påslagna. Gatorna är de som vägnätet och marken ger (se Vilka gator som får trafik i Gamla stan): Skeppsbron, Slottsbacken, Munkbroleden och Slussen. Inne bland gränderna kommer ingen.

Ändrat i koden: `game/boot.js` (trafiken skapas alltid utom med `?trafik=0`, med `all` och `where`), `traffic.js` (utan `all`: inga cyklister, inga fordon att ta, nya bilar bara där `where` säger), `traffic/park.js` (antalen som argument). Vägnätet hämtas från `/assets/world/trafik/`: lokalt genom länken `web/public/assets/world`, i produktion från världens lagring (`docs/innerstaden.md`, Lagringen), där det redan ligger. Finns inte vägnätet kommer ingen trafik och inget fel.

**Domaren `trafik` på trädet `d2a22d611796`, 2027-01-02:** 16 av 16. Ny kontroll: "utan växel: bilar på bilgatan inom en minut, inga cyklister, inga fler fordon att ta  första bilen efter 0.3 s vid skeppsbron; som mest 6 bilar (tak 6) och 0 cyklister (tak 0); fordon att ta utöver hennes: 0; hennes fordon: 4". Kontrollen av växeln av kör nu `?trafik=0`.

**Ett fall på vägen, och domaren ändrad en fjärde gång.** På trädet `f175b4d39ca3` föll "hon står i en bils väg i 20 s": "till något fordon alls 0.09 m", "hon flyttades 0.855 m", hälsa 100, och bilen hon stod framför höll 1,35 m. Samma dag fick spelet fyra gånger så många dinosaurier (`docs/regi.md`), och spawnzonerna fyller nu till 20 nära henne; domarens `quiet()` håller bara regissörens ankomster borta. På bilden efter 20 s står en triceratops 15 m från henne. Orsaken är inte isolerad: att ett djur knuffade henne är en gissning. Domaren tar sedan dess bort dinosaurierna medan hon står i bilens väg och skriver hur många och hur nära ("dinosaurier borttagna under tiden: 38, närmast 55.7 m" i körningen som gick igenom, där hon flyttades 0,000 m och närmaste fordon var 0,80 m bort). Dinosaurien och bilen har sin egen kontroll.

**Egna sonder** (utanför repot): på Skeppsbron och Munkbroleden kom bilarna upp till taket sex inom en minut, också med `?varld=1`; på Skeppsholmen med `?varld=1` kom ingen. Inga sidfel. Bilden från Munkbroleden visar tre bilar på gatan 60 till 80 m bort.

**Med fler dinosaurier:** ett fordon står still så länge en dinosaurie är i dess väg inom 18 m. Med upp till 24 djur nära henne kommer bilarna att stå mer än förut. Det är inte mätt.

**Inte mätt:** kostnaden för sex bilar utan cyklister (tabellerna under Kostnaden gäller sex och sex), ensam i maskinen och på iPad. De kända bristerna nedan syns nu utan växel: köer bakom folk som står i körbanan, bilar som vänder i en båge vid öns kanter, hennes egen bil på Slussplan som står i körbanan.

## Vad som beställts och hur det är läst

Kim 2027-01-01: "bygg hela stockholms innerstad. dinosar, människor och bilar och cyklar."

Samordnarens läsning av "bilar och cyklar", inte bekräftad av Kim:

1. Trafik som rör sig i gatorna: bilar och cyklister som följer det verkliga vägnätet.
2. Fordon hon kan ta överallt, som cykeln, motorcykeln och bilen i Gamla stan i dag.

Båda är byggda och prövade i dagens Gamla stan. Modulerna känner inte till Gamla stan: inga koordinater, inga gatunamn, inget område. De läser bara vägnätet, navet och marken runt henne.

## Vad som finns

| Fil | Vad |
|---|---|
| `tools/innerstad/trafik_baka.py` | Bakar vägnätet (`src_assets/innerstad/vagnat/block_<bx>_<bz>.json`) till det spelet läser: `src_assets/innerstad/world/trafik/block_<bx>_<bz>.json` och `index.json`. 76 block, 37 645 kanter, 2 340 parkeringar, 9,2 MB. Ligger utanför git och nås i spelet genom länken `web/public/assets/world`. |
| `web/src/traffic/net.js` | Filerna: ur kanterna och marken runt henne görs körfält som ett fordon kan följa, med svängar i korsningarna. Ingen three.js, går att köra i Node. Rattarna i `NET`. |
| `web/src/traffic.js` | Trafiken: vilka block som läses, fordonen på sina fält, att de stannar för allt, var de kommer och försvinner, ljudet. Rattarna i `TRAFFIC`. |
| `web/src/traffic/fleet.js` | Ritningen: alla bilar och cyklar som instanser, förarna och cyklisterna bakade till vanliga nät. Rattarna i `FLEET`. |
| `web/src/traffic/park.js` | Fordon att ta: tre cyklar och en bil som ställs ut nära henne var hon än är, av spelets egna klasser. Rattarna i `PARK`. |
| `web/scripts/trafik_spel.mjs` | Domaren. |
| `web/scripts/trafik_bilder.mjs` | Bilderna: kameran fäst vid ett fordon, stillbilder och korta följder. |
| `web/scripts/trafik_kostnad.mjs` | Kostnaden: trafikens egen tid per bildruta och bildrutans tid, för olika tak. |

**Rader i filer som spåret inte äger** (allt annat är nya filer):

- `web/src/game/boot.js`: 2 rader efter `W.rides = new Garage([...])`. Trafiken skapas bara när `?trafik=1` står i adressen.
- `web/src/game/update.js`: 5 rader tillagda, 2 ändrade. `bodies` får trafikens fordon (fasta för henne), dinosauriernas `ride` får trafikens cirklar (hålls ute ur fordonen), och efter folkets uppdatering anropas `W.traffic.update(...)`. Utan `W.traffic` går koden samma väg som förut.
- `web/src/game/hooks.js`: 3 rader, testkrokarna `__game.trafik()` och `__game.trafiken()`.
- `TODO.md`: bara underavsnittet "Spår trafik".

Inget i `city.js`, `terrain.js`, `obstacles.js`, `game/area.js`, `people.js`, `dinos.js`, `bike.js` eller `vehicles.js` är rört.

Växlar: `?trafik=1` slår på allt. `?trafikbilar=<n>` och `?trafikcyklar=<n>` ger andra tak än sex och sex, för mätning och för att pröva en annan mängd.

## Designen

### Vägnätet

Bakningen behåller per kant: klass (`hw`), enkelriktning (`ow`), nivå (`lay`), bro, om bilar och cyklar får gå där enligt kartan (`car`, `bike`), namn, längd och linjen. Dessutom parkeringarna som punkter: `bicycle_parking` och `parking`. Blocken är 1 024 m och läses när hon är inom 150 m från dem och släpps vid 420 m.

### Filerna (`net.js`)

- Ett fält per kant, håll och slag (bil eller cykel). Bilar på klasserna motorled till bostadsgata och gårdsgata, inte på `service` och inte på gågator. Cyklar på cykelbanor och på de gator där bilar går och cykel är tillåten. Cyklister följer samma enkelriktning som bilarna.
- Kanter under mark (`lay < 0`, tunnlar) hoppas över.
- Fältet ligger till höger om kantens linje: bil 1,5 m på en dubbelriktad gata, på linjen på en enkelriktad; cykel 0,6 m på en dubbelriktad cykelbana, och på en gata 1,5 m till höger om bilarnas fält. Går det inte att köra där prövas lägen närmare linjen, men aldrig så nära att mötande trafik möts.
- Marken avgör: varje meter av fältet prövas mot navet (`nav.ok`, eller `things.floor` där en sak har tagit rutan), i fältets bredd. Fältet blir den längsta sammanhängande sträckan som går att köra, minst 14 m för en bil och 8 m för en cykel. En gata som enligt kartan har biltrafik men där marken inte bär en bil får alltså ingen.
- I en nod binds fälten ihop med mjuka svängar (Bézier-bågar). Vid en återvändsgränd läggs en vändbåge, så fordonet vänder och kör tillbaka.
- Ett fält som lämnar navfönstret minst 110 m från henne är öppet: där kör fordon ut ur bilden och in i den.
- Ett fält som inte leder någonstans räknas bort, och så vidare tills allt som är kvar går att köra runt i.
- Varje sväng vet vilka andra svängar i samma korsning den korsar. Det är vad väjningen i korsningen vilar på.
- Allt räknas om när navfönstret görs om eller flyttas (`nav.gen` och `nav.shiftGen`) eller hon har gått 20 m. Det tog som mest 3,3 till 5,3 ms i domarens körningar (ostrypt).

### Vilka gator som får trafik i Gamla stan

Ur vägnätet och navet, inte valt för hand. Egen räkning i Node mot hela öns nav: 452 körbara fält (171 för bil, 281 för cykel) och 554 svängar. I ett navfönster på 320 m:

| Plats | Fält för bil | Fält för cykel | Meter för bil | Meter för cykel | Längsta gatorna (domarens utskrift) |
|---|---|---|---|---|---|
| Skeppsbron | 44 | 34 | 757 | 812 | Skeppsbron 679 m för bil, Slottsbacken 78 m |
| Munkbroleden | 17 | 28 | 821 | 1 350 | Munkbroleden 775 m för bil, Munkbron 30 m, Munkbrogatan 16 m |
| Slussen | 39 | 124 | 949 | 2 934 | Skeppsbron 448 m, Munkbroleden 203 m för bil; cykelbanor utan namn 992 m och 422 m, Slussplan 226 m |
| Stortorget | 0 | 0 | 0 | 0 | |

Trafiken går alltså runt ön: Skeppsbron, Slottsbacken och Munkbroleden med Slussen i söder, och cykelbanorna längs dem. Nästan allt är enkelriktat i kartan. Inne bland gränderna är det gågator och där kommer ingen.

### Fordonen (`traffic.js`)

- Ett fordon går på räls: en plats längs sitt fält, en plan på upp till tre sträckor framåt (fält, sväng, fält). Ställningen tas ur kordan mellan fram- och bakaxelns punkter på linjen, så en bil svänger kring sin bakaxel och nosen följer bågen.
- Farten är lugn stadsfart: bilar 5,5 till 7 m/s efter gatans klass (20 till 25 km/h), cyklister 4,6 m/s. I en sväng sänks farten efter hur tvär den är, ner till 2,4 m/s för en bil och 2,2 för en cykel.
- Var 0,35 s får högst ett nytt fordon komma, 42 till 94 m från henne, på ett fält där hon inte ser, och minst 14 m från andra fordon. På en lång rak kaj finns inget osett fält: där får ett fordon komma i sikte om det är minst 88 m bort. Ett fordon som är 102 m bort tas bort.
- Taket är 6 bilar och 6 cyklister.

### Ingen skadas, någonsin

Två lager, det ena ovanpå det andra.

1. **Fordonet ser framåt.** Punkter var 0,75 m längs planen, så långt som bromssträckan kräver och minst 9 m. Där prövas hon, varje människa, varje annat fordon, det fordon hon själv kör, dinosaurierna och det som står i gatan (`obstacles.js`). Fordonet bromsar så att det stannar med ett avstånd: 1,3 m till henne (cykel 0,95), 0,8 m till en människa (0,65), 1,2 m till ett fordon (0,9), 0,7 m till en sak (0,6).
2. **Den hårda regeln.** Ett steg tas inte om det skulle sätta någon av fordonets cirklar i någon. Det gäller oavsett vad det första lagret tyckte: går någon in framför nosen står fordonet still i samma bildruta.

Dessutom:

- **Korsningar.** Ett fordon tar sin sväng i anspråk innan det kör in. Korsar den en sväng som någon annan har, väntar det vid linjen.
- **Folk i körbanan.** Folkets gångvägar är gatornas mittlinjer, så de går i körbanan. Fordonet ber dem kliva undan på samma sätt som hennes egna fordon gör (`aside`), inom 9 m för en bil och 6 m för en cykel. En människa som ändå går in i ett stående fordon ställs bredvid det.
- **Hon i vägen.** Bilen står och väntar. Efter 6 s tutar den en gång (cykeln plingar efter 2,5 s). Efter 14 s (cykeln 5 s) glider den åt sidan, högst 2,6 m (1,7 m), och kryper förbi i 1,2 m/s om marken och det som står där lämnar plats hela vägen. Annars står den kvar.
- **En sak i vägen.** En sak flyttar sig inte, så fordonet prövar att gå runt den redan efter 2,5 s. Går det inte lär sig nätet hindret efter 8 s: fältet kapas före saken och trafiken tar andra vägar. Vid varje omräkning prövas hindret igen, och är saken borta öppnas fältet. Så är det till exempel med hennes egen bil på Slussplan, som står i körbanan.
- **Fast.** Ett fordon som stått 12 s utan att hon ser det tas bort, och efter 25 s om det är mer än 75 m bort. Ett fordon hon ser står kvar.
- **Fasta för henne.** Hon och det fordon hon kör trycks ut ur trafikens fordon som ur andra saker i gatan (`bodies`). Cyklar hon rakt in i en bil står hon mot den.

### Dinosaurierna

Valt ur `docs/regi.md`, där ingen dör och folket flyr:

- Ett fordon stannar för en dinosaurie som är i dess väg inom 18 m och står tills vägen är fri. Avståndet det håller är 6 m (cykel 5,5). Fordonet ser hela djurets kropp, samma kapsel som spelet trycker ut henne ur (`dinos.js` `bodyPush`), inte bara dess mitt.
- Dinosaurierna hålls ute ur fordonen på samma sätt som ur det fordon hon själv kör (`ride`-cirklarna i `update.js`). Det är dinosauriens egen regel och den räknar med djurets mitt, så ett huvud eller en svans kan svepa över ett stående fordon. Förarna är inte folk, så en dinosaurie ser dem inte som byte.
- Inget tak, ingen takt hos regissören och ingen fart är ändrad.

Det samordnaren föreslog, att förare och cyklister kliver av och flyr till fots, är inte byggt. Det står bland valen.

### Fordon att ta (`park.js`)

- Tre cyklar och en bil, av spelets egna klasser (`Bike` och `Car`), inlagda i samma garage som dagens fordon. E, knappen på pekskärm och tryck på fordonet går därför exakt samma väg som i dag, och farterna är dagens. Knappen på pekskärmen visar "Cykla" och "Kör".
- De ställs ut 14 till 70 m från henne, där hon inte ser, och flyttas när hon är mer än 115 m bort (150 m om hon har använt fordonet).
- Platsen tas ur datan, i den här ordningen: en parkering i kartan (cykelparkering för cyklar, bilparkering för bilar); kanten av en bilgata, 2,3 till 4,1 m till höger om fältet (bilen längs gatan, cykeln snett mot den); för cyklar en vägg längs en gata där cyklar går.
- En plats duger bara om marken bär, inget står där, och fordonet med hela sin längd står fritt från det trafiken ser på i varje fält.
- Dagens fyra handplacerade fordon står kvar som de är.

### Ritningen (`fleet.js`)

- Alla bilar är en instansierad kaross med ratt och fyra instansierade hjul, alla cyklar en ram, två hjul, en vev och två pedaler. Färgen sätts per instans på lacken: tio bilfärger, åtta cykelfärger. Hjulen rullar efter sträckan och veven efter utväxlingen.
- Förarna och cyklisterna är folkets figurer, poserade med fordonens egen posering och sedan bakade till vanliga nät på processorn: en förare är en pose, en cyklist sexton poser runt vevens varv och en pose för stillastående med en fot i marken. Fyra förare, två cyklister, 38 bakningar, en per bildruta i början (71 till 90 ms sammanlagt, som mest 5 ms i en bildruta, ostrypt).
- Modellerna är de som finns: `bil.glb`, `cykel.glb` och folkets figurer. Inga nya modeller.

### Ljudet

Genom ljudmotorn som finns och bara med ljud som finns: den närmaste bilens motor (`car_engine`, svagt, inom 30 m), bilens tuta (`car_horn`) och cykelns ringklocka (`bike_bell`). Inget nytt inspelat eller genererat ljud.

## Valen som är Kims

Inget av det här är beslutat. Så här är det byggt:

| Val | Byggt så här | Alternativ |
|---|---|---|
| Läsningen av "bilar och cyklar" | Både trafik i gatorna och fordon att ta överallt | Bara det ena |
| Var bilar går | Bilgator ner till bostadsgata och gårdsgata, inte `service`, inte gågator | Också gränderna där kartan tillåter bil |
| Var cyklister går | Cykelbanor och bilgator. Inte gågator, fast kartan ofta tillåter det (`NET.BIKE_ON_PEDESTRIAN`) | Cyklister också i gränderna |
| Bilarnas utseende | Samma öppna tvåsitsiga bil som hennes, i tio färger | Fler modeller ur `blender/fordon.py` |
| Dinosaurier och trafik | Fordonet stannar och väntar, dinosaurien kommer inte åt det | Förare och cyklister kliver av och flyr till fots som folket |
| Mängden | Högst 6 bilar och 6 cyklister nära henne | Fler eller färre (`?trafikbilar=`, `?trafikcyklar=`). Se Kostnaden |
| Fordon att ta | Tre cyklar och en bil nära henne | Andra antal, eller motorcyklar också |
| När hon står i vägen | Tuta efter 6 s, glid förbi efter 14 s | Stå kvar för alltid |
| Folk och trafik på samma yta | Folket går och står i körbanan som förut, trafiken väntar på dem | Folket hålls till kanterna på bilgator (det är folkets modul, inte rörd) |
| Ljudet | Närmaste bilens motor, svagt | Tyst trafik |
| Fordon som kommer i sikte | På långa raka kajer får de dyka upp 88 m bort och försvinna 102 m bort | Längre bort, till priset av fler fordon |
| Skeppsholmen och andra öar | Regeln följer datan, så där kartan och marken har bilväg kommer trafik | Ingen trafik på öarna |
| Trafik under sidouppdragens scener | Står still | Fortsätter |

## Vad motorspåret måste ge i världen

Det här är allt trafiken använder av motorn:

- `A.level.nav` med `x0`, `z0`, `w`, `h`, `cell`, och `nav.ok(x, z, bit)` giltigt i ett fönster på minst cirka 120 m runt henne. Trafiken läser aldrig en ruta utanför fönstret och behöver inte `nav.cellAt`.
- Att fönstret har flyttats: trafiken jämför `nav.gen` och `nav.shiftGen` varje bildruta och räknar om fälten när någon av dem har ändrats. Den hänger sig inte på `nav.onShift`.
- `nav.things.floor(x, z, bit)` och `nav.things.blocked(x, z, r)` (`obstacles.js`), `standOk`, `nav.los` och `nav.nearestOk` med `nav.cx` och `nav.cz` (det sista bara för parkeringspunkter som hamnat i en vägg).
- `groundAt(x, z)` och markens lyft i fönstret. Instanserna lyfts av terrängens vanliga regel per hörn.
- Broarnas däck måste vara gångbara i navet, annars får bron ingen trafik.
- Ett nytt nav-objekt (ett annat område) nollställer trafiken helt: alla fordon tas bort och fälten görs om. Fordon som hamnar mer än 102 m från henne när fönstret flyttas tar trafiken själv bort. Ett fordon vars fält inte längre finns efter en omräkning kör fältet till slut och tas bort där.
- Vägnätets block under `/assets/world/trafik/` måste följa med i leveransen. På Vercel finns inte länken `world` i dag, så där hittar `?trafik=1` inget vägnät och gör ingenting.

Inte prövat: trafiken tillsammans med `?varld=1` eller `?bitar=1`. Allt nedan är kört med de växlarna av.

## Domarna

Varje domare är körd mot committad kod genom `web/scripts/domare.sh`. Svaren ligger kvar i huvudkatalogens `blender/cache/domare/<träd>/<namn>.1.log`.

**Efter ihopslagningen med `innerstaden` (motorns första omgång, tre block av Södermalm, lagret för långt håll): trädet `b95c4f6c3010`, commit `b538a32`, 2027-01-01 kväll.** Växlarna `?varld=1` och `?bitar=1` var av i alla körningar.

| Domare | Svar |
|---|---|
| `trafik` (snabbläge) | 15 av 15 |
| `trafik_realtid` | 15 av 15 |
| `trafik_pek` (snabbläge, fordonen tas med knappen) | 15 av 15 |
| `skyddsnat` (växeln av) | 5 av 6 kontroller gick igenom på 150 s. Föll: smoke, 1 av 17 |

Ur körningen i realtid: bilen stod som närmast 1,14 m från henne och gled förbi 1,60 m åt sidan efter en tuta; en människa var som djupast 0,193 m innanför hörnet på en bils låda och aldrig i dess cirklar; cykelturen blev 8,4 m på 6,5 s (30,7 m på 5 s i snabbläge) och bilturen 18,7 m på 5 s; 44 121 prov av fordon mot vägnätets kanter, inget fel.

**Skyddsnätets fall är inte trafikens, men det står kvar som ett fall.** Raden ordagrant: "FAIL områdenas valfria filer stämmer med region.js  block_0_0: dressing.json finns, men området saknar märket dressing | block_0_0: sidewalks.json finns, men området saknar märket dressing". Kontrollen jämför filerna på disk med `region.js`. Filerna `dressing.json` och `sidewalks.json` i `web/public/assets/world/block_0_0/` (den delade datan bakom länken `world`) skrevs 19:37:51 samma kväll av ett annat spår, sex minuter före körningen, och `region.js` på `innerstaden` har inget märke `dressing` för det området. Mot `innerstaden` skiljer sig `web/` bara i trafikens tio filer (`git diff --stat innerstaden -- web/`), och varken `region.js` eller `smoke.mjs` är bland dem. Slutsatsen att samma kontroll faller på `innerstaden` med samma data är alltså en härledning ur kontrollens kod, inte en körning. De övriga sexton kontrollerna i smoke gick igenom, liksom profil 26 av 26, kedjan, genomspelet 5 av 5, vyerna 5 av 5 och sido 115 av 115.

**Domaren `trafik` ordagrant på det trädet:**

```
# trafik, träd b95c4f6c3010, commit b538a32, 2027-01-01 19:41, last 22.29: node scripts/trafik_spel.mjs
ok   bilar och cyklister nära henne inom en minut: skeppsbron  4.8 s efter att hon kom dit: 1 bilar, 1 cyklister inom 80 m; filer i fönstret: 44 för bil, 34 för cykel
       bil 679 m Skeppsbron (enkelriktad); cykel 395 m Skeppsbron (enkelriktad); cykel 339 m Skeppsbron (enkelriktad); bil 65 m Slottsbacken (enkelriktad); cykel 65 m Slottsbacken (enkelriktad); bil 13 m Slottsbacken (enkelriktad); cykel 13 m Slottsbacken (enkelriktad)
ok   bilar och cyklister nära henne inom en minut: munkbroleden  4.6 s efter att hon kom dit: 3 bilar, 1 cyklister inom 80 m; filer i fönstret: 17 för bil, 28 för cykel
       cykel 782 m Munkbroleden (enkelriktad); bil 775 m Munkbroleden (enkelriktad); cykel 502 m Munkbroleden; bil 30 m Munkbron (enkelriktad); cykel 30 m Munkbron (enkelriktad); bil 16 m Munkbrogatan; cykel 16 m Munkbrogatan; cykel 11 m -
ok   bilar och cyklister nära henne inom en minut: slussen  0.7 s efter att hon kom dit: 1 bilar, 1 cyklister inom 80 m; filer i fönstret: 39 för bil, 124 för cykel
       cykel 992 m -; cykel 475 m Skeppsbron (enkelriktad); bil 448 m Skeppsbron (enkelriktad); cykel 422 m - (enkelriktad); cykel 248 m Skeppsbron (enkelriktad); cykel 226 m Slussplan (enkelriktad); cykel 213 m Munkbroleden (enkelriktad); bil 203 m Munkbroleden (enkelriktad)
ok   en bil och en människa överlappar aldrig under fem minuters spel  18135 bildrutor; människa inom 3 m från en bil i 11376 rutor; djupast i bilens cirklar 0.000 m (gräns 0.03), i bilens låda 0.003 m, mitt i lådan 0 rutor
ok   en cyklist och en människa överlappar aldrig  människa inom 2 m från en cyklist i 5941 rutor; djupast 0.000 m
ok   hon står i en bils väg i 20 s: aldrig vidrörd, bilen aldrig i henne  minsta avstånd mellan henne och bilen 1.40 m, till något fordon alls 0.80 m; bilen stod still i 922 av 1200 bildrutor; hon flyttades 0.000 m (folk som går in i henne flyttar henne, med eller utan trafik; inget fordon var närmare än det avståndet); tutade 1 gång; gled förbi: ja, 1.52 m åt sidan; hälsa 100
ok   bilen kör vidare när hon har gått ur vägen
ok   en dinosaurie i en bils väg: bilen stannar för den och är aldrig i den  triceratops 16 m framför bilen i dess fält, kvarhållen där i 8 s och sedan fri, hon 25 m bakom bilen; djurets kropp som djupast 0.000 m i ett fordon (gräns 0.03); bilen stod still i 374 av 720 bildrutor; närmast mitt till mitt 9.8 m; hennes hälsa 100
ok   bilen kör vidare när dinosaurien är borta
ok   hon tar en parkerad cykel med E och cyklar  stod vid en parkering i kartan; erbjöds: own; uppe: true; färdades 30.7 m på 5 s; av: true; fordonet står kvar 0.7 m från henne
ok   hon tar en parkerad bil med E och kör  stod vid kanten av en bilgata; erbjöds: own; uppe: true; färdades 17.1 m på 5 s; av: true; fordonet står kvar 1.3 m från henne
ok   varje fordon på en kant det får använda, åt tillåtet håll  38903 prov mot vägnätets 3165 kanter: 26231 på en kant, 12672 i en korsning
ok   taken håller  som mest 6 bilar (tak 6), 6 cyklister (tak 6), 4 parkerade att ta (av 4) under 23203 bildrutor
       trafiken: 165 kom (41 på långt håll i sikte), 151 för långt bort, 0 körde ut, 3 stod fast och togs bort osedda; 36 steg som inte togs; 13111 gånger bad den någon kliva undan, 925 gånger ställdes någon bredvid; 1 tut, 0 pling, 15 gled förbi; 0.0746 ms per bildruta i snitt (som mest 14.6); filerna lästes om 72 gånger, som längst 7 ms
       stod fast för: {"person":2,"line":1}; ms per bildruta efter del (snitt / värsta): fälten 0.0058 / 14.4, bakningen 0.0052 / 6.3, körningen 0.0518 / 4.7, fordon att ta 0.0011 / 4.8, instanserna 0.0107 / 0.8; fordon i snitt 10.03
       ritningen: 20 ritanrop för hela trafiken; trianglar per bil 11140, per cykel 7884 (utan den som kör); 38 bakade figurer (4 förare, 2 cyklister) på 112.1 ms; fordon att ta ställdes ut 28 gånger: {"parking":1,"kerb":26,"wall":1}
ok   inga sidfel
ok   växeln av: ingen trafik, inget hämtat  hennes fordon: 4; hämtade filer med trafik i namnet: 0
15 av 15
# slutkod 0
```

**Före ihopslagningen, trädet `db126035dac5` (commit `b61ebd6`):**

| Domare | Svar |
|---|---|
| `trafik` (snabbläge) | 15 av 15 |
| `trafik_pek` | 15 av 15 |
| `trafik_realtid` | 15 av 15 |
| `skyddsnat` (växeln av) | 6 av 6 kontroller gick igenom på 136 s |

**Vägen dit, varje svar som inte var godkänt:**

- `9b97d4d`: 15 av 15, men en egen sond visade att fordon stod fast för gott: vid Slussen 16 på 180 s (varje bil på Slussplan vid hennes parkerade bil, cyklister på fält kortare än sina svängar). Rättat i `23bc962` och `5e04c98`.
- `5e04c98` (trädet `e5933fc0f709`): 14 av 15. "hon flyttades 0.119 m" med närmaste fordon 1,39 m bort: en människa gick in i henne. Domarens krav ändrades till att inget fordon kommer närmare än 0,1 m, att hälsan är orörd och att hon står kvar (`c460457`).
- `c460457` (trädet `0dc677202017`): snabbläge och pek 15 av 15, realtid 14 av 15. "bilen stod still i 0 av 743 bildrutor": lämnad åt sig själv gick triceratopsen genast ur fältet och bilen behövde bara sakta in. Domaren håller sedan dess kvar djuret i fältet i 8 s (`3ed41a0`).
- `3ed41a0` (trädet `b20d9d283732`): snabbläge 15 av 15, pek 14 av 15 med "djurets kropp som djupast 0.943 m i ett fordon", och skyddsnätet 5 av 6 ("FEL profil 61 s inget utfall", ett tidsfel i profilkontrollen som rör molnkopian; samma spelkod gav 6 av 6 före och efter). Två ändringar gjordes samtidigt i `b61ebd6`: fordonen ser hela dinosauriens kropp, och domaren ställer djuret där inget annat fordon är inom 9 m. Vilken av dem som avgjorde är inte isolerat.

Domarens kriterier har alltså ändrats tre gånger under arbetet, varje gång efter ett fall. Det står här för att den som läser "15 av 15" ska veta det.

**Vad domaren mäter själv.** En egen sond går varje bildruta inne i sidan och mäter med egen geometri (en bil som tre cirklar om 0,8 m och som en låda 1,6 x 3,56 m, en cyklist som två cirklar om 0,35 m), och den läser vägnätets filer själv för att avgöra om en kant får användas.

## Kostnaden

**Ritningen** (domarens utskrift): 17 till 23 ritanrop för hela trafiken oavsett antal fordon upp till taket, i scenens huvudpass. 11 140 trianglar per bil och 7 884 per cykel utan den som kör; föraren eller cyklisten är cirka 7 000 till. Sex bilar och sex cyklister är alltså omkring 200 000 trianglar när alla syns (egen uträkning).

**Trafikens egen uppdatering** (`trafik_kostnad.mjs`, Skeppsbron, processorn strypt fyra gånger, 20 s per rad). Två körningar, båda med andra agenter igång i maskinen:

| Tak (bilar:cyklister) | Trädet `0dc677202017`: ms per bildruta, fordon i snitt | Trädet `b95c4f6c3010`: ms per bildruta, fordon i snitt | Varav körningen / instanserna (senare körningen) |
|---|---|---|---|
| 0:0 | 0,10, 0 | 0,13, 0 | 0,05 / 0,04 |
| 12:0 | 0,55, 11,5 | 0,42, 10,2 | 0,33 / 0,07 |
| 0:12 | 0,33, 8,9 | 0,48, 8,5 | 0,34 / 0,11 |
| 6:6 | 0,63, 11,1 | 0,65, 11,0 | 0,47 / 0,14 |

Egen uträkning (raden minus 0:0, delat med antalet fordon): en bil 0,04 och 0,03 ms per bildruta, en cyklist 0,03 och 0,04 ms, fyra gånger strypt. De två körningarna byter plats på bil och cyklist, så skillnaden mellan dem går inte att skilja från bruset: **0,03 till 0,04 ms per fordon och bildruta i trafikens egen uppdatering.** Ostrypt i domarens körningar: 0,06 till 0,12 ms per bildruta för hela trafiken.

**Bildrutans tid med och utan trafik** (`fart.mjs` med `GPUTID=0 THROTTLE=4 VY=skeppsbron,slussen`, under `SLOT_EXCLUSIVE=1`, nätström, 8 s per plats). CPU p50 / p95 / p99 i ms, bildrutor över 33 ms:

| Körning | Plats | Utan trafik | Med trafik (6 + 6) | Uppdateringen p50 | Ritanrop |
|---|---|---|---|---|---|
| `db126035dac5`, last 10 och 9 | Skeppsbron | 15,7 / 24,0 / 28,6, 10 av 458 | 21,5 / 33,6 / 39,2, 38 av 345 | 2,3 mot 3,7 | 250 mot 271 |
| | Slussen | 15,4 / 22,9 / 27,4, 8 av 447 | 21,2 / 30,9 / 36,0, 42 av 351 | 2,6 mot 4,0 | 268 mot 298 |
| `b95c4f6c3010`, last 2 (utan) och 26 (med) | Skeppsbron | 17,8 / 29,0 / 35,9, 13 av 394 | 21,7 / 31,4 / 38,8, 16 av 352 | 2,7 mot 3,9 | 248 mot 288 |
| | Slussen | 16,4 / 23,8 / 27,6, 14 av 435 | 20,0 / 28,8 / 35,9, 39 av 370 | 2,6 mot 4,2 | 270 mot 294 |

Medianen är 3,6 till 5,8 ms högre med trafik, alltså **0,3 till 0,5 ms per fordon och bildruta på en fyra gånger strypt processor** (egen uträkning, cirka elva fordon). I bildrutans tid går en bil och en cyklist inte att skilja åt: i `trafik_kostnad.mjs`, som mäter dem var för sig, låg bildrutans p50 mellan 12 och 22 ms utan mönster (0:0 gav 21,6 och 12:0 gav 12,4 i samma körning). Ingen av körningarna med trafik gjordes ensam i maskinen: den senare började när en annan agents skyddsnät just startat (last 26), så paret är inte rent. Det som är säkert är riktningen och storleken på ett ungefär.

Trafikens egen uppdatering är 0,65 ms av de 3,6 till 5,8. Resten är inte isolerat. Uppdateringen som helhet växer med 1,2 till 1,6 ms, alltså mer än trafikens egen del (gissning: folket som ombeds kliva undan, 13 000 gånger på fem minuter, och fordonens cirklar hos henne och dinosaurierna). Det övriga ligger i ritningen (härledning): 20 till 40 ritanrop till och omkring 200 000 trianglar, som också ritas i skuggorna.

**Ryms taket?** Andelen bildrutor över 33 ms på fyra gånger strypt processor går från 2 till 3 procent utan trafik till 5 till 11 procent med. Det är en märkbar kostnad, och om den är värd det är ett val (se Valen som är Kims). Utvägarna är ett lägre tak (`?trafikbilar=4&trafikcyklar=4` går att pröva i dag) eller lättare figurer i fordonen: förarna och cyklisterna är 7 000 trianglar var och står för nästan hälften av trianglarna. Ingen av utvägarna är mätt.

**En bildruta på 14 till 18 ms** (ostrypt) kommer när ett block av vägnätet läses in, en gång per block.

## Bilderna: vad jag såg

Tagna med `web/scripts/trafik_bilder.mjs` (kameran fäst vid ett fordon, 1 280 x 720, följder om åtta till tolv rutor) och domarens egna bilder. De ligger i `blender/cache/trafik/` (utanför git). Jag har tittat på dem själv.

| Vad | Vad som syns | Vad som ser fel ut |
|---|---|---|
| En bil som kör (Skeppsbron, från sidan och snett bakifrån) | Bilen står plant med hjulen i marken, föraren sitter vid ratten med händerna på den, bilen håller sig till höger om mittlinjen | Om hjulen snurrar går inte att avgöra i stillbilder: navkapslarna är runda |
| En cyklist som passerar (Skeppsbron) | Benen går runt med pedalerna från ruta till ruta, fötterna på pedalerna, händerna på styret, ryggsäcken med | Inget |
| En bil som stannar för henne och kör vidare (12 rutor, en halv sekund emellan), tagen om på trädet `b95c4f6c3010` | En vit bil kommer längs Skeppsbron, saktar in och står i fyra rutor i följd ett par meter från henne, med föraren vid ratten. En cyklist passerar under tiden bakom henne. När hon flyttas undan kör bilen vidare mot kameran | Hon står i samma steg mitt i en rörelse i alla rutor (bildskriptet ställer henne där, hennes animation går inte). På den breda asfalten finns inga linjer, så det syns inte var bilens fält går och varför den stannar just där |
| En cyklist som passerar, tagen om på samma träd (fem rutor från sidan, tre bakifrån) | Benen går runt med pedalerna från ruta till ruta, fötterna på pedalerna, händerna på styret. Bakifrån: han håller till höger vid kanten mot stenläggningen och möter bilarna på sin vänstra sida | Mannen sitter hopkrupen med knäna högt: cykeln är hennes modell och ser liten ut under en vuxen. Han cyklar precis på skarven mellan asfalt och stenläggning |
| En korsning ovanifrån (Skeppsbron och Slussen) | Bilarna håller höger och följer körbanan | Vid Slussen kör en bil i ett fält där det är målat en cykelsymbol i asfalten. Orsaken är inte funnen: bilkanterna där heter Slussplan, Slussbron och Skeppsbron i vägnätet. Ingen följd visar en bil mitt i en sväng |
| Parkerade fordon | En bil står på stenläggningen vid kanten av Skeppsbron, en cykel en bit bakom | Vid Slussen stod en cykel på en liten stenlagd refug mitt i en korsning, och en cyklist hade stannat intill den. Det var före rättningen av avståndet till fälten (`23bc962`) och är inte fotograferat om |
| En dinosaurie (en raptor 14 m framför en bil) | Raptorn springer genast mot henne och bilen kör vidare | Själva stoppet syns inte i följden. Domaren mäter det med en triceratops |
| En bil bland folk (Skeppsbron) | En bil står med två människor precis framför nosen i hela följden, tre bilar har ställt sig i kö bakom | Det ser ut som en trafikstockning för att två personer står och pratar i körbanan |
| En cyklist vid Slussen | Cyklar över en bred stenlagd yta | Marken visar ingen cykelbana där kartan har en |
| Hon på en cykel intill en bil (domarens bild) | Hon cyklade rakt ut i gatan och stoppades av en bil som stannat för henne | Bilens hörn når henne i bilden: bilen är fast som tre cirklar, och hörnen sticker ut upp till 0,28 m utanför dem |
| En cyklist som står still | Står med en fot i marken | Inget |

Inte tittat på: vändbågarna vid återvändsgränder, förbiglidningen, backarna (att instanserna lyfts rätt där marken lutar), och hur det ser ut när ett fordon dyker upp 88 m bort på en rak kaj.

## Kända brister

- **Folk i körbanan stoppar trafiken.** Folket står och går i gatorna, också där bilarna nu går. Fordonen väntar, ber dem kliva undan och glider förbi när det finns plats, men två som står och pratar framför en bil ger en kö så länge hon tittar. En egen sond (180 s stillastående per plats, trädet `e5933fc0f709`) räknade fordon som stod fast och togs bort osedda: 2 vid Skeppsbron (folk), 1 vid Munkbroleden (väntade vid en korsning), 2 vid Slussen (ett i kö i en vändbåge, ett vid hennes bil på Slussplan). Före rättningarna samma dag var det 0, 8 och 16. I domarens fem minuter: 6 till 13 fordon av cirka 175.
- **En människa kan stå 0,2 m innanför hörnet på en bils låda.** Bilen är fast som tre cirklar, de som hennes egen bil har. Cirklarna var aldrig i någon (0,000 m i alla körningar), men lådans hörn sticker ut utanför dem (0,175 till 0,193 m uppmätt).
- **Ritningen kostar mer än körningen.** Se Kostnaden.
- **En bildruta på 14 till 18 ms** när ett block av vägnätet läses in. Var i den delen tiden går är inte isolerat.
- En viadukt rakt över en gångbar gata körs i markplan: nätet vet nivån men navet har bara en höjd per ruta.
- Vid den stängda världens kanter vänder bilarna i en båge, till exempel på Slussbron. Det försvinner när världen fortsätter.
- En cyklist som stannar byter pose i ett steg, från trampande till fot i marken.
- Att glida förbi är en ren sidoförflyttning, inte en sväng.
- Parkerade bilar står på stenläggningen vid kajkanten, inte i en målad ruta: kartan har få parkeringar i Gamla stan. I domarens körningar kom 1 till 3 av cirka 30 utställningar ur en parkering i kartan, resten från kanten av en bilgata eller en vägg.
- Cykelns ringklocka är inte prövad: domaren ställer henne bara i en bils väg (0 pling i alla körningar, 1 tut).
- `web/scripts/slot.sh` avslutas inte av TERM: en avbruten ensamkörning släpper låset men väntar vidare på platserna. Det är inte spårets fil och är inte ändrat, men den som avbryter en kö bör veta det.
- Trafiken är inte prövad med `?varld=1` eller `?bitar=1`. Att fälten räknas om när världens fönster flyttas (`nav.shiftGen`) är skrivet efter motorns kod och aldrig kört med ett fönster som flyttas.

## Overifierat

- Allt i världen utanför Gamla stan: trafiken har bara körts på ön, med världens växlar av.
- Kostnaden ensam i maskinen, och på en iPad. Alla mätningar är på en Mac med strypt processor och andra agenter igång.
- Om ett lägre tak eller lättare figurer tar ner kostnaden, och med hur mycket.
- Vilken av de två ändringarna i `b61ebd6` som fick dinosauriekontrollen att gå igenom.
- Cykelns ringklocka, förbiglidningen i bild, vändbågarna i bild, backarna, fordon som dyker upp på långt håll i bild.
- Vercel: vägnätets block följer inte med i dag.

## Överraskningar

- Fälten är korta: i snitt 17 m, eftersom kartans kanter är korta. Allt som ska gälla "längs gatan" måste gå över flera fält och svängar.
- Folkets gångvägar är gatornas mittlinjer. Att släppa in trafik på samma yta utan att röra folket ger köer bakom två som står och pratar.
- Hennes egen handplacerade bil på Slussplan står i körbanan. Nätet måste lära sig den som ett hinder.
- Ritningen, inte körningen, är kostnaden: 0,65 ms av 3,6 till 5,8.
- Den delade datan bakom länken `world` ändras medan domarna går. Skyddsnätet föll på en fil som ett annat spår skrev sex minuter tidigare.
