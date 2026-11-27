// Capture Sharpening, a Safelight extension (GPL-3.0-or-later).
// The slice of Safelight's extension API this extension touches, mirrored from
// the app's src/extensions/types.ts, src/extensions/ui-kit.tsx,
// src/extensions/develop-host.tsx, src/state/develop-store.ts,
// src/state/catalog-store.ts and src/rendering/source-sample.ts. Extensions are
// standalone bundles, so the host's source is not on the type path; React types
// come from @types/react (dev only).

import type { ButtonHTMLAttributes, ComponentType, CSSProperties, ReactNode } from "react";

export interface StoreApi<T> {
  (): T;
  <U>(selector: (state: T) => U): U;
  getState(): T;
  setState(partial: Partial<T> | ((s: T) => Partial<T>)): void;
  subscribe(listener: (state: T, prev: T) => void): () => void;
}

export type StateCreator<T> = (
  set: (partial: Partial<T> | ((s: T) => Partial<T>)) => void,
  get: () => T,
) => T;

/** A local adjustment mask, as far as an extension reads one: its extension
 *  params by qualified key, which run maskable stages inside it. */
export interface MaskState {
  readonly id: string;
  readonly bag?: Readonly<Record<string, unknown>>;
}

/** Core develop params: opaque here, only ever handed back to core, bar the
 *  masks' extension params. */
export type DevelopParams = Record<string, unknown> & {
  readonly __develop: unique symbol;
  readonly masks: readonly MaskState[];
};

export interface DevelopStoreState {
  photoId: string | null;
  params: DevelopParams;
  previewParams: DevelopParams | null;
  /** Render-only override for the extension param bag, paired with
   *  `previewParams` for the preset hover preview. Holds the preset's
   *  contributed params merged over the live bag. Null when no preview is
   *  active; cleared whenever previewParams is. */
  previewParamBag: Record<string, unknown> | null;
  /** Extension stage params by qualified key. Values are whatever the owning
   *  stage wrote and come back from sidecar JSON — a runtime boundary. */
  paramBag: Record<string, unknown>;
  /** The source the last frame was drawn from: its size as the renderer holds
   *  it, the decoded frame's size before the upload cap, and whether it is the
   *  live float decode (the one readSourceSample has a sample of). */
  sourceSize: { width: number; height: number; fullWidth: number; fullHeight: number; native: boolean };
  setDynParam(key: string, value: unknown): void;
  /** Recomputed by core after every settled render; its identity changing is
   *  the "frame changed" signal. */
  histogram: object | null;
  setDynParams(patch: Record<string, unknown>): void;
  /** Merges into a mask's bag; an undefined value deletes its key. */
  updateMaskBag(maskId: string, patch: Record<string, unknown>): void;
  commitEdit(label: string): Promise<void>;
}

export interface ExifData {
  iso?: number;
  cameraMake?: string;
  cameraModel?: string;
}

export interface CatalogPhoto {
  id: string;
  mimeType: string;
  exif: ExifData;
}

export interface CatalogStoreState {
  photos: CatalogPhoto[];
}

/** api.develop.readSourceSample's answer (core src/rendering/source-sample.ts). */
export interface SourceSample {
  /** RGBA, rows top-down, linear Rec.709 as decoded: white balance applied,
   *  before the baseline tone and before any edit. Alpha is 1. */
  data: Float32Array;
  width: number;
  height: number;
  /** Where the sample sits in the decoded frame, in that frame's pixels. */
  x: number;
  y: number;
  /** The decoded frame's size. */
  sourceWidth: number;
  sourceHeight: number;
}

/** One field in an extension's settings dialogue. */
export type SettingsField =
  | {
      key: string;
      label: string;
      hint?: string;
      type: "boolean";
      default: boolean;
    }
  | {
      key: string;
      label: string;
      hint?: string;
      type: "number";
      default: number;
      min?: number;
      max?: number;
      step?: number;
    }
  | {
      key: string;
      label: string;
      hint?: string;
      type: "string";
      default: string;
      placeholder?: string;
    }
  | {
      key: string;
      label: string;
      hint?: string;
      type: "select";
      default: string;
      options: { value: string; label: string }[];
    };

/** Declarative settings, shown as the extension's section in Preferences,
 *  Extensions. Values are persisted per extension and read back with
 *  api.settings.get(). */
export interface SettingsContribution {
  /** Section title; defaults to the extension's name. */
  title?: string;
  fields: SettingsField[];
  /** Sort position within the Extensions group (lower = higher up). Default 100. */
  order?: number;
  /** Extra synonyms that match this section in the Preferences search. */
  keywords?: string[];
}

export interface OverlayRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface DevelopOverlayState {
  rect: OverlayRect | null;
  /** Where the full image sits; extends past the frame when zoomed. Null until
   *  the first layout. */
  imageRect: OverlayRect | null;
  nonce: number;
}

export type GlslType = "float" | "int" | "bool" | "vec2" | "vec3" | "vec4" | "sampler2D";

export interface UniformDeclaration {
  key: string;
  glslType: GlslType;
  default: number | number[] | boolean;
  range?: { min: number; max: number; step?: number };
  label?: string;
}

export interface PassDrawCount {
  key: string;
  max: number;
}

export interface StagePass {
  glsl: string;
  helpers?: string;
  iterations?: number | PassDrawCount;
  uniforms?: UniformDeclaration[];
}

export interface InterStageVariable {
  name: string;
  glslType: "float" | "vec2" | "vec3" | "vec4";
  producer?: string;
}

export interface StageSpace {
  encoding: "linear" | "perceptual";
  primaries?: "rec709" | "rec2020";
}

export type ProcessingPhase =
  | "geometry"
  | "decode"
  | "noise-reduction"
  | "scene-linear"
  | "tone-map"
  | "display-adjust"
  | "effects"
  | "output-encode";

export interface ProcessingStageContribution {
  id: string;
  name: string;
  phase: ProcessingPhase;
  priority?: number;
  glsl: string;
  helpers?: string;
  uniforms: UniformDeclaration[];
  passes?: StagePass[];
  produces?: InterStageVariable[];
  consumes?: string[];
  presetScope?: "global" | "per-image";
  space?: StageSpace;
  reads?: "source" | "current";
  /** Ids of the stages this one runs after, even against priority: a soft
   *  dependency inside the phase. An id that isn't registered, or sits in
   *  another phase, is ignored. Older builds ignore it. */
  after?: string[];
  /** Runs the stage again inside each mask whose bag holds its keys, with that
   *  mask's values and its own passes, blended by its coverage (core 3.1.0,
   *  process version 2 photos). */
  mask?: { maskable: true };
}

export interface PanelContribution {
  id: string;
  title: string;
  component: ComponentType;
  /** Sort position within the panel's slot (lower = higher up). Default 100. */
  order?: number;
  defaultDock?: {
    module: "library" | "develop";
    direction: "left" | "right" | "bottom";
    order?: number;
    width?: number;
    height?: number;
  };
  /** The modules the panel may be docked in; omitted, every module (Safelight 3.2.8). */
  modules?: readonly string[];
  onReset?: () => void;
  /** Offers the panel in a mask's Adjust tab: each mask that adds it renders
   *  `component`, which edits that mask's values through useParamScope. `owns`
   *  lists every qualified key it writes, seeded on add and cleared on remove. */
  mask?: { component: ComponentType; order?: number; owns: readonly string[] };
}

/** The params a panel edits: the photo's bag, or one mask's (maskId set).
 *  Reads see the store as it is now, not as the render was handed it. */
export interface ParamScope {
  maskId: string | null;
  getParam(key: string): unknown;
  /** The stored values by qualified key, without defaults. */
  getParams(): Readonly<Record<string, unknown>>;
  setParams(patch: Record<string, unknown>): void;
  commit(label: string): void;
}

export interface SlotContribution {
  id: string;
  slot: "develop-canvas-overlay" | "develop-toolbar";
  component: ComponentType;
  order?: number;
}

export interface SliderProps {
  label: string;
  /** Accessible name when `label` is intentionally empty (e.g. compact colour-
   *  wheel / grid-size sliders that show no visible label). */
  ariaLabel?: string;
  value: number;
  onChange(value: number): void;
  onCommit?(): void;
  min?: number;
  max?: number;
  step?: number;
  /** Double-clicking the track resets to this. */
  defaultValue?: number;
  /** Hide the editable numeric field. */
  hideValue?: boolean;
  /** Narrow label + value, for tight columns (e.g. colour wheels). */
  compact?: boolean;
  /** Fired with `true` when a drag is held with Alt or Ctrl down (and `false`
   *  when that ends), for Lightroom-style "show me the effect" previews. The
   *  modifier state is tracked live, so toggling Alt/Ctrl mid-drag re-fires. */
  onModifierPreview?: (active: boolean) => void;
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md";
  active?: boolean;
  full?: boolean;
}

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps {
  value: string;
  onChange(value: string): void;
  options?: SelectOption[];
  placeholder?: string;
  disabled?: boolean;
  ariaLabel?: string;
  title?: string;
}

export interface SegmentedOption {
  value: string;
  label: ReactNode;
  title?: string;
}

export interface SegmentedControlProps {
  value: string;
  onChange(value: string): void;
  options: SegmentedOption[];
  size?: "sm" | "md";
}

export interface ToggleProps {
  checked: boolean;
  onChange(checked: boolean): void;
  label?: ReactNode;
  ariaLabel?: string;
}

export interface RowProps {
  children?: ReactNode;
  gap?: number;
  align?: CSSProperties["alignItems"];
  justify?: CSSProperties["justifyContent"];
  wrap?: boolean;
  style?: CSSProperties;
}

export interface StackProps {
  children?: ReactNode;
  gap?: number;
  style?: CSSProperties;
}

export interface BadgeProps {
  children: ReactNode;
  /** Explicit background colour; defaults to a neutral surface chip. */
  color?: string;
}

export interface UiKit {
  Button: ComponentType<ButtonProps>;
  Badge: ComponentType<BadgeProps>;
  Select: ComponentType<SelectProps>;
  SegmentedControl: ComponentType<SegmentedControlProps>;
  Toggle: ComponentType<ToggleProps>;
  Row: ComponentType<RowProps>;
  Stack: ComponentType<StackProps>;
  tokens: Readonly<
    Record<"surface0" | "surface2" | "border" | "textPrimary" | "textSecondary" | "textMuted" | "accent", string>
  >;
}

export interface CaptureOptions {
  asShown?: boolean;
  paramBag?: Record<string, unknown>;
}

export interface SafelightAPI {
  version: 1;
  extensionId: string;
  react: typeof import("react");
  registerProcessingStage(c: ProcessingStageContribution): void;
  unregisterProcessingStage(id: string): void;
  registerPanel(c: PanelContribution): void;
  registerSlot(c: SlotContribution): void;
  unregisterSlot(id: string): void;
  registerSettings(c: SettingsContribution): void;
  settings: {
    get<T>(key: string, fallback: T): T;
    set(key: string, value: unknown): void;
    /** Fires when any of this extension's settings change (any window). */
    onChange(cb: (key: string, value: unknown) => void): () => void;
  };
  components: {
    Slider: ComponentType<SliderProps>;
  };
  ui: UiKit;
  stores: {
    create<T>(init: StateCreator<T>): StoreApi<T>;
    useDevelopStore: StoreApi<DevelopStoreState>;
    useCatalogStore: StoreApi<CatalogStoreState>;
  };
  cursors: {
    resolve(token: string): string;
  };
  develop: {
    useDevelopOverlay(): DevelopOverlayState;
    captureFrame(params: DevelopParams, options?: CaptureOptions): Promise<ImageBitmap>;
    /** The frame is a JPEG by default; `lossless: true` returns it from a PNG so every channel byte the pipeline wrote survives (core 3.0.1), and is null where only the grid's camera preview could stand in. */
    renderPhotoFrame(
      photoId: string,
      params: DevelopParams,
      paramBag?: Record<string, unknown>,
      options?: { lossless?: boolean },
    ): Promise<ImageBitmap | null>;
    /** The mask's scope inside a mask's Adjust tab, the photo's anywhere else. */
    useParamScope(): ParamScope;
    /** The native-resolution centre of the open RAW's decode, or null (no photo,
     *  between photos, a bitmap, a preview). Undefined on builds before the hook. */
    readSourceSample?(): Promise<SourceSample | null>;
  };
}

export interface ExtensionModule {
  activate(api: SafelightAPI): void;
  deactivate?(): void;
}
