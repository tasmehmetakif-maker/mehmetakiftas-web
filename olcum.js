/* ==========================================================================================
   PAFTA — ölçüm çekirdeği (2026-12-13). Bağımsız ES modülü: DOM ve three.js yok; Node'da sınanır
   (scripts/test_olcum.mjs). Sözleşme: _pafta_v2/SOZLESME.md §3.

   Çerçeve: x doğu (+), z güney (+), H kot; hepsi metre. Nokta {x,z,H}, çokgen [[x,z],…].
   Hesaplanamayan değer null döner, nedeni `neden` alanındadır (asla 0 ya da 1 uydurulmaz).
   Kutu = {xmin,xmax,zmin,zmax}. Izgara = {w,h,x0,z0,dx,dz,H,maske}; konumlar hücre merkezidir.

   Uzun işler üreteçtir (`isler.*`): `parcali()` bunları olay döngüsüne dönerek yürütür ve iptal edebilir;
   eşzamanlı işlevler (alan, hacim…) aynı üreteci sonuna kadar çalıştırır. İki yol aynı kodu kullanır.
   ========================================================================================== */

const RAD = Math.PI / 180;
const sonlu = Number.isFinite;
const px = (p) => (Array.isArray(p) ? p[0] : p.x), pz = (p) => (Array.isArray(p) ? p[1] : p.z);

/* ---------- YÜRÜTME ---------- */
const bitir = (g) => { let r; do r = g.next(); while (!r.done); return r.value; };

const nefes = (() => {                                  // setTimeout(0) 4 ms'ye kıstırılır; MessageChannel kıstırılmaz
  if (typeof MessageChannel === 'undefined') return () => new Promise((c) => setTimeout(c, 0));
  return () => new Promise((c) => { const k = new MessageChannel(); k.port1.onmessage = () => { k.port1.close(); c(); }; k.port2.postMessage(0); });
})();

export class IptalHatasi extends Error { constructor(m = 'iptal') { super(m); this.name = 'IptalHatasi'; } }

/** Üreteci en çok `sure` ms'lik dilimlerle yürütür. iptal() doğruysa (ya da neden metni döndürürse) dilim arasında IptalHatasi atar. */
export async function parcali(ureten, { sure = 12, iptal, ilerleme } = {}) {
  for (;;) {
    const t = performance.now();
    let r;
    do {
      r = ureten.next();
      if (r.done) return r.value;
    } while (performance.now() - t < sure);
    if (ilerleme && sonlu(r.value)) ilerleme(r.value);
    await nefes();
    const dur = iptal && iptal();
    if (dur) { ureten.return(); throw new IptalHatasi(typeof dur === 'string' ? dur : 'iptal'); }
  }
}

/* ---------- MESAFE ---------- */
/** A → B. Yatay uzaklık sıfırsa yüzde ve azimut tanımsızdır. Azimut kuzeyden (−z) saat yönündedir. */
export function mesafe(a, b) {
  const e = b.x - a.x, g = b.z - a.z, yatay = Math.hypot(e, g);
  const dusey = sonlu(a.H) && sonlu(b.H) ? b.H - a.H : null;
  return {
    yatay, dusey,
    dogru: dusey === null ? null : Math.hypot(yatay, dusey),
    egimYuzde: yatay > 0 && dusey !== null ? 100 * dusey / yatay : null,
    aci: dusey === null || (yatay === 0 && dusey === 0) ? null : Math.atan2(dusey, yatay) / RAD,
    azimut: yatay > 0 ? (Math.atan2(e, -g) / RAD + 360) % 360 : null,
  };
}

/** Kırık çizgi: toplam yatay yol, toplam 3B kırık çizgi, uçlar arası YATAY uzaklık. Yüzey uzunluğu için profil(). */
export function yolOzeti(n) {
  if (!n || n.length < 2) return { yatay: null, dogru: null, uclarArasi: null };
  let yatay = 0, dogru = 0;
  for (let i = 1; i < n.length; i++) {
    const m = mesafe(n[i - 1], n[i]);
    yatay += m.yatay; dogru = dogru === null || m.dogru === null ? null : dogru + m.dogru;
  }
  return { yatay, dogru, uclarArasi: mesafe(n[0], n[n.length - 1]).yatay };
}

/* ---------- ÇOKGEN ---------- */
const yon2 = (ax, az, bx, bz, cx, cz) => (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
const imzaliAlan = (p) => {                             // ilk düğüme göre: büyük koordinatlarda da kararlı
  let s = 0; const [ox, oz] = p[0];
  for (let i = 1; i < p.length - 1; i++) s += (p[i][0] - ox) * (p[i + 1][1] - oz) - (p[i][1] - oz) * (p[i + 1][0] - ox);
  return s / 2;
};
const cokgenKutusu = (p) => {
  const k = { xmin: Infinity, xmax: -Infinity, zmin: Infinity, zmax: -Infinity };
  for (const [x, z] of p) { if (x < k.xmin) k.xmin = x; if (x > k.xmax) k.xmax = x; if (z < k.zmin) k.zmin = z; if (z > k.zmax) k.zmax = z; }
  return k;
};

export function icinde(x, z, p) {
  let ic = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const zi = p[i][1], zj = p[j][1];
    if ((zi > z) !== (zj > z) && x < (p[j][0] - p[i][0]) * (z - zi) / (zj - zi) + p[i][0]) ic = !ic;
  }
  return ic;
}

/** neden: null | 'az-nokta' | 'yinelenen' | 'sifir-alan' | 'kendini-kesiyor'. Son düğüm ilki YİNELEMEZ. */
export function cokgenDenetle(p) {
  const kotu = (neden) => ({ gecerli: false, neden, alan: null });
  if (!p || p.length < 3 || !p.every((q) => sonlu(q[0]) && sonlu(q[1]))) return kotu('az-nokta');
  const n = p.length, k = cokgenKutusu(p), olc = Math.max(k.xmax - k.xmin, k.zmax - k.zmin), eu = olc * 1e-9, ea = olc * olc * 1e-12;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++)
    if (Math.abs(p[i][0] - p[j][0]) <= eu && Math.abs(p[i][1] - p[j][1]) <= eu) return kotu('yinelenen');
  // Bütün düğümler bir doğru üzerindeyse alan yoktur
  let uzak = 0, ud = 0;
  for (let i = 1; i < n; i++) { const d = Math.hypot(p[i][0] - p[0][0], p[i][1] - p[0][1]); if (d > ud) { ud = d; uzak = i; } }
  if (p.every((q) => Math.abs(yon2(p[0][0], p[0][1], p[uzak][0], p[uzak][1], q[0], q[1])) <= ea)) return kotu('sifir-alan');
  const isaret = (v) => (v > ea ? 1 : v < -ea ? -1 : 0);
  const ustunde = (a, b, q) => Math.min(a[0], b[0]) - eu <= q[0] && q[0] <= Math.max(a[0], b[0]) + eu && Math.min(a[1], b[1]) - eu <= q[1] && q[1] <= Math.max(a[1], b[1]) + eu;
  for (let i = 0; i < n; i++) {
    const a = p[i], b = p[(i + 1) % n], c = p[(i + 2) % n];
    if (!isaret(yon2(a[0], a[1], b[0], b[1], c[0], c[1])) && (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]) < 0) return kotu('kendini-kesiyor'); // geri katlanan kenar
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;             // komşu kenarlar ortak düğümde buluşur
      const d = p[j], e = p[(j + 1) % n];
      const s1 = isaret(yon2(a[0], a[1], b[0], b[1], d[0], d[1])), s2 = isaret(yon2(a[0], a[1], b[0], b[1], e[0], e[1]));
      const s3 = isaret(yon2(d[0], d[1], e[0], e[1], a[0], a[1])), s4 = isaret(yon2(d[0], d[1], e[0], e[1], b[0], b[1]));
      if ((s1 * s2 < 0 && s3 * s4 < 0) || (!s1 && ustunde(a, b, d)) || (!s2 && ustunde(a, b, e)) || (!s3 && ustunde(d, e, a)) || (!s4 && ustunde(d, e, b))) return kotu('kendini-kesiyor');
    }
  }
  const alan = Math.abs(imzaliAlan(p));
  return alan <= ea ? kotu('sifir-alan') : { gecerli: true, neden: null, alan };
}

/** Kulak kesme; içbükey çokgen ve iki çizim yönü de olur. Düğüm sırası girdi dizinleridir. */
export function ucgenle(p) {
  const n = p.length, son = [];
  if (n < 3) return son;
  const s = imzaliAlan(p) < 0 ? -1 : 1, k = cokgenKutusu(p), ea = Math.max(k.xmax - k.xmin, k.zmax - k.zmin) ** 2 * 1e-13;
  const d = Array.from({ length: n }, (_, i) => i);
  const don = (a, b, c) => s * yon2(p[a][0], p[a][1], p[b][0], p[b][1], p[c][0], p[c][1]);
  let sayac = 0;
  while (d.length > 3 && sayac++ < n * n) {
    let kesildi = false;
    for (let i = 0; i < d.length; i++) {
      const a = d[(i + d.length - 1) % d.length], b = d[i], c = d[(i + 1) % d.length], t = don(a, b, c);
      if (t < -ea) continue;
      if (t <= ea) { d.splice(i, 1); kesildi = true; break; }      // aynı doğru üstündeki düğüm alan taşımaz
      let bos = true;
      for (const q of d) if (q !== a && q !== b && q !== c && don(a, b, q) >= -ea && don(b, c, q) >= -ea && don(c, a, q) >= -ea) { bos = false; break; }
      if (!bos) continue;
      son.push([a, b, c]); d.splice(i, 1); kesildi = true; break;
    }
    if (!kesildi) break;                                // yalnız geçersiz (kendini kesen) çokgende olur; önce cokgenDenetle
  }
  if (d.length === 3 && Math.abs(don(d[0], d[1], d[2])) > ea) son.push([d[0], d[1], d[2]]);
  return son;
}

/* Dışbükey parçalar: her parça yarım düzlem dizisi [nx,nz,c…], içeride nx·x + nz·z + c ≥ 0. */
function disbukeyParcalar(p) {
  const s = imzaliAlan(p) < 0 ? -1 : 1, n = p.length;
  const disbukey = n <= 200 && p.every((a, i) => { const b = p[(i + 1) % n], c = p[(i + 2) % n]; return s * yon2(a[0], a[1], b[0], b[1], c[0], c[1]) >= 0; });
  return (disbukey ? [p] : ucgenle(p).map((u) => u.map((i) => p[i]))).map(yarimDuzlemler);
}
function yarimDuzlemler(p) {
  const s = imzaliAlan(p) < 0 ? -1 : 1, y = new Float64Array(p.length * 3);
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length], u = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    y[i * 3] = -s * (b[1] - a[1]) / u; y[i * 3 + 1] = s * (b[0] - a[0]) / u; y[i * 3 + 2] = -(y[i * 3] * a[0] + y[i * 3 + 1] * a[1]);
  }
  return y;
}

/* Sutherland–Hodgman, ayırmasız. Çokgen [x,H,z,…] düz tampondadır; yeni köşede H kenar boyunca doğrusaldır
   (üçgen düzleminin kendisi). Kırpan: nx·x + nh·H + nz·z + c ≥ 0. */
const TB = [new Float64Array(768), new Float64Array(768), new Float64Array(768)];
function kirpDuzlem(g, n, c, nx, nh, nz, k) {
  if (!n) return 0;
  let m = 0, i = (n - 1) * 3, ax = g[i], ah = g[i + 1], az = g[i + 2], da = nx * ax + nh * ah + nz * az + k;
  for (let j = 0; j < n; j++) {
    i = j * 3; const bx = g[i], bh = g[i + 1], bz = g[i + 2], db = nx * bx + nh * bh + nz * bz + k;
    if ((da > 0 && db < 0) || (da < 0 && db > 0)) { const t = da / (da - db); c[m++] = ax + t * (bx - ax); c[m++] = ah + t * (bh - ah); c[m++] = az + t * (bz - az); }
    if (db >= 0) { c[m++] = bx; c[m++] = bh; c[m++] = bz; }
    ax = bx; ah = bh; az = bz; da = db;
  }
  return m / 3;
}
/* tri TB[0]'dadır; sonuç [tampon, köşe sayısı] yerine modül değişkenlerinde (sıcak döngüde ayırma olmasın). */
let kT = TB[0];
function kirpParca(yd) {
  let g = TB[0], c = TB[1], n = 3;
  for (let i = 0; i < yd.length && n; i += 3) { n = kirpDuzlem(g, n, c, yd[i], 0, yd[i + 1], yd[i + 2]); const t = g === TB[0] ? TB[2] : g; g = c; c = t; }
  kT = g; return n;
}

/** Üçgeni dışbükey çokgene kırpar. tri = [ax,aH,az, bx,bH,bz, cx,cH,cz]; sonuç [[x,H,z],…] (boş olabilir). */
export function ucgenKirp(tri, p) {
  TB[0].set(tri); const n = kirpParca(yarimDuzlemler(p)), s = [];
  for (let i = 0; i < n; i++) {
    const q = [kT[i * 3], kT[i * 3 + 1], kT[i * 3 + 2]], o = s[s.length - 1];
    if (!o || o[0] !== q[0] || o[1] !== q[1] || o[2] !== q[2]) s.push(q);
  }
  while (s.length > 1 && s[0].every((v, i) => v === s[s.length - 1][i])) s.pop();
  return s.length < 3 ? [] : s;
}

/* Çokgen bölgesi: kaba hücre sınıflaması (0 dışarı, 1 içeri, 2 sınır) + dışbükey parçalar. Sınıf yalnız hızlandırır;
   sınıra değen her üçgen gerçekten kırpılır. */
const BG = 128;
function bolge(p) {
  const k = cokgenKutusu(p), sx = BG / (k.xmax - k.xmin), sz = BG / (k.zmax - k.zmin), s = new Uint8Array(BG * BG);
  const kis = (v) => (v < 0 ? 0 : v > BG - 1 ? BG - 1 : v), e = 1e-6;
  for (let i = 0; i < p.length; i++) {
    let [ax, az] = p[i], [bx, bz] = p[(i + 1) % p.length];
    ax = (ax - k.xmin) * sx; bx = (bx - k.xmin) * sx; az = (az - k.zmin) * sz; bz = (bz - k.zmin) * sz;
    if (az > bz) { [ax, bx] = [bx, ax]; [az, bz] = [bz, az]; }
    for (let r = kis(Math.floor(az - e)); r <= kis(Math.floor(bz + e)); r++) {
      let u = ax, v = bx;
      if (bz - az > 1e-9) { const f = (z) => ax + (bx - ax) * Math.min(1, Math.max(0, (z - az) / (bz - az))); u = f(r - e); v = f(r + 1 + e); }
      for (let c = kis(Math.floor(Math.min(u, v) - e)); c <= kis(Math.floor(Math.max(u, v) + e)); c++) s[r * BG + c] = 2;
    }
  }
  for (let r = 0; r < BG; r++) for (let c = 0; c < BG; c++) if (!s[r * BG + c]) s[r * BG + c] = icinde(k.xmin + (c + .5) / sx, k.zmin + (r + .5) / sz, p) ? 1 : 0;
  const kutuda = (xa, xb, za, zb) => {                   // 0 dışarı, 1 tümüyle içeri, 2 kırp
    if (xb < k.xmin || xa > k.xmax || zb < k.zmin || za > k.zmax) return 0;
    if (xa < k.xmin || xb > k.xmax || za < k.zmin || zb > k.zmax) return 2;
    const c0 = kis((xa - k.xmin) * sx | 0), c1 = kis((xb - k.xmin) * sx | 0), r0 = kis((za - k.zmin) * sz | 0), r1 = kis((zb - k.zmin) * sz | 0);
    const ilk = s[r0 * BG + c0];
    if (ilk === 2) return 2;
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (s[r * BG + c] !== ilk) return 2;
    return ilk;
  };
  return { kutu: k, kutuda, parcalar: disbukeyParcalar(p) };
}

/* Üst üste yüzey denetimi: çokgen içinde düzenli örnek noktaları; birden çok üçgenin örttüğü nokta = çok katlı yüzey. */
const OG = 256;
function katSayaci(p) {
  const k = cokgenKutusu(p), ax = (k.xmax - k.xmin) / OG, az = (k.zmax - k.zmin) / OG, ox = k.xmin + .381966 * ax, oz = k.zmin + .618034 * az;
  const ic = new Uint8Array(OG * OG), say = new Uint8Array(OG * OG); let top = 0;
  for (let r = 0; r < OG; r++) for (let c = 0; c < OG; c++) if (icinde(ox + c * ax, oz + r * az, p)) { ic[r * OG + c] = 1; top++; }
  return {
    isaretle(x1, z1, x2, z2, x3, z3, a2) {              // a2: imzalı iki kat izdüşüm alanı
      const xa = Math.min(x1, x2, x3), xb = Math.max(x1, x2, x3), c0 = Math.max(0, Math.ceil((xa - ox) / ax)), c1 = Math.min(OG - 1, Math.floor((xb - ox) / ax));
      if (c0 > c1) return;
      const za = Math.min(z1, z2, z3), zb = Math.max(z1, z2, z3), r0 = Math.max(0, Math.ceil((za - oz) / az)), r1 = Math.min(OG - 1, Math.floor((zb - oz) / az));
      const s = a2 < 0 ? -1 : 1;
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
        const i = r * OG + c; if (!ic[i] || say[i] === 255) continue;
        const x = ox + c * ax, z = oz + r * az;
        if (s * yon2(x1, z1, x2, z2, x, z) > 0 && s * yon2(x2, z2, x3, z3, x, z) > 0 && s * yon2(x3, z3, x1, z1, x, z) > 0) say[i]++;
      }
    },
    ozet() { let v = 0, f = 0; for (let i = 0; i < say.length; i++) if (ic[i] && say[i]) { v++; if (say[i] > 1) f++; } return { kapsama: top ? v / top : 0, ustUste: top ? f / top : 0 }; },
  };
}

/* ---------- YÜZEYLER ---------- */
const kutuKesisir = (k, xa, xb, za, zb) => !k || (xb >= k.xmin && xa <= k.xmax && zb >= k.zmin && za <= k.zmax);
const tumunu = (y) => (kutu, cb) => { const p = y.parcalar(kutu); for (let i = 0; i < p.n; i++) p.calistir(i, cb); };

/** Izgara yüzeyi: her karo iki üçgen, köşegen (r,c)–(r+1,c+1). Geri çağrının 10. değişkeni nitelik: 1 geçerli, 2 su, 3 şüpheli. */
export function izgaraYuzeyi(g) {
  const { w, h, x0, z0, dx, dz, H, maske } = g;
  if (!(w > 1 && h > 1 && dx > 0 && dz > 0)) throw new Error('ızgara tanımı geçersiz');
  const var_ = (i) => (maske ? maske[i] : 1) && H[i] === H[i];
  const y = {
    kaynak: 'dem', ayrinti: Math.min(dx, dz), izgara: g,
    kutu: { xmin: x0, xmax: x0 + (w - 1) * dx, zmin: z0, zmax: z0 + (h - 1) * dz },
    parcalar(k) {
      const c0 = k ? Math.max(0, Math.floor((k.xmin - x0) / dx - 1e-9)) : 0, c1 = k ? Math.min(w - 2, Math.floor((k.xmax - x0) / dx + 1e-9)) : w - 2;
      const r0 = k ? Math.max(0, Math.floor((k.zmin - z0) / dz - 1e-9)) : 0, r1 = k ? Math.min(h - 2, Math.floor((k.zmax - z0) / dz + 1e-9)) : h - 2;
      const en = c1 - c0 + 1, boy = r1 - r0 + 1; if (en <= 0 || boy <= 0) return { n: 0, calistir() {} };
      const adim = Math.max(1, Math.floor(40000 / en));
      return {
        n: Math.ceil(boy / adim),
        calistir(p, cb) {
          const son = Math.min(r1, r0 + (p + 1) * adim - 1);
          for (let r = r0 + p * adim; r <= son; r++) for (let c = c0; c <= c1; c++) {
            const a = r * w + c, b = a + 1, e = a + w, d = e + 1;
            if (!var_(a) || !var_(b) || !var_(e) || !var_(d)) continue;
            const xa = x0 + c * dx, xb = x0 + (c + 1) * dx, za = z0 + r * dz, zb = z0 + (r + 1) * dz;
            let m = 1, n = 1;
            if (maske && (maske[a] | maske[b] | maske[d] | maske[e]) !== 1) {
              m = maske[a] === 2 || maske[b] === 2 || maske[d] === 2 ? 2 : maske[a] === 3 || maske[b] === 3 || maske[d] === 3 ? 3 : 1;
              n = maske[a] === 2 || maske[d] === 2 || maske[e] === 2 ? 2 : maske[a] === 3 || maske[d] === 3 || maske[e] === 3 ? 3 : 1;
            }
            cb(xa, H[a], za, xb, H[b], za, xb, H[d], zb, m);
            cb(xa, H[a], za, xb, H[d], zb, xa, H[e], zb, n);
          }
        },
      };
    },
    kot(x, z) {
      const u = (x - x0) / dx, v = (z - z0) / dz, e = 1e-9 * Math.max(w, h);
      if (!(u >= -e && v >= -e && u <= w - 1 + e && v <= h - 1 + e)) return null;
      const cb = Math.min(w - 2, Math.max(0, Math.floor(u))), rb = Math.min(h - 2, Math.max(0, Math.floor(v)));
      for (let r = rb; r >= 0 && v - r <= 1 + e; r--) for (let c = cb; c >= 0 && u - c <= 1 + e; c--) { // hücre çizgisindeyse komşu karo da denenir
        const a = r * w + c, d = a + w + 1; if (!var_(a) || !var_(a + 1) || !var_(a + w) || !var_(d)) continue;
        const s = Math.min(1, Math.max(0, u - c)), t = Math.min(1, Math.max(0, v - r));
        return s >= t ? H[a] + s * (H[a + 1] - H[a]) + t * (H[d] - H[a + 1]) : H[a] + t * (H[a + w] - H[a]) + s * (H[d] - H[a + w]);
      }
      return null;
    },
    /** Kotun okunduğu üçgenin köşelerinden biri su mu? (ucgenler'in 10. değişkeniyle aynı kural) */
    suda(x, z) {
      if (!maske) return false;
      const u = (x - x0) / dx, v = (z - z0) / dz, c = Math.min(w - 2, Math.max(0, Math.floor(u))), r = Math.min(h - 2, Math.max(0, Math.floor(v))), a = r * w + c;
      return maske[a] === 2 || maske[a + w + 1] === 2 || maske[u - c >= v - r ? a + 1 : a + w] === 2;
    },
  };
  y.ucgenler = tumunu(y); return y;
}

/** Üçgen ağ yüzeyi. konumlar [x,H,z,…]; matris (isteğe bağlı) sütun öncelikli 16 öğe: konum → (x, H, z).
    Kotta en üst yüzey geçerlidir (yukarıdan bakış). Uzamsal dizin ilk nokta/kesit isteğinde bir kez kurulur. */
export function agYuzeyi(P, D = null, M = null) {
  const nU = Math.floor((D ? D.length : P.length / 3) / 3), q = new Float64Array(9);
  const m = M ? Float64Array.from(M) : null;
  const kose = (i, o) => {
    i *= 3; const a = P[i], b = P[i + 1], c = P[i + 2];
    if (m) { q[o] = m[0] * a + m[4] * b + m[8] * c + m[12]; q[o + 1] = m[1] * a + m[5] * b + m[9] * c + m[13]; q[o + 2] = m[2] * a + m[6] * b + m[10] * c + m[14]; }
    else { q[o] = a; q[o + 1] = b; q[o + 2] = c; }
  };
  const al = (t) => { t *= 3; if (D) { kose(D[t], 0); kose(D[t + 1], 3); kose(D[t + 2], 6); } else { kose(t, 0); kose(t + 1, 3); kose(t + 2, 6); } };
  const min3 = (a, b, c) => (a < b ? (a < c ? a : c) : b < c ? b : c), max3 = (a, b, c) => (a > b ? (a > c ? a : c) : b > c ? b : c);
  // Ayrıntı: eşit aralıklı en çok 3000 üçgenin yatay kenar uzunluğu ortancası
  const kenar = [];
  for (let t = 0, a = Math.max(1, Math.floor(nU / 3000)); t < nU; t += a) { al(t); kenar.push(Math.hypot(q[3] - q[0], q[5] - q[2]), Math.hypot(q[6] - q[3], q[8] - q[5]), Math.hypot(q[0] - q[6], q[2] - q[8])); }
  kenar.sort((a, b) => a - b);
  let dz = null;                                          // { k, gw, gh, sx, sz, bas, liste }
  const ILK = 65536;
  const y = {
    kaynak: 'ag', ayrinti: kenar[kenar.length >> 1] || 0, ucgenSayisi: nU, kutu: null,
    *hazirla() {
      if (dz || !nU) return;
      const s = new Float64Array([Infinity, -Infinity, Infinity, -Infinity]), nV = P.length / 3;    // döngüler üreteç dışında: derleyici iyileştirebilsin
      const olc = (i, e) => { for (; i < e; i++) { kose(i, 0); const x = q[0], z = q[2]; if (x < s[0]) s[0] = x; if (x > s[1]) s[1] = x; if (z < s[2]) s[2] = z; if (z > s[3]) s[3] = z; } };
      for (let i = 0; i < nV; i += ILK * 2) { olc(i, Math.min(nV, i + ILK * 2)); yield .1 * i / nV; }
      const k = { xmin: s[0], xmax: s[1], zmin: s[2], zmax: s[3] }, x0 = s[0], z0 = s[2];
      const gen = s[1] - x0 || 1, der = s[3] - z0 || 1, hedef = Math.min(1 << 20, Math.max(1, nU / 12)), o = Math.sqrt(gen * der / hedef) || 1;
      const gw = Math.min(8192, Math.max(1, Math.ceil(gen / o))), gh = Math.min(8192, Math.max(1, Math.ceil(der / o))), sx = gw / gen, sz = gh / der;
      const ck = (v) => { v = (v - x0) * sx | 0; return v < 0 ? 0 : v >= gw ? gw - 1 : v; }, rk = (v) => { v = (v - z0) * sz | 0; return v < 0 ? 0 : v >= gh ? gh - 1 : v; };
      const bas = new Uint32Array(gw * gh + 1);
      const isle = (t, e, liste, dolu) => {               // liste yoksa say, varsa yerleştir
        for (; t < e; t++) {
          al(t); const c0 = ck(min3(q[0], q[3], q[6])), c1 = ck(max3(q[0], q[3], q[6])), r0 = rk(min3(q[2], q[5], q[8])), r1 = rk(max3(q[2], q[5], q[8]));
          for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) { const h = r * gw + c; if (liste) liste[dolu[h]++] = t; else bas[h + 1]++; }
        }
      };
      for (let t = 0; t < nU; t += ILK) { isle(t, Math.min(nU, t + ILK), null, null); yield .1 + .4 * t / nU; }
      for (let i = 0; i < gw * gh; i++) bas[i + 1] += bas[i];
      const liste = new Uint32Array(bas[gw * gh]), dolu = bas.slice(0, gw * gh);
      for (let t = 0; t < nU; t += ILK) { isle(t, Math.min(nU, t + ILK), liste, dolu); yield .5 + .5 * t / nU; }
      y.kutu = k; dz = { k, gw, gh, bas, liste, ck, rk };
    },
    parcalar(k) {
      if (dz && k) {
        const g = dz.k; if (!kutuKesisir(k, g.xmin, g.xmax, g.zmin, g.zmax)) return { n: 0, calistir() {} };
        const { gw, bas, liste, ck, rk } = dz, c0 = ck(k.xmin), c1 = ck(k.xmax), r0 = rk(k.zmin), r1 = rk(k.zmax);
        const adim = Math.max(1, Math.floor(4000 / (c1 - c0 + 1)));
        return {
          n: Math.ceil((r1 - r0 + 1) / adim),
          calistir(p, cb) {
            for (let r = r0 + p * adim, son = Math.min(r1, r0 + (p + 1) * adim - 1); r <= son; r++) for (let c = c0; c <= c1; c++) {
              const h = r * gw + c;
              for (let i = bas[h]; i < bas[h + 1]; i++) {
                al(liste[i]);
                const xa = min3(q[0], q[3], q[6]), za = min3(q[2], q[5], q[8]);
                if (c !== Math.max(c0, ck(xa)) || r !== Math.max(r0, rk(za))) continue;     // çok hücreye yayılan üçgen bir kez
                if (!kutuKesisir(k, xa, max3(q[0], q[3], q[6]), za, max3(q[2], q[5], q[8]))) continue;
                cb(q[0], q[1], q[2], q[3], q[4], q[5], q[6], q[7], q[8], 1);
              }
            }
          },
        };
      }
      return {
        n: Math.ceil(nU / ILK),
        calistir(p, cb) {
          for (let t = p * ILK, son = Math.min(nU, t + ILK); t < son; t++) {
            al(t);
            if (k && (max3(q[0], q[3], q[6]) < k.xmin || min3(q[0], q[3], q[6]) > k.xmax || max3(q[2], q[5], q[8]) < k.zmin || min3(q[2], q[5], q[8]) > k.zmax)) continue;
            cb(q[0], q[1], q[2], q[3], q[4], q[5], q[6], q[7], q[8], 1);
          }
        },
      };
    },
    kot(x, z) {
      bitir(y.hazirla()); let en = null;
      y.ucgenler({ xmin: x, xmax: x, zmin: z, zmax: z }, (ax, aH, az, bx, bH, bz, cx, cH, cz) => {
        const a2 = yon2(ax, az, bx, bz, cx, cz); if (Math.abs(a2) < 1e-14 * ((bx - ax) ** 2 + (bz - az) ** 2 + (cx - ax) ** 2 + (cz - az) ** 2)) return;
        const u = yon2(x, z, bx, bz, cx, cz) / a2, v = yon2(ax, az, x, z, cx, cz) / a2, t = 1 - u - v;
        if (u < -1e-9 || v < -1e-9 || t < -1e-9) return;
        const H = u * aH + v * bH + t * cH; if (en === null || H > en) en = H;
      });
      return en;
    },
  };
  y.ucgenler = tumunu(y); return y;
}

/** Birden çok yüzeyi (ör. çok parçalı GLB) tek yüzey gibi gezer. Kot: en üstteki. */
export function birlesikYuzey(l) {
  if (l.length === 1) return l[0];
  const y = {
    kaynak: l[0].kaynak, ayrinti: Math.min(...l.map((s) => s.ayrinti)), kutu: null,
    *hazirla() { for (const s of l) if (s.hazirla) yield* s.hazirla(); },
    parcalar(k) {
      const p = l.map((s) => s.parcalar(k));
      return { n: p.reduce((a, b) => a + b.n, 0), calistir(i, cb) { for (const b of p) { if (i < b.n) return b.calistir(i, cb); i -= b.n; } } };
    },
    kot(x, z) { let e = null; for (const s of l) { const h = s.kot(x, z); if (h !== null && (e === null || h > e)) e = h; } return e; },
  };
  y.ucgenler = tumunu(y); return y;
}

/* ---------- ALAN VE HACİM ---------- */
export const UST_USTE = { uyari: .001, ret: .02 };      // alan payı: üstünde uyarı / üstünde tek sonuç verilmez

/* Yüzeyi çokgene kırpar; her parçayı isle(tampon, köşe sayısı, imzalı2Alan, nitelik) ile verir. */
function* kirparakGez(yuzey, b, kat, isle) {
  const p = yuzey.parcalar(b.kutu), T = TB[0], dt = b.parcalar;
  const ucgen = (ax, aH, az, bx, bH, bz, cx, cH, cz, m) => {
    const a2 = yon2(ax, az, bx, bz, cx, cz);
    const s = b.kutuda(Math.min(ax, bx, cx), Math.max(ax, bx, cx), Math.min(az, bz, cz), Math.max(az, bz, cz));
    if (!s || !(aH === aH && bH === bH && cH === cH)) return;
    const dusey = Math.abs(a2) <= 1e-12 * ((bx - ax) ** 2 + (bz - az) ** 2 + (cx - ax) ** 2 + (cz - az) ** 2);
    if (!dusey) kat.isaretle(ax, az, bx, bz, cx, cz, a2);
    if (s === 1) { T[0] = ax; T[1] = aH; T[2] = az; T[3] = bx; T[4] = bH; T[5] = bz; T[6] = cx; T[7] = cH; T[8] = cz; isle(T, 3, m); return; }
    for (let j = 0; j < dt.length; j++) {
      T[0] = ax; T[1] = aH; T[2] = az; T[3] = bx; T[4] = bH; T[5] = bz; T[6] = cx; T[7] = cH; T[8] = cz;
      const n = kirpParca(dt[j]); if (n < 3) continue;
      if (dusey && j && oncekinde(dt, j, n)) continue;  // düşey yüz iç köşegenin tam üstündeyse iki parçada sayılmasın
      isle(kT, n, m);
    }
  };
  for (let i = 0; i < p.n; i++) { p.calistir(i, ucgen); yield (i + 1) / p.n; }
}
function oncekinde(dt, j, n) {
  let x = 0, z = 0; for (let i = 0; i < n; i++) { x += kT[i * 3] / n; z += kT[i * 3 + 2] / n; }
  for (let i = 0; i < j; i++) { const y = dt[i]; let ic = true; for (let e = 0; e < y.length; e += 3) if (y[e] * x + y[e + 1] * z + y[e + 2] < -1e-9) { ic = false; break; } if (ic) return true; }
  return false;
}
/* ustUste: birden çok yüzeyin örttüğü alan payı (izdüşüm fazlası bir kıvrımı iki kez sayar; yalnız örnekleme kaçırırsa kullanılır). */
function kapsamOzeti(izdusum, plan, kat) {
  const o = kat.ozet(), ustUste = o.ustUste || Math.max(0, izdusum / plan - 1), uyari = ustUste > UST_USTE.uyari;
  const gecerli = uyari ? o.kapsama * plan : Math.min(izdusum, plan);
  return { gecerli, kapsama: Math.min(1, gecerli / plan), ustUste: uyari ? ustUste : 0, uyari, ret: ustUste > UST_USTE.ret };
}
class Toplam {                                           // Kahan; tipli dizi: kapanıştaki ondalık değişken her yazımda çöp üretir
  constructor() { this.d = new Float64Array(2); }
  ekle(v) { const d = this.d, s = d[0], y = v - d[1], t = s + y; d[1] = (t - s) - y; d[0] = t; }
  get deger() { return this.d[0]; }
}

/* En üst yüzeyin düzenli ızgarası (z-tampon): her düğümde onu örten üçgenlerin en yüksek kotu. Çatı, saçak ve bitki dahildir, zemin değildir. */
function* ustIzgaraUret(yuzey, kutu, adim) {
  const en = kutu.xmax - kutu.xmin, boy = kutu.zmax - kutu.zmin, a = adim > 0 ? adim : Math.max(yuzey.ayrinti / 2, Math.max(en, boy) / 1500);
  const w = Math.max(2, Math.ceil(en / a) + 1), h = Math.max(2, Math.ceil(boy / a) + 1), dx = en / (w - 1), dz = boy / (h - 1), x0 = kutu.xmin, z0 = kutu.zmin;
  const H = new Float64Array(w * h).fill(-Infinity), maske = new Uint8Array(w * h), p = yuzey.parcalar(kutu);
  const isle = (ax, aH, az, bx, bH, bz, cx, cH, cz) => {
    const a2 = yon2(ax, az, bx, bz, cx, cz); if (!a2) return;
    const c0 = Math.max(0, Math.ceil((Math.min(ax, bx, cx) - x0) / dx - 1e-6)), c1 = Math.min(w - 1, Math.floor((Math.max(ax, bx, cx) - x0) / dx + 1e-6)); if (c0 > c1) return;
    const r0 = Math.max(0, Math.ceil((Math.min(az, bz, cz) - z0) / dz - 1e-6)), r1 = Math.min(h - 1, Math.floor((Math.max(az, bz, cz) - z0) / dz + 1e-6));
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      const x = x0 + c * dx, z = z0 + r * dz, u = yon2(x, z, bx, bz, cx, cz) / a2, v = yon2(ax, az, x, z, cx, cz) / a2, t = 1 - u - v;
      if (u < -1e-9 || v < -1e-9 || t < -1e-9) continue;
      const k = u * aH + v * bH + t * cH, i = r * w + c; if (k > H[i]) { H[i] = k; maske[i] = 1; }
    }
  };
  for (let i = 0; i < p.n; i++) { p.calistir(i, isle); yield (i + 1) / p.n; }
  return { w, h, x0, z0, dx, dz, H, maske };
}
/* secenek.katman 'ust' ise ağ yerine en üst yüzeyin ızgarası ölçülür; 'tum' (varsayılan) özgün üçgenleri kırpar. */
function* katmanSec(yuzey, poly, sec) {
  if (!sec || sec.katman !== 'ust' || yuzey.kaynak === 'dem') return { yuzey, ek: { yontem: 'ucgen-kirpma' } };
  const g = yield* ustIzgaraUret(yuzey, cokgenKutusu(poly), sec.adim);
  return { yuzey: izgaraYuzeyi(g), ek: { yontem: 'ust-izgara', adim: Math.max(g.dx, g.dz) } };
}

/** planimetrik: çizilen çokgen; gecerliYatay: gerçek veriyle örtüşen kısım; oran = yuzeyAlani / gecerliYatay ("yüzey alanı oranı").
    Ek alanlar: neden, ustUsteOran, suOrani, supheliOrani, yontem. Çok katlı yüzey payı %2'yi aşarsa yüzey alanı ve oran verilmez
    (neden 'ust-uste'); kullanıcı açıkça seçerse secenek {katman:'ust', adim?} en üst yüzeyi düzenli ızgarayla YAKLAŞIK ölçer. */
function* alanUret(yuzey, poly, secenek) {
  const d = cokgenDenetle(poly);
  const bos = { planimetrik: null, gecerliYatay: null, yuzeyAlani: null, oran: null, kapsama: null, ustUsteUyari: false, ustUsteOran: 0, suOrani: null, supheliOrani: null, neden: d.neden };
  if (!d.gecerli) return bos;
  const ks = yield* katmanSec(yuzey, poly, secenek); yuzey = ks.yuzey;
  const kat = katSayaci(poly), iz = new Toplam(), yz = new Toplam(), sp = new Float64Array(4);          // sp[2] su, sp[3] şüpheli izdüşüm
  yield* kirparakGez(yuzey, bolge(poly), kat, (t, n, m) => {
    const ax = t[0], aH = t[1], az = t[2]; let a = 0, s = 0;
    for (let i = 3; i < n * 3 - 3; i += 3) {
      const ux = t[i] - ax, uh = t[i + 1] - aH, uz = t[i + 2] - az, vx = t[i + 3] - ax, vh = t[i + 4] - aH, vz = t[i + 5] - az;
      const nx = uh * vz - uz * vh, nh = uz * vx - ux * vz, nz = ux * vh - uh * vx;
      a += Math.abs(nh) / 2; s += Math.sqrt(nx * nx + nh * nh + nz * nz) / 2;
    }
    iz.ekle(a); yz.ekle(s); sp[m] += a;
  });
  const k = kapsamOzeti(iz.deger, d.alan, kat), var_ = iz.deger > 0;
  return {
    planimetrik: d.alan, gecerliYatay: k.gecerli,
    yuzeyAlani: var_ && !k.ret ? yz.deger : null, oran: var_ && !k.ret ? yz.deger / iz.deger : null,
    kapsama: k.kapsama, ustUsteUyari: k.uyari, ustUsteOran: k.ustUste,
    suOrani: var_ ? sp[2] / iz.deger : null, supheliOrani: var_ ? sp[3] / iz.deger : null,
    neden: !var_ ? 'veri-yok' : k.ret ? 'ust-uste' : null, ...ks.ek,
  };
}

/* H = a + b·(x−ox) + c·(z−oz). Noktalar doğrusal ya da yetersizse null. Üç noktada tam düzlem, fazlasında en küçük kareler. */
export function duzlemUydur(n) {
  n = n.filter((p) => p && sonlu(p.H) && sonlu(p.x) && sonlu(p.z)); if (n.length < 3) return null;
  const N = n.length; let ox = 0, oz = 0, o = 0; for (const p of n) { ox += p.x / N; oz += p.z / N; o += p.H / N; }
  let xx = 0, xz = 0, zz = 0, xh = 0, zh = 0;
  for (const p of n) { const x = p.x - ox, z = p.z - oz, h = p.H - o; xx += x * x; xz += x * z; zz += z * z; xh += x * h; zh += z * h; }
  const det = xx * zz - xz * xz; if (!(det > 1e-9 * (xx + zz) ** 2)) return null;
  const b = (xh * zz - zh * xz) / det, c = (zh * xx - xh * xz) / det; let k = 0;
  for (const p of n) k += (p.H - o - b * (p.x - ox) - c * (p.z - oz)) ** 2;
  return { a: o, b, c, ox, oz, rms: Math.sqrt(k / N), n: N };
}
/* Üç referans noktasının oluşturduğu üçgen çok darsa düzlem dar yönde neredeyse serbesttir: birkaç cm'lik kot gürültüsü dik bir düzlem üretir.
   Üçgenin en küçük yüksekliği iki hücreden ve en uzun kenarın yirmide birinden küçükse referans kabul edilmez. */
export function ucNoktaDar([a, b, c], hucre = 0) {
  const en = Math.max(Math.hypot(b.x - a.x, b.z - a.z), Math.hypot(c.x - b.x, c.z - b.z), Math.hypot(a.x - c.x, a.z - c.z));
  return !(en > 0) || Math.abs(yon2(a.x, a.z, b.x, b.z, c.x, c.z)) / en < Math.max(2 * hucre, en / 20);
}

function referans(yuzey, poly, ref) {
  const sabit = (kot) => ({ a: kot, b: 0, c: 0, ox: 0, oz: 0 });
  if (!ref) return { neden: 'referans-yok' };
  if (ref.tur === 'sabit') return sonlu(ref.kot) ? { d: sabit(ref.kot), ref: { tur: 'sabit', kot: ref.kot } } : { neden: 'referans-yok' };
  if (ref.tur === 'duzlem') {
    const d = duzlemUydur((ref.noktalar || []).slice(0, 3));
    if (d && ucNoktaDar(ref.noktalar, yuzey.kaynak === 'dem' ? yuzey.ayrinti : 0)) return { neden: 'referans-dar' };
    return d ? { d, ref: { tur: 'duzlem', noktalar: ref.noktalar.slice(0, 3), duzlem: d } } : { neden: 'referans-dogrusal' };
  }
  const n = poly.map(([x, z]) => ({ x, z, H: yuzey.suda?.(x, z) ? null : yuzey.kot(x, z) })).filter((p) => p.H !== null);      // su üstündeki kot ölçüm değildir
  if (ref.tur === 'enalcak') {
    if (!n.length) return { neden: 'referans-veri-yok' };
    const e = n.reduce((a, b) => (b.H < a.H ? b : a));
    return { d: sabit(e.H), ref: { tur: 'enalcak', kot: e.H, nokta: e, gecerliDugum: n.length, dugum: poly.length } };
  }
  if (ref.tur === 'sinir') { const d = duzlemUydur(n); return d ? { d, ref: { tur: 'sinir', duzlem: d, gecerliDugum: n.length, dugum: poly.length } } : { neden: n.length < 3 ? 'referans-veri-yok' : 'referans-dogrusal' }; }
  return { neden: 'referans-yok' };
}

/** h = yüzey − referans. ust / alt ayrı ayrı pozitif, net = ust − alt. Sıfır hattında bölünür; enUst / enAlt kırpılmış köşelerden.
    secenek alan() ile aynıdır; referans kotları her durumda özgün yüzeyden okunur.
    Su (nitelik 2) hacme, uç değerlere, taban alanına ve kapsamaya KATILMAZ; payı suOrani'dır. Payı SU_RET'i aşarsa sonuç verilmez (neden 'su').
    refUzak: uydurulan düzlem, çokgenin köşelerinde yüzeyin kot aralığından bu aralığın kendisi kadar (en az 1 m) uzağa çıkıyor. */
export const SU_RET = .5;
function* hacimUret(yuzey, poly, ref, secenek) {
  const d = cokgenDenetle(poly);
  const bos = (neden) => ({ ust: null, alt: null, net: null, enUst: null, enAlt: null, tabanAlani: null, kapsama: null, ref: ref || null, ustUsteUyari: false, ustUsteOran: 0, suOrani: null, supheliOrani: null, neden });
  if (!d.gecerli) return bos(d.neden);
  if (ref && (ref.tur === 'enalcak' || ref.tur === 'sinir') && yuzey.hazirla) yield* yuzey.hazirla();
  const r = referans(yuzey, poly, ref); if (r.neden) return bos(r.neden);
  const ks = yield* katmanSec(yuzey, poly, secenek); yuzey = ks.yuzey;
  const { a, b, c, ox, oz } = r.d, kat = katSayaci(poly), iz = new Toplam(), U = new Toplam(), A = new Toplam(), G = new Float64Array(768), K = new Float64Array(768);
  const sp = new Float64Array(4), uc = new Float64Array(8);   // uc: en üst fark + (x,H,z), en alt fark + (x,H,z)
  // Dışbükey parça + doğrusal h → üçgen yelpazesi: izdüşüm alanı × üç köşe farkının ortalaması
  const hc = (t, n) => { let v = 0; for (let i = 3; i < n * 3 - 3; i += 3) v += Math.abs(yon2(t[0], t[2], t[i], t[i + 2], t[i + 3], t[i + 5])) * (t[1] + t[i + 1] + t[i + 4]); return v / 6; };
  const ky = new Float64Array([Infinity, -Infinity]);       // çokgen içindeki yüzeyin kot aralığı (su hariç)
  yield* kirparakGez(yuzey, bolge(poly), kat, (t, n, m) => {
    let al = 0, en = -Infinity, dk = Infinity;
    for (let i = 3; i < n * 3 - 3; i += 3) al += Math.abs(yon2(t[0], t[2], t[i], t[i + 2], t[i + 3], t[i + 5])) / 2;
    if (m === 2) { iz.ekle(al); sp[2] += al; return; }
    for (let i = 0; i < n * 3; i += 3) {
      if (t[i + 1] < ky[0]) ky[0] = t[i + 1]; if (t[i + 1] > ky[1]) ky[1] = t[i + 1];
      const h = t[i + 1] - (a + b * (t[i] - ox) + c * (t[i + 2] - oz));
      G[i] = t[i]; G[i + 1] = h; G[i + 2] = t[i + 2];
      if (h > en) en = h; if (h < dk) dk = h;
      const j = h > uc[0] ? 0 : -h > uc[4] ? 4 : -1; if (j >= 0) { uc[j] = Math.abs(h); uc[j + 1] = t[i]; uc[j + 2] = t[i + 1]; uc[j + 3] = t[i + 2]; }
    }
    iz.ekle(al); sp[m] += al;
    if (dk >= 0) U.ekle(hc(G, n)); else if (en <= 0) A.ekle(-hc(G, n));
    else { U.ekle(hc(K, kirpDuzlem(G, n, K, 0, 1, 0, 0))); A.ekle(-hc(K, kirpDuzlem(G, n, K, 0, -1, 0, 0))); }
  });
  const k = kapsamOzeti(iz.deger, d.alan, kat), var_ = iz.deger > 0, nk = (j) => (uc[j] > 0 ? { x: uc[j + 1], H: uc[j + 2], z: uc[j + 3] } : null);
  const su = var_ ? sp[2] / iz.deger : 0, s = bos(!var_ ? 'veri-yok' : k.ret ? 'ust-uste' : su > SU_RET ? 'su' : null), ar = Math.max(1, ky[1] - ky[0]);
  const refUzak = !!r.ref.duzlem && poly.some(([x, z]) => { const q = a + b * (x - ox) + c * (z - oz); return q < ky[0] - ar || q > ky[1] + ar; });
  Object.assign(s, { tabanAlani: k.gecerli * (1 - su), kapsama: k.kapsama * (1 - su), suOrani: var_ ? su : null, ref: r.ref, refUzak, ustUsteUyari: k.uyari, ustUsteOran: k.ustUste, ...ks.ek });
  if (!s.neden) Object.assign(s, { ust: U.deger, alt: A.deger, net: U.deger - A.deger, enUst: uc[0], enAlt: uc[4], enUstNokta: nk(0), enAltNokta: nk(4), supheliOrani: sp[3] / iz.deger });
  return s;
}

/* ---------- PROFİL ---------- */
/** hat: [{x,z}|[x,z],…]. Kesit, hattın üçgen sınırlarıyla gerçek kesişimlerinden kurulur; düzenli örnekler (`ara:true`) bunların
    arasına doğrusal eklenir, yeni ölçüm değildir. Boşluk örnekleri H:null ile yerinde durur. netFark yalnız iki uç da geçerliyse verilir.
    secenek: aralik (m), enFazla: `ornekler`e (grafik ve çizgi) yazılan kırılma noktası üst sınırı; aşılırsa yalnız düzenli örnekler + uçlar + uç değerler tutulur.
    Bu sınır sonuçları ETKİLEMEZ: çıkış, iniş ve yüzey boyu her zaman tam kırılma dizisinden toplanır; `tam` ([d,H,d,H…] parçalar, parcalar ile aynı
    sırada; yalnız seyreltildiyse dolu) kesisimler() ve kotOku() içindir. hat: {n: yinelenen noktaları atılmış düğümler [x,z], d: düğümlerin uzaklığı}. */
function* profilUret(yuzey, hat, { aralik, enFazla = 4000 } = {}) {
  const n = (hat || []).map((p) => [px(p), pz(p)]).filter((p, i, a) => sonlu(p[0]) && sonlu(p[1]) && (!i || p[0] !== a[i - 1][0] || p[1] !== a[i - 1][1]));
  const dg = [0]; for (let i = 1; i < n.length; i++) dg.push(dg[i - 1] + Math.hypot(n[i][0] - n[i - 1][0], n[i][1] - n[i - 1][1]));
  const L = dg[dg.length - 1];
  const s = { ornekler: [], parcalar: [], toplam: L, gecerliUzunluk: 0, gecerliOran: L > 0 ? 0 : null, enUzunBosluk: L, veriMin: null, veriMaks: null, netFark: null, cikis: null, inis: null, yuzeyUzunlugu: null, aralik: null, catlakToleransi: null, dugumler: dg, hat: { n, d: dg }, tam: null, kaynak: yuzey.kaynak, neden: null };
  if (!(L > 0)) { s.neden = 'az-nokta'; return s; }
  const ay = yuzey.ayrinti || L / 500;
  const adim = s.aralik = Math.max(L / 20000, aralik > 0 ? aralik : Math.min(L / 100, Math.max(ay / 2, L / 1000)));
  if (yuzey.hazirla) yield* yuzey.hazirla();

  // 1) Hat–üçgen kesişim aralıkları
  const iv = [], boy = Math.max(64 * ay, L / 256);
  for (let j = 1; j < n.length; j++) {
    const [ax, az] = n[j - 1], u = dg[j] - dg[j - 1], ex = (n[j][0] - ax) / u, ez = (n[j][1] - az) / u, kac = Math.ceil(u / boy);
    for (let b = 0; b < kac; b++) {
      const ta = u * b / kac, tb = u * (b + 1) / kac, x1 = ax + ex * ta, x2 = ax + ex * tb, z1 = az + ez * ta, z2 = az + ez * tb, py = 1e-6 * boy;
      yuzey.ucgenler({ xmin: Math.min(x1, x2) - py, xmax: Math.max(x1, x2) + py, zmin: Math.min(z1, z2) - py, zmax: Math.max(z1, z2) + py }, (px_, pH, pz_, qx, qH, qz, rx, rH, rz) => {
        const a2 = yon2(px_, pz_, qx, qz, rx, rz), bk = (qx - px_) ** 2 + (qz - pz_) ** 2 + (rx - px_) ** 2 + (rz - pz_) ** 2;
        if (Math.abs(a2) <= 1e-12 * bk || !(pH === pH && qH === qH && rH === rH)) return;         // düşey yüz kesitte aralık oluşturmaz
        const g = a2 < 0 ? -1 : 1; let t0 = 0, t1 = u;
        for (let e = 0; e < 3; e++) {
          const kx = e === 0 ? px_ : e === 1 ? qx : rx, kz = e === 0 ? pz_ : e === 1 ? qz : rz, lx = e === 0 ? qx : e === 1 ? rx : px_, lz = e === 0 ? qz : e === 1 ? rz : pz_;
          const c0 = g * ((lx - kx) * (az - kz) - (lz - kz) * (ax - kx)), c1 = g * ((lx - kx) * ez - (lz - kz) * ex), kb = Math.hypot(lx - kx, lz - kz);
          if (Math.abs(c1) <= 1e-12 * kb) { if (c0 < -1e-9 * kb) return; } else { const t = -c0 / c1; if (c1 > 0) { if (t > t0) t0 = t; } else if (t < t1) t1 = t; }
        }
        if (t1 - t0 <= 1e-9 * L || t0 >= tb || t0 < ta) return;                                      // her aralık, başladığı dilimde bir kez
        const gx = ((qH - pH) * (rz - pz_) - (rH - pH) * (qz - pz_)) / a2, gz = ((rH - pH) * (qx - px_) - (qH - pH) * (rx - px_)) / a2;
        const en = Math.max(pH, qH, rH), dk = Math.min(pH, qH, rH), kot = (t) => Math.min(en, Math.max(dk, pH + gx * (ax + ex * t - px_) + gz * (az + ez * t - pz_)));
        iv.push({ a: dg[j - 1] + t0, b: dg[j - 1] + t1, h: kot(t0), k: kot(t1) });
      });
      if (!(b & 7)) yield .8 * (dg[j - 1] + tb) / L;
    }
  }
  iv.sort((p, q) => p.a - q.a);

  // 2) Üst zarf: parça = [[d,H],…]. Ağda parça dikişlerindeki çatlak (Draco nicemlemesi, birkaç cm) boşluk sayılmaz: kenar
  //    uzunluğunun 1/4'ü ve hattın %1'i altı. Izgarada hoşgörü yalnız yuvarlama içindir.
  const tol = s.catlakToleransi = Math.max(1e-9 * L, (yuzey.kaynak === 'ag' ? .25 : 1e-6) * Math.min(ay, L / (yuzey.kaynak === 'ag' ? 25 : 1))), e0 = 1e-9 * L, kir = [];
  for (const v of iv) kir.push(v.a, v.b); kir.sort((a, b) => a - b);
  const parca = []; let akt = [], sira = 0, son = -Infinity;
  const ekle = (d, h, bas) => {                           // bas: yeni aralığın başı; önceki uçtan uzaksa arada veri yok demektir
    let p = parca[parca.length - 1];
    if (!p || (bas && d - son > tol)) parca.push(p = []);
    const o = p[p.length - 1];
    if (!o || Math.abs(d - o[0]) > e0 || Math.abs(h - o[1]) > 1e-9 * (1 + Math.abs(h))) p.push([d, h]);   // düşey basamakta aynı d'de iki kot kalır
    son = d;
  };
  for (let i = 0, u = kir.length ? kir[0] : 0; i < kir.length; i++) {
    const v = kir[i]; if (v - u <= e0) continue;
    while (sira < iv.length && iv[sira].a <= u + e0) akt.push(iv[sira++]);
    akt = akt.filter((q) => q.b > u + e0);
    if (akt.length) {
      const f = (q, t) => q.h + (q.k - q.h) * Math.min(1, Math.max(0, (t - q.a) / (q.b - q.a)));
      let s1 = akt[0], s2 = akt[0];
      for (const q of akt) {
        if (f(q, u) > f(s1, u) || (f(q, u) === f(s1, u) && f(q, v) > f(s1, v))) s1 = q;
        if (f(q, v) > f(s2, v) || (f(q, v) === f(s2, v) && f(q, u) > f(s2, u))) s2 = q;
      }
      ekle(u, f(s1, u), true);
      const fu = f(s1, u) - f(s2, u), fv = f(s2, v) - f(s1, v);
      if (s1 !== s2 && fu > 1e-9 && fv > 1e-9) { const t = u + (v - u) * fu / (fu + fv); ekle(t, f(s1, t)); }
      ekle(v, f(s2, v));
    }
    u = v;
  }

  // 3) Örnekler
  const gec = parca.filter((p) => p[p.length - 1][0] - p[0][0] > tol), sik = gec.reduce((a, p) => a + p.length, 0) <= enFazla;
  const or = s.ornekler; let jj = 1;
  const yer = (d) => { while (jj < n.length - 1 && d > dg[jj]) jj++; while (jj > 1 && d < dg[jj - 1]) jj--; const t = Math.min(1, Math.max(0, (d - dg[jj - 1]) / (dg[jj] - dg[jj - 1]))); return [n[jj - 1][0] + t * (n[jj][0] - n[jj - 1][0]), n[jj - 1][1] + t * (n[jj][1] - n[jj - 1][1])]; };
  const koy = (d, H, ara) => { const [x, z] = yer(d), o = { d, x, z, H }; if (ara) o.ara = true; or.push(o); };
  const bosluk = (a, b, uc0, uc1) => {                    // [a,b] veri yok; uç noktaların kendisi yalnız hattın ucundaysa eklenir
    const bas = or.length; if (uc0) koy(a, null);
    for (let k = Math.floor(a / adim) + 1; k * adim < b - e0; k++) if (k * adim > a + e0) koy(k * adim, null);
    if (uc1) koy(b, null); if (or.length === bas) koy((a + b) / 2, null);
  };
  let dk = null, en = null;
  for (const p of gec) for (const q of p) { if (!dk || q[1] < dk[1]) dk = q; if (!en || q[1] > en[1]) en = q; }
  let sonD = 0, enB = 0, gU = 0, ck = 0, in_ = 0, yu = 0;
  gec.forEach((p, i) => {
    const a = p[0][0], b = p[p.length - 1][0], ilk = i === 0;
    if (a - sonD > (ilk ? tol : 0)) { bosluk(sonD, a, ilk, false); enB = Math.max(enB, a - sonD); }
    const i0 = or.length, zor = sik ? p : p.filter((q, z) => z === 0 || z === p.length - 1 || q === dk || q === en || dg.some((d) => Math.abs(d - q[0]) <= e0));
    let k = Math.floor(a / adim) + 1, yp = 1;
    const ara = (d) => { while (yp < p.length - 1 && p[yp][0] < d) yp++; const u = p[yp - 1], v = p[yp], g = v[0] - u[0]; return g > 0 ? u[1] + (v[1] - u[1]) * (d - u[0]) / g : v[1]; };
    let dj = 0;
    for (let z = 0; z < zor.length; z++) {
      const q = zor[z];
      for (;;) {                                        // sıradaki düzenli örnek ya da hat düğümü
        while (dj < dg.length && dg[dj] <= (or.length > i0 ? or[or.length - 1].d : a) + e0) dj++;
        const dd = dj < dg.length ? dg[dj] : Infinity, dr = k * adim, d = Math.min(dd, dr);
        if (!(d < q[0] - e0) || !z) break;
        if (dr <= d) k++;
        if (d > or[or.length - 1].d + e0) koy(d, ara(d), true);
      }
      while (k * adim <= q[0] + e0) k++;
      koy(q[0], q[1]);
    }
    for (let z = 1; z < p.length; z++) { const f = p[z][1] - p[z - 1][1]; if (f > 0) ck += f; else in_ -= f; yu += Math.hypot(f, p[z][0] - p[z - 1][0]); }      // tam kırılma dizisi
    s.parcalar.push([i0, or.length - 1]); gU += b - a; sonD = b;
  });
  if (!sik) s.tam = gec.map((p) => { const t = new Float64Array(p.length * 2); p.forEach((q, i) => { t[2 * i] = q[0]; t[2 * i + 1] = q[1]; }); return t; });
  if (!gec.length) { bosluk(0, L, true, true); s.neden = 'veri-yok'; return s; }
  if (L - sonD > tol) { bosluk(sonD, L, false, true); enB = Math.max(enB, L - sonD); }
  const tam = L - gU <= tol;                            // yuvarlama artığı "%99,999" göstermesin
  Object.assign(s, { gecerliUzunluk: tam ? L : gU, gecerliOran: tam ? 1 : gU / L, enUzunBosluk: enB, veriMin: dk[1], veriMaks: en[1], cikis: ck, inis: in_, yuzeyUzunlugu: yu });
  const A = or[0].H, B = or[or.length - 1].H; if (A !== null && B !== null) s.netFark = B - A;
  return s;
}

/** Yalnız çizim içindir; özetlere karışmaz. En az 1 m'lik eksen, üstte ve altta %5 pay. */
export function eksen(mn, mx) {
  if (!sonlu(mn) || !sonlu(mx)) return { eksenMin: null, eksenMaks: null };
  const p = Math.max((mx - mn) * .05, (1 - (mx - mn)) / 2);
  return { eksenMin: mn - p, eksenMaks: mx + p };
}

/** Hattın başından d metre uzaktaki yer {x, z}. hat: profil sonucunun `hat` alanı. */
export function hatYeri({ n, d: g }, d) {
  let a = 0, b = g.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (g[m] <= d) a = m; else b = m; }
  const t = Math.min(1, Math.max(0, (d - g[a]) / (g[b] - g[a] || 1))); return { x: n[a][0] + t * (n[b][0] - n[a][0]), z: n[a][1] + t * (n[b][1] - n[a][1]) };
}
/** Hattın d metresindeki yer ve kot {d,x,z,H|null}; boşlukta H null. Seyreltilmiş sonuçta tam kırılma dizisinden okur. */
export function kotOku(p, d) {
  if (p.tam) {
    for (const t of p.tam) {
      let a = 0, b = t.length / 2 - 1; if (d < t[0] || d > t[2 * b]) continue;
      while (b - a > 1) { const m = (a + b) >> 1; if (t[2 * m] <= d) a = m; else b = m; }
      const g = t[2 * b] - t[2 * a], u = g > 0 ? (d - t[2 * a]) / g : 1; return { d, ...hatYeri(p.hat, d), H: t[2 * a + 1] + u * (t[2 * b + 1] - t[2 * a + 1]) };
    }
    return { d, ...hatYeri(p.hat, d), H: null };
  }
  const o = p.ornekler; let a = 0, b = o.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (o[m].d <= d) a = m; else b = m; }
  const u = o[a], v = o[b], t = v.d > u.d ? Math.min(1, Math.max(0, (d - u.d) / (v.d - u.d))) : 0, dolu = u.H != null && v.H != null && p.parcalar.some(([i, j]) => a >= i && b <= j);
  return { d, x: u.x + t * (v.x - u.x), z: u.z + t * (v.z - u.z), H: dolu ? u.H + t * (v.H - u.H) : t === 0 ? u.H : t === 1 ? v.H : null };
}

/** Seçili kotun kesitte geçtiği bütün yerler. Kural izohipsle aynıdır: H ≥ kot "üstte"; yalnız değen tepe iki kez sayılmaz. */
export function kesisimler(p, kot) {
  const s = [], o = p.ornekler, es = 1e-9 * (p.toplam || 1);
  if (p.tam) {                                           // grafik örnekleri seyreltilmiş: geçişler tam kırılma dizisinden
    for (const t of p.tam) for (let i = 2; i < t.length; i += 2) {
      const a = t[i - 1], b = t[i + 1]; if ((a >= kot) === (b >= kot)) continue;
      const d = t[i - 2] + (kot - a) / (b - a) * (t[i] - t[i - 2]), e = s[s.length - 1]; if (e && Math.abs(e.d - d) <= es) { s.pop(); continue; }
      s.push({ d, ...hatYeri(p.hat, d), H: kot });
    }
    return s;
  }
  for (const [i0, i1] of p.parcalar) for (let i = i0 + 1; i <= i1; i++) {
    const a = o[i - 1], b = o[i]; if ((a.H >= kot) === (b.H >= kot)) continue;
    const t = (kot - a.H) / (b.H - a.H), d = a.d + t * (b.d - a.d), e = s[s.length - 1];
    if (e && Math.abs(e.d - d) <= es) { s.pop(); continue; }      // tam kotta tepe noktası: değme, geçiş değil
    s.push({ d, x: a.x + t * (b.x - a.x), z: a.z + t * (b.z - a.z), H: kot });
  }
  return s;
}

/* ---------- İZOHİPS ---------- */
/* Parça uçları tamsayı düğüm kimliğidir; aynı kimlik = aynı kesişim noktası. Kot tam bir yüzey köşesine denk gelirse düğüm kenarın
   değil köşenindir: boyu sıfır parçalar ve iki yandan birer kez gelen sırt parçaları (yalnız değme) birbirini götürür.
   İkiden çok parçanın buluştuğu düğümde (kota tam eşit köşe) uçlar en düz devam edecek biçimde ikişer eşlenir: eğri yalnız veri ya da su
   sınırında açık kalır, içeride bölünmez. */
function zincirle(ham, nk, kf, kot) {                   // ham: uç çiftleri (düğüm no), nk: düğüm → [x,z], kf: düğüm köşede mi
  const cift = new Map(), kimlik = [];
  for (let i = 0; i < ham.length; i += 2) {
    const a = ham[i], b = ham[i + 1]; if (a === b) continue;
    if (kf[a] && kf[b]) { const k = Math.min(a, b) * 67108864 + Math.max(a, b); if (cift.has(k)) cift.delete(k); else cift.set(k, [a, b]); } else kimlik.push(a, b);
  }
  for (const [a, b] of cift.values()) kimlik.push(a, b);
  const uc = kimlik.length / 2;
  const N = nk.length / 2, bas = new Int32Array(N).fill(-1), son = new Int32Array(uc * 2), es = new Int32Array(uc * 2).fill(-1), kul = new Uint8Array(uc), cizgi = [];
  for (let i = 0; i < uc * 2; i++) { const d = kimlik[i]; son[i] = bas[d]; bas[d] = i; }                                  // i: yarım kenar, i ^ 1 öteki ucu
  const aci = (i) => { const d = kimlik[i], e = kimlik[i ^ 1]; return Math.atan2(nk[e * 2 + 1] - nk[d * 2 + 1], nk[e * 2] - nk[d * 2]); };
  for (let d = 0; d < N; d++) {
    const a = bas[d]; if (a < 0) continue; const b = son[a]; if (b < 0) continue;
    if (son[b] < 0) { es[a] = b; es[b] = a; continue; }
    const l = [], c = []; for (let i = a; i >= 0; i = son[i]) l.push([i, aci(i)]);
    for (let i = 0; i < l.length; i++) for (let j = 0; j < i; j++) c.push([Math.abs(Math.PI - Math.abs(l[i][1] - l[j][1])), l[i][0], l[j][0]]);
    c.sort((p, q) => p[0] - q[0]); for (const [, i, j] of c) if (es[i] < 0 && es[j] < 0) { es[i] = j; es[j] = i; }
  }
  const yuru = (i) => {                                   // i yarım kenarından başlar, eşi olmayan uca ya da başladığı kenara dek sürer
    const y = [kimlik[i]];
    for (; i >= 0 && !kul[i >> 1]; i = es[i ^ 1]) { kul[i >> 1] = 1; y.push(kimlik[i ^ 1]); }
    return y;
  };
  const yaz = (y) => {
    const t = [];
    for (const d of y) {
      const x = nk[d * 2], z = nk[d * 2 + 1], m = t.length;
      if (m && t[m - 1][0] === x && t[m - 1][1] === z) continue;
      t.push([x, z]);
    }
    const kapali = t.length > 3 && t[0][0] === t[t.length - 1][0] && t[0][1] === t[t.length - 1][1];
    if (t.length < 2) return;
    const f = new Float32Array(t.length * 2); let u = 0;
    for (let i = 0; i < t.length; i++) { f[i * 2] = t[i][0]; f[i * 2 + 1] = t[i][1]; if (i) u += Math.hypot(t[i][0] - t[i - 1][0], t[i][1] - t[i - 1][1]); }
    if (u > 0) cizgi.push({ kot, kapali, uzunluk: u, n: f });
  };
  for (let i = 0; i < uc * 2; i++) if (es[i] < 0 && !kul[i >> 1]) yaz(yuru(i));   // önce açık uçlar, sonra halkalar
  for (let i = 0; i < uc; i++) if (!kul[i]) yaz(yuru(i * 2));
  return cizgi.sort((a, b) => b.uzunluk - a.uzunluk);
}

/* 32×32 karoluk blokların en düşük/en yüksek kotu: kotun geçmediği blok atlanır. Izgara başına bir kez. */
const BLOK = 32, blokDefteri = new WeakMap();
function bloklar(g, su) {
  let d = blokDefteri.get(g); if (!d) blokDefteri.set(g, d = {}); if (d[su]) return d[su];
  const { w, h, H, maske } = g, bw = Math.ceil((w - 1) / BLOK), bh = Math.ceil((h - 1) / BLOK), mn = new Float64Array(bw * bh).fill(Infinity), mx = new Float64Array(bw * bh).fill(-Infinity);
  for (let r = 0; r < bh; r++) for (let c = 0; c < bw; c++) {
    let a = Infinity, b = -Infinity;
    for (let y = r * BLOK, ye = Math.min(h - 1, y + BLOK); y <= ye; y++) for (let x = c * BLOK, xe = Math.min(w - 1, x + BLOK); x <= xe; x++) {
      const i = y * w + x; if (maske && (!maske[i] || (maske[i] === 2 && !su))) continue; const v = H[i]; if (v < a) a = v; if (v > b) b = v;
    }
    mn[r * bw + c] = a; mx[r * bw + c] = b;
  }
  return (d[su] = { bw, bh, mn, mx });
}

/** Marching squares, doğrusal ara değer; eyerde dört köşenin ortalaması bağlar. H ≥ kot "üstte" sayılır: tam kottaki düz plato
    alan olarak doldurulmaz, dış sınırı bir kez çizilir; yalnız kota değen tepe/sırt çizgi üretmez. Kapalı eğride ilk nokta sonda yinelenir.
    Veri yok (0) ve su (2) içeren karolar atlanır; {su:true} suyu da işler. Sonuç uzundan kısaya sıralıdır. */
function* izohipsUret(g, kot, { su = false } = {}) {
  const { w, h, x0, z0, dx, dz, H, maske } = g, { bw, bh, mn, mx } = bloklar(g, su), ad = new Map(), nk = [], kf = [], km = [];
  const dugum = (dusey, i) => {                           // yatay kenar i→i+1, düşey kenar i→i+w; tam köşedeyse köşenin kimliği
    const j = dusey ? i + w : i + 1, ks = H[i] === kot ? i : H[j] === kot ? j : -1, a = ks >= 0 ? 2 * w * h + ks : dusey ? i + w * h : i; let d = ad.get(a); if (d !== undefined) return d;
    const r = Math.floor(i / w), c = i - r * w, t = (kot - H[i]) / (H[j] - H[i]);
    d = nk.length / 2; kf.push(ks >= 0); ad.set(a, d); nk.push(x0 + (dusey ? c : c + t) * dx, z0 + (dusey ? r + t : r) * dz); return d;
  };
  const yok = (i) => (maske && (!maske[i] || (maske[i] === 2 && !su))) || H[i] !== H[i];
  for (let R = 0; R < bh; R++) {
    for (let C = 0; C < bw; C++) {
      const b = R * bw + C; if (!(mx[b] >= kot && mn[b] < kot)) continue;
      for (let r = R * BLOK, re = Math.min(h - 1, r + BLOK); r < re; r++) for (let c = C * BLOK, ce = Math.min(w - 1, c + BLOK); c < ce; c++) {
        const i = r * w + c, j = i + w, A = H[i] >= kot, B = H[i + 1] >= kot, E = H[j + 1] >= kot, F = H[j] >= kot;
        if ((A === B && B === E && E === F) || yok(i) || yok(i + 1) || yok(j + 1) || yok(j)) continue;
        const us = () => dugum(false, i), sg = () => dugum(true, i + 1), al = () => dugum(false, j), sl = () => dugum(true, i);
        if (A === E && B === F) {                        // eyer: ortalama üstteyse üst köşeler birbirine bağlıdır, alttaki köşeler kesilir
          const ort = (H[i] + H[i + 1] + H[j + 1] + H[j]) / 4 >= kot;
          if (ort === A) km.push(us(), sg(), al(), sl()); else km.push(sl(), us(), sg(), al());
        } else {
          const k = []; if (A !== B) k.push(us()); if (B !== E) k.push(sg()); if (E !== F) k.push(al()); if (F !== A) k.push(sl());
          km.push(k[0], k[1]);
        }
      }
    }
    if (!(R & 3)) yield R / bh;
  }
  return zincirle(km, nk, kf, kot);
}

/** Birden çok kot: kotlar dizisi ya da {aralik, taban=0, min, maks} → h = taban + k·aralik. */
export function seviyeler({ kotlar, aralik, taban = 0, min, maks }) {
  if (kotlar) return Array.from(kotlar);
  const s = []; if (!(aralik > 0) || !sonlu(min) || !sonlu(maks)) return s;
  for (let k = Math.ceil((min - taban) / aralik - 1e-9); taban + k * aralik <= maks + 1e-9 * aralik; k++) s.push(+(taban + k * aralik).toFixed(9));
  return s;
}
function* izohipslerUret(g, o, sec) {
  const k = seviyeler(o), s = [];
  for (let i = 0; i < k.length; i++) { const u = izohipsUret(g, k[i], sec); let r; while (!(r = u.next()).done) yield (i + r.value) / k.length; for (const c of r.value) s.push(c); }
  return s;
}

/** Yatay düzlem–üçgen kesişimi. Aynı konumdaki köşeler (doku dikişi) eşlenir, dikişte çizgi kopmaz. */
function* agIzohipsUret(P, D, kot, M = null) {
  const nU = Math.floor((D ? D.length : P.length / 3) / 3), kb = new Map(), kn = [], ad = new Map(), nk = [], kf = [], km = [], q = [0, 0, 0];
  const yuk = M ? (i) => M[1] * P[i * 3] + M[5] * P[i * 3 + 1] + M[9] * P[i * 3 + 2] + M[13] : (i) => P[i * 3 + 1];
  const kose = (i) => {
    const a = P[i * 3] + ',' + P[i * 3 + 1] + ',' + P[i * 3 + 2]; let k = kb.get(a);
    if (k === undefined) { const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; k = kn.length / 3; kb.set(a, k); if (M) kn.push(M[0] * x + M[4] * y + M[8] * z + M[12], yuk(i), M[2] * x + M[6] * y + M[10] * z + M[14]); else kn.push(x, y, z); }
    return k;
  };
  const dugum = (a, b) => {
    if (a > b) { const t = a; a = b; b = t; }
    const ks = kn[a * 3 + 1] === kot ? a : kn[b * 3 + 1] === kot ? b : -1, k = ks >= 0 ? -1 - ks : a * 67108864 + b; let d = ad.get(k); if (d !== undefined) return d;
    const t = (kot - kn[a * 3 + 1]) / (kn[b * 3 + 1] - kn[a * 3 + 1]);
    d = nk.length / 2; ad.set(k, d); kf.push(ks >= 0); if (ks >= 0) nk.push(kn[ks * 3], kn[ks * 3 + 2]); else nk.push(kn[a * 3] + t * (kn[b * 3] - kn[a * 3]), kn[a * 3 + 2] + t * (kn[b * 3 + 2] - kn[a * 3 + 2])); return d;
  };
  for (let t = 0; t < nU; t++) {
    if (!(t & 65535)) yield t / nU;
    for (let i = 0; i < 3; i++) q[i] = D ? D[t * 3 + i] : t * 3 + i;
    const a = yuk(q[0]) >= kot, b = yuk(q[1]) >= kot, c = yuk(q[2]) >= kot;
    if (a === b && b === c) continue;
    const tek = a === b ? 2 : b === c ? 0 : 1, u = kose(q[tek]);
    km.push(dugum(u, kose(q[(tek + 1) % 3])), dugum(u, kose(q[(tek + 2) % 3])));
  }
  return zincirle(km, nk, kf, kot);
}

/** Çizginin [x,z,x,z…] çokgen içinde kalan parçaları ve toplam uzunluğu. */
export function cizgiKirp(n, poly) {
  const parcalar = []; let uzunluk = 0, acik = null;
  for (let i = 2; i < n.length; i += 2) {
    const ax = n[i - 2], az = n[i - 1], ux = n[i] - ax, uz = n[i + 1] - az, t = [0, 1];
    for (let j = 0; j < poly.length; j++) {
      const [cx, cz] = poly[j], [ex, ez] = poly[(j + 1) % poly.length], vx = ex - cx, vz = ez - cz, p = ux * vz - uz * vx; if (!p) continue;
      const a = ((cx - ax) * vz - (cz - az) * vx) / p, b = ((cx - ax) * uz - (cz - az) * ux) / p;
      if (a > 0 && a < 1 && b >= 0 && b <= 1) t.push(a);
    }
    t.sort((a, b) => a - b);
    for (let k = 1; k < t.length; k++) {
      const m = (t[k - 1] + t[k]) / 2; if (t[k] === t[k - 1]) continue;
      if (!icinde(ax + m * ux, az + m * uz, poly)) { acik = null; continue; }
      uzunluk += (t[k] - t[k - 1]) * Math.hypot(ux, uz);
      if (!acik) parcalar.push(acik = [ax + t[k - 1] * ux, az + t[k - 1] * uz]);
      acik.push(ax + t[k] * ux, az + t[k] * uz);
    }
  }
  return { uzunluk, parcalar };
}

/** İki kot arası yükselti kuşağı (su basma değildir). Alanlar üçgenlerin kotta gerçekten bölünmesinden; su (2) hariç.
    maske hücre merkezine göre: 1 = alt ≤ H ≤ ust. */
function* kusakUret(g, alt, ust) {
  const { w, h, H, maske } = g, mk = new Uint8Array(w * h);
  if (!(sonlu(alt) && sonlu(ust) && alt <= ust)) return { yatayAlan: null, yuzeyAlani: null, maske: mk, neden: 'aralik' };
  for (let i = 0; i < w * h; i++) if ((maske ? maske[i] : 1) % 2 && H[i] >= alt && H[i] <= ust) mk[i] = 1;
  yield 0;
  const p = izgaraYuzeyi(g).parcalar(null), ya = new Toplam(), yu = new Toplam(), [T, B, C] = TB;
  const isle = (ax, aH, az, bx, bH, bz, cx, cH, cz, m) => {
    if (m === 2) return;
    const en = Math.max(aH, bH, cH), dk = Math.min(aH, bH, cH); if (en < alt || dk > ust) return;
    const a2 = Math.abs(yon2(ax, az, bx, bz, cx, cz)), gx = ((bH - aH) * (cz - az) - (cH - aH) * (bz - az)) / a2, gz = ((cH - aH) * (bx - ax) - (bH - aH) * (cx - ax)) / a2;
    let a = a2 / 2;
    if (dk < alt || en > ust) {
      T[0] = ax; T[1] = aH; T[2] = az; T[3] = bx; T[4] = bH; T[5] = bz; T[6] = cx; T[7] = cH; T[8] = cz;
      const n = kirpDuzlem(B, kirpDuzlem(T, 3, B, 0, 1, 0, -alt), C, 0, -1, 0, ust); a = 0;
      for (let i = 3; i < n * 3 - 3; i += 3) a += Math.abs(yon2(C[0], C[2], C[i], C[i + 2], C[i + 3], C[i + 5])) / 2;
    }
    ya.ekle(a); yu.ekle(a * Math.sqrt(1 + gx * gx + gz * gz));   // parça üçgen düzleminde: aynı eğim çarpanı
  };
  for (let i = 0; i < p.n; i++) { p.calistir(i, isle); yield (i + 1) / p.n; }
  return { yatayAlan: ya.deger, yuzeyAlani: yu.deger, maske: mk, neden: null };
}

/* ---------- EĞİM VE BAKI ---------- */
/** Horn 3×3. Bakı: yokuş aşağı yön, kuzeyden saat yönünde [0,360). Komşularından biri eksik ya da su ise NaN ({su:true} suyu kabul eder). */
function* egimBakiUret(g, { su = false } = {}) {
  const { w, h, dx, dz, H, maske } = g, egim = new Float32Array(w * h).fill(NaN), baki = new Float32Array(w * h).fill(NaN);
  const yok = (i) => (maske && (!maske[i] || (maske[i] === 2 && !su))) || H[i] !== H[i];
  for (let r = 1; r < h - 1; r++) {
    for (let c = 1; c < w - 1; c++) {
      const i = r * w + c, u = i - w, a = i + w;
      if (yok(i) || yok(u - 1) || yok(u) || yok(u + 1) || yok(i - 1) || yok(i + 1) || yok(a - 1) || yok(a) || yok(a + 1)) continue;
      const p = ((H[u + 1] + 2 * H[i + 1] + H[a + 1]) - (H[u - 1] + 2 * H[i - 1] + H[a - 1])) / (8 * dx);     // doğuya
      const q = ((H[a - 1] + 2 * H[a] + H[a + 1]) - (H[u - 1] + 2 * H[u] + H[u + 1])) / (8 * dz);             // güneye
      egim[i] = Math.atan(Math.hypot(p, q)) / RAD;
      if (p !== 0 || q !== 0) { const b = Math.fround((Math.atan2(-p, q) / RAD + 360) % 360); baki[i] = b === 360 ? 0 : b; }
    }
    if (!(r & 127)) yield r / h;
  }
  return { egim, baki };
}
export const egimYuzde = (derece) => (derece >= 90 ? null : 100 * Math.tan(derece * RAD));
/** 0 K, 1 KD, … 7 KB; kuzey sınıfı 337,5–360 ile 0–22,5'i birleştirir. Tanımsız bakı −1. */
export const yonSinifi = (derece) => (sonlu(derece) ? Math.floor(((derece % 360 + 360) % 360 + 22.5) / 45) % 8 : -1);

/** Sonuç vektörü zayıfsa (R < esik) ortalama yön yoktur. */
export function dairesselOrtalama(acilar, agirlik = null, esik = .05) {
  let s = 0, c = 0, n = 0;
  for (let i = 0; i < acilar.length; i++) { const a = acilar[i], g = agirlik ? agirlik[i] : 1; if (!sonlu(a) || !(g > 0)) continue; s += g * Math.sin(a * RAD); c += g * Math.cos(a * RAD); n += g; }
  if (!n) return { yon: null, R: null };
  const R = Math.min(1, Math.hypot(s, c) / n);
  let yon = R < esik ? null : (Math.atan2(s, c) / RAD + 360) % 360; if (yon !== null && 360 - yon < 1e-9) yon = 0;
  return { yon, R };
}

/* ---------- GÖL SENARYOSU ---------- */
/* Hücre dizinleri için ikili yığın (en düşük kot üstte). */
function yigin() {
  const i = [], k = [];
  return {
    get boy() { return i.length; },
    koy(v, a) { let n = i.length; i.push(v); k.push(a); while (n) { const u = (n - 1) >> 1; if (k[u] <= a) break; i[n] = i[u]; k[n] = k[u]; n = u; } i[n] = v; k[n] = a; },
    al() {
      const v = i[0], a = k[0], sv = i.pop(), sk = k.pop(), m = i.length;
      if (m) { let n = 0; for (;;) { let c = 2 * n + 1; if (c >= m) break; if (c + 1 < m && k[c + 1] < k[c]) c++; if (k[c] >= sk) break; i[n] = i[c]; k[n] = k[c]; n = c; } i[n] = sv; k[n] = sk; }
      return [v, a];
    },
  };
}
/** Tohumla bağlantılı H ≤ kot hücreleri. tohum: hücre dizini, {x,z} ya da maske (ör. bugünkü göl).
    yeniAlan / ekHacimKara bugünkü su (maske 2 ve tohum maskesi) dışındadır; su altı hacmi hesaplanmaz.
    esik: tohum havzasının ilk taşma kotu — oradan sonra ayrı ve en az `enAzDerinlik` m derin bir çukura bağlanılır. Arama veri
    sınırına ondan önce ulaşırsa taşma kotu bilinemez: null, esikNeden 'sinir-acik'. Eşik aşıldıysa yeniBaglanti = eşik altında erişilemeyen alan. */
function* golUret(g, tohum, kot, { komsuluk = 8, enAzDerinlik = .5 } = {}) {
  const { w, h, dx, dz, H, maske } = g, N = w * h, hc = dx * dz, var_ = (i) => (maske ? maske[i] > 0 : true) && (H[i] === H[i] || (maske && maske[i] === 2));
  const s = { maske: new Uint8Array(N), alan: null, yeniAlan: null, ekHacimKara: null, sinirAcik: false, esik: null, esikNokta: null, esikAsildi: false, esikNeden: null, yeniBaglanti: null, kot, neden: null };
  const maskeli = tohum && typeof tohum === 'object' && tohum.length === N; let t = [];
  if (maskeli) { for (let i = 0; i < N; i++) if (tohum[i] && var_(i)) t.push(i); }
  else { const i = typeof tohum === 'number' ? tohum : tohum ? Math.round((tohum.z - g.z0) / dz) * w + Math.round((tohum.x - g.x0) / dx) : -1; if (i >= 0 && i < N && var_(i)) t.push(i); }
  if (!t.length || !sonlu(kot)) { s.neden = 'tohum-yok'; return s; }
  const su = (i) => (maske && maske[i] === 2) || (maskeli && tohum[i]), yuk = (i) => (su(i) ? -Infinity : H[i]);
  const kd = komsuluk === 4 ? [[0, -1], [-1, 0], [1, 0], [0, 1]] : [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];
  // Düz yayılım: kot ≥ H; acik = veri kenarına değdi
  function* yay(tohumlar, kt) {
    const m = new Uint8Array(N), y = new Int32Array(N); let a = 0, b = 0, acik = false;
    for (const i of tohumlar) if (yuk(i) <= kt && !m[i]) { m[i] = 1; y[b++] = i; }
    while (a < b) {
      const i = y[a++], r = Math.floor(i / w), c = i - r * w;
      for (const [u, v] of kd) { const x = c + u, z = r + v; if (x < 0 || z < 0 || x >= w || z >= h) { acik = true; continue; } const j = z * w + x; if (!var_(j)) { acik = true; continue; } if (!m[j] && yuk(j) <= kt) { m[j] = 1; y[b++] = j; } }
      if (!(a & 65535)) yield .3;
    }
    return { m, acik, say: b, sira: y };
  }
  const f = yield* yay(t, kot);
  if (!f.say) { s.neden = 'tohum-su-ustunde'; s.maske = f.m; return s; }
  s.maske = f.m; s.sinirAcik = f.acik; s.alan = f.say * hc; let yeni = 0; const hac = new Toplam();
  for (let k = 0; k < f.say; k++) { const i = f.sira[k]; if (!su(i)) { yeni++; hac.ekle((kot - H[i]) * hc); } }
  s.yeniAlan = yeni * hc; s.ekHacimKara = hac.deger; yield .5;
  // Eşik: tohum seviyesinden başlayarak en alçak komşudan büyü (öncelikli yayılım)
  let L = -Infinity; if (maskeli) { const k = t.map((i) => H[i]).filter(sonlu).sort((a, b) => a - b); L = k.length ? k[k.length >> 1] : -Infinity; } else L = maske && maske[t[0]] === 2 ? -Infinity : H[t[0]];
  const g0 = yield* yay(t, L === -Infinity ? -Infinity : L), gor = g0.m, yg = yigin(); let esik = null, gecit = -1, bulundu = false, kenar = g0.acik, dip = Infinity;
  const komsu = (i) => { const r = Math.floor(i / w), c = i - r * w; for (const [u, v] of kd) { const x = c + u, z = r + v; if (x < 0 || z < 0 || x >= w || z >= h) { kenar = true; continue; } const j = z * w + x; if (!var_(j)) { kenar = true; continue; } if (!gor[j]) { gor[j] = 1; yg.koy(j, yuk(j)); } } };
  for (let k = 0; k < g0.say && !kenar; k++) { komsu(g0.sira[k]); if (!(k & 65535)) yield .6; }
  for (let sy = 0; !kenar && yg.boy && !bulundu; sy++) {
    const [i, hh] = yg.al();
    if (hh > L) { L = hh; gecit = i; dip = Infinity; } else if (hh < L && gecit >= 0) { if (hh < dip) dip = hh; if (L - dip >= enAzDerinlik) { esik = L; bulundu = true; } }
    if (!bulundu) komsu(i);
    if (!(sy & 16383)) yield .8;
  }
  if (!bulundu) { s.esikNeden = 'sinir-acik'; return s; }
  s.esik = esik; s.esikNokta = { x: g.x0 + (gecit % w) * dx, z: g.z0 + Math.floor(gecit / w) * dz }; s.esikAsildi = kot >= esik;
  if (s.esikAsildi) { const al = yield* yay(t, esik - 1e-9 * Math.max(1, Math.abs(esik))); s.yeniBaglanti = (f.say - al.say) * hc; }
  return s;
}

/* ---------- GÜNEŞ ---------- */
/** Güneşin yeryüzündeki noktadan görünen GEOMETRİK konumu (atmosfer kırılması YOK, günlük paralaks var), derece.
    Meeus, Astronomical Algorithms, böl. 25 (düşük duyarlık, ~0,01°); ΔT = 69 s sabit. Azimut kuzeyden saat yönünde. */
export function gunes(tarih, enlem, boylam) {
  const jd = tarih.getTime() / 864e5 + 2440587.5, T = (jd + 69 / 86400 - 2451545) / 36525, sn = (d) => Math.sin(d * RAD);
  const L0 = 280.46646 + T * (36000.76983 + T * .0003032), M = 357.52911 + T * (35999.05029 - T * .0001537);
  const C = (1.914602 - T * (.004817 + T * .000014)) * sn(M) + (.019993 - .000101 * T) * sn(2 * M) + .000289 * sn(3 * M);
  const om = 125.04 - 1934.136 * T, lam = (L0 + C - .00569 - .00478 * sn(om)) * RAD;
  const eps = (23.43929111 - T * (.013004167 + T * (1.639e-7 - T * 5.036e-7)) + .00256 * Math.cos(om * RAD)) * RAD;
  const ra = Math.atan2(Math.cos(eps) * Math.sin(lam), Math.cos(lam)), de = Math.asin(Math.sin(eps) * Math.sin(lam));
  const e = .016708634 - T * .000042037, R = 1.000001018 * (1 - e * e) / (1 + e * Math.cos((M + C) * RAD));
  const t0 = (jd - 2451545) / 36525, gs = 280.46061837 + 360.98564736629 * (jd - 2451545) + t0 * t0 * .000387933 - .00478 * sn(om) * Math.cos(eps);
  const ha = (gs + boylam) * RAD - ra, f = enlem * RAD;
  const el = Math.asin(Math.sin(f) * Math.sin(de) + Math.cos(f) * Math.cos(de) * Math.cos(ha));
  const az = Math.atan2(Math.sin(ha), Math.cos(ha) * Math.sin(f) - Math.tan(de) * Math.cos(f));
  return { yukseklik: el / RAD - 8.794 / 3600 / R * Math.cos(el), azimut: ((az / RAD + 180) % 360 + 360) % 360 };
}

const bicimler = new Map();
/** Saat diliminin o andaki UTC farkı (dakika, doğu +). Tarayıcının kendi saat diliminden bağımsızdır. */
export function dilimFarki(tarih, dilim = 'Europe/Istanbul') {
  let b = bicimler.get(dilim);
  if (!b) bicimler.set(dilim, b = new Intl.DateTimeFormat('en-US', { timeZone: dilim, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }));
  const p = {}; for (const { type, value } of b.formatToParts(tarih)) p[type] = +value;
  return Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(tarih.getTime() / 1000) * 1000) / 60000);
}
/** Sahadaki duvar saati → UTC anı. Yaz saatine geçişte atlanan saat bir saat ileri kayar, yinelenen saatte ilki alınır. Geçersiz tarih: null. */
export function sahaSaati(gun, dakika, dilim = 'Europe/Istanbul') {
  const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(gun || ''); if (!m || !sonlu(dakika)) return null;
  const d0 = Date.UTC(+m[1], +m[2] - 1, +m[3]); if (new Date(d0).toISOString().slice(0, 10) !== gun) return null;
  const y = d0 + dakika * 60000, f1 = dilimFarki(new Date(y - 864e5), dilim), f2 = dilimFarki(new Date(y + 864e5), dilim);
  const a = new Date(y - f1 * 60000); if (f1 === f2 || dilimFarki(a, dilim) === f1) return a;        // eski fark hâlâ geçerli
  const b = new Date(y - f2 * 60000); return dilimFarki(b, dilim) === f2 ? b : a;
}

/* ---------- İSTEK TAKİBİ ---------- */
/** Geç gelen eski sonucu reddetmek için sayaç: const id = istek.yeni('profil'); … if (istek.gecerli('profil', id)) göster(). */
export function istekSayaci() {
  let n = 0; const son = new Map();
  return { yeni(t) { son.set(t, ++n); return n; }, gecerli: (t, id) => son.get(t) === id, gecersizKil(t) { if (t === undefined) son.clear(); else son.delete(t); } };
}

/* ---------- DIŞA AKTARIM ---------- */
export const isler = { alan: alanUret, hacim: hacimUret, profil: profilUret, izohips: izohipsUret, izohipsler: izohipslerUret, agIzohips: agIzohipsUret, kusak: kusakUret, gol: golUret, egimBaki: egimBakiUret };
export const alan = (yuzey, poly, secenek) => bitir(alanUret(yuzey, poly, secenek));
export const hacim = (yuzey, poly, ref, secenek) => bitir(hacimUret(yuzey, poly, ref, secenek));
export const ustIzgara = (yuzey, kutu, adim) => bitir(ustIzgaraUret(yuzey, kutu, adim));
export const profil = (yuzey, hat, secenek) => bitir(profilUret(yuzey, hat, secenek));
export const izohips = (izgara, kot, secenek) => bitir(izohipsUret(izgara, kot, secenek));
export const izohipsler = (izgara, seviye, secenek) => bitir(izohipslerUret(izgara, seviye, secenek));
export const agIzohips = (konumlar, dizin, kot, matris) => bitir(agIzohipsUret(konumlar, dizin, kot, matris));
export const kusak = (izgara, alt, ust) => bitir(kusakUret(izgara, alt, ust));
export const egimBaki = (izgara, secenek) => bitir(egimBakiUret(izgara, secenek));
export const golYayilimi = (izgara, tohum, kot, secenek) => bitir(golUret(izgara, tohum, kot, secenek));
