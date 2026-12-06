// Headless Chromium over the DevTools protocol, with the WebSocket built into Node: for the scripts that look at the
// site in a browser (ux-walk.ts). Each run has its own debugging port and profile, so several agents can drive their
// own browsers on one machine; stop() ends only the browser this run started.

import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';

export interface CdpMessage {
  id?: number;
  method?: string;
  params?: Record<string, unknown>;
  result?: Record<string, unknown>;
  error?: { message: string };
  sessionId?: string;
}

export class Cdp {
  private readonly ws: WebSocket;
  private nextId = 1;
  private readonly pending = new Map<number, { resolve: (r: Record<string, unknown>) => void; reject: (e: Error) => void }>();
  private readonly listeners = new Set<(m: CdpMessage) => void>();

  private constructor(ws: WebSocket) {
    this.ws = ws;
    ws.addEventListener('message', (event) => {
      const message = JSON.parse(String(event.data)) as CdpMessage;
      if (message.id !== undefined) {
        const waiting = this.pending.get(message.id);
        this.pending.delete(message.id);
        if (message.error) waiting?.reject(new Error(message.error.message));
        else waiting?.resolve(message.result ?? {});
        return;
      }
      for (const listener of this.listeners) listener(message);
    });
  }

  static connect(url: string): Promise<Cdp> {
    return new Promise((done, fail) => {
      const ws = new WebSocket(url);
      ws.addEventListener('open', () => done(new Cdp(ws)));
      ws.addEventListener('error', () => fail(new Error(`Could not connect to ${url}`)));
    });
  }

  send<T = Record<string, unknown>>(method: string, params: Record<string, unknown> = {}, sessionId?: string, timeoutMs = 60_000): Promise<T> {
    const id = this.nextId++;
    this.ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
    return new Promise<T>((done, fail) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        fail(new Error(`${method} timed out`));
      }, timeoutMs);
      this.pending.set(id, {
        resolve: (r) => {
          clearTimeout(timer);
          done(r as T);
        },
        reject: (e) => {
          clearTimeout(timer);
          fail(e);
        },
      });
    });
  }

  on(listener: (m: CdpMessage) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  close(): void {
    this.ws.close();
  }
}

export const sleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

export interface Browser {
  cdp: Cdp;
  child: ChildProcess;
  /** Ends this browser, by its own process: never another one on the machine. */
  stop(): void;
}

/** The browser's DevTools address: from its own port when one was given, else from the file it writes in its profile. */
async function debuggerUrl(profile: string, port: number): Promise<string | null> {
  const portFile = join(profile, 'DevToolsActivePort');
  for (let i = 0; i < 300; i++) {
    if (port) {
      try {
        const version = (await (await fetch(`http://127.0.0.1:${port}/json/version`)).json()) as { webSocketDebuggerUrl?: string };
        if (version.webSocketDebuggerUrl) return version.webSocketDebuggerUrl;
      } catch {
        // Not listening yet.
      }
    } else if (existsSync(portFile)) {
      const [open, wsPath] = readFileSync(portFile, 'utf8').trim().split('\n');
      return `ws://127.0.0.1:${open}${wsPath}`;
    }
    await sleep(100);
  }
  return null;
}

/**
 * How headless Chrome renders WebGL. On the GPU by default (CLAUDE.md: SwiftShader takes several CPU cores per 3D page
 * on a shared machine); CHROME_GL=software falls back to SwiftShader on a machine without a GPU.
 */
export const rendererFlags = (): string[] =>
  process.env.CHROME_GL === 'software'
    ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
    : ['--use-angle=gl-egl', '--ignore-gpu-blocklist'];

/** Starts headless Chromium, its DevTools on `port` (0: any free one), with a fresh `profile`. */
export async function launchChrome(path: string, profile: string, port = 0): Promise<Browser> {
  rmSync(profile, { recursive: true, force: true });
  mkdirSync(profile, { recursive: true });
  const child = spawn(
    path,
    [
      '--headless=new',
      ...rendererFlags(),
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${profile}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--hide-scrollbars',
      '--mute-audio',
      '--force-device-scale-factor=1',
      '--window-size=1440,900',
      'about:blank',
    ],
    { stdio: 'ignore' },
  );
  const url = await debuggerUrl(profile, port);
  if (!url) {
    child.kill();
    throw new Error(`${path} did not start`);
  }
  const cdp = await Cdp.connect(url);
  return {
    cdp,
    child,
    stop: () => {
      cdp.close();
      child.kill();
    },
  };
}

/** A tab of its own, in a context of its own, with the page's errors gathered. */
export async function openTab(cdp: Cdp): Promise<{ send: <T = Record<string, unknown>>(method: string, params?: Record<string, unknown>, timeoutMs?: number) => Promise<T>; errors: string[]; close: () => Promise<void> }> {
  const { browserContextId } = await cdp.send<{ browserContextId: string }>('Target.createBrowserContext', { disposeOnDetach: true });
  const { targetId } = await cdp.send<{ targetId: string }>('Target.createTarget', { url: 'about:blank', browserContextId });
  const { sessionId } = await cdp.send<{ sessionId: string }>('Target.attachToTarget', { targetId, flatten: true });
  const errors: string[] = [];
  const off = cdp.on((m) => {
    if (m.sessionId !== sessionId) return;
    const p = m.params ?? {};
    if (m.method === 'Runtime.exceptionThrown') errors.push(`exception: ${JSON.stringify((p.exceptionDetails as { exception?: { description?: string } })?.exception?.description ?? p.exceptionDetails)}`);
    else if (m.method === 'Runtime.consoleAPICalled' && (p.type === 'error' || p.type === 'assert')) errors.push(`console.${p.type}: ${(p.args as Array<{ value?: unknown; description?: string }>).map((a) => a.value ?? a.description).join(' ')}`);
    else if (m.method === 'Log.entryAdded' && (p.entry as { level?: string }).level === 'error') errors.push(`log: ${(p.entry as { text?: string }).text} ${(p.entry as { url?: string }).url ?? ''}`);
  });
  const send = <T = Record<string, unknown>>(method: string, params: Record<string, unknown> = {}, timeoutMs?: number): Promise<T> => cdp.send<T>(method, params, sessionId, timeoutMs);
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Log.enable');
  return {
    send,
    errors,
    close: async () => {
      off();
      await cdp.send('Target.closeTarget', { targetId }).catch(() => undefined);
    },
  };
}
