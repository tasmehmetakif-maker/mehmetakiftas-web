/* ==========================================================================================
   PAFTA v2 — ana sayfa etkileşimleri (2026-12-13). Kütüphane yok; her blok bağımsızdır, öğesi yoksa atlanır.
   i18n.js metinleri DOMContentLoaded'da basar; bu dosya gövde sonunda yüklendiği için buradaki onReady ONDAN SONRA çalışır.
   Tek seçim modeli: sec(slug) kartta, listede, haritada ve cetvelde aynı işareti taşır (oturum boyunca hatırlanır).
   ========================================================================================== */
(function () {
  'use strict';
  var doc = document, root = doc.documentElement, win = window, SURUM = '20261220a';
  var fine = win.matchMedia ? matchMedia('(hover:hover) and (pointer:fine)') : { matches: false };
  function RM() { return root.dataset.hareket === "az"; }
  function $(s, r) { return (r || doc).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || doc).querySelectorAll(s)); }
  function T(k, v) { return win.T ? win.T(k, v) : k; }
  function isEN() { return !!(win.getLang && win.getLang() === 'en'); }
  function nf(n, d) { return Number(n).toLocaleString(isEN() ? 'en-US' : 'tr-TR', d != null ? { minimumFractionDigits: d, maximumFractionDigits: d } : undefined); }
  function onReady(fn) { if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', fn); else fn(); }
  function el(tag, cls, txt) { var n = doc.createElement(tag); if (cls) n.className = cls; if (txt != null) n.textContent = txt; return n; }
  function bos(n) { while (n.firstChild) n.removeChild(n.firstChild); }
  function kis(x, a, b) { return x < a ? a : x > b ? b : x; }
  function depo(k, v) { try { if (v === undefined) return sessionStorage.getItem(k); sessionStorage.setItem(k, v); } catch (e) { return null; } }
  function odakla(n) { if (n) try { n.focus({ preventScroll: true }); } catch (e) { n.focus(); } }
  if (win.__vgTake) win.__vgTake();                          // model yükleyici bu sayfada kullanılmaz: tek seferlik yetki sahipsiz kalmasın

  var DATA = win.PAFTA || {}, top = $('#top'), menu = $('#menu'), menuBtn = $('#menu-btn'), sheet = $('#sheet');
  var plates = $$('#plates .plate'), order = plates.map(function (p) { return p.getAttribute('data-slug'); });
  var disari = function () { return [$('#main'), $('.foot')].filter(Boolean); };
  var acik = {};                                              // açık katmanlar: menu, pafta
  function kilit(ad, on) {
    if (on) acik[ad] = 1; else delete acik[ad];
    var k = Object.keys(acik).length > 0;
    if (k && !root.classList.contains('is-locked')) root.style.setProperty('--sb', (win.innerWidth - root.clientWidth) + 'px');
    root.classList.toggle('is-locked', k);
    disari().forEach(function (n) { if (k) n.setAttribute('inert', ''); else n.removeAttribute('inert'); });
    if (top) { if (acik.pafta) top.setAttribute('inert', ''); else top.removeAttribute('inert'); }
    if (V.s) { if (k) V.s.duraklat(); else if (!V.bekle) V.s.surdur(); }     // katman açıkken arka planda çizim yok
  }
  win.addEventListener('pl:bitti', function () { Object.keys(acik).forEach(function (a) { kilit(a, true); }); });       // perde kalkarken arkayı açar: geçmişten açılmış katman varsa kilit sürer
  function tuzak(e, kaplar) {                                  // Tab açık katmanın içinde döner
    var l = []; kaplar.forEach(function (k) { $$('a[href],button,input,summary', k).forEach(function (n) { if (!n.disabled && n.offsetParent !== null && getComputedStyle(n).visibility !== 'hidden') l.push(n); }); });
    if (!l.length) return; var i = l.indexOf(doc.activeElement);
    if (e.shiftKey ? i <= 0 : i === l.length - 1 || i < 0) { e.preventDefault(); l[e.shiftKey ? l.length - 1 : 0].focus(); }
  }

  /* ---------- Geçmiş: açık katman (menü ya da pafta) geçmişte TEK kayıttır, durumu {menu:1} ya da {pafta:'saha'} ----------
     Geri tuşu katmanı kapatır; ileri tuşu ve modelden dönüş aynı kaydı yeniden açar: karşılığı olmayan basış kalmaz.
     Alttaki kayıt, katman açıkken 'manual' durur (pafta başka sahada kapanınca sayfa o karta gider) ve konumunu {y} ile taşır. */
  var G = { bizde: false, donuyor: false, ertele: null, sonra: null, y: 0 };
  function git(y) { if (Math.abs(win.scrollY - y) > 1) win.scrollTo({ top: y, behavior: 'instant' }); }
  function gecmisEkle(durum) {
    if (G.donuyor) { G.ertele = durum; return; }
    if (G.bizde) { history.replaceState(durum, ''); return; }
    G.bizde = true; history.replaceState({ y: Math.round(win.scrollY) }, ''); history.scrollRestoration = 'manual';
    history.pushState(durum, ''); history.scrollRestoration = 'auto';
  }
  function gecmisAl(sonra) { G.ertele = null; if (!G.bizde) { if (sonra) sonra(); return; } G.bizde = false; G.donuyor = true; G.y = win.scrollY; G.sonra = sonra || null; history.back(); }
  win.addEventListener('popstate', function (e) {
    var d = e.state || {}, f = G.sonra, t = G.ertele;
    if (G.donuyor) {                                           // katmanı düğme ya da Escape kapattı: konum korunur
      G.donuyor = false; G.sonra = G.ertele = null; git(G.y); history.scrollRestoration = 'auto';
      if (t && (acik.menu || acik.pafta)) gecmisEkle(t); else if (f) f(); return;
    }
    if (d.pafta || d.menu) { G.bizde = true; if (d.menu) menuAc(true); else paftaAc(order.indexOf(d.pafta)); return; }       // ileri
    if (G.bizde) { G.bizde = false; if (acik.pafta) paftaKapat(true); else menuAc(false, true, true); history.scrollRestoration = 'auto'; }
    else if (d.y != null && history.scrollRestoration === 'manual') { git(d.y); history.scrollRestoration = 'auto'; }
  });

  /* ---------- Üst bar: altındaki bölümün zeminine uyar ---------- */
  var themed = $$('[data-theme]'), lastY = win.scrollY || 0, bekleyen = false, meta = $('meta[name="theme-color"]'), ustRenk = { paper: '#F1EFE9', night: '#0C0E0D' };
  function kaydir() {
    bekleyen = false; if (acik.menu || acik.pafta) return;
    var y = win.scrollY || 0, sinir = top ? top.offsetHeight * .6 : 40, mod = null, r;
    for (var i = 0; i < themed.length; i++) { r = themed[i].getBoundingClientRect(); if (r.top <= sinir && r.bottom > sinir) { mod = themed[i].getAttribute('data-theme'); break; } }
    if (mod && root.getAttribute('data-mode') !== mod) { root.setAttribute('data-mode', mod); if (meta) meta.setAttribute('content', ustRenk[mod]); }
    if (top) {
      top.classList.toggle('is-solid', y > 24);
      if (y < 200 || y < lastY - 4) top.classList.remove('is-hidden'); else if (y > lastY + 4) top.classList.add('is-hidden');
    }
    lastY = y;
  }
  function istek() { if (!bekleyen) { bekleyen = true; requestAnimationFrame(kaydir); } }
  win.addEventListener('scroll', istek, { passive: true }); win.addEventListener('resize', istek);

  /* ---------- İki katmanlı görsel: son istenen kazanır ---------- */
  function Katman(kutu, buyuk) {
    var im = [new Image(), new Image()], i = 0, no = 0; im.forEach(function (m) { m.alt = ''; kutu.appendChild(m); });
    return function (slug) {
      var n = ++no, src = slug === 'portre' ? 'akif-avatar.jpg' : slug ? (slug === 'stadyum' ? 'stadyum-kapak.jpg' : slug + (buyuk ? '-kapak.jpg' : '-kapak-800.jpg')) : '';
      if (im[i].getAttribute('data-slug') === slug && im[i].classList.contains('on')) return;
      var eski = im[i], yeni = im[i = 1 - i];
      function ac() { if (n === no) { yeni.classList.add('on'); eski.classList.remove('on'); } }
      yeni.classList.remove('on'); if (!slug) { eski.classList.remove('on'); return; }
      yeni.setAttribute('data-slug', slug); yeni.src = src;
      if (yeni.complete && yeni.naturalWidth) ac(); else { eski.classList.remove('on'); yeni.onload = ac; }
    };
  }

  /* ---------- Tam menü ---------- */
  var menuGoster = null, menuY = 0;
  function menuAc(o, iade, gecmisten, sonra) {
    if (!menu || !menuBtn || o === menu.classList.contains('open')) return;
    if (o) menuY = win.scrollY; menu.classList.toggle('open', o); kilit('menu', o);
    menuBtn.setAttribute('aria-expanded', o ? 'true' : 'false'); root.classList.toggle('is-menu', o);
    var t = $('.mt', menuBtn); t.setAttribute('data-i18n', o ? 'common.close.t' : 'ak.menu'); t.textContent = T(o ? 'common.close.t' : 'ak.menu');
    $$('.nav,.brand', top).forEach(function (n) { if (o) n.setAttribute('inert', ''); else n.removeAttribute('inert'); });
    if (o) {
      root.setAttribute('data-mode', 'night'); top.classList.add('is-solid'); top.classList.remove('is-hidden'); menu.removeAttribute('inert'); menu.scrollTop = 0; gecmisEkle({ menu: 1 });
      var ilk = $('.menu-ana a', menu); setTimeout(function () { if (acik.menu) odakla(ilk); }, 30); menuSec(ilk);
    } else {
      menu.setAttribute('inert', ''); if (iade) { git(menuY); odakla(menuBtn); } istek(); if (!gecmisten) gecmisAl(sonra);
    }
  }
  function menuSec(a) {
    if (!a || !menuGoster || a.classList.contains('on')) return;
    $$('.menu-ana a,.menu-models a', menu).forEach(function (x) { x.classList.toggle('on', x === a); });
    var s = a.getAttribute('data-kapak') || (a.closest('.menu-models') ? a.getAttribute('href').replace('/', '') : '');
    menuGoster(s); $('#menu-kapak').classList.toggle('bos', !s); $('.menu-ac', menu).textContent = a.hasAttribute('data-ac') ? T(a.getAttribute('data-ac')) : T('v2.n.' + s) + ', ' + T('v2.y.' + s);
  }
  if (menu && menuBtn) {
    menuGoster = Katman($('#menu-kapak .katman'));
    $$('.menu-ana a', menu).forEach(function (a, i) { a.style.setProperty('--g', Math.min(i * 22, 180) + 'ms'); });
    menuBtn.addEventListener('click', function () { menuAc(!menu.classList.contains('open'), true); });
    $$('.menu-ana a,.menu-models a', menu).forEach(function (a) { ['pointerenter', 'focus'].forEach(function (e) { a.addEventListener(e, function () { menuSec(a); }); }); });
    $$('a', menu).forEach(function (a) { a.addEventListener('click', function (e) {          // bölüm bağlantısı menünün kaydını devralır: geride boş adım kalmaz
      var h = a.getAttribute('href') || ''; if (h[0] !== '#' || !duzTik(e)) return; e.preventDefault();
      if (h === location.hash) menuAc(false, false, false, function () { if (h === '#harita') adres(); else $(h).scrollIntoView(); });
      else { G.bizde = false; G.ertele = null; menuAc(false, false, true); location.replace(h); }
    }); });
  }

  /* ==========================================================================================
     VİTRİN SAHNESİ
     Önce durağan kare ve yazı; sahne sayfa yüklendikten sonra gelir. İlk girişte açılış perdesi bitene dek beklenir, sonra
     yüzey bir kez eşyükseltiden dokuya belirir. Sahne perdeden geç gelirse perde kalkar kalkmaz kare görünür, yüzey onun
     üstünde belirir. Sonraki girişlerde kare sessizce canlı sahneye döner. Yüzey hazır olunca ışık bir kez döner. 'sade' (denetimsiz)
     sınıfı yalnız WebGL yoksa, veri tasarrufunda ya da gerçek hatada eklenir; yavaş ağ hata değildir.
     ========================================================================================== */
  var V = { s: null, bekle: false };
  (function () {
    var host = $('#sahne'), hero = $('#hakkinda'), kare = $('#hero-kare'), den = $('#denetim'), yazi = $('#hero-yazi'); if (!host || !hero) return;
    var perde = $('#preloader'), ilk = !!perde, K = { yatay: {}, dikey: {} };
    var gIsik = $('#isik'), gTur = $('#tur'), gMalz = $('#malz'), gIzo = $('#izo'), gBak = $('#bak'), gKot = $('#kot'), kotc = $('#kotc'), kotD = $('#kot-d'), sifir = $('#sifir'), kimAc = $('#kim-ac'), ses = $('#sahne-ses');
    var nokta = null, sesT = 0;
    // İlk ziyaret Buzul. Her yeni yüklemede yalnız seçilen sahanın görsellerini iste.
    var sahalar = ['buzul', 'polat', 'tomara', 'kemah'], saha = sahalar[0];
    try {
      saha = sahalar[(sahalar.indexOf(localStorage.getItem('vitrin_son')) + 1) % sahalar.length];
      localStorage.setItem('vitrin_son', saha);
    } catch (_) { saha = sahalar[Math.floor(Math.random() * sahalar.length)]; }
    var kapak = saha === 'buzul' ? '/vitrin-ilk' : '/vitrin/' + saha + '-ilk';
    $('source', kare).srcset = kapak + '-m.webp?v=' + SURUM;
    $('img', kare).src = kapak + '.webp?v=' + SURUM;
    $('#kim-ad').setAttribute('data-i18n', 'v2.n.' + saha);
    $('#kim-ad').textContent = T('v2.n.' + saha);
    kimAc.setAttribute('data-i18n', 'v2.y.' + saha);
    kimAc.textContent = T('v2.y.' + saha);
    function kareKal() { kare.classList.remove('git'); kare.classList.add('kal'); hero.classList.add('sade'); }
    // Yazının kapladığı yere göre karartma: adın arkasından hiçbir boyutta parlak kaya geçmez.
    function perdeYaz() {
      var h = host.getBoundingClientRect(), b = $('h1', yazi), x = 0, y = $('.hero-un', yazi).getBoundingClientRect().top;
      $$('span,i', b).concat($$('.hero-cumle,.hero-kurum a,.hero-eylem .cizgili', yazi)).forEach(function (n) { if (n.offsetParent === null) return; var r = doc.createRange(); r.selectNodeContents(n); x = Math.max(x, r.getBoundingClientRect().right); });
      var sx = (x - h.left) / h.width, sy = (y - h.top) / h.height;
      K.yatay.perde = [Math.max(.1, sx * .78), Math.min(.82, sx * 1.5), .76, 1.02];
      K.dikey.perde = [-2, -1, Math.max(.12, sy - .19), sy + .015];
      kare.style.setProperty('--k0', Math.max(32, sx * 78).toFixed(1) + '%'); kare.style.setProperty('--k1', Math.max(62, Math.min(82, sx * 150)).toFixed(1) + '%');     // durağan karede de aynı
    }
    perdeYaz();
    var bt = 0; function yeniden() { clearTimeout(bt); bt = setTimeout(function () { perdeYaz(); if (V.s && V.s.el) V.s.boyut(); }, 120); }
    win.addEventListener('resize', yeniden); win.addEventListener('langchange', function () { metin(); yeniden(); }); if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(yeniden);
    if (!win.WebGL2RenderingContext || (navigator.connection && navigator.connection.saveData)) { kareKal(); return; }
    function kur() {
      import('/sahne.js?v=' + SURUM).then(function (m) {
        return m.vitrin(host, { veri: '/vitrin/' + saha + '.json?v=' + SURUM, azalt: RM, mobil: Math.min(innerWidth, innerHeight) < 600 || innerWidth < 700, dokuBasla: true, belirme: ilk ? 2800 : false, kadraj: K });
      }).then(function (s) {
        V.s = s; bagla(s);
        if (!RM() && perde && perde.isConnected) { V.bekle = true; s.duraklat(); win.addEventListener('pl:bitti', bitti, { once: true }); } else if (ilk) bitti();
        if (Object.keys(acik).length) s.duraklat();
        function bitti() {                                     // perde kalktı. Tuval perdeden önce geldiyse kare hiç görünmez; geç geldiyse kare, belirme bitene ('hazir') dek altta kalır
          if (V.hata) return; if (root.classList.contains('pl-ilk')) kare.classList.add('git');
          V.bekle = false; if (!Object.keys(acik).length) s.surdur();
        }
      }).catch(kareKal);
    }
    if (doc.readyState === 'complete') setTimeout(kur, 60); else win.addEventListener('load', function () { setTimeout(kur, 60); });

    function iki(b, o) { b.classList.toggle('b2', o); }
    function yon(d) { return T('v2.yon.' + (Math.round(((d % 360) + 360) % 360 / 45) % 8)); }
    function isikYaz(d) { gIsik.value = Math.round(d); gIsik.setAttribute('aria-valuetext', Math.round(d) + '°, ' + yon(d)); }
    function kotYaz() {
      var b = V.s.bilgi, a = b.kotAralik, v = +gKot.value; kotD.textContent = nf(v).replace(/[.,\s]/g, '') + ' m'; gKot.setAttribute('aria-valuetext', v + ' m');
      kotD.style.setProperty('--p', (v - a[0]) / (a[1] - a[0]));
    }
    function metin() {
      var s = V.s; if (!s || !s.bilgi) return; var D = s.durum;
      kimAc.textContent = T(D.izohips ? (fine.matches ? 'v2.kim.sec' : 'v2.kim.izo') : D.malzeme === 'kabartma' ? 'v2.kim.kab' : 'v2.kim.doku', { yer: T('v2.y.' + saha), a: s.bilgi.aralik, b: s.bilgi.ana });
      iki(gMalz, D.malzeme === 'kabartma'); iki(gBak, D.bakis === 'ust'); sifir.hidden = D.bakis !== 'ara' && !nokta; isikYaz(D.isik);
      var tl = $('.iki > span', gTur); tl.setAttribute('data-i18n', RM() ? 'v2.cevir' : 'v2.tur'); tl.textContent = T(tl.getAttribute('data-i18n'));
    }
    V.metin = metin;
    function noktaSil() { if (nokta) { nokta.parentNode.removeChild(nokta); nokta = null; } }
    function noktaKoy(u, v, kot) {                             // seçilen nokta kamera dönerken ekranda sabit kalır: işaret DOM'da durur
      noktaSil(); nokta = el('div', 'nokta' + (u > .55 ? ' sol' : '')); nokta.style.left = (u + 1) * 50 + '%'; nokta.style.top = (1 - v) * 50 + '%';
      nokta.innerHTML = '<svg aria-hidden="true"><use href="#i-nir"/></svg>'; nokta.appendChild(el('b', '', Math.round(kot) + ' m')); host.appendChild(nokta);
    }
    function bagla(s) {
      s.on('hata', function () { V.hata = true; V.s = null; den.hidden = true; kotc.hidden = true; sifir.hidden = true; noktaSil(); hero.classList.remove('canli'); kimAc.textContent = T('v2.y.' + saha); kareKal(); });
      s.on('hazir', function () {
        setTimeout(function () { if (!V.hata) kare.classList.add('git'); }, ilk || RM() ? 0 : 520);
        hero.classList.add('canli'); den.hidden = false;
        var b = s.bilgi, a = b.kotAralik, c = $('#kotc-c'); gKot.min = a[0]; gKot.max = a[1]; gKot.value = b.kot; $('#kot-ust').textContent = a[1]; $('#kot-alt').textContent = a[0];
        if (!c.firstChild) for (var h = Math.ceil(a[0] / b.aralik) * b.aralik; h <= a[1]; h += b.aralik) { var i = el('i', h % b.ana ? '' : 'ana'); i.style.bottom = (h - a[0]) / (a[1] - a[0]) * 100 + '%'; c.appendChild(i); }
        kotYaz(); metin();
        if (!RM()) s.isikTur({ sure: 3, acilis: true });
      });
      s.on('isik', isikYaz); s.on('malzeme', metin); s.on('bakis', metin); s.on('tur', function (o) { iki(gTur, o); });
    }
    den.addEventListener('click', function (e) {
      if (V.s && !gTur.contains(e.target) && V.s.durum.malzeme === 'doku') V.s.isikDurdur();
    }, true);
    function kabartma() { if (V.s.durum.malzeme !== 'kabartma') V.s.malzeme('kabartma'); }        // dokuda ışık etkisizdir: ışığa dokunmak kabartmaya geçirir
    gIsik.addEventListener('input', function () { if (!V.s) return; kabartma(); V.s.isik(+gIsik.value); });
    gIsik.addEventListener('keydown', function (e) {           // iki uç aynı yöndür: ok tuşu 360'tan 0'a geçer
      var v = +gIsik.value, a = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 5 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -5 : 0;
      if (a && V.s) { e.preventDefault(); kabartma(); V.s.isik((v + a + 360) % 360); }
    });
    gTur.addEventListener('click', function () { if (!V.s) return; if (gTur.classList.contains('b2')) V.s.isikDurdur(); else { kabartma(); V.s.isikTur({ sure: 6 }); } });
    gMalz.addEventListener('click', function () { if (V.s) { V.s.isikDurdur(); V.s.malzeme(V.s.durum.malzeme === 'doku' ? 'kabartma' : 'doku'); } });
    gBak.addEventListener('click', function () { if (V.s) V.s.bak(V.s.durum.bakis === 'ust' ? 'egik' : 'ust'); });
    gIzo.addEventListener('click', function () {
      if (!V.s) return; var o = !V.s.durum.izohips; V.s.izohips(o); if (o) V.s.kot(+gKot.value);
      gIzo.setAttribute('aria-pressed', o); hero.classList.toggle('izolu', o); kotc.hidden = !o; metin();
    });
    gKot.addEventListener('input', function () { if (V.s) { V.s.kot(+gKot.value); kotYaz(); } });
    sifir.addEventListener('click', function () { if (V.s) { noktaSil(); V.s.sifirla(); metin(); odakla(gBak); } });
    host.addEventListener('click', function (e) {
      if (!V.s || !hero.classList.contains('canli')) return;
      var r = host.getBoundingClientRect(), u = (e.clientX - r.left) / r.width * 2 - 1, v = 1 - (e.clientY - r.top) / r.height * 2, p = V.s.odak(u, v);
      if (!p) return; noktaKoy(u, v, p.kot);
      if (V.s.durum.izohips) { gKot.value = p.kot; V.s.kot(+gKot.value); kotYaz(); }
      clearTimeout(sesT); sesT = setTimeout(function () { ses.textContent = T('v2.ses.kot', { k: Math.round(p.kot) }); }, 60); metin();
    });
    hero.addEventListener('pointermove', function (e) { if (V.s && e.pointerType === 'mouse') { var r = hero.getBoundingClientRect(); V.s.imlec((e.clientX - r.left) / r.width * 2 - 1, (e.clientY - r.top) / r.height * 2 - 1); } }, { passive: true });
    hero.addEventListener('pointerleave', function () { if (V.s) V.s.imlec(0, 0); });
  })();

  /* ---------- Bölüm görünmesi ---------- */
  var bolumGoz;
  function gorunme() {
    var l = $$('[data-reveal]');
    if (bolumGoz) bolumGoz.disconnect();
    if (!('IntersectionObserver' in win) || RM()) { l.forEach(function (e) { e.classList.add('in'); }); return; }
    bolumGoz = new IntersectionObserver(function (g, io) { g.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }); }, { threshold: .08 });
    l.forEach(function (e) {
      if (e.getBoundingClientRect().top >= win.innerHeight) e.classList.remove('in');
      bolumGoz.observe(e);
    });
  }

  /* ==========================================================================================
     SEÇİM MODELİ ve ATLAS GÖRÜNÜMLERİ
     ========================================================================================== */
  var secili = depo('atlas_secili'); if (order.indexOf(secili) < 0) secili = null;
  function sec(slug) {
    if (slug) { secili = slug; depo('atlas_secili', slug); }
    $$('.plate,.uc,.ls,.cs,.pin').forEach(function (n) {
      var b = !!secili && n.getAttribute('data-slug') === secili, i = $('.isaret', n); n.classList.toggle('secik', b);
      if (n.classList.contains('pin')) return;
      if (b && !i) { i = el('span', 'isaret'); i.setAttribute('data-i18n', 'v2.son'); i.textContent = T('v2.son'); (n.classList.contains('ls') ? $('.ad', n).parentNode : n.classList.contains('cs') ? $('.cs-ad', n) : n).appendChild(i); if (n.classList.contains('ls')) $('.yer', n).before(i); }
      else if (!b && i) i.parentNode.removeChild(i);
    });
    $$('.kume').forEach(kumeIsaret);
  }
  function kumeIsaret(n) { n.classList.toggle('secik', !!secili && (' ' + n.getAttribute('data-sahalar') + ' ').indexOf(' ' + secili + ' ') >= 0); }       // seçili saha kümedeyse işareti küme taşır
  function satir(a, s) {                                       // gerçek bağlantı; düz tıklama paftayı açar
    a.href = s === 'surek' ? 'surek/' : s + '/'; a.setAttribute('data-slug', s);
  }
  function duzTik(e) { return !(e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey); }
  function ay(t) { var p = t.split('-'); return isEN() ? ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][p[1] - 1] + ' ' + p[0] : ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'][p[1] - 1] + ' ' + p[0]; }
  function gun(t) { var p = t.split('-'); return +p[2] + ' ' + (isEN() ? ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] : ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'])[p[1] - 1] + ' ' + p[0]; }

  var liste = $('#liste'), listeGoster = null;
  function listeCiz() {
    if (!liste) return; bos(liste); if (!listeGoster) listeGoster = Katman($('#liste-k'), true);
    var b = el('div', 'lb'); b.setAttribute('aria-hidden', 'true'); ['', 'v2.l.saha', 'v2.l.tarih', 'v2.l.foto', 'v2.l.kot'].forEach(function (k) { b.appendChild(el('span', '', k ? T(k) : '')); }); liste.appendChild(b);
    order.forEach(function (s, i) {
      var d = DATA[s] || {}, a = el('a', 'ls'), ad = el('span'); satir(a, s);
      a.appendChild(el('span', 'no', ('0' + (i + 1)).slice(-2)));
      ad.appendChild(el('span', 'ad', T('v2.n.' + s))); ad.appendChild(el('span', 'yer', T('v2.y.' + s))); a.appendChild(ad);
      a.appendChild(el('span', 'veri', d.tarih ? ay(d.tarih) : '')); a.appendChild(el('span', 'veri', d.photos != null ? d.photos : '')); var kt = el('span', 'veri', d.zmin != null ? d.zmin + '–' + d.zmax : '–'); if (d.zmin != null) kt.appendChild(el('span', 'br', ' m')); a.appendChild(kt);      // birim: sütun başlığı olmayan dar düzende
      ['pointerenter', 'focus'].forEach(function (e) { a.addEventListener(e, function () { listeGoster(s); }); });
      liste.appendChild(a);
    });
    listeGoster(secili || order[0]);
  }

  var cet = $('#cet'), Z0 = 800, Z1 = 3100;                    // ortak eksen: en alçak 998 m, en yüksek 3036 m
  function cetvelCiz() {
    if (!cet) return; bos(cet); var E = Z1 - Z0, e = el('div', 'cet-e'), k = el('div', 'cet-s'); e.setAttribute('aria-hidden', 'true');
    [1000, 1500, 2000, 2500, 3000].forEach(function (z) { var s = el('span', z % 1000 ? 'ara' : ''); s.style.setProperty('--p', (z - Z0) / E); s.appendChild(el('b', '', z)); e.appendChild(s); });
    order.filter(function (s) { return DATA[s] && DATA[s].zmin != null; }).sort(function (a, b) { return DATA[a].zmin - DATA[b].zmin; }).forEach(function (s) {
      var d = DATA[s], b = el('a', 'cs'), y = el('span', 'cs-y'), bar = el('span', 'cs-b'); satir(b, s);
      [b, bar].forEach(function (n) { n.style.setProperty('--lo', (d.zmin - Z0) / E); n.style.setProperty('--hi', (d.zmax - Z0) / E); n.style.setProperty('--bol', E / 100); });
      y.appendChild(el('span', 'cs-v ust', d.zmax)); y.appendChild(bar); y.appendChild(el('span', 'cs-v alt', d.zmin)); b.appendChild(y);
      b.appendChild(el('span', 'cs-ad', T('v2.n.' + s))); b.appendChild(el('span', 'cs-d', d.zmin + '–' + d.zmax + ' m')); b.setAttribute('aria-label', T('v2.n.' + s) + ', ' + d.zmin + '–' + d.zmax + ' m'); k.appendChild(b);
    });
    cet.appendChild(e); cet.appendChild(k); var n = $('.cet-n', cet.parentNode) || cet.parentNode.appendChild(el('p', 'cet-n kucuk')); n.textContent = T('v2.cetvel.yok');
  }

  /* sekmeler */
  var sekmeler = $$('#sekme [role="tab"]');
  function gorunum(id, odak) {                                 // id: s-pafta | s-liste | s-harita | s-cetvel
    sekmeler.forEach(function (b) {
      var o = b.id === id; b.setAttribute('aria-selected', o ? 'true' : 'false'); b.tabIndex = o ? 0 : -1; if (o && odak) b.focus();
      var p = doc.getElementById(b.getAttribute('aria-controls')); if (p) p.hidden = !o;
    });
    depo('atlas_gorunum', id); if (id === 's-harita') haritaGoster();
  }
  sekmeler.forEach(function (b, i) {
    b.addEventListener('click', function () { gorunum(b.id); });
    b.addEventListener('keydown', function (e) { var n = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? sekmeler.length - 1 : null; if (n !== null) { e.preventDefault(); gorunum(sekmeler[(n + sekmeler.length) % sekmeler.length].id, true); } });
  });
  function adres() {                                           // #harita gizli bir sekmedir: önce görünümü aç, sonra oraya git
    if (location.hash !== '#harita') return; gorunum('s-harita'); var s = $('#sekme'); if (s) s.scrollIntoView({ block: 'start' });
  }
  win.addEventListener('hashchange', adres);
  doc.addEventListener('click', function (e) { var a = e.target.closest && e.target.closest('a[href="#harita"]'); if (a && duzTik(e)) { if (location.hash === '#harita') { e.preventDefault(); adres(); } } });

  /* ---------- Harita: yalnız sekmesi açılınca yüklenir ---------- */
  var M = [
    { s: 'otlukbeli', lat: 40.017674, lon: 39.975767, lbl: 'bottom' }, { s: 'mezra', lat: 39.662630, lon: 39.325029, lbl: 'top' }, { s: 'buzul', lat: 39.490681, lon: 39.394027 },
    { s: 'kemah', lat: 39.576895, lon: 38.949948 }, { s: 'polat', lat: 39.530576, lon: 38.626022 }, { s: 'surek', lat: 39.659003, lon: 39.323105 }, { s: 'stadyum', lat: 39.749521, lon: 39.494942, lbl: 'right' },
    { s: 'tomara', lat: 40.080245, lon: 39.050229 }, { s: 'konarli', lat: 39.540452, lon: 40.474600 }, { s: 'agnene', lat: 40.026931, lon: 39.965006, lbl: 'top' }, { s: 'okul', lat: 39.806276, lon: 39.380373, lbl: 'left' }
  ], harita = null, haritaYuk = null;
  function yukle(tag, oz) { return new Promise(function (ok, red) { var n = doc.createElement(tag); for (var k in oz) n[k] = oz[k]; n.onload = ok; n.onerror = red; doc.head.appendChild(n); }); }
  function haritaGoster() {
    if (harita) { harita.invalidateSize(); return; }
    if (!haritaYuk) haritaYuk = Promise.all([yukle('link', { rel: 'stylesheet', href: '/vendor/leaflet@1.9.4/dist/leaflet.css' }), yukle('script', { src: '/vendor/leaflet@1.9.4/dist/leaflet.js' })]).then(haritaKur)
      .catch(function (e) { haritaYuk = null; console.error('Harita yüklenemedi', e); var k = $('#map'); bos(k); var p = el('p', 'gor-ac', T('v2.harita.yok')); p.style.padding = '24px'; k.appendChild(p); });
  }
  function haritaKur() {
    bos($('#map')); var L = win.L, map = harita = L.map('map', { scrollWheelZoom: false }), ks = 'https://server.arcgisonline.com/ArcGIS/rest/services/';
    var uydu = L.layerGroup([L.tileLayer(ks + 'World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, attribution: 'Tiles © Esri' }), L.tileLayer(ks + 'Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19 })]).addTo(map);
    var yol = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }), sokak = L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', { maxZoom: 20, attribution: '© OpenStreetMap, © CARTO' });
    var denetim = null, genis = innerWidth >= 760, OFF = { top: [0, -14], bottom: [0, 12], right: [14, 0], left: [-14, 0] }, kumeler = [], cerceve = L.featureGroup().addTo(map);
    function altlik() { if (denetim) denetim.remove(); var b = {}; b[T('ak.map.sat')] = uydu; b[T('ak.map.road')] = yol; b[T('ak.map.street')] = sokak; denetim = L.control.layers(b, null, { collapsed: !genis }).addTo(map); }
    function kutu(m) {
      var k = el('div'), b = el('button', '', T('v2.incele')), a = el('a', '', T('ak.sh.open')); b.type = 'button'; a.href = m.s + '/';
      k.appendChild(el('b', '', T('v2.n.' + m.s))); k.appendChild(el('span', '', T('v2.y.' + m.s))); b.addEventListener('click', function () { paftaAc(order.indexOf(m.s), m.mk.getElement()); }); k.appendChild(b); k.appendChild(a); return k;
    }
    var IC = '<svg viewBox="0 0 26 26" aria-hidden="true"><path class="k" d="M-6 4V-6H4"/><path class="k2" d="M-6 4V-6H4"/><path class="u" d="M13 3.2 23.4 21.6H2.6Z" stroke-linejoin="round"/><circle class="n" cx="13" cy="15.4" r="2.1"/></svg>';
    M.forEach(function (m) {
      var d = DATA[m.s] || {};
      if (d.w) { var a = d.h / 2 / 111320, o = d.w / 2 / (111320 * Math.cos(m.lat * Math.PI / 180)); L.rectangle([[m.lat - a, m.lon - o], [m.lat + a, m.lon + o]], { color: '#E8491D', weight: 1.6, dashArray: '5 4', fillColor: '#E8491D', fillOpacity: .12, interactive: false }).addTo(cerceve); }
      m.mk = L.marker([m.lat, m.lon], { icon: L.divIcon({ className: 'pin', iconSize: [44, 44], iconAnchor: [22, 25], popupAnchor: [0, -16], html: IC }), alt: T('v2.n.' + m.s), title: T('v2.n.' + m.s) });
      m.mk.bindPopup(function () { return kutu(m); }); m.mk.on('add', function () { var e = m.mk.getElement(); e.setAttribute('data-slug', m.s); e.classList.toggle('secik', secili === m.s); }); m.mk.on('click', function () { sec(m.s); });
    });
    /* Etiket yerleşimi: her etiket için önce yeğlenen yön, sonra ötekiler denenir. İşarete, denetime, başka etikete ya da harita
       kenarına değen etiket yazılmaz; adı işarete dokununca açılan kutuda (kümede yaklaşınca) okunur. */
    function etiketle(l) {
      var kap = $('#map').getBoundingClientRect(), dolu = $$('#map .pin .u,#map .kume,#map .leaflet-control').map(function (n) { return n.getBoundingClientRect(); });
      l.forEach(function (q) {
        q.y.concat(['bottom', 'top', 'right', 'left']).filter(function (y, i, t) { return t.indexOf(y) === i; }).some(function (y) {
          q.mk.unbindTooltip().bindTooltip(q.ad, { permanent: true, direction: y, offset: q.of[y], className: 'fp-label' });
          var r = q.mk.getTooltip().getElement().getBoundingClientRect();
          if (r.left < kap.left + 2 || r.right > kap.right - 2 || r.top < kap.top + 2 || r.bottom > kap.bottom - 2 || dolu.some(function (d) { return r.left < d.right + 2 && r.right > d.left - 2 && r.top < d.bottom + 1 && r.bottom > d.top - 1; })) { q.mk.unbindTooltip(); return false; }
          dolu.push(r); return true;
        });
      });
    }
    function kumele() {                                        // ekranda 40 px'ten yakın işaretler tek sayıda toplanır
      kumeler.forEach(function (k) { k.remove(); }); kumeler = []; var gr = [], et = [];
      M.forEach(function (m) { var p = map.latLngToContainerPoint([m.lat, m.lon]), g = gr.filter(function (q) { return q.p.distanceTo(p) < 40; })[0]; if (g) g.l.push(m); else gr.push({ p: p, l: [m] }); });
      gr.forEach(function (g) {
        g.l.forEach(function (m) {
          if (g.l.length > 1) { m.mk.remove(); return; } if (!map.hasLayer(m.mk)) m.mk.addTo(map);
          m.mk.unbindTooltip(); et.push({ mk: m.mk, ad: T('v2.n.' + m.s), y: [m.lbl || 'bottom'], of: OFF });
        });
        if (g.l.length < 2) return; var b = L.latLngBounds(g.l.map(function (m) { return [m.lat, m.lon]; })), ad = g.l.map(function (m) { return T('v2.n.' + m.s); }).join(', ');
        var k = L.marker(b.getCenter(), { icon: L.divIcon({ className: 'kume', iconSize: [34, 34], html: String(g.l.length) }), title: ad, alt: T('v2.harita.kume', { n: g.l.length }) + ': ' + ad }).addTo(map);
        var ke = k.getElement(); ke.setAttribute('data-sahalar', g.l.map(function (m) { return m.s; }).join(' ')); kumeIsaret(ke); et.push({ mk: k, ad: ad, y: ['bottom'], of: { top: [0, -16], bottom: [0, 16], right: [18, 0], left: [-18, 0] } });
        k.on('click', function () { map.fitBounds(b.pad(.6), { maxZoom: 16, animate: !RM() }); }); kumeler.push(k);
      });
      if (genis) etiketle(et);
    }
    altlik(); map.fitBounds(L.latLngBounds(M.map(function (m) { return [m.lat, m.lon]; })).pad(genis ? .12 : .02)); kumele(); map.on('zoomend', kumele);
    win.addEventListener('langchange', function () { altlik(); map.closePopup(); M.forEach(function (m) { var e = m.mk.getElement && m.mk.getElement(); m.mk.options.alt = m.mk.options.title = T('v2.n.' + m.s); if (e) { e.title = m.mk.options.title; e.setAttribute('aria-label', e.title); } }); kumele(); });
  }

  /* ==========================================================================================
     PAFTA: karttaki görselin kenarları açılır (FLIP). Uçan öğe görselin TAMAMIDIR; yalnız eşit ölçek ve clip-path değişir,
     bu yüzden hiçbir karede esnemez ve odak noktası korunur. Yarıda kesilirse bulunduğu yerden geri döner.
     ========================================================================================== */
  var sh = sheet ? { img: $('#sh-img'), no: $('#sh-no'), yer: $('#sh-yer'), ttl: $('#sh-ttl'), desc: $('#sh-desc'), dl: $('#sh-dl'), uzun: $('#sh-uzun'), kunye: $('#sh-kunye'), go: $('#sh-go'), paper: $('#sh-paper'), veri: $('#sh-veri'), x: $('#sh-x'), prev: $('#sh-prev'), next: $('#sh-next'), media: $('#sheet-media'), yok: $('#sh-yok'), body: $('#sh-body') } : null;
  var idx = -1, kaynak = null, ucus = null, kapT = 0, gorNo = 0;

  function olcu(img) { var w = +img.getAttribute('width'), h = +img.getAttribute('height'); return img.naturalWidth ? (w && h ? [w, h] : [img.naturalWidth, img.naturalHeight]) : [0, 0]; }   // srcset'te naturalWidth yuvarlanır, oran öznitelikten
  function resimYeri(img) {                                    // object-fit:cover + dönüşüm sonrası görselin ekrandaki tam dikdörtgeni
    var r = img.getBoundingClientRect(), o = olcu(img), nw = o[0], nh = o[1]; if (!nw || !r.width) return null;
    var S = Math.max(r.width / nw, r.height / nh), p = getComputedStyle(img).objectPosition.split(' ').map(function (v) { return parseFloat(v) / 100; });
    return { x: r.left + (r.width - nw * S) * p[0], y: r.top + (r.height - nh * S) * p[1], w: nw * S, h: nh * S };
  }
  function kare(R, B, W) { var s = R.w / W; return { transform: 'translate(' + R.x + 'px,' + R.y + 'px) scale(' + s + ')', clipPath: 'inset(' + (B.top - R.y) / s + 'px ' + (R.x + R.w - B.right) / s + 'px ' + (R.y + R.h - B.bottom) / s + 'px ' + (B.left - R.x) / s + 'px)' }; }
  function gorunur(r) { return r && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth; }
  function ucusBitir() { if (!ucus) return; var u = ucus; ucus = null; u.an.onfinish = null; u.an.cancel(); if (u.el.parentNode) u.el.parentNode.removeChild(u.el); if (u.k) u.k.classList.remove('ucan-gizli'); sh.media.classList.remove('ucuyor'); }
  function uc(kart, ac, sure, bitince) {
    var img = kart && $('.fig img', kart), fig = kart && $('.fig', kart), bas = null; if (ucus) { var c = getComputedStyle(ucus.el); bas = { el: ucus.el, transform: c.transform, clipPath: c.clipPath, W: ucus.W, k: ucus.k }; }
    if (RM() || !img || !img.complete || !img.naturalWidth || !img.animate || (bas && bas.k !== kart)) { ucusBitir(); return false; }
    // Hedef pafta görseli henüz yüklenmemiş olabilir: aynı kadraj, karttaki görselin oranıyla hesaplanır
    var mb = sh.media.getBoundingClientRect(), hed = sh.img, kb = fig.getBoundingClientRect(), RA = resimYeri(img); if (!gorunur(kb) || !RA) { ucusBitir(); return false; }
    var nr = olcu(img), hr = hed.getBoundingClientRect(), p = getComputedStyle(hed).objectPosition.split(' ').map(function (v) { return parseFloat(v) / 100; }), S = Math.max(hr.width / nr[0], hr.height / nr[1]);
    var RB = { w: nr[0] * S, h: nr[1] * S }; RB.x = hr.left + (hr.width - RB.w) * p[0]; RB.y = hr.top + (hr.height - RB.h) * p[1];
    var W = bas ? bas.W : RB.w, f, a = kare(RA, kb, W), b = kare(RB, mb, W), dan = ac ? a : b, ya = ac ? b : a;
    if (bas) { f = bas.el; ucus.an.onfinish = null; dan = { transform: bas.transform, clipPath: bas.clipPath }; } else { f = doc.createElement('img'); f.className = 'ucan'; f.alt = ''; f.src = img.currentSrc || img.src; f.style.width = RB.w + 'px'; f.style.height = RB.h + 'px'; f.style.transform = dan.transform; f.style.clipPath = dan.clipPath; doc.body.appendChild(f); }
    var eski = ucus; ucus = { el: f, k: kart, W: W, an: f.animate([dan, ya], { duration: sure, delay: ac && !bas ? 80 : 0, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'both' }) }; if (eski) eski.an.cancel();
    kart.classList.add('ucan-gizli'); sh.media.classList.add('ucuyor'); ucus.an.onfinish = function () { ucusBitir(); bitince(); }; return true;
  }

  function satirDl(k, v) { var w = el('div'); w.appendChild(el('dt', '', T(k))); w.appendChild(el('dd', '', v)); return w; }
  function yaz(i) {
    var s = order[i], d = DATA[s] || {}; idx = i; sh.media.setAttribute('data-slug', s);
    sh.no.textContent = ('0' + (i + 1)).slice(-2) + ' / ' + order.length; sh.yer.textContent = T('v2.y.' + s); sh.ttl.textContent = T('v2.n.' + s); sh.desc.textContent = T('v2.c.' + s); sh.uzun.textContent = T('ak.card.' + s); bos(sh.dl);
    if (d.tarih) sh.dl.appendChild(satirDl('info.date', gun(d.tarih))); if (d.photos != null) sh.dl.appendChild(satirDl('info.photos', d.photos));
    if (d.w != null) sh.dl.appendChild(satirDl('info.area', d.w + ' × ' + d.h + ' m')); if (d.zmin != null) sh.dl.appendChild(satirDl('info.elevrange', d.zmin + '–' + d.zmax + ' m'));
    if (d.gsd != null) sh.dl.appendChild(satirDl('info.gsd', '≈ ' + nf(d.gsd, 1) + (isEN() ? ' cm/px' : ' cm/piksel'))); if (d.cam) sh.dl.appendChild(satirDl('info.camera', d.cam));
    sh.go.href = s + '/'; [['paper', sh.paper], ['veri', sh.veri]].forEach(function (q) { q[1].hidden = !d[q[0]]; if (d[q[0]]) q[1].href = d[q[0]]; });
  }
  function gorsel(i, hemen) {                                  // önce eldeki küçük kapak, çözülünce büyüğü; gelmeyen görselin yerinde eskisi kalmaz
    var s = order[i], d = DATA[s] || {}, n = ++gorNo, kart = $('.plate[data-slug="' + s + '"] img'), kck = hemen || (kart && kart.complete && kart.naturalWidth ? kart.currentSrc || kart.src : '');
    sh.media.classList.remove('dolu', 'yumusak'); sh.yok.hidden = true; if (kck) { sh.img.src = kck; sh.media.classList.add('dolu'); } else sh.img.removeAttribute('src');
    var b = new Image(); b.src = d.img || ''; var ok = function () { if (n !== gorNo) return; if (!kck) sh.media.classList.add('yumusak'); sh.img.src = b.src; requestAnimationFrame(function () { if (n === gorNo) sh.media.classList.add('dolu'); }); };
    if (b.decode) b.decode().then(ok, hata); else { b.onload = ok; b.onerror = hata; }
    function hata() { if (n === gorNo && !kck) { sh.yok.hidden = false; sh.img.removeAttribute('src'); } }
  }
  function oge(s) {                                            // sahanın açık görünümdeki karşılığı: kart, satır, işaret; yoksa etkin sekme
    var panel = $('.gor:not([hidden])'), n = panel && $('[data-slug="' + s + '"]', panel); if (!n || n.offsetParent === null) n = $('.plate[data-slug="' + s + '"]');
    return n && n.offsetParent === null ? sekmeler.filter(function (b) { return b.tabIndex === 0; })[0] : n;
  }
  function paftaAc(i, nereden, hemen) {                        // hemen: sayfa açılırken geçmişten gelir, uçuş yok
    if (!sh || i < 0) return; var s = order[i], acikti = sheet.classList.contains('open') && !sheet.classList.contains('kapaniyor'); if (acikti) return;
    clearTimeout(kapT); mercekKapat(); if (!nereden) nereden = oge(s); kaynak = { n: nereden, s: s };
    sheet.classList.remove('kapaniyor', 'degis', 'otur'); yaz(i); sh.kunye.open = false; sh.body.scrollTop = 0;
    sheet.classList.add('open'); sheet.removeAttribute('inert');
    var kart = nereden && $('.fig img', nereden) ? nereden : null, kimg = kart && $('.fig img', kart);
    gorsel(i, kimg && kimg.naturalWidth ? kimg.currentSrc || kimg.src : ''); if (hemen || !uc(kart, true, 440, function () {})) sh.media.classList.add('yumusak');
    kilit('pafta', true); gecmisEkle({ pafta: s }); odakla(sh.x); sec(s);
  }
  function paftaKapat(geridenMi) {
    if (!sh || !sheet.classList.contains('open') || sheet.classList.contains('kapaniyor')) return;
    var s = order[idx], n = kaynak && kaynak.s === s && doc.contains(kaynak.n) ? kaynak.n : null; kilit('pafta', false);
    if (!n) n = oge(s);
    if (n) { var r = n.getBoundingClientRect(); if (r.top < 0 || r.bottom > innerHeight) { if (!(kaynak && kaynak.n === n)) n.scrollIntoView({ block: 'center', behavior: 'instant' }); } }
    sheet.classList.add('kapaniyor'); sheet.setAttribute('inert', ''); gorNo++;
    var son = function () { clearTimeout(kapT); ucusBitir(); sheet.classList.remove('open', 'kapaniyor', 'degis', 'otur'); sh.media.classList.remove('dolu', 'yumusak'); };
    var kart = n && $('.fig img', n) ? n : null; if (!uc(kart, false, 340, son)) kapT = setTimeout(son, RM() ? 90 : 250); else kapT = setTimeout(son, 700);
    odakla(n); istek();
    if (!geridenMi) gecmisAl();
  }
  function adim(y) {                                           // Önceki / Sonraki: numara, ad ve görsel birlikte değişir
    if (idx < 0 || !sheet.classList.contains('open')) return; ucusBitir(); var i = (idx + y + order.length) % order.length;
    sheet.classList.remove('otur'); sheet.classList.add('degis'); yaz(i); sh.body.scrollTop = 0; gorsel(i); sec(order[i]); gecmisEkle({ pafta: order[i] });
    requestAnimationFrame(function () { requestAnimationFrame(function () { sheet.classList.add('otur'); sheet.classList.remove('degis'); }); });
    if (!RM() && sh.img.animate) { sh.media.animate([{ transform: 'translateX(' + y * 14 + 'px)', opacity: .35 }, { transform: 'none', opacity: 1 }], { duration: 240, easing: 'cubic-bezier(.22,1,.36,1)' }); }
  }
  if (sh) { sh.x.addEventListener('click', function () { paftaKapat(); }); $('#sheet-bg').addEventListener('click', function () { paftaKapat(); }); sh.prev.addEventListener('click', function () { adim(-1); }); sh.next.addEventListener('click', function () { adim(1); }); }
  doc.addEventListener('click', function (e) {                 // kart, satır, cetvel: gerçek bağlantı; düz tıklama paftayı açar
    var a = e.target.closest && e.target.closest('a.plate,a.uc,a.ls,a.cs'); if (!a || !sh || !duzTik(e)) return; e.preventDefault(); paftaAc(order.indexOf(a.getAttribute('data-slug')), a);
  });
  win.addEventListener('resize', function () { if (ucus && sheet.classList.contains('open')) { ucusBitir(); if (sheet.classList.contains('kapaniyor')) sheet.classList.remove('open', 'kapaniyor'); } });

  /* ---------- Pafta büyüteci: merkez = imlecin altındaki nokta. Yalnız fare; dokunmada ve hareket azaltmada yok ---------- */
  var mr = null, mf = null, mi = null, mx = 0, my = 0, mRaf = 0, mBuyuk = {};
  function mercekKapat() { if (mr) mr.classList.remove('on'); if (mf) mf.classList.remove('mercekli'); mf = mi = null; }
  function mercekCiz() {
    mRaf = 0; if (!mi) return; var R = resimYeri(mi), B = mf.getBoundingClientRect(), s = mi.closest('[data-slug]').getAttribute('data-slug'), src = (DATA[s] || {}).img, o = mBuyuk[src]; if (!R || !o || !o.naturalWidth) return;
    var k = Math.min(2, o.naturalWidth / R.w * 1.15); if (k < 1.35 || mx < B.left || mx > B.right || my < B.top || my > B.bottom) { mr.classList.remove('on'); mf.classList.remove('mercekli'); return; }        // kaynak yetmiyorsa bulanık büyütme yok
    mr.style.backgroundImage = 'url("' + o.src + '")'; mr.style.backgroundSize = R.w * k + 'px ' + R.h * k + 'px'; mr.style.backgroundPosition = 88 - (mx - R.x) * k + 'px ' + (88 - (my - R.y) * k) + 'px';
    mr.style.transform = 'translate(' + (mx - B.left) + 'px,' + (my - B.top) + 'px)'; mr.classList.add('on'); mf.classList.add('mercekli');
  }
  function mercekIste() { if (!mRaf) mRaf = requestAnimationFrame(mercekCiz); }
  $$('.plate .fig,.uc .fig').forEach(function (f) {
    f.addEventListener('pointerenter', function (e) {
      if (e.pointerType !== 'mouse' || !fine.matches || RM()) return; if (!mr) { mr = el('div', 'mercek'); mr.setAttribute('aria-hidden', 'true'); mr.appendChild(el('i')); }
      mercekKapat(); mf = f; mi = $('img', f); mx = e.clientX; my = e.clientY; f.appendChild(mr);
      var src = (DATA[f.closest('[data-slug]').getAttribute('data-slug')] || {}).img; if (!src) return; if (!mBuyuk[src]) { var b = mBuyuk[src] = new Image(); b.onload = mercekIste; b.src = src; } else mercekIste();
    });
    f.addEventListener('pointermove', function (e) { if (mf === f) { mx = e.clientX; my = e.clientY; mercekIste(); } });
    f.addEventListener('pointerleave', function () { if (mf === f) mercekKapat(); }); f.addEventListener('pointerdown', mercekKapat);
  });
  win.addEventListener('scroll', function () { if (mi) mercekIste(); }, { passive: true });

  win.addEventListener('hareketdegisti', function () {
    gorunme(); mercekKapat();
    if (V.s && !V.hata) {
      if (RM()) { V.s.isikDurdur(); V.s.boyut(); }
      if (V.metin) V.metin();
    }
  });

  /* ---------- Klavye ---------- */
  doc.addEventListener('keydown', function (e) {
    var k = e.key, p = sheet && sheet.classList.contains('open') && !sheet.classList.contains('kapaniyor'), m = menu && menu.classList.contains('open');
    if (k === 'Escape' || k === 'Esc') { if (p) paftaKapat(); else if (m) menuAc(false, true); }
    else if (k === 'Tab') { if (p) tuzak(e, [sheet]); else if (m) tuzak(e, [top, menu]); }
    else if (p && !e.altKey && !e.ctrlKey && !e.metaKey && (k === 'ArrowRight' || k === 'ArrowLeft')) adim(k === 'ArrowRight' ? 1 : -1);
  });

  /* ---------- Karekod: ilgili bölüm yaklaşınca ---------- */
  var qr = $('#qr');
  if (qr && 'IntersectionObserver' in win) { var qo = new IntersectionObserver(function (g) { if (!g.some(function (e) { return e.isIntersecting; })) return; qo.disconnect(); yukle('script', { src: 'qrcode.js' }).then(function () { var q = win.qrcode(0, 'M'); q.addData('https://mehmetakiftas.com/'); q.make(); qr.src = q.createDataURL(4, 8); }).catch(function (e) { console.error('QR oluşturulamadı', e); }); }, { rootMargin: '800px 0px' }); qo.observe(qr); }

  /* ---------- Dil ---------- */
  win.addEventListener('langchange', function () {
    listeCiz(); cetvelCiz(); sec(); if (sheet && sheet.classList.contains('open') && idx >= 0) yaz(idx);
    $$('[data-count]').forEach(function (n) { n.textContent = nf(+n.getAttribute('data-count') || 0); });
    if (acik.menu) { var a = $('.menu-ana a.on,.menu-models a.on', menu); if (a) { a.classList.remove('on'); menuSec(a); } }
  });
  win.addEventListener('pageshow', function (e) { if (!e.persisted) return; ucusBitir(); if (acik.pafta && !(history.state || {}).pafta) { sheet.classList.remove('open', 'kapaniyor'); sheet.setAttribute('inert', ''); kilit('pafta', false); } sec(); });   // modelden dönüş: geçmiş kaydı pafta ise pafta açık kalır, geri tuşu onu kapatır

  onReady(function () {
    listeCiz(); cetvelCiz(); sec(); gorunme(); kaydir(); if (V.metin) V.metin();
    var g = depo('atlas_gorunum'); if (location.hash === '#harita') adres(); else if (g && g !== 's-pafta' && doc.getElementById(g)) gorunum(g);
    var hz = function () { setTimeout(function () { root.classList.add('yuklu'); }, 300); }; if (doc.readyState === 'complete') hz(); else win.addEventListener('load', hz);
    var d = history.state || {}, di = order.indexOf(d.pafta);                          // önbellekten gelmeyen dönüş ve yenileme: geçmiş kaydı neyi gösteriyorsa o açılır
    if (d.y != null && history.scrollRestoration === 'manual') { git(d.y); history.scrollRestoration = 'auto'; }
    else if (sh && di >= 0) { G.bizde = true; paftaAc(di, null, true); } else if (d.menu && menu) { G.bizde = true; menuAc(true); } else if (d.pafta) history.replaceState(null, '');
  });
})();
