/* Basit istemci-tarafı TR/EN dil katmanı (build gerektirmez).
 * - Statik metinler: HTML'de data-i18n="anahtar" (textContent), data-i18n-title (title attr),
 *   data-i18n-ph (placeholder), data-i18n-aria (aria-label), data-i18n-alt (alt).
 *   DİKKAT: data-i18n öğenin textContent'ini değiştirir; alt öğesi olan düğümlerde metni ayrı bir
 *   <span data-i18n> içine al (aksi halde alt öğeler silinir).
 * - Yeni eklenen data-i18n'leri URL'yi değiştirmeden uygulamak için: window.applyI18n(kök?).
 * - Dinamik JS metinleri: window.T('anahtar', {..}) ile çevrilir.
 * - Dil sırası: ?lang=en  ->  localStorage('lang')  ->  varsayılan 'tr'.
 * - Üstte TR/EN düğmesi #lang-switch içine basılır; yoksa sağ-üste sabitlenir.
 * - Sözlük tek kaynaktır (TR ve EN birlikte) -> diller birbirinden sapmaz.
 */
(function () {
  const DICT = {
    // ---- Sekmeler / üst ----
    'tab.model': ['3B Model', '3D Model'],
    'tab.ortho': ['Ortofoto', 'Orthophoto'],
    'tab.dem2d': ['DEM (2B)', 'DEM (2D)'],
    'tab.compare': ['Karşılaştır', 'Compare'],
    'tab.splat': ['Foto-gerçekçi', 'Photorealistic'],
    'nav.portfolio': ['Atlasa dön', 'Back to the atlas'],
    'nav.map': ['Konum', 'Location'],
    'nav.map.t': ["Konumu Google Haritalar'da uydu görüntüsü üzerinde göster (yeni sekmede açılır)", 'Show the location on Google Maps satellite imagery (opens in a new tab)'],
    // ---- Ziyaret sayacı ----
    'vc.total': ['Toplam ziyaret', 'Total visits'],
    'vc.today': ['Bugün', 'Today'],
    // ---- Yakında (coming soon) ----
    'info.paper': ['İlgili yayın', 'Related publication'],
    'ak.card.paper': ['İlgili yayın', 'Related publication'],
    'ak.hero.tag': ['Saha verilerini İHA fotogrametrisiyle yüksek çözünürlüklü, ölçülebilir 3B arazi modellerine dönüştürüyorum.', 'I turn field data into high-resolution, measurable 3D terrain models using UAV photogrammetry.'],
    'ak.b.research': ['Araştırma alanları', 'Research areas'],
    'ak.b.links': ['Bağlantılar', 'Links'],
    'ak.skip': ['İçeriğe geç', 'Skip to content'],
    'ak.footer.privacy': ['Site çerez kullanmaz. Dil ve efekt tercihleri ile oturum içi sayfa sayacı tarayıcıda tutulur. Cloudflare üzerinden görüntüleme, yaklaşık şehir ve ülke, trafik kaynağı türü, cihaz, tarayıcı, işletim sistemi, 3B araç tıklamaları ve yükleme süreleri toplu sayılır. Görünür sayfalar iki dakikada bir etkinlik sinyali gönderir. Günlük tekil tahmininde IP ve tarayıcı bilgisi geçici işlenir. Sayaç ham IP, tam yönlendiren adres veya kişisel gezinme geçmişi saklamaz. Konum ve kullanım özetleri en fazla 30 gün tutulur. Yazı tipleri ve kitaplıklar sitenin kendisinden sunulur. Üçüncü taraflara yalnız şu istekler gider: anonim ziyaret sayacı (Cloudflare), atıf sayısı (OpenAlex), harita açılınca harita karoları (Esri, OpenStreetMap, CARTO) ve model sayfalarında bot denetimi ile model anahtarı (Cloudflare Turnstile ve Worker; anahtar kısa süreli ve IP adresine bağlıdır, saklanmaz). Model sayfalarındaki Konum düğmesi, yalnız tıklandığında Google Haritalar sayfasını yeni sekmede açar. Bu hizmetlerde kendi gizlilik koşulları geçerlidir.',
      'This site uses no cookies. The browser stores language and effects preferences and per-session page counts. Cloudflare aggregates page views, approximate city and country, referral category, device, browser, operating system, 3D tool clicks and loading times. Visible pages signal activity every two minutes. Daily estimates briefly process the IP and browser information. The counter stores no raw IP address, full referring URL or individual browsing history. Location and usage summaries are kept for up to 30 days. Fonts and libraries are served from the site itself. Only these requests reach third parties: an anonymous visit counter (Cloudflare), citation counts (OpenAlex), map tiles when the map is opened (Esri, OpenStreetMap, CARTO), and on model pages a bot check and model key (Cloudflare Turnstile and Worker; the key is short-lived, bound to the IP address and not stored). The Location button on model pages opens Google Maps in a new tab only when clicked. These services apply their own privacy terms.'],
    'ak.cite.h2': ['Atıf metrikleri', 'Citation metrics'],
    'ak.cite.sub': ['AVESİS ve Google Scholar atıf metrikleri (elle güncellenir); OpenAlex verisi canlı olarak çekilir.', 'AVESİS and Google Scholar citation metrics (updated manually); OpenAlex data is fetched live.'],
    'ak.cite.total': ['Toplam atıf · AVESİS', 'Total citations · AVESİS'],
    'ak.cite.gs': ['Atıf · Google Scholar', 'Citations · Google Scholar'],
    'ak.cite.by': ['Dizinlere göre atıf', 'Citations by index'],
    'ak.cite.c1': ['Kaynak', 'Source'], 'ak.cite.c2': ['Atıf', 'Citations'], 'ak.cite.other': ['Diğer kaynaklar', 'Other sources'],
    'ak.cite.works': ['Yayın', 'Publications'],
    'ak.cite.src': ['Kaynak: AVESİS ve Google Scholar (son güncelleme: 15.12.2026). Toplam atıf, AVESİS\'in bildirdiği sayıdır.', 'Sources: AVESİS and Google Scholar (last updated: 15 Dec 2026). The total is the figure reported by AVESİS.'],
    'ak.cite.oa': ['OpenAlex (canlı)', 'OpenAlex (live)'],
    'ak.cite.oacit': ['atıf', 'citations'],
    'ak.proj.h2': ['Projeler', 'Projects'],
    'ak.proj.sub': ['Katkı sunduğum bilimsel araştırma projeleri (kaynak: AVESİS).', 'Research projects I have contributed to (source: AVESİS).'],
    'ak.role.res': ['Araştırmacı', 'Researcher'],
    'ak.teach.h2': ['Dersler ve danışmanlık', 'Courses and supervision'],
    'ak.teach.courses': ['Verdiğim dersler', 'Courses taught'],
    'ak.teach.theses': ['Tez danışmanlıkları', 'Thesis supervision'],
    'ak.teach.note': ['Aynı dersin farklı yıllardaki kayıtları tek başlık altında gösterilir.', 'Courses taught in multiple years are listed once.'],
    'ak.con.h2': ['İletişim', 'Contact'],
    'ak.con.office': ['Ofis', 'Office'],
    'ak.con.phone': ['Telefon', 'Phone'],
    'ak.nav.projects': ['Projeler', 'Projects'],
    'ak.nav.contact2': ['İletişim', 'Contact'],
    'ak.cv': ['Özgeçmiş (CV)', 'Curriculum Vitae (CV)'],
    'ak.cv2': ['Özgeçmiş (CV)', 'Curriculum Vitae (CV)'],
    // ---- Kalite ----
    'q.label': ['Model kalitesi', 'Model quality'],
    'q.low': ['Düşük', 'Low'],
    'q.medium': ['Orta', 'Medium'],
    'q.high': ['Yüksek', 'High'],
    'q.ultra': ['En Yüksek', 'Highest'],
    'q.low.t': ['Düşük detay — en hızlı açılır, zayıf cihazlar için', 'Low detail — loads fastest; for low-end devices'],
    'q.medium.t': ['Dengeli detay/hız (önerilen)', 'Balanced detail/speed (recommended)'],
    'q.high.t': ['Yüksek detay — güçlü bilgisayar ister', 'High detail — needs a powerful computer'],
    'q.ultra.t': ['Tam (10M üçgen) detay — en yavaş, en güçlü cihaz', 'Full detail (10M triangles) — slowest; needs a very powerful device'],
    'q.ultra2': ['En Yüksek', 'Highest'],
    'warn.perf': ['"Yüksek" ve "En Yüksek" güçlü bir bilgisayar ister. Model açılmazsa veya takılırsa daha düşük bir kalite seçin.',
                  '"High" and "Highest" need a powerful computer. If the model fails to open or stutters, choose a lower quality.'],
    'hint.controls': ['Sürükle: döndür · Sağ tık: kaydır · Tekerlek: yakınlaş',
                      'Drag: rotate · Right-click: pan · Wheel: zoom'],
    // ---- Araç grupları + yardım ----
    'grp.measure': ['Ölçüm', 'Measure'],
    'grp.view': ['Görünüm', 'View'],
    'tool.help': ['Yardım', 'Help'],
    'tool.help.t': ['Araçların ne işe yaradığını ve nasıl kullanılacağını açıklar', 'Explains what each tool does and how to use it'],
    'help.title': ['Araçlar: ne işe yarar, nasıl kullanılır', 'Tools: what they do and how to use them'],
    'help.intro': ['Ölçmek için Ölç bölümünden bir araç seçin, sonra modelde noktalara tıklayın. Alan ve hacimde köşeleri koyup Bitir’e basın. Sonuç kartı; değeri, yöntemi ve sınırlarını birlikte verir.', 'To measure, choose a tool under Measure and click points on the model. For area and volume, place the corners and press Finish. The result card gives the value together with its method and limits.'],
    // ---- Araç butonları (metin + başlık) ----
    'tool.measure': ['Mesafe', 'Distance'],
    'tool.vol': ['Hacim', 'Volume'],
    'tool.area': ['Alan', 'Area'],
    'tool.elev': ['Kot', 'Elevation'],
    'tool.profile': ['Profil', 'Profile'],
    'tool.clear': ['Temizle', 'Clear'],
    'tool.wire': ['Üçgenler', 'Wireframe'],
    'tool.wire.t': ['Modeli üçgen ağ olarak gösterir', 'Shows the model as a triangle mesh (wireframe)'],
    'tool.rotate': ['Döndür', 'Rotate'],
    'tool.rotate.t': ['Modeli kendiliğinden döndürür (sunum)', 'Rotates the model automatically (presentation)'],
    'tool.tour': ['Tur', 'Tour'],
    'tool.tour.t': ['Sinematik tur: rota noktası yoksa 360° döner, varsa rotayı izler', 'Cinematic tour: a 360° orbit without route points, otherwise follows your route'],
    'tool.wp': ['Rota +', 'Route +'],
    'tool.wp.t': ['Şu anki kamera açısını tur rotasına nokta olarak ekler', 'Adds the current camera view to the tour route'],
    'wp.added': ['Rota noktası: {n}. Rotayı izlemek için Tur’a basın.', 'Route points: {n}. Press Tour to follow the route.'],
    'wp.clear': ['Temizle', 'Clear'],
    'tool.sun': ['Güneş', 'Sun'],
    'tool.sun.t': ['Güneş/gölge: tarih-saate göre gerçek güneş konumu ve gölgeler', 'Sun/shadow: real sun position and shadows by date and time'],
    'tool.share': ['Bağlantı', 'Link'],
    'tool.share.t': ['Bu kamera görünümünün bağlantısını kopyalar', 'Copies a link to this camera view'],
    'tool.info': ['Künye', 'Metadata'],
    'tool.info.t': ['Künye / teknik bilgi', 'Model metadata / technical details'],
    // ---- Profil paneli ----
    'common.close.t': ['Kapat', 'Close'],
    'tabs.aria': ['Görünümler', 'Views'],
    'grp.demlayers': ['Harita katmanı', 'Map layer'], 'grp.cmplayers': ['Sağdaki katman', 'Right-hand layer'],
    'cmp.range': ['Bölücü konumu: solda ortofoto, sağda seçilen DEM katmanı', 'Divider position: orthophoto on the left, selected DEM layer on the right'],
    // ---- Künye paneli ----
    'info.title': ['Künye', 'Metadata'],
    'info.whatis': ['Bu nedir?', 'What is this?'],
    'info.location': ['Konum', 'Location'],
    'info.crs': ['Koordinat sistemi', 'Coordinate system'],
    'info.area': ['Kapsanan alan', 'Covered area'],
    'info.elevrange': ['Yükselti aralığı', 'Elevation range'],
    'info.vref': ['Düşey referans', 'Vertical datum'],
    'info.relief': ['Rölyef (fark)', 'Relief (range)'],
    'info.gsd': ['Çözünürlük (GSD)', 'Resolution (GSD)'],
    'info.camera': ['Kamera', 'Camera'],
    'info.modeltype': ['Model türü', 'Model type'],
    'info.modeltype.v': ['Dokulu 3B mesh', 'Textured 3D mesh'],
    'info.tris': ['Üçgen sayısı', 'Number of triangles'],
    'info.source': ['Kaynak', 'Source'],
    'info.date': ['Çekim tarihi', 'Capture date'],
    'info.photos': ['Fotoğraf sayısı', 'Number of photos'],
    'info.license': ['Lisans', 'Licence'],
    'cite.bib': ['BibTeX kopyala', 'Copy BibTeX'],
    'cite.ris': ['RIS kopyala', 'Copy RIS'],
    'cite.copied': ['✓ kopyalandı', '✓ copied'],
    'cite.fail': ['Kopyalanamadı', 'Copy failed'],
    // ---- DEM katman + lejant ----
    'dem.relief': ['Renkli DEM', 'Colour DEM'],
    'dem.slope': ['Eğim', 'Slope'],
    'dem.aspect': ['Bakı', 'Aspect'],
    'dem.contour': ['İzohipsler', 'Contours'],
    'dem.contourtgl': ['İzohipsler', 'Contours'],
    'dem.contourtgl.t': ['İzohipsleri açar ya da kapatır', 'Turns contours on or off'],
    'leg.elev': ['Yükselti (m)', 'Elevation (m)'],
    'leg.elev.su': ['Su yüzeyi kıyı kotunda, düz gösterildi', 'Water is drawn flat at shoreline elevation'],
    'leg.contour': ['İzohipsler (eşyükselti eğrileri)', 'Contours'],
    'leg.contour.major': ['Ana eğri', 'Index contour'],
    'leg.contour.minor': ['Ara eğri', 'Intermediate contour'],
    'leg.aspect': ['Bakı (yön)', 'Aspect (direction)'],
    'dir.flat': ['Düz alan', 'Flat'],
    'dir.N': ['K — Kuzey', 'N — North'], 'dir.NE': ['KD — Kuzeydoğu', 'NE — Northeast'],
    'dir.E': ['D — Doğu', 'E — East'], 'dir.SE': ['GD — Güneydoğu', 'SE — Southeast'],
    'dir.S': ['G — Güney', 'S — South'], 'dir.SW': ['GB — Güneybatı', 'SW — Southwest'],
    'dir.W': ['B — Batı', 'W — West'], 'dir.NW': ['KB — Kuzeybatı', 'NW — Northwest'],
    // ---- Güneş paneli ----
    'sun.title': ['Güneş / Gölge', 'Sun / Shadow'],
    'sun.date': ['Tarih', 'Date'],
    // ---- Karşılaştır ----
    'cmp.ortho': ['Ortofoto', 'Orthophoto'],
    // ---- Dinamik durum / okumalar (T() ile) ----
    'st.loadingq': ['Model yükleniyor · {u}', 'Loading model · {u}'],
    'st.loadingpct': ['Model yükleniyor · {p}', 'Loading model · {p}'],   // {p} = view-guard prog(): "%37 · 52,1 / 141,2 MB"
    'st.loaded': ['Model hazır · {u} kalite', 'Model ready · {u} quality'],
    'st.fail': ['{u} kalite açılamadı; daha düşük bir kalite seçin.', '{u} quality could not be opened; choose a lower one.'],
    'st.ctxlost': ['3B görünüm kesildi. Yeniden deneyin ya da daha düşük bir kalite seçin.', 'The 3D view was interrupted. Try again or choose a lower quality.'],
    'tour.run': ['Sinematik tur… %{p}', 'Cinematic tour… {p}%'],
    'tour.done': ['Tur tamamlandı', 'Tour finished'],

    // ===== AKADEMİK LANDING (akademik.html) =====
    'ak.nav.map': ['Harita', 'Map'],
    'ak.nav.pubs': ['Yayınlar', 'Publications'],
    'ak.hero.bio': ['Fiziki ve beşerî coğrafya araştırmalarımda coğrafi bilgi sistemleri (CBS) ve uzaktan algılama yöntemlerini kullanıyorum. Heyelan ve taşkın duyarlılığını haritalıyorum. Heyelan çalışmalarımda analitik hiyerarşi süreci ile frekans oranı yöntemlerinin sonuçlarını karşılaştırıyorum. Landsat ve Sentinel görüntülerinden arazi kullanımındaki, orman örtüsündeki ve göl yüzey alanlarındaki değişimleri izliyorum. Travertenlerin oluşumu ve jeolojik miras değeri de çalışma konularım arasında. İHA görüntülerini Agisoft Metashape ile işleyerek ortofoto ve sayısal yükseklik modelleri üretiyorum.',
                    'I use geographic information systems (GIS) and remote sensing to study physical and human geography. I map susceptibility to landslides and floods. In my landslide research, I compare results from the analytic hierarchy process and frequency ratio methods. I use Landsat and Sentinel imagery to track changes in land use, forest cover and lake surface area. I also study travertine formation and its geological heritage value. I process UAV imagery in Agisoft Metashape to produce orthophotos and digital elevation models.'],
    'ak.edu.l1': ['Doktora:', 'PhD:'], 'ak.edu.v1': ['Marmara Üniversitesi, Coğrafya (2021)', 'Marmara University, Geography (2021)'],
    'ak.edu.l3': ['Yüksek lisans:', 'MSc:'], 'ak.edu.v3': ['Marmara Üniversitesi, Coğrafya (2015)', 'Marmara University, Geography (2015)'],
    'ak.edu.l4': ['Lisans:', 'BSc:'], 'ak.edu.v4': ['Marmara Üniversitesi, Coğrafya (2012)', 'Marmara University, Geography (2012)'],
    'ak.edu.l5': ['Görev:', 'Duties:'], 'ak.edu.v5': ['Bölüm Başkan Yardımcısı (2023–), CBS Anabilim Dalı Başkanı (2021–)', 'Deputy Head of the Department of Geography (2023–), Head of the GIS Division (2021–)'],
    'ak.edu.l2': ['Kurum:', 'Institution:'], 'ak.edu.v2': ['EBYÜ, Coğrafya Bölümü — CBS Anabilim Dalı', 'EBYÜ, Department of Geography — Division of GIS'],
    'ak.tag.gis': ['CBS', 'GIS'], 'ak.tag.rs': ['Uzaktan Algılama', 'Remote Sensing'],
    'ak.tag.haz': ['Doğal Afetler', 'Natural Hazards'], 'ak.tag.land': ['Heyelan', 'Landslides'],
    'ak.tag.flood': ['Taşkın', 'Floods'], 'ak.tag.geom': ['Jeomorfoloji', 'Geomorphology'],
    'ak.tag.photo': ['Fotogrametri', 'Photogrammetry'], 'ak.tag.tr': ['Türkiye Coğrafyası', 'Geography of Türkiye'],
    'ak.c.email': ['E-posta', 'Email'],
    'ak.qr.t': ['Telefonla aç', 'Open on phone'],
    'ak.qr.d': ['Bu adresi telefonda açar.', 'Opens this address on your phone.'],
    'ak.hero.src': ['Bilgiler ve fotoğraf AVESİS profilinden alındı.', 'Information and photo from the AVESİS profile.'],
    'ak.ev.badge': ['18–20 Haziran 2026 · Erzincan', '18–20 June 2026 · Erzincan'],
    'ak.ev.h3': ['ERJEOKUM 2026 — Erzincan’ın Jeolojik ve Kültürel Mirası Çalıştayı',
                 'ERJEOKUM 2026 — Workshop on the Geological and Cultural Heritage of Erzincan'],
    'ak.ev.meta': ['Erzincan Binali Yıldırım Üniversitesi · “Milyonlarca yıllık jeolojik mirası keşfet”',
                   'Erzincan Binali Yıldırım University · “Discover millions of years of geological heritage”'],
    'ak.ev.body': ['Erzincan Binali Yıldırım Üniversitesinin ev sahipliği yaptığı çalıştayda dört oturum ve teknik saha gezileri düzenlendi. Polat Gölü’nün jeomorfolojik özelliklerini ve jeolojik miras değerini ele alan çalışmamız Erzincan-Çağlayan oturumunda yer aldı.',
                    'Erzincan Binali Yıldırım University hosted four sessions and field trips. The Erzincan–Çağlayan session featured our work on the geomorphology and geological heritage value of Polat Lake.'],
    'ak.ev.rolel': ['Görev', 'Role'], 'ak.ev.rolev': ['Ulusal Sekretarya', 'National Secretariat'], 'ak.ev.rolep': ['(Düzenleme Kurulu) · Davetli Konuşmacı', '(Organizing Committee) · Invited Speaker'],
    'ak.ev.btn': ['Çalıştay sitesi', 'Workshop site'],
    'ak.card.view': ['3B Görüntüle →', 'View in 3D →'],
    'ak.meta.surek': ["Fotogrametri · 629 foto · 1223–1445 m", "Photogrammetry · 629 photos · 1223–1445 m"],
    'ak.meta.stadyum': ["Fotogrametri · 555 foto · dokulu 3B mesh", "Photogrammetry · 555 photos · textured 3D mesh"],
    'ak.meta.buzul': ["Fotogrametri · 2710 foto · 2394–3036 m", "Photogrammetry · 2710 photos · 2394–3036 m"],
    'ak.meta.mezra': ["Fotogrametri · 2379 foto · 1146–1767 m", "Photogrammetry · 2379 photos · 1146–1767 m"],
    'ak.meta.kemah': ["Fotogrametri · 1449 foto · 998–1194 m", "Photogrammetry · 1449 photos · 998–1194 m"],
    'ak.meta.otlukbeli': ["Fotogrametri · 1983 foto · 1825–1973 m", "Photogrammetry · 1983 photos · 1825–1973 m"],
    'ak.meta.polat': ["Fotogrametri · 2533 foto · 1392–1608 m", "Photogrammetry · 2533 photos · 1392–1608 m"],
    'ak.meta.tomara': ["Fotogrametri · 3370 foto · 1273–1625 m", "Photogrammetry · 3370 photos · 1273–1625 m"],
    'ak.meta.konarli': ["Fotogrametri · 3169 foto · 1978–2257 m", "Photogrammetry · 3169 photos · 1978–2257 m"],
    'ak.meta.okul': ["Fotogrametri · 639 foto · 1316–1350 m", "Photogrammetry · 639 photos · 1316–1350 m"],
    'ak.meta.agnene': ["Fotogrametri · 3731 foto · 1931–2047 m", "Photogrammetry · 3731 photos · 1931–2047 m"],
    'ak.lv.phd': ['Doktora', 'PhD'], 'ak.lv.ms': ['Yüksek lisans', 'MSc'], 'ak.lv.bs': ['Lisans', 'BSc'],
    'ak.card.surek': ['Şelale ve çevresinin yüksek çözünürlüklü 3B modeli. Kalite seçici, ölçüm aracı, ortofoto ve renkli DEM içerir.',
                      'High-resolution 3D model of the waterfall and its surroundings. Includes a quality selector, measurement tools, an orthophoto and a colour DEM.'],
    'ak.card.stadyum': ['Erzincan Stadyumu ve çevre mahallenin yüksek çözünürlüklü 3B modeli. Kalite seçici; ölçüm, hacim ve wireframe araçları; foto-gerçekçi (Gaussian Splatting) görünüm.',
                        'High-resolution 3D model of Erzincan Stadium and the surrounding neighbourhood. Quality selector; measurement, volume and wireframe tools; photorealistic (Gaussian Splatting) view.'],
    'ak.card.buzul': ['Yüksek irtifa buzul (sirk) gölleri ve çevresinin 3B modeli. Kalite seçici; ölçüm, hacim ve wireframe araçları; ortofoto ve renkli DEM (eğim/bakı).',
                      'High-altitude glacial (cirque) lakes and their surroundings in 3D. Quality selector; measurement, volume and wireframe tools; orthophoto and colour DEM (slope/aspect).'],
    'ak.card.mezra': ['Mezra arazi modeli — yüksek çözünürlüklü 3B mesh + DEM (yükseklik/eğim/bakı). Ölçüm ve hacim araçlarıyla.',
                      'Mezra terrain model — high-resolution 3D mesh + DEM (elevation/slope/aspect). With measurement and volume tools.'],
    'ak.card.kemah': ['Kemah peribacaları ve çevresinin 3B modeli — mesh + ortofoto + DEM. Kalite seçici; ölçüm, hacim ve wireframe araçları.',
                      '3D model of the Kemah fairy chimneys and surroundings — mesh + orthophoto + DEM. Quality selector; measurement, volume and wireframe tools.'],
    'ak.card.otlukbeli': ['Otlukbeli (Erzincan) gölü ve traverten çevresinin yüksek çözünürlüklü 3B modeli — mesh + ortofoto + DEM (yükseklik/eğim/bakı). Ölçüm, hacim ve wireframe araçlarıyla.',
                          'High-resolution 3D model of Otlukbeli Lake (Erzincan) and its travertine surroundings — mesh + orthophoto + DEM (elevation/slope/aspect). With measurement, volume and wireframe tools.'],
    'ak.card.polat': ['Polat Gölü (jips karstı / dolin gölü) ve çevresinin 3B modeli — mesh + ortofoto + DEM (yükseklik/eğim/bakı). Ölçüm, hacim ve wireframe araçlarıyla.',
                      '3D model of Polat Lake (gypsum karst / doline lake) and surroundings — mesh + orthophoto + DEM (elevation/slope/aspect). With measurement, volume and wireframe tools.'],
    'ak.card.tomara': ['Tomara Şelalesi ve çevresinin yüksek çözünürlüklü 3B modeli — mesh + ortofoto + DEM (yükseklik/eğim/bakı). Ölçüm, hacim ve wireframe araçlarıyla.',
                       'High-resolution 3D model of Tomara Waterfall and surroundings — mesh + orthophoto + DEM (elevation/slope/aspect). With measurement, volume and wireframe tools.'],
    'ak.card.konarli': ['Konarlı Şelalesi (Tercan, Erzincan; 1978–2257 m) ve çevresinin yüksek çözünürlüklü 3B modeli — mesh + ortofoto + DEM (yükseklik/eğim/bakı). Ölçüm, hacim ve wireframe araçlarıyla.',
                        'High-resolution 3D model of Konarlı Waterfall (Tercan, Erzincan; 1978–2257 m) and surroundings — mesh + orthophoto + DEM (elevation/slope/aspect). With measurement, volume and wireframe tools.'],
    'ak.card.okul': ['Erzincan Binali Yıldırım Üniversitesi Fen-Edebiyat Fakültesi ve çevresinin yüksek çözünürlüklü 3B modeli — mesh + ortofoto + DEM (yükseklik/eğim/bakı). Ölçüm, hacim ve wireframe araçlarıyla.',
                     'High-resolution 3D model of the Faculty of Arts and Sciences of Erzincan Binali Yıldırım University and its surroundings — mesh + orthophoto + DEM (elevation/slope/aspect). With measurement, volume and wireframe tools.'],
    'ak.card.agnene': ['Otlukbeli Gölü (Erzincan) yakınındaki güncel traverten oluşum alanının yüksek çözünürlüklü 3B modeli — mesh + ortofoto + DEM (yükseklik/eğim/bakı). Ölçüm, hacim ve wireframe araçlarıyla.',
                     'High-resolution 3D model of the active travertine formation area near Otlukbeli Lake (Erzincan) — mesh + orthophoto + DEM (elevation/slope/aspect). With measurement, volume and wireframe tools.'],
    'ak.pub.all': ['Tüm yayınlar (29)', 'All publications (29)'],
    'ak.pub.alld': ['Özet, DOI, bildiriler ve kitap bölümleriyle', 'With abstracts, DOIs, proceedings and book chapters'],

    // ===== ANA SAYFA (index.html) — ek anahtarlar =====
    'erz.area': ['Erzincan coğrafyası ve 10 saha modeli', 'Geography of Erzincan and 10 field models'],
    'erz.tool': ['Akademik teşvik hesaplama', 'Academic incentive calculator'],
    'erz.cite': ['Otomatik atıf bulma', 'Automatic citation search'],
    'ak.doc.title': ['Mehmet Akif Taş | Erzincan Coğrafyası, CBS ve 3B Modeller', 'Asst. Prof. Dr. Mehmet Akif Taş — 3D Models and Publications'],
    'ak.title': ['Dr. Öğr. Üyesi', 'Asst. Prof. Dr.'],
    'ak.pl.aria': ['Site yükleniyor', 'Loading site'],
    'ak.pl.eyebrow': ['Akademik Portföy · 3B Arazi Modelleri', 'Academic Portfolio · 3D Terrain Models'],
    'ak.pl.map': ['eşyükselti haritası', 'contour map'],
    'ak.pl.skip': ['Geç', 'Skip'],
    'ak.pl.reduce': ['Hareketi azalt', 'Reduce motion'],
    'ak.menu': ['Menü', 'Menu'],
    'ak.qr.alt': ['Site karekodu', 'Site QR code'],
    'ak.map.aria': ['Model konum haritası', 'Model location map'],
    'ak.map.sat': ['Uydu (etiketli)', 'Satellite (labelled)'],
    'ak.map.road': ['Yol', 'Road'],
    'ak.map.street': ['Sokak', 'Street'],
    // Model adları (kart, yan menü, harita)
    'ak.mn.surek': ['Sürek Şelalesi-Kemah (Erzincan)', 'Sürek Waterfall, Kemah (Erzincan)'],
    'ak.mn.stadyum': ['Erzincan Stadyumu', 'Erzincan Stadium'],
    'ak.mn.buzul': ['Katır Buzul Gölleri-Kemah (Erzincan)', 'Katır Glacial Lakes, Kemah (Erzincan)'],
    'ak.mn.mezra': ['Mezra-Kemah (Erzincan)', 'Mezra, Kemah (Erzincan)'],
    'ak.mn.kemah': ['Peribacaları-Kemah (Erzincan)', 'Fairy Chimneys, Kemah (Erzincan)'],
    'ak.mn.otlukbeli': ['Otlukbeli Gölü-Otlukbeli (Erzincan)', 'Otlukbeli Lake, Otlukbeli (Erzincan)'],
    'ak.mn.polat': ['Polat Gölü-İliç (Erzincan)', 'Polat Lake, İliç (Erzincan)'],
    'ak.mn.tomara': ['Tomara Şelalesi-Şiran (Gümüşhane)', 'Tomara Waterfall, Şiran (Gümüşhane)'],
    'ak.mn.konarli': ['Konarlı Şelalesi-Tercan (Erzincan)', 'Konarlı Waterfall, Tercan (Erzincan)'],
    'ak.mn.okul': ['Fen-Edebiyat Fakültesi – EBYÜ (Erzincan)', 'Faculty of Arts and Sciences – EBYÜ (Erzincan)'],
    'ak.mn.agnene': ['Ağnene Traverten Alanı-Otlukbeli (Erzincan)', 'Ağnene Travertine Area, Otlukbeli (Erzincan)'],
    // Yayın başlıkları: resmî başlıklar (Crossref/DergiPark/AVESİS). EN: resmî İngilizce başlık varsa o;
    // yoksa köşeli parantez içinde çeviri (APA usulü). Türkçe büyük harf için toUpperCase kullanılmaz.
    'ak.pub.open': ['Makaleyi aç (DOI)', 'Open the article (DOI)'],
    'ak.pub.t1': ['Otlukbeli (Erzincan) Travertenlerinin Jeolojik-Kültürel Miras Açısından Önemi (Doğu Anadolu)',
                  'The Importance of the Otlukbeli (Erzincan) Travertines in Terms of Geological and Cultural Heritage (Eastern Anatolia)'],
    'ak.pub.t2': ['LandTrendr Algoritması ve Makine Öğrenme Kullanılarak Orman Tahribatı ve İyileşme Süreçlerinin Sınıflandırılması: Milas-Bodrum Örneği',
                  'Classification of Forest Disturbance and Recovery Dynamics Using the LandTrendr Algorithm and Machine Learning: A Case Study of Milas-Bodrum'],
    'ak.pub.t3': ['Comparison of Analytical Hierarchy Process (AHP) and Frequency Ratio (FR) Methods in Landslide Susceptibility Assessment: A Case Study in Kemah-Kömür Stream Basin, Erzincan',
                  'Comparison of Analytical Hierarchy Process (AHP) and Frequency Ratio (FR) Methods in Landslide Susceptibility Assessment: A Case Study in Kemah-Kömür Stream Basin, Erzincan'],
    'ak.pub.t4': ['Assessment of Potential Flood Magnitude in the Endek Stream Basin (Horasan-Erzurum) Using Unit Hydrographs',
                  'Assessment of Potential Flood Magnitude in the Endek Stream Basin (Horasan-Erzurum) Using Unit Hydrographs'],
    'ak.pub.t5': ['Analitik Hiyerarşi Süreci (AHS) Metodu İle Of İlçesi\'nde (Trabzon) Heyelan Risk Duyarlılığı Analizi',
                  'Landslide Risk Susceptibility Analysis in Of District (Trabzon) by Analytical Hierarchy Process (AHS) Method'],
    'ak.pub.t6': ['Trends of changing land use dynamics in the Terkos Lake basin between 1980 and 2023 and their impact on natural ecosystems',
                  'Trends of changing land use dynamics in the Terkos Lake basin between 1980 and 2023 and their impact on natural ecosystems'],
    'ak.pub.t7': ['Analitik Hiyerarşi Süreci (AHS) Metodu İle Behzat Deresi (Tokat) Havzası Taşkın Risk Analizi',
                  'Flood Risk Analysis of Behzat River (Tokat) Basin with Analytic Hierarchy Process (AHP) Method'],
    'ak.pub.t8': ['Burdur Havzası\'ndaki Göllerde Yaşanan Seviye Değişikliklerinin Coğrafi Bilgi Sistemleri (CBS) ve Uzaktan Algılama (UA) ile Tespiti',
                  'Detection of Level Changes in Lakes in Burdur Basin with Geographical Information Systems (GIS) and Remote Sensing (RS)'],
    // Projeler (ad: AVESİS; EN: cv.html ile uyumlu çeviri)
    'ak.proj.t1': ['Marmara Denizinin Güneyinde Bulunan Göl ve Sulak Alanlarda Mekansal Değişimin Coğrafi Bilgi Sistemleriyle Haritalandırılması ve Göllerdeki Ağır Metal Birikim Düzeylerinin Su ve Sediment Örneklerinde İncelenmesi',
                   'Mapping Spatial Change in the Lakes and Wetlands South of the Sea of Marmara with Geographic Information Systems and Examining Heavy-Metal Accumulation Levels in Water and Sediment Samples from the Lakes'],
    'ak.proj.m1': ['BAP Araştırma Projesi · Yürütücü: Şenol C.', 'BAP Research Project · PI: Şenol C.'],
    'ak.proj.t2': ['Konya-Beyşehir Yol Güzergahı Miryokefalon Savaş Yerinin Tespiti', 'Determination of the Myriokephalon Battle Site on the Konya–Beyşehir Route'],
    'ak.proj.m2': ['CB Strateji ve Bütçe Başkanlığı · Yürütücü: Çaycı A.', 'Presidency of Strategy and Budget · PI: Çaycı A.'],
    'ak.proj.t3': ['Erzincan Coğrafya Atlası', 'Erzincan Geography Atlas'],
    'ak.proj.m3': ['BAP Araştırma Projesi · Yürütücü: Akpınar E.', 'BAP Research Project · PI: Akpınar E.'],
    // Ana sayfa ve CV aynı ders adlarını kullanır. Ders kodları sıralamadan bağımsızdır.
    'ak.crs.1': ['Afet Yönetiminde Coğrafi Bilgi Sistemleri ve Uzaktan Algılama', 'GIS and Remote Sensing in Disaster Management'],
    'ak.crs.2': ['Uzaktan Algılama ve Coğrafi Bilgi Sistemleri', 'Remote Sensing and Geographic Information Systems'],
    'ak.crs.3': ['Havza Bazında Arazi Modellemesi ve Analizler', 'Basin-Scale Terrain Modelling and Analyses'],
    'ak.crs.4': ['Coğrafi Bilgi Sistemleri II', 'Geographic Information Systems II'],
    'ak.crs.5': ['Bilimsel Araştırma Yöntemleri ve Yayın Etiği', 'Scientific Research Methods and Publication Ethics'],
    'ak.crs.6': ['Coğrafi Bilgi Sistemleri 1', 'Geographic Information Systems 1'],
    'ak.crs.7': ['Coğrafi Bilgi Sistemleri 2', 'Geographic Information Systems 2'],
    'ak.crs.8': ['Coğrafi Bilgi Sisteminde Analizler', 'Analyses in Geographic Information Systems'],
    'ak.crs.9': ['Coğrafi Bilgi Sisteminde İleri Seviye Analiz', 'Advanced Analysis in Geographic Information Systems'],
    'ak.crs.10': ['Mekânsal İstatistik', 'Spatial Statistics'],
    'ak.crs.11': ['Kartografik Tasarım ve Görselleştirme', 'Cartographic Design and Visualization'],
    'ak.crs.12': ['Hidrografya', 'Hydrography'],
    'ak.crs.13': ['Toprak Coğrafyası', 'Soil Geography'],
    'ak.crs.17': ['Karst Jeomorfolojisi', 'Karst Geomorphology'],
    'ak.crs.19': ['Arazi Uygulamaları', 'Field Applications'],
    'ak.crs.20': ['Bilimsel Araştırma Yöntemleri', 'Scientific Research Methods'],
    'ak.crs.21': ['Mesleki Fotoğrafçılık', 'Professional Photography'],
    'ak.crs.22': ['Fotoğrafçılığa Giriş ve Fotoğrafçılık Uygulamaları', 'Introduction to Photography and Photography Practice'],
    'ak.crs.23': ['Mesleki Bilgisayar', 'Professional Computing'],
    'ak.crs.24': ['Mesleki Yabancı Dil', 'Professional Foreign Language'],
    // Tez danışmanlığı (EN: cv.html)
    'ak.th.t1': ['Analitik Hiyerarşi Süreci (AHS) Metodu ile Terme Havzası (Samsun) Taşkın Risk Analizi', 'Flood Risk Analysis of the Terme Basin (Samsun) Using the Analytic Hierarchy Process (AHP)'],
    'ak.th.m1': ['Yücel Ayvaz · 2025 · Yüksek lisans', 'Yücel Ayvaz · 2025 · MSc'],
    // İletişim + altbilgi
    'ak.con.officev': ['Erzincan Binali Yıldırım Üniversitesi · Fen-Edebiyat Fakültesi · Coğrafya Bölümü — CBS Anabilim Dalı · Erzincan, Türkiye',
                       'Erzincan Binali Yıldırım University · Faculty of Arts and Sciences · Department of Geography — Division of GIS · Erzincan, Türkiye'],
    'ak.con.ext': ['Dahili', 'ext.'],
    'ak.footer.tag': ['Akademik Portföy · Fotogrametri & 3B Modelleme', 'Academic Portfolio · Photogrammetry & 3D Modelling'],
    'ak.footer.legal': ['Tüm modeller ve görüntüler 5846 sayılı FSEK kapsamında korunur; indirme, ekran görüntüsü ve video kaydı yasaktır.', 'All models and images are protected under Turkish Law No. 5846; downloading, screenshots and screen recording are prohibited.'],
    // ===== ANA SAYFA — "Pafta" tasarımı (2026-11) =====
    'ak.nav.aria': ['Bölümler', 'Sections'],
    'ak.b.edu': ['Eğitim ve kurum', 'Education and affiliation'],
    'ak.up': ['Başa dön', 'Back to top'],
    'ak.sh.open': ['3B modeli aç', 'Open 3D model'],
    'ak.sh.prev': ['Önceki', 'Previous'],
    'ak.sh.next': ['Sonraki', 'Next'],
    // Kısa model adları (yükselti cetveli)
    // Dergi adları: resmî İngilizce adlar (yayinlar-en.js PUBS_EN_JRNL ile aynı kaynak; Crossref / DergiPark)
    'ak.j.tjb': ['Türkiye Jeoloji Bülteni', 'Geological Bulletin of Turkey'],
    'ak.j.ege': ['Ege Coğrafya Dergisi', 'Aegean Geographical Journal'],
    'ak.j.menba': ['Menba Kastamonu Üniversitesi Su Ürünleri Fakültesi Dergisi', 'Menba Kastamonu University Faculty of Fisheries Journal'],
    'ak.j.afet': ['Afet ve Risk Dergisi', 'Journal of Disaster and Risk'],
    'ak.j.erz': ['Erzincan Üniversitesi Sosyal Bilimler Enstitüsü Dergisi', 'Erzincan University Journal of Graduate School of Social Sciences'],
    'ak.j.dogu': ['Doğu Coğrafya Dergisi', 'Eastern Geographical Review'],
    'nav.portfolio.t': ['Ana sayfadaki arazi atlasına dön', 'Return to the terrain atlas on the home page'],
    // ===== YAYINLAR (yayinlar.html) =====
    'ya.h1': ['Yayınlar', 'Publications'],
    'ya.h.art': ['Makaleler', 'Journal articles'], 'ya.h.proc': ['Bildiriler', 'Conference proceedings'], 'ya.h.bk': ['Kitaplar', 'Books'], 'ya.h.book': ['Kitap bölümleri', 'Book chapters'], 'ya.h.phd': ['Doktora tezi', 'Doctoral dissertation'],
    // ===== BELGE SAYFALARI: ortak gezinme, 404 (doc2.*) =====
    'doc2.nav.aria': ['Ana gezinme', 'Main navigation'],
    'doc2.nav.home': ['Mehmet Akif Taş, ana sayfa', 'Mehmet Akif Taş, home page'],
    'doc2.nav.atlas': ['Atlas', 'Atlas'],
    'doc2.nav.pubs': ['Yayınlar', 'Publications'],
    'doc2.nav.res': ['Araştırmalar', 'Research'],
    'doc2.up': ['Başa dön', 'Back to top'],
    'doc2.404.t': ['Sayfa bulunamadı (404) — Mehmet Akif Taş', 'Page not found (404) — Mehmet Akif Taş'],
    'doc2.404.h': ['Bu sayfa bulunamadı', 'Page not found'],
    'doc2.404.p': ['Aradığınız sayfa taşınmış veya hiç var olmamış olabilir.', 'The page you are looking for may have been moved or may never have existed.'],
    'doc2.404.ana': ['Ana sayfaya dön', 'Back to the home page'],
    'doc2.404.atlas': ['Arazi atlasını keşfet', 'Explore the terrain atlas'],
    // ===== ANA SAYFA v2 (v2.*) — 2026-12-13 =====
    'v2.nav.atlas': ['Atlas', 'Atlas'],
    'v2.nav.res': ['Araştırmalar', 'Research'],
    'v2.menu.aria': ['Site menüsü', 'Site menu'],
    'v2.sahalar': ['Sahalar', 'Sites'],
    'v2.cografya': ['Coğrafya', 'Geography'],
    'v2.cumle': ['İHA fotogrametrisi ve coğrafi bilgi sistemleriyle yeryüzü şekillerini inceliyorum.', 'I study landforms with UAV photogrammetry and geographic information systems.'],
    'v2.kesfet': ['Arazi atlasını keşfet', 'Explore the terrain atlas'],
    'v2.kurum': ['Erzincan Binali Yıldırım Üniversitesi, Coğrafya Bölümü', 'Erzincan Binali Yıldırım University, Department of Geography'],
    'v2.denetim': ['Arazi görünümü', 'Terrain view'],
    'v2.isik': ['Işık yönü', 'Light direction'],
    'v2.tur': ['Işığı gezdir', 'Sweep light'],
    'v2.dur': ['Durdur', 'Stop'],
    'v2.cevir': ['Işığı çevir', 'Turn light'],
    'v2.isikla': ['Işıkla incele', 'Explore with light'],
    'v2.doku': ['Gerçek doku', 'Original texture'],
    'v2.izo': ['İzohips', 'Contours'],
    'v2.ust': ['Üstten bak', 'Top view'],
    'v2.egik': ['Eğik bak', 'Oblique view'],
    'v2.sifir': ['Başlangıç görünümü', 'Reset view'],
    'v2.kot': ['Seçili kot (m)', 'Selected elevation (m)'],
    'v2.kim.doku': ['{yer}, gerçek doku', '{yer}, original texture'],
    'v2.kim.kab': ['Kabartma, ışık temsilîdir', 'Relief, light is illustrative'],
    'v2.kim.izo': ['İzohips {a} m, ana çizgi {b} m', 'Contours {a} m, index {b} m'],
    'v2.kim.sec': ['Yüzeye tıklayın, kotu seçin', 'Click the surface to pick an elevation'],
    'v2.ses.kot': ['Seçili kot {k} metre', 'Selected elevation {k} metres'],
    'v2.yon.0': ['soldan', 'from the left'],
    'v2.yon.1': ['sol arkadan', 'from the back left'],
    'v2.yon.2': ['arkadan', 'from behind'],
    'v2.yon.3': ['sağ arkadan', 'from the back right'],
    'v2.yon.4': ['sağdan', 'from the right'],
    'v2.yon.5': ['sağ önden', 'from the front right'],
    'v2.yon.6': ['önden', 'from the front'],
    'v2.yon.7': ['sol önden', 'from the front left'],
    'v2.secili': ['Seçili sahalar', 'Selected sites'],
    'v2.d.model': ['3B model', '3D models'],
    'v2.d.yayin': ['yayın', 'publications'],
    'v2.d.proje': ['proje', 'projects'],
    'v2.secili.h2': ['Üç saha, üç yüzey biçimi', 'Three sites, three landforms'],
    'v2.secili.p': ['Traverten alanında bir göl, peribacaları ve jips karstında bir dolin gölü. Her biri insansız hava aracı fotoğraflarından üretilmiş, ölçülebilir bir üç boyutlu model.', 'A lake among travertines, fairy chimneys, and a doline lake in gypsum karst. Each is a measurable three-dimensional model built from drone photographs.'],
    'v2.incele': ['Sahayı incele', 'Explore this site'],
    'v2.son': ['Son baktığın', 'Last viewed'],
    'v2.atlas.h2': ['Arazi atlası', 'Terrain atlas'],
    'v2.atlas.p': ['On bir saha, çekim tarihine göre eskiden yeniye. Tarayıcıda döndürülür, yaklaşılır ve metre cinsinden ölçülür.', 'Eleven sites, ordered by capture date from oldest to newest. Rotate, zoom and measure them in metres, right in the browser.'],
    'v2.atlas.aria': ['Atlas görünümü', 'Atlas view'],
    'v2.g.pafta': ['Paftalar', 'Sheets'],
    'v2.g.liste': ['Liste', 'List'],
    'v2.g.cetvel': ['Yükselti', 'Elevation'],
    'v2.harita.p': ['Çerçeve, modelin kapladığı alandır. Yakın işaretler uzak bakışta tek sayıda toplanır. Altlığı sağ üstten değiştirebilirsiniz.', 'Each frame is the area a model covers. Nearby markers merge into a number when zoomed out. Change the basemap at the top right.'],
    'v2.harita.kume': ['{n} saha, yaklaş', '{n} sites, zoom in'],
    'v2.harita.yok': ['Harita yüklenemedi. Sahalar Liste görünümünde.', 'The map could not be loaded. The sites are in the List view.'],
    'v2.cetvel.p': ['Her modelin kapladığı yükselti aralığı, ortak eksende (m). Her dolu ya da boş bölme 100 metredir.', 'Elevation range covered by each model on a shared axis (m). Each filled or empty segment is 100 metres.'],
    'v2.cetvel.yok': ['Erzincan Stadyumu için yükseklik modeli yoktur.', 'There is no elevation model for Erzincan Stadium.'],
    'v2.l.saha': ['Saha', 'Site'],
    'v2.l.tarih': ['Çekim', 'Captured'],
    'v2.l.foto': ['Fotoğraf', 'Photos'],
    'v2.l.kot': ['Kot (m)', 'Elevation (m)'],
    'v2.yayin.h2': ['Seçili yayınlar', 'Selected publications'],
    'v2.yayin.p': ['Başlık, makalenin DOI kaydını açar.', 'Each title opens the DOI record of the article.'],
    'v2.h': ['h-indeksi · Google Scholar', 'h-index · Google Scholar'], 'v2.h.ad': ['h-indeksi', 'h-index'], 'v2.i10': ['i10-indeksi', 'i10-index'],
    'v2.profil.h2': ['Hakkımda', 'About me'],
    'v2.m.atlas': ['On bir sahanın paftaları, listesi ve yükselti aralıkları', 'Sheets, list and elevation ranges of eleven sites'],
    'v2.m.harita': ['Modellerin Erzincan ve Gümüşhane’deki konumları', 'Where the models are, in Erzincan and Gümüşhane'],
    'v2.m.yayin': ['Seçili makaleler ve bütün arşiv', 'Selected articles and the full archive'],
    'v2.m.atif': ['Kaynağı ve tarihiyle atıf göstergeleri', 'Citation indicators with source and date'],
    'v2.m.profil': ['Eğitim, çalışma alanları ve özgeçmiş', 'Education, research areas and CV'],
    'v2.m.proje': ['Katkı sunduğum araştırma projeleri', 'Research projects I have contributed to'],
    'v2.m.etkinlik': ['Erzincan’ın jeolojik ve kültürel mirası çalıştayı', 'Workshop on the geological and cultural heritage of Erzincan'],
    'v2.m.ders': ['Doktora, yüksek lisans ve lisans dersleri', 'Doctoral, master’s and undergraduate courses'],
    'v2.m.iletisim': ['Ofis, telefon ve e-posta', 'Office, phone and email'],
    'v2.sh.yok': ['Görsel yüklenemedi. Saha bilgileri ve 3B model kullanılabilir.', 'The image could not be loaded. Site details and the 3D model are still available.'],
    'v2.sh.kunye': ['Teknik künye', 'Technical details'],
    'v2.sh.veri': ['Veri seti', 'Dataset'],
    'v2.n.otlukbeli': ['Otlukbeli Gölü', 'Otlukbeli Lake'],
    'v2.y.otlukbeli': ['Otlukbeli · Erzincan', 'Otlukbeli · Erzincan'],
    'v2.c.otlukbeli': ['Göl ve çevresindeki travertenler.', 'The lake and the travertines around it.'],
    'v2.n.mezra': ['Mezra', 'Mezra'],
    'v2.y.mezra': ['Kemah · Erzincan', 'Kemah · Erzincan'],
    'v2.c.mezra': ['Açılışta eşyükselti haritası çizilen arazi.', 'The terrain whose contour map is drawn on the opening screen.'],
    'v2.n.buzul': ['Katır Buzul Gölleri', 'Katır Glacial Lakes'],
    'v2.y.buzul': ['Kemah · Erzincan', 'Kemah · Erzincan'],
    'v2.c.buzul': ['Yüksek irtifada buzul (sirk) gölleri ve çevresi.', 'High-altitude glacial (cirque) lakes and their surroundings.'],
    'v2.n.kemah': ['Peribacaları', 'Fairy Chimneys'],
    'v2.y.kemah': ['Kemah · Erzincan', 'Kemah · Erzincan'],
    'v2.c.kemah': ['Kemah peribacaları ve çevresi.', 'The Kemah fairy chimneys and their surroundings.'],
    'v2.n.polat': ['Polat Gölü', 'Polat Lake'],
    'v2.y.polat': ['İliç · Erzincan', 'İliç · Erzincan'],
    'v2.c.polat': ['Jips karstında bir dolin gölü ve çevresi.', 'A doline lake in gypsum karst and its surroundings.'],
    'v2.n.surek': ['Sürek Şelalesi', 'Sürek Waterfall'],
    'v2.y.surek': ['Kemah · Erzincan', 'Kemah · Erzincan'],
    'v2.c.surek': ['Şelale ve çevresindeki yamaçlar.', 'The waterfall and the slopes around it.'],
    'v2.n.stadyum': ['Erzincan Stadyumu', 'Erzincan Stadium'],
    'v2.y.stadyum': ['Erzincan', 'Erzincan'],
    'v2.c.stadyum': ['Stadyum ve çevresindeki mahalle.', 'The stadium and the neighbourhood around it.'],
    'v2.n.tomara': ['Tomara Şelalesi', 'Tomara Waterfall'],
    'v2.y.tomara': ['Şiran · Gümüşhane', 'Şiran · Gümüşhane'],
    'v2.c.tomara': ['Şelale ve çevresi.', 'The waterfall and its surroundings.'],
    'v2.n.konarli': ['Konarlı Şelalesi', 'Konarlı Waterfall'],
    'v2.y.konarli': ['Tercan · Erzincan', 'Tercan · Erzincan'],
    'v2.c.konarli': ['Şelale ve çevresi.', 'The waterfall and its surroundings.'],
    'v2.n.agnene': ['Ağnene Traverten Alanı', 'Ağnene Travertine Area'],
    'v2.y.agnene': ['Otlukbeli · Erzincan', 'Otlukbeli · Erzincan'],
    'v2.c.agnene': ['Otlukbeli Gölü yakınında güncel traverten oluşum alanı.', 'An active travertine formation area near Otlukbeli Lake.'],
    'v2.n.okul': ['Fen-Edebiyat Fakültesi', 'Faculty of Arts and Sciences'],
    'v2.y.okul': ['EBYÜ · Erzincan', 'EBYÜ · Erzincan'],
    'v2.c.okul': ['Erzincan Binali Yıldırım Üniversitesi fakülte binaları ve çevresi.', 'The faculty buildings of Erzincan Binali Yıldırım University and their surroundings.'],
    // ---- inc.: görüntüleyici inceleme arayüzü (inceleme.js, _viewer_template.html) ----
    'inc.mod': ['Çalışma biçimi', 'Mode'], 'inc.kesfet': ['Keşfet', 'Explore'], 'inc.olc': ['Ölç', 'Measure'], 'inc.katman': ['Katmanlar', 'Layers'], 'inc.yontem': ['Yöntem', 'Method'],
    'inc.bakis': ['Bakışlar', 'Views'], 'inc.bilgi': ['Bilgi', 'Information'], 'inc.secim': ['Seçim', 'Selection'], 'inc.sonuc': ['Ölçüm sonucu', 'Measurement result'], 'inc.kamera': ['Kamera', 'Camera'],
    'inc.tam': ['Tam ekran', 'Full screen'], 'inc.bas': ['Başlangıç görünümü', 'Reset view'], 'inc.ust': ['Üstten bak', 'Top view'], 'inc.egik': ['Eğik bak', 'Oblique view'],
    'inc.arti': ['Yakınlaş', 'Zoom in'], 'inc.eksi': ['Uzaklaş', 'Zoom out'], 'inc.sol': ['Sola döndür', 'Rotate left'], 'inc.sag': ['Sağa döndür', 'Rotate right'], 'inc.turdurdu': ['Tur durduruldu', 'Tour stopped'],
    'inc.tuval': ['3B arazi görünümü. Ok tuşları döndürür, Shift ile ok tuşları kaydırır, artı ve eksi yakınlaştırır. Ölçüm sırasında Enter ekranın ortasındaki noktayı seçer.', '3D terrain view. Arrow keys rotate, Shift plus arrow keys pan, plus and minus zoom. While measuring, Enter picks the point at the centre of the screen.'],
    'inc.klavye': ['Klavye', 'Keyboard'], 'inc.klavye.t': ['3B görünüm odaktayken ok tuşları döndürür, Shift ile kaydırır, artı ve eksi yakınlaştırır, Home başlangıç görünümüne döner. Ölçümde Enter ortadaki noktayı seçer, Geri silme tuşu son adımı geri alır. Nokta imi odaktayken ok tuşları noktayı bir hücre kaydırır, Delete siler. Esc hesabı durdurur ya da aracı kapatır.', 'With the 3D view focused, arrow keys rotate, Shift plus arrows pan, plus and minus zoom, and Home returns to the starting view. While measuring, Enter picks the centre point and Backspace undoes the last step. With a point marker focused, arrow keys move it by one cell and Delete removes it. Esc stops the calculation or closes the tool.'],
    'inc.webgl': ['3B görünüm bu tarayıcıda açılamadı. Üstteki harita sekmeleri çalışır.', 'The 3D view could not be opened in this browser. The map tabs above still work.'], 'inc.anasayfa': ['Mehmet Akif Taş, ana sayfa', 'Mehmet Akif Taş, home page'],
    'inc.a.mesafe': ['İki ya da daha çok nokta seçin: yatay uzaklık, işaretli kot farkı, eğim ve yüzey boyu', 'Pick two or more points: horizontal distance, signed height difference, slope and surface length'],
    'inc.a.profil': ['İki ya da daha çok nokta seçin: hat boyunca arazi kesiti', 'Pick two or more points: terrain cross-section along the line'],
    'inc.a.alan': ['Alanı çevreleyin: yatay alan, yüzey alanı ve oranı', 'Outline an area: horizontal area, surface area and their ratio'],
    'inc.a.hacim': ['Alanı çevreleyin: seçilen referans yüzeyinin üstünde ve altında kalan hacim', 'Outline an area: volume above and below the chosen reference surface'],
    'inc.a.rakim': ['Bir nokta seçin: kot, eğim ve bakı', 'Pick a point: elevation, slope and aspect'],
    'inc.a.temizle': ['Seçilen noktaları siler (geri alınabilir)', 'Clears the selected points (can be undone)'],
    'inc.o.geri': ['Geri al', 'Undo'], 'inc.o.ileri': ['Yinele', 'Redo'], 'inc.o.orta': ['Ortaya koy', 'Add centre'], 'inc.o.duzelt': ['Düzelt', 'Edit'], 'inc.o.bitir': ['Bitir', 'Finish'], 'inc.o.odak': ['Odaklan', 'Focus'],
    'inc.o.geri.t': ['Son adımı geri alır', 'Undoes the last step'], 'inc.o.ileri.t': ['Geri alınan adımı yineler', 'Redoes the undone step'], 'inc.o.orta.t': ['Ekranın ortasındaki artı işaretine nokta koyar', 'Places a point at the cross in the centre of the view'], 'inc.o.duzelt.t': ['Sıradaki noktayı seçer; ardından yeni yerine tıklayın. Noktalar sürüklenerek de taşınır.', 'Selects the next point; then click its new place. Points can also be dragged.'], 'inc.o.bitir.t': ['Seçimi tamamlar; alan ve hacim bundan sonra hesaplanır', 'Completes the selection; area and volume are then computed'], 'inc.o.odak.t': ['Kamerayı seçilen noktalara getirir', 'Moves the camera to the selected points'],
    'inc.yon.arac': ['Bir ölçüm aracı seçin.', 'Choose a measurement tool.'], 'inc.yon.rakim': ['Kotunu öğrenmek istediğiniz noktaya tıklayın.', 'Click the point whose elevation you need.'], 'inc.yon.hat0': ['Başlangıç noktasını (A) seçin.', 'Pick the start point (A).'], 'inc.yon.hat1': ['Bitiş noktasını (B) seçin.', 'Pick the end point (B).'], 'inc.yon.hatek': ['Hattı uzatmak için nokta ekleyin ya da bitirin.', 'Add points to extend the line, or finish.'], 'inc.yon.cokgen': ['Alanı çevreleyin: {n}. noktayı seçin.', 'Outline the area: pick point {n}.'], 'inc.yon.kapat': ['Köşe ekleyin ya da seçimi bitirin.', 'Add corners or finish the selection.'], 'inc.yon.bitti': ['Seçim tamam. Yeni bir noktaya tıklamak yeni ölçüm başlatır.', 'Selection complete. Clicking a new point starts a new measurement.'], 'inc.yon.duzelt': ['{n} noktasının yeni yerine tıklayın.', 'Click the new place for point {n}.'], 'inc.yon.ref': ['{n}. referans noktasını seçin.', 'Pick reference point {n}.'],
    'inc.bos': ['Burada yüzey yok; arazinin üstünde bir nokta seçin.', 'No surface here; pick a point on the terrain.'], 'inc.dugum': ['{n} noktası', 'Point {n}'],
    'inc.ref': ['Referans yüzeyi', 'Reference surface'], 'inc.ref.enalcak': ['En düşük sınır noktası', 'Lowest boundary point'], 'inc.ref.sabit': ['Sabit kot', 'Fixed elevation'], 'inc.ref.sinir': ['Sınıra uydurulan düzlem', 'Plane fitted to the boundary'], 'inc.ref.duzlem': ['Üç noktadan düzlem', 'Plane through three points'], 'inc.ref.kot': ['Referans kotu (m)', 'Reference elevation (m)'], 'inc.ref.sec': ['Üç referans noktası seç', 'Pick three reference points'], 'inc.ref.goster': ['Referans yüzeyini göster', 'Show the reference surface'],
    'inc.d.hesap': ['Hesaplanıyor', 'Calculating'], 'inc.d.hazir': ['Sonuç hazır', 'Result ready'], 'inc.d.kismi': ['Kısmi kapsam', 'Partial coverage'], 'inc.d.guvenilmez': ['Güvenilir sonuç üretilemedi', 'No reliable result'], 'inc.d.kaynak': ['Kaynak değişti', 'Source changed'], 'inc.d.iptal': ['İptal edildi', 'Cancelled'],
    'inc.hesapta': ['Yüzey taranıyor.', 'Scanning the surface.'], 'inc.iniyor': ['Analiz yüzeyi iniyor: {p}', 'Downloading the analysis surface: {p}'], 'inc.iptaledildi': ['Hesap durduruldu; sonuç üretilmedi.', 'The calculation was stopped; no result was produced.'],
    'inc.e.iptal': ['İptal', 'Cancel'], 'inc.e.yeniden': ['Yeniden hesapla', 'Recalculate'], 'inc.e.cevir': ['Yönü çevir', 'Reverse direction'], 'inc.e.ust': ['En üst yüzeyi yaklaşık ölç', 'Measure the top surface approximately'], 'inc.enust': ['en üst yüzey, yaklaşık', 'top surface, approximate'],
    'inc.yok': ['hesaplanamadı', 'not available'], 'inc.tanimsiz': ['tanımsız', 'undefined'], 'inc.yonsuz': ['kuzey yönü doğrulanmadı', 'north not verified'], 'inc.veriyok': ['veri yok', 'no data'], 'inc.yonler': ['K KD D GD G GB B KB', 'N NE E SE S SW W NW'],
    'inc.esas.dem': ['sayısal yükseklik yüzeyi, {h} m hücre', 'digital elevation surface, {h} m cell'], 'inc.esas.ag': ['görüntülenen ağ üzerinden yaklaşık ölçüm', 'approximate measurement on the displayed mesh'], 'inc.esas.yedek': ['görüntülenen ağ üzerinden yaklaşık ölçüm', 'approximate measurement on the displayed mesh'],
    'inc.k.yatay': ['A → {b} yatay uzaklık', 'A → {b} horizontal distance'], 'inc.k.yatayyol': ['A → {b} hat boyunca yatay uzunluk', 'A → {b} horizontal length along the line'], 'inc.k.netfark': ['A → {b} net kot farkı', 'A → {b} net height difference'], 'inc.k.alan': ['Çizilen sınırın yatay alanı', 'Horizontal area of the outline'], 'inc.k.ust': ['Referansın üstünde kalan hacim ({r})', 'Volume above the reference ({r})'], 'inc.k.bagil': ['Modelin en alçak noktasına göre bağıl yükseklik', 'Height relative to the lowest point of the model'],
    'inc.su.kiyi': ['Kıyı kotu: su yüzeyinin kotu güvenilmez, yerine kıyı çizgisinin ortanca kotu verilir', 'Shore elevation: heights on the water surface are unreliable, so the median shoreline elevation is given'], 'inc.su.aralik': ['Akarsu boyunca kıyı kotu aralığı; su yüzeyinin kotu güvenilmez', 'Range of bank elevations along the stream; heights on the water surface are unreliable'],
    'inc.s.su': ['Su kütlesi', 'Water body'], 'inc.s.gorunen': ['Tıklanan görünen yüzey', 'Clicked visible surface'], 'inc.s.egim': ['Eğim', 'Slope'], 'inc.s.baki': ['Bakı', 'Aspect'],
    'inc.s.uclar': ['Uçlar arası yatay uzaklık', 'Horizontal distance between ends'], 'inc.s.dusey': ['Kot farkı, A → {b}', 'Height difference, A → {b}'], 'inc.s.dogru': ['3B doğru uzunluğu', 'Straight 3D length'], 'inc.s.dogruyol': ['3B kırık çizgi uzunluğu', '3D polyline length'], 'inc.s.yuzeyboyu': ['Yüzey boyunca uzunluk', 'Length along the surface'], 'inc.s.ortegim': ['Ortalama eğim', 'Mean slope'], 'inc.s.ortegimyol': ['Hat boyunca ortalama eğim', 'Mean slope along the line'], 'inc.s.azimut': ['Azimut', 'Azimuth'], 'inc.s.azimutuc': ['Azimut, uçlar arası', 'Azimuth between ends'],
    'inc.s.uzunluk': ['Hat uzunluğu', 'Line length'], 'inc.s.min': ['En düşük kot', 'Lowest elevation'], 'inc.s.maks': ['En yüksek kot', 'Highest elevation'], 'inc.s.minb': ['En düşük bağıl yükseklik', 'Lowest relative height'], 'inc.s.maksb': ['En yüksek bağıl yükseklik', 'Highest relative height'], 'inc.s.cikis': ['Toplam çıkış', 'Total ascent'], 'inc.s.inis': ['Toplam iniş', 'Total descent'],
    'inc.s.hektar': ['Hektar', 'Hectares'], 'inc.s.gecerli': ['Verisi olan yatay alan', 'Horizontal area with data'], 'inc.s.yuzey': ['Yüzey alanı', 'Surface area'], 'inc.s.oran': ['Yüzey alanı oranı', 'Surface area ratio'], 'inc.s.kapsama': ['Kapsama', 'Coverage'],
    'inc.s.alt': ['Referansın altındaki hacim', 'Volume below the reference'], 'inc.s.net': ['Net (üst − alt)', 'Net (above − below)'], 'inc.s.taban': ['Geçerli taban alanı', 'Valid base area'], 'inc.s.enust': ['Referansın en çok üstü', 'Greatest height above'], 'inc.s.enalt': ['Referansın en çok altı', 'Greatest depth below'], 'inc.s.refkot': ['Referans kotu', 'Reference elevation'], 'inc.s.refegim': ['Referans düzleminin eğimi', 'Slope of the reference plane'], 'inc.s.refrms': ['Sınır noktalarının düzlemden sapması (RMS)', 'Deviation of boundary points from the plane (RMS)'],
    'inc.u.su': ['Su yüzeyi; kot güvenilmez, kot farkı hesaba katılmaz.', 'Water surface; its height is unreliable and is not used.'], 'inc.u.yok': ['Bu noktada analiz yüzeyinde veri yok.', 'The analysis surface has no data at this point.'], 'inc.u.supheli': ['Veri kenarı ya da ara değerlenmiş yüzey; kot zayıf.', 'Data edge or interpolated surface; the elevation is weak.'], 'inc.u.fark': ['Görünen yüzey {g}, analiz yüzeyi {a}. Fark çatı, ağaç, duvar ya da dik yüzeyden gelebilir.', 'Visible surface {g}, analysis surface {a}. A roof, tree, wall or steep face can cause the difference.'],
    'inc.u.bosluk': ['Hattın {g} kadarında veri var; en uzun boşluk {b}. Boşluk üzerinden toplam yapılmadı.', 'Data exist along {g} of the line; the longest gap is {b}. Nothing is summed across gaps.'], 'inc.u.suhat': ['Hat su yüzeyinden geçiyor. Suyun kotu güvenilmez olduğundan o bölüm kesite, çıkışa ve inişe katılmadı (grafikte mavi).', 'The line crosses water. Heights there are unreliable, so that part is left out of the section, ascent and descent (blue in the chart).'], 'inc.suda': ['su', 'water'], 'inc.u.suphelihat': ['Hattın yaklaşık {p} kadarı veri kenarında ya da ara değerlenmiş yüzeyde (sarı şerit).', 'About {p} of the line lies on data edges or interpolated surface (yellow strip).'],
    'inc.u.kapsama': ['Seçimin {p} kadarında veri var; sonuç yalnız o bölüme aittir.', 'Data exist in {p} of the selection; the result covers only that part.'], 'inc.u.sualan': ['Seçimin {p} kadarı su yüzeyi; yüzey alanı orada anlamlı değildir.', '{p} of the selection is water; surface area is not meaningful there.'], 'inc.u.suhacim': ['Seçimin {p} kadarı su yüzeyi. Su altı ölçülmediği ve suyun kotu güvenilmez olduğu için bu bölüm hacme ve referansa katılmadı.', '{p} of the selection is water. The bed was not surveyed and heights on water are unreliable, so this part is excluded from the volume and the reference.'], 'inc.u.refuzak': ['Referans düzlemi, seçimin köşelerinde yüzeyin kot aralığının çok dışına çıkıyor. Referans noktalarını seçime yaklaştırın ya da birbirinden uzaklaştırın.', 'At the corners of the selection the reference plane lies far outside the elevation range of the surface. Move the reference points closer to the selection or further apart.'], 'inc.u.suphelialan': ['Seçimin {p} kadarı veri kenarı ya da ara değerlenmiş yüzey.', '{p} of the selection is data edge or interpolated surface.'],
    'inc.u.ustuste': ['Seçimin {p} kadarında üst üste yüzey var (saçak, çatı, cephe).', 'Surfaces overlap in {p} of the selection (eaves, roofs, facades).'], 'inc.u.ust': ['En üst yüzey, yaklaşık: çatı ve ağaç üstü dâhil, {a} aralıklı ızgara.', 'Top surface, approximate: roofs and tree tops included, {a} grid spacing.'],
    'inc.u.ag': ['Bu sahada sayısal yükseklik modeli yok. Sonuç seçili model kalitesine bağlıdır.', 'This site has no digital elevation model. The result depends on the chosen model quality.'], 'inc.u.yedek': ['Analiz yüzeyi açılamadı, sonuç seçili model kalitesine bağlıdır. {r}', 'The analysis surface could not be opened, so the result depends on the chosen model quality. {r}'], 'inc.u.gzip': ['Bu tarayıcı analiz yüzeyini açamıyor (DecompressionStream yok); sonuç seçili model kalitesine bağlıdır. Tarayıcıyı güncellemek sorunu çözer.', 'This browser cannot open the analysis surface (no DecompressionStream), so the result depends on the chosen model quality. Updating the browser fixes this.'],
    'inc.u.uyumsuz': ['Analiz yüzeyi bu modelden farklı bir yükseklik düzeltmesiyle üretilmiş, bu yüzden kullanılmadı; sonuç seçili model kalitesine bağlıdır.', 'The analysis surface was produced with a different height correction than this model and was not used; the result depends on the chosen model quality.'],
    'inc.n.az-nokta': ['Alan için en az üç ayrı nokta gerekir.', 'At least three distinct points are needed.'], 'inc.n.yinelenen': ['İki nokta aynı yerde. Birini taşıyın.', 'Two points coincide. Move one of them.'], 'inc.n.sifir-alan': ['Noktalar tek doğru üzerinde; alan oluşmuyor.', 'The points lie on one line; they enclose no area.'], 'inc.n.kendini-kesiyor': ['Sınır kendini kesiyor. Noktaları sırayla, çevreyi dolaşarak yerleştirin.', 'The outline crosses itself. Place the points in order around the edge.'], 'inc.n.veri-yok': ['Seçilen yerde yüzey verisi yok.', 'There is no surface data in the selection.'], 'inc.n.ust-uste': ['Seçimde üst üste yüzeyler var; tek bir arazi yüzeyi sonucu verilemez.', 'The selection contains overlapping surfaces; a single terrain result cannot be given.'], 'inc.n.referans-yok': ['Referans kotunu girin.', 'Enter the reference elevation.'], 'inc.n.referans-dogrusal': ['Referans noktaları bir düzlem tanımlamıyor: aynı doğru üzerindeler ya da kotları yok.', 'The reference points do not define a plane: they are collinear or have no elevation.'], 'inc.n.referans-dar': ['Referans noktaları neredeyse aynı doğru üzerinde; küçük bir kot hatası düzlemi dikleştirir. Noktalardan birini hattın dışına taşıyın.', 'The reference points are almost on one line, so a small height error tilts the plane steeply. Move one of them off the line.'], 'inc.n.su': ['Seçimin çoğu su yüzeyi; hacim verilemez. Kara yüzeyini çevreleyin.', 'Most of the selection is water; a volume cannot be given. Outline land instead.'], 'inc.n.referans-veri-yok': ['Sınır noktalarında kot yok; başka bir referans seçin.', 'The boundary points have no elevation; choose another reference.'], 'inc.n.nokta-yok': ['Bu noktada analiz yüzeyinin kotu yok.', 'The analysis surface has no elevation here.'], 'inc.n.yuzey-yok': ['Ölçülecek yüzey henüz yüklenmedi.', 'The surface to measure is not loaded yet.'], 'inc.n.hesap-hatasi': ['Hesap tamamlanamadı. Seçimi küçültüp yeniden deneyin.', 'The calculation could not be completed. Try again with a smaller selection.'], 'inc.n.kaynak-degisti': ['Model kalitesi değişti. Önceki sonuç başka bir yüzeye aitti; yeniden hesaplayın.', 'The model quality changed. The previous result belonged to another surface; recalculate.'],
    'inc.netyok': ['Uçlardan birinde veri yok; net fark verilemez.', 'One end has no data; the net difference cannot be given.'], 'inc.nasil': ['Nasıl hesaplandı?', 'How was this calculated?'], 'inc.tablo': ['Tablo', 'Table'],
    'inc.h.surum': ['Yüzey sürümü', 'Surface version'], 'inc.h.yontem': ['Yöntem', 'Method'], 'inc.h.ornek': ['Örnek aralığı', 'Sample spacing'], 'inc.h.cikisinis': ['Çıkış ve iniş', 'Ascent and descent'], 'inc.h.dusey': ['Düşey referans', 'Vertical reference'], 'inc.h.nmad': ['Düzeltmenin yayılımı', 'Spread after correction'], 'inc.h.sinir': ['Sınırlar', 'Limitations'],
    'inc.y.demsurum': ['{t} tarihli analiz ızgarası. Model kalitesi sonucu değiştirmez.', 'Analysis grid dated {t}. Model quality does not change the result.'], 'inc.y.agsurum': ['Görüntülenen model, kalite: {k}. Kalite değişirse sonuç da değişebilir.', 'Displayed model, quality: {k}. The result may change with quality.'],
    'inc.y.rakim': ['Kot, ızgara üçgenleri üzerinde doğrusal ara değerle okunur. Eğim ve bakı 3×3 komşulukta Horn yöntemiyle hesaplanır; bakı yamacın baktığı yöndür.', 'Elevation is read by linear interpolation on the grid triangles. Slope and aspect use the Horn method in a 3×3 window; aspect is the downslope direction.'], 'inc.y.rakimag': ['Kot, tıklanan üçgenin düzleminden okunur.', 'Height is read from the plane of the clicked triangle.'],
    'inc.y.mesafe': ['Yatay uzaklık √(Δx² + Δz²), kot farkı son nokta eksi ilk nokta, 3B uzunluk √(yatay² + fark²). Eğim = kot farkı / yatay uzaklık; ikiden çok noktalı hatta payda, hat boyunca toplanan yatay uzunluktur. Yüzey boyu, hattın yüzey üçgenleriyle kesişimlerinden toplanır; en kısa yol değildir.', 'Horizontal distance √(Δx² + Δz²), height difference last minus first point, 3D length √(horizontal² + difference²). Slope = height difference / horizontal distance; for a line with more than two points the divisor is the horizontal length summed along the line. Surface length is summed where the line crosses the surface triangles; it is not the shortest path.'],
    'inc.y.profil': ['Kesit, hattın yüzey üçgenleriyle gerçek kesişimlerinden kurulur. En düşük ve en yüksek değer bu kesişimlerdendir; grafikteki eksen payı sonuçlara girmez.', 'The section is built from the actual crossings of the line with the surface triangles. The minimum and maximum come from these crossings; axis padding in the chart does not enter the results.'],
    'inc.y.ornek': ['Düzenli örnekler {a} aralıklıdır; yüzeyin kırıldığı her yer ayrıca eklenir.', 'Regular samples are {a} apart; every break of the surface is added as well.'], 'inc.y.cikis': ['Süzgeç ya da eşik uygulanmadı; yüzey pürüzü bu toplamları büyütür.', 'No filter or threshold is applied; surface roughness increases these totals.'],
    'inc.y.alan': ['Sınırdaki üçgenler çizilen sınırda kesilir; yalnız içeride kalan parçaların alanı toplanır. Oran = yüzey alanı / verisi olan yatay alan; hücre boyutuna duyarlıdır.', 'Boundary triangles are cut at the outline and only the parts inside are summed. Ratio = surface area / horizontal area with data; it depends on cell size.'], 'inc.y.hacim': ['Yüzey sınırda ve referansla kesiştiği hatta bölünür; her parçanın hacmi yatay alanı ile köşe farklarının ortalamasının çarpımıdır. Üst ve alt ayrı toplanır. Su hücreleri hacme, su üstündeki köşeler referansa katılmaz. Kazı ya da dolgu hesabı değildir.', 'The surface is split at the outline and where it meets the reference; each part contributes its horizontal area times the mean corner difference. Parts above and below are summed separately. Water cells are left out of the volume and corners on water out of the reference. This is not a cut-and-fill estimate.'],
    'inc.y.dusey': ['Deniz seviyesine göre yükseklik (EGM2008), Copernicus GLO-30 yüzeyine çakıştırıldı.', 'Height above sea level (EGM2008), aligned to the Copernicus GLO-30 surface.'], 'inc.y.bagil': ['Deniz seviyesine bağlı kot yok; yükseklikler modelin en alçak noktasına göredir.', 'No sea-level reference; heights are relative to the lowest point of the model.'], 'inc.y.nmad': ['Düzeltme sonrası referans farklarının NMAD değeri {n} m. Bu bir hata payı ya da güven aralığı değildir.', 'NMAD of the differences from the reference after correction: {n} m. This is not an error bound or a confidence interval.'],
    'inc.y.sinir': ['Fotogrametrik yüzeydir: ağaç, yapı ve yol dolgusu dâhildir, çıplak zemin değildir. Bağımsız yer kontrol noktası yoktur.', 'Photogrammetric surface: trees, buildings and road fills are included; it is not bare ground. There are no independent ground control points.'], 'inc.y.agsinir': ['Sadeleştirilmiş üçgen ağ ölçülür; cephe, saçak ve bitki dâhildir. Bağımsız yer kontrol noktası yoktur.', 'A simplified triangle mesh is measured; facades, eaves and vegetation are included. There are no independent ground control points.'],
    'inc.g.aria': ['Arazi kesiti: uzunluk {l}, en düşük {a}, en yüksek {b}', 'Terrain section: length {l}, lowest {a}, highest {b}'], 'inc.g.im': ['İşaretçi {n}', 'Marker {n}'], 'inc.g.yok': ['konmadı', 'not set'], 'inc.g.yonerge': ['Grafikte gezinin; tıklayınca ikinci işaretçi konur.', 'Move over the chart; click to set the second marker.'], 'inc.g.ara': ['arası {d}, fark {h}, eğim {e}', 'apart {d}, difference {h}, slope {e}'], 'inc.g.abarti': ['Düşey abartı {k}×', 'Vertical exaggeration {k}×'],
    'inc.t.d': ['Uzaklık', 'Distance'], 'inc.t.h': ['Kot', 'Elevation'], 'inc.t.y': ['Bağıl yükseklik', 'Relative height'], 'inc.t.e': ['Eğim', 'Slope'],
    'inc.gun.cekim': ['Çekim tarihi', 'Survey date'], 'inc.gun.mart': ['Mart ekinoksu', 'March equinox'], 'inc.gun.haziran': ['Haziran gündönümü', 'June solstice'], 'inc.gun.eylul': ['Eylül ekinoksu', 'September equinox'], 'inc.gun.aralik': ['Aralık gündönümü', 'December solstice'], 'inc.gun.saat': ['Saha saati', 'Local time at the site'], 'inc.gun.geri': ['Yarım saat geri', 'Half an hour back'], 'inc.gun.ileri': ['Yarım saat ileri', 'Half an hour forward'], 'inc.gun.gecersiz': ['Geçerli bir tarih girin.', 'Enter a valid date.'],
    'inc.gun.yuk': ['Güneş yüksekliği', 'Solar elevation'], 'inc.gun.az': ['Azimut', 'Azimuth'], 'inc.gun.dilim': ['Saat dilimi', 'Time zone'], 'inc.gun.isik': ['Doğrudan ışık', 'Direct light'], 'inc.gun.ustte': ['açık', 'on'], 'inc.gun.altta': ['kapalı, güneş ufkun altında', 'off, sun below the horizon'],
    'inc.gun.not': ['Konum ve saatten hesaplanan geometrik güneş konumu; atmosfer kırılması yoktur. Model alanının dışındaki yükseltilerin gölgesi eksik olabilir.', 'Geometric sun position from location and time, without atmospheric refraction. Shadows of terrain outside the model area may be missing.'], 'inc.gun.temsili': ['Temsili aydınlatma: bu modelin kuzey yönü doğrulanmadı, gölge yönleri gerçek yönü göstermeyebilir.', 'Illustrative lighting: the north direction of this model is not verified, so shadow directions may not be real.'],
    'inc.urun': ['Başka görünümde aç', 'Open in another view'], 'inc.urun.orto': ['Ölçekli hava görüntüsü; renkler kaynaktaki gibidir', 'Scaled aerial image; colours as in the source'], 'inc.urun.dem': ['Yükselti rengi ve gölgeli kabartma; düzeltilmiş yüzeyden görüntü', 'Elevation colours with shaded relief; image from the corrected surface'], 'inc.urun.egim': ['Derece sınıfları, analiz yüzeyinden', 'Slope classes in degrees, from the analysis surface'], 'inc.urun.baki': ['Yamacın baktığı yön; eğimi 2° altında olan yer düz sayılır', 'Downslope direction; areas below 2° count as flat'], 'inc.urun.izo': ['DEM görseli üstünde durağan eğriler', 'Static contours on the DEM image'], 'inc.urun.kars': ['Ortofoto ile seçilen harita katmanı, kaydırmalı', 'Orthophoto against a chosen map layer, with a slider'], 'inc.urun.splat': ['Görsel sahne; ölçüm için kullanılmaz', 'Visual scene; not used for measurement'],
    'inc.kayit': ['Ölçüme esas yüzey', 'Surface used for measurement'], 'inc.kayit.ag': ['Bu sahada sayısal yükseklik modeli yok. Ölçümler görüntülenen üçgen ağ üzerinden yaklaşıktır; yükseklikler bağıldır.', 'This site has no digital elevation model. Measurements on the displayed triangle mesh are approximate and heights are relative.'], 'inc.kayit.bekle': ['Analiz yüzeyinin kaydı yükleniyor.', 'Loading the record of the analysis surface.'], 'inc.kayit.hata': ['Analiz yüzeyi açılamadı; ölçümler görüntülenen üçgen ağ üzerinden yaklaşıktır.', 'The analysis surface could not be opened; measurements on the displayed mesh are approximate.'],
    'inc.kayit.urun': ['Kaynak', 'Source'], 'inc.kayit.hucre': ['Hücre', 'Cell'], 'inc.kayit.uretim': ['Üretim', 'Produced'], 'inc.kayit.gecerli': ['Geçerli alan', 'Valid area'], 'inc.kayit.su': ['Su (kot güvenilmez)', 'Water (heights unreliable)'], 'inc.kayit.supheli': ['Kenar ya da ara değer', 'Edge or interpolated'], 'inc.kayit.onayli': ['Onaylı yükselti aralığı', 'Verified elevation range'], 'inc.kayit.duzeltme': ['Düşey düzeltme', 'Vertical correction'], 'inc.kayit.duzlem': ['Copernicus GLO-30 ile farka uydurulan eğik düzlem eklendi', 'Tilted plane fitted to the difference from Copernicus GLO-30 was added'], 'inc.kayit.sabit': ['Copernicus GLO-30 ile farkın sabit kayması eklendi', 'Constant offset from Copernicus GLO-30 was added'], 'inc.kayit.kontrol': ['Bağımsız yer kontrol noktası olmadığı için mutlak doğruluk bildirilmez.', 'Absolute accuracy is not reported because there are no independent ground control points.'],
    'inc.hesap': ['Hesaplar nasıl yapılır', 'How results are calculated'], 'inc.hesap.1': ['Nokta, ekranda görünen yüzeyden seçilir; kotu ölçüme esas yüzeyden okunur. İkisi belirgin farklıysa ikisi de yazılır.', 'A point is picked on the visible surface and its elevation is read from the measurement surface. If they differ clearly, both are given.'], 'inc.hesap.2': ['Alan ve hacimde yüzey, çizilen sınırda gerçekten kesilir. Kesitte eksik veri boşluk olarak kalır.', 'For area and volume the surface is cut exactly at the outline. Missing data in a section stays a gap.'], 'inc.hesap.3': ['Her sonucun altında yöntemi, yüzey sürümü ve sınırları yazar. Veri olmayan yer sıfır sayılmaz.', 'Each result states its method, surface version and limitations. Missing data is never counted as zero.'],
    'inc.bag': ['Yayın ve veri', 'Publications and data'], 'inc.atif': ['Modele atıf', 'Cite this model'],
    // izohipsler (inc.i), kesitle bağı (inc.kes), 2B harita (inc.h.*, inc.z)
    'inc.i': ['İzohipsler', 'Contours'], 'inc.i.t': ['Eşyükselti eğrileri: aynı kottaki yerleri birleştirir, analiz ızgarasından üretilir', 'Lines joining places of equal elevation, generated from the analysis grid'], 'inc.i.goster': ['Göster', 'Show'], 'inc.i.gizle': ['Gizle', 'Hide'], 'inc.i.ac.t': ['İzohipsleri 3B modelde ve 2B haritada gösterir ya da gizler', 'Shows or hides contours on the 3D model and the 2D map'],
    'inc.i.hazirlaniyor': ['Analiz yüzeyi hazırlanıyor…', 'Preparing the analysis surface…'], 'inc.i.yok': ['Etkileşimli izohipsler ve saha katmanları açılamadı. {r} DEM sekmesindeki durağan izohips görseli çalışır.', 'Interactive contours and site layers could not be opened. {r} The static contour image in the DEM tab still works.'],
    'inc.i.kot': ['Kot seç', 'Choose elevation'], 'inc.i.alt': ['Alttaki eğri', 'Contour below'], 'inc.i.ust': ['Üstteki eğri', 'Contour above'], 'inc.i.gor': ['Görünen eğriler', 'Visible contours'], 'inc.i.gsecili': ['Yalnız seçili', 'Selected only'], 'inc.i.gana': ['Ana eğriler', 'Index contours'], 'inc.i.gtum': ['Tüm eğriler', 'All contours'],
    'inc.i.parca': ['Eğri parçası', 'Contour part'], 'inc.i.pg': ['Önceki parça', 'Previous part'], 'inc.i.pi': ['Sonraki parça', 'Next part'], 'inc.i.bos': ['Bu kotta eğri yok.', 'There is no contour at this elevation.'], 'inc.i.tek': ['Bu kotta tek parça var.', 'One part at this elevation.'], 'inc.i.cok': ['Bu kotta {n} ayrı parça var, {k} tanesi kapalı.', '{n} separate parts at this elevation, {k} of them closed.'], 'inc.i.cok0': ['Bu kotta {n} ayrı parça var; kapalı eğri yok.', '{n} separate parts at this elevation; none is closed.'],
    'inc.i.parcak': ['Seçili parça {u}, kapalı eğri.', 'The selected part is {u} long and closed.'], 'inc.i.parcaa': ['Seçili parça {u}; veri ya da su sınırında kesiliyor.', 'The selected part is {u} long and ends at the data or water edge.'], 'inc.i.seyrek': ['Bu uzaklıkta ara eğriler gizlendi; yaklaşınca görünür.', 'Intermediate contours are hidden at this distance; zoom in to see them.'],
    'inc.i.kesit': ['Kesit çiz', 'Draw section'], 'inc.i.buradan': ['Buradan kesit', 'Section from here'], 'inc.i.kesit.t': ['Profil aracını açar; seçili kot kesitte çizgi ve kesişim olarak görünür', 'Opens the profile tool; the chosen elevation appears as a line with its crossings'], 'inc.i.gez': ['Eğriyi gezdir', 'Sweep contour'], 'inc.i.gez.t': ['Seçili eğriyi aşağıdan yukarı, eğri eğri ilerletir; durdurunca o kotta kalır', 'Moves the chosen contour upwards level by level; stops at the current elevation'], 'inc.i.dur': ['Durdur', 'Stop'],
    'inc.i.kusak': ['İki kot arası', 'Between two elevations'], 'inc.i.kalt': ['Alt kot (m)', 'Lower (m)'], 'inc.i.kust': ['Üst kot (m)', 'Upper (m)'], 'inc.i.kusakac': ['Kuşağı göster', 'Show band'], 'inc.i.kusakkapat': ['Kuşağı kaldır', 'Remove band'], 'inc.i.karalik': ['Yükselti kuşağı', 'Elevation band'], 'inc.i.kyatay': ['Yatay alan', 'Horizontal area'], 'inc.i.kyuzey': ['Yüzey alanı', 'Surface area'],
    'inc.i.kusaknot': ['Yalnız bu iki kot arasında kalan yüzeydir; su düzeyi ya da taşkın anlamı taşımaz. Su alanları hesaba katılmaz.', 'Only the surface between these two elevations; it does not represent a water level or flooding. Water areas are excluded.'],
    'inc.i.ayar': ['Görünüm ayarları', 'Display settings'], 'inc.i.etiket': ['Kot etiketleri', 'Elevation labels'], 'inc.i.saydam': ['Saydamlık', 'Transparency'], 'inc.i.sifir': ['Eğrileri sıfırla', 'Reset contours'], 'inc.i.aralik': ['Eğri aralığı {a} m, ana eğri {b} m, kotlar deniz seviyesinden. Seçilebilir aralık {x} – {y}; eğri setinde olmayan kot yüzeyden ayrıca hesaplanır.', 'Contour interval {a} m, index contour {b} m, heights above sea level. Selectable range {x} – {y}; an elevation outside the set is computed from the surface.'],
    'inc.i.soru': ['Bu yükseklikte hangi sırtlar birbirinden ayrılıyor?', 'Which ridges separate at this elevation?'], 'inc.i.yanit': ['Kotu yükseltin: tek eğri iki halkaya bölündüğünde aradaki boyun o kotun altında kalmıştır. Veri sınırında kesilen eğri de ayrı parça sayılır.', 'Raise the elevation: when one contour splits into two rings, the saddle between them lies below that elevation. A contour cut by the data edge also counts as a separate part.'],
    'inc.kes': ['Kesişimler', 'Crossings'], 'inc.kes.geri': ['Önceki kesişim', 'Previous crossing'], 'inc.kes.ileri': ['Sonraki kesişim', 'Next crossing'], 'inc.kes.sec': ['{k}: kesişim {i} / {n}, başlangıçtan {d}', '{k}: crossing {i} / {n}, {d} from the start'], 'inc.kes.say': ['{k} kotu kesiti {n} yerde kesiyor', 'Crossings of {k} in this section: {n}'], 'inc.kes.yok': ['{k} kotu bu kesitte geçmiyor', 'The section does not cross {k}'], 'inc.kes.disi': ['{k} kotu kesitin kot aralığı dışında', '{k} is outside the elevation range of the section'],
    'inc.kes.yakin': ['İşaretçi {n}: örneğin kotu {h}, en yakın izohips {k} (fark {f}).', 'Marker {n}: sample elevation {h}, nearest contour {k} (difference {f}).'], 'inc.kes.yakala': ['En yakın izohipse yakala', 'Snap to nearest contour'], 'inc.e.izo': ['İzohipslerle eşle', 'Link with contours'],
    'inc.h.ad': ['2B harita', '2D map'], 'inc.h.t': ['2B harita: aynı yüzeyden gölgeli kabartma ve eğriler', '2D map: shaded relief and contours from the same surface'], 'inc.h.gor': ['Harita görünümü', 'Map view'], 'inc.h.tum': ['Bütün saha', 'Whole site'], 'inc.h.kapat': ['Haritayı kapat', 'Close map'], 'inc.h.tuval': ['2B harita. Ok tuşları kaydırır, artı ve eksi yakınlaştırır, Enter ortadaki yeri seçer.', '2D map. Arrow keys pan, plus and minus zoom, Enter selects the centre.'],
    'inc.z.golge': ['Haritada gölge', 'Map shading'], 'inc.z.tek': ['Tek yönlü (kuzeybatı, 45°)', 'Single light (northwest, 45°)'], 'inc.z.cok': ['Çok yönlü (dört yön)', 'Multidirectional (four lights)'], 'inc.z.yok': ['Gölgesiz', 'No shading'], 'inc.z.renk': ['Haritada yükselti rengi', 'Elevation colours on the map'], 'inc.z.sifir': ['Haritayı sıfırla', 'Reset map'],
    // saha katmanları (inc.l, inc.lk kısa açıklama, inc.par parametre adı) ve Polat su düzeyi senaryosu (inc.gol)
    'inc.l': ['Bu sahada incele', 'Explore at this site'], 'inc.l.egim': ['Eğim sınıfları', 'Slope classes'], 'inc.l.baki': ['Bakı', 'Aspect'], 'inc.l.sure': ['{s} sa {d} dk', '{s} h {d} min'], 'inc.l.dk': ['dk', 'min'], 'inc.l.goz': ['Bakış noktası', 'Viewpoint'], 'inc.l.gozgit': ['Bakış noktasına git', 'Go to viewpoint'], 'inc.l.yontem': ['Yöntem ve sınırlar', 'Method and limits'], 'inc.l.doku': ['Özgün dokuya dön', 'Back to original texture'], 'inc.l.kapat': ['Katmanı kapat', 'Close layer'],
    'inc.l.sinifsec': ['Bir sınıfa basınca yalnız o sınıf kalır; yeniden basınca hepsi döner.', 'Press a class to keep only that class; press again to show all.'], 'inc.l.kesik': ['veri sınırında kesiliyor', 'cut by the data edge'], 'inc.l.duzkural': ['Eğimi {e}° altında kalan yer düz sayılır; bu, projenin kuralıdır. Tam yatay yüzeyin bakısı tanımsızdır.', 'Places with slope below {e}° count as flat; this is a project rule. Aspect is undefined on a level surface.'],
    'inc.l.burada': ['Tıklanan yer', 'Clicked place'], 'inc.l.ikitarih': ['İki tarihi yan yana karşılaştır', 'Compare the two dates side by side'], 'inc.l.bolucu': ['Bölücü konumu', 'Divider position'], 'inc.l.ort': ['ortalama {s}', 'mean {s}'],
    'inc.l.akistikla': ['Bir akış yoluna tıklayın: yalnız ona su veren üst alan boyanır.', 'Click a flow path: only the area draining to it is shaded.'], 'inc.l.ustalan': ['Üst katkı alanı', 'Contributing area'], 'inc.l.dizin': ['Strahler dizini', 'Strahler order'], 'inc.l.katki': ['Katkı alanı', 'Catchment'], 'inc.l.eksik': ['eksik; veri sınırında kesiliyor', 'incomplete; cut by the data edge'], 'inc.l.tam': ['bütünüyle model içinde', 'entirely inside the model'],
    'inc.l.cukursec': ['{n} aday, derinden sığa', '{n} candidates, deepest first'], 'inc.l.cukurbos': ['Bir çukur seçin', 'Choose a depression'], 'inc.l.cukurad': ['No. {n}: {d} derin, {a}', 'No. {n}: {d} deep, {a}'], 'inc.l.cukurno': ['Çukur {n}', 'Depression {n}'], 'inc.l.derinlik': ['Eşiğe kadar derinlik', 'Depth to spill level'], 'inc.l.calan': ['Eşikteki alan', 'Area at spill level'], 'inc.l.taban': ['Taban kotu', 'Floor elevation'], 'inc.l.supay': ['Su payı', 'Water share'], 'inc.l.esikegri': ['Eşik eğrisi', 'Spill contour'],
    'inc.l.pencere': ['Düşümün arandığı yatay pencere', 'Horizontal window for the drop'], 'inc.l.dusum': ['En büyük düşüm', 'Largest drop'], 'inc.l.hamdusum': ['Uyum yapılmamış düşüm', 'Drop without fitting'], 'inc.l.yeri': ['Hat başından uzaklık', 'Distance from line start'], 'inc.l.ustalt': ['Üst → alt kot', 'Upper → lower elevation'], 'inc.l.selale': ['Bu değer şelalenin yüksekliği değildir; seçilen pencere boyunca yüzey kotundaki düşümdür.', 'This is not the height of the waterfall; it is the drop of the surface over the chosen window.'], 'inc.l.git': ['Bu kesime git', 'Go to this reach'], 'inc.l.basamakno': ['{p} m pencere', '{p} m window'],
    'inc.l.hatfark': ['Hat başından sonuna kot farkı', 'Height difference from start to end'], 'inc.l.yukari': ['yukarı uç', 'upstream'], 'inc.l.asagi': ['aşağı uç', 'downstream'],
    'inc.lk.gol': ['Su düzeyi yükselirse nereler kaplanır?', 'What would be covered if the water rose?'], 'inc.lk.hat': ['Yatak boyunca kesit ve basamaklar', 'Section and steps along the bed'], 'inc.lk.akis': ['Hangi yüzeyler aynı kola su verir?', 'Which surfaces drain to the same path?'], 'inc.lk.geomorfon': ['Sırt, yamaç, vadi: biçime göre on sınıf', 'Ridge, slope, valley: ten form classes'], 'inc.lk.havza': ['Aynı çıkışa su veren alanlar', 'Areas draining to the same outlet'], 'inc.lk.cukur': ['Kapalı çukur adayları, derinlik ve eşik', 'Closed-depression candidates, depth and spill level'],
    'inc.lk.svf': ['Gökyüzünün ne kadarı görünüyor?', 'How much of the sky is visible?'], 'inc.lk.yerelrolyef': ['Çevresine göre yüksek ve alçak yerler', 'Places higher or lower than their surroundings'], 'inc.lk.puruzluluk': ['Yüzey yönü ne kadar değişken?', 'How variable is the surface orientation?'], 'inc.lk.gunes_haz': ['Yaz gündönümünde doğrudan güneş kaç saat?', 'Hours of direct sun at the summer solstice'], 'inc.lk.gunes_ara': ['Kış gündönümünde doğrudan güneş kaç saat?', 'Hours of direct sun at the winter solstice'], 'inc.lk.gorunurluk': ['Seçilmiş bakış noktasından görünen yüzey', 'Surface visible from a chosen viewpoint'], 'inc.lk.ortu': ['Ortofoto renginden bitki ve açık yüzey', 'Vegetation and open surface from image colour'],
    'inc.lk.egim': ['Derece sınıfları ve alan payları', 'Degree classes and area shares'], 'inc.lk.baki': ['Yamacın baktığı yön ve alan payları', 'Direction the slope faces and area shares'], 'inc.lk.sinif': ['Sınıflı katman', 'Classified layer'], 'inc.lk.deger': ['Sürekli değer katmanı', 'Continuous layer'],
    'inc.gol.duzey': ['Su düzeyi', 'Water level'], 'inc.gol.eksi': ['Düzeyi düşür', 'Lower the level'], 'inc.gol.arti': ['Düzeyi yükselt', 'Raise the level'], 'inc.gol.mevcut': ['Çekim günündeki su', 'Water on the survey day'], 'inc.gol.yeni': ['Yeni kaplanan kara', 'Newly covered land'], 'inc.gol.belirsiz': ['Belirsiz: kenar ya da ara değerlenmiş yüzey', 'Uncertain: edge or interpolated surface'], 'inc.gol.esik': ['Taşma eşiği', 'Spill level'], 'inc.gol.git': ['Eşiğin yerine git', 'Go to the spill point'], 'inc.gol.cevre': ['Düzeyi eşiğe getir', 'Set to spill level'],
    'inc.gol.artis': ['Çekim gününe göre artış', 'Rise above survey-day level'], 'inc.gol.alan': ['Su alanı', 'Water area'], 'inc.gol.yenialan': ['Yeni kaplanan kara', 'Newly covered land'], 'inc.gol.ekkara': ['Yeni kaplanan karada ek su hacmi', 'Added volume over new land'], 'inc.gol.eksu': ['Eski su yüzeyinin üstünde ek hacim', 'Added volume above the old surface'], 'inc.gol.batimetri': ['Su altı topoğrafyası yok: gölün toplam hacmi, derinliği ve çekim günündeki düzeyin altı hesaplanamaz. Senaryodur, taşkın tahmini değildir.', 'There is no bathymetry: total volume, depth and levels below the survey-day level cannot be computed. This is a scenario, not a flood forecast.'],
    'inc.gol.esikte': ['Su taşma eşiğinde ({k}). Buradan sonra su çanaktan çıkar; daha yüksek düzey hesaplanmadı.', 'The water is at the spill level ({k}). Beyond it water leaves the basin; higher levels were not computed.'], 'inc.gol.esige': ['Taşma eşiğine {f} var (eşik {k}).', '{f} below the spill level ({k}).'],
    'inc.par.yon': ['Yön sayısı', 'Directions'], 'inc.par.aramaUzakligi_m': ['Arama uzaklığı', 'Search distance'], 'inc.par.atlananYakinCevre_m': ['Atlanan yakın çevre', 'Skipped inner distance'], 'inc.par.duzlukAcisi_derece': ['Düzlük açısı', 'Flatness angle'], 'inc.par.hucre_m': ['Hücre', 'Cell'], 'inc.par.yontem': ['Akış yöntemi', 'Flow method'], 'inc.par.katkiAlaniEsigi_m2': ['Katkı alanı eşiği', 'Contributing-area threshold'], 'inc.par.toplamUzunluk_km': ['Toplam uzunluk', 'Total length'], 'inc.par.eksikKatkiliUzunluk_km': ['Eksik katkılı uzunluk', 'Length with incomplete area'], 'inc.par.enAzAlan_m2': ['En az alan', 'Minimum area'], 'inc.par.enAzDerinlik_m': ['En az derinlik', 'Minimum depth'], 'inc.par.kenarPayi_m': ['Kenar payı', 'Edge margin'], 'inc.par.adet': ['Aday sayısı', 'Candidates'],
    'inc.par.yaricap_m': ['Pencere yarıçapı', 'Window radius'], 'inc.par.gun': ['Gün', 'Day'], 'inc.par.adim_dk': ['Zaman adımı', 'Time step'], 'inc.par.saatDilimi': ['Saat dilimi', 'Time zone'], 'inc.par.ortalama_dk': ['Ortalama süre', 'Mean duration'], 'inc.par.ortanca_dk': ['Ortanca süre', 'Median duration'], 'inc.par.engelsizUfuk_dk': ['Engelsiz ufukta süre', 'Duration with a clear horizon'], 'inc.par.hicGunesAlmayan_yuzde': ['Hiç güneş almayan alan', 'Area without direct sun'], 'inc.par.gozYuksekligi_m': ['Göz yüksekliği', 'Eye height'], 'inc.par.hedefYuksekligi_m': ['Hedef yüksekliği', 'Target height'], 'inc.par.enUzakGorunen_m': ['En uzak görünen yer', 'Farthest visible place'], 'inc.par.gorunen_ha': ['Görünen alan', 'Visible area'],
    'inc.par.enAzPay_yuzde': ['Gösterim için en az pay', 'Minimum share shown'], 'inc.par.gosterilen_yuzde': ['Gösterilen alan payı', 'Share shown'], 'inc.par.tamAramaliHucre_yuzde': ['Araması kesilmeyen hücre payı', 'Cells with a full search'], 'inc.par.uzunluk_m': ['Hat uzunluğu', 'Line length'], 'inc.par.suAlani_m2': ['Çekim günündeki su alanı', 'Water area on the survey day'], 'inc.par.gozlemTarihi': ['Gözlem tarihi', 'Observation date'], 'inc.par.referansKot': ['Çekim günündeki su kotu', 'Water level on the survey day'], 'inc.par.dogruluk': ['Genel doğruluk', 'Overall accuracy'], 'inc.par.dogrulukv': ['{p} ({n} nokta)', '{p} ({n} points)'],
    // morfometri özeti (inc.m) ve yöntem listesi
    'inc.m': ['Morfometri özeti', 'Morphometry summary'], 'inc.m.dagilim': ['Yükselti dağılımı', 'Elevation distribution'], 'inc.m.daria': ['Yükselti dağılımı: alt çeyrek {a}, ortanca {b}, üst çeyrek {c}', 'Elevation distribution: lower quartile {a}, median {b}, upper quartile {c}'], 'inc.m.ceyrek': ['Orta yarı (çeyrekler arası)', 'Middle half (interquartile)'], 'inc.m.ortanca': ['Ortanca kot', 'Median elevation'], 'inc.m.ortalama': ['Ortalama kot', 'Mean elevation'], 'inc.m.hipso': ['Hipsometrik integral', 'Hypsometric integral'], 'inc.m.alan': ['Eğimi hesaplanan alan', 'Area with computed slope'], 'inc.m.baria': ['Bakı gülü; değerler yandaki listede', 'Aspect rose; values in the adjacent list'], 'inc.m.duz': ['Düz', 'Flat'], 'inc.m.gul': ['Gülde dilimin alanı payla orantılıdır; eğimi {e}° altındaki yerler düz sayılır.', 'Petal area is proportional to the share; places with slope below {e}° count as flat.'],
    'inc.y': ['Araç ve katman yöntemleri', 'Tool and layer methods'], 'inc.y.ortak': ['Aşağıdaki araç ve katmanların ortak yüzeyi: {u}, çekim {c}, analiz ızgarası {t}, {h} m hücre, düşey referans {d}.', 'Common surface of the tools and layers below: {u}, survey {c}, analysis grid {t}, {h} m cell, vertical reference {d}.'],
    'inc.y.izohips': ['Eğriler ızgara hücrelerinin merkezleri arasında doğrusal ara değerle (marching squares) bulunur; eyer hücresinde dört köşenin ortalaması bağlantıyı belirler. Seviyeler {t} m tabanından {a} m aralıkla, her beşincisi ana eğri ({b} m). Yumuşatma yoktur; veri boşluğunda ve suda eğri kesilir.', 'Contours are found by linear interpolation between cell centres (marching squares); at a saddle cell the mean of the four corners decides the connection. Levels start at {t} m with a {a} m interval; every fifth is an index contour ({b} m). No smoothing; contours stop at data gaps and water.'],
    'inc.y.izocizim': ['3B ve 2B aynı eğri geometrisini kullanır. 3B\'de çizgi, yüzeyle çakışmasın diye yalnız görüntüde kameraya doğru binde dört kaydırılır; kot değişmez. Kesit yüzey üçgenlerinden kurulduğu için kesişim, hücre içinde eğriden hücrenin kesri kadar ayrılabilir.', '3D and 2D use the same contour geometry. In 3D the line is shifted towards the camera by 0.4% on screen only, to avoid flicker with the surface; the elevation is unchanged. The section is built from surface triangles, so a crossing may differ from the contour by a fraction of a cell.'],
    'inc.y.kusak': ['Yüzey üçgenleri iki kotta gerçekten bölünür ve arada kalan parçaların yatay ve yüzey alanı toplanır.', 'Surface triangles are actually split at the two elevations, and the horizontal and surface areas of the parts between them are summed.'],
    // DEM ve Karşılaştır sekmeleri (inc.d2)
    'inc.d2.tikla': ['Haritada bir yere tıklayın: kot, eğim ve bakı.', 'Click a place on the map: elevation, slope and aspect.'], 'inc.d2.bekle': ['Analiz yüzeyi iniyor…', 'Downloading the analysis surface…'], 'inc.d2.yok': ['Analiz yüzeyi açılamadı; nokta sorgusu kapalı.', 'The analysis surface could not be opened; point queries are off.'], 'inc.d2.yuzey': ['Yüzey', 'Surface'], 'inc.d2.sinif': ['Bakı sınıfı', 'Aspect class'],
    'inc.d2.yuzde': ['Yüzde olarak göster', 'Show as percent'], 'inc.d2.derece': ['Derece olarak göster', 'Show in degrees'], 'inc.d2.sinir': ['Alt sınır sınıfa dâhildir. Yüzde eğim = 100 × tan(açı).', 'The lower limit belongs to the class. Percent slope = 100 × tan(angle).'], 'inc.d2.pay': ['Renkler ve paylar {h} m hücreli analiz yüzeyindendir; su, veri kenarı ve eksik komşulu hücre koyu gri bırakılır.', 'Colours and shares come from the {h} m analysis surface; water, data edges and cells with a missing neighbour are dark grey.'],
    'inc.d2.cekim': ['Çekim', 'Survey'], 'inc.d2.cevir': ['Taraf değiştir', 'Swap sides'], 'inc.d2.cevir.t': ['Sol ve sağ görünümü yer değiştirir', 'Swaps the left and right views'], 'inc.d2.sor': ['Nokta sorgula', 'Query point'], 'inc.d2.sor.t': ['Açıkken tıklanan yerin kotunu, eğimini ve bakısını verir', 'When on, a click gives the elevation, slope and aspect'], 'inc.d2.saydam': ['Saydamlık', 'Transparency'],
    'inc.d2.hizasiz': ['Bu sahada ortofoto ile sayısal yüzeyin kapsamı farklı; aynı noktayı iki katmanda sorgulama kapalı.', 'At this site the orthophoto and the numeric surface cover different extents, so querying one point in both layers is off.'],
    // çalışma kartı (gen_viewers.js YETENEK.calisma; metinler orada iki dillidir)
    'inc.c': ['Çalışma ve kaynak', 'Study and source'], 'inc.c.incele': ['Bu sahada neyi inceleyebilirim?', 'What can I explore at this site?'], 'inc.c.guven': ['Sonuç ne kadar güvenilir?', 'How reliable is the result?'], 'inc.c.ornek': ['Örnek kesiti aç', 'Open the example section'],
    // ---- /inc. ----
  };

  function pickLang() {
    const u = new URLSearchParams(location.search).get('lang');
    if (u === 'en' || u === 'tr') { try { localStorage.setItem('lang', u); } catch (e) {} return u; }
    try { const s = localStorage.getItem('lang'); if (s === 'en' || s === 'tr') return s; } catch (e) {}
    return 'tr';
  }
  let lang = pickLang();
  const idx = () => (lang === 'en' ? 1 : 0);
  function tr(key, vars) {
    const e = DICT[key]; let s = e ? (e[idx()] ?? e[0]) : key;
    if (vars) for (const k in vars) s = s.split('{' + k + '}').join(vars[k]);
    return s;
  }
  window.T = tr;
  window.getLang = () => lang;

  function applyStatic(root) {
    const r = root || document;
    r.querySelectorAll('[data-i18n]').forEach(el => { const v = DICT[el.getAttribute('data-i18n')]; if (v) el.textContent = v[idx()] ?? v[0]; });
    r.querySelectorAll('[data-i18n-title]').forEach(el => { const v = DICT[el.getAttribute('data-i18n-title')]; if (v) el.title = v[idx()] ?? v[0]; });
    r.querySelectorAll('[data-i18n-ph]').forEach(el => { const v = DICT[el.getAttribute('data-i18n-ph')]; if (v) el.placeholder = v[idx()] ?? v[0]; });
    r.querySelectorAll('[data-i18n-aria]').forEach(el => { const v = DICT[el.getAttribute('data-i18n-aria')]; if (v) el.setAttribute('aria-label', v[idx()] ?? v[0]); });
    r.querySelectorAll('[data-i18n-alt]').forEach(el => { const v = DICT[el.getAttribute('data-i18n-alt')]; if (v) el.setAttribute('alt', v[idx()] ?? v[0]); });
  }
  // Yeni eklenen data-i18n'leri, URL'ye ?lang eklemeden ve langchange tetiklemeden uygular.
  window.applyI18n = applyStatic;

  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }

  // Dil düğmesi bir kez kurulur, dil değişince YERİNDE güncellenir: basılan düğme yok edilmediği için klavye odağı
  // kaybolmaz (kılavuz `html`). En az 24 px dokunma hedefi; grup adı ekran okuyucuya "Dil" diye okunur.
  // Renkler sayfadan gelir: --ls-on-bg/--ls-on-fg (seçili), --ls-bg/--ls-fg (diğer). Tanımsızsa nötr koyu/açık.
  let switchBtns = null;
  function buildSwitch() {
    let host = document.getElementById('lang-switch');
    if (!host) { host = document.createElement('div'); host.id = 'lang-switch'; host.style.cssText = 'position:fixed;top:8px;right:10px;z-index:9999'; document.body.appendChild(host); }
    if (!document.getElementById('ls-css')) {
      const st = document.createElement('style'); st.id = 'ls-css';
      st.textContent = '#lang-switch{display:inline-flex;border:1px solid var(--ls-line,rgba(128,128,128,.45));border-radius:var(--ls-radius,0);overflow:hidden}'
        + '#lang-switch button{min-block-size:26px;min-inline-size:34px;padding:6px 10px;border:0;margin:0;cursor:pointer;font:inherit;font-weight:500;font-size:.72rem;line-height:1;letter-spacing:.06em;'
        + 'background:var(--ls-bg,transparent);color:var(--ls-fg,#9aa3af)}'
        + '#lang-switch button[aria-pressed="true"]{background:var(--ls-on-bg,#ECE9E1);color:var(--ls-on-fg,#121413)}';
      document.head.appendChild(st);
    }
    if (!switchBtns || !host.contains(switchBtns[0])) {
      clear(host);
      host.setAttribute('role', 'group');
      switchBtns = ['tr', 'en'].map(L => {
        const b = document.createElement('button'); b.type = 'button'; b.textContent = L.toUpperCase(); b.lang = L;
        b.setAttribute('aria-label', L === 'tr' ? 'Türkçe' : 'English');
        b.onclick = () => setLang(L);
        host.appendChild(b);
        return b;
      });
    }
    host.setAttribute('aria-label', lang === 'en' ? 'Language' : 'Dil');
    switchBtns.forEach(b => b.setAttribute('aria-pressed', b.lang === lang ? 'true' : 'false'));
  }

  function setLang(L) {
    if (L !== 'tr' && L !== 'en') return;
    lang = L; try { localStorage.setItem('lang', L); } catch (e) {}
    document.documentElement.lang = L;
    // Varsayılan dil (tr) için adres temiz kalır (?lang=tr eklenmez); EN paylaşılabilir olsun diye ?lang=en.
    try {
      const url = new URL(location.href);
      if (L === 'en') url.searchParams.set('lang', 'en'); else url.searchParams.delete('lang');
      if (url.href !== location.href) history.replaceState(history.state, '', url);
    } catch (e) {}
    applyStatic(); buildSwitch();
    window.dispatchEvent(new CustomEvent('langchange', { detail: { lang: L } }));
  }
  window.setLang = setLang;

  function init() { document.documentElement.lang = lang; applyStatic(); buildSwitch(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
