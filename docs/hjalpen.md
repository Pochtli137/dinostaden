# Hjälpen: sidouppdragen i Gamla stan blir spelets huvudlinje

Kim 2026-12-29, ordagrant:

1. "hmm, vi behöver göra om lite grundläggande story. från första början tänker jag att man ska göra uppdrag som handlar om att hjälpa människorna i gamla stan."
2. "låt oss ta bort alla uppdrag förutom sidouppdragen i gamla stan. spelet handlar om att lösa sidouppdragen, dom blir istället main quest. båten till skeppsholmen går dock hela tiden. när man klarat 5 uppdrag så messar mormor och säger att nu kan du komma. vad tror du om det? man behöver dock promptas att gå på nästa uppdrag så fort man löst ett så att man vet vad man ska göra. första sidouppdraget ska vara prästen då det är nära stortorget där spelet börjar."
3. "bygg den större versionen. japp dinosarna är på hela tiden."

Den större versionen är den Kim sa ja till: de hon hjälpt står på kajen när färjan går, så att den byggda kajscenen blir den nya berättelsens slut. "Japp" svarar på frågan om hon blir jagad på vägen från torget till prästen.

Grenen heter `hjalpen` och utgår från `main` `f6af0f5`. Den är inte ihopslagen, inte pushad och inte deployad.

## Steg 0: hur delarna hänger ihop (läst i koden 2026-12-29, före första ändringen)

Allt nedan är evidens ur källkoden på `f6af0f5`, om inget annat står.

### Uppdragens motor bär redan tre sorters linjer

`web/src/missions.js` (`Missions`) kör en lista av uppdrag med steg (`reach`, `survive`, `pickup`, `escort`, `wait`, `talk`, `harbour`, `minigame`). Samma motor bär kvällens fem (`gamla_missions.js`), gårdens sju (`farm_missions.js`, `sideOpen: true`) och varje sidouppdrag (en egen instans per pågående sidouppdrag, `sido/index.js accept()`).

Det som den nya linjen behöver finns:

- Ett steg `wait` med `way(M)` ger pappersspåret ett rörligt mål (`_wayGoal`, `_trail`).
- `setLine(s)` skriver målraden (högst 45 tecken, `MISSION.LINE_MAX`).
- `interlude(done, next, go)` låter berättelsen hålla motorn mellan två uppdrag (så kom `sms1` och `sms2`).
- `mission.sideOpen` gör att sidouppdrag får tas i varje steg (gårdens dag gör så).
- `mission.checkpoint(P)` och `mission.resume(M, fell)` bär Försök igen.
- `dir('setMission', { index, tension, goal, floor, trexAllowed, noArrivals })` ger regissören takten.

### Sidouppdragen

`web/src/sido/index.js` (`SideQuests`): uppdragen hittas med `import.meta.glob('./quests/*.js')` och sorteras på `order` (albumets ordning). Tolv hör till Gamla stan (`bashqim`, `kungen`, `lena`, `fisk`, `stolar`, `sankt_goran`, `jarnpojken`, `trotzig`, `borshuset`, `freden`, `fiskaffaren`, `mogges`), fyra till Skeppsholmen och Kastellholmen (`vraket`, `flaggkuppen`, `larmet`, `flygturen`).

- `open()` kräver att huvuduppdraget står i ett lugnt steg (eller har `sideOpen`) och att ingen jagande dinosaurie finns inom `SIDE.HUNT_R` 40 m. `SIDE.OPEN = { nodblosset: [0], pharmarium: [0] }` pekade ut kvällens lugna steg.
- Medan ett sidouppdrag, ett samtal eller ett minispel pågår (`hold`) tar `_holdDinos()` bort alla dinosaurier utom en boss, regissören står stilla (`game/update.js`: `playing && !side`) och huvudlinjens spår vilar.
- `_complete()` sparar (`saves.sideDone` eller sessionens `doneNow`), visar vykortet, ställer personerna hemma, sätter målraden till huvudlinjens rad och kör `q.after`. Här hör överlämningen hemma.
- Triangeln (`QuestMarker`) visas över en givare som har ett öppet uppdrag (`n.calling`).

### Kajscenen är skild från uppdraget Båten

`web/src/harbour.js` (`Harbour.begin(o)`) tar bara ett objekt: `{ quay, gangway, boat, party, dock(), board(after), away(), win(opts) }`. Den vet inget om uppdraget Båten. Scenen (stillheten, kamerans glidning, håret i vinden, måsarna, färjan in, titeln SKEPPSHOLMEN, mormors sms på kajen) går alltså att spela från ett nytt steg utan att något rivs. Den sänker kvällen till `HARBOUR.DUSK` 0,72 men höjer den inte: kvällen måste redan vara där.

Det som är bundet till Båten ligger utanför scenen:

- Uppdragets båt är ett beacon (`M.named('boat', ...)`, `kind: 'boat'`) som väntar 140 m ut (`FERRY.WAIT`) och lägger till i scenen.
- Medan uppdragets båt finns står tidtabellsfärjan av vid Slussen: `game/ferryflow.js placeFerry()` sätter varje sekund `W.ferry.mode.gamla_stan = missionBoat() ? 'mission' : 'service'`, och `Ferry.setService(false)` gömmer färjan direkt.
- Rundan slutar med `M.finish({ won: 'baten', ... })`, och `game/round.js endByBoat(r)` går ombord (`boardFromBoat()`) bara när `r.won === 'baten'`; lyckas det visas ingen slutskärm.

### Färjan och bryggan

`crossTo(to, from)` sparar `W.areaMissions[region] = { index, done }`. Vid återkomsten gör `resumeMissions()` `freeArea()` (`A.missions = null`, inga målrader) om området var klart. Det måste ändras för den nya linjen, annars försvinner uppmaningarna efter första överfarten.

Bryggans scen (`story.js _bryggaDue()`) kräver området Skeppsholmen, gården, uppdragen på och att gården inte är påbörjad. Den är oberoende av hur hon kom dit.

### Regissören

`web/src/director.js`: taken `CAP_NEAR` 6 och `CAP_TOTAL` 8 gäller alltid. Takten är `interval() = lerp(30, 17, p^0,8) * DIR.TENSION[tension]`, där `p` är det största av tiden över 25 minuter och `mission.index / 5`. Första ankomsten kommer `DIR.FIRST` 17 s efter att rundan började. T. rex kommer bara när `trexAllowed` är sant (motorn skickar `i >= 2 || persist.trexSeen`).

Regissören går alltså redan från första stund när uppdragen är på. Det som stänger av dinosaurierna är `noArrivals`, ett steg med `override` eller att ett sidouppdrag håller rundan.

### Sparfilen

`web/src/save.js`: profilen har `completed`, `checkpoint { index, id }`, `best`, `won`, `regions`, `side { done, cards }`, `story {}`. `progressOf(p)` räknar områden, `won`, antalet `completed`, `best` och stjärnor. `saves.note` skriver kontrollpunkten vid varje `mission start`. Titelmenyns Fortsätt (`titlemenu.js indexOf`) letar kontrollpunktens id i dagens lista och faller annars tillbaka på indexet: med en ny lista skulle en gammal kontrollpunkt (`radion`, index 2) starta fel uppdrag. Den nya linjens läge måste därför härledas ur `side.done` och berättelsens flaggor, inte ur kontrollpunkten.

### Testerna som spelar kvällens fem

`?uppdrag=test` (boten) används av `src/tests/genomspel.mjs`, `src/tests/ihop.mjs` och gårdens kedja (`scripts/gard_bilder.mjs` med `gard_planer/kedja.mjs`, `scripts/gard_spel.mjs`). `__game.mission(i)` mot Gamla stans lista används av `src/tests/profil.mjs`, `scripts/minispel_lamna.mjs`, `scripts/farja_tur.mjs`, `scripts/berattelse_bilder.mjs`, `scripts/anrop.mjs`, `scripts/pek_bilder.mjs`, `scripts/ploja_spel.mjs`, `scripts/fart.mjs`, `scripts/vatten_bilder.mjs` och `scripts/sido_bilder.mjs`.

## Designen (min, inte beslutad av Kim; valen står sist)

1. **En ny lista för Gamla stan**, `web/src/hjalp_missions.js`, som är standard. Kvällens fem väljs med `?uppdrag=kvall` (och av boten `?uppdrag=test` och genvägarna `uppdrag1` till `uppdrag5`).
2. **Två uppdrag i listan.** `hjalpen`: ett enda steg som pekar ut nästa oklarade i huvudordningen (målrad, spår, triangeln finns redan) och blir klart när fem är klara och hon inte varit på Skeppsholmen. Mellan uppdragen spelar berättelsen mormors sms. `farjan`: "Ta färjan från Slussen till mormor" med spåret till landgången, och när hon kommer ner på kajen ett steg `harbour` som spelar kajscenen med de hjälpta på kajen.
3. **Läget härleds**, det sparas inte: antalet klara ur `side.done`, "har varit över" ur bryggans flagga, profilens områden och sessionen, "sms:et har kommit" ur berättelsens flagga `sms5`.
4. **Kajscenen får samma båt som i Båten**: uppdragets båt skapas när `farjan` börjar, tidtabellsfärjan står då av vid Slussen tills hon gått ombord, precis som i Båten. Rundan slutar med samma `won: 'baten'`, så att `boardFromBoat()` tar över och ingen slutskärm visas.
5. **De hjälpta på kajen är givarna själva**, flyttade dit när hon inte ser dem, i en rad längs kajen med vinkningen som stående pose. De går inte ombord.
6. **Efter överfarten** startar `hjalpen` om i Gamla stan och pekar ut nästa tills alla tolv är klara; därefter pekar den på färjan.
7. **Regissören**: takten följer antalet klara som den förut följde uppdragets nummer (`index = min(3, klara)`; 4 hade släppt in två T. rex på en gång, `director.js` `_trexCap`), T. rex tidigast efter två klara, taken och farterna orörda.
8. **Kvällen**: `HJALP.DUSK` per antal klara, 0 vid noll och 0,75 vid fem, så att kajscenen har sin kväll.

## Vad som är byggt (2026-12-29, grenen `hjalpen`)

| Var | Vad |
|---|---|
| `web/src/hjalp_missions.js` | Gamla stans nya lista: uppdragen `hjalpen` och `farjan`, rattarna `HJALP`, lägesläsningen `helpState`, överlämningen `handover`, de hjälpta på kajen (`gather`), var Försök igen ställer henne (`startAt`), raderna åt röstkedjan (`handoverLines`). |
| `web/src/hjalp_text.js` | Alla texter på ett ställe: mormors tre sms, bryggans tre repliker, målraden per sidouppdrag, den talade överlämningen per sidouppdrag, den allmänna raden, titelns rad. |
| `web/src/game/state.js` | `KVALL`: sant med `?uppdrag=kvall`, `?uppdrag=test` och genvägarna `uppdrag1` till `uppdrag5`. |
| `web/src/game/area.js` | Väljer listan (`HJALP_MISSIONS` i Gamla stan utan `KVALL`), ger listan sitt fönster mot spelet (`M.help`: sidouppdragen, "har varit över", "sms:et har kommit", "syns den här punkten"), markerar `sms5` när `hjalpen` blir klart, `beenAcross()`. Uppdragens namn visas inte stort för ett uppdrag med `title: false`. |
| `web/src/missions.js` | Tre små tillägg i motorn: ett uppdrags `dusk` får vara en funktion, `reset()` börjar på listans `first(M)` om listan har en sådan, `checkpoint()` ger uppdraget motorn som andra argument. |
| `web/src/sido/index.js` | Efter vykortet: huvudlinjen räknar uppdraget (`onSide`) och personen säger överlämningen i samma samtal som sina andra repliker. De hjälpta på kajen behåller plats och pose (`onQuay`, `quay`, `roomy`), och syns från färjans däck (`ferryFrame`). |
| `web/src/story.js` | Två trådar: `hjalpen` (intro 16:12, `sms5` 17:41, `kaj` 17:58) och `kvall` (de gamla fyra). Bryggans repliker får veta hur många hon hjälpt. `mark(id)`. |
| `web/src/game/ferryflow.js` | Överfarten till Skeppsholmen sätter `G.across` och `G.helped`. Kajens personer ritas medan färjan lägger ut. |
| `web/src/game/round.js` | Nytt spel spelar introt bara när ingen är hjälpt och hon inte varit över. Återkomsten från Skeppsholmen läser läget på nytt (`resumeMissions`). Genvägarnas förarbete (`helpShortcut`, `helpPlace`). |
| `web/src/game/shortcut.js` | Genvägarna `hjalp1` till `hjalp5`, `hjalpsms`, `hjalpkaj`. |
| `web/src/titlemenu.js` | En lista med `first` börjar alltid på 0 (läget läses ur det som är klart), och titelns rad kommer ur listans `where(p)`. |
| `tools/audio/voices/lines.mjs`, `build_voices.py` | Överlämningens 23 rader in i röstkedjan, märkta `local`: de talas med personens Piper-röst på den här Macen också när personens övriga repliker är ElevenLabs'. |

Kvällens fem är inte rivna: `gamla_missions.js`, berättelsens gamla tråd, genvägarna `uppdrag1` till `uppdrag5` och deras domare finns kvar och går med `?uppdrag=kvall`. Gårdens sju, Kastellholmens fyra och Takflyg-provet är orörda.

## Vad spelaren får

1. **Början.** Nytt spel på Stortorget med introt som förut (telefonen, mormors sms, vrålet, glassen), med ny text. Inget Nödbloss. Målraden: "Prästen vid Storkyrkan behöver hjälp". Pappersspåret blåser till prästen, triangeln står över honom.
2. **Dinosaurierna kommer hela tiden** utanför ett sidouppdrag: regissören går från första sekunden med Kims tak (6 nära, 8 på ön) och orörda farter. I ett sidouppdrag eller ett samtal hålls de borta som förut.
3. **Efter varje klarat sidouppdrag** säger den hon hjälpt en rad om vem som behöver hjälp härnäst, målraden byts, spåret blåser dit. Nästa är den första oklarade i huvudordningen. Följer hon ordningen nämns nästa vid namn och plats, annars sägs den allmänna raden.
4. **Efter fem klara** (vilka fem som helst) skriver mormor "Nu kan du komma", om hon inte redan varit på Skeppsholmen. Målraden blir "Ta färjan från Slussen till mormor" och spåret blåser till landgången. De andra sidouppdragen går fortfarande att ta.
5. **Kajen.** När hon kommer ner till landgången spelas kajscenen ur Båten: stillheten, telefonen ("Jag står på bryggan och väntar på dig"), färjan som lägger till. De hon hjälpt står längs kajen och vinkar. De går inte ombord. Hon går ombord, färjan går, mormor står på bryggan, gårdens dag börjar. Ingen slutskärm.
6. **Färjan går hela tiden.** Tar hon den före fem klara spelas bryggan som förut, inget sms kommer i efterhand och kajscenen krävs inte. Tillbaka i Gamla stan fortsätter uppmaningarna tills alla tolv är klara.
7. **Kvällen** mörknar med antalet klara (`HJALP.DUSK`).
8. **Försök igen** ställer henne framför den hon senast hjälpte (Stortorget om ingen). Ett klart sidouppdrag förblir klart.
9. **Stjärnan** avslutar inte rundan.
10. **En sparad profil** hamnar rätt utan att något nytt sparas: fem klara och aldrig över ger sms:et när spelet startar.

## Texterna (`web/src/hjalp_text.js`)

Mormors sms:

- Början: "Hej [namn]! Middagen dröjer. Prästen vid Storkyrkan behöver hjälp med stolar. Kan du springa dit? Kram Mormor"
- Efter fem: "Nu är maten klar. Nu kan du komma! Färjan går från Slussen. Kram Mormor"
- På kajen: "Jag står på bryggan och väntar på dig. Kram ❤️"

Bryggan: "Mormor: Där är du ju, [namn]!", sedan "Mormor: Hela vägen själv. Och så många du har hjälpt!" när hon hjälpt minst tre (en eller två: "Mormor: Hela vägen själv. Och du har hjälpt folk på vägen!"; ingen: "Mormor: Hela vägen själv."), sist "Mormor: Kom nu, middagen står framme."

Målraden efter sms:et: "Ta färjan från Slussen till mormor". Den allmänna överlämningen: "Jag vet fler som behöver hjälp. Följ lapparna!". Titelns rad för en profil: "Har hjälpt N av 12 i Gamla stan".

| Sidouppdrag | Målrad (högst 45 tecken) | Vad den före i ordningen säger |
|---|---|---|
| `stolar` | Prästen vid Storkyrkan behöver hjälp | (först i ordningen: sägs av mormors sms) |
| `jarnpojken` | Tyra vid Finska kyrkan hittar inte Järnpojken | Tyra och hennes morfar vid Finska kyrkan hittar inte Järnpojken. Följ lapparna dit! |
| `borshuset` | Vinden tog Ingrids ordkort vid Börshuset | Ingrid vid Börshuset på Stortorget behöver hjälp. Vinden tog hennes ordkort! |
| `trotzig` | Nora har paket vid Mårten Trotzigs gränd | Nora kör bud och står vid Mårten Trotzigs gränd. Hon har tre paket och gränden är så smal! |
| `freden` | Kocken på Den Gyldene Freden behöver hjälp | Kocken på Den Gyldene Freden behöver hjälp med att duka. Följ lapparna dit! |
| `lena` | Lena vid Storkyrkoskolan hittar inte barnen | Rektor Lena på Storkyrkoskolan hittar inte barnen. De leker kurragömma! |
| `sankt_goran` | Agnes vid Köpmantorget vill prova en letlek | Agnes är guide och står vid statyn på Köpmantorget. Hon vill prova en letlek på någon! |
| `fisk` | Rut på Slottskajen har sålt slut på fisk | Rut säljer fisk på Slottskajen. Nu har hon sålt slut och behöver någon som fiskar! |
| `kungen` | Hälsa på kungen på Yttre borggården | Kungen står på Yttre borggården. Han vill att någon hälsar fint på honom! |
| `mogges` | Mogge på Munkbron behöver hjälp med sushin | Mogge gör sushi på Munkbron. I kväll har han fullt upp och behöver hjälp! |
| `bashqim` | Bashqim vid Munkbron har ont i ryggen | Bashqim säljer frukt på Munkbron. Han har ont i ryggen och lådorna är tunga! |
| `fiskaffaren` | Olle på Mälartorget väntar på fiskbilen | Olle i fiskaffären på Mälartorget behöver fisk. Fiskbilen sitter fast i en bilkö! |

Sms:en och bryggans repliker är text utan röst, som förut. Överlämningarna talas.

## Rattarna (`HJALP` överst i `web/src/hjalp_missions.js`)

| Ratt | Värde | Vad |
|---|---|---|
| `ORDER` | `stolar`, `jarnpojken`, `borshuset`, `trotzig`, `freden`, `lena`, `sankt_goran`, `fisk`, `kungen`, `mogges`, `bashqim`, `fiskaffaren` | Huvudordningen: vem hon leds till härnäst. Inget lås, alla tolv går att ta när som helst. Sidouppdragens `order` (albumet) är orörd. |
| `NEED` | 5 | Antal klara innan mormor skriver. |
| `DUSK` | 0, 0,15, 0,3, 0,45, 0,6, 0,75 | Kvällen per antal klara (kajscenen sänker till 0,72). |
| `TENSION` | 2 | Regissörens spänning (1,15 gånger intervallet, som kvällens första uppdrag). |
| `INDEX_MAX` | 3 | Antalet klara som regissörens index, högst detta. |
| `TREX_FROM` | 2 | T. rex får komma efter så många klara. |
| `QUAY_R` | `FERRY.QUAY_R` | Avståndet till landgången där kajscenen börjar. |
| `ROW` | från 3,5 m, 1,5 m isär, 1,0 och 2,6 m in från kanten, högst 12 | De hjälptas rad längs kajen, på båda sidor om landgången. |
| `MOVE_R` | 45 m | En hjälpt flyttas till kajen bara när hon är så långt från båda platserna och ser ingen av dem. |
| `FRONT` | 2,2 m | Så långt framför den senast hjälpta ställer Försök igen henne. |

## Växlar och genvägar

- `?uppdrag=kvall`: kvällens fem med sin berättelse (`sms1`, `sms2`, `kaj`, `brygga`). `?uppdrag=test` (boten) och genvägarna `uppdrag1` till `uppdrag5` ger också kvällens fem. `?uppdrag=0` som förut.
- `?shortcut=hjalp1` till `hjalp5`: de före i huvudordningen klara, och hon står framför den som står på tur.
- `?shortcut=hjalpsms`: fem klara på Stortorget, mormors sms kommer direkt (berättelsen måste vara på: `&berattelse=1` under automation).
- `?shortcut=hjalpkaj`: fem klara och sms:et kommet, 22 m in från landgången, de hjälpta redan på kajen.

## Domarna

**Ingen domare är körd.** Macen gick på batteri under hela bygget (20 % när koden började skrivas, 9 % vid midnatt 2026-12-30), och headless-körningar, Piper och `vite build` har väntat på nätström. Det som är kontrollerat utan webbläsare:

- `node --check` på varje ändrad fil: syntaxen går.
- Listans lägeslogik körd i Node med en låtsad sidouppdragshanterare: noll klara ger prästen och `first` 0; ett klart ger `jarnpojken`, regissörens index 1 och prästens namngivna överlämning; två klara ger index 2, T. rex tillåten och kvällen 0,3; ett uppdrag ur ordning ger den allmänna raden; fem klara ger `until` sant, ingen överlämning och `first` 0 tills sms:et kommit, sedan 1; efter överfarten `first` 0 och överlämningen pekar på `lena`.
- Målradernas längd räknad: 35 till 45 tecken.
- `tools/audio/voices/build_voices.py --check`: "23 repliker saknar röst", just överlämningens 23.

**Den nya domaren `web/scripts/hjalpen_spel.mjs` är skriven men aldrig körd.** Den spelar som `sido_bilder.mjs` (tangenter, eller fingrar med `PEK=1`; snabbläge, eller väggklockan med `REALTID=1`) och har en kontroll per punkt, med punktens nummer först i kontrollens namn:

| Del (`DEL=`) | Vad den spelar |
|---|---|
| `linje` | Nytt spel med en profil (molnet av, `moln=0`): introt ospolat, sms-texten, målraden och spåret mot prästen. Sedan de fem första: hon går till var och en längs pappersspåret (uppdragets egen vägvisare, boten skjuter skum på det som jagar), väntar tills sidouppdraget öppnar, spelar samtalen och minispelet, får vykortet och hör överlämningen. Efter fem: mormors sms, målraden och spåret mot landgången, ett sidouppdrag till går att ta, vägen ner till kajen, kajscenen med de fem på kajen, telefonen, ombord, bryggans repliker, gårdens första morgon, profilens innehåll, och tillbaka i Gamla stan. |
| `forsok` | Inne i `linje` efter det första: hon dör av spelets egen skada, Försök igen, och ska stå framför prästen med uppdraget kvar som klart. |
| `farja` | Genvägen `hjalp2` (ett klart), färjan före fem: bryggan med de justerade replikerna, inget sms och ingen kajscen, gårdens dag börjar; tillbaka: det klara är kvar, fem klara efter överfarten ger inget sms, alla tolv klara pekar på färjan. |
| `profil` | En profil gjord i kvällens fem (tredje uppdraget, fem sidouppdrag klara, aldrig över) öppnas i den nya linjen: titelns rad, sms:et direkt, färjans uppdrag, framstegen har inte sjunkit, Försök igen. |
| `genvag` | `hjalp3`, `hjalpsms`, `hjalpkaj`. |
| `kvall` | `?uppdrag=kvall` ger kvällens fem med sin tråd, genvägen `uppdrag3` ger Radion, `?uppdrag=0` inga uppdrag. |

Per väg skriver den sekunder, meter, regissörens ankomster och antal djur, hur många hon såg, hur många som jagade henne, närmaste avstånd, bett, och hur länge hon väntade vid givaren innan sidouppdraget öppnade. Kontrollerna "dinosaurier kommer på vägarna (noll är fel)", "hon blir jagad (noll är fel)" och "högst 6 nära och 8 på ön" läser de talen. Kontrollen "överlämningen har en röstfil" faller tills röstfilerna är gjorda. Bilderna hamnar i `<OUT>/<tangent|pek>/` och bladet i `blad.png`.

Testerna som spelar kvällens fem har fått `uppdrag=kvall` i sin adress (testerna ändrade, inte beteendet): `src/tests/genomspel.mjs`, `src/tests/profil.mjs`, `src/tests/ihop.mjs` (avsnittet uppdrag), `scripts/sido_bilder.mjs` (och därmed `sido_spel/freden.mjs`, som startar Källaren), `scripts/berattelse_bilder.mjs`, `scripts/pek_bilder.mjs`, `scripts/anrop.mjs`, `scripts/fart.mjs` (uppdragssidan: `kaj` och `samtal`), `scripts/farja_tur.mjs` och `scripts/gard_spel.mjs` med `VAG=baten`. En egen `uppdrag=` i `EXTRA` går före. Skyddsnätets kedja till gården körde redan `uppdrag=test`. Orörda, så att de går på den nya linjen: `oppet_spel.mjs`, `minispel_lamna.mjs`, `ploja_spel.mjs`, `gard_spel.mjs` med färjan, `markor_prov.mjs`, `vatten_bilder.mjs`.

## Valen åt Kim (mina, inget är beslutat)

1. **Kajscenen lånar Båtens uppdragsbåt.** Från sms:et tills hon gått ombord vilar tidtabellen vid Slussen, som i Båten. Färjan "går hela tiden" gäller alltså inte de minuterna i Gamla stan. Alternativet är att scenen väntar in tidtabellens färja.
2. **På kajen står givarna själva**, en per klarat sidouppdrag: prästen, Tyra, Ingrid, Nora, kocken. Barnen i Lenas uppdrag, Tyras morfar och andra bipersoner står inte där.
3. **Ingen överlämning efter det femte**: mormors sms kommer i stället. Efter sms:et säger en hjälpt ingenting om nästa (målraden pekar på färjan). Efter överfarten kommer överlämningarna tillbaka.
4. **Efter alla tolv** pekar målraden på färjan.
5. **T. rex tidigast efter två klara, och högst en i taget.** Kvällens fem hade två från det femte uppdraget.
6. **Kvällens steg**: 0, 0,15, 0,3, 0,45, 0,6, 0,75 per antal klara. Efter fem klara är det kväll oavsett vad hon gör sedan.
7. **Uppdragens namn visas inte stort** för `hjalpen` och `farjan` (sidouppdragen har sina egna namn).
8. **Titeln för en profil**: "Har hjälpt N av 12 i Gamla stan".
9. **`progressOf` är orörd**: sidouppdrag räknas inte in i hur långt en profil kommit, som förut. En profil som bara gjort sidouppdrag väger alltså lika med en ny när två enheter möts.
10. **Rösterna i överlämningen är Piper**, inte personernas ElevenLabs-röster: grenen har ingen nyckel. En person byter alltså röst mellan sin sista replik och raden om nästa. Tas märket `local` bort i `lines.mjs` och byggs rösterna med nyckeln får alla rader samma röst.
11. **Mormors första sms nämner prästen**, så att det första målet är sagt innan målraden syns.

## Vad som ser fel ut

Jag har inte sett något av det: inga bilder är tagna. Det som koden gör men som jag väntar mig kan se fel ut, och som bilderna ska visa:

- om kajens platser syns i kajscenens kamera, och om en hjälpt står i vägen för henne på väg ombord;
- om tidtabellens färja syns försvinna i det ögonblick `farjan` börjar;
- om en givare som flyttas till kajen syns försvinna (regeln är 45 m och ur bild, men en kamera som vrids hinner inte räknas);
- om vinkningen ser ut som en hälsning när den går i slinga;
- om kvällens ljus efter fem klara är för mörkt för ett sidouppdrag till.

## Overifierat

- Allt som kräver en webbläsare: att spelet startar med den nya listan, introt, överlämningen i samtalet, sms:et efter fem, kajscenen med de hjälpta, överfarten, bryggan, gårdens första morgon, Försök igen, en sparad profil, genvägarna.
- Hur ofta dinosaurier kommer och jagar på vägarna mellan de fem första. Inget är mätt.
- Om en jakt inom 40 m håller ett sidouppdrag stängt så länge att ett barn fastnar utanför.
- Domaren `hjalpen_spel.mjs` själv: aldrig körd, den kan ha egna fel.
- Röstfilerna finns inte: tills de är gjorda läser webbläsarens egen röst överlämningen, och i en webbläsare utan svensk röst är den tyst. Ljudet är inte hört.
- Riktig iPad: inget är prövat.
- `tools/kontroll.sh`, skyddsnätet och de övriga domarna: inte körda.

## Fynd på vägen som inte hör till uppdraget

- `tools/audio/voices/lines.mjs` hoppar över Bashqim i de tre allmänna raderna (`GENERIC_LINES`): `bashqim.js` laddas först och importerar `sido/index.js`, som då listar uppdragen innan `bashqim.js` har sin export. Bashqims tre rader "Du klarar det! Jag väntar här.", "Hej! Du ser upptagen ut." och "Tack igen för hjälpen!" saknar därför röstfil i `main`. Jag har inte rättat det (det kräver ElevenLabs-nyckeln); överlämningens rader går runt felet.
