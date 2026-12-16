/* surek-3d ziyaret sayacı (istemci tarafı).
   KIRILMAZ: her şey try/catch + fetch().catch() ile sarılı; sayaç sunucusu
   dur/hata verse bile sayfa asla bloklanmaz/kırılmaz (ateşle-unut beacon).

   1) Vuruş: oturumda sayfa başına BİR kez gönderilir (yenilemede şişmez).
   2) Gösterim: sayfada #visitor-counter varsa /stats'tan toplam + bugünü doldurur. */
(function () {
  "use strict";
  var EP = "https://surek-counter.tas-mehmet-akif.workers.dev";

  // Yerel geliştirme/test adreslerinden (file://, localhost, 127.x, [::1], *.localhost, *.test,
  // özel ağ IP'leri) halka açık sayaca vuruş GÖNDERİLMEZ; gösterim (/stats) yine çalışır.
  function isLocalHost() {
    try {
      if (location.protocol === "file:") return true;
      var h = (location.hostname || "").toLowerCase().replace(/^\[|\]$/g, "");
      if (!h) return true;
      return h === "localhost" || h === "::1" || h === "0.0.0.0" ||
        /^127\./.test(h) || /\.localhost$/.test(h) || /\.test$/.test(h) ||
        /^10\./.test(h) || /^192\.168\./.test(h) || /^172\.(1[6-9]|2\d|3[01])\./.test(h);
    } catch (e) { return true; }
  }

  function kaynak() {
    try {
      var h = new URL(document.referrer).hostname.toLowerCase();
      if (h === location.hostname) return "internal";
      if (/(^|\.)(google|bing|duckduckgo|yandex|yahoo)\./.test(h)) return "search";
      if (/(^|\.)(instagram|facebook|linkedin|x|t|twitter|youtube|reddit)\.(com|co)$/.test(h)) return "social";
      return "external";
    } catch (_) { return "direct"; }
  }

  // 1) Vuruş (beacon) — oturumda sayfa başına bir kez
  try {
    var p = (location.pathname || "/").replace(/index\.html$/, "") || "/";
    var key = "vc_hit:" + p;
    if (!isLocalHost() && !sessionStorage.getItem(key)) {
      sessionStorage.setItem(key, "1");
      fetch(EP + "/hit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path: p, source: kaynak() }),
        keepalive: true,
        priority: "low",        // analitik: sayfanın kendi isteklerinin önüne geçmesin
      }).catch(function () {});
    }
  } catch (e) { /* sessizce yut — sayaç hiçbir zaman sayfayı bozmaz */ }

  // Yalnızca izin verilen sayaç adları gider. Konum, adres ve ölçüm değeri gönderilmez.
  try {
    if (!isLocalHost() && /^(www\.)?mehmetakiftas\.com$/.test(location.hostname) &&
        navigator.globalPrivacyControl !== true && navigator.doNotTrack !== "1") {
      var model = location.pathname.split("/")[1].replace(/\.html$/, "");
      function bildir(kind, value) {
        try {
          fetch(EP + "/event", {method:"POST",keepalive:true,priority:"low",referrerPolicy:"no-referrer",
            headers:{"Content-Type":"application/json"},
            body:JSON.stringify(kind==="pulse"?{kind:"pulse"}:{kind:kind,model:model,value:value||0})}).catch(function(){});
        }catch(_){}
      }
      function pulse(){if(document.visibilityState==="visible") bildir("pulse");}
      pulse();
      setInterval(pulse,120000);
      document.addEventListener("visibilitychange",pulse);
      var durum=document.getElementById("model-status");
      if(durum && /^(agnene|buzul|kemah|konarli|mezra|okul|otlukbeli|polat|stadyum|surek|tomara)$/.test(model)){
        var bitti=false, sure=0, etkin=0, gonderildi=false;
        function gorunurluk(){
          var t=performance.now();
          if(etkin) sure+=t-etkin;
          etkin=document.visibilityState==="visible"?t:0;
        }
        function sonuc(){
          if(bitti)return;
          var renk=durum.style.backgroundColor.replace(/\s/g,"");
          if(renk.indexOf("rgba(22,54,31,")===0){
            bitti=true;bildir("ready",Math.min(3600000,Math.round(performance.now())));
            gorunurluk();document.addEventListener("visibilitychange",gorunurluk);
            window.addEventListener("pagehide",function(){
              if(gonderildi)return;gonderildi=true;gorunurluk();
              bildir("duration",Math.min(3600000,Math.round(sure)));
            });
          }else if(renk.indexOf("rgba(70,26,26,")===0){bitti=true;bildir("error");}
        }
        var iz=new MutationObserver(function(){sonuc();if(bitti)iz.disconnect();});
        iz.observe(durum,{attributes:true,attributeFilter:["style"]});sonuc();
        var adlar={"tab-ortho":"ortho","tab-dem2d":"dem","tab-splat":"splat","tab-compare":"compare",
          "t-measure":"distance","t-area":"area","t-profile":"profile","i-kesit":"profile",
          "t-izo":"contour","i-ac":"contour","cite-bib":"cite","cite-ris":"cite"};
        document.addEventListener("click",function(e){
          var el=e.target.closest && e.target.closest("button");if(!el || el.disabled)return;
          var a=adlar[el.id] || (el.dataset.ac||"").split(":")[0];
          if(a==="dem2d")a="dem";
          if(["ortho","dem","splat","compare","distance","area","profile","contour","cite"].includes(a))bildir(a);
        },true);
      }
    }
  }catch(_){}

  // 2) Gösterim — yalnız bu sayfada #visitor-counter varsa
  function fillCounter() {
    try {
      var box = document.getElementById("visitor-counter");
      if (!box) return;
      fetch(EP + "/stats", { priority: "low" })
        .then(function (r) { return r.json(); })
        .then(function (d) {
          if (!d) return;
          var lang = (window.getLang && window.getLang()) || "tr";
          var loc = lang === "en" ? "en-US" : "tr-TR";
          var t = document.getElementById("vc-total");
          var y = document.getElementById("vc-today");
          if (t) t.textContent = Number(d.total || 0).toLocaleString(loc);
          if (y) y.textContent = Number(d.today || 0).toLocaleString(loc);
          box.removeAttribute("hidden");
        })
        .catch(function () { /* sunucu yoksa gösterimi gizli bırak */ });
    } catch (e) {}
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", fillCounter);
  } else {
    fillCounter();
  }
  // Dil değişince sayıları yeni yerel biçimle güncelle (TR/EN ayracı)
  try { window.addEventListener("langchange", fillCounter); } catch (e) {}
})();
