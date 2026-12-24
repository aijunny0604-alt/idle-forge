// 화면 마무리: 심도 흐림 · 은은한 번짐 · 방사 흐림 · 색 보정 · 위아래 검은 띠 · 타격 순간의 먹 화면(임팩트 프레임)
import * as THREE from 'three';
const VS = 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }';
export function makePost(ren, scene, cam) {
  const mk = (o = {}) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, ...o });
  const A = mk({ samples: 4 }); A.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
  const B = mk(), B2 = mk(), C = mk(), C2 = mk(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), qs = new THREE.Scene(), qc = new THREE.Camera(); quad.frustumCulled = false; qs.add(quad);
  const M = (fs, un) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: un, depthTest: false, depthWrite: false });
  const down = M('uniform sampler2D t; uniform vec2 px; uniform float br; varying vec2 u; void main(){ vec3 c = vec3(0.); for (int i = 0; i < 4; i++) { vec2 o = vec2(float(i % 2) * 2. - 1., float(i / 2) * 2. - 1.); c += min(texture2D(t, u + o * px).rgb, vec3(6.)); } c *= .25; if (br > .5) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(.95, 1.9, l); } gl_FragColor = vec4(c, 1.); }', { t: { value: null }, px: { value: new THREE.Vector2() }, br: { value: 0 } });
  const blur = M('uniform sampler2D t; uniform vec2 d; varying vec2 u; void main(){ vec3 c = texture2D(t, u).rgb * .196; c += (texture2D(t, u + d * 1.41).rgb + texture2D(t, u - d * 1.41).rgb) * .297; c += (texture2D(t, u + d * 3.29).rgb + texture2D(t, u - d * 3.29).rgb) * .0945; c += (texture2D(t, u + d * 5.18).rgb + texture2D(t, u - d * 5.18).rgb) * .0105; gl_FragColor = vec4(c, 1.); }', { t: { value: null }, d: { value: new THREE.Vector2() } });
  const X = { t: { value: A.texture }, dt: { value: A.depthTexture }, b: { value: B.texture }, g: { value: C.texture }, asp: { value: 1 }, nf: { value: new THREE.Vector2() }, foc: { value: 6 }, dof: { value: .8 }, rad: { value: 0 }, rc: { value: new THREE.Vector2(.5, .5) }, ln: { value: 0 }, imp: { value: 0 }, inv: { value: 0 }, fl: { value: 0 }, ten: { value: 0 }, hurt: { value: 0 }, bar: { value: 0 }, dawn: { value: 0 }, bk: { value: 0 }, time: { value: 0 }, ex: { value: 1 } };
  const fin = M(`uniform sampler2D t, dt, b, g; uniform vec2 nf, rc; uniform float asp, foc, dof, rad, ln, imp, inv, fl, ten, hurt, bar, dawn, bk, time, ex; varying vec2 u;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.55); } float h1(float x){ return fract(sin(x * 127.1) * 43758.5); }
    float z(vec2 p){ float d = texture2D(dt, p).x * 2. - 1.; return 2. * nf.x * nf.y / (nf.y + nf.x - d * (nf.y - nf.x)); }
    void main(){ vec2 v = u - rc; float vl = length(v * vec2(asp, 1.)); vec3 c = vec3(0.);
      if (rad > .001) { float j = h(u * 913. + time); for (int i = 0; i < 10; i++) { float k = (float(i) + j) / 10.; c += texture2D(t, u - v * k * rad * smoothstep(.08, .7, vl)).rgb; } c *= .1; } else c = texture2D(t, u).rgb;
      float d = z(u), co = smoothstep(foc + 5., foc + 34., d) * .85 + smoothstep(foc * .50, foc * .22, d); c = mix(c, texture2D(b, u).rgb, clamp(co * dof, 0., 1.)); c += texture2D(g, u).rgb * .55; c *= ex;
      float l = dot(c, vec3(.3, .59, .11));
      c = mix(vec3(l), c, mix(1.12, .78, ten)); vec3 sh = mix(vec3(.90, 1.02, 1.10), vec3(1.05, .98, .96), dawn), hi = mix(vec3(1.04, 1.01, .95), vec3(1.06, 1., .92), dawn); c *= mix(sh, hi, smoothstep(.02, .6, l)); c = pow(max(c, 0.), vec3(1.07));
      c = mix(c, .72 + .30 * tanh((c - .72) / .34), step(.72, c));
      float vg = smoothstep(mix(1.15, .92, ten), mix(.42, .22, ten), length((u - .5) * vec2(asp * .82, 1.12))); c *= mix(1., vg, mix(.52, .80, ten));
      c = mix(c, vec3(.42, .02, .03) * (.4 + l), hurt * .62 * smoothstep(.36, .86, length((u - .5) * vec2(1.3, 1.1))));
      if (ln > .001) { float a = atan(v.y, v.x * asp), q = floor(a * 46.), r = h1(q + floor(time * 24.) * 7.3), e = abs(fract(a * 46.) - .5) * 2.; float s = step(.62, r) * smoothstep(1., .2, e) * smoothstep(.34 + r * .22, .95, vl); c = mix(c, vec3(.92, .97, 1.), s * ln * .55); }
      c *= 1. - bk; c += fl;
      if (imp > .01) { float e = dot(texture2D(t, u).rgb, vec3(.34, .5, .16)) * 1.0; float e2 = dot(texture2D(b, u).rgb, vec3(.34, .5, .16)); float k = smoothstep(-.01, .02, e - e2 * .82 - .015); k = mix(k, 1. - k, inv); float a = atan(v.y, v.x * asp), q = floor(a * 60.), r = h1(q + floor(time * 30.)); float s = step(.45, r) * smoothstep(.25 + r * .3, .62, vl); k = mix(k, 1. - inv, s); c = mix(c, mix(vec3(.012, .016, .03), vec3(.93, .95, .97), k), imp); }
      c = clamp(c, 0., 1.); c = mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)); c += (h(u * 511. + fract(time)) - .5) * .014; c *= step(bar * .115, u.y) * step(u.y, 1. - bar * .115); gl_FragColor = vec4(c, 1.); }`, X);
  const pass = (m, rt) => { quad.material = m; ren.setRenderTarget(rt); ren.render(qs, qc); };
  let W = 0, H = 0;
  return { X, size(w, h) { W = w; H = h; A.setSize(w, h); B.setSize(w >> 2, h >> 2); B2.setSize(w >> 2, h >> 2); C.setSize(w >> 3, h >> 3); C2.setSize(w >> 3, h >> 3); X.asp.value = w / h; },
    render() { X.nf.value.set(cam.near, cam.far); ren.setRenderTarget(A); ren.clear(); ren.render(scene, cam);
      const s = (src, rt, br, x) => { down.uniforms.t.value = src.texture; down.uniforms.px.value.set(x / W, x / H); down.uniforms.br.value = br; pass(down, rt); }, bl = (a, b, r) => { blur.uniforms.t.value = a.texture; blur.uniforms.d.value.set(r / a.width, 0); pass(blur, b); blur.uniforms.t.value = b.texture; blur.uniforms.d.value.set(0, r / a.height); pass(blur, a); };
      s(A, B, 0, 1); bl(B, B2, 1); bl(B, B2, 1.6); s(A, C, 1, 2); bl(C, C2, 1); bl(C, C2, 2); pass(fin, null); } };
}