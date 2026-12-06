# Pekstyrning för iPad (2026-11-22)

Kim 2026-11-22: "gör det". Spelet hade bara tangentbord och mus (`web/src/game/input.js`), och spelas mest av barn, troligen på iPad.

## Vad hon ser

Bara på en pekskärm: `(pointer: coarse)`, eller från första fingret på glaset (`html.touch`). En riktig mus eller spelets tangenter (W A S D Q E, pilarna, Shift) slår av pekläget igen; tangentbord och mus fungerar som förut.

| Var | Vad |
|---|---|
| Vänstra halvan | En spak där tummen landar. Lite ut går hon, längre ut än 80 % springer hon (`input.js` `STICK`). Spakens riktning styr henne i förhållande till kameran; dragen bakåt (mer än 125 grader) vänder hon om (RE4:s snabbvändning), och spakens baksida är sedan hennes framsida tills tummen kommer inom 55 grader från uppåt eller släpper. Hålls spaken åt sidan går hon i en cirkel på ungefär 5 m medan kameran kommer runt bakom henne (halveringstid 0,9 s). En tumme som glider förbi spakens räckvidd drar foten efter sig. Utan tumme står spakens fot halvgenomskinlig nere till vänster, så att man ser var den är |
| Högra halvan | Dra för att titta (RE4-kameran, samma `IN.lookDX/DY` som musen, 0,0045 rad per px). Förbi blickens 75 grader vrider hon sig med, så kameran går hela varvet runt (musen har kvar gränsen) |
| Skjut | Stor rund knapp nere till höger. Hålls den skjuter blastern; låsningen som med tangenterna. Samma finger dras för att sikta. Inte där området saknar vapen (Skeppsholmen) |
| Huka | Liten knapp bredvid Skjut (C). Ockra medan hon hukar |
| Stäng eller Öppna | Bara när hon står vid en dörr (R, `doors.js` `near`) |
| II | Paus uppe till höger. Pausens Fortsätt med fingret |

Uppdragsraden flyttas upp till mitten överst, tangentraden göms. En tangent i raden, "(R)" eller "(C)", lämnas bort ur texten och knappen glöder (`state.js` `setGoalLine`, gårdens "stäng porten (R)" och "var tyst (C)"). De första 12 sekunderna står "Tummen här: gå" och "Dra här: titta" på var sin sida.

Ombordstigning har ingen knapp: hon går ombord genom att gå till landgången, som förut. Minispelen på gården har egna pekknappar (`minigames/kit.js`); pekskiktet kliver undan medan ett minispel har bildrutan (fasen `minigame`) och kommer tillbaka efteråt. På färjan går bara titta. I kajscenen i Båten syns inget.

Titelskärmen: raden under säger "Tryck på tjej eller kille" eller "Skriv ditt namn och tryck på tjej eller kille", namnet skrivs med iPadens tangentbord (`enterkeyhint="go"`), Tjej och Kille har en större osynlig träffyta upp över fötterna, menyn och skärmarnas knappar har större marginaler.

Safari: ingen zoom, scroll, markering, långtryck eller dubbeltryck (`touch-action`, `user-select`, `-webkit-touch-callout`, Safaris `gesture*`-händelser, `touchmove`), `viewport-fit=cover` och marginaler ur `env(safe-area-inset-*)` för iPadens rundade hörn och hemlinje, helskärm när en runda startar med fingret (Safari tillåter det bara inne i trycket), en ruta "Vrid iPaden" i stående läge som också pausar. Hemskärmsläget (`apple-mobile-web-app-capable`) ger helskärm utan Safaris list.

## Koden

`web/src/game/touch.js` (lagret efter `input.js`): fingrarna (Pointer Events, ett id per finger), knapparna, Safaris gester, helskärmen, liggande läge, `touchState()` för `__game.touch()`. Spaken läggs i `IN.stick`; `input.js` `currentInput()` gör den till `forward`, `sprint` och `stick`; `camera/re4.js` `re4Controls` styr henne efter den. Inget i `update.js` ändrat; knapparnas synlighet läses av spelet en bildruta i taget i pekmodulens egen `requestAnimationFrame`. Utseendet i `style.css` avsnittet touch, elementen i `index.html` `#touch` och `#rotate`.

## Prövat

Headless Chrome med riktiga pekhändelser via CDP (`Input.dispatchTouchEvent`, flera fingrar samtidigt) i 1180 x 820 och 1366 x 1024: `web/scripts/pek_bilder.mjs` (inte en testsvit: den spelar, skriver vad som hände och tar bilder till `blender/cache/pek/`). Med bara fingrar: profilens namn och Tjej på titeln, spaken (5,0 och 7,5 m/s), svängen, vändningen, titta och vridningen förbi gränsen, Huka, Dörr vid en dörr, paus, stående läge, uppdrag 1 klarat på 67 s (blastern siktad med skjutknappens finger), döden och Försök igen, färjan till Skeppsholmen (bara titta), fram till Mormor med spaken och mjölkningen spelad med fingrar på minispelets knappar (32 av 32). 22 av 22 i båda storlekarna, inga sidfel.

Skyddsnätet (`docs/kod.md`) före och efter: smoke 16 av 16, profil 21 av 21, genomspelet 5 av 5 i en följd, kedjan till gårdens gryning, vyerna lika (baslinjen skiljer sig lika mycket mot sig själv: ett träd långt bort i Prästgatan som strömmar in olika fort).

## Overifierat

Ingen riktig iPad, ingen Safari, inget barn. Headless Chrome är inte WebKit: Safaris `gesturestart`, helskärm på iPad (`webkitRequestFullscreen`), `env(safe-area-inset-*)`, iPadens tangentbord över namnfältet och sidan som kan bli kvar uppskjuten efteråt, och att Safari inte zoomar på dubbeltryck är bara lästa i dokumentationen. Känslan i spaken (cirkelns storlek, 480 grader per sekund, vändningen bakåt) och tittandets känslighet är satta efter räkning, inte provade med en tumme. Minispelens egna knappar visar tangentbordspilar (minispelens design, inte ändrad här).
