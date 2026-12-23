/// <reference types="node" />
import { createServer, request as sendRequest, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import type { Page } from "@playwright/test";
import { sidrad } from "../src/lib/server/besok.ts";
import { addWidget, expect, test } from "./board";

/** Stands between the browser and the app, so the network can fail and visits be counted. */
class Network {
  /** Openings that the visitor statistics would count. */
  visits = 0;
  mode: "up" | "down" | "silent" | "broken" = "up";
  url = "";
  #server: Server;

  constructor(target: string) {
    this.#server = createServer((incoming, outgoing) => {
      if (this.mode === "down") return void incoming.socket.destroy();
      if (this.mode === "silent") return;
      if (this.mode === "broken") return void outgoing.writeHead(502).end("Bad gateway");

      const url = new URL(incoming.url ?? "/", target);
      const forwarded = sendRequest(url, { method: incoming.method }, (answer) => {
        const type = answer.headers["content-type"] ?? "";
        const seen = new Request(url, { headers: incoming.headers as Record<string, string> });
        const response = new Response(null, { headers: { "content-type": type } });
        if (sidrad(seen, response, "test")) this.visits += 1;

        outgoing.writeHead(answer.statusCode ?? 500, answer.headers);
        answer.pipe(outgoing);
      });
      forwarded.end();
    });
  }

  async start() {
    await new Promise<void>((resolve) => this.#server.listen(0, "127.0.0.1", resolve));
    this.url = `http://127.0.0.1:${(this.#server.address() as AddressInfo).port}/`;
  }

  stop() {
    this.#server.closeAllConnections();
    this.#server.close();
  }
}

const offlineTest = test.extend<{ network: Network }>({
  network: async ({ baseURL }, use) => {
    const network = new Network(baseURL!);
    await network.start();
    await use(network);
    network.stop();
  },
});

/** Waits until the copy is stored and the service worker answers for the page. */
async function openAndStore(page: Page, network: Network) {
  await page.goto(network.url);
  await page.waitForFunction(() => navigator.serviceWorker.controller?.state === "activated");
}

offlineTest("opens without a network, with everything on the board", async ({ page, network }) => {
  await openAndStore(page, network);
  network.mode = "down";
  await page.reload();
  await expect(page.locator(".widget")).toHaveCount(3);

  // Fetched only when added, so they show that the whole app is stored.
  await addWidget(page, "Brödtext");
  await expect(page.locator(".body-text-editor")).toBeVisible();
  await addWidget(page, "QR-kod");
  await expect(page.locator(".qr-display")).toBeVisible();
  await addWidget(page, "Digital timer");
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await expect(page.locator(".timer-readout-shell")).toHaveText(/:5\d\s*$/);

  expect(page.workers().length, "the worker that keeps the clocks going").toBeGreaterThan(0);

  await page.reload();
  await expect(page.locator(".widget")).toHaveCount(6);
});

offlineTest("shows the copy when the server fails or never answers", async ({ page, network }) => {
  await openAndStore(page, network);
  network.mode = "broken";
  await page.reload();
  await expect(page.locator(".widget")).toHaveCount(3);

  network.mode = "silent";
  await page.reload();
  await expect(page.locator(".widget")).toHaveCount(3);
});

offlineTest("every opening online is counted once", async ({ page, network }) => {
  await openAndStore(page, network);
  expect(network.visits).toBe(1);

  await page.reload();
  await expect(page.locator(".widget")).toHaveCount(3);
  expect(network.visits).toBe(2);

  await page.goto(network.url);
  await expect(page.locator(".widget")).toHaveCount(3);
  expect(network.visits).toBe(3);
});
