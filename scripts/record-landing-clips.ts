/**
 * Records the short product clips used on the landing page.
 *
 *   NEXT_PUBLIC_GFORM_USED_URL=https://example.com/used \
 *   NEXT_PUBLIC_GFORM_REQUEST_URL=https://example.com/request pnpm dev -p 3004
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
 * Read-only: the clips only navigate, hover, scroll, type into lookup fields and
 * open/close popups. As a guard, every form submit is cancelled in the page and
 * every write-looking request (server actions other than the two part-detail
 * reads, non-GET Supabase calls) is aborted at the network layer. The scan
 * lookup logs a scan event, so the scan clips type a value but never resolve it.
 *
 * Privacy + branding, applied in every document by an init script with a
 * MutationObserver (survives client navigation and re-renders):
 *   - the signed-in user's name -> "Alex" (avatar initial "A"), emails -> alex@example.com
 *   - other people's names -> "Tech A", "Tech B", ... in order of appearance
 *     (kept per tab in sessionStorage, so the same name keeps its letter in a clip)
 *   - "SKAPS" in UI chrome -> "PartSync" / "Part #"
 *   - the Next.js dev overlay is hidden
 * Anything still marked [data-private] that was not rewritten stays blurred.
 */

import {
  chromium,
  type Browser,
  type BrowserContext,
  type Page,
  type Route,
} from "@playwright/test";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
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
/** Parts whose stored photo is not a part photo; their images are hidden in the clips. */
const HIDE_IMAGES_FOR = ["90_FLEX_01"];
const MAX_BYTES = 1.5 * 1024 * 1024;
const MAX_SECONDS = 10;

// ---------------------------------------------------------------------------
// In-page helpers: privacy rewrite, branding, fake cursor, submit guard
// ---------------------------------------------------------------------------

const BASE_CSS = `
  /* Fallback: anything private that the rewrite did not handle stays blurred. */
  [data-private]:not([data-rec-clean]) { filter: blur(6px) !important; user-select: none !important; }
  [data-rec-name] { white-space: nowrap !important; }
  img[data-rec-hide] { visibility: hidden !important; }
  /* Next.js dev-mode badge / overlay */
  nextjs-portal, [data-nextjs-toast], [data-nextjs-dev-tools-button] { display: none !important; }
  #__rec-cursor {
    position: fixed; left: 0; top: 0; width: 22px; height: 22px; z-index: 2147483647;
    pointer-events: none; transform: translate(-100px, -100px);
    background: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='22' height='22' viewBox='0 0 22 22'><path d='M3 2 L3 18 L7.5 13.8 L10.6 20.4 L13.4 19.1 L10.4 12.6 L16.5 12.6 Z' fill='black' stroke='white' stroke-width='1.4' stroke-linejoin='round'/></svg>") no-repeat;
    transition: scale 120ms ease;
  }
  #__rec-cursor.down { scale: 0.85; }
`;

interface NameSeed {
  /** Names of the signed-in user (full name, display name). */
  self: string[];
  /** Other people's names seen across the admin pages. */
  others: string[];
}

/**
 * Runs in every document before page scripts. Kept as a plain string: tsx's
 * keepNames helpers (__name) would break a serialized function inside the page.
 */
/** Alias table carried from one segment of a clip to the next. */
interface AliasState {
  map: Record<string, string>;
  next: number;
}

function initScript(seed: NameSeed, carry?: AliasState): string {
  return `(() => {
  const CSS = ${JSON.stringify(BASE_CSS)};
  const SEED = ${JSON.stringify(seed)};
  const SELF_ALIAS = "Alex";
  const EMAIL_ALIAS = "alex@example.com";
  const STORE = "__rec_alias";

  // ---- submit guard: nothing in a recording may submit a form ----
  window.addEventListener("submit", (e) => {
    e.preventDefault();
    e.stopImmediatePropagation();
    console.warn("[rec] blocked form submit");
  }, true);

  // ---- name aliases ----
  const norm = (s) => String(s).trim().replace(/\\s+/g, " ").toLowerCase();
  const esc = (s) => s.replace(/[.*+?^\${}()|[\\]\\\\]/g, "\\\\$&");
  const CARRY = ${JSON.stringify(carry ?? null)};
  try { if (CARRY && !sessionStorage.getItem(STORE)) sessionStorage.setItem(STORE, JSON.stringify(CARRY)); } catch (e) {}
  let state;
  try { state = JSON.parse(sessionStorage.getItem(STORE) || "null"); } catch (e) { state = null; }
  if (!state) state = { map: {}, next: 0 };
  const selfKeys = new Set(SEED.self.map(norm).filter(Boolean));
  const known = new Set([...SEED.self, ...SEED.others].map(norm).filter((k) => k.length > 1));
  const save = () => { try { sessionStorage.setItem(STORE, JSON.stringify(state)); } catch (e) {} };
  const letter = (i) => {
    let s = "";
    i += 1;
    while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); }
    return s;
  };
  const SKIP = new Set(["-", "—", "unknown", "there", "system", "n/a", ""]);
  const alias = (name, forceSelf) => {
    const k = norm(name);
    if (SKIP.has(k)) return null;
    if (forceSelf && !selfKeys.has(k)) { selfKeys.add(k); state.map[k] = SELF_ALIAS; known.add(k); rebuild(); save(); }
    if (selfKeys.has(k)) return SELF_ALIAS;
    if (!state.map[k]) {
      state.map[k] = "Tech " + letter(state.next++);
      save();
      if (!known.has(k)) { known.add(k); rebuild(); }
    }
    return state.map[k];
  };
  // Full names (2+ words) are matched in any case; single words only as written,
  // so a first name never rewrites an ordinary word in a part name.
  const original = new Map();
  [...SEED.self, ...SEED.others].forEach((n) => original.set(norm(n), String(n).trim().replace(/\\s+/g, " ")));
  let multiRe = null;
  let singleRe = null;
  const build = (list, flags) => list.length
    ? new RegExp("(^|[^\\\\p{L}\\\\p{N}_])(" + list.map(esc).join("|") + ")(?![\\\\p{L}\\\\p{N}_])", flags)
    : null;
  function rebuild() {
    const keys = [...known].filter((k) => k.length > 1).sort((a, b) => b.length - a.length);
    multiRe = build(keys.filter((k) => k.includes(" ")), "giu");
    singleRe = build(keys.filter((k) => !k.includes(" ")).map((k) => original.get(k) || k), "gu");
    rescanSoon();
  }

  // ---- branding ----
  const BRAND = [
    [/SKAPS Spare Parts Inventory/g, "PartSync"],
    [/SKAPS Parts Inventory/g, "PartSync"],
    [/SKAPS Admin/g, "PartSync"],
    [/Search SKAPS or/g, "Search part # or"],
    [/SKAPS ?#/g, "Part #"],
    [/SKAPS ?No\\b/g, "PartNo"],
    [/(^|[.!?] )SKAPS numbers/g, "$1Part numbers"],
    [/SKAPS numbers/g, "part numbers"],
    [/SKAPS number/g, "part number"],
    [/unknown skaps/gi, "unknown part"],
    [/\\bSKAPS\\b/gi, "PartSync"],
  ];
  const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}/g;

  function rewrite(text) {
    let out = text;
    if (out.includes("@")) out = out.replace(EMAIL_RE, (m) => (m === EMAIL_ALIAS ? m : EMAIL_ALIAS));
    if (multiRe) out = out.replace(multiRe, (m, pre, name) => pre + (alias(name) || name));
    if (singleRe) out = out.replace(singleRe, (m, pre, name) => pre + (alias(name) || name));
    if (/skaps/i.test(out)) for (const [re, to] of BRAND) out = out.replace(re, to);
    return out;
  }

  const SKIP_TAGS = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEXTAREA", "INPUT"]);
  function fixText(node) {
    const p = node.parentElement;
    if (!p || SKIP_TAGS.has(p.tagName)) return;
    const v = node.nodeValue;
    if (!v || !v.trim()) return;
    const nv = rewrite(v);
    if (nv !== v) node.nodeValue = nv;
  }

  const looksLikeName = (t) =>
    t.length > 0 && t.length <= 40 && !/[\\d@]/.test(t) && t.split(/\\s+/).length <= 4;
  const initialOf = (a) => (a === SELF_ALIAS ? "A" : a.split(" ").pop().slice(0, 1));
  const svgAvatar = (ch) =>
    "data:image/svg+xml;utf8," + encodeURIComponent(
      "<svg xmlns='http://www.w3.org/2000/svg' width='64' height='64'><rect width='64' height='64' fill='#dbeafe'/>" +
      "<text x='32' y='41' font-family='system-ui,sans-serif' font-size='26' font-weight='600' text-anchor='middle' fill='#1d4ed8'>" + ch + "</text></svg>");

  function isSelfContext(el) {
    if (el.closest('a[href="/admin/settings"]')) return true;
    const parent = el.parentElement;
    if (parent && /^\\s*Welcome back/.test(parent.textContent || "")) return true;
    // The header avatar sits next to the welcome line.
    const header = el.closest("div,section,header");
    if (header && /Welcome back/.test(header.textContent || "") && header.querySelectorAll("[data-private]").length <= 3) return true;
    return false;
  }

  function fixPrivate(el) {
    const self = isSelfContext(el);
    if (el.tagName === "IMG") {
      const name = el.getAttribute("alt") || "";
      const a = self ? SELF_ALIAS : (alias(name) || "Tech");
      const src = svgAvatar(initialOf(a));
      if (el.getAttribute("src") !== src) el.setAttribute("src", src);
      if (el.getAttribute("srcset")) el.removeAttribute("srcset");
      if (el.getAttribute("alt") !== a) el.setAttribute("alt", a);
      el.setAttribute("data-rec-clean", "");
      return;
    }
    const label = el.getAttribute("aria-label");
    if (label !== null && el.children.length === 0) {
      // Initials avatar: aria-label holds the name, text holds the initials.
      const known = label === SELF_ALIAS || /^Tech [A-Z]+$/.test(label);
      const a = known ? label : self ? SELF_ALIAS : (alias(label) || "Tech");
      if (label !== a) el.setAttribute("aria-label", a);
      const ch = initialOf(a);
      if (el.textContent !== ch) el.textContent = ch;
      el.setAttribute("data-rec-clean", "");
      return;
    }
    const text = (el.textContent || "").trim();
    if (el.children.length === 0 && looksLikeName(text)) {
      if (text === SELF_ALIAS || /^Tech [A-Z]+$/.test(text)) {
        el.setAttribute("data-rec-clean", "");
        el.setAttribute("data-rec-name", "");
        return;
      }
      const a = alias(text, self);
      if (a) el.textContent = a;
      el.setAttribute("data-rec-clean", "");
      el.setAttribute("data-rec-name", "");
      return;
    }
    // Free text (e.g. notification bodies): rewrite known names. It is shown only
    // when it now starts with an alias ("Tech A requested ..."); otherwise it stays blurred.
    walk(el);
    const after = (el.textContent || "").trim();
    if (/^(Alex|Tech [A-Z]+)\\b/.test(after) && !/@/.test(after)) el.setAttribute("data-rec-clean", "");
    else el.removeAttribute("data-rec-clean");
  }

  function walk(root) {
    if (root.nodeType === 3) { fixText(root); return; }
    if (root.nodeType !== 1 && root.nodeType !== 9 && root.nodeType !== 11) return;
    const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = tw.nextNode())) fixText(n);
  }

  function fixAttrs(root) {
    if (root.nodeType !== 1 && root.nodeType !== 9) return;
    const els = root.querySelectorAll ? root.querySelectorAll("[placeholder],[title]") : [];
    const all = root.nodeType === 1 ? [root, ...els] : [...els];
    for (const el of all) {
      for (const attr of ["placeholder", "title"]) {
        const v = el.getAttribute && el.getAttribute(attr);
        if (v) { const nv = rewrite(v); if (nv !== v) el.setAttribute(attr, nv); }
      }
    }
  }

  // Part photos that are not parts (a misfiled photo of a person) are hidden.
  const HIDE_IMAGES_FOR = ${JSON.stringify(HIDE_IMAGES_FOR)};
  function fixImages(root) {
    if (!HIDE_IMAGES_FOR.length || !root.querySelectorAll) return;
    const imgs = root.tagName === "IMG" ? [root] : root.querySelectorAll("img");
    for (const img of imgs) {
      // The tile or popup that owns the image names the part in a leaf element.
      const owner = img.closest("button,[role=dialog],li,tr");
      if (!owner) continue;
      let hide = false;
      for (const el of owner.querySelectorAll("p,span,h2,h3,div")) {
        if (el.children.length === 0 && HIDE_IMAGES_FOR.includes((el.textContent || "").trim())) { hide = true; break; }
      }
      if (hide) img.setAttribute("data-rec-hide", "");
      else img.removeAttribute("data-rec-hide");
    }
  }

  function fixTree(root) {
    walk(root);
    fixImages(root);
    fixAttrs(root);
    if (root.nodeType === 1 || root.nodeType === 9) {
      if (root.nodeType === 1 && root.hasAttribute("data-private")) fixPrivate(root);
      root.querySelectorAll("[data-private]").forEach(fixPrivate);
    }
  }

  let rescanQueued = false;
  function rescanSoon() {
    if (rescanQueued) return;
    rescanQueued = true;
    queueMicrotask(() => { rescanQueued = false; if (document.documentElement) fixTree(document.documentElement); });
  }

  // ---- cursor + style ----
  let pos = null;
  const install = () => {
    if (document.head && !document.getElementById("__rec-style")) {
      const style = document.createElement("style");
      style.id = "__rec-style";
      style.textContent = CSS;
      document.head.appendChild(style);
    }
    if (document.body && !document.getElementById("__rec-cursor")) {
      const cursor = document.createElement("div");
      cursor.id = "__rec-cursor";
      document.body.appendChild(cursor);
      if (pos) cursor.style.transform = "translate(" + pos.x + "px, " + pos.y + "px)";
    }
  };

  function onMutations(records) {
    install();
    for (const r of records) {
      if (r.type === "characterData") { fixText(r.target); const p = r.target.parentElement && r.target.parentElement.closest("[data-private]"); if (p) fixPrivate(p); }
      else if (r.type === "attributes") {
        const el = r.target;
        if (el.closest && el.closest("[data-private]")) fixPrivate(el.closest("[data-private]"));
        if (el.tagName === "IMG") fixImages(el);
        if (r.attributeName === "placeholder" || r.attributeName === "title") fixAttrs(el);
      } else {
        r.addedNodes.forEach((n) => {
          fixTree(n);
          const p = n.parentElement && n.parentElement.closest("[data-private]");
          if (p) fixPrivate(p);
        });
      }
    }
  }
  rebuild();
  new MutationObserver(onMutations).observe(document, {
    childList: true, subtree: true, characterData: true,
    attributes: true, attributeFilter: ["src", "alt", "aria-label", "placeholder", "title", "data-private"],
  });
  document.addEventListener("DOMContentLoaded", () => { install(); rescanSoon(); });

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
// Network guard: abort anything that could write
// ---------------------------------------------------------------------------

/** Server-action bodies of the two reads the clips need: part detail ([id]) and image URLs ([[ids]]). */
const READ_ACTION_BODY = /^\[(\d+|\[[\d,]*\])\]$/;

async function guard(route: Route) {
  const req = route.request();
  const method = req.method();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return route.continue();
  const url = new URL(req.url());
  const headers = req.headers();
  if (headers["next-action"]) {
    const body = req.postData() ?? "";
    if (READ_ACTION_BODY.test(body.trim())) return route.continue();
    console.warn(`  ⛔ blocked server action ${headers["next-action"].slice(0, 10)}… on ${url.pathname}`);
    return route.abort("blockedbyclient");
  }
  if (url.hostname.endsWith(".supabase.co") && url.pathname.startsWith("/auth/v1/token")) {
    return route.continue();
  }
  console.warn(`  ⛔ blocked ${method} ${url.host}${url.pathname}`);
  return route.abort("blockedbyclient");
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

  async park(x = this.x, y = this.y) {
    this.x = x;
    this.y = y;
    await this.page.mouse.move(x, y);
  }

  /** Eased glide to (x, y) over ~ms, with a slight arc so it doesn't look robotic. */
  async moveTo(x: number, y: number, ms = 700) {
    // Time-based, so a slow page doesn't stretch the glide.
    const sx = this.x;
    const sy = this.y;
    const bend = (Math.random() - 0.5) * 0.12 * Math.hypot(x - sx, y - sy);
    const t0 = Date.now();
    for (;;) {
      const p = Math.min(1, (Date.now() - t0) / ms);
      const t = easeInOut(p);
      const arc = Math.sin(Math.PI * t) * bend;
      await this.page.mouse.move(sx + (x - sx) * t + arc, sy + (y - sy) * t - arc * 0.5);
      if (p >= 1) break;
      await sleep(14);
    }
    this.x = x;
    this.y = y;
  }

  async moveToLocator(selector: string, ms = 700, offset = { x: 0.5, y: 0.5 }) {
    const loc = this.page.locator(selector).first();
    await loc.waitFor({ state: "visible", timeout: 10_000 });
    const box = await loc.boundingBox();
    if (!box) throw new Error(`No box for ${selector}`);
    await this.moveTo(box.x + box.width * offset.x, box.y + box.height * offset.y, ms);
  }

  /** Only for read-only targets: inputs, part tiles, popup close buttons. */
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
      await sleep(55 + Math.random() * 60);
    }
  }

  /** Smooth wheel scroll by dy pixels over ~ms. */
  async scroll(dy: number, ms = 1200) {
    let done = 0;
    const t0 = Date.now();
    for (;;) {
      const p = Math.min(1, (Date.now() - t0) / ms);
      const target = Math.round(dy * easeInOut(p));
      if (target !== done) await this.page.mouse.wheel(0, target - done);
      done = target;
      if (p >= 1) break;
      await sleep(20);
    }
  }
}

// ---------------------------------------------------------------------------
// Clip scripts
// ---------------------------------------------------------------------------

interface SegmentDef {
  authed: boolean;
  path: string;
  /** Selector that means "the page has finished loading". */
  ready: string;
  /** Defaults to "visible"; "attached" for hidden inputs. */
  readyState?: "attached" | "visible";
  /** Where the cursor starts. */
  start?: { x: number; y: number };
  run: (a: Actor, page: Page) => Promise<void>;
}

/**
 * A clip is one or more segments. Each segment is recorded on its own and the
 * page-load frames are trimmed, so a clip can move between pages without a
 * blank load in the middle.
 */
interface ClipDef extends SegmentDef {
  slot: string;
  then?: SegmentDef[];
}

const INVENTORY_SEARCH = 'input[placeholder^="Search by"]';
const SCAN_INPUT = "#scanned_value";
const RESOLVE_BUTTON = 'button[type="submit"]:has-text("Resolve part")';
const PART_DIALOG = '[role="dialog"][aria-label^="Details for"]';

/** Types a value into the manual lookup and hovers "Resolve part" without pressing it. */
async function scanTake(a: Actor, page: Page, value: string, variant: "tour" | "feature") {
  if (variant === "feature") {
    // Feature take: points at the phone-camera option first, then types by hand.
    await sleep(300);
    await a.moveToLocator('button:has-text("Scan QR")', 800);
    await sleep(600);
  } else {
    await sleep(500);
  }
  await a.moveTo(500, 520, 600);
  await a.scroll(260, 800);
  await sleep(200);
  await a.click(SCAN_INPUT, 700);
  await sleep(250);
  await a.type(value);
  await sleep(400);
  // Hover only: resolving a scan writes a scan event, so it is never pressed.
  await a.moveToLocator(RESOLVE_BUTTON, 700, { x: 0.45, y: 0.5 });
  await sleep(1300);
  if (variant === "tour") {
    await a.moveTo(820, 380, 900);
    await sleep(500);
  }
  if ((await page.locator(SCAN_INPUT).inputValue()) !== value) {
    throw new Error("Scan value was not typed");
  }
}

async function openPart(a: Actor, page: Page, query: string, part = query) {
  await a.click(INVENTORY_SEARCH, 800);
  await sleep(200);
  await a.type(query);
  await sleep(500);
  const tile = `button:has-text("${part}")`;
  await page.locator(tile).first().waitFor({ timeout: 10_000 });
  await a.click(tile, 800);
  await page.locator(PART_DIALOG).waitFor({ timeout: 10_000 });
  await page.waitForLoadState("networkidle").catch(() => {});
}

const CLIPS: ClipDef[] = [
  // ---- Tour ----
  {
    slot: "tour-scan",
    authed: true,
    path: "/admin/inventory/scan",
    ready: SCAN_INPUT,
    start: { x: 760, y: 520 },
    run: (a, page) => scanTake(a, page, "BEARING_036", "tour"),
  },
  {
    slot: "tour-find",
    authed: true,
    path: "/admin/inventory",
    ready: INVENTORY_SEARCH,
    start: { x: 820, y: 420 },
    async run(a, page) {
      await sleep(600);
      await openPart(a, page, "BEARING_036");
      await sleep(800);
      await a.moveTo(760, 470, 900);
      await sleep(1800);
    },
  },
  {
    slot: "tour-log",
    authed: true,
    path: "/forms",
    ready: "text=Submit a parts form",
    start: { x: 700, y: 260 },
    async run(a) {
      // Hover only: the form button opens Google Forms and is never pressed.
      await sleep(300);
      await a.moveToLocator('text="Parts used"', 700);
      await sleep(300);
      await a.moveToLocator("text=Open the parts-used form", 700);
      await sleep(1100);
    },
    then: [
      {
        authed: true,
        path: "/admin/used",
        ready: "table",
        start: { x: 640, y: 300 },
        async run(a) {
          await sleep(500);
          await a.moveTo(520, 360, 800);
          await sleep(300);
          await a.scroll(220, 1200);
          await sleep(900);
        },
      },
    ],
  },
  {
    slot: "tour-reorder",
    authed: true,
    path: "/admin/requests",
    ready: "table",
    start: { x: 760, y: 300 },
    async run(a) {
      await sleep(900);
      await a.moveTo(560, 360, 900);
      await sleep(500);
      await a.scroll(260, 1600);
      await sleep(900);
      await a.moveTo(820, 420, 900);
      await a.scroll(200, 1400);
      await sleep(1300);
    },
  },

  // ---- Feature rows ----
  {
    slot: "scan",
    authed: true,
    path: "/admin/inventory/scan",
    ready: SCAN_INPUT,
    start: { x: 900, y: 300 },
    run: (a, page) => scanTake(a, page, "90_FLEX_01", "feature"),
  },
  {
    slot: "catalog",
    authed: true,
    path: "/admin/inventory",
    ready: INVENTORY_SEARCH,
    start: { x: 700, y: 520 },
    async run(a, page) {
      // Browse the grid, then search and open a part.
      await sleep(200);
      await a.moveTo(520, 480, 450);
      await a.scroll(300, 700);
      await sleep(150);
      await a.scroll(-300, 550);
      await openPart(a, page, "ROLLER_053", "ROLLER_053_(R)");
      await sleep(400);
      await a.moveTo(780, 500, 700);
      await sleep(700);
    },
  },
  {
    slot: "forms",
    authed: false,
    path: "/forms",
    ready: "text=Submit a parts form",
    start: { x: 640, y: 200 },
    async run(a) {
      await sleep(800);
      await a.moveTo(380, 300, 900);
      await sleep(400);
      await a.moveToLocator('text="Parts used"', 900);
      await sleep(600);
      await a.moveToLocator("text=Open the parts-used form", 800);
      await sleep(900);
      await a.moveToLocator('text="Parts request"', 1000);
      await sleep(500);
      await a.moveToLocator("text=Open the parts-request form", 800);
      await sleep(1300);
    },
  },
  {
    slot: "import",
    authed: true,
    path: "/admin/inventory/import",
    ready: 'input[type="file"]',
    readyState: "attached",
    start: { x: 900, y: 600 },
    async run(a) {
      // Shows the empty dropzone only. Nothing is uploaded.
      await sleep(900);
      await a.moveTo(640, 330, 1000);
      await sleep(900);
      await a.moveTo(700, 400, 900);
      await sleep(1200);
      await a.scroll(200, 1000);
      await sleep(1400);
    },
  },
  {
    slot: "dashboard",
    authed: true,
    path: "/admin",
    ready: "text=Welcome back",
    start: { x: 900, y: 260 },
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
    ready: "h1",
    start: { x: 900, y: 260 },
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
    ready: "table",
    start: { x: 900, y: 260 },
    async run(a) {
      await sleep(500);
      await a.moveTo(560, 340, 800);
      await sleep(300);
      await a.scroll(240, 1200);
      await sleep(600);
    },
    then: [
      {
        authed: true,
        path: "/admin/notifications",
        ready: "h1",
        start: { x: 640, y: 320 },
        async run(a) {
          await sleep(500);
          await a.moveTo(720, 380, 800);
          await a.scroll(160, 1000);
          await sleep(800);
        },
      },
    ],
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

/**
 * Collects the names shown on the admin pages (signed-in user + everyone else)
 * so the in-page rewrite also catches them in free text. Stored only in the
 * gitignored tmp dir; never printed.
 */
async function collectNames(browser: Browser, storageState: string): Promise<NameSeed> {
  const cache = path.join(TMP_DIR, "names.json");
  const context = await browser.newContext({ viewport: SIZE, storageState });
  await context.route("**/*", guard);
  await context.addInitScript({
    content: `window.addEventListener("submit", (e) => { e.preventDefault(); e.stopImmediatePropagation(); }, true);`,
  });
  const page = await context.newPage();
  const self = new Set<string>();
  const others = new Set<string>();
  for (const p of ["/admin", "/admin/requests", "/admin/used", "/admin/audit", "/admin/notifications"]) {
    await page.goto(`${BASE_URL}${p}`, { waitUntil: "load" });
    await page.waitForLoadState("networkidle").catch(() => {});
    const found = await page.evaluate(() => {
      const s: string[] = [];
      const o: string[] = [];
      const chip = document.querySelector('a[href="/admin/settings"] [data-private]');
      if (chip?.textContent) s.push(chip.textContent);
      document.querySelectorAll("[data-private]").forEach((el) => {
        const welcome = /^\s*Welcome back/.test(el.parentElement?.textContent ?? "");
        const label = el.getAttribute("aria-label") ?? (el.tagName === "IMG" ? el.getAttribute("alt") : null);
        const text = el.children.length === 0 ? (el.textContent ?? "").trim() : "";
        for (const v of [label, el.getAttribute("aria-label") ? null : text]) {
          if (!v || v.length > 40 || /[\d@]/.test(v) || v.split(/\s+/).length > 4) continue;
          (welcome ? s : o).push(v);
        }
      });
      return { s, o };
    });
    found.s.forEach((n) => self.add(n.trim()));
    found.o.forEach((n) => others.add(n.trim()));
  }
  await context.close();
  for (const n of self) others.delete(n);
  // Avatar labels of the user may be the full name while the chip shows a nickname; both go to self.
  const seed: NameSeed = { self: [...self], others: [...others] };
  writeFileSync(cache, JSON.stringify(seed));
  console.log(`Collected ${seed.self.length} self name(s), ${seed.others.length} other name(s).`);
  return seed;
}

interface Take {
  raw: string;
  trim: number;
  seconds: number;
}

async function recordSegment(
  browser: Browser,
  seg: SegmentDef,
  dir: string,
  seed: NameSeed,
  carry: AliasState | undefined,
  storageState: string | undefined,
): Promise<{ take: Take; carry?: AliasState; leaks: { brand: string[]; nameHits: number } }> {
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });

  const context: BrowserContext = await browser.newContext({
    viewport: SIZE,
    deviceScaleFactor: 1,
    storageState: seg.authed ? storageState : undefined,
    recordVideo: { dir, size: SIZE },
  });
  await context.route("**/*", guard);
  await context.addInitScript({ content: initScript(seed, carry) });

  const page = await context.newPage();
  page.on("console", (m) => {
    if (m.text().startsWith("[rec]")) console.warn(`  ${m.text()}`);
  });
  const t0 = Date.now();
  const actor = new Actor(page);
  await page.goto(`${BASE_URL}${seg.path}`, { waitUntil: "load" });
  if (seg.authed && new URL(page.url()).pathname.startsWith("/login")) {
    throw new Error(`Redirected to login for ${seg.path}; check the demo credentials.`);
  }
  await page.locator(seg.ready).first().waitFor({ state: seg.readyState, timeout: 30_000 });
  await page.waitForLoadState("networkidle").catch(() => {});
  await actor.park(seg.start?.x, seg.start?.y);
  await sleep(400);
  const trim = Math.max(0.5, (Date.now() - t0) / 1000 - 0.2);

  const tRun = Date.now();
  await seg.run(actor, page);
  const seconds = (Date.now() - tRun) / 1000 + 0.2;
  const leaks = await checkLeaks(page, seed);
  const nextCarry = await page
    .evaluate(() => sessionStorage.getItem("__rec_alias"))
    .then((v) => (v ? (JSON.parse(v) as AliasState) : undefined))
    .catch(() => undefined);

  const video = page.video();
  await context.close();
  if (!video) throw new Error("No video recorded");
  return { take: { raw: await video.path(), trim, seconds }, carry: nextCarry, leaks };
}

/**
 * Counts visible text that still carries a collected name or "SKAPS" once a
 * segment is done. Brand hits are printed; names are only counted (never printed).
 */
async function checkLeaks(page: Page, seed: NameSeed) {
  const names = [...seed.self, ...seed.others].filter((n) => n.length > 2);
  return page.evaluate((list) => {
    const brand: string[] = [];
    let nameHits = 0;
    const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n: Node | null;
    while ((n = tw.nextNode())) {
      const parent = n.parentElement;
      if (!parent || ["SCRIPT", "STYLE", "NOSCRIPT", "TEMPLATE"].includes(parent.tagName)) continue;
      if (parent.closest("[data-private]:not([data-rec-clean])")) continue;
      if (!parent.checkVisibility()) continue;
      const raw = n.nodeValue ?? "";
      if (/SKAPS(?!_)/i.test(raw)) brand.push(raw.trim().slice(0, 60));
      for (const name of list) {
        const multi = name.includes(" ");
        const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const re = new RegExp(`(^|[^\\p{L}])${escaped}($|[^\\p{L}])`, multi ? "iu" : "u");
        if (re.test(raw)) nameHits++;
      }
    }
    return { brand, nameHits };
  }, names);
}

async function record(
  browser: Browser,
  clip: ClipDef,
  seed: NameSeed,
  storageState?: string,
): Promise<Take[]> {
  const takes: Take[] = [];
  let carry: AliasState | undefined;
  const segments: SegmentDef[] = [clip, ...(clip.then ?? [])];
  for (const [i, seg] of segments.entries()) {
    const dir = path.join(TMP_DIR, clip.slot, String(i));
    const res = await recordSegment(browser, seg, dir, seed, carry, storageState);
    carry = res.carry;
    takes.push(res.take);
    if (res.leaks.nameHits)
      console.warn(`  ⚠ ${seg.path}: ${res.leaks.nameHits} visible text node(s) still match a collected name`);
    for (const b of res.leaks.brand) console.warn(`  ⚠ ${seg.path}: visible brand text: ${b}`);
  }
  const total = takes.reduce((s, t) => s + t.seconds, 0);
  console.log(`  ${total.toFixed(1)} s${total > MAX_SECONDS ? " (over the limit: the end is cut)" : ""}`);
  return takes;
}

function ffmpeg(args: string[]) {
  execFileSync(FFMPEG, ["-y", "-hide_banner", "-loglevel", "error", ...args], { stdio: "inherit" });
}

function encode(slot: string, takes: Take[]) {
  mkdirSync(OUT_DIR, { recursive: true });
  const base = path.join(OUT_DIR, slot);
  const inputs = takes.flatMap((t) => ["-ss", t.trim.toFixed(2), "-t", t.seconds.toFixed(2), "-i", t.raw]);
  const chains = takes.map((_, i) => `[${i}:v]setpts=PTS-STARTPTS,fps=30[v${i}]`);
  const filter = `${chains.join(";")};${takes.map((_, i) => `[v${i}]`).join("")}concat=n=${takes.length}:v=1:a=0[out]`;
  const input = [...inputs, "-filter_complex", filter, "-map", "[out]", "-t", String(MAX_SECONDS), "-an"];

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
  // Poster: ~1 s into the finished clip.
  ffmpeg(["-ss", "1", "-i", `${base}.mp4`, "-frames:v", "1", `${base}.png`]);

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
    const needsAuth = hasCreds && todo.some((c) => c.authed);
    const state = needsAuth ? await login(browser) : undefined;
    const namesCache = path.join(TMP_DIR, "names.json");
    const seed: NameSeed = state
      ? await collectNames(browser, state)
      : existsSync(namesCache)
        ? (JSON.parse(readFileSync(namesCache, "utf8")) as NameSeed)
        : { self: [], others: [] };
    for (const clip of todo) {
      console.log(`● ${clip.slot} (${clip.path})`);
      try {
        const takes = await record(browser, clip, seed, state);
        encode(clip.slot, takes);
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
