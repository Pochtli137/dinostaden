# Dinostaden

Webbspel i Three.js och Blender. Man väljer en 15-årig tjej eller kille och blir jagad av dinosaurier i Gamla stan i Stockholm, går in i hus, skjuter skumpilar med en leksaksblaster och letar efter en guldstjärna på verkliga platser. Man hjälper människorna i Gamla stan: tolv sidouppdrag med minispel är huvudlinjen (kvällens fem uppdrag finns bakom `?uppdrag=kvall`), sedan färjan till Kims gård på Skeppsholmen med sju uppdrag till. Spelas mest av barn, troligen på iPad. Live på https://dinostaden.vercel.app.

Läget och nästa steg står i `TODO.md`. Läs dess första avsnitt, inte hela filen.

## Kims beslut som gäller

- Gamla stan på riktigt, med högsta trohet; rutnätsstaden är ersatt (2026-10-28). Gömställen och stjärnans platser är verkliga platser.
- 3D som känns premium, Blender används, lokalt först och sedan Vercel.
- Inga vapen (2026-11-21): leksaksblaster med skumpilar, en träffad dinosaurie springer bort för gott, ingen dör. `?vapen=pistol` ger den gamla pistolen.
- Hjältarna är vanliga 15-åringar, inte heroiska; löpningen är ett barns (ICO) och farterna sänks inte.
- Många dinosaurier, som i första versionen av Gamla stan (Kim 2027-01-02: "vi behöver fler dinosar. ha så många som vi hade i ursprungsversionen av spelet. samma spelmekanik som nu dock."): högst 24 nära henne och 32 på ön, en jakt var 15:e till 5:e sekund, raptorer i grupper om 2 till 5. Spelmekaniken är dagens och orörd: farterna, betten, blastern, hälsan och att de hålls borta i ett sidouppdrag. Förut få och lätt (2026-11-22: 4 och 5) och hälften fler (2026-12-06: 6 och 8); `?dinos=fa` ger de talen. Se `docs/regi.md`. Barnen skjuter (Kim 2027-01-02: "alla barn kommer skjuta"): ett barn som inte skjuter är inget fall att bygga om regler för, och regeln att ingen ger ett uppdrag medan något jagar inom 40 m står kvar.
- Dubbelt så mycket folk på gator och torg i Gamla stan (2026-12-06, `docs/slice-folk.md`).
- Bilar på bilgatorna i Gamla stan (Kim 2027-01-02: "och vi behöver bilar på de bilgatorna i gamla stan."): trafikens bilar går utan växel på Skeppsbron, Slottsbacken, Munkbroleden och vid Slussen, högst sex nära henne, och de stannar för allt. Cyklisterna och fordonen att ta överallt ligger kvar bakom `?trafik=1` tills Kim har sett dem; `?trafik=0` stänger av (`docs/innerstad-trafik.md`).
- Ingen dimma, någonstans (2026-11-22).
- Blastern hålls nere tills hon skjuter.
- Berättelsen med mormor och telefonen: ja (2026-11-22, `docs/berattelse.md`).
- Färjan till Skeppsholmen går hela tiden efter tidtabell, från första uppdraget, inget låses upp (2026-12-06; förut först efter de fem uppdragen).
- Sidouppdragen: tolv i Gamla stan och fyra på Kastellholmen (förut stod här tio, som var beställningen 2026-11-22), inga vapen, varje slutar med en sann bit historia och ett vykort (`docs/sidouppdrag.md`).
- Sidouppdragen i Gamla stan är spelets huvudlinje (Kim 2026-12-29: "hmm, vi behöver göra om lite grundläggande story. från första början tänker jag att man ska göra uppdrag som handlar om att hjälpa människorna i gamla stan." och "låt oss ta bort alla uppdrag förutom sidouppdragen i gamla stan. spelet handlar om att lösa sidouppdragen, dom blir istället main quest. båten till skeppsholmen går dock hela tiden. när man klarat 5 uppdrag så messar mormor och säger att nu kan du komma. vad tror du om det? man behöver dock promptas att gå på nästa uppdrag så fort man löst ett så att man vet vad man ska göra. första sidouppdraget ska vara prästen då det är nära stortorget där spelet börjar."). Efter varje klarat säger personen vem som behöver hjälp härnäst, och målraden och pappersspåret pekar dit. Kvällens fem är avstängda, inte rivna: `?uppdrag=kvall`. Allt i `docs/hjalpen.md`.
- De hon hjälpt står på kajen och vinkar när färjan går, och dinosaurierna kommer hela tiden utanför ett sidouppdrag (Kim 2026-12-29: "bygg den större versionen. japp dinosarna är på hela tiden."). Farterna är orörda; taken var då 6 nära och 8 på ön och är 24 och 32 sedan 2027-01-02.
- Ingen flygning över riktiga Stockholm; innerstaden väntar. Kim beställde 2026-12-26 flygturen från Kastellets topp ("det ska finnas ett uppdrag som är att man flyger med en flygödla från kastellholmens fästnings topp"): den håller sig över de två öarna Skeppsholmen och Kastellholmen och det närmaste vattnet (`docs/kastellholmen.md` D). Kim 2026-12-27, om vad som får ett barn att flyga en fjärde gång: "att hon blir anfallen av dinosar i luften och kan landa på hustak i gamla stan och där uppe är det fler uppdrag." Det finns som ett prov bakom växeln `?takflyg=1` (`docs/takflyg.md`): flygningen når Gamla stan, flygödlor anfaller i luften, hon landar och går på taken och hämtar en stjärna där. Utan växeln gäller regeln som förut, tills Kim har sett provet och sagt sitt.
- Hela Stockholms innerstad byggs (2027-01-01: "bygg hela stockholms innerstad. dinosar, människor och bilar och cyklar. vi återkommer till storyn och minigames i relation till det utbyggget."): en strömmad värld utan uppdrag, bakom `?varld=1` tills Kim sett provet (`docs/innerstaden.md`; förut "innerstaden väntar").
- Inga jagande dinosaurier på Skeppsholmen (2026-12-06; förut inga alls, 2026-11-30): Skymningen är bara djuren in i ladan. Tre brontosaurier betar fridfullt ur träden på ön, jagar ingen och kan inte skadas (`docs/skeppsholmen.md`).
- Dinosaurier per ö (2026-12-06; förut 2026-12-01): på Skeppsholmen bara de betande brontosaurierna, inte på gården bland djuren; över färjan fyra flygödlor som bara flyger förbi i en lös flock, en av dem sätter sig på relingen en stund (Kim 2026-12-13; förut en); på Kastellholmen en stor flygödla som sitter hopfälld på Kastellets trapptorn och bär henne i äventyret Flygturen (Kim 2026-12-26; den jagar ingen), och dessutom medan äventyret Larmet på Kastellet pågår, och då som figurer i dess scener, aldrig jagande; och i vattnet vid vraket medan dyket i Vraket utan namn pågår (Kim 2026-12-14: "i vattnet finns dinosar"), tre raptorer som paddlar i ytan och en havsödla, bara i dykets egen scen och aldrig på land: når något henne blir bilden svart och hon står på kajen igen, ingen dör (`docs/kastellholmen.md` Dyket). Ingen blaster på Skeppsholmen.
- En röd väktarödla med fenor på ryggen, 2,25 gånger Gamla stans tyrannosaurie (20,7 m lång), ligger längs Kastellholmsbron med huvudet mot den som kommer (2026-12-11; röd, större och vänd mot en 2026-12-14: "den röda ödlan ska vara 50% större än t-rex"; storleken 2026-12-20: "2.25 gånger större"; `?vaktskala=1.5` ger den förra storleken, för jämförelse): ingen kommer över till Kastellholmen förrän spelaren programmerat om den i spelet. Spelet tillåter att man programmerar om spelet: väktarens beteende är ett program som spelet kör och som ändras i en styrlåda vid bron (`docs/vaktare.md`). Den jagar ingen.
- Allt är spelbart utan att mormors uppdrag är klara (2026-12-14: "jag vill att alla saker ska vara spelbara innan man klarat alla mormors"): Kastellholmens tre äventyr (fyra med Flygturen sedan 2026-12-26) finns från början, alla på en gång och i vilken ordning som helst, och ett sidouppdrag på Skeppsholmen kan tas i varje steg av gårdens dag, som då står stilla och fortsätter efteråt (`docs/las.md`, `docs/kastellholmen.md`; förut låstes äventyren upp i ordningen A, C, B efter gårdens dag, 2026-12-01). Väktaren på bron och ordningen inom gårdens sju står kvar (och ordningen inom kvällens fem, bakom `?uppdrag=kvall`).
- Sparkcykeln på Skeppsholmen går dubbelt så fort som hon springer och står utanför mormors hus (2026-12-21: "har vi sparken på skeppsholmen? den ska gå dubbelt så fort som att springa och finnas utanför mormors hus"; förut lika fort som cykeln, 2026-12-14): 15 m/s med W och Shift och 10 m/s med W, mot 7,5 och 5,0 till fots. Cykeln, motorcykeln, bilen och hennes löpfarter är som förut (`docs/fordon.md` Sparkcykeln).
- Svanödlan vid färjan (`docs/skargarden.md`).
- Radion i Gamla stan får kräva att man skjuter (2026-11-30: "det är okej om man skjuter inne i gamla stan").

## Var saker ligger

En rad per katalog eller modul. Detaljerna står i `docs/struktur.md` (den gamla strukturtabellen) och kodens lager i `docs/kod.md`.

| Var | Vad |
|---|---|
| `web/` | Spelet: Vite och Three.js, `index.html` och `krediter.html` |
| `web/src/main.js` | Startar bara spelet |
| `web/src/game/` | Spelets kärna, en fil per ansvar, beroendena åt ett håll (`docs/kod.md`) |
| `web/src/game/update.js` | En bildruta och loopen; testbotarnas styrning |
| `web/src/game/hooks.js` | `window.__game` (testkrokarna, snabbläget `run()`) och `window.__dbg` |
| `web/src/game/area.js` | Ett område byggt och rivet; bara den skriver i `A` |
| `web/src/city.js`, `region.js` | Ön i strömmade delar och navfönstret; områdena (`docs/stan-stromning.md`) |
| `web/src/missions.js`, `hjalp_missions.js`, `hjalp_text.js`, `gamla_missions.js` | Uppdragens motor; Gamla stans huvudlinje, sidouppdragen i tur och ordning, med rattarna i `HJALP` och texterna för sig (`docs/hjalpen.md`, domaren `web/scripts/hjalpen_spel.mjs`); kvällens fem bakom `?uppdrag=kvall` (`docs/uppdrag.md`) |
| `web/src/farm.js`, `farm_missions.js` | Gården på Skeppsholmen (`docs/gard.md`) |
| `web/src/sido/`, `web/src/minigames/` | Sidouppdragen och minispelen (`docs/sidouppdrag.md`, `docs/minispel.md`) |
| `web/src/kastellholmen.js` | Kastellholmens saker i kod: flaggan, vraket, kanonerna, tavlan (`docs/kastellholmen.md`) |
| `web/src/minigames/dyk.js`, `web/src/dyk/`, `blender/havsodla.py` | Dyket vid vraket i Vraket utan namn: hon simmar själv ner med en lampa i en egen scen under ytan (`dyk/scen.js`), simtagen, havsödlan och raptorerna (`dyk/figurer.js`), vad som kommer och när (`dyk/regi.js`), havsödlans modell; rattarna i `DIVE`, `DYK`, `REGI`, `SWIM` och `HAV` överst, domaren `web/scripts/kastell_spel.mjs` med `QUESTS=vraket` (`docs/kastellholmen.md` Dyket) |
| `web/src/tornodla.js`, `web/src/minigames/flygtur.js`, `web/src/flygtur/falt.js`, `web/src/sido/quests/flygturen.js` | Flygturen från Kastellets topp: flygödlan som sitter på trapptornet, flygningen med henne på ryggen över de två öarna till en guldstjärna och hem, golvet och gränsen ur den bakade höjdkartan (`web/scripts/flyghojd_bake.mjs`, baka om efter varje ombyggnad av delarna), äventyret med Ebba; rattarna i `TORN`, `FLYGTUR`, `FALT` och `FLYGTUREN` överst, domaren `web/scripts/kastell_spel.mjs` med `QUESTS=flygturen`, bilderna `web/scripts/flygtur_bilder.mjs`, bildtiden `web/scripts/flygtur_fart.mjs` (`docs/kastellholmen.md` D) |
| `web/src/minigames/takflyg.js`, `web/src/takflyg/`, `web/src/roofs.js`, `web/src/game/camera/roof.js` | Takflyg, ett prov bakom `?takflyg=1` (Kim 2026-12-27): Flygturen fortsätter över Strömmen till Gamla stan medan ön byggs under henne (`takflyg/index.js`), flygödlor anfaller i luften (`takflyg/anfall.js`), flygödlan landar på tak och hon går där med takens regler (`roofs.js`, bakade av `web/scripts/tak_baka.mjs`; flygningens höjdkarta över Gamla stan av `flyghojd_bake.mjs` med `REGION=gamla_stan`; baka om båda efter varje ombyggnad av Gamla stans delar), en stjärna på Börshusets tak; rattarna i `TAKFLYG`, `TAKHOST`, `TAKFALT`, `ANFALL` och `ROOF` överst, domaren `web/scripts/takflyg_spel.mjs` (`docs/takflyg.md`) |
| `web/src/ferry.js`, `game/ferryflow.js`, `svanodla.js`, `hairwind.js` | Djurgårdsfärjan, gången på däck, svanödlan som matas med tårta och fartvinden i håret på däck (`docs/skargarden.md`) |
| `web/src/bronto.js`, `flygodla.js` | Brontosaurierna som betar ur träden på Skeppsholmen (`docs/skeppsholmen.md`) och de fyra flygödlorna över färjan, en sätter sig på relingen (`docs/skargarden.md`, domaren `web/scripts/flygodlor_spel.mjs`); rattarna i `BRONTO` och `FLYGODLA` överst |
| `tools/slice/tunnelbanan.py`, `blender/landmarks/tunnelbanan.py` | Tunnelbanestationen Gamla stan (stängd) och Munkbroleden: taket som var ett hus, kedjan i `tools/slice/tunnelbanan_bygg.sh` (`docs/tunnelbanan.md`) |
| `tools/slice/munkbro_slussen.py`, `blender/landmarks/munkbro_slussen.py` | Munkbroleden, Centralbrons viadukt och Slussen ur färsk OSM: markeringar, möbler, bassängen, Slussbron; kedjan i `tools/slice/munkbro_slussen_bygg.sh` (`docs/munkbroleden-slussen.md`) |
| `tools/slice/storkyrkan.py`, `blender/landmarks/storkyrkan_inne.py` | Storkyrkan inifrån: dörren på Trångsund, kyrkorummet med pelare, valv och inredning, det plana golvet (`terrain.js` `setFlatZone`); kedjan i `tools/slice/storkyrkan_bygg.sh` (`docs/storkyrkan.md`) |
| `web/src/vaktare.js`, `web/src/kod/` | Väktaren på Kastellholmsbron och programmen man skriver om i spelet: regelmotorn (`kod/program.js`), skärmen (`kod/editor.js`), ordförrådet `VOCAB` och rattarna `VAKT` (storleken är `VAKT.SCALE`), figuren `web/public/assets/vaktare.glb` ur `blender/dinos.py`, domaren `web/scripts/vaktare_spel.mjs` (`docs/vaktare.md`) |
| `web/src/bike.js`, `blender/cykel.py` | Cykeln vid Gamla Stans Cykel på Lilla Nygatan: ta den med E och cykla runt i Gamla stan; rattarna i `BIKE` överst (`docs/cykel.md`) |
| `web/src/vehicles.js`, `blender/fordon.py` | Motorcykeln på Mynttorget och bilen på Slussplan: tas med E som cykeln, går snabbare; delar klassen i `bike.js`, rattarna i `MOTO` och `CAR` överst, domaren `web/scripts/fordon_spel.mjs` (`docs/fordon.md`) |
| `web/src/traffic.js`, `web/src/traffic/` | Trafiken: bilarna på Gamla stans bilgator (utan växel), cyklister och fordon att ta bakom `?trafik=1`; vägnätet läses ur `/assets/world/trafik/` (världens länk lokalt, lagringen i produktion); rattarna i `TRAFFIC`, domaren `web/scripts/trafik_spel.mjs` (`docs/innerstad-trafik.md`) |
| `web/src/spark.js`, `blender/spark.py` | Sparkcykeln vid mormors hus på Skeppsholmen (mekanisk, ingen motor): tas med E som cykeln och går dubbelt så fort som hon springer (15 m/s; farterna och det som följer dem är egna tal i `SPARK`, resten cykelns), hon står på plattan och sparkar; samma klass som cykeln, rattarna i `SPARK` överst, domaren `web/scripts/spark_spel.mjs`, provet i högsta fart `web/scripts/spark_fart_prov.mjs` (`docs/fordon.md` Sparkcykeln) |
| `web/src/story.js` | Berättelsen (`docs/berattelse.md`) |
| `web/src/director.js`, `dinos.js`, `people.js` | Regissören, dinosaurierna, folket (`docs/regi.md`, `docs/slice-folk.md`) |
| `web/src/audio/`, `sound.js` | Ljudmotorn och bryggan till den (`docs/slice-ljud.md`) |
| `web/src/backdrop.js`, `gronalund.js`, `tools/backdrop/` | Kulissen runt ön och stränderna man ser från färjan, med Gröna Lunds attraktioner som en egen modell som rör sig (`docs/kulissen.md`) |
| `web/src/pvs.js`, `occlusion.js` | Förberäknad synlighet (`scripts/pvs_bake.mjs`, baka om efter varje ombyggnad av delarna eller kulissen) och ocklusionsfrågorna där bakningen inte gäller (`docs/kod.md`) |
| `web/src/water.js`, `look.js`, `dressing.js` | Vattnet, himlen och efterbehandlingen, gatulivet |
| `web/src/obstacles.js`, `web/scripts/kollision*.mjs` | Det som står i gatan: den enda plats där en sak anmäler sitt fotavtryck (navet planerar runt den och den är fast), det bakade `things.json` per område, och domaren som räknar figurer i saker (`docs/kod.md` Kollisioner) |
| `web/src/save.js`, `supabase/` | Profiler, IndexedDB och molnkopian |
| `web/src/tests/` | Skyddsnätets kontroller och `klocka.mjs` (snabbläget) |
| `web/scripts/` | Verktyg: skyddsnätet, deploy, bilder, mätning |
| `web/tests/` | Testsidor utan spelet |
| `web/public/assets/` | Byggda tillgångar: `city/`, `regions/skeppsholmen/`, figurer, ljud |
| `blender/` | Hjältar, dinosaurier, staden, interiörer, folk |
| `tools/` | Byggkedjorna i Python: staden, texturer, ljud, vatten, animationer |
| `docs/` | Rapporter och planer, en per del |
| `src_assets/`, `blender/cache/` | Källor och mellanfiler, gitignorerat |

## Köra

```
cd web && npm run dev                                                  # http://127.0.0.1:5173, bara loopback
cd web && npx vite --config src/tests/vite.test.config.mjs --port 5195  # testservern, utan HMR
```

URL-växlarna (`?stad=prov`, `?uppdrag=0`, `?farja=fri` och resten) står i `docs/struktur.md`.

Genvägar för att ta sig runt fort (Kim 2026-12-14, `web/src/game/shortcut.js`): `?shortcut=<namn>` ställer henne direkt på en plats när spelet startar, med profilerna av och berättelsens början överhoppad. Platser: `stortorget`, `vasterlanggatan`, `jarntorget`, `skeppsbron`, `munkbroleden`, `slussen`, `storkyrkan`, `kyrkan`, `motorcykeln`, `bilen`, `cykeln`, `farjan` och `flygodlorna` (ombord och iväg), `skeppsholmen`, `garden`, `sparken`, `bron`, `kastellholmen`, `kastellet`, `vraket`; ett steg i ett sidouppdrag: `dyket` (hos Maja med dyket som nästa steg) och `flygturen` (rakt in i flygningen från Kastellets torn); uppdrag: `gard1` till `gard7`, och `uppdrag1` till `uppdrag5` (kvällens fem, som genvägen då slår på); huvudlinjen: `hjalp1` till `hjalp5` (de före i ordningen klara, hon står framför den som står på tur), `hjalpsms` (fem klara på Stortorget, strax före mormors sms; berättelsen på med `&berattelse=1` under automation) och `hjalpkaj` (fem klara och sms:et kommet, vid Slussen strax före kajscenen). `?shortcut=lista` skriver namnen i konsolen, och `&hjalte=tjej` hoppar över titeln.

## Skyddsnätet

Före och efter varje ändring i koden, mot testservern:

```
cd web && node scripts/skyddsnat.mjs --url http://127.0.0.1:5195
```

Kör genomspelet, smoke, profil, kedjan till gården, ett sidouppdrag och vyerna i snabbläge, parallellt i maskinens platser, och skriver en rad per kontroll. `REALTID=1` spelar i realtid. Vad som ingår och hur snabbläget fungerar: `docs/kod.md` avsnitten Skyddsnätet och Snabbläget.

## Deploy

`web/scripts/deploy.sh` (`DRY=1` räknar bara). Deploya bara när Kim ber om det. Cachen och laddningen: `docs/kod.md` avsnittet Laddningen. Innerstadens värld följer inte med i deployen: skriptet publicerar den till en egen lagring (`web/scripts/world_publish.mjs`, en mapp per version) och bygget bär adressen (Kim 2027-01-01: "lägg världen på egen lagring"; `docs/innerstaden.md` Lagringen).

## Git

Ett gemensamt, publikt arbetsrepo: `origin` är https://github.com/Pochtli137/dinostaden, grenen `main`. Inbjudna pushar direkt till `main` på lika villkor som Kim, grenen skyddas inte (Kim 2026-12-06); övriga forkar. Hämta alltid (`git pull --rebase`) före arbete och före push. MIT-licens. Det som fanns före 2026-12-06 (hela den gamla historiken och de pausade agentgrenarna) ligger i det privata arkivet, fjärren `arkiv`, lokalt `arkiv-master`. **Pusha aldrig `arkiv-master` eller en gren ur arkivet till `origin`**: historiken har en privat mejladress som författare och äldre texter med ett barns namn. Arbete ur arkivet förs över som en diff (`git diff a843ea7..<gren> | git apply --3way`) och committas på nytt.

`tools/kontroll.sh` stoppar nycklar, env-filer, privata adresser och personuppgifter: före varje push (`.githooks/pre-push`, `git config core.hooksPath .githooks`) och på GitHub (`.github/workflows/kontroll.yml`). Författaradressen är GitHubs noreply-adress.

## Regler för agenter

- Arbeta i en egen git-worktree av repot. Förbered den med länkar, inte kopior av det stora:
  `ln -s ~/Projects/dinostaden/src_assets src_assets` och `ln -s ~/Projects/dinostaden/web/node_modules web/node_modules`, och kopiera de gitignorerade tillgångarna under `web/public` ur huvudkatalogen (utom `city_next/`).
  Gör också länken till världen: `ln -s ../../../src_assets/innerstad/world web/public/assets/world`. Utan den finns inget vägnät och inga bilar, och röktestet får en 404 på `/assets/world/trafik/index.json`.
- **Committa aldrig länkarna `web/node_modules` eller `src_assets`.**
- Kopiera också `web/.env.local` ur huvudkatalogen (molnkopians adress; utan den är molnet av och `profil.mjs` faller).
- Headless-webbläsare går genom `web/scripts/slot.sh` (platser för flera agenter); mätningar av bildtid med `SLOT_EXCLUSIVE=1`.
- Lokala servrar binds till 127.0.0.1, aldrig till nätet.
- Domare körs mot committad kod genom `web/scripts/domare.sh <namn> <kommando>` (2026-12-10): skriptet vägrar ocommittad kod, kastar resultatet om koden ändras under körningen och sparar svaret per kodträd i huvudkatalogens `blender/cache/domare/`, så baslinjen på `main` körs en gång för alla. Committa först, döm sedan; ändra inget medan en domare går.
- Committa ofta på din gren, minst efter varje steg som en domare godkänt. Hos dig: de domare som rör din ändring. Hela kedjan körs vid ihopslagningen.
- Ett avslutat steg uppdaterar `TODO.md`:s läge i samma commit.
- Svenska med å ä ö i dokumenten, engelska i koden och dess kommentarer.

## Mer

- `docs/kod.md`: kodens lager, skyddsnätet, snabbläget, farten, laddningen.
- `docs/struktur.md`: varje katalog och modul i detalj, animationerna, licenserna.
- `docs/uppdrag.md`, `docs/regi.md`, `docs/gard.md`, `docs/skargarden.md`, `docs/sidouppdrag.md`, `docs/cykel.md`: spelets innehåll.
- `docs/stan-bygget.md`, `docs/stan-stromning.md`, `docs/skeppsholmen.md`: hur ön byggs och strömmas.
- Licenser: Quaternius, Poly Pizza och Poly Haven är CC0; kartdatan i `docs/gamla-stan-data.md`.
