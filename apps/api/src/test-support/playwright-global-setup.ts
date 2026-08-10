import { spawn, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { startE2eApi } from "./e2e-api.js";

const storefrontUrl = "http://127.0.0.1:3010";

function startStorefront(): ChildProcess {
  const workspaceDirectory = fileURLToPath(
    new URL("../../../../", import.meta.url),
  );
  const storefrontDirectory = path.join(
    workspaceDirectory,
    "apps",
    "storefront",
  );
  const nextCli = path.join(
    storefrontDirectory,
    "node_modules",
    "next",
    "dist",
    "bin",
    "next",
  );

  return spawn(
    process.execPath,
    [nextCli, "dev", "--port", "3010", "--hostname", "127.0.0.1"],
    {
      cwd: storefrontDirectory,
      env: {
        ...process.env,
        NEXT_DIST_DIR: ".next-e2e",
        NEXT_PUBLIC_MIXPANEL_TOKEN: "",
        NEXT_PUBLIC_API_URL: "http://127.0.0.1:4010",
      },
      stdio: "inherit",
    },
  );
}

async function waitForStorefront(child: ChildProcess): Promise<void> {
  const deadline = Date.now() + 120_000;
  let lastError: unknown;

  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`The E2E storefront exited with code ${child.exitCode}.`);
    }

    try {
      const response = await fetch(storefrontUrl, {
        signal: AbortSignal.timeout(10_000),
      });

      if (response.ok) return;

      lastError = new Error(
        `The E2E storefront returned HTTP ${response.status}.`,
      );
    } catch (error: unknown) {
      lastError = error;
    }

    await new Promise((resolve) => setTimeout(resolve, 250));
  }

  throw new Error("The E2E storefront did not become ready in time.", {
    cause: lastError,
  });
}

async function stopStorefront(child: ChildProcess): Promise<void> {
  if (child.exitCode !== null) return;

  child.kill();
  const forceTimer = setTimeout(() => child.kill("SIGKILL"), 10_000);
  forceTimer.unref();
  await once(child, "exit");
  clearTimeout(forceTimer);
}

export default async function globalSetup() {
  const api = await startE2eApi();
  const storefront = startStorefront();

  try {
    await waitForStorefront(storefront);
  } catch (error: unknown) {
    await stopStorefront(storefront);
    await api.stop();
    throw error;
  }

  return async () => {
    await stopStorefront(storefront);
    await api.stop();
  };
}
