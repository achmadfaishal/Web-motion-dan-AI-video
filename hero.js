/* Hero scene: me in the middle facing forward, my videos circling, and loose cubes in the light.
   One world unit is one CSS pixel at z = 0, so the scene lines up with the page.
   The videos come from the list in index.html (#works): edit that list, not this file. */
import * as THREE from './lib/three.min.js';
import { makePerson } from './person.js';

const hero = document.getElementById('hero');
const stage = document.getElementById('stage');
const reelButton = document.getElementById('reel-button');
const textBox = document.getElementById('hero-text');
const works = [...document.querySelectorAll('#works > li > *')];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

const SPEED = 0.2;       // radians per second around me
const TILT = -0.12;      // lean of the orbit
const PUSH = 95;         // how far around the pointer the cubes react, in px
const COLORS = ['#ff4d2e', '#ffb04a', '#f7ffc9', '#ff7a3c'];

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('scene'), alpha: true, antialias: true });
} catch (e) {
  document.documentElement.classList.add('no-3d');
}
if (renderer) start();

function start() {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 10, 9000);
  const loader = new THREE.TextureLoader();
  const pointer = { x: 0, y: 0, inside: false, ndc: new THREE.Vector2() };
  const mix = (a, b, t) => a + (b - a) * t;
  let W = 0, H = 0, camZ = 1, clock = 0, last = 0, running = false;

  const key = new THREE.DirectionalLight('#ffffff', 1.4);
  key.position.set(-300, 400, 500);
  const fire = new THREE.DirectionalLight('#ffb04a', 2.2);
  fire.position.set(200, -600, 200);
  scene.add(key, fire, new THREE.HemisphereLight('#fff1dc', '#ff4d2e', 1.1));

  const rig = new THREE.Group(); // me and the orbit, centred on #stage
  scene.add(rig);
  const ring = makeRing();
  const shade = makeShade();
  const halo = makeHalo();
  rig.add(halo, shade, ring);
  const cards = works.map(makeCard);
  let me = null;
  makePerson(document.getElementById('me-photo')).then((p) => {
    me = p;
    rig.add(p.group);
    draw(1 / 60);
    hero.classList.add('is-live'); // fades out the plain photo that stood in until now
    startVideos();
  }).catch(startVideos);

  /* ---------- Shapes ---------- */
  function roundRect(w, h, r) {
    const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
    s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0);
    s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2);
    s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
    s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
    return s;
  }
  function plate(w, h, r) {
    const g = new THREE.ShapeGeometry(roundRect(w, h, r), 16), p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h + 0.5);
    return g;
  }
  function videoTexture(onReady) {
    const v = document.createElement('video');
    Object.assign(v, { muted: true, loop: true, playsInline: true, preload: 'auto' });
    v.addEventListener('playing', () => {
      const t = new THREE.VideoTexture(v);
      t.colorSpace = THREE.SRGBColorSpace;
      onReady(t);
    }, { once: true });
    return v;
  }

  /* ---------- One circling video ---------- */
  function makeCard(el, i) {
    const wide = 'wide' in el.dataset, w = wide ? 1 : 0.5625, h = wide ? 0.5625 : 1;
    const group = new THREE.Group();
    const frame = new THREE.Mesh(plate(w + 0.028, h + 0.028, 0.07), new THREE.MeshBasicMaterial({ color: '#f6f3ee' }));
    frame.position.z = -0.012;
    const back = new THREE.Mesh(plate(w + 0.028, h + 0.028, 0.07), new THREE.MeshBasicMaterial({ color: '#17130f', side: THREE.BackSide }));
    back.position.z = -0.016;
    const face = new THREE.Mesh(plate(w, h, 0.058), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
    group.add(frame, back, face);
    const show = (t) => { face.material.map = t; face.material.needsUpdate = true; };
    loader.load(el.dataset.poster, (t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      if (!face.material.map) show(t);
      if (!running) draw(1 / 60);
    });
    const video = el.dataset.loop && !calm ? videoTexture(show) : null;
    face.userData.card = i;
    rig.add(group);
    return { el, group, face, frame, video, wide, angle: (i / works.length) * Math.PI * 2, lift: 0, focused: false };
  }

  // Posters show first. The moving versions load one after another, once I am on screen.
  function startVideos() {
    cards.filter((c) => c.video).forEach((c, i) => setTimeout(() => {
      c.video.src = c.el.dataset.loop;
      if (running) c.video.play().catch(() => {});
    }, 250 + i * 200));
  }

  function makeRing() {
    const pts = Array.from({ length: 129 }, (_, i) => new THREE.Vector3(Math.cos(i / 64 * Math.PI), Math.sin(i / 64 * Math.PI), 0));
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineDashedMaterial({ color: '#f7ffc9', transparent: true, opacity: 0.55, dashSize: 0.045, gapSize: 0.035 }));
    line.computeLineDistances();
    return line;
  }
  function makeHalo() { // light behind me, so dark hair and shirt stand out
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d'), r = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    r.addColorStop(0, 'rgba(255,190,96,.95)'); r.addColorStop(0.28, 'rgba(255,120,52,.8)'); r.addColorStop(0.6, 'rgba(255,77,46,.32)'); r.addColorStop(1, 'rgba(255,77,46,0)');
    g.fillStyle = r; g.fillRect(0, 0, 256, 256);
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
  }
  function makeShade() {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, 'rgba(40,8,0,.75)'); r.addColorStop(1, 'rgba(40,8,0,0)');
    g.fillStyle = r; g.fillRect(0, 0, 128, 128);
    return new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
  }

  /* ---------- Loose cubes on springs ---------- */
  const box = new THREE.BoxGeometry(1, 1, 1);
  const cubeMaterial = new THREE.MeshLambertMaterial();
  const dummy = new THREE.Object3D(), color = new THREE.Color();
  let swarm = null;

  function buildSwarm(r) {
    const zones = [...textBox.querySelectorAll('h1, p, a')].map((n) => {
      const q = n.getBoundingClientRect();
      return [q.left - r.left - 30, q.top - r.top - 24, q.right - r.left + 30, q.bottom - r.top + 24];
    });
    const big = W > 820, list = [], base = H * 1.02, reach = H * 0.66;
    for (let tries = 0; list.length < (big ? 620 : 240) && tries < 20000; tries++) {
      const x = Math.random() * W, y = Math.random() * H;
      const d = Math.hypot((x - W / 2) / (W * 0.52), (y - base) / reach);
      if (Math.random() > Math.exp(-(((d - 0.86) * 4) ** 2))) continue;
      if (zones.some((z) => x > z[0] && x < z[2] && y > z[1] && y < z[3])) continue;
      const z = -260 - Math.random() * 320, k = (camZ - z) / camZ; // k keeps it under the same screen point
      const c = { hx: (x - W / 2) * k, hy: (H / 2 - y) * k, hz: z, size: (big ? 9 : 6) + Math.random() * (big ? 8 : 5), wait: Math.random() * 0.25, bob: 3 + Math.random() * 7, phase: Math.random() * 6.28, k, vx: 0, vy: 0, vz: 0 };
      c.x = c.hx; c.y = calm || clock > 2 ? c.hy : -H * 0.8; c.z = c.hz;
      list.push(c);
    }
    if (swarm) { swarm.mesh.removeFromParent(); swarm.mesh.dispose(); }
    const mesh = new THREE.InstancedMesh(box, cubeMaterial, list.length);
    mesh.frustumCulled = false;
    list.forEach((_, i) => mesh.setColorAt(i, color.set(COLORS[Math.floor(Math.random() * 4)])));
    scene.add(mesh);
    swarm = { mesh, list };
  }

  function moveSwarm(dt) {
    swarm.list.forEach((c, i) => {
      if (clock > c.wait && !calm) {
        const hy = c.hy + Math.sin(clock * 0.9 + c.phase) * c.bob;
        let ax = (c.hx - c.x) * 60, ay = (hy - c.y) * 60, az = (c.hz - c.z) * 60;
        if (pointer.inside && clock > 1.4) {
          const dx = c.x / c.k - pointer.x, dy = c.y / c.k - pointer.y, d = Math.hypot(dx, dy) || 1;
          if (d < PUSH) { const f = (1 - d / PUSH) ** 2 * 9000; ax += (dx / d) * f; ay += (dy / d) * f; az += f; }
        }
        const drag = Math.exp(-9 * dt);
        c.vx = (c.vx + ax * dt) * drag; c.vy = (c.vy + ay * dt) * drag; c.vz = (c.vz + az * dt) * drag;
        c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt;
      }
      dummy.position.set(c.x, c.y, c.z);
      dummy.rotation.set((c.hy - c.y) * 0.012, (c.x - c.hx) * 0.012, c.phase * 0.12);
      dummy.scale.setScalar(c.size);
      dummy.updateMatrix();
      swarm.mesh.setMatrixAt(i, dummy.matrix);
    });
    swarm.mesh.instanceMatrix.needsUpdate = true;
  }

  /* ---------- Layout ---------- */
  let tall = 600, rx = 400, ry = 200, cardSize = 240;
  function build() {
    const r = hero.getBoundingClientRect(), b = stage.getBoundingClientRect();
    W = r.width; H = r.height;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    camZ = H / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    camera.updateProjectionMatrix();
    rig.position.set(b.left - r.left + b.width / 2 - W / 2, H / 2 - (b.top - r.top + b.height / 2), 0);
    tall = b.height * 0.86;
    rx = Math.min(W * (W > 820 ? 0.36 : 0.4), tall * 0.98);
    ry = tall * 0.27;
    cardSize = Math.min(tall * 0.42, W * 0.44);
    halo.scale.set(tall * 1.35, tall * 1.5, 1);
    halo.position.set(0, tall * 0.1, -tall * 0.42);
    ring.scale.set(rx, ry, 1);
    ring.rotation.z = TILT;
    ring.position.set(0, -tall * 0.1, -tall * 0.1);
    shade.scale.set(tall * 0.8, tall * 0.13, 1);
    shade.position.set(tall * 0.03, -tall * 0.55, tall * 0.02);
    buildSwarm(r);
  }

  /* ---------- Pointer ---------- */
  const ray = new THREE.Raycaster();
  let hot = -1, drag = null, spin = SPEED, push = 0, lift = 0;

  function pick() {
    if (!pointer.inside) return -1;
    ray.setFromCamera(pointer.ndc, camera);
    const hit = ray.intersectObjects([...cards.map((c) => c.face), ...(me ? [me.target] : [])], false)[0];
    if (!hit) return -1;
    return hit.object.userData.card ?? 'me';
  }
  function track(e) {
    const r = hero.getBoundingClientRect();
    pointer.x = e.clientX - r.left - W / 2;
    pointer.y = H / 2 - (e.clientY - r.top);
    pointer.inside = e.clientY < r.bottom && e.clientY > Math.max(r.top, 76);
    pointer.ndc.set(pointer.x / (W / 2), pointer.y / (H / 2));
  }

  /* ---------- Frame ---------- */
  function draw(dt) {
    const ease = calm ? 1 : 1 - Math.exp(-5 * dt), snap = calm ? 1 : 1 - Math.exp(-10 * dt);
    const focus = cards.findIndex((c) => c.focused);
    if (!drag) hot = focus > -1 ? focus : pick();
    hero.style.cursor = drag ? 'grabbing' : hot !== -1 ? 'pointer' : '';

    // The camera and I stay still, facing forward. A slow light keeps the shape readable.
    camera.position.set(0, 0, camZ);
    camera.lookAt(0, 0, 0);
    if (!calm) {
      key.position.x = Math.sin(clock * 0.55) * 620;
      fire.position.x = Math.cos(clock * 0.4) * 420;
    }

    const enter = calm ? 1 : Math.min(1, clock / 0.7), grown = 1 - (1 - enter) ** 3;
    spin += ((hot === -1 || drag ? SPEED : 0) - spin) * ease;
    push *= Math.exp(-2.2 * dt);
    const turn = calm ? 0 : (spin + push) * dt;

    lift += ((hot === 'me' ? 1 : 0) - lift) * snap;
    if (me) {
      me.group.scale.setScalar(tall * (1.12 + lift * 0.03));
      me.group.position.set(0, tall * 0.012 + (calm ? 0 : Math.sin(clock * 0.9) * 3), tall * 0.05);
    }

    cards.forEach((c, i) => {
      c.angle += turn;
      const a = c.angle - (1 - grown) * 2.6, z = Math.sin(a), near = (z + 1) / 2;
      c.lift += ((i === hot ? 1 : 0) - c.lift) * snap;
      const x0 = Math.cos(a) * rx * grown, y0 = -z * ry * grown - tall * 0.1;
      const size = cardSize * mix(0.56, 1, near) * grown * (1 + c.lift * 0.32);
      c.group.position.set(x0 * Math.cos(TILT) - y0 * Math.sin(TILT), x0 * Math.sin(TILT) + y0 * Math.cos(TILT) + c.lift * 14, z * tall * 0.3 + c.lift * (tall * 0.42 - z * tall * 0.3));
      c.group.scale.setScalar(Math.max(size, 0.001));
      const px = i === hot ? (pointer.x - rig.position.x - c.group.position.x) / size : 0;
      const py = i === hot ? (pointer.y - rig.position.y - c.group.position.y) / size : 0;
      c.group.rotation.set(mix(0, -py * 0.5, c.lift), mix(Math.cos(a) * 0.42, px * 0.6, c.lift), mix(-Math.cos(a) * 0.07, 0, c.lift));
      const dim = mix(mix(0.42, 1, Math.min(1, near * 1.5)), 1, c.lift);
      c.face.material.color.setScalar(dim);
      c.frame.material.color.set('#f6f3ee').multiplyScalar(dim);
    });

    moveSwarm(dt);
    renderer.render(scene, camera);
  }

  function loop(now) {
    if (!running) return;
    const dt = Math.min(Math.max((now - last) / 1000, 0.001), 1 / 30);
    last = now;
    clock += dt;
    draw(dt);
    requestAnimationFrame(loop);
  }

  build();
  draw(1 / 60);

  cards.forEach((c) => {
    c.el.addEventListener('focus', () => { c.focused = c.el.matches(':focus-visible'); if (!running) draw(1 / 60); });
    c.el.addEventListener('blur', () => { c.focused = false; if (!running) draw(1 / 60); });
  });

  const free = (e) => !e.target.closest('a, button, h1, p');
  hero.addEventListener('pointerdown', (e) => {
    track(e);
    if (free(e)) drag = { x: e.clientX, moved: 0, on: pick() };
  });
  addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse' || drag) track(e);
    if (drag) {
      const d = e.clientX - drag.x;
      drag.x = e.clientX;
      drag.moved += Math.abs(d);
      push = Math.max(-5, Math.min(5, push - d * 0.02));
    } else if (calm) draw(1 / 60);
  }, { passive: true });
  const release = (e) => {
    const d = drag;
    drag = null;
    if (e.pointerType !== 'mouse') pointer.inside = false;
    if (!d || d.moved > 8 || e.type !== 'pointerup') return;
    if (d.on === 'me') reelButton.click();
    else if (d.on > -1) cards[d.on].el.click();
  };
  addEventListener('pointerup', release);
  addEventListener('pointercancel', release);
  document.documentElement.addEventListener('pointerleave', () => { pointer.inside = false; });

  if (!calm) new IntersectionObserver(([e]) => {
    const was = running;
    running = e.isIntersecting;
    cards.forEach((c) => { if (c.video?.src) running ? c.video.play().catch(() => {}) : c.video.pause(); });
    if (running && !was) { last = performance.now(); requestAnimationFrame(loop); }
  }).observe(hero);

  let timer = 0, seen = `${W}x${H}`;
  const rebuild = () => { clearTimeout(timer); timer = setTimeout(() => { build(); if (!running) draw(1 / 60); }, 150); };
  new ResizeObserver(() => {
    const r = hero.getBoundingClientRect(), now = `${r.width}x${r.height}`;
    if (now !== seen) { seen = now; rebuild(); }
  }).observe(hero);
  document.fonts?.ready.then(rebuild);
}
