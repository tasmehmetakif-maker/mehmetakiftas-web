/* PAFTA · Hareket tercihi. İlk boyamadan önce çalışır, ayar yalnız bu tarayıcıda saklanır. */
(function () {
  'use strict';
  const kok = document.documentElement, anahtar = 'pafta_efekt';
  const sistem = matchMedia('(prefers-reduced-motion: reduce)');
  const secenekler = ['tam', 'oto', 'az'];
  let panel, dugme, gecici = false;

  function oku() {
    try {
      const deger = localStorage.getItem(anahtar);
      return secenekler.includes(deger) ? deger : 'tam';
    } catch (_) { return 'tam'; }
  }
  let tercih = oku();
  function uygula() {
    const onceki = kok.dataset.hareket;
    const az = tercih === 'az' || (tercih === 'oto' && sistem.matches);
    kok.dataset.hareket = az ? 'az' : 'tam';
    if (panel) yaz();
    if (onceki && onceki !== kok.dataset.hareket) {
      window.dispatchEvent(new CustomEvent('hareketdegisti', { detail: { az } }));
    }
  }
  function sec(deger) {
    tercih = deger;
    try { localStorage.setItem(anahtar, tercih); gecici = false; }
    catch (_) { gecici = true; }
    uygula();
  }
  function yenile() { if (!gecici) tercih = oku(); uygula(); }
  uygula();
  if (sistem.addEventListener) sistem.addEventListener('change', uygula);
  else sistem.addListener(uygula);
  window.addEventListener('storage', e => { if (e.key === anahtar || e.key === null) yenile(); });
  window.addEventListener('pageshow', e => { if (e.persisted) yenile(); });
  for (const olay of ['pageswap', 'pagereveal']) window.addEventListener(olay, e => {
    if (kok.dataset.hareket === 'az' && e.viewTransition) {
      e.viewTransition.ready.catch(() => {});
      e.viewTransition.skipTransition();
    }
  });
  // Açılış sırasında da hareketi anında azaltabilmek için.
  document.addEventListener('click', e => { if (e.target.id === 'pl-azalt') sec('az'); });

  const etiket = {
    baslik: ['Efektler', 'Effects'], kapat: ['Kapat', 'Close'],
    tam: ['Tam efektler', 'Full effects'], oto: ['Otomatik', 'Automatic'],
    az: ['Azaltılmış hareket', 'Reduced motion'],
    varsayilan: ['Varsayılan', 'Default'],
    acik: ['3B açılış, ışık turu ve sayfa geçişleri.', '3D intro, lighting sweep and page transitions.'],
    azacik: ['Otomatik hareketleri ve geçişleri azaltır.', 'Minimizes automatic motion and transitions.'],
    takip: ['Cihazın hareket ayarını izler.', 'Follows your device’s motion setting.'],
    tekrar: ['Açılışı tekrar oynat', 'Replay intro'],
    gecici: ['Tercih yalnızca bu sayfada geçerli.', 'This preference applies to this page only.']
  };
  function yaz() {
    const t = k => etiket[k][kok.lang === 'en' ? 1 : 0];
    dugme.querySelector('span').textContent = t('baslik');
    dugme.title = t('baslik') + ' · ' + t(tercih);
    dugme.setAttribute('aria-label', dugme.title);
    panel.querySelectorAll('[data-fx]').forEach(e => { e.textContent = t(e.dataset.fx); });
    panel.querySelector('.fx-x').setAttribute('aria-label', t('kapat'));
    for (const input of panel.querySelectorAll('input')) input.checked = input.value === tercih;
    panel.querySelector('.fx-gecici').hidden = !gecici;
    panel.querySelector('.fx-tekrar').hidden = !document.getElementById('sahne') ||
      kok.dataset.hareket === 'az' || kok.classList.contains('is-menu') || gecici;
  }
  document.addEventListener('DOMContentLoaded', () => {
    dugme = document.querySelector('.fx-ac');
    if (!dugme) return;
    dugme.innerHTML = '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M2 7h4m6 0h10M2 17h10m6 0h4"/><circle cx="9" cy="7" r="2.8"/><circle cx="15" cy="17" r="2.8"/></svg><span></span>';
    panel = document.createElement('dialog');
    panel.id = 'fx-panel';
    panel.setAttribute('aria-labelledby', 'fx-baslik');
    panel.innerHTML = `
      <div class="fx-ic">
        <div class="fx-ust"><h2 id="fx-baslik" data-fx="baslik"></h2>
          <button type="button" class="fx-x"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M4 4l16 16M4 20L20 4" fill="none" stroke="currentColor" stroke-width="1.6"/></svg></button>
        </div>
        <fieldset aria-labelledby="fx-baslik">
          ${secenekler.map((k,i) => `<label>
            <input type="radio" name="hareket" value="${k}"/>
            <span><strong data-fx="${k}"></strong>${i === 0 ? '<em data-fx="varsayilan"></em>' : ''}
              <small data-fx="${['acik','takip','azacik'][i]}"></small></span>
          </label>`).join('')}
        </fieldset>
        <p class="fx-gecici" role="status" data-fx="gecici" hidden></p>
        <button type="button" class="fx-tekrar" hidden><svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11a9 9 0 1 1 2 7M3 4v7h7" fill="none" stroke="currentColor" stroke-width="1.8"/></svg><span data-fx="tekrar"></span></button>
      </div>`;
    document.body.appendChild(panel);
    dugme.setAttribute('aria-haspopup', 'dialog');
    dugme.setAttribute('aria-controls', panel.id);
    dugme.addEventListener('click', () => {
      yaz();
      panel.showModal();
      panel.querySelector('input:checked').focus({ preventScroll: true });
    });
    panel.addEventListener('change', e => { if (e.target.name === 'hareket') sec(e.target.value); });
    panel.addEventListener('keydown', e => e.stopPropagation());
    panel.addEventListener('click', e => { if (e.target === panel) panel.close(); });
    panel.querySelector('.fx-x').onclick = () => panel.close();
    panel.querySelector('.fx-tekrar').onclick = () => {
      panel.close();
      try { sessionStorage.removeItem('pl_seen'); } catch (_) {}
      history.replaceState(null, '', location.pathname + location.search);
      window.scrollTo({ top: 0, behavior: 'instant' });
      location.reload();
    };
    window.addEventListener('langchange', yaz);
    yaz();
    dugme.hidden = typeof panel.showModal !== 'function';
  });
})();
