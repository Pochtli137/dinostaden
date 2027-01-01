# Sidouppdragen i Gamla stan (2026-11-22)

**På grenen `hjalpen` (Kim 2026-12-29, `docs/hjalpen.md`; inte ihopslagen) är de tolv sidouppdragen i Gamla stan spelets huvudlinje:** efter varje klarat säger personen vem som behöver hjälp härnäst (i samtalet, efter vykortet), målraden och pappersspåret pekar dit, och efter fem klara skriver mormor att hon kan komma. Ordningen hon leds i är `HJALP.ORDER` i `web/src/hjalp_missions.js`; albumets ordning (`order` i varje uppdragsfil) är orörd. Alla tolv går att ta när som helst (`sideOpen` på huvudlinjens två uppdrag), och en jakt inom 40 m stänger dem som förut. `SIDE.OPEN` (Nödblossets och Pharmariums lugna steg) gäller bara kvällens fem, bakom `?uppdrag=kvall`.

Kim 2026-11-22: "lägg till sidequest minigames funktionalitet, tänker 10 stycken ... tonvikt på interaktion på människor och deras problem, man kan gå in i skyrim facing person mode när man väljer att anta ett sidequest ... det ska vara kopplat till gamla stan och så att man kan lära sig något om dess historia". Tillägg samma dag: "det får inte vara många dinosar" och "det ska inte vara svårt".

Ramverket och de tre första finns. Sju till byggs på samma ramverk (en fil var i `web/src/sido/quests/`).

## Vad hon ser

- **Personer med ett problem** står på sina riktiga platser: Bashqim med förkläde och keps vid sitt frukt- och grönsaksstånd utanför Munkbrohallen, kungen med krona och hermelinsmantel på Yttre borggården, rektor Lena med nyckelband vid Storkyrkoskolans dörr. När ett uppdrag går att ta tittar de efter henne när hon är inom 16 m.
- **En guldtriangel** (Kim 2026-11-22: "nån sorts triangel ovanför dom så att man kan aktivera dom") svävar med spetsen nedåt över huvudet på var och en som har ett uppdrag att ge just nu, och under ett uppdrag över den hon ska prata med härnäst (Lenas barn tills de är hittade). Den guppar, vänder sig alltid mot kameran, växer med avståndet (1 gång på 6 m, 3,4 gånger på 40 m) och syns svagt genom husen (en kopia ritad över allt med en tredjedels styrka), så att hon hittar personen från andra änden av gatan. Den försvinner när uppdraget är klart eller inte går att ta (en jakt inom 40 m, ett steg i kvällens uppdrag som inte är lugnt). `sido/marker.js`. Vinkningen och skylten "E Prata" är borta (`NPC.WAVE`).
- **Nära** (3,5 m) pulserar triangeln och en liten tangent "E" står bredvid den (inte på iPad). E, ett tryck på triangeln eller ett tryck på personen börjar samtalet.
- **Samtalet** (som i Skyrim): personen vänder sig mot henne och hon mot personen, kameran glider in över hennes högra axel med personens ansikte i bild, världen mörknar i kanterna under ett mörkt band, och replikerna kommer i en **textruta** nederst: mörk valnöt med en tunn sandstenskant, personens namn på en sandstensskylt i Orbitron över rutans kant (titlarnas material, `announce.js`), repliken stor i Avenir, orden ett i taget medan rösten läser. Svaren är sandstensknappar i Rajdhani, att välja med 1 2 3, pilarna och Enter, E eller mellanslag, musen eller fingret. Klick, mellanslag eller tryck visar hela repliken; nästa går vidare (och tystar rösten). Ett val antar uppdraget, ett säger nej (då finns det kvar).
- **Rösterna**: varje replik läses upp med personens egen röst (se Rösterna nedan).
- **Uppdraget** går som de vanliga: målraden, pappret i vinden som visar vägen (sedan 2026-11-22 några få lappar lågt över marken, mest där vägen svänger; se Lapparna nedan), minispelet på platsen. Under tiden finns inga dinosaurier.
- **Slutet**: personen berättar något sant och kort om platsens historia, och ett **vykort** flyger in (platsens namn, meningen, en liten bild). Vykorten sparas i profilen. Albumet: V i spelet eller knappen Vykort på pausskärmen.

## När sidouppdragen finns, och dinosaurierna

Ett sidouppdrag kan tas bara när
1. kvällens uppdrag står i ett lugnt steg: `SIDE.OPEN` i `sido/index.js`, i dag Nödblosset före nödblosset (steg 0) och Pharmarium innan hon gått in (steg 0), eller när uppdragen är av (`?uppdrag=0`) eller klara. På Skeppsholmen är varje steg av gårdens dag lugnt (nedan);
2. ingen dinosaurie jagar henne inom 40 m. Då hukar personerna med uppdrag där de står (så syns det varför ingen vill prata) och reser sig när jakten är över.

Medan ett sidouppdrag pågår, och medan hon pratar med någon (även med en person vars uppdrag är klart), tas varje dinosaurie bort (`removeDino`, utom en boss), regissören spelar inte (`director.update` med `playing: false`: inga ankomster, inga händelser) och spawnzonerna vaknar inte (`game/update.js`). Kvällens uppdrag står still under tiden (dess klocka och dess pappersspår vilar) och fortsätter där det var när sidouppdraget är klart.

Varför så: Kim vill inte ha många dinosaurier och att det ska vara lätt; ett sidouppdrag är en paus i jakten, och de lugna stegen är de där inget av kvällens drama har börjat (inga följare, ingen belägring, ingen boss). Ett steg läggs till i `SIDE.OPEN` med uppdragets id och stegets index.

**På Skeppsholmen (Kim 2026-12-14: "jag vill att alla saker ska vara spelbara innan man klarat alla mormors"):** gårdens sju uppdrag har `sideOpen: true` (`farm_missions.js`) och är öppna i alla sina steg, så Kastellholmens äventyr kan tas var gårdens dag än står. Det som gäller i Gamla stan gäller här: gårdens uppdrag står stilla (klockan, räkningen av djuren, pappersspåret), målraden är sidouppdragets och blir gårdens igen efteråt. Dessutom väntar Mormor: hennes triangel, E och det samtal som annars börjar av sig självt efter 6 s är av medan ett sidouppdrag pågår (`farm_talk.js` `held`, från `game/update.js`). Utan det kunde hennes samtal hållas mitt i ett äventyr, och minispelet började i samma stund som äventyret tog slut, var hon än stod. Vad varje steg av gårdens dag gör står i `docs/gard.md` (Sidouppdrag mitt i dagen). Ett uppdrag i Gamla stan får samma öppenhet med `sideOpen: true`; inget av de fem har det, och de stegen står i `docs/las.md` som lås för Kim att ta ställning till.

Försök igen, Spela igen och en ny runda (`round.js` `resetRound`) avbryter ett påbörjat sidouppdrag; ett klart förblir klart.

## Filerna

| Fil | Vad |
|---|---|
| `web/src/sido/index.js` | `SideQuests` (hanteraren), `QUESTS` (alla filer i `quests/`, ordnade efter `order`), `SIDE` (avstånd, `OPEN`), stegen `talkTo` och `playGame` |
| `web/src/sido/talk.js` | `Talk`: samtalsläget (kameran, bandet, textrutan, valen, rösten; tangenter, mus, pek) |
| `web/src/sido/marker.js` | `QuestMarker`: guldtriangeln över den som har ett uppdrag; `keyCapCss` (tangenten E bredvid) |
| `web/src/voices.js` | `Voices`: replikernas ljudfiler ur `assets/audio/voices/manifest.json`, hämtade i förväg per person, uppspelade genom ljudmotorn (`engine.js` `speech`, musiken 5 dB ner), webbläsarens egen svenska röst när en fil saknas |
| `tools/audio/voices/` | `build_voices.py` (rösterna), `lines.mjs` (alla repliker ur uppdragsfilerna), `measure.py` (tonhöjd, takt och nivå per person) |
| `web/src/sido/npc.js` | `Npc`: en person ur folket (`people.js`-varianterna och klippen) med rekvisita, vändning, huvudet mot henne, vinkning, gester, korta promenader; `heroSideClips` |
| `web/src/sido/props.js` | Rekvisitan: `apron`, `cap`, `crown`, `cape`, `collar` (prästkrage), `lanyard`, `basket` |
| `web/src/sido/sets.js` | Saker i gatan: `fruitStand`, `van`, `crate`, grönsakerna `VEG` |
| `web/src/sido/vykort.js` | `showCard`, `openAlbum`, bilderna `ART` |
| `web/src/sido/quests/*.js` | Ett uppdrag per fil |
| `web/src/minigames/lador.js`, `bugning.js` | De två nya minispelen |
| `tools/anims/build_side_clips.py` | Klippen: hjältarnas `bow`, `curtsy`, `carry`, `carry_idle` (`assets/anims/side_girl15.glb`, `side_boy15.glb`) och folkets `wave`, `nod`, `no`, `fold`, `bow`, `curtsy`, `carry` (`side_people_f.glb`, `side_people_m.glb`). `--sheet` ger streckgubbar i `blender/cache/sido/` |
| `web/scripts/sido_bilder.mjs` | Spelar de tre headless med tangentbord (eller `PEK=1` med fingrar) och tar bilder till `blender/cache/sido/` |
| `web/src/sido/quests/fiskaffaren.js`; `web/src/minigames/meta.js`; `web/scripts/sido_spel/fiskaffaren.mjs` | Uppdrag 14 (Metet vid Gamla Stans Fisk), dess minispel och dess spelare för `sido_bilder.mjs` |
| `web/src/sido/quests/mogges.js`; `web/src/sido/sushibar.js`; `web/src/minigames/sushi.js`; `web/scripts/sido_spel/mogges.mjs` | Uppdrag 15 (Sushin inne på Mogges), sushibaren och maten i kod, minispelet och spelaren för `sido_bilder.mjs` |
| `web/src/sido/apple.js`; `web/scripts/sido_spel/bashqim.mjs`; `tools/audio/sfx/apple_sfx.py` | Äpplet hos Bashqim, dess prov och dess ljud |
| `web/src/sido/quests/trotzig.js`, `borshuset.js`, `freden.js`; `web/src/minigames/paketet.js`, `ordlistan.js`, `duka.js`; `web/scripts/sido_spel/` | Uppdrag 8 till 10, deras minispel och deras spelare för `sido_bilder.mjs` (`QUESTS=trotzig,borshuset,freden`) |

Inkopplat (små ändringar): `game/area.js` (`sideQuests()` i `regionDrama`, `dispose` i `dropRegion`), `game/update.js` (ett sidouppdrag som äger bildrutan, hållet), `game/state.js` (`A.side`, `ROUND.pause`), `game/round.js` (`A.side.reset()`), `game/input.js` (`ROUND.pause`), `game/hooks.js` (`__game.side()`, `__game.sido()`), `missions.js` (stegtypen `talk`), `minigames/index.js` (vilken spelfil som helst laddas, ingen lista att ändra), `hero.js` (`addClips`, `scripted`, `unscript`), `save.js` (schema 4: `side`). `?sido=0` stänger av.

## Uppdrag i andra områden (2026-12-01)

Ramverket byggs i varje område med folk (`game/area.js` `sideQuests`). Ett uppdrag med `region: 'skeppsholmen'` finns bara där; utan `region` hör det till Gamla stan. Kastellholmens äventyr (`quests/vraket.js`, `flaggkuppen.js`, `larmet.js` och sedan 2026-12-26 `flygturen.js`, `docs/kastellholmen.md`) är sådana uppdrag. De finns från början, alla på en gång (2026-12-14; `when(side)` finns kvar i ramverket för ett uppdrag som bara ska finnas ibland, som Dukningen). Det som delas ligger i `sido/kastell.js`, och `card.hello` för vykortets hälsning ("Hälsningar från Kastellholmen!"). De spelas headless av `web/scripts/kastell_spel.mjs`, som `sido_bilder.mjs` spelar Gamla stans, och i tre ordningar och mitt i gårdens dag av `web/scripts/oppet_spel.mjs`.

Flygturen (`order: 16`) lade tre saker till ramverket (`sido/index.js`), som ett annat uppdrag kan använda:

- **`again(T, side)` får lämna tillbaka ett minispelssteg.** Ett klart uppdrags `again` är annars bara ett samtal. Lämnar det tillbaka `playGame(...)` med `free: true` startas spelet, utan att resultatet sparas och utan att uppdraget blir oklart (Ebbas turer till).
- **`world`.** Ett minispel som sätter `world` låter gårdens djur och färjan gå vidare medan det har bilden (`game/update.js`), och dess `lead()` ger en punkt som öns delar laddas runt.
- **`env`** finns i det som ges till uppdragen och minispelen (`game/area.js`): himlens spegelbild, för ett material som ska blänka som spelets guldstjärna.

Ebbas röst är Piper och inte ElevenLabs som de andras (avsnittet Rösterna): `tools/audio/voices/build_voices.py` har tabellen `LOCAL` för en person som talar med Piper bredvid rollistan `CAST`, och ett namn i `CAST` går före.

## Ett nytt sidouppdrag (för nästa agent)

Lägg en fil i `web/src/sido/quests/`. Den hittas av sig själv (`import.meta.glob`). Kör sedan röstskriptet (Rösterna nedan), så får de nya replikerna röst; utan det läser webbläsarens egen röst dem. Mall:

```js
import { talkTo, playGame } from '../index.js';

export default {
  id: 'fisk',                 // unikt; också vykortets id i profilen
  order: 4,                   // ordningen i albumet
  name: 'Fisken', place: 'Gamla Stans Fisk',
  // den som har problemet: en av folkets tolv varianter (people.json), rekvisita (props.js), plats och riktning (grader, 0 = norr, medurs)
  giver: { name: 'Fiskhandlaren', variant: 'p04', props: ['apron:#2a5d8a', 'cap'], at: [-72.7, 264.0], heading: 180, pose: 'idle', prompt: 'Prata' },
  // fler personer (gömda tills uppdraget visar dem: hidden: true)
  people: [ /* { name, variant, props, at, heading, pose, hidden } */ ],
  // vykortet: en sann mening (källan i tabellen nedan), en bild ur vykort.js ART eller en egen SVG-sträng
  card: { title: 'Strömmen', stamp: 'FISK', art: 'munkbron', text: '...' },
  places(level) { return { /* punkter som stegen använder */ }; },
  set(P) { /* valfritt: en THREE.Group i gatan, finns hela tiden (sets.js) */ },
  async offer(T, side) {      // erbjudandet; true = antaget
    await T.say('Hej!', { anim: 'wave' });
    return (await T.ask('Kan du hjälpa mig?', ['Ja!', 'Inte nu.'])) === 0;
  },
  async again(T) { await T.say('Tack igen!'); },        // när uppdraget redan är klart
  busy: { Fiskhandlaren: 'Strömmen väntar!' },           // om man pratar med henne mitt i
  setup(M, how) { /* när uppdraget börjar: M.side.npc(namn) ger en person */ },
  steps: [
    playGame('fiska', 'Fiska i Strömmen', (P) => P.game, { need: 1 }),
    talkTo('Fiskhandlaren', 'Gå tillbaka till fiskhandlaren', async (T, M) => {
      await T.say('...'); // historien, sist en fråga med två svar så att hon själv avslutar
      await T.ask('...', ['Coolt!', 'Hej då!']);
    }),
  ],
  after(side) { /* valfritt: när vykortet är givet */ },
};
```

Stegen är `missions.js`-steg (`reach`, `pickup`, `wait`, `minigame`, `escort` ...) och två till:
- `talkTo(namn, målrad, async (T, M) => ...)`: gå till personen och prata (skylten visas, pappret leder dit). Klart när samtalet är slut.
- `playGame(spel, målrad, spot, { need, keepHero, hide })`: ett minispel ur `web/src/minigames/<spel>.js` på `spot(P) = { x, z, rot, stand: { x, z, h }, exit: { x, z, h } }`. `rot` vrider spelets ram (lokalt +z = `(sin rot, cos rot)` i världen). Hjältinnan teleporteras till `stand` och göms medan spelet går, utom med `keepHero: true` (spelet använder henne själv, som `bugning.js`). `ctx` till spelet har dessutom `hero`, `heroKind`, `npcs` (Map namn till `Npc`), `side`, `P`, `spot`.
- Ett steg av typen `talk` med `talks: { namn: async (T, M, npc) => ... }` låter henne prata med flera (Lenas barn), och `until(M)` säger när steget är klart.

Samtalet `T`: `await T.say(text, { anim, who })` (en replik; `who: 'hero'` är hennes egen), `await T.ask(text, [svar, ...])` ger svarets index. `anim` är en gest som personen gör medan den säger repliken: `wave`, `nod`, `no`, `bow`, `curtsy`, `fold` (armarna i kors), annars pratar den (`talk`). Personen: `npc.place(x, z, grader)`, `npc.pose('idle' | 'talk' | 'crouch' | 'fold' | 'carry')`, `npc.gesture(namn)`, `npc.walkTo(x, z, { run, done })`, `npc.look = hero | { x, z }`.

Språket: korta meningar för en nioåring, varma personer, lite humor; en replik högst ungefär 90 tecken (två rader på en iPad). Historien: en eller två meningar, sanna, med källan i tabellen nedan. `{namn}` i en replik blir profilens namn på skärmen; rösten säger repliken utan namnet (filen görs utan det). En person kan få en egen röst med `voice: { base: 'alma' | 'nst', semi, length }` i sin spec (giver eller people), annars väljs den ur figuren (people.json) och namnet.

## Rösterna (Kim 2026-11-22: "dom ska prata med en på riktigt")

```
tools/audio/voices/.venv/bin/python tools/audio/voices/build_voices.py           # nya och ändrade repliker
tools/audio/voices/.venv/bin/python tools/audio/voices/build_voices.py --check   # vilka saknar röst
tools/audio/voices/.venv/bin/python tools/audio/voices/measure.py                # tonhöjd, takt, nivå per person
```

Första gången: `uv venv tools/audio/voices/.venv --python 3.12 && uv pip install --python tools/audio/voices/.venv/bin/python piper-tts`; rösterna hämtas till `src_assets/piper/` (sha256 kontrolleras).

Skriptet läser alla repliker genom att köra uppdragsfilerna (`lines.mjs` laddar `web/src/sido/quests/*.js`, `farm_missions.js` `FARM_TALKS` och `sido/index.js` `GENERIC_LINES` genom Vites SSR-laddare och spelar varje samtal med en låtsas-`T` som skriver ner varje replik och prövar varje svar och båda hjältarna), så inget listas för hand. Varje replik: talsyntes med Piper lokalt (ingen tjänst på nätet), tonhöjd och takt per person (ffmpeg: omsampling för tonhöjden med takten kvar, tystnad bort i ändarna, mullret under 80 Hz bort), nivån satt så att momentan max är -18 LUFS som folkets ljud (`tools/audio/sfx`, kategorin people), toppar under -1,5 dBTP, AAC 64 kbit/s mono 44,1 kHz. Ut: `web/public/assets/audio/voices/<person>/<hash>.m4a` och `manifest.json` (nyckel `person|replik` som den står i filen, längd, nivå, licens). Namnet på filen är en hash av rösten och texten, så en ändrad replik eller röst ger en ny fil och den gamla tas bort.

Två svenska Piper-röster, var och en flyttad per person:

| Röst | Licens | Vem |
|---|---|---|
| `sv_SE-alma-medium` (en kvinna, Daniel Nylander, tränad på NST) | CC BY 4.0 (namnges i `krediter.html`) | Lena 0, Nora +1,5, Ingrid -1, Mormor -2,5 halvtoner; barnen +2,5 till +5 |
| `sv_SE-nst-medium` (en man, KBLab vid Kungliga biblioteket) | datamängden NST CC0, piper-voices-förrådet MIT | Bashqim +2,5, kocken 0 (snabb), kungen -1,5 (långsam) |

Den tredje svenska Piper-rösten (`lisa`) har ingen licens i sitt modellkort och används inte. Piper själv (GPL-3.0-or-later i det installerade paketet piper-tts 1.9.2 ur `OHF-Voice/piper1-gpl`, förut MIT; körd lokalt) ger inga rättigheter till ljudet.

I spelet (`voices.js`): manifestet hämtas när sidouppdragen eller gården laddar, personernas filer hämtas i bakgrunden (130 repliker, 4,1 MB, hålls komprimerade; högst 16 avkodade åt gången), och en replik spelas genom ljudmotorns UI-buss rakt i öronen (`engine.js` `speech`), med musiken 5 dB ner medan någon talar. M (ljud av) tystar rösterna. Saknas en fil (ett nytt uppdrag före skriptet), läser webbläsarens svenska röst (`speechSynthesis`) repliken med personens tonhöjd och takt ur manifestet. Hennes egna repliker (`who: 'hero'`) läses inte upp.

## Lapparna (Kim 2026-11-22: "behåll dom men gör dom mer subtila")

Papperslapparna som blåser före henne mot målet (`beacon_kinds.js` `trail`, `TRAIL`) visar fortfarande vägen, i Gamla stan, på gården och i sidouppdragen, men stillsammare: högst 28 (förut 56), 3,4 nya i sekunden (förut 7), mindre (0,75 till 1,05 av ett ark på 26 x 18 cm, förut 1,1 till 1,7), 2 till 10 cm över kullerstenen (förut upp till en halv meter) och nästan liggande, glidande 0,55 till 1 m/s längs gatan (förut 2 till 3,2) utan fladder. De föds 5 till 20 m fram längs vägen, tonas bort inom 2,5 till 5 m från henne och 3,5 till 7 m från kameran (inget i ansiktet eller framför linsen), och mest där vägen svänger: en lapp tas alltid där vägen 4 m längre fram har vänt 50 grader eller mer, och på en rak gata bara var femte. `?lappar=gamla` ger det gamla yrandet för jämförelse. Bilder: `web/scripts/lappar_bilder.mjs` (`LAPPAR=gamla` för före).

På Skeppsholmen (gården och Kastellholmen) tas en lapp på rak väg sex gånger av tio i stället för var femte (`GARD.TRAIL_BASE` i `farm_missions.js`, satt per område med `beacons.setTrailBase` i `game/area.js`): där är öppen mark nästan utan hörn, och med stadens tal syntes en eller två lappar.

### Var spåret blåser (genomgång 2026-12-01, Kim: "låt dom små papperslapparna som visar vägen vara kvar när det är lämpligt, även i minigames/uppdrag")

Regeln i `missions.js` `_wayGoal`: ett steg med en plats har spår dit (`reach`, `pickup`, `escort`, `talk`), också ett `wait` med `at`; ett steg vars plats flyttar sig säger den själv med `way(M)`, som frågas varje bildruta. Spåret tystnar 6 m före platsen (`BEACON.TRAIL_NEAR`). Medan ett sidouppdrag pågår vilar huvuduppdragets spår och sidouppdragets eget leder till guldtriangeln.

| Steg | Före | Nu | Varför |
|---|---|---|---|
| Nödblosset: till brunnen | på | på | |
| Nödblosset: håll ut, helikoptern vände | tyst | tyst | hon ska stanna där hon står |
| Pharmarium: in i apoteket, följet till skolan | på | på | |
| Radion: hämta radion | på | på | |
| Radion: radions två repliker (5 s var) | tyst | tyst | ingen plats, nästa uppdrag ger spåret |
| Källaren: följet till Den Gyldene Freden | på | på | |
| Källaren: håll värdshuset | tyst | tyst | hon ska stanna |
| Båten: följet till kajen | på | på | |
| Båten: stillheten vid kajen | tyst | tyst | en scen |
| Gårdens sex dagsuppdrag: till Mormor | på | på | loggen som sade "papperen inga" läste av i stegets första bildruta, innan vägen var funnen |
| Gårdens minispel och Mormors tack | tyst | tyst | egen kamera; tacket är 3,5 s |
| Skymningen: till Mormor | på | på | |
| Skymningen: hämta och led djuren | tyst | på | till närmaste väntande djur, sedan ladan |
| Skymningen: in i ladan och stäng porten | tyst | på | in i ladan när hon står utanför |
| Skymningen: natten och gryningen | tyst | tyst | hon är framme |
| Sidouppdragens samtal (alla tretton), Järnpojkens letande | på | på | leder till triangeln över den hon ska prata med |
| Lena: hitta barnen | på | på | till närmaste barn som inte är hittat (som förut) |
| Sidouppdragens minispel | tyst | tyst | eget bräde eller egen kamera, hon ställs på platsen |
| Metet (14): gå ner till kajen vid Mälartorget | fanns inte | på | ett eget steg (`reach`) före minispelet, så att spåret leder till platsen där hon metar |
| Sushin (15): ut till fisklådan utanför dörren, in igen till Mogge | fanns inte | på | givaren står inomhus, och före uppdraget blåser inget spår till en givare; två steg (`pickup` utanför dörren, `talk` med Mogge) gör att spåret leder ut genom dörren och in igen till disken |
| Flaggkuppen: smyg uppför backen | tyst | på | steget hade en plats (`at`) som aldrig lästes; spåret visar vägen, kilen på marken är fortfarande gåtan |
| En givare innan uppdraget är taget | tyst | tyst | huvuduppdragets spår går före; triangeln syns |
| Stjärnan | tyst | tyst | får aldrig ledas till |

Minispelen ska vara lätta (Kim): alltid minst en stjärna för den som spelar, generösa tider, inget sätt att misslyckas helt (tappar man något får man ett nytt), tre stjärnor utan perfekt spel. Inga vapen. Gränssnittet är `MiniGame` i `minigames/base.js` (`docs/minispel.md`), med pek och tangenter och `botInput` för headless.

Två krokar till (uppdrag 8 till 10): `when(side)` i uppdraget säger om det finns just nu; falskt tar bort personerna och saken i gatan tills det blir sant igen (`sido/index.js` `_places`; Den Gyldene Freden medan Källaren pågår). `defineProp(namn, (p, val) => ({ bone, obj }))` ur `props.js` lägger till ett eget plagg från uppdragets fil (kockmössan, budväskan, glasögonen, boken), så att `props.js` inte behöver ändras per uppdrag. Ett uppdrag vars minispel `sido_bilder.mjs` inte spelar själv får en egen spelare i `web/scripts/sido_spel/<id>.mjs` (`play(h)` under spelet, `after(h)` när vykortet är givet).

Profilen: `save.js` schema 4, `profil.side = { done: { id: { t, stars } }, cards: [id, ...] }`, `saves.sideDone(id, stars)`. Molnets regel: den som kommit längst vinner som förut, men vykorten slås ihop.

## De tre första

### 1. Lådorna: Bashqims frukt och grönt vid Munkbron (`quests/bashqim.js`, `minigames/lador.js`)

Bashqim (folkets `p06`, grönt förkläde, keps) står bakom sitt stånd på trottoaren söder om Munkbrohallens dörr (ståndet vid -158,5, 194,5; den vita bilen vid -176,5, 207 med bakdörrarna mot ståndet). Ryggen säger "aj aj aj". Minispelet: vid bilen väljer hon lådan han vill ha (pratbubblan över ståndet visar vilken; ← → och mellanslag, eller tryck på lådan; rätt låda börjar studsa efter 4 s), sedan går hon själv till ståndet och håller lådan rak med ← → (eller två stora knappar) när kullerstenarna tippar den; ↑ skyndar (fortare, mer tippning). En tappad låda: grönsakerna rullar, "Oj!", en ny låda vid bilen. Fem lådor; de hamnar i ståndets bakre rad och ligger kvar. Lådan hon tar försvinner ur raden vid bilen i samma stund, och de som är kvar står kvar på sina platser (Kim 2026-12-01; förut stod alla fem kvar hela spelet, eftersom lådan i famnen var en ny kopia: så var det byggt från början 2026-11-22, ihopslagningen per material var inte orsaken). En tappad låda står på sin plats igen när hon är tillbaka vid bilen. `sido_bilder.mjs` tar en bild före och efter varje tagen låda (`lador_tag_<n>_fore`, `_efter`) och räknar raden. Poäng: 0,25 för att spela, 0,55 för lådorna, upp till 0,2 för tiden (ingen efter 120 s), minus 0,03 per tappad. Stjärnor vid 0,2, 0,5 och 0,8.

Historien: Munkbron fick sitt namn av en bro till munkarnas ö (Gråmunkeholmen, i dag Riddarholmen), och vid Kornhamn lastade båtar från Mälaren av säd redan på medeltiden.

**Äpplet (2026-12-05, Kim: "Gör så att man kan få det där äpplet av bashqim").** När uppdraget är klart säger Bashqim "Ta ett äpple på vägen. Det är på huset!" varje gång hon pratar med honom. Förut fanns inget äpple att ta. Nu står en korg med sju äpplen på bordets främre rad (där en låda stod förut, `sets.js` `fruitStand({ free })` och `appleBasket`), och efter repliken tar hon ett med E eller pekknappen Ta äpple (samma plats och form som cykelns knapp; ett tryck på själva korgen går också). Äpplet lämnar korgen, flyger i en båge till hennes vänstra hand, hon lyfter det till munnen två gånger och det blir en urgröpning för varje tugga, sedan är det uppätet. Hon kan gå medan hon äter. Ingen ny ruta eller panel: bara E vid korgen och knappen.

- Valt: äpplet gör ingenting mer. Det är en snäll gest och ger varken liv, fart eller poäng (det enkla).
- Ett äpple per besök. Pratar hon med honom igen direkt säger han "Ett äpple om dagen räcker! Kom tillbaka en annan gång, så får du ett till." Har hon varit mer än 35 m bort är korgen full igen och han bjuder på nytt.
- Koden: `web/src/sido/apple.js` (`AppleTreat`, rattarna `APPLE` överst: avstånd, flygtid, antal tuggor, storlek, knappens text). Uppdragsfilen ger den till hanteraren med `extra(side, q)`, en krok som är ny i `sido/index.js` (ett uppdrags sak som lever vid sidan av stegen: `update`, `can`, `act`, `label`, `state`, `reset`). E tar en bjuden sak före ett samtal. `also` i uppdragsfilen är repliker utanför de vanliga vägarna, så att rösterna hittar dem.
- Ljudet: `apple_bite`, tre varianter, egen syntes (`tools/audio/sfx/apple_sfx.py`, eget manifest `manifest_sido.json`). Projektets källor har ingen tugga och Freesound kräver inloggning.
- Prövat: `web/scripts/sido_spel/bashqim.mjs` körs av `sido_bilder.mjs` efter Bashqims vykort. Siffrorna står under uppdrag 15 sist i dokumentet.

### 2. Kungen på Yttre borggården (`quests/kungen.js`, `minigames/bugning.js`)

En påhittad, vänlig kung (folkets `p08`, äldre man, med krona och röd mantel med hermelin; inget namn, ingen likhet med en verklig person) står framför slottets västra fasad, kungens fasad. Pojken bugar, flickan nigar, på franskt vis (klippen `bow` och `curtsy` byggda i `tools/anims/build_side_clips.py` ovanpå hjältarnas lugna stående: höger fot bak, böjd i höften, höger hand mot magen, vänster arm ut bakåt; nigningen med höger fot bakom, böjda knän, händerna ut som om de höll en kjol). Minispelet: håll mellanslag (eller den stora knappen, eller fingret var som helst) så går hon ner, släpp när markören är i det gula bandet. Tre hälsningar; kungen bugar tillbaka för en perfekt, nickar annars. En för kort räknas inte (hon försöker igen), för djup är ändå en hälsning, ingen klocka. Poäng: 1 i bandet, 0,6 lite kort eller djup, 0,5 hela vägen ner; medelvärdet. Stjärnor vid 0,2, 0,5 och 0,8.

Historien: det gamla slottet Tre Kronor brann den 7 maj 1697; Nicodemus Tessin den yngre ritade det nya, sex veckor efter branden fanns ritningarna, och kungafamiljen kunde flytta in först 1754.

### 3. Kurragömma: rektor Lena på Storkyrkoskolan (`quests/lena.js`)

Lena (folkets `p03`, nyckelband) står vid skolans dörr. Fyra barn med mössor (Ella, Omar, Saga, Leo; folkets barn `p09` och `p10`) leker kurragömma: Ella i Mårten Trotzigs gränd, Omar vid Järnpojken bakom Finska kyrkan, Saga vid Tyska brunnen, Leo på Stortorget. Lena ger en ledtråd per barn. Barnen hittas i vilken ordning som helst; pappret i vinden leder till det närmaste som är kvar (lätt, med flit). Varje barn sitter på huk, reser sig, berättar en sak om platsen, och springer tillbaka till skolan. Till sist står de fyra i rad bredvid Lena.

## Uppdrag 8 till 10

### 8. Paketet: budet Nora vid Mårten Trotzigs gränd (`quests/trotzig.js`, `minigames/paketet.js`)

Nora (folkets `p11`, röd keps, blå budväska) står på Prästgatan vid grändens övre mynning (113,6, 207,9) med tre paket bredvid sig. De ska ner till Västerlånggatan, och snabbaste vägen är gränden, 90 cm på det smalaste. Minispelet spelas i grändens övre halva (114,2, 215,7): två putsade hörn som bara finns medan spelet går gör en 90 cm bred öppning (stadens gränd är cirka 3 m bred i spelet, den riktiga är smalare), med ett gult måttband och "90 cm" över. Paketen står på en kärra; ← → eller knappen med pilen runt snurrar paketet ett kvarts varv, ↑ ↓ eller knappen med bågen tippar det på sidan, mellanslag eller den stora handen skjuter på. Ramen i öppningen lyser grön när paketet får plats; ett paket som inte får plats säger "Bonk!" och rullar tillbaka. Efter 5 s, eller efter en bonk, lyser knappen som hjälper. Tre paket: en lampa (måste snurras), en tavla (måste snurras), ett skåp (måste tippas). Nora tar emot nedanför öppningen och går sedan tillbaka upp till Prästgatan, där samtalet slutar (ett samtal i trappan lade henne långt under kameran, för trappan sluttar). Poäng per paket 1 utan bonk, 0,6 efter en, 0,35 efter fler; spelets poäng 0,15 + 0,85 x medel. Stjärnor vid 0,2, 0,5 och 0,8.

Historien: gränden heter efter köpmannen Mårten Trotzig, som kom från Tyskland 1581, sålde bland annat vin, kryddor och tyger och köpte hus vid gränden; förr hette den Trappgränden; 36 trappsteg.

Lenas barn: Ella gömmer sig i trappan nära Västerlånggatan (108,4, 229,6), 22 m från Nora och 13 m från spelets plats. Bara ett sidouppdrag kan pågå åt gången, och barnen syns bara under Lenas.

### 9. Ordlistan: Ingrid från Svenska Akademien vid Börshuset (`quests/borshuset.js`, `minigames/ordlistan.js`)

Ingrid (folkets `p07`, glasögon, grön bok) står vid sitt bord framför Börshusets fasad mot Stortorget (10,4, -17,6), öster om mitten. Hon gör en ordlista för barn, och vinden tog ordkorten. Minispelet: fyra ordkort på bordet, den öppna boken bortom dem; hon lägger korten i bokstavsordning (← → och mellanslag, siffrorna 1 till 4, eller ett tryck på kortet). Alfabetet går längs överkanten med ordens första bokstäver tända. Fel kort skakar på huvudet och det rätta hoppar; efter 5 s hoppar det rätta av sig självt. Tre sidor: BRUNN DRAKE KUNG SLOTT, GRÄND HAMN KYRKA TORG, ORD PENNA ÅR ÖGA (Å, Ä och Ö sist, som Ingrid säger innan). Poäng per kort 1 rätt första gången, 0,5 efter ett fel, 0,25 efter fler; spelets poäng 0,2 + 0,8 x medel. Stjärnor vid 0,25, 0,7 och 0,88 (en bot som väljer på måfå, 29 fel, fick 2 stjärnor med de vanliga gränserna 0,2, 0,5 och 0,8; nu 1; tre fel av tolv ger fortfarande 3). Bordet i gatan kliver åt sidan medan spelet bygger sitt eget.

Historien: Börshuset byggdes på 1770-talet för börsen; Svenska Akademien bildades i huset 1786; därifrån tillkännages Nobelpriset i litteratur varje år; Nobelprismuseet ligger i huset; Akademiens ordlista sedan 1874. Stockholms blodbad 1520 på Stortorget nämns inte, med flit.

Lenas barn: Leo gömmer sig vid brunnen mitt på torget (6,5, 9,5), 27 m söder om Ingrid. Nödblossets strålkastare står också vid brunnen och Pharmariums dörr på torgets södra sida.

### 10. Dukningen: kocken på Den Gyldene Freden (`quests/freden.js`, `minigames/duka.js`)

Kocken (folkets `p04`, kockmössa och vitt förkläde) står vid dörren på Österlånggatan (165,7, 210,5). Gäster kommer i kväll och köttbullarna fräser; hon dukar långbordet på gatan väster om dörren. Fyra kuvert, tallrikarna står där; för varje kuvert gaffel, kniv och glas: ← till vänster om tallriken, → till höger, ↑ ovanför kniven, eller ett tryck på platsen (eller de tre runda knapparna). Kameran följer kuvertet hon dukar. Fel plats ger "Gaffeln till vänster!" (och så vidare) och den rätta platsen lyser; efter 5 s lyser den av sig själv. Poäng 0,22 + 0,78 x andelen rätt första gången (golvet ger en stjärna). Stjärnor vid 0,2, 0,5 och 0,8.

Historien: Den Gyldene Freden har haft öppet sedan 1722; Evert Taube hade ett eget bord; Anders Zorn köpte krogen 1919 när den skulle stänga; Svenska Akademien äger huset och äter där på torsdagar; Bellman skrev om Freden. Bellman var inte stamgäst (sv.wikipedia), därför bara "skrev om".

Källaren: Den Gyldene Freden är också en plats i kvällens fjärde uppdrag. Medan Källaren pågår finns varken kocken eller hans uppdrag (`when` i `quests/freden.js`); när Källaren är klar eller inte börjat står han där igen.

## Källor per faktum

| Faktum | Källa | Typ |
|---|---|---|
| Munkbron: namnet efter en bro mellan Stadsholmen och Gråmunkeholmen (Riddarholmen), "Monkabrona" 1462 | [sv.wikipedia.org/wiki/Munkbron](https://sv.wikipedia.org/wiki/Munkbron) | sekundär |
| Kornhamnstorg heter efter hamnen Kornhamn, där säd från Mälaren lossades på medeltiden | [en.wikipedia.org/wiki/Kornhamnstorg](https://en.wikipedia.org/wiki/Kornhamnstorg); [sv.wikipedia.org/wiki/Kornhamn](https://sv.wikipedia.org/wiki/Kornhamn) ("lossades länge säden som kom till staden från Mälarhamnar", Kornhaffn 1427) | sekundär, två artiklar |
| Tre Kronor brann 7 maj 1697; Tessin d.y. var slottsarkitekt; ritningarna sex veckor efter branden; kungafamiljen flyttade in 1754 | [kungligaslotten.se, The Royal Palace's History](https://kungligaslotten.se/english/royal-palaces-and-sites/the-royal-palace/history.html) | primär (Kungliga slotten) |
| Slottet har över 600 rum (kungens repliker när uppdraget är klart) | kungligaslotten.se, sidan The Royal Palace (sökresultatets utdrag, sidan inte läst i sin helhet); samma tal hos Store norske leksikon och Frommers | primär, overifierad i sin helhet |
| Mårten Trotzigs gränd: Stockholms smalaste, 90 cm; 36 trappsteg | [sv.wikipedia.org/wiki/Mårten_Trotzigs_gränd](https://sv.wikipedia.org/wiki/M%C3%A5rten_Trotzigs_gr%C3%A4nd) | sekundär |
| Järnpojken: 15 cm, Sveriges minsta offentliga monument, Liss Eriksson 1967, man klappar honom på huvudet | [sv.wikipedia.org/wiki/Järnpojken](https://sv.wikipedia.org/wiki/J%C3%A4rnpojken) | sekundär |
| Tyska brunnsplan: vändplats för brandförsvarets häst och vagn 1783, brunnen fyra år senare efter Erik Palmstedts ritningar | [sv.wikipedia.org/wiki/Tyska_brunnsplan](https://sv.wikipedia.org/wiki/Tyska_brunnsplan) | sekundär |
| Stortorget är Stockholms äldsta torg; maten såldes där; brunnen ritad 1778 av Erik Palmstedt | [sv.wikipedia.org/wiki/Stortorget,_Stockholm](https://sv.wikipedia.org/wiki/Stortorget,_Stockholm) | sekundär |
| Storkyrkoskolan dokumenterad sedan 1315, stadens äldsta skola utöver klosterskolorna | [sv.wikipedia.org/wiki/Storkyrkoskolan](https://sv.wikipedia.org/wiki/Storkyrkoskolan) | sekundär, en källa |
| Mårten Trotzigs gränd: 90 cm, Stockholms smalaste, 36 trappsteg från Prästgatan ner till Västerlånggatan; 1608 Trappegrenden, på en stentavla Trånga Trappgränden | [sv.wikipedia.org/wiki/Mårten_Trotzigs_gränd](https://sv.wikipedia.org/wiki/M%C3%A5rten_Trotzigs_gr%C3%A4nd) (Stahre m.fl., Stockholms gatunamn) | sekundär, en källa |
| Mårten Trotzig, född i Wittenberg 1559, kom till Sverige 1581, sålde bland annat vin, kryddor och tyger, köpte fastigheter vid gränden 1597, 1599 och 1600 | [sv.wikipedia.org/wiki/Mårten_Trotzig_(1559–1617)](https://sv.wikipedia.org/wiki/M%C3%A5rten_Trotzig_(1559%E2%80%931617)) och gränd-artikeln ovan | sekundär, två artiklar |
| Börshuset byggt på 1770-talet för börsen (1767–78 enligt Akademien, 1773–1778 enligt Wikipedia, invigt 1776); Akademien instiftades 1786 i festvåningen; Nobelpriset i litteratur presenteras där varje år; Nobelmuseet tog över bottenvåningen efter börsen | [svenskaakademien.se/svenska-akademien/borshuset](https://www.svenskaakademien.se/svenska-akademien/borshuset); [sv.wikipedia.org/wiki/Börshuset](https://sv.wikipedia.org/wiki/B%C3%B6rshuset) | primär (Svenska Akademien) och sekundär |
| Svenska Akademien instiftad 1786 av Gustav III | [svenskaakademien.se, Historisk översikt](https://www.svenskaakademien.se/svenska-akademien/historisk-oversikt) (sökresultatets utdrag) | primär, utdrag |
| Svenska Akademiens ordlista, första upplagan 1874 | [svenskaakademien.se, SAOL](https://www.svenskaakademien.se/svenska-spraket/svenska-akademiens-ordlista-saol) (sökresultatets utdrag) | primär, utdrag |
| Den Gyldene Freden sedan 1722 (enligt traditionen; 1721 eller 1722 enligt Wikipedia) | [gyldenefreden.se/om-oss](https://gyldenefreden.se/om-oss/); [sv.wikipedia.org/wiki/Den_gyldene_freden](https://sv.wikipedia.org/wiki/Den_gyldene_freden) | primär (restaurangen) och sekundär |
| Anders Zorn köpte krogen 1919 när den var nära att stänga, testamenterade den till Svenska Akademien, som äger den | sv.wikipedia (ovan); [Stockholmskällan, post 27627](https://stockholmskallan.stockholm.se/post/27627) (utdrag: "Genom konstnären Anders Zorns testamente kom huset 1920 i Svenska Akademiens ägo"); gyldenefreden.se/konferens | sekundär och primär (Stockholms stadsmuseum, restaurangen) |
| Akademien äter på Freden på torsdagar (Bellmanvåningen) | [gyldenefreden.se/konferens](https://gyldenefreden.se/konferens/) (utdrag); sv.wikipedia via DN | primär, utdrag |
| Evert Taube hade sitt eget bord på Freden | sv.wikipedia (ovan, med foto från 1951) | sekundär, en källa |
| Bellman nämner Freden i tidningen Hvad behagas; han besökte Freden men var inte stamgäst | gyldenefreden.se/om-oss; sv.wikipedia (ovan) | primär (restaurangen) och sekundär |
| Zorns testamente håller köttbullarna kvar på menyn (kockens repliker när uppdraget är klart) | gyldenefreden.se/om-oss, restaurangens egen skämtsamma historik | primär men anekdot |
| Dukning: gaffel till vänster, kniv till höger med eggen mot tallriken, glaset vid knivspetsen | [hemtex.se, guide till bordsdukning](https://www.hemtex.se/inspiration/bordsdukning/guide-till-bordsdukning); [hardangerbestikk.se, dukningsguide](https://hardangerbestikk.se/inspiration-och-tips/hur-dukar-man-med-bestick/) (sökresultatens utdrag) | sekundär, två |

Det som vilar på en källa: Storkyrkoskolan 1315, Järnpojken, Mårten Trotzigs gränd (90 cm, 36 trappsteg, Trappgränden), Tyska brunnen, Evert Taubes bord. Gustav III 1786, SAOL 1874 och Akademiens torsdagar på Freden är lästa som sökresultatens utdrag, inte som hela sidor. Wikipedia är sekundär; Stockholms stadsmuseum och Stockholmskällan gav inget direkt för de här meningarna vid sökningen.

## Prövat

Headless Chrome via `web/scripts/sido_bilder.mjs` (spelar, skriver vad som hände, tar bilder till `blender/cache/sido/`): från Nödblosset steg 0 går hon fram till Bashqim, kungen och Lena (teleport framför dem), pratar med E och mellanslag eller med fingret på skylten och på svaren, antar, spelar minispelet med riktiga tangenttryck eller pekhändelser (CDP), hittar barnen, får vykorten och öppnar albumet. Mellan uppdragen tar skriptet bort jagande dinosaurier (kvällen går vidare och en jagande raptor inom 40 m stänger sidouppdragen, som den ska; första körningen fastnade just där vid Lena).

| Körning | Resultat |
|---|---|
| Tangentbord, tjej, alla tre | 34 av 34; Lådorna 5 lådor, 0 tappade, 76 s, 3 stjärnor (0,87); nigningen 0,6 + 1 + 1, 3 stjärnor; Kurragömma 4 barn, 59 s; inga sidfel |
| Pek (1180 x 820), tjej, alla tre | 34 av 34; Lådorna 5 lådor, 1 fel låda, 76 s, 3 stjärnor; nigningen 3 stjärnor; inga sidfel |
| Tangentbord, kille, kungen | 18 av 18; bugningen 0,6 + 1 + 1, 3 stjärnor |

I varje körning: inga dinosaurier medan ett sidouppdrag pågick, kvällens uppdrag stod kvar på Nödblosset steg 0 efteråt, och när nödblosset är tänt (steg 1, belägringen) är sidouppdragen stängda: ingen skylt, ingen vinkning, E gör inget.

Med en sämre spelare: i den första pekkörningen kunde lådorna inte tas med fingret (ett tryck bredvid lådorna gjorde inget); på 150 s blev det 0 lådor och ändå 1 stjärna (golvet 0,25), sedan rättat så att ett tryck tar lådan med ringen. Den första hälsningen i varje körning var med flit för kort (0,3 s): den räknades inte och hon fick försöka igen.

Skyddsnätet (`docs/kod.md`) efter: smoke 16 av 16, profil 21 av 21, genomspelet 5 av 5 i en följd, inga sidfel. `pek_bilder.mjs` gav först 22 av 23 (mot 23 av 23 på grenens bas): kontrollen "pekkontrollerna tillbaka efter minispelet" väntade 400 x `step(6)` utan verklig tid, och stjärnorna efter mjölkningen står 3,1 s i verklig tid (`Hud.result`, setTimeout); slingan hann klart på 2,9 s. Med 20 ms verklig väntan per varv i slingan: 23 av 23. Spelet var inte fast, det blev klart när tiden fick gå.

Bilderna: samtalsläget (`*_samtal.png`, `*_val.png`), skylten (`*_prompt.png`), minispelen (`*_lador_*.png`, `*_bugning_*.png`), vykorten och albumet. Bugningens, nigningens och bärandets poser som streckgubbar: `blender/cache/sido/klipp_*.png` (`build_side_clips.py --sheet`).

### Prövat, uppdrag 8 till 10

`QUESTS=trotzig,borshuset,freden` mot testservern (port 5208), spelarna i `web/scripts/sido_spel/`. Varje körning gör med flit ett fel först: första paketet skjuts innan det vridits (bonk), första ordkortet är fel, första gaffeln läggs på fel sida.

| Körning | Resultat |
|---|---|
| Tangentbord, tjej, alla tre | 35 av 35; Paketet 3 paket, 1 bonk, 16 s, 3 stjärnor (0,887); Ordlistan 12 kort, 1 fel, 18 s, 3 stjärnor; Dukningen 12 saker, 1 fel, 13 s, 3 stjärnor; inga sidfel |
| Pek (1180 x 820), tjej, alla tre | 35 av 35; samma utfall, Dukningen först 3 fel (skriptet läste platsens skärmläge 300 ms före trycket medan kameran gled; efter rättning i skriptet 1 fel, 23 av 23) |
| Kontroll: Källaren | kocken osynlig och E gör inget medan Källaren pågår, tillbaka när Nödblosset startas om |
| Testsidan (`minispel_bilder.mjs`, bot) | Paketet bra 1,0 (3), på måfå 0,887 (3: paketen hittar rätt till slut av sig själva, bara bonkarna kostar); Ordlistan bra 1,0 (3), på måfå 29 fel 0,683 (1); Dukningen på måfå 6 av 12 rätt 0,61 (2) |

Bilderna såg först fel ut och rättades: paketet syntes inte (kameran för högt; trappan sluttar och kameran lyfts med marken under henne, nu lyfts spelets kamera med marken under sig själv), hörnen var bruna som kartong (nu ljus puts), Nora stod efter spelet långt nere i trappan under samtalskameran (nu går hon upp till Prästgatan), Noras plats gav en kamera i väggen (nu tittar hon längs Prästgatan), tallrikarna försvann mot den vita duken (nu träbord och en linnelöpare). Skyddsnätet efter (`docs/kod.md`): smoke 16 av 16, profil 21 av 21, genomspelet 5 av 5 i en följd, inga sidfel.

### Prövat, triangeln, rösterna och textrutan (2026-11-22)

Testservern 5213, headless Chrome, `sido_bilder.mjs` (som nu också tar en bild från 22 m och kontrollerar triangeln) och `gard_planer/prata.mjs`:

| Körning | Resultat |
|---|---|
| Tangentbord, tjej, Bashqim och Lena | 41 av 41: triangeln på håll och nära, E, varje replik med sin röstfil (30 av 30), lådorna 3 stjärnor, barnen hittade, vykorten, stängt under belägringen; inga sidfel |
| Pek (1180 x 820), samma två | 41 av 41: samtalet börjar med ett tryck på triangeln; svaren med fingret |
| Gården, tangentbord, Äggen och Åkern (`EXTRA='&pratauto=0&minibot=bra'`) | triangeln på 14 m och nära, inget samtal förrän E, samtalet med röst (4 och 3 repliker), minispelet; Äggens stjärnor stod kvar när skriptets 150 s tog slut (stjärnorna väntar verklig tid, `Hud.result`, se Prövat ovan) |
| Gården, pek, Åkern | triangeln trycktes, samtalet med röst, minispelet klart |
| Skyddsnätet | smoke 16 av 16, profil 21 av 21, genomspelet 5 av 5 i en följd, inga sidfel |

Rösterna mätta (`tools/audio/voices/measure.py`, ingen har lyssnat): median tonhöjd kungen 72 Hz, kocken 81, Bashqim 88, Mormor 155, Ingrid 176, Lena 186, Nora 203, Omar och Leo 222, Ella 246, Saga 250; takt 12 (kungen) till 17 tecken i sekunden; nivån -18,2 till -17,5 LUFS momentan max, toppar -1,7 dBTP som högst; 130 repliker, 479 s, 4,1 MB. Lapparna (`lappar_bilder.mjs`, samma promenad från Prästgatan): förut i medel 26 lappar i luften och den närmaste 1,5 m från kameran, nu 13 och 4,3 m (och där bortonade); bilder i `blender/cache/lappar/` (`gamla_*`, `ny_*`).

Uppdrag 4 till 7 (en annan gren, `worktree-agent-ae2380fcd33b098a0`, inte på master när detta skrevs): `lines.mjs` läser deras filer (prövat med kopior: 193 repliker, Rut, Agnes, Prästen, Morfar och en Nora till) och har röster valda för dem; filerna görs när röstskriptet körs efter ihopslagningen. **Två personer heter Nora**: budet vid Mårten Trotzigs gränd (p11) och flickan vid Järnpojken (p09). Rösterna skiljer dem (`name@variant`), men på skärmen heter båda Nora.

## Overifierat

- Rösterna är mätta, inte lyssnade på: uttalet (Piper och espeak läser svenska namn och ord som Gyldene, Bashqim, Taube på sitt sätt; några stavas om bara för talet, `PRON`), barnrösterna (en kvinnoröst flyttad uppåt) och hur de låter mot musiken. Webbläsarens egen röst (`speechSynthesis`) används bara när en fil saknas och är inte prövad på iPad.
- Triangeln genom husen (en tredjedels styrka) kan synas genom en vägg nära henne; inte prövat om det stör.
- Inget barn har spelat, ingen riktig iPad, ingen Safari. Svårighetsgraden är satt efter skriptets spel, inte efter en nioåring.
- Bugningen och nigningen är byggda som poser i Python ovanpå det lugna stående (inte i Blender, inte ur ett inspelat klipp); de är sedda i spelets bilder från sidan, inte framifrån eller nära. Nigningen ser ut mer som en djup knäböj med rak rygg än en balettnigning.
- Rekvisitan är enkla former (förkläde, keps, krona, mantel, nyckelband) passade mot en vuxen; en keps på ett barn är uppskalad för hand.
- Lådspelets bil och stånd står där ingen bil eller stånd finns på riktigt; platserna är valda efter navkartan och bilderna, inte efter hur Munkbron ser ut i dag.
- Kungens repliker om "över 600 rum" vilar på kungligaslotten.se:s sida som bara lästs som sökresultat.
- Fortsätt med en profil mitt i ett sidouppdrag: det påbörjade sidouppdraget sparas inte, bara de klara (med flit).
- Molnets sammanslagning av vykorten (`mergeSide`) är inte körd mot Supabase.
- Uppdrag 8 till 10: inget barn har spelat dem och ingen iPad. Paketet är lättare än de andra (en spelare som trycker på måfå får tre stjärnor, eftersom bara bonkar kostar).
- Mårten Trotzigs gränd är cirka 3 m bred i spelets stad; de 90 cm finns bara i minispelet, som två putsade hörn. Var i den riktiga gränden det smalaste stället ligger är inte kontrollerat.
- Ingrid, Nora och kocken är påhittade. Svenska Akademien har ingen "ordlista för barn" som jag vet; SAOL finns sedan 1874.
- Kockens påstående om Zorn och köttbullarna är restaurangens egen skämtsamma historik.
- Om berättelsens intro (Stortorget, glass före Nödblosset) står nära Börshuset är inte prövat.

## Uppdrag 4 till 7 (2026-11-22)

Kim: "tonvikt på interaktion på människor och deras problem ... kopplat till gamla stan och så att man kan lära sig något om dess historia"; "det ska inte vara svårt". Samma ramverk: en fil per uppdrag i `sido/quests/`, ett minispel per fil i `minigames/`, sakerna i gatan i `sido/saker.js` (fiskståndet, fiskarna, hinken, spöt, stolarna och vagnen, notställen, Järnpojken). Personerna är spelets egna, ingen verklig person.

### 4. Fisken: Rut på Slottskajen (`quests/fisk.js`, `minigames/fiska.js`)

Rut (folkets `p05`, blått förkläde, keps) har ett fiskstånd på Slottskajen, i hörnet där Skeppsbron börjar vid Strömbron. Hon har sålt slut och en kund vill ha fisk till middag. Hon står 6 m in från kajkanten; man fiskar från kanten 26 m bort mot slottet, ut i Strömmen (i fiskesammanhang vattnet väster om Strömbron, alltså längs Slottskajen). Minispelet: kasta (mellanslag, den stora knappen eller ett tryck), vänta tills flötet guppar ner ("Napp!"), dra till inom 2,6 s, veva in genom att hålla. Fisken rycker ibland; håller man i då stiger mätaren, och full mätare ger slak lina en sekund ("Släpp lite!") och fisken simmar ut en bit. Linan går aldrig av och ett missat napp blir ett nytt napp strax. Tre fiskar: abborre, strömming och sist en lax. Poäng: 0,3 för att spela, 0,45 för fiskarna, upp till 0,25 för tiden (allt inom 50 s, inget efter 150 s), minus 0,02 per missat napp eller slak lina (högst 0,1). Stjärnor vid 0,2, 0,5 och 0,8. Flötet, linan och fiskarna ligger på vattnets egen höjd (`water.js` `WATER.Y`, `userData.terrSkip`) med egna material: ett material som delas med ståndets fiskar lyfts av backarna (`terrain.js` `terrainize`) och lyfte först fiskarna i hinken upp i luften vid spötoppen.

Ståndet är Kims "fiskaffären på hörnet". Gamla Stans Fisk (en riktig butik i `city.json`) ligger vid Kornhamnstorg mot Mälaren, inte vid Strömmen, och användes inte här; sedan 2026-12-01 har den ett eget uppdrag (14, Metet, sist i dokumentet).

### 5. Stolarna: prästen vid Storkyrkan (`quests/stolar.js`, `minigames/stolar.js`)

Kim: "prästen i storkyrkoskolan behöver hjälp med stolar". Storkyrkoskolan ligger i spelet vid Tyska brunnsplan, cirka 230 m från Storkyrkan, så prästen (folkets `p12`, mörk kostym, prästkrage) står på Slottsbacken vid kyrkans östra gavel. I kväll är det konsert ute på Slottsbacken (spelets egen) och stolarna står kvar på vagnen. Minispelet: gå (pilar eller WASD som skärmen ser dem, eller håll fingret där hon ska gå) till vagnen, en stol hamnar i famnen av sig själv, gå till en ring på kullerstenen, stolen ställs ner av sig själv vänd mot notställen. Åtta stolar i två rader; nästa ring lyser. Hon går rakt igenom stolarna som redan står (i första versionen var de fasta och boten fastnade mellan raderna). Stolarna står kvar i gatan efteråt och vagnen är tom. Poäng: 0,3 för att spela, 0,5 för stolarna, upp till 0,2 för tiden (allt inom 50 s, inget efter 140 s).

### 6. Draken: guiden Agnes på Köpmantorget (`quests/sankt_goran.js`, `minigames/detaljer.js`)

Agnes (folkets `p11`, blått nyckelband) står vid bronskopian på Köpmantorget. I morgon kommer en skolklass och hon har gjort en letlek: fem saker att hitta på en stor bild av originalet inne i Storkyrkan. Bilden är ett foto (`web/public/assets/sido/sankt_goran.webp`, 1600 x 1200, ur Wikimedia Commons "Sweden. Stockholm. Gamla stan 027.JPG", Albert Jankowski 2010, public domain, i `krediter.html`). Ett förstoringsglas flyttas med pilarna och mellanslag tittar, eller musen, eller ett tryck på stället. De fem sakerna visas överst som små utsnitt ur fotot: svärdet, drakens taggar (älghorn), lansen, prinsessan (med lammet) och bilderna på sockeln; hittad sak får en grön ring och en mening under bilden. Nästa sak glimmar efter 14 s och lyser efter 28 s. Ett tittande på fel ställe skakar bara glaset. Poäng: 0,3 för att spela, 0,5 för sakerna, upp till 0,2 för tiden (allt inom 45 s, inget efter 150 s), minus 0,01 per fel titt (högst 0,1). Vykortet har fotot som bild.

### 7. Järnpojken: Tyra och morfar (`quests/jarnpojken.js`, `minigames/jarnpojken.js`)

Flickan hette först Nora. Vid ihopslagningen med uppdrag 8 till 10 (budet Nora i Mårten Trotzigs gränd) blev de två samma person: personerna hittas på namnet (`sido/index.js` `npcs`), så ett samtal med flickan vid Järnpojken startade budets uppdrag. Hon heter nu Tyra, och två personer med samma namn ger ett konsolfel vid start.

Tyra (folkets barn `p09`, röd mössa) och hennes morfar (`p08`) står på Slottsbacken framför Finska kyrkan och hittar inte Järnpojken; morfar har stickat en mössa till honom. Steg ett är en letning (ett `reach`-steg): pappret i vinden leder runt kyrkan till Bollhustäppan, där Järnpojken sitter på sin järnbänk (byggd efter fotona på Wikimedia Commons, kategorin Järnpojke: knäna uppe, armarna i kors över dem, stort huvud som tittar upp, blankt). Minispelet nära: klappa honom på huvudet (← → växelvis, eller fingret fram och tillbaka; huvudet blir blankare för varje klapp), lägg ett mynt (myntet pendlar över bänken, släpp när det är över ringen; det landar var det än släpps), sätt på mössan. Myntet och mössan sitter kvar på honom i gatan efteråt. Nora och morfar kommer och tittar. Poäng: 0,45 för att spela, 0,15 klappen, upp till 0,25 för myntet efter hur nära ringen, 0,15 mössan. Lämnar hon spelet (Escape eller krysset) står uppdraget kvar hos Järnpojken med målraden "Kom tillbaka till Järnpojken och ge honom mössan", Tyra och morfar står på Slottsbacken igen, och spelet börjar om när hon gått 4 m bort och står inom 1,6 m från platsen framför honom (2026-12-11, förut släpptes hela uppdraget och letningen fick göras om).

Statyn står där OSM har den (nod 5263468910, 88,7, -46,1 i spelets ram, vid hörnet av det lilla huset på gården), en meter österut så att den inte står i väggen, vänd ut mot gårdens öppning mot Trädgårdsgatan. Rektor Lenas Omar gömmer sig också på Bollhustäppan; bara ett sidouppdrag går åt gången, så de möts aldrig där. Stjärnans plats `jarnpojken` (82,3, -53,0) är satt för hand på husets norra sida och skiljer sig från OSM med cirka 9 m.

### Prövat (4 till 7)

`web/scripts/sido_bilder.mjs` med `QUESTS=fisk,stolar,sankt_goran,jarnpojken` mot testservern: från Nödblosset steg 0 fram till var och en, samtalet med E och mellanslag eller fingret, minispelet med riktiga tangenttryck eller pekhändelser (CDP), vad som trycks står i `web/scripts/sido_spel47.mjs` (skriptet läser spelets tillstånd bara för att veta vad en spelare skulle trycka). Järnpojkens letning går hon själv de sista 7 m längs Trädgårdsgatan (W, eller spaken med fingret).

| Körning | Resultat |
|---|---|
| Tangentbord, tjej, alla fyra | 41 av 41; Fisken 3 fiskar på 39,6 s, 0 missade napp; Stolarna 8 stolar på 23,4 s; Draken 5 saker på 14 s med en fel titt först (med flit); Järnpojken 6 klapp, myntet 0,89, mössan; 3 stjärnor i alla; inga sidfel |
| Pek (1180 x 820), tjej, alla fyra | 41 av 41; Fisken 44,8 s; Stolarna 28,9 s; Draken 9 s, 2 fel tittar; Järnpojken myntet 0,96; 3 stjärnor i alla; inga sidfel |

Med minispelens egna botar (`web/scripts/sido_prov.mjs <id>`, `?minibot=bra`) var och en för sig: alla fyra klara med 3 stjärnor. Första stolkörningen fastnade boten mellan raderna (stolarna var fasta) och gav 2 stolar på 180 s och ändå 1 stjärna, sedan rättat. Första tangentkörningen föll på Järnpojken: skriptet ställde henne 7 m framför statyn, vilket är inne i huset söder om Trädgårdsgatan; spelet var inte fel.

I varje körning: inga dinosaurier medan ett sidouppdrag pågick, kvällens uppdrag stod kvar på Nödblosset steg 0 efteråt, och under belägringen är sidouppdragen stängda.

Bilderna: `blender/cache/sido/tangent_*.png` och `pek_*.png` (minispelen, samtalen, vykorten, albumet med sju kort), `prov_*.png`. Tittat på: fisket (flötet, ringarna på vattnet, fisken som flyger i hinken), stolarna (raderna vända mot notställen, kontrollerat i förstoring efter en vändning åt fel håll), letleken, Järnpojken nära och med mössan, prästen med kragen.

### Overifierat (4 till 7)

- Inget barn har spelat, ingen riktig iPad, ingen Safari. Tiderna är skriptets, inte en nioårings.
- Fiskeståndet, Rut, konserten på Slottsbacken, Agnes letlek och Tyra är spelets egna; ingen fiskhandel finns på Slottskajen.
- Järnpojkens form är byggd efter två foton, inte uppmätt; vilket håll han vetter åt på riktigt är inte kontrollerat. Mössan krymptes efter sista körningen (var dubbelt så stor som huvudet) och är inte sedd i en ny bild.
- Lyftet av backarna: flötet och fiskarna ligger på vattnets höjd och spöet lyfts för hand med marken under henne (`groundAt`); på en annan kaj med annan höjd är det inte prövat.
- Skyddsnätet efter (`docs/kod.md`): smoke 16 av 16, profil 21 av 21, genomspelet 5 av 5 i en följd, inga sidfel. Kedjan till gården, vyerna och `pek_bilder.mjs` är inte körda (ändringen rör bara sidouppdragen och prästkragen).

### Källor per faktum (4 till 7)

| Faktum | Källa | Typ |
|---|---|---|
| I Stockholms ström får alla fiska med handredskap (spö) utan fiskekort | [parker.stockholm, Fishing opportunities](https://parker.stockholm/en/Fishing/Fishing-opportunities/) ("The right of public access to fishing with handheld gear applies in Lake Mälaren, Stockholm Ström and Saltsjön"); [Nacka kommuns fiskeguide 2017](https://www.nacka.se/49611c/globalassets/uppleva-gora/dokument/friluftsliv/fiskeguide-stockholm2017.pdf) | primär (Stockholms stad), kommunal broschyr |
| Strömming och nors kommer till Strömmen på våren för att leka; ibland en lax | parker.stockholm, samma sida ("smelt and Baltic herring in spring", "the occasional salmon migrating to spawn") | primär, en källa |
| Staden släpper ut unga havsöringar i Strömmen varje år | parker.stockholm, samma sida ("annual release of two-year-old smolts"); [parker.stockholm, Fish stock management](https://parker.stockholm/en/Fishing/Fish-stock-management/) | primär |
| Strömmen i fiskesammanhang: vattnet väster om Strömbron | [sv.wikipedia.org/wiki/Stockholms_ström](https://sv.wikipedia.org/wiki/Stockholms_str%C3%B6m) | sekundär |
| Storkyrkan är Stockholms äldsta kyrka, nämns första gången 1279 | [en.wikipedia.org/wiki/Stockholm_Cathedral](https://en.wikipedia.org/wiki/Stockholm_Cathedral) ("the oldest church in Stockholm", "indicated for the first time in 1279"); [sv.wikipedia.org/wiki/Storkyrkan](https://sv.wikipedia.org/wiki/Storkyrkan) (testamentet 1279) | sekundär, två artiklar |
| Kröningar i Storkyrkan, den sista 12 maj 1873 | sv.wikipedia Storkyrkan ("Den sista kröningen i kyrkan ägde rum 12 maj 1873") | sekundär |
| Kronprinsessan Victoria vigdes i Storkyrkan 19 juni 2010 | sv.wikipedia Storkyrkan | sekundär |
| Konserter i Storkyrkan sedan slutet av 1700-talet | en.wikipedia Stockholm Cathedral ("used as a concert venue since the end of the 18th century") | sekundär, en källa |
| S:t Göran och draken invigdes nyårsafton 1489; beställd av Sten Sture d.ä. till minne av segern vid Brunkeberg 1471 | [en.wikipedia.org/wiki/Saint_George_and_the_Dragon_(Notke)](https://en.wikipedia.org/wiki/Saint_George_and_the_Dragon_(Notke)); [en.wikipedia.org/wiki/Bernt_Notke](https://en.wikipedia.org/wiki/Bernt_Notke) | sekundär, två artiklar |
| Mest av ek; drakens taggar av älghorn | en.wikipedia Saint George and the Dragon (Notke) | sekundär, en källa |
| Prinsessan på egen sockel med ett lamm; åtta bilder på sockeln berättar legenden | samma artikel | sekundär, en källa |
| Bernt Notke tillskrivs verket (troligen); bodde i Lübeck större delen av livet | en.wikipedia Bernt Notke ("In the early 1460s he settled in Lübeck") | sekundär |
| Bronskopian på Köpmantorget invigdes 10 oktober 1912, på årsdagen av slaget | en.wikipedia Saint George and the Dragon (Notke) | sekundär, en källa |
| Järnpojken: 15 cm, Sveriges minsta offentliga monument, Liss Eriksson, restes 1967, även "Pojke som tittar på månen", man klappar honom på huvudet för tur, halsduk och mössa har stickats åt honom | [sv.wikipedia.org/wiki/Järnpojke](https://sv.wikipedia.org/wiki/J%C3%A4rnpojke) | sekundär, en källa |

Det som vilar på en källa: lek och lax i Strömmen (Stockholms stad), konserterna sedan 1700-talet, eken och älghornen, prinsessan och sockelns bilder, kopians datum, allt om Järnpojken. Wikipedia är sekundär. Det som inte sägs: att Strömmen var kungens fiske (ingen källa hittad), när Järnpojken gjöts (uppgifterna går isär: 1954 enligt en källa, materialet gjutjärn, smide eller brons beroende på källa), var originalet står i kyrkan.

## Uppdrag 14: Metet vid Gamla Stans Fisk (2026-12-01)

Kim 2026-12-01: "det ska finna någon man kan göra ett fiskuppdrag åt vid gamla stans fisk."

### 14. Metet: Olle utanför Gamla Stans Fisk på Mälartorget (`quests/fiskaffaren.js`, `minigames/meta.js`)

Det fanns redan ett fiskuppdrag (4, Rut på Slottskajen, `fiska.js`: kasta, vänta, dra, veva). Det här är ett andra, vid den riktiga affären, med ett annat spel och en annan historia, så att de två inte säger samma sak.

**Platsen.** Gamla Stans Fisk är OSM-nod 1290922066 (`shop=seafood`), i spelet rummet `gamla-stans-fisk` i `city.json` med dörren mot Mälartorget (gatuskylten på fasaden säger Mälartorget 21-19; Kornhamnstorg börjar 16 m bort). Rummet är märkt `souvenir` därför att `tools/slice/build_level.py` `interior_kind` saknar en rad för `seafood` och låter allt okänt bli presentbutik. Skylten över dörren ritas bara efter namn och stil (`dressing.js` `_sign`), så dess utseende beror inte på typen; det som blir fel är inredningen (presentbutikens hyllor) och ordet Presentbutik i `KIND_NAME`. Inget är ändrat i byggkedjan: en ny typ kräver en inredning i `blender/interiors.py` och en ombyggnad av stadens delar.

**Personen.** Olle (folkets `p04`, vitt förkläde, egen röst på `nst`) står 2,7 m öster om dörren med en låda is med fisk och en halv tunna med halm bredvid sig (`sido/saker.js` `iceBox`, `strawBarrel`: fiskgummornas vintersits ur historien). Han är spelets egen, ingen verklig person, och säger att han hjälper till i affären. Fiskbilen står i bilkö och en kund har beställt fisk.

**Vägen.** Första steget är att gå ner till kajen (`reach`, 28 m): närmaste vatten är kajkanten vid Mälartorget mot Mälaren (`city.json` `boundary` 139). Pappersspåret blåser dit, och sedan till Olle igen. Metet börjar när hon är inom 4 m från platsen. Lämnar hon metet (Escape eller krysset) står uppdraget kvar vid kajen med målraden "Kom tillbaka till kajen och meta åt Olle", och metet börjar om när hon gått 4 m bort och står inom 3 m från platsen (`FISKAFFAREN.IGEN`, `docs/minispel.md` Lämna ett minispel; 2026-12-11, förut släpptes hela uppdraget).

**Minispelet** (`meta.js`). Fiskarna simmar förbi i fyra led och syns i vattnet. Olle vill ha en sort i taget (bubblan visar bild och namn): abborre, gös, gädda, havsöring, var och en en gång och så en till. Hon lägger flötet framför rätt fisk och håller det undan för de andra. En fisk som når flötet nappar och kommer upp av sig själv: rätt sort i hinken, fel sort tillbaka i sjön ("Gädda? Fel fisk!"). Pilarna eller WASD flyttar flötet; ett finger (eller musen) på vattnet och flötet går dit. Lätt: rätt sort svänger mot flötet när det ligger nära (0,8 m), de andra måste simma rakt in i det, rätt sort får en guldring på vattnet efter 7 s utan fångst, och en av den sort han vill ha är alltid på väg. Inget går att misslyckas med. Poäng: 0,3 för att spela, 0,45 för fiskarna, upp till 0,25 för tiden (allt inom 45 s, inget efter 120 s), minus 0,04 per fel fisk (högst 0,16). Stjärnor vid 0,2, 0,5 och 0,8: tre kräver alla fem och antingen fart eller inga fel.

Varför det spelet: Ruts fiske är redan tajming (dra i rätt ögonblick, lagom spänd lina). Här tajmas ingenting; hon siktar och väljer, och lär sig skilja fyra fiskar åt, vilket hör ihop med en fiskaffär där kunden beställt en viss fisk. Fiskarna ritas 2,4 gånger så stora som i verkligheten och med klarare färger än i livet, annars syns de inte mot det mörka vattnet från kajen.

**Rattarna.** `METE` överst i `meta.js` (antal fiskar, flötets och fiskarnas fart, hur många som simmar, storlek, nappavstånd, tips, tider, poäng, och per art fart och hur ofta den kommer) och `FISKAFFAREN` överst i `fiskaffaren.js` (stjärnor som krävs, hur nära kajen metet börjar, var Olle står, var på kajen hon metar).

**Historien.** På Kornhamnstorg stod fiskgummorna närmast kajen och sålde färsk fisk, kräftor och salt strömming; de sålde året om, och på vintern satt de i en halv tunna fylld med halm, med den andra halvan som ryggstöd. Det föreslagna (fritt fiske i Strömmen sedan drottning Kristinas privilegiebrev 1636) berättas inte: det enda som hittades är att brevet "har angetts som skäl" (en fiskeklubbs text, och DN med samma ordalag), ingen primär källa, och samma text säger att dagens fria handredskapsfiske är från 1985. Ruts uppdrag berättar redan att alla får fiska i Strömmen. Fiskartorget är inte undersökt och nämns inte.

**Fiskarna.** Affären ligger vid Mälaren, väster om slussen, inte vid Strömmen. Strömming är därför utbytt mot gös (min slutsats ur allmän kunskap: strömming är en östersjöfisk; ingen källa säger var gränsen går). Abborre, gös och gädda fångas med mete, havsöring fångas i mängd, och fiskeområdet sträcker sig "från Riddarfjärden ända ut till Djurgården" (källorna nedan).

### Prövat (14)

`web/scripts/sido_bilder.mjs` har uppdraget i sin vanliga lista (`bashqim,kungen,lena,fiskaffaren`) och spelar det med `web/scripts/sido_spel/fiskaffaren.mjs`: från triangeln, samtalet, till fots ner till kajen (W, eller spaken med fingret), metet med piltangenterna eller ett finger på vattnet, tillbaka, vykortet. Skriptet läser spelets tillstånd bara för att veta vad en spelare skulle trycka (`aim()`).

| Körning | Resultat |
|---|---|
| Tangenter, alla fyra uppdragen | 73 av 73, inga sidfel; metet 5 fiskar, 0 fel, 3 stjärnor |
| Fingrar (1180 x 820), alla fyra | 73 av 73, inga sidfel; metet 5 fiskar, 0 fel, 3 stjärnor |
| Minispelets botar på testsidan, fyra frön | bra 0,93 till 1,0 (3 stjärnor, 0 till 1 fel fisk, 45 till 54 s); dålig 0,60 till 0,76 (2 stjärnor, 4 till 7 fel, 68 till 119 s) |

Bilderna (`blender/cache/sido/tangent_*`, `pek_*`) tittade på: Olle vid dörren med lådan och tunnan, triangeln på håll, metet (fiskarna går att skilja åt på färg och längd), vykortet. Rörelsen i bildserie (`meta_serie_kast_*`, `meta_serie_napp_*`, 0,1 s mellan bilderna): kastet (flötet flyger i båge och landar med en ring), nappet ("Napp!", flötet under, ringar), fisken upp i båge till hinken. Första versionen visade henne i T-ställning med fel kamera i spelets första bildruta; rättat (posen och kameran sätts när spelet byggs).

Lagat på vägen (`sido/index.js`): ett tryck på personen räknades också när personen stod närmare kameran än hon själv (bakom henne, när hon vänt sig för att gå). Då fyller personen halva skärmen, och tummen på spaken startade samtalet om och om igen i stället för att gå. Nu räknas bara triangeln i det läget. Hittat med fingrar i det här uppdraget; gäller alla sidouppdrag.

### Overifierat (14)

- Inget barn har spelat, ingen riktig iPad, ingen Safari. Tiderna är skriptets.
- Ingen har lyssnat på Olles 17 repliker.
- Lapparna på vägen till kajen: spåret finns och har kajen som mål (kontrollen läser fyren), men på bilden från vägen syns ingen lapp tydligt.
- Fiskarna ligger på vattenytan och ritas större och klarare än i livet; om det läses som fiskar i vattnet av ett barn är bedömt på mina bilder.
- Kajen vid Mälartorget ligger där en annan agent samtidigt ändrar Munkbroleden; platsen (`boundary` 139) måste prövas igen efter ihopslagningen.
- Trycket på en person bakom henne (ändringen i `sido/index.js`) är prövat bara här.

### Källor per faktum (14)

| Faktum | Källa | Typ |
|---|---|---|
| På Kornhamnstorg stod fiskgummorna närmast kajen och sålde färsk fisk, kräftor och saltad strömming | [Stockholmskällan post 3835](https://stockholmskallan.stockholm.se/post/3835), Stadsmuseets text till Fritz von Dardels akvarell "Kornhamnstorg med torghandel" 1852 | sekundär (Stadsmuseets beskrivning; akvarellen själv är primär för torghandeln 1852), en källa |
| Fisk såldes året om; på vintern satt de i en till hälften avsågad tunna fylld med halm, andra hälften var ryggstöd | [Stockholmskällan post 8144](https://stockholmskallan.stockholm.se/post/8144), Stadsmuseets text till Carl Skogmans akvarell "På Kornhamnstorg 1848", som återger Staffan Tjernelds Stockholmsliv | sekundär (museet återger Tjerneld), en källa |
| "För mer än 170 år sedan" | årtalen 1848 och 1852 på de två akvarellerna | räknat ur källorna ovan |
| Abborre, gös och gädda fångas med mete; havsöring fångas i stora mängder; fiskeområdet från Riddarfjärden till Djurgården | [FK Strömstararna, Om fisket i Strömmen](https://www.stromstararna.se/om-fisket-i-str%C3%B6mmen-9143895) (Peter Björklund) | sekundär (fiskeklubben som har tillsynen), en källa |
| Havsöring sätts ut varje år; handredskapsfiske är fritt i Mälaren, Strömmen och Saltsjön | parker.stockholm (tabellen för uppdrag 4 till 7) | primär (Stockholms stad) |
| Affären: Gamla Stans Fisk, `shop=seafood` | OpenStreetMap nod 1290922066 (`src_assets/gamla-stan/osm_gamla_stan_raw.osm`) | primär för kartdatan |
| Inte berättat: privilegiebrevet 1636 | FK Strömstararna, samma sida ("Ett privilegiebrev från Drottning Kristina 1636 har angetts som skäl"; Riksrådet 1436; fritt handredskapsfiske sedan 1985) | sekundär, ingen primär källa hittad |

## Uppdrag 15: Sushin inne på Mogges, och äpplet hos Bashqim (2026-12-05)

Kim 2026-12-05: "Gör så att man kan få det där äpplet av bashqim. [...] Man ska kunna få ett sushiuppdrag inne på Mogges." Äpplet står under uppdrag 1 ovan.

### 15. Sushin: Mogge bakom disken inne på Mogges på Munkbron (`quests/mogges.js`, `sido/sushibar.js`, `minigames/sushi.js`)

**Platsen.** Skylten "Mogges sushi" finns i `dressing.json` (restaurang) och rummet är `mogges-sushi` i `city.json`: hus -3677424 på Munkbron, dörren mot Munkbroleden vid (-217,65, 7,91), ett rum man kan gå in i. Rummet är byggkedjans vanliga restaurang (långbord i två rader, tavlor, en bar längst bort), 590 m². Innanför dörren, mellan fasadväggen och första bordsraden, finns en tom golvremsa på ungefär 3 x 14 m. Där står sushibaren.

**Ingen del av staden är ombyggd.** Sushibaren är saker i kod (`sido/sushibar.js`), ställda av uppdragsfilens `set()`: disken (4,2 m, ljust trä, ribbor mot gästerna) med glasmonter för fisken, risbalja med spade, skärbräda med kniv, sojaflaskor, ätpinnar och en vinkande katt; fyra pallar med röda dynor; tre röda papperslyktor från taket; menybrickor av trä och en hylla med koppar och tekanna på väggen bakom kocken. I dörren ute på gatan hänger en kort blå förhänge (noren) med en vit fisk i en ring, och en röd lykta bredvid dörren, så att stället syns från gatan. Lyktorna lyser av sig själva (inga nya ljuskällor). De bakade långborden står kvar längre in: de går inte att ta bort utan att bygga om delen, och det behövs inte.

**Personen.** Mogge (folkets `p02`, mörkblått förkläde, egen röst på `nst`) står bakom disken med ryggen mot fasadväggen. Han är spelets egen. Ingenting i replikerna eller på vykortet påstår något om den verkliga restaurangen eller dess ägare.

**Vägen.** Uppdraget ges inne i restaurangen. Triangeln över Mogge syns från gatan genom väggen. Fiskbilen har ställt en låda lax utanför dörren (vit med blå tejp och en fisk på locket). Steg 1 är att hämta den (`pickup` 1,4 m ut på gatan): pappersspåret leder ut genom dörren. Steg 2 är att bära in den till Mogge (`talk`): lådan följer med framför henne och spåret leder in genom dörren till disken. Han förklarar spelet, lådan hamnar bakom disken, och minispelet börjar där hon står.

**Minispelet** (`sushi.js`, `docs/minispel.md`). Sex beställningar. Lappen visar den färdiga biten, och hon tar sakerna ur fem skålar (ris, sjögräs, lax, gurka, räka) i den ordning de läggs: en nigiri är ris och sedan fisken, en maki är sjögräs, ris och fyllning, och sedan rullar hon och skär tre snitt. De två första lapparna visar också ordningen som små bilder; sedan läser hon biten själv. Fel sak studsar tillbaka ("Riset först!", "Titta på lappen!") och rätt skål lyser, också av sig själv efter 5 s. Klockan ger bara bonus.

Varför det spelet: de andra spelen är tajming (Rut, takt, bugning), sikta och välja (Olle), balansera (lådorna), lägga på rätt plats (dukningen) och ordna i rad. Här är greppet att bygga efter en bild: vad biten består av och i vilken ordning. Ett löpande band (det andra förslaget) hade blivit Metets grepp en gång till, saker som far förbi och ska fångas. Maten ritas ungefär tre gånger så stor som i verkligheten för att synas uppifrån.

**Rattarna.** `SUSHI` överst i `sushi.js` (antal beställningar, hur många lappar som visar receptet, sekunder till hjälpen, tider för bonus, antal snitt, stjärngränser) och `MOGGES` överst i `mogges.js` (stjärnor som krävs, var disken står och hur lång den är, antal pallar och lyktor, var lådan står).

**Historien.** Sushi var från början ett sätt att spara fisk: den lades i kokt ris som fick jäsa och bli surt, och ordet betyder sur. Risbiten med fisk ovanpå (nigiri) kom till på 1820-talet i Edo, dagens Tokyo, såldes som snabbmat från stånd på gatan och var ungefär tre gånger så stor som i dag. Inte berättat, därför att det inte gick att belägga i en läst källa eller källorna går isär: att riset kastades, att metoden kom från Mekong, när den kom till Japan, namnet Hanaya Yohei och året 1824, att bitarna åts med händerna, och när sushi kom till Sverige (en enda intervju).

### Källor per faktum (15)

| Faktum | Källa | Typ |
|---|---|---|
| Fisken lades i kokt ris som fick jäsa och bli surt, för att hålla sig | [Japans jordbruksministerium MAFF, Our Regional Cuisines](https://www.maff.go.jp/e/policies/market/k_ryouri/search_menu/1121/index.html) ("salted fish was dipped in cooked rice as a preserved food, and the rice was fermented and pickled with a sour taste"); [PBS Food, History of Sushi](https://www.pbs.org/food/stories/history-of-sushi) | primär (myndighet) och sekundär (journalistik), två källor |
| Ordet sushi betyder sur | [Dictionary.com](https://www.dictionary.com/browse/sushi) ("from Japanese: 'sour, sour rice'") | sekundär (ordbok), en läst källa; engelska Wikipedia säger samma sak men bara utdraget är läst |
| Nigiri kom till i Edo på 1820-talet | [engelska Wikipedia, History of sushi](https://en.wikipedia.org/wiki/History_of_sushi) ("became popular in Edo ... in the 1820s or 1830s"); PBS Food (samma sida som ovan) | sekundär, två källor; årtalet 1824 och namnet Hanaya Yohei är tillskrivning och berättas inte |
| Den såldes som snabbmat från stånd på gatan | MAFF (samma sida: "became popular in the Edo period as a stall food to fill the stomachs of the common people"); Wikipedia; PBS | primär och två sekundära |
| Bitarna var ungefär tre gånger så stora som i dag | MAFF (samma sida: "about three times larger than that of today's"); Wikipedia säger samma sak, troligen ur samma uppgift | primär, i praktiken en källa |
| Edo heter i dag Tokyo | Wikipedia ("Edo (contemporary Tokyo)") | sekundär, allmänt känt |
| Platsen: skylten "Mogges sushi" och rummet `mogges-sushi` | `web/public/assets/city/dressing.json`, `city.json` (ur OpenStreetMap, `docs/gamla-stan-data.md`) | primär för kartdatan |
| Inte berättat: första sushin i Sverige (Seikoen, Stockholm, 1979) | [SvD 2004-07-29](https://www.svd.se/a/be4112df-1211-3dd8-996d-137fda8f982d/toshiko-tog-sushin-till-sverige), intervju med grundaren | sekundär, en källa som är grundarens egen uppgift |

Källorna är lästa av en sökagent 2026-12-05 (sidorna i sin helhet om inget annat sägs i tabellen); jag har inte läst dem själv.

### Prövat (15 och äpplet)

`web/scripts/sido_bilder.mjs` har uppdraget i sin vanliga lista (`bashqim,kungen,lena,fiskaffaren,mogges`). `sido_spel/mogges.mjs` spelar det från gatan: till fots in genom dörren till disken (W, eller spaken med fingret), samtalet, ut efter lådan dit spåret leder, in igen med den, spelet med ← → och mellanslag eller ett finger på skålarna, vykortet. En gång väntar skriptet tills rätt skål lyser av sig själv, och en gång tar det fel skål med flit. `sido_spel/bashqim.mjs` spelar äpplet efter Bashqims vykort. Testservern utan HMR på 127.0.0.1, en kontroll i taget genom `slot.sh`.

| Körning | Resultat |
|---|---|
| Tangenter, alla fem uppdragen | 115 av 115, inga sidfel; sushin 6 bitar, 1 fel (det avsiktliga), 3 stjärnor (0,96, 26 s) |
| Fingrar (1180 x 820), alla fem | 116 av 116, inga sidfel; sushin 6 bitar, 1 fel, 3 stjärnor (0,97, 25 s) |
| Äpplet, tangenter och fingrar | korgen 7 före och 6 efter, äpplet 0,02 m (tangent) och 0,19 m (finger, 0,12 s in i flykten) från korgens mitt vid första mätningen, 0,09 m från handleden i handen, 0,09 m från munnen som närmast, 2 tuggor, tuggljudet 2 gånger, uppätet; inget andra äpple samma besök; nytt efter att hon varit borta |
| Sushispelets botar på testsidan, frön 1 till 4 | bra 1,0 alla fyra (3 stjärnor, 0 fel, 29 till 33 s); dålig 0,28 till 0,39 med slutliga poängformeln på frö 1 och 2 (1 stjärna, 52 och 80 fel, 216 och 344 s). Första formeln (golv 0,2) gav den dåliga boten 0 stjärnor på frö 2; golvet höjdes till 0,25 så att den som blir klar alltid har en stjärna |
| Smoke | 16 av 16 |
| Genomspelet, `CONT=1` | 5 av 5 i en följd, inga sidfel (första körningen) |
| Profil | 21 av 21 |
| Rösterna, `build_voices.py --check` | 0 repliker saknar röst (21 nya: Mogges 20 och Bashqims "Ett äpple om dagen räcker") |

Bilderna (`blender/cache/sido/tangent_*`, `pek_*`) tittade på: dörren från gatan med förhänget och lyktan; rummet från fyra fasta platser (disken med monter, katt, risbalja, pallar, lyktor, menybrickor); Mogge bakom disken; lådan utanför dörren och framför henne på vägen in; spelet (lappen, skålarna, hjälpringen, fel sak med texten, rullen, snitten, brädan som fylls); vykortet. Äpplets bildserie (`apple_serie_*`, 0,07 till 0,1 s mellan bilderna): äpplet lämnar korgen i spelets egen kamera och flyger till handen, och framifrån syns handen gå till munnen två gånger. Sushispelet också på en stående skärm (820 x 1180): hela brädan i bild.

Ändrat efter bilderna: korgen stod först bredvid ståndet där spelets kamera inte såg den, sedan under pekknapparna, och hamnade till sist på bordet. Mogge var först folkets `p01` (en kvinna, med mansröst) och fick sedan en egen kockmössa ovanpå `p02`:s egen keps; nu `p02` utan extra mössa. Lappen täckte skålarna innan kameran flyttades. Diskens flaskor och pinnar stod i spelets bräda. Vykortets bild beskars tills motivet ritades smalare.

Hittat med fingrar: en tumme som landar på guldtriangeln över Mogge startar samtalet, också medan hon går med spaken. Det är så triangeln ska fungera, men provets finger på spaken flyttades ner i hörnet för att inte träffa den av en slump.

### Overifierat (15 och äpplet)

- Inget barn har spelat, ingen riktig iPad, ingen Safari. Fingrarna är CDP-tryck och tiderna skriptets.
- Ingen har lyssnat på Mogges repliker. Uttalet av nigiri, maki, Edo och sushi i den svenska talsyntesen är inte hört.
- Källorna är lästa av en sökagent, inte av mig. "Betyder sur" och "tre gånger så stora" vilar i praktiken på en läst källa var.
- Sakerna i rummet är inte fasta: hon kan gå genom disken och pallarna tills kollisionsagentens hinder finns (listan över vad som står var finns i TODO.md:s läge 2026-12-05).
- Lådan bärs utan att armarna håller i den (den svävar framför henne). Bakifrån i spelets kamera skyms det av kroppen; framifrån syns det.
- Förhänget i dörren hänger från 1,86 till 2,2 m. Kameran bakom henne passerar genom det när hon går ut, och fyller då bilden med blått ett ögonblick.
- Lapparna på vägen ut och in: spåret finns och har lådan respektive Mogge som mål (kontrollen läser fyren); på stillbilderna syns inga lappar tydligt.
- En annan agent bygger om delarna kring Munkbroleden. Dörrens läge och riktning står som tal i `mogges.js` (ur `city.json`): ändras huset eller dörren måste `DOOR`, `IN` och `SIDE` läsas om och `sido_bilder.mjs` med `QUESTS=mogges` köras igen.
- Kedjan till gården, vyerna och `pek_bilder.mjs` är inte körda (ändringen rör sidouppdragen i Gamla stan, en rad i `game/update.js` och en pekknapp).
- Äpplet medan hon cyklar: knappen göms på cykeln (`riding`), men det är inte prövat i en körning.

