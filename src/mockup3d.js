/*!
 * 3D Mockup — embeddable 3D product mockup viewer for any website.
 * Built on Three.js. MIT License.
 *
 * Usage (see README.md for full docs):
 *   import { createMockup } from './src/mockup3d.js';
 *   const m = createMockup('#viewer', { product: 'mug', image: 'logo.png' });
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/* ------------------------------------------------------------------ */
/* Geometry helpers                                                    */
/* ------------------------------------------------------------------ */

function roundedRectShape(w, h, r) {
  const s = new THREE.Shape();
  const x = -w / 2, y = -h / 2;
  r = Math.min(r, w / 2, h / 2);
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

/** Re-maps UVs so the geometry's XY bounding box spans 0..1. */
function normalizeUVs(geometry) {
  geometry.computeBoundingBox();
  const bb = geometry.boundingBox;
  const w = bb.max.x - bb.min.x || 1;
  const h = bb.max.y - bb.min.y || 1;
  const pos = geometry.attributes.position;
  const uv = geometry.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, (pos.getX(i) - bb.min.x) / w, (pos.getY(i) - bb.min.y) / h);
  }
  uv.needsUpdate = true;
  return geometry;
}

function extrudeCentered(shape, depth, bevel) {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 6,
    curveSegments: 32,
  });
  g.translate(0, 0, -depth / 2);
  return g; // front face sits at z = depth/2 + bevel
}

function fabric(color) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.95, metalness: 0 });
}
function glossy(color) {
  return new THREE.MeshPhysicalMaterial({ color, roughness: 0.25, clearcoat: 0.6, clearcoatRoughness: 0.2 });
}
function matte(color) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0 });
}

/* ------------------------------------------------------------------ */
/* Built-in products                                                   */
/* Each build(ctx) returns { object, colorMaterials }                  */
/* ctx.color         – current base color                              */
/* ctx.printMaterial(aspect) – material carrying the user's design,     */
/*                     mapped 0..1 over a print area of given w/h ratio */
/* ------------------------------------------------------------------ */

const PRODUCTS = {
  tshirt: {
    label: 'T-Shirt',
    defaultColor: '#ffffff',
    build(ctx) {
      const s = new THREE.Shape();
      s.moveTo(-0.45, 1.5);
      s.quadraticCurveTo(0, 1.12, 0.45, 1.5);
      s.lineTo(1.0, 1.4);
      s.lineTo(1.7, 0.85);
      s.lineTo(1.35, 0.3);
      s.lineTo(1.0, 0.55);
      s.lineTo(1.0, -1.6);
      s.quadraticCurveTo(0, -1.68, -1.0, -1.6);
      s.lineTo(-1.0, 0.55);
      s.lineTo(-1.35, 0.3);
      s.lineTo(-1.7, 0.85);
      s.lineTo(-1.0, 1.4);
      s.lineTo(-0.45, 1.5);

      const body = fabric(ctx.color);
      const group = new THREE.Group();
      group.add(new THREE.Mesh(extrudeCentered(s, 0.3, 0.12), body));

      const pw = 1.45, ph = 1.5;
      const print = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), ctx.printMaterial(pw / ph));
      print.position.set(0, 0.2, 0.271);
      group.add(print);
      return { object: group, colorMaterials: [body] };
    },
  },

  mug: {
    label: 'Mug',
    defaultColor: '#ffffff',
    build(ctx) {
      const R = 1, H = 2.2, wall = 0.07;
      const outer = glossy(ctx.color);
      const inner = glossy('#f4f4f4');
      inner.side = THREE.BackSide;
      const group = new THREE.Group();

      group.add(new THREE.Mesh(new THREE.CylinderGeometry(R, R, H, 128, 1, true), outer));
      group.add(new THREE.Mesh(new THREE.CylinderGeometry(R - wall, R - wall, H, 128, 1, true), inner));

      const rim = new THREE.Mesh(new THREE.RingGeometry(R - wall, R, 128), outer);
      rim.rotation.x = -Math.PI / 2;
      rim.position.y = H / 2;
      group.add(rim);

      const floor = new THREE.Mesh(new THREE.CircleGeometry(R - wall, 64), glossy('#f4f4f4'));
      floor.rotation.x = -Math.PI / 2;
      floor.position.y = -H / 2 + 0.15;
      group.add(floor);

      const bottom = new THREE.Mesh(new THREE.CircleGeometry(R, 64), outer);
      bottom.rotation.x = Math.PI / 2;
      bottom.position.y = -H / 2;
      group.add(bottom);

      const handle = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.12, 24, 64, Math.PI), outer);
      handle.rotation.z = -Math.PI / 2;
      handle.position.set(R - 0.02, 0, 0);
      group.add(handle);

      // Print wraps the front of the mug (facing +z), away from the handle.
      const arc = 2.3, ph = 1.7;
      const printGeo = new THREE.CylinderGeometry(R + 0.002, R + 0.002, ph, 128, 1, true, -arc / 2, arc);
      group.add(new THREE.Mesh(printGeo, ctx.printMaterial((arc * R) / ph)));

      group.rotation.y = -0.35; // show the handle a little
      return { object: group, colorMaterials: [outer] };
    },
  },

  phone: {
    label: 'Phone Case',
    defaultColor: '#1f2937',
    build(ctx) {
      const W = 1.5, H = 3.1, depth = 0.12, bevel = 0.06;
      const shell = matte(ctx.color);
      const group = new THREE.Group();
      group.add(new THREE.Mesh(extrudeCentered(roundedRectShape(W, H, 0.24), depth, bevel), shell));

      const front = depth / 2 + bevel;
      const printGeo = normalizeUVs(new THREE.ShapeGeometry(roundedRectShape(W - 0.04, H - 0.04, 0.22), 24));
      const print = new THREE.Mesh(printGeo, ctx.printMaterial((W - 0.04) / (H - 0.04)));
      print.position.z = front + 0.001;
      group.add(print);

      // Camera module
      const dark = new THREE.MeshPhysicalMaterial({ color: '#111', roughness: 0.3, clearcoat: 1 });
      const bump = new THREE.Mesh(extrudeCentered(roundedRectShape(0.62, 0.62, 0.14), 0.04, 0.02), dark);
      bump.position.set(-0.36, 1.07, front + 0.03);
      group.add(bump);
      const lensMat = new THREE.MeshPhysicalMaterial({ color: '#050510', roughness: 0.05, clearcoat: 1, metalness: 0.5 });
      [[-0.48, 1.19], [-0.24, 0.95], [-0.48, 0.95]].forEach(([x, y], i) => {
        const r = i === 2 ? 0.04 : 0.085;
        const lens = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.03, 32), lensMat);
        lens.rotation.x = Math.PI / 2;
        lens.position.set(x, y, front + 0.09);
        group.add(lens);
      });
      return { object: group, colorMaterials: [shell] };
    },
  },

  box: {
    label: 'Box / Packaging',
    defaultColor: '#e8dcc8',
    build(ctx) {
      const W = 2, H = 2.6, D = 1.2;
      const card = matte(ctx.color);
      card.roughness = 0.8;
      const group = new THREE.Group();
      group.add(new THREE.Mesh(new RoundedBoxGeometry(W, H, D, 4, 0.03), card));
      const print = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.06, H - 0.06), ctx.printMaterial((W - 0.06) / (H - 0.06)));
      print.position.z = D / 2 + 0.001;
      group.add(print);
      group.rotation.y = 0.45;
      return { object: group, colorMaterials: [card] };
    },
  },

  poster: {
    label: 'Framed Poster',
    defaultColor: '#111111',
    build(ctx) {
      const W = 2.4, H = 3.2, D = 0.12, border = 0.12;
      const frame = matte(ctx.color);
      frame.roughness = 0.4;
      const group = new THREE.Group();
      group.add(new THREE.Mesh(new RoundedBoxGeometry(W, H, D, 2, 0.02), frame));

      const pw = W - border * 2, ph = H - border * 2;
      const paper = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), new THREE.MeshStandardMaterial({ color: '#fafafa', roughness: 0.9 }));
      paper.position.z = D / 2 + 0.001;
      group.add(paper);
      const print = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), ctx.printMaterial(pw / ph));
      print.position.z = D / 2 + 0.002;
      group.add(print);
      return { object: group, colorMaterials: [frame] };
    },
  },
};

/**
 * Add your own product type.
 * @param {string} id
 * @param {{label:string, defaultColor?:string, build:(ctx)=>{object:THREE.Object3D, colorMaterials:THREE.Material[]}}} def
 */
export function registerProduct(id, def) {
  if (!def || typeof def.build !== 'function') throw new Error('registerProduct: def.build(ctx) is required');
  PRODUCTS[id] = def;
}

export function listProducts() {
  return Object.entries(PRODUCTS).map(([id, p]) => ({ id, label: p.label }));
}

export { THREE };

/* ------------------------------------------------------------------ */
/* Image helpers                                                       */
/* ------------------------------------------------------------------ */

function loadImage(src) {
  return new Promise((resolve, reject) => {
    if (typeof HTMLCanvasElement !== 'undefined' && src instanceof HTMLCanvasElement) return resolve(src);
    if (typeof ImageBitmap !== 'undefined' && src instanceof ImageBitmap) return resolve(src);
    if (src instanceof HTMLImageElement && src.complete && src.naturalWidth) return resolve(src);

    const img = new Image();
    let url = src;
    let revoke = false;
    if (src instanceof HTMLImageElement) url = src.src;
    if (typeof Blob !== 'undefined' && src instanceof Blob) {
      url = URL.createObjectURL(src);
      revoke = true;
    } else {
      img.crossOrigin = 'anonymous'; // keeps the canvas exportable (PNG download)
    }
    img.onload = () => { if (revoke) URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { if (revoke) URL.revokeObjectURL(url); reject(new Error('3D Mockup: could not load image ' + (revoke ? '(file)' : url))); };
    img.src = url;
  });
}

function makePlaceholder() {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 1024;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 1024, 1024);
  grad.addColorStop(0, '#6366f1');
  grad.addColorStop(1, '#ec4899');
  g.fillStyle = grad;
  g.beginPath();
  g.arc(512, 400, 260, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#111827';
  g.font = 'bold 120px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('YOUR', 512, 790);
  g.fillText('DESIGN', 512, 920);
  return c;
}

function makeShadowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  grad.addColorStop(0, 'rgba(0,0,0,0.35)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}

/* ------------------------------------------------------------------ */
/* UI                                                                  */
/* ------------------------------------------------------------------ */

const CSS = `
.m3d-root{position:relative;width:100%;height:100%;min-height:320px;overflow:hidden;border-radius:12px;font:14px/1.3 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#111827;user-select:none}
.m3d-root canvas{display:block;width:100%;height:100%;touch-action:none;outline:none}
.m3d-toolbar{position:absolute;left:12px;right:12px;bottom:12px;display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:8px 10px;background:rgba(255,255,255,.88);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);border:1px solid rgba(0,0,0,.08);border-radius:10px;box-shadow:0 4px 20px rgba(0,0,0,.08)}
.m3d-toolbar select,.m3d-btn{height:32px;padding:0 10px;border:1px solid #d1d5db;border-radius:8px;background:#fff;color:inherit;font:inherit;cursor:pointer;display:inline-flex;align-items:center;gap:6px;white-space:nowrap}
.m3d-btn:hover,.m3d-toolbar select:hover{border-color:#9ca3af}
.m3d-btn.m3d-primary{background:#111827;color:#fff;border-color:#111827}
.m3d-btn[aria-pressed="true"]{background:#eef2ff;border-color:#6366f1}
.m3d-btn input[type=file]{display:none}
.m3d-color{width:32px;height:32px;padding:0;border:1px solid #d1d5db;border-radius:8px;background:none;cursor:pointer}
.m3d-field{display:inline-flex;align-items:center;gap:6px;font-size:12px;color:#4b5563}
.m3d-field input[type=range]{width:80px}
.m3d-spacer{flex:1}
.m3d-drop{position:absolute;inset:0;display:none;align-items:center;justify-content:center;background:rgba(99,102,241,.12);border:3px dashed #6366f1;border-radius:12px;font-size:18px;font-weight:600;color:#4338ca;pointer-events:none}
.m3d-root.m3d-dragging .m3d-drop{display:flex}
.m3d-error{position:absolute;top:12px;left:12px;right:12px;padding:8px 12px;border-radius:8px;background:#fef2f2;color:#991b1b;border:1px solid #fecaca;display:none}
@media (max-width:520px){.m3d-field input[type=range]{width:60px}.m3d-hide-sm{display:none}}
`;

function injectCSS() {
  if (document.getElementById('m3d-styles')) return;
  const style = document.createElement('style');
  style.id = 'm3d-styles';
  style.textContent = CSS;
  document.head.appendChild(style);
}

function el(tag, attrs = {}, children = []) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v);
  }
  children.forEach((c) => e.appendChild(c));
  return e;
}

/* ------------------------------------------------------------------ */
/* Main API                                                            */
/* ------------------------------------------------------------------ */

const DEFAULTS = {
  product: 'tshirt',       // tshirt | mug | phone | box | poster | custom ids via registerProduct()
  image: null,             // URL, File, Blob, <img> or <canvas>
  color: null,             // base color of the product (null = product default)
  background: 'transparent', // 'transparent' or any CSS color
  ui: true,                // show the built-in toolbar
  products: null,          // limit the product dropdown, e.g. ['mug','tshirt']
  autoRotate: false,
  designScale: 0.9,        // 0.1 – 2, relative to the print area
  offsetX: 0,              // -1 – 1
  offsetY: 0,              // -1 – 1
  allowDrop: true,         // drag & drop images onto the viewer
  model: null,             // URL of a .glb/.gltf to use instead of a built-in product
  printMeshName: null,     // mesh or material name in the model that receives the design
  printAspect: 1,          // width/height of the model's UV print area
  downloadName: 'mockup.png',
  onReady: null,
  onChange: null,          // called with the current state after any change
  onError: null,
};

/**
 * Create a 3D mockup viewer inside a container.
 * @param {string|HTMLElement} target  CSS selector or element
 * @param {Partial<typeof DEFAULTS>} options
 */
export function createMockup(target, options = {}) {
  const container = typeof target === 'string' ? document.querySelector(target) : target;
  if (!container) throw new Error('3D Mockup: container not found: ' + target);

  const opts = { ...DEFAULTS, ...options };
  if (!opts.model && !PRODUCTS[opts.product]) opts.product = 'tshirt';

  const state = {
    product: opts.model ? 'model' : opts.product,
    color: opts.color || (PRODUCTS[opts.product] ? PRODUCTS[opts.product].defaultColor : '#ffffff'),
    designScale: opts.designScale,
    offsetX: opts.offsetX,
    offsetY: opts.offsetY,
    autoRotate: opts.autoRotate,
    image: null,
  };

  injectCSS();
  if (container.clientHeight < 50) container.style.height = container.style.height || '480px';

  const root = el('div', { class: 'm3d-root' });
  if (opts.background && opts.background !== 'transparent') root.style.background = opts.background;
  container.appendChild(root);

  /* --- three.js setup --- */
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x000000, 0);
  renderer.domElement.setAttribute('aria-label', '3D product mockup. Drag to rotate, scroll to zoom.');
  renderer.domElement.setAttribute('role', 'img');
  root.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;

  const key = new THREE.DirectionalLight(0xffffff, 1.2);
  key.position.set(3, 5, 4);
  scene.add(key);
  scene.add(new THREE.AmbientLight(0xffffff, 0.25));

  const camera = new THREE.PerspectiveCamera(35, 1, 0.05, 100);
  camera.position.set(0, 0.4, 9);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.enablePan = false;
  controls.autoRotateSpeed = 2;
  controls.autoRotate = state.autoRotate;

  const shadowTex = makeShadowTexture();
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  scene.add(shadow);

  const placeholder = makePlaceholder();

  /* --- design texture --- */
  let designCanvas = null;
  let designTexture = null;
  let fillBackground = false;
  let current = null; // { object, colorMaterials }
  let destroyed = false;

  function newDesignTexture(aspect) {
    if (designTexture) designTexture.dispose();
    designCanvas = document.createElement('canvas');
    const max = 2048;
    if (aspect >= 1) { designCanvas.width = max; designCanvas.height = Math.round(max / aspect); }
    else { designCanvas.height = max; designCanvas.width = Math.round(max * aspect); }
    designTexture = new THREE.CanvasTexture(designCanvas);
    designTexture.colorSpace = THREE.SRGBColorSpace;
    designTexture.anisotropy = renderer.capabilities.getMaxAnisotropy();
    drawDesign();
    return designTexture;
  }

  function printMaterial(aspect) {
    return new THREE.MeshStandardMaterial({
      map: newDesignTexture(aspect),
      transparent: true,
      roughness: 0.75,
      metalness: 0,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
  }

  function drawDesign() {
    if (!designCanvas) return;
    const c = designCanvas;
    const g = c.getContext('2d');
    g.clearRect(0, 0, c.width, c.height);
    if (fillBackground) {
      g.fillStyle = state.color;
      g.fillRect(0, 0, c.width, c.height);
    }
    const img = state.image || placeholder;
    const iw = img.naturalWidth || img.width || 512;
    const ih = img.naturalHeight || img.height || 512;
    const fit = Math.min(c.width / iw, c.height / ih) * state.designScale;
    const w = iw * fit, h = ih * fit;
    const x = (c.width - w) / 2 + (state.offsetX * c.width) / 2;
    const y = (c.height - h) / 2 - (state.offsetY * c.height) / 2;
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, x, y, w, h);
    if (designTexture) designTexture.needsUpdate = true;
  }

  /* --- product management --- */
  function disposeObject(obj) {
    obj.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      mats.forEach((m) => {
        if (m.map && m.map !== designTexture) m.map.dispose();
        m.dispose();
      });
    });
  }

  function mount(result) {
    if (current) {
      scene.remove(current.object);
      disposeObject(current.object);
    }
    current = result;
    scene.add(result.object);
    frame(result.object);
  }

  function frame(object) {
    const box = new THREE.Box3().setFromObject(object);
    const sphere = box.getBoundingSphere(new THREE.Sphere());
    const center = sphere.center;
    const fov = THREE.MathUtils.degToRad(camera.fov);
    const aspect = camera.aspect || 1;
    const fitH = sphere.radius / Math.sin(fov / 2);
    const fitW = sphere.radius / Math.sin(Math.atan(Math.tan(fov / 2) * aspect));
    const dist = Math.max(fitH, fitW) * (opts.ui ? 1.25 : 1.1);
    controls.target.copy(center);
    camera.position.set(center.x, center.y + sphere.radius * 0.15, center.z + dist);
    camera.near = dist / 100;
    camera.far = dist * 10;
    camera.updateProjectionMatrix();
    controls.minDistance = dist * 0.4;
    controls.maxDistance = dist * 2.5;
    controls.update();

    shadow.position.set(center.x, box.min.y - 0.02, center.z);
    const size = Math.max(box.max.x - box.min.x, box.max.z - box.min.z) * 1.6;
    shadow.scale.set(size, size, 1);
  }

  function buildProduct(id) {
    const def = PRODUCTS[id];
    fillBackground = false;
    const result = def.build({
      THREE,
      color: state.color,
      printMaterial,
      roundedRectShape,
      normalizeUVs,
    });
    mount(result);
  }

  async function loadModel(url) {
    const gltf = await new GLTFLoader().loadAsync(url);
    if (destroyed) return;
    const model = gltf.scene;
    // normalise size and position
    const box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3());
    const scale = 3 / Math.max(size.x, size.y, size.z || 1);
    model.scale.setScalar(scale);
    box.setFromObject(model);
    model.position.sub(box.getCenter(new THREE.Vector3()));

    fillBackground = true;
    const tex = newDesignTexture(opts.printAspect);
    tex.flipY = false; // glTF UV convention
    let applied = 0;
    model.traverse((o) => {
      if (!o.isMesh) return;
      const name = opts.printMeshName;
      const apply = (mat) => {
        if (name && o.name !== name && mat.name !== name) return mat;
        const m = mat.clone();
        m.map = tex;
        if (m.color) m.color.set('#ffffff');
        m.needsUpdate = true;
        applied++;
        return m;
      };
      o.material = Array.isArray(o.material) ? o.material.map(apply) : apply(o.material);
    });
    if (!applied) console.warn('3D Mockup: no mesh named "' + opts.printMeshName + '" found in model');
    const group = new THREE.Group();
    group.add(model);
    mount({ object: group, colorMaterials: [] });
  }

  function emitChange() {
    if (typeof opts.onChange === 'function') opts.onChange(api.getState());
  }

  function showError(err) {
    console.error(err);
    if (errorBox) {
      errorBox.textContent = err.message || String(err);
      errorBox.style.display = 'block';
      clearTimeout(showError.t);
      showError.t = setTimeout(() => (errorBox.style.display = 'none'), 4000);
    }
    if (typeof opts.onError === 'function') opts.onError(err);
  }

  /* --- UI --- */
  let errorBox = null;
  let ui = {};
  if (opts.ui) buildUI();

  function buildUI() {
    const allowed = (opts.products || Object.keys(PRODUCTS)).filter((id) => PRODUCTS[id]);
    const toolbar = el('div', { class: 'm3d-toolbar' });

    if (!opts.model && allowed.length > 1) {
      ui.select = el('select', { 'aria-label': 'Product', onchange: (e) => api.setProduct(e.target.value) },
        allowed.map((id) => el('option', { value: id, text: PRODUCTS[id].label })));
      ui.select.value = state.product;
      toolbar.appendChild(ui.select);
    }

    ui.file = el('input', { type: 'file', accept: 'image/*', onchange: (e) => {
      const f = e.target.files && e.target.files[0];
      if (f) api.setImage(f);
      e.target.value = '';
    } });
    toolbar.appendChild(el('label', { class: 'm3d-btn', title: 'Upload your design (PNG, JPG, SVG)' }, [document.createTextNode('Upload design'), ui.file]));

    ui.color = el('input', { type: 'color', class: 'm3d-color', title: 'Product color', 'aria-label': 'Product color', value: toHex(state.color),
      oninput: (e) => api.setColor(e.target.value) });
    toolbar.appendChild(ui.color);

    const range = (label, min, max, step, value, fn, cls = '') => {
      const input = el('input', { type: 'range', min, max, step, value, 'aria-label': label, oninput: (e) => fn(parseFloat(e.target.value)) });
      toolbar.appendChild(el('label', { class: 'm3d-field ' + cls }, [document.createTextNode(label), input]));
      return input;
    };
    ui.scale = range('Size', 0.1, 2, 0.01, state.designScale, (v) => api.setDesignScale(v));
    ui.x = range('X', -1, 1, 0.01, state.offsetX, (v) => api.setDesignOffset(v, state.offsetY), 'm3d-hide-sm');
    ui.y = range('Y', -1, 1, 0.01, state.offsetY, (v) => api.setDesignOffset(state.offsetX, v), 'm3d-hide-sm');

    toolbar.appendChild(el('span', { class: 'm3d-spacer' }));

    ui.rotate = el('button', { type: 'button', class: 'm3d-btn', 'aria-pressed': String(state.autoRotate), title: 'Auto-rotate', text: '⟳ Rotate',
      onclick: () => api.setAutoRotate(!state.autoRotate) });
    toolbar.appendChild(ui.rotate);

    toolbar.appendChild(el('button', { type: 'button', class: 'm3d-btn m3d-primary', text: 'Download PNG', onclick: () => api.download() }));

    root.appendChild(toolbar);
    root.appendChild(el('div', { class: 'm3d-drop', text: 'Drop your image here' }));
    errorBox = el('div', { class: 'm3d-error', role: 'alert' });
    root.appendChild(errorBox);
  }

  function toHex(c) {
    return '#' + new THREE.Color(c).getHexString();
  }

  /* --- drag & drop --- */
  const onDragOver = (e) => { e.preventDefault(); root.classList.add('m3d-dragging'); };
  const onDragLeave = (e) => { if (!root.contains(e.relatedTarget)) root.classList.remove('m3d-dragging'); };
  const onDrop = (e) => {
    e.preventDefault();
    root.classList.remove('m3d-dragging');
    const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (f && f.type.startsWith('image/')) api.setImage(f);
    else showError(new Error('Please drop an image file (PNG, JPG, SVG, WebP).'));
  };
  if (opts.allowDrop) {
    root.addEventListener('dragover', onDragOver);
    root.addEventListener('dragleave', onDragLeave);
    root.addEventListener('drop', onDrop);
  }

  /* --- sizing & render loop --- */
  function resize() {
    const w = root.clientWidth || 1;
    const h = root.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(() => { resize(); if (current) frame(current.object); });
  ro.observe(root);
  resize();

  let visible = true;
  const io = new IntersectionObserver((entries) => { visible = entries[0].isIntersecting; });
  io.observe(root);

  let raf = 0;
  function loop() {
    raf = requestAnimationFrame(loop);
    if (!visible) return;
    controls.update();
    renderer.render(scene, camera);
  }

  /* --- public API --- */
  const api = {
    /** Switch to a built-in or registered product. */
    setProduct(id) {
      if (!PRODUCTS[id]) return showError(new Error('Unknown product: ' + id));
      const prevDefault = PRODUCTS[state.product] && PRODUCTS[state.product].defaultColor;
      if (!opts.color && state.color === prevDefault) state.color = PRODUCTS[id].defaultColor;
      state.product = id;
      buildProduct(id);
      if (ui.select) ui.select.value = id;
      if (ui.color) ui.color.value = toHex(state.color);
      emitChange();
    },
    /** Set the design from a URL, File, Blob, <img> or <canvas>. Returns a promise. */
    async setImage(src) {
      try {
        state.image = src ? await loadImage(src) : null;
        drawDesign();
        emitChange();
      } catch (err) {
        showError(err);
      }
    },
    setColor(color) {
      state.color = color;
      if (current) current.colorMaterials.forEach((m) => m.color.set(color));
      if (fillBackground) drawDesign();
      if (ui.color) ui.color.value = toHex(color);
      emitChange();
    },
    setDesignScale(scale) {
      state.designScale = Math.max(0.05, Math.min(3, scale));
      drawDesign();
      if (ui.scale) ui.scale.value = state.designScale;
      emitChange();
    },
    setDesignOffset(x, y) {
      state.offsetX = Math.max(-1, Math.min(1, x));
      state.offsetY = Math.max(-1, Math.min(1, y));
      drawDesign();
      if (ui.x) ui.x.value = state.offsetX;
      if (ui.y) ui.y.value = state.offsetY;
      emitChange();
    },
    setAutoRotate(on) {
      state.autoRotate = !!on;
      controls.autoRotate = state.autoRotate;
      if (ui.rotate) ui.rotate.setAttribute('aria-pressed', String(state.autoRotate));
    },
    /** Load a .glb/.gltf model; the design is applied using the model's UVs. */
    loadModel(url, { printMeshName = null, printAspect = 1 } = {}) {
      opts.printMeshName = printMeshName;
      opts.printAspect = printAspect;
      state.product = 'model';
      return loadModel(url).catch(showError);
    },
    /** Reset the camera to the default view. */
    resetView() { if (current) frame(current.object); },
    /** Current render as a data URL. scale = resolution multiplier. */
    toDataURL(type = 'image/png', scale = 2) {
      const prev = renderer.getPixelRatio();
      renderer.setPixelRatio(Math.max(prev, scale));
      resize();
      renderer.render(scene, camera);
      const url = renderer.domElement.toDataURL(type);
      renderer.setPixelRatio(prev);
      resize();
      return url;
    },
    /** Download the current view as a PNG. */
    download(filename = opts.downloadName) {
      try {
        const a = document.createElement('a');
        a.href = api.toDataURL('image/png');
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
      } catch (err) {
        showError(new Error('Download blocked: the image must allow cross-origin use (CORS) or be uploaded directly.'));
      }
    },
    getState() {
      const { image, ...rest } = state;
      return { ...rest, hasImage: !!image };
    },
    /** Access to the underlying three.js objects for advanced use. */
    get three() { return { scene, camera, renderer, controls, object: current && current.object }; },
    destroy() {
      destroyed = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      controls.dispose();
      if (current) disposeObject(current.object);
      if (designTexture) designTexture.dispose();
      shadowTex.dispose();
      envTex.dispose();
      pmrem.dispose();
      renderer.dispose();
      root.remove();
    },
  };

  /* --- start --- */
  if (opts.model) loadModel(opts.model).catch(showError);
  else buildProduct(state.product);
  loop();
  if (opts.image) api.setImage(opts.image);
  if (typeof opts.onReady === 'function') Promise.resolve().then(() => opts.onReady(api));

  return api;
}

/* ------------------------------------------------------------------ */
/* Zero-JS setup: <div data-mockup3d data-product="mug"></div>          */
/* ------------------------------------------------------------------ */

export function autoInit(scope = document) {
  const nodes = scope.querySelectorAll('[data-mockup3d]:not([data-m3d-ready])');
  return Array.from(nodes).map((node) => {
    node.setAttribute('data-m3d-ready', '');
    const d = node.dataset;
    const num = (v) => (v === undefined || v === '' ? undefined : parseFloat(v));
    const opts = {
      product: d.product,
      image: d.image,
      color: d.color,
      background: d.background,
      model: d.model,
      printMeshName: d.printMesh,
      printAspect: num(d.printAspect),
      ui: d.ui !== 'false',
      autoRotate: d.autoRotate === 'true',
      products: d.products ? d.products.split(',').map((s) => s.trim()) : undefined,
      designScale: num(d.scale),
    };
    Object.keys(opts).forEach((k) => opts[k] === undefined && delete opts[k]);
    const api = createMockup(node, opts);
    node.mockup3d = api;
    return api;
  });
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => autoInit());
  else autoInit();
}
