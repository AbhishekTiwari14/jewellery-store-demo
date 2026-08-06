import type { AddressInfo } from "node:net";

import { describe, expect, it } from "vitest";

import { app } from "./app.js";

describe("GET /health", () => {
  it("reports that the API is healthy", async () => {
    const server = app.listen(0);

    try {
      const address = server.address();

      if (address === null || typeof address === "string") {
        throw new Error("Expected the test server to listen on a TCP port.");
      }

      const { port } = address as AddressInfo;
      const response = await fetch(`http://127.0.0.1:${port}/health`);

      expect(response.status).toBe(200);
      await expect(response.json()).resolves.toEqual({
        service: "api",
        status: "ok",
      });
    } finally {
      await new Promise<void>((resolve, reject) => {
        server.close((error) => {
          if (error !== undefined) {
            reject(error);
            return;
          }

          resolve();
        });
      });
    }
  });
});
