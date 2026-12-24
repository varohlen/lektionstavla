# AGENTS.md: Projektinstruktioner för lektionstavla

Lektionstavla är en widgetbaserad klassrumsskärm med klockor, timers och text.
Repot innehåller tavlan och en separat landningssida för lektionstavla.se.
Landningssidan länkar till app.lektionstavla.se och partille.lektionstavla.se.
Tavlan driftsätts på Cloudflare Workers med namnen `lektionstavla` respektive
`lektionstavla-partille`. Landningssidans deploy-konfiguration finns inte i repot.

## Arbetsplats

Den aktiva arbetskopian finns på **server1** i
`/home/varohlen/utveckling/lektionstavla`. Gör allt nytt arbete där via T3 Connect
eller, från laptopen, `ssh server1-ts`. Laptopens klon är avvecklad.

## Verktyg

Monorepot använder `pnpm@10.32.1` och `pnpm-workspace.yaml`. Landing kräver Node.js `>=22.12.0`.
Från repots rot finns följande kommandon:

```sh
pnpm install
pnpm dev:board
pnpm dev:landing
pnpm build:board
pnpm build:landing
```

För arbete i `apps/board` gäller även dess befintliga `AGENTS.md`, som föreskriver
Vite+-verktyget `vp`, inklusive `vp install` för installation. Kör där:

```sh
vp dev
vp build
vp run check        # package.json: svelte-kit sync och svelte-check
vp check            # Vite+: format, lint och typkontroll
vp test run         # tester utan bevakningsläge
vp build && vp run test:e2e   # webbläsartester mot bygget (Chromium: `playwright install chromium`)
```

GitHub kör samma kontroller på varje PR och på `main` (`.github/workflows/kontroller.yml`), webbläsartesterna i båda temana.
Webbläsartesterna heter `*.e2e.ts` och ligger i `apps/board/e2e`, så att `vp test` inte tar med dem.
Före varje commit kör `apps/board/.vite-hooks/pre-commit` `vp staged`, som formaterar och kontrollerar ändrade filer i `apps/board`.

## Stack

- Board: Svelte 5 med runes, SvelteKit 2, TypeScript och Cloudflare-adapter.
- Board använder Vite+; workspace-katalogen ersätter `vite` och `vitest` med Vite+-paket. Testerna importerar från `vite-plus/test`.
- Landing: Astro 6 och Tailwind CSS 4 via Vite-plugin.
- Brödtextwidgeten använder Tiptap; QR-koder skapas med `qrcode`.

## Struktur

```text
apps/
  board/
    AGENTS.md                 # lokala Vite+-instruktioner
    src/routes/+page.svelte    # kopplar ihop tavlan med webbläsaren: lagring, ljud, tangenter, menyer
    src/routes/matte/          # omdirigeringar till matematik.nu
    src/lib/board/             # tavlans tillstånd (board.svelte.ts), widgettyper (definitions.ts), lagring, tid, mått
    src/lib/components/BoardWidget.svelte  # väljer komponent för varje widgettyp
    src/lib/components/widgets/
    src/lib/device/            # ljud, skärmlås, helskärm, klocktakt, bildinläsning
    src/lib/variant/           # widgetutbud och startlayout
    src/themes/               # default och partille-gymnasium
    wrangler*.jsonc            # en Worker-konfiguration per skolvariant
  landing/
    src/pages/                # startsida och /updates
    src/components/           # sidhuvudet som sidorna delar
    src/content/uppdateringar/ # Markdown med title och date i frontmatter
    src/content.config.ts     # schema för uppdateringarna
```

## Arbetsflöde och gotchas

- `THEME` väljs vid bygge, inte i webbläsaren. `svelte.config.js` kopplar `$theme` till temamappen; utan miljövariabel används `default`.
- Teman styr profil och utseende. Widgetutbud och startlayout kommer från `src/lib/board/definitions.ts` via `src/lib/variant/core.ts`. Ändringar i `default.ts` gäller alla byggen, eftersom bara temat byts med `THEME`.
- Ny widgettyp: lägg till den i `WidgetType` (`src/lib/variant/types.ts`), dess fält i `WidgetInstance` (`src/lib/board/types.ts`), en post i `definitions.ts` och en gren i `BoardWidget.svelte`. `restore` i posten måste tåla vad som helst, eftersom tavlor kan komma från en fil. Testerna i `restore.test.ts` prövar varje typ automatiskt. Lägg också till den i `widgetGroups` på landningssidan (`apps/landing/src/pages/index.astro`).
- Tavlan ändras bara genom metoderna i `Board` (`src/lib/board/board.svelte.ts`). Det som går att ångra anropar `#record` före ändringen. Det som lektionen gör med en widget (startade klockor, dragna namn, trafikljusets färg) ångras inte: nya sådana fält ska in i `LIVE_FIELDS` i `history.ts`, eller i `LIVE_NAME_FIELDS` om de bygger på namnlistan.
- En sparad tavla förblir kopplad via `libraryId`, så att den går att spara igen. En mall öppnas som en okopplad kopia.
- Bilder krymps och sparas som data-URL:er i tavlan. localStorage rymmer runt fem miljoner tecken; när det tar slut visas en varning. Bilder från andra adresser tillåts inte.
- Elevnamn finns bara i tavlan i webbläsaren. Skicka eller logga dem aldrig.
- Ljudmätaren (`src/lib/device/microphone.ts`) mäter bara styrkan. Spela inte in, spara eller skicka ljud. Mikrofonen är alltid av efter omladdning.
- En delad tavla ligger packad i länken efter `#` (`src/lib/board/share.ts`). Den delen skickar webbläsaren aldrig till servern. Namnlistor, bilder och Trelson-koder tas bort i `removeSensitive`: ett nytt fält som kan vara känsligt ska dit.
- Låt inte mallen skriva ut `value` i ett `contenteditable`-element: Svelte skriver då om texten vid varje tangent och markören hoppar till början.
- Aktiv tavla lagras i localStorage under `lektionstavla.board.v1`. Bibliotekets tavlor och mallar ligger i IndexedDB `lektionstavla-library`. Bevara kompatibiliteten med dokumentformatet `version: 1` och äldre lagrade tavelflaggor på toppnivå.
- Widgetarnas mått gäller den tavelstorlek som står i widgetens `boardSize`. Det som visas räknas om till aktuell skärm i `src/lib/board/geometry.ts`. Skriv bara nya mått via `rebaseWidget`, så att ett litet fönster inte förstör layouten. Äldre widgetar utan `boardSize` tolkas som aktuell skärms pixlar.
- Igångsatta timers sparas som sluttid och räknas fram vid visning. Skriv inte tillbaka återstående tid varje sekund: då sparas tavlan varje sekund. Omladdning fortsätter klockorna, medan bibliotek och export sparar dem pausade.
- Takten för klockorna kommer från en worker, eftersom webbläsaren bromsar timers i dolda flikar. Ljudet måste låsas upp i ett klick (`prepareSound`).
- Ljudval ligger i localStorage `lektionstavla.settings.v1`, inte i tavlan, så att de inte följer med vid export.
- Brödtext- och QR-widgetarna laddas först när de behövs, eftersom Tiptap och QR-kodaren är störst i bygget. Importera dem inte statiskt.
- Typsnitten kommer från `@fontsource`-paket och serveras av tavlan och landningssidan själva. Hämta inte typsnitt från Google.
- `src/service-worker.ts` sparar en kopia av appen, så att tavlan öppnas utan nät. Kopian används bara när servern inte svarar inom fem sekunder eller svarar med fel. Kopian innehåller filerna i SvelteKits `build` och `static`; en worker i en egen fil hamnar inte där och måste vara `?worker&inline`.
- `/matte` och `/matte/[...rest]` gör permanenta omdirigeringar till matematik.nu och behåller query-parametrar. Matematikmaterialet ligger i ett annat projekt.
- Deploy-kommandon körs från `apps/board`. `vp run deploy` kör bara Wrangler och kräver ett föregående `vp build`.
- En sammanslagning till `main` driftsätter båda tavlorna och landningssidan automatiskt via Cloudflare. Cloudflares byggen för tavlan (Workers Builds) har hittills blivit röda på andra grenar än `main`; det säger inget om koden.
- `vp run deploy:partille` bygger med `THEME=partille-gymnasium` och deployar med `wrangler.partille.jsonc`. Båda varianterna använder samma byggkatalog `.svelte-kit/cloudflare`; bygg rätt tema inför varje deploy.
- Landing saknar deploy-, check- och testskript i `package.json`.

## Besöksstatistik

Tavlan räknas i Viktors besöksstatistik. Designen står i repot `besok` (`DESIGN.md`).

- **Inget om besökaren.** Ingen IP-adress, hel user agent, hash, id eller kaka, och inget i localStorage för statistikens skull.
  Inställningspanelen säger vad som räknas.
- `apps/board/src/hooks.server.ts` räknar varje HTML-sida som servern svarar med, och skriver en rad till Analytics Engine
  (bindningen `BESOK`, datasetet `besok`). Tavlan har inga sidbyten i webbläsaren, så ingen signal behövs.
  Service workern hämtar sidan från servern när det går, via `navigationPreload`: sidor som den hämtar själv räknas inte som besök.
  `e2e/offline.e2e.ts` prövar att varje öppning räknas en gång.
- Sajtens namn står i `vars.BESOK_SAJT` i varje wrangler-fil: `lektionstavla-app` och `lektionstavla-partille`.
  En ny skolvariant får en egen wrangler-fil med eget namn.
- Bara sökvägarna i `SIDOR` (`src/lib/server/besokSokvag.ts`) sparas under sitt namn. Allt annat blir `/(annan)`, och frågedelen
  sparas aldrig, så att inga rums-, tavel- eller klasskoder hamnar i datasetet. Lägg en ny sida i `SIDOR` bara om sökvägen inte kan
  innehålla en kod.
- `src/lib/server/besok.ts` är en kopia från repot besok. Ändra den där och kopiera med `pnpm kopiera`. Den formateras och lintas inte här.
- Landningssidan räknas inte än: dess driftsättning finns inte i repot.

## Linear

Ärenden för detta repo ligger i Linear-teamet VIK, projektet "lektionstavla.se". Använd befintliga etiketter (t.ex. Innehåll, Bug, Feature, Improvement, Interaktivitet, Bedömning, Bilder/R2, Källor, Beslut, Plattform). Skapa inte nya projekt eller etiketter utan att fråga.
