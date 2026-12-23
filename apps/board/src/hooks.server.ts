/**
 * Besöksstatistiken. Servern räknar varje HTML-sida den svarar med, utan att spara något om besökaren.
 *
 * Tavlan har bara en sida (`/`) och inga sidbyten i webbläsaren, så servern ser varje öppning av tavlan.
 * Service workern (`service-worker.ts`) hämtar alltid sidan från servern när det går, så även de öppningarna syns.
 * Öppningar utan nät räknas inte. Ingen signal från webbläsaren behövs. Sajtens namn i datasetet står i `BESOK_SAJT` i wrangler-filen,
 * så att varje skolvariant blir en egen sajt. Modulen `besok.ts` är en kopia från repot besok: ändra den där.
 */
import type { Handle } from "@sveltejs/kit";
import { raknaSida, type Dataset } from "$lib/server/besok";
import { besokSokvag } from "$lib/server/besokSokvag";

/** Det som statistiken använder av Workerns miljö. Båda saknas lokalt, och då räknas inget. */
interface BesokEnv {
  /** Datasetet `besok` i Analytics Engine. */
  BESOK?: Dataset;
  /** Sajtens namn i datasetet, ur `vars` i wrangler-filen. */
  BESOK_SAJT?: string;
}

export const handle: Handle = async ({ event, resolve }) => {
  const svar = await resolve(event);
  const env = (event.platform as { env?: BesokEnv } | undefined)?.env;
  if (env?.BESOK && env.BESOK_SAJT) {
    raknaSida(env.BESOK, besokSokvag(event.request), svar, env.BESOK_SAJT);
  }
  return svar;
};
