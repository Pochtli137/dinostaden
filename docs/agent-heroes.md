# Hjältarna: tjej och kille (agentrapport 2026-10-28)

## Filer

| Fil | Vad |
|---|---|
| `web/public/assets/hero_girl.glb` | Tjejen, 22 254 trianglar, 1,80 MB |
| `web/public/assets/hero_boy.glb` | Killen, 19 889 trianglar, 1,54 MB |
| `blender/heroes.py` | Bygger båda: `blender -b -P blender/heroes.py [-- girl\|boy]`, cirka 15 s per hjälte |
| `blender/heroes_preview.py` | Kontroller och förhandsbilder: lägger UAL1-klippen på en kopia av filen, importerar den i en tom scen, poserar och renderar med Cycles (Metal) |
| `blender/cache/heroes_<hero>_<pose>_<vy>.png` | Förhandsbilder, pose `aim` (Pistol_Aim_Neutral), `jog` (Jog_Fwd_Loop mitt i steget), `idle`; vy `front`, `back`, `game`, `hand`, `face`, `backclose`, `side` |
| `blender/cache/heroes_overview.png` | Översikt: båda hjältarna fram, bak och spelkamera i aim och jog |
| `blender/cache/tex/` | Genererade texturer (PNG) innan exporten gör dem till WebP |

## Innehåll per fil

- Meshar: `Body`, `Eyes`, `Eyebrows`, `Hair`, `Jacket`, `Trousers`, `Shoes` (alla skinnade på samma skelett) och `Pistol` (stel, barn till benet `hand_r`) med tom nod `Muzzle`.
- Trianglar tjej: Body 6316, Eyebrows 1480, Eyes 768, Hair 2906, Jacket 4112, Trousers 2432, Shoes 2496, Pistol 1744.
- Trianglar kille: Body 6654, Eyebrows 984, Eyes 768, Hair 1301, Jacket 3502, Trousers 2472, Shoes 2464, Pistol 1744.
- Skelett: 65 ben, samma UE-namn som källan. Vilopositionen är oförändrad (största skillnad mot källans noder 8e-7 i kvaternion, 6e-7 m i translation, kontrollerat i den exporterade filen).
- Inga animationer. Origo vid fötterna, Y upp, ansiktet mot +Z (ögonen på z = +0,07). Höjd 1,80 m (tjej) och 1,86 m (kille) inklusive hår.
- Texturer, WebP: hud 2048 (färg), 1024 (normal, råhet); hår 1024; ögon 256; jacka och byxor 1024 (färg, normal, metallic/roughness); skor 512. Nio material, ett per mesh plus tre på pistolen. Inga tillägg utöver `EXT_texture_webp`.

## Utseende

- **Tjej:** korall/orange bomberjacka med teal ribbstickad krage, muddar och nederkant med krämvita ränder, två krämvita ränder över axlar och ärmar, dragkedja fram, snedställda fickor, ett krämvitt dinosaurieavtryck (tre tår) på ryggen. Teal cargobyxor med sidfickor (lock och knapp), knäsömmar och uppvikt nederkant. Vita sneakers med korall rand och teal snören. Hår: **Hair_Long** i kastanjebrunt/auburn.
- **Kille:** koboltblå hoodie med huva som ligger på ryggen (ljust foder syns som en skära), snören, kängurufickor, två gula band runt överarmarna och tre gula klösmärken på ryggen. Khakibyxor med bakfickor, pressveck, mörkare knälappar och uppvikt nederkant. Mörkgrå sneakers med vit sula och gul rand. Hår: **Hair_SimpleParted** i brunt.
- Huvudet är 10 % större (bara meshen, vikten mot benet `Head`), för ett yngre och mer stiliserat uttryck.
- **Hårval:** jag jämförde Hair_Buns och Hair_Long i spelkameran (bakom och ovanför, 7 m, 45°). Hair_Long ger en större sammanhängande auburnfläck bakifrån som skiljer sig tydligare från killens korta hår, och är billigare (2906 mot 3284 trianglar). Buns ser lekfullare ut framifrån. Byt med `-- girl hair=Hair_Buns` om startskärmen väger tyngre.

## Hur kläderna är gjorda

Varje plagg är en kopia av kroppen skuren med plan (rena fållar), svetsad i UV-sömmarna, så den behåller kroppens UV, vertexgrupper och armature. Kopian slätas och trycks ut till ett avståndsfält från en kraftigt utjämnad kopia av kroppen (Taubin, 200 varv), vilket tar bort superhjältemusklerna, bysten och tårna. Där huden syns (krage, muddar) hålls plagget också fritt från den riktiga kroppen, och varje plagg håller avstånd till plagget under (skor, byxor, jacka). Huvan, cargofickorna och sulkanten förskjuts skarpt efteråt. Kroppens ytor under kläderna raderas (utom en remsa vid hals och handleder), så inget kan sticka igenom i animation. Färg, sömmar, ribbstickning, tryck och normalkarta räknas fram i numpy ur bakade kartor (position, normal och ambient occlusion i vila).

## Pistolen

- Barnvänlig och knubbig, cirka 21 cm: grafitgrå metall med fasade kanter, mörkt grepp, orange mynning (leksaksmarkering), orange rand längs slidens båda sidor och orange magasinbotten. 1744 trianglar, tre material.
- Förälder: benet `hand_r` (barnnod i glTF). Lokal transform i glTF (relativt `hand_r`):
  - tjej: translation `[-0.0197, 0.1167, 0.0527]`, rotation (xyzw) `[0.4375, 0.5375, 0.4646, 0.5513]`
  - kille: translation `[-0.0230, 0.1407, 0.0550]`, rotation (xyzw) `[0.4330, 0.5427, 0.4687, 0.5461]`
- Greppet passas in i handen i Pistol_Aim_Neutral: greppets mitt i handflatans hålighet, pipan vågrät längs handens riktning. Pekfingret ligger längs ramen ovanför varbygeln, övriga fingrar runt greppet.
- `Muzzle`: barn till `Pistol`, lokalt `[0.167, 0.022, 0]` (pipans mynning). Nodens lokala **+Z pekar ut ur pipan**, så `muzzle.getWorldDirection()` ger skottriktningen. I Pistol_Aim_Neutral pekar den rakt fram längs hjältens framåt (uppmätt (0,04, 0, 1) i glTF-världen).

## Verifierat

- Den exporterade filen öppnad igen i en tom Blender-scen, med UAL1-klippen påsatta så som runtime spelar dem (Rigify-namn till UE-namn, konstanta translationsspår borttagna): skinningen följer i Pistol_Aim_Neutral, Pistol_Idle_Loop, Idle_Loop och Jog_Fwd_Loop.
- Benriktningarna i poserna stämmer med UAL:s egen rigg till 0,0° när klippen spelas med absoluta lokala rotationer.
- Förhandsbilder granskade: ingen kropp genom kläderna (krage, muddar, fåll, i aim och jog), greppet i handen utan att pistolen svävar eller går genom fingrarna, håret följer huvudet, inga svarta eller saknade material. Spelkameran (1920x1080, 50° vertikal fov, 7 m, 45°): hjältarna är cirka 250 px höga och skiljer sig direkt på färg och siluett.
- Förhandsbilderna använder Khronos PBR Neutral (som three.js `NeutralToneMapping`). Med ACES blir färgerna mörkare och mättade, med AgX blekare.

## Öppna problem

1. **Källfigurernas viloposition är inte UAL:s.** Base Characters skiljer sig från UAL1 i lokala vilorotationer: spine_03 12 till 14°, neck_01 17 till 23°, Head 6 till 15°, clavicle 10 till 12°, foot 6 till 10°, killens tumme 13°. Briefen förutsatte att de är lika. Jag har inte ändrat viloposen (enligt briefen). Följd om klippen spelas rakt av: fötterna sjunker **5,5 cm (tjej) och 5,7 cm (kille)** genom marken i stående poser, och hållningen blir något framåtlutad.
   - **Testad lösning för runtime eller klippbyggaren:** spela varje bens rotation relativt hjältens egen vila, `q = q_hjälte_vila · q_ual_vila⁻¹ · q_klipp`, och animerade translationer som förskjutning, `t = t_hjälte_vila + (t_klipp − t_ual_vila)`. Då hamnar sulorna på 1,8 cm (tjej) och 1,5 cm (kille) under noll i stående, av vilket cirka 1 cm är sulan som redan i vila ligger under den nakna foten. Siktet pekar fortfarande rakt fram och greppet sitter kvar. Jämförelse i `blender/cache/heroes_retarget_overview.png`. Förhandsskriptet kan visa det: `-- girl delta rotation=post`.
2. Kropparna är vuxna superhjältar. Större huvud och kläder som döljer musklerna gör dem yngre, men killen ser framifrån ut som en ung vuxen. Nästa steg om det ska bli tydligare barn: större huvudskala (`head_scale` i `HEROES`) eller en annan basfigur.
3. **Gamla stan:** tjejens korall ligger nära ockra och röda fasader. Bakifrån och ovanifrån syns hon mest mot gatsten, där hon står ut, men i trånga gränder mot röda väggar kan hon smälta in. Färgerna ligger i `HEROES` i `heroes.py` (`jacket_color` med flera), så en mer rosa korall eller mer teal är ett radbyte.
4. Exporten varnar att några hörn har fler än fyra benvikter; de fyra största behålls och normaliseras (källans egen skinning).
5. Ögonbrynen delar hårets material och får därmed hårets färg.

## Köra om

```
blender -b -P blender/heroes.py                       # båda hjältarna till web/public/assets/
blender -b -P blender/heroes_preview.py -- girl       # kontroller och bilder, aim och jog
blender -b -P blender/heroes_preview.py -- boy views=front,back,game,hand,face poses=aim,jog,idle
```
