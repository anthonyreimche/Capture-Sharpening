// @vitest-environment jsdom
// Capture Sharpening in the interface's language (Safelight 3.2.11, #326). Its
// text is keyed by the English: the panel reads it through api.i18n, and what
// it registers (the panel's title, Preferences ▸ Capture Sharpening) Safelight
// translates under the same keys. Every locale file translates every key the
// extension shows; Undo's step names stay English.

/// <reference types="vite/client" />
import { act, cleanup, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import manifest from "../safelight.json";
import { disposeController, initController } from "../src/controller";
import { activate } from "../src/index";
import { CapturePanel, useRawOnly } from "../src/Panel";
import { KEY } from "../src/params";
import { initRuntime } from "../src/runtime";
import { initStore, store } from "../src/store";
import { fakeApi, type FakeLanguage, type Rig } from "./support/fake-api";

const LOCALES = Object.fromEntries(
  Object.entries(import.meta.glob<Record<string, string>>("../locales/*.json", { eager: true, import: "default" })).map(([path, table]) => [
    path.replace(/^.*\/|\.json$/g, ""),
    table,
  ]),
);
const locale = (code: string): Record<string, string> => LOCALES[code];
const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

afterEach(() => {
  cleanup();
  disposeController();
});

function mount(bag: Record<string, unknown>, mimeType: string, language: FakeLanguage = {}): Rig {
  const rig = fakeApi(bag, [{ id: "p1", mimeType, exif: { iso: 200 } }], undefined, language);
  initRuntime(rig.api);
  initStore();
  initController(rig.api);
  render(rig.api.react.createElement(CapturePanel));
  return rig;
}

/** Every key Capture Sharpening shows: what it registers, and what its panel
 *  asks for on a RAW and a rendered photo, auto and measured, with and
 *  without corner boost. */
function shownKeys(): Set<string> {
  const keys = new Set<string>([manifest.name]);
  const registered = fakeApi();
  activate(registered.api);
  for (const p of registered.panels) keys.add(p.title);
  for (const s of registered.settingsSections) {
    if (s.title) keys.add(s.title);
    for (const f of s.fields) {
      keys.add(f.label);
      if (f.hint) keys.add(f.hint);
    }
  }
  disposeController();

  const raw = mount({}, "image/x-nikon-nef");
  act(() => store().getState().setEstimate({ radius: 0.62, sensitivity: 0.28, measured: true }));
  fireEvent.change(screen.getByLabelText("Corner boost"), { target: { value: "0.5" } });
  for (const k of raw.asked) keys.add(k);
  cleanup();
  disposeController();

  const rendered = mount({}, "image/jpeg");
  act(() => store().getState().setPhoto("p1", false));
  renderHook(() => useRawOnly());
  for (const k of rendered.asked) keys.add(k);
  return keys;
}

describe("Capture Sharpening in other languages", () => {
  it("declares the languages it ships, and needs the Safelight that reads them", () => {
    expect([...manifest.languages.available].sort()).toEqual(Object.keys(LOCALES).sort());
    expect(manifest.minAppVersion).toBe("3.2.11");
  });

  it("translates every key it shows, in every language, with the same placeholders", () => {
    const keys = [...shownKeys()].sort();
    for (const code of manifest.languages.available) {
      const table = locale(code);
      expect(keys.filter((k) => !(k in table)), `${code} is missing`).toEqual([]);
      expect(Object.keys(table).filter((k) => !keys.includes(k)), `${code} has unused`).toEqual([]);
      for (const k of keys) expect(placeholders(table[k]), `${code} ${k}`).toEqual(placeholders(k));
    }
  });

  it("labels its sliders, Auto and the badge in the language in use, and keeps Undo's step names in English", () => {
    const fr = locale("fr");
    const rig = mount({}, "image/x-nikon-nef", { language: "fr", messages: fr });
    expect(screen.getByLabelText(fr.Radius)).toBeTruthy();
    expect(screen.queryByLabelText("Contrast sensitivity")).toBeNull();
    expect(screen.getByText(fr.Auto)).toBeTruthy();
    const badge = screen.getByTestId("badge");
    expect(badge.textContent).toBe(fr.default);
    expect(badge.closest("[title]")?.getAttribute("title")).toBe(
      `${fr["{control}: default."].replace("{control}", fr.Radius)} ${fr["{control}: auto."].replace("{control}", fr["Contrast sensitivity"])}`,
    );
    const radius = screen.getByLabelText(fr.Radius);
    fireEvent.change(radius, { target: { value: "0.8" } });
    fireEvent.mouseUp(radius);
    expect(rig.commits).toEqual(["Capture sharpening Radius"]);
    expect(rig.develop.getState().paramBag[KEY.auto]).toBe(0);
  });

  it("gives the RAW-only reason in the language in use", () => {
    const de = locale("de");
    mount({}, "image/jpeg", { language: "de", messages: de });
    act(() => store().getState().setPhoto("p1", false));
    expect(renderHook(() => useRawOnly()).result.current).toBe(de["Capture sharpening applies to RAW photos only."]);
  });
});
