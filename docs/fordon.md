# Motorcykeln och bilen (2026-12-09)

Kim 2026-12-06: "lägg in att man ska kunna hämta en motorcykel vid mynttorget och en bil vid slusstorget. dom ska gå snabbt."

Märkning: **mätt** (min körning, headless Chrome på M3 Max), **sett** (bilder jag tittat på), **val** (mitt beslut, går att ändra), **inte prövat**.

## Vad som finns

- **Motorcykeln** står på Mynttorget, vid kajen mot Stallkanalen mellan de två kurerna, nosen längs kajen (`MOTO.HOME`, -101, -219). Röd, med stöd.
- **Bilen** står på Slussplan (`CAR.HOME`, 146, 340). En gul öppen tvåsitsig bil, så att hon syns i den. Hon sitter till vänster.
- **Ta den.** Som cykeln: E inom räckhåll (2,2 m från motorcykeln, 2,7 m från bilens mitt), ett tryck på fordonet, eller pekknappen som då heter Kör och har fordonets bild. Gratis, inget uppdrag, från start.
- **Köra.** W gasar, Shift eller spaken långt ut ger högsta fart, A och D eller spaken svänger, S bromsar och backar. Motorcykeln lutar inåt i svängen, bilen kränger lite utåt och ratten och framhjulen vrids.
- **Lämna.** E igen, eller knappen (Kliv av, Kliv ur). I fart bromsar den först. Fordonet står kvar där hon lämnade det.
- **Tutan.** Skjutknappen tutar (pekknappen heter Tuta). Blastern är borta ur handen medan hon kör.
- **Motorn.** Ett startljud när hon tar fordonet, och en motorslinga vars tonhöjd och styrka följer farten.
- **Ett fordon i taget.** Medan hon kör ett går de andra två inte att ta.
- **Hem igen.** Lämnar hon fordonet långt bort och sedan kommer inom 70 m från dess plats (och fordonet står mer än 70 m från henne), står det på sin plats igen. Hon kan aldrig bli av med det. Profilen sparar inte var det står; efter en omladdning står det hemma.

Inga nya paneler, rutor eller skyltar: E-rutan, pekknappen och knappen Skjut är cykelns.

## Farten

| | Lugnt (W) | Högsta (Shift) | Mätt på Stora Nygatan från stillastående |
|---|---|---|---|
| Hon springer | 5,0 | 7,5 m/s | |
| Cykeln | 7,5 | 10 m/s (11 nerför) | 10,26 m/s, 37 m på 5 s |
| Motorcykeln | 11 | 16 m/s (58 km/h) | 16,1 m/s, 63 m på 5 s |
| Bilen | 10 | 14 m/s (50 km/h) | 14,07 m/s, 54 m på 5 s |

Motorcykeln är snabbast och smal, bilen är nästan lika snabb men går bara på breda gator (**val**). Rattarna står överst i `web/src/vehicles.js`, i `MOTO` och `CAR`, med en rad svenska per värde.

## Valen

| Fråga | Val | Varför |
|---|---|---|
| Var står bilen? "Slusstorget" finns inte | Slussplan, på körbanans norra kant framför kvarteret mellan Skeppsbron och Järntorgsgatan, nosen österut längs gatan | Slussplan är den plats vid Slussen som heter så och som ligger på ön. Där är marken öppen och gångbar åt alla håll (minst 12 m), Skeppsbron och Munkbroleden börjar där, och bilen syns från både kajen och Järntorgsgatan. Södermalmstorg ligger på andra sidan Slussbron, utanför det hon kan gå på |
| Var står motorcykeln? | Mynttorget, på kajsidan mellan kurerna | Mitt på torget hade den stått i vägen för den som går mellan Myntgatan och Slottskajen; vid kajen syns den från hela torget och har fri väg åt tre håll |
| Folk på gatan | Som cykeln, med längre sikt i fart: den som står i vägen får en tutning och kliver åt sidan, fordonet bromsar själv. Bilen stannar helt om någon står närmare än 2,7 m från dess mitt rakt framför. Går personen inte undan inom en halv sekund (`PEOPLE_WAIT`) glider bilen i sidled bort från personen (1,8 m/s) tills vägen är fri, aldrig mot personen. För bilen kliver folk undan en halv meter längre ut än det som räknas som i vägen och håller sig där längs hela bilens sida (`PEOPLE_CLEAR`), åt det håll där det finns plats att stå; den som går bredvid motorhuven räknas inte som framför | Ingen körs på, i någon fart. Kropparna trycker dessutom undan fordonet, aldrig tvärtom |
| Dinosaurier | Cykelns regel: de jagar som vanligt. Ett bett: hon sitter kvar och tappar halva farten. En dinosaurie som står i vägen: fordonet saktar in (motorcykeln 5 m/s, bilen 4 m/s) och glider runt den; bilen, som är bred, flyttar sig i sidled förbi medan hon gasar. Djuret flyttas inte och skadas inte. Bilen hon sitter i är hennes kropp för djuret: det går inte in i bilen (som det inte går in i henne till fots) och knuffar den därför inte, och ett djur bredvid bilen håller den inte tillbaka (2026-12-12). Motorcykeln likaså längs hjulen: ett djur hålls utanför sex cirklar på 0,25 m från framhjulets spets till bakhjulets (`MOTO_GEO.WHEELS`, 2026-12-14); cykeln har bara hennes egen cirkel | Inga vapen, ingen dör, och ett fordon är inget vapen. Alla djur springer långsammare än hon joggar, så fordonen gör det lättare att komma undan, inte svårare |
| Smala gränder, motorcykeln | Går överallt där cykeln går, också i Kåkbrinkens smala del (2,4 m mellan väggarna) | Den är lika smal som cykeln |
| Smala gränder, bilen | Bilen kör inte in där den gångbara bredden är under 3,3 m (`MIN_WALK`): den bromsar i tid och stannar framför mynningen. Hon kliver ur och går vidare, eller backar | En 1,6 m bred bil i en gränd på 2,4 m hade fastnat mot väggarna och stängt gränden för henne själv |
| Kan bilen fastna för gott? | Nej: hon kan alltid kliva ur. Dörrsidan prövas först, sedan andra sidan, sedan framför nosen och bakom aktern, så hon hamnar aldrig i en vägg eller i bilen. Står bilen ändå i något trångt (ställd där av ett test) är alla vägar ut öppna, och den backar med 3,5 m/s. Stilla vrider den sig på stället | Regeln är att hon aldrig ska sitta fast, inte att bilen ska bete sig som en riktig |
| Bilens hörn | Tolv punkter runt karossen prövas mot väggarna (hörnen, nosens och akterns mitt, sidorna), ingen lucka över 0,2 m; ett steg som skulle lämna ett hörn bortom en vägg tas inte | Bilen är längre än väggarna är tjocka på sina ställen. Med bara hörn och sidmitt gick en lyktstolpes fot på Slussplan (0,75 m) in mellan nosens hörn och höll bilen för gott (**mätt**, med fingrar) |
| Något litet i vägen för bilen | Står bilen stilla med gasen i mot något litet (en stolpfot på ett torg) och gatan är öppen 1,3 m åt sidan, glider den i sidled förbi med 1,8 m/s (`SIDESTEP`, `_slipPast`). Mot en fasad, en återvändsgränd eller en gränds mynning finns ingen öppen gata bredvid, och där står den | Ett barn som håller spaken mot en punkt bakom stolpen ska inte behöva backa och ta om. Förbi stolpen på Slussplan tar det cirka 2,5 s (**mätt**) |
| Backa med fingrar | Spaken rakt bakåt (mer än 125 grader från nosen) backar bilen rakt (`STICK_REVERSE`); cykeln och motorcykeln vänder i stället | En bil som vänder på stället i en gränd slår i väggarna; rakt bakåt är vägen ut |
| Parkerat fordon | Anmäler sitt fotavtryck i `obstacles.js` (motorcykeln en mjuk cirkel som cykelns, bilen en låda), och tar bort det medan hon kör | Hon, folket och navet går runt en parkerad bil |
| Dörrar och hus | Som cykeln: rakt mot en öppen dörr bromsar fordonet och hon kliver av utanför | |
| Färjan och Skeppsholmen | Som cykeln: inom 5 m från landgången kliver hon av, fordonet stannar på kajen | Fordonen hör till Gamla stan |
| Följe, samtal, minispel, berättelsen | Som cykeln: fordonet går inte att ta med ett följe, och hon är av i samma bildruta som en scen tar över | |
| Kameran | Längre bak och högre än till fots (motorcykeln 1,4 m bak och 0,35 m upp, bilen 3,4 m och 1,0 m, mitt bakom bilen) | Med kameran till fots fyllde bilen bildens nederkant och gatan framför syntes inte (**sett**) |
| Modeller | Egna, byggda i Blender | Se nedan |
| Ljud | Egen syntes | Se nedan |

## Hur de är byggda

- **Koden.** `web/src/bike.js` är klassen för alla tre. Det som förut var fasta tal i klassen läses ur `this.C` (rattarna) och `this.G` (måtten), så cykeln beter sig som förut med `BIKE` och `GEO`. `web/src/vehicles.js` har `MOTO`, `CAR`, klasserna `Motorcycle` och `Car` (modellens delar, motorljudet, bilens regel för gränder) och `Garage`, som är alla tre för bildrutan: `update.js`, `touch.js` och `area.js` frågar `W.rides` i stället för `W.bike`. `W.bike` finns kvar för cykelns egna krokar.
- **Modellerna** (`blender/fordon.py`, bygger på delarna i `blender/cykel.py`): `motorcykel.glb` (190 kB, 7 420 trianglar: ram, tank, motor med kylflänsar, två avgasrör, stöd, framgaffel som vrids, hjul som rullar) och `bil.glb` (264 kB, 11 140 trianglar: öppen kaross, två säten, ratt som vrids, fyra hjul där de främre svänger, stötfångare, lyktor). Lacken är vit i filen och färgas i spelet (`COLOURS`). Punkterna för säte, händer och fötter ligger i filen som cykelns, och samma tvåledade IK sätter henne på plats. Ingen färdig modell användes: de fria som finns är en enda mesh utan lösa hjul och utan punkter för förare, och bilen behövde vara öppen för att hon ska synas.
- **Ljuden** (`tools/audio/sfx/fordon_sfx.py`, egen syntes, ingen tredjepartslicens): `moto_engine` och `car_engine` (slingor på tomgång som spelet tonar upp med farten, `setRate` i ljudmotorn), `moto_horn`, `car_horn`, `moto_start`, `car_start`. Listade i `manifest_fordon.json` och på `krediter.html`. Engångsljuden har AAC-kopior.
- **Rummet på delade filer.** `update.js` tre rader, `area.js` en, `boot.js` ett stycke, `hooks.js` tre krokar (`rides`, `rideAct`, `fordon`), `touch.js` knappens ord och bild, `camera/re4.js` tre rader, `audio/engine.js` `setRate`.

## Domarna

`web/scripts/fordon_spel.mjs` spelar ett fordon som en spelare gör, med riktiga tangenter eller med fingrar (`PEK=1`, iPad-storlek), och inget flyttas för hand under en körning: till fots över torget, på, en slinga, av, därifrån och tillbaka, på igen, den smala gränden, och sedan reglerna (tutan, bett, följe, dörr, någon i vägen, en dinosaurie i vägen, landgången, ett fordon i taget, hem igen, och för bilen en stolpfot på Slussplan i full fart) och de tre fordonens fart på samma raka.

- Motorcykeln: Mynttorget, Västerlånggatan, Kåkbrinken, Stora Nygatan, Myntgatan och hem, 730 m; sedan in i Kåkbrinkens smala del, av där, vidare till fots, på igen och ut.
- Bilen: runt ön på de breda gatorna (Skeppsbron, Slottskajen, Mynttorget, Myntgatan, Stora Nygatan, Kornhamnstorg, hem), 1,8 km; sedan mot Gåsgränds mynning, där den stannar själv; hon kliver ur och går in i gränden, kommer tillbaka och backar; ställd mitt i gränden av testet kliver hon ur förbi nosen och går därifrån, och bilen går att backa ut.

### Siffror (2026-12-09, grenen `fordon-main` från main `9fad95d`, testserver på 127.0.0.1)

Maskinen delades hela dagen med andra agenters körningar (load 2,5 till 10). Koden ändrades flera gånger under dagen; för varje rad står vilken kod körningen gällde. **Sista ändringarna (laddning framåt och snabbare framtagning i `city.js`, `PEOPLE_WAIT` 0,5 s) har inte fått en hel omgång domare.**

| Domare | Före (orörd main `9fad95d`) | Efter |
|---|---|---|
| Skyddsnätet | "6 av 6 kontroller gick igenom på 162 s" | "6 av 6 kontroller gick igenom på 148 s" (21:09, slutlig kod) |
| `cykel_spel.mjs`, tangenter | "31 av 31 kontroller, 91 s" | "31 av 31 kontroller, 94 s" (19:50, före ändringarna i `city.js` och `PEOPLE_WAIT`). Körningen 20:54 kraschade: jag sparade en källfil medan den gick och testservern laddade om sidan. Inte kört på slutlig kod |
| `cykel_spel.mjs`, fingrar | 31 av 31 två gånger (20:27 och 20:29) | 23, 30, 31, 29 och 30 av 31 på fem körningar. Alla fel börjar med att hon till fots fastnar vid krukan utanför The Hairy Pig. Den körning som gav 31 hade exakt samma bana som main (541 m, 1 365 lägen, cykeln lämnad på (-117,67, 135,18)); de andra hade annan bana och gick samtidigt med andra tunga körningar. **Inte utrett om grenen gör felet vanligare** |
| `fordon_spel.mjs` motorcykeln, tangenter | fanns inte | "35 av 35 kontroller, 175 s" (20:51) |
| `fordon_spel.mjs` motorcykeln, fingrar | fanns inte | "35 av 35 kontroller, 210 s" (20:47) |
| `fordon_spel.mjs` bilen, fingrar | fanns inte | "38 av 38 kontroller, 282 s" (20:38, före `setLead` i `city.js` och `PEOPLE_WAIT`) |
| `fordon_spel.mjs` bilen, tangenter | fanns inte | "38 av 38 kontroller, 244 s" (cirka 20:00, före laddningen framåt). Senaste körningen (20:42, sidan laddad mitt i mina ändringar): "35 av 38 kontroller, 242 s": två gånger stilla 1 s bakom fotgängare på Stora Nygatan, landgången och hem igen föll. Efter det sänktes väntan till 0,5 s. **Inte kört på slutlig kod** |
| `kollision.mjs` (ensam på maskinen), två körningar per sida | 15:45: "hjälten genom saker 11, fast 1, darrar 0, instängd 1, fotavtryck som inte följde 0, folk genom saker 0, dinosaurier genom saker 0 (genom hus och rum, inbrotten: 0), gårdens djur genom saker 0, tom mark i fotavtryck 1.4 m², mål som inte nås 2, sidfel 0". 21:12: "hjälten genom saker 10, fast 1, darrar 1, instängd 1, fotavtryck som inte följde 0, folk genom saker 0, dinosaurier genom saker 0 (genom hus och rum, inbrotten: 2), gårdens djur genom saker 0, tom mark i fotavtryck 1.1 m², mål som inte nås 2, sidfel 0" | 20:03 (före ändringarna i `city.js`): "hjälten genom saker 8, fast 0, darrar 2, instängd 1, fotavtryck som inte följde 0, folk genom saker 0, dinosaurier genom saker 0 (genom hus och rum, inbrotten: 0), gårdens djur genom saker 0, tom mark i fotavtryck 0.7 m², mål som inte nås 2, sidfel 0". 21:29 (slutlig kod): "hjälten genom saker 12, fast 0, darrar 1, instängd 1, fotavtryck som inte följde 0, folk genom saker 0, dinosaurier genom saker 0 (genom hus och rum, inbrotten: 0), gårdens djur genom saker 0, tom mark i fotavtryck 1.3 m², mål som inte nås 2, sidfel 0". Domaren ger olika tal på samma kod (10 och 11 genom saker före, 8 och 12 efter); skillnaden före mot efter ligger inom den spridningen |
| `kollision.mjs` med `GANG=motorcykel,bil O=gamla INNE=0` | fanns inte | "hjälten genom saker 19, fast 7, darrar 29, instängd 0, ... tom mark i fotavtryck 1.1 m², mål som inte nås 0, sidfel 0" (20:18, före de sista ändringarna). Motorcykeln: 0 genom, 0 fast. Bilen: 18 genom hus, 7 fast efter trycket, 28 darrar. Domaren räknar hjältens cirkel och ställer bilen intill saken; **inte utrett** vad av detta som är bilen och vad som är domarens uppställning |

Bilderna är sedda: motorcykeln (på, rakt, sväng, av, gränden, spelets kamera) med tangenter och fingrar, bilen med fingrar (på från sidan, sväng bakifrån, stoppet vid Gåsgränds mynning, spelets kamera runt slingan). Hon syns i och på fordonen, hela fordonet är i bild, av- och påstigning utan hopp. Bladen ligger i `blender/cache/fordon/<moto|bil>_<tangent|pek>/blad_*.jpg` (gitignorerat).

### Bildtid och strömning (`fart.mjs`, `RAKA=1 THROTTLE=4 SLINGA_SEK=24 VY=cykelslinga`, ensam i platserna, load 2,1 till 5,5)

| Körning | CPU p50 / p95 (ms) | GPU p50 / p95 (ms) | Närmaste ovisade del | Bildrutor med ovisad del inom 60 m |
|---|---|---|---|---|
| Cykeln, före (två körningar) | 34,8 / 47,2 och 29,0 / 43,2 | 8,97 / 19,89 och 8,27 / 16,96 | 54,9 och 57,6 m | 25 av 503 och 11 av 548 |
| Cykeln, efter (två körningar) | 33,8 / 46,6 och 29,6 / 40,7 | 9,23 / 19,76 och 7,45 / 16,05 | 57,7 och 61,9 m | 15 av 505 och 0 av 553 |
| Cykeln, före, 9 Mbit/s | 31,8 / 42,2 | 7,70 / 17,21 | 54,3 m | 25 av 551 |
| Cykeln, efter, 42 s (hela rakan, 314 m) | 49,3 / 66,7 | 9,60 / 27,21 | 28,5 m | 255 av 668 |
| Motorcykeln, **utan** laddning framåt | 26,6 / 41,1 | 5,38 / 14,75 | 0 m | 403 av 590 |
| Bilen, **utan** laddning framåt | 29,6 / 43,2 | 6,39 / 16,28 | 2,1 m | 318 av 553 |
| Motorcykeln, 9 Mbit/s, utan | 44,7 / 61,4 | 9,64 / 23,31 | 0 m | 221 av 405 |
| Bilen, 9 Mbit/s, utan | 55,1 / 66,7 | 8,43 / 16,65 | 14,1 m | 159 av 344 |

Cykelns bildtid och strömning är oförändrade (**mätt**, två körningar per sida, växelvis). På motorcykeln i 16 m/s med processorn strypt till en fjärdedel körde hon efter 200 m av Stora Nygatan ur de visade delarna och vidare mellan kulissens enfärgade block (**sett**, `blender/cache/fordon/raka_moto/blad.jpg`). Delarna var laddade men inte framtagna (läge `ready`). Cykeln når samma läge om den får köra hela rakan (28,5 m), så gränsen fanns redan; fordonen når den fortare.

Åtgärden (**val**): medan hon kör motorcykeln eller bilen laddas stadens delar också runt platsen hon är på om fem sekunder (`STREAM_LEAD`, `Garage.lead`, `city.js` `setLead`), och laddade delar tas fram tre gånger så fort (`LEAD_REVEAL`). Till fots och på cykeln är allt som förut. Efter den: närmaste ovisade del minst 61 m i tolv stickprov med två sekunders mellanrum längs hela rakan i 16 m/s, strypt till en fjärdedel (**mätt**, en körning, `blender/cache/fordon/raka_moto2/`), och staden står runt henne (**sett**). **Inte kört:** `fart.mjs` med åtgärden (bildtiden när tre gånger så mycket tas fram per bildruta, och strömningen per bildruta), 9 Mbit/s med åtgärden. Håller den inte på en riktig iPad är ratten `TOP` i `MOTO` och `CAR`.


### Rättat 2026-12-11 (grenen `fordonsfel` från main `0205d38`)

Domarna gick mot fryst kod genom `web/scripts/domare.sh`; baslinjen på `main` är trädet `dbc952d351c1`.

| Vad | Grundorsak | Ändring | Domaren före | Domaren efter |
|---|---|---|---|---|
| Cykeln med fingrar, dörren till The Hairy Pig | Domarens väg, inte spelet: vägen med en rutas marginal tar slut på var sida om en dörr i en sned vägg, från en ruta som en kruka eller ett dörrblad tagit fanns ingen väg, och närmare än 2,5 m gick hon rakt på, också genom väggen | `cykel_spel.mjs` `way()` utan marginal när vägen saknas, från en tagen ruta i fri linje, rakt på bara i fri linje | 31, 31, 24 av 31 | 31, 30, 31 efter första rättningen (hon stod still inne bredvid dörren), sedan 31 av 31 fem gånger av fem |
| Bilen backar ur gränden | Bara folk framför bilen fick veta att den kom. Någon som gick uppför gränden bakom sköt den tillbaka i gångfart | `bike.js` `_people`: när bilen backar kliver de bakom undan | 9,6 m fyra gånger av fyra (felet syntes inte i domaren; eget prov: 3 av 14 backningar under 4 m) | 9,6 m nio gånger av nio; eget prov 14 av 14 |
| Stolpfoten på Slussplan | Väggen söktes längs fem linjer med 0,3 m emellan ut till 0,6 m. Stolpen är 0,24 m och bilen 0,78 m åt var sida. Med stolpen mellan två av nosens cirklar räckte inte 2 cm bakåt för att glida i sidled | `vehicles.js` `RAYS` nio linjer med 0,2 m emellan ut till 0,78 m; `_slipPast` backar upp till 16 cm och prövar andra sidan | Ny kontroll, på gammal kod: 14,2 m/s ner till 13,8 vid stolpen, dunsar 3 | 14,2 m/s ner till 4,3 vid stolpen, dunsar 0, förbi efter 7,4 s (sex körningar, samma tal) |
| Bilen i kollisionsdomaren | Domarens uppställning: bilens mitt 1,6 m från saken med nosen 1,76 m fram, och vriden på stället bort från saken. Och en riktig sak: en triceratops sköt bilen en meter i en bildruta, förbi ett räcke på 0,3 m | `kollision.mjs`: bilen från 2,4 m, bara där den står fritt, backar därifrån, och det som händer med ett djur eller någon intill räknas för sig. `bike.js`: högst 0,2 m per bildruta från kroppar (`SHOVE_MAX`) | hjälten genom saker 5, fast 3, darrar 38 | hjälten genom saker 0, fast 3, darrar 0 (43 gånger fast eller darrande med en dinosaurie intill, inte räknade) |
| Blastern när hon kliver av | `unscript()` satte den i handen i samma bildruta, med händerna kvar på styret | `bike.js`: den kommer när hållningen släppt (k under 0,35) | syns från första bildrutan | borta fyra bildrutor, syns när hon står |

Slingorna mätta av domaren: motorcykeln 726 m, bilen 1 810 till 1 817 m (tio körningar). `fordon_spel.mjs` kommentar sa 770 m och 2,4 km och är rättad.

**Kvar, inte rättat:**

- **E-rutan vid bilen** satt över vindrutan i alla elva bilder som togs (från sex håll på Slussplan och i domarens bilder), inte lågt vid bakhjulet. Inte återskapat, inget ändrat.
- **Dörren till The Hairy Pig är trång i spelet:** öppningen är ungefär 0,6 m i hennes rutor, och bredvid krukan glider hon inte längs väggen när hon trycker mot den inom ungefär 45 grader från väggens normal (steget tas tillbaka när nästa ruta inte går att stå på, och glidningen prövas bara längs x och z medan väggen går i 51 grader). Det är domarens väg som rättats, inte detta.
- **Tre gånger fast i kollisionsdomaren utan djur intill** (Västerlånggatan -74,8, 13,2 med 0,55 m; Slussplan 74, 395,3 med 0,32 m; Trotzig 74,4, 182,1 med 0 m). Ett liknande fall vid Mälartorget hade en stolpfot bakom ett bakre hörn. De tre är inte undersökta. Utrett 2026-12-12, se Rättat 2026-12-12.
- **`_wasBeyond` i `bike.js`** kan aldrig bli sann: en bil som ställs med ett hörn bortom en vägg rör sig inte alls, fast kommentaren säger att varje väg ut då är öppen. Spelet ställer aldrig bilen så, och domaren gör det inte längre. Inte ändrat.

### Rättat 2026-12-11, bilen och folk som går emot den (grenen `bilfolk` från main `4d7c482`)

Felet: på slingan stod bilen ibland stilla framför två eller tre som kom gående mot den (Slottskajen vid 69, -306 och 56, -298, Skeppsbron vid 226, 304), och tutade 14 till 40 gånger. Domarens bot backar en sekund varje gång bilen stått stilla en sekund, folket går vidare åt samma håll, och det börjar om. I de sparade körningarna före ändringen föll "fastnade aldrig" 7 gånger av 17 (träden `dbc952d351c1` till `236607051134`, samma kod för folket).

Grundorsak, tre saker i `bike.js` `_people` (**mätt**, bildruta för bildruta i `web/scripts/bil_folk_prov.mjs` med `SPAR=`):

| Vad | Belägg | Ändring |
|---|---|---|
| Den som klivit undan gick tillbaka in. Folk fick veta att bilen kom bara medan de var inom bilens väg (1,1 m plus kroppen, cirka 1,4 m från mittlinjen). Utanför den gick de vidare längs sin egen väg, som låg i bilens linje, och kom in igen | Skeppsbron, tre personer: alla tre låg på 1,31 till 1,42 m i sidled i fem sekunder medan de gick förbi i 0,4 till 0,8 m/s, bilen stod med gasen i | `PEOPLE_CLEAR` 0,5 m (`vehicles.js`): bilen säger till en halv meter längre ut än det som räknas som i vägen |
| Den som gick bredvid motorhuven räknades som framför. "Framför" räknades från bilens mitt, och nosen är 1,76 m längre fram | Samma körning: bilen stod tills den siste var förbi dess mitt (0,2 m), fast alla var bredvid karossen | Bredvid motorhuven är bara den i vägen som bilens sida skulle röra (0,8 m plus kroppen plus 0,1). Folk får veta om bilen längs hela dess sida, så de går inte in i den bakom mitten |
| Sidan valdes om varje bildruta, ur 0,7 m bredvid personen. Någon mellan bilens linje och en husvägg skickades mot väggen tills väggen var 0,7 m bort, sedan tvärs framför nosen tills den inte var det, och gick på stället i bilens väg | Slottskajen, väggen två meter till vänster om bilens linje: personen låg på 0,9 till 1,1 m i sidled i 0,3 m/s tills boten backade | Sidan väljs en gång efter var det finns plats att stå ur vägen (annars andra sidan, tvärs framför den stannade bilen) och behålls medan bilen kommer. Den som redan står ur vägen med en vägg intill står kvar |

Cykeln och motorcykeln har kvar den gamla regeln (de stannar inte för folk), och bilens backning likaså.

Eget prov (`web/scripts/bil_folk_prov.mjs`, 72 försök: tre platser, tre slags sällskap, åtta lägen var, samma lägen före och efter; boten backar som domarens): före 65 av 72 utan att stå stilla över 1 s (10 gånger stilla, tutade som mest 5), efter 71 av 72 (1 gång stilla, tutade som mest 3). Försöken är inte helt lika från körning till körning (samma försök gick igenom när det kördes ensamt).

Domarna mot fryst kod (`cec42c1`, träd `f253c8b00ce0`): bilen med tangenter 38, 39, 39, 39, 39, 38, 39 av 39 och med fingrar 39, 39, 39 av 39. "Fastnade aldrig" höll tio gånger av tio, längsta stund stilla 0,20 till 0,65 s, tutade 0 till 4 gånger. De två som gav 38 föll på "en dinosaurie i vägen" (bilen kom inte förbi djuret inom 13 s). Den kontrollen ställer ut en levande raptor, och i ett eget prov med regeln av och på i samma sida föll den 7 av 30 med den gamla regeln och 3 av 30 med den nya (tre omgångar om 20 försök, vartannat med var regel), utan folk inom 8 m: det är kontrollen som vacklar, inte den här ändringen. Inte utrett vidare. Motorcykeln 35 av 35, cykeln 31 av 31, skyddsnätet 6 av 6.

**Sett** (bildrutor uppifrån var 0,2 s, ett försök vid Slottskajens vägg och ett på Skeppsbron): vid väggen går två längs väggen och den tredje tvärs över till andra sidan, bilen står 0,7 s och kör sedan mellan dem; på Skeppsbron går alla tre åt höger om nosen och förbi. Ingen hoppar, ingen går in i väggen eller genom bilen.

**Inte prövat:** spelets egen kamera, en riktig iPad, en spelare som styr själv; folk i en gränd som är smalare än bilen plus en person (bilen kör inte in där); fler än tre personer på en gång. Folk kliver undan i upp till 3 m/s (gångfart plus 2 m/s i sidled), förut 2,3: inte sett i spelets kamera om det ser bråttom ut.

### Rättat 2026-12-12, bilen och en levande dinosaurie, och tre "fast" i kollisionsdomaren (grenen `bilrest` från main `093d70d`)

**En dinosaurie i vägen.** Kontrollen i `fordon_spel.mjs` ställer en raptor 30 m framför bilen på Stora Nygatan och håller gasen i botten utan att styra i 13,3 s. Den kräver att hon sitter kvar, att djuret är 3 m bakom bilens mitt när tiden är ute, och att djurets kant aldrig var närmare bilens mitt än 0,45 m. Raptorn är levande: raden `live.frozen = true` i kontrollen gör ingenting, ingen kod läser `frozen` på ett djur. Kravet är rimligt, felet var spelets.

Grundorsak, två saker (**mätt**, bildruta för bildruta i `web/scripts/bil_dino_prov.mjs` med `SPAR=0`, och ett eget spår av överlappet mellan djuret och bilens cirklar):

| Vad | Belägg | Ändring |
|---|---|---|
| Djuret sprang in i bilen och bilen flyttade sig ur det. Ett djur backar ur hennes egen cirkel (0,35 m runt bilens mitt), inte ur bilen, så raptorn stod inne i karossen, och bilens tre cirklar (`PUSH`) sköt bilen ur djuret med upp till 0,2 m per bildruta | Bilen gick 3,2 m i sidled på 0,8 s, in mot husväggen till höger, och stod sedan på exakt samma plats (-70,54, 106,04) i 6,8 s med gasen i medan raptorn stod vid motorhuven och bet två gånger. Den kom loss när djuret tröttnat (läge `wander`) | `dinos.js` `_move`: djuret backar ur bilens cirklar som ur henne (`ctx.ride`, `bike.js` `shell()`, bara medan hon kör bilen). Efter varje bildruta är överlappet 0 |
| Ett djur bredvid bilen höll den tillbaka. Varje cirkel som rörde djuret sköts också bakåt, och det bilen inte kom fram räknades som förlorad fart. En raptor som sprang längs bilens sida och rörde mitt- och bakcirkeln tog varje bildruta det bilen vunnit. Dessutom höll regeln för ett djur framför (`DINO_SLOW`, 4 m/s) bilen långsammare än raptorn springer (5 m/s) så länge djuret var framför bilens mitt, också bredvid motorhuven | Med bara den första ändringen: bilen kröp i 0,5 till 1,1 m/s med gasen i, raptorn på 0,86 m bakom mitten och 1,51 m i sidled, i över sex sekunder | `bike.js` `ride`: bara den cirkel som går först (nosens framåt, akterns bakåt) skjuts mot färdriktningen av ett djur, de andra är bilens sidor och skjuts bara i sidled. `_people`: ett djur bredvid motorhuven (mer än 1,05 m från mittlinjen för en raptor) räknas inte som framför |

Eget prov (`bil_dino_prov.mjs`, 30 försök: domarens plats, raptorn 22 till 38 m fram och upp till 1,5 m åt sidan, första försöket är domarens eget; folket inom 45 m borttaget; samma lägen före och efter):

| | Förbi inom 13,3 s och aldrig för nära | Aldrig förbi | För nära | Tid förbi, median (värst) | Bitna |
|---|---|---|---|---|---|
| Före (`093d70d`) | 24 av 30 | 4 | 2 (0,31 och 0,21 m) | 12,3 s (13,2 s) | 30 |
| Efter | 30 av 30 | 0 | 0 (närmast 1,23 m) | 5,2 s (7,2 s) | 30 |

Före var också de godkända försöken fel: bilen kom förbi först när djuret gett upp, efter 11 till 13 s. Efter står bilen 0,1 till 1,9 s nos mot nos, glider 1,1 till 2,7 m i sidled och kör ifrån. Raptorn hinner bita en gång i alla 30 försök (hälsan minus 6, hon sitter kvar); det är samma bett som till fots och är inte ändrat.

**Sett** (bildrutor uppifrån var 0,2 s, försök 0): före skjuts bilen snett åt höger tills kameran bredvid den står inne i huset; efter stannar bilen mitt i gatan, raptorn står utanför nosen, går runt högra framhörnet och står vid sidan när bilen kör. Djuret är aldrig inne i karossen.

**Tre "fast" utan djur eller folk intill.** Domaren kör bilen mot saken i 1,2 s och backar sedan rakt i 1,5 s; under 0,6 m är fast. Kollisionsdomaren skriver nu varifrån ett fast försök kom, och `FORSOK=1` ger en rad per försök. `web/scripts/bil_fast_prov.mjs` ställer bilen som domaren gör (`FRAN=x,z,riktning`), skriver var den är var 0,1 s och tar bilder uppifrån; `UT=1` prövar sedan vriden ratt.

| Fall | Återskapat | Vad bilen står mot (**sett** uppifrån) | Avgörande |
|---|---|---|---|
| Västerlånggatan -74,8, 13,2 (0,55 m), från -76,09, 13,19 riktning 90 | Varje gång (tre sparade körningar före, tre av domaren och en egen nu) | Ingenting. Bilen står tvärs över gatan, 1,0 m fritt framför nosen och 1,5 m bakom aktern. Den backar 0,58 m och stannar själv: regeln för gränder (`_gate`, läge "trångt") läser gatan snett bakom som smalare än 3,3 m | Domarens uppställning. Med ratten vriden backar den ut: 2,70 m på 2 s (back och vänster) |
| Trotzig 74,4, 182,1 (0 m), från 75,21, 182,08 riktning -90 | Varje gång (två av domaren och en egen nu, en sparad före), bara när motorcykeln prövats först på platsen (domaren letar saker runt där hon står då) | Ingenting. Bilen står snett tvärs över gränden mellan ett hus och gårdsmuren vid (74, 182), en gata vid gränsen för vad bilen kör in i. Samma regel håller den åt båda håll: gas och back rakt ger 0 m | Domarens uppställning. Med ratten vriden: 2,35 m (back och vänster) och 2,52 m (back och höger) på 2 s |
| Slussplan 74, 395,3 (0,32 m) | Nej. Samma försök (från 74,11, 393,38 riktning 180) slutar i tre körningar (två av domaren, en egen) på 74,16, 394,32 och backar 2,35 m | Räcket längs kajkanten (`nivå:hus` 2,59 gånger 0,30 m vid 74,11, 396,46), nosen 0,23 m från det | Inte avgjort. I den gamla körningen stod bilens mitt 0,98 m längre fram, nosen 0,75 m bortom räcket. Hur den kom dit är inte återskapat |

Ändringen i domaren (`kollision.mjs` `push`): backar bilen inte 0,6 m rakt, backar den med ratten åt vänster och sedan åt höger från där den står, 1,5 s var, som de andra gångarterna prövar sju andra håll. Bilen vrids fortfarande inte på stället av domaren. Spelet är inte ändrat för dessa fall.

**Kvar, inte rättat:** tvärs över en gata vid bilens gräns (gångbar bredd nära 3,3 m) ger W och S var för sig ingenting, fast bilen står fritt; A eller D tillsammans med S tar den ut, och med fingrar spaken åt det håll hon vill. Inte prövat med ett barn. Rättat 2026-12-13, se nedan. Regeln för folk har kvar samma sidofriktion som djuren hade (en person som går bredvid bilen och rör en cirkel tar fart av den); inte mätt, inte ändrat.

Domarna mot fryst kod (`3d39237`, träd `357a8e52a15f`): bilen med tangenter 39 av 39 fem gånger av fem ("39 av 39 kontroller", 221, 211, 192, 188 och 238 s) och med fingrar 39 av 39 två gånger av två (283 och 259 s); kontrollen "en dinosaurie i vägen" höll sju gånger av sju, närmast 1,24 m varje gång, hälsan minus 6. Motorcykeln "35 av 35 kontroller, 139 s" (närmast 0,79 m, hälsan orörd), cykeln "31 av 31 kontroller, 88 s", skyddsnätet "6 av 6 kontroller gick igenom på 132 s". Kollisionsdomaren ensam på de tre platserna med motorcykeln och bilen (`PLATS=vasterlanggatan,slussplan,sido_trotzig GANG=motorcykel,bil O=gamla INNE=0`): "hjälten genom saker 0, fast 0, darrar 0, instängd 0, fotavtryck som inte följde 0, folk genom saker 0, dinosaurier genom saker 0 (genom hus och rum, inbrotten: 0), gårdens djur genom saker 0, tom mark i fotavtryck 0.4 m², mål som inte nås 0, sidfel 0". I den körningen backade bilen på Västerlånggatan 0,52 m rakt och kom ut med vriden ratt; vid Trotzig backade den 1,04 m rakt (samma läge gav 0 m i tre andra körningar: regeln ligger på gränsen där); vid Slussplan 2,35 m. Före domarens ändring, samma kod i övrigt, hela Gamla stan med motorcykeln och bilen: fast 2 (Västerlånggatan och Trotzig).

Triceratops (`DJUR=trike`, 10 försök, en körning): förbi alla tio på 2,8 till 4,3 s, aldrig biten, mitt till mitt som närmast 1,52 m (provets gräns 0,45 m är raptorns och säger inget om ett bredare djur).

**Inte prövat:** T. rex i bilens väg (`DJUR=trex`, inte kört); två djur på en gång; ett djur mellan bilen och en vägg; motorcykeln och cykeln mot ett levande djur (deras kod är inte ändrad, de har bara hennes egen cirkel); spelets egen kamera, en iPad, ett barn.

### Rättat 2026-12-13, bilen tvärs över en smal gata (grenen `tvars` från main `4fefbf4`)

Felet: står bilen tvärs över en gata med en dryg meter luft framför nosen och bakom aktern ger bara gas eller bara back ingenting. Ett barn som trycker och ser att inget händer vet inte att ratten måste vridas.

Grundorsak (**mätt**, bildruta för bildruta i `web/scripts/bil_tvars_prov.mjs` med `SPAR=`, och navets rutor utskrivna runt punkterna):

| Vad | Belägg | Ändring |
|---|---|---|
| Regeln för gränder läste husväggen som en gränds mynning. `_alley` prövar gatans bredd i punkter 2,06, 2,81 och 3,56 m från bilens mitt, längs fem linjer (tvärs över bilens linje och 30 och 60 grader åt var sida). Navets gångbara rutor (0,25 m) slutar 0,35 m från väggen i en trappstegskant. I den yttersta rutan längs en vägg som går snett mot rutnätet skärs en linje som går nästan längs väggen av trappstegen åt båda håll och läses en till tre rutor bred. Mynningen låg då 0,3 till 1,05 m framför nosen, närmare än de 1,4 m bilen håller till en gränd, och farten åt det hållet blev 0 | Trotzig, bilen på (74,41, 182,08) riktning -90, vägg 3,27 m framför mitten och 3,21 bakom: punkten 2,81 m fram läser 4,25, 4,0, **0,25**, 3,5, 3,5 m och punkten 2,81 m bak 3,5, 3,5, 3,5, 3,5, **0,25** m, läget "trångt" åt båda håll i alla 180 bildrutor, 0,00 m. Västerlånggatan, (-76,09, 13,19) riktning 90: punkten 2,06 m bak läser 3,5, 3,5, **0,75**, 3,5, 3,5 m, väggen 2,52 m bakom mitten, back 0,00 m. I utskriften ligger punkterna i rutan intill en väggkant som går cirka 45 grader mot rutnätet | `vehicles.js` `_alley`: en punkt med en vägg tvärs över bilens linje inom `EDGE` (1,0 m) bortom den är gatans egen kant och räknas inte. En mynning som är öppen har ingen vägg där |
| Med den ändringen ensam kör bilen en meter till väggen och står där: tvärs över gatan finns ingen väg rakt fram eller bak | Samma lägen, bara första ändringen: 0,3 till 1,5 m, sedan väggen | `bike.js` `ride`, `vehicles.js` `_swingOut`: hålls bilen av en vägg med bara gas eller bara back och rak ratt i `SWING_WAIT` (0,4 s), och har den väggar både framför nosen och bakom aktern (högst `SWING_ACROSS` 7,6 m emellan längs bilens linje), vrider den sig själv i `TURN_STILL` (55 grader per sekund, samma som när hon själv vrider ratten stilla), nosen (i back: aktern) mot den sida där gatan fortsätter längst, minst 5 m och brett nog för bilen. Väggarna flyttar ut bilen medan den vrider, som i varje bildruta. Den vrider högst 100 grader, bara medan den går under 1 m/s, och slutar när den kört fritt i en halv sekund, när hon styr eller släpper |
| Med fingrar tog spaken dragen bakåt henne ur bilen när en dörr låg framför nosen. Varje utslag på spaken är `input.forward`, och regeln "står framför en dörr och vill fortfarande fram: hon kliver ur" läste den | Sju av nitton lägen: back med spaken gav 0,00 m och hon stod utanför bilen (före, `PEK=1`) | `bike.js` `ride`: inte medan spaken är dragen bakåt (`_rev`) |

Vad som prövades och togs bort, med skäl (**mätt**):

- **Vridning även framför en verklig gränd**: två körningar av 1 520 där bilen körde 3,4 och 3,6 m vidare till nästa smala ställe, och 57 mot 17 körningar där bilens mitt någon gång lästes som i en för smal gata. Framför en gränd står bilen därför som förut.
- **Vända åt andra hållet när det valda inte går**: vände in mot gränden bilen stod framför. Tillåts bara där gatan fortsätter 5 m åt båda håll.
- **`EDGE` 1,2 m**: en körning där bilen backade 2,8 m in i en mynning vid en kilformad husspets (106, 148); med 1,0 m ingen.
- **Vridning mot varje vägg, och vridning genom att pröva lägen 5 mm bakåt och framåt** (den första committen, `df9824e`): kollisionsdomaren räknade "darrar 7" på Slussplan och vid Trotzig mot 0 på main. Bilen vred sig mot husfasader och saker i öppen gata, gick 5 mm bakåt per bildruta och togs fram igen av gasen (0,23 m väg på 0,4 s, 0,01 m framåt). Rättat i `d650acc`: bara med väggar åt båda håll, väggarna flyttar ut den, och den tar inte fart mot väggen igen förrän vridningen gått fri i `SWING_CLEAR` (0,25 s). Domarens sju lägen spelade i provet (`LAGEN=`, `SEK=1.2`): 7 av 7 darrar före rättningen, 0 efter, och bilen står vid saken som på main.
- **Utan tak för vridningen**: knuffad runt av väggarna fortsatte bilen 245 grader på ett ställe (läge 12, back i 6 s). Taket 100 grader i `2250d99`.

Eget prov (`web/scripts/bil_tvars_prov.mjs`): nitton lägen, de två från 2026-12-12 som domaren ställde bilen och där den stod efter domarens 1,2 s gas, och femton sökta med `SOK=1` på koden före ändringen (bilen ryms tvärs över, 4,2 till 6,6 m mellan väggarna längs dess linje, gas eller back gav under 0,1 m). Folket inom 30 m borttaget. Bara gas respektive bara back i 3 s, ingenting styrt. Sträckan är mitten till mitten, i parentes hur mycket bilen vridit sig och när den första gången kommit 0,3 m. "Vaggar": bilens mitt gick i något fönster om 0,4 s mer än 0,12 m och kom mindre än hälften så långt (kollisionsdomarens mått för darrning).

| # | Läge (x, z, riktning) | Fritt fram / bak (m) | Gas före | Gas efter | Back före | Back efter |
|---|---|---|---|---|---|---|
| 0 | Västerlånggatan (-76,09, 13,19, 90) | 1,53 / 0,76 | 1,39 (6°, 0,3 s) | 1,51 (20°, 0,3 s) ur bilen | 0,00 (0°, aldrig) | 1,57 (41°, 0,7 s) |
| 1 | Västerlånggatan, efter 1,2 s gas (-74,9, 13,2, 90) | 0,34 / 1,94 | 0,30 (7°, aldrig) | 0,34 (20°, 1,1 s) ur bilen | 0,44 (0°, 0,7 s) | 2,35 (35°, 0,7 s) |
| 2 | Trotzig (75,21, 182,08, -90) | 2,31 / 0,65 | 0,80 (0°, 0,3 s) | 1,28 (0°, 0,3 s) ur bilen | 0,37 (5°, 2,3 s) | 1,85 (30°, 1,3 s) |
| 3 | Trotzig, efter 1,2 s gas (74,41, 182,08, -90) | 1,51 / 1,45 | 0,00 (0°, aldrig) | 0,46 (0°, 0,3 s) ur bilen | 0,00 (0°, aldrig) | 2,12 (27°, 0,7 s) |
| 4 | (-87,05, -10,05, -120) | 1,04 / 1,03 | 0,00 (0°, aldrig) ur bilen | 0,00 (0°, aldrig) ur bilen | 1,05 (0°, 0,7 s) | 1,38 (-54°, 0,7 s) |
| 5 | (-80,48, 3,12, -120) | 1,08 / 1,08 | 0,00 (0°, aldrig) ur bilen | 0,00 (0°, aldrig) ur bilen | 0,39 (0°, 0,7 s) | 1,16 (-73°, 0,7 s) vaggar |
| 6 | (-63,46, 35,19, -120) | 0,83 / 0,84 | 0,00 (0°, aldrig) ur bilen | 0,00 (0°, aldrig) ur bilen | 0,06 (0°, aldrig) | 1,31 (-57°, 0,7 s) vaggar |
| 7 | (-57,91, -70,69, -105) | 1,51 / 1,50 | 0,01 (0°, aldrig) | 1,93 (59°, 0,3 s) | 0,01 (0°, aldrig) | 1,73 (-53°, 0,7 s) |
| 8 | (-53,31, 52,1, -120) | 0,74 / 0,74 | 0,00 (0°, aldrig) ur bilen | 0,00 (0°, aldrig) ur bilen | 0,70 (1°, 0,7 s) | 0,90 (-82°, 0,7 s) vaggar |
| 9 | (-16,13, 98,63, -135) | 0,77 / 0,77 | 0,08 (0°, aldrig) | 1,37 (68°, 0,3 s) | 0,09 (0°, aldrig) | 1,23 (-56°, 0,7 s) |
| 10 | (-0,34, 114,34, -135) | 1,37 / 1,37 | 1,39 (0°, 0,3 s) | 1,84 (60°, 0,3 s) | 0,00 (0°, aldrig) | 1,56 (-56°, 0,7 s) |
| 11 | (5,06, 94,94, -135) | 1,40 / 1,39 | 0,00 (0°, aldrig) | 2,01 (-55°, 0,3 s) | 0,00 (0°, aldrig) | 0,00 (0°, aldrig) |
| 12 | (9,1, 100,58, -120) | 1,23 / 1,23 | 0,00 (0°, aldrig) | 1,89 (57°, 0,3 s) | 0,00 (0°, aldrig) | 0,15 (-76°, 0,7 s) läst som smalt |
| 13 | (14,91, 130,09, -135) | 1,54 / 1,53 | 0,08 (0°, aldrig) | 1,86 (62°, 0,3 s) | 0,14 (0°, aldrig) | 1,55 (-63°, 0,7 s) vaggar |
| 14 | (50,88, 68,62, -135) | 0,87 / 0,88 | 0,00 (0°, aldrig) ur bilen | 0,00 (0°, aldrig) ur bilen | 0,21 (0°, aldrig) | 1,27 (63°, 2,3 s) |
| 15 | (106,04, 140,56, -150) | 0,84 / 0,84 | 0,00 (0°, aldrig) ur bilen | 0,00 (0°, aldrig) ur bilen | 0,00 (0°, aldrig) ur bilen | 0,00 (0°, aldrig) ur bilen |
| 16 | (121,59, 105,5, 90) | 0,78 / 0,77 | 0,00 (0°, aldrig) ur bilen | 0,00 (0°, aldrig) ur bilen | 0,79 (0°, 0,7 s) | 1,17 (-59°, 0,7 s) |
| 17 | (133,59, 165,91, -135) | 1,46 / 1,45 | 0,00 (0°, aldrig) | 1,73 (64°, 0,3 s) | 1,39 (1°, 0,7 s) | 1,97 (41°, 0,7 s) |
| 18 | (-15,09, 140,91, 135) | 1,37 / 1,38 | 0,00 (0°, aldrig) | 0,08 (0°, aldrig) ur bilen | 1,37 (0°, 0,7 s) | 1,67 (-53°, 0,7 s) |

Summerat, tangenter (fingrar, `PEK=1`, spaken 8 grader från rakt fram och rakt bak, inom parentes):

| | Före (`4fefbf4`) | Efter (`2250d99`) |
|---|---|---|
| Minst 1 m, av 38 | 5 (6) | 24 (24) |
| Under 0,3 m, av 38 | 27 (26) | 11 (11) |
| Median | 0,01 m (0,01) | 1,31 m (1,38) |
| Back: minst 0,9 m, av 19 | 3 (2) | 16 (16) |
| Back: hon ur bilen | 1 (7) | 1 (1) |
| Gas: minst 1 m och kvar i bilen, av 19 | 2 (3) | 7 (7) |
| Gas: hon ur bilen vid en dörr | 7 (11) | 12 (12) |
| Hörn bortom en vägg | 0 (0) | 0 (0) |
| Vaggar | 0 (inte mätt) | 4 (4) |
| Längsta steg i en bildruta, största vridning | 0,05 m, 0,36° (0,54°) | 0,05 m, 0,93° (1,00°) |

Samma lägen i 6 s efter (`SEK=6`, en körning): back 3,2 till 10,2 m och 43 till 101 graders vridning i sjutton lägen, gas 3,8 till 5,9 m i de sju lägen där hon sitter kvar. Bilen är på väg längs gatan efter 4 till 6 s; på 3 s har den vridit 27 till 82 grader och kommit 1 till 2 m.

De elva som är kvar under 0,3 m efter 3 s: sju gånger gas med en dörr framför nosen (hon kliver ur utan att bilen rört sig: regeln för dörrar, inte ändrad), läge 15 åt båda håll (bilen är ställd där den inte får köras, hon kliver ur direkt: inget giltigt läge, kvar i listan för att före och efter ska vara samma), läge 11 i back (en verklig mynning bakom aktern, bilen står som förut; gas tar den ut, 2,01 m) och läge 12 i back (0,15 m och 76 grader på 3 s, 4,95 m på 6 s).

Gränderna (`GRAND=1`: från punkter var sjätte meter runt sex platser, åtta riktningar var, 760 lägen, W ensam och S ensam i 4 s, 1 520 körningar):

| | Före | Efter |
|---|---|---|
| Mer än 2 m in i en gata smalare än 3,3 m gångbart längs någon linje | 0 | 0 |
| Bilens mitt någon gång på en plats som regeln läser som för smal | 17 | 25 |
| Hörn bortom en vägg | 0 | 0 |
| Under 0,3 m | 297 | 198 |

De åtta fler i andra raden är bilar som vrider sig intill en vägg vid en mynning; ingen av dem kom 2 m. Kontrollen vid Gåsgränd i `fordon_spel.mjs` är orörd och håller (domarna nedan).

**Sett** (bildrutor uppifrån var 0,2 s, före och efter; efter: läge 1, 3 och 5 i back och läge 1 i gas, tagna på `d650acc`, alltså före taket på 100 grader som inte nås i dem): före står bilen på samma plats i alla sexton rutor, fritt, tvärs över gatan. Efter, back: bilen backar tills aktern är vid väggen, står 0,4 s och vrider sedan jämnt, aktern längs gatan, 27 till 73 grader på de 3 s som bilderna täcker; den hoppar inte och står aldrig i en vägg. Vaggningen i läge 5 (mitten 0,15 m mot väggen och ut igen under vridningen) syns inte som ryck vid 0,2 s mellan rutorna. Efter, gas på Västerlånggatan: bilen går till väggen, vrider 20 grader och hon kliver ur vid porten och står mellan nosen och väggen.

**Domare mot fryst kod** (`domare.sh`, träd `ff0f61cba5a8`, commit `2250d99`), slutraderna ordagrant:

- Bilen med tangenter, tre gånger: "39 av 39 kontroller, 197 s", "39 av 39 kontroller, 201 s", "39 av 39 kontroller, 208 s". I alla tre: "framför Gåsgränd (2,4 m) stannar bilen själv och kör inte in  nosen stannade 2.3 m före grändens väggar, efter 8.0 m" och "fastnade aldrig  0 gånger stilla över 1 s med gasen i (0 framför en för smal gata)".
- Bilen med fingrar (`PEK=1`): "39 av 39 kontroller, 258 s".
- Motorcykeln, åtta gånger: sex gånger "35 av 35 kontroller", två gånger "34 av 35 kontroller" med "FEL  en dinosaurie i vägen: den saktar in och glider förbi, aldrig igenom  närmast 0.10 m mellan fordonets mitt och djurets kant, farten 13.0 ner till 0.7 m/s förbi, hälsan minus 6". På main (`4fefbf4`, träd `8923e064da4e`) samma domare fyra gånger: 35 av 35 alla fyra. **Resonerat, inte mätt:** ändringen når inte motorcykeln med tangenter (vridningen finns bara i `Car`, `_rev` sätts bara av spaken), raptorn i kontrollen är levande och motorcykeln har inget skal som håller djuret ute (`shell()` gäller bilen). 2 av 8 mot 0 av 4 skiljer inte slump från följd; se Inte prövat.
- Skyddsnätet: "6 av 6 kontroller gick igenom på 167 s".
- Kollisionsdomaren ensam på Västerlånggatan, Slussplan och Trotzig med motorcykeln och bilen: "Domare: hjälten genom saker 0, fast 0, darrar 0, instängd 0, fotavtryck som inte följde 0, folk genom saker 0, dinosaurier genom saker 0 (genom hus och rum, inbrotten: 0), gårdens djur genom saker 0, tom mark i fotavtryck 0.4 m², mål som inte nås 0, sidfel 0". På den första committen (`df9824e`, träd `27dd1bcd3a6d`) samma rad med "darrar 7"; det är det som rättades.

**Inte prövat, och kvar:**
- **Gas mot en dörr tar henne ur bilen.** I tolv av nitton lägen slutar bara gas med att hon står utanför bilen inom 3 s (före sju: då hindrade felet bilen från att nå dörren). Det är regeln för dörrar (hon kör fram till en dörr och kliver ur för att gå in), och på Västerlånggatan ligger dörrarna tätt. Back tar bilen ur läget varje gång. Om ett barn som står tvärs över gatan hellre vill att bilen vrider sig än att hon kliver ur är inte prövat och inte ändrat.
- **Motorcykelns kontroll "en dinosaurie i vägen" föll 2 gånger av 8 på grenen och 0 av 4 på main.** Ingen kodväg från ändringen till motorcykeln är funnen, men talen räcker inte för att kalla det slump. Kör domaren fler gånger på main innan grenen slås ihop, eller ge motorcykeln ett skal som bilens. Utrett och rättat 2026-12-14, se nedan: felet fanns före `tvars`.
- **Framför en verklig gränd** ger gas fortfarande ingenting (bilen står vid mynningen, som den ska enligt kontrollen vid Gåsgränd); back tar den därifrån.
- **Bilen vaggar i 4 av 38 försök** (6 av 38 på 6 s): under vridningen backar den en till två decimeter mot väggen och flyttas ut igen, i perioder om en halv sekund. Det är inte de 5 mm per bildruta som domaren fällde, men det är mer rörelse än en ren vridning. Inte bedömt i spelets kamera.
- **Ratten och framhjulen står raka** medan bilen vrider sig själv (när hon själv vrider stilla slår de 16 grader). Inte sett i spelets kamera.
- **I öppen gata, mot en fasad eller en sak utan vägg bakom, står bilen på bara gas som förut**; back tar den därifrån. Det är avsiktligt (domarens darrningar kom därifrån) och gränsen 7,6 m är vald efter de sökta lägena (4,2 till 6,6 m), inte prövad mot fler gator.
- Spelets egen kamera under vridningen, en riktig iPad, ett barn, folk och djur intill bilen medan den vrider. Fingrarna i provet är provets egen spak (ett fast utslag), inte Chromes pekhändelser; domaren med fingrar kör slingan med pekhändelser.

### Rättat 2026-12-14, motorcykeln och en dinosaurie i vägen (grenen `motodino` från main `3044d6c`)

Felet: motorcykelns kontroll "en dinosaurie i vägen: den saktar in och glider förbi, aldrig igenom" föll 2 gånger av 18 sparade körningar (båda på trädet `ff0f61cba5a8`, 0 av 4 på `8923e064da4e` och 0 av 6 på `2d964fef6ec8`) med "närmast 0.10 m mellan fordonets mitt och djurets kant", i alla andra 0,78 till 0,79 m.

**Två saker var fel, och ingen av dem kom med `tvars`.**

| Vad | Belägg | Ändring |
|---|---|---|
| **Domarens mått** mätte var på djuret motorcykelns mitt mötte det, inte om motorcykeln var i djuret. Det räknade avståndet mellan fordonets mitt och djurets mitt minus djurets radie (0,5 m). Djurets kropp i spelet är en kapsel längs ryggraden (`dinos.js` `bodyPush`: 0,5 m bred, från 0,78 m bakom mitten till 0,69 m framför), och motorcykeln hade en cirkel på 0,33 m vid sin mitt. Nos mot nos är mitt till mitt därför 0,69 + 0,25 + 0,33 = 1,27 m (måttet: 0,77 till 0,79). Längs flanken är det 0,25 + 0,33 = 0,58 m (måttet: 0,08 till 0,10). Talen är tvådelade för att det bara finns de två sätten att mötas | **Mätt** (`web/scripts/moto_dino_prov.mjs`): 200 försök på koden före ändringen, 196 gånger 0,78 till 0,79 m, en gång 0,25 m och 3 gånger 0,10 m. Raptorn hållen stilla tvärs över gatan (`STILLA=90`): 0,09 m. Djurets mått lästa ur spelet: längd 2,59, räckvidd 0,864, bredd 0,5 m | `fordon_spel.mjs`: för motorcykeln mäts avståndet mellan hjulens linje (från framhjulets spets 0,74 m fram till bakhjulets 0,70 m bak) och djurets kropp. 0 eller mindre är ett hjul i djuret; gränsen är 0,05 m. Bilen behåller sitt mått (mitten mot djurets cirkel, 1,24 m varje gång): bilen är 1,56 m bred och dess mittlinje säger lite. Raden `live.frozen = true`, som ingen kod läser, är borta |
| **Spelet: framhjulet gick in i djuret**, i båda utfallen. Motorcykeln är 1,44 m lång och bara mitten hölls ur djuret. En raptor som mötte henne nos mot nos stod med huvudet 0,4 m in över framhjulet, och när den vände gick framhjulet genom dess kropp. Det gamla måttet godkände det första och fällde det andra | **Mätt** med det nya måttet på koden före: hjulens linje i djurets kropp i 35 av 40 försök (ner till -0,25 m, alltså mitt i kapseln), och domaren med det nya måttet på oförändrat spel (träd `01717d780b63`): "FEL  en dinosaurie i vägen: den saktar in och glider förbi, aldrig igenom  närmast -0.09 m mellan hjulens linje och djurets kropp". **Sett** i bilder uppifrån (nedan) | `vehicles.js` `MOTO_GEO.WHEELS`: sex cirklar på 0,25 m längs hjulen. `bike.js` `ride`: motorcykeln flyttas ur ett djur som rör någon av dem (bara djur, folket är orört). `bike.js` `shell`: djuret backar ur dem som ur henne (`dinos.js` `_move`, samma väg som bilens cirklar sedan 2026-12-12). Inga farter ändrade, cykeln och bilen orörda |

**Varför ibland flanken** (**mätt**, bildruta för bildruta med `SPAR=`): raptorn är levande (ingen kod läser `frozen`) och springer mot henne. De möts nos mot nos efter 2,8 s. Motorcykeln trycker rakt mot djurets nos och glider bara runt så fort som sidoförskjutningen ger: i 40 försök gick hon under 2 m/s framför djuret i 0 till 8,4 s (median 1,4 s). Håller mötet i sig i drygt sju sekunder har djuret bitit tre gånger, tröttnar (`TIRE.BITES`, 10,2 s in i försöket) och vänder bort, och då går motorcykeln fram längs dess flank: 0,10 m med det gamla måttet, förbi efter 11,9 till 12,1 s. Alla tre gånger måttet gav 0,10 m hade djuret tröttnat efter 10,2 s, och raden var domarens egen: "13 ner till 0.7 m/s", "hälsan minus 6". Hålls djuret kvar på motorcykelns linje medan det är framför (`MITT=1`) händer det varje gång: 6 av 6 på `3044d6c` och 6 av 6 med spelets källkod från `4fefbf4`, måttet 0,10 till 0,11 m, djuret trött efter 10,1 till 10,3 s.

**Fanns det före `tvars`?** Ja (**mätt**): med `web/src` från `4fefbf4` gav 40 försök en gång 0,10 m (djuret trött efter 10,2 s, förbi efter 11,9 s) och hjulens linje i djuret i 38 av 40. `tvars` ändrar inget i den här vägen. Att de två fallen kom i grenens två första körningar är **inte förklarat**: 2 av 18 i domaren mot 3 av 200 i provet (1,5 %) kan vara slump, men talen räcker inte för att säga det. Domaren ställer raptorn rakt framför, det läge där mötet håller i sig längst.

Eget prov (`web/scripts/moto_dino_prov.mjs`, 40 försök per körning: de tio första är domarens eget läge, raptorn 30 m rakt fram, de trettio andra 22 till 38 m fram och upp till 1,5 m åt sidan, samma lägen före och efter; folket inom 45 m borttaget; gasen i botten utan att styra tills djuret är 3 m bakom eller 13,3 s gått):

| | `4fefbf4` (före `tvars`) | `3044d6c` (före ändringen) | Efter (`26d37fb`) |
|---|---|---|---|
| Förbi inom 13,3 s | 40 av 40 | 40 av 40 | 40 av 40 |
| Gamla måttet högst 0,2 m (domaren hade fällt) | 1 (0,10 m) | 2 (0,10 och 0,10 m) | 0 |
| Hjulens linje i djurets kropp (0 m eller mindre) | 38 | 35 | 0 |
| Hjulens linje till djurets kropp, minst | -0,25 m | -0,25 m | 0,11 m (0,11 till 0,24) |
| Tid förbi, median (värst) | 5,5 s (11,9 s) | 5,7 s (12,1 s) | 5,7 s (6,7 s) |
| Under 2 m/s framför djuret, median (värst) | 1,2 s (7,8 s) | 1,4 s (8,4 s) | 1,6 s (2,8 s) |
| Över 3 s under 2 m/s | 4 | 4 | 0 |
| Djuret tröttnade (tre bett) | 1 | 2 | 0 |
| Biten (hälsan lägre vid slutet) | 32 | 30 | 26 |

Dessutom på `3044d6c` med provets första version (bara det gamla måttet): 40 försök som ovan, 40 med folket kvar och domarens läge varje gång (`FOLK=1 LIKA=40`), och 40 där domarens kontroll före denna spelas först (`FORST=1`: någon ställd 30 m fram, hon kör förbi, personen släpps): 0 av 120 under 0,2 m, en gång 0,25 m (djuret hade gett upp efter 11 s). Försöken är inte lika från körning till körning: samma försök ger olika förlopp.

Vad som skiljer före och efter i känslan (**mätt**, inte bedömt i spelets kamera): före kröp motorcykeln i 0,7 till 1,3 m/s med huvudet över framhjulet och sköt djuret baklänges längs gatan; efter står den stilla (0 m/s) nos mot nos medan djuret går runt framhjulet till hennes sida, och kör sedan. Tiden förbi är densamma i median, och de långa mötena (över 3 s) är borta i de 40 försöken.

**Sett** (bildrutor uppifrån var 0,1 till 0,3 s, `SPAR=0 BILDER=`; bladen i `blender/cache/fordon/motodino/`, gitignorerat): före, nos mot nos (`fore_nos_mot_nos.jpg`): raptorns huvud ligger över framhjulet och styret i sex rutor i rad medan motorcykeln glider runt det. Före, djuret trött (`fore_trottnat_djur.jpg`, `MITT=1`): djuret vänder, och framhjulet går tvärs genom dess kropp och svans i nio rutor. Efter (`efter.jpg`): nosen stannar bredvid framhjulets spets, djuret går runt hjulet till höger om henne, står med nosen mot motorcykelns sida och blir kvar när hon kör. Inget hopp, hjulet aldrig i djuret.

**Domare mot fryst kod** (`domare.sh`, träd `f21ae14e60cf`, commit `26d37fb`), slutraderna ordagrant:

- Motorcykeln med tangenter, sex gånger: "35 av 35 kontroller, 150 s", "35 av 35 kontroller, 152 s", "35 av 35 kontroller, 152 s", "35 av 35 kontroller, 155 s", "35 av 35 kontroller, 141 s", "35 av 35 kontroller, 152 s". Kontrollen i alla sex: "ok   en dinosaurie i vägen: den saktar in och glider förbi, aldrig igenom  närmast 0.11 m mellan hjulens linje och djurets kropp" (en gång 0.10 m), "förbi efter" 5.9 till 6.3 s, "farten 12.7 ner till 0.0 m/s förbi" (12.7 till 13.2), "hälsan orörd" alla sex.
- Samma domare (nya måttet) på spelet före ändringen (`cc5736c`, träd `01717d780b63`), en gång: "34 av 35 kontroller, 149 s", med "FEL  en dinosaurie i vägen: den saktar in och glider förbi, aldrig igenom  närmast -0.09 m mellan hjulens linje och djurets kropp, mitt till mitt 1.29 m, förbi efter 5.1 s, farten 13.6 ner till 0.8 m/s förbi, hälsan minus 6".
- Bilen med tangenter: "39 av 39 kontroller, 211 s", med "ok   en dinosaurie i vägen: den saktar in och glider förbi, aldrig igenom  närmast 1.24 m mellan fordonets mitt och djurets kant, mitt till mitt 1.74 m, förbi efter 5.1 s, farten 12.2 ner till 0.0 m/s förbi, hälsan minus 6".
- Cykeln: "31 av 31 kontroller, 97 s".
- Skyddsnätet, två gånger: första "5 av 6 kontroller gick igenom på 227 s" med "FEL  profil     147 s  inget utfall" (`profil.mjs` rad 123, `page.reload: Timeout 30000ms exceeded` i steget utan nät, efter 11 godkända rader; maskinens last 5,3 och en annan agents domare samtidigt), andra "6 av 6 kontroller gick igenom på 215 s" med "ok   profil     124 s  26 av 26". Profilens kod är inte rörd; **inte utrett** om omladdningen utan nät vacklar av sig själv.

**Inte prövat, och kvar:**
- **Mötet nos mot nos håller fortfarande motorcykeln** (median 1,6 s under 2 m/s, som värst 2,8 s i 40 försök). Tabellen under Valen säger "saktar in (motorcykeln 5 m/s) och glider runt": i verkligheten står den nästan stilla en till tre sekunder och blir biten i 26 av 40. Bilen har en regel som flyttar den i sidled förbi ett djur (`SIDESTEP`); motorcykeln har ingen, och jag har inte lagt till någon (det ändrar hur den känns).
- **Ett djur som står stilla tvärs över gatan håller motorcykeln för gott** om hon inte styr. Hållen stilla av provet (`STILLA=90`, före ändringen): 0 m/s i hela 13,3 s, 3 försök av 4, också med djuret 0,63 m vid sidan av linjen; snett (`STILLA=45`): förbi efter 11,5 s. Trycket från en flank som står vinkelrätt mot färdriktningen går rakt bakåt och ger ingen rörelse i sidled. Ett levande djur står sällan så (det vänder sig mot henne), men ett djur som vandrar eller nosar kan göra det. Efter ändringen likadant (3 av 4 stod kvar i 13,3 s, hjulens linje 0,11 m från djuret, aldrig i det). Inte prövat i spelet utan provets låsning.
- **`MITT=1` går inte att använda efter ändringen**: provet flyttar djuret i sidled in på motorcykelns linje varje bildruta, och efter ändringen är det att flytta in det i motorcykeln (6 av 6 "i djuret", provets eget fel).
- **Cykeln har samma fel som motorcykeln hade**: bara hennes cirkel på 0,33 m, framhjulet 0,62 m fram. Inte mätt, inte ändrat (`FORDON=bike` i provet är inte kört).
- **Triceratops och T. rex** mot motorcykelns hjul, två djur på en gång, ett djur mellan motorcykeln och en vägg (djuret backar ur cirklarna; vad som händer när det inte kan backa är inte prövat), ett djur som kommer bakifrån eller från sidan: inte körda. Kollisionsdomaren med `GANG=motorcykel` är inte körd på grenen.
- **Bilens nos**: bilens mittlinje är 0,09 m från djurets kropp vid stötfångarens mitt i 4 av 10 försök (`FORDON=car`), och bilens främre hörn ligger utanför dess cirklar (0,8 m vid 1,05 m fram; karossen är 0,78 m bred vid 1,76 m). Inte sett i bild, inte ändrat.
- Spelets egen kamera, en riktig iPad, ett barn som styr själv, fingrar (`PEK=1`).

## Inte prövat

- **Slutlig kod har inte gått genom en hel omgång domare.** Efter de sista ändringarna saknas: bilen med tangenter och fingrar, motorcykeln (dess 35 av 35 är från före `PEOPLE_WAIT`, som bara gäller bilen), cykeln med tangenter, kollisionsdomaren med fordonens gångarter, `fart.mjs` för motorcykeln och bilen.
- **Cykeln med fingrar** gav 23 till 31 av 31 på grenen mot 31 av 31 två gånger på main. Utrett 2026-12-11, se Rättat ovan: det var domarens väg.
- **Ingen har lyssnat på ljuden.** Motor, tuta och start är syntes som bara är kontrollerad som filer och i ljudmotorns lista.
- **Ingen iPad, ingen Safari, inget barn.** Fingrarna är Chromes pekhändelser i iPad-storlek.
- **Bildtiden** är mätt på en delad maskin, och inte alls med den snabbare framtagningen.
- **Regeln för en person som står kvar** (bilen glider i sidled efter 0,5 s) är prövad mot en fastnålad person på Skeppsbron med 1 s väntan (bilen passerade med 0,29 m till personen), inte i domaren och inte med 0,5 s.
- **Sidleds förbi stolpfoten på Slussplan** är prövad i ett eget skript (cirka 2,5 s) och i bilens domare med fingrar (38 av 38), inte på andra små hinder.
- **Bilen i hög fart mot stolpfoten** bromsar inte i förväg, den dunsar i 13,8 m/s och stannar (väggstrålarna ser den inte).
- **E-rutan vid bilen** sitter lågt, vid bakhjulet (**sett**).
- **Blastern** syns i handen i den första bildrutan när hon kliver av motorcykeln (**sett**).
- **Mot main efter `9fad95d`** (dubbelt så mycket folk, fler dinosaurier, Storkyrkan, plöjningen) är ingenting kört.
- **Modellerna** är mina egna. Sketchfabs bilar under CC BY 4.0 prövades inte: de egna håller i bilderna, och nedladdningen kräver inloggning.
- Arbetet fördes över till `fordon-main` innan det var klart i den gamla worktreen, i strid med ordningen i överföringsanvisningen.

# Sparkcykeln vid mormors hus (2026-12-14)

Kim 2026-12-14: "det ska också finnas en spark på skeppsholmen vid mormors hus, den ska gå lika snabbt som cykeln. det är en mekanisk spark, inte en elspark."

Kim 2026-12-21: "har vi sparken på skeppsholmen? den ska gå dubbelt så fort som att springa och finnas utanför mormors hus". Sedan dess går den dubbelt så fort som hon springer. Avsnitten Farten, Sparken, Gårdens djur och Domarna är skrivna om för det (grenen `spark-fart` från main `80ffa3b`); det som mättes 2026-12-14 i cykelns fart står kvar där det är märkt med datum.

Märkningen är dokumentets: **mätt**, **sett**, **val**, **inte prövat**. Grenen `spark` från main `3050d82`.

## Vad som finns

- **Sparkcykeln** står vid mormors hus (boningshuset på gården), mot väggen med köksdörren, tre meter från dörren och 0,75 m ut från väggen, nosen mot dörren (`SPARK.HOME`, 1001,57, -30,83, riktning 80,4 grader). Orange, på sitt stöd. Ingen motor, inget batteri.
- **Ta den.** Som cykeln: E inom 2,1 m, ett tryck på den, eller pekknappen som då heter Åk och har en sparkcykels bild. Gratis, inget uppdrag, från start.
- **Åka.** W sparkar (10 m/s, dubbelt så fort som hon joggar), Shift eller spaken långt ut ger högsta fart (15 m/s, dubbelt så fort som hon springer), A och D eller spaken svänger, S bromsar. Hon står på plattan med vänster fot och håller i styret; höger ben sparkar mot marken.
- **Lämna.** E igen, eller knappen Kliv av. I fart bromsar den först. Sparkcykeln står kvar där hon lämnade den.
- **Plinga.** Skjutknappen plingar med cykelns klocka (pekknappen heter Plinga). Det finns ingen blaster på Skeppsholmen att stoppa undan.
- **Hem igen.** Motorcykelns regel (`HOME_BACK`, 70 m): lämnar hon den långt bort och kommer inom 70 m från mormors hus medan den står mer än 70 m från henne, står den vid väggen igen. Profilen sparar inte var den står.
- **Bara på ön.** Den finns på Skeppsholmen och Kastellholmen (ett och samma område i spelet), inte i Gamla stan; cykeln, motorcykeln och bilen finns inte på ön. Genvägen `?shortcut=sparken` ställer henne två meter från den, vänd mot den (2026-12-21; förut stod hon med ryggen mot den och såg gårdsplanen, så att sparkcykeln inte var i bild).

Inga nya paneler, rutor eller skyltar: E-rutan och pekknapparna är cykelns.

## Farten (2026-12-21: dubbelt så fort som hon springer)

Till fots joggar hon 5,0 m/s och springer 7,5 (`hero.js` `JOG` och `SPRINT`). Sparkcykeln går det dubbla: 10 m/s med W eller spaken en bit ut, 15 m/s (54 km/h) med W och Shift eller spaken långt ut. Vilken av hennes två farter som dubblas av vilken knapp är en tolkning, inte Kims egna tal (**val**). Cykeln, motorcykeln, bilen och hennes löpfarter är orörda.

`SPARK` börjar med `...BIKE` och skriver över de tal som farten kräver. Regeln för det som följer med farten (**val**): cykeln går 10 som mest och sparkcykeln 15, så varje takt är cykelns gånger 1,5 och varje sak tar lika många sekunder som förut.

| Tal i `SPARK` | Cykelns | Sparkcykelns | Varför |
|---|---|---|---|
| `TOP` | 10,0 | 15,0 | dubbla sprinten |
| `CRUISE` | 7,5 | 10,0 | dubbla joggen |
| `ACCEL` | 4,2 | 6,3 | gånger 1,5: från stilla till högsta fart på tre sekunder, som förut |
| `BRAKE` | 11 | 16,5 | gånger 1,5: S stannar den på en sekund, som förut |
| `ROLL` | 0,6 | 0,9 | gånger 1,5: så fort tappar den fart när hon slutar sparka |
| `ROLL_TOUCH` | 2,6 | 5,5 | med fingrar finns ingen broms på skärmen: den stannar på 16 till 18 m när tummen släpper spaken i högsta fart (cykeln 14 till 17 m från sin) |
| `GRIP` | 8,5 | 12,75 | gånger 1,5: lika många grader per sekund i högsta fart som förut |
| `PEOPLE_DECEL`, `PEOPLE_GAP`, `PEOPLE_BRAKE` | finns inte | 8, 2,6 och 13 | motorcykelns tre tal: hon ser folk och djur så långt fram som hon behöver för att hinna sakta in, se Gårdens djur |

De övriga sjutton talen för sväng och hjälp är cykelns (domaren jämför dem: `DRAG`, `REVERSE`, `HILL`, `TURN_MAX`, `TURN_STILL`, `STEER_EASE`, `LEAN_MAX`, `UTURN`, `WALL_BRAKE`, `WALL_GAP`, `WALL_SLOW`, `PEOPLE_R`, `PEOPLE_W`, `PEOPLE_SLOW`, `PEOPLE_ASIDE`, `OFF_SPEED`, `BITE_SLOW`). Hjälpen före väggar behövde inget eget tal: hur långt fram den bromsar räknas ur farten (`bike.js` `ride`).

**Mätt** med `web/scripts/spark_fart_prov.mjs` på öns minst branta raka över 110 m (114 m från (938, -54), stiger 1,9 procent, brantaste tio metrarna 3,9 procent), åt båda håll, samma tangenter hållna, farten hon håller:

| | Åt ena hållet | Åt andra | Medel | Kvot mot till fots |
|---|---|---|---|---|
| Hon joggar (W) | 5,00 | 5,00 | 5,00 | |
| Hon springer (W och Shift) | 7,50 | 7,50 | 7,50 | |
| Sparkcykeln, W | 9,25 | 10,72 | 9,98 | 2,00 gånger joggen |
| Sparkcykeln, W och Shift | 13,59 | 16,27 | 14,93 | 1,99 gånger sprinten |

Backen ger åt ena hållet vad den tar åt andra (`HILL`, cykelns tal: uppför 3,9 procent går den 13,5, nerför högst 16,5), så dubbla farten gäller på plan mark och som medel av de två hållen. Hon själv går lika fort uppför som nerför.

**Mätt** från stilla med W och Shift, farten var halv sekund åt hållet som inte är uppför: 3,0 5,8 8,4 10,7 12,9 14,0 och sedan 13,5 till 14,7. Till 95 procent av högsta fart (14,25 m/s) på 2,85 s och fyra sparkar; åt hållet uppför nås 14,25 först när backen planar ut (6,25 s). Före ändringen, cykelns tal: 2,85 s till 95 procent av 10 m/s. Med bara `TOP` och `CRUISE` höjda tog det 4,3 s nerför och 6,9 s uppför, därför följer `ACCEL` med.

**Mätt** från högsta fart (14,6 m/s) till stilla, åt båda håll:

| | Sträcka | Tid | Cykelns tal i 9,8 m/s |
|---|---|---|---|
| S (bromsen) | 6,3 och 6,7 m | 0,9 s | 4,3 och 4,4 m, 0,9 s |
| E i fart (bromsar och kliver av) | 6,7 och 7,1 m | 0,8 s | 4,6 och 4,8 m |
| Tummen släpper spaken (fingrar) | 16,3 och 18,2 m | 2,3 och 2,5 s | 14,4 och 16,5 m, 3,0 och 3,5 s |
| Tangenterna släpps (hon rullar) | 50,6 och 90,0 m | 7,4 och 14,7 s | 32 och 68 m, 6,6 och 23,8 s |

**Mätt** i övrigt i högsta fart:

- **Sväng** (A hållen på öns öppnaste plana plats): 53,8 grader per sekund i 13,9 m/s, cirkelns radie 14,8 m, lutar 24 grader. Ur talen: 48,7 grader per sekund och 17,6 m radie i 15 m/s; cykeln 48,7 grader per sekund och 11,8 m i 10 m/s. Hon svänger alltså lika fort som förut men i en vidare båge.
- **Väggar** (rakt mot en vägg från 50 m): den börjar sakta in 13,2 m före väggen, däcket når väggen i 3,1 m/s, inga dunsar. Cykelns tal: 5,9 m före, 2,9 till 3,1 m/s.
- **Öns kanter** (760 färder om 3,5 s i högsta fart åt åtta håll från var fyrtionde meter av hela ön, varje bildruta sedd): aldrig utanför marken hon kan stå på, aldrig ett steg genom en vägg, aldrig i en sak, vid 60, 30 och 20 bildrutor per sekund. Framhjulets mitt var som mest 8 cm bortom en vägg medan hon stod med nosen snett mot den: i 2 färder vid 60 bildrutor per sekund, 21 vid 30 och 43 vid 20. I cykelns fart (10 m/s) över samma färder: 1 färd vid 60 bildrutor per sekund och 7 vid 20, lika djupt. Det finns alltså redan i cykelns kod (`bike.js`) och blir vanligare i 15 m/s; inget är ändrat för det.
- **Färjans landgång** (rakt mot den i högsta fart från 30 m och från 12 m, färjan vid kajen): hon bromsar in och kliver av 6,2 och 5,3 m från landgången med farten under 0,4 m/s, och sparkcykeln står kvar på kajen. Håller hon tangenterna nere går hon sedan ombord till fots, som alltid vid landgången. I cykelns fart stannade den 6,3 m från landgången (domaren, med W). Är färjan borta finns ingen spärr vid platsen där landgången landar (`update.js` `noRide` frågar var färjan är): hon kan åka ända fram, och lägger färjan sedan till med öppen grind tas hon ombord från sparkcykeln, som blir stående på kajen. **Mätt** stillastående på sparkcykeln (`PROV=farjankommer`), alltså oberoende av farten; `update.js`, `ferry.js` och `bike.js` är orörda. Domarens färder i högsta fart håller därför färjans ombordstigning stilla så länge de pågår.
- **Folk vid vägkanten.** Tre personer som stod stilla 1,1 till 1,7 m vid sidan av hennes linje på öns raka: hon plingade 17 m före dem i 15,3 m/s och saktade in till omkring 11 m/s förbi dem (W: från 10 till omkring 6). Det är cykelns regel med längre syn; den som åker fort längs en väg där folk står får alltså fartdippar.
- **Väktaren med fingrar.** I domarens färd med fingrar kommer hon in på bron i 14,9 m/s och hamnar 2,1 till 2,6 m vid sidan av brons mittlinje (bågarna är vidare i 15 m/s än i 10: radien 17,6 m mot 11,8). Där släpper väktarens huvud in henne längs dess sida till 14,6 m ut, i höjd med dess mitt, och där står hon stilla. I cykelns fart stoppade huvudet henne 8,9 m ut, och med tangenter stoppar det henne 9,0 m ut också i 15 m/s. Hon kommer inte förbi (förbi är 19,1 m; till fots når hon 16,1 m längs samma sida). Kontrollen krävde att hon stannade minst en meter före väktarens mitt, ett tal ur cykelns fart, och föll därför med fingrar. Den är omskriven 2026-12-21 till det spelet lovar, se Domaren i dubbla farten.
- **Kameran** hinner med: 2,6 m bakom henne stilla, 3,9 m i högsta fart, och hon ligger kvar mitt i bilden (**mätt** och **sett**).
- **Strömningen.** Ön laddas i delar efter var hon är (inom 150 m, två åt gången, `city.js`), så dubbla farten kunde ge delar som dyker upp sent. **Mätt** i realtid på öns längsta raka (138 m på 8,5 s, 16,2 m/s nerför) från ett läge där delarna runt rakans slut var borta: närmaste del som inte visades var aldrig närmare henne än 145 m, med nätet strypt till 20 och till 5 megabit per sekund och ostrypt; 2 till 4 delar och 0,1 till 0,5 MB laddades under färden. Motorcykelns försprång (`STREAM_LEAD`) gav 151 m i stället för 146 och är inte infört. **Inte prövat**: en iPad, ett riktigt nät, andra vägar över ön. Bildtiden är inte mätt (bara tal är ändrade, och sparkens fot räknas på samma sätt som förut).

Det som skiljer från cykeln i övrigt är måtten (`SPARK_GEO`): hjulbasen 0,83 m mot cykelns 1,06, hjul med 10 cm radie, och fyra cirklar på 0,22 m längs hjulen som djur hålls utanför (cykeln har sex på 0,25 m).

### Farten 2026-12-14 (cykelns, gäller inte längre)

Då var varje tal cykelns (`TOP` 10, `CRUISE` 7,5, `ACCEL` 4,2, `BRAKE` 11, `GRIP` 8,5) och domaren jämförde 24 tal. **Mätt** då (W och Shift från stillastående, var halv sekund): sparkcykeln 2,0 3,9 5,6 7,1 8,6 9,9 och sedan 10,8 till 11,0 på en raka på ön; cykeln på Västerlånggatan samma tal de första tre sekunderna.

## Hur den är knuten till ön

- `Bike.on` frågade förut efter området `gamla_stan`. Nu läser den `C.REGION` (utelämnat betyder Gamla stan, så cykeln, motorcykeln och bilen är som förut); sparkcykeln har `REGION: 'skeppsholmen'`. Där den inte är `on` syns den inte, erbjuds inte och har inget fotavtryck.
- Den är ett fjärde fordon i `Garage` (`boot.js`), så bildrutan, pekknappen, kameran och krokarna (`rides()`, `fordon('spark')`) får den utan egna rader.
- Parkerad anmäler den sitt fotavtryck i `obstacles.js` som cykeln (ägare `spark:own`), och tar bort det medan hon åker.
- Klassen `Spark` (`web/src/spark.js`) ärver `Motor` i `vehicles.js` för platsen hemma och regeln hem igen, och skriver själv modellens delar, ljuden, sparken och posen. Cykelns armar (`bike.js` `_hands`, utbruten ur `_pose` utan ändring) används som de är.

## Sparken

Hon har inget sparkcykelklipp. Stående klippet är grunden, och varje bildruta ställs höfterna över plattan, vänster fot på plattan, händerna på handtagen och höger fot där sparken har den (`_kick`):

| Skede | Tid | Vad foten gör |
|---|---|---|
| plattan | | står bakom den vänstra, snett utåt |
| ner | 0,16 s | ut 16 cm till höger om plattan och ner i marken, 10 cm framför sparkcykelns mitt |
| i marken | 0,30 s från stilla, 0,025 s i 15 m/s | står still mot marken medan sparkcykeln rullar förbi (foten går bakåt under henne lika fort som marken), hälen lyfter mot slutet, och foten lämnar marken när steget på 0,38 m är slut; ljudet av ett steg när den sätts i |
| efter | 0,14 s | svingar ut bakåt, 20 cm upp |
| tillbaka | 0,24 s | upp på plattan igen |

Medan farten ökar kommer nästa spark efter 0,04 s; när hon håller farten står hon 1,0 s på plattan mellan sparkarna (`KICK_GAP_START`, `KICK_GAP_CRUISE`, styrt av hur fort farten ökar). **Mätt** 2026-12-21: 4 sparkar på 2,85 s från stilla upp till 14,25 m/s (1,4 per sekund), sedan 3 på 4,6 s i fart (0,7 per sekund). (2026-12-14, i cykelns fart: 4 sparkar på 2,9 s upp till 9,5 m/s, sedan 4 på 6,7 s i fart.) Släpper hon gasen, bromsar hon eller står hon stilla står båda fötterna på plattan. Lutar sparkcykeln mer än 10 grader i en sväng börjar hon ingen spark, hon rullar genom svängen (`KICK_LEAN`); annars nådde foten inte marken (5,4 cm ifrån i 24 graders lutning, **mätt** före regeln).

Kroppen: benet hon står på böjs i sparken (`LEG_KICK`), överkroppen lutar 8 grader framåt och 11 till i sparken, höften vrids lite med benet. Styrstången skjuts ut efter hennes längd så att handtagen är 10 cm över höften (`BAR_OVER_HIP`; modellens rör glider i ytterröret).

**Mätt** hela färden i domaren (397 m, 882 lägen var 0,05 s, 26 sparkar): foten på plattan och sparkfoten i marken som mest 1,2 cm från sin plats, händerna 0,0 cm från handtagen.

**Foten mot marken (2026-12-21).** Förut gick foten bakåt högst 4,2 m/s (benets egen takt) och var i marken minst 0,09 s. **Mätt** med det: foten gled 0,44 m över marken i varje spark i 10 m/s och 0,87 m i 15. Nu följer foten marken och lämnar den när steget är slut: **mätt** 0,00 m glidning i alla sparkar från stilla till högsta fart, foten i marken 13 bildrutor i den första sparken och 2 bildrutor i högsta fart (`state().kick.slide` bär måttet, och domaren har en kontroll på det).

### Sett i bildrutor i dubbla farten (2026-12-21)

`PROV=bilder` i `web/scripts/spark_fart_prov.mjs`: spelets egen kamera, kameran fäst vid hennes sida och bakom henne, och en kamera som står still i världen vid fotens plats, vid en ko och vid en människa; var 0,1 s, och en hel spark bildruta för bildruta. Bladen görs med `python3 -I tools/figures/spark_fart_blad.py fart_bilder` (`blender/cache/spark/fart_bilder/`, bladet till Kim är `blad_kim.png`, 1920 bildpunkter brett).

- **Från stilla** läses sparkarna som förut: foten i marken bredvid plattan, hon skjuter ifrån, benet svingar bakåt, tre till fyra sparkar på tre sekunder.
- **I högsta fart** är sparken ett snabbt tramp: foten ner (0,16 s), två bildrutor i marken, benet ut bakåt och upp på plattan igen. Från kameran som står still i världen ligger foten kvar på samma fläck i de två bildrutorna medan sparkcykeln flyttar sig 25 cm per bildruta. Det ser ut som en spark, men ingen sparkar på riktigt i 54 km/h: farten är Kims val och sparken följer den så gott den kan.
- **Spelets kamera** håller henne mitt i bilden i högsta fart, lite längre bakom än stilla. Hon döljer fortfarande det mesta av sparkcykeln rakt bakifrån.
- **Svängen i högsta fart** lutar 24 grader som cykelns, och i 15 m/s ser det mycket ut; hon glider åt sidan i bilden medan kameran svänger efter, men lämnar den inte.
- **Bromsen** stannar henne från 15 m/s på under en sekund. Hon står rak på plattan hela vägen, ingen tyngd bakåt i kroppen; kameran kommer ikapp och hon växer i bilden.
- **En ko** i vägen: hon saktar in från 14 till under 5 m/s, kon går undan, hon rullar förbi och tar fart igen. **En människa**: samma sak, mannen vänder och går åt sidan, hon passerar nära bakom honom.
- **Det som inte är bra.** Sparken i högsta fart är så kort i marken att den i spelets kamera, bakifrån, knappt syns som en spark; benet ser mest ut att vifta ut åt höger. Lutningen i svängen och den raka kroppen i bromsen är cykelns och är inte ändrade.

### Sett i bildrutor 2026-12-14 (cykelns fart)

Var 0,1 s från sidan och bakifrån (påstigningen, de första sparkarna, sparkar i fart, rullandet, avstigningen) och spelets egen kamera var halv sekund längs färden, för tjejen och för killen; närbilder var 0,05 s av första sparken i 1920 x 1080. Bladen görs med `python3 -I tools/figures/spark_blad.py <körning>`.

- Det läses som en sparkcykel från sidan: hon står upprätt på plattan, sjunker ner på vänster ben, sätter höger fot i marken bredvid plattan, skjuter ifrån och svingar benet bakåt. Ingen bild ser ut som en osynlig cykel: det finns ingen sadel att sitta på och benen går aldrig runt.
- Killen är längre och står mer framåtlutad än tjejen; styret följer hans höft men ryggen är rundad.
- **Det som inte är bra.** I spelets kamera, rakt bakifrån, döljer hon nästan hela sparkcykeln: man ser hjulen under fötterna och benet som sparkar ut åt höger, inte plattan och knappt styret. I en tvär sväng lutar hon 24 grader som på cykeln, och det är mycket för en sparkcykel. I högsta fart är foten i marken 0,09 s och går bakåt högst 4,2 m/s medan marken går 10 m/s, så den glider mot marken; det syns inte i 0,1 s-rutorna men stämmer inte (rättat 2026-12-21, se Foten mot marken). Backar hon (S stilla, 1,3 m/s) står hon på plattan medan sparkcykeln rullar bakåt, ingen fot i marken. Påstigningen är cykelns övertoning: i en till två rutor glider fötterna in på plattan.

## Ljudet

Befintliga ljud, inget nytt och ingen motor: cykelns rullande däck (`bike_roll`, en slinga vars styrka följer farten), hennes eget fotsteg (`step_hero_jog`) varje gång sparkfoten sätts i marken, cykelns klocka (`bike_bell`) på skjutknappen och när någon står i vägen. Cykelns frihjul (tickandet) används inte: en sparkcykel har inget. **Mätt** i domaren: rullandet startat en gång, 26 sparkljud på 26 sparkar, inget av motorcykelns eller bilens ljud och inget frihjul. **Inte prövat**: ingen har lyssnat.

## Öns regler

| Vad | Vad som händer | Hur det är prövat |
|---|---|---|
| Väktaren på Kastellholmsbron | Stoppar sparkcykeln som den stoppar henne, också i högsta fart (**mätt** 2026-12-21, sex gånger från vart och ett av tre lägen i 15 m/s från början: som längst 14,6 m ut på bron, förbi är 19,1 m; till fots som längst 16,1 m). Väktarens kropp är en låda i `obstacles.js`, och sparkcykelns hjul och mitt prövas mot den som mot allt annat i gatan. `vaktare.js` är inte rörd | **Mätt**: med W och Shift i 7 s från samma plats, mitt på bron och 2,4 m åt var sida: till fots kommer hon 12,9 m ut på bron, på sparkcykeln 12,6 m (mitten; framhjulets spets 0,53 m längre), väktarens mitt ligger 15,0 m ut; inget läge med ett hjul i väktaren; väktaren står kvar på sin post |
| Vattnet | Hon kommer inte utanför marken, varken från bron eller från kajen | **Mätt**: tvärs över bron åt båda håll i 4 s, inget läge med mitten eller ett hjul utanför; hela färden 0 lägen utanför |
| Brontosaurierna | Kroppen är en låda i `obstacles.js`: sparkcykeln stannar mot den | **Mätt**: 5 s med gasen i mot en, inget läge i kroppen |
| Gårdens djur | Nytt, se nedan | **Mätt**: en ko, ett får och en höna |
| Folket på ön | Cykelns regel med motorcykelns syn (`PEOPLE_DECEL`): plingar, saktar in i tid, de kliver undan | **Mätt** 2026-12-21 i provet, en människa mött i högsta fart från 34 m: däcket en meter från personen i 2,0 m/s, närmast 0,81 m mellan hjulens linje och personen, personen flyttad som fortast 1,5 m/s. Med cykelns fasta 7 m i 15 m/s: en meter från personen i 10,8 m/s, närmast 0,22 m, personen knuffad i 4,3 m/s |
| Dörrar (köket, ladan, hönshuset) | Cykelns regel: rakt mot en öppen dörr bromsar den, och hon kliver av utanför. Sparkcykeln kommer inte in | **Mätt** vid köksdörren: av med skälet `door`, sparkcykeln 0,3 m utanför |
| Gårdens uppdrag, samtal och minispel | Cykelns regel (`guard`): hon är av i samma bildruta som en scen tar över, och sparkcykeln går inte att ta medan gården äger scenen (`A.farm.owns`). E inom 2,1 m från sparkcykeln tar sparkcykeln; längre bort går E till mormor, djuren och styrlådan som förut (läst i koden: cykelns lyssnare tar E bara när ett fordon erbjuds eller hon åker) | **Mätt** med väktarens skärm (av med skälet `phase`). Gårdens domare går som förut, se Domarna |
| Skymningen (djuren in i ladan) | Djuren följer henne som till fots; vid ladans dörr kliver hon av | **Inte prövat** |
| Färjan | Cykelns regel: inom 5 m från landgången kliver hon av, sparkcykeln stannar på kajen och följer inte med. När hon kommer tillbaka till gården står den hemma igen (regeln ovan) | **Mätt**: av med skälet `ferry`, 6,2 m från landgången, spelet kvar i `play` |
| Dinosaurier och blaster | Inget ändrat: inga jagande dinosaurier och ingen blaster på ön | |

### Gårdens djur

Till fots kliver djuren undan för henne (`farm.js` `_separate`), och hon hålls aldrig. Med sparkcykeln i 10 m/s räcker inte det: den hade gått igenom ett djur som inte hann undan. Därför tre regler (**val**):

1. **Som folk i Gamla stan för motorcykeln** (`spark.js` `_people`): det närmaste djuret rakt fram och inom sparkcykelns bredd får en plingning och kliver åt sidan med 1,5 m/s, och sparkcykeln saktar själv in till 2 m/s närmast djuret. Hur långt fram hon ser djuret följer farten sedan 2026-12-21 (`PEOPLE_DECEL` 8 och `PEOPLE_GAP` 2,6, motorcykelns tal: 7 m upp till 8 m/s, 16,7 m i 15 m/s); förut var det cykelns fasta 7 m.
2. **Vid hjulen** kliver ett djur i sidled ut ur hjulens linje, 12 cm utanför cirklarna (`FARM.RIDE_GAP`, `RIDE_STEP`).
3. **Kan djuret inte kliva undan** (ett staket bakom) hålls sparkcykeln utanför det: djuren är kroppar för den som åker (`farm.js` `bodies`), med hjulens cirklar som för en dinosaurie. Hon kan alltid kliva av.

**Mätt** (domaren med tangenter): en ko (radie 0,9 m) rakt i vägen från 7 m: hon plingar, kon går 2,1 m åt sidan, närmast 1,23 m mellan hjulens linje och kons kropp, förbi på 2,6 s, lägsta fart framför kon 3,2 m/s. Ett får: 2,2 m åt sidan, förbi på 2,3 s. En höna: 2,9 m, 2,4 s. Samma ko utan någonstans att gå (gårdens mark stängd för den i provet): 4 s med gasen i, närmast 0,10 m, kon står kvar, sparkcykeln går inte igenom.

**Mätt i högsta fart 2026-12-21** (provet, djuret mött i 15 m/s från 30 m, grisen från 18 m, djurets eget strövande hållet stilla under provet): hon plingar varje gång, inga dunsar.

| Djur | Närmast mellan hjulens linje och kroppen | Djuret flyttade sig | Farten med däcket en meter från där djuret stod | Med cykelns 7 m i 15 m/s |
|---|---|---|---|---|
| Ko | 1,26 m | 2,2 m | 5,1 m/s | 0,17 m, 1,4 m, 10,6 m/s |
| Häst | 1,25 m | 2,2 m | 6,1 m/s | 0,15 m och en duns, 13,2 m/s |
| Får | 1,23 m | 1,7 m | 9,2 m/s | 0,87 m, 10,0 m/s |
| Gris | 1,26 m | 1,7 m | 9,9 m/s | 0,75 m i cykelns fart |
| Hund | 1,27 m | 1,7 m | 6,5 m/s | 0,52 m |

**Hönan** har ingen fri väg på 14 m där hönorna står (hönsgården), så en höna ställdes på en fri raka (`PROV=hona`, 2026-12-21), på tre platser där gården låter den gå och kliva åt sidan och på en där den inte har någon mark att kliva på:

| Hönan | Närmast mellan hjulens linje och kroppen | Hönan flyttade sig | Farten | Plingade, dunsar |
|---|---|---|---|---|
| Med mark åt sidan, tre platser, 15 m/s | 1,25 till 1,27 m | 1,55 till 1,57 m | från 15,0 ner till 9,6, 7,0 och 7,4 m/s, förbi på 2,0 till 2,3 s | 1, 0 |
| Samma, W från stilla | 1,23 till 1,27 m | 1,53 till 1,57 m | förbi på 3,9 till 4,3 s | 1, 0 |
| Utan mark att kliva på, 15 m/s | 0,10 m, hjulen går inte in i den | 0 m | hon står stilla framför den och kommer inte förbi utan att styra | 2, 0 |

Sparkcykeln går inte igenom hönan (**mätt**). Hönan börjar kliva när hon är 17,7 m bort och står 1,55 m vid sidan när hon är 5,7 m bort (**mätt**, var tionde sekund). **Sett** i fyra bildrutor från en plats på rakan (`blender/cache/spark/fart_hona/blad_hona_fyra.png`): hönan står vid sidan av hennes linje, närmare husväggen, och hon åker förbi med hönan en dryg meter från hjulen. Hon saktar mindre för hönan än för kon (däcket en meter från där hönan stod i 12,3 m/s mot 5,1 för kon): hönan är liten och hinner undan tidigare. Domaren ställer nu en höna på samma sätt när ingen har fri väg.

Uppdragen är inte ändrade. Det som är nytt för dem: ett djur som hon åker mot flyttar sig upp till ett par meter åt sidan, som det gör en bit när hon går in i det.

## Modellen

`blender/spark.py`, byggd med delarna i `blender/cykel.py` och `blender/fordon.py` (`make`), eget arbete utan tredjepartskällor. `web/public/assets/spark.glb`: 95 440 byte, 3 140 trianglar, sex delar (ram med platta, griptejp och bakskärm; stöd; bakhjul; framhjul; gaffel med ytterrör som vrids; innerrör med T-styre, handtag och klocka som glider). Två hjul med 10 cm radie, ingen sadel, inga pedaler, ingen kedja, ingen motor. Lacken är vit i filen och färgas orange i spelet (`SPARK.COLOURS`, 0xe2531a), vald för att synas mot grus och gräs. Punkterna för fötter och händer ligger i filen som cykelns.

## Bildtiden på gården

`VY=gard THROTTLE=4 GPUTID=0` i `web/scripts/fart.mjs`, ensam i platserna (`SLOT_EXCLUSIVE=1`), två körningar av main `3050d82` och två av grenen, växelvis (före, efter, före, efter), last 3,2 till 4,2. Hon står på gårdsplanen 13 m från sparkcykeln, till fots, och kameran panorerar. **Mätt**:

| | Före 1 | Före 2 | Efter 1 | Efter 2 |
|---|---|---|---|---|
| CPU per bildruta, p50 (ms, strypt fyra gånger) | 12,9 | 12,7 | 13,1 | 13,2 |
| CPU p95 | 16,9 | 16,1 | 17,1 | 16,5 |
| `update()` p50 | 1,9 | 1,8 | 1,9 | 2,0 |
| Ritat, p50 | 212 | 208 | 209 | 209 |
| Rutor över 33 ms | 0 | 0 | 0 | 0 |
| En ruta ritad för hand (`serieMs`) | 5,7 | 5,7 | 5,7 | 5,5 |

Medianen är 0,3 till 0,4 ms högre efter (strypt fyra gånger, alltså under 0,1 ms ostrypt), p95 överlappar, det ritade är lika och ingen ruta går över 33 ms. Skillnaden är större än spridningen mellan mina två körningar av samma kod (0,2 och 0,1 ms), men det är två körningar per sida på en delad maskin; jag kan inte säga att kostnaden är noll. Det som tillkommer på gården till fots är den parkerade sparkcykelns bildruta (cykelns kod för en parkerad cykel: platsen, fotavtrycket, E-rutan) och två villkor per djur i `farm.js`. Bildtiden medan hon åker är inte mätt.

## Domarna

`web/scripts/spark_spel.mjs` spelar den som ett barn: från gårdsplanen till fots fram till sparkcykeln, på, över ön till Kastellholmsbron, ut till väktaren, tillbaka, av, bort och tillbaka, på igen; med riktiga tangenter eller fingrar (`PEK=1`), `HJALTE=kille`. Efter färden prövas reglerna en i taget med spelets krokar.

Mot fryst kod genom `web/scripts/domare.sh` (träd `a4eaa55b5dc9`, commit `e979b2b`), slutraderna ordagrant:

| Domare | Kommando | Slutrad |
|---|---|---|
| Sparkcykeln, tangenter | `node scripts/spark_spel.mjs` | "38 av 38 kontroller, 89 s", "ok   inga sidfel" |
| Sparkcykeln, fingrar | `env PEK=1 node scripts/spark_spel.mjs` | "38 av 38 kontroller, 113 s", "ok   inga sidfel" (hönan hade ingen fri väg och prövades inte; knappens ord Plinga är kontrollen som tillkommer) |
| Sparkcykeln, killen | `env HJALTE=kille node scripts/spark_spel.mjs` | "37 av 37 kontroller, 93 s", "ok   inga sidfel" (hönan inte prövad) |
| Cykeln | `node scripts/cykel_spel.mjs` | INTE KÖRD ÄN |
| Motorcykeln | `env FORDON=motorcykel node scripts/fordon_spel.mjs` | INTE KÖRD ÄN |
| Bilen | `env FORDON=bil node scripts/fordon_spel.mjs` | INTE KÖRD ÄN |
| Gården | `node scripts/gard_spel.mjs` | INTE KÖRD ÄN |
| Väktaren | `node scripts/vaktare_spel.mjs` | INTE KÖRD ÄN |
| Skyddsnätet | `EGEN=1 ... node scripts/skyddsnat.mjs --url {URL}` | INTE KÖRD ÄN |

De sex sista stod i kö från 23:42 den 14 december bakom andra agenters mätningar (en ensam `fart.mjs` väntade på en bakning av synligheten, och då startar inget nytt). Raderna fylls i när de har gått.

### Domaren i dubbla farten (2026-12-21)

Kontroller i `web/scripts/spark_spel.mjs` som blev fel i sak när farten blev sparkcykelns egen, och vad de är nu:

| Förut | Nu | Varför |
|---|---|---|
| "farten, svängen och hjälpen är cykelns tal" (24 tal lika cykelns) | "det som följer farten har följt med, resten av svängen och hjälpen är cykelns tal": `ACCEL`, `BRAKE`, `ROLL`, `ROLL_TOUCH` och `GRIP` är minst cykelns gånger kvoten mellan toppfarterna (1,5), och 17 övriga tal är cykelns | Farten är inte cykelns längre. Det som måste följa farten får inte bli kvar på cykelns tal |
| "toppfarten är cykelns" (som mest `BIKE.TOP` gånger 1,1, över 94 procent på rakorna) | "toppfarten är sparkcykelns egen": samma kvoter mot `SPARK.TOP` | Samma mening, eget tal |
| "täta sparkar när hon tar fart, glesare i fart" med trösklarna 9,3 och 9,5 m/s | samma kontroll och samma villkor (minst tre sekunder i fart, 1,4 gånger tätare från stilla), trösklarna 93 och 95 procent av `SPARK.TOP` | Trösklarna var 93 och 95 procent av cykelns toppfart |
| "mätt på en raka: sparkcykeln går som cykeln" (85 m, mot cykeln på Västerlånggatan) | "mätt på en raka: W och Shift ger dubbla sprinten, W ger dubbla joggen": på öns minst branta raka över 110 m, åt båda håll, till fots och på sparkcykeln, tiden mellan 35 och 80 procent av rakan; båda kvoterna mellan 1,9 och 2,1 | Kims ord är måttet. Rakan väljs på nytt för var och en av de fyra, där ingen människa och inget djur är inom 4 m just då. Har hon ändå plingat på någon som kom i vägen mäter färden hur hon saktar in, inte farten: båda hållen åks om på en raka vald på nytt, högst tre gånger, och kontrollen faller om någon fortfarande var i vägen |
| avståndet där boten slutar gasa före en plats (5,2 och 20, cykelns bromsar) | räknat ur sparkcykelns `ROLL_TOUCH` och `BRAKE` | Boten bromsade för sent i 15 m/s |

| "väktaren stoppar sparkcykeln på bron": hon stannar minst en meter före väktarens mitt | "på färden kommer hon inte förbi väktaren, och inte längre ut än en som går längs samma sida": hon är kvar på sparkcykeln, kom aldrig förbi (19,1 m, `postT + narrow`), kom inte längre ut än en som går längs samma sida plus 0,5 m, och väktaren står på sin post | Spelet lovar att ingen kommer förbi väktaren. Metern före dess mitt var ett tal ur cykelns fart: med fingrar i 15 m/s hamnar hon 2,6 m vid sidan av mittlinjen och släpps in till 14,6 m längs väktarens sida, där en som går når 16,1 m. Gångarens räckvidd är ett tal i domaren (`WALKER`): 16,1 m till höger om brons mittlinje, 9,7 m på mittlinjen och till vänster om den, **mätt** 2026-12-21 med provet (`PROV=vaktfot`, sex gångar från vart och ett av fem lägen, W och Shift från sex meter före bron). Gångaren mäts också i samma körning (nio gångar längs samma sida) och höjer gränsen om någon kommer längre än talet, men de nio räcker inte som enda mått: räckvidden kommer i steg (9,7, 14,8, 16,1 m) efter var väktarens huvud är när hon kommer, och i den dömda körningen på trädet `b24996d7a0f3` kom en gångare av nio 16,1 m och de övriga 9,7. Utskriften säger hur långt ut hon kom, var väktarens mitt ligger, vad förbi är, gångarens tal och de nio i körningen, gränsen och vad väktaren visade |
| "fastnade aldrig": ingen stund stilla över 1 s med gasen i | samma gräns, men stunder där det som håller henne är väktaren räknas inte | Väktaren är till för att stoppa henne, se nedan |

Nya kontroller: "foten står still mot marken när den sparkar, från stilla till högsta fart" (under 3 cm), "i högsta fart kommer hon inte förbi väktaren" (15 m/s från början, mitt på bron och 2,4 m åt var sida), "en ko", "ett får" och "en höna i vägen i högsta fart" (hon plingar, djuret hinner undan, inga dunsar; hönan ställs på en fri raka där gården låter den gå, när ingen höna har fri väg där den står), och "i högsta fart åt alla håll: aldrig utanför marken, aldrig genom en vägg, aldrig i en sak" (160 färder om 3 s från ett rutnät över gården och vägen till bron, varje bildruta sedd; en färd slutar när spelet tar henne av vid en dörr eller landgången).

**"Fastnade aldrig" och väktaren** (2026-12-21). Stoppet som fällde kontrollen mot produktionen den 21 december (stilla 1,00 s vid (960,7, 139,5) på bron) är nosen mot en låda i väktarens huvud, som rör sig när den ryter och inte är stämplad i navet: boten styr rakt tillbaka genom den, hon kryper 0,06 till 0,1 m/s och vrider sig fri efter 0,07 till 2,35 s beroende på var i rytandet väktaren är. Det beror inte på farten och finns på `main`, och kontrollen låg på gränsen i varje körning (0,90 till 1,00 s). Kontrollen räknade alltså väktarens stopp som att hon fastnat.

Gränsen på 1 s är orörd. En stund stilla räknas inte när allt detta gäller, och annars som förut:

- hon är på bron mellan landfästet och där man är förbi väktaren (0 till 19,1 m ut),
- väktaren står på sin post och vägen är stängd,
- det fordonet står mot är väktarens egen kropp och inget annat. Fordonet säger inte själv vad det stöter mot (`stats.bumps` räknar bara), så domaren frågar sakerna i gatan på samma sätt som `bike.js` gör (`held()` i domaren): närmaste sak rakt fram inom det ett stillastående fordon ser (2,13 m) är en låda med ägaren `vaktare` och ingen vägg är närmare, eller bara väktarens lådor ligger mot hjulen; ingen annan sak ligger mot hjulen.

Utskriften säger hur många stunder som togs undan, varför och var, och var de räknade stoppen var och mot vad. Raden om en stund stilla i loggen säger vad som står vid framhjulet och vilket av villkoren som avgjorde.

**Visat med en körning** (`env HINDER=sak,vaktare node scripts/spark_spel.mjs`, bara för att visa vad kontrollen räknar): `vaktare` låter henne trycka på mot väktaren med gasen i sex sekunder till, `sak` ställer en låda utan ägare bland spelets saker tvärs över hennes väg en gång på vägen hem, långt från väktaren. Utfallet: "FEL  fastnade aldrig  1 gånger stilla över 1 s med gasen i (vid (1006.98, 46.16) mot prov:hinder), längsta stund stilla 1.00 s, dunsar 2; undantagna: 5 stunder där det som höll henne var väktaren", de fem vid 8,8 till 9,0 m ut på bron med väktarens låda 0,45 m framför däcket. Ett stopp mot något annat än väktaren fäller alltså kontrollen som förut.

Domarnas slutrader mot fryst kod genom `web/scripts/domare.sh` står i grenens läge överst i `TODO.md`.

## Egna val som går att ändra

| Val | Ratt |
|---|---|
| Vilken knapp som ger vilken dubbel fart: W dubbla joggen, W och Shift dubbla sprinten | `SPARK.CRUISE`, `SPARK.TOP` |
| Det som följer farten tar lika många sekunder som på cykeln | `ACCEL`, `BRAKE`, `ROLL`, `GRIP` i `SPARK` |
| Med fingrar stannar den på 16 till 18 m när tummen släpper | `ROLL_TOUCH` |
| Hon ser djur och folk så långt fram som motorcykeln ser folk | `PEOPLE_DECEL`, `PEOPLE_GAP`, `PEOPLE_BRAKE` |
| Backarna ger och tar som på cykeln (13,5 uppför 3,9 procent, högst 16,5 nerför) | skriv `HILL` i `SPARK` |
| Platsen: vid väggen intill köksdörren, inte mitt på gårdsplanen | `SPARK.HOME` |
| Färgen orange | `SPARK.COLOURS` |
| Hon sparkar med höger ben | fast i koden (`_kick`, `_pose`) |
| Sparkarnas takt och längd | `KICK_*` |
| Styrets höjd | `BAR_OVER_HIP` |
| Ingen spark i sväng över 10 grader | `KICK_LEAN` |
| Lutningen i sväng är cykelns (24 grader) | skriv `LEAN_MAX` i `SPARK` |
| Djuren kliver undan och får en plingning | `spark.js` `_people`, `FARM.RIDE_GAP`, `RIDE_STEP` |
| Den följer inte med på färjan | cykelns regel i `update.js` `noRide` |
| Knappens ord: Åk, Kliv av, Plinga | `WORD_ON`, `WORD_OFF`, `FIRE_WORD` |

## Inte prövat

- Ingen iPad, ingen Safari, inget barn. Fingrarna är Chromes pekhändelser i iPad-storlek.
- Ingen har lyssnat på ljudet.
- Kastellholmen själv: backarna, kanonerna, vraket och de tre äventyren med sparkcykeln. Väktaren släpper inte över den i domaren, så ingen körning har åkt där.
- Skymningen och de sju gårdsuppdragen spelade med sparkcykeln mellan platserna. Gårdens domare går till fots.
- Flera djur på en gång; ett djur mellan sparkcykeln och ett staket i en verklig hage (provet stänger marken konstgjort). Hunden, grisen och hästen är prövade i högsta fart i provet 2026-12-21, inte i domaren. Hönan är prövad på en raka dit provet ställde den, inte i hönsgården, där sparkcykeln inte har 14 m fri väg.
- Ladans och hönshusets dörrar (köksdörren är prövad; regeln är densamma).
- Svanödlan vid färjan och bryggans grind med sparkcykeln.
- Dubbla farten med ett barn vid en iPad: om 15 m/s går att styra med tummen på öns smala vägar. Domarens bot kör den, ingen människa har gjort det.
- **Bildtiden på Skeppsholmen med sparkcykeln i fart är inte mätt mot `main`.** Datorn gick på batteri den 21 december, och bildtid mäts inte på batteri. `web/scripts/fart.mjs` har fått vyn `sparkraka` för det (bara när den nämns i `VY`): boten åker sparkcykeln i högsta fart fram och tillbaka på öns längsta raka (151 m längs z = -30 förbi gården) i `SLINGA_SEK` sekunder, och bildrutorna mäts medan hon åker. Vyn är provkörd på batteri bara för att se att hon åker (det gör hon), talen därifrån används inte. Kommandot, på nätström, ensam i platserna, två gånger per sida och växelvis (före, efter, före, efter), med grenens skript mot en testserver ur `main` och en ur grenen:

  ```
  cd web && SLOT_EXCLUSIVE=1 zsh scripts/slot.sh env URL=http://127.0.0.1:<port> VY=sparkraka THROTTLE=4 SLINGA_SEK=24 GPUTID=0 TAG=spark_fore node scripts/fart.mjs
  ```

  (`TAG=spark_efter` mot grenens server.) Jämför raden `sparkraka`: CPU per bildruta p50 och p95, `update()` p50, ritat p50 och rutor över 33 ms, som i tabellen under Bildtiden på gården.
- Strömningen på ett riktigt nät.
