/**
 * Every product visual on the landing page, keyed by slot.
 *
 * To wire in a recorded clip, drop public/landing/<slot>.{webm,mp4,png} and
 * change that slot's line below from still(...) to clip(...), e.g.
 *
 *   scan: clip("scan", "/admin/inventory/scan", "Scanning a QR label ..."),
 *
 * A slot without a clip shows its poster image only (no video request).
 * Clips are expected at 1280×800 (16:10); the frames crop to that ratio.
 */

export type MediaSlot =
  | "hero"
  | "scan"
  | "catalog"
  | "forms"
  | "import"
  | "dashboard"
  | "repair"
  | "roles";

export interface MediaSource {
  webm?: string;
  mp4?: string;
  poster: string;
  alt: string;
  /** Path shown in the mock browser's URL bar. */
  path: string;
}

/** A recorded clip at public/landing/<slot>.{webm,mp4} with a <slot>.png poster. */
export function clip(slot: MediaSlot, path: string, alt: string): MediaSource {
  return {
    webm: `/landing/${slot}.webm`,
    mp4: `/landing/${slot}.mp4`,
    poster: `/landing/${slot}.png`,
    alt,
    path,
  };
}

/** A still screenshot from public/landing/screens (no video yet). */
function still(file: string, path: string, alt: string): MediaSource {
  return { poster: `/landing/screens/${file}.png`, alt, path };
}

export const LANDING_MEDIA: Record<MediaSlot, MediaSource> = {
  hero: still(
    "admindash",
    "/admin",
    "PartSync dashboard showing parts consumed today, parts in repair, top consumers and usage by line",
  ),
  scan: still(
    "inventory",
    "/admin/inventory",
    "Inventory screen with the Scan QR / RFID button above a grid of parts with photos",
  ),
  catalog: still(
    "inventory",
    "/admin/inventory",
    "Parts catalog searched for “drive”, showing photo cards with part numbers, categories and stock status",
  ),
  forms: still(
    "partsused",
    "/admin/used",
    "Parts-used log of synced form submissions with employee, part number, quantity, line and machine",
  ),
  import: still(
    "inventory",
    "/admin/inventory",
    "Inventory screen showing the stock levels that the Excel import keeps current",
  ),
  dashboard: still(
    "admindash",
    "/admin",
    "Dashboard widgets: parts consumed today, yesterday report, parts in repair, top consumers, PM type breakdown and usage by line",
  ),
  repair: still(
    "admindash",
    "/admin",
    "Dashboard with the parts-in-repair widget listing parts sent out for external repair",
  ),
  roles: still(
    "partsrequest",
    "/admin/requests",
    "Parts requests list with urgency and status, beside the notifications badge and activity log in the sidebar",
  ),
};
