import { describe, expect, it } from "vite-plus/test";
import { drawName, makeGroups, parseNames, shuffle } from "./names";

describe("parseNames", () => {
  it("reads one name per line and skips empty lines", () => {
    expect(parseNames(" Alva \r\n\n Bilal\n")).toEqual(["Alva", "Bilal"]);
  });

  it("splits on commas only when everything is on one line", () => {
    expect(parseNames("Alva, Bilal; Cecilia")).toEqual(["Alva", "Bilal", "Cecilia"]);
    expect(parseNames("Andersson, Alva\nBerg, Bilal")).toEqual(["Andersson, Alva", "Berg, Bilal"]);
  });

  it("is empty without a list", () => {
    expect(parseNames(undefined)).toEqual([]);
    expect(parseNames("  \n ")).toEqual([]);
  });
});

describe("drawName", () => {
  const names = ["Alva", "Bilal", "Cecilia", "Bilal"];

  it("draws everyone once before anyone comes back", () => {
    let remaining: string[] | undefined;
    let previous: string | undefined;
    const drawn: string[] = [];

    for (let i = 0; i < names.length; i += 1) {
      const result = drawName(names, remaining, previous)!;
      drawn.push(result.name);
      ({ remaining, name: previous } = result);
    }

    expect(drawn.sort()).toEqual([...names].sort());
    expect(remaining).toEqual([]);
  });

  it("does not start a new round with the name just drawn", () => {
    for (const random of [0, 0.5, 0.999]) {
      expect(drawName(["Alva", "Bilal"], [], "Alva", () => random)?.name).toBe("Bilal");
    }
  });

  it("copes with one name and with none", () => {
    expect(drawName(["Alva"], [], "Alva")?.name).toBe("Alva");
    expect(drawName([], undefined, undefined)).toBeNull();
  });
});

describe("makeGroups", () => {
  const names = Array.from({ length: 23 }, (_, i) => `Elev ${i + 1}`);
  const sizes = (groups: string[][]) => groups.map((group) => group.length);

  it("makes the wanted number of even groups with everyone in one", () => {
    const groups = makeGroups(names, "count", 5);
    expect(sizes(groups)).toEqual([5, 5, 5, 4, 4]);
    expect(groups.flat().sort()).toEqual([...names].sort());
  });

  it("never exceeds the wanted size", () => {
    expect(sizes(makeGroups(names, "size", 4))).toEqual([4, 4, 4, 4, 4, 3]);
  });

  it("makes no empty groups", () => {
    expect(sizes(makeGroups(["Alva", "Bilal"], "count", 5))).toEqual([1, 1]);
    expect(makeGroups([], "count", 5)).toEqual([]);
  });
});

it("shuffle leaves its input alone", () => {
  const items = [1, 2, 3];
  expect(shuffle(items, () => 0)).toEqual([2, 3, 1]);
  expect(items).toEqual([1, 2, 3]);
});
