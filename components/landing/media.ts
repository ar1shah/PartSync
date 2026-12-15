/**
 * Every product visual on the landing page, keyed by slot.
 *
 * Each slot is a recorded clip at public/landing/<slot>.{webm,mp4} with a
 * <slot>.png poster, recorded at 1280×800 (16:10) to match the frames.
 */

export type MediaSlot =
  | "tour-scan"
  | "tour-find"
  | "tour-log"
  | "tour-reorder"
  | "scan"
  | "catalog"
  | "forms"
  | "import"
  | "dashboard"
  | "repair"
  | "roles";

export interface MediaSource {
  webm: string;
  mp4: string;
  poster: string;
  alt: string;
  /** Path shown in the mock browser's URL bar. */
  path: string;
}

/** A recorded clip at public/landing/<slot>.{webm,mp4} with a <slot>.png poster. */
function clip(slot: MediaSlot, path: string, alt: string): MediaSource {
  return {
    webm: `/landing/${slot}.webm`,
    mp4: `/landing/${slot}.mp4`,
    poster: `/landing/${slot}.png`,
    alt,
    path,
  };
}

export const LANDING_MEDIA: Record<MediaSlot, MediaSource> = {
  "tour-scan": clip(
    "tour-scan",
    "/admin/inventory/scan",
    "Scanning a part's QR label on the scan screen, which opens the part with its stock and location",
  ),
  "tour-find": clip(
    "tour-find",
    "/admin/inventory",
    "Searching the parts catalog and opening a part's popup with its photo, stock and storage locations",
  ),
  "tour-log": clip(
    "tour-log",
    "/admin/used",
    "Opening the parts-used form from the forms page, then the parts-used log where submissions appear",
  ),
  "tour-reorder": clip(
    "tour-reorder",
    "/admin/requests",
    "Parts requests list with urgency and status, alongside the out-of-stock parts that need reordering",
  ),
  scan: clip(
    "scan",
    "/admin/inventory/scan",
    "Scan screen reading a part's QR label and pulling up the matching part",
  ),
  catalog: clip(
    "catalog",
    "/admin/inventory",
    "Parts catalog of photo cards filtered by a search, with one part opened to show its specs and locations",
  ),
  forms: clip(
    "forms",
    "/forms",
    "Public forms page with buttons for the parts-used and parts-request forms",
  ),
  import: clip(
    "import",
    "/admin/inventory/import",
    "Excel import preview listing new parts, new locations and quantity changes before they are applied",
  ),
  dashboard: clip(
    "dashboard",
    "/admin",
    "Dashboard widgets for out-of-stock parts, today's consumption, usage by line and top consumers",
  ),
  repair: clip(
    "repair",
    "/admin/repair",
    "Repair list of parts sent out for repair with expected return dates and overdue items flagged",
  ),
  roles: clip(
    "roles",
    "/admin/audit",
    "Activity log of recorded changes beside the notifications panel for new and urgent requests",
  ),
};
