# Innerstaden: trafiken (spår trafik, steg 5)

Grenen `innerstad-trafik`. Specifikationen är `docs/innerstaden.md`, steg 5. Allt här ligger bakom växeln `?trafik=1` tills Kim har sett det. Utan växeln hämtas ingenting och ingenting ändras.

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
| `web/src/game/boot.js` (2 rader), `update.js` (5 rader), `hooks.js` (3 rader) | Kroken: trafiken skapas bara med växeln, får en uppdatering per bildruta, och testkrokarna `__game.trafik()` och `__game.trafiken()`. |
| `web/scripts/trafik_spel.mjs` | Domaren. |
| `web/scripts/trafik_bilder.mjs` | Bilderna: kameran fäst vid ett fordon, stillbilder och korta följder. |

Växlar: `?trafik=1` slår på allt. `?trafikbilar=<n>` och `?trafikcyklar=<n>` ger andra tak än sex och sex, för mätning och för att pröva en annan mängd.

## Designen

### Vägnätet

Bakningen behåller per kant: klass (`hw`), enkelriktning (`ow`), nivå (`lay`), bro, om bilar och cyklar får gå där enligt kartan (`car`, `bike`), namn, längd och linjen. Dessutom parkeringarna som punkter: `bicycle_parking` och `parking`. Blocken är 1 024 m och läses när hon är inom 150 m från dem och släpps vid 420 m.

### Filerna (`net.js`)

- Ett fält per kant, håll och slag (bil eller cykel). Bilar på klasserna motorled till bostadsgata och gårdsgata, inte på `service` och inte på gågator. Cyklar på cykelbanor och på de gator där bilar går och cykel är tillåten.
- Kanter under mark (`lay < 0`, tunnlar) hoppas över.
- Fältet ligger till höger om kantens linje: bil 1,5 m på en dubbelriktad gata, på linjen på en enkelriktad; cykel 0,6 m på en dubbelriktad cykelbana, och på en gata 1,5 m till höger om bilarnas fält. Går det inte att köra där prövas lägen närmare linjen, men aldrig så nära att mötande trafik möts.
- Marken avgör: varje meter av fältet prövas mot navet (`nav.ok`, eller `things.floor` där en sak har tagit rutan), i fältets bredd. Fältet blir den längsta sammanhängande sträckan som går att köra, minst 14 m för en bil och 8 m för en cykel. En gata som enligt kartan har biltrafik men där marken inte bär en bil får alltså ingen.
- I en nod binds fälten ihop med mjuka svängar (Bézier-bågar). Vid en återvändsgränd läggs en vändbåge, så fordonet vänder och kör tillbaka.
- Ett fält som lämnar navfönstret minst 110 m från henne är öppet: där kör fordon ut ur bilden och in i den.
- Ett fält som inte leder någonstans (ingen sväng vidare, ingen vändbåge, ingen öppen ände) räknas bort, och så vidare tills allt som är kvar går att köra runt i.
- Varje sväng vet vilka andra svängar i samma korsning den korsar. Det är vad väjningen i korsningen vilar på.
- Allt räknas om när navfönstret flyttar sig eller hon har gått 20 m. Det tog 0,5 till 1,0 ms per gång i Node och som mest 6,2 ms i spelet (egen mätning, en körning, ostrypt).

### Vilka gator som får trafik i Gamla stan

Ur vägnätet och navet, inte valt för hand. Egen räkning i Node mot hela öns nav: 452 körbara fält (171 för bil, 281 för cykel) och 554 svängar. I ett navfönster på 320 m:

| Plats | Fält för bil | Fält för cykel | Meter för bil | Meter för cykel |
|---|---|---|---|---|
| Skeppsbron | 44 | 34 | 757 | 812 |
| Munkbroleden | 17 | 28 | 821 | 1 350 |
| Slussen | 39 | 124 | 949 | 2 934 |
| Stortorget | 0 | 0 | 0 | 0 |

Trafiken går alltså runt ön: Skeppsbron, Slottskajen och Munkbroleden med Slussen i söder, och cykelbanorna längs dem. Inne bland gränderna är det gågator och där kommer ingen. Domaren skriver de längsta gatorna per plats (se Domarna).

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
- **Fasta för henne.** Hon och det fordon hon kör trycks ut ur trafikens fordon som ur andra saker i gatan (`bodies`).

### Dinosaurierna

Valt ur `docs/regi.md`, där ingen dör och folket flyr:

- Ett fordon stannar för en dinosaurie som är i dess väg inom 18 m och står tills vägen är fri. Avståndet det håller är 6 m (cykel 5,5).
- Dinosaurierna hålls ute ur fordonen på samma sätt som ur det fordon hon själv kör (`ride`-cirklarna i `update.js`). En dinosaurie kan alltså aldrig vara i en bil eller en cyklist, och den ser dem inte som byte: förarna är inte folk.
- Inget tak, ingen takt hos regissören och ingen fart är ändrad.

Det samordnaren föreslog, att förare och cyklister kliver av och flyr till fots, är inte byggt. Det står bland valen.

### Fordon att ta (`park.js`)

- Tre cyklar och en bil, av spelets egna klasser (`Bike` och `Car`), inlagda i samma garage som dagens fordon. E, knappen på pekskärm och tryck på fordonet går därför exakt samma väg som i dag, och farterna är dagens.
- De ställs ut 14 till 70 m från henne och flyttas när hon är mer än 115 m bort (150 m om hon har använt fordonet).
- Platsen tas ur datan, i den här ordningen: en parkering i kartan (cykelparkering för cyklar, bilparkering för bilar); kanten av en bilgata, 2,3 till 3,5 m till höger om fältet (bilen längs gatan, cykeln snett mot den); för cyklar en vägg längs en gata där cyklar går.
- En plats duger bara om marken bär, inget står där och ingen trafik går där.
- Dagens fyra handplacerade fordon står kvar som de är.

### Ritningen (`fleet.js`)

- Alla bilar är en instansierad kaross med ratt och fyra instansierade hjul, alla cyklar en ram, två hjul, en vev och två pedaler. Färgen sätts per instans på lacken: tio bilfärger, åtta cykelfärger. Hjulen rullar efter sträckan och veven efter utväxlingen.
- Förarna och cyklisterna är folkets figurer, poserade med fordonens egen posering och sedan bakade till vanliga nät på processorn: en förare är en pose, en cyklist sexton poser runt vevens varv och en pose för stillastående med vänster fot i marken. Fyra förare, två cyklister, 38 bakningar.
- Modellerna är de som finns: `bil.glb`, `cykel.glb` och folkets figurer. Inga nya modeller.

### Ljudet

Genom ljudmotorn som finns och bara med ljud som finns: den närmaste bilens motor (`car_engine`, svagt, inom 30 m), bilens tuta (`car_horn`) och cykelns ringklocka. Inget nytt inspelat eller genererat ljud.

## Valen som är Kims

Inget av det här är beslutat. Så här är det byggt:

| Val | Byggt så här | Alternativ |
|---|---|---|
| Läsningen av "bilar och cyklar" | Både trafik i gatorna och fordon att ta överallt | Bara det ena |
| Var bilar går | Bilgator ner till bostadsgata och gårdsgata, inte `service`, inte gågator | Också gränderna där kartan tillåter bil |
| Var cyklister går | Cykelbanor och bilgator. Inte gågator, fast kartan ofta tillåter det (`NET.BIKE_ON_PEDESTRIAN`) | Cyklister också i gränderna |
| Bilarnas utseende | Samma öppna tvåsitsiga bil som hennes, i tio färger | Fler modeller ur `blender/fordon.py` |
| Dinosaurier och trafik | Fordonet stannar och väntar, dinosaurien kan inte komma åt det | Förare och cyklister kliver av och flyr till fots som folket |
| Mängden | Högst 6 bilar och 6 cyklister nära henne | Fler eller färre (`?trafikbilar=`, `?trafikcyklar=`) |
| Fordon att ta | Tre cyklar och en bil nära henne | Andra antal, eller motorcyklar också |
| När hon står i vägen | Tuta efter 6 s, glid förbi efter 14 s | Stå kvar för alltid, eller vända |
| Ljudet | Närmaste bilens motor, svagt | Tyst trafik |
| Fordon som kommer i sikte | På långa raka kajer får de dyka upp 88 m bort och försvinna 102 m bort | Längre bort, till priset av fler fordon |
| Skeppsholmen | Regeln följer datan, så där kartan och marken har bilväg kommer trafik också där | Ingen trafik på öarna |
| Trafik under sidouppdragens scener | Står still | Fortsätter |

## Vad motorspåret måste ge i världen

Det här är allt trafiken använder av motorn:

- `A.level.nav` med `x0`, `z0`, `w`, `h`, `cell`, `gen`, och `nav.ok(x, z, bit)` giltigt i ett fönster på minst cirka 120 m runt henne. `nav.gen` måste räknas upp när fönstret flyttas: då räknar trafiken om fälten.
- `nav.things.floor(x, z, bit)` och `nav.things.blocked(x, z, r)` (`obstacles.js`), och `standOk`.
- `groundAt(x, z)` och markens lyft över hela fönstret. Instanserna lyfts av terrängens vanliga regel per hörn.
- Broarnas däck måste vara gångbara i navet, annars får bron ingen trafik.
- Ett nytt nav-objekt (ett annat område) nollställer trafiken helt: alla fordon tas bort och fälten görs om. Fordon som hamnar mer än 102 m från henne när fönstret flyttas tar trafiken själv bort. Ett fordon vars fält inte längre finns efter en omräkning kör fältet till slut och tas bort där.
- Vägnätets block under `/assets/world/trafik/` måste följa med i leveransen. På Vercel finns inte länken `world` i dag, så där hittar `?trafik=1` inget vägnät och gör ingenting.

Trafiken känner inte till något område, så ingenting mer behövs när världen växer.

## Bilderna: vad jag såg

Tagna med `web/scripts/trafik_bilder.mjs` (kameran fäst vid ett fordon, 1 280 x 720, följder om åtta till tolv rutor) och domarens egna bilder. De ligger i `blender/cache/trafik/` (utanför git). Jag har tittat på dem själv.

| Vad | Vad som syns | Vad som ser fel ut |
|---|---|---|
| En bil som kör (Skeppsbron, från sidan och snett bakifrån) | Bilen står plant med hjulen i marken, föraren sitter vid ratten med händerna på den, bilen håller sig till höger om mittlinjen | Om hjulen snurrar går inte att avgöra i stillbilder: navkapslarna är runda |
| En cyklist som passerar (Skeppsbron) | Benen går runt med pedalerna från ruta till ruta, fötterna på pedalerna, händerna på styret, ryggsäcken med | Inget |
| En bil som stannar för henne och kör vidare (12 rutor, en halv sekund emellan) | Bilen kommer, bromsar och står en dryg meter från henne. När hon flyttas åt sidan kör den vidare | Inget |
| En korsning ovanifrån (Skeppsbron och Slussen) | Bilarna håller höger och följer körbanan | Vid Slussen kör en bil i ett fält där det är målat en cykelsymbol i asfalten. Orsaken är inte funnen: bilkanterna där heter Slussplan, Slussbron och Skeppsbron i vägnätet. Ingen följd visar en bil mitt i en sväng |
| Parkerade fordon | En bil står på stenläggningen vid kanten av Skeppsbron, en cykel en bit bakom | Vid Slussen stod en cykel på en liten stenlagd refug mitt i en korsning, och en cyklist hade stannat intill den. Det var före rättningen av avståndet till fälten (`23bc962`) och är inte fotograferat om |
| En dinosaurie (en raptor 14 m framför en bil) | Raptorn springer genast mot henne och bilen kör vidare | Själva stoppet syns inte i följden. Domaren mäter det med en triceratops |
| En bil bland folk (Skeppsbron) | En bil står med två människor precis framför nosen i hela följden, tre bilar har ställt sig i kö bakom | Det ser ut som en trafikstockning för att två personer står och pratar i körbanan |
| En cyklist vid Slussen | Cyklar över en bred stenlagd yta | Marken visar ingen cykelbana där kartan har en |
| Hon på en cykel intill en bil (domarens bild) | Hon cyklade rakt ut i gatan och stoppades av en bil som stannat för henne | Bilens hörn når henne i bilden: bilen är fast som tre cirklar, och hörnen sticker ut upp till 0,28 m utanför dem |
| En cyklist som står still | Står med en fot i marken | Inget |

Inte tittat på: vändbågarna vid återvändsgränder, förbiglidningen, backarna (att instanserna lyfts rätt där marken lutar), och hur det ser ut när ett fordon dyker upp 88 m bort på en rak kaj.

## Kända brister

- **Folk i körbanan stoppar trafiken.** Folket står och går i gatorna, också där bilarna nu går. Fordonen väntar, ber dem kliva undan och glider förbi när det finns plats, men två som står och pratar framför en bil ger en kö så länge hon tittar. En egen sond (180 s stillastående per plats, trädet `e5933fc0f709`) räknade fordon som stod fast och togs bort osedda: 2 vid Skeppsbron (folk), 1 vid Munkbroleden (väntade vid en korsning), 2 vid Slussen (ett i kö i en vändbåge, ett vid hennes bil på Slussplan). Före rättningarna samma dag var det 0, 8 och 16.
- **En människa kan stå 0,2 m innanför hörnet på en bils låda.** Bilen är fast som tre cirklar, de som hennes egen bil har. Cirklarna var aldrig i någon, men lådans hörn sticker ut utanför dem.
- **En bildruta på 14 till 18 ms** (ostrypt) kommer när ett block av vägnätet läses in, en gång per block. Var i den delen tiden går är inte isolerat.
- En viadukt rakt över en gångbar gata körs i markplan: nätet vet nivån men navet har bara en höjd per ruta.
- Vid den stängda världens kanter vänder bilarna i en båge, till exempel på Slussbron. Det försvinner när världen fortsätter.
- En cyklist som stannar byter pose i ett steg, från trampande till fot i marken.
- Att glida förbi är en ren sidoförflyttning, inte en sväng.
- Parkerade bilar står på stenläggningen vid kajkanten, inte i en målad ruta: kartan har få parkeringar i Gamla stan. I domarens körningar kom 1 till 3 av cirka 30 utställningar ur en parkering i kartan, resten från kanten av en bilgata eller en vägg.
- Trafikens cyklister plingar aldrig i domarens körningar (0 pling): en cyklist glider förbi henne efter 5 s, men klockan är satt till 2,5 s och borde ha hörts. Inte undersökt.
