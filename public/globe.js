// One WebGL globe, shared by every page. It sleeps whenever nothing moves or it is off screen.
import * as T from './vendor/three.js';
T.ColorManagement.enabled = false;
const rad = Math.PI / 180, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const spot = (lat, lon, r = 1) => { const p = (90 - lat) * rad, t = (lon + 180) * rad; return new T.Vector3(-r * Math.sin(p) * Math.cos(t), r * Math.cos(p), r * Math.sin(p) * Math.sin(t)); };
let G = null, making = null;
export const still = () => document.documentElement.classList.contains('still');

async function build() {
  const [geo, bin] = await Promise.all([fetch('data/globe.json').then(r => r.json()), fetch('data/globe.bin').then(r => r.arrayBuffer())]);
  const runs = new Uint8Array(bin), ids = new Uint8Array(geo.w * geo.h); for (let i = 0, o = 0; i < runs.length; i += 3) { const n = runs[i + 1] | runs[i + 2] << 8; ids.fill(runs[i], o, o + n); o += n; }
  const canvas = document.createElement('canvas'), ren = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' }); ren.outputColorSpace = T.LinearSRGBColorSpace;
  canvas.className = 'globe'; canvas.tabIndex = 0; canvas.setAttribute('role', 'img');
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(30, 1, .1, 30), tilt = new T.Group(), ball = new T.Group(); scene.add(tilt); tilt.add(ball);
  scene.add(new T.AmbientLight(0xffffff, 1.7)); const sun = new T.DirectionalLight(0xffffff, 1.9); sun.position.set(-2, 2.5, 3); scene.add(sun);

  const idTex = new T.DataTexture(ids, geo.w, geo.h, T.RedFormat); idTex.flipY = true; idTex.unpackAlignment = 1; idTex.needsUpdate = true;
  const small = Math.min(screen.width, screen.height) < 600, BW = small ? 2048 : 4096, line = document.createElement('canvas'); line.width = BW; line.height = BW / 2;
  const x = line.getContext('2d'); x.scale(BW / 3600, BW / 3600); x.strokeStyle = '#fff'; x.lineWidth = small ? 2.6 : 1.9; x.lineJoin = 'round'; geo.shapes.forEach(s => x.stroke(new Path2D(s.d)));
  const lineTex = new T.CanvasTexture(line); lineTex.anisotropy = 8;
  const pal = () => { const t = new T.DataTexture(new Uint8Array(1024), 256, 1); t.needsUpdate = true; return t; }, A = pal(), B = pal();
  const U = { ids: { value: idTex }, edge: { value: lineTex }, a: { value: A }, b: { value: B }, k: { value: 1 }, hov: { value: 0 } };
  ball.add(new T.Mesh(new T.SphereGeometry(1, 96, 64), new T.ShaderMaterial({ uniforms: U,
    vertexShader: 'varying vec2 u;varying vec3 n;varying vec3 v;void main(){u=uv;n=normalize(normalMatrix*normal);vec4 p=modelViewMatrix*vec4(position,1.);v=normalize(-p.xyz);gl_Position=projectionMatrix*p;}',
    fragmentShader: `uniform sampler2D ids,edge,a,b;uniform float k,hov;varying vec2 u;varying vec3 n;varying vec3 v;
      void main(){float i=floor(texture2D(ids,u).r*255.+.5);vec3 sea=vec3(.105,.115,.13);
      vec2 g=abs(fract(vec2(u.x*24.,u.y*12.)-.5)-.5)/fwidth(vec2(u.x*24.,u.y*12.));float gr=(1.-min(min(g.x,g.y),1.))*.055;
      vec2 q=vec2((i+.5)/256.,.5);vec3 c=i<.5?sea+gr:mix(texture2D(a,q).rgb,texture2D(b,q).rgb,k);
      if(i>.5&&abs(i-hov)<.5)c=mix(c,vec3(1.),.35);
      float e=texture2D(edge,u).a;c=mix(c,vec3(.06,.06,.055),e*.8);
      float f=max(dot(n,v),0.);float l=.62+.5*max(dot(n,normalize(vec3(-.5,.6,.75))),0.);c*=l;c+=vec3(.52,.72,.95)*pow(1.-f,3.5)*.6;gl_FragColor=vec4(c,1.);}` })));
  scene.add(new T.Mesh(new T.SphereGeometry(1.14, 64, 48), new T.ShaderMaterial({ side: T.BackSide, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: 'varying vec3 n;varying vec3 v;void main(){n=normalize(normalMatrix*normal);vec4 p=modelViewMatrix*vec4(position,1.);v=normalize(-p.xyz);gl_Position=projectionMatrix*p;}',
    fragmentShader: 'varying vec3 n;varying vec3 v;void main(){float f=pow(clamp(-dot(n,v)*1.9,0.,1.),3.2);gl_FragColor=vec4(vec3(.4,.6,.9)*f*.5,f*.5);}' })));

  const N = 260, box = new T.BoxGeometry(1, 1, 1).translate(0, .5, 0), bars = new T.InstancedMesh(box, new T.MeshLambertMaterial(), N), keys = [], now = new Float32Array(N), goal = new Float32Array(N), M = new T.Matrix4(), Q = new T.Quaternion(), UP = new T.Vector3(0, 1, 0), col = new T.Color();
  bars.frustumCulled = false; bars.count = 0; for (let i = 0; i < N; i++) bars.setColorAt(i, col.set('#ffd21f')); ball.add(bars);
  const extra = new T.Group(); ball.add(extra); let arcs = [], rings = [], tags = [];
  const layer = document.createElement('div'); layer.className = 'glabels'; layer.setAttribute('aria-hidden', 'true');

  const S = { yaw: 0, pitch: .3, dist: 5.4, ty: 0, tp: .3, td: 5.4, vy: 0, drag: null, opt: {}, el: null, where: {}, awake: 0, raf: 0, seen: false, last: 0, start: 0 };
  const fit = () => { const w = S.el?.clientWidth, h = S.el?.clientHeight; if (!w || !h) return; ren.setPixelRatio(Math.min(devicePixelRatio, 2)); ren.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); wake(); };
  const placeBars = () => { keys.forEach((k, i) => { const p = S.where[k], v = spot(p[0], p[1], .998); Q.setFromUnitVectors(UP, v.clone().normalize()); const h = Math.max(now[i], .0001), w = h < .001 ? .0001 : S.opt.thick || .016; M.compose(v, Q, new T.Vector3(w, h, w)); bars.setMatrixAt(i, M); }); bars.instanceMatrix.needsUpdate = true; };
  const P = new T.Vector3();
  function frame(t) {
    S.raf = 0; if (!S.el?.isConnected || !S.seen || document.hidden) return;
    const dt = Math.min(.2, (t - S.last) / 1000 || .016); S.last = t; let busy = !!S.drag; const go = still() ? 1 : 1 - Math.exp(-dt * 4.2);
    if (!S.drag) { if (Math.abs(S.vy) > .002) { S.ty += S.vy * dt; S.vy *= Math.exp(-dt * 3); busy = true; } for (const [a, b] of [['yaw', 'ty'], ['pitch', 'tp'], ['dist', 'td']]) { const d = S[b] - S[a]; if (Math.abs(d) > .0004) { S[a] += d * go; busy = true; } else S[a] = S[b]; } }
    if (U.k.value < 1) { U.k.value = still() ? 1 : Math.min(1, U.k.value + dt * 2.2); busy = true; }
    let moved = S.dirty; S.dirty = false; for (let i = 0; i < keys.length; i++) { const d = goal[i] - now[i]; if (Math.abs(d) > .0006) { now[i] += d * go; moved = true; } else now[i] = goal[i]; } if (moved) { placeBars(); busy = true; }
    const age = (t - S.start) / 1000; for (const a of arcs) { const g = still() ? 1 : clamp((age - .35) / 1.1, 0, 1); a.geometry.setDrawRange(0, Math.floor(a.geometry.index.count * (1 - (1 - g) ** 3) / 36) * 36); if (g < 1) busy = true; }
    for (const r of rings) { const f = still() || age > 9 ? .55 : (age * .55 + r.userData.off) % 1; r.scale.setScalar(.35 + f * .9); r.material.opacity = still() || age > 9 ? .8 : (1 - f) * .95; if (age <= 9 && !still()) busy = true; }
    tilt.rotation.x = S.pitch; ball.rotation.y = S.yaw; cam.position.z = S.dist / Math.min(1, cam.aspect); ren.render(scene, cam);
    const w = S.el.clientWidth, h = S.el.clientHeight; for (const g of tags) { P.copy(g.v).applyMatrix4(ball.matrixWorld); const front = P.dot(P.clone().sub(cam.position)) < 0; P.project(cam); g.n.style.opacity = front ? 1 : 0; g.n.style.transform = `translate(${((P.x + 1) / 2 * w).toFixed(1)}px,${((1 - P.y) / 2 * h).toFixed(1)}px)`; }
    if (busy || t < S.awake) S.raf = requestAnimationFrame(frame);
  }
  function wake(ms = 120) { S.awake = Math.max(S.awake, performance.now() + ms); if (!S.raf) { S.last = performance.now(); S.raf = requestAnimationFrame(frame); } }
  const aim = (lat, lon) => { let y = -(lon + 90) * rad; const two = Math.PI * 2; y += Math.round((S.yaw - y) / two) * two; S.ty = y; S.tp = clamp(lat * rad, -1.2, 1.2); S.vy = 0; };
  const ray = new T.Raycaster(), hitBall = new T.Sphere(new T.Vector3(), 1), pick = e => {
    const b = canvas.getBoundingClientRect(); ray.setFromCamera(new T.Vector2((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2), cam);
    const p = ray.ray.intersectSphere(hitBall, new T.Vector3()); if (!p) return null; ball.worldToLocal(p); const lat = Math.asin(clamp(p.y, -1, 1)) / rad; let lon = Math.atan2(p.z, -p.x) / rad - 180; lon = ((lon + 540) % 360) - 180;
    // Tiny states are hard to hit, so a nearby bar counts too.
    const id = ids[Math.min(geo.h - 1, Math.floor((90 - lat) / 180 * geo.h)) * geo.w + Math.floor((lon + 180) / 360 * geo.w) % geo.w]; if (id) return { n: id, key: geo.shapes[id - 1].id, name: geo.shapes[id - 1].name };
    let best = null, bd = 2.2; for (const k of keys) { const q = S.where[k], d = Math.hypot(q[0] - lat, (((q[1] - lon + 540) % 360) - 180) * Math.cos(lat * rad)); if (d < bd) { bd = d; best = k; } } return best && { n: 0, key: best };
  };
  canvas.addEventListener('pointerdown', e => { S.drag = { x: e.clientX, y: e.clientY, yaw: S.yaw, pitch: S.pitch, far: 0, lx: e.clientX, lt: performance.now() }; try { canvas.setPointerCapture(e.pointerId); } catch { } S.opt.onHover?.(null); wake(); });
  canvas.addEventListener('pointermove', e => {
    if (S.drag) { const s = 2.1 * (S.dist - .9) / canvas.clientHeight / 2, dx = e.clientX - S.drag.x, dy = e.clientY - S.drag.y; S.drag.far = Math.max(S.drag.far, Math.hypot(dx, dy)); S.yaw = S.ty = S.drag.yaw + dx * s; if (e.pointerType === 'mouse') S.pitch = S.tp = clamp(S.drag.pitch + dy * s, -1.35, 1.35); const n = performance.now(); if (n > S.drag.lt) S.vy = clamp((e.clientX - S.drag.lx) * s / ((n - S.drag.lt) / 1000), -4, 4); S.drag.lx = e.clientX; S.drag.lt = n; return wake(); }
    if (e.pointerType !== 'mouse') return; const h = pick(e); if (U.hov.value !== (h?.n || 0)) { U.hov.value = h?.n || 0; wake(); } canvas.style.cursor = h?.key && S.opt.onPick ? 'pointer' : 'grab'; S.opt.onHover?.(h, e);
  });
  const end = e => { const d = S.drag; if (!d) return; S.drag = null; if (performance.now() - d.lt > 80 || still()) S.vy = 0; if (d.far < 6 && e.type === 'pointerup') { S.vy = 0; const h = pick(e); if (h?.key) S.opt.onPick?.(h.key); } wake(); };
  canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end); canvas.addEventListener('pointerleave', () => { U.hov.value = 0; S.opt.onHover?.(null); wake(); });
  canvas.addEventListener('keydown', e => { const k = { ArrowLeft: [.25, 0], ArrowRight: [-.25, 0], ArrowUp: [0, .2], ArrowDown: [0, -.2] }[e.key]; if (!k) return; e.preventDefault(); S.ty += k[0]; S.tp = clamp(S.tp + k[1], -1.35, 1.35); wake(); });
  const ro = new ResizeObserver(fit), io = new IntersectionObserver(l => { S.seen = l.at(-1).isIntersecting; if (S.seen) wake(); }); document.addEventListener('visibilitychange', () => wake());

  const api = {
    attach(el, opt) { ro.disconnect(); io.disconnect(); S.el = el; S.opt = opt; S.where = opt.where; S.seen = true; canvas.setAttribute('aria-label', opt.label || 'Globe'); el.append(canvas, layer); ro.observe(el); io.observe(el); fit(); ren.render(scene, cam); },
    // fill(key) -> css colour, bars {key: 0..1} (negative = below zero)
    paint({ fill, bars: vals, base = '#4b4a44' }) {
      const css = getComputedStyle(S.el), hex = c => { const m = /var\((--[\w-]+)\)/.exec(c); return m ? css.getPropertyValue(m[1]).trim() : c; };
      A.image.data.set(B.image.data); geo.shapes.forEach((s, i) => { col.set(hex((s.id && fill?.(s.id)) || base)); const o = (i + 1) * 4; B.image.data[o] = col.r * 255; B.image.data[o + 1] = col.g * 255; B.image.data[o + 2] = col.b * 255; B.image.data[o + 3] = 255; });
      A.needsUpdate = B.needsUpdate = true; U.k.value = 0;
      if (vals) { const had = {}; keys.forEach((k, i) => had[k] = now[i]); const list = [...new Set([...Object.keys(vals), ...keys])].filter(k => S.where[k]).slice(0, N); keys.length = 0; keys.push(...list); list.forEach((k, i) => { now[i] = had[k] || 0; goal[i] = Math.abs(vals[k] || 0) * .34; bars.setColorAt(i, col.set((vals[k] || 0) < 0 ? '#eb6263' : '#ffd21f')); }); bars.count = list.length; if (bars.instanceColor) bars.instanceColor.needsUpdate = true; }
      else goal.fill(0); S.dirty = true; wake();
    },
    // Fly to a set of countries, ring them, name them and join the first to the others.
    focus(ks, { dist, names = {}, join = true, rings: ringed = true } = {}) {
      ks = ks.filter(k => S.where[k]); extra.children.slice().forEach(o => { o.geometry.dispose(); o.material.dispose(); extra.remove(o); }); arcs = []; rings = []; tags = []; layer.innerHTML = ''; S.start = performance.now();
      if (!ks.length) { S.td = dist || 5.4; return wake(); }
      const pts = ks.map(k => spot(...S.where[k])), mid = pts.reduce((a, p, i) => a.addScaledVector(p, i ? 1 : 1.7), new T.Vector3()); if (mid.length() < .25) mid.copy(pts[0]); mid.normalize();
      const spread = Math.max(...pts.map(p => p.angleTo(mid))); aim(clamp(Math.asin(mid.y) / rad, -42, 42), Math.atan2(mid.z, -mid.x) / rad - 180); S.td = dist || clamp(3.9 + spread * 1.1, 3.9, 5);
      ks.forEach((k, i) => {
        if (ringed) { const r = new T.Mesh(new T.RingGeometry(.072, .084, 48), new T.MeshBasicMaterial({ color: '#ffd21f', transparent: true, side: T.DoubleSide, depthWrite: false })); r.position.copy(pts[i]).multiplyScalar(1.004); r.lookAt(pts[i].clone().multiplyScalar(2)); r.userData.off = i * .3; rings.push(r); extra.add(r); }
        const n = document.createElement('span'); n.textContent = names[k] || ''; if (n.textContent) { layer.append(n); tags.push({ v: pts[i].clone().multiplyScalar(1.02), n }); }
        if (join && i) { const a = pts[0], ang = a.angleTo(pts[i]), m = a.clone().add(pts[i]).normalize().multiplyScalar(1 + ang * .62); const t = new T.Mesh(new T.TubeGeometry(new T.QuadraticBezierCurve3(a, m, pts[i]), 60, .0055, 6), new T.MeshBasicMaterial({ color: '#ffd21f' })); arcs.push(t); extra.add(t); }
      }); wake();
    },
    zoom(f) { S.td = clamp(S.td * f, 2.4, 6.2); wake(); }, state: S, info: () => ren.info,
  };
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); canvas.remove(); G = null; making = null; });
  return api;
}
// Resolves to null when 3D is not possible, so the caller can draw the flat map.
export async function globe(el, opt) { try { G ||= await (making ||= build()); if (!el.isConnected) return null; G.attach(el, opt); return G; } catch (e) { console.warn('3D is not available:', e.message); making = null; return null; } }
