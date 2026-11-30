# 3D Mockup

**Free, open-source 3D product mockups for any website.** Visitors upload a logo or artwork and see it on a 3D **T-shirt, mug, phone case, box or framed poster**. They can rotate and zoom it, change the product color and download a PNG.

- One file, no build step, no backend
- Works on plain HTML, WordPress, Shopify, Webflow, Wix and Squarespace (through the iframe)
- Drag & drop upload, color picker, design size and position, auto-rotate, PNG download
- Add your own products in a few lines, or load your own `.glb` / `.gltf` 3D model
- Built on [Three.js](https://threejs.org), MIT licensed

---

## Quick start (copy & paste)

Add this to any HTML page. (If you fork this project, change `Yusuframzad/help2` to your own repo.)

```html
<!-- 1. Tell the browser where Three.js lives (put this once, before the next script) -->
<script type="importmap">
{ "imports": {
  "three": "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js",
  "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/"
} }
</script>

<!-- 2. Load 3D Mockup -->
<script type="module" src="https://cdn.jsdelivr.net/gh/Yusuframzad/help2@main/src/mockup3d.js"></script>

<!-- 3. Place a viewer anywhere -->
<div data-mockup3d data-product="tshirt" style="height:500px"></div>
```

That's all you need. Every element with `data-mockup3d` becomes a viewer.

> Tip: for production, pin a release tag instead of `@main`, e.g. `.../help2@v1.0.0/src/mockup3d.js`, so later changes to the repo can't affect your site.

### Data attributes

| Attribute | Example | Meaning |
|---|---|---|
| `data-product` | `mug` | `tshirt`, `mug`, `phone`, `box`, `poster` |
| `data-products` | `mug,tshirt` | Limit the product dropdown |
| `data-image` | `/logo.png` | Starting design (the image host must allow CORS) |
| `data-color` | `#111111` | Product color |
| `data-background` | `#f3f4f6` | Viewer background (default transparent) |
| `data-ui` | `false` | Hide the toolbar |
| `data-auto-rotate` | `true` | Spin slowly |
| `data-scale` | `0.7` | Design size, 0.1–2 |
| `data-model` | `/bottle.glb` | Use your own 3D model |
| `data-print-mesh` | `Label` | Mesh/material in the model that gets the design |
| `data-print-aspect` | `2.5` | Width ÷ height of that model's UV print area |

---

## Option B: iframe (no code access needed)

Some site builders don't let you add `<script type="module">`. Host the repo on **GitHub Pages** (Settings → Pages → Deploy from branch → `main` / root) and embed it:

```html
<iframe
  src="https://yusuframzad.github.io/help2/embed.html?product=mug&color=%23ffffff"
  style="width:100%;height:520px;border:0"
  title="3D product mockup"></iframe>
```

URL parameters: `product`, `products`, `image`, `color`, `bg`, `ui`, `rotate`, `scale`, `model`, `printMesh`. Encode `#` as `%23` in colors.

The parent page can also control the iframe:

```js
iframe.contentWindow.postMessage({ type: 'mockup3d', action: 'setColor', args: ['#ef4444'] }, '*');
```

Allowed actions: `setProduct`, `setImage`, `setColor`, `setDesignScale`, `setDesignOffset`, `setAutoRotate`, `resetView`, `download`. The iframe sends `{ type: 'mockup3d:change', state }` back whenever something changes.

---

## Option C: JavaScript API

```html
<div id="viewer" style="height:500px"></div>
<script type="module">
  import { createMockup } from 'https://cdn.jsdelivr.net/gh/Yusuframzad/help2@main/src/mockup3d.js';

  const mockup = createMockup('#viewer', {
    product: 'mug',
    image: '/images/logo.png',
    color: '#ffffff',
    ui: true,
    onChange: (state) => console.log(state),
  });

  mockup.setProduct('tshirt');
  mockup.setColor('#111111');
  mockup.setImage(fileInput.files[0]); // URL, File, Blob, <img> or <canvas>
  mockup.setDesignScale(0.7);
  mockup.setDesignOffset(0, 0.2);      // x, y from -1 to 1
  mockup.download('my-shirt.png');
</script>
```

(The import map from the Quick start still needs to be on the page.)

### Options

| Option | Default | Description |
|---|---|---|
| `product` | `'tshirt'` | Starting product |
| `products` | all | Array of product ids shown in the dropdown |
| `image` | placeholder | Starting design |
| `color` | product default | Product color |
| `background` | `'transparent'` | CSS color behind the product |
| `ui` | `true` | Built-in toolbar |
| `autoRotate` | `false` | Slow spin |
| `designScale` | `0.9` | Design size relative to the print area |
| `offsetX`, `offsetY` | `0` | Design position, -1 to 1 |
| `allowDrop` | `true` | Drag & drop images onto the viewer |
| `model` | `null` | URL of a `.glb` / `.gltf` model |
| `printMeshName` | `null` | Mesh/material name that receives the design (`null` = all meshes) |
| `printAspect` | `1` | Width ÷ height of the model's UV print area |
| `downloadName` | `'mockup.png'` | Filename for downloads |
| `onReady(api)`, `onChange(state)`, `onError(err)` | — | Callbacks |

### Methods

`setProduct(id)` · `setImage(src)` · `setColor(css)` · `setDesignScale(n)` · `setDesignOffset(x, y)` · `setAutoRotate(bool)` · `loadModel(url, { printMeshName, printAspect })` · `resetView()` · `toDataURL(type, scale)` · `download(filename)` · `getState()` · `destroy()` · `three` (access to `scene`, `camera`, `renderer`, `controls`)

---

## Add your own product

```js
import { createMockup, registerProduct } from './src/mockup3d.js';

registerProduct('tote', {
  label: 'Tote Bag',
  defaultColor: '#efe6d2',
  build({ THREE, color, printMaterial }) {
    const group = new THREE.Group();
    const fabric = new THREE.MeshStandardMaterial({ color, roughness: 1 });
    group.add(new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.6, 0.18), fabric));

    // printMaterial(aspect) returns a material holding the user's design,
    // mapped 0..1 over a print area with that width/height ratio.
    const print = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.8), printMaterial(1));
    print.position.set(0, -0.15, 0.091);
    group.add(print);

    return { object: group, colorMaterials: [fabric] }; // colorMaterials follow setColor()
  },
});
```

The full example is in [`examples/custom-product.html`](examples/custom-product.html).

## Use your own 3D model

1. In Blender (or any 3D tool), UV-unwrap the printable surface so it fills the 0–1 UV square.
2. Name that mesh or its material, e.g. `Print`.
3. Export as `.glb` and load it:

```js
createMockup('#viewer', { model: '/models/bottle.glb', printMeshName: 'Print', printAspect: 2.5 });
```

---

## Project structure

```
src/mockup3d.js            the library (the only file you need)
index.html                 demo page (good as your GitHub Pages home page)
embed.html                 iframe-ready page driven by URL parameters
examples/no-code.html      data-attribute setup
examples/javascript-api.html   your own buttons + API
examples/custom-product.html   registerProduct() tote bag & sticker
examples/custom-model.html     loading a .glb model
examples/iframe.html       iframe + postMessage control
```

## Run locally

ES modules don't load from `file://`, so start any static server in the project folder:

```bash
npx serve .            # or: python3 -m http.server 8000
```

Then open `http://localhost:3000` (or `:8000`).

## Publish a live demo with GitHub Pages

1. Push this folder to your repository.
2. **Settings → Pages → Build and deployment → Deploy from a branch**, choose `main` and `/ (root)`.
3. Your demo goes live at `https://yusuframzad.github.io/help2/` and the embed at `.../embed.html`.

## FAQ

**Download PNG doesn't work with my image URL.** Browsers block exporting images from other domains unless that server sends CORS headers (`Access-Control-Allow-Origin`). Images the visitor uploads always work. Host your starting images on the same domain, or on a CDN that sends CORS headers.

**The viewer is blank.** Check that the import map comes *before* the module script, that the container has a height, and look at the browser console for errors.

**Browser support.** All current versions of Chrome, Edge, Firefox and Safari (desktop and mobile). Import maps need Safari 16.4 or later.

## Contributing

Pull requests are welcome, especially new products. Keep `src/mockup3d.js` dependency-free apart from Three.js, and add an example page for any new feature.

## License

[MIT](LICENSE). Free for personal and commercial use.
