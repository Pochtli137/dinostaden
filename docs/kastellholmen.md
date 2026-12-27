# Kastellholmen som eget äventyr: underlag (2026-11-30) och bygget (2026-12-01)

Ön är redan byggd som del av området Skeppsholmen (`docs/skeppsholmen.md`). Här står vad som finns, vad som är sant om
platserna, vad som saknades och de tre förslagen. Kim beställde 2026-12-01 alla tre i ordningen A, C, B; vad som är
byggt står i avsnittet Byggt nedan, underlaget står kvar som det skrevs. Sedan 2026-12-14 finns alla tre från början
och spelas i vilken ordning som helst (avsnittet När äventyren finns); det underlaget säger om upplåsning efter
gårdens gryning gäller inte längre.

Kim beställde 2026-12-26 ett fjärde: flygturen med flygödlan från Kastellets topp (avsnitt D). Det finns också från
början och rör inte de tre andra.

## Byggt 2026-12-01

### Grunden utan bakning (steg 1)

`web/src/kastellholmen.js` bygger sakerna i kod på sina verkliga platser när området Skeppsholmen byggs (`game/area.js`
`regionDrama`, `A.kastell`), och river dem med området. Platserna är OSM:s, räknade med byggets egen projektion
(`tools/pilot/views.py` `ll2xy`; Kastellets hörn stämmer med `city.json` på centimetern, så de 3 m fel som underlaget
varnar för gällde bara underlagets egen räkning). Allt som går att ändra står överst i filen i `KASTELL`.

| Sak | Plats | Källa för platsen | Hur |
|---|---|---|---|
| Flaggstången med örlogsflaggan | (1100,2, 255,3), på trapptornets tak 22 m upp | OSM nod 12276969332 | vit stång 11 m med guldknopp; duken (4,2 x 2,6 m, tretungad, blå med gult kors) ritas på en canvas och vajar (hundra hörn flyttas per bildruta); `setFlag(k)` hissar och halar |
| Vraket | aktern (927,8, 221,2), fören mot stranden (955,6, 231,2), 29,5 m | OSM väg 1476272712 | köl, 14 par spant som sticker upp mest vid stranden, rester av bordläggning, stenarna hon fylldes med, förstäven lutande ur vattnet. Spelets vatten är inte genomskinligt, så det som ligger under ytan visas som en mörk skrovform strax över ytan |
| Fyra salutkanoner | på den runda terrassen söder om tornet, 12,6 m från dess mitt, riktade 142, 166, 194 och 218 grader | **finns inte i OSM**; terrassen är byggnadens låga del (3 m) i väg 49744847, och att kanonerna står där är belagt (sv.wikipedia "Kastellet, Stockholm": "fyra salutkanoner från Kastellets utsiktsterrass") men exakt var på terrassen är uppskattat | järnrör på låg trälavett, en mesh per material |
| Historietavlan | (1061,1, 280,1) vid Örlogsvägen | OSM nod 13752380802 | en skylt på två ben med fyra årtal; vad den riktiga tavlan säger är inte läst |

Sakerna rider på backen som allt annat som inte är hus (`terrain.js`), och det som står på ett tak lyfts som huset
under (`liftAt`). Vraket, kanonerna och tavlan ritas bara inom 260 m från kameran; flaggan syns alltid (den är ett
landmärke från färjan). Sju ritanrop. Bilder från fasta vyer: `web/scripts/kastell_planer/saker.mjs`
(`blender/cache/gard/kh_*.png`).

**Sidouppdragens ramverk** byggs nu i varje område som har folk (`game/area.js` `sideQuests`), och ett uppdrag hör
till det område dess `region` säger (Gamla stan när det saknas). Folket på Skeppsholmen har det ramverket kräver:
samma tolv figurer (`W.peopleAssets`, `A.crowd.assets`), och uppdragens personer blir fasta kroppar för henne där
också. Prövat med `kastell_planer/ramverk.mjs`. Albumet med vykort (V och knappen på pausskärmen) fungerar därmed
också på Skeppsholmen. Ett sidouppdrag kan tas i varje steg av gårdens dag (2026-12-14, nästa avsnitt; förut bara
i dagens första steg, morgonen före Mormor, eller när gårdens uppdrag var klara eller av).

### När äventyren finns (2026-12-14)

Kim 2026-12-14: "jag vill att alla saker ska vara spelbara innan man klarat alla mormors." Alla tre äventyren finns
från första stunden på ön, vart och ett med sin person och sin guldtriangel: Sixten vid brons södra ände, Folke på
bänken och flaggkonstapeln vid Kastellets port. Ingen kedja och inget villkor på gårdens dag: `when` är borta ur de
tre filerna, och `farmDayDone`, `questDone` och `ALL_OPEN` ur `sido/kastell.js`. Förut fanns Vraket först när gårdens
dag var spelad, Flaggkuppen när Vraket var klart och Larmet när Flaggkuppen var klar. Alla lås i spelet, före och
efter, står i `docs/las.md`.

- **Ett i taget.** Ramverket håller det (`sido/index.js`): `open()` är falsk medan ett uppdrag pågår eller ett
  minispel går, `accept()` gör ingenting om ett redan pågår, och `interact()` svarar under ett pågående uppdrag bara
  för dess egna personer. De två andra som ger äventyr står kvar utan triangel tills det är klart eller lämnat.
- **Flaggan** (`A.kastell.setFlag`) vajar när inget äventyr pågår. Flaggkuppen och Larmet halar den när de börjar
  (`setup`) och hissar den i sitt slut, och deras `cleanup`, som körs både när äventyret blir klart och när det
  avbryts, hissar den igen. Vraket rör den inte. Eftersom bara ett pågår åt gången och vart och ett lämnar flaggan
  uppe spelar ordningen ingen roll. Sett i domaren (`oppet_spel.mjs`), i tre ordningar: uppe före varje äventyr,
  nere när Flaggkuppen och Larmet börjar, kvar nere när ett av deras minispel lämnas med Escape (äventyret står då
  kvar på samtalet före), uppe igen när äventyret avbryts av färjan till Gamla stan eller av en omladdning, och uppe
  när det är klart.
- **Larmets kväll** tar ljuset till minst 0,5 medan larmet pågår och lämnar tillbaka det dit det var på väg
  (`dusk.goal`), inte dit det råkade stå i ögonblicket: gårdens uppdrag mörknar dagen över en minut och Skymningen
  över två och en halv, och den kvällen ska vara gårdens igen efteråt. Raptorerna är figurer i Larmets två minispel,
  aldrig bland spelets dinosaurier, och gårdens djur märker dem inte.
- **Gårdens dag står stilla** medan ett äventyr pågår och fortsätter efteråt: `docs/gard.md`, Sidouppdrag mitt i
  dagen.
- **Väktaren** på bron står kvar. Den är en gåta på plats och har inget med mormor att göra (`docs/vaktare.md`).

Växeln som öppnade alla tre för prov behövs inte längre; den tas emot utan verkan (`docs/las.md`).

### A. Vraket utan namn (steg 2)

`web/src/sido/quests/vraket.js`, ett sidouppdrag med `region: 'skeppsholmen'` och `order: 11`. Inga dinosaurier på land;
i vattnet vid vraket finns de medan dyket pågår (Kim 2026-12-14, se Dyket nedan).
Finns från början (2026-12-14; förut först när gårdens dag var spelad en gång), med guldtriangeln över Sixten vid
bron. Efter gårdens gryning står Mormors tips på slutskärmen ("Det ligger ett gammalt skepp under vattnet vid
Kastellholmen. Gå över bron och fråga Sixten!") tills äventyret är klart; förut var det beskedet att äventyret
öppnats, nu är det en påminnelse.

| Vem | Var | Vad |
|---|---|---|
| Sixten (äldre man, keps) | brons södra ände (969,5, 164,0) | ger gåtan: ett skepp under vattnet som ingen vet namnet på; tar emot svaret |
| Maja, marinarkeolog | västra kajen vid vraket (966,4, 229,0) | minispelet `dyk`: hon går i vattnet vid kajen och simmar själv ner till vraket med en lampa, lyser på Majas fem gula flaggor och simmar upp igen (Dyket nedan). Maja säger måtten: 32 m och 6,5 m, full av sten, kanonkulor |
| Elsa, guide | historietavlan (1059,4, 280,6) | minispelet `ordna` (årtal): 1640, 1670, 1818, 1880 i ordning på en tidslinje. Bron byggdes 1640 på femton sänkta skepp; Grå Ulv sänktes 1670, så det är inte hon |
| Viggo, seglare på Tre Kronor | kajen vid Kolskjulet (1139,0, 344,0) | minispelet `ordna` (segel): focken, märsseglet och bramseglet på en övningsmast, det största längst ner. Femton skepp, femton namn; forskarna vet inte än |
| Sixten igen | bron | hon svarar själv: Grå Ulv, Vasa eller Ingen vet än. Ett fel svar förklaras och tas bort; rätt är "Ingen vet än" |

Vykortet: "Vid Kastellholmen ligger ett krigsskepp från omkring år 1600. Det sänktes fullt med sten som grund för en
bro år 1640. Ingen vet än vad det hette." Källorna står i tabellen Kajerna och fartygen nedan (vrak.se 2026-03-06 är
den primära). Det spelet säger som inte står där: att Vasa sjönk 1628 och står på museum på Djurgården (allmän
kunskap, inte kollat mot källa i dag), och att masten vid Kolskjulet är en övningsmast (påhittad, finns bara medan
minispelet spelas). Antalet spant (14 par) är modellens, inte vrakets, och sägs därför inte som fakta.

**Det som går att ändra** står överst i `vraket.js` i `VRAKET`: var var och en står, årtalen och
seglen i rätt ordning, svaren på sista frågan; Majas repliker kring dyket i `MAJA` strax under. Dykets rattar står i
Dyket nedan. Replikerna är `T.say` och `T.ask` längre ner i samma fil, stegen är
listan `steps`. Efter en ändrad replik: röstskriptet (`docs/sidouppdrag.md`, Rösterna).

**Spelas:** prata med Sixten vid bron (E eller ett tryck på triangeln), följ målraden och lapparna till Maja, Elsa
och Viggo; hos var och en ett samtal, ett minispel och ett samtal till; tillbaka till Sixten och svara. Ungefär tio
minuter med promenaderna (uppskattat).

**Domare:** `web/scripts/kastell_spel.mjs` spelar äventyret från färjan till vykortet med tangenter och med fingrar
(`PEK=1`, 1180 x 820), varje replik och varje minispel, och tar bilder till `blender/cache/kastell/`. Dyket spelas av
`web/scripts/kastell_spel/vraket.mjs` (se Dyket nedan). Minispelens botar på testsidan
(`tests/minispel.html?spel=dyk`, `?spel=ordna&variant=artal|segel|salut`): se `docs/minispel.md`.

#### Dyket (2026-12-14)

Kim 2026-12-14: "man måste simma ner. i vattnet finns dinosar. det närmaste vi kommer horror i detta spelet. tänk
thalassofobia." Förut undersökte hon vraket uppifrån med minispelet `lykta` (varianten `vrak`); den varianten är
borttagen. Nu går hon i vattnet vid västra kajen och simmar själv ner. Koden: `web/src/minigames/dyk.js` (spelet),
`web/src/dyk/scen.js` (vattnet och vraket), `web/src/dyk/figurer.js` (simtagen, havsödlan, raptorerna),
`web/src/dyk/regi.js` (vad som kommer och när), `blender/havsodla.py` (havsödlan), `tools/audio/sfx/dyk_sfx.py`
(ljuden).

**Vad hon gör.** Maja har satt fem gula flaggor på vraket: måttbandets början vid förstäven, spanten där hon är
bredast (bandet tvärs över läser 6,5 m), stenarna hon fylldes med, kanonkulorna, och bandets slut vid akterstäven
(32 m). Lampan hållen på en flagga i 0,85 s inom 4,5 m hittar den; en hittad flagga lyser kvar och fylls i raden
överst, och flaggorna vid bandens ändar säger måttet ("6,5 m", "32 m"). Vraket ligger med fören vid kajen på 3 m
djup och aktern 32 m ut på 12 m djup, så vägen är en enda: längs kölen ut och tillbaka, och de hittade flaggorna
är ledljusen hem. Med alla fem tänds lyktan över stegen vid kajen, och där simmar hon upp. Ingen luftmätare: tiden
pressas av det som finns i vattnet, inte av en mätare.

**Styrningen.** Hon simmar dit hon tittar. Tangenter: W framåt, S bakåt, A och D vrider, mellanslag och C upp och
ner (blicken tippar med); musen tittar (ett klick håller den). Pek: en spak under vänster tumme (framåt, bakåt,
vrid), höger tumme tittar, två runda knappar upp och ner. Lämnad i fred lägger sig blicken strax under vågrätt, där
vraket är. Hon simmar 1,3 m/s i stötar med bentaget (vattnet är tungt, hon kan inte simma ifrån något).

**Det som finns i vattnet** (`dyk/regi.js`, rattarna i `REGI`):

| Vad | När | Hur nära |
|---|---|---|
| Tre raptorer som simmat över från Gamla stan (Larmet) | hela tiden, i långsamma varv vid ytan över vrakets yttre halva; ju längre hon är nere desto mer över henne, aldrig närmare kajen än 9 m | underifrån: magar och paddlande ben mot ljuset. De når henne bara om hon går upp rakt under en (inom 2,1 m, grundare än 1,25 m) |
| En havsödla, 13,5 m (en mosasaurie, byggd i samma stil) | först efter 22 s under ytan: en passage 11,5 m bort, i kanten av det man ser. Sedan, när hon är djupare än 4,5 m med två flaggor: över henne, mellan henne och ljuset. Sedan kommer den | den kommer ur mörkret 15,5 m bort, långsamt (0,6 m/s, 1,5 när den är som djärvast), huvudet först; ögonen svarar lampan på 24 m som två punkter innan något annat syns. Inom 2,8 m har den henne |

Lampan på havsödlans huvud i en halv sekund vänder den, och den försvinner i mörkret. Djärvheten växer med tiden
under ytan (fullt efter 170 s), med avståndet från vraket (5 m från kölen börjar räknas, och ute över djupet väntar
den inte alls) och lite med varje flagga; då är den tillbaka fortare (20 s ner till 7 s), kommer fortare och kräver
längre tid i lampan. Med alla fem flaggor kommer den en gång till på vägen hem. Grundvattnet vid kajen (från
kajen till 6 m in på vraket) är hennes: där börjar ingenting, och en havsödla på väg in vänder. Hjärtat (`hero_heartbeat_low`) stiger med
hur nära något är, vattenljudet tystnar under det, och bildens kanter mörknar.

**När något når henne.** Ingenting visas: bilden blir svart på en tredjedels sekund, och hon står på kajen igen hos
Maja, som säger "Oj, där kom du upp fort! Något stort var efter dig." och "Lys på det nästa gång, så viker det
undan. Ner igen?". Flaggorna hon hittat är hittade (minnet ligger i äventyrets `flags.dyk`), så inget går förlorat
utom vägen, samma regel som vaktmästaren i Flaggkuppen. Har hon redan alla fem när den når henne räknas dyket som
klart. Varje gång den haft henne är den lite försiktigare nästa dyk, och stjärnorna blir en färre (3, 2, 1). Ingen
kan förlora äventyret. Lämnar hon själv (Escape, krysset, eller musen släppt) står hon också hos Maja, som frågar
"Ner igen? Flaggorna du har lyst på lyser kvar där nere."

**Scenen och mörkret: ett avsteg från regeln om dimma, som Kim vill ha kvar men ljusare (2026-12-20).** Kims regel är "ingen
dimma, någonstans" (2026-11-22). Den gäller luften i världen och är orörd där. Under ytan måste ljuset ta slut med
avståndet, annars finns inget mörker att vara rädd för. Dyket är därför en egen scen (`THREE.Scene`) som ritas i
stället för världen medan hon är under ytan (`minigames/base.js` `stage()`, `game/render.js`), med egen kamera
(spelets kamerafiler är inte rörda). I den scenen, och bara där, har varje material vattnets dämpning: det som är d
meter bort behåller exp(-(0,105 d)²) av sig självt (hälften på 8 m, en femtedel på 12 m) och går mot vattnets färg
i den riktningen, ljusare uppåt och mörk nedåt. Det är inte `scene.fog`, och figurerna som hämtas ur spelets filer
får egna kopior av sina material i dykets scen, så ingenting av det kan synas i världen. Lampan är en strålkastare
(20 m räckvidd) och det enda varma ljuset. Bokstavligt är detta dimma under vatten. Frågan ställdes 2026-12-14, och
Kim svarade på bilderna 2026-12-20: "inte så mörkt tack". Mörkret står alltså kvar men är ljusare. Två nivåer togs fram, och Kim valde nivå 2 (2026-12-21); båda står nedan.

**Så stängs mörkret av.** Det är en enda ratt: `MURK: 0.105` i `DYK` överst i `web/src/dyk/scen.js`. Den läses på två
ställen i samma fil och ingen annanstans: vattnets dämpning i varje material (`makeWater`) och partiklarna som
driver i vattnet (`buildSnow`). Sätt `MURK: 0` så behåller allt sin egen färg på alla avstånd: botten, vraket och
djuren syns lika tydligt 30 m bort som 3 m bort. Vattnets färger (`WATER`), lampan (`LAMP`) och ljuset uppifrån (`SKY`) står
kvar, så scenen blir ljus och klar men fortfarande grön; ett mellanläge är ett mindre tal (0,05 ger hälften kvar på
17 m i stället för 8 m).

**Ljusare, nivå 1** (2026-12-20; ersatt av nivå 2 nedan, som är den som gäller i spelet). Kim såg bilderna och svarade "inte så mörkt tack". Mätt före
ändringen var vattnet långt bort ljusare än vraket nära henne, så vraket låg som mörka konturer mot vattnet. Därför
lyftes ljuset på det som är nära henne och inte dämpningen. Ljuset uppifrån (ett hemisfärljus) är nu en egen ratt,
`SKY` i `DYK`, med färgen uppifrån och underifrån och styrkan vid ytan och på 12 m. Styrkan gick från 2,6 till 5,4
vid ytan och från 1,1 till 3,6 på djupet, och färgen underifrån från 0x031412 till 0x16463f. Vattnets färg på djupet
lyftes lite: `WATER.up[1]` från 0x1d5550 till 0x2a6e66, `WATER.down` från 0x072727 och 0x000203 till 0x0b3331 och
0x061c1b. `MURK`, lampan och shadrarna är orörda, och `MURK: 0` stänger fortfarande av dämpningen (provat i bild).

Mätningen gjordes i nio fasta lägen i spelet, 1920x1080, med tiden stilla och samma vrak före och efter
(`?shortcut=dyket&hjalte=tjej&seed=1&upplosning=1`). Medelljusheten är luma på bildens sRGB-värden, 0 till 255, och
varje bildpunkt räknas efter avståndet till det den visar:

| Läge | Hela bilden | Närmare än 8 m | 15 m och längre |
|---|---|---|---|
| Just under ytan vid stegen | 90 till 105 (1,16) | 105 till 131 (1,24) | 78 till 83 (1,06) |
| Halvvägs ner, längs vraket | 70 till 82 (1,18) | 64 till 89 (1,39) | 73 till 80 (1,10) |
| Vid vraket, lampan mot | 69 till 83 (1,21) | 69 till 96 (1,40) | 68 till 76 (1,12) |
| Vid vraket, lampan uppåt | 70 till 85 (1,21) | 67 till 95 (1,41) | 75 till 83 (1,11) |
| Havsödlan 15 m bort | 68 till 81 (1,19) | 51 till 75 (1,47) | 74 till 82 (1,11) |
| Havsödlan 10 m bort | 60 till 71 (1,19) | 42 till 62 (1,47) | 66 till 73 (1,11) |
| Raptorerna underifrån | 129 till 134 (1,03) | 74 till 90 (1,21) | 130 till 134 (1,03) |
| Vid aktern, 12 m, lampan mot | 59 till 78 (1,32) | 61 till 91 (1,50) | 56 till 67 (1,21) |
| Vid aktern, lampan uppåt | 61 till 80 (1,32) | 60 till 91 (1,50) | 63 till 75 (1,18) |

Nu är vraket nära henne ljusare än vattnet bakom det i alla lägen vid vraket, så det mörka ligger längre bort.
Havsödlan 15 m bort går inte att skilja från vattnet, bara ögonen syns: 89 mot vattnet runt den 90, förut 79 mot 80.
På 10 m kommer den fram som en mörk skepnad, 84 mot 90, förut 72 mot 80. Där lampan lyser på vraket är bilden 1,76 gånger ljusare än utan lampan, förut
2,1 och 2,3. Före och efter sida vid sida finns i `blender/cache/dyk/ljus/fore_efter.png` i grenens arbetsträd
(gitignorerat). Bildtiden är inte mätt om, eftersom bara färger och ljusstyrkor ändrades och inga shadrar eller nya
ljus kom till.

**Nivå 2 gäller** (Kims val 2026-12-21: "nivå 2"; framtagen 2026-12-20 bredvid nivå 1 så att Kim kunde välja). Nivå 1 ovan är 1,2
gånger före i hela bilden. Nivå 2 har samma rattar och är ungefär 2 gånger före inom 8 m och 1,5 gånger i hela
bilden: `SKY` styrkan 13 vid ytan och 9,5 på 12 m, färgen underifrån 0x25695f; `WATER.up` 0x4db3a8 och 0x2e7c75,
`WATER.down` 0x0f3c3c och 0x0c2a29. `MURK` och lampan är orörda. Samma nio lägen, mätta på samma sätt (före, nivå 1,
nivå 2):

| Läge | Hela bilden | Närmare än 8 m | 15 m och längre |
|---|---|---|---|
| Just under ytan vid stegen | 90, 105, 128 (1,41) | 105, 131, 160 (1,53) | 78, 83, 98 |
| Halvvägs ner, längs vraket | 70, 82, 103 (1,48) | 64, 89, 122 (1,90) | 73, 80, 96 |
| Vid vraket, lampan mot | 69, 83, 106 (1,54) | 69, 96, 131 (1,90) | 68, 76, 92 |
| Vid vraket, lampan uppåt | 70, 85, 108 (1,53) | 67, 95, 130 (1,93) | 75, 83, 99 |
| Havsödlan 15 m bort | 68, 81, 102 (1,49) | 51, 75, 107 (2,08) | 74, 82, 98 |
| Havsödlan 10 m bort | 60, 71, 89 (1,48) | 42, 62, 88 (2,07) | 66, 73, 87 |
| Raptorerna underifrån | 129, 134, 143 (1,11) | 74, 90, 123 (1,65) | 130, 134, 143 |
| Vid aktern, 12 m, lampan mot | 59, 78, 101 (1,71) | 61, 91, 125 (2,06) | 56, 67, 82 |
| Vid aktern, lampan uppåt | 61, 80, 103 (1,70) | 60, 91, 125 (2,07) | 63, 75, 90 |

Det som är 15 m bort och längre är fortfarande mörkare än det nära i alla lägen utom raptorerna underifrån, där det
långa är ytan (så var det före också); med havsödlan på 10 m är skillnaden liten, 87 mot 88. Havsödlan 15 m bort är
108 mot vattnet runt den 108 och syns bara som en svag skugga; på 10 m syns den tydligt, med käften. Lampans fläck på
vraket är 1,50 gånger ljusare än utan lampan (nivå 1 1,76, före 2,1). Trät nära henne är olivgrönt med synliga
plankor. Bladen: `blender/cache/dyk/ljus/fore_niva1_niva2.png` och `fyra_lagen_1920.png` i arbetsträdet
(gitignorerat).

**Ner och upp.** Hon syns inte kliva i (figuren är dold medan ett minispel pågår): spelets kamera flyger från där
den stod ut över vattnet strax utanför vrakets för och ner genom ytan på en sekund, med plums och bubblor, och sedan
är dykets scen bilden. Upp: vid stegen stiger hon mot ytan i 1,5 s medan bilden går mot ljus; sedan står spelets
kamera strax över vattnet vid fören, vänd mot kajen, medan stjärnorna visas, och efteråt står hon hos Maja. Punkten
över vattnet är platsens `water` i `vraket.js`.

**Vrakets trä** (2026-12-20; förut släta mörka klossar i en enda färg). Kölsvinet, spanten, bordgångarna, stävarna,
rodret och de nedfallna däcksbalkarna har Poly Havens skanning `weathered_planks` (CC0), samma fil som gårdens
minispel redan laddar (`assets/minigames/tex/`, färgen och reliefen, inte grovheten), så inget nytt laddas ner. Den
ligger i meter på varje virke, 2,4 m till ett varv av skanningen, med ådringen längs virket: ett kort bord och det
33 m långa kölsvinet har samma ådring, och ändarna har skanningen tvärs över. Var i skanningen varje virke börjar
kommer ur dess nummer och inte ur scenens slump, så vraket ligger som förut. Det som vänder sig uppåt har ett lager
ljusare slam (hörnens färg, ingen ny ritning). Samma ritanrop och trianglar som förut (32 anrop och 113 383
trianglar i provbilden), två texturer till. Dyket börjar inte förrän skanningen är laddad. Rattarna i `WOOD` i
`DYK`: skanningen, metrarna per varv, färgen gånger skanningen, reliefens djup och slammet. Före och efter i samma
fem vyer på testsidan: `blender/cache/dyk/tra_fore_*.png`, `tra_efter_*.png` och båda sida vid sida i
`tra_fore_efter.png`, i grenens arbetsträd (gitignorerat).

**Runt stävarna.** Stäven och akterstäven står upp lika högt som hon simmar och når över hennes tak. Förut simmade
hon rakt igenom dem, och den som simmade rakt ut från stegen mötte stäven: ögat bakom henne stod först bakom stäven
med henne skymd i ett par sekunder och sedan inne i den, så bilden blev mörkgrön (sett i killens bildrutor
2026-12-20). Nu glider hon runt dem på den sida hon är, 0,45 m från virket, och möts hon rakt framifrån förs hon åt
sidan med 0,8 m/s (`DIVE.POST`), och ögat hålls 0,3 m ute ur dem (`set.clear` i `dyk/scen.js`). Spanten simmar hon
fortfarande igenom; de är smala och står vid sidorna.

**Simtagen.** Hjältarna har inget simklipp. `Swimmer` i `figurer.js` ställer benen och den fria armen i kod på
figurens ben, för både tjejen och killen: bröstsim med en arm (den andra håller lampan mot blicken), grodspark
(1,45 s per tag), en liten fladder med benen i glidet, och vila med långsamma tag när hon står still.

**Ljuden.** Egen syntes (`tools/audio/sfx/dyk_sfx.py`, ingen tredje parts licens): vattnets dova brus under ytan,
plumset, hennes bubblor, havsödlans rop långt borta när den passerar, svepet när den vänder, klangen när en flagga
hittas, slaget när något når henne, och ytan när hon kommer upp. Hjärtat är spelets `hero_heartbeat_low`. Världens
ljud tystas medan hon är under (`sound.js` `hush`). Manifestet är `manifest_dyk.json`; ursprunget står i
`krediter.html`.

**Rattarna.** `DIVE` överst i `minigames/dyk.js` (farter, kameran, hur länge lampan ska hållas), `DYK` i
`dyk/scen.js` (platsen, vattnets dämpning `MURK` och färger, ljuset uppifrån i `SKY`, lampan, vrakets trä i `WOOD`), `REGI` i `dyk/regi.js` (allt om djuren), `SWIM` och
`HAV` i `dyk/figurer.js`. Genvägen `?shortcut=dyket` ställer henne hos Maja med dyket som nästa steg.

**Bildtiden** (2026-12-20, `fart.mjs` med `VY=gard` och `VY=dyket` om vartannat, tre gånger var, CPU strypt fyra
gånger, ensam på datorn på nätström, med vrakets trä). Dyket är billigare än gården: CPU-tid per bildruta 2,5, 2,5
och 2,6 ms i mitten (3,3 till 3,6 ms vid 95 %) mot gårdens 13,4, 13,8 och 13,8 ms (16,9 till 17,2 ms); GPU-tid 2,9 ms
mot 4,7 till 7,5 ms; avståndet mellan bildrutor 16,7 ms i båda och ingen bildruta över 33 ms i dyket (gården en
eller ingen per körning). Världen ritas inte medan hon är under ytan. Ritanropen som `fart.mjs` skriver för dyket
är världens sista räknare och säger inget om dyket; en bild av dykets egen scen över vraket var 32 ritanrop på
testsidan.

### C. Flaggkuppen 1990 (steg 4)

`web/src/sido/quests/flaggkuppen.js`, `order: 12`, finns från början (2026-12-14; förut när Vraket utan namn var klart). Inga dinosaurier.

| Vem | Var | Vad |
|---|---|---|
| Folke, sjöman (keps; figuren är en yngre man, folkets enda äldre man är Sixten) | bänken vid bron (971,6, 180,2; OSM nod 8999696263) | berättar hur flaggan kom tillbaka, som något "det sägs" och "så brukar vi sjömän berätta det"; samtalet flyttar henne till den 2 april 1990 |
| Fartygschefen (en roll, inget namn) | södra kajen (1070, 377), korvetten vid kajen bakom honom | ordern: ta skeppets egen örlogsflagga, smyg upp och hissa den; skeppet skjuter svensk lösen när det glider förbi |
| Vaktmästaren (spelets egen) | går sin runda på Kastellbacken mellan (1040, 227) och (1087, 234,5) | smygandet: hans synfält ligger som en gul kil på marken (11 m, 38 grader åt var sida, 6 m om hon hukar med C). Står hon i den i 0,4 s ropar han "Hallå där! Ner från backen!" och hon står vid backens fot igen. Inget går förlorat utom vägen. Framme vid Kastellets port (1100,9, 252,9) är steget klart |
| (ingen) | flaggstången på tornet | minispelet `takt` (flagga): vänster, höger, hand över hand; flaggan stiger med varje drag i takt, korvetten glider förbi ute på vattnet och skjuter två skott när flaggan är uppe |
| Folke igen | bänken | tillbaka i dag: flaggan halades samma dag, men sedan den 6 juni 1990 hissar högvakten den |
| Vakten ur högvakten | där bron börjar på Skeppsholmen (953,3, 131,7); till 2026-12-20 på bron (958, 141), där väktarens hals ligger sedan den blev 2,25 gånger T-rex | minispelet `takt` (marsch): i takt med vakten över bron, hennes skor bredvid vaktens, sett uppifrån |
| Folke | bänken | flaggan vajar igen; han säger själv att hur matroserna kom in berättas på olika sätt |

Flaggan i världen följer berättelsen (`A.kastell.setFlag`): nere när berättelsen börjar, uppe efter hissningen, nere igen ("halades samma dag"), uppe efter marschen. Avbryts äventyret (området lämnas, ny runda) sätts flaggan upp och skeppet och synfältet tas bort (`cleanup` i uppdragets fil, en ny krok i `sido/index.js`). Lämnar hon hissningen (Escape eller krysset) står äventyret kvar vid porten: stången är tom igen, målraden säger "Kom tillbaka till Kastellets port och hissa flaggan", och hissningen börjar om när hon gått 4 m bort och står inom 3 m från porten (`FLAGGKUPPEN.IGEN`, `comeBack` i `missions.js`; 2026-12-11, förut släpptes hela äventyret).

**Det som går att ändra** står överst i `flaggkuppen.js` i `FLAGGKUPPEN`: var alla står, vaktmästarens runda, hur långt och brett han ser, hur fort han går, vart hon skickas tillbaka, hissningens och marschens antal slag och takt. Replikerna längre ner.

**Spelas:** prata med Folke på bänken; gå till fartygschefen på södra kajen; smyg uppför Kastellbacken (håll dig bakom vaktmästaren eller gå vid sidan av vägen, huka med C om han kommer nära); hissa flaggan med ← → i takt; tillbaka till Folke; gå i takt med vakten över bron; tillbaka till Folke.

### Vad som är belagt om 1990

Ingen primär källa hittades 2026-12-01: ingen tidningstext från 1990 (tidningsarkiven är inte öppet sökbara på texten), inget dokument från Försvarsmakten, och signalens faksimil på Wikimedia Commons är en död länk. Det som finns är senare berättelser från tre håll som är överens om kärnan:

| Påstående | Källa | Typ |
|---|---|---|
| Flaggan halades 1990 när marinen lämnade Kastellet | [Sjöofficerssällskapet i Stockholm, "Kastellet"](https://www.soss.se/medlem-och-org./kastellet-27288165) (sällskapet har sina lokaler i Kastellet); Statens fastighetsverks inlägg på Facebook ("När flottan lämnade Skeppsholmen och Kastellet 1990 halades flaggan ner"; läst som sökträff); Flottans Män nr 1 2025, "Stockholms sjöförsvar, del 1" av Carl Anders Torelm och Johan A Boström, s. 20 till 21 | sekundära, tre oberoende utgivare |
| Den 2 april 1990 passerade korvetten HMS Stockholm Kastellet på väg ut, sköt svensk lösen, och några ur besättningen hissade örlogsflaggan | Sjöofficerssällskapet (samma sida); Flottans Män (samma artikel); sv.wikipedia "Kastellet, Stockholm" | sekundära |
| Signalen "HMS STOCKHOLMS ÖRLOGSFLAGGA HISSADES IDAG KL 0910 PÅ KASTELLET I SAMBAND MED AVGÅNG FRÅN STOCKHOLM. MÅ DEN I FORTSÄTTNINGEN FÅ BLÅSA DYGNET RUNT" | citerad av Statens fastighetsverk (Facebook, sökträff), Flottans Män och Wikipedia; originalet inte sett | sekundära citat av en primär källa |
| Flaggan halades igen samma dag på order av Marinstaben ("sex timmar senare") | Sjöofficerssällskapet; Wikipedia | sekundära |
| Sedan den 6 juni 1990 hissar och halar högvakten flaggan varje dag | Sjöofficerssällskapet; Statens fastighetsverk (Facebook, sökträff: "Sen 6 juni 1990, hissas och nedhalas varje dag Kastellets örlogsflagga gm högvaktens försorg") | sekundära |
| Fartygschefen fick en utskällning | Flottans Män (en källa) | sekundär, en källa: sägs i spelet som "sägs det" |
| Hur matroserna kom in | källorna säger olika: "tog sig in i Kastellet" (Wikipedia), "bryter sig in" (Flottans Män). Om de hissade flaggan samma morgon som skeppet gick (Wikipedia, Sjöofficerssällskapet) eller kvällen före (Flottans Män: "passerar nästa morgon") skiljer också | **inte belagt**; Folke säger "berättas på olika sätt. Jag var inte där." |
| Flaggan har vajat sedan 1660-talet; en instruktion från 1665 säger att "flaggan skall flyga både nätter och dagar" | Sjöofficerssällskapet; Wikipedia. SFV:s Kulturvärden 1995:1 med samma titel gick inte att läsa (arkivkopian gav ingen text) | sekundära; sägs som "det sägs" |
| Flaggan betyder att Sverige är i fred | sv.wikipedia "Kastellholmen", utan fotnot | en källa: sägs som "det sägs" |
| Svensk lösen är två skott | allmän kunskap (sv.wikipedia "Svensk lösen"), inte läst i dag | inte kollat |

Därför berättas det i spelet som en berättelse: Folke säger "det sägs" och "så här brukar vi sjömän berätta det", och vykortet börjar "Det berättas att". **Spelets egna påhitt:** vaktmästaren och hans runda, smygandet uppför backen, att hon är en av matroserna, att skeppet låg vid södra kajen, och att hissningen sker hand över hand i takt. Fartygschefen är en roll utan namn (källorna namnger honom; spelet namnger ingen verklig person).

### B. Larmet på Kastellet (steg 5)

`web/src/sido/quests/larmet.js`, `order: 13`, finns från början (2026-12-14; förut när Flaggkuppen var klar). Det enda av de tre med dinosaurier.

**Regeln per ö (Kim 2026-12-01 valde dinosaurier här; 2026-12-06 kom de betande brontosaurierna på Skeppsholmen, `docs/skeppsholmen.md`):** gården och resten av Skeppsholmen är utan jagande dinosaurier som förut. På Kastellholmen finns de bara medan Larmet pågår, och bara i dess två scener: simmarna i kikaren och de tre som kommer upp ur vattnet nedanför terrassen. De är spelets egen raptor som figur i minispelens scener (`kit.js` `loadDino`), inte jagande djur: ingen jagas, ingen kan förlora, och när äventyret är klart eller avbryts finns ingen kvar (`kastell_spel.mjs` kontrollerar att `dinos` är tom före och efter). Blastern finns inte på Skeppsholmen; larmet löses med vakt, klocka, salut och flagga.

| Vem | Var | Vad |
|---|---|---|
| Flaggkonstapeln (en roll) | Kastellets port (1097,6, 250,4) | larmet: dinosaurier simmar över från Gamla stan. "Ingen ska jaga någon. Vi vaktar, varnar och skrämmer bort dem." Kvällen faller och flaggan halas medan larmet varar |
| Milo, utkik (pojke) | östra klippan, OSM:s utsiktspunkt (1133,6, 288,6) | minispelet `lykta` (utkik): hitta de fem simmarna med kikaren i kvällsdiset |
| Greta, paviljongens vaktmästare | Skridskopaviljongen (1012,5, 212,0) | minispelet `takt` (klocka): ring i klockan, ding och dong, så att alla går in |
| Kanonjären | nedanför terrassen (1101,4, 288,2) | minispelet `ordna` (salut) vid terrassens andra kanon: krut, förladdning, laddstake, eld; tre skott, och för varje skott vänder en av de tre raptorerna tillbaka ner i vattnet. Bara krut, ingen kula |
| Flaggkonstapeln | porten | minispelet `takt` (flagga): hissa flaggan, kusten är klar; sedan historien |

Vykortet: "Kastellet byggdes 1848, sedan det gamla flög i luften 1845 när krutet i det exploderade. Från terrassen skjuter fyra salutkanoner för örlogsfartyg på besök." (sv.wikipedia "Kastellet, Stockholm", se tabellen nedan). Greta säger att paviljongen byggdes 1882 åt en skridskoklubb (sv.wikipedia "Skridskopaviljongen"). Påhittat: larmet, klockan vid paviljongen, att salutkanonerna laddas som förladdare.

**Det som går att ändra** står överst i `larmet.js` i `LARMET`: var alla står, hur mörkt det blir (`KVALL`), kikarens tid och antal simmare, klockans slag, laddningens kort i rätt ordning, antal skott och raptorer (`SKOTT`), hur fort de kommer (`RAPTOR_S`), flaggans slag.

**Spelas:** prata med flaggkonstapeln vid Kastellets port; till Milo på klippan och leta simmarna (musen, fingret eller pilarna flyttar kikaren); till Greta och ring (← →); till kanonjären och ladda i rätt ordning tre gånger (kortens siffror, ← → och mellanslag, eller tryck); till flaggkonstapeln och hissa flaggan (← →).

### Domare för C och B, och det som är svagt

`kastell_spel.mjs` med `QUESTS=flaggkuppen` och `QUESTS=larmet`: 25 av 25 och 24 av 24, med tangenter och med fingrar, inga sidfel. Smygandet spelas med riktiga tangenter (W, A, D) och med spaken: först rakt in i vaktmästarens blick (hon skickas tillbaka), sedan vid sidan av vägen till porten. Minispelens botar på testsidan: `takt` bra 1,0 (3 stjärnor) mot dålig 0,39 till 0,55 (1 till 2), `lykta` utkik bra 0,97 mot dålig 0,40.

Svagt, sett på bilderna: i kikaren syns simmarna mest som kölvatten och märken, själva raptorerna är små; från terrassen skymmer träden backen, så de tre raptorerna syns först när de är nära muren; marschen över bron är två par skor och två huvuden uppifrån, inte två gående figurer; Folke är en yngre man fast berättelsen vill ha en gammal sjöman.

### D. Flygturen (2026-12-26 och 27)

Kim 2026-12-26: "det ska finnas ett uppdrag som är att man flyger med en flygödla från kastellholmens fästnings topp." Fästningen är Kastellet, och toppen är trapptornets tak, 22 m över marken, där flaggstången står. Det här är det fjärde äventyret på Kastellholmen: `web/src/sido/quests/flygturen.js`, `id: 'flygturen'`, `order: 16`, finns från början som de tre andra. Ingen jagas, inget kan förloras, och det går att flyga igen när det är klart.

**Vad som är Kims ord och vad som är påhitt.** Kims ord är uppdraget självt: man flyger med en flygödla från fästningens topp. Allt annat är byggarens val och går att ändra: Ebba och hennes repliker, att ödlan sitter på tornet hela tiden, guldstjärnan som mål, vägen hem, landningen, rattarna, kameran och ljuden.

**Beslutet om flygning.** Raden i `CLAUDE.md` sa "Ingen flygning över riktiga Stockholm; innerstaden väntar." Kims beställning gäller flygningen från Kastellets topp, och den håller sig över de två öarna (Skeppsholmen och Kastellholmen) och det närmaste vattnet: 130 m ut från öarnas stränder och aldrig närmare en annan strand än 70 m (`FALT.OUT`, `FALT.KEEP`). Innerstaden väntar som förut.

| Vem | Var | Vad |
|---|---|---|
| Flygödlan | trapptornets västra krön (1098,35, 255,3), 22,6 m över marken | sitter hopfälld medan området finns, 11,55 m mellan vingspetsarna, ser sig om, sträcker vingarna ibland, ropar när hon kommer nära. Ett nät, 1 368 trianglar, inga skuggor |
| Ebba, fågelskådare (keps och kikare) | gräset väster om trapptornet (1083,0, 254,0) | "Jag räknar fåglar. I dag räknade jag en flygödla." Ödlan har sett en guldstjärna och bär henne dit |
| Flygningen | från krönet ut över öarna | minispelet `flygtur`: till en guldstjärna över en av områdets riktiga stjärnplatser och hem till tornet |
| Ebba | samma plats | historien och vykortet; därefter en tur till när man vill, utan stjärna |

**Flygödlan på tornet** (`web/src/tornodla.js`, rattarna i `TORN`; ägs av `kastellholmen.js` som `A.kastell.odla`; `?tornodla=0` utan). Figuren är färjans flygödla (`flygodla.js` `FlygFigure`) i storlek 1,75. Den poseras bara när den syns, och den ritas bara när tornets egna nät ritas: på mer än ungefär 150 m är tornets del av ön inte laddad, eller dold av den bakade synligheten, och då stod ödlan i tomma luften bredvid flaggan. Därför frågar den i varje ritning om tornet ritas (`_towerShown`). Följden är att "syns på håll" bara räcker så långt som tornet syns: från färjan när den går förbi Kastellet (116 till 128 m), från Kastellbacken och vid Ebba sitter den där; från brons ände på Skeppsholmen (201 m) och från färjans brygga (260 m) syns bara flaggan, som på `main`. Medan flygningen pågår lånar minispelet figuren (`lend`, `back`), så det finns aldrig två.

**Flygningen** (`web/src/minigames/flygtur.js`, rattarna i `FLYGTUR` överst). Hon sitter grensle vid halsroten, lutad framåt, med håret i fartvinden. Ödlan breder ut vingarna, hukar och kastar sig ut från krönet, dyker och fångar luften; spelaren styr från första sekunden. Den flyger alltid framåt: 13 m/s i planflykt, 20 i dyk, 9 i stigning; svänger högst 55 grader i sekunden med 40 graders lutning; stiger och dyker högst 25 grader. Den glider med stilla vingar i planflykt och nedåt och slår när den stiger eller går sakta. Utan styrning planar den ut.

| | |
|---|---|
| Tangenter | A och D eller pilarna svänger; W, pil upp eller mellanslag stiger; S, pil ner eller C sjunker |
| Fingrar | en spak där vänster tumme landar: åt sidan svänger, upp stiger, ner sjunker |
| Tipset | `hud.hint` med tangenterna och handen, de första sekunderna |
| Målraden | "Stjärnan: <platsens namn>", sedan "Du har stjärnan! Flyg hem till tornet" |

- **Golvet.** Hon kommer aldrig in i mark, vatten, hus eller träd. `web/src/flygtur/falt.js` läser en bakad höjdkarta (`web/public/assets/regions/skeppsholmen/flyghojd.bin`, 2 m rutor, det högsta i varje ruta ur öns delar) och gör ett golv som hon och kameran hålls över: `FLYGTUR.CLEAR` 2,8 m under kroppen, mer i sväng, och en lutning ner från varje sak som hon hinner stiga över. Silhuettblocken dög inte: de har Kastellet som ett enda block på 7 m. **Kartan bakas om efter varje ombyggnad av Skeppsholmens delar:** `cd web && zsh scripts/slot.sh node scripts/flyghojd_bake.mjs`.
- **Taket** är 75 m över havet (`CEIL`).
- **Gränsen** är mjuk: 75 m innanför börjar ödlan vända själv, 32 m innanför vänder den vad spelaren än gör (`EDGE_BAND`, `EDGE_HARD`). Ingen vägg och ingen text.
- **Stjärnan** är en guldstjärna, 4 m bred, över en av områdets riktiga `star_spots`, slumpad per flygning (fast med `seed`, vald med `?flygstjarna=<id>`). Platsen ska ligga minst 250 m från tornet och stjärnan får inte hänga högre än 30 m över marken. Sex av åtta platser duger: `svensksundsmonumentet` (300 m från tornet), `vega` (395 m), `paradiset` (451 m), `leninmonument` (494 m), `styckekranen` (592 m) och `kanonerna` (650 m). `kastellet` ligger 4 m från tornet, och över `af-chapman` skulle stjärnan hänga 44 m över marken (troligen för masterna i höjdkartan). Spelets guldtriangel (`sido/marker.js`) står över målet, och en liten triangel i bildens kant visar åt vilket håll när målet är utanför bilden (`PIL`). Hon tar stjärnan genom att svepa förbi inom 11 m.
- **Hem.** När stjärnan är tagen är tornet målet. 80 m från tornet tar ödlan över: den ställer upp sig, flyger in från västnordväst, bromsar med resta vingar, sätter fötterna på krönet, vänder sig om och fäller ihop. Sedan stjärnorna. Varje landning ger tre: ingen kan misslyckas.
- **Hjälpen.** Efter 70 s utan att målet nåtts hittar ödlan vägen själv, mer och mer (`HELP_S`). Den som inte styr alls får stjärnan och landar ändå.
- **Lämnar hon** (Escape eller krysset) står hon hos Ebba igen, och en tagen stjärna är tagen (`M.flags.flygtur`, som dykets minne).
- **Skuggan** är en mjuk fläck rakt under henne på marken, taken och vattnet. Nära vattnet drar vingspetsarna stänk.
- **Kameran** ligger bakom och över och hålls 2,2 m över det som står under den.
- **Världen under henne lever:** gårdens djur och färjan uppdateras medan flygningen har bilden (`A.side.world`, `game/update.js`), och öns delar laddas också 130 m framför henne (`LEAD_M`, samma väg som fordonens `setLead`).
- **Ljuden:** färjans flygödlerop (`flygodla_call`), och vind, vingslag och stänk i egen syntes (`tools/audio/sfx/flygtur_sfx.py`, `manifest_flygtur.json`, raden i `krediter.html`).

**Spelas:** prata med Ebba vid Kastellet, eller `?shortcut=flygturen` (rakt in i flygningen). Ensam på testsidan: `tests/minispel.html?spel=flygtur` (`&bot=bra` eller `&bot=dalig`, `&hjalte=kille`), där en rund ö med ett torn står i stället för Skeppsholmen.

**Det som går att ändra** står överst i filerna: `FLYGTUR` (farter, sväng, tak, golvets marginal, gränsen, starten, stjärnan, hjälpen, landningen, kameran, var hon sitter, skuggan, ljudens nivåer), `TORN` (storlek, plats, åt vilket håll den sitter, när den ropar), `FALT` (kartans rutor, hur långt ut gränsen går) och `FLYGTUREN` i äventyrets fil (var Ebba står). Replikerna står i äventyrets fil; efter en ändrad replik körs rösterna om (`tools/audio/voices/build_voices.py --only Ebba`).

#### Vad som är belagt om flygödlor

Hämtat 2026-12-26 (Firecrawl). Båda källorna är sekundära (uppslagsverk), och varje påstående vilar på en av dem.

| Påstående i spelet | Källa | Typ |
|---|---|---|
| "De var inte dinosaurier, men de levde samtidigt." | sv.wikipedia "Flygödlor": "endast avlägsna släktingar till dinosaurier" och "levde under större delen av mesozoikum"; en.wikipedia "Pterosaur": "from the Late Triassic to the end of the Cretaceous" | sekundär |
| "Och de flög långt före fåglarna." Vykortet: "de första ryggradsdjur man känner till som kunde flyga" | en.wikipedia "Pterosaur": "Pterosaurs are the earliest vertebrates known to have evolved powered flight" | sekundär, en källa |
| "De största var tio meter mellan vingspetsarna." Vykortet: "omkring tio meter" | en.wikipedia "Pterosaur": "reached wingspans of at least nine metres"; sv.wikipedia "Flygödlor" om Quetzalcoatlus: "vingspann på upp till 12-14 meter" | sekundär; källorna säger minst nio och upp till 12 till 14, spelet säger tio |

**Påhittat:** Ebba, att en flygödla sitter på Kastellet, guldstjärnan, och att en flygödla kan bära en femtonåring. Spelets ödla är 11,55 m mellan vingspetsarna, alltså i storlek med de största.

#### Domaren, bilderna och det som är svagt

`cd web && zsh scripts/domare.sh kastell node scripts/kastell_spel.mjs` spelar alla fyra äventyren; `QUESTS=flygturen` bara det här (stegen i `web/scripts/kastell_spel/flygturen.mjs`), `PEK=1` med fingrar, `HJALTE=kille`, `FLYG_KORT=1` hoppar över den långa turen utan styrning. På kodträdet `1dc200e780a1` (2026-12-27): 101 av 101 med tangenter och 103 av 103 med fingrar för alla fyra, 60 av 60 för Flygturen med fingrar och killen, inga sidfel. Domaren prövar varje bildruta: aldrig under golvet (minst 5,91 m över det i den styrda flygningen, 2,82 m i turen utan styrning, mot rattens 2,8), aldrig utanför gränsen (minst 51,3 m innanför utan styrning), kameran aldrig inne i något (minst 6,3 m över), vingspetsarna aldrig i vattnet, fötterna 0 m från krönet efter landningen, stjärnan kvar efter att hon lämnat, flaggan orörd, inga dinosaurier före eller efter.

De andra domarna på samma kodträd, genom `domare.sh` 2026-12-27: `minispel_lamna.mjs` 466 av 466 (Flygturen lämnas med Escape och med krysset, på testsidan och i äventyret: hon står där hon stod, inget är räknat som klart, äventyret står kvar vid samtalet); `oppet_spel.mjs` 452 av 452; `flygodlor_spel.mjs` 28 av 28 (färjans flock delar figuren `FlygFigure` med tornödlan); `farja_dack.mjs` 17 av 17; `vaktare_spel.mjs` med fingrar 40 av 40; skyddsnätet 6 av 6 i två körningar av tre (i den första föll `profil` på sidans omladdning, `page.reload: Timeout 30000ms exceeded`; orsaken är inte spårad).

`web/scripts/flygtur_bilder.mjs` tar bilderna till `blender/cache/flygtur/` (`VY=start,sving,vatten,stjarna,landning,platser,luft,torn,kim`): serier var 0,5 s ur spelets kamera och från sidan, stjärnan över var och en av sina platser, vyer från luften, ödlan på tornet på håll, och arket till Kim (`kim_flygturen.png`, tolv bilder ur en hel flygning). `web/scripts/flygtur_fart.mjs` mäter bildtiden; talen från 2026-12-27 står i `TODO.md`.

Svagt, sett på bilderna eller mätt:

- **På håll är ön lådor och pyramider.** Öns delar strömmas in inom 150 m; längre bort står silhuettblocken (lådor för hus, pyramider för träd). Det är spelets vanliga fjärrvy, men från luften syns mer av den, och hus som blir till ur lådor syns när man flyger mot dem. `LEAD_M` laddar 130 m framför henne och hjälper en bit.
- **Flygningen kostar mer än att gå.** Med processorn bromsad 4 gånger: 22,9 ms CPU i median över en hel flygning mot 15,9 till 16,5 stående på terrassen på `main`, och upp till 843 ritanrop mot ungefär 470. Ocklusionen hjälper inte i luften (inget skymmer uppifrån). Skälen står i `TODO.md`.
- **Från terrassen rakt under tornet** skyms ödlan av krönet, och från gården och bron av trädkronor.
- **Vid `kanonerna`** hamnar stjärnan bakom henne i bilden de sista metrarna.
- **En mörk fläck på marken i en bildruta.** I serien mot stjärnan över Paradiset (snabbläge, `nu_stjarna_spel_003.png`) är marken under träden mörkgrå i en bild och grön i nästa. I realtid, fem bilder i sekunden över samma sträcka, syntes den inte. Gissat: en del av ön som just laddats och vars marktextur inte hunnit upp.
- **Ebbas röst** är Piper (lokal talsyntes) medan de andra är ElevenLabs. Mätt i spelet i realtid: hennes 22 filer hämtades och fem repliker i det första samtalet spelades genom ljudmotorn, ingen replik saknade fil. Nivån är mätt men ingen har lyssnat.
- **Ljuden** är inte avlyssnade, bara nivåmätta.
- **Brontosaurierna och folket:** när en brontosaurie går räknas folkets vägfält om, och det syns i bildtiden från luften (`TODO.md`). Det är inte flygningens kod, men flygningen visar det.

## Underlaget (2026-11-30)

Märkningen nedan gäller underlaget: ingen kod och inget bygge när det skrevs.

Märkning: **mätt** (min körning mot `city.json`, `nav.png`, `manifest.json` och `src_assets/regions/skeppsholmen/osm_raw.osm`
i dag), **läst** (står i en annan fil i repot), **belagt** (källa anges), **allmän kunskap** (ingen källa), **uppskattat**
(min extrapolation), **inte provat**.

Koordinater är spelets ram: meter, x öster, z söder, origo Stortorget. Platser jag räknat själv ur OSM har omkring 3 m
fel i x (min projektion skiljer 0,25 % från byggets `to3`); använd `build_level.to3` när platserna ska in i kod.

## 1. Vad som redan finns i spelet

### Ön och bron

| | Värde | Märkning |
|---|---|---|
| Öns yta | 30 600 m² (OSM väg 25025144), Wikipedia säger 3,1 hektar | mätt, belagt |
| Läge | x 952 till 1157, z 145 till 382, söder om gården | mätt |
| Andel av områdets gångbara yta | 33 400 av 240 300 m², 14 % | mätt |
| Delar som rör ön | 14 av 72 (`t14_2`, `t15_2` till `t15_5`, `t16_2` till `t16_5`, `t17_2` till `t17_5`, `t18_4`), varav 8 ligger till mer än hälften på ön | mätt |
| Trianglar, GLB, ljuskartor i de 14 delarna | 149 000 av 1,54 miljoner, 3,2 MB, 2,0 MB | mätt |
| Gångbart i navet | 85 % av öns yta har hjältens bit, och allt av det nås från färjans brygga | mätt |
| Kastellholmsbron | gångbar, 8 m bred i navet, ingen spärr; man kan gå över redan nu | mätt |
| Dinosauriernas och djurens navbitar | finns på ön (raptor, triceratops, T. rex, `small`, `large`) | mätt |
| Kajkant | 63 av områdets 154 kajkantsbitar ligger på ön, inga staket | mätt |
| Träd | 131 av 855 | mätt |
| Människor | 8 av områdets 40 startplatser | mätt |
| Stjärnplatser | 1 av 8: `kastellet` vid (1101, 253) | mätt |
| Interiörer | inga; områdets tre (köket, ladan, Skeppsholmens Café) ligger alla på Skeppsholmen | mätt |
| Uppdrag, personer, saker att göra | inget; `farm_missions.js` har sju uppdrag, alla på gården, och sidouppdragen byggs bara i Gamla stan (`game/area.js` `sideQuests`) | läst |

Krönet är 17 m över kajerna enligt `docs/skeppsholmen.md`. Höjden per plats har jag inte fått ut tillförlitligt ur
`terrain.bin` (mina avläsningar gav 0 m vid Kastellet, vilket inte stämmer); **inte belagt**.

### Avstånd till fots (mätt i navet, kortaste väg)

| Till | Från färjans brygga | Från gårdsplanen |
|---|---|---|
| Brons norra ände | 155 m | 170 m |
| Mitt på bron | 180 m | 185 m |
| Skridskopaviljongen | 250 m | 255 m (uppskattat) |
| Stranden vid vraket | 260 m | 270 m |
| Norra pirarna | 340 m | 345 m |
| Kastellet (stjärnplatsen) | 370 m | 375 m |
| Utsiktspunkten på östra klippan | 420 m | 425 m |
| Södra kajen | 440 m | 455 m |
| Kajen vid Kolskjulet | 480 m | 485 m |

Färjan lägger till på Skeppsholmens östra sida vid (1048, 3), norr om ön. Gårdsplanen ligger 50 m från bryggan, så
gården och färjan är i praktiken samma startpunkt. Med barnets löpfart tar det ungefär en minut till bron och två till
tre minuter till Kolskjulet (uppskattat, farten inte uppmätt här).

### Husen (13 med väggar i `city.json`, OSM-id inom parentes)

| Hus | Vad OSM säger | Hur det är byggt |
|---|---|---|
| Kastellet (49744847, delar 440218400, 440218401, 440218403) | rött tegel, `start_date` 1848, kropp 10 m, torn 18 m, trapptorn 22 m | landmärke med eget kit: granitsockel till 3 m, tegel, vita krenelerade krön, smala bågfönster (påhittade). Ingen flagga, ingen flaggstång, inga kanoner, ingen dörr, inget rum |
| Skridskopaviljongen (43023612, delar 1557646114 till 1557646117) | tegel, skiffertak, 1882, torn 20 m | pilotens byggare med tegel och OSM:s delar som volymer; fasaden är Gamla stans mall |
| Hantverkarbostället (43023611) | gult, 2 våningar, 1736 | pilotens byggare |
| Kolskjulet (43023606) | rött trä, tegeltak, 1852 | pilotens byggare med brädor |
| Sjövillan (43023597) | laxrosa, valmat tak | pilotens byggare |
| Gult hus Kastellholmskajen 2 (43023608) | puts, plåttak, 11,5 m | pilotens byggare; troligen Underofficersbostället (inte belagt, OSM har inget namn) |
| Gult hus Kastellholmskajen 3 (81111666) | 10 m | pilotens byggare; troligen Flaggkonstapelsbostället (inte belagt) |
| Sju skjul och garage (43023594, 43023595, 43023613, 81111658, 972382607, 972382608) | 4 till 8 m | pilotens byggare |

### Gator och annat

- **Gator i `streets`:** Kastellbacken (104 m), Kastellholmskajen (tre sträckor, 133, 216 och 104 m), Örlogsvägen (263 m).
  Gångvägarna, trappan med 41 steg upp mot Kastellet och trappan med 24 steg finns i navet men har inga namn.
- **Finns i OSM-filen men inte i spelet:** vraket väster om ön (väg 1476272712, 137 m², `historic=wreck`),
  flaggstången på Kastellets tak (nod 12276969332, `flag:name` Sveriges örlogsflagga), historietavlan (13752380802),
  utsiktspunkten (4379412802), klippan (81111659, 97 m), bänkar, livbojar, picknickbord, 13 gatlyktor. Mätt.
- **Finns inte alls:** briggen Tre Kronor vid Kolskjulet (bara af Chapman är byggd som fartyg), salutkanonerna.
- **Stjärnan:** `round.js` `placeStar` väljer bland områdets `star_spots` när inga uppdrag pågår, så stjärnan kan redan
  hamna vid Kastellet. Läst, inte provat.

### Brister enligt `docs/skeppsholmen.md` (läst)

- Husen har Gamla stans pilotfasader: butiksfönster i bottenvåningen och för många fönsteraxlar. Det gäller alla hus på
  Kastellholmen utom Kastellet.
- Träden är lågpolygon och mindre än på fotona. 41 av områdets 855 är OSM:s egna, resten är utsatta platser.
- af Chapmans skrov är grovt och riggens mått påhittade (TODO punkt 13). Samma arbete väntar för Tre Kronor om den byggs.
- Kyrkans portiker saknas och Östra kanslihuset har fel färg (Skeppsholmen, rör inte ön).
- Ingen har gått på Kastellholmen i spelet; byggets kontroll är att 10 409 av 10 419 punkter längs OSM:s gångvägar nås.

## 2. Verkliga platser

Wikipedia är sekundär källa. SFV:s egna sidor har jag bara sett som sökträffar med en mening var, inte läst i sin
helhet. Stockholmskällan gav inga träffar i min sökning.

### Kastellet och flaggan

| Påstående | Märkning och källa |
|---|---|
| Byggt 1846 till 1848, ritat av Carl Fredrik Meijer och omarbetat av Fredrik Blom | belagt, sv.wikipedia "Kastellet, Stockholm"; OSM `start_date` 1848 |
| Det gamla kastellet sprängdes den 21 juni 1845 när krutförrådet, som användes som ammunitionsfabrik, flög i luften | belagt, samma artikel |
| Det första kastellet byggdes 1667 av Erik Dahlbergh | belagt, samma artikel (SFV Kulturvärden 1995:1 som dess källa) |
| Runt trapptorn, 20 m, med spiraltrappa utan spindel | belagt, samma artikel; OSM anger 22 m för delen |
| Statligt byggnadsminne sedan 1935 | belagt, samma artikel |
| Örlogsflaggan (den tretungade) hissas varje dag | belagt, samma artikel; OSM nod 12276969332 |
| Flaggan har vajat sedan 1660-talet | belagt men källorna skiljer sig: "1660-talet" i artikeln om Kastellet, "1665" i artikeln om Kastellholmen |
| Flaggan visar att Sverige är i fred och att Stockholm inte är under främmande styre | belagt, sv.wikipedia "Kastellholmen", utan fotnot där: en enda källa |
| 1990 lämnade marinen Kastellet och flaggan halades. Den 2 april 1990 skickade fartygschefen på HMS Stockholm, Kenneth Lindmark, i land matroser som hissade fartygets flagga medan skeppet sköt svensk lösen. Flaggan halades samma dag, men sedan den 6 juni 1990 hissar och halar två vakter ur högvakten den varje dag | belagt, sv.wikipedia "Kastellet, Stockholm" (SFV som dess källa för högvakten; signalens faksimil är en död länk) |
| Fyra salutkanoner på terrassen hälsar besökande örlogsfartyg | belagt, samma artikel |
| Kanonerna var från början åtta | belagt, men 24-pundiga enligt artikeln om Kastellet och tolvpundiga enligt artikeln om Kastellholmen |
| Under andra världskriget stod luftvärnskanoner på tornet | belagt, samma artikel |
| Svensk lösen är två skott | allmän kunskap, inte kollat |

Berättbart för en femtonåring: flaggkuppen 1990. En besättning som trotsar ett beslut, hissar flaggan själv, får
bakläxa samma dag och ändå vinner två månader senare.

### Skridskopaviljongen

| Påstående | Märkning och källa |
|---|---|
| Byggd 1882 av Kungliga Skridskoklubben och Kungliga Svenska Segelsällskapet, arkitekten tillskriven Adolf Emil Melander | belagt, sv.wikipedia "Skridskopaviljongen"; OSM `start_date` 1882 |
| Klubben grundades samma år av Oscar II | belagt, samma artikel (Elgklou 1995 som dess källa) |
| En liten borg i rött tegel med skiffertak, kärntorn, tourell och hörntorn | belagt, samma artikel; OSM tegel och skiffer |
| Två medaljonger på fasaden: Oscar II:s med SSS, och drottning Sofias monogram där ett par skridskor hänger | belagt, samma artikel |
| Mötesplats för societetens unga kring sekelskiftet; seglarna höll till där på somrarna | belagt, samma artikel |
| Takmålningar från byggtiden finns kvar | belagt, samma artikel |
| Restaurang och konferens i dag | belagt, samma artikel, källan från 2013: kan vara inaktuellt |
| Man åkte skridskor på isen nedanför | allmän kunskap; artikeln säger inte var isbanan låg |

### Kranen

Det finns ingen kran på Kastellholmen i OSM-filen. Styckekranen står på Skeppsholmens norra sida och är redan en
stjärnplats i spelet (`styckekranen`, (788, −248)). Om en kran på Kastellholmen avses har jag inte kunnat belägga den.

### Kajerna och fartygen

| Påstående | Märkning och källa |
|---|---|
| Kolskjulet byggdes 1852 som stenkolsmagasin för flottans ångfartyg, ritat av Fredrik Blom, faluröd panel med tegelpilastrar | belagt, sv.wikipedia "Kolskjulet, Kastellholmen" (enda källa sjogard.se); OSM 1852 |
| Kolskjulet är i dag tackelkammare, segelloft och klubbrum för briggen Tre Kronor af Stockholm, som har fast kajplats utanför | belagt, samma artikel och sv.wikipedia "Tre Kronor af Stockholm" |
| Tre Kronor: byggd på Skeppsholmen från 1997, sjösatt 27 augusti 2005, döpt av kronprinsessan Victoria, förebild örlogsbriggen Gladan, skrov 35 m (45 m med klyvarbom), 16 segel på 735 m², ek med däck av sibirisk lärk | belagt, sv.wikipedia "Tre Kronor af Stockholm" |
| Bolaget bakom briggen gick i konkurs 2023, en förening driver henne sedan sommaren 2024 | belagt, samma artikel; om hon ligger vid kajen just nu är inte kollat |
| Hantverkarbostället byggdes 1736 som sjukhus för flottan med två salar och 50 sängar, blev kasern för skeppsgossar och 1878 arbetarbostäder | belagt, sv.wikipedia "Hantverksbostället"; OSM 1736; SFV:s sökträff säger sjukhus och sedan bostad för varvsarbetare |
| Underofficersbostället byggdes som karantänshus vid Djurhamn i skärgården och flyttades till ön 1859 | belagt, SFV:s sökträff (en mening) |
| Flaggkonstapeln skötte Kastellet; bostället är från 1770-talet, ombyggt 1879 | belagt, SFV:s sökträff (en mening) |
| Ett trettiotal vrak ligger runt holmarna, några inbyggda i kajer och i bron | belagt, sv.wikipedia "Kastellholmen" (SFV:s inventering 2007 som dess källa) |
| Vraket vid västra stranden syns vid lågt vatten, senast i mars 2013 och vintern 2026 | belagt, vrak.se 2026-03-06 och sv.wikipedia; OSM väg 1476272712 |
| Vraket är ett av 15 skepp som sänktes med flit som grund för en bro byggd 1640, daterade till sent 1500-tal och tidigt 1600-tal | belagt, vrak.se 2026-03-06 (primär: marinarkeologen Jim Hansson) |
| Vraket är det danska skeppet Grå Ulv | **stämmer troligen inte.** Det sades 2013, men Grå Ulv sänktes först 1670 när bron redan fanns; "Vi vet alltså inte än vilket skepp det är" (vrak.se 2026-03-06) |
| Vraket är 32 m långt och 6,5 m brett, fören mot stranden, kanonkulor hittade i skrovet | belagt, sv.wikipedia "Örlogsfartyget vid Kastellholmen" |
| Ön hette förr Notholmen, Lilla Beckholmen och Skansholmen och har hetat Kastellholmen sedan 1720-talet | belagt, sv.wikipedia "Kastellholmen" |
| Öarna förvaltas av Statens fastighetsverk sedan 1993 och ingår i Nationalstadsparken | belagt, samma artikel |

Berättbart: ett gammalt krigsskepp som fylldes med sten och blev bro, och som ingen vet namnet på. Gåtan är sann och
olöst, och det förra svaret visade sig vara fel.

### Bron

| Påstående | Märkning och källa |
|---|---|
| Den nuvarande bron är från 1880, betong med järnräcke, ombyggd bland annat 1936, namnet från 1961 | belagt, sv.wikipedia "Kastellholmsbron"; OSM `start_date` 1880 |
| Den första bron var av trä, längre och låg sydväst om dagens | belagt, samma artikel: "förmodligen redan på 1640-talet"; vrak.se säger 1640 |
| Landhöjningen har flyttat stränderna närmare varandra | belagt, samma artikel |
| Mellan två broar låg en liten hamn som flottan använde för galärerna på 1720-talet | belagt, samma artikel |
| 1818 lades en ny bro över en sjunken pråm och ett annat vrak | belagt, samma artikel |
| Man får inte åka båt under bron; frihöjd 1,3 m, högst 11 ton | belagt, samma artikel och OSM (`maxheight`, `maxweight`) |

## 3. Vad som saknas för ett äventyr

Kostnaderna är uppskattade ur TODO.md:s lägen: ramverket för sidouppdrag och de tre första gjordes av en agent på en dag
(2026-11-22), fyra uppdrag med var sitt minispel av en agent samma dag, tre till av en tredje. Gårdens sju uppdrag med
djuren var ett agentpass. Hela området byggdes på en kväll (2026-11-21): kartan 20 s, alla 72 delar 484 s i Blender,
synligheten 10 min att baka om. Ett "pass" nedan är en agent från start till domare, ungefär en halv till en dag.

### Går utan ny Blender-bakning

| Del | Vad | Kostnad |
|---|---|---|
| Uppdrag på ön i sidouppdragens format | en fil per uppdrag i `sido/quests/` med `region: 'skeppsholmen'`. `sido/index.js` rad 78 filtrerar redan på `region`, men `area.js` `sideQuests` bygger bara ramverket i Gamla stan och skickar inget område | ett litet ingrepp i `area.js` plus regeln för när uppdrag får tas på ön (`SIDE.OPEN` gäller Gamla stans kvällsuppdrag); under ett pass |
| Personer på platserna | folkets modeller (`p01` till `p11`) och plagg ur `sido/props.js` som i Gamla stan | ingår i varje uppdrag |
| Flaggan | flaggstång och tretungad flagga som mesh i koden, som sidouppdragens saker (`sido/saker.js`, `sets.js`), hissas med en animation | under ett pass, ihop med ett minispel |
| Vraket | spant och bordläggning som mesh under vattenytan vid (941, 226), vattnet sänks inte: man ser det från kajen | under ett pass; hur `water.js` ser ut ovanpå en mesh är inte provat |
| Salutkanoner, historietavla, kikare, lådor | saker ur koden | ingår i uppdragen |
| Upplåsning vid bron | en bom eller grind som sak i koden med en bit `boundary` i minnet (inte i `city.json`), eller bara en person som står där | under ett pass |
| Vykort och röster | `sido/vykort.js` och `build_voices.py` som förut; venv:en ligger bara i worktree `agent-a4e4bf903fddf2ac5` (läst i TODO) | minuter per uppdrag |
| Dinosaurier | navbitarna finns; `spawn.dino_zones` kan ges i kod i stället för i `city.json`, och `region.js` har `weapons: false` för hela området | under ett pass, men kräver Kims beslut (se förslag B) |

### Kräver nytt bygge

| Del | Vad | Kostnad |
|---|---|---|
| Kastellets torn inifrån | rum och spiraltrappa finns inte, och spelet har inga våningar: interiörerna är rum i markplan bakom en dörr. Ett torn man klättrar i är nytt i motorn | stort, flera pass, risk; rekommenderas inte |
| Kastellets tak som utsikt | billigare: en dörr i sockeln som flyttar henne till en egen liten scen på taket, som minispelens scener | ett pass, ingen bakning om scenen är kod |
| Rum i markplan (Kolskjulets segelloft, paviljongens sal) | interiör i `build_region.py`, sedan kartan, de berörda delarna och synligheten | ett pass per rum plus ombakning (delarna minuter, synligheten 10 min) |
| Rätt fasader | Skridskopaviljongen och Kolskjulet med landmärkenas kit i `blender/region_skeppsholmen.py` som Kastellet | ett pass för båda, ombakning av 2 till 4 delar |
| Briggen Tre Kronor | som af Chapman: skrov ur en kontur, master och rår; OSM har ingen kontur för briggen | ett pass, måtten ur Wikipedia, formen efter foton |
| Träd och fasader i övrigt | områdets kända brister | utanför det här |

Varje ombyggnad av delarna kräver `pvs_bake.mjs` efteråt (CLAUDE.md), och en annan agent arbetar i koden just nu, så
allt som rör `city.json` och delarna bör vänta tills den är klar.

## 4. Tre förslag

Alla tre är skrivna så att man ändrar i en fil per uppdrag: replikerna är `T.say` och `T.ask`, stegen är listan
`steps`, och varje minispel har sina farter och gränser i en konstant överst, som `GARD` i `farm_missions.js`.

### A. Vraket utan namn (utan dinosaurier)

1. **Spelsätt:** en gåta man löser genom att gå, titta och lägga ihop ledtrådar. Varje person ger en bit, och i slutet väljer man själv svaret bland tre; det rätta är "ingen vet än".
2. **Uppdrag:** marinarkeologen på västra kajen vid vraket (mät skeppet, räkna spanten), gubben på bron (hitta var den gamla träbron gick), seglaren vid Kolskjulet (knopar och rätt segel till rätt rå på briggen), guiden vid historietavlan (lägg årtalen 1640, 1670, 1818, 1880 i ordning).
3. **Upplåsning:** efter gårdens gryning säger Mormor att det ligger ett skepp under vattnet vid Kastellholmen, och guldtriangeln flyttar till bron.
4. **Återanvänds:** `sido/` rakt av (`talkTo`, `playGame`, vykorten), `ordlistan.js` som mall för årtalen, `detaljer.js` för att leta på vraket, `kit.js`, `farm_talk.js` för Mormors replik, pappersspåret (`trail`) till bron.
5. **Nytt:** vraket som mesh, två minispel (mäta, segel), fyra uppdragsfiler. Ingen bakning. Tre till fyra pass.

### B. Larmet på Kastellet (med dinosaurier)

1. **Spelsätt:** vakta och varna, inte fly och skjuta. Från Kastellets terrass ser man dinosaurier simma över från Gamla stan; man laddar salutkanonerna, skjuter lösa skott så att de vänder, och hissar flaggan som signal att kusten är klar.
2. **Uppdrag:** flaggkonstapeln vid Kastellet (hissa flaggan i takt), kanonjären på terrassen (ladda och skjuta salut i rätt ordning), utkiken på östra klippan (peka ut var de kommer i land), paviljongens vaktmästare (ring i klockan så folket går in), sist natten då tre raptorer går i land vid norra pirarna.
3. **Upplåsning:** efter gryningen hörs två skott från ön; Mormor skickar henne dit med en korg.
4. **Återanvänds:** `missions.js` med en egen lista som `MISSIONS_GARD`, `director.js` med zoner vid pirarna, `beacons` (`flare` drar dem, `lamp` visar vägen), `doors.js`, skymningen ur `dusk.js`, `bugning.js` som mall för att hålla lagom länge.
5. **Kräver Kims beslut:** beslutet 2026-11-30 säger inga dinosaurier på Skeppsholmen, och Kastellholmen ligger i samma område. Antingen gäller beslutet bara gården, eller så faller B. Tre till fem pass, mest i minispelen.

### C. Flaggkuppen 1990 (utan dinosaurier, smyga och klättra)

1. **Spelsätt:** man är en av matroserna från HMS Stockholm. Smyg från kajen upp till Kastellet utan att vaktmästaren ser en, hissa flaggan innan skeppet passerat, och ta sig ner igen. Sedan samma sak i dag som högvakt, öppet och i givakt.
2. **Uppdrag:** fartygschefen vid södra kajen (ordern), trappan med 41 steg (smyg förbi vakten), taket (hissa flaggan medan skeppet glider förbi och skjuter två skott), bron på morgonen den 6 juni (gå i takt med vakten).
3. **Upplåsning:** en gammal sjöman sitter på en bänk vid bron och berättar; samtalet flyttar klockan till den 2 april 1990.
4. **Återanvänds:** `hide.js` och folkets synfält för smygandet, `sido/` för samtalen, `ferry.js` som mall för ett skepp som rör sig längs en bana, `bugning.js` för givakt, `stolar.js` för att gå en rutt, vykortet med signalen "MÅ DEN I FORTSÄTTNINGEN FÅ BLÅSA DYGNET RUNT".
5. **Nytt:** flaggan, takscenen, skeppet, smygregeln för vakter som inte är dinosaurier (inte provat om `hide.js` går att vända så). Fyra till fem pass. Namngivna verkliga personer (Lindmark) bör bytas mot roller, som kungen i sidouppdrag 2.

### Ordning

A är billigast och rör inga delar. C har den bästa berättelsen men mest nytt. B står och faller med beslutet om
dinosaurier. Flaggan och vraket behövs i två av tre, så de kan byggas först oavsett val.

## Inte belagt

- Höjden per plats på ön (bara krönets 17 m ur `docs/skeppsholmen.md`).
- Vilka av de två gula husen som är Underofficersbostället och Flaggkonstapelsbostället.
- SFV:s egna texter utöver en mening per sökträff; Stockholmskällan gav inget.
- Var skridskobanan låg, och om paviljongen är restaurang i dag.
- Om Tre Kronor ligger vid Kolskjulet nu.
- Årtalet för flaggan (1660-talet eller 1665), kanonernas kaliber (12 eller 24 pund) och den första brons år (1640 eller 1640-talet): källorna säger olika.
- Någon kran på Kastellholmen.
- Om folket på Skeppsholmen har det sidouppdragen kräver (`A.crowd.assets`), och om `hide.js` kan användas mot människor.
- Ingen har gått på ön i spelet; inget här är prövat i webbläsare.
