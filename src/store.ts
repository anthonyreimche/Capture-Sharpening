// Capture Sharpening, a Safelight extension (GPL-3.0-or-later).
// Session state the panel, the overlay and the controller share. Nothing here is
// part of a photo's edit: that lives in the param bag (params.ts).

import { api } from "./runtime";
import type { StoreApi } from "./safelight";

export interface Estimate {
  radius: number;
  sensitivity: number;
  /** False when the fallback stood in for a measurement. */
  measured: boolean;
}

/** 0 the photo, 1 the blend mask, 2 the radius map. */
export type ViewMode = 0 | 1 | 2;

export interface UiState {
  photoId: string | null;
  isRaw: boolean;
  estimate: Estimate | null;
  view: ViewMode;
  busy: boolean;
  /** Bumped when the extension's settings change: the panel reads autoApply
   *  through readParams, outside any store it subscribes to. */
  settingsVersion: number;
  setPhoto(photoId: string | null, isRaw: boolean): void;
  setEstimate(estimate: Estimate | null): void;
  setView(view: ViewMode): void;
  setBusy(busy: boolean): void;
  bumpSettings(): void;
}

let current: StoreApi<UiState> | null = null;

export function initStore(): void {
  current = api().stores.create<UiState>((set) => ({
    photoId: null,
    isRaw: false,
    estimate: null,
    view: 0,
    busy: false,
    settingsVersion: 0,
    setPhoto: (photoId, isRaw) => set({ photoId, isRaw, estimate: null, view: 0 }),
    setEstimate: (estimate) => set({ estimate }),
    setView: (view) => set({ view }),
    setBusy: (busy) => set({ busy }),
    bumpSettings: () => set((s) => ({ settingsVersion: s.settingsVersion + 1 })),
  }));
}

export function store(): StoreApi<UiState> {
  if (!current) throw new Error("[capture-sharpening] store() called before activate()");
  return current;
}
