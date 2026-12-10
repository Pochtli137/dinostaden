# Flerspelare

Upp till fyra barn i samma Gamla stan: ett är värd och spelar spelet som vanligt, upp till tre går med som gäster med en rumskod. Grenen `claude/affectionate-brahmagupta-u1qbpz`, påbörjad 2026-12-10. Av som standard: ingenting av det här finns för en spelare förrän adressen har `?flerspelare=1`.

Läget står sist i dokumentet, under **Stegen**.

## Besluten

- **En värd äger allt.** Värdens enhet äger världen, simuleringen och sparningen och kör spelet precis som i dag. Gästerna kör ingen spellogik: de skickar sina steg och sina skott och ritar det värden skickar.
- **Gästerna är biroller.** De har ingen egen sparning, inga egna uppdrag och ingen egen berättelse; de ser och hör värdens.
- **Nära värden.** En gäst hålls inom ungefär 60 m från värden och sätts tillbaka om hon går längre, så världen strömmar bara runt värden.
- **Fångad gäst** dyker upp bredvid värden efter några sekunder; rundan tar bara slut om värden fångas.
- **Stjärnan** kan hittas av vem som helst och räknas för värden.
- **Dinosauriernas tak växer inte** med fler spelare (6 nära, 8 på ön).
- **Tjej eller kille**, och en jackfärg och ett namn ur en fast lista skiljer gästerna åt.
- **Barn spelar det här:** bara rumskoder, ingen matchning med okända, ingen fritext mellan enheterna. Ingenting ett barn skriver skickas till en annan enhet; rumskoden är det enda som skrivs.
- **Av som standard.** `?flerspelare=1` slår på det. Utan växeln är spelet oförändrat, och med växeln är spelet oförändrat för en värd utan gäster.

## Spela

1. Båda öppnar spelet med `?flerspelare=1`. På titeln finns då en rad till: **Bjud in kompisar** och ett fält för en **rumskod** med **Gå med**.
2. Värden trycker Bjud in kompisar. Knappen visar koden (fem tecken, till exempel `RUMSKOD: K7TQ4`), och värden börjar spela som vanligt. Rummet tar emot gäster i tio minuter; ett nytt tryck (på titeln eller i pausen) förlänger tiden eller ger en ny kod.
3. Gästen väljer tjej eller kille, skriver koden och trycker Gå med. Hon väntar på titeln tills värden är inne i spelet och kommer då in bredvid värden.
4. Överst på skärmen står rummets rad: hos värden koden och hur många som är med, hos gästen vem hon är ("Du är Räven").

| Plats | Namn | Jacka |
|---|---|---|
| 0 | Värden | som vanligt |
| 1 | Räven | orange |
| 2 | Ugglan | blå |
| 3 | Grodan | grön |

Namnen står över huvudet på de andra barnen inom 45 m, genom väggar (så att man hittar varandra).

Stänger en gäst sidan försvinner hon hos de andra ("Räven gick hem"), genast när sidan hinner säga till och annars efter tolv tysta sekunder. Stänger värden sidan får gästerna en skärm med **Till början**. Båda sidor skickar ett ord i sekunden på väggklockan också när spelet står still (paus, titel, en scen), så bara en enhet som verkligen är borta blir tyst.

### Växlar

| Växel | Vad |
|---|---|
| `?flerspelare=1` | Slår på flerspelare |
| `?rum=<adress>` | En annan adress för rumskoderna än `/api/rum` (till exempel den fristående stubben) |
| `?stun=0` | Inga STUN-servrar (två sidor på samma maskin: domaren) |

## Transporten

**Speldatan går direkt mellan enheterna** över WebRTC:s datakanaler, en anslutning per gäst till värden (gästerna har ingen anslutning till varandra; värden skickar vidare). Två kanaler per anslutning (`web/src/net/peer.js`):

- `r`: i ordning och omsänd tills den är framme. Det som inte får tappas: hälsningen, flytten tillbaka, skott och händelser.
- `u`: utan omsändning och utan ordning. Lägena, där ett sent meddelande inte är värt något.

Fria publika STUN-servrar (Googles och Cloudflares) och **ingen TURN-relä** än. Det betyder att två enheter bakom stränga nät (symmetrisk NAT: en del mobilnät, skolnät och företagsnät) inte når varandra. Gästen får då veta "Det gick inte att nå värden. Är ni på samma nät?" (när ICE ger upp, vanligen efter 15 till 30 s, senast efter 45). Hemma på samma wifi och mellan vanliga hemmanät ska det gå; det är inte mätt.

**Rumskoden** är handslaget: gästens erbjudande (SDP) och värdens svar byts genom en liten funktion med ett nyckel-värde-lager. Hela erbjudandet och hela svaret går i ett stycke var (ingen "trickle": ICE-kandidaterna samlas först, högst 2,5 s). Efter handslaget används funktionen inte mer av den gästen; värden frågar den varannan sekund så länge rummet är öppet.

| Anrop (POST `/api/rum`, JSON) | Svar | Vem |
|---|---|---|
| `{ op: 'create' }` | `{ code, key }` | värden öppnar ett rum |
| `{ op: 'offers', code, key, seats }` | `{ offers: [{ id, sdp, hero }] }` | värden frågar efter gäster, och säger hur många platser som är kvar |
| `{ op: 'answer', code, key, id, sdp }` | `{ ok }` | värden svarar en gäst |
| `{ op: 'join', code, sdp, hero }` | `{ id }`, eller fel `none` (ingen sådan kod) eller `full` | gästen knackar |
| `{ op: 'wait', code, id }` | `{ sdp }` eller `{}` | gästen hämtar sitt svar |
| `{ op: 'close', code, key }` | `{ ok }` | värden stänger |

Koden är fem tecken ur `BCDFGHJKMNPQRSTVWXZ23456789` (inga vokaler, så inga ord; inga av 0 O 1 I L). `key` är värdens hemlighet: utan den går rummets erbjudanden inte att läsa. Ett rum lever 600 s efter värdens senaste fråga, ett erbjudande 90 s. Ingenting annat lagras: inga namn, ingen lista över rum, ingen text från en spelare utom erbjudandet och `tjej` eller `kille`.

Logiken ligger i `web/api/_rum.js` och tar lagret som argument (`get`, `set`, `del`, `push`, `list`). Två lager finns:

- **Hemma och i testerna:** ett lager i minnet. Dev-servern och testservern svarar själva på `/api/rum` (`web/scripts/rum_stub.mjs` som Vite-plugin), bara på 127.0.0.1. Fristående: `node scripts/rum_stub.mjs 5196` och `?rum=http://127.0.0.1:5196/api/rum`.
- **På Vercel:** `web/api/rum.js`, mot projektets nyckel-värde-lager (Upstash Redis ur Vercels Marketplace) över dess REST-gränssnitt, utan paket.

Spelet talar med handslaget genom `web/src/net/signal.js` (`HttpSignal`, de sex anropen). En annan bärare (till exempel Supabase Realtime eller en egen server) behöver bara samma sex metoder.

### Före live

Funktionen är skriven men **inte deployad och aldrig körd mot ett riktigt lager**. Det här ska göras på Vercel innan flerspelare fungerar utanför den egna maskinen:

1. **Ett eget projekt för grenen** (så att https://dinostaden.vercel.app inte rörs): `VERCEL_PROJECT=dinostaden-multiplayer FLERSPELARE=1 web/scripts/deploy.sh`. `VERCEL_PROJECT` väljer projektet (standard `dinostaden`, som förut); `FLERSPELARE=1` lägger med `api/rum.js`, `api/_rum.js` och en `package.json` med `"type": "module"`. Utan `FLERSPELARE=1` är deployen det statiska spelet som förut.
2. **Ett nyckel-värde-lager kopplat till projektet:** i Vercels Storage (Marketplace) lägga till Upstash Redis (`vercel integration add upstash/upstash-kv`) och koppla det till projektet. Då sätts miljövariablerna som funktionen läser: `KV_REST_API_URL` och `KV_REST_API_TOKEN` (eller `UPSTASH_REDIS_REST_URL` och `UPSTASH_REDIS_REST_TOKEN`). Utan dem svarar funktionen 503 och titeln säger "Det gick inte att öppna ett rum just nu."
3. **Deploya om** efter att lagret kopplats (miljövariabler gäller först nästa deploy).
4. **Prova** med två enheter på `https://<projektet>.vercel.app/?flerspelare=1`, först på samma wifi, sedan en på mobilnät.

Det som inte är avgjort där: om Vercel bygger `api/rum.js` ur en deploy som annars är färdigbyggda statiska filer (den görs med `vercel deploy` av en katalog utan byggsteg; funktioner i `api/` ska plockas upp ändå, men det är inte prövat), och gratisnivåns gränser. En värd med öppet rum gör ett anrop varannan sekund (300 på tio minuter), och varje anrop är två till åtta Redis-kommandon.

## Vem bestämmer vad

| Sak | Bestäms av | Hur gästen ser det |
|---|---|---|
| Gästens egna steg | gästen, mot sin egen enhets väggar | genast, utan att vänta på värden |
| Var gästen får vara | värden: fortare än 14 m/s sedan förra meddelandet, eller längre än 60 m från värden, och hon flyttas (`warp`) | "Håll dig nära värden" |
| De andra barnen | värden skickar allas lägen 10 gånger per sekund | ritas 150 ms efter, mellan de två meddelanden som ligger på var sida om det ögonblicket |
| Kvällen (ljuset) och hotet (musiken) | värden | följer med lägena |
| Dinosaurierna | värden simulerar dem; varje djur är efter ett av barnen (det närmaste den ser, annars det närmaste; den den redan är efter behåller dess öga tills ett annat barn är klart närmare, omprövat var halv sekund) | kroppar ur poolen, ställda och poserade efter värdens rader, ritade 150 ms efter som barnen; djurens läten skickas med |
| Ett skott | gästen skickar att hon sköt, på vilket djur och åt vilket håll; värden gör skottet från hennes figur (högst vart 0,22 s, djuret måste leva, vara inom 44 m och i fri sikt därifrån värden har henne) och träffen räknas när pilen kommer fram hos värden | gästens egen pil ritas genast hos henne (och flyger mot det hon låst på); om den träffade syns på djuret |
| Var ett djur får komma eller försvinna | värden: aldrig inom 15 m från ett annat barn eller i dess fria sikt inom 60 m (regissörens ankomster, öns zoner, djur som springer sin väg) | |
| Taken | värdens, oförändrade: 6 nära henne, 8 på ön | |

## Koden

| Fil | Vad |
|---|---|
| `web/src/net/signal.js` | Handslaget som spelet ser det: sex anrop |
| `web/src/net/peer.js` | En WebRTC-anslutning som en länk med två kanaler |
| `web/api/_rum.js`, `web/api/rum.js` | Rumskodernas logik och Vercel-funktionen |
| `web/scripts/rum_stub.mjs` | Den lokala ersättaren, som Vite-plugin och fristående |
| `web/src/game/multi.js` | Sessionen på båda sidor: rummet, platserna, meddelandena, titelns rad, namnen; rattarna i `MULTI` överst |
| `web/src/game/avatar.js` | De andra barnen: en kopia av tjejen eller killen med jackfärg och namn, ritad mellan meddelandena |
| `web/src/game/guest.js` | Gästens bildruta: egna steg, kamera, strömning, ljus och ljud, ingenting av spelet |
| `web/src/hero.js` `puppet()` | En hjälte ställd och poserad efter det som skickats |
| `web/scripts/flerspelare_spel.mjs` | Domaren |

I spelets lager (`docs/kod.md`) ligger `avatar.js`, `multi.js` och `guest.js` mellan `touch.js` och `update.js`. `update.js` gör två saker för flerspelare: en gäst (`G.guest`, satt av `round.js` `startGuest`) får `guestUpdate(dt)` i stället för spelets bildruta, och en värd med öppet rum får `hostFrame(dt)` sist i sin. Utan rum körs ingen av dem.

## Domaren

```
cd web && npx vite --config src/tests/vite.test.config.mjs --port 5195
node scripts/flerspelare_spel.mjs                    # värd och en gäst
GASTER=3 node scripts/flerspelare_spel.mjs           # värd och tre gäster (Macen: en sida är 3 till 4 GB)
DINO_LADD=4 DINO_VY=320x180 node scripts/flerspelare_spel.mjs   # utan grafikkort (docs/kod.md)
MDNS=1 node scripts/flerspelare_spel.mjs             # med Chromes gömda lokala adresser på, som en riktig webbläsare
RITA=1 node scripts/flerspelare_spel.mjs             # sidorna ritar varje bildruta, som när man spelar
```

En webbläsarkörning med värdens sida och gästernas sidor mot testservern, hela spelet i varje, anslutna med riktig WebRTC genom stubben. Sidorna går i realtid, var och en på sin klocka; kontrollerna väntar på det som ska hända och räknar inte bildrutor.

Sidorna **ritar inte** om man inte ber om det (`?rita=0`, testkroken `__game.drawing()`): spelet går i realtid i skärmens takt och en bild ritas bara när domaren tar en. Där processorn ritar fick tre ritande sidor under en bildruta i sekunden var och tappade varandra; utan ritning är fyra sidor vid titeln på 21 s och hela domaren går på två minuter. `RITA=1` ritar som vanligt (en gäst går i behållaren, 34 av 34 den 2026-12-10). Först prövas rumskodernas logik utan webbläsare (kod, fel kod, nyckel, fullt, skräp, utgången tid, stängt).

Domaren stänger av Chromes gömmande av lokala adresser bakom mDNS-namn (`--disable-features=WebRtcHideLocalIpsWithMdns`): i molnbehållaren gick namnen inte att slå upp ungefär varannan gång, och domaren bedömer spelet, inte nätet. `MDNS=1` låter det vara på. Mellan riktiga enheter på samma wifi sköter systemets mDNS det; det är inte prövat här.

**Bildtider säger ingenting i en molnbehållare** (processorn ritar, en bildruta i 320 × 180 tar 0,1 till 0,3 s). Hur mjukt de andra barnen rör sig, och vad tre gäster kostar i bildtid hos värden, ska mätas på Macen (`FART=1` skriver hur många bildrutor gästen såg).

## Stegen

| Steg | Vad | Läge |
|---|---|---|
| 0 | Skyddsnätet går utan grafikkort (`docs/kod.md`) | klart 2026-12-10 |
| 1 | Gästerna syns och rör sig i värdens värld; ingenting reagerar på dem | klart 2026-12-10 |
| 2 | Regissören och dinosaurierna hanterar en lista av barn; gästernas blaster fungerar, träffarna avgörs hos värden | klart 2026-12-10 |
| 3 | Dörrar, gömställen, att bli fångad, stjärnan | inte påbörjat |
| 4 | Färjan och gården, sedan fordonen, sedan sidouppdragen ett i taget | inte påbörjat |

### Steg 1 (2026-12-10)

**Byggt:** rummet och koden, anslutningen, platserna med namn och jackfärg, titelns rad och rummets rad, gästens start bredvid värden, gästens egen bildruta, de andra barnen ritade mellan meddelandena, kopplet (60 m) och fartkontrollen (14 m/s), kvällens ljus, att gå hem och att tappa värden.

**Vad gästen ser och inte ser än:** värdens stad och de andra barnen. Inga dinosaurier, inget folk på gatorna, inga uppdrag, ingen stjärna, inga dörrar som går att stänga (R gör ingenting hos en gäst), inga fordon att ta. Sidouppdragens personer och färjan står stilla där gästens enhet ställde dem vid starten. Skjuter gästen händer ingenting (steg 2). Hos värden är gästerna bara figurer: ingenting ser dem, jagar dem eller knuffas av dem.

**Värden och gästerna måste vara i Gamla stan.** Tar värden färjan står gästerna kvar utan värld att följa; det är steg 4.

**Domaren:** `flerspelare_spel.mjs` i molnbehållaren (`DINO_LADD=4 DINO_VY=320x180`): värd och en gäst 34 av 34, två gäster 39 av 39, tre gäster 41 av 41, inga sidfel. Det den prövar: rumskodernas logik (12 kontroller), att titeln utan växeln inte har något av det, rummet på titeln, fel kod, gäster som ansluter medan värden står på titeln och väntar, in bredvid värden, plats, namn och jackfärg, att gästen inte har uppdrag, sparande eller egna djur, att var och en ser de andra där de står, att gästens egna steg ritas i första bildrutan hos henne själv, att värden ser gästen springa och stanna (inom 0,6 m), att gästen ser värden röra sig i fler lägen än meddelanden och utan hopp, att en gäst som hoppar 90 m sätts tillbaka, att gästerna flyttas till värden när hon går långt, att en gäst som stänger sidan försvinner, och att värden spelar vidare med sina uppdrag.

**Fel som domaren hittade och som är rättade:**
- En gäst förklarade värden förlorad efter tolv "tysta" sekunder när det var hennes egen enhet som stått still (delarna och kamerans väggar byggs runt en gäst som just kommit in): tystnaden räknades i bildrutan, före de köade meddelandena. Den räknas nu en gång i sekunden i steg om högst 1,5 s.
- Värden svarade samma erbjudande två gånger (rummet lämnar ut det tills svaret är inne).
- Anslutningens klocka (20 s) började vid erbjudandet och hann gå ut hos en enhet som ritade så långsamt att svaret kom 17 s sent. Den börjar nu när båda beskrivningarna är satta och är 45 s.
- En förlorad värd släppte musen, vilket pausade gästens spel bakom skärmen. Gästens spel går nu i ett eget slutläge.
- Chromes mDNS-namn för lokala adresser gick inte att slå upp i behållaren ungefär varannan gång; domaren stänger av gömmandet (se Domaren). Det är behållarens nät, inte spelet, men det är inte prövat på riktigt nät.

**Overifierat:**
- Ingenting är prövat mellan två riktiga enheter, på riktigt nät, på iPad eller i Safari. Allt ovan är två sidor i samma huvudlösa Chrome på en maskin.
- Vercel-funktionen är inte deployad och inte körd mot ett riktigt lager (se Före live).
- Bildtiden hos värden med gäster, och hur mjukt gästerna rör sig, är inte mätt: i behållaren går spelet i 2 till 3 bildrutor per sekund när det ritar. Varje gäst är en skinnad figur till hos värden.
- Med ritningen på (`RITA=1`) är bara en gäst körd i behållaren; två och tre gäster är körda utan ritning.
- Namnen över huvudet är DOM-element och ligger över allt, också över en vägg mellan barnen. Det är avsikten (man hittar varandra), men ingen har sett om det stör.
- En värd som pausar: gästerna går vidare men ser alla andra stå still tills värden fortsätter. Ingen skylt säger varför.
- Jackfärgen är en ton över den vanliga jackans textur; hur den ser ut på killen och tjejen i dagsljus och kväll har bara setts i en bild på 320 × 180.

### Steg 2 (2026-12-10)

**Byggt:**
- **Djuren väljer barn.** Med gäster inne pekar `multi.js` `hostPrey` om bildrutans `ctx` för varje djur: `ctx.hero` är barnet djuret är efter, med det barnets avståndsfält, gömställe och skada. Koden i `dinos.js` är orörd; den har alltid jagat `ctx.hero`. Ensam körs ingenting av det och `ctx.hero` är hon.
- **Avståndsfält per barn.** `animals.js` `updateFields()` är nu `fieldsFor(F, hero, owner, mine)` med hennes tillstånd (`G`) som förut; varje gäst har ett eget `F` hos värden, och en gästs fält räknas en bildruta i taget i tur och ordning (värdens som förut, varje bildruta).
- **Regissören** får de andra barnen i `ctx.others` och räknar dem i `_seen`: ingenting kommer eller tas bort där ett barn ser det. Takten och taken följer värden ensam. Öns zoner och djur som springer sin väg frågar samma sak (`animals.js` `othersSee`).
- **Skotten.** `combat.js` `foamShot(hero, mål, riktning)` är det gamla `shootFoam` med vem som skjuter som argument. Värdens eget skott går samma väg som förut. En gästs skott görs hos värden från hennes figur; träffen, djurets flykt, regissörens och uppdragens anteckningar är värdens. Varje skott visas hos de andra (pilen, ljudet, figurens rekyl).
- **Gästen ser djuren:** `dinos.js` `puppet()`, och de ligger i gästens `W.dinos`, så hennes låsning, hennes kamera och hennes kropp behandlar dem som djur.
- **Gästen hör djuren:** det värdens ljudmotor spelar av djurens läten (inte stegen, de kommer ur figurerna på varje enhet) skickas med lägena.

**Inte än:** ett bett på en gäst gör ingenting (steg 3: att bli fångad); en gäst kan inte gömma sig för djuren (de ser henne som om hon stod upp på gatan). Barnen går igenom varandra. Med `?vapen=pistol` gör gästernas skott ingenting.

**Domaren** (`STEG=2`, i behållaren): en gäst 50 av 50, två gäster 55 av 55, inga sidfel. Nytt i den: en raptor ställs ut närmare gästen än värden och jagar gästen; gästen ser den komma springande (inom 4 m från där värden har den) och hör den; den biter gästen och värden tar ingen skada; gästen vänder sig, låser och skjuter, träffen loggas hos värden med gästens plats och raptorn ger sig av hos båda; värden ser gästens pil; en raptor närmare värden jagar värden; värdens skott syns och hörs hos gästen; när djuren tas bort hos värden försvinner de hos gästen.

**Overifierat:**
- Att ankomster och zoner håller sig borta från gästerna är inte prövat av domaren (regeln är skriven, inget prov ställer en gäst vid en zon).
- T. rex (två pilar), triceratops anfall och inbrotten i husen är inte prövade mot en gäst. Ett djur som bryter sig in efter värden bryr sig inte om gäster i huset.
- Ett djur som valt en gäst följer gästens fält, som räknas om högst var 0,3 s och en gäst per bildruta; med tre gäster och åtta djur är kostnaden hos värden inte mätt.
- Musiken hos gästen följer värdens hot, inte hur nära djuren är gästen själv.
