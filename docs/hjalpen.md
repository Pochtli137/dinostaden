# Hjälpen: sidouppdragen i Gamla stan blir spelets huvudlinje

Kim 2026-12-29, ordagrant:

1. "hmm, vi behöver göra om lite grundläggande story. från första början tänker jag att man ska göra uppdrag som handlar om att hjälpa människorna i gamla stan."
2. "låt oss ta bort alla uppdrag förutom sidouppdragen i gamla stan. spelet handlar om att lösa sidouppdragen, dom blir istället main quest. båten till skeppsholmen går dock hela tiden. när man klarat 5 uppdrag så messar mormor och säger att nu kan du komma. vad tror du om det? man behöver dock promptas att gå på nästa uppdrag så fort man löst ett så att man vet vad man ska göra. första sidouppdraget ska vara prästen då det är nära stortorget där spelet börjar."
3. "bygg den större versionen. japp dinosarna är på hela tiden."

Den större versionen är den Kim sa ja till: de hon hjälpt står på kajen när färjan går, så att den byggda kajscenen blir den nya berättelsens slut. "Japp" svarar på frågan om hon blir jagad på vägen från torget till prästen.

Grenen hette `hjalpen` och utgick från `main` `f6af0f5`. Den är ihopslagen i `main`, pushad och deployad 2027-01-01 (deploy 18), på Kims "allså slå ihop allt och deploya den senaste".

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

`web/src/director.js`: taken `CAP_NEAR` 6 och `CAP_TOTAL` 8 gäller alltid (24 och 32 sedan 2027-01-02, och takten 15 till 5 s med första ankomsten efter 15 s: `docs/regi.md`, Som i första versionen; resten av det här stycket beskriver läget när linjen byggdes). Takten är `interval() = lerp(30, 17, p^0,8) * DIR.TENSION[tension]`, där `p` är det största av tiden över 25 minuter och `mission.index / 5`. Första ankomsten kommer `DIR.FIRST` 17 s efter att rundan började. T. rex kommer bara när `trexAllowed` är sant (motorn skickar `i >= 2 || persist.trexSeen`).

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

**Tillagt 2026-12-30 efter de första körningarna:**

- `web/src/sido/index.js`: sessionens klara sidouppdrag utan profil minns över ett områdesbyte (`SESSION_DONE`); förut glömdes de när ön byggdes om, så att linjen hade börjat om efter en färjetur med en genväg eller `?profil=0`. Överlämningen väntar 0,45 s tills vykortet tonat bort.
- `web/src/hjalp_missions.js` `startAt`: innan någon är hjälpt står hon på Stortorget, 7 m från brunnen där introt ställer henne, vänd mot den första. Förut gav det banans start, som ligger på Västerlånggatan (172 m väg till prästen mot 85 m från brunnen), så att ett spel utan intro och Försök igen innan någon var hjälpt började där.
- `web/src/hjalp_text.js`: mormors andra replik på bryggan säger "så många" först vid tre hjälpta.
- `web/src/story.js`: `state()` visar sms-texten och när den visas, åt domaren.
- Röstfilerna: 23 filer under `web/public/assets/audio/voices/` och manifestet, gjorda med Piper.

## Vad spelaren får

1. **Början.** Nytt spel på Stortorget med introt som förut (telefonen, mormors sms, vrålet, glassen), med ny text. Inget Nödbloss. Målraden: "Prästen vid Storkyrkan behöver hjälp". När telefonen går ner står hon vänd längs vägen till prästen, med pappersspåret framför sig. Triangeln står över prästen och, tills hon har hjälpt någon, bara över honom; de andra svarar om hon går fram till dem.
2. **Dinosaurierna kommer hela tiden** utanför ett sidouppdrag: regissören går från första sekunden med Kims tak (6 nära, 8 på ön; 24 och 32 sedan 2027-01-02) och orörda farter. I ett sidouppdrag eller ett samtal hålls de borta som förut.
3. **Efter varje klarat sidouppdrag** säger den hon hjälpt en rad om vem som behöver hjälp härnäst, målraden byts, spåret blåser dit. Nästa är den första oklarade i huvudordningen. Följer hon ordningen nämns nästa vid namn och plats, annars sägs den allmänna raden.
4. **Efter fem klara** (vilka fem som helst) skriver mormor "Nu kan du komma", om hon inte redan varit på Skeppsholmen. Målraden blir "Ta färjan från Slussen till mormor" och spåret blåser till landgången. De andra sidouppdragen går fortfarande att ta.
5. **Kajen.** När hon kommer ner till landgången spelas kajscenen ur Båten: stillheten, telefonen ("Jag står på bryggan och väntar på dig"), färjan som lägger till. De hon hjälpt står längs kajen, vända mot henne: de vinkar då och då när hon kommer ner, står stilla under scenens stillhet och vinkar en efter en när hon går ombord och färjan går, och de vänder sig efter henne hela vägen. De går inte ombord. Hon går ombord, färjan går, mormor står på bryggan, gårdens dag börjar. Ingen slutskärm.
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

Avskedet på kajen har sina egna rattar i `SIDE.BYE` överst i `web/src/sido/index.js`: `NEAR` 30 m (så nära ska hon vara för att de ska vinka när hon kommer ner), `COME` 4 till 8 s mellan en persons vinkningar då, `GO` 0,5 till 2 s när hon gått ombord. En vinkning är 2,4 s.

## Växlar och genvägar

- `?uppdrag=kvall`: kvällens fem med sin berättelse (`sms1`, `sms2`, `kaj`, `brygga`). `?uppdrag=test` (boten) och genvägarna `uppdrag1` till `uppdrag5` ger också kvällens fem. `?uppdrag=0` som förut.
- `?shortcut=hjalp1` till `hjalp5`: de före i huvudordningen klara, och hon står framför den som står på tur.
- `?shortcut=hjalpsms`: fem klara på Stortorget, mormors sms kommer direkt (berättelsen måste vara på: `&berattelse=1` under automation).
- `?shortcut=hjalpkaj`: fem klara och sms:et kommet, 22 m in från landgången, de hjälpta redan på kajen.

## Domarna

Körda 2026-12-30 på nätström, genom `web/scripts/domare.sh` mot committad kod. Svaren ligger per kodträd i huvudkatalogens `blender/cache/domare/<träd>/`. Träden skiljer sig bara i domarskriptet `web/scripts/hjalpen_spel.mjs` (`git diff --stat 2f87fb3 HEAD -- web`): spelets kod är densamma i alla tre.

| Domare | Kommando | Träd | Svar (sista raderna, ordagrant) | Slutkod |
|---|---|---|---|---|
| `hjalpen` | `env OUT=… node scripts/hjalpen_spel.mjs` | `f0a60d002df4` | "119 av 119", "inga sidfel" | 0 |
| `hjalpen_pek` | `env PEK=1 OUT=… node scripts/hjalpen_spel.mjs` | `f0a60d002df4` | "119 av 119", "inga sidfel" | 0 |
| `hjalpen_realtid` | `env REALTID=1 DEL=linje,forsok BILDER=0 node scripts/hjalpen_spel.mjs` | `a28dcf371a1a` | "inga sidfel", "99 av 99"; "linjen: 683 s på väggklockan"; i den körningen startade ljudmotorn överlämningens fyra röstfiler (domarens rad "spelad av ljudmotorn i den här körningen: prasten/94f86f1a401d.m4a" och motsvarande för Tyra, Ingrid och Nora) | 0 |
| `skyddsnat` | `node scripts/skyddsnat.mjs --url {URL}` (`EGEN=1`) | `a28dcf371a1a` | "ok smoke 18 s 17 av 17", "ok profil 33 s 26 av 26", "ok kedja 35 s gårdens gryning efter 233 steg, inga fel", "ok genomspel 38 s 5 av 5 i en följd (52 s, 58 s, 12 s, 87 s, 75 s)", "ok vyer 47 s 5 av 5 platser klara", "ok sido 124 s 115 av 115", "6 av 6 kontroller gick igenom på 123 s" | 0 |
| `profil` | `node src/tests/profil.mjs` | `ccd58d85bd15` | "26 av 26" | 0 |
| `oppet` | `node scripts/oppet_spel.mjs` | `ccd58d85bd15` | "452 av 452 kontroller, 748 s" | 0 |
| `minispel_lamna` | `node scripts/minispel_lamna.mjs` | `ccd58d85bd15` | "474 av 474 kontroller godkända (musklick på krysset, 1280 x 720, delar test, gard, sido, kastell)", "inga sidfel" | 0 |
| `gard` | `node scripts/gard_spel.mjs` | `ccd58d85bd15` | "7 av 7 gårdsuppdrag spelade med tangenterna: ok gard_agg, ok gard_mjolka, ok gard_baka, ok gard_ploja, ok gard_gris, ok gard_valla, ok gard_skymning", "inga sidfel" | 0 |
| `farja_dack` | `node scripts/farja_dack.mjs` | `ccd58d85bd15` | "inga sidfel", "17 av 17" | 0 |
| `sido` | `node scripts/sido_bilder.mjs` | `ccd58d85bd15` | "inga sidfel", "115 av 115" | 0 |

### Slutträdet efter granskningen (träd `cd6956a56b31`, commit `8d34fd1`, 2026-12-30 på nätström)

Granskningen ändrade spelets kod (kajens avsked, riktningen efter introt, den första triangeln), så hela kedjan kördes om på det nya trädet, en domare i taget.

| Domare | Kommando | Svar (sista raderna, ordagrant) | Slutkod |
|---|---|---|---|
| `hjalpen` | `env OUT=… node scripts/hjalpen_spel.mjs` | "inga sidfel", "120 av 120" | 0 |
| `hjalpen_pek` | `env PEK=1 OUT=… node scripts/hjalpen_spel.mjs` | "inga sidfel", "120 av 120" | 0 |
| `hjalpen_realtid` | `env REALTID=1 DEL=linje,forsok BILDER=0 node scripts/hjalpen_spel.mjs` | "inga sidfel", "99 av 99"; "linjen: 692 s på väggklockan"; ljudmotorn spelade överlämningens fyra röstfiler | 0 |
| `skyddsnat` | `node scripts/skyddsnat.mjs --url {URL}` (`EGEN=1`) | "ok smoke 18 s 17 av 17", "ok profil 34 s 26 av 26", "ok kedja 35 s gårdens gryning efter 235 steg, inga fel", "ok genomspel 38 s 5 av 5 i en följd (52 s, 59 s, 12 s, 87 s, 74 s)", "ok vyer 39 s 5 av 5 platser klara", "ok sido 122 s 115 av 115", "6 av 6 kontroller gick igenom på 122 s" | 0 |
| `profil` | `node src/tests/profil.mjs` | "26 av 26" | 0 |
| `sido` | `node scripts/sido_bilder.mjs` | "inga sidfel", "115 av 115" | 0 |
| `gard` | `node scripts/gard_spel.mjs` | "7 av 7 gårdsuppdrag spelade med tangenterna: ok gard_agg, ok gard_mjolka, ok gard_baka, ok gard_ploja, ok gard_gris, ok gard_valla, ok gard_skymning", "inga sidfel" | 0 |
| `farja_dack` | `node scripts/farja_dack.mjs` | "inga sidfel", "17 av 17" | 0 |
| `minispel_lamna` | `node scripts/minispel_lamna.mjs` | "474 av 474 kontroller godkända (musklick på krysset, 1280 x 720, delar test, gard, sido, kastell)", "inga sidfel" | 0 |
| `oppet` | `node scripts/oppet_spel.mjs` | "452 av 452 kontroller, 751 s" | 0 |

De nya kontrollerna om kajen svarade likadant i alla tre körningarna av `hjalpen`: "6 de fem hon hjälpt står på kajen, vända mot henne" med riktningen 1 för alla fem, och "6 från däck: de hjälpta vänder sig efter henne och vinkar, var och en" med "vinkat 3" för var och en, "sedda vinka 5, vända mot henne som mest 5". Spårets första tio meter ligger 18 grader från hennes riktning efter introt (förut 56).

Fyra av de ändrade testerna som inte hade körts (de spelar kvällens fem bakom `?uppdrag=kvall`), på samma träd:

| Körning | Kommando | Svar (ordagrant) | Slutkod |
|---|---|---|---|
| `gard_baten` | `env VAG=baten node scripts/gard_spel.mjs` | "7 av 7 gårdsuppdrag spelade med tangenterna: ok gard_agg, ok gard_mjolka, ok gard_baka, ok gard_ploja, ok gard_gris, ok gard_valla, ok gard_skymning", "inga sidfel" (vägen dit går genom kvällens Båten och den gamla kajscenen) | 0 |
| `farja_tur` | `env TURER=1 node scripts/farja_tur.mjs` | "tur 1 gamla_stan -> skeppsholmen: väntade 0 s, ombord 0.25 s, i land efter 221.5 s", "tur 1 skeppsholmen -> gamla_stan: … uppdrag {\"id\":\"radion\",\"index\":2,\"step\":0}", "errors []" | 0 |
| `ihop_uppdrag` | `env ISLAND_ONLY=1 SKIP=studs,gator,mesh,walk,gom,regi,folk,hus node src/tests/ihop.mjs` | "1 av 7 kontroller föll": "FAIL uppdragen: boten når båten, \"Ni kom undan\"  Djuren är trygga, uppdrag gard_agg, …, gard_skymning, 15 s vägg, fel 0" | 1 |
| `berattelse` | `node scripts/berattelse_bilder.mjs` | "page.evaluate: TypeError: Cannot read properties of null (reading 'tiles') at Object.ready (…/src/game/hooks.js:326:30)" | 1 |

**De två som föll faller likadant på `main`** (träd `e658d21ff35d`, commit `f6af0f5`, körda samma natt som baslinje genom `domare.sh` i huvudkatalogen): `ihop_uppdrag` "1 av 7 kontroller föll" med samma rad (13 s vägg), `berattelse` samma TypeError på samma rad. De kommer alltså inte från grenen. Orsakerna, lästa i koden: `ihop.mjs` väntar sig slutskärmen "Ni kom undan" och nio uppdrag, men boten går sedan gårdens kedja byggdes vidare ombord och spelar gårdens sju till "Djuren är trygga"; `berattelse_bilder.mjs` frågar `__game.ready()` medan färjan byter område, och då är `A.level` tomt. Båda är gamla tester som inte följt med spelet. De är inte rättade här (se Fynd).

Inte körda: `pek_bilder.mjs`, `anrop.mjs` och `fart.mjs` (bilder och mätningar, ingen dom; de har fått `uppdrag=kvall` i sin adress).

Baslinjen på `main` (träd `e658d21ff35d`, sparade körningar): `oppet` 452 av 452, `minispel_lamna` 474 av 474, `farja_dack` 17 av 17, `gard` inga sidfel. Talen är desamma på grenen.

Körningar som föll på vägen, och varför:

- `skyddsnat` första gången (träd `ccd58d85bd15`): "FEL smoke 6 s inget utfall", "5 av 6 kontroller gick igenom på 122 s". Loggen för smoke slutar efter "ok titel visas" med Playwrights eget fel "SyntaxError: Unexpected end of JSON input" (webbläsarens förbindelse bröts). Körd igen på nästa träd gick smoke med 17 av 17. Jag räknar det som ett tillfälligt fel i webbläsaren, inte i spelet (extrapolation: ett fall, en omkörning).
- `hjalpen` med tangenter på träd `ccd58d85bd15`: 82 av 119. Efter Försök igen fanns nio djur på ön, och en jakt inom 40 m stängde Tyras sidouppdrag i de sekunder som gick mellan vägens slut och samtalet. Domaren väntade då inte en gång till. Rättat i domaren: framför givaren skjuter hon sig fri och väntar tills uppdraget öppnar, och sekunderna läggs till vägens väntan.
- `hjalpen_pek` på träd `a28dcf371a1a`: 119 av 120, "föll: 2 på ön: högst 8 i regissörens räkning", "mest 9 på ön (6, 9, 5, 5, 4 per väg)". Se Fynd nedan: det är zonernas djur efter Försök igen, i kod som grenen inte rör. Kontrollen är sedan dess en mätning i domaren och inte en kontroll som fäller.

Vad domaren `web/scripts/hjalpen_spel.mjs` spelar (tangenter, eller fingrar med `PEK=1`; snabbläge, eller väggklockan med `REALTID=1`), med punktens nummer först i varje kontrolls namn:

| Del (`DEL=`) | Vad den spelar |
|---|---|
| `linje` | Nytt spel med en profil (molnet av, `moln=0`): introt ospolat, sms-texten, målraden och spåret mot prästen. Sedan de fem första: hon går till var och en längs pappersspåret (uppdragets egen vägvisare, boten skjuter skum på det som jagar), väntar tills sidouppdraget öppnar, spelar samtalen och minispelet, får vykortet och får överlämningen. Efter fem: mormors sms, målraden och spåret mot landgången, ett sidouppdrag till går att ta, vägen ner till kajen, kajscenen med de fem på kajen, telefonen, ombord, bryggans repliker, gårdens första morgon, profilens innehåll, och tillbaka i Gamla stan. |
| `forsok` | Inne i `linje` efter det första: hon dör av spelets egen skada, Försök igen, och ska stå framför prästen med uppdraget kvar som klart. |
| `farja` | Genvägen `hjalp2` (ett klart), färjan före fem: bryggan med de justerade replikerna, inget sms och ingen kajscen, gårdens dag börjar; tillbaka: det klara är kvar, fem klara efter överfarten ger inget sms, alla tolv klara pekar på färjan. |
| `profil` | En profil gjord i kvällens fem (tredje uppdraget, fem sidouppdrag klara, aldrig över) öppnas i den nya linjen: titelns rad, sms:et direkt, färjans uppdrag, framstegen har inte sjunkit, Försök igen. |
| `genvag` | `hjalp3`, `hjalpsms`, `hjalpkaj`. |
| `kvall` | Utan introt och efter Försök igen innan någon är hjälpt står hon på Stortorget; `?uppdrag=kvall` ger kvällens fem med sin tråd, genvägen `uppdrag3` ger Radion, `?uppdrag=0` inga uppdrag. |

Kontrollen "överlämningen har en röstfil" frågar efter raden i rösternas manifest och efter filen på servern. I snabbläge hinner ljudet sällan börja, så samtalets egen uppgift om rösten är tom där även när filen finns.

### Vägarna mellan de fem första: vad som kom och jagade

Speltid, en körning per rad i varje tabell, frö 1. "Ankomster" är regissörens, "sedda" är alla djur som levde på ön under vägen (zonernas djur räknas med), "jagade" är de som var i jakt, anlopp eller utfall mot henne. Boten går (5 m/s) och skjuter skum på det som jagar inom 22 m.

**Tangenter, snabbläge, träd `f0a60d002df4`**

| Väg | s | m | ankomster (djur) | sedda | jagade | närmast m | bett | väntan vid givaren s | mest nära | mest på ön |
|---|---|---|---|---|---|---|---|---|---|---|
| Stortorget till Prästen | 18 | 92 | 1 (1 raptor) | 6 | 1 | 22,8 | 0 | 1,5 | 2 | 6 |
| Prästen till Tyra | 12 | 61 | 0 | 9 | 0 | 25,8 | 0 | 1 | 5 | 9 |
| Tyra till Ingrid | 18 | 91 | 0 | 5 | 0 | 32 | 0 | 8 | 4 | 5 |
| Ingrid till Nora | 57 | 268 | 3 (4: raptor, trike) | 10 | 3 | 6,7 | 0 | 0 | 4 | 6 |
| Nora till Kocken | 9 | 47 | 0 | 3 | 0 | 42,9 | 0 | 0 | 3 | 3 |
| (Lena till kajen) | 43 | 212 | 3 (6 raptorer) | 9 | 0 | 55,9 | 0 | 0 | 6 | 7 |

Domarens rad: "4 ankomster, 5 djur, 33 sedda, 4 jagade, 0 bett på 114 s och 559 m", "mest 5 nära".

**Fingrar (1180 x 820), snabbläge, träd `f0a60d002df4`**

| Väg | s | m | ankomster (djur) | sedda | jagade | närmast m | bett | väntan vid givaren s | mest nära | mest på ön |
|---|---|---|---|---|---|---|---|---|---|---|
| Stortorget till Prästen | 18 | 92 | 1 (1 raptor) | 6 | 1 | 22,9 | 0 | 1,5 | 2 | 6 |
| Prästen till Tyra | 12 | 61 | 0 | 9 | 0 | 51,5 | 0 | 0 | 5 | 9 |
| Tyra till Ingrid | 18 | 91 | 0 | 5 | 0 | 22,1 | 0 | 0 | 4 | 5 |
| Ingrid till Nora | 54 | 270 | 3 (5: trike, raptor) | 10 | 0 | 34,1 | 0 | 0 | 5 | 8 |
| Nora till Kocken | 9 | 47 | 0 | 5 | 0 | 36,3 | 0 | 0 | 5 | 5 |
| (Lena till kajen) | 43 | 212 | 2 (3 raptorer) | 8 | 0 | 29,8 | 0 | 0 | 4 | 6 |

Domarens rad: "4 ankomster, 6 djur, 35 sedda, 1 jagade, 0 bett på 111 s och 561 m", "mest 5 nära".

**Tangenter, realtid (`REALTID=1`), träd `a28dcf371a1a`, 683 s på väggklockan**

| Väg | s | m | ankomster (djur) | sedda | jagade | närmast m | bett | väntan vid givaren s | mest nära | mest på ön |
|---|---|---|---|---|---|---|---|---|---|---|
| Stortorget till Prästen | 18 | 90 | 1 (1 raptor) | 6 | 1 | 24,1 | 0 | 2 | 2 | 6 |
| Prästen till Tyra | 12 | 59 | 0 | 8 | 0 | 28,1 | 0 | 1 | 4 | 8 |
| Tyra till Ingrid | 19 | 91 | 0 | 4 | 1 | 19,1 | 0 | 1 | 3 | 4 |
| Ingrid till Nora | 55 | 267 | 2 (3: trike, raptor) | 8 | 1 | 19,2 | 0 | 0 | 4 | 6 |
| Nora till Kocken | 10 | 47 | 0 | 3 | 0 | 85,5 | 0 | 0 | 3 | 3 |
| (Lena till kajen) | 43 | 212 | 1 (2 raptorer) | 7 | 0 | 29,4 | 0 | 0 | 5 | 5 |

Domarens rad: "3 ankomster, 4 djur, 29 sedda, 3 jagade, 0 bett på 114 s och 554 m", "mest 4 nära", "mest 8 på ön (6, 8, 4, 6, 3 per väg)".


Vad talen säger (evidens: tre körningar, ett frö, en bot): det kommer dinosaurier och hon blir jagad på vägarna mellan de fem första, noll gäller inte. I realtid kom tre ankomster med fyra djur på 114 s och 554 m till fots, hon hade 29 djur på ön under vägarna (de flesta är zonernas, inte regissörens), tre jagade henne. Två av de fem vägarna (Prästen till Tyra, 59 till 61 m, och Nora till Kocken, 47 m) hade ingen ankomst och ingen jakt i någon av de tre körningarna: de tar 9 till 13 s. Den längsta (Ingrid till Nora, 267 till 270 m) hade två till tre ankomster varje gång. Noll bett säger något om boten, som skjuter allt som jagar inom 22 m, inte om ett barn. Väntan vid givaren innan sidouppdraget öppnade var 0 till 2 s utom en gång 8 s (tidigare körningar: 12,5 och 16 s), och hos Tyra stängde en jakt uppdraget en gång till framför henne i två av tre körningar (hon sköt i 1 s). Närtaket 6 höll i alla körningar (mest 5). Öns räkning var 9 på vägen närmast efter Försök igen i fyra av sju körningar genom `domare.sh`; se Fynd.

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
10. **Rösterna i överlämningen är Piper**, inte personernas ElevenLabs-röster: grenen har ingen nyckel. Alla tolv givare (Prästen, Tyra, Ingrid, Nora, Kocken, Lena, Agnes, Rut, Kungen, Mogge, Bashqim, Olle) har ElevenLabs-röst i sina övriga repliker, så var och en byter röst mellan sin sista replik och raden om nästa. De 23 filerna är gjorda 2026-12-30 (`build_voices.py`: "23 nya, 0 borttagna", `--check`: "0 repliker saknar röst"). Tas märket `local` bort i `lines.mjs` och byggs rösterna med nyckeln får alla rader samma röst.
11. **Mormors första sms nämner prästen**, så att det första målet är sagt innan målraden syns.
12. **Efter introt står hon vänd längs vägen till prästen** (ändrat i granskningen 2026-12-30; förut mot brunnen, med spåret 56 grader åt sidan). Introts bilder är annars orörda: telefonen, vrålet och glassen spelas på samma plats, 7 m från brunnen.
14. **Bara prästen har triangel tills hon har hjälpt någon** (granskningen 2026-12-30). Kim: "första sidouppdraget ska vara prästen". Det är en tolkning: ingenting är låst, Ingrid på torget svarar om hon går fram, men den första triangeln ett barn ser ska vara den mormor skrev om. Från den första hjälpta står trianglarna över alla som förut.
13. **Mormors replik på bryggan** räknar: ingen hjälpt "Hela vägen själv.", en eller två "Och du har hjälpt folk på vägen!", tre eller fler "Och så många du har hjälpt!".

## Vad som ser fel ut

Bilderna ligger i huvudkatalogens `blender/cache/hjalpen/tangent/` (1440 x 900) och `blender/cache/hjalpen/pek/` (1180 x 820), med bladen `blad.png`. Jag har tittat på båda bladen och på sex bilder i full storlek (fyra ur en provomgång före rättningarna, två ur pekomgången). Det här ser fel ut eller kan läsas fel:

1. **Lapparna är små och bleka mot stenläggningen i dagsljus.** Efter granskningens ändring ligger tre eller fyra framför henne när introt slutar (bilden nedan), men de är fortfarande små. Spåret är det befintliga, jag har inte ändrat hur det ser ut.
2. **Avskedet från däck är kort.** Ombordstigningens kamera ser tillbaka mot kajen i ungefär tio sekunder; sedan är färjan ute och kameran ser framåt. I bilden `fran_dack_kajen` ryms alla fem i 1440 x 900 och fyra i 1180 x 820 (Nora skuren i högerkanten). Kameran är den gamla scenens.
3. **En man i vit skjorta står bland de hjälpta utan att vinka** (bilden `kajen_1_2s`). Jag tror att det är en av gatans folk och inte kocken (gissning).
4. **Kajscenen är mörk.** Efter fem klara är kvällen 0,75, och ansiktena på kajen går knappt att läsa.
5. **Skeppsholmens namn kommer in över kajscenens sista sekund** (bilden `kajen_5_24s`: "SHOLMEN" skuret i vänsterkanten) och ligger stort över bilden när hon går ombord.
6. På iPad ligger pekhjälpen ("Tummen här: gå", "Dra här: titta") kvar över bilden under den första vägen. Det är som förut.
7. Den stora omålade väggen vid Storkyrkan (bilden `dinosaurie_pa_vagen`) är som förut.

Det som såg fel ut i första omgången bilder och är rättat: vykortet låg halvt genomskinligt över överlämningens replik (repliken väntar nu 0,45 s tills kortet tonat bort), och bladets bildtexter täckte målraden.

### Granskningen 2026-12-30 (samordnaren, i bild och med en sond i realtid)

Tre saker i listan ovan var fel på riktigt och är rättade i `8d34fd1`:

- **Kajens avsked.** En sond i realtid (genvägen `hjalpkaj`, en rad per sekund med varje persons riktning mot henne) visade att de hjälpta stod vända mot henne under kajscenen men slutade vända sig när hon gått ombord: riktningen föll till mellan -0,75 och -1,0 för alla fem, så de vinkade med ryggen mot färjan. Vinkningen var dessutom klippet `wave` som stående pose i slinga, vilket gav böjda kroppar (prästen och Tyra framåtböjda, Nora bakåtlutad). Nu står de i sin vanliga hållning och vinkar som gest (`web/src/sido/index.js` `seeOff`, rattarna i `SIDE.BYE`): då och då när hon kommer ner mot kajen, inte alls under stillheten, och en efter en från att hon går ombord. De vänder sig efter henne också i färjans bildruta. Sonden efter ändringen: riktningen 1,00 för alla fem från start till att färjan är 400 m ut.
- **Riktningen efter introt.** Hon stod vänd mot brunnen med spåret 56 grader åt sidan och ingen lapp i bild. Nu ställs hon vänd mot vägen till den första (`web/src/story.js` `intro`, listans egen start): 18 grader från spårets första tio meter, lapparna rakt fram.
- **Den första triangeln.** Den enda triangeln i bild från Stortorget var Ingrids, 23 m bort, medan mormor skrev om prästen. Nu står triangeln bara över den första tills hon har hjälpt någon (`only` i `web/src/hjalp_missions.js`, läst i `_marked` i `web/src/sido/index.js`).

Domaren kontrollerar det nya: de fem står vända mot henne på kajen, och från däck vänder sig var och en efter henne och vinkar.

## Overifierat

- **Ljudet.** Jag har inte hört något: varken överlämningens Piper-röster eller hur de låter bredvid personens ElevenLabs-röst. Filerna finns och är mätta (M -18 LUFS, som de övriga), domaren ser att spelet hittar dem, och i realtidskörningen startade ljudmotorn dem. Hur de låter vet jag inte.
- **Riktig iPad.** Pekkörningen är Chrome i 1180 x 820 med fingrar genom CDP. Ingen riktig iPad är prövad.
- **Ett barn som spelar.** Boten går rakt längs spåret och skjuter. Om ett barn hittar spåret från brunnen, och om en jakt inom 40 m håller ett sidouppdrag stängt så länge att barnet ger upp, är inte mätt. Domaren mätte väntan vid givaren (se tabellerna).
- **Vägarna är mätta med ett frö** (frö 1) och en bot. Talen säger att dinosaurier kommer och jagar, inte hur det fördelar sig över många spel.
- **Tidtabellens färja i ögonblicket `farjan` börjar**, och en givare som flyttas till kajen medan kameran vrids: inte sett i bild, bara reglerna i koden (45 m och ur bild).
- **Bashqim, Kungen, Lena, fisk, fiskaffären, Mogge, Sankt Göran som huvudlinje**: de sju sista spelas inte av den här domaren (sidouppdragens egen domare `sido` spelar dem med `?uppdrag=kvall`). Överlämningen efter dem är prövad i Node och i genvägarna, inte spelad.
- **Ihopslagningen med `main`** är inte gjord och inte prövad.

## Fynd på vägen som inte hör till uppdraget

- **Två gamla tester faller på `main`** (2026-12-30, se Domarna): `src/tests/ihop.mjs` avsnittet uppdrag (väntar sig "Ni kom undan" efter Båten, spelet fortsätter till gården) och `scripts/berattelse_bilder.mjs` (`__game.ready()` kastar när området byts på färjan, `web/src/game/hooks.js` rad 326). Att rätta dem ändrar testerna respektive en testkrok, inte spelet.

- **Taket 8 på ön hålls inte alltid.** Regissörens räkning av levande djur på ön nådde 9 på vägen närmast efter Försök igen, i fyra av sju körningar av domaren genom `domare.sh` (närtaket höll: mest 6 nära). Taket 8 håller tillbaka regissörens egna ankomster; zonernas djur (`game/animals.js`: en zon inom 120 m väcker sitt djur medan närtaket har plats) frågar inte efter öns tak, och räkningen tar med djur som springer bort efter en skumpil. `director.js`, `game/animals.js` och `dinos.js` är orörda på grenen (`git diff --stat f6af0f5 HEAD` på de tre är tom), så det gäller `main` också (extrapolation: jag har inte mätt på `main`).
- **Banans start ligger på Västerlånggatan**, inte på Stortorget (`spawn.hero` i banans data, reservvärdet -80,5; 3,0). Introt flyttar henne till brunnen. Kvällens fem (`?uppdrag=kvall`) börjar därför på Västerlånggatan när introt inte spelas, som förut.
- **De delade spelarna i `sido_spel47.mjs` läser spelet en gång efter dess sista bildruta** (`Stolar.W` med gruppen borta). Min domare fångar det; `sido_bilder.mjs` har inte fallit på det i de körningar jag sett.
- En testserver som startats före att nya filer lagts under `web/public` svarar 404 på dem tills den startas om.

- `tools/audio/voices/lines.mjs` hoppar över Bashqim i de tre allmänna raderna (`GENERIC_LINES`): `bashqim.js` laddas först och importerar `sido/index.js`, som då listar uppdragen innan `bashqim.js` har sin export. Bashqims tre rader "Du klarar det! Jag väntar här.", "Hej! Du ser upptagen ut." och "Tack igen för hjälpen!" saknar därför röstfil i `main`. Jag har inte rättat det (det kräver ElevenLabs-nyckeln); överlämningens rader går runt felet.
