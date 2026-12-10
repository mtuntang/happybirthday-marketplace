import { CATALOG, type EditState } from "@hbm/spec";

/** The state column on the dashboard. A card with a paid order is live: `open` while it can be edited, `final` after. */
export function stateLabel(state: EditState): string {
  switch (state.kind) {
    case "draft":
      return "draft";
    case "open":
      return `editable until ${state.until.toISOString().slice(0, 10)}`;
    case "closed":
      return "final";
  }
}

export const isLive = (state: EditState): boolean => state.kind !== "draft";

/** The catalog's display name for an occasion, or the raw id for one the catalog no longer lists. */
export const occasionName = (id: string): string => CATALOG.occasion.find((p) => p.id === id)?.name ?? id;
