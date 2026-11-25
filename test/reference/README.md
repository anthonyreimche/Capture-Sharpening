# darktable sources this port follows

Fetched 2026-10-24 from https://github.com/darktable-org/darktable (master):

- `capture.c` — `src/iop/demosaicing/capture.c`: the algorithm (mask, kernels, Richardson-Lucy, auto radius, auto threshold).
- `capture.cl` — `data/kernels/capture.cl`: its OpenCL twin.
- `demosaic.c` — `src/iop/demosaic.c`: parameter ranges, defaults and the auto-tune rule.

All three are GPL-3.0-or-later, © the darktable developers; the capture sharpening algorithm is Ingo Weyrich's (RawTherapee).
