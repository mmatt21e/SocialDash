import { create } from "zustand";
import type { WidgetLayouts } from "@/lib/schemas";

// Dashboard editor UI state. Server data itself lives in TanStack Query;
// this store holds only the ephemeral editing session state.

export type SaveStatus = "saved" | "pending" | "saving" | "error";

type LayoutMap = Record<string, WidgetLayouts>;

interface EditorState {
  editMode: boolean;
  saveStatus: SaveStatus;
  maximizedWidgetId: string | null;
  undoStack: LayoutMap[];
  redoStack: LayoutMap[];

  setEditMode: (on: boolean) => void;
  setSaveStatus: (status: SaveStatus) => void;
  setMaximized: (widgetId: string | null) => void;
  pushUndo: (snapshot: LayoutMap) => void;
  undo: (current: LayoutMap) => LayoutMap | null;
  redo: (current: LayoutMap) => LayoutMap | null;
  clearHistory: () => void;
}

const MAX_HISTORY = 30;

export const useEditorStore = create<EditorState>((set, get) => ({
  editMode: false,
  saveStatus: "saved",
  maximizedWidgetId: null,
  undoStack: [],
  redoStack: [],

  setEditMode: (on) => set({ editMode: on }),
  setSaveStatus: (saveStatus) => set({ saveStatus }),
  setMaximized: (maximizedWidgetId) => set({ maximizedWidgetId }),

  pushUndo: (snapshot) =>
    set((s) => ({
      undoStack: [...s.undoStack.slice(-MAX_HISTORY + 1), snapshot],
      redoStack: [],
    })),

  undo: (current) => {
    const { undoStack, redoStack } = get();
    const previous = undoStack[undoStack.length - 1];
    if (!previous) return null;
    set({
      undoStack: undoStack.slice(0, -1),
      redoStack: [...redoStack, current],
    });
    return previous;
  },

  redo: (current) => {
    const { undoStack, redoStack } = get();
    const next = redoStack[redoStack.length - 1];
    if (!next) return null;
    set({
      redoStack: redoStack.slice(0, -1),
      undoStack: [...undoStack, current],
    });
    return next;
  },

  clearHistory: () => set({ undoStack: [], redoStack: [], maximizedWidgetId: null }),
}));
