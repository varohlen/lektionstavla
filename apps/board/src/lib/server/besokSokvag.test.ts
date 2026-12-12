import { describe, expect, it } from "vite-plus/test";
import { sidrad, type Dataset } from "./besok";
import { ANNAN, besokSokvag, grupperaSokvag } from "./besokSokvag";
import { handle } from "../../hooks.server";

const WEBBLASARE = {
  "user-agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36",
  "sec-fetch-dest": "document",
  "sec-fetch-site": "none",
};

function html(status = 200) {
  return new Response("<!doctype html>", { status, headers: { "content-type": "text/html" } });
}

describe("grupperaSokvag", () => {
  it("behåller startsidan", () => {
    expect(grupperaSokvag("/")).toBe("/");
  });

  it("grupperar allt annat, så att inga koder sparas", () => {
    expect(grupperaSokvag("/rum/ABC123")).toBe(ANNAN);
    expect(grupperaSokvag("/klass-7b")).toBe(ANNAN);
    expect(grupperaSokvag("//")).toBe(ANNAN);
  });
});

describe("besokSokvag", () => {
  it("tar bort frågedelen och behåller huvuden och land", () => {
    const req = new Request("https://app.lektionstavla.se/hemlig-kod?tavla=XYZ", {
      headers: WEBBLASARE,
    });
    Object.defineProperty(req, "cf", { value: { country: "SE" } });
    const rad = sidrad(besokSokvag(req), html(), "lektionstavla-app");
    expect(rad).toMatchObject({
      sokvag: ANNAN,
      land: "SE",
      ingang: 1,
      kalla: "direkt",
      enhet: "dator",
      bot: 0,
    });
  });

  it("lämnar startsidan orörd", () => {
    const req = new Request("https://app.lektionstavla.se/", { headers: WEBBLASARE });
    expect(besokSokvag(req)).toBe(req);
  });
});

describe("handle", () => {
  function kor(env: Record<string, unknown> | undefined, url = "https://app.lektionstavla.se/") {
    const request = new Request(url, { headers: WEBBLASARE });
    const event = { request, platform: env ? { env } : undefined } as unknown as Parameters<
      typeof handle
    >[0]["event"];
    return handle({ event, resolve: async () => html() });
  }

  it("räknar en sida med sajtens namn ur miljön", async () => {
    const rader: Parameters<Dataset["writeDataPoint"]>[0][] = [];
    const BESOK: Dataset = { writeDataPoint: (p) => void rader.push(p) };
    const svar = await kor(
      { BESOK, BESOK_SAJT: "lektionstavla-partille" },
      "https://partille.lektionstavla.se/?rum=A12",
    );
    expect(svar.status).toBe(200);
    expect(rader).toHaveLength(1);
    expect(rader[0].indexes).toEqual(["lektionstavla-partille"]);
    expect(rader[0].blobs?.slice(0, 3)).toEqual(["lektionstavla-partille", "sida", "/"]);
  });

  it("räknar inget utan dataset eller sajt, och svarar ändå", async () => {
    const rader: unknown[] = [];
    const BESOK: Dataset = { writeDataPoint: (p) => void rader.push(p) };
    expect((await kor(undefined)).status).toBe(200);
    expect((await kor({ BESOK })).status).toBe(200);
    expect(rader).toHaveLength(0);
  });

  it("svarar även när datasetet kastar", async () => {
    const BESOK: Dataset = {
      writeDataPoint: () => {
        throw new Error("nere");
      },
    };
    expect((await kor({ BESOK, BESOK_SAJT: "lektionstavla-app" })).status).toBe(200);
  });
});
