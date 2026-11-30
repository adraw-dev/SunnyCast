// Extras del estilo 3D: accesorios en 3D y luz RGB del teclado.
//
// La escena 3D del motor no usa luces de three.js: todo se sombrea con shaders propios.
// Aquí usamos el mismo modelo de luz que sus auriculares (luz fija, sombreado "wrap",
// brillo especular y borde Fresnel) para que los accesorios parezcan parte de la escena.
//
// Coordenadas: los accesorios de cabeza cuelgan de `engine.headMount` (centro de la cabeza;
// ojos en x = ±0.232, y = 0.105; coronilla ≈ 0.48). Los de oreja, del grupo de la oreja
// derecha. Los de cuello, de un grupo que copia cada fotograma la posición del collar.

import { lightAt, isLit } from './rgb.js';

// ------------------------------------------------------------------ material "de la casa"

function toonMat(THREE, color, { spec = 0.22, rim = 0.2, rimColor = '#ffffff', opacity = 1, map = null, side } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uBase: { value: new THREE.Color(color) },
      uRim: { value: new THREE.Color(rimColor) },
      uSpec: { value: spec },
      uRimAmt: { value: rim },
      uOpacity: { value: opacity },
      uMap: { value: map },
    },
    defines: map ? { USE_MAP_TEX: '' } : {},
    transparent: opacity < 1,
    depthWrite: opacity >= 1,
    side: side ?? THREE.FrontSide,
    vertexShader: `
      varying vec3 vNormalV;
      varying vec3 vViewPos;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;
        vNormalV = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uBase;
      uniform vec3 uRim;
      uniform float uSpec;
      uniform float uRimAmt;
      uniform float uOpacity;
      #ifdef USE_MAP_TEX
      uniform sampler2D uMap;
      #endif
      varying vec3 vNormalV;
      varying vec3 vViewPos;
      varying vec2 vUv;
      void main() {
        vec3 base = uBase;
        #ifdef USE_MAP_TEX
        base *= texture2D(uMap, vUv).rgb;
        #endif
        vec3 N = normalize(vNormalV);
        if (!gl_FrontFacing) N = -N;
        vec3 V = normalize(vViewPos);
        vec3 L = normalize(vec3(-0.35, 0.72, 0.60));
        float wrap = clamp(dot(N, L) * 0.52 + 0.58, 0.22, 1.15);
        vec3 col = base * mix(0.62, 1.18, wrap);
        vec3 H = normalize(L + V);
        col += vec3(pow(max(dot(N, H), 0.0), 26.0) * uSpec);
        col += uRim * pow(1.0 - max(dot(N, V), 0.0), 2.4) * uRimAmt;
        gl_FragColor = vec4(col, uOpacity);
        #include <colorspace_fragment>
      }
    `,
  });
}

// ------------------------------------------------------------------ utilidades de geometría

const v2 = (THREE, pts) => pts.map(([x, y]) => new THREE.Vector2(x, y));

/** Sólido de revolución a partir de un perfil [radio, altura] (de abajo arriba). */
function lathe(THREE, pts, segs = 56) {
  return new THREE.LatheGeometry(v2(THREE, pts), segs);
}

/** Deforma los vértices de una geometría: fn(x, y, z, ángulo, radio) → [x, y, z]. */
function deform(geo, fn) {
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    const phi = Math.atan2(x, z); // 0 = hacia delante (+z)
    const [nx, ny, nz] = fn(x, y, z, phi, r);
    pos.setXYZ(i, nx, ny, nz);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

function mesh(THREE, geo, mat, [x = 0, y = 0, z = 0] = [], [rx = 0, ry = 0, rz = 0] = [], [sx = 1, sy = 1, sz = 1] = []) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.scale.set(sx, sy, sz);
  return m;
}

function canvasTex(THREE, w, h, paint) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  paint(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  return t;
}

function tubeAlong(THREE, points, radius, mat) {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  return new THREE.Mesh(new THREE.TubeGeometry(curve, 32, radius, 8, false), mat);
}

/** Estrella extruida de puntas suaves. */
function starGeo(THREE, r, depth = 0.012) {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.48 : r;
    if (i === 0) s.moveTo(Math.cos(a) * rr, -Math.sin(a) * rr);
    else s.lineTo(Math.cos(a) * rr, -Math.sin(a) * rr);
  }
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: r * 0.12, bevelThickness: depth * 0.5, bevelSegments: 2 });
}

function heartGeo(THREE, s, depth = 0.016) {
  const h = new THREE.Shape();
  h.moveTo(0, -0.62 * s);
  h.bezierCurveTo(-0.2 * s, -0.45 * s, -1 * s, 0.02 * s, -0.92 * s, 0.42 * s);
  h.bezierCurveTo(-0.84 * s, 0.86 * s, -0.22 * s, 0.92 * s, 0, 0.46 * s);
  h.bezierCurveTo(0.22 * s, 0.92 * s, 0.84 * s, 0.86 * s, 0.92 * s, 0.42 * s);
  h.bezierCurveTo(1 * s, 0.02 * s, 0.2 * s, -0.45 * s, 0, -0.62 * s);
  return new THREE.ExtrudeGeometry(h, { depth, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.006, bevelSegments: 2 });
}

function fluffy(THREE, r, mat) {
  const g = new THREE.IcosahedronGeometry(r, 3);
  let seed = 7;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  deform(g, (x, y, z) => {
    const k = 1 + (rnd() - 0.5) * 0.12;
    return [x * k, y * k, z * k];
  });
  return new THREE.Mesh(g, mat);
}

// ------------------------------------------------------------------ accesorios

/** Gorrito de ranita: copa, ala blanda ondulada, ojos que miran y parpadean, boquita ω y rubor. */
function frogHat(THREE) {
  const green = toonMat(THREE, '#7cc35a', { spec: 0.12, rim: 0.25, rimColor: '#d8ffc0' });
  const brimMat = toonMat(THREE, '#8fd067', { spec: 0.1, rim: 0.22, rimColor: '#e6ffd2', side: THREE.DoubleSide });
  const dark = toonMat(THREE, '#2d5626', { spec: 0.05, rim: 0 });
  const white = toonMat(THREE, '#fbfdf8', { spec: 0.5, rim: 0.1 });
  const black = toonMat(THREE, '#111311', { spec: 0.7, rim: 0.05 });
  const pink = toonMat(THREE, '#ff8fae', { spec: 0, rim: 0, opacity: 0.8 });
  const spot = toonMat(THREE, '#5c9e3f', { spec: 0, rim: 0, opacity: 0.75 });
  const g = new THREE.Group();

  const crownProfile = [[0.655, 0.2], [0.665, 0.28], [0.64, 0.42], [0.56, 0.56], [0.42, 0.67], [0.22, 0.73], [0.0, 0.745]];
  g.add(mesh(THREE, lathe(THREE, crownProfile), green, [0, 0, 0], [0, 0, 0], [1, 1, 0.96]));
  const crownR = (y) => {
    for (let i = 0; i < crownProfile.length - 1; i++) {
      const [r0, y0] = crownProfile[i];
      const [r1, y1] = crownProfile[i + 1];
      if (y >= y0 && y <= y1) return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0);
    }
    return 0.6;
  };
  const onCrown = (x, y, out = 0.006) => Math.sqrt(Math.max(0, crownR(y) ** 2 - x * x)) * 0.96 + out;

  // Ala blanda: anillo grueso con ondas y caída a los lados (nunca sobre los ojos).
  const brim = lathe(THREE, [[0.62, 0.255], [0.75, 0.235], [0.88, 0.19], [0.96, 0.14], [0.965, 0.112], [0.94, 0.106], [0.87, 0.152], [0.75, 0.2], [0.62, 0.222]], 72);
  deform(brim, (x, y, z, phi, r) => {
    const k = Math.max(0, (r - 0.64) / 0.32);
    const side = Math.sin(phi) ** 2;
    const dy = k * (0.028 * Math.sin(3 * phi + 0.5) - 0.085 * side);
    return [x, y + dy, z];
  });
  g.add(mesh(THREE, brim, brimMat, [0, 0, 0], [0, 0, 0], [0.92, 1, 0.92]));

  // Ojos de rana: bulto verde, globo blanco, pupila y brillo (se animan en update).
  const eyes = [];
  for (const s of [-1, 1]) {
    const bulb = mesh(THREE, new THREE.SphereGeometry(0.175, 32, 20), green, [s * 0.25, 0.72, 0.17], [0, 0, 0], [1, 0.94, 0.95]);
    g.add(bulb);
    const eye = new THREE.Group();
    eye.position.set(s * 0.25, 0.75, 0.255);
    eye.add(mesh(THREE, new THREE.SphereGeometry(0.118, 32, 20), white));
    const pupil = new THREE.Group();
    pupil.add(mesh(THREE, new THREE.SphereGeometry(0.072, 24, 16), black, [0, 0, 0.068]));
    pupil.add(mesh(THREE, new THREE.SphereGeometry(0.022, 12, 8), white, [-0.026, 0.03, 0.135]));
    pupil.add(mesh(THREE, new THREE.SphereGeometry(0.011, 10, 6), white, [0.024, -0.026, 0.135]));
    eye.add(pupil);
    g.add(eye);
    eyes.push({ eye, pupil });
  }

  // Boquita ω y rubor sobre la copa
  const mouthPts = [[-0.1, 0.505], [-0.05, 0.468], [0, 0.498], [0.05, 0.468], [0.1, 0.505]].map(([x, y]) => [x, y, onCrown(x, y, 0.012)]);
  g.add(tubeAlong(THREE, mouthPts, 0.012, dark));
  for (const s of [-1, 1]) {
    const x = s * 0.36;
    const y = 0.47;
    g.add(mesh(THREE, new THREE.SphereGeometry(0.065, 20, 12), pink, [x, y, onCrown(x, y, -0.008)], [0, Math.atan2(x, onCrown(x, y)), 0], [1.25, 0.72, 0.28]));
  }
  for (const [x, y, r] of [[-0.5, 0.42, 0.05], [0.52, 0.4, 0.045], [-0.2, 0.66, 0.03], [0.24, 0.65, 0.026]]) {
    g.add(mesh(THREE, new THREE.SphereGeometry(r, 14, 10), spot, [x, y, onCrown(x, y, -0.01)], [0, Math.atan2(x, onCrown(x, y)), 0], [1, 0.85, 0.25]));
  }

  // Más alto que la línea de los ojos y algo echado hacia atrás: la cámara mira un poco desde
  // arriba y, si no, el ala delantera taparía los ojos del gato.
  const root = new THREE.Group();
  g.position.y = 0.07;
  root.add(g);
  root.rotation.x = -0.17;
  root.scale.set(1, 1, 0.9);
  return {
    object: root,
    mount: 'head',
    hidesEars: true,
    update(pose) {
      const blink = pose.eyeMode === 'closed' ? 1 : pose.eyeMode === 'happy' ? 0.6 : pose.blink || 0;
      for (const { eye, pupil } of eyes) {
        pupil.position.set((pose.lookX || 0) * 0.03, -(pose.lookY || 0) * 0.024, 0);
        eye.scale.set(1, Math.max(0.1, 1 - blink * 0.9), 1);
      }
    },
  };
}

function beanie(THREE, main, cuff, pom) {
  const mainMat = toonMat(THREE, main, { spec: 0.06, rim: 0.2 });
  const cuffMat = toonMat(THREE, cuff, { spec: 0.06, rim: 0.18 });
  const pomMat = toonMat(THREE, pom, { spec: 0.04, rim: 0.3 });
  const g = new THREE.Group();
  const crown = lathe(THREE, [[0.66, 0.3], [0.665, 0.4], [0.62, 0.54], [0.5, 0.68], [0.3, 0.79], [0, 0.82]], 72);
  deform(crown, (x, y, z, phi) => {
    const k = 1 + 0.018 * Math.sin(phi * 30);
    return [x * k, y, z * k];
  });
  g.add(mesh(THREE, crown, mainMat));
  const band = lathe(THREE, [[0.64, 0.2], [0.7, 0.215], [0.715, 0.29], [0.7, 0.36], [0.64, 0.37], [0.63, 0.29]], 72);
  deform(band, (x, y, z, phi) => {
    const k = 1 + 0.028 * Math.sin(phi * 40);
    return [x * k, y, z * k];
  });
  g.add(mesh(THREE, band, cuffMat));
  const ball = fluffy(THREE, 0.16, pomMat);
  ball.position.set(0, 0.9, 0);
  g.add(ball);
  return { object: g, mount: 'head', hidesEars: true };
}

/** Tubo que sigue una curva y cuyo grosor cambia a lo largo de ella: radiusAt(t), t de 0 a 1. */
function taperedTube(THREE, pts, radiusAt, tubular = 64, radial = 32) {
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  const frames = curve.computeFrenetFrames(tubular, false);
  const pos = [];
  const uv = [];
  const idx = [];
  const P = new THREE.Vector3();
  for (let i = 0; i <= tubular; i++) {
    const t = i / tubular;
    curve.getPointAt(t, P);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    const r = radiusAt(t);
    for (let j = 0; j <= radial; j++) {
      const v = (j / radial) * Math.PI * 2;
      const s = Math.sin(v);
      const c = -Math.cos(v);
      pos.push(P.x + r * (c * N.x + s * B.x), P.y + r * (c * N.y + s * B.y), P.z + r * (c * N.z + s * B.z));
      uv.push(j / radial, t);
    }
  }
  // Mismo orden de caras que THREE.TubeGeometry (normales hacia fuera).
  for (let i = 1; i <= tubular; i++) {
    for (let j = 1; j <= radial; j++) {
      const a = (radial + 1) * (i - 1) + (j - 1);
      const b = (radial + 1) * i + (j - 1);
      const c = (radial + 1) * i + j;
      const d = (radial + 1) * (i - 1) + j;
      idx.push(a, b, d, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return { geo, curve };
}

/** Gorrito de Navidad: copa roja cuya punta cae a un lado, borde de pelo blanco, pompón y acebo. */
function santaHat(THREE) {
  const redMat = toonMat(THREE, '#d8313f', { spec: 0.08, rim: 0.28, rimColor: '#ffb3b8' });
  const furMat = toonMat(THREE, '#f7f8fc', { spec: 0.03, rim: 0.35 });
  const leafMat = toonMat(THREE, '#2f9a52', { spec: 0.45, rim: 0.15 });
  const berryMat = toonMat(THREE, '#e0283a', { spec: 0.9, rim: 0.2 });
  const g = new THREE.Group();

  // Cúpula sobre la cabeza (más baja que un gorro de lana: la punta sube por encima).
  g.add(mesh(THREE, lathe(THREE, [[0.665, 0.27], [0.668, 0.37], [0.63, 0.47], [0.55, 0.57], [0.42, 0.65], [0.24, 0.705], [0, 0.72]], 72), redMat));
  // Punta: sale de la coronilla, se dobla hacia la derecha y cae por fuera, junto a la cabeza.
  const { geo, curve } = taperedTube(
    THREE,
    [[0.04, 0.5, -0.03], [0.24, 0.67, -0.03], [0.5, 0.72, 0.0], [0.73, 0.63, 0.06], [0.9, 0.46, 0.13], [0.97, 0.3, 0.18]],
    (t) => 0.03 + 0.29 * (1 - t) ** 1.25,
  );
  g.add(new THREE.Mesh(geo, redMat));

  // Pompón en la punta.
  const end = curve.getPointAt(1);
  const dir = curve.getTangentAt(1);
  const ball = fluffy(THREE, 0.125, furMat);
  ball.position.copy(end).addScaledVector(dir, 0.07);
  g.add(ball);

  // Borde de pelo: aro mullido con relieve irregular (bultos que cierran sin costura).
  const band = lathe(THREE, [[0.645, 0.2], [0.7, 0.205], [0.738, 0.235], [0.752, 0.28], [0.748, 0.335], [0.722, 0.378], [0.675, 0.396], [0.645, 0.392]], 120);
  deform(band, (x, y, z, phi) => {
    const k = 1 + 0.03 * Math.sin(phi * 37 + y * 50) + 0.018 * Math.sin(phi * 61 - y * 80) + 0.012 * Math.sin(phi * 13);
    return [x * k, y + 0.006 * Math.sin(phi * 29), z * k];
  });
  g.add(mesh(THREE, band, furMat));

  // Ramita de acebo en el borde, delante a la izquierda.
  const holly = new THREE.Group();
  for (const [rz, ry] of [[0.5, 0.35], [-0.5, -0.35]]) {
    const leaf = mesh(THREE, new THREE.SphereGeometry(0.07, 20, 12), leafMat, [Math.sign(rz) * -0.055, 0, 0], [0, ry, rz], [1, 0.42, 0.16]);
    holly.add(leaf);
  }
  for (const [x, y] of [[-0.02, 0.015], [0.025, 0.02], [0.0, -0.022]]) {
    holly.add(mesh(THREE, new THREE.SphereGeometry(0.028, 16, 10), berryMat, [x, y, 0.03]));
  }
  const phi = -0.55;
  holly.position.set(Math.sin(phi) * 0.77, 0.3, Math.cos(phi) * 0.77);
  holly.rotation.y = phi;
  g.add(holly);

  // Algo echado hacia atrás para que el borde de pelo no tape los ojos (la cámara mira desde arriba).
  g.rotation.set(-0.1, 0, -0.05);
  return { object: g, mount: 'head', hidesEars: true };
}

function topHat(THREE) {
  const black = toonMat(THREE, '#2a2933', { spec: 0.35, rim: 0.3, rimColor: '#9aa0c0' });
  const red = toonMat(THREE, '#c8324a', { spec: 0.4, rim: 0.15 });
  const g = new THREE.Group();
  g.add(mesh(THREE, lathe(THREE, [[0.2, 0.03], [0.38, 0.0], [0.45, 0.03], [0.465, 0.06], [0.44, 0.045], [0.36, 0.03], [0.2, 0.045]]), black));
  g.add(mesh(THREE, new THREE.CylinderGeometry(0.28, 0.25, 0.52, 48), black, [0, 0.3, 0]));
  g.add(mesh(THREE, new THREE.CylinderGeometry(0.262, 0.256, 0.1, 48, 1, true), red, [0, 0.1, 0]));
  for (const s of [-1, 1]) g.add(mesh(THREE, new THREE.SphereGeometry(0.045, 16, 10), red, [0.17 + s * 0.04, 0.1, 0.2], [0, 0.6, 0], [1, 0.7, 0.4]));
  g.position.set(-0.05, 0.34, 0);
  g.rotation.set(0, 0, 0.12);
  g.scale.setScalar(1.02);
  return { object: g, mount: 'head' };
}

function bowler(THREE) {
  const brown = toonMat(THREE, '#7a5236', { spec: 0.2, rim: 0.25, rimColor: '#ffd9b0' });
  const band = toonMat(THREE, '#3b2618', { spec: 0.2, rim: 0.1 });
  const g = new THREE.Group();
  g.add(mesh(THREE, new THREE.SphereGeometry(0.34, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), brown, [0, 0.02, 0], [0, 0, 0], [1, 0.95, 1]));
  g.add(mesh(THREE, new THREE.CylinderGeometry(0.343, 0.345, 0.08, 48, 1, true), band, [0, 0.06, 0]));
  g.add(mesh(THREE, lathe(THREE, [[0.3, 0.01], [0.43, 0.0], [0.51, 0.05], [0.52, 0.075], [0.48, 0.05], [0.33, 0.03]]), brown));
  g.position.set(0.04, 0.37, 0);
  g.rotation.set(0, 0, -0.08);
  g.scale.setScalar(1.3);
  return { object: g, mount: 'head' };
}

function partyHat(THREE) {
  const tex = canvasTex(THREE, 64, 256, (c, w, h) => {
    c.fillStyle = '#ffd36b';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#ff7aa2';
    for (let y = -h; y < h; y += 56) {
      c.beginPath();
      c.moveTo(0, y);
      c.lineTo(w, y + 40);
      c.lineTo(w, y + 64);
      c.lineTo(0, y + 24);
      c.fill();
    }
  });
  const coneMat = toonMat(THREE, '#ffffff', { spec: 0.25, rim: 0.2, map: tex });
  const pomMat = toonMat(THREE, '#a69bff', { spec: 0.05, rim: 0.3 });
  const g = new THREE.Group();
  g.add(mesh(THREE, new THREE.ConeGeometry(0.21, 0.58, 40, 1, true), coneMat, [0, 0.29, 0]));
  const ball = fluffy(THREE, 0.075, pomMat);
  ball.position.set(0, 0.6, 0);
  g.add(ball);
  g.position.set(0.14, 0.36, 0.02);
  g.rotation.set(0, 0, -0.3);
  g.scale.setScalar(0.92);
  return { object: g, mount: 'head' };
}

function crown(THREE) {
  const gold = toonMat(THREE, '#f5c445', { spec: 0.7, rim: 0.45, rimColor: '#fff2b0' });
  const pearl = toonMat(THREE, '#fff6dc', { spec: 0.8, rim: 0.3 });
  const g = new THREE.Group();
  g.add(mesh(THREE, new THREE.CylinderGeometry(0.31, 0.32, 0.14, 56, 1, true), gold, [0, 0.07, 0]));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const x = Math.sin(a) * 0.3;
    const z = Math.cos(a) * 0.3;
    g.add(mesh(THREE, new THREE.ConeGeometry(0.06, 0.17, 16), gold, [x, 0.22, z]));
    g.add(mesh(THREE, new THREE.SphereGeometry(0.028, 12, 8), pearl, [x, 0.315, z]));
  }
  for (const [a, c] of [[-0.55, '#3f8ef2'], [0, '#e8455d'], [0.55, '#3fce86']]) {
    g.add(mesh(THREE, new THREE.SphereGeometry(0.04, 16, 10), toonMat(THREE, c, { spec: 0.9, rim: 0.3 }), [Math.sin(a) * 0.325, 0.07, Math.cos(a) * 0.325], [0, 0, 0], [1, 1, 0.6]));
  }
  g.position.set(0, 0.44, 0);
  return { object: g, mount: 'head' };
}

function wizardHat(THREE) {
  const purple = toonMat(THREE, '#5b46c9', { spec: 0.2, rim: 0.3, rimColor: '#c9bbff', side: THREE.DoubleSide });
  const gold = toonMat(THREE, '#f2c14e', { spec: 0.6, rim: 0.3 });
  const star = toonMat(THREE, '#ffe27a', { spec: 0.5, rim: 0.4, rimColor: '#ffffff' });
  const g = new THREE.Group();
  const cone = lathe(THREE, [[0.3, 0], [0.26, 0.15], [0.19, 0.38], [0.11, 0.6], [0.05, 0.78], [0.0, 0.86]]);
  deform(cone, (x, y, z) => {
    const k = Math.max(0, y - 0.45);
    return [x + k * k * 1.6, y - k * k * 0.5, z];
  });
  g.add(mesh(THREE, cone, purple));
  g.add(mesh(THREE, lathe(THREE, [[0.25, 0.0], [0.56, -0.02], [0.6, 0.0], [0.56, 0.02], [0.25, 0.025]]), purple));
  g.add(mesh(THREE, new THREE.CylinderGeometry(0.292, 0.3, 0.07, 48, 1, true), gold, [0, 0.05, 0]));
  for (const [x, y, r] of [[-0.08, 0.3, 0.05], [0.08, 0.5, 0.04], [0.02, 0.16, 0.035]]) {
    const zz = Math.sqrt(Math.max(0, (0.3 - y * 0.32) ** 2 - x * x)) + 0.01;
    g.add(mesh(THREE, starGeo(THREE, r), star, [x, y, zz]));
  }
  g.position.set(-0.03, 0.36, 0);
  g.rotation.set(0, 0, 0.08);
  g.scale.setScalar(0.8);
  return { object: g, mount: 'head' };
}

function chefHat(THREE) {
  const white = toonMat(THREE, '#ffffff', { spec: 0.1, rim: 0.35, rimColor: '#c8d4ff' });
  const g = new THREE.Group();
  g.add(mesh(THREE, new THREE.CylinderGeometry(0.31, 0.3, 0.24, 48), white, [0, 0.12, 0]));
  g.add(mesh(THREE, new THREE.SphereGeometry(0.2, 24, 16), white, [0, 0.42, 0]));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    g.add(mesh(THREE, new THREE.SphereGeometry(0.16, 24, 16), white, [Math.sin(a) * 0.18, 0.34, Math.cos(a) * 0.18]));
  }
  g.position.set(0, 0.33, 0);
  g.scale.setScalar(0.86);
  return { object: g, mount: 'head' };
}

function bow(THREE, color) {
  const mat = toonMat(THREE, color, { spec: 0.4, rim: 0.25 });
  const g = new THREE.Group();
  for (const s of [-1, 1]) {
    g.add(mesh(THREE, new THREE.SphereGeometry(0.08, 24, 16), mat, [s * 0.075, 0, 0], [0, 0, s * 0.3], [1, 0.62, 0.36]));
    g.add(mesh(THREE, new THREE.BoxGeometry(0.03, 0.12, 0.012), mat, [s * 0.025, -0.075, 0], [0, 0, s * 0.35]));
  }
  g.add(mesh(THREE, new THREE.SphereGeometry(0.036, 16, 10), mat, [0, 0, 0.01]));
  g.position.set(0.0, 0.17, 0.07);
  g.rotation.set(0, 0, -0.25);
  g.scale.setScalar(1.45);
  return { object: g, mount: 'ear' };
}

function flower(THREE) {
  const petal = toonMat(THREE, '#ffb3cf', { spec: 0.2, rim: 0.3, rimColor: '#ffffff' });
  const center = toonMat(THREE, '#ffd45c', { spec: 0.3, rim: 0.2 });
  const g = new THREE.Group();
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    g.add(mesh(THREE, new THREE.SphereGeometry(0.048, 16, 10), petal, [Math.cos(a) * 0.05, Math.sin(a) * 0.05, 0], [0, 0, a], [1, 0.6, 0.3]));
  }
  g.add(mesh(THREE, new THREE.SphereGeometry(0.03, 14, 10), center, [0, 0, 0.012]));
  g.position.set(0.0, 0.17, 0.07);
  g.scale.setScalar(1.5);
  return { object: g, mount: 'ear' };
}

function bunnyEars(THREE) {
  const white = toonMat(THREE, '#ffffff', { spec: 0.1, rim: 0.3, rimColor: '#ffd0de' });
  const pinkIn = toonMat(THREE, '#ffc2d3', { spec: 0, rim: 0.1 });
  const band = toonMat(THREE, '#ff8fb6', { spec: 0.4, rim: 0.2 });
  const g = new THREE.Group();
  g.add(mesh(THREE, new THREE.TorusGeometry(0.62, 0.028, 10, 64, Math.PI), band, [0, 0.06, -0.02]));
  const earProfile = [[0.0, 0.0], [0.06, 0.03], [0.078, 0.16], [0.066, 0.32], [0.036, 0.43], [0.0, 0.45]];
  for (const s of [-1, 1]) {
    const ear = new THREE.Group();
    ear.add(mesh(THREE, lathe(THREE, earProfile, 28), white, [0, 0, 0], [0, 0, 0], [1, 1, 0.5]));
    ear.add(mesh(THREE, lathe(THREE, earProfile, 28), pinkIn, [0, 0.04, 0.02], [0, 0, 0], [0.62, 0.8, 0.3]));
    ear.position.set(s * 0.17, 0.58, 0);
    ear.rotation.set(s > 0 ? 0.35 : 0, 0, -s * 0.18 - (s > 0 ? 0.25 : 0));
    g.add(ear);
  }
  return { object: g, mount: 'head' };
}

function devilHorns(THREE) {
  const red = toonMat(THREE, '#e5484d', { spec: 0.6, rim: 0.3, rimColor: '#ffb0b0' });
  const g = new THREE.Group();
  for (const s of [-1, 1]) {
    const horn = lathe(THREE, [[0.06, 0], [0.052, 0.06], [0.036, 0.13], [0.016, 0.19], [0, 0.22]], 24);
    deform(horn, (x, y, z) => [x + s * y * y * 0.9, y, z]);
    g.add(mesh(THREE, horn, red, [s * 0.17, 0.42, 0.14]));
  }
  return { object: g, mount: 'head' };
}

function starClip(THREE, img) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const paint = () => {
    c.getContext('2d').drawImage(img, 0, 0, 128, 128);
    tex.needsUpdate = true;
  };
  if (img.complete && img.naturalWidth) paint();
  else img.addEventListener('load', paint, { once: true });
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  sprite.material.rotation = -0.2;
  sprite.scale.set(0.2, 0.2, 1);
  sprite.position.set(0.0, 0.17, 0.1);
  return { object: sprite, mount: 'ear' };
}

/** Gafas: se colocan sobre la superficie de la cara con env.surfaceZ. */
function glasses(THREE, env, kind) {
  const g = new THREE.Group();
  const ex = 0.232;
  const ey = 0.105;
  const z = env.surfaceZ(ex, ey) + 0.075;
  const zc = env.surfaceZ(0, ey + 0.03) + 0.06;
  if (kind === 'round') {
    const gold = toonMat(THREE, '#d6a93c', { spec: 0.8, rim: 0.4, rimColor: '#fff2b0' });
    const lens = toonMat(THREE, '#cfe8ff', { spec: 0.9, rim: 0.4, opacity: 0.22 });
    for (const s of [-1, 1]) {
      g.add(mesh(THREE, new THREE.TorusGeometry(0.128, 0.016, 12, 48), gold, [s * ex, ey, z], [0, s * 0.12, 0]));
      g.add(mesh(THREE, new THREE.CircleGeometry(0.122, 32), lens, [s * ex, ey, z - 0.004], [0, s * 0.12, 0]));
      g.add(tubeAlong(THREE, [[s * (ex + 0.118), ey + 0.02, z], [s * 0.5, ey + 0.05, z - 0.18], [s * 0.6, ey + 0.06, -0.05]], 0.008, gold));
    }
    g.add(mesh(THREE, new THREE.TorusGeometry(0.06, 0.01, 8, 24, Math.PI), gold, [0, ey + 0.015, zc]));
  } else if (kind === 'sun') {
    const frame = toonMat(THREE, '#1c1b22', { spec: 0.6, rim: 0.2 });
    const glass = toonMat(THREE, '#2b2440', { spec: 1.0, rim: 0.5, rimColor: '#8f7cff' });
    const shape = new THREE.Shape();
    shape.moveTo(-0.13, 0.07);
    shape.bezierCurveTo(-0.06, 0.09, 0.06, 0.09, 0.13, 0.07);
    shape.bezierCurveTo(0.145, 0.0, 0.11, -0.085, 0.02, -0.09);
    shape.bezierCurveTo(-0.05, -0.095, -0.12, -0.06, -0.13, 0.0);
    shape.closePath();
    const lensGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.012, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.004, bevelSegments: 2 });
    for (const s of [-1, 1]) {
      g.add(mesh(THREE, lensGeo, glass, [s * ex, ey, z - 0.01], [0, s * 0.12, 0], [s * 1.08, 1.08, 1]));
      g.add(tubeAlong(THREE, [[s * (ex + 0.13), ey + 0.06, z], [s * 0.5, ey + 0.07, z - 0.18], [s * 0.6, ey + 0.07, -0.05]], 0.01, frame));
    }
    g.add(mesh(THREE, new THREE.BoxGeometry(0.12, 0.02, 0.02), frame, [0, ey + 0.06, zc]));
  } else {
    const pink = toonMat(THREE, '#ff6f9f', { spec: 0.8, rim: 0.4, opacity: 0.85 });
    const frame = toonMat(THREE, '#b8245a', { spec: 0.4, rim: 0.2 });
    const hg = heartGeo(THREE, 0.15);
    for (const s of [-1, 1]) {
      g.add(mesh(THREE, hg, pink, [s * ex, ey, z - 0.01], [0, s * 0.12, 0]));
      g.add(tubeAlong(THREE, [[s * (ex + 0.12), ey + 0.04, z], [s * 0.5, ey + 0.06, z - 0.18], [s * 0.6, ey + 0.06, -0.05]], 0.008, frame));
    }
    g.add(mesh(THREE, new THREE.BoxGeometry(0.1, 0.018, 0.018), frame, [0, ey + 0.04, zc]));
  }
  return { object: g, mount: 'head' };
}

function bowTie(THREE, env) {
  const blue = toonMat(THREE, '#3d7be0', { spec: 0.4, rim: 0.25 });
  const g = new THREE.Group();
  const wing = new THREE.Shape();
  wing.moveTo(0, -0.025);
  wing.bezierCurveTo(0.05, -0.07, 0.12, -0.08, 0.13, -0.03);
  wing.bezierCurveTo(0.14, 0.02, 0.13, 0.07, 0.11, 0.08);
  wing.bezierCurveTo(0.08, 0.08, 0.04, 0.05, 0, 0.025);
  wing.closePath();
  const wg = new THREE.ExtrudeGeometry(wing, { depth: 0.035, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 3 });
  for (const s of [-1, 1]) g.add(mesh(THREE, wg, blue, [0, 0, 0], [0, 0, 0], [s, 1, 1]));
  g.add(mesh(THREE, new THREE.SphereGeometry(0.04, 16, 12), blue, [0, 0, 0.03], [0, 0, 0], [0.9, 1.1, 0.7]));
  g.position.set(0, -0.01, env.neckR * env.zScale + 0.04);
  return { object: g, mount: 'neck' };
}

function scarf(THREE, env) {
  const tex = canvasTex(THREE, 256, 32, (c, w, h) => {
    c.fillStyle = '#e5505f';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#fff1e6';
    for (let x = 0; x < w; x += 64) c.fillRect(x, 0, 18, h);
  });
  const wrap = toonMat(THREE, '#ffffff', { spec: 0.05, rim: 0.2, map: tex });
  const tailTex = canvasTex(THREE, 32, 128, (c, w, h) => {
    c.fillStyle = '#e5505f';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#fff1e6';
    for (let y = 20; y < h; y += 42) c.fillRect(0, y, w, 14);
  });
  const tailMat = toonMat(THREE, '#ffffff', { spec: 0.05, rim: 0.2, map: tailTex });
  const g = new THREE.Group();
  const R = env.neckR;
  const Z = R * env.zScale;
  g.add(mesh(THREE, new THREE.TorusGeometry(R + 0.03, 0.065, 14, 64), wrap, [0, 0.02, 0], [Math.PI / 2, 0, 0], [1, env.zScale, 1]));
  g.add(mesh(THREE, new THREE.BoxGeometry(0.12, 0.3, 0.035), tailMat, [0.14, -0.16, Z + 0.08], [0.15, 0, 0.18]));
  g.add(mesh(THREE, new THREE.SphereGeometry(0.075, 20, 14), wrap, [0.12, 0.0, Z + 0.07], [0, 0, 0], [1, 0.85, 0.7]));
  return { object: g, mount: 'neck' };
}

/** Crea la versión 3D de un accesorio de SunnyCast (o null si no tiene). */
export function createAccessory3D(THREE, acc, env) {
  switch (acc.id) {
    case 'ranita': return frogHat(THREE);
    case 'gorro-rojo': return beanie(THREE, '#e5484d', '#c9363d', '#fff6f2');
    case 'gorro-azul': return beanie(THREE, '#3f83e8', '#2f6ccc', '#f4f8ff');
    case 'gorro-amarillo': return beanie(THREE, '#f6c445', '#e0a826', '#fffaea');
    case 'gorro-rosa': return beanie(THREE, '#ff8fb6', '#ef739f', '#ffffff');
    case 'gorro-navidad': return santaHat(THREE);
    case 'sombrero-copa': return topHat(THREE);
    case 'bombin': return bowler(THREE);
    case 'fiesta': return partyHat(THREE);
    case 'corona': return crown(THREE);
    case 'mago': return wizardHat(THREE);
    case 'chef': return chefHat(THREE);
    case 'lazo-rosa': return bow(THREE, '#ff8fb6');
    case 'lazo-rojo': return bow(THREE, '#e5484d');
    case 'flor': return flower(THREE);
    case 'orejas-conejo': return bunnyEars(THREE);
    case 'cuernitos': return devilHorns(THREE);
    case 'estrella': {
      const img = env.images?.get(acc.image);
      return img ? starClip(THREE, img) : null;
    }
    case 'gafas-redondas': return glasses(THREE, env, 'round');
    case 'gafas-sol': return glasses(THREE, env, 'sun');
    case 'gafas-corazon': return glasses(THREE, env, 'heart');
    case 'pajarita': return bowTie(THREE, env);
    case 'bufanda': return scarf(THREE, env);
    default: return null; // el collar con cascabel lo dibuja el propio motor
  }
}

function disposeTree(obj) {
  obj.traverse((o) => {
    o.geometry?.dispose?.();
    const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of mats) {
      m.uniforms?.uMap?.value?.dispose?.();
      m.map?.dispose?.();
      m.dispose?.();
    }
  });
}

/** Gestiona los accesorios 3D montados en el gato. */
export class Accessories3D {
  constructor(THREE, engine) {
    this.THREE = THREE;
    this.engine = engine;
    this.items = [];
    this.key = '';
    this.neck = new THREE.Group();
    engine.catRoot?.add(this.neck);
  }

  set(accessories, images) {
    const key = accessories.map((a) => a.id).join('|');
    if (key === this.key) return;
    this.key = key;
    this.clear();
    const e = this.engine;
    const env = {
      images,
      zScale: 0.82, // el cuerpo del motor está achatado de delante atrás
      neckR: e.collarR || 0.36,
      surfaceZ: (x, y) => {
        try {
          const z = e.surfaceZ?.(x, y);
          return Number.isFinite(z) ? z : 0.5;
        } catch {
          return 0.5;
        }
      },
    };
    let hideEars = false;
    for (const acc of accessories) {
      let item = null;
      try {
        item = createAccessory3D(this.THREE, acc, env);
      } catch (err) {
        console.error(`[sunnycast] No se pudo crear el accesorio 3D "${acc.id}":`, err);
      }
      if (!item) continue;
      const parent = item.mount === 'ear' ? e.ears?.find((x) => x.s === 1)?.group : item.mount === 'neck' ? this.neck : e.headMount;
      if (!parent) continue;
      // Las partes translúcidas (cristales, rubor) se dibujan después de los rasgos de la
      // cara del motor (ojos: 10, cejas: 13), o éstos las taparían.
      item.object.traverse((o) => {
        if (o.material?.transparent) o.renderOrder = 24;
      });
      parent.add(item.object);
      item.parent = parent;
      hideEars ||= Boolean(item.hidesEars);
      this.items.push(item);
    }
    for (const ear of e.ears || []) ear.group.visible = !hideEars;
  }

  update(pose) {
    const c = this.engine.collarGroup;
    if (c) {
      this.neck.position.copy(c.position);
      this.neck.rotation.copy(c.rotation);
      this.neck.scale.copy(c.scale);
    }
    for (const it of this.items) it.update?.(pose);
  }

  clear() {
    for (const it of this.items) {
      it.parent?.remove(it.object);
      disposeTree(it.object);
    }
    this.items = [];
    for (const ear of this.engine.ears || []) ear.group.visible = true;
  }
}

// ------------------------------------------------------------------ RGB del teclado 3D

function rainbowTexture(THREE) {
  return canvasTex(THREE, 256, 4, (c, w, h) => {
    for (let x = 0; x < w; x++) {
      c.fillStyle = `hsl(${(x / w) * 360}, 95%, 60%)`;
      c.fillRect(x, 0, 1, h);
    }
  });
}

function softAlpha(THREE) {
  const t = canvasTex(THREE, 128, 128, (c, w, h) => {
    const g = c.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.5, '#7a7a7a');
    g.addColorStop(1, '#000000');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  });
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

/**
 * Teclado 3D con luz RGB: cada tecla toma su color (laterales y un toque en la cara, que se
 * mezcla con el destello de pulsación del motor), una tira LED recorre el borde delantero y
 * un resplandor se refleja en la mesa. Se actualiza justo antes de cada render del motor.
 */
export class Rgb3D {
  constructor(THREE, engine) {
    this.THREE = THREE;
    this.engine = engine;
    this.side = null;
    this.col = new THREE.Color();
    this.tmp = new THREE.Color();
    this.white = new THREE.Color('#ffffff');
    this.lit = false;
  }

  capture() {
    const THREE = this.THREE;
    const desk = this.engine.desk;
    this.dropDecor();
    this.side = desk.sideInstanced;
    this.top = desk.topInstanced;
    const n = this.side.count;
    const m = new THREE.Matrix4();
    const p = new THREE.Vector3();
    const xs = new Float32Array(n);
    const zs = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      this.side.getMatrixAt(i, m);
      p.setFromMatrixPosition(m);
      xs[i] = p.x;
      zs[i] = p.z;
    }
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minZ = Math.min(...zs);
    const maxZ = Math.max(...zs);
    // u: izquierda → derecha de la pantalla; v: del lado del gato (fondo) hacia nosotros.
    this.u = xs.map((x) => (x - minX) / Math.max(1e-6, maxX - minX));
    this.v = zs.map((z) => (z - minZ) / Math.max(1e-6, maxZ - minZ));
    this.origSide = this.side.instanceColor ? Float32Array.from(this.side.instanceColor.array) : null;

    // Medidas del chasis (la malla con el material del chasis).
    const chassis = desk.boardGroup.children.find((o) => o.material && o.material === desk.chassisMat);
    let box = null;
    if (chassis) {
      chassis.geometry.computeBoundingBox();
      box = chassis.geometry.boundingBox;
    }
    const W = box ? box.max.x - box.min.x : maxX - minX + 0.3;
    const D = box ? box.max.z - box.min.z : maxZ - minZ + 0.3;
    const H = box ? box.max.y : desk.boardH || 0.11;
    const cx = box ? (box.min.x + box.max.x) / 2 : (minX + maxX) / 2;
    const cz = box ? (box.min.z + box.max.z) / 2 : (minZ + maxZ) / 2;

    this.stripTex = rainbowTexture(THREE);
    this.strip = new THREE.Mesh(
      new THREE.BoxGeometry(W * 0.9, H * 0.16, 0.012),
      new THREE.MeshBasicMaterial({ map: this.stripTex, toneMapped: false }),
    );
    this.strip.position.set(cx, H * 0.45, cz + D / 2 + 0.002);

    this.glowTex = rainbowTexture(THREE);
    this.alphaTex = softAlpha(THREE);
    this.glow = new THREE.Mesh(
      new THREE.PlaneGeometry(W * 1.32, D * 1.55),
      new THREE.MeshBasicMaterial({
        map: this.glowTex, alphaMap: this.alphaTex, transparent: true, depthWrite: false,
        blending: THREE.AdditiveBlending, opacity: 0.5, toneMapped: false,
      }),
    );
    this.glow.rotation.x = -Math.PI / 2;
    this.glow.position.set(cx, 0.004, cz + D * 0.06);
    this.glow.renderOrder = -1;
    desk.boardGroup.add(this.glow, this.strip);
  }

  dropDecor() {
    for (const o of [this.strip, this.glow]) {
      if (!o) continue;
      o.parent?.remove(o);
      o.geometry.dispose();
      o.material.dispose();
    }
    this.stripTex?.dispose();
    this.glowTex?.dispose();
    this.alphaTex?.dispose();
    this.strip = null;
    this.glow = null;
  }

  update(mode, t) {
    const desk = this.engine.desk;
    if (!desk?.sideInstanced) return;
    if (desk.sideInstanced !== this.side) {
      this.lit = false;
      this.capture();
    }
    const lit = isLit(mode) && !this.engine.privacyMode;
    this.strip.visible = lit;
    this.glow.visible = lit;
    if (!lit) {
      if (this.lit) this.restore();
      this.lit = false;
      return;
    }
    this.lit = true;
    const keys = desk.keysByIndex || [];
    const tint = desk.topTintArray;
    const hit = desk.hitColor || this.white;
    const n = this.side.count;
    let kSum = 0;
    for (let i = 0; i < n; i++) {
      const glow = keys[i]?.glow || 0;
      const l = lightAt(mode, this.u[i], this.v[i], t, glow);
      kSum += l.k;
      this.col.set(l.color);
      // Laterales: el color base de la tecla teñido por la luz.
      if (this.origSide) this.tmp.fromArray(this.origSide, i * 3);
      else this.tmp.setRGB(0.15, 0.15, 0.17);
      this.side.setColorAt(i, this.tmp.lerp(this.col, 0.72 * l.k));
      // Cara superior: un toque de color y, encima, el destello de pulsación del motor.
      if (tint) {
        this.tmp.copy(this.white).lerp(this.col, 0.2 * l.k).lerp(hit, glow * 0.9);
        tint[i * 3] = this.tmp.r;
        tint[i * 3 + 1] = this.tmp.g;
        tint[i * 3 + 2] = this.tmp.b;
      }
    }
    this.side.instanceColor.needsUpdate = true;
    if (tint && desk.topTintAttr) desk.topTintAttr.needsUpdate = true;
    const kAvg = kSum / Math.max(1, n);
    const shift = mode === 'wave' ? t * 0.31 : mode === 'breathe' ? -t * 0.06 : 0.55;
    this.stripTex.offset.x = shift;
    this.glowTex.offset.x = shift;
    this.strip.material.color.setScalar(0.35 + 0.65 * kAvg);
    this.glow.material.opacity = 0.62 * kAvg;
  }

  restore() {
    const desk = this.engine.desk;
    const { side } = this;
    if (!side) return;
    for (let i = 0; i < side.count; i++) {
      if (this.origSide) side.setColorAt(i, this.tmp.fromArray(this.origSide, i * 3));
    }
    if (side.instanceColor) side.instanceColor.needsUpdate = true;
    const tint = desk.topTintArray;
    if (tint && desk.topTintAttr) {
      const keys = desk.keysByIndex || [];
      for (let i = 0; i < side.count; i++) {
        this.tmp.copy(this.white).lerp(desk.hitColor || this.white, (keys[i]?.glow || 0) * 0.9);
        tint[i * 3] = this.tmp.r;
        tint[i * 3 + 1] = this.tmp.g;
        tint[i * 3 + 2] = this.tmp.b;
      }
      desk.topTintAttr.needsUpdate = true;
    }
  }
}
