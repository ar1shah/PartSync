/**
 * Records the short product clips used on the landing page.
 *
 *   pnpm dev -p 3004                                   # in another terminal
 *   PARTSYNC_DEMO_EMAIL=... PARTSYNC_DEMO_PASSWORD=... pnpm record:clips
 *
 * Each slot is a scripted 6-10 s walkthrough at 1280×800, recorded with
 * Playwright and converted with ffmpeg into public/landing/<slot>.{mp4,webm,png}.
 * Without demo credentials only the public clips are recorded.
 *
 * Env:
 *   BASE_URL                 default http://localhost:3004
 *   PARTSYNC_DEMO_EMAIL      admin login for the authed clips
 *   PARTSYNC_DEMO_PASSWORD
 *   CLIPS                    comma-separated subset of slots to record
 *   FFMPEG                   default /opt/homebrew/bin/ffmpeg (falls back to "ffmpeg")
 *   CLIPS_TMP_DIR            raw recordings, default .tmp/landing-clips (gitignored)
 *
 * The forms clip needs NEXT_PUBLIC_GFORM_USED_URL / _REQUEST_URL set on the dev
 * server, or /forms shows "not configured" notices. The clip never clicks them.
 *
 * Privacy: every authed page gets a stylesheet that blurs [data-private]
 * (names, emails, avatars, actor and employee columns, notification bodies).
 */

import { chromium, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, rmSync, statSync } from "node:fs";
import path from "node:path";

const BASE_URL = (process.env.BASE_URL ?? "http://localhost:3004").replace(/\/$/, "");
const EMAIL = process.env.PARTSYNC_DEMO_EMAIL;
const PASSWORD = process.env.PARTSYNC_DEMO_PASSWORD;
const FFMPEG =
  process.env.FFMPEG ??
  (existsSync("/opt/homebrew/bin/ffmpeg") ? "/opt/homebrew/bin/ffmpeg" : "ffmpeg");
const ROOT = process.cwd();
const TMP_DIR = path.resolve(process.env.CLIPS_TMP_DIR ?? path.join(ROOT, ".tmp/landing-clips"));
const OUT_DIR = path.join(ROOT, "public/landing");
const SIZE = { width: 1280, height: 800 };
const MAX_BYTES = 1.5 * 1024 * 1024;
const MAX_SECONDS = 10;

/** A QR value that resolves to a real part (tracking_identifiers.identifier_value). */
const SCAN_VALUE = "BEARING_036";
const CATALOG_QUERY = "BEARING_036";

// ---------------------------------------------------------------------------
// Privacy + fake cursor (headless recordings don't draw the OS cursor)
// ---------------------------------------------------------------------------

const PRIVACY_CSS = `
  [data-private] { filter: blur(6px) !important; user-select: none !important; }
  img[data-private], span[data-private][aria-label] { filter: blur(4px) saturate(0.6) !important; }
`;

const CURSOR_CSS = `
  #__rec-cursor {
    position: fixed; left: 0; top: 0; width: 22px; height: 22px; z-index: 2147483647;
    pointer-events: none; transform: translate(-100px, -100px);
    background: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='22' height='22' viewBox='0 0 22 22'><path d='M3 2 L3 18 L7.5 13.8 L10.6 20.4 L13.4 19.1 L10.4 12.6 L16.5 12.6 Z' fill='black' stroke='white' stroke-width='1.4' stroke-linejoin='round'/></svg>") no-repeat;
    transition: scale 120ms ease;
  }
  #__rec-cursor.down { scale: 0.85; }
  /* Next.js dev-mode badge / overlay */
  nextjs-portal { display: none !important; }
`;

/**
 * Runs in every document before page scripts; re-applies after navigations.
 * Kept as a plain string: tsx's keepNames helpers (__name) would break a
 * serialized function inside the page.
 */
function initScript(css: string): string {
  return `(() => {
  const css = ${JSON.stringify(css)};
  let pos = null;
  // Hydration can drop nodes React didn't render, so each piece is re-added on its own.
  const install = () => {
    if (document.head && !document.getElementById("__rec-style")) {
      const style = document.createElement("style");
      style.id = "__rec-style";
      style.textContent = css;
      document.head.appendChild(style);
    }
    if (document.body && !document.getElementById("__rec-cursor")) {
      const cursor = document.createElement("div");
      cursor.id = "__rec-cursor";
      document.body.appendChild(cursor);
      if (pos) cursor.style.transform = "translate(" + pos.x + "px, " + pos.y + "px)";
    }
  };
  document.addEventListener("DOMContentLoaded", install);
  new MutationObserver(install).observe(document, { childList: true, subtree: true });
  window.addEventListener("mousemove", (e) => {
    pos = { x: e.clientX, y: e.clientY };
    const c = document.getElementById("__rec-cursor");
    if (c) c.style.transform = "translate(" + e.clientX + "px, " + e.clientY + "px)";
  }, true);
  window.addEventListener("mousedown", () => document.getElementById("__rec-cursor")?.classList.add("down"), true);
  window.addEventListener("mouseup", () => document.getElementById("__rec-cursor")?.classList.remove("down"), true);
})();`;
}

// ---------------------------------------------------------------------------
// Human-ish motion helpers
// ---------------------------------------------------------------------------

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

class Actor {
  private x = SIZE.width * 0.62;
  private y = SIZE.height * 0.55;
  constructor(private page: Page) {}

  async park() {
    await this.page.mouse.move(this.x, this.y);
  }

  /** Eased glide to (x, y) over ~ms, with a slight arc so it doesn't look robotic. */
  async moveTo(x: number, y: number, ms = 700) {
    const steps = Math.max(12, Math.round(ms / 16));
    const sx = this.x;
    const sy = this.y;
    const bend = (Math.random() - 0.5) * 0.12 * Math.hypot(x - sx, y - sy);
    for (let i = 1; i <= steps; i++) {
      const t = easeInOut(i / steps);
      const arc = Math.sin(Math.PI * t) * bend;
      const px = sx + (x - sx) * t + arc;
      const py = sy + (y - sy) * t - arc * 0.5;
      await this.page.mouse.move(px, py);
      await sleep(ms / steps);
    }
    this.x = x;
    this.y = y;
  }

  async moveToLocator(selector: string, ms = 700, offset = { x: 0.5, y: 0.5 }) {
    const box = await this.page.locator(selector).first().boundingBox();
    if (!box) throw new Error(`No box for ${selector}`);
    await this.moveTo(box.x + box.width * offset.x, box.y + box.height * offset.y, ms);
  }

  async click(selector: string, ms = 700) {
    await this.moveToLocator(selector, ms);
    await sleep(180);
    await this.page.mouse.down();
    await sleep(90);
    await this.page.mouse.up();
  }

  async type(text: string) {
    for (const ch of text) {
      await this.page.keyboard.type(ch);
      await sleep(70 + Math.random() * 80);
    }
  }

  /** Smooth wheel scroll by dy pixels over ~ms. */
  async scroll(dy: number, ms = 1200) {
    const steps = Math.max(10, Math.round(ms / 24));
    let done = 0;
    for (let i = 1; i <= steps; i++) {
      const target = dy * easeInOut(i / steps);
      await this.page.mouse.wheel(0, target - done);
      done = target;
      await sleep(ms / steps);
    }
  }
}

// ---------------------------------------------------------------------------
// Clip scripts
// ---------------------------------------------------------------------------

interface ClipDef {
  slot: string;
  authed: boolean;
  path: string;
  /** Selector that means "the page has finished loading". */
  ready: string;
  run: (a: Actor, page: Page) => Promise<void>;
}

const CLIPS: ClipDef[] = [
  {
    slot: "hero",
    authed: true,
    path: "/admin",
    ready: "text=Welcome back",
    async run(a) {
      await sleep(900);
      await a.moveTo(760, 330, 900);
      await sleep(500);
      await a.scroll(420, 1600);
      await sleep(700);
      await a.moveTo(520, 460, 800);
      await a.scroll(420, 1600);
      await sleep(900);
      await a.scroll(-300, 1200);
      await sleep(600);
    },
  },
  {
    slot: "scan",
    authed: true,
    path: "/admin/inventory/scan",
    ready: "#scanned_value",
    async run(a, page) {
      await sleep(700);
      await a.click("#scanned_value", 900);
      await sleep(300);
      await a.type(SCAN_VALUE);
      await sleep(500);
      await a.click('button[type="submit"]:has-text("Resolve part")', 700);
      await page.waitForLoadState("networkidle").catch(() => {});
      await sleep(2200);
      await a.moveTo(700, 420, 900);
      await sleep(900);
    },
  },
  {
    slot: "catalog",
    authed: true,
    path: "/admin/inventory",
    ready: 'input[placeholder^="Search by SKAPS"]',
    async run(a, page) {
      await sleep(600);
      await a.click('input[placeholder^="Search by SKAPS"]', 900);
      await sleep(250);
      await a.type(CATALOG_QUERY);
      await sleep(900);
      const tile = `main button:has-text("${CATALOG_QUERY}")`;
      await page.locator(tile).first().waitFor({ timeout: 10_000 });
      await a.click(tile, 800);
      await page.locator('[role="dialog"]').waitFor({ timeout: 10_000 });
      await sleep(900);
      await a.moveTo(820, 480, 900);
      await sleep(1600);
      await a.click('[role="dialog"] [aria-label="Close"]', 900);
      await sleep(900);
    },
  },
  {
    slot: "forms",
    authed: false,
    path: "/forms",
    ready: "text=Submit a parts form",
    async run(a) {
      await sleep(900);
      await a.moveTo(380, 300, 900);
      await sleep(400);
      await a.moveToLocator('text="Parts used"', 900);
      await sleep(700);
      await a.moveToLocator("text=Open the parts-used form", 800);
      await sleep(900);
      await a.moveToLocator('text="Parts request"', 1000);
      await sleep(600);
      await a.moveToLocator("text=Open the parts-request form", 800);
      await sleep(1100);
      await a.moveToLocator("text=Sign in to view inventory", 1000);
      await sleep(1200);
    },
  },
  {
    slot: "import",
    authed: true,
    path: "/admin/inventory/import",
    ready: "main",
    async run(a) {
      // Shows the empty dropzone only. Nothing is uploaded.
      await sleep(900);
      await a.moveTo(640, 330, 1000);
      await sleep(900);
      await a.moveTo(700, 400, 900);
      await sleep(1200);
      await a.scroll(200, 1000);
      await sleep(1200);
    },
  },
  {
    slot: "dashboard",
    authed: true,
    path: "/admin",
    ready: "text=Welcome back",
    async run(a) {
      await sleep(1000);
      await a.moveTo(700, 380, 900);
      await a.scroll(300, 1800);
      await sleep(1000);
      await a.moveTo(460, 500, 900);
      await a.scroll(300, 1800);
      await sleep(1200);
    },
  },
  {
    slot: "repair",
    authed: true,
    path: "/admin/repair",
    ready: "main",
    async run(a) {
      await sleep(1000);
      await a.moveTo(620, 360, 900);
      await sleep(600);
      await a.scroll(260, 1800);
      await sleep(1000);
      await a.moveTo(820, 460, 900);
      await a.scroll(200, 1400);
      await sleep(1200);
    },
  },
  {
    slot: "roles",
    authed: true,
    path: "/admin/audit",
    ready: "main table",
    async run(a) {
      await sleep(1000);
      await a.moveTo(640, 340, 900);
      await sleep(600);
      await a.scroll(280, 1800);
      await sleep(1000);
      await a.moveTo(860, 480, 900);
      await a.scroll(220, 1400);
      await sleep(1200);
    },
  },
];

// ---------------------------------------------------------------------------
// Recording
// ---------------------------------------------------------------------------

async function login(browser: Browser): Promise<string> {
  const statePath = path.join(TMP_DIR, "auth-state.json");
  const context = await browser.newContext({ viewport: SIZE });
  const page = await context.newPage();
  await page.goto(`${BASE_URL}/login?next=/admin`);
  await page.fill("#email", EMAIL!);
  await page.fill("#password", PASSWORD!);
  await Promise.all([
    page.waitForURL((u) => u.pathname.startsWith("/admin"), { timeout: 30_000 }),
    page.click('button[type="submit"]'),
  ]);
  await context.storageState({ path: statePath });
  await context.close();
  return statePath;
}

async function record(
  browser: Browser,
  clip: ClipDef,
  storageState?: string,
): Promise<{ raw: string; trim: number }> {
  const dir = path.join(TMP_DIR, clip.slot);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });

  const context: BrowserContext = await browser.newContext({
    viewport: SIZE,
    deviceScaleFactor: 1,
    storageState,
    recordVideo: { dir, size: SIZE },
  });
  const css = clip.authed ? PRIVACY_CSS + CURSOR_CSS : CURSOR_CSS;
  await context.addInitScript({ content: initScript(css) });

  const page = await context.newPage();
  const t0 = Date.now();
  const actor = new Actor(page);
  await page.goto(`${BASE_URL}${clip.path}`, { waitUntil: "load" });
  if (clip.authed && new URL(page.url()).pathname.startsWith("/login")) {
    throw new Error(`Redirected to login for ${clip.path}; check the demo credentials.`);
  }
  await page.locator(clip.ready).first().waitFor({ timeout: 30_000 });
  await page.waitForLoadState("networkidle").catch(() => {});
  // Belt and braces: make sure the privacy CSS is on before anything is shown.
  if (clip.authed) await page.addStyleTag({ content: PRIVACY_CSS });
  await actor.park();
  await sleep(250);
  const trim = Math.max(0.5, (Date.now() - t0) / 1000 - 0.2);

  await clip.run(actor, page);

  const video = page.video();
  await context.close();
  const raw = video ? await video.path() : readdirSync(dir).map((f) => path.join(dir, f))[0];
  return { raw, trim };
}

function ffmpeg(args: string[]) {
  execFileSync(FFMPEG, ["-y", "-hide_banner", "-loglevel", "error", ...args], { stdio: "inherit" });
}

function encode(slot: string, raw: string, trim: number) {
  mkdirSync(OUT_DIR, { recursive: true });
  const base = path.join(OUT_DIR, slot);
  const input = ["-ss", trim.toFixed(2), "-i", raw, "-t", String(MAX_SECONDS), "-r", "30", "-an"];

  for (let crf = 28; crf <= 40; crf += 3) {
    ffmpeg([
      ...input,
      "-c:v",
      "libx264",
      "-crf",
      String(crf),
      "-preset",
      "veryfast",
      "-pix_fmt",
      "yuv420p",
      "-movflags",
      "+faststart",
      `${base}.mp4`,
    ]);
    if (statSync(`${base}.mp4`).size <= MAX_BYTES) break;
  }
  for (let crf = 38; crf <= 50; crf += 4) {
    ffmpeg([
      ...input,
      "-c:v",
      "libvpx-vp9",
      "-crf",
      String(crf),
      "-b:v",
      "0",
      "-row-mt",
      "1",
      `${base}.webm`,
    ]);
    if (statSync(`${base}.webm`).size <= MAX_BYTES) break;
  }
  ffmpeg(["-ss", (trim + 1).toFixed(2), "-i", raw, "-frames:v", "1", `${base}.png`]);

  for (const ext of ["mp4", "webm", "png"]) {
    const kb = Math.round(statSync(`${base}.${ext}`).size / 1024);
    console.log(`  public/landing/${slot}.${ext}  ${kb} KB`);
  }
}

async function main() {
  const only = process.env.CLIPS?.split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const wanted = only ? CLIPS.filter((c) => only.includes(c.slot)) : CLIPS;
  const hasCreds = Boolean(EMAIL && PASSWORD);
  const skipped = hasCreds ? [] : wanted.filter((c) => c.authed).map((c) => c.slot);
  const todo = wanted.filter((c) => hasCreds || !c.authed);

  mkdirSync(TMP_DIR, { recursive: true });
  const res = await fetch(BASE_URL).catch(() => null);
  if (!res)
    throw new Error(`Dev server not reachable at ${BASE_URL}. Start it with: pnpm dev -p 3004`);

  const browser = await chromium.launch();
  const failed: string[] = [];
  try {
    const state = hasCreds && todo.some((c) => c.authed) ? await login(browser) : undefined;
    for (const clip of todo) {
      console.log(`● ${clip.slot} (${clip.path})`);
      try {
        const { raw, trim } = await record(browser, clip, clip.authed ? state : undefined);
        encode(clip.slot, raw, trim);
      } catch (err) {
        failed.push(clip.slot);
        console.error(`  ✗ ${clip.slot}: ${err instanceof Error ? err.message : err}`);
      }
    }
  } finally {
    await browser.close();
  }

  if (skipped.length) {
    console.log(
      `\nSkipped (needs PARTSYNC_DEMO_EMAIL / PARTSYNC_DEMO_PASSWORD): ${skipped.join(", ")}`,
    );
  }
  if (failed.length) {
    console.log(`Failed: ${failed.join(", ")}`);
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
