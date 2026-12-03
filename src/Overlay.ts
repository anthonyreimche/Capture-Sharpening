// Capture Sharpening, a Safelight extension (GPL-3.0-or-later).
// The Alt-drag view: while the panel's view is on, a capture of the frame with
// the view stage switched on is drawn over the image, the Tone Equalizer's
// mask-display pattern. The switch rides only in the capture's bag patch, so a
// photo's edit never carries it.

import type { CSSProperties, ReactElement } from "react";
import { EXT_ID, KEY } from "./params";
import { api, h } from "./runtime";
import type { DevelopState } from "./safelight";
import { createScheduler, type Scheduler } from "./schedule";
import { store, type ViewMode } from "./store";

export const VIEW_THROTTLE_MS = 150;

const OWN_PREFIX = `${EXT_ID}.`;

/** The photo's own keys with the view switch: the blend and the radius map
 *  depend on the source and these alone, so no other key is needed. */
export function viewPatch(bag: Readonly<Record<string, unknown>>, view: ViewMode): Record<string, unknown> {
  const own: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(bag)) if (key.startsWith(OWN_PREFIX)) own[key] = value;
  return { ...own, [KEY.viewMode]: view };
}

/** What a view renders from: the photo and this extension's keys. */
export function viewSignature(state: Pick<DevelopState, "photoId" | "paramBag" | "previewParamBag">): string {
  const bag = state.previewParamBag ?? state.paramBag;
  const own: [string, unknown][] = [];
  for (const [key, value] of Object.entries(bag)) {
    if (key.startsWith(OWN_PREFIX) && key !== KEY.viewMode) own.push([key, value]);
  }
  own.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return JSON.stringify([state.photoId, own]);
}

interface ViewFrame {
  bitmap: ImageBitmap;
  nonce: number;
  view: ViewMode;
}

export function CaptureOverlay(): ReactElement | null {
  const { useEffect, useRef, useState } = api().react;
  const view = store()((s) => s.view);
  const overlay = api().develop.useDevelopOverlay();
  const dev = api().stores.useDevelopStore;
  const signature = dev((s) => (view ? viewSignature(s) : ""));
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const scheduler = useRef<Scheduler | null>(null);
  const nonce = useRef(overlay.nonce);
  const held = useRef<ImageBitmap | null>(null);
  const [frame, setFrame] = useState<ViewFrame | null>(null);
  nonce.current = overlay.nonce;

  useEffect(() => {
    if (!view) {
      held.current?.close();
      held.current = null;
      setFrame(null);
      return;
    }
    let live = true;
    const s = createScheduler(async () => {
      const at = nonce.current;
      const state = dev.getState();
      const bitmap = await api().develop.captureFrame(state.previewParams ?? state.params, {
        asShown: true,
        paramBag: viewPatch(state.previewParamBag ?? state.paramBag, view),
      });
      if (!live) {
        bitmap.close();
        return;
      }
      held.current?.close();
      held.current = bitmap;
      setFrame({ bitmap, nonce: at, view });
    }, VIEW_THROTTLE_MS);
    scheduler.current = s;
    s.request();
    return () => {
      live = false;
      s.stop();
      scheduler.current = null;
    };
  }, [view]);

  useEffect(() => {
    scheduler.current?.request();
  }, [signature, overlay.nonce]);

  useEffect(
    () => () => {
      held.current?.close();
      held.current = null;
    },
    [],
  );

  const visible =
    view !== 0 && frame !== null && frame.view === view && frame.nonce === overlay.nonce && overlay.rect !== null;

  useEffect(() => {
    const c = canvasRef.current;
    if (!c || !frame || !visible) return;
    c.width = frame.bitmap.width;
    c.height = frame.bitmap.height;
    c.getContext("2d")?.drawImage(frame.bitmap, 0, 0);
  }, [frame, visible]);

  if (!visible || !overlay.rect) return null;
  const style: CSSProperties = {
    position: "absolute",
    left: overlay.rect.x,
    top: overlay.rect.y,
    width: overlay.rect.w,
    height: overlay.rect.h,
    pointerEvents: "none",
  };
  return h("canvas", { ref: canvasRef, "data-testid": "capture-view", style });
}
