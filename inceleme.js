/* ==========================================================================================
   PAFTA — görüntüleyici inceleme modülü (2026-12-13). Keşfet · Ölç · Katmanlar · Yöntem.
   Şablon (_viewer_template.html) sahneyi, model yüklemeyi ve 2B sekmeleri yürütür; bu modül araçları.

   Bütün sayılar olcum.js'ten gelir; ağır işler olcum-isci.js'te (Worker) yürür.
   ÖLÇÜME ESAS YÜZEY
     'dem' analiz.bin ızgarası. Görüntüleme kalitesinden bağımsızdır: aynı seçim her kalitede aynı sonucu verir.
     'ag'  görüntülenen ağ (DEM'i olmayan saha ya da paket açılamadığında). Yaklaşıktır; kalite değişince sonuç eskir.
   Nokta görünen yüzeyden seçilir (GPU'da tek piksel konum okuması; dizin kurulmaz, büyük modelde beklenmez).
   Noktanın kotu analiz yüzeyinden okunur; görünen yüzey belirgin farklıysa (çatı, ağaç, duvar) ikisi ayrı yazılır.

   Çerçeve: ham GLB yereli (x doğu, z güney). Düğüm = {x, z, Hg görünen kot, H analiz kotu|null, m maske}.
   İzohips, 2B harita ve saha katmanları ayrı bölümdedir (aşağıda). Katman listesi paketten kurulur; yeni katman kod istemez.
   ========================================================================================== */
import * as O from './olcum.js';

const $ = (s, k = document) => k.querySelector(s), $$ = (s, k = document) => [...k.querySelectorAll(s)];
const el = (ad, oz = {}, ...ic) => {
  const n = document.createElement(ad);
  for (const [k, v] of Object.entries(oz)) if (v != null && v !== false) { if (k.startsWith('on')) n[k] = v; else n.setAttribute(k, v === true ? '' : v); }
  n.append(...ic.flat().filter((c) => c != null)); return n;
};
const sv = (ad, oz = {}, ...ic) => { const n = document.createElementNS('http://www.w3.org/2000/svg', ad); for (const k in oz) n.setAttribute(k, oz[k]); n.append(...ic); return n; };
const TURUNCU = 0xe8491d, MAVI = 0x7fc4e8, KEMIK = 0xece9e1;
const azHareket = () => document.documentElement.dataset.hareket === "az";

/* ---------- ANALİZ PAKETİ ---------- */
/** gzip'li PAF1 → {J, izgara, surum, katman(ad)}. `bas` açılmış dosyanın başından mutlak bayt konumudur. */
export async function paketCoz(sikisik) {
  if (typeof DecompressionStream === 'undefined') throw Object.assign(new Error('gzip-yok'), { inc: 'gzip' });
  const ab = await new Response(new Blob([sikisik]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  if (new TextDecoder().decode(new Uint8Array(ab, 0, 4)) !== 'PAF1') throw Object.assign(new Error('bicim'), { kind: 'format' });
  const J = JSON.parse(new TextDecoder().decode(new Uint8Array(ab, 8, new DataView(ab).getUint32(4, true))));
  if (J.surum !== 1 || J.basTuru !== 'mutlak') throw Object.assign(new Error('surum'), { kind: 'format' });
  const { w, h, x0, z0, dx, dz } = J.izgara, ham = new Uint16Array(ab, J.z.bas, w * h), H = new Float32Array(w * h);
  for (let i = 0; i < H.length; i++) H[i] = ham[i] === J.z.nodata ? NaN : J.z.ofset + J.z.olcek * ham[i];
  const TIP = { u8: Uint8Array, u16: Uint16Array, i16: Int16Array };
  return {
    J, izgara: { w, h, x0, z0, dx, dz, H, maske: new Uint8Array(ab, J.maske.bas, w * h) },
    surum: J.slug + '@' + J.uretim + '/' + J.surum,
    katman: (ad) => { const k = J.katmanlar[ad]; return k ? new TIP[k.tip](ab, k.bas, k.w * k.h) : null; },
  };
}

/** Paketi bir kez indiren ortak depo: 3B görünüm, 2B harita ve DEM sekmeleri aynı açılmış paketi kullanır. */
export function paketDeposu(ac, YET) {
  let soz = null; const izle = new Set();
  const d = {
    paket: null, hata: null, izle,
    al() {
      if (YET.yuzey !== 'dem') return Promise.resolve(null);
      return soz ||= (async () => {
        try {
          d.hata = null; const p = await paketCoz(await ac('analiz', { onPct: (y, g, t) => izle.forEach((f) => f(y, g, t)) }));
          // Sayfanın (3B model) düşey düzeltmesi ile paketinki aynı olmalı; değilse iki yüzeyin kotu birbirini tutmaz.
          const q = p.J.kaynak.duzeltme, y = YET.duzeltme; if (y && (Math.abs(q.kaydirma_m - y.kaydirma) > .005 || Math.abs(q.egiklik_m_km - y.egiklik) > .005)) throw Object.assign(new Error('düzeltme sürümü sayfanınkinden farklı'), { inc: 'uyumsuz' });
          p.yuzey = O.izgaraYuzeyi(p.izgara); if (soz !== KAPALI) d.paket = p;
        } catch (e) { console.info('analiz paketi açılamadı: ' + e.message); d.hata = e; if (e.kind === 'net') soz = null; }
        izle.clear(); return d.paket;
      })();
    },
    birak() { d.paket = null; soz = KAPALI; },
  };
  const KAPALI = Promise.resolve(null); return d;
}
/** Eğim ve bakı ızgarası (Horn 3×3); ilk istekte parçalı hesaplanır, pakette saklanır. */
export const egimBakiAl = (p) => (p.egimBaki ||= O.parcali(O.isler.egimBaki(p.izgara)));
const hucreNo_ = (g, x, z) => { const i = Math.round((x - g.x0) / g.dx), r = Math.round((z - g.z0) / g.dz); return i < 0 || r < 0 || i >= g.w || r >= g.h ? -1 : r * g.w + i; };
/** Bir noktanın kotu, maskesi, eğimi ve bakısı: 3B nokta aracı, 2B harita ve DEM sekmesi aynı değeri verir. */
export function noktaOku(p, x, z) {
  const g = p.izgara, i = hucreNo_(g, x, z), Hy = i < 0 ? null : p.yuzey.kot(x, z), m = Hy === null ? 0 : g.maske[i] || 1, s = { x, z, m, Hy, H: m === 2 ? null : Hy, egim: null, baki: null }; if (!m || m === 2) return s;
  const r = Math.floor(i / g.w), k = i % g.w, H = new Float32Array(9).fill(NaN), maske = new Uint8Array(9), f = (v) => (Number.isFinite(v) ? v : null);
  for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) if (r + a >= 0 && r + a < g.h && k + b >= 0 && k + b < g.w) { const t = (a + 1) * 3 + b + 1, q = i + a * g.w + b; H[t] = g.H[q]; maske[t] = g.maske[q]; }
  const e = O.egimBaki({ w: 3, h: 3, x0: 0, z0: 0, dx: g.dx, dz: g.dz, H, maske }); s.egim = f(e.egim[4]); s.baki = f(e.baki[4]); return s;
}
/** Sayı biçimleri: yuvarlama yalnız burada yapılır; üç görünüm de bunu kullanır. */
export function bicimler(c) {
  const { T } = c, en = () => c.EN();
  const say = (v, b = 1, isaret) => (v == null || !Number.isFinite(v) ? null : v.toLocaleString(c.LOC(), { minimumFractionDigits: b, maximumFractionDigits: b, signDisplay: isaret ? 'exceptZero' : 'negative' }).replace('-', '−'));
  const brm = (v, b, birim, isaret) => {
    const s = say(v, b, isaret); if (s === null) return T('inc.yok');
    if (birim === '°') return s + '°';
    if (birim === '%') return en() ? s + '%' : s.replace(/^([+−]?)/, '$1%');
    return birim ? s + ' ' + birim : s;
  };
  /* Kot kartografik yazılır: binlik ayırıcı yok (1476,0 m). Uzunluk, alan ve hacimde ayırıcı vardır. Açı yuvarlandıktan sonra 360'a göre kalan alınır. */
  const kotS = (v, b = 1) => (v == null || !Number.isFinite(v) ? null : v.toLocaleString(c.LOC(), { minimumFractionDigits: b, maximumFractionDigits: b, useGrouping: false, signDisplay: 'negative' }).replace('-', '−'));
  const aci = (az, b = 0) => say(+az.toFixed(b) % 360, b) + '°';
  return { say, brm, kotS, aci, mt: (v, isaret) => brm(v, Math.abs(v) < 10 ? 2 : 1, 'm', isaret), kt: (v) => { const s = kotS(v); return s === null ? T('inc.yok') : s + ' m'; }, yonAd: (az) => T('inc.yonler').split(' ')[Math.round(az / 45) % 8], iki: (o) => (o ? (en() ? o.en : o.tr) ?? o.tr ?? '' : '') };
}

/* ---------- DEM (2B) ve KARŞILAŞTIR SEKMELERİ ---------- */
/* WebGL gerekmez. Görseller DEM'in kendi çerçevesindedir (YET.cerceve: ham GLB metresi → görsel metresi; dönme ve ölçek dâhil),
   sayılar analiz paketinden gelir. Renkten kot, eğim ya da bakı okunmaz. Her görünüm kendi örneğini kurar. */
const EGIMLER = [[0, 2, '90,160,75'], [2, 6, '150,190,80'], [6, 12, '200,200,80'], [12, 20, '230,180,60'], [20, 30, '235,140,50'], [30, 45, '220,90,40'], [45, 60, '190,45,40'], [60, 90, '130,30,70']];
const YONLER = [['N', '242,85,85'], ['NE', '242,203,85'], ['E', '164,242,85'], ['SE', '85,242,124'], ['S', '85,242,242'], ['SW', '85,124,242'], ['W', '164,85,242'], ['NW', '242,85,203'], ['flat', '120,120,125']];
export function demAraclari(c) {
  const { YET, depo, T, lejant, kutu, secildi } = c, { say, brm, kt, aci, yonAd } = bicimler(c), [ax, ay, k_, t_, W, Y] = YET.cerceve, k = 1 + k_ / 1e3, t = t_ / 1e3, q = k * k + t * t;
  const ham = (u, v) => { const a = u * W - ax, b = v * Y - ay; return { x: (k * a - t * b) / q, z: (t * a + k * b) / q }; };
  let paket = null, yuzde = false, secim = { tur: null, no: null }, son = null; const sinif = {}, DUZ = () => paket?.J.ozet.baki.duzEsik_derece ?? 2;
  const egimAd = ([a, b]) => { if (!yuzde) return `${a}–${b}°`; const y = (d) => say(O.egimYuzde(d), 0), m = b === 90 ? '> ' + y(a) : `${y(a)}–${y(b)}`; return c.EN() ? m + '%' : m.replace(/^(> )?/, '$1%'); };
  /** Sınıf ızgarası: eğimde alt sınır dâhil; bakıda 2° altı düz. Ölçümle aynı Horn sonucu. */
  async function sinifAl(tur) {
    const { egim, baki } = await egimBakiAl(paket), m = paket.izgara.maske, e2 = DUZ(); if (sinif[tur]) return sinif[tur]; const s = new Uint8Array(egim.length);
    for (let i = 0; i < s.length; i++) { const e = egim[i]; if (e !== e || m[i] !== 1) continue; if (tur === 'egim') { let j = 7; while (j && e < EGIMLER[j][0]) j--; s[i] = j + 1; } else s[i] = e < e2 ? 9 : O.yonSinifi(baki[i]) + 1; } return (sinif[tur] = s);
  }
  /** Seçili sınıf dışını karartan örtü; görselin çerçevesinde, en çok 1600 piksel genişlikte. */
  async function ortu() {
    if (!paket || secim.no === null) return null; const { tur, no } = secim, s = await sinifAl(tur), g = paket.izgara, w = Math.min(1600, Math.round(W / g.dx)), h = Math.round(w * Y / W), n = el('canvas', { 'aria-hidden': 'true' }); n.width = w; n.height = h; const x = n.getContext('2d'), d = x.createImageData(w, h);
    for (let r = 0, i = 0; r < h; r++) for (let j = 0; j < w; j++, i += 4) { const p = ham((j + .5) / w, (r + .5) / h), a = hucreNo_(g, p.x, p.z); if (a < 0 || s[a] !== no) { d.data[i] = 12; d.data[i + 1] = 14; d.data[i + 2] = 13; d.data[i + 3] = 205; } } x.putImageData(d, 0, 0); return n;
  }
  function sec(tur, no) { secim = secim.tur === tur && secim.no === no ? { tur: null, no: null } : { tur, no }; lejantYaz(); secildi?.(); }
  function lejantYaz() {
    for (const n of lejant.querySelectorAll('[data-sinif]')) {
      const tur = n.dataset.sinif, o = paket?.J.ozet, odak = n.contains(document.activeElement) ? document.activeElement.dataset.n : null;
      const l = tur === 'egim' ? EGIMLER.map((e, i) => [i + 1, e[2], egimAd(e), o?.egim.siniflar[i]?.yuzde]).reverse() : YONLER.map(([a, r], i) => [i + 1, r, T('dir.' + a), i < 8 ? o?.baki.yonler[i]?.yuzde : o?.baki.duz_yuzde]);
      n.replaceChildren(...l.map(([no, r, ad, p]) => { const ic = [el('i', { style: `background:rgb(${r})` }), el('span', {}, ad), p != null ? el('b', {}, brm(p, 1, '%')) : null]; return paket ? el('button', { type: 'button', 'data-n': no, 'aria-pressed': String(secim.tur === tur && secim.no === no), onclick: () => sec(tur, no) }, ic) : el('div', {}, ic); }),
        ...(tur === 'egim' ? [el('button', { type: 'button', class: 'birim', 'data-n': 'birim', onclick: () => { yuzde = !yuzde; lejantYaz(); } }, T(yuzde ? 'inc.d2.derece' : 'inc.d2.yuzde'))] : []), el('p', { class: 'lnot' }, T(tur === 'egim' ? 'inc.d2.sinir' : 'inc.l.duzkural', { e: DUZ() }) + (paket ? ' ' + T('inc.d2.pay', { h: say(paket.izgara.dx, paket.izgara.dx < 1 ? 1 : 0) }) : '')));
      if (odak) n.querySelector(`[data-n="${odak}"]`)?.focus({ preventScroll: true });
    }
  }
  function okuYaz(duyur) {
    if (!paket || !son) { kutu.replaceChildren(el('p', {}, T(!paket ? (depo.hata ? 'inc.d2.yok' : 'inc.d2.bekle') : 'inc.d2.tikla'))); return; }
    const l = son.m === 2 ? [[T('inc.d2.yuzey'), T('inc.u.su')]] : son.H === null ? [[T('inc.d2.yuzey'), T('inc.u.yok')]] : [[T('inc.t.h'), kt(son.H)], [T('inc.s.egim'), son.egim === null ? T('inc.yok') : brm(son.egim, 1, '°') + ' · ' + brm(O.egimYuzde(son.egim), 0, '%')], [T('inc.s.baki'), son.egim === null ? T('inc.yok') : son.baki === null ? T('inc.tanimsiz') : aci(son.baki) + ' ' + yonAd(son.baki)]];
    if (son.H !== null && son.egim !== null && son.egim < DUZ()) l.push([T('inc.d2.sinif'), T('inc.m.duz')]); if (son.m === 3) l.push([T('inc.d2.yuzey'), T('inc.u.supheli')]); kutu.replaceChildren(el('dl', {}, l.flatMap(([a, b]) => [el('dt', {}, a), el('dd', {}, b)]))); if (duyur) c.duyur(l.map((r) => r.join(' ')).join(', '));
  }
  lejantYaz(); okuYaz(); depo.al().then((p) => { paket = p; lejantYaz(); okuYaz(); }); addEventListener('langchange', () => { lejantYaz(); okuYaz(); });
  addEventListener('vg:tamper', () => { paket = null; son = null; secim = { tur: null, no: null }; for (const a in sinif) delete sinif[a]; lejantYaz(); secildi?.(); });
  return {
    ortu, en: W, boy: Y, secimKaldir() { secim = { tur: null, no: null }; lejantYaz(); },
    /** Görselin (u, v) oranındaki yeri sorgular; kot, eğim ve bakı 3B nokta aracıyla aynı işlevden gelir. */
    sor(u, v) { if (!paket || u < 0 || v < 0 || u > 1 || v > 1) return null; const p = ham(u, v); son = noktaOku(paket, p.x, p.z); okuYaz(true); return son; },
  };
}

export function kur(c) {
  const { THREE, scene, camera, controls, renderer, host, YET, T } = c;
  const DEM = YET.yuzey === 'dem', BAGIL = c.MIDZ === null;
  const inc = $('#inc'), kart = $('#inc-sonuc'), imler = $('#inc-imler'), nisan = $('#inc-nisan'), tuval = renderer.domElement;

  /* ---------- SAYI BİÇİMİ (yuvarlama yalnız burada) ---------- */
  const { say, brm, kotS, aci, mt, kt, yonAd, iki } = bicimler(c);
  const alanYaz = (v) => (v == null ? T('inc.yok') : brm(v, v < 1000 ? 1 : 0, 'm²'));
  const pay = (v) => (v == null ? T('inc.yok') : brm(v > .999 && v < 1 ? 99.9 : 100 * v, v === 1 || v === 0 ? 0 : 1, '%'));

  /* ---------- DÖNÜŞÜM: ham GLB ↔ sahne ---------- */
  const _v = new THREE.Vector3(), _p = new THREE.Vector3();
  const ortaKot = (x, z) => (c.MIDZ === null ? 0 : c.MIDZ + c.ZTX * (x - c.c0.x) + c.ZTZ * (z - c.c0.z));
  // MIDZ ham GLB y'sine göre uydurulmuştur (yukseklik_egiklik.py): kutu merkezinin y'si kota KATILMAZ (Kemah düşük kalitede 0,78 m ederdi).
  const sifir = () => (c.MIDZ === null ? (YET.bagilSifir ?? 0) : 0);
  const sahneHam = (p) => { const q = c.model.worldToLocal(_v.copy(p)); return { x: q.x, z: q.z, H: q.y - sifir() + ortaKot(q.x, q.z) }; };
  const hamSahne = (x, z, H, t = new THREE.Vector3()) => c.model.localToWorld(t.set(x, H - ortaKot(x, z) + sifir(), z));

  /* ---------- YÜZEYDEN SEÇİM ---------- */
  /* Modelin yalnız tıklanan pikseli 32 bit kayan noktalı hedefe sahne konumu olarak çizilir. Kalite ne olursa olsun
     ön hazırlık gerektirmez. Çevresindeki 5×5 piksel, parçalar arasındaki kılcal çatlaktan arkaya kaçan seçimi yakalar.
     Kayan nokta hedefi yoksa üçgen taramasına (yavaş ama aynı sonuç) düşer. */
  const KAT = 5, secKam = new THREE.PerspectiveCamera(), ortKam = new THREE.OrthographicCamera(-.5, .5, .5, -.5, 0, 1);
  const secMal = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, toneMapped: false,
    vertexShader: 'varying highp vec3 vP; void main(){ vec4 w = modelMatrix*vec4(position,1.); vP = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }',
    fragmentShader: 'varying highp vec3 vP; void main(){ gl_FragColor = vec4(vP,1.); }',
  });
  const kayanVar = !!renderer.extensions.get('EXT_color_buffer_float'), oku = new Float32Array(100);
  let hedef = null;
  function pikselOku(kam) {
    hedef ||= new THREE.WebGLRenderTarget(5, 5, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
    const bg = scene.background, om = scene.overrideMaterial, sm = renderer.shadowMap.needsUpdate, rc = new THREE.Color(), ra = renderer.getClearAlpha(); renderer.getClearColor(rc);
    kam.layers.set(KAT); scene.background = null; scene.overrideMaterial = secMal; renderer.shadowMap.needsUpdate = false;
    try { renderer.setRenderTarget(hedef); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(scene, kam); renderer.readRenderTargetPixels(hedef, 0, 0, 5, 5, oku); }
    finally { renderer.setRenderTarget(null); renderer.setClearColor(rc, ra); scene.background = bg; scene.overrideMaterial = om; renderer.shadowMap.needsUpdate = sm; }
    const g = _v.setFromMatrixPosition(kam.matrixWorld).clone(), nokta = (i) => new THREE.Vector3(oku[i * 4], oku[i * 4 + 1], oku[i * 4 + 2]), uz = (i) => (oku[i * 4 + 3] > .5 ? nokta(i).distanceTo(g) : Infinity);
    const orta = uz(12), yakin_ = []; for (let i = 0; i < 25; i++) if (i !== 12) { const u = uz(i); if (u < Infinity && u < orta * .995 - 1e-3) yakin_.push(i); }
    if (yakin_.length >= 18) return nokta(yakin_.sort((a, b) => Math.hypot(a % 5 - 2, Math.floor(a / 5) - 2) - Math.hypot(b % 5 - 2, Math.floor(b / 5) - 2))[0]);      // ortadaki piksel çatlak: en yakın komşu
    return orta < Infinity ? nokta(12) : null;
  }
  const isinla = (kok, yon) => new THREE.Raycaster(kok, yon).intersectObject(c.model, true)[0]?.point || null;
  /** Ekran noktası (CSS pikseli, tuvale göre) → sahnedeki görünen yüzey noktası. */
  function ekranSec(px, py) {
    if (!c.model) return null;
    const W = tuval.clientWidth, Y = tuval.clientHeight, nx = px / W * 2 - 1, ny = 1 - py / Y * 2; camera.updateMatrixWorld();
    if (!kayanVar) { const p = new THREE.Vector3(nx, ny, .5).unproject(camera); return isinla(camera.position.clone(), p.sub(camera.position).normalize()); }
    secKam.matrixAutoUpdate = false; secKam.matrixWorldAutoUpdate = false; secKam.matrixWorld.copy(camera.matrixWorld); secKam.matrixWorldInverse.copy(camera.matrixWorldInverse);
    secKam.projectionMatrix.set(W / 5, 0, 0, -W / 5 * nx, 0, Y / 5, 0, -Y / 5 * ny, 0, 0, 1, 0, 0, 0, 0, 1).multiply(camera.projectionMatrix);      // hedef = tıklanan pikselin 5×5 komşuluğu
    secKam.projectionMatrixInverse.copy(secKam.projectionMatrix).invert();
    return pikselOku(secKam);
  }
  /** Ham (x,z) üstünden aşağı bakınca görülen en üst yüzeyin kotu. */
  function tepeKot(x, z) {
    if (!c.model) return null;
    const p = hamSahne(x, z, c.MIDZ ?? 0), b = c.boyut * 2;
    if (!kayanVar) { p.y = b; const h = isinla(p, new THREE.Vector3(0, -1, 0)); return h ? sahneHam(h).H : null; }
    const e = .125; Object.assign(ortKam, { left: -e, right: e, top: e, bottom: -e, near: 0, far: 2 * b });
    ortKam.position.set(p.x, b, p.z); ortKam.rotation.set(-Math.PI / 2, 0, 0); ortKam.updateProjectionMatrix(); ortKam.updateMatrixWorld();
    const h = pikselOku(ortKam); return h ? sahneHam(h).H : null;
  }

  /* ---------- ÖLÇÜM YÜZEYİ ve İŞÇİ ---------- */
  let isci = null, isNo = 0, paket = null, paketHata = null, yuklu = null, yukleSoz = null;
  const bekleyen = new Map(), depo = c.depo;
  function isciAl() {
    if (isci) return isci;
    isci = new Worker(new URL('./olcum-isci.js' + new URL(import.meta.url).search, import.meta.url), { type: 'module' });      // aynı ?v=: işçi ve çekirdeği sayfayla birlikte yenilenir
    isci.onmessage = ({ data: m }) => {
      const b = bekleyen.get(m.id); if (!b) return;
      if ('ilerleme' in m) { b.ilerleme?.(m.ilerleme); return; }
      bekleyen.delete(m.id); if (m.tamam) b.coz(m.sonuc); else b.at(Object.assign(new Error(m.ileti || m.hata), { inc: m.hata }));
    };
    isci.onerror = (e) => {
      e.preventDefault?.(); for (const b of bekleyen.values()) b.at(Object.assign(new Error('isci'), { inc: 'hesap-hatasi' }));
      bekleyen.clear(); isci?.terminate(); isci = null; yuklu = null; yukleSoz = null; susuz = null;
    };
    return isci;
  }
  function calistir(is, veri = {}, { ilerleme, aktar = [], iz } = {}) {
    const id = ++isNo; iz?.(id);
    return new Promise((coz, at) => { bekleyen.set(id, { coz, at, ilerleme }); isciAl().postMessage({ id, is, ...veri }, aktar); });
  }
  const iptalEt = (id) => { if (id && bekleyen.has(id)) isci.postMessage({ id, is: 'iptal' }); };

  /** Analiz paketi bir kez iner. Açılamazsa nedeni paketHata'dadır ve ölçüm görüntülenen ağa düşer. */
  async function paketAc() {
    const yeni = !paket, p = await depo.al(); paketHata = depo.hata; paket = p; if (yeni) { yontemYaz(); if (bicim === 'katman') katmanListesi(); } return p;
  }
  /** Hesaba esas yüzeyi işçiye yükler (gerekirse) ve tanımını döndürür: {tur, surum, ayrinti}. */
  async function yuzeyHazir(bildir) {
    if (DEM && !paket) { if (bildir) depo.izle.add(bildir); await paketAc(); }
    const tur = paket ? 'dem' : 'ag', surum = paket ? paket.surum : 'ag:' + c.modelAd + '#' + c.modelNo;
    if (!paket && !c.model) throw Object.assign(new Error('model'), { inc: 'yuzey-yok' });
    if (yuklu?.surum !== surum) {
      if (yukleSoz?.surum !== surum) yukleSoz = { surum, p: paket ? calistir('yukle', { surum, izgara: paket.izgara }) : agYukle(surum) };
      const r = await yukleSoz.p; yuklu = { surum, ayrinti: r.ayrinti };
    }
    return { tur, surum, ayrinti: yuklu.ayrinti };
  }
  /* Kesitte su veri sayılmaz: fotogrametri su üstünde dalgalı, gerçek olmayan kot üretir. Aynı ızgara, su maskesi "veri yok" yapılarak
     işçiye ikinci ad altında yüklenir; kesit suda kesilir, çıkış ve iniş suyun gürültüsünü toplamaz. */
  let susuz = null;
  async function kesitYuzeyi(surum) {
    if (!paket?.J.ozet.su?.length) return { surum };
    if (susuz?.surum !== surum) { const maske = paket.izgara.maske.map((v) => (v === 2 ? 0 : v)); susuz = { surum, p: calistir('yukle', { ad: 'susuz', surum, izgara: { ...paket.izgara, maske } }, { aktar: [maske.buffer] }) }; } await susuz.p; return { ad: 'susuz', surum };
  }
  /* Sahnenin dizileri KOPYALANIR; çizim dizisi asla aktarılmaz. Matris konumu doğrudan (x, H, z)'ye çevirir. */
  function agYukle(surum) {
    c.model.updateMatrixWorld(true);
    const ag = [], aktar = [], ters = c.model.matrixWorld.clone().invert();
    const kot = new THREE.Matrix4().set(1, 0, 0, 0, c.ZTX, 1, c.ZTZ, (c.MIDZ ?? 0) - c.ZTX * c.c0.x - c.ZTZ * c.c0.z - sifir(), 0, 0, 1, 0, 0, 0, 0, 1);
    c.model.traverse((o) => {
      if (!o.isMesh || !o.geometry) return; const p = o.geometry.attributes.position, d = o.geometry.index; let k;
      if (p.isInterleavedBufferAttribute || p.normalized || !(p.array instanceof Float32Array)) { k = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { k[3 * i] = p.getX(i); k[3 * i + 1] = p.getY(i); k[3 * i + 2] = p.getZ(i); } }
      else k = p.array.slice(0, p.count * 3);
      const a = { konumlar: k, dizin: d ? d.array.slice() : null, matris: kot.clone().multiply(ters).multiply(o.matrixWorld).elements };
      ag.push(a); aktar.push(k.buffer); if (a.dizin) aktar.push(a.dizin.buffer);
    });
    return calistir('yukle', { surum, ag }, { aktar });
  }
  const hucre = () => (paket ? Math.max(paket.izgara.dx, paket.izgara.dz) : null);
  const hucreNo = (x, z) => hucreNo_(paket.izgara, x, z);
  /* Kot analiz yüzeyinden. Hy ızgaranın ham değeri; su hücresindeki değer ölçüme girmez (H = null). */
  function dugumTamamla(d) {
    if (!paket) return Object.assign(d, { H: d.Hg, m: 1 });
    const i = hucreNo(d.x, d.z), Hy = paket.yuzey.kot(d.x, d.z), m = Hy === null || i < 0 ? 0 : paket.izgara.maske[i] || 1;
    return Object.assign(d, { m, Hy, H: m === 2 ? null : Hy });
  }
  /** Su gövdesi: bağlı su hücreleri ve kıyı halkasının ortanca kotu. Ad, paketteki kayıttan alan eşleşmesiyle gelir. */
  let sular = [];
  function suGovdesi(x, z) {
    const g = paket.izgara, b = hucreNo(x, z); if (b < 0 || g.maske[b] !== 2) return null;
    const var_ = sular.find((s) => s.hucre.has(b)); if (var_) return var_;
    const hucreler = new Set([b]), yigin = [b], kiyi = new Set();
    while (yigin.length) {
      const i = yigin.pop(), k = i % g.w;
      for (const q of [k ? i - 1 : -1, k < g.w - 1 ? i + 1 : -1, i - g.w, i + g.w]) {
        if (q < 0 || q >= g.maske.length || hucreler.has(q)) continue;
        if (g.maske[q] === 2) { hucreler.add(q); yigin.push(q); } else if (g.maske[q] === 1) kiyi.add(q);
      }
    }
    const a = hucreler.size * g.dx * g.dz, es = (paket.J.ozet.su || []).find((k) => Math.abs(k.alan_m2 - a) <= Math.max(4 * g.dx * g.dz, .01 * a)), hs = [...kiyi].map((i) => g.H[i]).sort((p, q) => p - q);
    const s = { hucre: hucreler, kayit: es || null, aralik: es?.yuzeyKotAraligi || null, kiyiKotu: es?.kiyiKotu ?? hs[hs.length >> 1] ?? null }; sular.push(s); return s;
  }

  /* ---------- 3B ÇİZİM ---------- */
  /* Ekran kalınlığı sabit çizgi (örneklenmiş dörtgen). Yüzeyle çakışmayı kameraya doğru %0,4'lük görsel kaydırma önler;
     sayısal kot değişmez. Sırtın arkasında kalan kısım soluk çizilir. */
  const ekran = new THREE.Vector2(1, 1), dortgen = new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]);
  /* DUZ: yukarıdan bakan harita (dik izdüşüm, kaydırma yok). COK: renk, kalınlık ve kesik bilgisi her parçada ayrı. uU: uç payı. */
  const CIZGI_V = `attribute vec3 aA, aB; uniform vec2 uE; uniform float uP, uKl, uU; varying float vS;
    #ifdef COK
      attribute vec4 aR; attribute vec3 aD; varying vec3 vR; varying vec2 vD;
    #endif
    void main(){
      float g = uP;
      #ifdef COK
        g *= aR.a; vR = aR.rgb; vD = vec2(mix(aD.x,aD.y,position.x),aD.z);
      #endif
      g += uKl; vec4 a = modelViewMatrix*vec4(aA,1.), b = modelViewMatrix*vec4(aB,1.);
      #ifndef DUZ
        a.xyz *= .996; b.xyz *= .996; float n = projectionMatrix[3][2]/(projectionMatrix[2][2]-1.)*1.01;     // yakın düzlemin arkasına geçen uç kırpılır
        if(a.z > -n && b.z < -n) a = mix(a,b,(a.z+n)/(a.z-b.z)); else if(b.z > -n && a.z < -n) b = mix(b,a,(b.z+n)/(b.z-a.z));
      #endif
      vec4 p = projectionMatrix*a, q = projectionMatrix*b; vec2 d = (q.xy/q.w-p.xy/p.w)*uE*.5; float l = length(d); d = l > 1e-4 ? d/l : vec2(1.,0.);
      vec4 o = position.x < .5 ? p : q; vS = position.x*l;
      o.xy += (vec2(-d.y,d.x)*position.y + d*(position.x*2.-1.)*uU)*g/uE*2.*o.w; gl_Position = o;
    }`, CIZGI_F = `uniform vec3 uR; uniform float uA, uK, uKm, uTek; varying float vS;
    #ifdef COK
      varying vec3 vR; varying vec2 vD;
    #endif
    void main(){ if(uK > 0. && mod(vS,uK*2.) > uK) discard; vec3 r = uR;
      #ifdef COK
        if(vD.y > .5 && mod(vD.x,uKm*2.) > uKm) discard; if(uTek < .5) r = pow(vR,vec3(2.2));
      #endif
      gl_FragColor = vec4(r,uA);
      #include <colorspace_fragment>
    }`;
  const cizgiMal = ({ renk = TURUNCU, px = 2.5, kesik = 0, alfa = 1, pay: kl = 0, uc = 1, on = true, ekr = ekran, duz = false, cok = false, tek = 0 }) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: on && !duz, toneMapped: false, side: THREE.DoubleSide, defines: { ...(duz ? { DUZ: 1 } : {}), ...(cok ? { COK: 1 } : {}) }, vertexShader: CIZGI_V, fragmentShader: CIZGI_F,
    uniforms: { uR: { value: new THREE.Color(renk) }, uA: { value: alfa }, uP: { value: px * .5 }, uE: { value: ekr }, uK: { value: kesik }, uKm: { value: 8 }, uKl: { value: kl }, uU: { value: uc }, uTek: { value: tek } } });
  function cizgi(parca, { renk = TURUNCU, px = 2.5, kesik = 0, arka = .28 } = {}) {
    const g = new THREE.InstancedBufferGeometry(), t = new THREE.InstancedInterleavedBuffer(parca, 6, 1), grup = new THREE.Group();
    g.setAttribute('position', new THREE.BufferAttribute(dortgen, 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('aA', new THREE.InterleavedBufferAttribute(t, 3, 0)); g.setAttribute('aB', new THREE.InterleavedBufferAttribute(t, 3, 3)); g.instanceCount = parca.length / 6;
    const ekle = (on, alfa, sira) => { const m = new THREE.Mesh(g, cizgiMal({ renk, px, kesik, alfa, on })); m.frustumCulled = false; m.renderOrder = sira; grup.add(m); };
    if (parca.length) { if (arka) ekle(false, arka, 20); ekle(true, 1, 21); } return grup;
  }
  const cizim = new THREE.Group(); scene.add(cizim);
  const bosalt = (g) => { for (const n of [...g.children]) { n.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); }); g.remove(n); } };
  /** [{x,z,H|null}…] → ardışık geçerli çiftlerin sahne parçaları; boşluk üstünden çizgi geçmez. */
  function parcala(n) {
    const s = [], a = new THREE.Vector3(), b = new THREE.Vector3();
    for (let i = 1; i < n.length; i++) { const p = n[i - 1], q = n[i]; if (p.H == null || q.H == null) continue; hamSahne(p.x, p.z, p.H, a); hamSahne(q.x, q.z, q.H, b); s.push(a.x, a.y, a.z, b.x, b.y, b.z); }
    return new Float32Array(s);
  }
  /* Hattı analiz yüzeyine oturtur (yalnız çizim). Ağ yüzeyinde işçinin kesiti gelene dek düz parçadır. */
  function oturt(hat) {
    const s = [];
    for (let i = 1; i < hat.length; i++) {
      const a = hat[i - 1], b = hat[i], L = Math.hypot(b.x - a.x, b.z - a.z), n = paket ? Math.min(400, Math.max(1, Math.ceil(L / hucre()))) : 1;
      for (let k = i > 1 ? 1 : 0; k <= n; k++) { const x = a.x + (b.x - a.x) * k / n, z = a.z + (b.z - a.z) * k / n; s.push({ x, z, H: paket ? paket.yuzey.kot(x, z) : k ? b.Hg : a.Hg }); }
    }
    return s;
  }

  /* ---------- KAMERA ---------- */
  let ucus = null;
  function kameraGit(poz, hdf, ani) {
    if (ani || azHareket()) { camera.position.copy(poz); controls.target.copy(hdf); controls.update(); ucus = null; c.kirlet(); return; }
    const a = new THREE.Spherical().setFromVector3(_v.copy(camera.position).sub(controls.target)), b = new THREE.Spherical().setFromVector3(_v.copy(poz).sub(hdf)), tam = 2 * Math.PI;
    b.theta = a.theta + ((b.theta - a.theta + Math.PI) % tam + tam) % tam - Math.PI;
    ucus = { a, b, ha: controls.target.clone(), hb: hdf.clone(), t: performance.now(), s: 850 }; c.kirlet();
  }
  const kes = () => { if (ucus) { ucus = null; controls.update(); } };
  for (const o of ['pointerdown', 'wheel']) tuval.addEventListener(o, kes, { passive: true, capture: true });
  function ucusKare(t) {
    const u = ucus, p = Math.min(1, Math.max(0, (t - u.t) / u.s)), s = p * p * (3 - 2 * p), ara = (k) => u.a[k] + (u.b[k] - u.a[k]) * s;
    controls.target.lerpVectors(u.ha, u.hb, s);
    camera.position.setFromSphericalCoords(u.a.radius * Math.pow(u.b.radius / u.a.radius, s), Math.max(1e-4, ara('phi')), ara('theta')).add(controls.target); camera.lookAt(controls.target);
    if (p >= 1) { ucus = null; controls.update(); }
  }
  /** Kadraj {x, z, genis: sığacak genişlik (m), yon: bakılan azimut, egim: ufuktan yükseklik}. Her en-boy oranında sığar. */
  function kadraj(k, ani) {
    if (!c.model) return;
    const p = hamSahne(k.x, k.z, paket?.yuzey.kot(k.x, k.z) ?? tepeKot(k.x, k.z) ?? c.MIDZ ?? 0), v = Math.tan(camera.fov * Math.PI / 360), e = k.egim * Math.PI / 180, y = k.yon * Math.PI / 180;
    const [W, Y] = acikAlan || [host.clientWidth, host.clientHeight], oran = Math.max(.3, W / Math.max(1, Y)), d = Math.max(k.genis / 2 / (v * oran), k.genis * .6 / 2 / v) * host.clientHeight / Math.max(1, Y);
    kameraGit(new THREE.Vector3(-Math.sin(y) * Math.cos(e), Math.sin(e), Math.cos(y) * Math.cos(e)).multiplyScalar(d).add(p), p, ani);
  }
  const ustte = () => controls.getPolarAngle() < .12, bagil = () => camera.position.clone().sub(controls.target);
  const ustEgik = () => kameraGit(new THREE.Vector3().setFromSphericalCoords(bagil().length(), ustte() ? .95 : .001, controls.getAzimuthalAngle()).add(controls.target), controls.target.clone());
  const yakin = (k) => { const v = bagil(); kameraGit(v.setLength(Math.min(controls.maxDistance, Math.max(controls.minDistance, v.length() * k))).add(controls.target), controls.target.clone()); };
  const cevir = (a) => kameraGit(bagil().applyAxisAngle(new THREE.Vector3(0, 1, 0), a).add(controls.target), controls.target.clone());
  const egimle = (d) => { const s = new THREE.Spherical().setFromVector3(bagil()); s.phi = Math.min(1.5, Math.max(.001, s.phi + d)); kameraGit(new THREE.Vector3().setFromSpherical(s).add(controls.target), controls.target.clone()); };
  function otele(a, b) {
    const r = bagil().length() * .1, sag = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 0), ileri = new THREE.Vector3(0, 1, 0).cross(sag), k = sag.multiplyScalar(a * r).addScaledVector(ileri, b * r);
    kameraGit(camera.position.clone().add(k), controls.target.clone().add(k));
  }
  function odakla(n) {
    const p = n.filter((q) => q.Hg != null || q.H != null).map((q) => hamSahne(q.x, q.z, q.Hg ?? q.H)); if (!p.length) return;
    const k = new THREE.Box3().setFromPoints(p), m = k.getCenter(new THREE.Vector3()), [W, Y] = acikAlan || [1, 1], r = Math.max(k.getSize(new THREE.Vector3()).length() * .62, c.boyut * .03);
    kameraGit(bagil().setLength(r / (Math.tan(camera.fov * Math.PI / 360) * Math.min(W, Y) / host.clientHeight) * 1.15).add(m), m);
  }

  /* ---------- BİÇİMLER: Keşfet · Ölç · Katmanlar · Yöntem ---------- */
  const dar = matchMedia('(max-width:64rem) and (min-height:30rem)');
  let bicim = 'kesfet', kayma = [0, 0], kaymaHedef = [0, 0], kaymaNo = 0, acikAlan = null;
  function bicimSec(ad, acik = true) {
    bicim = ad; inc.classList.toggle('kapali', !acik);
    $$('#inc-mod button').forEach((b) => b.setAttribute('aria-expanded', String(acik && b.dataset.mod === ad)));
    $$('.inc-p').forEach((p) => { p.hidden = p.dataset.p !== ad; }); $('#inc-panel').scrollTop = 0;
    if (ad !== 'olc' && D.arac) aracSec(null);
    if (ad === 'yontem') paketAc(); if (ad === 'katman' && DEM) { katmanListesi(); paketAc(); }
    yerlestir();
  }
  $$('#inc-mod button').forEach((b) => { b.onclick = () => bicimSec(b.dataset.mod, !(bicim === b.dataset.mod && !inc.classList.contains('kapali'))); });
  /* Panel ve kart tuvalin üstünü örttüğünde görüntünün merkezi açık kalan alana kayar; kamera konumu değişmez. */
  function yerlestir() {
    const hr = host.getBoundingClientRect(); if (!hr.width || !hr.height) return;
    const kr = kart.hidden ? null : kart.getBoundingClientRect(), genis = kart.classList.contains('genis'); host.style.setProperty('--kart', (kr ? Math.round(hr.bottom - kr.top) : 0) + 'px');
    const pr = inc.getBoundingClientRect(), tam = HR.acik && hr.width < 48 * parseFloat(getComputedStyle(document.documentElement).fontSize) && dar.matches; host.style.setProperty('--sayfa', Math.round(pr.height) + 'px'); if (hEl) hEl.classList.toggle('tam', tam);
    const mr = HR.acik && !tam ? hEl.getBoundingClientRect() : null, kapali = inc.classList.contains('kapali'); let x = 0, y = 0;
    if (dar.matches) { y = (hr.bottom - Math.min(pr.top, kr ? kr.top : Infinity)) / 2; if (mr) x = (hr.right - mr.left) / 2; }
    else { x = kapali ? 0 : -(pr.right - hr.left) / 2; if (kr && genis) y = (hr.bottom - kr.top) / 2; if (mr) x += (hr.right - mr.left) / 2; else if (kr && !genis) x += (hr.right - kr.left) / 2; }
    const sol = dar.matches || kapali ? 0 : pr.right - hr.left, sag = mr ? hr.right - mr.left : !dar.matches && kr && !genis ? hr.right - kr.left : 0, altta = dar.matches || (kr && genis) ? 2 * y : 0;
    acikAlan = [Math.max(160, hr.width - sol - sag), Math.max(120, hr.height - altta)]; kaymaHedef = [Math.round(x), Math.round(Math.max(0, Math.min(y, hr.height * .36)))]; kaymaYurut(); gorus();
  }
  /* Merkez kayması 220 ms'de yumuşar; ölçüm her an o anki izdüşümü kullanır. */
  function kaymaYurut() {
    const no = ++kaymaNo, a = [...kayma], b = kaymaHedef, t0 = performance.now(); if (a[0] === b[0] && a[1] === b[1]) return;
    if (azHareket() || !c.model) { kayma = [...b]; return; }
    requestAnimationFrame(function adim(t) { if (no !== kaymaNo) return; const p = Math.min(1, Math.max(0, (t - t0) / 220)), s = 1 - (1 - p) ** 3; kayma = [0, 1].map((i) => (p < 1 ? a[i] + (b[i] - a[i]) * s : b[i])); gorus(); if (p < 1) requestAnimationFrame(adim); });
  }
  function gorus() { const W = host.clientWidth, Y = host.clientHeight; if (W && Y) { camera.setViewOffset(W, Y, kayma[0], kayma[1], W, Y); ekran.set(W, Y); c.kirlet(); } }
  { const g = new ResizeObserver(() => yerlestir()); g.observe(inc); g.observe(kart); }

  /* ---------- ÖLÇÜM DURUMU ---------- */
  const AILE = { mesafe: 'hat', profil: 'hat', alan: 'cokgen', hacim: 'cokgen', rakim: 'nokta' };
  const bosRef = () => ({ tur: 'enalcak', kot: null, noktalar: [] });
  const D = { arac: null, dugum: [], bitti: false, gecmis: [], ileri: [], duzelt: -1, ref: bosRef(), refSec: false, refGoster: true, katman: null, sonuc: null, durum: 'secim', isId: 0, iniyor: null };
  const istek = O.istekSayaci(), aile = () => AILE[D.arac], enAz = () => (aile() === 'cokgen' ? 3 : aile() === 'hat' ? 2 : 1);
  const DUGME = { mesafe: $('#t-measure'), rakim: $('#t-elev'), profil: $('#t-profile'), alan: $('#t-area'), hacim: $('#t-vol') };
  const kopya = () => ({ dugum: D.dugum.map((d) => ({ ...d })), bitti: D.bitti, ref: { ...D.ref, noktalar: D.ref.noktalar.map((d) => ({ ...d })) } });

  function aracSec(ad) {
    if (ad === D.arac) ad = null;
    const es = ad && D.arac && AILE[ad] === aile();                 // Mesafe↔Profil, Alan↔Hacim: seçim korunur
    hesapDurdur(); Object.assign(D, { arac: ad, duzelt: -1, refSec: false, sonuc: null, katman: null }); isaretci = [null, null];
    if (!es) Object.assign(D, { dugum: [], bitti: false, gecmis: [], ileri: [], ref: bosRef() });
    for (const k in DUGME) DUGME[k].classList.toggle('on', k === ad);
    host.classList.toggle('olcuyor', !!ad); tuval.style.cursor = ad ? 'crosshair' : ''; nisan.hidden = !ad;
    if (ad) { c.belirBitir(); turDurdur(); izTurDur(); donme(false); if (bicim !== 'olc' || inc.classList.contains('kapali')) bicimSec('olc'); if (!paket) paketAc().then((p) => { if (p) dugumYenile(); }); }
    guncelle();
  }
  for (const k in DUGME) DUGME[k].onclick = () => aracSec(k);
  function dugumYenile() { if (D.arac && D.durum !== 'hesap') { D.dugum.forEach(dugumTamamla); D.ref.noktalar.forEach(dugumTamamla); guncelle(); } }

  function degistir(f) { D.gecmis.push(kopya()); if (D.gecmis.length > 100) D.gecmis.shift(); D.ileri = []; f(); D.katman = null; guncelle(); }
  function geriAl(b, o) { if (!b.length) return; o.push(kopya()); Object.assign(D, b.pop()); D.duzelt = -1; D.refSec = false; D.katman = null; guncelle(); }
  const noktaDugum = (p) => { const q = sahneHam(p); return dugumTamamla({ x: q.x, z: q.z, Hg: q.H }); };
  const noktaKoy = (p) => noktaEkle(noktaDugum(p));
  function noktaEkle(d) {
    if (D.refSec) degistir(() => { D.ref.noktalar.push(d); if (D.ref.noktalar.length >= 3) D.refSec = false; });
    else if (D.duzelt >= 0) { const i = D.duzelt; D.duzelt = -1; degistir(() => { D.dugum[i] = d; }); }
    else degistir(() => { if (D.bitti || D.arac === 'rakim') { D.dugum = []; D.bitti = false; D.ref.noktalar = []; } D.dugum.push(d); });
  }
  const bitir = () => { if (D.dugum.length >= enAz()) { D.duzelt = -1; degistir(() => { D.bitti = true; }); } };
  const temizle = () => { D.refSec = false; D.duzelt = -1; if (D.dugum.length || D.ref.noktalar.length) degistir(() => { D.dugum = []; D.bitti = false; D.ref.noktalar = []; }); else guncelle(); };

  /* Tıklama = nokta; sürükleme = döndürme. */
  let bas = null;
  tuval.addEventListener('pointerdown', (e) => { bas = e.isPrimary && e.button === 0 ? [e.clientX, e.clientY] : null; });
  tuval.addEventListener('pointercancel', () => { bas = null; });
  tuval.addEventListener('pointerup', (e) => {
    const b = bas; bas = null; if (!c.model || !b || Math.hypot(e.clientX - b[0], e.clientY - b[1]) > (e.pointerType === 'touch' ? 10 : 6)) return;
    const r = tuval.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; if (!D.arac) { incele3(x, y, e.pointerType === 'touch'); return; } const p = ekranSec(x, y); if (p) noktaKoy(p); else c.duyur(T('inc.bos'));
  });
  const ortaPx = () => [host.clientWidth / 2 - kayma[0], host.clientHeight / 2 - kayma[1]];
  const ortayaKoy = () => { if (!D.arac) { incele3(...ortaPx(), false); return; } const p = ekranSec(...ortaPx()); if (p) noktaKoy(p); else c.duyur(T('inc.bos')); };
  tuval.tabIndex = 0; tuval.setAttribute('role', 'application');
  tuval.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey) { if (D.arac && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) geriAl(D.ileri, D.gecmis); else geriAl(D.gecmis, D.ileri); } return; }
    const ok = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
    const is = ok ? () => (e.shiftKey ? otele(...ok) : ok[0] ? cevir(ok[0] * .26) : egimle(-ok[1] * .16))
      : { '+': () => yakin(.8), '=': () => yakin(.8), '-': () => yakin(1.25), Home: basla, Enter: ortayaKoy, Backspace: () => D.arac && geriAl(D.gecmis, D.ileri) }[e.key];
    if (is) { e.preventDefault(); is(); }
  });

  /* Düğüm imleri DOM'dadır: keskin yazı, sürükleme, klavye (ok tuşu bir hücre kaydırır, Delete siler). */
  const harf = (i) => (aile() === 'hat' ? String.fromCharCode(65 + i % 26) + (i > 25 ? Math.floor(i / 26) : '') : String(i + 1));
  let imNokta = [], isaretci = [null, null];
  const imlec = [0, 1].map((i) => el('span', { class: 'inc-dugum imlec', 'aria-hidden': 'true', hidden: true }, el('span', {}, String(i + 1))));
  function imleriKur() {
    const odak = document.activeElement?.classList.contains('inc-dugum') ? document.activeElement.dataset.no : null; imNokta = [];
    const kurulan = (dizi, sinif, on, ad) => dizi.map((d, i) => {
      const no = on + i, b = el('button', { type: 'button', class: 'inc-dugum ' + sinif(i), 'data-no': no, 'aria-label': T('inc.dugum', { n: ad(i) }) + (d.H != null ? ', ' + kt(d.H) : '') }, el('span', { 'aria-hidden': 'true' }, ad(i)));
      let sur = null;
      b.onpointerdown = (e) => { if (e.button) return; e.preventDefault(); b.focus({ preventScroll: true }); b.setPointerCapture(e.pointerId); sur = { x: e.clientX, y: e.clientY, oynadi: false, once: kopya() }; };
      b.onpointermove = (e) => {
        if (!sur || (!sur.oynadi && Math.hypot(e.clientX - sur.x, e.clientY - sur.y) < 5)) return;
        if (!sur.oynadi) { sur.oynadi = true; hesapDurdur(); D.sonuc = null; D.durum = 'secim'; kart.classList.add('eski'); }      // kart yerinde kalır: görüntü kaymasın
        const r = tuval.getBoundingClientRect(), p = ekranSec(e.clientX - r.left, e.clientY - r.top); if (p) { Object.assign(d, noktaDugum(p)); cizimKur(); c.kirlet(); }
      };
      b.onpointerup = b.onpointercancel = () => { if (!sur) return; const s = sur; sur = null; if (s.oynadi) { D.gecmis.push(s.once); D.ileri = []; D.katman = null; guncelle(); } else if (dizi === D.dugum && D.arac !== 'rakim') { D.duzelt = D.duzelt === i ? -1 : i; guncelle(false); } };
      b.onkeydown = (e) => {
        const a = (hucre() || 1) * (e.shiftKey ? 10 : 1), k = { ArrowLeft: [-a, 0], ArrowRight: [a, 0], ArrowUp: [0, -a], ArrowDown: [0, a] }[e.key];
        if (k) { e.preventDefault(); const x = d.x + k[0], z = d.z + k[1], Hg = tepeKot(x, z); if (Hg != null) degistir(() => { dizi[i] = dugumTamamla({ x, z, Hg }); }); }
        else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); degistir(() => { dizi.splice(i, 1); if (D.dugum.length < enAz()) D.bitti = false; }); (imNokta[0]?.b || tuval).focus({ preventScroll: true }); }
      };
      imNokta.push({ b, dizi, i }); return b;
    });
    const l = D.arac ? kurulan(D.dugum, (i) => (D.duzelt === i ? 'secili' : ''), 0, harf) : []; if (D.arac === 'hacim' && D.ref.tur === 'duzlem') l.push(...kurulan(D.ref.noktalar, () => 'ref', 1000, (i) => 'R' + (i + 1)));
    imler.replaceChildren(...l, ...imlec, ...kesDom); if (odak != null) l.find((b) => b.dataset.no === odak)?.focus({ preventScroll: true });
  }
  function imleriYerlestir() {
    const koy = (b, x, z, H) => { hamSahne(x, z, H, _p).project(camera); const on = Math.abs(_p.z) < 1; b.style.visibility = on ? '' : 'hidden'; if (on) b.style.transform = `translate(${((_p.x + 1) / 2 * ekran.x).toFixed(1)}px,${((1 - _p.y) / 2 * ekran.y).toFixed(1)}px)`; };
    for (const { b, dizi, i } of imNokta) { const d = dizi[i]; if (d) koy(b, d.x, d.z, d.Hg ?? d.H); }
    isaretci.forEach((q, i) => { const v = !!q && q.H != null; imlec[i].hidden = !v; if (v) koy(imlec[i], q.x, q.z, q.H); });
    if (kesDom.length) { const k = paket && sahneHam(camera.position); for (const b of kesDom) { koy(b, b.q.x, b.q.z, b.q.H); b.classList.toggle('arka', !!k && !gorunur(b.q.x, b.q.z, b.q.H, k)); } }
    if (!nisan.hidden) { const [x, y] = ortaPx(); nisan.style.left = x + 'px'; nisan.style.top = y + 'px'; }
  }

  function cizimKur() {
    bosalt(cizim); const n = D.dugum; if (!D.arac || !c.model) return;
    if (aile() !== 'nokta' && n.length > 1) {
      const r = D.durum === 'hesap' ? null : D.sonuc, hat = aile() === 'cokgen' && n.length > 2 ? [...n, n[0]] : n;
      cizim.add(cizgi(parcala(r?.p?.ornekler || r?.cizgi || oturt(hat)), { renk: IZ.acik ? KEMIK : TURUNCU, kesik: aile() === 'cokgen' && !D.bitti ? 5 : 0 }));
      if (D.arac === 'mesafe' && n.length === 2) cizim.add(cizgi(parcala(n.map((d) => ({ ...d, H: d.Hg }))), { renk: KEMIK, px: 1.5, kesik: 4, arka: .5 }));      // A→B doğrusu
    }
    if (D.arac === 'hacim' && D.refGoster && D.durum !== 'hesap' && D.sonuc?.h?.ref && !D.sonuc.h.neden) refCiz(D.sonuc.h.ref);
  }
  /* Referans yüzeyi: çokgenin düğümlerinde düzlem kotu, kulak kesme üçgenleriyle saydam. */
  function refCiz(r) {
    const d = r.duzlem || { a: r.kot, b: 0, c: 0, ox: 0, oz: 0 }, n = D.dugum.map((q) => ({ x: q.x, z: q.z, H: d.a + d.b * (q.x - d.ox) + d.c * (q.z - d.oz) })), p = new Float32Array(n.length * 3), v = new THREE.Vector3(), g = new THREE.BufferGeometry();
    n.forEach((q, i) => hamSahne(q.x, q.z, q.H, v).toArray(p, i * 3));
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setIndex(O.ucgenle(n.map((q) => [q.x, q.z])).flat());
    for (const [on, a] of [[false, .14], [true, .34]]) { const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: MAVI, transparent: true, opacity: a, side: THREE.DoubleSide, depthWrite: false, depthTest: on, toneMapped: false })); m.renderOrder = 15; cizim.add(m); }
    cizim.add(cizgi(parcala([...n, n[0]]), { renk: MAVI, px: 1.5 }));
  }

  /* ---------- HESAP ---------- */
  function hesapDurdur() { iptalEt(D.isId); D.isId = 0; istek.gecersizKil(); }
  function guncelle(hesapla = true) {
    if (hesapla) {
      hesapDurdur(); isaretci = [null, null]; D.sonuc = null; D.durum = 'secim';
      if (D.arac && D.dugum.length >= enAz() && (aile() !== 'cokgen' || D.bitti) && !(D.arac === 'hacim' && D.ref.tur === 'duzlem' && D.ref.noktalar.length < 3)) hesap();
    }
    imleriKur(); cizimKur(); panelYaz(); kartYaz(); c.kirlet();
  }
  async function hesap() {
    const no = istek.yeni('olcum'), gecerli = () => istek.gecerli('olcum', no), arac = D.arac; D.durum = 'hesap'; D.sonuc = null;
    const sec = { iz: (id) => { D.isId = id; }, ilerleme: (p) => { const i = gecerli() && $('.inc-ilerle i', kart); if (i) i.style.width = 100 * p + '%'; } };
    const dur = () => { if (!gecerli()) throw new O.IptalHatasi(); };
    try {
      const y = await yuzeyHazir((p, g, t) => { if (gecerli()) { D.iniyor = c.ilerleme(p, g, t); const k = $('.inc-kap', kart); if (k) k.textContent = T('inc.iniyor', { p: D.iniyor }); } }); D.iniyor = null; dur();
      D.dugum.forEach(dugumTamamla); D.ref.noktalar.forEach(dugumTamamla);
      const n = D.dugum.map((d) => ({ ...d })), hat = n.map((d) => [d.x, d.z]), s = { arac, ...y, n, kalite: c.modelAd, katman: D.katman }, surum = y.surum;
      let durum = 'hazir';
      if (arac === 'rakim') { Object.assign(s, noktaSonuc(n[0])); if (n[0].H == null) durum = s.su ? 'kismi' : 'guvenilmez'; }
      else if (aile() === 'hat') {
        const ky = await kesitYuzeyi(surum); dur(); s.p = await calistir('profil', { ...ky, hat }, sec); dur();
        if (arac === 'mesafe') { s.cift = O.mesafe(n[0], n[n.length - 1]); s.yol = O.yolOzeti(n); if (s.p.gecerliOran < 1 || s.yol.dogru === null) durum = 'kismi'; }
        else durum = s.p.neden ? 'guvenilmez' : s.p.gecerliOran < 1 ? 'kismi' : 'hazir';
      } else {
        const ref = D.ref.tur === 'duzlem' ? { tur: 'duzlem', noktalar: D.ref.noktalar.map(({ x, z, H }) => ({ x, z, H })) } : D.ref.tur === 'sabit' ? { tur: 'sabit', kot: D.ref.kot } : { tur: D.ref.tur }, secenek = D.katman ? { katman: D.katman } : undefined;
        const r = await calistir(arac, arac === 'hacim' ? { surum, poly: hat, ref, secenek } : { surum, poly: hat, secenek }, sec); dur();
        s[arac === 'hacim' ? 'h' : 'a'] = r; s.refTur = D.ref.tur; durum = r.neden ? 'guvenilmez' : r.kapsama < .999 || (r.ustUsteUyari && !D.katman) ? 'kismi' : 'hazir';
        if (y.tur === 'ag' && O.cokgenDenetle(hat).gecerli) { s.cizgi = (await calistir('profil', { surum, hat: [...hat, hat[0]] }, sec)).ornekler; dur(); }
      }
      D.sonuc = s; D.durum = durum;
    } catch (e) {
      if (e instanceof O.IptalHatasi || !gecerli()) return;
      if (!e.inc) console.error(e); D.durum = e.inc === 'kaynak-degisti' ? 'kaynak' : 'guvenilmez'; D.sonuc = { arac, neden: e.inc || 'hesap-hatasi' };
    }
    D.isId = 0; D.iniyor = null; cizimKur(); kartYaz(true); c.kirlet();
  }
  const iptal = () => { if (D.durum === 'hesap') { hesapDurdur(); D.durum = 'iptal'; D.iniyor = null; kartYaz(true); } };
  const yeniden = () => {
    if (!paket) D.dugum.forEach((d) => { const h = tepeKot(d.x, d.z); if (h != null && Math.abs(h - d.Hg) < 3) d.Hg = h; });      // ağ değiştiyse nokta yeni ağa oturur
    hesapDurdur(); hesap(); cizimKur(); kartYaz(); c.kirlet();
  };
  const ESIK = () => Math.max(1, hucre() || 1);             // görünen yüzey ↔ analiz yüzeyi farkı bundan büyükse ayrı yazılır
  function noktaSonuc(d) {
    if (!paket || !d.m) return {}; if (d.m === 2) return { su: suGovdesi(d.x, d.z) }; const { egim, baki } = noktaOku(paket, d.x, d.z); return { egim, baki };
  }

  /* ---------- SONUÇ NESNESİ → SUNUM: kart, tablo ve ekran okuyucu metni aynı nesneden ---------- */
  function dugumUyari(n, u) {
    const hep = n.map((d, i) => [d, n.length > 1 ? harf(i) : '']), yaz = (l, t) => { if (l.length) u.push((l[0][1] ? l.map((q) => q[1]).join(', ') + ': ' : '') + t); };
    yaz(hep.filter(([d]) => d.m === 2), T('inc.u.su')); yaz(hep.filter(([d]) => d.m === 0), T('inc.u.yok')); yaz(hep.filter(([d]) => d.m === 3), T('inc.u.supheli'));
    for (const q of hep) if (q[0].Hy != null && q[0].m !== 2 && Math.abs(q[0].Hg - q[0].Hy) > ESIK()) yaz([q], T('inc.u.fark', { g: kt(q[0].Hg), a: kt(q[0].Hy) }));
  }
  const suda = (q) => !!paket && paket.izgara.maske[hucreNo(q.x, q.z)] === 2;
  function sunum() {
    const s = kk().sonuc, S = { ana: null, metin: null, kap: '', uyari: [], satir: [], nasil: [], eylem: [], grafik: null }; if (!s) return S;
    if (s.neden) { S.metin = T('inc.n.' + s.neden); return S; }
    const u = S.uyari, st = (k, v) => S.satir.push([T('inc.s.' + k), v]), dem = s.tur === 'dem', esas = dem ? T('inc.esas.dem', { h: say(hucre(), hucre() < 1 ? 1 : 0) }) : T(DEM ? 'inc.esas.yedek' : 'inc.esas.ag'), yont = (k) => S.nasil.push(['yontem', T('inc.y.' + k)]);
    const bosluk = (p) => { if (p.gecerliOran < 1 && p.ornekler.some((q) => q.H == null && !suda(q))) u.push(T('inc.u.bosluk', { g: pay(p.gecerliOran), b: mt(p.enUzunBosluk) })); };
    S.kap = esas; if (!dem && DEM) u.push(paketHata?.inc ? T('inc.u.' + paketHata.inc) : T('inc.u.yedek', { r: paketHata ? c.hataMetni(paketHata) : '' })); if (!dem && !DEM) u.push(T('inc.u.ag'));
    if (s.arac === 'rakim') {
      const d = s.n[0]; dugumUyari([d], u);
      if (s.su) { const a = s.su.aralik; S.ana = a ? [kotS(a[0]) + '–' + kotS(a[1]), 'm'] : [kotS(s.su.kiyiKotu), 'm']; S.kap = T(a ? 'inc.su.aralik' : 'inc.su.kiyi'); if (s.su.kayit) st('su', iki(s.su.kayit)); }
      else if (d.H == null) S.metin = T('inc.n.nokta-yok'); else { S.ana = [kotS(d.H), 'm']; if (c.MIDZ === null) S.kap = T('inc.k.bagil') + ' · ' + esas; }
      if (dem) st('gorunen', kt(d.Hg));
      if (s.egim !== undefined) { st('egim', s.egim === null ? T('inc.yok') : brm(s.egim, 1, '°') + ' · ' + brm(O.egimYuzde(s.egim), 0, '%')); st('baki', s.baki === null ? T(s.egim === null ? 'inc.yok' : 'inc.tanimsiz') : aci(s.baki) + ' ' + yonAd(s.baki)); }
      yont(dem ? 'rakim' : 'rakimag');
    } else if (s.arac === 'mesafe') {
      const m = s.cift, cift = s.n.length === 2, b = harf(s.n.length - 1); dugumUyari(s.n, u); bosluk(s.p);
      S.ana = [say(s.yol.yatay, s.yol.yatay < 10 ? 2 : 1), 'm']; S.kap = T(cift ? 'inc.k.yatay' : 'inc.k.yatayyol', { b }) + ' · ' + esas;
      if (!cift) st('uclar', mt(m.yatay)); S.satir.push([T('inc.s.dusey', { b }), mt(m.dusey, true)]);
      st(cift ? 'dogru' : 'dogruyol', mt(cift ? m.dogru : s.yol.dogru)); st('yuzeyboyu', mt(s.p.yuzeyUzunlugu));
      const eo = !s.yol.yatay ? T('inc.tanimsiz') : m.dusey === null ? T('inc.yok') : brm(100 * m.dusey / s.yol.yatay, 1, '%', true) + ' · ' + brm(Math.atan2(m.dusey, s.yol.yatay) * 180 / Math.PI, 1, '°', true);      // payda kartın ana sayısı: hat boyunca yatay uzunluk
      st(cift ? 'ortegim' : 'ortegimyol', eo);
      st(cift ? 'azimut' : 'azimutuc', !YET.kuzey ? T('inc.yonsuz') : m.azimut === null ? T('inc.tanimsiz') : aci(m.azimut) + ' ' + yonAd(m.azimut));
      S.eylem.push(['cevir', tersCevir]); yont('mesafe'); S.nasil.push(['ornek', T('inc.y.ornek', { a: mt(s.p.aralik) })]);
    } else if (s.arac === 'profil' || s.arac === 'hat') {
      const p = s.p, hk = s.arac === 'hat'; if (p.neden) { S.metin = T('inc.n.' + p.neden); return S; } bosluk(p);
      if (dem) { let sup = 0, t = 0; for (const q of p.ornekler) if (q.H != null) { t++; sup += paket.izgara.maske[hucreNo(q.x, q.z)] === 3; } if (p.ornekler.some(suda)) u.push(T('inc.u.suhat')); if (sup > .02 * t) u.push(T('inc.u.suphelihat', { p: pay(sup / t) })); }
      if (hk) S.ana = [say(s.o.ustKot - s.o.altKot, 1), 'm']; else if (p.netFark === null) S.metin = T('inc.netyok'); else S.ana = [say(p.netFark, 1, true), 'm']; S.kap = (hk ? T('inc.l.hatfark') : T('inc.k.netfark', { b: harf(s.n.length - 1) })) + ' · ' + esas; S.grafik = p;
      st('uzunluk', mt(p.toplam)); st(BAGIL ? 'minb' : 'min', kt(p.veriMin)); st(BAGIL ? 'maksb' : 'maks', kt(p.veriMaks)); st('cikis', mt(p.cikis)); st('inis', mt(p.inis)); st('yuzeyboyu', mt(p.yuzeyUzunlugu));
      if (!hk) S.eylem.push(['cevir', tersCevir]); if (dem && !IZ.acik) S.eylem.push(['izo', profilIzo]); yont('profil'); S.nasil.push(['ornek', T('inc.y.ornek', { a: mt(p.aralik) })], ['cikisinis', T('inc.y.cikis')]);
    } else {
      const r = s.a || s.h, hc = s.arac === 'hacim', hm = (v, i) => brm(v, Math.abs(v) < 100 ? 1 : 0, 'm³', i);
      if (r.neden) { S.metin = T('inc.n.' + r.neden); if (r.neden === 'ust-uste') { u.push(T('inc.u.ustuste', { p: pay(r.ustUsteOran) })); S.eylem.push(['ust', () => { D.katman = 'ust'; hesapDurdur(); hesap(); kartYaz(); }]); } if (r.neden === 'su') u.push(T('inc.u.suhacim', { p: pay(r.suOrani) })); return S; }
      if (s.katman === 'ust') u.unshift(T('inc.u.ust', { a: mt(r.adim) })); else if (r.ustUsteUyari) u.push(T('inc.u.ustuste', { p: pay(r.ustUsteOran) }));
      const veri = hc && r.suOrani > 0 ? Math.min(1, r.kapsama / (1 - r.suOrani)) : r.kapsama; if (veri < .999) u.push(T('inc.u.kapsama', { p: pay(veri) })); if (r.refUzak) u.push(T('inc.u.refuzak')); if (r.suOrani > .001) u.push(T(hc ? 'inc.u.suhacim' : 'inc.u.sualan', { p: pay(r.suOrani) })); if (r.supheliOrani > .02) u.push(T('inc.u.suphelialan', { p: pay(r.supheliOrani) }));
      if (hc) {
        const f = r.ref; S.ana = [say(r.ust, r.ust < 100 ? 1 : 0), 'm³']; S.kap = T('inc.k.ust', { r: T('inc.ref.' + f.tur) }) + ' · ' + esas;
        st('alt', hm(r.alt)); st('net', hm(r.net, true)); st('taban', alanYaz(r.tabanAlani)); st('kapsama', pay(r.kapsama)); st('enust', mt(r.enUst)); st('enalt', mt(r.enAlt));
        if (f.kot != null) st('refkot', kt(f.kot)); else if (f.duzlem) { st('refegim', brm(Math.atan(Math.hypot(f.duzlem.b, f.duzlem.c)) * 180 / Math.PI, 1, '°')); if (f.duzlem.n > 3) st('refrms', mt(f.duzlem.rms)); } yont('hacim');
      } else {
        S.ana = [say(r.planimetrik, r.planimetrik < 1000 ? 1 : 0), 'm²']; S.kap = T('inc.k.alan') + ' · ' + esas; if (r.planimetrik >= 1e4) st('hektar', brm(r.planimetrik / 1e4, 2, 'ha'));
        st('gecerli', alanYaz(r.gecerliYatay)); st('yuzey', alanYaz(r.yuzeyAlani)); st('oran', r.oran === null ? T('inc.yok') : say(r.oran, 3)); st('kapsama', pay(r.kapsama)); yont('alan');
      }
    }
    S.nasil.unshift(['surum', dem ? T('inc.y.demsurum', { t: tarih(paket.J.uretim) }) : T('inc.y.agsurum', { k: T('q.' + s.kalite.replace('.glb', '')) })]);
    S.nasil.push(['dusey', T(c.MIDZ === null ? 'inc.y.bagil' : 'inc.y.dusey')]); if (dem) S.nasil.push(['nmad', T('inc.y.nmad', { n: say(paket.J.kaynak.nmad, 2) })]);
    S.nasil.push(['sinir', T(dem ? 'inc.y.sinir' : 'inc.y.agsinir')]); return S;
  }
  /* Kesitten izohipse: seçili kot yoksa kesitin orta kotuna en yakın eğriyle başlar. */
  async function profilIzo() { const p = kk().sonuc.p, o = (p.veriMin + p.veriMaks) / 2; if (IZ.kot === null) { await izYukle().catch(() => {}); if (IZ.katlar) IZ.kot = enYakinKat(o); } await izAc(true); }
  const tersCevir = () => degistir(() => { D.dugum.reverse(); });

  /* ---------- PANEL ve KART ---------- */
  const IM = { hesap: 'M8 2.5A5.5 5.5 0 1 1 2.5 8M8 5v3l2 1.5', hazir: 'M3 8.5l3.2 3.2L13 5', kismi: 'M8 2.5a5.5 5.5 0 1 0 0 11zM8 2.5a5.5 5.5 0 0 1 0 11', guvenilmez: 'M8 2.5L14 13H2zM8 6.5v3M8 11v.6', kaynak: 'M13 6A5.5 5.5 0 0 0 3 5.5M3 2.5v3h3M3 10a5.5 5.5 0 0 0 10 .5M13 13.5v-3h-3', iptal: 'M4 4l8 8M12 4l-8 8' };
  const E = { geri: $('#o-geri'), ileri: $('#o-ileri'), duzelt: $('#o-duzelt'), bitir: $('#o-bitir'), orta: $('#o-orta'), odak: $('#o-odak') }, refEl = $('#o-ref'), kotEl = $('#o-kot');
  E.geri.onclick = () => geriAl(D.gecmis, D.ileri); E.ileri.onclick = () => geriAl(D.ileri, D.gecmis); E.bitir.onclick = bitir; E.orta.onclick = ortayaKoy; E.odak.onclick = () => odakla(D.dugum);
  E.duzelt.onclick = () => { D.duzelt = D.duzelt + 1 >= D.dugum.length ? -1 : D.duzelt + 1; D.refSec = false; guncelle(false); };      // her basış sıradaki noktaya geçer
  $('#t-clear').onclick = temizle;
  refEl.onchange = () => degistir(() => {
    D.ref.tur = refEl.value; D.refSec = D.ref.tur === 'duzlem' && D.ref.noktalar.length < 3;
    if (D.ref.tur === 'sabit' && D.ref.kot == null) { const k = D.dugum.map((d) => d.H).filter((v) => v != null).sort((a, b) => a - b); D.ref.kot = k.length ? Math.round(k[k.length >> 1] * 10) / 10 : null; }
  });
  kotEl.onchange = () => { const v = parseFloat(kotEl.value); degistir(() => { D.ref.kot = Number.isFinite(v) ? v : null; }); };
  $('#o-refsec').onclick = () => { D.duzelt = -1; degistir(() => { D.refSec = !D.refSec; if (D.refSec) D.ref.noktalar = []; }); };
  $('#o-refgor').onchange = (e) => { D.refGoster = e.target.checked; cizimKur(); c.kirlet(); };

  function yonerge() {
    const n = D.dugum.length; if (!D.arac) return T('inc.yon.arac');
    if (D.refSec) return T('inc.yon.ref', { n: D.ref.noktalar.length + 1 }); if (D.duzelt >= 0) return T('inc.yon.duzelt', { n: harf(D.duzelt) });
    if (D.arac === 'rakim') return T('inc.yon.rakim'); if (D.bitti) return T('inc.yon.bitti');
    if (aile() === 'hat') return n < 2 ? T('inc.yon.hat' + n) : T('inc.yon.hatek'); return n < 3 ? T('inc.yon.cokgen', { n: n + 1 }) : T('inc.yon.kapat');
  }
  function panelYaz() {
    const n = D.dugum.length; $('#inc-yonerge').textContent = yonerge(); $('#inc-eylem').hidden = !D.arac;
    E.geri.disabled = !D.gecmis.length; E.ileri.disabled = !D.ileri.length; E.duzelt.disabled = !n || D.arac === 'rakim'; E.bitir.disabled = D.bitti || n < enAz() || D.arac === 'rakim'; E.odak.disabled = !n;
    E.duzelt.classList.toggle('on', D.duzelt >= 0); E.bitir.classList.toggle('on', aile() === 'cokgen' && n > 2 && !D.bitti);
    $('#inc-ref').hidden = D.arac !== 'hacim'; refEl.value = D.ref.tur; $('#o-kotalan').hidden = D.ref.tur !== 'sabit'; $('#o-refsec').hidden = D.ref.tur !== 'duzlem'; $('#o-refsec').classList.toggle('on', D.refSec);
    if (document.activeElement !== kotEl) kotEl.value = D.ref.kot ?? '';
  }
  const dgm = (k, f, ana) => el('button', { type: 'button', class: ana ? 'ana' : null, 'data-e': k, onclick: f }, T('inc.e.' + k));
  const katla = (k, ad, ic, acik) => el('details', { 'data-k': k, open: acik.includes(k) }, el('summary', {}, ad), ic);
  let sonDuyuru = '', gecikme = 0;
  /* Kısa hesapta kart değişip görüntüyü oynatmaz: önceki sonuç soluklaşır, "Hesaplanıyor" ancak 180 ms sonra yazılır. */
  function kartYaz(duyur) {
    clearTimeout(gecikme); if (kk().durum === 'hesap' && duyur !== 'simdi') { kart.classList.add('eski'); kart.setAttribute('aria-busy', 'true'); gecikme = setTimeout(() => kartYaz('simdi'), 180); return; }
    kart.classList.remove('eski'); kart.removeAttribute('aria-busy');
    const acik = $$('details[open]', kart).map((d) => d.dataset.k), od = kart.contains(document.activeElement) ? document.activeElement : null, odak = od && (od.id ? '#' + od.id : od.dataset.e ? `[data-e="${od.dataset.e}"]` : null);
    const { durum } = kk(), gizli = (!D.arac && !HK) || durum === 'secim'; grafikSil(); kart.hidden = gizli; inc.classList.toggle('sonuclu', !gizli);
    if (gizli) { kart.classList.remove('genis'); host.classList.remove('profilli'); kart.replaceChildren(); yerlestir(); return; }
    const S = sunum(), ad = (D.arac ? T('tool.' + { mesafe: 'measure', rakim: 'elev', profil: 'profile', alan: 'area', hacim: 'vol' }[D.arac]) : adi(KT)) + (D.sonuc?.katman === 'ust' ? ' · ' + T('inc.enust') : ''), durumAd = T('inc.d.' + durum), g = [], alt = []; let ustE = null;
    kart.dataset.durum = durum; kart.classList.toggle('genis', !!S.grafik); host.classList.toggle('profilli', !!S.grafik);
    if (durum === 'hesap') g.push(el('p', { class: 'inc-kap' }, D.iniyor ? T('inc.iniyor', { p: D.iniyor }) : T('inc.hesapta')), el('div', { class: 'inc-ilerle' }, el('i')), el('div', { class: 'inc-eyl' }, dgm('iptal', iptal)));
    else if (durum === 'iptal' || durum === 'kaynak') g.push(el('p', { class: 'inc-kap' }, T(durum === 'iptal' ? 'inc.iptaledildi' : 'inc.n.kaynak-degisti')), el('div', { class: 'inc-eyl' }, dgm('yeniden', yeniden, true)));
    else {
      if (S.metin) g.push(el('p', { class: 'inc-ana metin' }, S.metin)); else g.push(el('p', { class: 'inc-ana' }, S.ana[0], el('small', {}, S.ana[1])));
      if (S.kap) g.push(el('p', { class: 'inc-kap' }, S.kap)); if (S.uyari.length) g.push(el('ul', { class: 'inc-uy' }, S.uyari.map((t) => el('li', {}, t))));
      if (S.satir.length) g.push(el('dl', { class: 'inc-sat' }, S.satir.flatMap(([a, b]) => [el('dt', {}, a), el('dd', {}, b)])));
      const son = S.grafik ? alt : g;      // geniş kartta düğme ve açılır bölümler grafiğin altına
      if (S.eylem.length) { const e = el('div', { class: 'inc-eyl' }, S.eylem.map(([k, f]) => dgm(k, f, k === 'ust'))); if (S.grafik) ustE = e; else son.push(e); }      // geniş kartta düğmeler başlık sırasında: grafiğin altında kesilmez
      if (S.grafik) son.push(katla('tablo', T('inc.tablo'), profilTablo(S.grafik), acik));
      if (S.nasil.length) son.push(katla('nasil', T('inc.nasil'), el('dl', {}, S.nasil.map(([k, v]) => el('div', {}, el('dt', {}, T('inc.h.' + k)), el('dd', {}, v)))), acik));
    }
    kart.replaceChildren(el('div', { class: 'inc-ust' }, el('h3', { id: 'inc-sonuc-h' }, ad), ustE, el('span', { class: 'inc-im' }, sv('svg', { viewBox: '0 0 16 16', 'aria-hidden': 'true' }, sv('path', { d: IM[durum] })), durumAd)),
      el('div', { class: 'inc-govde' }, S.grafik ? grafikKur(S.grafik) : null, el('div', { class: 'inc-ozet' }, g), alt.length ? el('div', { class: 'inc-alt' }, alt) : null));
    if (S.grafik) { grafikCiz(); kesYenile(); } if (odak) $(odak, kart)?.focus({ preventScroll: true });
    if (duyur === true) { const m = [ad + ':', S.metin || (S.ana ? S.ana.join(' ') + '.' : ''), S.satir.map((r) => r.join(' ')).join(', '), durumAd + '.', S.uyari.join(' ')].join(' '); if (m !== sonDuyuru) c.duyur(sonDuyuru = m); }
    yerlestir();
  }

  /* ---------- PROFİL GRAFİĞİ (SVG) ---------- */
  let graf = null, grafGoz = null;
  const guzel = (u, n) => { const a = u / n, b = 10 ** Math.floor(Math.log10(a)); return [1, 2, 5, 10].map((k) => k * b).find((k) => k >= a * .999); };
  const ondalik = (a) => Math.max(0, Math.min(2, -Math.floor(Math.log10(a) + 1e-9)));
  const kotAra = O.kotOku;
  const maskeAra = (u, v) => paket.izgara.maske[hucreNo((u.x + v.x) / 2, (u.z + v.z) / 2)];
  function grafikSil() { grafGoz?.disconnect(); grafGoz = null; graf = null; if (KS.l.length) { KS.l = []; KS.i = -1; kesIm(); HR.kirli = true; } }
  function grafikKur(p) {
    const s = sv('svg', { role: 'img', 'aria-label': T('inc.g.aria', { l: mt(p.toplam), a: kt(p.veriMin), b: kt(p.veriMaks) }) }), okuma = el('p', { class: 'inc-oku', id: 'inc-oku' });
    const kay = [0, 1].map((i) => el('input', { type: 'range', id: 'inc-im' + i, min: 0, max: 1000, step: 1, value: isaretci[i] ? Math.round(1000 * isaretci[i].d / p.toplam) : i * 1000 }));
    kay.forEach((k, i) => { k.oninput = () => isaretciKoy(i, p.toplam * k.value / 1000); });
    const kut = kesKutu(); graf = { p, s, okuma, kay, kut }; grafGoz = new ResizeObserver(() => grafikCiz()); grafGoz.observe(s);
    const yer = (e) => { const r = s.getBoundingClientRect(); return Math.min(1, Math.max(0, (e.clientX - r.left - graf.sol) / (r.width - graf.sol - graf.sag))) * p.toplam; };
    s.onpointermove = (e) => { if (e.buttons) isaretciKoy(1, yer(e)); else if (e.pointerType === 'mouse') isaretciKoy(0, yer(e)); };
    s.onpointerdown = (e) => { const r = s.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, t = e.pointerType === 'touch' ? 20 : 11, k = KS.l.findIndex((q) => Math.hypot(graf.X(q.d) - x, graf.Y(q.H) - y) < t); if (k >= 0) { kesSec(k); return; } isaretciKoy(e.pointerType === 'mouse' || isaretci[0] ? 1 : 0, yer(e)); };
    return el('div', { class: 'inc-graf' }, kut, s, el('div', { class: 'inc-kayar' }, [0, 1].flatMap((i) => [el('label', { for: 'inc-im' + i }, T('inc.g.im', { n: i + 1 })), kay[i]])), okuma);
  }
  function grafikCiz() {
    if (!graf) return; const { p, s } = graf, W = Math.round(s.getBoundingClientRect().width); if (!W) return; if (graf.W === W) { isaretciCiz(); return; } graf.W = W;
    const Y = host.clientHeight < 420 ? 104 : W < 460 ? 130 : dar.matches ? 160 : 216, alt = Y - 22, ust = 17, { eksenMin: a, eksenMaks: b } = O.eksen(p.veriMin, p.veriMaks), ay = guzel(b - a, Y < 150 ? 3 : 4), yk = []; for (let k = Math.ceil(a / ay); k * ay <= b; k++) yk.push(k * ay);
    const bs = ondalik(ay), sol = graf.sol = 10 + 6.7 * Math.max(...yk.map((k) => kotS(k, bs).length)), sag = graf.sag = 10, X = graf.X = (d) => sol + d / p.toplam * (W - sol - sag), Yy = graf.Y = (h) => alt - (h - a) / (b - a) * (alt - ust), n = [];
    const cz = (x1, y1, x2, y2, alfa, oz) => n.push(sv('line', { x1, y1, x2, y2, stroke: `rgba(236,233,225,${alfa})`, ...oz })), yz = (x, y, t, hiza, oz) => n.push(sv('text', { x, y, 'text-anchor': hiza, ...oz }, t));
    n.push(sv('defs', {}, sv('pattern', { id: 'inc-tara', width: 6, height: 6, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, sv('line', { x1: 0, y1: 0, x2: 0, y2: 6, stroke: 'rgba(236,233,225,.3)' }))));
    for (const k of yk) { cz(sol, Yy(k), W - sag, Yy(k), .13); yz(sol - 6, Yy(k) + 4, kotS(k, bs), 'end'); }
    const ax = guzel(p.toplam, W < 460 ? 3 : 6); const uz = mt(p.toplam), sinir = X(p.toplam) - 6.7 * (uz.length + 3); for (let d = 0; X(d) < sinir || d === 0; d += ax) yz(X(d), Y - 6, say(d, ondalik(ax)), d ? 'middle' : 'start'); yz(W - sag, Y - 6, uz, 'end');
    let son = 0; const bosluk = (u, v) => { if (v - u <= 1e-6 * p.toplam) return; const su = suda(kotAra(p, (u + v) / 2)); n.push(sv('rect', { x: X(u), y: ust, width: Math.max(1, X(v) - X(u)), height: alt - ust, fill: su ? 'rgba(127,196,232,.2)' : 'url(#inc-tara)' })); if (X(v) - X(u) > (su ? 24 : 56)) yz((X(u) + X(v)) / 2, ust + 13, T(su ? 'inc.suda' : 'inc.veriyok'), 'middle'); };
    for (const [i, j] of p.parcalar) {
      const o = p.ornekler.slice(i, j + 1), y = o.map((q) => X(q.d).toFixed(1) + ',' + Yy(q.H).toFixed(1)).join('L'); bosluk(son, o[0].d); son = o[o.length - 1].d;
      n.push(sv('path', { d: `M${X(o[0].d)},${alt}L${y}L${X(son)},${alt}Z`, fill: 'rgba(232,73,29,.17)' }), sv('path', { d: 'M' + y, fill: 'none', stroke: '#FF6A3D', 'stroke-width': 1.75, 'stroke-linejoin': 'round' }));
    }
    bosluk(son, p.toplam);
    if (paket && kk().sonuc?.tur === 'dem') for (const [kod, renk] of [[2, '#7FC4E8'], [3, '#E7C27A']]) {      // su ve zayıf veri: taban çizgisinde renkli şerit
      const o = p.ornekler; let yol = ''; for (let i = 1; i < o.length; i++) if ((kod === 2 || (o[i].H != null && o[i - 1].H != null)) && maskeAra(o[i - 1], o[i]) === kod) yol += `M${X(o[i - 1].d).toFixed(1)},${alt - 3}H${X(o[i].d).toFixed(1)}`;
      if (yol) n.push(sv('path', { d: yol, stroke: renk, 'stroke-width': 5, fill: 'none' }));
    }
    cz(sol, alt, W - sag, alt, .4); cz(sol, ust, sol, alt, .4);
    p.dugumler.forEach((d, i, l) => { const uc = i === 0 ? 'start' : i === l.length - 1 ? 'end' : 'middle'; if (uc === 'middle') cz(X(d), ust, X(d), alt, .45, { 'stroke-dasharray': '2 3' }); yz(X(d), ust - 5, D.arac ? harf(i) : T(i ? 'inc.l.asagi' : 'inc.l.yukari'), uc, { style: 'fill:#ECE9E1' }); });
    graf.abarti = ((alt - ust) / (b - a)) / ((W - sol - sag) / p.toplam); graf.h = [ust, alt]; graf.g = sv('g'); graf.g2 = sv('g'); graf.g3 = sv('g'); s.setAttribute('viewBox', `0 0 ${W} ${Y}`); s.style.height = Y + 'px'; s.replaceChildren(graf.g3, ...n, graf.g2, graf.g); isaretciCiz(); kesCiz(); bantCiz();
  }
  function isaretciKoy(i, d) { if (!graf) return; graf.son = i; isaretci[i] = kotAra(graf.p, d); graf.kay[i].value = Math.round(1000 * d / graf.p.toplam); isaretciCiz(); c.kirlet(); HR.kirli = true; }
  function isaretciCiz() {
    const g = graf, yaz = (q) => mt(q.d) + ' · ' + (q.H == null ? T('inc.veriyok') : kt(q.H)); if (!g?.g) return; g.g.replaceChildren();
    isaretci.forEach((q, i) => {
      g.kay[i].setAttribute('aria-valuetext', q ? yaz(q) : T('inc.g.yok')); if (!q) return; const x = g.X(q.d);
      g.g.append(sv('line', { x1: x, x2: x, y1: g.h[0], y2: g.h[1], stroke: '#ECE9E1', ...(i ? { 'stroke-dasharray': '4 3' } : {}) })); if (q.H != null) g.g.append(sv('rect', { x: x - 4, y: g.Y(q.H) - 4, width: 8, height: 8, fill: '#E8491D', stroke: '#ECE9E1' }));
    });
    const l = isaretci.map((q, i) => q && `${i + 1}: ${yaz(q)}`).filter(Boolean);
    if (l.length === 2) { const [u, v] = [...isaretci].sort((p, q) => p.d - q.d), d = v.d - u.d, dh = u.H == null || v.H == null ? null : v.H - u.H; l.push(T('inc.g.ara', { d: mt(d), h: mt(dh, true), e: d > 0 && dh !== null ? brm(100 * dh / d, 1, '%', true) : T('inc.tanimsiz') })); }
    const o = IZ.acik && IZ.katlar && kk().sonuc?.tur === 'dem' ? okunan() : null, kat = o && enYakinKat(o[0].H);
    g.okuma.replaceChildren((l.length ? l.join('  |  ') : T('inc.g.yonerge')) + '  ·  ' + T('inc.g.abarti', { k: say(g.abarti, g.abarti < 10 ? 1 : 0) }), ...(o ? [el('br'), T('inc.kes.yakin', { n: o[1] + 1, h: kt(o[0].H), k: kt(kat), f: mt(kat - o[0].H, true) }), ' ', el('button', { type: 'button', class: 'inc-yakala', onclick: yakala }, T('inc.kes.yakala'))] : []));
  }
  function profilTablo(p) {
    const ds = new Set(p.dugumler); for (let i = 0; i <= 20; i++) ds.add(p.toplam * i / 20); let o = null;
    return el('table', {}, el('thead', {}, el('tr', {}, ['d', BAGIL ? 'y' : 'h', 'e'].map((k) => el('th', { scope: 'col' }, T('inc.t.' + k))))), el('tbody', {}, [...ds].sort((a, b) => a - b).map((d) => {
      const q = kotAra(p, d), e = o && o.H != null && q.H != null && d > o.d ? 100 * (q.H - o.H) / (d - o.d) : null; o = q;
      return el('tr', {}, el('td', {}, mt(d)), el('td', {}, q.H == null ? T('inc.veriyok') : kt(q.H)), el('td', {}, e === null ? '—' : brm(e, 1, '%', true)));
    })));
  }

  /* ---------- KEŞFET: görünüm araçları ---------- */
  const bDon = $('#t-rotate'), bTel = $('#t-wire'), bTur = $('#t-tour'), bRota = $('#t-waypoint'), rota = []; let tel = false, tur = null;
  function donme(a) { controls.autoRotate = a; controls.autoRotateSpeed = 1.4; bDon.classList.toggle('on', a); c.kirlet(); }
  bDon.onclick = () => { turDurdur(); donme(!controls.autoRotate); };
  const telUygula = () => c.model?.traverse((o) => { if (o.isMesh) [].concat(o.material).forEach((m) => { if (m) m.wireframe = tel; }); });
  bTel.onclick = () => { c.belirBitir(); tel = !tel; bTel.classList.toggle('on', tel); telUygula(); c.kirlet(); };
  function turDurdur(bitti) { if (!tur) return; tur = null; bTur.classList.remove('on'); controls.enabled = true; controls.update(); c.durum(T(bitti ? 'tour.done' : 'inc.turdurdu'), true); }
  bTur.onclick = () => {
    if (tur) { turDurdur(); return; } if (!c.model) return;
    c.belirBitir(); if (D.arac) aracSec(null); donme(false); kes(); controls.enabled = false; bTur.classList.add('on'); const egri = (k) => new THREE.CatmullRomCurve3(rota.map((r) => r[k]), false, 'catmullrom', .5);
    tur = rota.length >= 2 ? { p: egri(0), h: egri(1), s: Math.min(24000, 4000 + rota.length * 3500) } : { v: bagil(), s: 14000 }; tur.t = performance.now(); c.kirlet();
  };
  function turKare(t) {
    const p = Math.min(1, Math.max(0, (t - tur.t) / tur.s)), s = .5 - .5 * Math.cos(p * Math.PI);
    if (tur.p) { camera.position.copy(tur.p.getPoint(s)); controls.target.copy(tur.h.getPoint(s)); } else camera.position.copy(tur.v).applyAxisAngle(_v.set(0, 1, 0), -s * 2 * Math.PI).add(controls.target);
    camera.lookAt(controls.target); c.durum(T('tour.run', { p: Math.round(p * 100) })); if (p >= 1) turDurdur(true);
  }
  const rotaYaz = () => { $('#inc-rota').hidden = !rota.length; $('#inc-rota span').textContent = T('wp.added', { n: rota.length }); };
  bRota.onclick = () => { if (!c.model) return; rota.push([camera.position.clone(), controls.target.clone()]); rotaYaz(); c.duyur(T('wp.added', { n: rota.length })); };
  $('#inc-rota button').onclick = () => { rota.length = 0; rotaYaz(); bRota.focus(); };
  const git = (k) => { c.belirBitir(); turDurdur(); donme(false); kadraj(k); }, basla = () => git(YET.kadraj[0]);
  $('#inc-bakis').append(...YET.kadraj.map((k) => el('button', { type: 'button', onclick: () => git(k) }, el('span', { class: 'l-tr' }, k.tr), el('span', { class: 'l-en' }, k.en))));
  const serbest = (f) => () => { c.belirBitir(); turDurdur(); f(); };
  $('#k-arti').onclick = serbest(() => yakin(.7)); $('#k-eksi').onclick = serbest(() => yakin(1.4)); $('#k-ust').onclick = serbest(ustEgik); $('#k-bas').onclick = basla; $('#k-sol').onclick = serbest(() => cevir(-.52)); $('#k-sag').onclick = serbest(() => cevir(.52));
  /* Tam ekran kökte açılır: filigran ve yasal şerit görünür kalır. Desteklenmiyorsa yalnız üst çubuk gizlenir. */
  const bTam = $('#k-tam'), kok = document.documentElement;
  const tamYaz = (a) => { document.body.classList.toggle('tamalan', a); bTam.classList.toggle('on', a); bTam.setAttribute('aria-pressed', String(a)); dispatchEvent(new Event('resize')); };
  bTam.onclick = () => {
    const a = !document.body.classList.contains('tamalan'); tamYaz(a);
    if (a) kok.requestFullscreen?.().catch(() => {}); else if (document.fullscreenElement) document.exitFullscreen();
  };
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) tamYaz(false); });
  const panoya = (b, metin, geri) => { const y = (k) => { b.textContent = T(k); c.duyur(T(k)); setTimeout(() => { b.textContent = T(geri); }, 1800); }; if (navigator.clipboard?.writeText) navigator.clipboard.writeText(metin).then(() => y('cite.copied'), () => y('cite.fail')); else y('cite.fail'); };
  $('#t-share').onclick = (e) => { const u = new URL(location.href); u.hash = c.kameraAdresi(); history.replaceState(history.state, '', u); panoya(e.currentTarget, u.href, 'tool.share'); };
  $('#t-kunye').onclick = () => { bicimSec('yontem'); $('#inc-mod [data-mod="yontem"]').focus(); };

  /* ---------- KATMANLAR: aynı yerin mevcut ürünleri ---------- */
  $$('#inc-urunler [data-ac]').forEach((b) => { b.onclick = () => c.goster(...b.dataset.ac.split(':')); });

  /* ---------- GÜNEŞ ---------- */
  const DILIM = 'Europe/Istanbul', { sun, hemi, amb } = c, gunEl = $('#sun-date'), saatEl = $('#sun-time'), bGun = $('#t-sun'), gunDgm = $$('#sun-panel [data-gun]'); let gunAcik = false;
  const sapma = (t) => O.gunes(new Date(t), 90, 0).yukseklik;        // kutupta yükseklik = güneşin dik açıklığı
  /** Yılın ekinoks/gündönümü günü, saha takvimiyle: dik açıklığın sıfır geçişi ya da uç değeri aranır. */
  const mevsimler = new Map();
  function mevsim(yil, ay) {
    const an = yil + '-' + ay; if (mevsimler.has(an)) return mevsimler.get(an); let a = Date.UTC(yil, ay - 1, 14), b = Date.UTC(yil, ay - 1, 28);
    if (ay % 6) { const s = Math.sign(sapma(a)); while (b - a > 6e4) { const m = (a + b) / 2; if (Math.sign(sapma(m)) === s) a = m; else b = m; } }
    else { const s = ay === 6 ? 1 : -1; while (b - a > 36e5) { const u = a + (b - a) / 3, v = b - (b - a) / 3; if (s * sapma(u) < s * sapma(v)) a = u; else b = v; } }
    const g = new Intl.DateTimeFormat('sv-SE', { timeZone: DILIM }).format(new Date((a + b) / 2)); mevsimler.set(an, g); return g;
  }
  const gunu = (ad) => (ad === 'cekim' ? YET.cekim : mevsim(+(gunEl.value || YET.cekim).slice(0, 4), +ad)), ikiHane = (n) => String(n).padStart(2, '0');
  gunEl.value = YET.cekim; gunDgm.forEach((b) => { b.onclick = () => { gunEl.value = gunu(b.dataset.gun); gunYaz(); }; });
  const saatKay = (d) => { saatEl.value = Math.min(+saatEl.max, Math.max(+saatEl.min, +saatEl.value + d)); gunYaz(); }; $('#sun-geri').onclick = () => saatKay(-30); $('#sun-ileri').onclick = () => saatKay(30);
  saatEl.oninput = gunEl.onchange = () => gunYaz(); bGun.onclick = () => gunes(!gunAcik);
  function golgeKur() { const m = c.boyut, s = m * .62, k = sun.shadow.camera; Object.assign(k, { left: -s, right: s, top: s, bottom: -s, near: m * .05, far: m * 6 }); sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -.0004; sun.shadow.normalBias = Math.max(.4, m * .0015); k.updateProjectionMatrix(); }
  function gunYaz() {
    const dk = +saatEl.value, t = O.sahaSaati(gunEl.value, dk, DILIM), saat = ikiHane(Math.floor(dk / 60)) + ':' + ikiHane(dk % 60), bilgi = $('#sun-info'); $('#sun-time-val').textContent = saat; saatEl.setAttribute('aria-valuetext', saat);
    if (!t) { bilgi.replaceChildren(el('dt', {}, T('inc.gun.gecersiz')), el('dd')); return; } gunDgm.forEach((b) => b.classList.toggle('on', gunu(b.dataset.gun) === gunEl.value));
    const g = O.gunes(t, c.LAT, c.LON), acik = g.yukseklik > 0, e = g.yukseklik * Math.PI / 180, a = g.azimut * Math.PI / 180, r = c.boyut * 2.2, f = O.dilimFarki(t, DILIM) / 60;
    bilgi.replaceChildren(...[['yuk', brm(g.yukseklik, 1, '°')], ['az', aci(g.azimut, 1) + ' ' + yonAd(g.azimut)], ['dilim', DILIM + ', UTC' + (f < 0 ? '−' : '+') + Math.abs(f)], ['isik', T(acik ? 'inc.gun.ustte' : 'inc.gun.altta')]].flatMap(([k, v]) => [el('dt', {}, T('inc.gun.' + k)), el('dd', {}, v)]));
    if (!gunAcik) return; sun.castShadow = acik; sun.intensity = acik ? 1 + 1.5 * Math.sin(e) : 0;                 // ufuk altında doğrudan ışık ve gölge yok
    if (acik) sun.position.set(r * Math.cos(e) * Math.sin(a), r * Math.sin(e), -r * Math.cos(e) * Math.cos(a)); sun.target.updateMatrixWorld(); renderer.shadowMap.needsUpdate = true; c.kirlet();      // K = −z, D = +x
  }
  function gunes(a) {
    gunAcik = a; bGun.classList.toggle('on', a); bGun.setAttribute('aria-expanded', String(a)); $('#sun-panel').hidden = !a; Object.assign(renderer.shadowMap, { enabled: a, type: THREE.PCFSoftShadowMap, autoUpdate: false, needsUpdate: true }); sun.castShadow = a;
    hemi.intensity = a ? .32 : 1.2; amb.intensity = a ? .22 : .35; if (a) { c.belirBitir(); golgeKur(); gunYaz(); $('#sun-panel').scrollIntoView({ block: 'nearest' }); } else { sun.position.set(1, 2, 1.5); sun.intensity = 1.3; }
    c.model?.traverse((o) => { if (o.isMesh) [].concat(o.material).forEach((m) => { m.needsUpdate = true; }); }); c.kirlet();
  }

  /* ==================================================================================================================
     İZOHİPSLER · 2B HARİTA · SAHA KATMANLARI
     Üç görünüm (3B, harita, kesit) aynı analiz ızgarasından ve aynı eğri geometrisinden beslenir: eğri bir kez işçide üretilir,
     tampona ham (x, H, z) olarak yazılır; 3B'de modelin dönüşüm matrisiyle, haritada H = 0'a yatırılarak çizilir.
     ================================================================================================================== */
  const IZ = { acik: false, kot: null, gor: 'tum', parca: 0, secili: [], cizilen: null, capa: null, etiket: true, saydam: 1, tumu: null, katlar: null, hazir: null, tur: 0, adim: 1, min: 0, maks: 1, ms: [] };
  const KS = { l: [], i: -1 }, HR = { acik: false, x: 0, z: 0, ol: 1, kirli: false }, KU = { alt: null, ust: null, acik: false, sonuc: null, is: 0 };
  let HK = null, KT = null;                                       // HK: hat kesiti kartı; KT: açık saha katmanı
  const kk = () => (D.arac ? D : HK || D), J = () => paket.J;
  let m3 = null; const hamKat = (x, z) => { m3 ??= (J().katmanlar.model3b?.w === paket.izgara.w && paket.katman('model3b')) || false; if (!m3) return 1; const i = hucreNo(x, z); return i < 0 ? 0 : m3[i]; };
  const kotYaz = (k) => k.toLocaleString(c.LOC(), { useGrouping: false, maximumFractionDigits: 2 });      // eğri etiketi: kartografik yazım, binlik ayırıcı yok
  const MONO = () => getComputedStyle(document.documentElement).getPropertyValue('--mono') || 'monospace';

  /* ---------- GPU: ızgara dokuları ve ortak boyama ---------- */
  /* Tek gölgelendirici parçası iki görünümü de boyar. H, maske ve katmanlar hücre değeri olarak okunur (ara değer uydurulmaz). */
  const doku = (d, w, h, bicim_, tip, suz = THREE.NearestFilter, ic = null) => { const t = new THREE.DataTexture(d, w, h, bicim_, tip); t.magFilter = t.minFilter = suz; t.internalFormat = ic; t.unpackAlignment = 1; t.needsUpdate = true; return t; };
  const ZEMIN = `uniform sampler2D tH, tT, tD, tK, tK2, tL, tM, tG; uniform vec4 uI, uKt; uniform vec3 uKus; uniform vec2 uB, uZ; uniform float uKa, uBol, uGol, uSec; varying vec2 vP;
    bool disi(ivec2 i){ return i.x < 0 || i.y < 0 || i.x >= int(uB.x) || i.y >= int(uB.y); }
    float ham(ivec2 i){ return disi(i) ? -1e6 : texelFetch(tH,i,0).r; }
    float kotu(vec2 p){                                            // olcum.js izgaraYuzeyi ile aynı iki üçgen
      vec2 u = (p-uI.xy)/uI.zw, f = fract(u); ivec2 i = ivec2(floor(u)); float a = ham(i), b = ham(i+ivec2(1,0)), e = ham(i+ivec2(0,1)), d = ham(i+ivec2(1,1));
      if(min(min(a,b),min(d,e)) < -1e5) return -1e6; return f.x >= f.y ? a+f.x*(b-a)+f.y*(d-b) : a+f.y*(e-a)+f.x*(d-e);
    }
    ivec2 hucre(vec2 p){ return ivec2(floor((p-uI.xy)/uI.zw+.5)); }
    float maske(ivec2 i){ return disi(i) ? 0. : floor(texelFetch(tD,i,0).r*255.+.5); }
    vec2 turev(vec2 p){ return texture2D(tT,((p-uI.xy)/uI.zw+.5)/uB).rg; }
    float isik(vec3 n, float az){ return max(0.,dot(n,vec3(sin(az),1.,-cos(az))*.70710678)); }
    float golge(vec2 p, float tur){                                 // 1: tek yön (315°, 45°); 2: dört yön, bakıya göre ağırlıklı. Düz yüzey = 1
      vec2 g = turev(p); vec3 n = normalize(vec3(-g.x,1.,-g.y)); if(tur < 1.5) return isik(n,5.49778714)*1.41421356;
      float t = 0., s = 0., az = atan(-g.x,g.y); for(int k = 0; k < 4; k++){ float a = 3.92699082+float(k)*.78539816, w = sin(az-a); w = w*w+.02; t += w*isik(n,a); s += w; } return t/s*1.41421356;
    }
    vec4 ust(vec4 alt, vec4 o){ float a = o.a+alt.a*(1.-o.a); return a > 0. ? vec4((o.rgb*o.a+alt.rgb*alt.a*(1.-o.a))/a,a) : vec4(0.); }
    vec4 tema(vec2 p){
      if(uKt.w < .5) return vec4(0.); ivec2 k = ivec2(floor(((p-uI.xy)/uI.zw+.5)/uKt.z)); if(k.x < 0 || k.y < 0 || k.x >= int(uKt.x) || k.y >= int(uKt.y)) return vec4(0.);
      float v = gl_FragCoord.x > uBol ? texelFetch(tK2,k,0).r : texelFetch(tK,k,0).r; vec4 r = texelFetch(tL,ivec2(int(v*255.+.5),0),0); return vec4(r.rgb,r.a*uKa);
    }
    vec4 gol(vec2 p){                                              // mevcut su / yeni kaplanan kara / belirsiz (kenar, ara değer)
      if(uGol < -1e5) return vec4(0.); ivec2 i = hucre(p); if(disi(i)) return vec4(0.); float m = maske(i); if(m == 2.) return vec4(.10,.33,.52,.84);
      if(texelFetch(tG,i,0).r > uGol) return vec4(0.); if(m == 3.) return vec4(.85,.70,.45,.78); return vec4(.36,.74,.90,.72);
    }
    vec4 ortu(vec2 p, float s){                                    // s: gölge; katman rengi kabartmayla birlikte okunur
      vec4 o = tema(p); o.rgb *= mix(1.,clamp(s,0.,1.25),.55);
      if(uKus.z > .5){ float h = kotu(p); if(h >= uKus.x && h <= uKus.y && maske(hucre(p)) != 2.) o = ust(o,vec4(.91,.29,.11,.38)); }
      if(uSec > .5){ ivec2 i = hucre(p); if(!disi(i) && texelFetch(tM,i,0).r > .5) o = ust(o,vec4(.22,.56,.86,.46)); } return o;
    }`;
  let U = null, ortuMal = null, dolguMal = null;
  function gpuKur() {
    if (U) return U; const g = paket.izgara, n = g.w * g.h, H = new Float32Array(n), bos = () => doku(new Uint8Array(4), 1, 1, THREE.RGBAFormat, THREE.UnsignedByteType), z = J().ozet.yukselti;
    for (let i = 0; i < n; i++) H[i] = g.maske[i] && g.H[i] === g.H[i] ? g.H[i] : -1e6;
    const d = { tH: doku(H, g.w, g.h, THREE.RedFormat, THREE.FloatType), tT: bos(), tD: doku(g.maske, g.w, g.h, THREE.RedFormat, THREE.UnsignedByteType), tK: bos(), tK2: bos(), tL: doku(new Uint8Array(1024), 256, 1, THREE.RGBAFormat, THREE.UnsignedByteType), tM: bos(), tG: bos(),
      uI: new THREE.Vector4(g.x0, g.z0, g.dx, g.dz), uB: new THREE.Vector2(g.w, g.h), uZ: new THREE.Vector2(z.onayliMin, z.onayliMaks), uKt: new THREE.Vector4(1, 1, 1, 0), uKa: .8, uKus: new THREE.Vector3(), uGol: -1e6, uSec: 0 };
    U = Object.fromEntries(Object.entries(d).map(([k, value]) => [k, { value }]));
    ortuMal = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, side: THREE.DoubleSide, toneMapped: false, uniforms: { ...U, uTers: { value: new THREE.Matrix4() }, uBol: { value: 1e9 } },
      vertexShader: 'uniform mat4 uTers; varying vec2 vP; void main(){ vP = (uTers*(modelMatrix*vec4(position,1.))).xz; vec4 m = modelViewMatrix*vec4(position,1.); gl_Position = projectionMatrix*m; }',
      fragmentShader: ZEMIN + 'void main(){ vec4 o = ortu(vP,golge(vP,1.)); if(o.a < .004) discard; gl_FragColor = o; }',
    });
    /* Model ağının doku parçaları arasında bir pikselden dar aralıklar vardır; açık renkli katmanda koyu nokta gibi görünürler. Aynı yüzey bir piksel kaydırılıp
       yüzeyin gerisine opak çizilir: yalnız bu aralıklardan görünür. Geometri, kot ve katman değeri değişmez. */
    dolguMal = new THREE.ShaderMaterial({
      polygonOffset: true, polygonOffsetFactor: 3, polygonOffsetUnits: 4, side: THREE.DoubleSide, toneMapped: false, uniforms: { ...U, uTers: ortuMal.uniforms.uTers, uBol: ortuMal.uniforms.uBol, uE: { value: ekran } },
      vertexShader: 'uniform mat4 uTers; uniform vec2 uE; varying vec2 vP; void main(){ vP = (uTers*(modelMatrix*vec4(position,1.))).xz; vec4 m = modelViewMatrix*vec4(position,1.); gl_Position = projectionMatrix*m; gl_Position.xy += 2.4/uE*gl_Position.w; }',
      fragmentShader: ZEMIN + 'void main(){ vec4 o = ortu(vP,golge(vP,1.)); gl_FragColor = vec4(mix(vec3(.45,.42,.36),o.rgb,o.a),1.); }',
    });
    const P = paket; egimBakiAl(P).then(({ egim, baki }) => {
      if (!U || paket !== P) return; const t = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const e = egim[i], b = baki[i]; if (e > 0 && b === b) { const q = Math.tan(Math.min(e, 88) * Math.PI / 180), a = b * Math.PI / 180; t[2 * i] = -q * Math.sin(a); t[2 * i + 1] = q * Math.cos(a); } }
      U.tT.value.dispose(); U.tT.value = doku(t, g.w, g.h, THREE.RGFormat, THREE.FloatType, THREE.LinearFilter, 'RG16F'); c.kirlet(); HR.kirli = true;
    });
    return U;
  }
  const dokuDegis = (ad, t) => { U[ad].value.dispose(); U[ad].value = t; };
  /* 3B'ye giydirme: modelin geometrisi ikinci kez, aynı derinlikte ve yalnız renk katmanı olarak çizilir. Özgün doku değişmez. */
  const ortu = new THREE.Group(); scene.add(ortu);
  const ortuVar = () => !!(U && (U.uKt.value.w || U.uKus.value.z || U.uSec.value));
  function ortuKur() {
    ortu.clear(); HR.kirli = true; c.kirlet(); if (!ortuVar() || !c.model) return; c.belirBitir(); c.model.updateMatrixWorld(true); ortuMal.uniforms.uTers.value.copy(c.model.matrixWorld).invert();
    c.model.traverse((o) => { if (!o.isMesh || !o.geometry) return; for (const [mal, sira] of [[dolguMal, 1], [ortuMal, 4]]) { const m = new THREE.Mesh(o.geometry, mal); m.matrixAutoUpdate = false; m.matrix.copy(o.matrixWorld); m.matrixWorldNeedsUpdate = true; m.renderOrder = sira; ortu.add(m); } });
  }

  /* ---------- EĞRİ GEOMETRİSİ ---------- */
  const egri3 = new THREE.Group(), egri2 = new THREE.Group(), haritaBoy = new THREE.Vector2(1, 1), grupHat = {}; egri3.matrixAutoUpdate = egri2.matrixAutoUpdate = false; egri2.matrix.set(1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1); scene.add(egri3);
  /** Ham (x, H, z) → sahne. Düzlem düzeltmesi ve modelin oturtulması bu matristedir; kot sayısı değişmez. */
  function hizala() {
    if (!c.model) return; c.model.updateMatrixWorld(true);
    egri3.matrix.copy(c.model.matrixWorld).multiply(new THREE.Matrix4().set(1, 0, 0, 0, -c.ZTX, 1, -c.ZTZ, sifir() - (c.MIDZ ?? 0) + c.ZTX * c.c0.x + c.ZTZ * c.c0.z, 0, 0, 1, 0, 0, 0, 0, 1)); egri3.matrixWorldNeedsUpdate = true;
  }
  /* Tampon ham (x, H, z) parçalarıdır; 3B modelin kapsadığı parçalar önde durur, 3B yalnız onları çizer (model3b maskesi).
     Parça: {n: [x,z,…], kot} ya da köşe kotlu {n, H: […]}; ek(k) verilirse her parçaya renk, kalınlık ve kesik bilgisi yazılır. */
  function hatGeo(l, ek) {
    let n = 0; for (const p of l) n += p.n.length / 2 - 1; const a = new Float32Array(n * 6), r = ek && new Float32Array(n * 7); let i = 0, s = n;
    for (const p of l) { const { n: q, kot, H } = p; for (let k = 2; k < q.length; k += 2) {
      const t = hamKat((q[k - 2] + q[k]) / 2, (q[k - 1] + q[k + 1]) / 2) === 1 ? i++ : --s, o = t * 6, h = k / 2; a[o] = q[k - 2]; a[o + 1] = H ? H[h - 1] : kot; a[o + 2] = q[k - 1]; a[o + 3] = q[k]; a[o + 4] = H ? H[h] : kot; a[o + 5] = q[k + 1]; if (ek) ek(p, h - 1, r, t * 7);
    } }
    const t = new THREE.InstancedInterleavedBuffer(a, 6, 1), u = ek && new THREE.InstancedInterleavedBuffer(r, 7, 1);
    const kur_ = (say_) => { const g = new THREE.InstancedBufferGeometry(), b = (ad, t_, boy, of) => g.setAttribute(ad, new THREE.InterleavedBufferAttribute(t_, boy, of)); g.setAttribute('position', new THREE.BufferAttribute(dortgen, 3)); g.setIndex([0, 1, 2, 0, 2, 3]); b('aA', t, 3, 0); b('aB', t, 3, 3); if (u) { b('aR', u, 4, 0); b('aD', u, 3, 4); } g.instanceCount = say_; return g; };
    return { g3: kur_(i), g2: kur_(n), n, n3: i, cok: !!ek };
  }
  /** Adlandırılmış çizgi katmanı: iki görünümde aynı tampon, ayrı renk ve kalınlık. Liste boşsa katman kalkar. */
  function hatKoy(ad, l, s3, s2, sira = 10, ek) {
    const e = grupHat[ad]; if (e) { for (const g of [e.a, e.b]) for (const m of g.children) { m.geometry.dispose(); m.material.dispose(); } egri3.remove(e.a); egri2.remove(e.b); delete grupHat[ad]; } HR.kirli = true; c.kirlet(); if (!l?.length) return;
    const g = hatGeo(l, ek), a = new THREE.Group(), b = new THREE.Group(), koy = (gr, geo, s, ekr, duz) => {      // kılıf (koyu kenar) altta ayrı çizilir: her zeminde okunur, çizginin üstüne binmez
      if (!geo.instanceCount) return; const uc = (s.alfa ?? 1) < 1 ? 0 : 1, ekle = (oz, no, pay_) => { const m = new THREE.Mesh(geo, cizgiMal({ ...s, uc, ekr, duz, cok: g.cok, ...oz })); m.userData.pay = pay_; m.material.uniforms.uA.value = (s.alfa ?? 1) * pay_; m.frustumCulled = false; m.renderOrder = no; gr.add(m); };
      if (s.kilif) ekle({ renk: s.kilifRenk ?? 0x0c0e0d, pay: s.kilif, tek: 1 }, sira - .5, .7); ekle({}, sira, 1);
    };
    koy(a, g.g3, s3, ekran, false); koy(b, g.g2, s2, haritaBoy, true); egri3.add(a); egri2.add(b); grupHat[ad] = { a, b, g };
  }
  const malzeme = (ad, f) => { const e = grupHat[ad]; if (e) { e.a.children.forEach((m) => f(m, 3)); e.b.children.forEach((m) => f(m, 2)); } };

  /* ---------- İZOHİPSLER ---------- */
  const II = DEM ? { ac: $('#i-ac'), kot: $('#i-kot'), surgu: $('#i-surgu'), bilgi: $('#i-bilgi'), tur: $('#i-tur'), etiket: $('#i-etiket'), saydam: $('#i-saydam'), alt: $('#i-alt'), ust: $('#i-ust'), kus: $('#i-kusak'), kusB: $('#i-kusakb') } : null;
  const anahtar = (k) => k.toFixed(3), anaMi = (k) => { const z = J().izohips, t = (k - z.taban) / z.ana; return Math.abs(t - Math.round(t)) < 1e-6; };
  const izYukle = () => (IZ.hazir ||= (async () => {
    const { surum, tur: t } = await yuzeyHazir(); if (t !== 'dem') throw Object.assign(new Error('paket'), { inc: 'yuzey-yok' });
    const { aralik, taban } = J().izohips, g = paket.izgara; let a = Infinity, b = -Infinity; for (let i = 0; i < g.H.length; i++) if (g.maske[i] & 1) { const v = g.H[i]; if (v < a) a = v; if (v > b) b = v; }
    Object.assign(IZ, { min: Math.ceil(a * 10) / 10, maks: Math.floor(b * 10) / 10, adim: aralik >= 10 ? 1 : aralik >= 5 ? .5 : .1 });
    const l = await calistir('izohipsler', { surum, seviye: { aralik, taban, min: a, maks: b } }); IZ.tumu = new Map(); for (const p of l) { const k = anahtar(p.kot); if (!IZ.tumu.has(k)) IZ.tumu.set(k, []); IZ.tumu.get(k).push(p); }
    IZ.katlar = [...IZ.tumu.values()].map((q) => q[0].kot).sort((p, q) => p - q);
  })().catch((e) => { IZ.hazir = null; throw e; }));
  const paketNeden = () => (paketHata?.inc ? T('inc.u.' + paketHata.inc) : paketHata ? c.hataMetni(paketHata) : '');
  async function izAc(a = !IZ.acik) {
    if (!DEM) return; if (!a) { IZ.acik = false; IZ.tur = 0; izTumCiz(); izCiz(); kesYenile(); izYaz(); return; }
    IZ.acik = true; izYaz(); if (!IZ.katlar) II.bilgi.textContent = T('inc.i.hazirlaniyor');
    try { await izYukle(); } catch (e) { if (e.inc !== 'yuzey-yok') console.error(e); izYaz(); II.bilgi.textContent = T('inc.i.yok', { r: paketNeden() }); return; }
    if (!IZ.acik) return; gpuKur(); c.belirBitir(); hizala(); izTumCiz(); if (IZ.kot === null) { const o = J().ozet.yukselti.ortanca; IZ.kot = IZ.katlar.reduce((p, k) => (Math.abs(k - o) < Math.abs(p - o) ? k : p), IZ.katlar[0] ?? IZ.min); }
    kotSec(IZ.kot); izYaz();
  }
  const S3 = { ana: { renk: KEMIK, px: 2, kilif: .8, alfa: .95 }, ara: { renk: KEMIK, px: 1, kilif: .6, alfa: .6 }, sec: { renk: 0xff6a3d, px: 2, kilif: .9 }, par: { renk: 0xff6a3d, px: 4.6, kilif: 1.2 } }, S2 = { ana: { renk: 0x121413, px: 1.5, alfa: .78 }, ara: { renk: 0x121413, px: .9, alfa: .4 }, sec: { renk: TURUNCU, px: 1.8 }, par: { renk: TURUNCU, px: 4, kilif: 1, kilifRenk: 0xf1efe9 } };
  let capA = [], capK = [], capP = [], araGizli = [false, false];
  function izTumCiz() {
    const gor = IZ.acik && IZ.tumu ? IZ.gor : 'yok', ana = [], ara_ = []; if (gor === 'ana' || gor === 'tum') for (const l of IZ.tumu.values()) (anaMi(l[0].kot) ? ana : ara_).push(...l);
    hatKoy('ana', ana, S3.ana, S2.ana, 10); hatKoy('ara', gor === 'tum' ? ara_ : null, S3.ara, S2.ara, 9); capA = etiketYeri(ana, true); capK = gor === 'tum' ? etiketYeri(ara_, false) : []; saydamYaz();
  }
  /* Uzaklaşınca önce ara eğriler çekilir: ekranda birkaç pikselden sık düşen ara eğri çizilmez. */
  function saydamYaz() {
    if (!IZ.acik || !U) return; const kis = (v) => Math.min(1, Math.max(0, v)), mpp = 2 * bagil().length() * Math.tan(camera.fov * Math.PI / 360) / Math.max(1, ekran.y), sik = J().izohips.aralik / Math.max(.05, Math.tan(J().ozet.egim.ortalama * Math.PI / 180)), a = [kis((sik / mpp - 4) / 3), kis((sik / HR.ol - 3) / 3)];
    malzeme('ana', (m, g) => { m.material.uniforms.uA.value = (g === 3 ? S3 : S2).ana.alfa * IZ.saydam * m.userData.pay; }); malzeme('ara', (m, g) => { const k = a[g === 3 ? 0 : 1]; m.visible = k > .02; m.material.uniforms.uA.value = (g === 3 ? S3 : S2).ara.alfa * IZ.saydam * k * m.userData.pay; });
    if ((a[0] <= .02) !== araGizli[0] || (a[1] <= .02) !== araGizli[1]) { araGizli = [a[0] <= .02, a[1] <= .02]; izBilgi(); }
  }
  /** Seçili kot. Set içindeki seviye önbellekten gelir; ara seviye işçide üretilir, sürüklerken yalnız son istek çizilir. */
  function kotSec(k, { capa, duyur } = {}) {
    if (!IZ.katlar) return; IZ.kot = Math.min(IZ.maks, Math.max(IZ.min, Math.round(k * 100) / 100)); if (capa !== undefined) IZ.capa = capa; if (duyur) IZ.duyur = true; kotKutu(); const h = IZ.tumu.get(anahtar(IZ.kot)); if (h) uygula(IZ.kot, h); else kotIste();
  }
  let kotMesgul = false;
  async function kotIste() {
    if (kotMesgul) return; kotMesgul = true;
    try { await yuzeyHazir(); while (IZ.acik && paket && IZ.cizilen !== IZ.kot) { const k = IZ.kot, t = performance.now(), l = IZ.tumu.get(anahtar(k)) || await calistir('izohips', { surum: paket.surum, kot: k }); if (!IZ.acik || !paket) break; uygula(k, l); IZ.ms.push(performance.now() - t); if (IZ.ms.length > 400) IZ.ms.shift(); } }
    catch (e) { if (paket) console.error(e); } finally { kotMesgul = false; }
  }
  const uzak2 = (p, q) => { let en = Infinity, j = 0; const n = p.n; for (let i = 0; i < n.length; i += 2) { const d = (n[i] - q.x) ** 2 + (n[i + 1] - q.z) ** 2; if (d < en) { en = d; j = i; } } return [en, j]; };
  const yakinParca = (l, q) => l.reduce((b, p, i) => { const d = uzak2(p, q)[0]; return d < b[0] ? [d, i] : b; }, [Infinity, 0])[1];
  function uygula(k, l) { IZ.cizilen = k; IZ.secili = l; IZ.parca = IZ.capa ? yakinParca(l, IZ.capa) : 0; izCiz(); kesYenile(); izBilgi(); }
  function izCiz() {
    const l = IZ.acik ? IZ.secili : [], p = l[IZ.parca]; hatKoy('sec', l.filter((q) => q !== p), S3.sec, S2.sec, 12); hatKoy('par', p && [p], S3.par, S2.par, 13); capP = p ? etiketYeri([p], true, 12) : [];
    if (p) { const j = IZ.capa ? uzak2(p, IZ.capa)[1] : Math.floor(p.n.length / 4) * 2; capP.unshift({ x: p.n[j], z: p.n[j + 1], kot: p.kot }); }
  }
  function parcaGec(d) { const n = IZ.secili.length; if (!n) return; IZ.parca = (IZ.parca + d + n) % n; const p = IZ.secili[IZ.parca], o = Math.floor(p.n.length / 4) * 2; IZ.capa = { x: p.n[o], z: p.n[o + 1] }; izCiz(); izBilgi(true); if (HR.acik && !haritada(IZ.capa.x, IZ.capa.z)) haritaGit(IZ.capa.x, IZ.capa.z); }
  function kotKutu() { if (IZ.kot === null) return; if (document.activeElement !== II.kot) II.kot.value = IZ.kot; II.surgu.value = IZ.kot; II.surgu.setAttribute('aria-valuetext', kt(IZ.kot)); $('#h-kot').textContent = kotYaz(IZ.kot) + ' m'; }
  function izBilgi(oku) {
    const l = IZ.secili, p = l[IZ.parca], s = []; if (!IZ.acik || IZ.cizilen === null) return;
    $('#i-kesit').textContent = T(IZ.capa ? 'inc.i.buradan' : 'inc.i.kesit'); if (!p) s.push(T('inc.i.bos')); else s.push(T(l.length === 1 ? 'inc.i.tek' : l.some((q) => q.kapali) ? 'inc.i.cok' : 'inc.i.cok0', { n: l.length, k: l.filter((q) => q.kapali).length }), T(p.kapali ? 'inc.i.parcak' : 'inc.i.parcaa', { u: brm(p.uzunluk, 0, 'm') }));
    if (IZ.gor === 'tum' && (araGizli[0] || (HR.acik && araGizli[1]))) s.push(T('inc.i.seyrek')); II.bilgi.textContent = s.join(' '); $('#i-parca').textContent = p ? `${IZ.parca + 1} / ${l.length}` : '0'; for (const b of [$('#i-pg'), $('#i-pi')]) b.disabled = l.length < 2; if (oku || IZ.duyur) { c.duyur(kt(IZ.cizilen) + '. ' + s.join(' ')); IZ.duyur = false; }
  }
  function izYaz() {
    if (!DEM) return; II.ac.classList.toggle('on', IZ.acik); $('#t-izo').classList.toggle('on', IZ.acik); II.ac.textContent = T(IZ.acik ? 'inc.i.gizle' : 'inc.i.goster'); $('#inc-izo').hidden = !IZ.acik; $('#h-kotsat').hidden = !IZ.acik || !IZ.katlar; $('#inc-izog').hidden = !IZ.katlar; $$('#i-gor button').forEach((b) => b.classList.toggle('on', b.dataset.gor === IZ.gor)); II.etiket.checked = IZ.etiket; II.saydam.value = Math.round(100 - IZ.saydam * 100);
    if (IZ.katlar) {
      $('#inc-izo .soru').hidden = !J().katmanlar.geomorfon;      // sırt sorusu yalnız yer şekli katmanı olan (yapılı çevre olmayan) sahada
      const z = J().izohips, s = { min: IZ.min, max: IZ.maks, step: IZ.adim }; Object.assign(II.surgu, s); Object.assign(II.kot, { ...s, step: 'any' }); $('#i-aralik').textContent = T('inc.i.aralik', { a: kotYaz(z.aralik), b: kotYaz(z.ana), x: kt(IZ.min), y: kt(IZ.maks) });
      if (KU.alt === null) { const i = Math.floor(IZ.katlar.length * .4); KU.alt = IZ.katlar[i] ?? IZ.min; KU.ust = IZ.katlar[i + 1] ?? IZ.maks; } for (const k of ['alt', 'ust']) { Object.assign(II[k], { ...s, step: 'any' }); if (document.activeElement !== II[k]) II[k].value = KU[k]; }
    }
    II.tur.hidden = azHareket(); II.tur.classList.toggle('on', !!IZ.tur); II.tur.textContent = T(IZ.tur ? 'inc.i.dur' : 'inc.i.gez'); kotKutu(); izBilgi(); kusakYaz(); c.kirlet(); HR.kirli = true;
  }
  const izTurDur = () => { if (IZ.tur) { IZ.tur = 0; izYaz(); } };
  const kotAdim = (d) => { if (!IZ.katlar) return; izTurDur(); const e = 1e-6, l = IZ.katlar, k = d > 0 ? l.find((v) => v > IZ.kot + e) : [...l].reverse().find((v) => v < IZ.kot - e); if (k !== undefined) kotSec(k, { duyur: true }); };
  /** Sunum: hazır seviyeler arasında kademeli ilerler (yeni hesap yok); durunca seçili seviye kalır, en üst eğride kendiliğinden biter. */
  function izTurKare(t) { if (t - IZ.tur < 620) return; IZ.tur = t; const k = IZ.katlar.find((v) => v > IZ.kot + 1e-6); if (k === undefined) izTurDur(); else kotSec(k); }
  if (DEM) {
    II.ac.onclick = () => izAc(); $('#i-eksi').onclick = $('#h-eksik').onclick = () => kotAdim(-1); $('#i-arti').onclick = $('#h-artik').onclick = () => kotAdim(1); II.surgu.oninput = () => { izTurDur(); kotSec(+II.surgu.value); }; II.surgu.onchange = () => izBilgi(true);
    II.kot.onchange = () => { const v = parseFloat(II.kot.value); izTurDur(); if (Number.isFinite(v)) kotSec(v, { duyur: true }); II.kot.value = IZ.kot; }; $('#i-pg').onclick = () => parcaGec(-1); $('#i-pi').onclick = () => parcaGec(1);
    $$('#i-gor button').forEach((b) => { b.onclick = () => { IZ.gor = b.dataset.gor; izTumCiz(); izYaz(); }; }); II.etiket.onchange = () => { IZ.etiket = II.etiket.checked; izYaz(); }; II.saydam.oninput = () => { IZ.saydam = 1 - II.saydam.value / 100; saydamYaz(); c.kirlet(); HR.kirli = true; };
    $('#i-sifir').onclick = () => { izTurDur(); Object.assign(IZ, { gor: 'tum', etiket: true, saydam: 1, kot: null, capa: null }); KU.alt = null; kusakAc(false); izAc(true); };
    II.tur.onclick = () => { if (IZ.tur) { izTurDur(); return; } if (D.arac) aracSec(null); turDurdur(); donme(false); if (IZ.kot >= IZ.katlar.at(-1)) kotSec(IZ.katlar[0]); IZ.tur = performance.now(); izYaz(); };
    $('#i-kesit').onclick = () => { if (!IZ.capa || !buradanKesit()) { if (D.arac === 'profil') bicimSec('olc'); else aracSec('profil'); } DUGME.profil.focus(); }; $('#t-izo').onclick = () => { if (IZ.acik) izAc(false); else { bicimSec('katman'); izAc(true); } };
    for (const k of ['alt', 'ust']) II[k].onchange = () => { const v = parseFloat(II[k].value); if (Number.isFinite(v)) KU[k] = Math.min(IZ.maks, Math.max(IZ.min, v)); if (KU.acik) kusakAc(true); else kusakYaz(); }; II.kus.onclick = () => kusakAc(!KU.acik);
  }
  /** Seçilen yerden, eğriye dik (yamaç yönünde) kesit: sırtın iki yanı aynı kotta nerede, hemen görünür. Uçlar sonra sürüklenebilir. */
  function buradanKesit() {
    const q = IZ.capa, g = paket.izgara, d = noktaOku(paket, q.x, q.z), b = (d.baki ?? 90) * Math.PI / 180, u = [Math.sin(b), -Math.cos(b)], L = Math.max(g.w * g.dx, g.h * g.dz) * .2;
    const uc = (s) => { for (let r = L; r > 4 * g.dx; r -= L / 40) { const x = q.x + s * u[0] * r, z = q.z + s * u[1] * r, i = hucreNo(x, z); if (i >= 0 && g.maske[i] && g.maske[i] !== 2 && paket.yuzey.kot(x, z) !== null) return yuzDugum(x, z); } return null; }, n = [uc(-1), uc(1)]; if (!n[0] || !n[1]) return false;
    if (D.arac !== 'profil') aracSec('profil'); KS.bekle = { x: q.x, z: q.z }; degistir(() => { D.dugum = n; D.bitti = false; }); return true;
  }
  /* İki kot arası: yalnız yükselti kuşağı. Alanlar yüzey üçgenlerinin iki kotta gerçekten bölünmesinden gelir. */
  async function kusakAc(a) {
    iptalEt(KU.is); KU.is = 0; KU.sonuc = null; KU.acik = a; if (!paket || !IZ.katlar) return; const alt = Math.min(KU.alt ?? 0, KU.ust ?? 0), ust = Math.max(KU.alt ?? 0, KU.ust ?? 0); gpuKur().uKus.value.set(alt, ust, a ? 1 : 0); ortuKur(); kusakYaz(); if (!a) return;
    try { const no = istek.yeni('kusak'), r = await calistir('kusak', { surum: paket.surum, alt, ust }, { iz: (i) => { KU.is = i; } }); if (istek.gecerli('kusak', no) && KU.acik) { KU.sonuc = { ...r, alt, ust }; kusakYaz(true); } } catch (e) { if (e.inc !== 'iptal') console.error(e); }
  }
  function kusakYaz(oku) {
    II.kus.classList.toggle('on', KU.acik); II.kus.textContent = T(KU.acik ? 'inc.i.kusakkapat' : 'inc.i.kusakac'); const r = KU.sonuc, l = !KU.acik ? [] : !r ? [el('p', { class: 'inc-not' }, T('inc.hesapta'))] : [el('dl', { class: 'inc-sat' }, [['aralik', kt(r.alt) + ' – ' + kt(r.ust)], ['yatay', alanYaz(r.yatayAlan)], ['yuzey', alanYaz(r.yuzeyAlani)]].flatMap(([k, v]) => [el('dt', {}, T('inc.i.k' + k)), el('dd', {}, v)])), el('p', { class: 'inc-not' }, T('inc.i.kusaknot'))];
    II.kusB.replaceChildren(...l); if (oku && r) c.duyur(T('inc.i.kyatay') + ' ' + alanYaz(r.yatayAlan));
  }

  /* ---------- EĞRİDEN SEÇİM ---------- */
  /** Ekran noktasına en yakın görünür eğri: {p, x, z}. yer(x, z, kot) → [px, py] | null. Çizgi ince olsa da hedef tol pikseldir. */
  function egriBul(yer, px, py, tol, uygun) {
    let en = tol * tol, s = null;
    const bak = (p) => {
      if (!uygun(p.kot)) return; const n = p.n; let a = null;
      for (let i = 0; i < n.length; i += 2) {
        const b = yer(n[i], n[i + 1], p.kot);
        if (a && b) { const vx = b[0] - a[0], vy = b[1] - a[1], L = vx * vx + vy * vy, t = L ? Math.min(1, Math.max(0, ((px - a[0]) * vx + (py - a[1]) * vy) / L)) : 0, d = (px - a[0] - t * vx) ** 2 + (py - a[1] - t * vy) ** 2; if (d < en) { en = d; s = { p, x: n[i - 2] + t * (n[i] - n[i - 2]), z: n[i - 1] + t * (n[i + 1] - n[i - 1]) }; } }
        a = b;
      }
    };
    IZ.secili.forEach(bak); if (IZ.gor !== 'secili') for (const l of IZ.tumu.values()) if (l[0].kot !== IZ.cizilen && (IZ.gor === 'tum' || anaMi(l[0].kot))) l.forEach(bak); return s;
  }
  /** Eğri bulunduysa onun kotu; bulunmadıysa tıklanan yerin kendi kotu seçilir (eğri o noktadan geçer). */
  function egriSec(s, d) {
    izTurDur(); if (s) kotSec(s.p.kot, { capa: { x: s.x, z: s.z }, duyur: true }); else if (d.H != null) kotSec(Math.round(d.H * 10) / 10, { capa: { x: d.x, z: d.z }, duyur: true }); else c.duyur(T(d.m === 2 ? 'inc.u.su' : 'inc.u.yok'));
  }
  /** Ham (x, z, H) → tuval pikseli; tek matris çarpımı. */
  function yer3() {
    camera.updateMatrixWorld(); egri3.updateMatrixWorld(true); const e = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(egri3.matrixWorld).elements;
    return (x, z, H) => { const w = e[3] * x + e[7] * H + e[11] * z + e[15]; return w > 0 ? [((e[0] * x + e[4] * H + e[8] * z + e[12]) / w + 1) / 2 * ekran.x, (1 - (e[1] * x + e[5] * H + e[9] * z + e[13]) / w) / 2 * ekran.y] : null; };
  }
  /** Araç açık değilken 3B'ye tıklama: önce eğri, sonra açık katman, hiçbiri değilse tıklanan yerin kotu. */
  function incele3(px, py, dokun) {
    const iz = IZ.acik && IZ.tumu; if (!paket || (!iz && !KT)) return; const p = ekranSec(px, py); if (!p) return; const q = sahneHam(p), d = noktaOku(paket, q.x, q.z), tol = dokun ? 24 : 14, mpp = 2 * camera.position.distanceTo(p) * Math.tan(camera.fov * Math.PI / 360) / ekran.y;
    if (iz) { const pay = Math.max(J().izohips.aralik * .5, tol * mpp * 2.5), s = egriBul(yer3(), px, py, tol, (k) => Math.abs(k - q.H) <= pay); if (s && Math.hypot(s.x - q.x, s.z - q.z) < tol * mpp * 8) { egriSec(s); return; } }
    if (KT && katmanNokta(d, tol * mpp)) return; if (iz) egriSec(null, d);
  }

  /* ---------- ETİKETLER ---------- */
  /* Uzun parçalarda düzenli aralıklı aday yerler; çizimde çakışan, ekran dışında ya da sırtın arkasında kalan aday atlanır. */
  function etiketYeri(l, ana, sik = 5) {
    const g = paket?.izgara, s = []; if (!g) return s; const boy = Math.max(g.w * g.dx, g.h * g.dz) / sik;
    for (const p of l) {
      if (p.uzunluk < boy * .25) continue; const n = p.n, kac = Math.max(1, Math.round(p.uzunluk / boy)); let hed = p.uzunluk / kac / 2, u = 0;
      for (let i = 2; i < n.length; i += 2) { u += Math.hypot(n[i] - n[i - 2], n[i + 1] - n[i - 1]); if (u >= hed) { const a = Math.max(0, i - 8), b = Math.min(n.length - 2, i + 8); s.push({ x: n[i], z: n[i + 1], kot: p.kot, u: p.uzunluk, ana, a: Math.atan2(n[b + 1] - n[a + 1], n[b] - n[a]) }); hed += p.uzunluk / kac; } }
    }
    return s.sort((p, q) => q.u - p.u);
  }
  /** Yüzeydeki bir nokta kameradan görülüyor mu (analiz ızgarasında görüş hattı)? Yalnız etiket ve imler içindir. */
  function gorunur(x, z, H, k) {
    const g = paket.izgara, vx = k.x - x, vz = k.z - z, vH = k.H - H, L = Math.hypot(vx, vz), a = Math.max(g.dx * 2, L / 400), pay = 1.5 * g.dx + L * .004;
    for (let d = a * 2; d < L; d += a) { const h = H + vH * d / L; if (h > J().ozet.yukselti.maks + 2 && vH > 0) return true; const i = hucreNo(x + vx * d / L, z + vz * d / L); if (i >= 0 && g.maske[i] && g.H[i] > h + pay) return false; } return true;
  }
  const et3 = $('#inc-etiket'), boyEt = (cv, W, Y) => { const o = Math.min(devicePixelRatio, 2), w = Math.round(W * o), y = Math.round(Y * o); if (cv.width !== w || cv.height !== y) { cv.width = w; cv.height = y; } const x = cv.getContext('2d'); x.setTransform(o, 0, 0, o, 0, 0); x.clearRect(0, 0, W, Y); return x; };
  function etiketCiz(x, W, Y, yer, gor, kagit, [sol, sag] = [0, W]) {
    const dolu = [], font = MONO(), sig = (a, u, w, h) => !dolu.some((d) => a < d[2] && a + w > d[0] && u < d[3] && u + h > d[1]); if (D.arac) D.dugum.forEach((d) => { const q = d.H != null && yer(d.x, d.z, d.H); if (q) dolu.push(kagit ? [q[0] - 12, q[1] - 28, q[0] + 12, q[1] + 8] : [q[0] - 8, q[1] - 14, q[0] + 30, q[1] + 10]); }); for (const o of ozelNokta()) { const q = yer(o.x, o.z, o.H); if (q) dolu.push([q[0] - 10, q[1] - 12, q[0] + (kagit ? 10 : 92), q[1] + 12]); } x.textBaseline = 'middle'; x.textAlign = 'center'; x.lineJoin = 'round';
    for (const p of capP) { const q = yer(p.x, p.z, p.kot); if (!q || q[0] < sol + 34 || q[0] > sag - 34 || q[1] < 16 || q[1] > Y - 16 || !gor(p)) continue; x.font = '600 13px ' + font; const m = kotYaz(p.kot) + ' m', w = x.measureText(m).width + 12, o = [[0, -20], [0, 20], [w / 2 + 14, 0], [-w / 2 - 14, 0]].find(([a, b]) => sig(q[0] + a - w / 2, q[1] + b - 10, w, 20)); if (!o) continue; const X = q[0] + o[0], y = q[1] + o[1]; x.fillStyle = '#E8491D'; x.fillRect(X - w / 2, y - 10, w, 20); x.fillStyle = '#121413'; x.fillText(m, X, y + 1); dolu.push([X - w / 2 - 6, y - 14, X + w / 2 + 6, y + 14]); break; }
    if (!IZ.etiket || IZ.gor === 'secili') return; let n = 0, b = 0; x.font = '500 11px ' + font;
    for (const p of [...capA, ...capK]) {
      if (n >= (W < 480 ? 14 : 34) || ++b > 900) break; if (p.kot === IZ.cizilen || (!p.ana && araGizli[kagit ? 1 : 0])) continue; const q = yer(p.x, p.z, p.kot); if (!q || q[0] < sol + 22 || q[0] > sag - 22 || q[1] < 12 || q[1] > Y - 12) continue;
      const m = kotYaz(p.kot), w = x.measureText(m).width + 8; if (!sig(q[0] - w / 2 - 14, q[1] - 22, w + 28, 44) || !gor(p)) continue; dolu.push([q[0] - w / 2, q[1] - 9, q[0] + w / 2, q[1] + 9]); n++; x.save(); x.translate(q[0], q[1]);
      if (kagit) { let a = p.a; if (a > Math.PI / 2) a -= Math.PI; if (a < -Math.PI / 2) a += Math.PI; x.rotate(a); }
      x.lineWidth = 4; x.strokeStyle = kagit ? 'rgba(241,239,233,.95)' : 'rgba(12,14,13,.88)'; x.strokeText(m, 0, 0); x.fillStyle = kagit ? '#121413' : '#ECE9E1'; x.fillText(m, 0, 0); x.restore();
    }
  }
  let etBos = true;
  function etiket3() {
    if (!IZ.acik || !paket || !c.model) { if (!etBos) boyEt(et3, ekran.x, ekran.y); etBos = true; return; } etBos = false; const x = boyEt(et3, ekran.x, ekran.y), k = sahneHam(camera.position);
    etiketCiz(x, ekran.x, ekran.y, yer3(), (p) => hamKat(p.x, p.z) === 1 && gorunur(p.x, p.z, p.kot, k), false, acikAlan ? [ekran.x / 2 - kayma[0] - acikAlan[0] / 2, ekran.x / 2 - kayma[0] + acikAlan[0] / 2 - 60] : undefined);      // sağda kamera kümesi var
  }

  /* ---------- 2B HARİTA ---------- */
  /* Ayrı, hafif bir çizici: harita kaydırılırken 3B model yeniden çizilmez. Geometri ve dokular sahneyle ortaktır. */
  const hEl = $('#inc-harita'), hTuval = $('#inc-h3'), hUst = $('#inc-h2'), ZG = { golge: 1, renk: false }; let hr = null;
  const hPx = (x, z) => [(x - HR.x) / HR.ol + haritaBoy.x / 2, (z - HR.z) / HR.ol + haritaBoy.y / 2], hHam = (px, py) => ({ x: HR.x + (px - haritaBoy.x / 2) * HR.ol, z: HR.z + (py - haritaBoy.y / 2) * HR.ol }), haritada = (x, z) => { const [a, b] = hPx(x, z); return a > 20 && b > 60 && a < haritaBoy.x - 20 && b < haritaBoy.y - 20; };
  const hKutu = () => { const g = paket.izgara; return [g.x0 - g.dx / 2, g.z0 - g.dz / 2, g.x0 + (g.w - .5) * g.dx, g.z0 + (g.h - .5) * g.dz]; };
  /* Kullanıcı haritaya dokunana dek bütün saha sığar (kart açılıp kapanınca yeniden); sonra kendi kadrajı korunur. */
  function haritaSigdir() { HR.oto = true; const [a, b, d, e] = hKutu(), ust = Math.min(52, haritaBoy.y * .15); HR.ol = Math.max((d - a) / Math.max(1, haritaBoy.x - 16), (e - b) / Math.max(1, haritaBoy.y - 2 * ust)); HR.x = (a + d) / 2; HR.z = (b + e) / 2 - ust * .2 * HR.ol; HR.kirli = true; }
  function hSinir() { const [a, b, d, e] = hKutu(), en = Math.max((d - a) / haritaBoy.x, (e - b) / haritaBoy.y) * 1.6; HR.ol = Math.min(en, Math.max(paket.izgara.dx / 24, HR.ol)); HR.x = Math.min(d, Math.max(a, HR.x)); HR.z = Math.min(e, Math.max(b, HR.z)); }
  function haritaGit(x, z, ol) { HR.oto = false; HR.x = x; HR.z = z; if (ol) HR.ol = ol; hSinir(); HR.kirli = true; }
  function haritaKur() {
    if (hr) return true; gpuKur(); let r; try { r = new THREE.WebGLRenderer({ canvas: hTuval, antialias: true, powerPreference: 'low-power' }); } catch { return false; }
    r.setPixelRatio(Math.min(devicePixelRatio, 2)); const s = new THREE.Scene(), k = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 10), [a, b, d, e] = hKutu(), g = new THREE.BufferGeometry(); k.up.set(0, 0, -1);
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([a, 0, b, d, 0, b, d, 0, e, a, 0, e]), 3)); g.setIndex([0, 2, 1, 0, 3, 2]);
    const m = new THREE.ShaderMaterial({
      side: THREE.DoubleSide, toneMapped: false, depthTest: false, depthWrite: false, uniforms: { ...U, uBol: { value: 1e9 }, uGolge: { value: 1 }, uRenk: { value: 0 } }, vertexShader: 'varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: ZEMIN + `uniform float uGolge, uRenk;
        vec3 rampa(float t){ vec3 a = vec3(.235,.471,.235), b = vec3(.706,.667,.353), c = vec3(.549,.392,.235), d = vec3(.922); return t < .4 ? mix(a,b,t/.4) : t < .75 ? mix(b,c,(t-.4)/.35) : mix(c,d,(t-.75)/.25); }
        void main(){
          vec3 kagit = vec3(.945,.937,.914); ivec2 i = hucre(vP); float m = maske(i), s = uGolge < .5 ? 1. : golge(vP,uGolge);
          if(m == 0.){ float t = mod(gl_FragCoord.x+gl_FragCoord.y,14.); gl_FragColor = vec4(mix(vec3(.875,.864,.832),vec3(.80,.79,.755),step(t,1.2)),1.); return; }
          vec3 r = uRenk > .5 ? mix(kagit,rampa(clamp((texelFetch(tH,i,0).r-uZ.x)/(uZ.y-uZ.x),0.,1.)),.82) : kagit; if(m == 2.){ r = vec3(.69,.80,.86); s = 1.; }
          r *= mix(.30,1.,clamp(s,0.,1.))+.09*max(0.,s-1.); if(m == 3.) r = mix(r,vec3(.86,.83,.77),.35);
          vec4 o = ortu(vP,s); r = mix(r,o.rgb,o.a); o = gol(vP); r = mix(r,o.rgb,o.a); gl_FragColor = vec4(r,1.);
        }` });
    const z = new THREE.Mesh(g, m); z.frustumCulled = false; z.renderOrder = 0; s.add(z, egri2); s.background = new THREE.Color(0xdfdcd4); hTuval.addEventListener('webglcontextlost', (o) => o.preventDefault()); hTuval.addEventListener('webglcontextrestored', () => { HR.kirli = true; });
    hr = { r, s, k, m, g }; return true;
  }
  async function haritaAc(a = !HR.acik) {
    if (a && !paket) { c.duyur(T('inc.i.hazirlaniyor')); await paketAc(); } if (a && (!paket || !haritaKur())) { const m = T('inc.i.yok', { r: paketNeden() }); c.duyur(m); c.durum(m, false); return; }
    HR.acik = a; hEl.hidden = !a; host.classList.toggle('haritali', a); for (const b of [$('#i-harita'), $('#k-harita')]) b.classList.toggle('on', a); $('#k-harita').setAttribute('aria-pressed', String(a)); if (a) { hizala(); haritaBoyut(!HR.kuruldu); HR.kuruldu = true; zeminYaz(); } yerlestir(); c.kirlet();
  }
  function haritaBoyut(sig) { const W = hEl.clientWidth, Y = hEl.clientHeight; if (!hr || !W || !Y) return; if (W !== haritaBoy.x || Y !== haritaBoy.y) { haritaBoy.set(W, Y); hr.r.setSize(W, Y, false); } if (sig || HR.oto) haritaSigdir(); else hSinir(); const q = KS.l[KS.i]; if (q && !haritada(q.x, q.z)) haritaGit(q.x, q.z); HR.kirli = true; }
  const zeminYaz = () => { if (hr) { hr.m.uniforms.uGolge.value = ZG.golge; hr.m.uniforms.uRenk.value = ZG.renk ? 1 : 0; HR.kirli = true; } };
  function haritaCiz() {
    HR.kirli = false; const { r, s, k } = hr, a = haritaBoy.x * HR.ol / 2, b = haritaBoy.y * HR.ol / 2; Object.assign(k, { left: -a, right: a, top: b, bottom: -b }); k.position.set(HR.x, 5, HR.z); k.lookAt(HR.x, 0, HR.z); k.updateProjectionMatrix(); saydamYaz(); kesikYaz(); r.render(s, k); haritaUst();
  }
  const cizHat = (x, l) => { let ilk = true; x.beginPath(); for (const q of l) { if (q.H === null && q.Hg == null) { ilk = true; continue; } const [a, b] = hPx(q.x, q.z); if (ilk) x.moveTo(a, b); else x.lineTo(a, b); ilk = false; } };
  const elmas = (x, [a, b], r, dolu, ren = '#E8491D') => { x.beginPath(); x.moveTo(a, b - r); x.lineTo(a + r, b); x.lineTo(a, b + r); x.lineTo(a - r, b); x.closePath(); x.fillStyle = dolu ? ren : '#F1EFE9'; x.fill(); x.lineWidth = 2; x.strokeStyle = dolu ? '#121413' : ren; x.stroke(); };
  function haritaUst() {
    const W = haritaBoy.x, Y = haritaBoy.y, x = boyEt(hUst, W, Y), mono = MONO(), MUR = '#121413', KAG = '#F1EFE9'; if (IZ.acik) etiketCiz(x, W, Y, hPx, () => true, true);
    if (c.model && !hEl.classList.contains('tam')) {      // 3B kameranın baktığı yer ve yön
      const h = sahneHam(controls.target), k = sahneHam(camera.position), y = Math.atan2(h.z - k.z, h.x - k.x); x.save(); x.translate(...hPx(h.x, h.z)); x.rotate(y); x.beginPath(); x.moveTo(13, 0); x.lineTo(-8, -7); x.lineTo(-4, 0); x.lineTo(-8, 7); x.closePath(); x.fillStyle = 'rgba(18,20,19,.82)'; x.fill(); x.lineWidth = 1.5; x.strokeStyle = KAG; x.stroke(); x.restore();
    }
    const n = D.arac ? D.dugum : [], kare = (q, ic, dis) => { const [a, b] = hPx(q.x, q.z); x.fillStyle = ic; x.fillRect(a - 5, b - 5, 10, 10); x.strokeStyle = dis; x.lineWidth = 2; x.strokeRect(a - 5, b - 5, 10, 10); return [a, b]; };
    if (aile() !== 'nokta' && n.length > 1) { const s = D.durum === 'hesap' ? null : D.sonuc; if (aile() === 'hat') { cizHat(x, n); x.setLineDash([4, 4]); x.lineWidth = 1.25; x.strokeStyle = MUR; x.stroke(); x.setLineDash([]); } cizHat(x, s?.p?.ornekler || (aile() === 'cokgen' && n.length > 2 ? [...n, n[0]] : n)); x.lineWidth = 5; x.strokeStyle = KAG; x.stroke(); x.lineWidth = 2.5; x.strokeStyle = MUR; x.stroke(); }
    x.font = '600 12px ' + mono; x.textAlign = 'left'; x.textBaseline = 'middle'; n.forEach((d, i) => { const [a, b] = kare(d, MUR, KAG); if (n.length < 2) return; const t = harf(i), w = x.measureText(t).width + 8; x.fillStyle = MUR; x.fillRect(a - w / 2, b - 27, w, 18); x.fillStyle = KAG; x.fillText(t, a - w / 2 + 4, b - 17); });
    for (const q of isaretci) if (q && q.H != null) kare(q, KAG, '#E8491D');
    KS.l.forEach((q, i) => { if (i !== KS.i) elmas(x, hPx(q.x, q.z), 5, false); }); if (KS.l[KS.i]) elmas(x, hPx(KS.l[KS.i].x, KS.l[KS.i].z), 9, true); for (const q of ozelNokta()) elmas(x, hPx(q.x, q.z), 7, true, q.renk || '#3B7BB5');
    const u = [1, 2, 5].flatMap((k) => [1, 10, 100, 1000].map((t) => k * t)).filter((k) => k / HR.ol <= W * .34).sort((a, b) => b - a)[0] || 1, p = u / HR.ol, sx = 14, sy = Y - 14; x.fillStyle = 'rgba(241,239,233,.92)'; x.fillRect(sx - 7, sy - 24, Math.max(p, 44) + 14, 32); x.strokeStyle = MUR; x.lineWidth = 1.5; x.beginPath(); x.moveTo(sx, sy - 5); x.lineTo(sx, sy); x.lineTo(sx + p, sy); x.lineTo(sx + p, sy - 5); x.stroke(); x.font = '500 11px ' + mono; x.fillStyle = MUR; x.fillText(u >= 1000 ? u / 1000 + ' km' : u + ' m', sx, sy - 14);
    const kx = W - 20, ky = Y - 36, K = T('inc.yonler').split(' ')[0]; x.beginPath(); x.moveTo(kx, ky - 15); x.lineTo(kx + 6, ky + 4); x.lineTo(kx, ky); x.lineTo(kx - 6, ky + 4); x.closePath(); x.fill(); x.strokeStyle = KAG; x.lineWidth = 1; x.stroke(); x.textAlign = 'center'; x.font = '600 11px ' + mono; x.lineWidth = 3; x.strokeText(K, kx, ky + 15); x.fillText(K, kx, ky + 15);
  }
  /* Kaydırma, yakınlaştırma, dokunmatik kıstırma, klavye. Tıklama 3B'deki tıklamayla aynı işi yapar. */
  if (DEM) {
    const par = new Map(); let bas2 = null, son2 = null; const yer = (e) => { const r = hTuval.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const buyut = (k, px, py) => { const q = hHam(px, py); HR.oto = false; HR.ol *= k; hSinir(); HR.x = q.x - (px - haritaBoy.x / 2) * HR.ol; HR.z = q.z - (py - haritaBoy.y / 2) * HR.ol; hSinir(); HR.kirli = true; }, orta = (k) => buyut(k, haritaBoy.x / 2, haritaBoy.y / 2);
    hTuval.addEventListener('pointerdown', (e) => { if (e.button) return; par.set(e.pointerId, yer(e)); hTuval.setPointerCapture(e.pointerId); bas2 = par.size === 1 ? yer(e) : null; son2 = null; });
    hTuval.addEventListener('pointermove', (e) => {
      const o = par.get(e.pointerId); if (!o) return; const y = yer(e);
      if (par.size === 2) { par.set(e.pointerId, y); const [a, b] = [...par.values()], u = Math.hypot(a[0] - b[0], a[1] - b[1]); if (son2) buyut(son2 / u, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); son2 = u; return; }
      if (bas2 && Math.hypot(y[0] - bas2[0], y[1] - bas2[1]) < 5) return; bas2 = null; HR.oto = false; par.set(e.pointerId, y); HR.x -= (y[0] - o[0]) * HR.ol; HR.z -= (y[1] - o[1]) * HR.ol; hSinir(); HR.kirli = true;
    });
    const birak = (e) => { const b = bas2; par.delete(e.pointerId); bas2 = null; son2 = null; if (e.type === 'pointerup' && b && !par.size) inceleHarita(...b, e.pointerType === 'touch'); }; hTuval.addEventListener('pointerup', birak); hTuval.addEventListener('pointercancel', birak);
    hTuval.addEventListener('wheel', (e) => { e.preventDefault(); buyut(Math.exp(Math.sign(e.deltaY) * Math.min(.35, Math.abs(e.deltaY) * .0022)), ...yer(e)); }, { passive: false });
    $('#h-arti').onclick = () => orta(.6); $('#h-eksi').onclick = () => orta(1.65); $('#h-tum').onclick = haritaSigdir; $('#h-kapat').onclick = () => { haritaAc(false); $('#k-harita').focus(); }; $('#k-harita').onclick = $('#i-harita').onclick = () => haritaAc();
    hTuval.addEventListener('keydown', (e) => {
      const a = 60 * HR.ol, k = { ArrowLeft: [-a, 0], ArrowRight: [a, 0], ArrowUp: [0, -a], ArrowDown: [0, a] }[e.key];
      if (k) haritaGit(HR.x + k[0], HR.z + k[1]); else if (e.key === '+' || e.key === '=') orta(.8); else if (e.key === '-') orta(1.25); else if (e.key === 'Home') haritaSigdir(); else if (e.key === 'Enter') inceleHarita(haritaBoy.x / 2, haritaBoy.y / 2); else return; e.preventDefault();
    });
    new ResizeObserver(() => { if (HR.acik) haritaBoyut(); }).observe(hEl);
    $('#z-golge').onchange = (e) => { ZG.golge = +e.target.value; zeminYaz(); }; $('#z-renk').onchange = (e) => { ZG.renk = e.target.checked; zeminYaz(); }; $('#z-sifir').onclick = () => { Object.assign(ZG, { golge: 1, renk: false }); $('#z-golge').value = '1'; $('#z-renk').checked = false; zeminYaz(); };
  }
  /** Nokta 3B'nin panel ve kartlarca örtülmeyen bölümünde mi? */
  function acikta(q) { const p = yer3()(q.x, q.z, q.H), [W, Y] = acikAlan || [ekran.x, ekran.y], x = ekran.x / 2 - kayma[0], y = ekran.y / 2 - kayma[1]; return !!p && Math.abs(p[0] - x) < W / 2 - 30 && Math.abs(p[1] - y) < Y / 2 - 30; }
  function inceleHarita(px, py, dokun) {
    const q = hHam(px, py), d = noktaOku(paket, q.x, q.z), tol = dokun ? 24 : 12, iz = IZ.acik && IZ.tumu;
    if (D.arac) { if (d.Hy === null) c.duyur(T('inc.u.yok')); else noktaEkle(dugumTamamla({ x: q.x, z: q.z, Hg: tepeKot(q.x, q.z) ?? d.Hy })); return; }
    if (iz) { const s = egriBul(hPx, px, py, tol, () => true); if (s) { egriSec(s); return; } } if (KT && katmanNokta(d, tol * HR.ol)) return; if (iz) egriSec(null, d);
  }

  /* ---------- KESİT ↔ İZOHİPS ---------- */
  /* Seçili kotun kesitteki BÜTÜN geçişleri. Su hücresindeki geçiş alınmaz (izohips de suda çizilmez). */
  function kesYenile() { KS.l = graf && IZ.acik && IZ.cizilen !== null && paket && kk().sonuc?.tur === 'dem' ? O.kesisimler(graf.p, IZ.cizilen).filter((q) => paket.izgara.maske[hucreNo(q.x, q.z)] !== 2) : []; KS.i = -1; kesCiz(); kesIm(); HR.kirli = true; c.kirlet(); if (KS.bekle && KS.l.length) { const b = KS.bekle, u = (q) => (q.x - b.x) ** 2 + (q.z - b.z) ** 2; KS.bekle = null; kesSec(KS.l.reduce((e, q, i) => (u(q) < u(KS.l[e]) ? i : e), 0), false); setTimeout(() => { const q = KS.l[KS.i]; if (q && !acikta(q)) odakla(D.dugum); }, 60); } }
  function kesSec(i, oku = true) {
    if (!KS.l.length) return; KS.i = (i + KS.l.length) % KS.l.length; const q = KS.l[KS.i]; IZ.capa = { x: q.x, z: q.z }; IZ.parca = yakinParca(IZ.secili, q); izCiz(); izBilgi(); kesCiz(); kesIm(); if (HR.acik && !haritada(q.x, q.z)) haritaGit(q.x, q.z); HR.kirli = true; c.kirlet();
    if (oku) c.duyur(T('inc.kes.sec', { i: KS.i + 1, n: KS.l.length, d: mt(q.d), k: kt(q.H) }));
  }
  let kesDom = []; const ozelNokta = () => KT?.noktalar?.() || [];
  function kesIm() { kesDom.forEach((b) => b.remove()); kesDom = [...KS.l.slice(0, 60).map((q, i) => [q, i === KS.i ? 'sec' : '', null]), ...ozelNokta().map((q) => [q, 'ozel', q.ad])].map(([q, s, ad]) => { const b = el('span', { class: 'inc-elmas ' + s, 'aria-hidden': 'true', style: q.renk ? '--c:' + q.renk : null }, ad ? el('span', {}, ad) : null); b.q = q; return b; }); imler.append(...kesDom); }
  /** Seçili kotun yazısı grafikte boş yere konur: sağdan sola, çizginin üstü ve altı denenir; kesit çizgisine ve kesişim imlerine değmeyen ilk yer alınır. */
  function kotYeri(yazi, y) {
    const { p, X, Y, h: [ust, alt] } = graf, en = 6.7 * yazi.length + 6, x1 = X(0), x2 = X(p.toplam); if (graf.sutW !== graf.W) {          // her piksel sütununda kesitin en üst ve en alt yeri
      const n = Math.ceil(graf.W) + 1, s = graf.sut = new Float32Array(2 * n).map((_, i) => (i % 2 ? -1e9 : 1e9)), o = p.ornekler; graf.sutW = graf.W;
      for (let i = 1; i < o.length; i++) { if (o[i].H == null || o[i - 1].H == null) continue; const a = X(o[i - 1].d), b = X(o[i].d), ya = Y(o[i - 1].H), yb = Y(o[i].H); for (let c = Math.floor(a); c <= Math.ceil(b) && c < n; c++) { s[2 * c] = Math.min(s[2 * c], ya, yb); s[2 * c + 1] = Math.max(s[2 * c + 1], ya, yb); } }
    }
    const bos = (x, yy) => { if (yy - 10 < ust || yy > alt - 5) return false; for (let c = Math.floor(x - en); c <= x; c++) if (graf.sut[2 * c] < yy + 3 && graf.sut[2 * c + 1] > yy - 12) return false; return !KS.l.some((q) => { const a = X(q.d); return a > x - en - 9 && a < x + 9; }); };
    for (let x = x2 - 3; x - en >= x1; x -= 12) for (const yy of [y - 5, y + 13]) if (bos(x, yy)) return { x, y: yy };
    return { x: x2 - 3, y: y < ust + 16 ? y + 13 : y - 5 };
  }
  function kesCiz() {
    if (!graf?.g2) return; const { p, kut } = graf, k = IZ.acik && paket && kk().sonuc?.tur === 'dem' ? IZ.cizilen : null; graf.g2.replaceChildren(); kut.hidden = k === null; if (k === null) return;
    const y = graf.Y(k), [ust, alt] = graf.h, ic = y >= ust - .5 && y <= alt + .5, x1 = graf.X(0), x2 = graf.X(p.toplam), s = KS.l[KS.i];
    if (ic) graf.g2.append(sv('line', { x1, x2, y1: y, y2: y, stroke: '#FF6A3D', 'stroke-width': 1.25, 'stroke-dasharray': '6 4' }), sv('text', { ...kotYeri(kt(k), y), 'text-anchor': 'end', style: 'fill:#FF6A3D;paint-order:stroke;stroke:#0C0E0D;stroke-width:3px' }, kt(k)), ...KS.l.map((q, i) => { const r = i === KS.i ? 8 : 5, a = graf.X(q.d); return sv('path', { d: `M${a},${y - r}L${a + r},${y}L${a},${y + r}L${a - r},${y}Z`, fill: i === KS.i ? '#E8491D' : '#0C0E0D', stroke: i === KS.i ? '#ECE9E1' : '#FF6A3D', 'stroke-width': 2 }); }));
    $('.kes-m', kut).textContent = !ic ? T('inc.kes.disi', { k: kt(k) }) : !KS.l.length ? T('inc.kes.yok', { k: kt(k) }) : s ? T('inc.kes.sec', { i: KS.i + 1, n: KS.l.length, d: mt(s.d), k: kt(k) }) : T('inc.kes.say', { n: KS.l.length, k: kt(k) }); $$('button', kut).forEach((b) => { b.disabled = !KS.l.length || (b.dataset.k === 'odak' && !s); });
  }
  /** Kesitte seçilen örnek: gerçek kotu ve en yakın izohips ayrı yazılır. Nokta, ancak "yakala" istenirse eğriye taşınır. */
  const enYakinKat = (h) => IZ.katlar?.reduce((p, k) => (Math.abs(k - h) < Math.abs(p - h) ? k : p), IZ.katlar[0]), okunan = () => { const l = isaretci.map((v, i) => [v, i]).filter(([v]) => v && v.H != null); return l.find(([, i]) => i === graf?.son) || l[0]; };
  function yakala() {
    const o = okunan(); if (!o || !IZ.katlar?.length) return; const [q, no] = o, k = enYakinKat(q.H); izTurDur(); kotSec(k, { capa: { x: q.x, z: q.z } }); if (!KS.l.length) { c.duyur(T('inc.kes.yok', { k: kt(k) })); return; }
    const i = KS.l.reduce((b, v, j) => (Math.abs(v.d - q.d) < Math.abs(KS.l[b].d - q.d) ? j : b), 0); isaretciKoy(no, KS.l[i].d); kesSec(i);
  }
  const kesKutu = () => el('div', { class: 'inc-kes', role: 'group', 'aria-label': T('inc.kes'), hidden: true, onkeydown: (e) => { const y = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (y) { e.preventDefault(); kesSec(KS.i < 0 ? (y > 0 ? 0 : -1) : KS.i + y); } } },
    el('button', { type: 'button', 'data-k': 'geri', 'aria-label': T('inc.kes.geri'), title: T('inc.kes.geri'), onclick: () => kesSec(KS.i < 0 ? -1 : KS.i - 1) }, '‹'), el('span', { class: 'kes-m' }), el('button', { type: 'button', 'data-k': 'ileri', 'aria-label': T('inc.kes.ileri'), title: T('inc.kes.ileri'), onclick: () => kesSec(KS.i < 0 ? 0 : KS.i + 1) }, '›'),
    el('button', { type: 'button', 'data-k': 'odak', onclick: () => { const q = KS.l[KS.i]; if (q) { git3(q.x, q.z, c.boyut * .16); if (HR.acik) haritaGit(q.x, q.z); } } }, T('inc.o.odak')));
  /** Kamerayı bir yere götürür: bakış yönü korunur, eğim okunur aralıkta tutulur. */
  function git3(x, z, genis) { turDurdur(); donme(false); const s = new THREE.Spherical().setFromVector3(bagil()); kadraj({ x, z, genis, yon: (-s.theta * 180 / Math.PI + 360) % 360, egim: Math.min(65, Math.max(30, 90 - s.phi * 180 / Math.PI)) }); }

  /* ---------- SAHA KATMANLARI: "Bu sahada incele" ---------- */
  /* Liste paketten kurulur: pakete yeni giren katman kod değişmeden görünür. Türü verisinden anlaşılır:
     siniflar varsa sınıflı, yoksa sürekli değer; akisyonu altlığı olan akis seçilebilir çizgi ağıdır. Altlıklar listelenmez. */
  const ALTLIK = new Set(['akisyonu', 'golkot', 'model3b']), sahaEl = $('#inc-saha');
  const RAMPA = { ardisik: [[0, 0x1b2a41], [.3, 0x2f6f7e], [.6, 0x8fb98b], [.82, 0xe3d38a], [1, 0xfbf3d0]], derin: [[0, 0xcfe6f2], [.35, 0x7fb6d8], [.7, 0x2f6fa8], [1, 0x0c2f5a]], iraksak: [[0, 0x2c5f8a], [.25, 0x9cc0d4], [.5, 0xf1efe9], [.75, 0xe6a27c], [1, 0xa83a1c]] };
  const rgb = (n) => [n >> 16 & 255, n >> 8 & 255, n & 255], onalti = (s) => parseInt(s.slice(1), 16), rampaRenk = (r, t) => { let i = 1; while (i < r.length - 1 && r[i][0] < t) i++; const [a, p] = r[i - 1], [b, q] = r[i], u = Math.min(1, Math.max(0, (t - a) / (b - a))), x = rgb(p), y = rgb(q); return x.map((v, k) => Math.round(v + (y[k] - v) * u)); };
  const adi = (e) => (e.ad[0] === '_' ? T('inc.l.' + e.ad.slice(1)) : iki(e.o)), sure = (dk) => T('inc.l.sure', { s: Math.floor(dk / 60), d: String(Math.round(dk % 60)).padStart(2, '0') });
  const degerYaz = (o, v) => (o.birim === 'dk' ? sure(v) : brm(v, Math.abs(v) < 1 ? (o.olcek < .002 ? 4 : 2) : 1, o.birim));
  function katmanListe() {
    const { katmanlar: k, hatlar, senaryo, ozet } = J(), s = []; if (senaryo?.gol) s.push({ ad: 'gol', tur: 'gol', o: senaryo.gol }); for (const [ad, o] of Object.entries(hatlar || {})) s.push({ ad: 'hat-' + ad, tur: 'hat', o });
    for (const [ad, o] of Object.entries(k)) if (!ALTLIK.has(ad)) s.push({ ad, tur: ad === 'akis' && k.akisyonu ? 'akis' : o.siniflar ? 'sinif' : 'deger', o });
    const { w, h } = paket.izgara, ort = { w, h, adim: 1, nodata: 0, birim: '', yontem: ozet.yontem, sinir: ozet.sinir, parametre: { hucre_m: ozet.hucre_m } };
    s.push({ ad: '_egim', tur: 'sinif', o: { ...ort, siniflar: ozet.egim.siniflar.map((q, i) => ({ ...q, deger: i + 1, tr: `${q.alt}–${q.ust}°`, en: `${q.alt}–${q.ust}°` })) } }, { ad: '_baki', tur: 'sinif', o: { ...ort, siniflar: [...ozet.baki.yonler.map((q, i) => ({ ...q, deger: i + 1 })), { deger: 9, tr: `Düz (< ${ozet.baki.duzEsik_derece}°)`, en: `Flat (< ${ozet.baki.duzEsik_derece}°)`, renk: '#78787d', yuzde: ozet.baki.duz_yuzde }] } }); return s;
  }
  /** Eğim ve bakı sınıfları ölçümle aynı Horn ızgarasından; sınıf sınırlarında alt değer dâhildir. */
  async function turevSinif(ad) {
    const { egim, baki } = await egimBakiAl(paket), s = new Uint8Array(egim.length), { siniflar } = J().ozet.egim, duz = J().ozet.baki.duzEsik_derece;
    for (let i = 0; i < s.length; i++) { const e = egim[i]; if (e !== e || (paket.izgara.maske[i] !== 1)) continue; if (ad === '_egim') { let k = siniflar.length - 1; while (k && e < siniflar[k].alt) k--; s[i] = k + 1; } else s[i] = e < duz ? 9 : O.yonSinifi(baki[i]) + 1; } return s;
  }
  function aralikBul(o, d) {      // gösterim aralığı pakette yoksa geçerli değerlerin %2–%98'i
    const g = o.parametre?.gosterim; if (g) return [g.min, g.maks]; const v = []; for (let i = 0; i < d.length; i += Math.max(1, Math.floor(d.length / 4e5))) if (d[i] !== o.nodata) v.push(d[i]); v.sort((a, b) => a - b); if (!v.length) return [0, 1]; const f = (p) => o.ofset + o.olcek * v[Math.min(v.length - 1, Math.floor(p * v.length))]; return f(.02) < f(.98) ? [f(.02), f(.98)] : [f(0), f(1) + o.olcek];
  }
  const sekiz = (o, d, [a, b]) => { const s = new Uint8Array(d.length), k = 254 / (b - a); for (let i = 0; i < d.length; i++) if (d[i] !== o.nodata) s[i] = 1 + Math.round(Math.min(254, Math.max(0, (o.ofset + o.olcek * d[i] - a) * k))); return s; };
  const r8 = (d, o) => doku(d, o.w, o.h, THREE.RedFormat, THREE.UnsignedByteType);
  function lutYaz() {
    const t = U.tL.value, d = t.image.data; d.fill(0); if (KT.tur === 'sinif') for (const s of KT.o.siniflar) d.set([...rgb(onalti(s.renk)), KT.sinif === null || KT.sinif === s.deger ? 255 : 0], s.deger * 4); else for (let i = 1; i < 256; i++) d.set([...rampaRenk(RAMPA[KT.rampa], (i - 1) / 254), 255], i * 4); t.needsUpdate = true; HR.kirli = true; c.kirlet();
  }
  const tarihli = () => (KT?.o.parametre?.gun ? katmanListe().find((e) => e.ad !== KT.ad && e.o.parametre?.gun && e.o.birim === KT.o.birim && e.o.w === KT.o.w) : null);
  async function katmanSec(ad) {
    const ayni = KT?.ad === ad; katmanKapat(); if (ad && !ayni && paket) {
      const e = katmanListe().find((q) => q.ad === ad), bu = KT = { ...e, sinif: null, saydam: .8, nokta: null, rampa: e.o.parametre?.gosterim?.tur === 'ıraksak' ? 'iraksak' : ad === 'cukur' ? 'derin' : 'ardisik' }; gpuKur(); hizala(); if (D.arac && e.tur === 'hat') aracSec(null);
      if (e.tur === 'sinif' || e.tur === 'deger') {
        const d = ad[0] === '_' ? await turevSinif(ad) : paket.katman(ad); if (KT !== bu) return; bu.veri = d; if (e.tur === 'deger') bu.aralik = aralikBul(e.o, d); dokuDegis('tK', r8(e.tur === 'sinif' ? d : sekiz(e.o, d, bu.aralik), e.o)); U.uKt.value.set(e.o.w, e.o.h, e.o.adim || 1, 1); U.uKa.value = bu.saydam; lutYaz(); ortuKur();
        if (ad === 'gorunurluk' && e.o.parametre?.bakis) { const b = e.o.parametre.bakis; bu.noktalar = () => [{ x: b.x, z: b.z, H: b.kot, ad: T('inc.l.goz'), renk: '#D9822B' }]; }
      } else if (e.tur === 'akis') akisCiz(); else if (e.tur === 'hat') hatAc(); else if (e.tur === 'gol') golKur();
    }
    katmanListesi(); kesIm(); HR.kirli = true; c.kirlet(); if (KT) c.duyur(adi(KT));
  }
  function katmanKapat() {
    if (!KT) return; const k = KT; KT = null; if (U) { U.uKt.value.w = 0; U.uSec.value = 0; U.uGol.value = -1e6; } bolmeKur(); for (const ad of ['akis', 'hat', 'basamak']) hatKoy(ad, null); if (k.su) { egri3.remove(k.su); k.su.geometry.dispose(); k.su.material.dispose(); } if (HK) { HK = null; isaretci = [null, null]; kartYaz(); } ortuKur(); kesIm();
  }
  /** Tıklanan yerde açık katman ne diyor? true: tıklama katmana aittir. */
  function katmanNokta(d, tol) {
    if (KT.tur === 'akis') { const i = akisBul(d.x, d.z, tol); if (i >= 0) { akisSec(i); return true; } if (IZ.acik) return false; c.duyur(T('inc.l.akistikla')); return true; }
    if (!KT.veri) return false; const { o } = KT, g = paket.izgara, a = o.adim || 1, k = Math.floor((Math.round((d.x - g.x0) / g.dx)) / a), r = Math.floor((Math.round((d.z - g.z0) / g.dz)) / a), ham = k < 0 || r < 0 || k >= o.w || r >= o.h ? o.nodata : KT.veri[r * o.w + k], s = KT.tur === 'sinif' && o.siniflar.find((q) => q.deger === ham);
    KT.nokta = { x: d.x, z: d.z, H: d.Hy, m: s ? iki(s) : KT.tur === 'deger' && ham !== o.nodata ? degerYaz(o, o.ofset + o.olcek * ham) : T('inc.veriyok') }; const once = KT.onceki ??= KT.noktalar || (() => []); KT.noktalar = () => [...once(), KT.nokta].filter((q) => q.H != null); katmanBilgi(true); kesIm(); HR.kirli = true; c.kirlet(); return true;
  }

  /* Akış yolları: hücreler akış yönüyle çizgiye bağlanır. Eksik katkı alanlı kollar kesiklidir; seçilen kolun yalnız üst alanı boyanır. */
  let yonT = null; const akisYon = () => { const k = J().katmanlar.akisyonu; return (yonT ||= { v: paket.katman('akisyonu'), dr: k.parametre.satirFarki, dc: k.parametre.sutunFarki, yok: k.nodata }); };
  function akisCiz() {
    const a = paket.katman('akis'), { v, dr, dc, yok } = akisYon(), g = paket.izgara, n = a.length, ust = new Uint8Array(n), gec = new Uint8Array(n), sn = Object.fromEntries(KT.o.siniflar.map((s) => [s.deger, s])), eksi = KT.o.parametre.eksikKod || 10, sonra = (i) => { const k = v[i]; if (k === yok) return -1; const r = Math.floor(i / g.w) + dr[k], s = i % g.w + dc[k]; return r < 0 || s < 0 || r >= g.h || s >= g.w ? -1 : r * g.w + s; }, l = [];
    for (let i = 0; i < n; i++) if (a[i]) { const j = sonra(i); if (j >= 0 && a[j]) ust[j] = Math.min(255, ust[j] + 1); }
    const yuru = (i0) => { const x = [], H = [], kod = []; let i = i0; for (;;) { x.push(g.x0 + (i % g.w) * g.dx, g.z0 + Math.floor(i / g.w) * g.dz); H.push(g.H[i]); if (gec[i] || !a[i]) break; gec[i] = 1; kod.push(a[i]); const j = sonra(i); if (j < 0 || !g.maske[j]) break; i = j; } if (H.length > 1) l.push({ n: x, H, kod, d: 0 }); };
    for (let i = 0; i < n; i++) if (a[i] && !ust[i]) yuru(i); for (let i = 0; i < n; i++) if (a[i] && !gec[i]) yuru(i);
    const renk = (p, k, r, o) => { const z = p.kod[k] ?? p.kod.at(-1), s = sn[z], acik = KT.sinif === null || KT.sinif === z, dizin = z >= eksi ? z - eksi : z, b = acik && s ? rgb(onalti(s.renk)).map((q) => q / 255) : [.55, .56, .54], u = Math.hypot(p.n[2 * k + 2] - p.n[2 * k], p.n[2 * k + 3] - p.n[2 * k + 1]); if (!k) p.d = 0; r.set([...b, acik ? .55 + .5 * dizin : .4, p.d, p.d + u, z >= eksi ? 1 : 0], o); p.d += u; };
    hatKoy('akis', l, { px: 2, kilif: .8, alfa: 1 }, { px: 2, kilif: .5, kilifRenk: 0xf1efe9, alfa: 1 }, 8, renk); kesikYaz();
  }
  /* Kesik boyu yerde metredir; ekranda yaklaşık 7 piksel kalacak biçimde ikişer kat basamakla seçilir. */
  function kesikYaz() { const e = grupHat.akis; if (!e) return; const mpp = 2 * bagil().length() * Math.tan(camera.fov * Math.PI / 360) / Math.max(1, ekran.y), b = (m) => 2 ** Math.round(Math.log2(7 * m)); malzeme('akis', (m, g) => { m.material.uniforms.uKm.value = b(g === 3 ? mpp : HR.ol); }); }
  function akisBul(x, z, tol) { const a = paket.katman('akis'), g = paket.izgara, r = Math.min(60, Math.max(2, Math.ceil(tol / g.dx))), k0 = Math.round((x - g.x0) / g.dx), r0 = Math.round((z - g.z0) / g.dz); let en = Infinity, s = -1; for (let b = -r; b <= r; b++) for (let q = -r; q <= r; q++) { const c_ = k0 + q, y = r0 + b, d = q * q + b * b; if (d > r * r || c_ < 0 || y < 0 || c_ >= g.w || y >= g.h) continue; const i = y * g.w + c_; if (a[i] && (KT.sinif === null || a[i] === KT.sinif) && d < en) { en = d; s = i; } } return s; }
  function ustAlan(i0) {
    const { v, dr, dc } = akisYon(), g = paket.izgara, m = new Uint8Array(v.length), y = [i0]; let n = 1; m[i0] = 255;
    while (y.length) { const i = y.pop(), r = Math.floor(i / g.w), k = i % g.w; for (let q = 0; q < 8; q++) { const a = r - dr[q], b = k - dc[q]; if (a < 0 || b < 0 || a >= g.h || b >= g.w) continue; const j = a * g.w + b; if (!m[j] && v[j] === q) { m[j] = 255; n++; y.push(j); } } }
    return { m, n };
  }
  function akisSec(i) {
    const g = paket.izgara, { m, n } = ustAlan(i), kod = paket.katman('akis')[i], e = KT.o.parametre.eksikKod || 10, q = { x: g.x0 + (i % g.w) * g.dx, z: g.z0 + Math.floor(i / g.w) * g.dz, H: g.H[i] }; dokuDegis('tM', doku(m, g.w, g.h, THREE.RedFormat, THREE.UnsignedByteType)); U.uSec.value = 1; KT.kol = { alan: n * g.dx * g.dz, dizin: kod >= e ? kod - e : kod, eksik: kod >= e }; KT.noktalar = () => [q]; ortuKur(); katmanBilgi(true); kesIm();
  }

  /* Ana kol: boyuna kesit ve pencere boyunca en büyük düşüm. Kamera ancak istenirse gider. */
  async function hatAc() {
    const bu = KT, { o } = bu, n = new Float32Array(o.nokta.flat()), H = o.nokta.map(([x, z]) => paket.yuzey.kot(x, z)); for (let i = 1; i < H.length; i++) H[i] ??= H[i - 1]; for (let i = H.length - 2; i >= 0; i--) H[i] ??= H[i + 1]; bu.H = H; hatKoy('hat', [{ n, H }], { renk: 0x7fc4e8, px: 3.2, kilif: 1 }, { renk: 0x1f6fa8, px: 3, kilif: 1, kilifRenk: 0xf1efe9 }, 14); bu.pencere = o.basamak?.length ? Math.min(2, o.basamak.length - 1) : -1; basamakCiz();
    try { const y = await yuzeyHazir(), l = [...o.nokta], bos = (a, b) => paket.yuzey.kot(...a) === null || paket.yuzey.kot((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) === null; while (l.length > 2 && bos(l.at(-1), l.at(-2))) l.pop(); while (l.length > 2 && bos(l[0], l[1])) l.shift();      // veri sınırına taşan uç parçalar
      const p = await calistir('profil', { ...await kesitYuzeyi(y.surum), hat: l }); if (KT !== bu) return; HK = { durum: p.gecerliOran < 1 ? 'kismi' : 'hazir', sonuc: { arac: 'hat', ...y, o, n: [], p: { ...p, dugumler: [0, p.toplam] } } }; isaretci = [null, null]; kartYaz(true); kesYenile(); } catch (e) { if (paket) console.error(e); }
  }
  function basamakCiz() {
    const b = KT?.o.basamak?.[KT.pencere]; if (!b) return; const p = KT.o.nokta, n = [], H = []; let u = 0; for (let i = 0; i < p.length; i++) { if (i) u += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); if (u >= b.bas_m - .6 && u <= b.bas_m + b.pencere_m + .6) { n.push(...p[i]); H.push(KT.H[i]); } }
    hatKoy('basamak', n.length > 2 ? [{ n, H }] : null, { renk: 0xff6a3d, px: 6.5, kilif: 1.2 }, { renk: TURUNCU, px: 6, kilif: 1, kilifRenk: 0xf1efe9 }, 15); KT.noktalar = () => [{ x: b.x, z: b.z, H: paket.yuzey.kot(b.x, b.z) ?? b.ustKot, ad: T('inc.l.basamakno', { p: b.pencere_m }), renk: '#E8491D' }]; kesIm(); bantCiz();
  }
  function bantCiz() { if (!graf?.g3) return; graf.g3.replaceChildren(); const b = !D.arac && HK && KT?.o.basamak?.[KT.pencere]; if (!b) return; const [ust, alt] = graf.h, x = graf.X(b.bas_m); graf.g3.append(sv('rect', { x, y: ust, width: Math.max(3, graf.X(b.bas_m + b.pencere_m) - x), height: alt - ust, fill: 'rgba(232,73,29,.34)' })); }

  /* Göl senaryosu: golkot ≤ kot hücreleri; su yüzeyi senaryo düzleminde çizilir. Sayılar paketteki eğriden, ara değer üretilmez. */
  function golKur() {
    const g = paket.izgara, k = J().katmanlar.golkot, d = paket.katman('golkot'), f = new Float32Array(d.length), { duzlem: q, egri } = KT.o; let a = g.w, b = g.h, e = 0, h = 0; for (let i = 0; i < d.length; i++) { f[i] = d[i] === k.nodata ? 1e6 : k.ofset + k.olcek * d[i]; if (d[i] !== k.nodata || g.maske[i] === 2) { const x = i % g.w, y = Math.floor(i / g.w); if (x < a) a = x; if (x > e) e = x; if (y < b) b = y; if (y > h) h = y; } }
    dokuDegis('tG', doku(f, g.w, g.h, THREE.RedFormat, THREE.FloatType)); const X = [g.x0 + (a - .5) * g.dx, g.x0 + (e + .5) * g.dx], Z = [g.z0 + (b - .5) * g.dz, g.z0 + (h + .5) * g.dz], s = new THREE.BufferGeometry(); s.setAttribute('position', new THREE.BufferAttribute(new Float32Array([X[0], 0, Z[0], X[1], 0, Z[0], X[1], 0, Z[1], X[0], 0, Z[1]]), 3)); s.setIndex([0, 2, 1, 0, 3, 2]);
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, uniforms: { ...U, uBol: { value: 1e9 }, uQ: { value: new THREE.Vector4(q.a, q.b, q.xc, q.zc) }, uSu: { value: 0 } }, vertexShader: 'uniform vec4 uQ; uniform float uSu; varying vec2 vP; void main(){ vP = position.xz; vec4 v = modelViewMatrix*vec4(position.x,uSu+uQ.x*(position.x-uQ.z)+uQ.y*(position.z-uQ.w),position.z,1.); v.xyz *= .9985; gl_Position = projectionMatrix*v; }', fragmentShader: ZEMIN + 'void main(){ vec4 o = gol(vP); if(o.a < .01) discard; gl_FragColor = o; }' });
    KT.su = new THREE.Mesh(s, m); KT.su.frustumCulled = false; KT.su.renderOrder = 6; egri3.add(KT.su); KT.su.updateMatrixWorld(true); KT.no = 0; KT.noktalar = () => [{ x: KT.o.esik.x, z: KT.o.esik.z, H: KT.o.esik.kot + q.a * (KT.o.esik.x - q.xc) + q.b * (KT.o.esik.z - q.zc), ad: T('inc.gol.esik'), renk: '#E8491D' }]; golYaz(egri.kot.length > 1 ? Math.round((egri.kot.length - 1) / 2) : 0);
  }
  function golYaz(no) { const { egri } = KT.o; KT.no = Math.min(egri.kot.length - 1, Math.max(0, no)); const k = egri.kot[KT.no]; U.uGol.value = KT.no ? k + .004 : -1e5;      // sıfır artışta yalnız çekim günündeki su
    KT.su.material.uniforms.uSu.value = k; HR.kirli = true; c.kirlet(); }

  /* İki tarih (aynı birimli, tarihli iki katman): bölücünün solunda açık katman, sağında öteki; renk ölçeği ortaktır. */
  function bolmeKur(diger) {
    for (const b of $$('.inc-bol')) b.remove(); if (!KT || !diger) { if (KT?.bol) { KT.bol = null; KT.aralik = aralikBul(KT.o, KT.veri); dokuDegis('tK', r8(sekiz(KT.o, KT.veri, KT.aralik), KT.o)); } bolmeYaz(); return; }
    const d = paket.katman(diger.ad), p = KT.aralik, q = aralikBul(diger.o, d), a = KT.aralik = [Math.min(p[0], q[0]), Math.max(p[1], q[1])]; dokuDegis('tK', r8(sekiz(KT.o, KT.veri, a), KT.o)); dokuDegis('tK2', r8(sekiz(diger.o, d, a), diger.o)); KT.bol = { e: diger, oran: .5 };
    for (const k of [host, hEl]) k.append(el('div', { class: 'inc-bol', 'aria-hidden': 'true' }, el('span', {}, iki(KT.o)), el('span', {}, iki(diger.o)))); bolmeYaz();
  }
  function bolmeYaz() {      // 3B'de oran açık alana göredir: bölücü panelin altında kalmaz
    if (!ortuMal) return; const b = KT?.bol, o = Math.min(devicePixelRatio, 2), W = ekran.x, A = acikAlan?.[0] ?? W, x0 = W / 2 - kayma[0] - A / 2, x = b ? x0 + A * b.oran : 1e9, y = b ? haritaBoy.x * b.oran : 1e9; ortuMal.uniforms.uBol.value = x * o; if (hr) hr.m.uniforms.uBol.value = y * o; $$('.inc-bol').forEach((n) => { n.style.left = (n.parentElement === hEl ? y : x) + 'px'; });
  }

  /* ---------- KATMAN PANELİ ---------- */
  const PAR = { yon: 0, aramaUzakligi_m: 'm', atlananYakinCevre_m: 'm', duzlukAcisi_derece: '°', hucre_m: 'm', yontem: 0, katkiAlaniEsigi_m2: 'm²', toplamUzunluk_km: 'km', eksikKatkiliUzunluk_km: 'km', enAzAlan_m2: 'm²', enAzDerinlik_m: 'm', kenarPayi_m: 'm', adet: 0, yaricap_m: 'm', gun: 0, adim_dk: 'dk', saatDilimi: 0, ortalama_dk: 'sure', ortanca_dk: 'sure', engelsizUfuk_dk: 'sure', hicGunesAlmayan_yuzde: '%', gozYuksekligi_m: 'm', hedefYuksekligi_m: 'm', enUzakGorunen_m: 'm', gorunen_ha: 'ha', enAzPay_yuzde: '%', gosterilen_yuzde: '%', tamAramaliHucre_yuzde: '%', uzunluk_m: 'm', suAlani_m2: 'm²', gozlemTarihi: 0, referansKot: 'kot' };
  const urunAd = (u) => (c.EN() ? u.replace('İHA fotogrametrisi', 'UAV photogrammetry') : u), parYaz = (o) => { const s = Object.entries(PAR).flatMap(([k, b]) => { const v = o.parametre?.[k] ?? (k in o && typeof o[k] !== 'object' ? o[k] : undefined); if (v === undefined || v === null || typeof v === 'object') return []; return [el('dt', {}, T('inc.par.' + k)), el('dd', {}, typeof v === 'string' ? (/^\d{4}-\d\d-\d\d$/.test(v) ? tarih(v) : v) : b === 'sure' ? sure(v) : b === 'kot' ? kt(v) : brm(v, Number.isInteger(v) ? 0 : Math.abs(v) < 1 ? 2 : 1, b === 'dk' ? T('inc.l.dk') : b || ''))]; }), d = o.parametre?.dogrulama; if (d) s.push(el('dt', {}, T('inc.par.dogruluk')), el('dd', {}, T('inc.par.dogrulukv', { p: brm(d.genelDogruluk_yuzde, 0, '%'), n: d.nokta }))); return s.length ? el('dl', { class: 'inc-sat' }, s) : null; };
  const tarih = (s) => new Date(s + 'T12:00:00Z').toLocaleDateString(c.LOC(), { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  const yontemKat = (o, ad, acik) => el('details', { class: 'inc-det', open: acik }, el('summary', {}, ad || T('inc.l.yontem')), el('div', { class: 'inc-metin' }, o.yontem ? el('p', {}, iki(o.yontem)) : null, parYaz(o), o.sinir ? el('p', {}, el('b', {}, T('inc.h.sinir') + ': '), iki(o.sinir)) : null));
  const dz = (...b) => el('div', { class: 'inc-dz' }, b), dgmK = (ad, f, on, oz = {}) => el('button', { type: 'button', class: on ? 'on' : null, 'aria-pressed': on === undefined ? null : String(!!on), onclick: f, ...oz }, ad), satirlar = (l) => el('dl', { class: 'inc-sat' }, l.flatMap(([a, b]) => [el('dt', {}, a), el('dd', {}, b)]));
  const ACIKLA = { gol: 'gol', hat: 'hat', akis: 'akis' }, acikla = (e) => { const k = ACIKLA[e.tur] || (e.ad[0] === '_' ? e.ad.slice(1) : e.ad), a = 'inc.lk.' + k, v = T(a); return v === a ? T(e.tur === 'sinif' ? 'inc.lk.sinif' : 'inc.lk.deger') : v; };
  function katmanListesi() {
    if (!DEM) return; if (!paket) { sahaEl.replaceChildren(el('li', {}, el('p', { class: 'inc-not' }, paketHata ? T('inc.i.yok', { r: paketNeden() }) : T('inc.kayit.bekle')))); return; }
    const odak = sahaEl.contains(document.activeElement) ? document.activeElement.dataset.ad : null;
    sahaEl.replaceChildren(...katmanListe().map((e) => { const on = KT?.ad === e.ad; return el('li', { class: on ? 'acik' : null }, el('button', { type: 'button', 'data-ad': e.ad, 'aria-expanded': String(on), onclick: () => katmanSec(e.ad) }, el('b', {}, adi(e)), el('small', {}, acikla(e))), on ? el('div', { class: 'inc-kat', id: 'inc-kat' }) : null); })); if (KT) { katmanBilgi(); yerlestir(); } if (odak) $(`[data-ad="${odak}"]`, sahaEl)?.focus({ preventScroll: true });
  }
  /** Açık katmanın denetimleri: lejant ve sınıf seçimi, saydamlık, seçim sonucu, yöntem, parametre, sınır. Metinler paketten. */
  function katmanBilgi(oku) {
    const k = $('#inc-kat'); if (!k || !KT) return; const { o, tur: t } = KT, s = [], odak = k.contains(document.activeElement) ? document.activeElement.dataset.f : null, acik = !!$('details[open]', k); let okuma = '';
    s.push(el('button', { type: 'button', class: 'inc-kucuk', 'data-f': 'doku', onclick: () => { const a = KT.ad; katmanSec(null); $(`[data-ad="${a}"]`, sahaEl)?.focus(); } }, T(KT.veri ? 'inc.l.doku' : 'inc.l.kapat')));
    if (t === 'sinif' || t === 'akis') {
      s.push(el('p', { class: 'inc-not' }, T('inc.l.sinifsec')), el('ul', { class: 'inc-lej' }, o.siniflar.map((q) => el('li', {}, el('button', { type: 'button', 'data-f': 's' + q.deger, 'aria-pressed': String(KT.sinif === q.deger), onclick: () => { KT.sinif = KT.sinif === q.deger ? null : q.deger; if (t === 'akis') akisCiz(); else lutYaz(); katmanBilgi(); } }, el('i', { class: q.eksik && t === 'akis' ? 'kesik' : null, style: 'background-color:' + q.renk }), el('span', {}, iki(q) + (q.eksik && t !== 'akis' ? ' · ' + T('inc.l.kesik') : '')), el('small', {}, q.yuzde != null ? brm(q.yuzde, 1, '%') : q.alan_ha != null ? (q.eksik ? '≥ ' : '') + brm(q.alan_ha, 1, 'ha') : ''))))));
      if (KT.ad === '_baki') s.push(el('p', { class: 'inc-not' }, T('inc.l.duzkural', { e: J().ozet.baki.duzEsik_derece })));
    } else if (t === 'deger') {
      const r = RAMPA[KT.rampa], a = KT.aralik || [0, 1], d2 = tarihli(); s.push(el('div', { class: 'inc-rampa', style: `background:linear-gradient(to right, ${r.map(([p, q]) => `rgb(${rgb(q)}) ${p * 100}%`).join(', ')})` }), el('p', { class: 'inc-uclar' }, el('span', {}, '≤ ' + degerYaz(o, a[0])), el('span', {}, '≥ ' + degerYaz(o, a[1]))));
      if (d2) { s.push(el('label', { class: 'inc-onay' }, el('input', { type: 'checkbox', checked: !!KT.bol, 'data-f': 'bol', onchange: (e) => { bolmeKur(e.target.checked ? d2 : null); HR.kirli = true; c.kirlet(); katmanBilgi(); } }), el('span', {}, T('inc.l.ikitarih')))); if (KT.bol) s.push(el('input', { type: 'range', min: 0, max: 100, value: KT.bol.oran * 100, 'data-f': 'oran', 'aria-label': T('inc.l.bolucu'), oninput: (e) => { KT.bol.oran = e.target.value / 100; bolmeYaz(); HR.kirli = true; c.kirlet(); } }), satirlar([KT, d2].map((e) => [iki(e.o), e.o.parametre.ortalama_dk != null ? T('inc.l.ort', { s: sure(e.o.parametre.ortalama_dk) }) : '']))); }
      const cl = KT.ad === 'cukur' && J().ozet.cukurlar; if (cl?.length) {
        const q = KT.cukur; s.push(el('label', { class: 'inc-alan' }, el('span', {}, T('inc.l.cukursec', { n: cl.length })), el('select', { 'data-f': 'cukur', onchange: (e) => cukurSec(cl[+e.target.value]) }, el('option', { value: -1 }, T('inc.l.cukurbos')), [...cl.keys()].sort((a_, b_) => cl[b_].derinlik - cl[a_].derinlik).map((i) => el('option', { value: i, selected: q === cl[i] }, T('inc.l.cukurad', { n: cl[i].no, d: brm(cl[i].derinlik, 1, 'm'), a: brm(cl[i].alan / 1e4, 2, 'ha') }))))));
        if (q) s.push(satirlar([[T('inc.l.derinlik'), brm(q.derinlik, 1, 'm')], [T('inc.l.calan'), alanYaz(q.alan)], [T('inc.gol.esik'), kt(q.esikKot)], [T('inc.l.taban'), kt(q.tabanKot)], [T('inc.l.supay'), pay(q.suPayi)]]), dz(dgmK(T('inc.l.esikegri'), async () => { if (!IZ.acik) await izAc(true); kotSec(q.esikKot, { capa: { x: q.x, z: q.z }, duyur: true }); izYaz(); }, undefined, { 'data-f': 'esik' }), dgmK(T('inc.i.kesit'), () => { const r_ = Math.sqrt(q.alan / Math.PI) * 1.9; if (D.arac !== 'profil') aracSec('profil'); degistir(() => { D.dugum = [-1, 1].map((y) => yuzDugum(q.x + y * r_, q.z)).filter(Boolean); D.bitti = false; }); }, undefined, { 'data-f': 'kesit' })));
      }
    } else if (t === 'hat') {
      const b = o.basamak || [], q = b[KT.pencere]; if (b.length) { s.push(el('p', { class: 'inc-ad' }, T('inc.l.pencere')), el('div', { class: 'inc-dz bes' }, b.map((p, i) => dgmK(brm(p.pencere_m, 0, 'm'), () => { KT.pencere = i; basamakCiz(); katmanBilgi(true); }, i === KT.pencere, { 'data-f': 'p' + i }))), satirlar([[T('inc.l.dusum'), brm(q.dusum_m, 1, 'm')], [T('inc.l.hamdusum'), brm(q.hamDusum_m, 1, 'm')], [T('inc.l.yeri'), brm(q.bas_m, 0, 'm')], [T('inc.l.ustalt'), kotS(q.ustKot) + ' → ' + kt(q.altKot)]]), el('p', { class: 'inc-not uyari' }, T('inc.l.selale')), dz(dgmK(T('inc.l.git'), () => { git3(q.x, q.z, Math.max(90, q.pencere_m * 4)); if (HR.acik) haritaGit(q.x, q.z, 320 / haritaBoy.x); }, undefined, { 'data-f': 'git' }))); okuma = T('inc.l.dusum') + ' ' + brm(q.dusum_m, 1, 'm'); }
    } else if (t === 'gol') {
      const { egri: e, esik } = o, n = e.kot.length - 1, i = KT.no, son = i >= n; s.push(el('div', { class: 'gun-saat' }, el('label', { for: 'gol-kot' }, T('inc.gol.duzey')), el('b', {}, kt(e.kot[i]))), el('div', { class: 'gun-satir' }, el('button', { type: 'button', 'data-f': 'geksi', 'aria-label': T('inc.gol.eksi'), onclick: () => { golYaz(KT.no - 1); katmanBilgi(true); } }, '−'), el('input', { type: 'range', id: 'gol-kot', 'data-f': 'gkot', min: 0, max: n, step: 1, value: i, 'aria-valuetext': kt(e.kot[i]), oninput: (q) => { golYaz(+q.target.value); golRakam(); } }), el('button', { type: 'button', 'data-f': 'garti', 'aria-label': T('inc.gol.arti'), onclick: () => { golYaz(KT.no + 1); katmanBilgi(true); } }, '+')), el('div', { id: 'gol-rakam' }), el('ul', { class: 'inc-lej duz' }, [['#1a5485', 'mevcut'], ['#5cbde6', 'yeni'], ['#d9b373', 'belirsiz']].map(([r, a]) => el('li', {}, el('i', { style: 'background-color:' + r }), el('span', {}, T('inc.gol.' + a))))), dz(dgmK(T('inc.gol.git'), () => { git3(esik.x, esik.z, 260); if (HR.acik) haritaGit(esik.x, esik.z, 300 / haritaBoy.x); }, undefined, { 'data-f': 'git' }), dgmK(T('inc.gol.cevre'), () => { golYaz(n); katmanBilgi(true); }, son, { 'data-f': 'esige' })), el('p', { class: 'inc-not uyari' }, T('inc.gol.batimetri'))); okuma = kt(e.kot[i]);
    }
    if (t === 'akis' && KT.kol) { const q = KT.kol, a = (q.eksik ? '≥ ' : '') + brm(q.alan / 1e4, 2, 'ha'); s.push(satirlar([[T('inc.l.ustalan'), a], [T('inc.l.dizin'), String(q.dizin)], [T('inc.l.katki'), T(q.eksik ? 'inc.l.eksik' : 'inc.l.tam')]])); okuma = T('inc.l.ustalan') + ' ' + a; } else if (t === 'akis') s.push(el('p', { class: 'inc-not' }, T('inc.l.akistikla')));
    if (KT.nokta) { s.push(satirlar([[T('inc.l.burada'), KT.nokta.m]])); okuma = KT.nokta.m; }
    if (KT.ad === 'gorunurluk' && o.parametre?.bakis) s.push(satirlar([[T('inc.l.goz'), iki(o.parametre.bakis)]]), dz(dgmK(T('inc.l.gozgit'), () => { const b = o.parametre.bakis; git3(b.x, b.z, c.boyut * .12); if (HR.acik) haritaGit(b.x, b.z); }, undefined, { 'data-f': 'goz' })));
    if (KT.veri) s.push(el('label', { class: 'inc-alan' }, el('span', {}, T('inc.i.saydam')), el('input', { type: 'range', min: 0, max: 85, value: Math.round(100 - KT.saydam * 100), 'data-f': 'saydam', oninput: (e) => { KT.saydam = U.uKa.value = 1 - e.target.value / 100; HR.kirli = true; c.kirlet(); } })));
    s.push(yontemKat(o, null, acik)); k.replaceChildren(...s); if (t === 'gol') golRakam(); if (odak) $(`[data-f="${odak}"]`, k)?.focus({ preventScroll: true }); if (oku && okuma) c.duyur(okuma);
  }
  function golRakam() {
    const k = $('#gol-rakam'), o = KT?.o; if (!k || !o) return; const { egri: e, esik, referansKot } = o, i = KT.no, hm = (v) => brm(v, 0, 'm³'), s = $('#gol-kot'); $('.gun-saat b', $('#inc-kat')).textContent = kt(e.kot[i]); s.setAttribute('aria-valuetext', kt(e.kot[i]));
    k.replaceChildren(satirlar([[T('inc.gol.artis'), mt(e.kot[i] - referansKot, true)], [T('inc.gol.alan'), alanYaz(e.alan[i])], [T('inc.gol.yenialan'), alanYaz(e.yeniAlan[i])], [T('inc.gol.ekkara'), hm(e.ekHacimKara[i])], [T('inc.gol.eksu'), hm(e.ekHacimSuUstu[i])]]), el('p', { class: 'inc-not' + (i >= e.kot.length - 1 ? ' uyari' : '') }, i >= e.kot.length - 1 ? T('inc.gol.esikte', { k: kt(esik.kot) }) : T('inc.gol.esige', { f: mt(esik.kot - e.kot[i]), k: kt(esik.kot) })));
  }
  const yuzDugum = (x, z) => { const H = paket.yuzey.kot(x, z); return H === null ? null : dugumTamamla({ x, z, Hg: tepeKot(x, z) ?? H }); };
  function cukurSec(q) { KT.cukur = q || null; KT.noktalar = q ? () => [{ x: q.x, z: q.z, H: paket.yuzey.kot(q.x, q.z) ?? q.tabanKot, ad: T('inc.l.cukurno', { n: q.no }) }] : undefined; if (q) { const g = Math.max(90, Math.sqrt(q.alan) * 2.6); git3(q.x, q.z, g); if (HR.acik) haritaGit(q.x, q.z, g * 1.3 / haritaBoy.x); } katmanBilgi(); kesIm(); HR.kirli = true; }

  /* ---------- MORFOMETRİ ÖZETİ (künye) ---------- */
  function morfoYaz() {
    const k = $('#inc-morfo'); if (!k || !paket) return; const { ozet: o } = J(), y = o.yukselti, h = y.histogram, W = 264, Y = 92, en = Math.max(...h.sayi), X = (v) => (v - h.bas) / (h.adim * h.sayi.length) * W, tx = (x, yy, t, a = 'middle') => sv('text', { x: Math.min(W - 1, Math.max(1, x)), y: yy, 'text-anchor': a }, t), n = [];
    h.sayi.forEach((v, i) => n.push(sv('rect', { x: i * W / h.sayi.length + .4, y: Y - v / en * (Y - 16), width: W / h.sayi.length - .8, height: v / en * (Y - 16), fill: '#8E918A' }))); n.push(sv('rect', { x: X(y.p25), y: Y + 2, width: X(y.p75) - X(y.p25), height: 5, fill: '#E8491D' }), sv('line', { x1: X(y.ortanca), x2: X(y.ortanca), y1: 12, y2: Y + 9, stroke: '#ECE9E1', 'stroke-width': 1.5 }), tx(X(y.ortanca), 9, kt(y.ortanca)), tx(0, Y + 21, kotS(h.bas, 0), 'start'), tx(W, Y + 21, kt(h.bas + h.adim * h.sayi.length), 'end'));
    const R = 62, m = 78, py = o.baki.yonler, mx = Math.max(...py.map((q) => q.yuzde)), g = [], K = T('inc.yonler').split(' '); for (const r of [.5, 1]) g.push(sv('circle', { cx: m, cy: m, r: R * r, fill: 'none', stroke: 'rgba(236,233,225,.25)' }));
    py.forEach((q, i) => { const a = (i * 45 - 90) * Math.PI / 180, r = R * Math.sqrt(q.yuzde / mx), b = 20 * Math.PI / 180, p = (t) => `${(m + r * Math.cos(t)).toFixed(1)},${(m + r * Math.sin(t)).toFixed(1)}`; g.push(sv('path', { d: `M${m},${m}L${p(a - b)}A${r},${r} 0 0 1 ${p(a + b)}Z`, fill: q.renk, 'fill-opacity': .85 }), sv('text', { x: m + (R + 10) * Math.cos(a), y: m + (R + 10) * Math.sin(a) + 4, 'text-anchor': 'middle' }, K[i])); });
    k.replaceChildren(el('p', { class: 'inc-ad' }, T('inc.m.dagilim')), sv('svg', { viewBox: `0 0 ${W} ${Y + 24}`, class: 'inc-hist', role: 'img', 'aria-label': T('inc.m.daria', { a: kt(y.p25), b: kt(y.ortanca), c: kt(y.p75) }) }, ...n), satirlar([[T('inc.m.ceyrek'), kotS(y.p25) + ' – ' + kt(y.p75)], [T('inc.m.ortanca'), kt(y.ortanca)], [T('inc.m.ortalama'), kt(y.ortalama)], [T('inc.m.hipso'), say(o.hipsometrik.integral, 2)], [T('inc.m.alan'), brm(o.egim.alan_ha, 2, 'ha')]]),
      el('p', { class: 'inc-ad' }, T('inc.l.egim')), el('ul', { class: 'inc-cubuk' }, o.egim.siniflar.map((q) => el('li', {}, el('span', {}, `${q.alt}–${q.ust}°`), el('i', { style: `--p:${q.yuzde}%;--r:${q.renk}` }), el('b', {}, brm(q.yuzde, 1, '%'))))), el('p', { class: 'inc-ad' }, T('inc.l.baki')), el('div', { class: 'inc-gul' }, sv('svg', { viewBox: `0 0 ${2 * m} ${2 * m}`, role: 'img', 'aria-label': T('inc.m.baria') }, ...g), el('ul', {}, py.map((q, i) => el('li', {}, el('span', {}, K[i]), el('b', {}, brm(q.yuzde, 1, '%')))), el('li', {}, el('span', {}, T('inc.m.duz')), el('b', {}, brm(o.baki.duz_yuzde, 1, '%'))))),
      el('p', { class: 'note' }, T('inc.m.gul', { e: o.baki.duzEsik_derece }) + ' ' + iki(o.yontem)), el('p', { class: 'note' }, iki(o.sinir)));
  }
  /** Yöntem: her araç ve katman için kaynak, sürüm, hücre, düşey referans ve sınırlama aynı yerde. */
  function yontemListe() {
    const k = $('#inc-yontemler'); if (!k) return; const ortak = paket ? T('inc.y.ortak', { u: urunAd(J().kaynak.urun), t: tarih(J().uretim), c: J().kaynak.cekimTarihi ? tarih(J().kaynak.cekimTarihi) : '—', h: say(hucre(), hucre() < 1 ? 1 : 0), d: J().kaynak.dusey }) : T(DEM ? 'inc.u.yedek' : 'inc.kayit.ag', { r: paketNeden() }), d = (ad, ...m) => el('details', { class: 'inc-det' }, el('summary', {}, ad), el('div', { class: 'inc-metin' }, m.filter(Boolean).map((t) => el('p', {}, t)))), sinir = T(paket ? 'inc.y.sinir' : 'inc.y.agsinir');
    k.replaceChildren(el('p', { class: 'note' }, ortak), d(T('tool.elev'), T(paket ? 'inc.y.rakim' : 'inc.y.rakimag'), sinir), d(T('tool.measure'), T('inc.y.mesafe'), sinir), d(T('tool.profile'), T('inc.y.profil'), T('inc.y.cikis'), sinir), d(T('tool.area'), T('inc.y.alan'), sinir), d(T('tool.vol'), T('inc.y.hacim'), sinir), ...(paket ? [d(T('inc.i'), T('inc.y.izohips', { a: kotYaz(J().izohips.aralik), b: kotYaz(J().izohips.ana), t: kotYaz(J().izohips.taban) }), T('inc.y.izocizim'), sinir), d(T('inc.i.kusak'), T('inc.y.kusak'), T('inc.i.kusaknot'))] : []), d(T('tool.sun'), T(YET.kuzey ? 'inc.gun.not' : 'inc.gun.temsili')), ...(paket ? katmanListe().map((e) => yontemKat(e.o, adi(e))) : []));
  }

  /* ---------- YÖNTEM: künye, yüzey kaydı, yardım, atıf ---------- */
  function yontemYaz() {
    yontemListe(); const k = $('#inc-kayit'); if (!paket) { k.replaceChildren(el('p', { class: 'note' }, T(!DEM ? 'inc.kayit.ag' : paketHata ? 'inc.kayit.hata' : 'inc.kayit.bekle'))); return; }
    const { ozet: o, izgara: g, kaynak: q, uretim } = paket.J, ha = (v) => brm(v, 2, 'ha'), s = [['urun', urunAd(q.urun)], ['hucre', brm(g.dx, g.dx < 1 ? 1 : 0, 'm')], ['uretim', tarih(uretim)], ['gecerli', ha(o.gecerliAlan_ha)], o.suAlani_ha ? ['su', ha(o.suAlani_ha)] : null, ['supheli', ha(o.supheliAlan_ha)], ['onayli', kotS(o.yukselti.onayliMin) + '–' + kt(o.yukselti.onayliMaks)], ['duzeltme', T(q.duzeltme?.tur === 'düzlem' ? 'inc.kayit.duzlem' : 'inc.kayit.sabit')]].filter(Boolean);
    k.replaceChildren(...s.map(([a, v]) => el('div', { class: 'row' + (a === 'urun' || a === 'duzeltme' ? ' uzun' : '') }, el('span', {}, T('inc.kayit.' + a)), el('span', {}, v))), el('p', { class: 'note' }, T('inc.y.nmad', { n: say(q.nmad, 2) }) + ' ' + T('inc.kayit.kontrol'))); morfoYaz();
  }
  const yardim = $('#help-panel');
  $('#t-help').onclick = () => {
    const l = $('#hp-list'); l.replaceChildren(); $$('#inc .inc-grup').forEach((g) => { const d = $$('button[title]', g).filter((b) => b.id !== 't-help' && /[A-Za-zÇĞİÖŞÜçğıöşü]/.test(b.textContent)); if (d.length) l.append(el('h3', { class: 'hp-grp' }, $('h3', g).textContent), ...d.map((b) => el('div', { class: 'hp-item' }, el('div', { class: 'hp-name' }, b.textContent.trim()), el('div', { class: 'hp-desc' }, b.title)))); });
    l.append(el('h3', { class: 'hp-grp' }, T('inc.klavye')), el('p', { class: 'hp-desc' }, T('inc.klavye.t'))); if (!yardim.open) yardim.showModal();
  };
  $('#t-help-close').onclick = () => yardim.close(); yardim.addEventListener('click', (e) => { if (e.target === yardim) yardim.close(); });
  /* Çalışma kartındaki örnek kesit: iki uç yetenek tablosundan, kot ilk su kütlesinin kıyısından (yoksa kesitin ortasından). */
  const bOrnek = $('#t-ornek'); if (bOrnek) bOrnek.onclick = async () => {
    if (!(await paketAc())) { c.duyur(T('inc.i.yok', { r: paketNeden() })); return; } await izAc(true); if (!IZ.katlar) return; const k = J().ozet.su?.[0]?.kiyiKotu; if (D.arac) aracSec(null); aracSec('profil'); degistir(() => { D.dugum = YET.ornek.map(([x, z]) => yuzDugum(x, z)).filter(Boolean); }); if (k != null) kotSec(Math.round((k + 1) * 10) / 10); odakla(D.dugum);
  };
  const A = c.atif, atifAd = A.baslik + ' — İHA fotogrametrisi 3B modeli';      // tüm hakları saklı: atıfta açık lisans iddiası yok
  $('#cite-bib').onclick = (e) => panoya(e.currentTarget, `@misc{tas_${A.slug}_${A.yil},\n  author       = {${A.yazar}},\n  title        = {{${A.baslik}} — İHA fotogrametrisi 3B modeli},\n  year         = {${A.yil}},\n  howpublished = {\\url{${A.url}}}\n}`, 'cite.bib');
  $('#cite-ris').onclick = (e) => panoya(e.currentTarget, `TY  - DATA\nAU  - ${A.yazar}\nTI  - ${atifAd}\nPY  - ${A.yil}\nUR  - ${A.url}\nER  - `, 'cite.ris');

  /* Esc içten dışa: hesap → düzeltme → araç → tur → güneş → alt sayfa. */
  addEventListener('keydown', (e) => {
    const y = $('#vg-terms'); if (e.key !== 'Escape' || e.defaultPrevented || document.body.dataset.view !== 'model' || $('dialog[open]') || (y && !y.hidden)) return;
    if (IZ.tur) izTurDur(); else if (D.durum === 'hesap') iptal(); else if (D.duzelt >= 0 || D.refSec) { D.duzelt = -1; D.refSec = false; guncelle(false); } else if (D.arac) { const b = DUGME[D.arac]; aracSec(null); b.focus(); }
    else if (tur) turDurdur(); else if (gunAcik && bicim === 'kesfet') { gunes(false); bGun.focus(); } else if (dar.matches && !inc.classList.contains('kapali')) bicimSec(bicim, false);
  });
  addEventListener('hareketdegisti', () => {
    if (azHareket()) {
      if (ucus) ucusKare(ucus.t + ucus.s);
      kaymaYurut(); gorus();
      if (DEM) izTurDur();
    }
    if (DEM) II.tur.hidden = azHareket();
  });
  let ustOnce = null;
  const dilYaz = () => { tuval.setAttribute('aria-label', T('inc.tuval')); const u = T(ustOnce ? 'inc.egik' : 'inc.ust'); $('#k-ust').title = u; $('#k-ust').setAttribute('aria-label', u); };
  addEventListener('langchange', () => { dilYaz(); yontemYaz(); rotaYaz(); gunYaz(); imleriKur(); panelYaz(); kartYaz(); if (DEM) { katmanListesi(); izYaz(); kesIm(); if (KT?.bol) bolmeKur(KT.bol.e); } c.kirlet(); HR.kirli = true; });
  addEventListener('vg:tamper', () => { hesapDurdur(); isci?.terminate(); isci = null; if (DEM) { IZ.acik = false; IZ.tur = 0; for (const ad of Object.keys(grupHat)) hatKoy(ad, null); KT = HK = null; ortu.clear(); if (U) for (const t of Object.values(U)) t.value?.isTexture && t.value.dispose(); U = null; hr?.r.dispose(); hr = null; HR.acik = false; hEl.hidden = true; IZ.tumu = IZ.katlar = null; IZ.secili = []; sahaEl.replaceChildren(); } paket = null; depo.birak(); Object.assign(D, { arac: null, dugum: [], sonuc: null, durum: 'secim' }); bosalt(cizim); imNokta = []; kesDom = []; imler.replaceChildren(); kart.replaceChildren(); kart.hidden = true; });
  dar.addEventListener('change', () => yerlestir());

  bicimSec('kesfet', !dar.matches); dilYaz(); yontemYaz(); gunYaz(); guncelle();
  if (['localhost', '127.0.0.1'].includes(location.hostname)) window.__incDeneme = {          // yalnız yerel sınama (scripts/test_goruntuleyici.js)
    O, D, IZ, KS, HR, KU, KT: () => KT, izAc, kotSec, kesSec, haritaAc, haritaGit, hPx, hHam, katmanSec, katmanListe, golYaz, incele3, inceleHarita, yer3, egriBul, gorunur, grup: grupHat, egri3, ortuSayisi: () => ortu.children.length, graf: () => graf, harita: () => hr, git3, hamSahne, sahneHam, ekranSec, tepeKot, aracSec, bicimSec, kadraj, paketAc, sunum, calistir, paket: () => paket,
    ekranYeri: (x, z, H) => { camera.updateMatrixWorld(); hamSahne(x, z, H, _p).project(camera); return [(_p.x + 1) / 2 * tuval.clientWidth, (1 - _p.y) / 2 * tuval.clientHeight]; },
    modelVar: () => !!c.model, kameraKonum: () => camera.position, kamera: () => [...camera.position.toArray(), ...controls.target.toArray()].map((v) => +v.toFixed(3)), isik: () => ({ siddet: sun.intensity, golge: sun.castShadow }), cizimSayisi: () => renderer.info.render.frame,
    dugumKoy: (l, bitti) => degistir(() => { D.dugum = l.map(([x, z]) => dugumTamamla({ x, z, Hg: tepeKot(x, z) })); D.bitti = !!bitti; }),
  };
  return {
    /** Yeni model sahneye girdi. Analiz ızgarası kullanılıyorsa sonuç geçerlidir; ağdan hesaplanan sonuç eskir. */
    modelGeldi() {
      c.model.traverse((o) => { if (o.isMesh) { o.layers.enable(KAT); o.castShadow = o.receiveShadow = true; } }); telUygula(); turDurdur(); if (gunAcik) { golgeKur(); gunYaz(); } if (U) { hizala(); ortuKur(); }
      if (!paket && !(DEM && !paketHata) && D.arac && D.dugum.length >= enAz() && D.durum !== 'secim') { hesapDurdur(); D.sonuc = null; D.durum = 'kaynak'; kartYaz(true); }
      cizimKur(); c.kirlet();
    },
    baslangic: () => kadraj(YET.kadraj[0], true), yerlestir, gorus,
    /** Her karede çağrılır; kamerayı bu modül sürüyorsa true döner (denetimler o karede güncellenmez). */
    kare(t) { if (IZ.tur) izTurKare(t); if (HR.kirli && HR.acik && hr) haritaCiz(); if (ucus) ucusKare(t); else if (tur) turKare(t); else return false; return true; },
    cizildi() { if (DEM) { saydamYaz(); kesikYaz(); if (KT?.bol) bolmeYaz(); etiket3(); if (HR.acik && hr && !HR.kirli) haritaUst(); } imleriYerlestir(); const u = ustte(); if (u !== ustOnce) { ustOnce = u; dilYaz(); } },
  };
}
