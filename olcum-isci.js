/* PAFTA — ölçüm işçisi (modül Worker). Hesap olcum.js'tedir; burada yalnız kuyruk, iptal ve aktarım var.
     const w = new Worker('/olcum-isci.js', { type: 'module' });
   İleti → yanıt: {id, is, …} → {id, tamam:true, sonuc, surum} | {id, hata, ileti?} | {id, ilerleme:0–1}
     yukle     {ad?='yuzey', surum?, izgara} | {ad?, surum?, ag:{konumlar, dizin?, matris?} ya da [ag, ag…]}
               Diziler `transfer` ile verilirse ana iş parçacığında boşalır: SAHNENİN çizim dizisini aktarma, kopyasını ver.
     alan      {poly, secenek?}  hacim    {poly, ref, secenek?}  profil  {hat, secenek?}
     izohips   {kot, secenek?}   izohipsler {seviye:{kotlar}|{aralik,taban,min,maks}, secenek?}   (ağ yüzeyinde de çalışır)
     kusak     {alt, ust}        gol      {tohum, kot, secenek?}                 egimBaki {secenek?}      (yalnız ızgara)
     iptal     {id} o işi durdurur (yanıt o işin {id, hata:'iptal'} iletisidir); {id, hedef:<id>|'hepsi'} ayrıca {id, tamam} döndürür.
   Her işte `ad` ile yüzey, `surum` ile beklenen sürüm seçilebilir; yüklü sürüm farklıysa ya da iş sürerken yüzey
   yeniden yüklenirse hata 'kaynak-degisti' olur. Hesap 12 ms'lik dilimlerle yürür: iptal dilim arasında gerçekten keser. */
/* Çekirdek, işçinin kendi adresindeki ?v= sürümüyle içe aktarılır: sayfadaki içe aktarma haritası Worker'da geçerli değildir; sürümsüz adres
   önbellekte eski çekirdeği getirebilir ve aynı dosyayı ikinci kez indirir. İletiler çekirdek gelene dek sırayla bekler. */
let isler, izgaraYuzeyi, agYuzeyi, birlesikYuzey, seviyeler, parcali, IptalHatasi;
const cekirdek = import('./olcum.js' + new URL(import.meta.url).search).then((O) => { ({ isler, izgaraYuzeyi, agYuzeyi, birlesikYuzey, seviyeler, parcali, IptalHatasi } = O); });

const yuzeyler = new Map(), suren = new Map();          // ad → {surum, yuzey, izgara, ag}; id → {dur:false|neden, ad}

function* agSeviyeleri(ag, kotlar) {
  const s = [], n = kotlar.length * ag.length; let i = 0;
  for (const k of kotlar) for (const a of ag) {
    const u = isler.agIzohips(a.konumlar, a.dizin || null, k, a.matris || null); let r;
    while (!(r = u.next()).done) yield (i + r.value) / n;
    for (const c of r.value) s.push(c); i++;
  }
  return s;
}
function uret(m, y) {
  if (['kusak', 'gol', 'egimBaki'].includes(m.is) && !y.izgara) throw new Error('izgara-gerekli');
  switch (m.is) {
    case 'alan': return isler.alan(y.yuzey, m.poly, m.secenek);
    case 'hacim': return isler.hacim(y.yuzey, m.poly, m.ref, m.secenek);
    case 'profil': return isler.profil(y.yuzey, m.hat, m.secenek);
    case 'izohips': return y.izgara ? isler.izohips(y.izgara, m.kot, m.secenek) : agSeviyeleri(y.ag, [m.kot]);
    case 'izohipsler': return y.izgara ? isler.izohipsler(y.izgara, m.seviye, m.secenek) : agSeviyeleri(y.ag, seviyeler(m.seviye));
    case 'kusak': return isler.kusak(y.izgara, m.alt, m.ust);
    case 'gol': return isler.gol(y.izgara, m.tohum, m.kot, m.secenek);
    case 'egimBaki': return isler.egimBaki(y.izgara, m.secenek);
    default: throw new Error('bilinmeyen-is');
  }
}
const aktarilacak = (s) => (Array.isArray(s) ? s.map((c) => c.n && c.n.buffer) : [s && s.maske, s && s.egim, s && s.baki].map((d) => d && d.buffer)).filter(Boolean);

self.onmessage = async ({ data: m }) => {
  if (!isler) try { await cekirdek; } catch (e) { self.postMessage({ id: m.id, hata: 'hesap-hatasi', ileti: e.message }); return; }
  const { id } = m, ad = m.ad || 'yuzey', yolla = (o, t = []) => self.postMessage({ id, ...o }, t);
  if (m.is === 'iptal') {
    const h = m.hedef === undefined ? id : m.hedef; let n = 0;
    for (const [k, v] of suren) if (h === 'hepsi' || k === h) { v.dur = v.dur || 'iptal'; n++; }
    if (m.hedef !== undefined || !n) yolla({ tamam: true, sonuc: { iptal: n } });
    return;
  }
  const is = { dur: false, ad };
  try {
    if (m.is === 'yukle') {
      const y = { surum: m.surum ?? null, izgara: m.izgara || null, ag: m.ag ? [].concat(m.ag) : null };
      if (!y.izgara && !y.ag) throw new Error('yuzey-yok');
      y.yuzey = y.izgara ? izgaraYuzeyi(y.izgara) : birlesikYuzey(y.ag.map((a) => agYuzeyi(a.konumlar, a.dizin || null, a.matris || null)));
      for (const v of suren.values()) if (v.ad === ad) v.dur = 'kaynak-degisti';
      yuzeyler.set(ad, y);
      return yolla({ tamam: true, surum: y.surum, sonuc: { ad, kaynak: y.yuzey.kaynak, ayrinti: y.yuzey.ayrinti } });
    }
    const y = yuzeyler.get(ad); if (!y) throw new Error('yuzey-yok');
    if (m.surum !== undefined && m.surum !== y.surum) throw new Error('kaynak-degisti');
    suren.set(id, is);
    let son = 0;
    const sonuc = await parcali(uret(m, y), { iptal: () => is.dur, ilerleme: (p) => { const t = performance.now(); if (t - son > 80) { son = t; yolla({ ilerleme: p }); } } });
    if (is.dur) throw new IptalHatasi(is.dur);
    yolla({ tamam: true, surum: y.surum, sonuc }, aktarilacak(sonuc));
  } catch (e) {
    yolla(e instanceof IptalHatasi ? { hata: e.message } : { hata: /^[a-z-]+$/.test(e.message) ? e.message : 'hesap-hatasi', ileti: e.message });
  } finally { if (suren.get(id) === is) suren.delete(id); }
};
