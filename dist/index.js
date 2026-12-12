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
	maskAuto: `${a}.auto`,
	autoRadius: `${o}.autoRadius`,
	maskAutoRadius: `${a}.autoRadius`,
	autoSensitivity: `${a}.autoSensitivity`,
	viewMode: `${s}.mode`
};
d.on, d.iterations, d.radius, d.sensitivity, d.boost, d.center, d.auto, d.maskOn, d.draws, d.maskRadius, d.maskBoost, d.maskCenter, d.maskAuto, d.autoRadius, d.maskAutoRadius, d.autoSensitivity;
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
function _(e, t) {
	let n = Math.min(t.max, Math.max(t.min, e)), r = t.min + Math.round((n - t.min) / t.step) * t.step, i = Math.max(0, Math.ceil(-Math.log10(t.step)));
	return Number(r.toFixed(i));
}
function v(e, t, n) {
	return typeof e == "number" && Number.isFinite(e) ? _(e, t) : n;
}
function y(e, t) {
	return typeof e == "number" && Number.isFinite(e) ? e > .5 : t;
}
function b(e, t) {
	let n = g(t);
	return {
		on: y(e[d.on], n.on),
		iterations: v(e[d.iterations], f.iterations, n.iterations),
		radius: v(e[d.radius], f.radius, n.radius),
		sensitivity: v(e[d.sensitivity], f.sensitivity, n.sensitivity),
		boost: v(e[d.boost], f.boost, n.boost),
		center: v(e[d.center], f.center, n.center),
		auto: y(e[d.auto], n.auto)
	};
}
function x(e) {
	return typeof e == "number" && Number.isFinite(e) && e >= 0;
}
function ee(e, t) {
	return x(e[t]);
}
function te(e, t, n) {
	let r = e[t];
	return x(r) ? _(r, n) : null;
}
function ne(e, t) {
	let n = b(e, t);
	return n.auto ? {
		...n,
		radius: te(e, d.autoRadius, f.radius) ?? n.radius,
		sensitivity: te(e, d.autoSensitivity, f.sensitivity) ?? n.sensitivity
	} : n;
}
function re(e) {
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
function S(e) {
	return {
		[d.maskOn]: +!!e.on,
		[d.draws]: e.on ? 2 * e.iterations : 0,
		[d.maskRadius]: e.radius,
		[d.maskBoost]: e.boost,
		[d.maskCenter]: e.center,
		[d.maskAuto]: +!!e.auto
	};
}
function C(e) {
	return {
		...re(e),
		...S(e)
	};
}
function ie(e, t) {
	let n = S(b(e, t)), r = S(g(t)), i = {};
	for (let [t, a] of Object.entries(n)) {
		let n = e[t];
		(typeof n == "number" && Number.isFinite(n) ? n : r[t]) !== a && (i[t] = a);
	}
	return Object.keys(i).length > 0 ? i : null;
}
function w(e, t) {
	let n = v(e, f.radius, p), r = v(t, f.sensitivity, m);
	return {
		[d.autoRadius]: n,
		[d.maskAutoRadius]: n,
		[d.autoSensitivity]: r
	};
}
function ae(e) {
	return {
		on: +!!e,
		draws: e ? 16 : 0
	};
}
function oe(e) {
	return typeof e == "string" && e.startsWith("image/x-");
}
function se(e) {
	return e === "image/x-fuji-raf";
}
//#endregion
//#region src/model.ts
var T = .001, ce = .9, le = .66, ue = 2.55, de = .001, fe = 152587890625e-16, pe = 6.25, me = 20.25, E = [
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
var he = (() => {
	let e = [];
	for (let t = -6; t <= 6; t++) e.push(Math.exp(-(t * t) / 8));
	let t = e.reduce((e, t) => e + t, 0);
	return e.map((e) => e / t);
})();
//#endregion
//#region src/glsl.ts
function ge(e) {
	let t = e.toPrecision(10);
	if (/e/i.test(t)) {
		let [e, n] = t.split(/e/i);
		return `${e.includes(".") ? e : `${e}.0`}e${Number(n)}`;
	}
	return t.includes(".") ? t : `${t}.0`;
}
var D = ge, _e = `vec3(${D(E[0])}, ${D(E[1])}, ${D(E[2])})`, O = -1e4, k = "< -1000.0", A = `
float csSigmaSource(vec2 uv) {
  vec2 res = 1.0 / uTexel;
  vec2 covered = uSourceSize.x > 0.0 ? uSourceSize : res;
  vec2 full = covered / uPassRect.zw;
  vec2 px = sourceUv(uv) * full - 0.5;
  vec2 mid = full * 0.5;
  float mdim = min(mid.x, mid.y);
  float sc = length(px - mid) / mdim;
  float cboost = 1.0 + 8.0 * center * center;
  float corr = cboost * boost * pow(max(0.0, sc - 0.5 - center), 2.0);
  float d = max(0.0, min(min(px.x, px.y), min(full.x - px.x - 1.0, full.y - px.y - 1.0)));
  float r = auto > 0.5 && autoRadius > 0.0 ? autoRadius : radius;
  return min(${D(ue)}, (r + corr) * min(${D(8)}, d) / ${D(8)});
}
float csSigmaPass(vec2 uv) {
  vec2 res = 1.0 / uTexel;
  vec2 covered = uSourceSize.x > 0.0 ? uSourceSize : res;
  return max(${D(de)}, csSigmaSource(uv) * max(res.x, res.y) / max(covered.x, covered.y));
}
`, j = `
vec3 csTap(vec2 q, int dx, int dy) {
  vec3 s = readPrev((q + vec2(float(dx), float(dy)) + 0.5) * uTexel);
  return vec3(s.x, s.x * s.x, s.y);
}
float csBlendW(int i) { i = i < 0 ? -i : i; return ${he.slice(6).map((e, t) => ({
	w: e,
	i: t
})).reduceRight((e, { w: t, i: n }) => `(i == ${n} ? ${D(t)} : ${e})`, "0.0")}; }
`, ve = `
{
  float Y = max(0.0, dot(c, ${_e}));
  float hot = (!uSrcLinear || max(c.r, max(c.g, c.b)) > ${D(ce)} || Y < ${D(T)}) ? 1.0 : 0.0;
  c = vec3(Y, hot, 0.0);
}`, ye = `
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
  float mean = max(acc.x / 21.0, ${D(fe)});
  float sd = sqrt(max(0.0, acc.y - acc.x * acc.x / 21.0) / 21.0);
  float t = log(1.0 + sd / sqrt(mean));
  float sens = auto > 0.5 && autoSensitivity >= 0.0 ? autoSensitivity : sensitivity;
  float offset = -2.5 + 60.0 * sens * sens;
  float weight = 1.0 / (1.0 + exp(offset - 200.0 * t));
  bool border = p.x < 2.0 || p.y < 2.0 || p.x > res.x - 3.0 || p.y > res.y - 3.0;
  float mask = (border || acc.z > 0.5) ? 0.0 : 1.0;
  c = vec3(c.x, clamp(mask * 1.01011 * (weight - 0.01), 0.0, 1.0), 0.0);
}`, be = "\n{\n  float acc = 0.0;\n  for (int i = -6; i <= 6; i++) {\n    acc += csBlendW(i) * readPrev(vUv + vec2(float(i), 0.0) * uTexel).y;\n  }\n  c = vec3(c.x, acc, c.y);\n}", xe = `
{
  float acc = 0.0;
  for (int i = -6; i <= 6; i++) {
    acc += csBlendW(i) * readPrev(vUv + vec2(0.0, float(i)) * uTexel).y;
  }
  float raw = c.z;
  float w = 1.0 / (1.0 + exp(5.0 - 10.0 * (raw - acc)));
  c = vec3(${D(O)}, clamp(w * raw + (1.0 - w) * acc, 0.0, 1.0), csSigmaSource(vUv));
}`, Se = "\n{\n  lin = lin;\n}", Ce = `
{
  float Y = max(0.0, dot(c, ${_e}));
  c = vec3(Y, ${D(O)}, Y);
}`;
function M(e, t) {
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
var we = `
{
  if (uSrcLinear) {
    bool mul = (uPassIndex % 2) == 1;
    float s = csSigmaPass(vUv);
    float acc = 0.0;
    float wsum = 0.0;
    if (s < ${D(le)}) {${M(2, pe)}
    } else {${M(4, me)}
    }
    float blurred = acc / wsum;
    c = mul ? vec3(c.x, ${D(O)}, c.z * blurred) : vec3(c.x, c.x / max(blurred, ${D(T)}), c.z);
  }
}`, Te = `
if (on > 0.5 && stageResult.y ${k} && isv_${l} > 0.0) {
  float Y = stageResult.x;
  float Yn = mix(Y, stageResult.z, clamp(isv_${l}, 0.0, 1.0));
  lin *= Yn / max(Y, ${D(T)});
}`, Ee = `
if (mode == 1) {
  c = vec3(isv_${l});
} else if (mode == 2) {
  c = vec3(isv_${u} / ${D(ue)});
}`, N = (e, t, n, r) => ({
	key: e,
	glslType: "float",
	default: t,
	...n ? { range: { ...n } } : {},
	...r ? { label: r } : {}
}), P = (e, t, n, r) => ({
	...N(e, t, n, r),
	glslType: "int"
}), F = {
	key: "on",
	max: 1
}, I = (e) => ({
	...N(e, -1),
	computed: !0
}), L = (e) => ({
	...e,
	computed: !0
});
function De(e) {
	let t = L(N("on", ae(e).on)), n = N("sensitivity", m, f.sensitivity, "Contrast sensitivity"), r = L(N("radius", p)), i = L(N("boost", 0)), o = L(N("center", 0)), s = L(N("auto", 1)), c = I("autoRadius"), d = I("autoSensitivity");
	return {
		id: a,
		name: "Capture Sharpening mask",
		phase: "decode",
		priority: 10,
		windowSafe: !0,
		uniforms: [
			t,
			n,
			r,
			i,
			o,
			s,
			c,
			d
		],
		passes: [
			{
				glsl: ve,
				iterations: F,
				reach: 0
			},
			{
				glsl: ye,
				helpers: j,
				iterations: F,
				uniforms: [
					n,
					s,
					d
				],
				reach: 2
			},
			{
				glsl: be,
				helpers: j,
				iterations: F,
				reach: 6
			},
			{
				glsl: xe,
				helpers: j + A,
				iterations: F,
				uniforms: [
					r,
					i,
					o,
					s,
					c
				],
				reach: 6
			}
		],
		glsl: Se,
		produces: [{
			name: l,
			glslType: "float",
			producer: `on > 0.5 && stageResult.x ${k} ? clamp(stageResult.y, 0.0, 1.0) : 0.0`
		}, {
			name: u,
			glslType: "float",
			producer: `on > 0.5 && stageResult.x ${k} ? stageResult.z : 0.0`
		}],
		presetScope: "global"
	};
}
function Oe(e) {
	let t = ae(e), n = N("on", t.on), r = P("iterations", 8, f.iterations, "Iterations"), i = N("radius", p, f.radius, "Radius"), s = N("boost", 0, f.boost, "Corner boost"), c = N("center", 0, f.center, "Sharp centre"), u = N("auto", 1), d = L(P("draws", t.draws)), m = I("autoRadius");
	return {
		id: o,
		name: "Capture Sharpening",
		phase: "decode",
		priority: 11,
		after: [a],
		windowSafe: !0,
		uniforms: [
			n,
			r,
			i,
			s,
			c,
			u,
			d,
			m
		],
		passes: [{
			glsl: Ce,
			iterations: F,
			reach: 0
		}, {
			glsl: we,
			helpers: A,
			iterations: {
				key: "draws",
				max: h
			},
			uniforms: [
				i,
				s,
				c,
				u,
				m
			],
			reach: 4
		}],
		glsl: Te,
		consumes: [l],
		dormantWhen: { on: 0 },
		presetScope: "global"
	};
}
function ke() {
	return {
		id: s,
		name: "Capture Sharpening view",
		phase: "output-encode",
		priority: 1e5,
		space: {
			encoding: "perceptual",
			primaries: "rec709"
		},
		glsl: Ee,
		uniforms: [{
			key: "mode",
			glslType: "int",
			default: 0
		}],
		consumes: [l, u],
		dormantWhen: { mode: 0 },
		presetScope: "per-image"
	};
}
function Ae(e) {
	return [
		De(e),
		Oe(e),
		ke()
	];
}
//#endregion
//#region src/runtime.ts
var R = null;
function je(e) {
	R = e;
}
function z() {
	if (!R) throw Error("[capture-sharpening] api() called before activate()");
	return R;
}
function B(e, t, ...n) {
	return z().react.createElement(e, t, ...n);
}
//#endregion
//#region src/store.ts
var V = null;
function Me() {
	V = z().stores.create((e) => ({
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
function H() {
	if (!V) throw Error("[capture-sharpening] store() called before activate()");
	return V;
}
//#endregion
//#region src/controller.ts
var U, W = null, G = null, K = 0, q = /* @__PURE__ */ new Map();
function J() {
	return U.settings.get("autoApply", !0);
}
function Ne() {
	for (let e of Ae(J())) {
		let t = `${e.id}.`, n = e.id === a || e.id === o;
		U.registerProcessingStage(n ? {
			...e,
			computeUniforms: (e) => Ie(e, t)
		} : e);
	}
}
var Pe = /* @__PURE__ */ new WeakMap();
function Fe(e) {
	let t = Pe.get(e);
	return t || (t = (async () => {
		let { photo: t } = e;
		if (!oe(t.mimeType) || !b(e.paramBag, J()).auto) return null;
		let i = await e.readSourceSample();
		return i ? w(_(n(i, se(t.mimeType)).radius, f.radius), _(r(t.exif?.iso), f.sensitivity)) : null;
	})(), Pe.set(e, t)), t;
}
async function Ie(e, t) {
	let n = {}, r = (e) => {
		if (e) for (let [r, i] of Object.entries(e)) r.startsWith(t) && i !== void 0 && (n[r.slice(t.length)] = i);
	};
	return r(S(b(e.paramBag, J()))), r(await Fe(e)), n;
}
function Le(e) {
	U = e, Ne(), W = U.stores.useDevelopStore.subscribe((e, t) => {
		if (e.photoId !== t.photoId) {
			Y(e), Z();
			return;
		}
		e.sourceSize.native !== t.sourceSize.native && Z(), e.paramBag !== t.paramBag && Y(e);
	}), G = U.settings.onChange((e) => {
		e === "autoApply" && (Ne(), Y(U.stores.useDevelopStore.getState()), H().getState().bumpSettings());
	}), Z();
}
function Re() {
	if (W?.(), W = null, G?.(), G = null, K++, q.clear(), U) for (let e of c) U.unregisterProcessingStage(e);
}
function ze() {
	let e = U.stores.useDevelopStore.getState().photoId;
	return e ? U.stores.useCatalogStore.getState().photos.find((t) => t.id === e) ?? null : null;
}
function Y(e) {
	let t = ie(e.paramBag, J());
	t && e.setDynParams(t);
	let n = e.photoId ? q.get(e.photoId) : void 0;
	n && X(e.photoId, n);
}
function X(e, t) {
	let n = U.stores.useDevelopStore.getState();
	if (n.photoId !== e || (H().getState().setEstimate(t), !b(n.paramBag, J()).auto)) return;
	let r = w(t.radius, t.sensitivity);
	Object.entries(r).some(([e, t]) => n.paramBag[e] !== t) && n.setDynParams(r);
}
async function Be(e, t) {
	let i = ++K, a = U.develop.readSourceSample ? await U.develop.readSourceSample() : null;
	if (i !== K || U.stores.useDevelopStore.getState().photoId !== e) return null;
	let o = n(a, se(t.mimeType));
	return o.measured || console.warn(`[capture-sharpening] no native sample to measure ${e}; the default radius stands`), {
		radius: _(o.radius, f.radius),
		sensitivity: _(r(t.exif?.iso), f.sensitivity),
		measured: o.measured
	};
}
async function Z() {
	let e = U.stores.useDevelopStore.getState(), t = ze(), n = t ? oe(t.mimeType) : !1, i = H().getState();
	if ((i.photoId !== e.photoId || i.isRaw !== n) && i.setPhoto(e.photoId, n), !e.photoId || !t || !n || !b(e.paramBag, J()).auto) return;
	let a = q.get(e.photoId);
	if (a) {
		X(e.photoId, a);
		return;
	}
	if (!e.sourceSize.native) {
		let n = _(r(t.exif?.iso), f.sensitivity);
		e.paramBag[d.autoSensitivity] !== n && e.setDynParams({ [d.autoSensitivity]: n });
		return;
	}
	let o = await Be(e.photoId, t);
	o && (o.measured && q.set(e.photoId, o), X(e.photoId, o));
}
async function Ve() {
	let e = U.stores.useDevelopStore.getState(), t = ze();
	if (!e.photoId || !t || !e.sourceSize.native) return;
	let n = e.photoId;
	H().getState().setBusy(!0);
	try {
		let e = await Be(n, t);
		if (!e) return;
		e.measured && q.set(n, e), H().getState().setEstimate(e);
		let r = U.stores.useDevelopStore.getState();
		r.setDynParams({
			...C({
				...b(r.paramBag, J()),
				auto: !0
			}),
			...w(e.radius, e.sensitivity)
		}), r.commitEdit("Auto capture sharpening", { detail: `Radius ${e.radius} · Contrast sensitivity ${e.sensitivity}` });
	} finally {
		H().getState().setBusy(!1);
	}
}
function He() {
	let e = U.stores.useDevelopStore.getState(), t = {
		...C(g(J())),
		[d.on]: void 0,
		[d.maskOn]: void 0,
		[d.draws]: void 0
	};
	e.setDynParams(t), e.commitEdit("Capture sharpening reset", { detail: "All settings" });
}
//#endregion
//#region src/schedule.ts
function Ue(e, t) {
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
var We = `${i}.`;
function Ge(e, t) {
	let n = {};
	for (let [t, r] of Object.entries(e)) t.startsWith(We) && (n[t] = r);
	return {
		...n,
		[d.viewMode]: t
	};
}
function Ke(e) {
	let t = e.previewParamBag ?? e.paramBag, n = [];
	for (let [e, r] of Object.entries(t)) e.startsWith(We) && e !== d.viewMode && n.push([e, r]);
	return n.sort(([e], [t]) => e < t ? -1 : +(e > t)), JSON.stringify([e.photoId, n]);
}
function qe() {
	let { useEffect: e, useRef: t, useState: n } = z().react, r = H()((e) => e.view), i = z().develop.useDevelopOverlay(), a = z().stores.useDevelopStore, o = a((e) => r ? Ke(e) : ""), s = t(null), c = t(null), l = t(i.nonce), u = t(null), [d, f] = n(null);
	l.current = i.nonce, e(() => {
		if (!r) {
			u.current?.close(), u.current = null, f(null);
			return;
		}
		let e = !0, t = Ue(async () => {
			let t = l.current, n = a.getState(), i = await z().develop.captureFrame(n.previewParams ?? n.params, {
				asShown: !0,
				paramBag: Ge(n.previewParamBag ?? n.paramBag, r)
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
	}, [d, p]), !p || !i.rect ? null : B("canvas", {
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
var Q = "Capture sharpening applies to RAW photos only.", Je = "Needs the photo's full decode";
function Ye() {
	let e = H()((e) => e.isRaw), t = z().i18n.useT();
	return e ? void 0 : t(Q);
}
var Xe = "Typical 0.5 to 0.8. Raising it well above the measured value makes halos.", $ = null, Ze = [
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
		clearsAuto: !0,
		estimateKey: d.autoRadius
	},
	{
		key: "sensitivity",
		label: "Contrast sensitivity",
		...f.sensitivity,
		defaultValue: .32,
		clearsAuto: !0,
		estimateKey: d.autoSensitivity,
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
];
function Qe() {
	let e = z(), t = e.components.Slider, { Button: n, Row: r, Stack: i, Badge: a } = e.ui, o = e.stores.useDevelopStore, s = o((e) => e.paramBag), c = o((e) => e.sourceSize.native), l = H()((e) => e.isRaw), u = H()((e) => e.estimate), f = H()((e) => e.busy), p = e.i18n.useT();
	H()((e) => e.settingsVersion);
	let m = ne(s, J()), h = (e) => o.getState().setDynParams(C(e)), g = (e) => {
		let t = $ ? `${$.label} ${$.value} · Auto off` : void 0;
		$ = null, o.getState().commitEdit(e, t ? { detail: t } : void 0);
	}, _ = () => b(o.getState().paramBag, J()), v = () => ne(o.getState().paramBag, J()), y = (e) => u?.measured === !0 || e.estimateKey !== void 0 && ee(s, e.estimateKey) || typeof s[d[e.key]] == "number", x = Ze.filter((e) => e.clearsAuto);
	return B(i, {
		gap: 6,
		style: { padding: 12 }
	}, B(r, {
		gap: 6,
		style: {
			flexWrap: "wrap",
			justifyContent: "flex-end"
		}
	}, m.auto ? B("span", l ? { title: x.map((e) => p(y(e) ? "{control}: auto." : "{control}: default.", { control: p(e.label) })).join(" ") } : {
		title: p(Q),
		style: { opacity: .45 }
	}, B(a, { children: p(x.every(y) ? "auto" : "default") })) : null, B(n, {
		size: "sm",
		disabled: f || !l || !c,
		title: l ? c ? void 0 : p(Je) : p(Q),
		onClick: () => void Ve()
	}, p("Auto"))), B(i, { gap: 2 }, ...Ze.filter((e) => !e.needsBoost || m.boost > 0).map((e) => B(t, {
		key: e.key,
		label: p(e.label),
		title: l ? e.key === "radius" ? p(Xe) : void 0 : p(Q),
		disabled: !l,
		value: m[e.key],
		min: e.min,
		max: e.max,
		step: e.step,
		defaultValue: e.defaultValue,
		onChange: (t) => {
			e.clearsAuto && ($ || v().auto) && ($ = {
				label: e.label,
				value: t
			}), h(e.clearsAuto ? {
				...v(),
				[e.key]: t,
				auto: !1
			} : {
				..._(),
				[e.key]: t
			});
		},
		onCommit: () => g(`Capture sharpening ${e.label}`),
		onModifierPreview: e.view ? (t) => H().getState().setView(t ? e.view : 0) : void 0
	}))));
}
//#endregion
//#region src/index.ts
var $e = `${i}.panel`, et = `${i}.overlay`;
function tt(e) {
	je(e), Me(), e.registerSettings({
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
	}), Le(e), e.registerPanel({
		id: $e,
		title: "Capture Sharpening",
		component: Qe,
		defaultDock: {
			module: "develop",
			direction: "right",
			order: 7,
			width: 268
		},
		modules: ["develop"],
		onReset: He,
		switch: {
			param: d.on,
			patch: (e, t) => C(b(t, J())),
			useDisabled: Ye
		}
	}), e.registerSlot({
		id: et,
		slot: "develop-canvas-overlay",
		component: qe,
		order: 50
	});
}
function nt() {
	Re();
	try {
		H().getState().setView(0);
	} catch {}
}
//#endregion
export { tt as activate, nt as deactivate };

//# sourceMappingURL=index.js.map