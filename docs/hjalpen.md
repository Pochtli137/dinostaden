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
7. **Regissören**: takten följer antalet klara som den förut följde uppdragets nummer (`index = min(4, klara)`), T. rex tidigast efter två klara, taken och farterna orörda.
8. **Kvällen**: `HJALP.DUSK` per antal klara, 0 vid noll och 0,75 vid fem, så att kajscenen har sin kväll.

Resten av dokumentet (vad som byggts, rattarna, domarna, valen åt Kim, vad som ser fel ut, overifierat) skrivs när stegen är klara.
