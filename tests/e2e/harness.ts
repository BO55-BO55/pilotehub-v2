/**
 * A tiny real-browser harness for the navigation regression tests: it starts the production server
 * (`next start`) and drives Chrome, Edge or Brave headlessly over the DevTools protocol.
 *
 * No dependency is added: Node ships `fetch` and `WebSocket`, and any Chromium-based browser on the
 * machine will do. Point `E2E_BROWSER` (or `CHROME_PATH`) at a browser to override the search.
 *
 * Why a real browser: the bug these tests guard against lives in the client router's cache, which
 * unit tests and plain HTTP requests cannot reach (see course-navigation.e2e.test.ts).
 */
import { type ChildProcess, spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const ROOT = resolve(__dirname, "../..");

export function findBrowser(): string | null {
  const candidates = [
    process.env.E2E_BROWSER,
    process.env.CHROME_PATH,
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe",
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  ];
  return candidates.find((path): path is string => Boolean(path) && existsSync(path as string)) ?? null;
}

export const sleep = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

async function freePort(): Promise<number> {
  return new Promise((done, fail) => {
    const probe = createServer();
    probe.once("error", fail);
    probe.listen(0, "127.0.0.1", () => {
      const { port } = probe.address() as { port: number };
      probe.close(() => done(port));
    });
  });
}

export interface Server {
  baseUrl: string;
  /** What `next start` has written to stderr so far (errors, slow-fetch warnings). */
  log(): string;
  stop(): Promise<void>;
}

/**
 * Starts `next start` for an existing production build and waits until it answers (`env` is added to
 * its environment). `distDir` is the build folder (default `.next`); a build elsewhere also needs the
 * environment that selects it in next.config.ts.
 */
export async function startServer(options: { env?: Record<string, string>; distDir?: string } = {}): Promise<Server> {
  if (!existsSync(join(ROOT, options.distDir ?? ".next", "BUILD_ID"))) {
    throw new Error("No production build found. Run `npm run build` first (or use `npm run test:e2e`, which builds).");
  }
  const port = await freePort();
  const child = spawn(process.execPath, [join(ROOT, "node_modules/next/dist/bin/next"), "start", "-H", "127.0.0.1", "-p", String(port)], {
    cwd: ROOT,
    env: { ...process.env, NODE_ENV: "production", ...options.env },
    stdio: ["ignore", "ignore", "pipe"],
  });
  let stderr = "";
  child.stderr?.on("data", (chunk: Buffer) => (stderr += chunk.toString()));
  const baseUrl = `http://127.0.0.1:${port}`;
  for (let attempt = 0; attempt < 120; attempt++) {
    if (child.exitCode !== null) throw new Error(`next start exited early:\n${stderr}`);
    try {
      const response = await fetch(`${baseUrl}/fr`);
      if (response.ok) return { baseUrl, log: () => stderr, stop: () => stopProcess(child) };
    } catch {
      /* not listening yet */
    }
    await sleep(500);
  }
  await stopProcess(child);
  throw new Error(`next start did not answer in time:\n${stderr}`);
}

async function stopProcess(child: ChildProcess): Promise<void> {
  if (child.exitCode !== null) return;
  const exited = new Promise<void>((done) => child.once("exit", () => done()));
  child.kill();
  await Promise.race([exited, sleep(5000)]);
}

export interface Browser {
  newPage(viewport?: Viewport): Promise<Page>;
  close(): Promise<void>;
}

export interface Viewport {
  width: number;
  height: number;
  mobile?: boolean;
}

export async function launchBrowser(executable: string): Promise<Browser> {
  const profile = mkdtempSync(join(tmpdir(), "pilotehub-e2e-"));
  const child = spawn(
    executable,
    [
      "--headless=new",
      "--remote-debugging-port=0",
      `--user-data-dir=${profile}`,
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-extensions",
      "--disable-background-networking",
      "--disable-gpu",
      "about:blank",
    ],
    { stdio: ["ignore", "ignore", "pipe"] },
  );
  const port = await new Promise<number>((done, fail) => {
    let output = "";
    const timer = setTimeout(() => fail(new Error(`The browser did not report a DevTools port:\n${output}`)), 30_000);
    child.stderr?.on("data", (chunk: Buffer) => {
      output += chunk.toString();
      const match = output.match(/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)\//);
      if (match) {
        clearTimeout(timer);
        done(Number(match[1]));
      }
    });
    child.once("exit", () => fail(new Error(`The browser exited early:\n${output}`)));
  });

  const pages: Page[] = [];
  return {
    async newPage(viewport) {
      const page = await Page.open(port);
      pages.push(page);
      if (viewport) await page.setViewport(viewport);
      page.viewport = viewport;
      return page;
    },
    async close() {
      await Promise.all(pages.map((page) => page.close().catch(() => undefined)));
      await stopProcess(child);
      try {
        rmSync(profile, { recursive: true, force: true });
      } catch {
        /* a locked profile folder in the temp directory is harmless */
      }
    },
  };
}

type Pending = { resolve: (value: Record<string, unknown>) => void; reject: (error: Error) => void };

export class Page {
  /** The viewport this page was opened with (visible text differs between phone and desktop layouts). */
  viewport: Viewport | undefined;
  private sequence = 0;
  private readonly pending = new Map<number, Pending>();
  private readonly listeners = new Map<string, Array<(params: Record<string, unknown>) => void>>();
  /** Uncaught exceptions and console errors the page reported (for failure diagnostics). */
  readonly errors: string[] = [];

  private constructor(
    private readonly socket: WebSocket,
    private readonly id: string,
    private readonly port: number,
  ) {
    socket.addEventListener("message", (event) => {
      const message = JSON.parse(String(event.data)) as { id?: number; method?: string; params?: Record<string, unknown>; result?: Record<string, unknown>; error?: { message: string } };
      if (message.id !== undefined) {
        const entry = this.pending.get(message.id);
        this.pending.delete(message.id);
        if (message.error) entry?.reject(new Error(message.error.message));
        else entry?.resolve(message.result ?? {});
      } else if (message.method) {
        for (const listener of this.listeners.get(message.method) ?? []) listener(message.params ?? {});
      }
    });
  }

  static async open(port: number): Promise<Page> {
    const response = await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: "PUT" });
    const target = (await response.json()) as { id: string; webSocketDebuggerUrl: string };
    const socket = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise<void>((done, fail) => {
      socket.addEventListener("open", () => done());
      socket.addEventListener("error", () => fail(new Error("Could not connect to the browser page.")));
    });
    const page = new Page(socket, target.id, port);
    await page.send("Page.enable");
    await page.send("Runtime.enable");
    page.on("Runtime.exceptionThrown", (params) => {
      const details = params.exceptionDetails as { text?: string; exception?: { description?: string } } | undefined;
      page.errors.push(`exception: ${(details?.exception?.description ?? details?.text ?? "").slice(0, 300)}`);
    });
    page.on("Runtime.consoleAPICalled", (params) => {
      if (params.type !== "error") return;
      const args = (params.args as Array<{ value?: unknown; description?: string }>) ?? [];
      page.errors.push(`console.error: ${args.map((arg) => String(arg.value ?? arg.description ?? "")).join(" ").slice(0, 300)}`);
    });
    return page;
  }

  /** Subscribes to a DevTools event; returns a function that unsubscribes. */
  on(method: string, listener: (params: Record<string, unknown>) => void): () => void {
    const list = this.listeners.get(method) ?? [];
    list.push(listener);
    this.listeners.set(method, list);
    return () => {
      this.listeners.set(
        method,
        (this.listeners.get(method) ?? []).filter((entry) => entry !== listener),
      );
    };
  }

  send(method: string, params: Record<string, unknown> = {}): Promise<Record<string, unknown>> {
    const id = ++this.sequence;
    return new Promise((resolvePromise, rejectPromise) => {
      this.pending.set(id, { resolve: resolvePromise, reject: rejectPromise });
      this.socket.send(JSON.stringify({ id, method, params }));
    });
  }

  async setViewport({ width, height, mobile = false }: Viewport): Promise<void> {
    await this.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile });
    await this.send("Emulation.setTouchEmulationEnabled", { enabled: mobile });
  }

  /** Navigates (a full page load, like typing the address) and waits for the load event. */
  async goto(url: string): Promise<void> {
    let stop = () => {};
    const loaded = new Promise<void>((done) => {
      stop = this.on("Page.loadEventFired", () => done());
    });
    try {
      // Several tabs share one browser: only the front one gets animation frames, and React needs
      // them to reveal streamed content after a full page load.
      await this.send("Page.bringToFront");
      await this.send("Page.navigate", { url });
      await Promise.race([loaded, sleep(30_000)]);
    } finally {
      stop();
    }
  }

  /** Evaluates an expression in the page (promises are awaited) and returns its JSON value. */
  async evaluate<T>(expression: string): Promise<T> {
    const result = (await this.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true })) as {
      result?: { value?: T };
      exceptionDetails?: { text?: string; exception?: { description?: string } };
    };
    if (result.exceptionDetails) {
      throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text ?? "evaluate failed");
    }
    return result.result?.value as T;
  }

  /** Polls `expression` until it is truthy; returns its value or throws after `timeout` ms. */
  async waitFor<T>(expression: string, timeout = 10_000): Promise<T> {
    const deadline = Date.now() + timeout;
    let last: unknown;
    let lastError = "";
    while (Date.now() < deadline) {
      try {
        last = await this.evaluate<T>(expression);
        if (last) return last as T;
      } catch (error) {
        // The page may be between documents; keep the message in case it never recovers.
        lastError = error instanceof Error ? error.message : String(error);
      }
      await sleep(100);
    }
    throw new Error(`Timed out waiting for: ${expression.slice(0, 400)}\nlast value: ${JSON.stringify(last)}${lastError ? `\nlast error: ${lastError}` : ""}`);
  }

  async close(): Promise<void> {
    try {
      await fetch(`http://127.0.0.1:${this.port}/json/close/${this.id}`);
    } finally {
      this.socket.close();
    }
  }
}
