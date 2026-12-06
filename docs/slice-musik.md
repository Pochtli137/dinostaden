# Musiken i provsträckan: fyra kandidater som följer hotnivån

Del: musik. Agent 2026-10-28, 23.13 till 23.55. Port 5183 (stängd).

## Läget

Fyra kandidater i tydligt olika riktningar ligger i `web/public/assets/audio/music/`, alla med lagren lugn, hot och jakt och med två stingers, stjarna och dod. Alla fyra mäter samma ljudstyrka i samma läge: -28 LUFS lugnt, -23,2 till -23,6 jagad och -20 attackerad (mätt, ffmpeg ebur128, tabellen nedan). Ingen av de fyra riktningarna i uppdraget byttes ut.

**Så lyssnar Kim:**
- I spelet: tangenten M byter kandidat (spelkoden), standard är `dovregubben`.
- På provsidan: `cd web && npm run dev`, öppna `http://127.0.0.1:5173/provlyssning/musik.html`. Spela, dra i hotnivån, tryck Stjärnan hittad eller Död. Fungerar också med `python3 -m http.server 5183 --bind 127.0.0.1 --directory web`.
- Utan spelet: `web/public/assets/audio/music/<id>/demo.wav`, 60 sekunder där hotet går 0, 0,5, 1 och tillbaka till 0 (15 s vardera).

Domaren för smaken är Kims öra, helst i spelet. Mätningarna nedan avgör bara det som går att mäta: lika ljudstyrka, loopskarvar, lika långa lager och att Chrome och Safaris motor spelar filerna.

## Kandidaterna

| id | Riktning | Typ | Tempo | Lugn | Hot | Jakt | MB |
|---|---|---|---|---|---|---|---|
| `dovregubben` | Griegs "I Dovregubbens hall" i eget arrangemang, spelat live | sequence | 84 till 172 bpm efter hotet | pizzicato i celli och kontrabas med halva temat (takt 1, 2, 5 och 6), fagott, svag hornpedal | hela temat, violor en oktav upp, hornstötar, pukor, 118 bpm | violiner två oktaver upp, flöjt, piccolo, trombon, tuba, stortrumma, bäcken, virvel, 172 bpm | 3,8 |
| `hybrid` | Eget spiccato-ostinato i d-moll med taiko och mässing | stems, adderas | 140 bpm, 16 takter (27,4 s) | låg cellotremolo, svag spiccatopuls, stor trumma varannan takt | ostinatot i celli och violor, kontrabas, lätt taiko | violiner, horn- och trombonstötar, tuba, full taiko med fills, bäcken, crescendobäcken in i takt 1 | 6,9 |
| `macleod` | Kevin MacLeod, "Prelude and Action" (CC BY 4.0) som måttstock | stems, korstonas | 131 bpm, 16 takter (29,3 s) | låtens förspel, takt 1 till 8 två gånger | jaktloopen genom ett lågpass på 800 Hz, action bakom en vägg | takt 9 till 24, första actionfrasen | 6,0 |
| `synth` | Mörk synt: eget arpeggio, bas och elektroniska trummor i e-moll | stems, adderas | 108 bpm, 16 takter (35,6 s) | detunad sågtandspad, subbas på slagen | 16-delsarpeggio med pingpongeko, bas, hihat, kantslag | bastrumma, virvel, öppen hihat, oktavstudsande bas, sågtandslead, brusstigning in i takt 1 | 9,1 |

**Dovregubben** spelas av `web/src/audio/sequencer.js` från ett partitur i data (`dovregubben/score.json`): 18 stämmor, 568 noter per åttataktsloop och 114 korta monosamplingar ur VSCO 2 CE (mätt). Varje stämma har en förstärkningskurva över hotnivån, och tempot har en egen kurva. När hotet stiger tätnar orkestern och tempot drar i väg, ungefär som Grieg själv accelererar genom stycket. Nivån följer hotet med 0,5 per sekund uppåt och 0,08 per sekund nedåt, så lugnet kommer tillbaka på cirka 12 sekunder (räknat).

Noterna är Griegs: tonikafrasen (takt 1 till 4 i h-moll) och svaret på dominanten (takt 5 till 8), ur LilyPond-utdragen i engelska Wikipedias artikel om stycket. Basgången i dominantfrasen (Fiss och Ciss) och fördelningen på instrument är mina (gissat i förhållande till originalet).

**MacLeod-låten** valdes för att den har ett lugnt förspel och en actiondel i samma tempo och tonart, vilket "lugn och jakt som två spår" kräver. "Clash Defiant" (2016) har högre produktionskvalitet men ligger mellan -9 och -14 LUFS korttidsljudstyrka genom hela låten, utan någon lugn del (mätt). Tempot är 131,00 bpm enligt anslagskurvan, inte 132 som katalogen säger (mätt), med första taktslaget 24 ms in. Takt 25 börjar som takt 9, så loopen 9 till 24 följer låtens egen fras (mätt i ljudstyrka per takt). Stingers: "First Call" (första frasen, 3,4 s, avskuret vid en dipp i ljudstyrkan, gissat att frasen slutar där) och "Danse Macabre - Big Hit 1".

## Domaren: mätvärden

Alla siffror är mätta med `tools/audio/music/measure.py` och står i `tools/audio/music/measure.json`. Ljudstyrka och sann topp är ffmpeg ebur128. Dovregubbens lägen är renderade av den riktiga `sequencer.js` i Chrome med en OfflineAudioContext.

**Ljudstyrka per läge, stingers och storlek:**

| Kandidat | Hot 0 | Hot 0,5 | Hot 1 | Sann topp vid 1 | Demo (LUFS, 0/0,5/1/0) | Stjärnan | Död | MB i spelet |
|---|---|---|---|---|---|---|---|---|
| dovregubben | -28,0 | -23,6 | -20,0 | -6,0 | -22,2 | -18,0 LUFS, 3,0 s | -18,1 LUFS, 3,6 s | 3,8 |
| hybrid | -28,0 | -23,5 | -20,0 | -5,1 | -23,2 | -18,0 LUFS, 2,8 s | -18,0 LUFS, 3,4 s | 6,9 |
| macleod | -28,0 | -23,2 | -20,0 | -6,1 | -23,0 | -18,0 LUFS, 3,4 s | -18,0 LUFS, 3,8 s | 6,0 |
| synth | -28,0 | -23,5 | -20,0 | -4,4 | -23,3 | -18,0 LUFS, 2,8 s | -18,0 LUFS, 3,4 s | 9,1 |

Läget hot 1 ligger på -20 LUFS integrerat för alla fyra, som uppdraget kräver. Stingers ligger 2 LU över jaktläget och har sann topp på högst -1,0 dBTP (en lookahead-limiter, `mlib.limit`).

**Storlek (mätt i byte):** spelets filer 25,9 MB, de fyra demofilerna 30,7 MB, totalt 56,7 MB, alltså under 60 MB.

**Loopar och lager:** lagren i varje kandidat är exakt lika långa i prover (hybrid 1 209 600, macleod 1 292 702, synth 1 568 000). Skarven ligger alltid på ett taktslag, och där har musiken alltid ett anslag. Därför jämförs skarven med loopens egna taktstreck: en sömlös skarv ser ut som vilket taktstreck som helst.

| Kandidat | Lager | Prover | Sekunder | LUFS | Sann topp dBTP | Hopp i skarven | RMS-steg skarv (taktstreck median, min, max) dB | Spektralflöde skarv (taktstreck median, min, max) |
|---|---|---|---|---|---|---|---|---|
| hybrid | lugn | 1209600 | 27,4 | -28,0 | -13,3 | 0,005 | 13,1 (5,2, -3,7, 14,9) | 22,5 (16,1, 11,4, 22,9) |
| hybrid | hot | 1209600 | 27,4 | -25,4 | -10,2 | 0,010 | 9,2 (7,3, 4,0, 17,7) | 21,5 (20,5, 17,0, 26,4) |
| hybrid | jakt | 1209600 | 27,4 | -22,5 | -4,3 | 0,091 | 12,8 (11,8, 9,6, 15,5) | 46,9 (25,2, 20,8, 85,7) |
| macleod | lugn | 1292702 | 29,3 | -28,0 | -10,9 | 0,000 | 6,8 (8,5, 1,1, 15,9) | 19,7 (19,6, 13,0, 77,6) |
| macleod | hot | 1292702 | 29,3 | -23,5 | -9,4 | 0,020 | 11,3 (8,6, 4,0, 12,5) | 18,5 (10,7, 7,3, 18,6) |
| macleod | jakt | 1292702 | 29,3 | -20,0 | -6,1 | 0,027 | 11,6 (8,4, 3,8, 12,5) | 59,5 (39,6, 19,3, 75,1) |
| synth | lugn | 1568000 | 35,6 | -28,0 | -15,5 | 0,143 | 10,9 (7,6, 2,9, 11,6) | 7,1 (7,2, 5,9, 9,2) |
| synth | hot | 1568000 | 35,6 | -24,1 | -9,6 | 0,054 | 19,6 (19,4, 19,1, 21,3) | 46,8 (50,0, 47,8, 52,4) |
| synth | jakt | 1568000 | 35,6 | -23,6 | -8,6 | 0,126 | 3,7 (15,5, 11,1, 18,8) | 59,2 (26,8, 25,2, 27,7) |

- **Hopp i skarven** är |sista provet minus första| delat med 99,9-percentilen av alla provsteg i filen. Alla ligger på högst 0,14, så inget klick sticker ut ur musiken.
- **Åtta av nio skarvar** ligger inom loopens egna taktstreck i både RMS-steg och spektralflöde.
- **Undantaget är synth/jakt.** Brusstigningen över takt 15 och 16 slutar i takt 1, så skarven hörs som en uppbyggnad var 35,6:e sekund, inte som ett klick. Den är gjord så med flit och kan tas bort.
- **Dovregubben** har inga loopfiler. Partituret loopas i schemaläggaren på provet, och tempot mäts nedan.

**Tempo i Dovregubben (mätt):** anslagsrutnätet i renderingarna ger 83,85, 117,85 och 171,9 bpm vid nivå 0, 0,5 och 1. Partituret säger 84, 118 och 172.

**Webbläsare (mätt, Playwright):**
- **Chrome:** systemets Chrome avkodar alla FLAC-lager till exakt rätt antal prover och spelar provsidan utan konsolfel under Vite. Under `http.server` ger första försöket att hitta manifestet en väntad 404, och sedan används `/public/`-sökvägen.
- **WebKit 26.5 (Safaris motor):** avkodar alla 12 FLAC-lager, 8 WAV-stingers och 114 monosamplingar. Även där blir lagren exakt rätt antal prover, utan utfyllnad i början.
- **Sekvensern:** renderar i båda motorerna.
- **Provsidan:** samma kontroll i båda (`tools/audio/music/check_page.cjs`). Lagren går från lugn (1, 0, 0) till jakt (1, 1, 1) inom 2,5 s. Dovregubben går från 84 till 172 bpm med 7 till 57 samtidiga röster.
- **Inte provat:** iOS på en riktig iPhone.

**Dolda flikar (mätt):** Chrome stryper timers i dolda flikar. Sekvenserns timer stoppades därför i 2 s, och sekvensern hamnade 1,64 s efter. När den kom ikapp lade den 22 noter för de närmaste 0,36 s, alltså vanlig täthet och ingen skur av missade noter. Missade steg hoppas över tyst, och i en dold flik planerar den 1,5 s framåt.

**Spektrogram:** `docs/slice-musik-spektrogram.png` visar 8 s per kandidat och läge.

## Kontraktet och mina tillägg

`manifest.json` har kontraktets fält: `id`, `title`, `kind`, `bpm`, `beatsPerBar`, `loopBars`, `layers`, `stingers`, `score` (bara sequence), `lufs`, `credits`, `license` och `default`. Utöver det finns:

- **`mix`:** förstärkning per lager över hotnivån, som styckvis linjära punkter `[[hot, förstärkning], ...]`.
  - `hybrid` och `synth` adderas: lugn alltid 1, hot tonas in mellan 0,15 och 0,5, jakt mellan 0,55 och 0,95.
  - `macleod` korstonas: lugn ut mellan 0,3 och 0,55, hot in mellan 0,25 och 0,5 och ut mellan 0,7 och 0,95, jakt in mellan 0,6 och 0,95.
- **Riktmärket i provsidan och demofilerna:**
  - Hotändringen slår igenom på nästa taktslag.
  - Alla lager rör sig med 2 per sekund medan hotet stiger och 0,25 per sekund medan det sjunker.
  - Ljudmotorn äger det riktiga beteendet.
- **Övriga tillägg:** `demo`, `states` (mätt ljudstyrka per läge), `description`, `bpmRange` (sequence) och `notes`.
- **Dovregubben har `layers: {}`,** eftersom sekvensern spelar allt själv.

**Sekvenserns API** är kontraktets: `new Sequencer(ctx, destination, candidate, baseUrl)`, `await seq.load()`, `seq.start(when)`, `seq.setIntensity(t)` och `seq.stop(when)`. Den planerar i förväg i AudioContext-tid, 0,3 s framåt, och timern väcker den bara var 50:e ms. Utöver kontraktet finns:
- `setLevelNow(t)`, som hoppar direkt till en nivå, för test och scenbyten.
- `state()`, som ger bpm, nivå, takt, röster och saknade filer.
- `pump(until)`, så att en OfflineAudioContext kan driva samma kod utan timer.

## Till ljudmotorn och spelkoden

- **Starta sekvensern** med `new Sequencer(ctx, musikbuss, kandidat, '/assets/audio/music/')` och skicka hotet med `seq.setIntensity(threat)`. Sökvägen i `candidate.score` är relativ till basen.
- **Stingers:** `star_found` spelar `stingers.stjarna`, och `hero_died` spelar `stingers.dod`.
- **Ekot:** musiken har sin egen sal. Den bör inte gå genom gatans eko, som är till för de positionella ljuden. Det är mitt förslag och inte prövat i spelet.
- **Minnet (räknat):** ladda bara den kandidat som spelas. Avkodat tar en stems-kandidat cirka 32 MB (3 lager × 30 s × 44,1 kHz × 2 kanaler × 4 byte), och Dovregubben cirka 23 MB (132 s mono).
- **Krediter:** MacLeod-låtarna är CC BY 4.0 och måste krediteras i spelet om kandidaten väljs. Texten finns i `credits[].attribution`.

## Källor och licenser

- **VSCO 2 Community Edition** (Versilian Studios), github.com/sgossner/VSCO-2-CE. CC0 1.0 enligt LICENSE-filen i repot (primär källa, läst). Jag hämtade bara de mappar som används: 1 030 filer, 506 MB, i `src_assets/music/vsco/`. Notnamnen följer C3 = MIDI 60. Det har jag kontrollerat med tonhöjdsdetektering på nio instrument, som avvek högst 0,4 halvton (mätt).
- **Grieg, "I Dovregubbens hall"** (1875). Grieg dog 1907, så verket är fritt. Noterna kommer ur LilyPond-utdragen i en.wikipedia.org/wiki/In_the_Hall_of_the_Mountain_King, en sekundär transkription av partituret. Det är en enda källa, och jag har inte jämfört den med ett tryckt partitur.
- **Kevin MacLeod, incompetech.com, CC BY 4.0:** "Prelude and Action" (ISRC USUAN1100887), "First Call" (USUAN1100862) och "Danse Macabre - Big Hit 1" (USUAN1100558). Tempo och ISRC kommer ur incompetechs katalogfil `pieces.json` (primär källa). Katalogens tempo stämde inte för "Prelude and Action".
- **Mina egna kompositioner och arrangemang** (hybrid, synth, Dovregubbens arrangemang) står som CC0 i manifestet. Det är mitt antagande, och Kim bestämmer.

## Avvikelser och öppet

- **Demofilerna är 32 kHz** (16 bit, stereo), inte 44,1 kHz som spelets filer. Med 44,1 kHz blev mappen 68,3 MB (mätt) och gick över gränsen på 60 MB. Ljud över 16 kHz saknas därför bara i demofilerna.
- **`mix` är ett tillägg.** En motor som bara adderar lagren skulle spela förspelet och actiondelen i `macleod` samtidigt.
- **Ingen människa har lyssnat.** Balansen mellan stämmorna är satt med siffror (nivå per instrument och kurvor), inte med örat.
- **`engine.js` fanns inte** när jag testade, så integrationen med ljudmotorn är oprövad.
- **"First Call" är signalen från galoppbanan och kan låta komisk.** Byt stinger om den gör det.

## Bygga om

```
tools/audio/music/.venv/bin/python -I tools/audio/music/fetch_vsco.py      # VSCO-urvalet till src_assets/music/vsco
tools/audio/music/.venv/bin/python -I tools/audio/music/dovregubben.py     # samplingar, score.json, stingers
tools/audio/music/.venv/bin/python -I tools/audio/music/hybrid.py
tools/audio/music/.venv/bin/python -I tools/audio/music/macleod.py         # kräver mp3:orna i src_assets/music/incompetech
tools/audio/music/.venv/bin/python -I tools/audio/music/synth.py
python3 -m http.server 5183 --bind 127.0.0.1 --directory web &           # för sekvensern i webbläsaren
tools/audio/music/.venv/bin/python -I tools/audio/music/manifest.py
tools/audio/music/.venv/bin/python -I tools/audio/music/demos.py
tools/audio/music/.venv/bin/python -I tools/audio/music/measure.py        # domaren, skriver measure.json och spektrogrammet
tools/audio/music/.venv/bin/python -I tools/audio/music/manifest.py      # tar in de mätta lägena
node tools/audio/music/check_page.cjs [--webkit]
```

Python-paketen (numpy, scipy, soundfile, matplotlib) ligger i `tools/audio/music/.venv`. Mp3-filerna från incompetech och VSCO-urvalet ligger i `src_assets/music/`, som är gitignorerat.
