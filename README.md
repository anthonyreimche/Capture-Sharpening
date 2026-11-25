# Capture Sharpening for Safelight

A port of [darktable](https://www.darktable.org/)'s **capture sharpen**, itself a
port of Ingo Weyrich's capture sharpening in RawTherapee: Richardson-Lucy
deconvolution of the luminance right after decode, with a Gaussian radius that
is measured from each photo, a blend mask that keeps noise, clipped and
near-black pixels out, and a corner boost for lenses that are softer at the
edges. It undoes the blur of the anti-aliasing filter, the lens and the
demosaicer. It is not the edge-contrast sharpening of the Detail panel, and
the two stack.

RAW photos get it as they are decoded, with no edit on the photo; JPEGs and
other rendered files never do. **Preferences ▸ Extensions ▸ Capture
Sharpening ▸ Sharpen RAW photos automatically** turns that off for photos you
have not touched.

Requires the Safelight release that carries `uSourceSize` for pass programs and
`api.develop.readSourceSample()` (see `minAppVersion` in `safelight.json`).

## Controls

- **Capture sharpening** — on or off for this photo.
- **Iterations** (1–25, 8) — more is stronger; 8 is right for most photos.
- **Radius** (0.3–1.5) — the Gaussian σ in sensor pixels. Measured from the
  photo when it opens ("auto"); 0.5 stands in when it can't be ("default").
  Typical values are 0.5 to 0.8. Raising it well above the measured value
  makes halos.
- **Contrast sensitivity** (0–1) — how much local contrast a pixel needs to be
  sharpened. Set from the ISO when the photo opens; raise it on noisy photos,
  lower it for cleaner shadows. Hold Alt (or Ctrl) while dragging to see the
  mask.
- **Corner boost** (0–1.5) and **Sharp centre** (0–1) — a larger radius toward
  the corners, starting past the sharp centre. Hold Alt while dragging to see
  the radius map.
- **Auto** — measure Radius and Contrast sensitivity again.

## What it does differently from darktable

- It sees the decoded photo after Safelight's baseline tone, not the camera's
  raw colour, and tests clipping on the decoded channels (there is no CFA
  here).
- The radius is measured from the decoded green channel of the centre of the
  photo. Green sites keep their own sample, so the measure is close; it errs
  towards a larger radius, the safe side.
- The iteration runs on every pixel and the mask mixes at the end, so a masked
  pixel never darkens the edge of an unmasked one.
- In the Develop preview the photo is capped at the Develop render resolution,
  so the radius is scaled to it; a full-size export runs at native resolution
  and is the truth. A 1:1 preview needs a render resolution at or above the
  sensor's long edge.
- On a photo the Develop preview serves from Safelight's RAW cache, the radius
  acts in the cache's pixels, about twice the export's radius for a 24 MP
  sensor, and no measurement happens on that path: Radius keeps its default or
  its stored value, Contrast sensitivity comes from the ISO, and Auto waits for
  the full decode. A fresh decode and a full-size export are correct. A core
  change to carry the sensor size and a sample through the cache is pending.
- Photos edited before the current processing (process version 1) with noise
  reduction above 0 don't show the effect; use **Update processing** first.

## Working with other extensions

- **Lens Correction** 1.1.x and earlier run their chromatic-aberration pass
  after capture sharpening and discard it whenever a lens profile or the manual
  slider corrects chromatic aberration. Update Lens Correction.
- **Advanced Denoise**: its Luminance Amount mixes in the source's denoised
  luminance, which proportionally undoes the sharpening.

## Licence

GPL-3.0-or-later. Capture sharpening © Ingo Weyrich and the RawTherapee
developers; the darktable port © the darktable developers; this port
© Anthony Reimche. See `test/reference/` for the sources followed.
