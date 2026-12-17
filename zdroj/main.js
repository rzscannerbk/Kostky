import * as THREE from 'three';
import * as C from 'cannon-es';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

const $ = id => document.getElementById(id);
const POCET = 3;

/* ---------- náhoda ---------- */
const rnd = () => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] / 4294967296; };
const mezi = (a, b) => a + rnd() * (b - a);

/* ---------- scéna ---------- */
const renderer = new THREE.WebGLRenderer({ canvas: $('stul'), antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(34, 1, 1, 80);
const pm = new THREE.PMREMGenerator(renderer);
scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.45;

const slunce = new THREE.DirectionalLight(0xfff0d8, 2.6);
slunce.position.set(-5, 13, -5);
slunce.castShadow = true;
slunce.shadow.mapSize.set(2048, 2048);
Object.assign(slunce.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 34 });
slunce.shadow.radius = 5;
slunce.shadow.bias = -0.0005;
slunce.shadow.normalBias = 0.02;
scene.add(slunce);

function platno(n, kresli) {
  const c = document.createElement('canvas'); c.width = c.height = n;
  kresli(c.getContext('2d'), n); return c;
}
/* plsť na stole */
const plst = new THREE.CanvasTexture(platno(512, (g, n) => {
  g.fillStyle = '#661626'; g.fillRect(0, 0, n, n);
  for (let i = 0; i < 26000; i++) {
    const s = Math.random();
    g.strokeStyle = s < .5 ? 'rgba(40,4,14,.16)' : 'rgba(225,120,130,.10)';
    const x = Math.random() * n, y = Math.random() * n, u = Math.random() * 6.28;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(u) * 5, y + Math.sin(u) * 5); g.stroke();
  }
}));
plst.wrapS = plst.wrapT = THREE.RepeatWrapping; plst.repeat.set(12, 12);
plst.colorSpace = THREE.SRGBColorSpace; plst.anisotropy = 4;
const deska = new THREE.Mesh(new THREE.PlaneGeometry(60, 60),
  new THREE.MeshStandardMaterial({ map: plst, roughness: 1, envMapIntensity: .5 }));
deska.rotation.x = -Math.PI / 2; deska.receiveShadow = true; scene.add(deska);

/* kostka: stěny v pořadí +x −x +y −y +z −z, protilehlé dávají 7 */
const STENY = [1, 6, 2, 5, 3, 4];
const OSY = [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]].map(v => new C.Vec3(...v));
const a = .25, b = .5, c = .75;
const OKA = { 1: [[b,b]], 2: [[a,a],[c,c]], 3: [[a,a],[b,b],[c,c]], 4: [[a,a],[a,c],[c,a],[c,c]],
  5: [[a,a],[a,c],[c,a],[c,c],[b,b]], 6: [[a,a],[a,b],[a,c],[c,a],[c,b],[c,c]] };
function materialSteny(h) {
  const r = h === 1 ? .13 : .092;
  const barva = new THREE.CanvasTexture(platno(256, (g, n) => {
    g.fillStyle = '#f6ecd6'; g.fillRect(0, 0, n, n);
    for (const [x, y] of OKA[h]) {
      const k = g.createRadialGradient(x*n, y*n - r*n*.3, 0, x*n, y*n, r*n);
      if (h === 1) { k.addColorStop(0, '#8e1522'); k.addColorStop(1, '#c22a36'); }
      else { k.addColorStop(0, '#0d0c10'); k.addColorStop(1, '#2b2730'); }
      g.fillStyle = k; g.beginPath(); g.arc(x*n, y*n, r*n, 0, 7); g.fill();
    }
  }));
  barva.colorSpace = THREE.SRGBColorSpace; barva.anisotropy = 8;
  const hloubka = new THREE.CanvasTexture(platno(256, (g, n) => {
    g.fillStyle = '#fff'; g.fillRect(0, 0, n, n);
    for (const [x, y] of OKA[h]) {
      const k = g.createRadialGradient(x*n, y*n, 0, x*n, y*n, r*n*1.08);
      k.addColorStop(0, '#000'); k.addColorStop(.55, '#444'); k.addColorStop(1, '#fff');
      g.fillStyle = k; g.beginPath(); g.arc(x*n, y*n, r*n*1.08, 0, 7); g.fill();
    }
  }));
  return new THREE.MeshPhysicalMaterial({ map: barva, bumpMap: hloubka, bumpScale: 4,
    roughness: .34, clearcoat: .55, clearcoatRoughness: .22 });
}
const materialy = STENY.map(materialSteny);
const tvar = new RoundedBoxGeometry(1, 1, 1, 5, .13);

/* ---------- fyzika ---------- */
const svet = new C.World({ gravity: new C.Vec3(0, -32, 0) });
svet.solver.iterations = 16;
const mK = new C.Material('kostka'), mS = new C.Material('stul'), mO = new C.Material('okraj');
svet.addContactMaterial(new C.ContactMaterial(mK, mO, { friction: 0, restitution: .55 })); // o okraj se kostka neopře
svet.addContactMaterial(new C.ContactMaterial(mK, mS, { friction: .32, restitution: .42 }));
svet.addContactMaterial(new C.ContactMaterial(mK, mK, { friction: .12, restitution: .45 }));
const podlaha = new C.Body({ mass: 0, material: mS, shape: new C.Plane() });
podlaha.quaternion.setFromEuler(-Math.PI / 2, 0, 0); svet.addBody(podlaha);
const steny = [Math.PI/2, -Math.PI/2, 0, Math.PI].map(u => {
  const t = new C.Body({ mass: 0, material: mO, shape: new C.Plane() });
  t.quaternion.setFromEuler(0, u, 0); svet.addBody(t); return t;
});
const pole = { x: 2.3, z0: -4, z1: 3 };

const kostky = Array.from({ length: POCET }, (_, i) => {
  const telo = new C.Body({ mass: 1, material: mK, shape: new C.Box(new C.Vec3(.5, .5, .5)),
    linearDamping: .12, angularDamping: .16 });
  svet.addBody(telo);
  const sit = new THREE.Mesh(tvar, materialy);
  sit.castShadow = sit.receiveShadow = true; scene.add(sit);
  telo.addEventListener('collide', e => cvak(Math.abs(e.contact.getImpactVelocityAlongNormal()), e.body.mass > 0));
  return { telo, sit, skok: -1 };
});

function horni(q) {
  let nej = -2, h = 0;
  OSY.forEach((o, i) => { const y = q.vmult(o).y; if (y > nej) { nej = y; h = STENY[i]; } });
  return { h, rovne: nej };
}
/* náhodné přeznačení stěn: každá ze 24 poloh krychle stejně pravděpodobná => poctivý hod */
function zamichejSteny(q) {
  const ctvrt = (x, y, z, n) => { const k = new C.Quaternion(); k.setFromAxisAngle(new C.Vec3(x, y, z), n * Math.PI / 2); return k; };
  const i = Math.floor(rnd() * 6), n = Math.floor(rnd() * 4);
  const nahoru = i < 4 ? ctvrt(1, 0, 0, i) : ctvrt(0, 0, 1, i === 4 ? 1 : 3);
  const r = q.mult(nahoru.mult(ctvrt(0, 1, 0, n))); r.normalize(); q.copy(r);
}

/* ---------- průběh hodu ---------- */
let stav = 'klid', casStavu = 0, tichoOd = 0, michaTresem = false, klidne = 0, zachrana = 3.2, zrychleni = { x: 0, z: 0 }, hodu = 0;

function zacniMichat(tresem) {
  if (stav !== 'klid') return;
  stav = 'micha'; casStavu = 0; michaTresem = tresem; tichoOd = performance.now();
  svet.gravity.set(0, 0, 0);
  document.body.classList.add('hazi'); document.body.classList.remove('vysledek');
  kostky.forEach(k => { k.skok = -1; k.sit.scale.setScalar(1);
    k.telo.angularVelocity.set(mezi(-16, 16), mezi(-16, 16), mezi(-16, 16)); });
  spust();
}
/* ťuknutí třemi prsty = tři šestky: let se spočítá dopředu a stěny se přeznačí tak, aby nahoře skončila šestka */
let sestky = false, nahravka = null, prehravka = null, snimekHry = 0;
function pripravSestky() {
  nahravka = { kroky: [], zvuky: [], hotovo: false };
  for (let n = 0; n < 4000 && !nahravka.hotovo; n++) {
    krok(DT);
    nahravka.kroky.push(kostky.map(({ telo }) => [telo.position.clone(), telo.quaternion.clone()]));
  }
  const n = nahravka; nahravka = null;
  const sest = OSY[STENY.indexOf(6)];
  kostky.forEach(({ telo }, i) => {
    let nahore = OSY[0], nej = -2;
    for (const o of OSY) { const y = telo.quaternion.vmult(o).y; if (y > nej) { nej = y; nahore = o; } }
    const zmena = new C.Quaternion();
    if (sest.dot(nahore) < -.5) zmena.setFromAxisAngle(new C.Vec3(0, 1, 0), Math.PI);
    else zmena.setFromVectors(sest, nahore);
    for (const k of n.kroky) k[i][1] = k[i][1].mult(zmena);
  });
  prehravka = n; snimekHry = 0; stav = 'leti';
  prehraj(); // kostky hned zpět na začátek letu, jinak probliknou v cíli
}
function prehraj() {
  prehravka.kroky[snimekHry].forEach(([p, q], i) => { kostky[i].telo.position.copy(p); kostky[i].telo.quaternion.copy(q); });
  for (const z of prehravka.zvuky) if (z[0] === snimekHry) cvak(z[1], z[2]);
  if (++snimekHry >= prehravka.kroky.length) { prehravka = null; dopadlo(); }
}
function pust() {
  stav = 'leti'; casStavu = 0; klidne = 0; zachrana = 3.2;
  svet.gravity.set(0, -32, 0);
  const smer = mezi(-.35, .35);
  kostky.forEach(({ telo }) => {
    zamichejSteny(telo.quaternion);
    telo.velocity.set(Math.sin(smer) * 13 + mezi(-3, 3), mezi(-3, 2), -mezi(9, 15));
    telo.angularVelocity.set(mezi(-24, -8), mezi(-14, 14), mezi(-18, 18));
  });
  if (sestky) { sestky = false; pripravSestky(); }
}
function krok(dt) {
  if (prehravka) return prehraj();
  casStavu += dt;
  if (stav === 'micha') {
    const zc = pole.z1 - 1.6;
    kostky.forEach(({ telo }, i) => {
      const u = casStavu * 11 + i * Math.PI * 2 / 3;
      const cx = Math.cos(u) * .95 + zrychleni.x, cy = 3 + Math.sin(casStavu * 17 + i) * .35, cz = zc + Math.sin(u) * .95 + zrychleni.z;
      const p = telo.position, v = telo.velocity;
      v.set(v.x + ((cx - p.x) * 90 - v.x * 14) * dt, v.y + ((cy - p.y) * 90 - v.y * 14) * dt, v.z + ((cz - p.z) * 90 - v.z * 14) * dt);
      const w = telo.angularVelocity;
      if (w.length() < 12) w.set(w.x + mezi(-6, 6), w.y + mezi(-6, 6), w.z + mezi(-6, 6));
    });
  }
  if (stav === 'leti') for (const { telo } of kostky) { // co leží na jiné kostce, hned sklouzne na stůl
    const p = telo.position;
    telo.linearDamping = casStavu > 2 ? .5 : .12; telo.angularDamping = casStavu > 2 ? .5 : .16;
    if (casStavu > .5 && p.y > .52 && telo.velocity.length() < 1.5) { // opřená o okraj: odtáhnout ke středu
      const kx = Math.abs(p.x) > pole.x - .75 ? -Math.sign(p.x) : 0, kz = p.z > pole.z1 - .75 ? -1 : p.z < pole.z0 + .75 ? 1 : 0;
      telo.velocity.x += kx * 22 * dt; telo.velocity.z += kz * 22 * dt;
      // na hraně: doklopit na stěnu, která už je nejvýš
      let osa = null, nej = -2;
      for (const o of OSY) { const w = telo.quaternion.vmult(o); if (w.y > nej) { nej = w.y; osa = w; } }
      const n = Math.hypot(osa.x, osa.z);
      if (n > .05) { telo.angularVelocity.x -= osa.z / n * 60 * dt; telo.angularVelocity.z += osa.x / n * 60 * dt; telo.velocity.y += 10 * dt; }
    }
    if (casStavu < .5 || p.y < .62 || p.y > 1.9 || telo.velocity.length() > 5) continue;
    const pod = kostky.filter(k => k.telo !== telo && k.telo.position.y < p.y - .05)
      .sort((m, n) => m.telo.position.distanceSquared(p) - n.telo.position.distanceSquared(p))[0];
    if (!pod) continue;
    let dx = p.x - pod.telo.position.x - p.x * .35, dz = p.z - pod.telo.position.z - (p.z - (pole.z0 + pole.z1) / 2) * .35;
    const d = Math.hypot(dx, dz) || 1;
    telo.velocity.x += dx / d * 26 * dt; telo.velocity.z += dz / d * 26 * dt; telo.wakeUp();
  }
  svet.step(dt);
  for (const { telo: { position: p, velocity: v } } of kostky) { // pojistka proti proletění stěnou
    if (Math.abs(p.x) > pole.x) { p.x = Math.sign(p.x) * (pole.x - .5); v.x *= -.4; }
    if (p.z < pole.z0) { p.z = pole.z0 + .5; v.z *= -.4; }
    if (p.z > pole.z1) { p.z = pole.z1 - .5; v.z *= -.4; }
    if (p.y < .3) { p.y = .5; v.y = 0; }
  }
  if (stav === 'micha' && casStavu > .5 && (!michaTresem || performance.now() - tichoOd > 260)) pust();
  else if (stav === 'leti') {
    const stoji = kostky.every(({ telo }) => telo.velocity.length() < .2 && telo.angularVelocity.length() < .25);
    klidne = stoji ? klidne + dt : 0;
    const pomoc = casStavu > zachrana; // vzácně zaklíněná kostka: nečekat na úplné zastavení
    if (pomoc) zachrana += 1.3;
    if (klidne > .16 || pomoc) {
      const krive = kostky.filter(({ telo }) => horni(telo.quaternion).rovne < .985 || telo.position.y > .62);
      if (krive.length) { // opřená nebo stojící na jiné: šťouchnout a nechat dopadnout
        klidne = 0;
        krive.forEach(({ telo }) => { telo.velocity.set(-telo.position.x * 1.5 + mezi(-2, 2), 6, ((pole.z0 + pole.z1) / 2 - telo.position.z) * 1.2 + mezi(-2, 2)); telo.angularVelocity.set(mezi(-12, 12), mezi(-12, 12), mezi(-12, 12)); });
      } else if (klidne > .16) dopadlo();
    }
  }
}

let casovace = [];
function dopadlo() {
  if (nahravka) { nahravka.hotovo = true; return; }
  stav = 'soucet'; hodu++;
  kostky.forEach(({ telo }) => { telo.velocity.setZero(); telo.angularVelocity.setZero(); });
  const serazene = [...kostky].sort((p, q) => p.telo.position.x - q.telo.position.x);
  const h = serazene.map(k => horni(k.telo.quaternion).h);
  const celkem = h.reduce((p, q) => p + q, 0);
  $('rozpis').textContent = ''; $('soucet').textContent = '';
  document.body.classList.remove('hazi'); document.body.classList.add('vysledek');
  let s = 0;
  casovace = h.map((x, i) => setTimeout(() => {
    s += x; serazene[i].skok = 0; spust();
    $('soucet').textContent = s;
    $('soucet').animate?.([{ transform: 'scale(1.16)' }, { transform: 'scale(1)' }], { duration: 220, easing: 'cubic-bezier(.2,.8,.3,1)' });
    $('rozpis').textContent = h.slice(0, i + 1).join(' + ');
    ton(i);
    if (i === POCET - 1) {
      $('hlas').textContent = `Součet ${celkem}: ${h.join(' + ')}`;
      setTimeout(() => { stav = 'klid'; razy = []; }, 250);
    }
  }, 90 + i * 210));
  window.__posledni = { h, celkem };
}

/* ---------- vykreslování (běží jen když se něco hýbe) ---------- */
let bezi = false, minule = 0, zbytek = 0;
const DT = 1 / 120;
function spust() { if (!bezi && !window.__stop) { bezi = true; minule = performance.now(); requestAnimationFrame(snimek); } }
function kresli() {
  kostky.forEach(k => { k.sit.position.copy(k.telo.position); k.sit.quaternion.copy(k.telo.quaternion);
    if (k.skok >= 0) k.sit.scale.setScalar(1 + .16 * Math.sin(Math.min(k.skok, 1) * Math.PI)), k.sit.position.y += .08 * Math.sin(Math.min(k.skok, 1) * Math.PI); });
  renderer.render(scene, camera);
}
function snimek(t) {
  const d = Math.min(.05, Math.max(0, (t - minule) / 1000)); minule = t;
  if (stav === 'micha' || stav === 'leti') {
    zbytek += d;
    while (zbytek >= DT && (stav === 'micha' || stav === 'leti')) { krok(DT); zbytek -= DT; }
  }
  zrychleni.x *= .9; zrychleni.z *= .9;
  kostky.forEach(k => { if (k.skok >= 0) { k.skok += d / .28; if (k.skok >= 1) { k.skok = -1; k.sit.scale.setScalar(1); } } });
  kresli();
  if (stav === 'micha' || stav === 'leti' || kostky.some(k => k.skok >= 0)) requestAnimationFrame(snimek);
  else bezi = false;
}

/* ---------- velikost stolu podle displeje ---------- */
function naPodlahu(nx, ny) {
  const v = new THREE.Vector3(nx, ny, .5).unproject(camera).sub(camera.position);
  return v.multiplyScalar(-camera.position.y / v.y).add(camera.position);
}
function rozmer() {
  const w = innerWidth;
  // z plochy iPhonu bývá innerHeight kratší než displej a dole by zůstal pruh
  const zPlochy = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  const h = zPlochy && innerHeight > w ? Math.max(innerHeight, screen.height) : innerHeight;
  document.documentElement.style.setProperty('--h', h + 'px');
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  const naSirku = w > h;
  const polovina = naSirku ? 3.0 : 2.55; // polovina viditelné kratší strany
  const t = Math.tan(camera.fov * Math.PI / 360);
  const vzd = naSirku ? polovina / t : polovina / (t * camera.aspect);
  camera.position.set(0, vzd * .97, vzd * .24);
  camera.lookAt(0, 0, 0); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  const dole = naSirku ? -.92 : -1 + 2 * Math.min(.38, (215 + h - innerHeight) / h);
  const A = naPodlahu(-1, dole), B = naPodlahu(0, naSirku ? .8 : .74);
  pole.x = Math.max(1.8, Math.min(-A.x - .12, naSirku ? 3.4 : 9)); pole.z1 = A.z; pole.z0 = Math.max(B.z, A.z - 8);
  steny[0].position.set(-pole.x, 0, 0); steny[1].position.set(pole.x, 0, 0);
  steny[2].position.set(0, 0, pole.z0); steny[3].position.set(0, 0, pole.z1);
  if (stav !== 'micha' && stav !== 'leti') {
    const stred = (pole.z0 + pole.z1) / 2;
    kostky.forEach(({ telo }, i) => {
      if (!hodu) { telo.position.set((i - 1) * 1.3, .5, stred + [.25, -.35, .15][i]);
        const o = new C.Quaternion(); o.setFromEuler([0, -Math.PI/2, 0][i], 0, [0, 0, Math.PI/2][i]);
        const y = new C.Quaternion(); y.setFromEuler(0, [.35, -.2, .6][i], 0); telo.quaternion.copy(y.mult(o)); }
      telo.position.x = Math.max(-pole.x + .7, Math.min(pole.x - .7, telo.position.x));
      telo.position.z = Math.max(pole.z0 + .7, Math.min(pole.z1 - .7, telo.position.z));
    });
  }
  kresli();
}
addEventListener('resize', rozmer);
addEventListener('orientationchange', () => setTimeout(rozmer, 250));

/* ---------- zvuk ---------- */
let zvuk = null, vystup = null, sum = null, ztlumeno = false, posledniCvak = 0;
try { ztlumeno = localStorage.getItem('kostky-ticho') === '1'; } catch {}
function odemkniZvuk() {
  const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
  // bez tohoto iPhone v tichém režimu zvuk stránky ztlumí
  try { if (navigator.audioSession) navigator.audioSession.type = ztlumeno ? 'auto' : 'playback'; } catch {}
  if (!zvuk) { zvuk = new A();
    vystup = zvuk.createDynamicsCompressor(); vystup.threshold.value = -10; vystup.ratio.value = 8;
    vystup.attack.value = .001; vystup.release.value = .06; vystup.connect(zvuk.destination); sum = zvuk.createBuffer(1, zvuk.sampleRate * .08, zvuk.sampleRate);
    const d = sum.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / d.length * 9); }
  if (zvuk.state !== 'running') {
    zvuk.resume().catch(() => {});
    const s = zvuk.createBufferSource(); s.buffer = zvuk.createBuffer(1, 1, zvuk.sampleRate); s.connect(vystup); s.start(); // odemknutí v Safari
  }
}
function cvak(sila, oKostku) {
  if (nahravka) { nahravka.zvuky.push([nahravka.kroky.length, sila, oKostku]); return; }
  if (ztlumeno || !zvuk || zvuk.state !== 'running' || sila < 1.2) return;
  const t = zvuk.currentTime; if (t - posledniCvak < .022) return; posledniCvak = t;
  const s = zvuk.createBufferSource(), f = zvuk.createBiquadFilter(), g = zvuk.createGain();
  s.buffer = sum; f.type = 'bandpass'; f.Q.value = oKostku ? 5 : 1.4;
  f.frequency.value = (oKostku ? 2700 : 620) * (.85 + Math.random() * .3);
  g.gain.value = Math.min(1, sila / 13) * (oKostku ? 3.5 : 3);
  s.connect(f).connect(g).connect(vystup); s.start();
  const o = zvuk.createOscillator(), h = zvuk.createGain(), f0 = (oKostku ? 1250 : 210) * (.9 + Math.random() * .2); // tělo úderu
  o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f0 * .6, t + .05);
  h.gain.setValueAtTime(Math.min(1, sila / 13) * (oKostku ? .3 : .55), t); h.gain.exponentialRampToValueAtTime(.001, t + (oKostku ? .035 : .08));
  o.connect(h).connect(vystup); o.start(t); o.stop(t + .09);
}
function ton(i) {
  if (ztlumeno || !zvuk || zvuk.state !== 'running') return;
  const t = zvuk.currentTime, o = zvuk.createOscillator(), g = zvuk.createGain();
  o.type = 'triangle'; o.frequency.value = [392, 494, 587][i];
  g.gain.setValueAtTime(.3, t); g.gain.exponentialRampToValueAtTime(.001, t + .22);
  o.connect(g).connect(vystup); o.start(t); o.stop(t + .24);
}
function ukazZvuk() { $('zvuk').setAttribute('aria-pressed', String(!ztlumeno)); $('zvuk').setAttribute('aria-label', ztlumeno ? 'Zapnout zvuk' : 'Vypnout zvuk'); }
$('zvuk').onclick = () => { ztlumeno = !ztlumeno; try { localStorage.setItem('kostky-ticho', ztlumeno ? '1' : '0'); } catch {} odemkniZvuk(); ukazZvuk(); };
ukazZvuk();

/* ---------- třesení ---------- */
let razy = [], pohybJde = false, posl = null;
const PRAH = 11; // m/s² bez gravitace
function pohyb(e) {
  let z = e.acceleration;
  if (!z || z.x === null) { // zařízení bez gyroskopu: gravitaci odečteme filtrem
    const g = e.accelerationIncludingGravity; if (!g || g.x === null) return;
    posl = posl ? { x: posl.x*.9 + g.x*.1, y: posl.y*.9 + g.y*.1, z: posl.z*.9 + g.z*.1 } : { x: g.x, y: g.y, z: g.z };
    z = { x: g.x - posl.x, y: g.y - posl.y, z: g.z - posl.z };
  }
  if (!pohybJde) { pohybJde = true; navod(); }
  const sila = Math.hypot(z.x, z.y, z.z), ted = performance.now();
  if (sila < PRAH) return;
  if (stav === 'micha') { michaTresem = true; tichoOd = ted;
    zrychleni.x = Math.max(-.8, Math.min(.8, -z.x * .03)); zrychleni.z = Math.max(-.8, Math.min(.8, z.y * .03)); return; }
  if (stav !== 'klid') return;
  // hod spustí až druhý prudký pohyb opačným směrem, ne pouhé položení telefonu
  razy = razy.filter(r => ted - r.t < 700);
  const opacny = razy.some(r => r.x*z.x + r.y*z.y + r.z*z.z < 0);
  razy.push({ t: ted, x: z.x, y: z.y, z: z.z });
  if (opacny) { razy = []; zacniMichat(true); }
}
const trebaPovolit = typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function';
let povoleni = trebaPovolit ? 'ceka' : 'ok';
function navod() {
  $('povolit').hidden = !(trebaPovolit && povoleni === 'ceka' && isSecureContext);
  $('navod').textContent = povoleni === 'ne' ? 'Pohyb je zakázaný. Házej ťuknutím, nebo aplikaci zavři a znovu otevři.'
    : !isSecureContext ? 'Třesení funguje jen z adresy https. Zatím házej ťuknutím.'
    : '';
  $('navod').hidden = !$('navod').textContent;
}
async function povol(gesto) {
  try { const r = await DeviceMotionEvent.requestPermission(); povoleni = r === 'granted' ? 'dano' : gesto ? 'ne' : 'ceka'; }
  catch { if (gesto) povoleni = 'ne'; }
  if (povoleni === 'dano') addEventListener('devicemotion', pohyb);
  navod();
}
$('povolit').onclick = () => { odemkniZvuk(); povol(true).then(odemkniZvuk); }; // dialog zvuk přeruší, proto znovu
document.addEventListener('visibilitychange', () => { if (!document.hidden && zvuk) odemkniZvuk(); });
if (trebaPovolit) povol(false); // dříve udělené povolení projde bez ťuknutí
else addEventListener('devicemotion', pohyb);
navod();

const prsty = new Set();
let pocetPrstu = 0;
$('stul').addEventListener('pointerdown', e => {
  if (e.isPrimary) { prsty.clear(); pocetPrstu = 0; }
  prsty.add(e.pointerId);
  if (++pocetPrstu === 3 && stav === 'klid') { sestky = true; zacniMichat(false); }
});
function prstPryc(e) {
  if (!prsty.delete(e.pointerId) || prsty.size) return;
  if (e.type === 'pointerup' && pocetPrstu < 3 && stav === 'klid') { sestky = false; zacniMichat(false); }
}
$('stul').addEventListener('pointerup', e => { odemkniZvuk(); prstPryc(e); });
$('stul').addEventListener('pointercancel', prstPryc);
addEventListener('touchend', odemkniZvuk, { passive: true });
addEventListener('keydown', e => { if ((e.code === 'Space' || e.code === 'Enter') && e.target.tagName !== 'BUTTON') { e.preventDefault(); odemkniZvuk(); zacniMichat(false); } });

rozmer();
if ('serviceWorker' in navigator && isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => {});

/* pro testy: hod bez čekání na obrazovku */
window.__test = { rozmer, kresli, krok, pole, kostky, stav: () => stav, nula() { casovace.forEach(clearTimeout); stav = 'klid'; }, sestky() { sestky = true; }, zacni: zacniMichat,
  hod() { casovace.forEach(clearTimeout); stav = 'klid'; zacniMichat(false); let n = 0; while (stav !== 'soucet' && n < 4000) { krok(DT); n++; } casovace.forEach(clearTimeout); return { ...window.__posledni, n, ok: stav === 'soucet' }; } };
