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
function S(e, t, n) {
	let r = e[t];
	return x(r) ? _(r, n) : null;
}
function te(e, t) {
	let n = b(e, t);
	return n.auto ? {
		...n,
		radius: S(e, d.autoRadius, f.radius) ?? n.radius,
		sensitivity: S(e, d.autoSensitivity, f.sensitivity) ?? n.sensitivity
	} : n;
}
function ne(e) {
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
function C(e) {
	return {
		[d.maskOn]: +!!e.on,
		[d.draws]: e.on ? 2 * e.iterations : 0,
		[d.maskRadius]: e.radius,
		[d.maskBoost]: e.boost,
		[d.maskCenter]: e.center,
		[d.maskAuto]: +!!e.auto
	};
}
function w(e) {
	return {
		...ne(e),
		...C(e)
	};
}
function re(e, t) {
	let n = C(b(e, t)), r = C(g(t)), i = {};
	for (let [t, a] of Object.entries(n)) {
		let n = e[t];
		(typeof n == "number" && Number.isFinite(n) ? n : r[t]) !== a && (i[t] = a);
	}
	return Object.keys(i).length > 0 ? i : null;
}
function T(e, t) {
	let n = v(e, f.radius, p), r = v(t, f.sensitivity, m);
	return {
		[d.autoRadius]: n,
		[d.maskAutoRadius]: n,
		[d.autoSensitivity]: r
	};
}
function ie(e) {
	return {
		on: +!!e,
		draws: e ? 16 : 0
	};
}
function ae(e) {
	return typeof e == "string" && e.startsWith("image/x-");
}
function E(e) {
	return e === "image/x-fuji-raf";
}
//#endregion
//#region src/model.ts
var D = .001, oe = .9, se = .66, ce = 2.55, le = .001, ue = 152587890625e-16, de = 6.25, fe = 20.25, O = [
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
var pe = (() => {
	let e = [];
	for (let t = -6; t <= 6; t++) e.push(Math.exp(-(t * t) / 8));
	let t = e.reduce((e, t) => e + t, 0);
	return e.map((e) => e / t);
})();
//#endregion
//#region src/glsl.ts
function me(e) {
	let t = e.toPrecision(10);
	if (/e/i.test(t)) {
		let [e, n] = t.split(/e/i);
		return `${e.includes(".") ? e : `${e}.0`}e${Number(n)}`;
	}
	return t.includes(".") ? t : `${t}.0`;
}
var k = me, he = `vec3(${k(O[0])}, ${k(O[1])}, ${k(O[2])})`, A = -1e4, j = "< -1000.0", ge = `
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
  return min(${k(ce)}, (r + corr) * min(${k(8)}, d) / ${k(8)});
}
float csSigmaPass(vec2 uv) {
  vec2 res = 1.0 / uTexel;
  vec2 covered = uSourceSize.x > 0.0 ? uSourceSize : res;
  return max(${k(le)}, csSigmaSource(uv) * max(res.x, res.y) / max(covered.x, covered.y));
}
`, M = `
vec3 csTap(vec2 q, int dx, int dy) {
  vec3 s = readPrev((q + vec2(float(dx), float(dy)) + 0.5) * uTexel);
  return vec3(s.x, s.x * s.x, s.y);
}
float csBlendW(int i) { i = i < 0 ? -i : i; return ${pe.slice(6).map((e, t) => ({
	w: e,
	i: t
})).reduceRight((e, { w: t, i: n }) => `(i == ${n} ? ${k(t)} : ${e})`, "0.0")}; }
`, _e = `
{
  float Y = max(0.0, dot(c, ${he}));
  float hot = (!uSrcLinear || max(c.r, max(c.g, c.b)) > ${k(oe)} || Y < ${k(D)}) ? 1.0 : 0.0;
  c = vec3(Y, hot, 0.0);
}`, ve = `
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
  float mean = max(acc.x / 21.0, ${k(ue)});
  float sd = sqrt(max(0.0, acc.y - acc.x * acc.x / 21.0) / 21.0);
  float t = log(1.0 + sd / sqrt(mean));
  float sens = auto > 0.5 && autoSensitivity >= 0.0 ? autoSensitivity : sensitivity;
  float offset = -2.5 + 60.0 * sens * sens;
  float weight = 1.0 / (1.0 + exp(offset - 200.0 * t));
  bool border = p.x < 2.0 || p.y < 2.0 || p.x > res.x - 3.0 || p.y > res.y - 3.0;
  float mask = (border || acc.z > 0.5) ? 0.0 : 1.0;
  c = vec3(c.x, clamp(mask * 1.01011 * (weight - 0.01), 0.0, 1.0), 0.0);
}`, ye = "\n{\n  float acc = 0.0;\n  for (int i = -6; i <= 6; i++) {\n    acc += csBlendW(i) * readPrev(vUv + vec2(float(i), 0.0) * uTexel).y;\n  }\n  c = vec3(c.x, acc, c.y);\n}", be = `
{
  float acc = 0.0;
  for (int i = -6; i <= 6; i++) {
    acc += csBlendW(i) * readPrev(vUv + vec2(0.0, float(i)) * uTexel).y;
  }
  float raw = c.z;
  float w = 1.0 / (1.0 + exp(5.0 - 10.0 * (raw - acc)));
  c = vec3(${k(A)}, clamp(w * raw + (1.0 - w) * acc, 0.0, 1.0), csSigmaSource(vUv));
}`, xe = "\n{\n  lin = lin;\n}", Se = `
{
  float Y = max(0.0, dot(c, ${he}));
  c = vec3(Y, ${k(A)}, Y);
}`;
function N(e, t) {
	return `
      for (int dy = -${e}; dy <= ${e}; dy++) {
        for (int dx = -${e}; dx <= ${e}; dx++) {
          float r2 = float(dx * dx + dy * dy);
          if (r2 <= ${k(t)}) {
            float w = exp(-r2 / (2.0 * s * s));
            vec3 n = readPrev(vUv + vec2(float(dx), float(dy)) * uTexel);
            acc += w * (mul ? n.y : n.z);
            wsum += w;
          }
        }
      }`;
}
var Ce = `
{
  if (uSrcLinear) {
    bool mul = (uPassIndex % 2) == 1;
    float s = csSigmaPass(vUv);
    float acc = 0.0;
    float wsum = 0.0;
    if (s < ${k(se)}) {${N(2, de)}
    } else {${N(4, fe)}
    }
    float blurred = acc / wsum;
    c = mul ? vec3(c.x, ${k(A)}, c.z * blurred) : vec3(c.x, c.x / max(blurred, ${k(D)}), c.z);
  }
}`, we = `
if (on > 0.5 && stageResult.y ${j} && isv_${l} > 0.0) {
  float Y = stageResult.x;
  float Yn = mix(Y, stageResult.z, clamp(isv_${l}, 0.0, 1.0));
  lin *= Yn / max(Y, ${k(D)});
}`, Te = `
if (mode == 1) {
  c = vec3(isv_${l});
} else if (mode == 2) {
  c = vec3(isv_${u} / ${k(ce)});
}`, P = (e, t, n, r) => ({
	key: e,
	glslType: "float",
	default: t,
	...n ? { range: { ...n } } : {},
	...r ? { label: r } : {}
}), Ee = (e, t, n, r) => ({
	...P(e, t, n, r),
	glslType: "int"
}), F = {
	key: "on",
	max: 1
}, I = (e) => ({
	...P(e, -1),
	computed: !0
});
function De(e) {
	let t = P("on", ie(e).on), n = P("sensitivity", m, f.sensitivity, "Contrast sensitivity"), r = P("radius", p), i = P("boost", 0), o = P("center", 0), s = P("auto", 1), c = I("autoRadius"), d = I("autoSensitivity");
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
				glsl: _e,
				iterations: F,
				reach: 0
			},
			{
				glsl: ve,
				helpers: M,
				iterations: F,
				uniforms: [
					n,
					s,
					d
				],
				reach: 2
			},
			{
				glsl: ye,
				helpers: M,
				iterations: F,
				reach: 6
			},
			{
				glsl: be,
				helpers: M + ge,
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
		glsl: xe,
		produces: [{
			name: l,
			glslType: "float",
			producer: `on > 0.5 && stageResult.x ${j} ? clamp(stageResult.y, 0.0, 1.0) : 0.0`
		}, {
			name: u,
			glslType: "float",
			producer: `on > 0.5 && stageResult.x ${j} ? stageResult.z : 0.0`
		}],
		presetScope: "global"
	};
}
function Oe(e) {
	let t = ie(e), n = P("on", t.on), r = Ee("iterations", 8, f.iterations, "Iterations"), i = P("radius", p, f.radius, "Radius"), s = P("boost", 0, f.boost, "Corner boost"), c = P("center", 0, f.center, "Sharp centre"), u = P("auto", 1), d = Ee("draws", t.draws), m = I("autoRadius");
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
			glsl: Se,
			iterations: F,
			reach: 0
		}, {
			glsl: Ce,
			helpers: ge,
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
		glsl: we,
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
		glsl: Te,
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
var L = null;
function je(e) {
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
function Me() {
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
function Ne() {
	for (let e of Ae(q())) {
		let t = `${e.id}.`, n = e.id === a || e.id === o;
		H.registerProcessingStage(n ? {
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
		if (!ae(t.mimeType) || !b(e.paramBag, q()).auto) return null;
		let i = await e.readSourceSample();
		return i ? T(_(n(i, E(t.mimeType)).radius, f.radius), _(r(t.exif?.iso), f.sensitivity)) : null;
	})(), Pe.set(e, t)), t;
}
async function Ie(e, t) {
	let n = await Fe(e);
	if (!n) return null;
	let r = {};
	for (let [e, i] of Object.entries(n)) e.startsWith(t) && i !== void 0 && (r[e.slice(t.length)] = i);
	return r;
}
function Le(e) {
	H = e, Ne(), U = H.stores.useDevelopStore.subscribe((e, t) => {
		if (e.photoId !== t.photoId) {
			J(e), X();
			return;
		}
		e.sourceSize.native !== t.sourceSize.native && X(), e.paramBag !== t.paramBag && J(e);
	}), W = H.settings.onChange((e) => {
		e === "autoApply" && (Ne(), J(H.stores.useDevelopStore.getState()), V().getState().bumpSettings());
	}), X();
}
function Re() {
	if (U?.(), U = null, W?.(), W = null, G++, K.clear(), H) for (let e of c) H.unregisterProcessingStage(e);
}
function ze() {
	let e = H.stores.useDevelopStore.getState().photoId;
	return e ? H.stores.useCatalogStore.getState().photos.find((t) => t.id === e) ?? null : null;
}
function J(e) {
	let t = re(e.paramBag, q());
	t && e.setDynParams(t);
	let n = e.photoId ? K.get(e.photoId) : void 0;
	n && Y(e.photoId, n);
}
function Y(e, t) {
	let n = H.stores.useDevelopStore.getState();
	if (n.photoId !== e || (V().getState().setEstimate(t), !b(n.paramBag, q()).auto)) return;
	let r = T(t.radius, t.sensitivity);
	Object.entries(r).some(([e, t]) => n.paramBag[e] !== t) && n.setDynParams(r);
}
async function Be(e, t) {
	let i = ++G, a = H.develop.readSourceSample ? await H.develop.readSourceSample() : null;
	if (i !== G || H.stores.useDevelopStore.getState().photoId !== e) return null;
	let o = n(a, E(t.mimeType));
	return o.measured || console.warn(`[capture-sharpening] no native sample to measure ${e}; the default radius stands`), {
		radius: _(o.radius, f.radius),
		sensitivity: _(r(t.exif?.iso), f.sensitivity),
		measured: o.measured
	};
}
async function X() {
	let e = H.stores.useDevelopStore.getState(), t = ze(), n = t ? ae(t.mimeType) : !1, i = V().getState();
	if ((i.photoId !== e.photoId || i.isRaw !== n) && i.setPhoto(e.photoId, n), !e.photoId || !t || !n || !b(e.paramBag, q()).auto) return;
	let a = K.get(e.photoId);
	if (a) {
		Y(e.photoId, a);
		return;
	}
	if (!e.sourceSize.native) {
		let n = _(r(t.exif?.iso), f.sensitivity);
		e.paramBag[d.autoSensitivity] !== n && e.setDynParams({ [d.autoSensitivity]: n });
		return;
	}
	let o = await Be(e.photoId, t);
	o && (o.measured && K.set(e.photoId, o), Y(e.photoId, o));
}
async function Ve() {
	let e = H.stores.useDevelopStore.getState(), t = ze();
	if (!e.photoId || !t || !e.sourceSize.native) return;
	let n = e.photoId;
	V().getState().setBusy(!0);
	try {
		let e = await Be(n, t);
		if (!e) return;
		e.measured && K.set(n, e), V().getState().setEstimate(e);
		let r = H.stores.useDevelopStore.getState();
		r.setDynParams({
			...w({
				...b(r.paramBag, q()),
				auto: !0
			}),
			...T(e.radius, e.sensitivity)
		}), r.commitEdit("Auto capture sharpening");
	} finally {
		V().getState().setBusy(!1);
	}
}
function He() {
	let e = H.stores.useDevelopStore.getState(), t = {
		...w(g(q())),
		[d.on]: void 0,
		[d.maskOn]: void 0,
		[d.draws]: void 0
	};
	e.setDynParams(t), e.commitEdit("Capture sharpening reset");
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
var Z = `${i}.`;
function We(e, t) {
	let n = {};
	for (let [t, r] of Object.entries(e)) t.startsWith(Z) && (n[t] = r);
	return {
		...n,
		[d.viewMode]: t
	};
}
function Ge(e) {
	let t = e.previewParamBag ?? e.paramBag, n = [];
	for (let [e, r] of Object.entries(t)) e.startsWith(Z) && e !== d.viewMode && n.push([e, r]);
	return n.sort(([e], [t]) => e < t ? -1 : +(e > t)), JSON.stringify([e.photoId, n]);
}
function Ke() {
	let { useEffect: e, useRef: t, useState: n } = R().react, r = V()((e) => e.view), i = R().develop.useDevelopOverlay(), a = R().stores.useDevelopStore, o = a((e) => r ? Ge(e) : ""), s = t(null), c = t(null), l = t(i.nonce), u = t(null), [d, f] = n(null);
	l.current = i.nonce, e(() => {
		if (!r) {
			u.current?.close(), u.current = null, f(null);
			return;
		}
		let e = !0, t = Ue(async () => {
			let t = l.current, n = a.getState(), i = await R().develop.captureFrame(n.previewParams ?? n.params, {
				asShown: !0,
				paramBag: We(n.previewParamBag ?? n.paramBag, r)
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
var Q = "Capture sharpening applies to RAW photos only.", qe = "Needs the photo's full decode", Je = "Typical 0.5 to 0.8. Raising it well above the measured value makes halos.", $ = [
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
function Ye() {
	let e = R(), t = e.components.Slider, { Button: n, Toggle: r, Row: i, Stack: a, Badge: o } = e.ui, s = e.stores.useDevelopStore, c = s((e) => e.paramBag), l = s((e) => e.sourceSize.native), u = V()((e) => e.isRaw), f = V()((e) => e.estimate), p = V()((e) => e.busy);
	V()((e) => e.settingsVersion);
	let m = te(c, q()), h = (e) => s.getState().setDynParams(w(e)), g = (e) => void s.getState().commitEdit(e), _ = () => b(s.getState().paramBag, q()), v = () => te(s.getState().paramBag, q()), y = (e) => f?.measured === !0 || e.estimateKey !== void 0 && ee(c, e.estimateKey) || typeof c[d[e.key]] == "number", x = $.filter((e) => e.clearsAuto), S = m.auto ? z("span", u ? { title: x.map((e) => `${e.label}: ${y(e) ? "auto" : "default"}.`).join(" ") } : {
		title: Q,
		style: { opacity: .45 }
	}, z(o, { children: x.every(y) ? "auto" : "default" })) : null;
	return z(a, {
		gap: 6,
		style: { padding: 12 }
	}, z(i, {
		gap: 8,
		style: { flexWrap: "wrap" }
	}, z(r, {
		checked: m.on,
		label: "Capture sharpening",
		title: u ? void 0 : Q,
		disabled: !u,
		onChange: (e) => {
			h({
				..._(),
				on: e
			}), g(e ? "Capture sharpening on" : "Capture sharpening off");
		}
	}), z(i, {
		gap: 6,
		style: { marginLeft: "auto" }
	}, S, z(n, {
		size: "sm",
		disabled: p || !u || !l,
		title: u ? l ? void 0 : qe : Q,
		onClick: () => void Ve()
	}, "Auto"))), z(a, { gap: 2 }, ...$.filter((e) => !e.needsBoost || m.boost > 0).map((e) => z(t, {
		key: e.key,
		label: e.label,
		title: u ? e.key === "radius" ? Je : void 0 : Q,
		disabled: !u,
		value: m[e.key],
		min: e.min,
		max: e.max,
		step: e.step,
		defaultValue: e.defaultValue,
		onChange: (t) => h(e.clearsAuto ? {
			...v(),
			[e.key]: t,
			auto: !1
		} : {
			..._(),
			[e.key]: t
		}),
		onCommit: () => g(`Capture sharpening ${e.label}`),
		onModifierPreview: e.view ? (t) => V().getState().setView(t ? e.view : 0) : void 0
	}))));
}
//#endregion
//#region src/index.ts
var Xe = `${i}.panel`, Ze = `${i}.overlay`;
function Qe(e) {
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
		id: Xe,
		title: "Capture Sharpening",
		component: Ye,
		defaultDock: {
			module: "develop",
			direction: "right",
			order: 7,
			width: 268
		},
		modules: ["develop"],
		onReset: He
	}), e.registerSlot({
		id: Ze,
		slot: "develop-canvas-overlay",
		component: Ke,
		order: 50
	});
}
function $e() {
	Re();
	try {
		V().getState().setView(0);
	} catch {}
}
//#endregion
export { Qe as activate, $e as deactivate };

//# sourceMappingURL=index.js.map