/* ==========================================================================================
   PAFTA — ana sayfa vitrin sahnesi (2026-12-13): "araziye ışıkla bakmak".
     const s = await vitrin(host, { veri:'/vitrin/buzul.json', azalt, mobil, dokuBasla, belirme });
   Yüzey GERÇEK sahadır: düzeltilmiş yükseklik modelinin kaba türevi (scripts/vitrin_uret.py), düşey ölçek 1:1.
   Uzay: ham yerel çerçeve (x doğu, z güney, y yukarı; 1 birim = 1 km). Ağ döndürülmez; geometri eğimi, normal
   haritası ve ışık vektörü aynı uzaydadır, ek dönüşüm gerekmez.
   Işık estetik bir denetimdir, saat/tarih değildir: 0° ekranın solu, 90° arka, 180° sağ, 270° ön (ilk bakışa göre).
   Çizim yalnız bir şey değişince yapılır: tek rAF isteği, hareket bitince sıfır istek.
   vitrin() reddetmez: hata 'hata' olayıyla bildirilir, tuval kaldırılır, sayfa kapakta kalır.
   ========================================================================================== */
const EFEKT = '/efekt.js?v=20261213';
const D2R = Math.PI / 180;
const kis = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const yumusak = (t) => { t = kis(t); return t * t * (3 - 2 * t); };          // s = t²(3−2t)
const ara = (a, b, t) => a + (b - a) * t;
const tam = (d) => ((d % 360) + 360) % 360;
const MALZEME = { doku: [1, 0, 0], kabartma: [0, 1, 0], alci: [0, 0, 1] };
const KAM = ['x', 'y', 'z', 'u', 'v', 'az', 'el', 'dE', 'dU'];

const KOSE = `
  attribute vec2 egim; varying vec2 vUv; varying vec2 vEg; varying float vH; varying float vDer; varying float vUz;
  uniform vec4 uSaha; uniform vec4 uMerkez; uniform vec2 uYon; uniform vec2 uKotC; invariant gl_Position;
  #include <common>
  void main(){
    #include <begin_vertex>
    vUv = position.xz / uSaha.xy + .5; vEg = egim; vH = position.y * uKotC.x + uKotC.y;
    vec2 m = position.xz - uMerkez.xy; vDer = dot(m, uYon) / uMerkez.w; vUz = length(m) / uMerkez.w;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(transformed, 1.);
  }`;
// Önce yalnız derinlik: yarı saydam ön yamacın arkasındaki yüzey görünmesin (kenarda tümüyle eriyen yer derinlik yazmaz).
const DERIN = `
  varying vec2 vUv; varying float vDer; uniform sampler2D tK; uniform vec4 uKenar; uniform vec3 uAg;
  void main(){ vec4 k = texture2D(tK, vUv); if (mix(k.g, k.b, uAg.x) * uKenar.y < mix(uKenar.z, uKenar.w, smoothstep(-.42, .08, vDer)) * .12) discard; gl_FragColor = vec4(0.); }`;
const PARCA = `
  #include <common>
  varying vec2 vUv; varying vec2 vEg; varying float vH; varying float vDer; varying float vUz;
  uniform sampler2D tY, tK, tO, tG, tF; uniform vec3 uIsik, uAg; uniform vec4 uPer, uKenar; uniform vec2 uSol;
  uniform float uIzo, uKot, uKotAc, uGor, uPx, uAyr, uGuc, uAcilis; uniform vec2 uIv, uZ, uEkran; uniform float uFil;
  // Eşyükselti: ekranda 'kal' piksel; çizgiler pikselden sıklaşınca titremek yerine söner.
  float cizgi(float h, float iv, float d, float kal){
    float f = abs(fract(h / iv - .5) - .5) * iv / d;
    return (1. - smoothstep(kal * .5 - .55, kal * .5 + .55, f)) * (1. - smoothstep(.16, .5, d / iv));
  }
  void main(){
    vec4 y = texture2D(tY, vUv); vec4 k = texture2D(tK, vUv);
    float su = smoothstep(-2.2, 2.2, (k.r - .50196) * 2. * uKenar.x);
    // normal: geometrinin eğimi + ince DEM'den pişirilmiş ayrıntı (ikisi de ham yerel uzayda)
    vec2 nt = (y.rg * 255. - 127.5) / 127.5; float ny = sqrt(max(.04, 1. - dot(nt, nt)));
    vec2 eg = mix(vEg, -nt / ny, uAyr) * (1. - su);
    vec3 n = normalize(vec3(-eg.x, 1., -eg.y));
    float ao = mix(y.b, .74, su), golge = mix(texture2D(tG, vUv).r, 1., su * .35);
    float nl = dot(n, uIsik), yuk = smoothstep(uZ.x, uZ.y, vH);
    // ---- kabartma: koyu, mat taş. Sıcak ana ışık, soğuk gök dolgusu, çok az sıcak yansıma.
    float anahtar = pow(clamp(nl * 1.04, 0., 1.), 2.25) * golge;
    float gok = ao * ao * (.35 + .65 * n.y);
    vec3 tas = mix(vec3(.106, .101, .094), vec3(.345, .328, .300), yuk);
    vec3 kab = tas * (vec3(1., .850, .665) * anahtar * 5.6 * uGuc + vec3(.165, .270, .365) * gok * .60
             + vec3(.34, .20, .11) * max(0., -uIsik.x * n.x - uIsik.z * n.z) * ao * .10);
    kab = mix(kab, vec3(.009, .0145, .017) + vec3(.030, .030, .029) * golge * max(0., uIsik.y), su * .94);
    kab = kab / (1. + kab * .48);
    // ---- alçı: açık, mat maket. Aynı ışık, yüksek dolgu; beyaza patlamaz.
    float an2 = smoothstep(-.12, 1.02, nl) * mix(.18, 1., golge);
    vec3 alc = vec3(.80, .765, .70) * (vec3(1., .93, .83) * an2 * an2 * .92 * mix(1., uGuc, .6) + vec3(.58, .67, .76) * (.07 + .27 * gok));
    alc = mix(alc, vec3(.23, .245, .245), su * .85);
    alc = alc / (1. + alc * .30);
    vec3 c = pow(max(kab, 0.), vec3(.4545)) * uAg.y + pow(max(alc, 0.), vec3(.4545)) * uAg.z;
    if (uAg.x > .001) {
      // Yalnız açılışta gerçek dokuyu yamaç normalleri ve arazi gölgesiyle aydınlat.
      vec3 renk = texture2D(tO, vUv).rgb;
      vec3 isik = vec3(.54, .60, .70) + vec3(1., .85, .63) * (1.35 * anahtar * uGuc + .17 * gok);
      renk *= mix(vec3(1.), isik, uAcilis * (1. - .75 * su));
      c += renk * uAg.x;
    }
    // ---- görsel izohips (gerçek kot, m)
    float d = max(fwidth(vH), 1e-3), kara = 1. - su;
    if (uIzo > .001) {
      float ince = cizgi(vH, uIv.x, d, 1.05 * uPx), ana = cizgi(vH, uIv.y, d, 1.75 * uPx);
      vec3 kal = mix(mix(vec3(.93, .90, .82), vec3(.96, .94, .88), uAg.x), vec3(.10, .105, .10), uAg.z);
      c *= mix(1., mix(.80, .96, uAg.z), uIzo);
      c = mix(c, kal, max(ince * .42, ana * .82) * uIzo * kara);
    }
    if (uKotAc > .001) {
      float f = abs(vH - uKot) / d, s = (1. - smoothstep(uIv.x * .34, uIv.x * .9, d)) * uKotAc * kara;
      c = mix(c, vec3(.055, .035, .028), (1. - smoothstep(1.5 * uPx, 3.1 * uPx, f)) * .72 * s);
      c = mix(c, vec3(1., .38, .16), (1. - smoothstep(.75 * uPx, 1.55 * uPx, f)) * s);
    }
    // ---- filigran: ekranda sabit desen, yalnız arazinin üstünde; kabartma, alçı, izohips ve dokuda (üst üste binen yazıya karışmaz)
    vec2 fl = texture2D(tF, vec2(gl_FragCoord.x, -gl_FragCoord.y) / (vec2(340., 190.) * uFil)).rg;
    c = mix(c, vec3(0.), fl.g * .22); c = mix(c, vec3(1.), fl.r * mix(.24, .20, uAg.x));
    // sabit, çok hafif taş greni: 8 bitlik koyu geçişlerde bantlaşmayı keser
    c += (fract(sin(dot(floor(gl_FragCoord.xy), vec2(41.33, 17.71))) * 47342.2) - .5) * .014 * (1. - uAg.x);
    // ---- veri kenarı, kadraj kenarı ve yazı alanı karanlığa erir (bilimsel sınır değil, sunum)
    float km = mix(k.g, k.b, uAg.x) * uKenar.y, L = mix(uKenar.z, uKenar.w, smoothstep(-.42, .08, vDer));
    float alfa = smoothstep(0., 1., km / L) * (1. - smoothstep(uSol.x, uSol.y, vUz));
    vec2 e = vec2(gl_FragCoord.x, uEkran.y - gl_FragCoord.y) / uEkran;
    alfa *= smoothstep(uPer.x, uPer.y, e.x) * (1. - smoothstep(uPer.z, uPer.w, e.y)) * uGor;
    gl_FragColor = vec4(clamp(c, 0., 1.), 1.);
    #include <dithering_fragment>
    gl_FragColor *= alfa;                                                                    // önceden çarpılmış alfa (belirme'den sonra)
  }`;
// Ufuk gölgesi: yer düzleminde, ışığa doğru yükseklik dokusunda yürüyüş. Yalnız ışık değişince bir kez çizilir; açıya göre süreklidir.
const GOLGE = `
  varying vec2 vUv; uniform sampler2D tH; uniform vec3 uIsik; uniform vec4 uSaha;
  void main(){
    float yat = length(uIsik.xz), t = uIsik.y / yat, h0 = texture2D(tH, vUv).r, m = -9.;
    vec2 yon = uIsik.xz / yat / uSaha.xy; float s = uSaha.z * 1.6;
    for (int i = 0; i < ADIM; i++) {
      vec2 p = vUv + yon * s; if (p.x < 0. || p.y < 0. || p.x > 1. || p.y > 1.) break;
      m = max(m, (texture2D(tH, p).r - h0) / s - t); s = s * ORAN + uSaha.z * .5;
    }
    gl_FragColor = vec4(vec3(1. - smoothstep(-.10, .055, m)), 1.);
  }`;

async function resim(url, ac) {
  const r = await fetch(url, { signal: ac.signal });
  if (!r.ok) throw Object.assign(new Error('dosya ' + r.status), { neden: 'dosya' });
  return createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
}
const tuval = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

export async function vitrin(host, o = {}) {
  const veri = new URL(o.veri || '/vitrin/buzul.json', location.href), iptal = new AbortController();
  const dinle = {}, temizlik = [], dur = new Set();                          // dur: duraklatma nedenleri (kullanici, gizli, ekrandisi)
  const azalt = () => (typeof o.azalt === 'function' ? !!o.azalt() : !!o.azalt);
  let THREE, J = null, set = null, rend = null, sahne, cam, U, gMat, gRt, gSahne, gCam, EF = null, efekt = null;
  let H = null, kenarA = null, kw = 0, kh = 0, vw = 0, vh = 0, dikey = false;
  let oldu = false, bitti = false, hata = null, hazirMi = false, raf = 0, tm = 0, saat = 0, yavas = 0, dusuk = false, golgeKirli = true, dokuSoz = null;

  /* ---- durum ---- */
  const D = { isik: 0, malzeme: MALZEME[o.malzeme] ? o.malzeme : o.dokuBasla ? 'doku' : 'kabartma', bakis: 'egik', izohips: false, kot: null };
  let istenen = D.malzeme, ag3 = MALZEME[D.malzeme].slice(), agBas = ag3, agT = 1, izoA = 0, kotA = 0, gor = 1;
  let tur = null, turBekle = null, kam = null, kam0 = null, gec = null;
  let ix = 0, iy = 0, hx = 0, hy = 0;                                        // imleç (yumuşatılmış / hedef), −1…1
  const yay = (ad, v) => { for (const f of (dinle[ad] || []).slice()) { try { f(v); } catch (e) { console.error(e); } } };
  let hzCoz, hzRed; const hazir = new Promise((a, b) => { hzCoz = a; hzRed = b; }); hazir.catch(() => {});
  const iste = () => { if (!raf && oldu && !bitti && !dur.size) raf = requestAnimationFrame(ciz); };

  /* ---- ışık ---- */
  function isikYaz() {
    // Arkadan gelirken ışık biraz yükselir (yüzey kömüre dönmez), önden gelirken gücü azalır (düzleşip kirece dönmez); ikisi de açıya göre süreklidir.
    const a = D.isik * D2R, az = kam0.az, sag = -Math.cos(a), ark = Math.sin(a), arka = Math.max(0, ark), on = Math.max(0, -ark);
    const e = (J.kadraj.isikYukseklik + 17 * arka * arka) * D2R, c = Math.cos(e); U.uGuc.value = 1 + .25 * arka * arka - .38 * on * on;
                              // kamera çerçevesi: sağ = (cos az, −sin az), arka = (−sin az, −cos az)
    U.uIsik.value.set((sag * Math.cos(az) - ark * Math.sin(az)) * c, Math.sin(e), (-sag * Math.sin(az) - ark * Math.cos(az)) * c);
    golgeKirli = true;
  }
  function isikKoy(d) { D.isik = tam(d); if (oldu) { isikYaz(); iste(); } yay('isik', D.isik); }
  function turBasla(q) { tur = { bas: D.isik, yay: q.yay, sure: q.sure, acilis: q.acilis, t: 0 }; yay('tur', true); iste(); }
  function turBit() {
    if (!tur) return;
    const eski = tur; tur = null;
    if (eski.acilis) { U.uAcilis.value = 0; isikKoy(eski.bas); }
    yay('tur', false);
  }

  /* ---- kamera ----
     Odak F=(x,y,z) ekranın (u,v) noktasında ve d derinliğinde durur; yalnız yön (az, el) değişir. Yön, yatay "sağ" ekseninden
     kurulduğu için tam tepede de süreklidir: kuzey yer değiştirmez, görüntü ters dönmez. */
  let nokta, X, Y3, Z3, M, kenarPay = [6, 6];
  function yonle(az, el) {
    const sa = Math.sin(az), ca = Math.cos(az), se = Math.sin(el), ce = Math.cos(el);
    X.set(ca, 0, -sa); Z3.set(sa * ce, se, ca * ce); Y3.set(-sa * se, ce, -ca * se);
    cam.quaternion.setFromRotationMatrix(M.makeBasis(X, Y3, Z3));
  }
  function isin(u, v) { nokta.set(u, v, .5).applyMatrix4(cam.projectionMatrixInverse); return nokta.divideScalar(-nokta.z).applyQuaternion(cam.quaternion); }
  function kamYaz() {
    yonle(kam.az + ix * 2.6 * D2R, Math.min(Math.PI / 2, kam.el + iy * 1.3 * D2R * Math.cos(kam.el)));
    const r = isin(kam.u, kam.v); cam.position.set(kam.x - r.x * kam.d, kam.y - r.y * kam.d, kam.z - r.z * kam.d); cam.updateMatrixWorld();
    const K = kenarPay; U.uKenar.value.w = ara(K[0], K[1], yumusak((kam.el - kam0.el) / (Math.PI / 2 - kam0.el)));       // eğik bakışta sırt keskin, üstten bakışta veri kenarı erir
  }
  const kadraj = () => { const k = dikey ? 'dikey' : 'yatay'; return Object.assign({}, J.kadraj[k], o.kadraj && o.kadraj[k]); };
  const uzKat = () => { const a = vw / vh; return dikey ? kis(.462 / a, .66, 1.3) : kis(Math.pow(1.6 / a, .85), .86, 1.5); };
  function ilkBakis() {
    const K = kadraj(), [x, z] = K.odak, k = uzKat();
    return { x, y: (kotXZ(x, z) - J.zmin) / 1000, z, u: K.nokta[0], v: K.nokta[1], az: K.az * D2R, el: K.el * D2R, dE: K.uz * k, dU: K.ust * k, d: K.uz * k };
  }
  const hedefle = (k, ad) => Object.assign({}, k, ad === 'ust' ? { az: kam0.az, el: Math.PI / 2, d: k.dU } : { az: kam0.az, el: kam0.el, d: k.dE });
  function bakisYaz(ad) { if (D.bakis !== ad) { D.bakis = ad; yay('bakis', ad); } }
  function kes() { if (tur && tur.acilis) turBit(); turBekle = null; if (gec) { gec = null; bakisYaz('ara'); } }
  function gecis(b, ad) {
    turBekle = null; turBit(); gec = null;
    if (azalt()) kam = b; else gec = { a: Object.assign({}, kam), b, t: 0 };
    bakisYaz(ad); iste();
  }

  /* ---- yüzey okuma ---- */
  function kotXZ(x, z) {                                                     // çift doğrusal, gerçek kot (m)
    const c = kis((x / (J.en / 1000) + .5) * (set.w - 1), 0, set.w - 1.001), r = kis((z / (J.boy / 1000) + .5) * (set.h - 1), 0, set.h - 1.001);
    const i = c | 0, j = r | 0, f = c - i, g = r - j, k = j * set.w + i;
    return (H[k] * (1 - f) + H[k + 1] * f) * (1 - g) + (H[k + set.w] * (1 - f) + H[k + set.w + 1] * f) * g;
  }
  function gecerli(x, z) {
    const u = x / (J.en / 1000) + .5, v = z / (J.boy / 1000) + .5;
    return u >= 0 && v >= 0 && u < 1 && v < 1 && kenarA[((v * kh) | 0) * kw + ((u * kw) | 0)] / 255 * set.kenarM > 12;
  }
  function kesisim(u, v) {                                                   // ekran noktasından yüzeye; boşlukta null
    const r = isin(u, v).clone(), p = cam.position, adim = set.dx / 1000;
    const alt = (t) => p.y + r.y * t < (kotXZ(p.x + r.x * t, p.z + r.z * t) - J.zmin) / 1000;
    for (let t = cam.near, t0 = t; t < 14; t0 = t, t += adim) {
      if (!alt(t)) continue;
      let a = t0, b = t; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (alt(m)) b = m; else a = m; }
      const x = p.x + r.x * b, z = p.z + r.z * b; return gecerli(x, z) ? { x, y: p.y + r.y * b, z, d: b } : null;
    }
    return null;
  }

  /* ---- boyut ---- */
  function boyut(zorla) {
    if (!rend || bitti) return;
    const w = host.clientWidth, y = host.clientHeight; if (!w || !y || (!zorla && w === vw && y === vh)) return;
    const ilk = !vw, eskiDik = dikey, eskiK = ilk ? 1 : uzKat(); vw = w; vh = y; dikey = y > w * 1.02;
    const px = Math.max(.75, Math.min(devicePixelRatio || 1, o.mobil ? 1.75 : 2, Math.sqrt(4.2e6 / (w * y))) * (dusuk ? .68 : 1));
    rend.setPixelRatio(px); rend.setSize(w, y, false);
    const K = kadraj(); cam.fov = K.fov || 30; cam.aspect = w / y;
    cam.setViewOffset(w, y, -K.mercek[0] * w / 2, K.mercek[1] * y / 2, w, y); cam.updateProjectionMatrix();     // optik eksen arazide, yazı boşlukta
    U.uEkran.value.set(Math.floor(w * px), Math.floor(y * px)); U.uPx.value = Math.max(1, px * (dikey ? .8 : 1)); U.uFil.value = px * (dikey ? .8 : 1); U.uPer.value.set(...K.perde);
    U.uMerkez.value.set(K.merkez[0], K.merkez[1], 0, K.merkez[2]); U.uSol.value.set(...K.sol); U.uKenar.value.set(set.suM, set.kenarM, K.kenar[0], K.kenar[1]); kenarPay = [K.kenar[1], K.kenar[2]];
    const yeni = ilkBakis(); U.uYon.value.set(-Math.sin(yeni.az), -Math.cos(yeni.az)); kam0 = yeni;
    if (ilk || eskiDik !== dikey) { gec = null; kam = hedefle(yeni, D.bakis); if (D.bakis === 'ara') bakisYaz('egik'); }  // dikey↔yatay: kadraj yeniden kurulur
    else { const k = uzKat() / eskiK; for (const q of gec ? [kam, gec.a, gec.b] : [kam]) { q.d *= k; q.dE *= k; q.dU *= k; } }   // odak ve bakış korunur
    isikYaz(); iste();
  }

  /* ---- çizim ---- */
  function ilerle(dt) {                                                      // zaman adımı; true → süren hareket var
    let surer = false; const sabit = azalt();
    const yurut = (v, h, sn) => { if (v === h || sabit) return h; const q = v < h ? Math.min(h, v + dt / sn) : Math.max(h, v - dt / sn); if (q !== h) surer = true; return q; };
    if (agT < 1) { agT = yurut(agT, 1, .28); const s = yumusak(agT), h = MALZEME[D.malzeme]; ag3 = agBas.map((a, i) => ara(a, h[i], s)); }
    izoA = yurut(izoA, D.izohips ? 1 : 0, .26); kotA = yurut(kotA, D.izohips && D.kot !== null ? 1 : 0, .2); gor = yurut(gor, 1, .42);
    if (sabit && tur) turBit();
    if (tur) {
      const u = tur, q = .16, n = 1 - q, t = u.t = Math.min(1, u.t + dt / u.sure);                                // yumuşak kalkış ve duruş, ortada sabit hız
      const s = t < q ? t * t / (2 * q) : t > n ? n - (1 - t) * (1 - t) / (2 * q) : t - q / 2;
      if (u.acilis) U.uAcilis.value = yumusak(t / .12) * yumusak((1 - t) / .18);
      isikKoy(u.bas + u.yay * s / n); if (t >= 1) turBit(); else surer = true;
    }
    if (gec) {
      gec.t = sabit ? 1 : Math.min(1, gec.t + dt / .84); const s = yumusak(gec.t), { a, b } = gec;
      for (const k of KAM) kam[k] = ara(a[k], b[k], s);
      kam.d = Math.exp(ara(Math.log(a.d), Math.log(b.d), s));
      if (gec.t >= 1) { kam = b; gec = null; if (turBekle) { const q = turBekle; turBekle = null; turBasla(q); surer = true; } } else surer = true;
    }
    if (sabit) { ix = iy = hx = hy = 0; } else {
      const m = 1 - Math.exp(-dt * 6.5); ix += (hx - ix) * m; iy += (hy - iy) * m;                                 // zamana bağlı yaklaşma
      if (Math.abs(hx - ix) + Math.abs(hy - iy) < .0025) { ix = hx; iy = hy; } else surer = true;
    }
    if (sabit && efekt) { efekt.bitir(); efekt = null; bitir(); }
    if (efekt) { if (efekt.kare(saat * 1000) >= 1) { efekt = null; bitir(); } else surer = true; }
    return surer;
  }
  function bitir() { if (!hazirMi) { hazirMi = true; hzCoz(S); yay('hazir', S.bilgi); } }
  function ciz(t) {
    raf = 0; if (bitti || !oldu || dur.size) return;
    const dt = tm ? Math.min(.1, Math.max(0, (t - tm) / 1000)) : 0; tm = t; saat += dt;
    const surer = ilerle(dt); if (bitti) return;                             // olay dinleyicisi imha() çağırmış olabilir
    U.uAg.value.set(...ag3); U.uIzo.value = izoA; U.uKotAc.value = kotA; if (D.kot !== null) U.uKot.value = D.kot; U.uGor.value = yumusak(gor);
    if (golgeKirli) { golgeKirli = false; gMat.uniforms.uIsik.value.copy(U.uIsik.value); rend.setRenderTarget(gRt); rend.render(gSahne, gCam); rend.setRenderTarget(null); }
    kamYaz(); rend.render(sahne, cam);
    if (surer) {                                                             // yavaş cihazda yalnız hareket süresince çözünürlük düşer, durunca geri gelir
      yavas = dt > .026 ? yavas + 1 : Math.max(0, yavas - 1); if (yavas > 14 && !dusuk) { dusuk = true; yavas = 0; boyut(true); }
      iste();
    } else if (!raf) { tm = 0; yavas = 0; if (dusuk) { dusuk = false; boyut(true); } }
  }
  function durum(neden, acik) {
    if (bitti) return;
    if (acik) { dur.add(neden); if (raf) cancelAnimationFrame(raf); raf = 0; tm = 0; turBekle = null; turBit(); }            // dönünce tur kendiliğinden başlamaz
    else if (dur.delete(neden) && !dur.size) { tm = 0; iste(); }
  }

  /* ---- kaynaklar ---- */
  function temizle() {
    if (bitti) return; bitti = true; if (raf) cancelAnimationFrame(raf); raf = 0; iptal.abort(); tur = turBekle = gec = efekt = null;
    for (const f of temizlik.splice(0).reverse()) { try { f(); } catch (e) { /* kapanışta yutulur */ } }
    H = kenarA = rend = sahne = cam = U = gMat = gRt = null; S.el = null;
  }
  function cok(neden, e) {                                                   // tek hata çıkışı: durum korunur, kaynak bırakılır, bildirilir
    if (bitti) return; hata = { neden, ileti: (e && e.message) || neden }; temizle();
    hzRed(Object.assign(new Error(hata.ileti), { neden })); yay('hata', hata);
  }
  const adres = (k) => new URL(set.dosya[k], veri).href + (veri.search || '?v=' + J.surum);
  const dokuAl = () => dokuSoz || (dokuSoz = resim(adres('o'), iptal).then((b) => {
    if (bitti) { b.close(); return; }
    U.tO.value = dokuYap(b); temizlik.push(() => b.close());
  }).catch((e) => { dokuSoz = null; throw e; }));
  function dokuYap(kaynak) {
    const t = new THREE.Texture(kaynak); t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
    t.anisotropy = Math.min(8, rend.capabilities.getMaxAnisotropy()); t.needsUpdate = true; temizlik.push(() => t.dispose()); return t;
  }

  // Filigran deseni (340×190 css pikseli, iki kat çözünürlük): kırmızı = yazı, yeşil = koyu kenar. view-guard.js'teki desenle aynı yazı ve açı.
  function filigran() {
    const c = tuval(680, 380), x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, 680, 380); x.translate(340, 190); x.rotate(-24 * Math.PI / 180);
    x.font = '700 26px "Segoe UI",system-ui,sans-serif'; x.textAlign = 'center'; x.lineWidth = 3; x.lineJoin = 'round'; x.strokeStyle = '#0f0'; x.fillStyle = '#f00';
    const y = '© Mehmet Akif Taş · mehmetakiftas.com'; x.strokeText(y, 0, 0); x.fillText(y, 0, 0);
    const t = dokuYap(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
  }

  async function yukle() {
    const dn = tuval(1, 1).getContext('webgl2'); if (!dn) throw Object.assign(new Error('WebGL2 yok'), { neden: 'webgl' });
    { const k = dn.getExtension('WEBGL_lose_context'); if (k) k.loseContext(); }
    const al = (k) => resim(adres(k), iptal), belir = o.belirme && !azalt();
    const [T, bH, bK, bY] = await Promise.all([import('three'), al('h'), al('k'), al('y'), belir ? import(EFEKT).then((m) => { EF = m; }, () => {}) : 0]);
    if (bitti) return; THREE = T;

    /* kot ızgarası ve uzaklık alanları */
    const w = set.w, h = set.h, n = w * h;
    const oku = (b) => { const c = tuval(b.width, b.height), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(b, 0, 0); b.close(); return x.getImageData(0, 0, c.width, c.height).data; };
    const ph = oku(bH); H = new Float32Array(n); for (let i = 0; i < n; i++) H[i] = set.ofset + set.olcek * (ph[i * 4] * 256 + ph[i * 4 + 1]);
    kw = bK.width; kh = bK.height; const kA = new Uint8Array(oku(bK).buffer); kenarA = new Uint8Array(kw * kh); for (let i = 0; i < kw * kh; i++) kenarA[i] = kA[i * 4 + 1];

    rend = new THREE.WebGLRenderer({ antialias: true, alpha: true, premultipliedAlpha: true, powerPreference: 'high-performance' });
    const el = rend.domElement; { const r = rend; temizlik.push(() => { r.dispose(); r.forceContextLoss(); el.remove(); }); }
    rend.setClearAlpha(0); rend.outputColorSpace = THREE.LinearSRGBColorSpace;                                     // renk kodlaması gölgelendiricide
    el.className = 'sahne-tuval'; el.setAttribute('aria-hidden', 'true'); el.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:pan-y';
    const V = THREE.Vector3; nokta = new V(); X = new V(); Y3 = new V(); Z3 = new V(); M = new THREE.Matrix4();
    sahne = new THREE.Scene(); cam = new THREE.PerspectiveCamera(30, 1, .05, 40);

    /* ağ: yalnız veri olan karolar */
    const EN = J.en / 1000, BOY = J.boy / 1000, pos = new Float32Array(n * 3), eg = new Float32Array(n * 2), dolu = new Uint8Array(n);
    for (let r = 0, i = 0; r < h; r++) for (let c = 0; c < w; c++, i++) {
      pos[i * 3] = (c / (w - 1) - .5) * EN; pos[i * 3 + 1] = (H[i] - J.zmin) / 1000; pos[i * 3 + 2] = (r / (h - 1) - .5) * BOY;
      eg[i * 2] = (H[c < w - 1 ? i + 1 : i] - H[c ? i - 1 : i]) / ((c && c < w - 1 ? 2 : 1) * set.dx);
      eg[i * 2 + 1] = (H[r < h - 1 ? i + w : i] - H[r ? i - w : i]) / ((r && r < h - 1 ? 2 : 1) * set.dz);
      dolu[i] = kenarA[Math.min(kh - 1, (r / h * kh) | 0) * kw + Math.min(kw - 1, (c / w * kw) | 0)] ? 1 : 0;
    }
    const dz = new Uint32Array((w - 1) * (h - 1) * 6); let k = 0;
    for (let r = 0; r < h - 1; r++) for (let c = 0; c < w - 1; c++) {
      const a = r * w + c, b = a + 1, d = a + w, e = d + 1;
      if (dolu[a] | dolu[b] | dolu[d] | dolu[e]) { dz[k++] = a; dz[k++] = d; dz[k++] = b; dz[k++] = b; dz[k++] = d; dz[k++] = e; }
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('egim', new THREE.BufferAttribute(eg, 2)); geo.setIndex(new THREE.BufferAttribute(dz.slice(0, k), 1));
    temizlik.push(() => geo.dispose());

    /* yüzey dokusu: üst üste üç gri düzlem tek RGB dokuya toplanır (piksel okumadan, tuval karışımıyla) */
    const yw = set.yw, yh = set.yh, top = tuval(yw, yh), tx = top.getContext('2d'), gk = tuval(yw, yh), gx = gk.getContext('2d');
    tx.fillStyle = '#000'; tx.fillRect(0, 0, yw, yh); tx.globalCompositeOperation = 'lighter';
    ['#f00', '#0f0', '#00f'].forEach((renk, i) => {
      gx.globalCompositeOperation = 'copy'; gx.drawImage(bY, 0, i * yh, yw, yh, 0, 0, yw, yh);
      gx.globalCompositeOperation = 'multiply'; gx.fillStyle = renk; gx.fillRect(0, 0, yw, yh); tx.drawImage(gk, 0, 0);
    });
    bY.close(); gk.width = gk.height = 1;

    /* ufuk gölgesi geçişi */
    const yari = new Uint16Array(n); for (let i = 0; i < n; i++) yari[i] = THREE.DataUtils.toHalfFloat(H[i] - J.zmin);
    const veriDoku = (d, en, boy, bic, tip) => { const t = new THREE.DataTexture(d, en, boy, bic, tip); t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; temizlik.push(() => t.dispose()); return t; };
    const tH = veriDoku(yari, w, h, THREE.RedFormat, THREE.HalfFloatType), gO = Math.min(2, 1024 / w);
    gRt = new THREE.WebGLRenderTarget(Math.round(w * gO), Math.round(h * gO), { depthBuffer: false, generateMipmaps: false });
    gMat = new THREE.ShaderMaterial({ defines: { ADIM: o.mobil ? 30 : 44, ORAN: o.mobil ? '1.13' : '1.075' }, uniforms: { tH: { value: tH }, uIsik: { value: new V(0, 1, 0) }, uSaha: { value: new THREE.Vector4(J.en, J.boy, set.dx, 0) } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: GOLGE, depthTest: false, depthWrite: false });
    const gGeo = new THREE.PlaneGeometry(2, 2), gAg = new THREE.Mesh(gGeo, gMat); gAg.frustumCulled = false; gSahne = new THREE.Scene(); gSahne.add(gAg); gCam = new THREE.Camera();
    { const m = gMat, r = gRt; temizlik.push(() => { r.dispose(); m.dispose(); gGeo.dispose(); }); }

    const v2 = (a, b) => ({ value: new THREE.Vector2(a, b) }), v4 = (a, b, c, d) => ({ value: new THREE.Vector4(a, b, c, d) });
    U = {
      tY: { value: dokuYap(top) }, tK: { value: veriDoku(kA, kw, kh) }, tO: { value: veriDoku(new Uint8Array([40, 42, 40, 255]), 1, 1) }, tG: { value: gRt.texture },
      uIsik: { value: new V(0, 1, 0) }, uAg: { value: new V(...ag3) }, uSaha: v4(EN, BOY, 0, 0), uMerkez: v4(0, 0, 0, 1), uYon: v2(0, -1), uKotC: v2(1000, J.zmin),
      uPer: v4(0, 0, 1, 1), uSol: v2(8, 9), uKenar: v4(1, 1, 1, 1), uEkran: v2(1, 1), uIzo: { value: 0 }, uKot: { value: 0 }, uKotAc: { value: 0 }, uGor: { value: 1 }, uPx: { value: 1 }, uFil: { value: 1 }, tF: { value: filigran() }, uAyr: { value: 1.6 }, uGuc: { value: 1 }, uAcilis: { value: 0 },
      uIv: v2(J.aralik, J.ana), uZ: v2(ara(J.zmin, J.zmaks, .18), ara(J.zmin, J.zmaks, .95)),
    };
    const mat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: KOSE, fragmentShader: PARCA, side: THREE.DoubleSide, transparent: true, premultipliedAlpha: true });
    const derin = new THREE.ShaderMaterial({ uniforms: U, vertexShader: KOSE, fragmentShader: DERIN, side: THREE.DoubleSide, transparent: true, colorWrite: false, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: 1 });
    temizlik.push(() => { mat.dispose(); derin.dispose(); });
    const ag = new THREE.Mesh(geo, mat), on = new THREE.Mesh(geo, derin); ag.frustumCulled = on.frustumCulled = false; on.renderOrder = -1; sahne.add(on, ag);

    if (D.malzeme === 'doku') { await dokuAl(); if (bitti) return; }

    /* yaşam döngüsü */
    const bagla = (n2, ad, f, s) => { n2.addEventListener(ad, f, s); temizlik.push(() => n2.removeEventListener(ad, f, s)); };
    bagla(el, 'webglcontextlost', (e) => { e.preventDefault(); cok('baglam'); });
    bagla(document, 'visibilitychange', () => durum('gizli', document.hidden)); if (document.hidden) dur.add('gizli');
    for (const ad of ['pointerdown', 'wheel']) bagla(host, ad, kes, { passive: true });                            // kullanıcı müdahalesi geçişi keser
    host.appendChild(el); S.el = el; oldu = true; boyut(true);
    const ro = new ResizeObserver(() => boyut()); ro.observe(host); temizlik.push(() => ro.disconnect());
    const io = new IntersectionObserver((g) => durum('ekrandisi', !g[g.length - 1].isIntersecting)); io.observe(host); temizlik.push(() => io.disconnect());
    if (belir && EF && !azalt()) {
      try { sahne.updateMatrixWorld(true); efekt = EF.belirme(THREE, ag, { a: 1000, b: J.zmin, iv: J.aralik, saydam: true, sure: typeof o.belirme === 'number' ? o.belirme : 3000 }); } catch (e) { efekt = null; }
    }
    if (!efekt) { gor = azalt() ? 1 : 0; bitir(); }
    iste();
  }

  const S = {
    el: null, bilgi: null, hazir, durum: D,
    malzeme(ad) {                                                            // Promise<boolean>: uygulandı mı (doku ilk kez istenince yüklenir)
      if (bitti || !MALZEME[ad]) return Promise.resolve(false);
      istenen = ad;
      const uygula = () => { if (bitti || istenen !== ad) return false; if (D.malzeme === ad) return true; D.malzeme = ad; agBas = ag3.slice(); agT = 0; if (!oldu) { ag3 = MALZEME[ad].slice(); agT = 1; } yay('malzeme', ad); iste(); return true; };
      if (ad !== 'doku' || !oldu) return Promise.resolve(uygula());
      return dokuAl().then(uygula, () => { if (istenen === ad) { istenen = D.malzeme; yay('malzeme', D.malzeme); } return false; });
    },
    isik(d) { if (bitti || !Number.isFinite(d)) return; turBekle = null; turBit(); isikKoy(d); },
    isikTur({ sure = 6, yay: aci = 360, acilis = false } = {}) {                             // sure: saniye
      if (bitti || !oldu || dur.size) return;
      if (azalt()) { isikKoy(Math.floor(tam(D.isik - S.bilgi.isik + 1) / 90) * 90 + 90 + S.bilgi.isik); return; }  // dört sabit konum, anında
      if (gec) turBekle = { sure, yay: aci, acilis }; else { turBit(); turBasla({ sure, yay: aci, acilis }); }                     // aynı anda tek ana hareket
    },
    isikDurdur() { turBekle = null; turBit(); },
    bak(ad) { if (bitti || (ad !== 'egik' && ad !== 'ust')) return; if (!oldu) D.bakis = ad; else if (D.bakis !== ad) gecis(hedefle(kam, ad), ad); },
    sifirla() { if (bitti || !oldu) return; hx = hy = 0; gecis(Object.assign({}, kam0), 'egik'); },
    odak(u, v) {                                                             // görüntüyü oynatmadan dönme merkezini seçer; boşlukta null döner, eski odak kalır
      if (bitti || !oldu) return null; kes(); const p = kesisim(u, v); if (!p) return null;
      const dE = kam.dE * p.d / kam.d, dU = D.bakis === 'ust' ? p.d : kam.dU; Object.assign(kam, p, { u, v, dE, dU });
      return { kot: Math.round((p.y * 1000 + J.zmin) * 10) / 10 };
    },
    imlec(x, y) { if (bitti || azalt()) return; hx = kis(x || 0, -1, 1); hy = kis(y || 0, -1, 1); if (Math.abs(hx - ix) + Math.abs(hy - iy) >= .0025) iste(); },
    izohips(a) { if (!bitti) { D.izohips = !!a; iste(); } },
    kot(h) { if (bitti) return null; D.kot = h === null || !Number.isFinite(h) ? null : J ? kis(h, ...J.kotAralik) : h; iste(); return D.kot; },
    duraklat() { durum('kullanici', true); }, surdur() { durum('kullanici', false); },
    boyut() { boyut(true); },
    imha() { if (!bitti) { temizle(); hzRed(Object.assign(new Error('imha'), { neden: 'imha' })); for (const k in dinle) delete dinle[k]; } },
    on(ad, f) {                                                              // geç bağlanan dinleyici de 'hata'/'hazir' durumunu öğrenir; dönüş: bırak()
      (dinle[ad] = dinle[ad] || []).push(f);
      if (ad === 'hata' && hata) queueMicrotask(() => f(hata)); if (ad === 'hazir' && hazirMi) queueMicrotask(() => f(S.bilgi));
      return () => { dinle[ad] = (dinle[ad] || []).filter((q) => q !== f); };
    },
  };
  try {
    const r = await fetch(veri.href, { signal: iptal.signal }); if (!r.ok) throw Object.assign(new Error('veri ' + r.status), { neden: 'dosya' });
    J = await r.json(); set = J.set[o.mobil ? 'm' : 'b']; D.isik = J.kadraj.isik || 0;
    S.bilgi = { slug: J.slug, ad: J.ad, urun: J.urun, kaynak: J.kaynak, zmin: J.zmin, zmaks: J.zmaks, kotAralik: J.kotAralik, aralik: J.aralik, ana: J.ana, kot: J.kadraj.kot, isik: D.isik };
  } catch (e) { setTimeout(() => cok('dosya', e), 0); return S; }
  yukle().catch((e) => cok(e.neden || 'yukleme', e));
  return S;
}
