/**
 * Sökvägen som besöksstatistiken får se. Tavlan har bara sidan `/`.
 *
 * Alla andra sökvägar blir `/(annan)`, så att en framtida sökväg med en rums-, tavel- eller klasskod aldrig
 * hamnar i datasetet. En ny sida läggs i `SIDOR` när den ska synas för sig.
 */

/** Sidorna som räknas under sitt eget namn. */
export const SIDOR: readonly string[] = ["/"];

/** Sökvägen för allt annat. */
export const ANNAN = "/(annan)";

/** Sökvägen som räknas: en känd sida, annars `ANNAN`. Ett avslutande snedstreck räknas inte. */
export function grupperaSokvag(sokvag: string): string {
  const s = sokvag.length > 1 ? sokvag.replace(/\/+$/, "") : sokvag;
  return SIDOR.includes(s) ? s : ANNAN;
}

/**
 * Samma begäran, men med en sökväg som är säker att spara. Frågedelen tas bort. Huvudena och `cf` följer med,
 * eftersom modulen läser källa, enhet och land ur dem.
 */
export function besokSokvag(request: Request): Request {
  const url = new URL(request.url);
  const sokvag = grupperaSokvag(url.pathname);
  if (sokvag === url.pathname && !url.search && !url.hash) return request;
  const ny = new Request(`${url.origin}${sokvag}`, {
    method: request.method,
    headers: request.headers,
  });
  const cf = (request as Request & { cf?: unknown }).cf;
  if (cf !== undefined) Object.defineProperty(ny, "cf", { value: cf });
  return ny;
}
