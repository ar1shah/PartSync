import type { InventoryLocation } from "./types";

type WarehouseRow = Pick<InventoryLocation, "lwhsdesc">;

/**
 * The part popup only shows Athens stock. A location counts as Athens when its
 * warehouse description (LWhsDesc) mentions "athens" — this covers the Repair
 * and Used warehouses too — or when the description is missing entirely, since
 * unlabelled rows are Athens stock in practice. Everything else (Pendergrass,
 * Commerce, India, Kentucky, …) is hidden.
 */
export function isAthensLocation(v: WarehouseRow): boolean {
  const desc = v.lwhsdesc?.trim();
  return !desc || desc.toLowerCase().includes("athens");
}

/** Display name for an Athens location's warehouse. */
export function athensLabel(v: WarehouseRow): string {
  return v.lwhsdesc?.trim() || "Athens (unspecified)";
}
