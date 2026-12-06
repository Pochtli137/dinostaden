# Dinostaden

Ett webbspel i Three.js där dinosaurier jagar en genom Gamla stan i Stockholm. Man väljer en 15-årig tjej eller kille, går in i hus, skjuter skumpilar med en leksaksblaster, löser uppdrag och sidouppdrag med minispel, och tar färjan till en gård på Skeppsholmen.

Spela: https://dinostaden.vercel.app

## Köra lokalt

```
cd web
npm install
npm run dev          # http://127.0.0.1:5173
```

De byggda modellerna, texturerna och ljuden ligger i repot, så spelet startar direkt. Utan `web/.env.local` sparas spelet bara lokalt i webbläsaren (se `.env.example`).

## Tester

Testerna kör spelet i Google Chrome genom Playwright (Chrome måste vara installerat).

```
cd web
npx vite --config src/tests/vite.test.config.mjs --port 5195 --host 127.0.0.1    # testservern
node scripts/skyddsnat.mjs --url http://127.0.0.1:5195                           # i ett annat fönster
```

Skyddsnätet ska gå igenom före och efter varje ändring i koden.

## Bidra

1. Slå på kontrollen före push, en gång per klon: `git config core.hooksPath .githooks`
2. Använd GitHubs noreply-adress som författare: `git config user.email "<id>+<namn>@users.noreply.github.com"`
3. Inbjudna pushar direkt till `main` på lika villkor; övriga forkar och öppnar en pull request.

Nycklar och lösenord hör hemma i `.env` och `web/.env.local`, som aldrig checkas in. `tools/kontroll.sh` stoppar nycklar, env-filer och privata adresser, lokalt och på GitHub.

## Var saker ligger

`CLAUDE.md` är kartan: en rad per katalog och modul, och de beslut som gäller. `TODO.md` har läget. `docs/` har en rapport per del.

Staden och figurerna byggs i Blender med skripten i `blender/` och `tools/`. Källfilerna för det (`src_assets/`, flera gigabyte) ligger inte i repot; kod, uppdrag och minispel går att ändra utan dem.

## Källor och licenser

Kartdata från OpenStreetMap (ODbL), höjddata från Lantmäteriet (CC0), gatufoton från Mapillary (CC BY-SA 4.0), material från Poly Haven och figurer från Quaternius och Poly Pizza (CC0). Allt står per fil i spelet under Erkännanden (`web/krediter.html`) och i `docs/gamla-stan-data.md`.

Koden är fri under MIT-licensen (`LICENSE`). Den gäller koden och det som är gjort för spelet. Material från andra behåller sina egna licenser: fasadfotona från Mapillary är CC BY-SA 4.0 och kartdatan ODbL, med de villkor om erkännande och delning på samma villkor som följer av dem.
