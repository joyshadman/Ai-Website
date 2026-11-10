import type { HistoryEntry, EditorComponent } from "@/types/editor";

/* ===================================================================
   UNDO HISTORY: one stack per page (spec 0005 AC-12)
   =================================================================== */
type PageHistory = { entries: HistoryEntry[]; index: number };
type HistoryState = Record<string, PageHistory>;
type HistoryAction =
  | { type: "init"; pageId: string; components: EditorComponent[]; now: number }
  | { type: "push"; pageId: string; components: EditorComponent[]; description: string; mergeKey?: string; now: number }
  | { type: "undo" | "redo" | "drop"; pageId: string };

const MERGE_WINDOW_MS = 600;

export function historyReducer(state: HistoryState, action: HistoryAction): HistoryState {
  const page = state[action.pageId];
  switch (action.type) {
    case "init":
      if (page) return state;
      return { ...state, [action.pageId]: { entries: [{ components: action.components, timestamp: action.now, description: "Loaded" }], index: 0 } };
    case "push": {
      const entry: HistoryEntry = { components: action.components, timestamp: action.now, description: action.description, mergeKey: action.mergeKey };
      if (!page) return { ...state, [action.pageId]: { entries: [entry], index: 0 } };
      const top = page.entries[page.entries.length - 1];
      // Sliding merge: the same element edited again within the window replaces the top step.
      if (action.mergeKey && top.mergeKey === action.mergeKey && page.index === page.entries.length - 1 && action.now - top.timestamp < MERGE_WINDOW_MS) {
        return { ...state, [action.pageId]: { entries: [...page.entries.slice(0, -1), entry], index: page.index } };
      }
      return { ...state, [action.pageId]: { entries: [...page.entries.slice(0, page.index + 1), entry], index: page.index + 1 } };
    }
    case "undo":
      if (!page || page.index === 0) return state;
      return { ...state, [action.pageId]: { ...page, index: page.index - 1 } };
    case "redo":
      if (!page || page.index >= page.entries.length - 1) return state;
      return { ...state, [action.pageId]: { ...page, index: page.index + 1 } };
    case "drop": {
      const { [action.pageId]: _dropped, ...rest } = state;
      return rest;
    }
  }
}
