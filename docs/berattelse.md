# Berättelsen: mormor, telefonen och att klara sig själv (2026-11-22)

**Ny berättelse på grenen `hjalpen` (Kim 2026-12-29, `docs/hjalpen.md`; inte ihopslagen):** sidouppdragen i Gamla stan är huvudlinjen. Berättelsen har då tre stunder på telefonen och bryggan: `intro` ("Hej [namn]! Middagen dröjer. Prästen vid Storkyrkan behöver hjälp med stolar. Kan du springa dit? Kram Mormor"), `sms5` efter fem klara sidouppdrag ("Nu är maten klar. Nu kan du komma! Färjan går från Slussen. Kram Mormor") och `kaj` i kajscenen ("Jag står på bryggan och väntar på dig. Kram ❤️"), sedan `brygga` med replikerna "Där är du ju, [namn]!", "Hela vägen själv. Och så många du har hjälpt!" (vid minst tre hjälpta) och "Kom nu, middagen står framme." Texterna står i `web/src/hjalp_text.js`. Det som står nedan är kvällens fem med sin tråd, som finns kvar bakom `?uppdrag=kvall`.

Kim sa ja 2026-11-22: huvudpersonen (15 år, flicka eller pojke, profilens namn) bor hos mormor över sommaren, och mormor driver gården på Skeppsholmen. I dag har hen för första gången fått åka in till stan själv och lovat att ta färjan från Slussen hem till middagen. Önskan att klara sig själv bär berättelsen: i första uppdraget flyr hen ensam, i sista följer folket hen till båten.

Inga nya rutor på skärmen. Det som sägs står på telefonen i hens hand (en riktig telefonmodell, skärmen ritas i spelet) eller, på bryggan, på målraden som mormors andra repliker.

## Stunderna

| Id | När | Vad | Ungefär |
|---|---|---|---|
| `intro` | Nytt spel, före Nödblosset | Stortorget, 7 m från brunnen, glass i högra handen. Vid bild, telefonen surrar, hen tar upp den, kameran går in över axeln: "Hej [namn]! Färjan går från Slussen kl 18. Middag kl 19. Kram Mormor". Ett vrål långt bort, hen tittar upp, glassen faller i kullerstenen, kameran drar sig tillbaka och Nödblosset börjar där hen står | 11 s |
| `sms1` | Mellan Pharmarium och Radion (skolans förrum) | Surr, telefonen upp: "Var är du? Det står konstiga saker på nyheterna" | 7 s |
| `sms2` | Mellan Radion och Källaren (vid radion) | Hen skriver själv, tangentbordet på skärmen, bokstav för bokstav: "Kommer med färjan. Jag har folk med mig", skickat, Levererat. Vändpunkten | 8 s |
| `kaj` | Stillheten vid kajen i Båten, 4,5 s in (`harbour.js` `PHONE_AT`) | Ett sista sms: "Jag står på bryggan och väntar på er. Kram ❤️". Kajscenen fortsätter som förut | 7 s |
| `brygga` | Färjans första landning på Skeppsholmen | Mormor står på bryggan medan färjan kommer in, går fram till hen (tiderna räknas från när hon är framme), lägger handen på hens axel. Målraden: "Mormor: Där är du ju, [namn]!", "Mormor: Hela vägen själv. Och med sällskap!", "Mormor: Kom nu, middagen står framme." Svart, och nästa morgon börjar Äggen: "God morgon! Mormor väntar i ladan" | 12 s |

Tråden på telefonen växer: varje stund visar de tidigare meddelandena ovanför det nya, med klockan i statusraden (16:12, 17:04, 17:31, 17:58).

## Regler

- **En gång per profil.** `profile.story` (`save.js`, schema 5; schema 4 är sidouppdragens) får `{ intro: true, ... }` när en stund börjar. Nytt spel tömmer den, så hela berättelsen spelas igen. Utan profil (`?profil=0`, automatisering) gäller sessionen.
- **Hoppa över:** vilken tangent som helst (inte Shift, Ctrl, Alt, Cmd) eller ett tryck, efter 0,35 s (så att Enter som startade spelet inte hoppar). Introt hoppar till vrålet och drar sig tillbaka dubbelt så fort; ett sms hoppar till när telefonen tas ner; bryggan hoppar till svärtan. Tangenten gör inget annat (ingen skumpil).
- **Världen står still** medan en stund pågår (fasen `story`): dinosaurierna, regissören, spawnzonerna och uppdragen uppdateras inte, hon kan inte skadas. Folket, ljuset och strömningen går. Kajstunden ligger i kajscenens egen fas (`harbour`).
- `?berattelse=0` stänger av. Under automatisering är den av utan `?berattelse=1`, som profilerna, så testerna som inte känner till den går som förut. `?namn=Alva` ger ett namn utan profil.

## Var det ligger

| Fil | Vad |
|---|---|
| `web/src/story.js` | Allt: stunderna och deras tidslinjer, telefonens skärm (canvas 720 x 1560, tråden, tangentbordet med åäö), ljuden (surr, pling, skicka, tangenttryck, gjorda i koden med `registerBuffer`), händerna (tvåbens-IK på armarna, huvudet mot telefonen), mormors hand på axeln, glassen som faller, kamerorna, svärtan |
| `blender/story_props.py` | Telefonen (71,5 x 147 x 7,8 mm, lila silikonskal, svart glas, skärmen `PhoneScreen` med uv 0..1, kameraön med två linser och blixt, knappar; inget märke) och glassen (strut med jordgubb och vanilj). `tools/slice/blender_locked.sh -b -P blender/story_props.py` ger `web/public/assets/story/props.glb` (118 kB) |
| `web/src/missions.js` | `interlude(done, next, go)`: mellan två uppdrag kan berättelsen hålla motorn tills `go()` |
| `web/src/follow.js` | `walkTo(x, z, done, speed)`: mormor går fram på bryggan |
| `web/src/harbour.js` | `onPhone` vid `PHONE_AT` |
| `web/src/game/` | `boot.js` gör `W.story`, `round.js` startar introt och bryggan, `update.js` (benen tillbaka först, stunden och kameran sist, världen stilla i fasen `story`), `input.js` (tangenten), `ferryflow.js` (mormor på bryggan under överfarten), `area.js` (kopplingarna), `hooks.js` (`__game.story()`, `storySkip()`, `storyPlay(id)`) |

Händerna: telefonen sitter i vänster hand genom ett grepp (handleden under telefonens nederkant, fingrarna raka uppför baksidan, `STORY.GRIP`); armen förs dit med tvåbens-IK och telefonen följer handen, så den kommer upp ur handen när armen lyfts. Fingrarna rätas ut mot viloställningen (klippets krökta fingrar kom genom skärmen). Glassen sitter i höger hand vid bröstet. Mormors högra hand går med samma IK till hens vänstra axel, med öppen hand.

Backarna: telefonen och glassen lyfts som hela föremål (`terrSkip`, lyftet där de är), inte per hörn som figurerna; per hörn lyftes glasets stora trianglar och skärmens små olika mycket och glaset kom igenom skärmen. Kamerans bild läggs där den lyfta telefonen och ansiktena är.

Benen: mixern skriver ett ben bara när dess värde ändrats (se `hero.js` `_mix`), så varje ben berättelsen vrider läggs tillbaka först i nästa bildruta (`story.restore()`), innan mixrarna körs.

## Titta

```
cd web && npx vite --config src/tests/vite.test.config.mjs --port 5205 --strictPort
scripts/slot.sh node scripts/berattelse_bilder.mjs                       # Mac 1440 x 900
W=1180 H=820 DPR=2 scripts/slot.sh node scripts/berattelse_bilder.mjs    # iPad
BERATTELSE=1 CONT=1 URL=http://127.0.0.1:5205/ scripts/slot.sh node src/tests/genomspel.mjs   # genomspelet hoppar över stunderna
```

Bilderna hamnar i `blender/cache/berattelse/<W>x<H>/`.
