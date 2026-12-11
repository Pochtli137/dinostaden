# Väktaren på Kastellholmsbron och programmen man skriver om (2026-12-11)

Kim 2026-12-11: "en stor väktardinosaur vid ingången till Kastellholmen. Man kan inte komma in där om man inte
programmerar om den, något man ska göra in game. Dvs spelet ska tillåta att man programmerar om spelet."

## Vad som finns

En tyrannosaurie i en och en halv gånger Gamla stans storlek (13,8 m lång, 6,5 m hög) ligger tvärs över
Kastellholmsbron. Den jagar ingen och skadar ingen, och inget skadar den. Den gör det dess program säger.

Programmet är några rader som spelet kör på riktigt, tre gånger i sekunden: den översta raden vars villkor stämmer
bestämmer vad väktaren gör. Stämmer ingen rad fortsätter den med det den gjorde.

Från början:

```
1 om någon står nära mig     gör ryt
2 om någon kommer till bron  gör ställ dig i vägen
3 om ingen är här            gör lägg dig och sov
```

Vid var ände av bron står en styrlåda med programmet på skärmen. Med E (eller ett tryck på skylten "Programmet")
kommer programmet upp till vänster i bild, och väktaren syns bredvid. En ruta trycks, dess ord kommer fram, ett väljs,
och väktaren gör genast som det nya programmet säger. Raden som bestämmer just nu är tänd. Rader kan flyttas upp och
ner (ordningen avgör), läggas till (högst fem) och tas bort, och "Som från början" ger det första programmet.

| Kan känna | Betyder |
|---|---|
| någon står nära mig | hon är inom 7,5 m från dess kropp |
| någon kommer till bron | hon är inom 24 m från brons mitt |
| någon springer | hon rör sig fortare än 4,6 m/s |
| ingen är här | varken nära eller vid bron |
| alltid, aldrig | |

| Kan göra | Vad som händer |
|---|---|
| ställ dig i vägen | går till brons mitt och ställer sig tvärs över: ingen kommer förbi |
| kliv åt sidan | går till gräset vid brofästet på Skeppsholmen: bron är fri |
| ryt, dansa, stå still | där den står |
| lägg dig och sov | där den står; sover den på bron ligger den kvar i vägen |

Det finns alltså flera program som öppnar ön, och flera ändringar som ser rätt ut men inte gör det (att byta villkoret
på rad 2 till "aldrig" låter den ligga kvar på bron och sova). Det enda som öppnar är en rad som faktiskt säger "kliv åt
sidan" och som får bestämma. Programmet sparas i profilen (`kod.vaktare`), så väktaren är kvar som hon programmerade den.
Lådan på Kastellholmens sida finns för att hon inte ska kunna stänga in sig där.

Väktaren går inte och vänder sig inte medan hon står intill dess kropp (3,4 m), så den kliver aldrig på henne.

## Var det ligger

| Fil | Vad |
|---|---|
| `web/src/kod/program.js` | regelmotorn: ett program är ren data, `decide()` väljer rad, `edit()`, `move()`, `add()`, `remove()` |
| `web/src/kod/editor.js` | skärmen: ett programs rader som rutor man trycker på, för vilken sak som helst som har ett ordförråd |
| `web/src/vaktare.js` | väktaren, styrlådorna, ordförrådet (`VOCAB`) och allt som går att ändra (`VAKT`) |
| `web/scripts/vaktare_spel.mjs` | domaren: stoppad, öppnar programmet, ändrar, går över, programmerar tillbaka, stoppad igen |

`?vaktare=0` tar bort den. Testkrokar: `window.__game.vaktare()` (läget) och `window.__game.vaktaren()` (saken själv,
`setProgram()`, `open()`, `close()`).

## Fler saker som går att programmera

Motorn och skärmen vet inget om väktaren. En sak blir programmerbar genom ett ordförråd (vad den kan känna och göra)
och ett första program, och genom att läsa `decide()` i sin egen bildruta. Kandidater: färjans tidtabell, traktorn,
brontosaurierna, folket på torget, gårdens djur. Inget av det är byggt.

## Beslut som ändras

Väktaren är en dinosaurie på Skeppsholmen som inte betar, vilket Kims beslut från 2026-12-06 inte räknade med. Den
jagar ingen, så regeln "inga jagande dinosaurier på Skeppsholmen" står kvar.

## Inte gjort

- Ingen röst och ingen person förklarar väktaren; en rad text första gången hon stoppas säger var programmet står.
- Sixten och Mormors tips till Vraket säger "gå över bron" utan att nämna väktaren.
- Väktarens gång är modellens gångklipp i fast takt; fötterna kan glida mot marken.

`web/scripts/vaktare_profil.mjs` prövar att programmet följer profilen: en ny profil, raden ändrad på skärmen, sidan omladdad och Fortsätt. Programmet är detsamma och bron är öppen (10 av 10, 2026-12-11).
