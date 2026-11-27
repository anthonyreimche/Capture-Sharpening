function e(e) {
	let t = new Float32Array(e.width * e.height);
	for (let n = 0; n < t.length; n++) t[n] = e.data[n * 4 + 1];
	return {
		width: e.width,
		height: e.height,
		data: t
	};
}
function t(e) {
	let { width: t, height: n, data: r } = e, i = 1;
	for (let e = 4; e < n - 4; e++) for (let n = 5; n < t - 4; n++) {
		let a = e * t + n, o = r[a];
		if (o <= .005) continue;
		let s = r[a + t - 1], c = r[a + t + 1], l = Math.max(r[a - t - 1], r[a - t + 1], c) >= .9, u = Math.max(o, s);
		if (s > .005 && u > .01) {
			let e = Math.min(o, s);
			u > i * e && ((u === o ? l : Math.max(r[a - 2], o, r[a + 2 * t - 2], r[a + 2 * t]) >= .9) || (i = u / e));
		}
		let d = Math.max(o, c);
		if (c > .005 && d > .01) {
			let e = Math.min(o, c);
			d > i * e && ((d === o ? l : Math.max(o, r[a + 2], r[a + 2 * t], r[a + 2 * t + 2]) >= .9) || (i = d / e));
		}
	}
	return i;
}
function n(n, r) {
	let i = {
		radius: .5,
		measured: !1
	};
	if (!n || n.width < 1e3 || n.height < 1e3) return i;
	let a = t(e(n));
	if (a <= 1) return i;
	let o = Math.sqrt(1 / Math.log(a)) + (r ? .2 : 0);
	return Number.isFinite(o) ? {
		radius: Math.min(1.5, Math.max(0, o)),
		measured: !0
	} : i;
}
function r(e) {
	let t = .32 - .012 * (600 - Math.min(1e3, Math.max(100, typeof e == "number" && Number.isFinite(e) ? e : 600))) / 100;
	return Math.trunc(Math.fround(t * 100) + 1e-4) / 100;
}
//#endregion
//#region src/params.ts
var i = "capture-sharpening", a = `${i}.mask`, o = `${i}.sharpen`, s = `${i}.view`, c = [
	a,
	o,
	s
], l = "captureSharpeningBlend", u = "captureSharpeningSigma", d = {
	on: `${o}.on`,
	iterations: `${o}.iterations`,
	radius: `${o}.radius`,
	boost: `${o}.boost`,
	center: `${o}.center`,
	auto: `${o}.auto`,
	sensitivity: `${a}.sensitivity`,
	maskOn: `${a}.on`,
	draws: `${o}.draws`,
	maskRadius: `${a}.radius`,
	maskBoost: `${a}.boost`,
	maskCenter: `${a}.center`,
	viewMode: `${s}.mode`
};
d.on, d.iterations, d.radius, d.sensitivity, d.boost, d.center, d.auto, d.maskOn, d.draws, d.maskRadius, d.maskBoost, d.maskCenter;
var f = {
	iterations: {
		min: 1,
		max: 25,
		step: 1
	},
	radius: {
		min: .3,
		max: 1.5,
		step: .01
	},
	sensitivity: {
		min: 0,
		max: 1,
		step: .01
	},
	boost: {
		min: 0,
		max: 1.5,
		step: .01
	},
	center: {
		min: 0,
		max: 1,
		step: .01
	}
}, p = .5, m = .32, h = 2 * f.iterations.max;
function g(e) {
	return {
		on: e,
		iterations: 8,
		radius: p,
		sensitivity: m,
		boost: 0,
		center: 0,
		auto: !0
	};
}
function _(e, t, n) {
	if (typeof e != "number" || !Number.isFinite(e)) return n;
	let r = Math.min(t.max, Math.max(t.min, e));
	return t.step === 1 ? Math.round(r) : r;
}
function v(e, t) {
	return typeof e == "number" && Number.isFinite(e) ? e > .5 : t;
}
function y(e, t) {
	let n = g(t);
	return {
		on: v(e[d.on], n.on),
		iterations: _(e[d.iterations], f.iterations, n.iterations),
		radius: _(e[d.radius], f.radius, n.radius),
		sensitivity: _(e[d.sensitivity], f.sensitivity, n.sensitivity),
		boost: _(e[d.boost], f.boost, n.boost),
		center: _(e[d.center], f.center, n.center),
		auto: v(e[d.auto], n.auto)
	};
}
function b(e) {
	return {
		[d.on]: +!!e.on,
		[d.iterations]: e.iterations,
		[d.radius]: e.radius,
		[d.sensitivity]: e.sensitivity,
		[d.boost]: e.boost,
		[d.center]: e.center,
		[d.auto]: +!!e.auto
	};
}
function x(e) {
	return {
		[d.maskOn]: +!!e.on,
		[d.draws]: e.on ? 2 * e.iterations : 0,
		[d.maskRadius]: e.radius,
		[d.maskBoost]: e.boost,
		[d.maskCenter]: e.center
	};
}
function S(e) {
	return {
		...b(e),
		...x(e)
	};
}
function ee(e, t) {
	let n = x(y(e, t)), r = x(g(t)), i = {};
	for (let [t, a] of Object.entries(n)) {
		let n = e[t];
		(typeof n == "number" && Number.isFinite(n) ? n : r[t]) !== a && (i[t] = a);
	}
	return Object.keys(i).length > 0 ? i : null;
}
function te(e, t) {
	let n = _(e, f.radius, p), r = _(t, f.sensitivity, m);
	return {
		[d.radius]: n,
		[d.maskRadius]: n,
		[d.sensitivity]: r
	};
}
function C(e) {
	return {
		on: +!!e,
		draws: e ? 16 : 0
	};
}
function ne(e) {
	return typeof e == "string" && e.startsWith("image/x-");
}
function re(e) {
	return e === "image/x-fuji-raf";
}
//#endregion
//#region src/model.ts
var w = .001, ie = .9, ae = .66, T = 2.55, oe = .001, se = 152587890625e-16, ce = 6.25, le = 20.25, E = [
	.212671,
	.71516,
	.072169
];
(() => {
	let e = [];
	for (let t = -2; t <= 2; t++) {
		let n = Math.abs(t) === 2 ? 1 : 2;
		for (let r = -n; r <= n; r++) e.push([r, t]);
	}
	return e;
})();
var ue = (() => {
	let e = [];
	for (let t = -6; t <= 6; t++) e.push(Math.exp(-(t * t) / 8));
	let t = e.reduce((e, t) => e + t, 0);
	return e.map((e) => e / t);
})();
//#endregion
//#region src/glsl.ts
function de(e) {
	let t = e.toPrecision(10);
	if (/e/i.test(t)) {
		let [e, n] = t.split(/e/i);
		return `${e.includes(".") ? e : `${e}.0`}e${Number(n)}`;
	}
	return t.includes(".") ? t : `${t}.0`;
}
var D = de, O = `vec3(${D(E[0])}, ${D(E[1])}, ${D(E[2])})`, k = -1e4, A = "< -1000.0", j = `
float csSigmaSource(vec2 uv) {
  vec2 res = 1.0 / uTexel;
  vec2 full = uSourceSize.x > 0.0 ? uSourceSize : res;
  vec2 px = uv * full - 0.5;
  vec2 mid = full * 0.5;
  float mdim = min(mid.x, mid.y);
  float sc = length(px - mid) / mdim;
  float cboost = 1.0 + 8.0 * center * center;
  float corr = cboost * boost * pow(max(0.0, sc - 0.5 - center), 2.0);
  float d = max(0.0, min(min(px.x, px.y), min(full.x - px.x - 1.0, full.y - px.y - 1.0)));
  return min(${D(T)}, (radius + corr) * min(${D(8)}, d) / ${D(8)});
}
float csSigmaPass(vec2 uv) {
  vec2 res = 1.0 / uTexel;
  vec2 full = uSourceSize.x > 0.0 ? uSourceSize : res;
  return max(${D(oe)}, csSigmaSource(uv) * max(res.x, res.y) / max(full.x, full.y));
}
`, M = `
vec3 csTap(vec2 q, int dx, int dy) {
  vec3 s = readPrev((q + vec2(float(dx), float(dy)) + 0.5) * uTexel);
  return vec3(s.x, s.x * s.x, s.y);
}
float csBlendW(int i) { i = i < 0 ? -i : i; return ${ue.slice(6).map((e, t) => ({
	w: e,
	i: t
})).reduceRight((e, { w: t, i: n }) => `(i == ${n} ? ${D(t)} : ${e})`, "0.0")}; }
`, fe = `
{
  float Y = max(0.0, dot(c, ${O}));
  float hot = (!uSrcLinear || max(c.r, max(c.g, c.b)) > ${D(ie)} || Y < ${D(w)}) ? 1.0 : 0.0;
  c = vec3(Y, hot, 0.0);
}`, pe = `
{
  vec2 res = floor(1.0 / uTexel + 0.5);
  vec2 p = floor(vUv * res);
  vec2 q = clamp(p, vec2(2.0), res - 3.0);
  vec3 acc = vec3(0.0);
  for (int dy = -1; dy <= 1; dy++) {
    for (int dx = -2; dx <= 2; dx++) {
      acc += csTap(q, dx, dy);
    }
  }
  for (int dx = -1; dx <= 1; dx++) {
    acc += csTap(q, dx, -2);
    acc += csTap(q, dx, 2);
  }
  float mean = max(acc.x / 21.0, ${D(se)});
  float sd = sqrt(max(0.0, acc.y - acc.x * acc.x / 21.0) / 21.0);
  float t = log(1.0 + sd / sqrt(mean));
  float offset = -2.5 + 60.0 * sensitivity * sensitivity;
  float weight = 1.0 / (1.0 + exp(offset - 200.0 * t));
  bool border = p.x < 2.0 || p.y < 2.0 || p.x > res.x - 3.0 || p.y > res.y - 3.0;
  float mask = (border || acc.z > 0.5) ? 0.0 : 1.0;
  c = vec3(c.x, clamp(mask * 1.01011 * (weight - 0.01), 0.0, 1.0), 0.0);
}`, me = "\n{\n  float acc = 0.0;\n  for (int i = -6; i <= 6; i++) {\n    acc += csBlendW(i) * readPrev(vUv + vec2(float(i), 0.0) * uTexel).y;\n  }\n  c = vec3(c.x, acc, c.y);\n}", he = `
{
  float acc = 0.0;
  for (int i = -6; i <= 6; i++) {
    acc += csBlendW(i) * readPrev(vUv + vec2(0.0, float(i)) * uTexel).y;
  }
  float raw = c.z;
  float w = 1.0 / (1.0 + exp(5.0 - 10.0 * (raw - acc)));
  c = vec3(${D(k)}, clamp(w * raw + (1.0 - w) * acc, 0.0, 1.0), csSigmaSource(vUv));
}`, ge = "\n{\n  lin = lin;\n}", _e = `
{
  float Y = max(0.0, dot(c, ${O}));
  c = vec3(Y, ${D(k)}, Y);
}`;
function N(e, t) {
	return `
      for (int dy = -${e}; dy <= ${e}; dy++) {
        for (int dx = -${e}; dx <= ${e}; dx++) {
          float r2 = float(dx * dx + dy * dy);
          if (r2 <= ${D(t)}) {
            float w = exp(-r2 / (2.0 * s * s));
            vec3 n = readPrev(vUv + vec2(float(dx), float(dy)) * uTexel);
            acc += w * (mul ? n.y : n.z);
            wsum += w;
          }
        }
      }`;
}
var ve = `
{
  if (uSrcLinear) {
    bool mul = (uPassIndex % 2) == 1;
    float s = csSigmaPass(vUv);
    float acc = 0.0;
    float wsum = 0.0;
    if (s < ${D(ae)}) {${N(2, ce)}
    } else {${N(4, le)}
    }
    float blurred = acc / wsum;
    c = mul ? vec3(c.x, ${D(k)}, c.z * blurred) : vec3(c.x, c.x / max(blurred, ${D(w)}), c.z);
  }
}`, ye = `
if (on > 0.5 && stageResult.y ${A} && isv_${l} > 0.0) {
  float Y = stageResult.x;
  float Yn = mix(Y, stageResult.z, clamp(isv_${l}, 0.0, 1.0));
  lin *= Yn / max(Y, ${D(w)});
}`, be = `
if (mode == 1) {
  c = vec3(isv_${l});
} else if (mode == 2) {
  c = vec3(isv_${u} / ${D(T)});
}`, P = (e, t, n, r) => ({
	key: e,
	glslType: "float",
	default: t,
	...n ? { range: { ...n } } : {},
	...r ? { label: r } : {}
}), F = (e, t, n, r) => ({
	...P(e, t, n, r),
	glslType: "int"
}), I = {
	key: "on",
	max: 1
};
function xe(e) {
	let t = P("on", C(e).on), n = P("sensitivity", m, f.sensitivity, "Contrast sensitivity"), r = P("radius", p), i = P("boost", 0), o = P("center", 0);
	return {
		id: a,
		name: "Capture Sharpening mask",
		phase: "decode",
		priority: 10,
		uniforms: [
			t,
			n,
			r,
			i,
			o
		],
		passes: [
			{
				glsl: fe,
				iterations: I
			},
			{
				glsl: pe,
				helpers: M,
				iterations: I,
				uniforms: [n]
			},
			{
				glsl: me,
				helpers: M,
				iterations: I
			},
			{
				glsl: he,
				helpers: M + j,
				iterations: I,
				uniforms: [
					r,
					i,
					o
				]
			}
		],
		glsl: ge,
		produces: [{
			name: l,
			glslType: "float",
			producer: `on > 0.5 && stageResult.x ${A} ? clamp(stageResult.y, 0.0, 1.0) : 0.0`
		}, {
			name: u,
			glslType: "float",
			producer: `on > 0.5 && stageResult.x ${A} ? stageResult.z : 0.0`
		}],
		presetScope: "global"
	};
}
function Se(e) {
	let t = C(e), n = P("on", t.on), r = F("iterations", 8, f.iterations, "Iterations"), i = P("radius", p, f.radius, "Radius"), s = P("boost", 0, f.boost, "Corner boost"), c = P("center", 0, f.center, "Sharp centre"), u = P("auto", 1), d = F("draws", t.draws);
	return {
		id: o,
		name: "Capture Sharpening",
		phase: "decode",
		priority: 11,
		after: [a],
		uniforms: [
			n,
			r,
			i,
			s,
			c,
			u,
			d
		],
		passes: [{
			glsl: _e,
			iterations: I
		}, {
			glsl: ve,
			helpers: j,
			iterations: {
				key: "draws",
				max: h
			},
			uniforms: [
				i,
				s,
				c
			]
		}],
		glsl: ye,
		consumes: [l],
		presetScope: "global"
	};
}
function Ce() {
	return {
		id: s,
		name: "Capture Sharpening view",
		phase: "output-encode",
		priority: 1e5,
		space: {
			encoding: "perceptual",
			primaries: "rec709"
		},
		glsl: be,
		uniforms: [{
			key: "mode",
			glslType: "int",
			default: 0
		}],
		consumes: [l, u],
		presetScope: "per-image"
	};
}
function we(e) {
	return [
		xe(e),
		Se(e),
		Ce()
	];
}
//#endregion
//#region src/runtime.ts
var L = null;
function Te(e) {
	L = e;
}
function R() {
	if (!L) throw Error("[capture-sharpening] api() called before activate()");
	return L;
}
function z(e, t, ...n) {
	return R().react.createElement(e, t, ...n);
}
//#endregion
//#region src/store.ts
var B = null;
function Ee() {
	B = R().stores.create((e) => ({
		photoId: null,
		isRaw: !1,
		estimate: null,
		view: 0,
		busy: !1,
		settingsVersion: 0,
		setPhoto: (t, n) => e({
			photoId: t,
			isRaw: n,
			estimate: null,
			view: 0
		}),
		setEstimate: (t) => e({ estimate: t }),
		setView: (t) => e({ view: t }),
		setBusy: (t) => e({ busy: t }),
		bumpSettings: () => e((e) => ({ settingsVersion: e.settingsVersion + 1 }))
	}));
}
function V() {
	if (!B) throw Error("[capture-sharpening] store() called before activate()");
	return B;
}
//#endregion
//#region src/controller.ts
var H, U = null, W = null, G = 0, K = /* @__PURE__ */ new Map();
function q() {
	return H.settings.get("autoApply", !0);
}
function J() {
	for (let e of we(q())) H.registerProcessingStage(e);
}
function De(e) {
	H = e, J(), U = H.stores.useDevelopStore.subscribe((e, t) => {
		if (e.photoId !== t.photoId) {
			X(e), $();
			return;
		}
		e.sourceSize.native !== t.sourceSize.native && $(), e.paramBag !== t.paramBag && X(e);
	}), W = H.settings.onChange((e) => {
		e === "autoApply" && (J(), X(H.stores.useDevelopStore.getState()), V().getState().bumpSettings());
	}), $();
}
function Oe() {
	if (U?.(), U = null, W?.(), W = null, G++, K.clear(), H) for (let e of c) H.unregisterProcessingStage(e);
}
function Y() {
	let e = H.stores.useDevelopStore.getState().photoId;
	return e ? H.stores.useCatalogStore.getState().photos.find((t) => t.id === e) ?? null : null;
}
function X(e) {
	let t = ee(e.paramBag, q());
	t && e.setDynParams(t);
	let n = e.photoId ? K.get(e.photoId) : void 0;
	n && Z(e.photoId, n);
}
function Z(e, t) {
	let n = H.stores.useDevelopStore.getState();
	if (n.photoId !== e) return;
	V().getState().setEstimate(t);
	let r = y(n.paramBag, q());
	r.auto && (r.radius !== t.radius || r.sensitivity !== t.sensitivity) && n.setDynParams(te(t.radius, t.sensitivity));
}
async function Q(e, t) {
	let i = ++G, a = H.develop.readSourceSample ? await H.develop.readSourceSample() : null;
	if (i !== G || H.stores.useDevelopStore.getState().photoId !== e) return null;
	let o = n(a, re(t.mimeType)), s = Math.min(f.radius.max, Math.max(f.radius.min, o.radius));
	return o.measured || console.warn(`[capture-sharpening] no native sample to measure ${e}; the default radius stands`), {
		radius: s,
		sensitivity: r(t.exif?.iso),
		measured: o.measured
	};
}
async function $() {
	let e = H.stores.useDevelopStore.getState(), t = Y(), n = t ? ne(t.mimeType) : !1, i = V().getState();
	if ((i.photoId !== e.photoId || i.isRaw !== n) && i.setPhoto(e.photoId, n), !e.photoId || !t || !n) return;
	let a = y(e.paramBag, q());
	if (!a.auto) return;
	let o = K.get(e.photoId);
	if (o) {
		Z(e.photoId, o);
		return;
	}
	if (!e.sourceSize.native) {
		let n = r(t.exif?.iso);
		a.sensitivity !== n && e.setDynParams({ [d.sensitivity]: n });
		return;
	}
	let s = await Q(e.photoId, t);
	s && (s.measured && K.set(e.photoId, s), Z(e.photoId, s));
}
async function ke() {
	let e = H.stores.useDevelopStore.getState(), t = Y();
	if (!e.photoId || !t || !e.sourceSize.native) return;
	let n = e.photoId;
	V().getState().setBusy(!0);
	try {
		let e = await Q(n, t);
		if (!e) return;
		e.measured && K.set(n, e), V().getState().setEstimate(e);
		let r = H.stores.useDevelopStore.getState();
		r.setDynParams(S({
			...y(r.paramBag, q()),
			radius: e.radius,
			sensitivity: e.sensitivity,
			auto: !0
		})), r.commitEdit("Auto capture sharpening");
	} finally {
		V().getState().setBusy(!1);
	}
}
function Ae() {
	let e = H.stores.useDevelopStore.getState(), t = {
		...S(g(q())),
		[d.on]: void 0,
		[d.maskOn]: void 0,
		[d.draws]: void 0
	};
	e.setDynParams(t), e.commitEdit("Capture sharpening reset");
}
//#endregion
//#region src/schedule.ts
function je(e, t) {
	let n = !1, r = !1, i = !1, a = null, o = -Infinity, s = () => {
		a = null, !n && (r = !0, o = Date.now(), e().catch(() => void 0).finally(() => {
			r = !1, i && !n && (i = !1, c());
		}));
	}, c = () => {
		if (!n) {
			if (r) {
				i = !0;
				return;
			}
			a === null && (a = setTimeout(s, Math.max(0, t - (Date.now() - o))));
		}
	};
	return {
		request: c,
		stop() {
			n = !0, i = !1, a !== null && clearTimeout(a), a = null;
		}
	};
}
var Me = `${i}.`;
function Ne(e, t) {
	let n = {};
	for (let [t, r] of Object.entries(e)) t.startsWith(Me) && (n[t] = r);
	return {
		...n,
		[d.viewMode]: t
	};
}
function Pe(e) {
	let t = e.previewParamBag ?? e.paramBag, n = [];
	for (let [e, r] of Object.entries(t)) e.startsWith(Me) && e !== d.viewMode && n.push([e, r]);
	return n.sort(([e], [t]) => e < t ? -1 : +(e > t)), JSON.stringify([e.photoId, n]);
}
function Fe() {
	let { useEffect: e, useRef: t, useState: n } = R().react, r = V()((e) => e.view), i = R().develop.useDevelopOverlay(), a = R().stores.useDevelopStore, o = a((e) => r ? Pe(e) : ""), s = t(null), c = t(null), l = t(i.nonce), u = t(null), [d, f] = n(null);
	l.current = i.nonce, e(() => {
		if (!r) {
			u.current?.close(), u.current = null, f(null);
			return;
		}
		let e = !0, t = je(async () => {
			let t = l.current, n = a.getState(), i = await R().develop.captureFrame(n.previewParams ?? n.params, {
				asShown: !0,
				paramBag: Ne(n.previewParamBag ?? n.paramBag, r)
			});
			if (!e) {
				i.close();
				return;
			}
			u.current?.close(), u.current = i, f({
				bitmap: i,
				nonce: t,
				view: r
			});
		}, 150);
		return c.current = t, t.request(), () => {
			e = !1, t.stop(), c.current = null;
		};
	}, [r]), e(() => {
		c.current?.request();
	}, [o, i.nonce]), e(() => () => {
		u.current?.close(), u.current = null;
	}, []);
	let p = r !== 0 && d !== null && d.view === r && d.nonce === i.nonce && i.rect !== null;
	return e(() => {
		let e = s.current;
		e && d && p && (e.width = d.bitmap.width, e.height = d.bitmap.height, e.getContext("2d")?.drawImage(d.bitmap, 0, 0));
	}, [d, p]), !p || !i.rect ? null : z("canvas", {
		ref: s,
		"data-testid": "capture-view",
		style: {
			position: "absolute",
			left: i.rect.x,
			top: i.rect.y,
			width: i.rect.w,
			height: i.rect.h,
			pointerEvents: "none"
		}
	});
}
//#endregion
//#region src/Panel.ts
var Ie = "Capture sharpening applies to RAW photos only.", Le = "Needs the photo's full decode", Re = "Typical 0.5 to 0.8. Raising it well above the measured value makes halos.", ze = [
	{
		key: "iterations",
		label: "Iterations",
		...f.iterations,
		defaultValue: 8
	},
	{
		key: "radius",
		label: "Radius",
		...f.radius,
		defaultValue: .5,
		clearsAuto: !0
	},
	{
		key: "sensitivity",
		label: "Contrast sensitivity",
		...f.sensitivity,
		defaultValue: .32,
		clearsAuto: !0,
		view: 1
	},
	{
		key: "boost",
		label: "Corner boost",
		...f.boost,
		defaultValue: 0,
		view: 2
	},
	{
		key: "center",
		label: "Sharp centre",
		...f.center,
		defaultValue: 0,
		view: 2,
		needsBoost: !0
	}
], Be = {
	display: "grid",
	gridTemplateColumns: "1fr auto",
	alignItems: "center",
	gap: "4px"
};
function Ve() {
	let e = R(), t = e.components.Slider, { Button: n, Toggle: r, Row: i, Stack: a, Badge: o } = e.ui, s = e.stores.useDevelopStore, c = s((e) => e.paramBag), l = s((e) => e.sourceSize.native), u = V()((e) => e.isRaw), f = V()((e) => e.estimate), p = V()((e) => e.busy);
	V()((e) => e.settingsVersion);
	let m = y(c, q()), h = (e) => s.getState().setDynParams(S(e)), g = (e) => void s.getState().commitEdit(e), _ = () => y(s.getState().paramBag, q()), v = (e) => f?.measured === !0 || typeof c[d[e.key]] == "number", b = (e) => m.auto && e.clearsAuto ? z(o, {
		key: `${e.key}-badge`,
		children: v(e) ? "auto" : "default"
	}) : null, x = z("div", {
		"data-testid": "capture-controls",
		style: {
			display: "flex",
			flexDirection: "column",
			gap: "1px",
			pointerEvents: u ? "auto" : "none",
			opacity: u ? 1 : .5
		}
	}, z(i, {
		gap: 8,
		style: { marginBottom: "4px" }
	}, z(r, {
		checked: m.on,
		label: "Capture sharpening",
		onChange: (e) => {
			h({
				..._(),
				on: e
			}), g(e ? "Capture sharpening on" : "Capture sharpening off");
		}
	}), z(n, {
		size: "sm",
		disabled: p || !u || !l,
		title: u && !l ? Le : void 0,
		style: { marginLeft: "auto" },
		onClick: () => void ke()
	}, "Auto")), ...ze.filter((e) => !e.needsBoost || m.boost > 0).map((e) => {
		let n = z(t, {
			key: e.key,
			label: e.label,
			value: m[e.key],
			min: e.min,
			max: e.max,
			step: e.step,
			defaultValue: e.defaultValue,
			onChange: (t) => h({
				..._(),
				[e.key]: t,
				...e.clearsAuto ? { auto: !1 } : {}
			}),
			onCommit: () => g(`Capture sharpening ${e.label}`),
			onModifierPreview: e.view ? (t) => V().getState().setView(t ? e.view : 0) : void 0
		});
		return e.clearsAuto ? z("div", {
			key: `${e.key}-row`,
			style: Be,
			title: e.key === "radius" ? Re : void 0
		}, n, b(e)) : n;
	}));
	return z(a, {
		gap: 6,
		style: { padding: "6px 8px 8px" }
	}, z("div", { title: u ? void 0 : Ie }, x));
}
//#endregion
//#region src/index.ts
var He = `${i}.panel`, Ue = `${i}.overlay`;
function We(e) {
	Te(e), Ee(), e.registerSettings({
		title: "Capture Sharpening",
		keywords: [
			"capture",
			"sharpening",
			"deconvolution",
			"raw"
		],
		fields: [{
			key: "autoApply",
			label: "Sharpen RAW photos automatically",
			hint: "New RAW photos start with capture sharpening on, with a radius measured from the photo. Rendered files (JPEG, TIFF, HEIF) are never sharpened.",
			type: "boolean",
			default: !0
		}]
	}), De(e), e.registerPanel({
		id: He,
		title: "Capture Sharpening",
		component: Ve,
		defaultDock: {
			module: "develop",
			direction: "right",
			order: 7,
			width: 268
		},
		modules: ["develop"],
		onReset: Ae
	}), e.registerSlot({
		id: Ue,
		slot: "develop-canvas-overlay",
		component: Fe,
		order: 50
	});
}
function Ge() {
	Oe();
	try {
		V().getState().setView(0);
	} catch {}
}
//#endregion
export { We as activate, Ge as deactivate };

//# sourceMappingURL=index.js.map