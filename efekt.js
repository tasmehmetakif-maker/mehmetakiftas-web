/* ==========================================================================================
   PAFTA — three.js efektleri (2026-12-13). İki dışa aktarım, tek fikir: "haritadan araziye".
     acilis(host, o)          Açılış perdesi: Mezra'nın gerçek eşyükselti haritası çizilir, 3B araziye kabarır.
     belirme(THREE, obj, o)   Bir modelin ekrana gelişi: önce eşyükselti çizgileri, sonra alttan yukarı gerçek doku.
   Süreler gerçek zamana bağlıdır (kare hızına değil). Bu modül yüklenemezse sayfalar efektsiz ama eksiksiz çalışır.
   ========================================================================================== */
const kis = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const yumusak = (x) => { x = kis(x); return x * x * (3 - 2 * x); };            // smoothstep
const cikis = (x) => 1 - Math.pow(1 - kis(x), 4);                               // ease-out quart
const ara = (a, b, t) => a + (b - a) * t;

/* Eşyükselti çizgisi (GLSL): h yüksekliğinde, iv aralıklı, ekranda ~kal piksel kalınlığında yumuşak çizgi.
   Çizgiler bir pikselden sık düşerse (dik yamaç, uzak bakış) titreşim yerine ortalama tona söner. */
const CIZGI = `
  float esyukselti(float h, float iv, float d, float kal){
    float f = abs(fract(h / iv - .5) - .5) * iv / d;
    return (1. - smoothstep(kal * .5 - .5, kal * .5 + .5, f)) * (1. - smoothstep(.22, .6, d / iv));
  }`;

/* ---------- AÇILIŞ ---------- */
export async function acilis(host, o) {
  const [THREE, img] = await Promise.all([import('three'), fetch(o.veri).then((r) => {
    if (!r.ok) throw new Error('ağ ' + r.status);
    return r.blob();
  }).then((b) => createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }))]);
  if (o.iptal && o.iptal()) return null;
  const W = img.width, H = img.height, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(img, 0, 0);
  const px = cx.getImageData(0, 0, W, H).data, z0 = o.zmin, dz = o.zmax - o.zmin;

  // Ağ: 1 birim = 1 km. Doğu +x, kuzey −z; yükseklik metre olarak ayrı öznitelikte (kabarma gölgelendiricide).
  const GEN = o.en / 1000, DER = o.boy / 1000, n = W * H;
  const h = new Float32Array(n), pos = new Float32Array(n * 3), uv = new Float32Array(n * 2), egim = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) h[i] = z0 + (px[i * 4] * 256 + px[i * 4 + 1]) / 65535 * dz;
  const ax = o.en / (W - 1), ay = o.boy / (H - 1);
  for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
    const u = x / (W - 1), v = y / (H - 1);
    pos[i * 3] = (u - .5) * GEN; pos[i * 3 + 2] = (v - .5) * DER; uv[i * 2] = u; uv[i * 2 + 1] = v;
    const l = h[x ? i - 1 : i], r = h[x < W - 1 ? i + 1 : i], a = h[y ? i - W : i], b = h[y < H - 1 ? i + W : i];
    egim[i * 2] = (r - l) / (2 * ax); egim[i * 2 + 1] = (b - a) / (2 * ay);
  }
  const ix = new Uint32Array((W - 1) * (H - 1) * 6);
  for (let y = 0, k = 0; y < H - 1; y++) for (let x = 0; x < W - 1; x++) {
    const a = y * W + x, b = a + 1, c = a + W, d = c + 1;
    ix[k++] = a; ix[k++] = c; ix[k++] = b; ix[k++] = b; ix[k++] = c; ix[k++] = d;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setAttribute('h', new THREE.BufferAttribute(h, 1)); geo.setAttribute('egim', new THREE.BufferAttribute(egim, 2));
  geo.setIndex(new THREE.BufferAttribute(ix, 1));

  const U = { uSev: { value: z0 }, uKab: { value: 0 }, uGece: { value: 0 }, uUc: { value: 1 }, uZ: { value: new THREE.Vector2(z0, dz) } };
  const mat = new THREE.ShaderMaterial({
    uniforms: U, side: THREE.DoubleSide,
    vertexShader: `
      attribute float h; attribute vec2 egim; uniform float uKab; uniform vec2 uZ;
      varying float vH; varying vec2 vUv; varying vec2 vE;
      void main(){ vH = h; vUv = uv; vE = egim; vec3 p = position; p.y = (h - uZ.x - uZ.y * .45) * .001 * uKab;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`,
    fragmentShader: `
      uniform float uSev, uKab, uGece, uUc; uniform vec2 uZ; varying float vH; varying vec2 vUv; varying vec2 vE;${CIZGI}
      void main(){
        vec3 zemin = mix(vec3(.9451,.9373,.9137), vec3(.0471,.0549,.0510), uGece);   // --paper / --night
        vec3 kalem = mix(vec3(.0706,.0784,.0745), vec3(.9255,.9137,.8824), uGece);   // --ink / --bone
        vec3 turuncu = vec3(.9098,.2863,.1137);                                       // --accent
        float d = max(fwidth(vH), 1e-4);
        // gölgeli kabartma: harita kabardıkça yamaçlar belirir (güneş kuzeybatıdan, harita geleneği)
        vec3 nrm = normalize(vec3(-vE.x, 1., -vE.y));
        float isik = dot(nrm, normalize(vec3(-.62, .72, -.5)));
        float golge = mix(1., mix(.70, 1.05, smoothstep(.1, 1., isik)), min(1., uKab));
        vec3 c = mix(zemin * golge, zemin + kalem * .20 * smoothstep(.25, 1., isik) * min(1., uKab), uGece);
        float acik = 1. - smoothstep(uSev - d, uSev + d, vH);                         // rakım sayacının altı çizilir
        float ince = esyukselti(vH, 25., d, 1.1), ana = esyukselti(vH, 125., d, 1.9);
        c = mix(c, kalem, acik * max(ince * .42, ana * .85));
        float uc = 1. - smoothstep(.6, 1.8, abs(vH - uSev) / d);                      // o anki rakım: ölçme turuncusu
        c = mix(c, turuncu, uc * uUc);
        vec2 k = min(vUv, 1. - vUv) / max(fwidth(vUv), vec2(1e-5));                   // pafta çerçevesi
        c = mix(c, kalem, (1. - smoothstep(.6, 1.6, min(k.x, k.y))) * .8);
        gl_FragColor = vec4(c, 1.);
      }`,
  });
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setClearAlpha(0);
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(28, 1, .01, 60);
  const ag = new THREE.Mesh(geo, mat); ag.frustumCulled = false; scene.add(ag);
  renderer.domElement.className = 'pl-3b'; renderer.domElement.setAttribute('aria-hidden', 'true');
  let vw = 0, vh = 0;
  function boyut() {
    const w = host.clientWidth, y = host.clientHeight; if (!w || !y || (w === vw && y === vh)) return;
    vw = w; vh = y; renderer.setSize(w, y, false); cam.aspect = w / y; cam.updateProjectionMatrix();
  }
  // Kadraj: seyrek nokta kümesi ekrana izdüşürülür, kamera uzaklığı "Geç" düğmesi ile yazı şeridi arasındaki boşluğa
  // sığacak şekilde ikiye bölmeyle bulunur. Böylece arazi hiçbir ekran boyutunda yazının üstüne taşmaz.
  const nk = []; for (let y = 0; y < H; y += (y + 8 < H ? 8 : Math.max(1, H - 1 - y))) for (let x = 0; x < W; x += (x + 8 < W ? 8 : Math.max(1, W - 1 - x))) nk.push(y * W + x);
  const nv = new THREE.Vector3();
  function kamera(aci, don, m) {
    cam.position.set(Math.sin(don) * Math.cos(aci) * m, Math.sin(aci) * m, Math.cos(don) * Math.cos(aci) * m);
    cam.up.set(-Math.sin(don) * Math.sin(aci), Math.cos(aci), -Math.cos(don) * Math.sin(aci)); cam.lookAt(0, 0, 0); cam.updateMatrixWorld();
  }
  function sinir(kab) {                                                                 // görünen sınırlar, piksel (kaydırmasız)
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const i of nk) {
      nv.set(pos[i * 3], (h[i] - z0 - dz * .45) * .001 * kab, pos[i * 3 + 2]).project(cam);
      const a = (nv.x + 1) * vw / 2, b = (1 - nv.y) * vh / 2; if (a < x0) x0 = a; if (a > x1) x1 = a; if (b < y0) y0 = b; if (b > y1) y1 = b;
    }
    return [x0, x1, y0, y1];
  }
  let bitti = false, son = null;
  return {
    el: renderer.domElement,
    /* p: 0–1 çizim, e: 0–1 çıkış (dalış). Kamera tepeden (harita) eğik bakışa (arazi) iner. */
    ciz(p, e) {
      if (bitti) return; boyut(); if (!vw) return;
      const k = yumusak((p - .42) / .58), q = yumusak(e);
      U.uSev.value = ara(z0, z0 + dz + 4, p); U.uKab.value = ara(0, 1.35, k) + q * .35;
      U.uGece.value = yumusak((e - .04) / .26); U.uUc.value = 1 - yumusak((p - .97) / .03);
      const aci = ara(90, 38, k) * Math.PI / 180, don = ara(0, .34, k), pay = Math.max(20, vw * .045), ust = 64, alt = (o.alt ? o.alt() : vh * .78) - 22;
      cam.clearViewOffset();
      if (q === 0 || !son) {
        let az = .5, cok = 40, s;
        for (let n = 0; n < 16; n++) {
          const m = (az + cok) / 2; kamera(aci, don, m); s = sinir(U.uKab.value);
          if (s[1] - s[0] > vw - 2 * pay || s[3] - s[2] > alt - ust) az = m; else cok = m;
        }
        kamera(aci, don, cok); s = sinir(U.uKab.value);
        son = { m: cok, kx: (s[0] + s[1]) / 2 - vw / 2, ky: (s[2] + s[3]) / 2 - (ust + alt) / 2 };
      }
      if (q > 0) kamera(ara(38, 17, q) * Math.PI / 180, ara(.34, .62, q), son.m * ara(1, .3, q));
      cam.setViewOffset(vw, vh, son.kx * (1 - q), son.ky * (1 - q), vw, vh);
      host.style.backgroundColor = `rgb(${[[241, 12], [239, 14], [233, 13]].map(([a, b]) => Math.round(ara(a, b, U.uGece.value))).join()})`;
      renderer.render(scene, cam);
    },
    bitir() { if (bitti) return; bitti = true; geo.dispose(); mat.dispose(); renderer.dispose(); renderer.forceContextLoss(); renderer.domElement.remove(); },
  };
}

/* ---------- BELİRME ----------
   o.a, o.b : rakım = a·y + b (y: başvuru çerçevesindeki yükseklik) · o.iv : eşyükselti aralığı (m)
   o.ref    : başvuru nesnesi (dönen modelde eğim grubu); verilmezse dünya koordinatı · o.sure : ms · o.zemin : arka plan [r,g,b]
   o.saydam : çizgiler arası saydam kalsın (alfa tuvalinde altta duran kapak fotoğrafı görünür)
   Dönen nesne: kare(simdi) her çizimden önce çağrılır, 0–1 ilerleme döndürür; bitince gölgelendirici tek dallanmayla atlanır. */
export function belirme(THREE, obj, o) {
  const a = o.a ?? 1, b = o.b ?? 0, iv = o.iv || 10, sure = o.sure || 3000, zemin = o.zemin || [.0471, .0549, .0510];
  const U = { uBr: { value: 1 }, uBSev: { value: 0 }, uBCiz: { value: 0 }, uBIv: { value: iv }, uBAb: { value: new THREE.Vector2(a, b) },
    uBInv: { value: new THREE.Matrix4() }, uBZ: { value: new THREE.Vector3(...zemin) }, uBKal: { value: 1 }, uBSay: { value: o.saydam ? 1 : 0 } };
  obj.updateWorldMatrix(true, true);
  const inv = () => { if (o.ref) U.uBInv.value.copy(o.ref.matrixWorld).invert(); };
  inv();
  // Gerçek rakım aralığı: köşe noktalarından örneklenir (sınır kutusu eğik modelde fazla geniş olur)
  const hs = [], v = new THREE.Vector3(), M = new THREE.Matrix4(); let top = 0;
  const agl = []; obj.traverse((m) => { if (m.isMesh && m.geometry && m.geometry.attributes.position) { agl.push(m); top += m.geometry.attributes.position.count; } });
  if (!agl.length) return null;
  const ad = Math.max(1, Math.floor(top / 6000));
  for (const m of agl) { const p = m.geometry.attributes.position; M.multiplyMatrices(U.uBInv.value, m.matrixWorld); for (let i = 0; i < p.count; i += ad) hs.push(a * v.fromBufferAttribute(p, i).applyMatrix4(M).y + b); }
  hs.sort((x, y) => x - y);
  const lo = hs[Math.floor(hs.length * .002)], hi = hs[Math.floor(hs.length * .998)], dip = hs[0], r = Math.max(hi - lo, 1e-3);
  U.uBKal.value = r * .035;

  const gor = new Set();
  for (const m of agl) for (const mt of [].concat(m.material)) {
    if (!mt || gor.has(mt)) continue; gor.add(mt);
    mt.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, U);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vBH; uniform mat4 uBInv; uniform vec2 uBAb;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBH = uBAb.x * (uBInv * modelMatrix * vec4(transformed, 1.)).y + uBAb.y;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vBH; uniform float uBr, uBSev, uBCiz, uBIv, uBKal, uBSay; uniform vec3 uBZ;' + CIZGI)
        .replace('#include <dithering_fragment>', `#include <dithering_fragment>
          float bD = max(fwidth(vBH), 1e-4);
          if (uBr > .5) {
            float ci = max(esyukselti(vBH, uBIv, bD, 1.1) * .38, esyukselti(vBH, uBIv * 5., bD, 1.8) * .8);
            float gercek = 1. - smoothstep(uBSev - uBKal, uBSev, vBH);                   // altı: gerçek doku
            float cephe = 1. - smoothstep(.8, 2.2, abs(vBH - uBSev) / bD);              // yükselen cephe: ölçme turuncusu
            float cizgi = ci * (1. - smoothstep(uBCiz - bD, uBCiz + bD, vBH));
            vec3 harita = mix(uBZ, vec3(.9255, .9137, .8824), cizgi);
            vec3 renk = mix(mix(harita, gl_FragColor.rgb, gercek), vec3(.9098, .2863, .1137), cephe * .95);
            float alfa = mix(1., max(max(gercek, cephe), cizgi), uBSay);                   // tuval önceden çarpılmış alfa bekler
            if (uBSay > .5) renk = mix(mix(vec3(.9255, .9137, .8824), gl_FragColor.rgb, gercek), vec3(.9098, .2863, .1137), cephe * .95);
            gl_FragColor = vec4(renk * alfa, alfa);
          }`);
    };
    mt.needsUpdate = true;
  }
  let t0 = null, p = 0, bitti = false;
  function uygula() {
    U.uBCiz.value = ara(lo - r * .02, hi + r * .1, cikis(p / .45));                     // önce çizgiler
    U.uBSev.value = p < .26 ? dip - r : ara(lo - r * .05, hi + r * .08, yumusak((p - .26) / .74));           // ardından doku
  }
  uygula();
  return {
    get bitti() { return bitti; },
    bitir() { p = 1; bitti = true; U.uBr.value = 0; },
    kare(simdi) {
      if (bitti) return 1;
      if (t0 === null) t0 = simdi;
      p = kis((simdi - t0) / sure); inv(); uygula();
      if (p >= 1) this.bitir();
      return p;
    },
  };
}
export { kis, yumusak, cikis, ara };
