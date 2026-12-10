/* ---- lv-onboarding-auth-js ---- */
(function(){
  "use strict";
  var KEY="levromart_onboarding_completed", mem=false;
  function $(id){return document.getElementById(id);}
  function isDone(){
    try{ if(localStorage.getItem(KEY)==="true") return true; }catch(e){}
    try{ if(sessionStorage.getItem(KEY)==="true") return true; }catch(e){}
    return mem;
  }
  function setDone(){
    mem=true;
    try{ localStorage.setItem(KEY,"true"); }catch(e){}
    try{ sessionStorage.setItem(KEY,"true"); }catch(e){}
  }

  /* ---------- Onboarding carousel ---------- */
  var root=$("lvOnb"), track=$("lvOnbTrack"), vp=$("lvOnbViewport");
  if(!root||!track||!vp) return;
  var slides=[].slice.call(root.querySelectorAll(".lv-slide"));
  var dots=[].slice.call(root.querySelectorAll(".lv-dot"));
  var nextBtn=$("lvOnbNext"), nextLbl=$("lvOnbNextLabel"), skipBtn=$("lvOnbSkip");
  var N=slides.length, idx=0;
  /* iOS Safari: 100vh includes the collapsing toolbars, so pin the screen to the real visible height */
  function fitH(){ var h=(window.visualViewport&&window.visualViewport.height)||window.innerHeight; if(h) root.style.setProperty("--lv-vh",Math.round(h)+"px"); }
  fitH(); window.addEventListener("resize",fitH); window.addEventListener("orientationchange",function(){setTimeout(fitH,250);});
  if(window.visualViewport) window.visualViewport.addEventListener("resize",fitH);

  function render(){
    track.style.transform="translate3d("+(-idx*100)+"%,0,0)";
    slides.forEach(function(s,i){s.classList.toggle("on",i===idx);s.setAttribute("aria-hidden",i===idx?"false":"true");});
    dots.forEach(function(d,i){d.setAttribute("aria-selected",i===idx?"true":"false");});
    nextLbl.textContent=idx===N-1?"Get Started":"Continue";
    skipBtn.classList.toggle("gone",idx===N-1);
    skipBtn.tabIndex=idx===N-1?-1:0;
  }
  function openAuth(){
    var m=$("loginModal");
    if(m&&!m.classList.contains("hidden")) return;
    if(typeof showLogin==="function") showLogin();
  }
  function showOnb(){
    root.hidden=false;
    document.documentElement.classList.add("lv-lock");
    render();
    try{ root.focus({preventScroll:true}); }catch(e){}
  }
  function hideOnb(){
    root.hidden=true;
    document.documentElement.classList.remove("lv-lock");
  }
  function finish(){ setDone(); hideOnb(); openAuth(); }
  function go(i){
    if(i>=N){ finish(); return; }
    idx=Math.max(0,i); render();
  }
  nextBtn.addEventListener("click",function(){go(idx+1);});
  skipBtn.addEventListener("click",finish);
  dots.forEach(function(d,i){d.addEventListener("click",function(){go(i);});});
  document.addEventListener("keydown",function(e){
    if(root.hidden) return;
    if(e.key==="ArrowRight") go(idx+1);
    else if(e.key==="ArrowLeft") go(idx-1);
  });

  /* swipe: light pointer-events drag, no scroll listeners */
  var sx=0, sy=0, dx=0, dragging=false, locked=false, down=false;
  vp.addEventListener("pointerdown",function(e){
    if(e.pointerType==="mouse"&&e.button!==0) return;
    down=true; dragging=false; locked=false; sx=e.clientX; sy=e.clientY; dx=0;
  });
  vp.addEventListener("pointermove",function(e){
    if(!down) return;
    var mx=e.clientX-sx, my=e.clientY-sy;
    if(!dragging&&!locked){
      if(Math.abs(my)>Math.abs(mx)&&Math.abs(my)>10){locked=true;return;}
      if(Math.abs(mx)>8){dragging=true; track.style.setProperty("transition","none","important"); try{vp.setPointerCapture(e.pointerId);}catch(_){}}
    }
    if(dragging){
      dx=mx;
      if((idx===0&&dx>0)||(idx===N-1&&dx<0)) dx*=.35;
      track.style.transform="translate3d(calc("+(-idx*100)+"% + "+dx+"px),0,0)";
    }
  });
  function endDrag(){
    if(!down) return; down=false;
    if(dragging){
      track.style.removeProperty("transition");
      var w=vp.clientWidth||1, th=Math.min(60,w*.18);
      if(dx<-th) go(idx+1); else if(dx>th) go(idx-1); else render();
    }
    dragging=false;
  }
  vp.addEventListener("pointerup",endDrag);
  vp.addEventListener("pointercancel",endDrag);

  /* ---------- Auth state hook (called from the app's existing onAuthStateChange) ---------- */
  window.__lvOnAuthChange=function(ev,sess){
    if(sess&&sess.user&&(ev==="SIGNED_IN"||ev==="INITIAL_SESSION"||ev==="TOKEN_REFRESHED")){
      setDone();
      if(!root.hidden) hideOnb();
    }
  };

  /* ---------- First-visit / returning-user decision ---------- */
  var href=location.search+location.hash;
  var authReturn=/access_token|refresh_token|type=recovery|error_description|[?&]code=/.test(href);
  var publicLink=/[?&](product|storefront|package|share)=/.test(location.search);
  var UNKNOWN={};
  function readSession(){
    var fromApp=null; try{ fromApp=(typeof session!=="undefined"&&session)||null; }catch(e){}
    if(fromApp) return Promise.resolve(fromApp);
    if(typeof sb==="undefined"||!sb.auth||!sb.auth.getSession) return Promise.resolve(UNKNOWN);
    return Promise.race([
      sb.auth.getSession().then(function(r){return (r&&r.data&&r.data.session)||null;}),
      new Promise(function(res){setTimeout(function(){res(UNKNOWN);},4000);})
    ]).catch(function(){return UNKNOWN;});
  }
  function boot(){
    if(publicLink) return;                       // shared product/store links open directly
    var shownNow=!isDone()&&!authReturn;
    if(shownNow) showOnb();                      // brand-new visitor: no flash of the marketplace
    readSession().then(function(sess){
      if(sess===UNKNOWN) return;                 // offline / slow auth: never trap the user
      if(sess){ setDone(); if(!root.hidden) hideOnb(); return; }
      if(isDone()) { if(root.hidden) openAuth(); }
      else if(root.hidden) showOnb();
    });
  }

  /* ---------- Authentication page behaviour ---------- */
  var COPY={
    login:{e:"Welcome back",h:"Welcome <em>back.</em>",p:"Sign in to your Levromart account and continue exploring great products, services and opportunities.",btn:"Sign In",sw:"Don't have an account?",swl:"Create Account",next:"register"},
    register:{e:"Join Levromart",h:"Create your <em>account.</em>",p:"Create your Levromart account and start discovering what is around you.",btn:"Create Account",sw:"Already have an account?",swl:"Sign In",next:"login"},
    forgot:{e:"Account recovery",h:"Reset your <em>password.</em>",p:"Enter your account email and we will send you a link to set a new password.",btn:"Send Reset Link"}
  };
  function currentMode(){ try{ return authMode; }catch(e){ return "login"; } }
  function syncAuth(){
    var m=currentMode(), c=COPY[m]||COPY.login;
    var el;
    if((el=$("lvAuthEyebrow"))) { el.textContent=c.e; el.hidden=(m==="login"); }   // the big "Welcome back." says it already
    if((el=$("lvAuthHeadline"))) el.innerHTML=c.h;
    if((el=$("lvAuthSub"))) el.textContent=c.p;
    if((el=$("authSubmitBtn"))) el.textContent=c.btn;
    var sw=$("lvAuthSwitch");
    if(sw){ sw.classList.toggle("hidden",m==="forgot"); if(c.sw){ $("lvSwitchText").textContent=c.sw; $("lvSwitchLink").textContent=c.swl; } }
    var row=$("lvLoginRow"); if(row) row.classList.toggle("hidden",m!=="login");
    var body=$("lvFormBody");
    if(body){ body.classList.remove("lv-in"); void body.offsetWidth; body.classList.add("lv-in"); }
  }
  if(typeof window.applyAuthMode==="function"){
    var origApply=window.applyAuthMode;
    window.applyAuthMode=function(){ var r=origApply.apply(this,arguments); try{syncAuth();}catch(e){} return r; };
  }
  var swl=$("lvSwitchLink");
  if(swl) swl.addEventListener("click",function(e){ e.preventDefault(); var c=COPY[currentMode()]; if(c&&c.next&&typeof setAuthMode==="function") setAuthMode(c.next); });

  /* "Keep me signed in": unchecked => session is dropped when the browser is fully closed */
  function applyKeep(){
    try{
      var c=$("lvKeepSignedIn");
      if(currentMode()==="login"&&c&&!c.checked) localStorage.setItem("lv_session_only","1");
      else localStorage.removeItem("lv_session_only");
    }catch(e){}
  }
  ["submitAuth","signInWithGoogle"].forEach(function(n){
    var o=window[n]; if(typeof o!=="function") return;
    window[n]=function(){ applyKeep(); return o.apply(this,arguments); };
  });

  /* Enter key submits the form */
  var modal=$("loginModal");
  if(modal) modal.addEventListener("keydown",function(e){
    if(e.key!=="Enter"||e.target.tagName!=="INPUT"||e.target.type==="checkbox") return;
    var b=$("authSubmitBtn");
    if(b&&!b.disabled&&typeof window.submitAuth==="function"){ e.preventDefault(); window.submitAuth(); }
  });


  /* The Levi feature tour must not pop over onboarding / the auth page */
  function gateOpen(){ var m=$("loginModal"); return !root.hidden||(m&&!m.classList.contains("hidden")); }
  ["maybeShowTour","showTour"].forEach(function(n){
    var o=window[n]; if(typeof o!=="function") return;
    window[n]=function(){ if(gateOpen()) return; return o.apply(this,arguments); };
  });

  if(document.readyState==="loading") document.addEventListener("DOMContentLoaded",boot); else boot();
})();

/* ---- levromart-flat-infinite-js ---- */
(function () {
  "use strict";
  var CARD_SEL = "id, name, category_id, listing_type, sale_price, discount_price, rental_rate, rental_rate_unit, photos, quantity_available, condition, is_service, service_price_unit, payment_timing, payment_deposit_percent, delivery_fee, delivery_fee_mode, delivery_fee_per_km, view_count, vendor:vendors!inner(id, business_name, verification_status, logo_url, delivery_fee, delivery_fee_mode, delivery_fee_per_km, lat, lng), category:categories(sector_id)";
  var SEARCH_SEL = "id,name,photos,sale_price,discount_price,rental_rate,rental_rate_unit,is_service,listing_type,service_price_unit,category:categories(name,sector_id),vendor:vendors!inner(id,business_name,verification_status,is_active,lat,lng,avg_rating,review_count)";

  // Real-time cart badge: re-read the true count straight after any add.
  window.lmSyncCartCount = async function () {
    try {
      if (typeof session === "undefined" || !session) return;
      window.__cartCountAt = 0;
      var r = await levroData.cart.count(session.user.id);
      if (r.error) return;
      window.__cartCountVal = r.count || 0; window.__cartCountAt = Date.now();
      buyerCartCount = r.count || 0; updateCartFab();
    } catch (_) {}
  };

  function infinite(host, load, before) {
    var s = document.createElement("div"); s.className = "lm-sentinel"; s.style.minHeight = "1px";
    host.appendChild(s);
    var busy = false, done = false;
    var io = new IntersectionObserver(async function (es) {
      if (!es[0].isIntersecting || busy || done) return;
      busy = true;
      try { var more = await load(s); if (!more) { done = true; io.disconnect(); s.remove(); } } catch (_) { done = true; io.disconnect(); s.remove(); }
      busy = false;
      if (!done) { io.unobserve(s); io.observe(s); }
    }, { rootMargin: "700px" });
    io.observe(s);
  }

  // ---- Search page: endless "Suggested for you" / "Popular right now"
  function initSearchInfinite(sec) {
    sec.dataset.lmInf = "1";
    var offset = 0, PAGE = 36;
    infinite(sec, async function (sentinel) {
      for (var tries = 0; tries < 4; tries++) {
        var r = await sb.from("products").select(SEARCH_SEL).eq("status", "active")
          .eq("vendor.verification_status", "verified").eq("vendor.is_active", true)
          .order("view_count", { ascending: false }).order("id").range(offset, offset + PAGE - 1);
        if (r.error || !r.data || !r.data.length) return false;
        offset += PAGE;
        var seen = window.__searchResultProducts || new Map();
        var fresh = r.data.filter(function (p) { return !seen.has(String(p.id)); });
        if (fresh.length) { sentinel.insertAdjacentHTML("beforebegin", fresh.map(searchProductRowHtml).join("")); return r.data.length === PAGE; }
        if (r.data.length < PAGE) return false;
      }
      return true;
    });
  }

  // ---- Product page: related products, same category first, then same sector, then everything
  var origDetail = window.renderProductDetail;
  if (typeof origDetail === "function") {
    window.renderProductDetail = async function (productId) {
      var html = await origDetail.apply(this, arguments);
      if (typeof html !== "string") return html;
      return html + '<section class="lm-related" data-pid="' + String(productId).replace(/[^\w-]/g, "") + '"><h3 class="lm-related-title">You may also like</h3><div class="grid lm-related-grid"></div></section>';
    };
  }
  async function initRelated(sec) {
    sec.dataset.lmInit = "1";
    var pid = sec.dataset.pid, grid = sec.querySelector(".lm-related-grid");
    var p = (await sb.from("products").select("id,category_id,category:categories(sector_id)").eq("id", pid).maybeSingle()).data || {};
    var catId = p.category_id, sectorId = p.category && p.category.sector_id, sectorCats = [];
    if (sectorId) { var cs = await sb.from("categories").select("id").eq("sector_id", sectorId); sectorCats = (cs.data || []).map(function (c) { return c.id; }); }
    var stage = catId ? 0 : (sectorCats.length ? 1 : 2), off = 0, PAGE = 12, seen = new Set([pid]);
    async function page() {
      while (stage <= 2) {
        var q = sb.from("products").select(CARD_SEL).eq("status", "active")
          .eq("vendor.verification_status", "verified").eq("vendor.is_active", true)
          .order("view_count", { ascending: false }).order("id");
        if (stage === 0) q = q.eq("category_id", catId); else if (stage === 1) q = q.in("category_id", sectorCats);
        var r = await q.range(off, off + PAGE - 1);
        if (r.error) return false;
        var rows = r.data || [];
        if (rows.length < PAGE) { stage++; off = 0; } else off += PAGE;
        var fresh = rows.filter(function (x) { if (seen.has(x.id)) return false; seen.add(x.id); return true; });
        if (fresh.length) { grid.insertAdjacentHTML("beforeend", fresh.map(productCardHtml).join("")); return true; }
      }
      return false;
    }
    var first = await page();
    if (!first) { sec.remove(); return; }
    // a sideways row (like the shelves on Home): more products arrive when you slide near its end, never all at once
    var busy = false, done = false;
    async function more() {
      if (busy || done) return false;
      busy = true; var got = false;
      try { got = await page(); if (!got) done = true; } catch (_) { done = true; }
      busy = false; return got;
    }
    // a row that is too short to slide would never ask for more, so keep adding (same category, then the wider sector, then everything) until it can slide
    async function fillRow() {
      for (var i = 0; i < 8 && !done && grid.isConnected && grid.clientWidth > 0 && grid.scrollWidth - grid.clientWidth < 480; i++) { if (!(await more())) break; }
    }
    grid.addEventListener("scroll", function () { if (grid.scrollLeft + grid.clientWidth > grid.scrollWidth - 480) more().then(fillRow); }, { passive: true });
    setTimeout(fillRow, 300); setTimeout(fillRow, 1500);
  }

  function scan() {
    document.querySelectorAll(".search-page-section:not([data-lm-inf])").forEach(function (sec) {
      var h = sec.querySelector("h3"); var t = h ? h.textContent : "";
      if (/Suggested for you|Popular right now/i.test(t)) initSearchInfinite(sec);
    });
    document.querySelectorAll(".lm-related:not([data-lm-init])").forEach(function (sec) { initRelated(sec).catch(function () { sec.remove(); }); });
  }
  var host = document.getElementById("app") || document.body, tm = null;
  new MutationObserver(function () { clearTimeout(tm); tm = setTimeout(scan, 120); }).observe(host, { childList: true, subtree: true });
})();

/* ---- levromart-gallery-variety-follow ---- */
/* While the main product photo is swiped, keep the green-outlined variety in view and following it. */
(function(){
  function centerActive(){
    var list=document.querySelector('#productGalleryVarieties .product-gallery-varieties-list'); if(!list) return;
    var a=list.querySelector('.product-gallery-variety.active'); if(!a) return;
    var l=list.getBoundingClientRect(), b=a.getBoundingClientRect();
    var target=list.scrollLeft+(b.left-l.left)-(l.width-b.width)/2;
    if(Math.abs(b.left+b.width/2-(l.left+l.width/2))>2) list.scrollTo({left:Math.max(0,target),behavior:'smooth'});
  }
  function wrap(){
    var orig=window.selectProductVariant; if(typeof orig!=='function'||orig.__lvWrapped) return;
    var w=function(){ var r=orig.apply(this,arguments); try{centerActive();}catch(_){} return r; };
    w.__lvWrapped=true; window.selectProductVariant=w;
  }
  wrap(); document.addEventListener('DOMContentLoaded',wrap); window.addEventListener('load',wrap);
})();

/* ---- levromart-search-vendor-row ---- */
(function(){
  var KEY="lv_recent_vendors", MAX=14;
  function rd(){try{var a=JSON.parse(localStorage.getItem(KEY)||"[]");return Array.isArray(a)?a:[];}catch(_){return [];}}
  function wr(a){try{localStorage.setItem(KEY,JSON.stringify(a.slice(0,MAX)));}catch(_){}}
  function ee(x){return (typeof esc==="function")?esc(x):String(x==null?"":x).replace(/[&<>"]/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c];});}
  function item(v){
    var nm=v.business_name||"Vendor";
    var ini=ee(typeof initials==="function"?initials(nm).slice(0,2):String(nm).trim().charAt(0).toUpperCase());
    var hue=typeof stableAvatarHue==="function"?stableAvatarHue(v.id||nm):0;
    var ico=v.logo_url?'<img src="'+ee(v.logo_url)+'" alt="" loading="lazy" draggable="false" onerror="this.remove()">':ini;
    return '<button type="button" class="lv-svr-item" data-vid="'+ee(v.id)+'"><span class="lv-svr-ico" style="'+(v.logo_url?'':'background:hsl('+hue+' 55% 91%)!important;color:hsl('+hue+' 55% 26%)!important;')+'">'+ico+'</span><span class="lv-svr-name"><span class="lv-svr-nm">'+ee(v.business_name||"Vendor")+'</span><i data-vt="'+ee(v.id)+'" class="fa-solid fa-circle-check lv-svi" aria-label="Verified vendor" title="Verified vendor"></i></span></button>';
  }
  // remember vendors opened from the search page
  function hookNav(){
    var o=window.navigate; if(typeof o!=="function"||o.__lvSv) return;
    var w=function(view,params){
      try{ if(view==="storefront"&&params&&params.vendorId&&typeof currentView!=="undefined"&&currentView==="search"){
        var id=String(params.vendorId); wr([id].concat(rd().filter(function(x){return x!==id;})));
      } }catch(_){}
      return o.apply(this,arguments);
    };
    w.__lvSv=true; window.navigate=w;
  }
  hookNav(); window.addEventListener("load",hookNav);
  var raf=0;
  function autoScroll(row){
    return;   // no automatic movement of the vendors row
    if(window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    var paused=false,t=0,pos=0;
    function pause(){paused=true;clearTimeout(t);} function resume(){clearTimeout(t);t=setTimeout(function(){pos=row.scrollLeft;paused=false;},1800);}
    row.addEventListener("touchstart",pause,{passive:true});row.addEventListener("touchend",resume,{passive:true});
    row.addEventListener("pointerdown",pause);row.addEventListener("pointerup",resume);row.addEventListener("wheel",function(){pause();resume();},{passive:true});
    cancelAnimationFrame(raf);
    (function step(){
      if(!row.isConnected) return;
      if(!paused){ pos+=0.35; var half=row.scrollWidth/2; if(half>0&&pos>=half) pos-=half; row.scrollLeft=pos; }
      raf=requestAnimationFrame(step);
    })();
  }
  async function build(){
    var host=document.getElementById("searchPageResults");
    if(!host||document.getElementById("lvSearchVendors")||typeof sb==="undefined") return;
    if((document.getElementById("searchPageInput")||{}).value) return;
    var ids=rd(), vendors=[], recent=false, recentV=[];
    var wrap=document.createElement("div"); wrap.id="lvSearchVendors"; wrap.className="lv-svr";
    try{
      var r2=await sb.from("vendors").select("id,business_name,logo_url").eq("verification_status","verified").eq("is_active",true).limit(80);
      try{ if(window.lvVendorMapReady) await window.lvVendorMapReady(); }catch(_){}
      vendors=(r2.data||[]).filter(function(v){ return typeof window.lvVendorInScope!=="function"||window.lvVendorInScope(v.id)!==false; }).sort(function(){return Math.random()-.5;});
    }catch(_){return;}
    if(!vendors.length||document.getElementById("lvSearchVendors")||!document.getElementById("searchPageResults")) return;
    if((document.getElementById("searchPageInput")||{}).value) return;
    var items=vendors.map(item).join(""); recent=false;
    wrap.innerHTML=(recentV.length?'<div class="lv-svr-head"><strong>Recently viewed</strong><button type="button" class="lv-svr-clear">Clear all</button></div><div class="lv-svr-row lv-svr-recent">'+recentV.map(item).join("")+'</div>':'')+'<div class="lv-svr-head"><strong>Suggested vendors</strong></div><div class="lv-svr-row">'+items+'</div>';
    host.insertAdjacentElement("afterbegin",wrap);
    var row=wrap.querySelector(".lv-svr-row:not(.lv-svr-recent)");
    wrap.addEventListener("click",function(e){
      var c=e.target.closest(".lv-svr-clear"); if(c){wr([]);wrap.remove();return;}
      var b=e.target.closest(".lv-svr-item"); if(b) navigate("storefront",{vendorId:b.getAttribute("data-vid")});
    });

    
  }
  function wrapSug(){
    var o=window.renderSearchPageSuggestions; if(typeof o!=="function"||o.__lvSv) return;
    var w=function(force){ if(!force){try{build();}catch(_){}} return o.apply(this,arguments); };
    w.__lvSv=true; window.renderSearchPageSuggestions=w;
  }
  wrapSug(); window.addEventListener("load",wrapSug);
})();
/* Vendors map: tapping a marker must never move the page. */
(function(){
  var until=0,keep=0;
  function inMap(t){return t&&t.closest&&t.closest("#vendorsMap,.leaflet-popup,.leaflet-marker-icon");}
  function arm(e){ if(!inMap(e.target)) return; keep=window.scrollY; until=Date.now()+1200; [0,50,120,250,450,800,1100].forEach(function(ms){setTimeout(fix,ms);}); }
  function fix(){ if(Date.now()<until+50 && Math.abs((window.scrollY||0)-keep)>2) window.scrollTo(0,keep); }
  ["pointerdown","touchstart","click"].forEach(function(ev){document.addEventListener(ev,arm,true);});
  window.addEventListener("scroll",function(){ if(Date.now()<until) fix(); },{passive:true});
  document.addEventListener("focusin",function(e){ if(inMap(e.target)&&e.target.focus){ /* keep preventScroll */ } },true);
  // markers: no keyboard-focus jump
  var tries=0,iv=setInterval(function(){
    if(window.L&&L.Marker&&!L.Marker.__lvNoKb){ L.Marker.__lvNoKb=true; L.Marker.mergeOptions({keyboard:false}); }
    if(window.L&&L.Popup&&!L.Popup.__lvNoPan){ L.Popup.__lvNoPan=true; L.Popup.mergeOptions({autoPan:false}); }
    if((window.L&&L.Marker.__lvNoKb)||++tries>60) clearInterval(iv);
  },500);
})();

/* ---- lm-b3-js ---- */
/* (removed) The Trending and Featured rows used to be copied three times and silently jumped back to the middle, so the same cards
   kept coming round. They are now plain rows: Trending adds every product once (see 14-motion.js), then ends. */
/* 30-second in-app reminders (while the app is open): unread chats, unfinished orders */
(function(){
  function run(){
    try{
      if(document.hidden||typeof session==="undefined"||!session) return;
      Promise.resolve(typeof refreshNotifications==="function"?refreshNotifications():null).catch(function(){}).then(function(){
        var m=Number(typeof unreadMessageCount!=="undefined"?unreadMessageCount:0)||0;
        var o=(Number(typeof buyerPendingOrderCount!=="undefined"?buyerPendingOrderCount:0)||0)+(Number(typeof vendorPendingOrderCount!=="undefined"?vendorPendingOrderCount:0)||0);
        var v=typeof currentView!=="undefined"?currentView:"";
        if(m>0&&!/message|chat|conversation/i.test(v)) showToast("You have "+m+" unread message"+(m===1?"":"s"),"info");
        if(o>0&&!/order/i.test(v)) showToast(o+" order"+(o===1?"":"s")+" still need"+(o===1?"s":"")+" attention","info");
      });
    }catch(_){}
  }
  setInterval(run,30000);
})();
/* DM chat: scroll-down arrow (only when scrolled up); search page suggestions never vanish */
(function(){
  function wire(){
    var m=document.getElementById("chatMessages");
    if(!m||m.dataset.lmDown==="1") return;
    m.dataset.lmDown="1";
    var host=m.parentElement; if(!host) return;
    if(getComputedStyle(host).position==="static") host.style.position="relative";
    var b=document.createElement("button"); b.type="button"; b.className="lm-chat-down hidden"; b.setAttribute("aria-label","Scroll to latest message"); b.innerHTML='<i class="fa-solid fa-arrow-down"></i>';
    b.onclick=function(){ m.scrollTo({top:m.scrollHeight,behavior:"smooth"}); };
    host.appendChild(b);
    function upd(){
      b.classList.toggle("hidden", m.scrollHeight-m.scrollTop-m.clientHeight<140);
      // sit just above the message box, on the right, like WhatsApp
      var inp=document.getElementById("chatInput"), box=inp&&(inp.closest(".chat-input-row,.chat-composer,.chat-input-wrap,form")||inp.parentElement);
      var top=box?box.getBoundingClientRect().top:(window.innerHeight-90);
      b.style.bottom=Math.max(70,Math.round(window.innerHeight-top+12))+"px";
    }
    window.addEventListener("resize",upd);
    m.addEventListener("scroll",upd,{passive:true}); upd();
  }
  var tries=0;
  function searchGuard(){
    var res=document.getElementById("searchPageResults"), inp=document.getElementById("searchPageInput");
    if(!res||!inp||inp.value.trim()){tries=0;return;}
    if(!res.querySelector(".search-page-section")&&tries<4&&typeof renderSearchPageSuggestions==="function"){ tries++; try{renderSearchPageSuggestions();}catch(_){} }
  }
  var t=0;
  new MutationObserver(function(){ if(t) return; t=setTimeout(function(){ t=0; wire(); },120); }).observe(document.documentElement,{childList:true,subtree:true});
  setInterval(searchGuard,2500);
})();
/* stagger-in for the vendor application page */
(function(){
  var t=0;
  function go(){
    t=0; var p=document.querySelector("#app .va-page"); if(!p||p.dataset.lmAnim==="1"||!p.animate) return; p.dataset.lmAnim="1";
    var ch=p.querySelector(".va-char"); if(ch) try{ ch.animate([{transform:"translateY(0)"},{transform:"translateY(-9px)"},{transform:"translateY(0)"}],{duration:4600,iterations:Infinity,easing:"ease-in-out"}); }catch(_){}
    [].slice.call(p.querySelectorAll(".va-chip")).forEach(function(c,i){ try{ c.animate([{transform:"translateY(0)"},{transform:"translateY(-7px)"},{transform:"translateY(0)"}],{duration:3200+i*700,iterations:Infinity,easing:"ease-in-out"}); }catch(_){} });
    [].slice.call(p.children).slice(0,14).forEach(function(c,i){ try{ c.animate([{opacity:0,transform:"translateY(14px)"},{opacity:1,transform:"none"}],{duration:420,delay:i*55,easing:"cubic-bezier(.2,.8,.2,1)",fill:"backwards"}); }catch(_){} });
  }
  new MutationObserver(function(){ if(!t) t=setTimeout(go,60); }).observe(document.documentElement,{childList:true,subtree:true});
})();
window.lmFilterFollowing=function(q){q=String(q||"").trim().toLowerCase();document.querySelectorAll(".customer-following-card").forEach(function(c){c.style.display=(!q||c.textContent.toLowerCase().indexOf(q)>-1)?"":"none";});};
/* suggested vendors: endless manual loop (3 copies, silently re-centred) */
(function(){
  function setup(row){
    return;   // vendors never loop: the row starts and ends
    if(row.__lmLoop||row.children.length<4) return; row.__lmLoop=true;
    var orig=[].slice.call(row.children);
    [0,1].forEach(function(){orig.forEach(function(n){var c=n.cloneNode(true);c.setAttribute("aria-hidden","true");c.tabIndex=-1;row.appendChild(c);});});
    requestAnimationFrame(function(){
      var w=row.scrollWidth/3; if(!w) return; row.scrollLeft=w;
      row.addEventListener("scroll",function(){ var w=row.scrollWidth/3,x=row.scrollLeft; if(x<w*0.4) row.scrollLeft=x+w; else if(x>w*1.6) row.scrollLeft=x-w; },{passive:true});
    });
  }
  var t=0;
  new MutationObserver(function(){ if(t) return; t=setTimeout(function(){ t=0; document.querySelectorAll("#lvSearchVendors .lv-svr-row:not(.lv-svr-recent)").forEach(setup); },150); }).observe(document.documentElement,{childList:true,subtree:true});
})();
window.lmConvTab=function(t){var l=document.querySelector(".admin-conv-list");if(l)l.setAttribute("data-tab",t);document.querySelectorAll("[data-conv-tab]").forEach(function(a){a.classList.toggle("active",a.getAttribute("data-conv-tab")===t);});};
/* presence heartbeat: tells the server the app is open, so pushes stay inside the app */
(function(){
  var last=0;
  function beat(){ try{ if(typeof session!=="undefined"&&session&&!document.hidden&&Date.now()-last>15000){ last=Date.now(); Promise.resolve(sb.rpc("touch_presence")).catch(function(){}); } }catch(_){} }
  setInterval(beat,20000); document.addEventListener("visibilitychange",function(){ if(document.hidden){ try{ if(session) Promise.resolve(sb.rpc("clear_presence")).catch(function(){}); }catch(_){} last=0; } else beat(); });
  window.addEventListener("pagehide",function(){ try{ if(session) sb.rpc("clear_presence"); }catch(_){} });
  window.addEventListener("load",function(){ setTimeout(beat,2500); });
})();

/* ===== Admin skin helpers: body[data-view], expandable table rows, nav badges ===== */
(function(){
  const origNav=window.navigate;
  if(typeof origNav==="function"&&!origNav.__lvView){
    const w=async function(view,...rest){ try{document.body.setAttribute("data-view",String(view||"home"));}catch(_){} return origNav.call(this,view,...rest); };
    w.__lvView=true; window.navigate=w;
  }
  const MAPS=[
    {sig:["name","email"],t:"name",s:"email",c:"status"},
    {sig:["product","vendor"],t:"product",s:"vendor",c:"status"},
    {sig:["person","event"],t:"person",s:"email",c:"event"},
    {sig:["admin","action"],t:"target",s:"admin",c:"action"},
  ];
  function tag(table){
    const heads=[...table.querySelectorAll("thead th")].map(th=>th.textContent.trim().toLowerCase());
    if(!heads.length) return;
    const m=MAPS.find(m=>m.sig.every(x=>heads.includes(x)));
    if(!m) return;
    table.classList.add("ad-xt");
    const idx=k=>heads.indexOf(k);
    const ti=idx(m.t),si=idx(m.s),ci=idx(m.c);
    table.querySelectorAll("tbody tr").forEach(tr=>{
      if(tr.dataset.adx==="1") return;
      const tds=[...tr.children];
      if(tds.length!==heads.length){ tr.dataset.adx="1"; return; }
      tds.forEach((td,i)=>{
        const h=heads[i]; td.dataset.label=h.replace(/^\w/,c=>c.toUpperCase());
        if(i===ti) td.classList.add("ad-t"); else if(i===si) td.classList.add("ad-s"); else if(i===ci) td.classList.add("ad-c");
        else if(h==="#") td.classList.add("ad-n");
        else if(h==="action"){ td.classList.add("ad-a"); td.removeAttribute("data-label"); }
      });
      tr.dataset.adx="1";
    });
  }
  let t=null;
  function scan(){ t=null; if(!/^admin/.test(document.body.getAttribute("data-view")||"")) return; document.querySelectorAll("#app table").forEach(tag); }
  new MutationObserver(()=>{ if(!t) t=setTimeout(scan,60); }).observe(document.documentElement,{childList:true,subtree:true});
  document.addEventListener("click",(e)=>{
    const tr=e.target.closest&&e.target.closest("table.ad-xt tr");
    if(!tr||!tr.parentElement||tr.parentElement.tagName!=="TBODY") return;
    if(e.target.closest("button,a,select,input,textarea")) return;
    tr.classList.toggle("open");
  });
  // total badge on the "Admin section" picker + keep it fresh
  function syncPick(){
    const pick=document.querySelector("#app .admin-nav-pick"); if(!pick) return;
    let n=0; document.querySelectorAll("#app .admin-dash-tabs .dash-tab-dot:not(.hidden)").forEach(d=>{ const v=parseInt(String(d.textContent).replace(/\D/g,""),10); if(v>0) n+=v; });
    let dot=pick.querySelector(".admin-nav-pick-dot");
    if(n>0){ if(!dot){ dot=document.createElement("span"); dot.className="admin-nav-pick-dot"; pick.appendChild(dot); } dot.textContent=n>99?"99+":String(n); }
    else dot?.remove();
  }
  setInterval(()=>{ if(/^admin/.test(document.body.getAttribute("data-view")||"")){ try{window.hydrateAdminAttention?.();}catch(_){} syncPick(); } },2500);
  document.addEventListener("DOMContentLoaded",()=>{ try{document.body.setAttribute("data-view",window.currentView||"home");}catch(_){} });
})();

/* ---- levromart-dual-search ---- */
/* Dual live search: the vendor strip and the product list both follow what is typed, on the same page. */
(function(){
  var pool=null, poolAt=0, loading=null;
  function ee(x){return (typeof esc==="function")?esc(x):String(x==null?"":x).replace(/[&<>"]/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c];});}
  function item(v){
    var nm=v.business_name||"Vendor";
    var ini=ee(typeof initials==="function"?initials(nm).slice(0,2):String(nm).trim().charAt(0).toUpperCase());
    var hue=typeof stableAvatarHue==="function"?stableAvatarHue(v.id||nm):0;
    var ico=v.logo_url?'<img src="'+ee(v.logo_url)+'" alt="" loading="lazy" draggable="false" onerror="this.remove()">':ini;
    return '<button type="button" class="lv-svr-item" data-vid="'+ee(v.id)+'"><span class="lv-svr-ico" style="'+(v.logo_url?'':'background:hsl('+hue+' 55% 91%)!important;color:hsl('+hue+' 55% 26%)!important;')+'">'+ico+'</span><span class="lv-svr-name"><span class="lv-svr-nm">'+ee(nm)+'</span><i data-vt="'+ee(v.id)+'" class="fa-solid fa-circle-check lv-svi" aria-label="Verified vendor" title="Verified vendor"></i></span></button>';
  }
  function loadPool(){
    if(pool&&Date.now()-poolAt<300000) return Promise.resolve(pool);
    if(loading) return loading;
    loading=Promise.resolve(sb.from("vendors").select("id,business_name,logo_url").eq("verification_status","verified").eq("is_active",true).is("deleted_at",null).limit(500)).then(function(r){ pool=r.data||[]; poolAt=Date.now(); loading=null; return pool; },function(){loading=null;return pool||[];});
    return loading;
  }
  function match(v,term){
    var n=String(v.business_name||"").toLowerCase(), t=term.toLowerCase();
    if(n.indexOf(t)>-1) return n.indexOf(t)===0?0:1;
    var ws=t.split(/\s+/).filter(Boolean); if(ws.length>1&&ws.every(function(w){return n.indexOf(w)>-1;})) return 2;
    return -1;
  }
  function local(term){
    if(!pool) return [];
    return pool.map(function(v){return {v:v,k:match(v,term)};}).filter(function(x){return x.k>=0&&(typeof window.lvVendorInScope!=="function"||window.lvVendorInScope(x.v.id)!==false);}).sort(function(a,b){return a.k-b.k||String(a.v.business_name).localeCompare(String(b.v.business_name));}).map(function(x){return x.v;});
  }
  function strip(){
    var host=document.getElementById("searchPageResults"); if(!host) return null;
    var w=document.getElementById("lvSearchVendors");
    if(!w){ w=document.createElement("div"); w.id="lvSearchVendors"; w.className="lv-svr"; host.insertAdjacentElement("afterbegin",w);
      w.addEventListener("click",function(e){ var b=e.target.closest(".lv-svr-item"); if(b) navigate("storefront",{vendorId:b.getAttribute("data-vid")}); }); }
    return w;
  }
  function paint(list,term){
    if(searchPageFilter!=="all"&&searchPageFilter!=="vendors"){ document.getElementById("lvSearchVendors")?.remove(); return; }
    var w=strip(); if(!w) return;
    w.dataset.typed="1";
    // only touch the page when the vendors really changed: redrawing the same row (on every key, then again with the
    // server's answer) reloaded every picture and made the row shake
    var html='<div class="lv-svr-head"><strong>Suggested vendors</strong></div>'+(list.length?'<div class="lv-svr-row">'+list.slice(0,24).map(item).join("")+'</div>':'<p class="muted" style="margin:.2rem 0 .4rem;font-size:.85rem;">No vendors match "'+ee(term)+'"</p>');
    if(w.__html===html) return; w.__html=html; w.innerHTML=html;
  }
  var lastTerm="";
  function instant(){
    var term=(document.getElementById("searchPageInput")||{}).value||""; term=term.trim(); lastTerm=term;
    if(!term||typeof sb==="undefined") return;
    if(!pool){ loadPool().then(function(){ if(lastTerm===term) paint(local(term),term); }); return; }
    paint(local(term),term);
  }
  // the heading above the products follows the same wording
  function retitle(){
    document.querySelectorAll("#searchPageResults .search-page-section>h3").forEach(function(h){
      if(/^Products \(/.test(h.textContent)) h.textContent="Suggested for you";
      if(/^Vendors \(/.test(h.textContent)) h.closest(".search-page-section").remove();
    });
  }
  function wrap(){
    var s=window.scheduleSearchPageQuery;
    if(typeof s==="function"&&!s.__lvDual){ var ws=function(){ var r=s.apply(this,arguments); try{instant();}catch(_){} return r; }; ws.__lvDual=true; window.scheduleSearchPageQuery=ws; }
    var q=window.runSearchPageQuery;
    if(typeof q==="function"&&!q.__lvDual){
      var wq=async function(term){
        var out=await q.apply(this,arguments);
        try{
          term=String(term||"").trim(); var cur=((document.getElementById("searchPageInput")||{}).value||"").trim();
          if(term&&term===cur){
            retitle();
            // refine with server matches (names + shops that sell what was typed)
            if(searchPageFilter==="all"||searchPageFilter==="vendors"){
              var enc=term.toLowerCase(), ids=[];
              try{ var hit=searchResultCache&&searchResultCache.get("v2:6:"+enc); }catch(_){}
              var byName=await sb.from("vendors").select("id,business_name,logo_url").eq("verification_status","verified").eq("is_active",true).is("deleted_at",null).ilike("business_name","%"+term+"%").limit(24);
              var list=(byName.data||[]).slice(); var seen={}; list.forEach(function(v){seen[v.id]=1;});
              try{ var pr=await searchCached("p2:20:"+enc,function(){return sb.rpc("search_products_full_v2",{p_query:term,p_limit:20});},null,false); ids=[...new Set((pr||[]).map(function(r){return r.vendor_id;}).filter(Boolean))].filter(function(i){return !seen[i];}).slice(0,12); }catch(_){}
              if(ids.length){ var ex=await sb.from("vendors").select("id,business_name,logo_url").in("id",ids).eq("verification_status","verified").eq("is_active",true); (ex.data||[]).forEach(function(v){list.push(v);}); }
              local(term).forEach(function(v){ if(!seen[v.id]&&!list.some(function(x){return x.id===v.id;})) list.push(v); });
              var cur2=((document.getElementById("searchPageInput")||{}).value||"").trim();
              try{ if(window.lvVendorMapReady) await window.lvVendorMapReady(); }catch(_){}
              list=list.filter(function(v){ return typeof window.lvVendorInScope!=="function"||window.lvVendorInScope(v.id)!==false; });
              if(cur2===term) paint(list,term);
            }
          }
        }catch(_){}
        return out;
      };
      wq.__lvDual=true; window.runSearchPageQuery=wq;
    }
    var r=window.renderSearchPageSuggestions;
    if(typeof r==="function"&&!r.__lvDualR){
      var wr=function(force){ if(!force){ var w=document.getElementById("lvSearchVendors"); if(w&&w.dataset.typed) w.remove(); } return r.apply(this,arguments); };
      wr.__lvDualR=true; wr.__lvSv=r.__lvSv; window.renderSearchPageSuggestions=wr;
    }
  }
  wrap(); window.addEventListener("load",function(){wrap();setTimeout(wrap,500);});
  document.addEventListener("input",function(e){ if(e.target&&e.target.id==="searchPageInput") loadPool(); },true);
})();

/* ---- script ---- */
/* Listing form: visible auto-save status and flush on leaving the app. */
(function(){
  function root(el){return el&&el.closest?el.closest('#productModal,#packageModal'):null}
  function kind(r){return r.id==='packageModal'?'package':'product'}
  function say(r,txt,ok){const s=r.querySelector('.lf-saved');if(!s)return;s.classList.toggle('ok',!!ok);s.querySelector('span').textContent=txt;const i=s.querySelector('i');i.className=ok?'fa-solid fa-circle-check':'fa-solid fa-cloud-arrow-up'}
  function flush(r){try{window.__captureListingDraftForModal&&window.__captureListingDraftForModal(kind(r));return true}catch(_){return false}}
  const timers=new WeakMap();
  function onEdit(e){
    const r=root(e.target);if(!r||r.classList.contains('hidden')||e.target.type==='file')return;
    say(r,'Saving…',false);clearTimeout(timers.get(r));
    timers.set(r,setTimeout(()=>{flush(r);say(r,'Draft auto-saved on this device',true)},700));
  }
  document.addEventListener('input',onEdit,true);
  document.addEventListener('change',onEdit,true);
  function flushOpen(){document.querySelectorAll('#productModal:not(.hidden),#packageModal:not(.hidden)').forEach(r=>{if(r.dataset.discardDraft!=='1')flush(r)})}
  document.addEventListener('visibilitychange',()=>{if(document.hidden)flushOpen()});
  window.addEventListener('pagehide',flushOpen);
  /* Tell the vendor when an earlier draft came back. */
  new MutationObserver(()=>{document.querySelectorAll('#productModal:not(.hidden),#packageModal:not(.hidden)').forEach(r=>{
    if(r.dataset.lfSaidRestored==='1'||r.dataset.draftRestored!=='1')return;r.dataset.lfSaidRestored='1';
    let has=false;try{has=Object.keys(localStorage).some(k=>k.startsWith('levromart-listing-form-draft-v5')&&k.includes(':'+kind(r)+':new'))}catch(_){}
    if(has)say(r,'Your saved draft was restored',true);
  });document.querySelectorAll('#productModal.hidden,#packageModal.hidden').forEach(r=>{delete r.dataset.lfSaidRestored})}).observe(document.body,{attributes:true,attributeFilter:['class','data-draft-restored'],subtree:true});
})();

/* ---- script ---- */
/* Listing page: keep Save/Cancel bar last in the form, and survive a refresh. */
(function(){
  const KEY='levromart-listing-page-open-v1';
  function pin(){document.querySelectorAll('#productModal .lm-actions,#packageModal .lm-actions').forEach(a=>{const p=a.parentElement;if(p&&p.lastElementChild!==a)p.appendChild(a)})}
  ['productModal','packageModal'].forEach(id=>{
    const el=document.getElementById(id);if(!el)return;
    const c=el.querySelector('.modal-content');
    if(c)new MutationObserver(()=>{if(!el.classList.contains('hidden'))pin()}).observe(c,{childList:true,subtree:true});
  });
  function track(){
    try{
      const pm=document.getElementById('productModal'),kg=document.getElementById('packageModal');
      let st=null;
      if(pm&&!pm.classList.contains('hidden'))st={k:'product',id:(typeof editingProductId!=='undefined'&&editingProductId)||null,svc:!!document.getElementById('prodIsService')?.checked};
      else if(kg&&!kg.classList.contains('hidden'))st={k:'package',id:(typeof editingPackageId!=='undefined'&&editingPackageId)||null};
      if(st){localStorage.setItem(KEY,JSON.stringify(st));pin()}else localStorage.removeItem(KEY);
    }catch(_){}
  }
  new MutationObserver(track).observe(document.body,{attributes:true,subtree:true,attributeFilter:['class']});
  document.addEventListener('change',e=>{if(e.target&&e.target.id==='prodIsService')track()},true);
  /* After a refresh, reopen the page the vendor was on. */
  let st=null;try{st=JSON.parse(localStorage.getItem(KEY)||'null')}catch(_){}
  if(!st)return;
  let tries=0;
  const t=setInterval(async()=>{
    tries++;
    if(tries>150){clearInterval(t);return}
    try{
      if(!(typeof session!=='undefined'&&session&&typeof vendor!=='undefined'&&vendor))return;
      if(typeof openAddProductModal!=='function'||typeof openAddPackageModal!=='function')return;
      clearInterval(t);
      await new Promise(r=>setTimeout(r,700));
      if(st.k==='package'){ if(st.id&&typeof openEditPackageModal==='function')await openEditPackageModal(st.id); else await openAddPackageModal(); }
      else if(st.id&&typeof openEditProductModal==='function')await openEditProductModal(st.id);
      else{window.__lfWant=st.svc?'service':'product';await window.openAddProductModal();}
      pin();
    }catch(_){}
  },300);
})();

/* ---- script ---- */
/* Listing drafts: also keep the photos the vendor picked (IndexedDB) so a refresh or closed app loses nothing. */
(function(){
  const DB='levromart-lf-files',ST='f';
  function db(){return new Promise((res,rej)=>{try{const r=indexedDB.open(DB,1);r.onupgradeneeded=()=>r.result.createObjectStore(ST);r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)}catch(e){rej(e)}})}
  function uid(){try{return session?.user?.id||'guest'}catch(_){return 'guest'}}
  const k=kind=>uid()+':'+kind+':new';
  async function put(kind,val){try{const d=await db();const tx=d.transaction(ST,'readwrite');val?tx.objectStore(ST).put(val,k(kind)):tx.objectStore(ST).delete(k(kind))}catch(_){}}
  async function get(kind){try{const d=await db();return await new Promise(r=>{const q=d.transaction(ST).objectStore(ST).get(k(kind));q.onsuccess=()=>r(q.result);q.onerror=()=>r(null)})}catch(_){return null}}
  function isNew(kind){try{return kind==='product'?!editingProductId:!editingPackageId}catch(_){return false}}
  function saveFiles(kind){
    if(!isNew(kind))return;
    if(kind==='package'){const main=[...(window.__newPackagePhotoFiles||[])];put('package',main.length?{main}:null);return}
    const main=[...(window.__newProductPhotoFiles||[])],variants={};
    (window.__productVariants||[]).forEach(v=>{const f=v._imageFile||window.__productVariantPhotoFiles?.[v._localKey];if(f&&v._localKey)variants[v._localKey]=f});
    put('product',(main.length||Object.keys(variants).length)?{main,variants}:null);
  }
  const openKind=()=>document.querySelector('#productModal:not(.hidden)')?'product':document.querySelector('#packageModal:not(.hidden)')?'package':null;
  let t;function later(){clearTimeout(t);t=setTimeout(()=>{const kd=openKind();if(kd)saveFiles(kd)},700)}
  document.addEventListener('change',e=>{if(e.target&&e.target.closest&&e.target.closest('#productModal,#packageModal'))later()},true);
  document.addEventListener('click',e=>{if(e.target&&e.target.closest&&e.target.closest('#productModal,#packageModal'))later()},true);
  document.addEventListener('visibilitychange',()=>{if(document.hidden){const kd=openKind();if(kd)saveFiles(kd)}});
  window.addEventListener('pagehide',()=>{const kd=openKind();if(kd)saveFiles(kd)});
  /* forget files whenever the draft is cleared (Cancel or a successful save) */
  ['clearListingDraft','clearNewListingDraft'].forEach(n=>{const o=window[n];if(typeof o!=='function')return;window[n]=function(kind,id){const r=o.apply(this,arguments);try{const kd=kind||'product';if(n==='clearListingDraft'?(!id||id==='new'):true)put(kd,null)}catch(_){}return r}});
  async function restore(kind){
    if(!isNew(kind))return;
    const rec=await get(kind);if(!rec)return;
    if(kind==='package'){
      if(rec.main?.length&&!(window.__newPackagePhotoFiles||[]).length){window.__newPackagePhotoFiles=rec.main;try{syncNewPackagePhotoInput();renderNewPackagePhotos()}catch(_){}}
      return;
    }
    if(rec.main?.length&&!(window.__newProductPhotoFiles||[]).length){window.__newProductPhotoFiles=rec.main;try{syncNewProductPhotoInput();renderNewProductPhotos();renderProductDisplayPicture()}catch(_){}}
    const vs=window.__productVariants||[];window.__productVariantPhotoFiles=window.__productVariantPhotoFiles||{};
    let n=0;vs.forEach(v=>{const f=rec.variants?.[v._localKey];if(f&&!v._imageFile){v._imageFile=f;v._previewUrl=URL.createObjectURL(f);window.__productVariantPhotoFiles[v._localKey]=f;n++}});
    if(n){try{renderProductVariantPricing()}catch(_){}}
  }
  new MutationObserver(()=>{
    ['productModal','packageModal'].forEach(id=>{const r=document.getElementById(id);if(!r)return;
      if(r.classList.contains('hidden')){delete r.dataset.lfFiles;return}
      if(r.dataset.draftRestored==='1'&&r.dataset.lfFiles!=='1'&&/^Add/.test(r.querySelector('h3')?.textContent||'')){r.dataset.lfFiles='1';restore(id==='packageModal'?'package':'product')}
    });
  }).observe(document.body,{attributes:true,subtree:true,attributeFilter:['class','data-draft-restored']});
})();

/* ---- comments-bottom-sheet ---- */
/* Comments open as a bottom sheet (like Instagram): thread scrolls, composer stays pinned, tap outside or drag down to close. */
(function(){
  const SHEET_ID="lvCs";
  function closeSheet(){
    const w=document.getElementById(SHEET_ID); if(!w) return;
    const panel=w.querySelector(".lv-cs-body>*");
    const home=w._home;
    if(panel&&home&&home.parent){ if(home.next&&home.next.parentNode===home.parent) home.parent.insertBefore(panel,home.next); else home.parent.appendChild(panel); }
    w.remove(); document.body.classList.remove("lv-cs-open");
  }
  function openSheet(panel,fn,id,title){
    closeSheet();
    const w=document.createElement("div"); w.id=SHEET_ID;
    w.innerHTML='<div class="lv-cs-back"></div><div class="lv-cs-card" role="dialog" aria-modal="true" aria-label="Comments"><div class="lv-cs-head"><span class="lv-cs-handle"></span><strong>'+title+'</strong><button type="button" class="lv-cs-x" aria-label="Close comments"><i class="fa-solid fa-xmark"></i></button></div><div class="lv-cs-body"></div></div>';
    w._home={parent:panel.parentNode,next:panel.nextSibling};
    w.querySelector(".lv-cs-body").appendChild(panel);
    document.body.appendChild(w); document.body.classList.add("lv-cs-open");
    const close=()=>fn(id);
    w.querySelector(".lv-cs-back").addEventListener("click",close);
    w.querySelector(".lv-cs-x").addEventListener("click",close);
    /* drag the header down to dismiss */
    const card=w.querySelector(".lv-cs-card"),head=w.querySelector(".lv-cs-head");
    let y0=null,dy=0;
    head.addEventListener("touchstart",e=>{y0=e.touches[0].clientY;dy=0;card.style.transition="none"},{passive:true});
    head.addEventListener("touchmove",e=>{if(y0==null)return;dy=Math.max(0,e.touches[0].clientY-y0);card.style.transform="translateY("+dy+"px)"},{passive:true});
    head.addEventListener("touchend",()=>{if(y0==null)return;card.style.transition="";card.style.transform="";if(dy>110)close();y0=null});
  }
  function wrap(name,panelId,title){
    const orig=window[name]; if(typeof orig!=="function"||orig.__cs) return;
    const fn=function(id){
      const panel=document.getElementById(panelId);
      if(!panel) return orig.apply(this,arguments);
      const wasOpen=!panel.classList.contains("hidden");
      if(wasOpen){ closeSheet(); return orig.apply(this,arguments); }
      const r=orig.apply(this,arguments);
      openSheet(panel,fn,id,title);
      return r;
    };
    fn.__cs=true; window[name]=fn;
  }
  function install(){ wrap("toggleProductComments","productCommentsPanel","Comments"); wrap("togglePackageComments","packageCommentsPanel","Comments"); }
  install(); window.addEventListener("load",install);
  /* a stale sheet must not survive leaving the page */
  window.addEventListener("popstate",closeSheet);
  document.addEventListener("keydown",e=>{ if(e.key==="Escape"&&document.getElementById(SHEET_ID)){ document.querySelector("#"+SHEET_ID+" .lv-cs-x")?.click(); } });
})();

/* ---- comment-composer-autosize ---- */
/* slim one-line comment box that grows only as you type */
(function(){
  function grow(t){ t.style.height="auto"; t.style.height=Math.min(t.scrollHeight,112)+"px"; }
  document.addEventListener("input",e=>{ const t=e.target; if(t&&t.matches&&t.matches(".product-comment-compose-row textarea")) grow(t); },true);
  function slim(){ document.querySelectorAll(".product-comment-compose-row textarea").forEach(t=>{ if(t.rows!==1) t.rows=1; }); }
  new MutationObserver(slim).observe(document.body,{childList:true,subtree:true}); slim();
  document.addEventListener("keydown",e=>{
    const t=e.target; if(!(t&&t.matches&&t.matches(".product-comment-compose-row textarea")))return;
    if(e.key==="Enter"&&!e.shiftKey&&!(window.matchMedia&&matchMedia("(pointer:coarse)").matches)){ e.preventDefault(); t.closest(".product-comment-compose-row")?.querySelector("button")?.click(); }
  },true);
})();

/* ---- search-history-on-open ---- */
/* Opening a search result remembers what was typed, so it shows up under "Recent searches" next time. */
document.addEventListener("click",function(e){
  var t=e.target; if(!t||!t.closest) return;
  if(!t.closest("#searchPageResults")) return;
  if(t.closest(".search-page-chip,.search-page-history-head,.search-page-error,.search-page-filter")) return;
  if(!t.closest('[role="link"],a,.product-card-wrap,.vd-card,.vendor-card,.search-result-row,.sr-row,[onclick*="navigate("]')) return;
  var inp=document.getElementById("searchPageInput"); var term=inp&&inp.value.trim();
  if(term&&typeof writeSearchHistory==="function") writeSearchHistory(term);
},true);

/* ---- comment-count-live ---- */
/* The comment count on a product/package page loads on its own and keeps itself current (live + light polling). */
(function(){
  var state={id:null,kind:null,chan:null,timer:null};
  function el(){ return document.getElementById("productCommentsCount")||document.getElementById("packageCommentsCount"); }
  async function fetchCount(kind,id){
    try{
      var tbl=kind==="package"?"package_comments":"product_comments", col=kind==="package"?"package_id":"product_id";
      var r=await sb.from(tbl).select("id",{count:"exact",head:true}).eq(col,id);
      if(!r.error&&typeof r.count==="number") return r.count;
    }catch(_){}
    return null;
  }
  async function refresh(){
    var e=el(); if(!e){ stop(); return; }
    var kind=e.id==="packageCommentsCount"?"package":"product";
    var id=e.dataset.productId||e.dataset.packageId||(kind==="package"?(window.currentViewParams&&currentViewParams.packageId):(window.currentProductDetail&&currentProductDetail.id));
    if(!id) return;
    var n=await fetchCount(kind,id);
    var again=el(); if(n==null||!again) return;
    again.textContent=String(n);
    try{ (kind==="package"?window.__packageCommentCounts:window.__productCommentCounts).set(String(id),n); }catch(_){}
  }
  function stop(){
    if(state.chan){ try{ sb.removeChannel(state.chan); }catch(_){} }
    if(state.timer) clearInterval(state.timer);
    state={id:null,kind:null,chan:null,timer:null};
  }
  function start(){
    var e=el(); if(!e) { if(state.id) stop(); return; }
    var kind=e.id==="packageCommentsCount"?"package":"product";
    var id=e.dataset.productId||e.dataset.packageId||(kind==="package"?(window.currentViewParams&&currentViewParams.packageId):(window.currentProductDetail&&currentProductDetail.id));
    if(!id) return;
    if(state.id===String(id)&&state.kind===kind) return;
    stop(); state.id=String(id); state.kind=kind;
    refresh();
    try{
      state.chan=sb.channel("cc-"+kind+"-"+id).on("postgres_changes",{event:"*",schema:"public",table:kind==="package"?"package_comments":"product_comments",filter:(kind==="package"?"package_id":"product_id")+"=eq."+id},function(){ refresh(); }).subscribe();
    }catch(_){}
    state.timer=setInterval(function(){ if(!document.hidden) refresh(); },20000);
  }
  new MutationObserver(function(){ if(start._t) return; start._t=setTimeout(function(){ start._t=0; start(); },250); }).observe(document.body,{childList:true,subtree:true});
  document.addEventListener("visibilitychange",function(){ if(!document.hidden) refresh(); });
  start();
})();

/* ---- carousel-blur-backdrop ---- */
/* Banners keep their full artwork (no cropping); the taller frame is filled with a soft blurred copy of the same picture. */
(function(){
  function tag(){
    document.querySelectorAll("#app .home-promotional-slide").forEach(function(s){
      var img=s.querySelector("img"); if(!img) return;
      var src=img.currentSrc||img.src; if(!src||s.dataset.bg===src) return;
      s.dataset.bg=src; s.style.setProperty("--slide-bg",'url("'+src.replace(/"/g,"%22")+'")');
    });
  }
  var t=0;
  new MutationObserver(function(){ if(t) return; t=setTimeout(function(){ t=0; tag(); },200); }).observe(document.body,{childList:true,subtree:true});
  tag();
})();

/* ---- comment-mentions ---- */
/* @mentions in comments: pick a vendor while typing "@", replies pre-fill "@Name", tagged names are highlighted. */
(function(){
  var names=new Set(); window.__lvVendorNames=names;
  function esc2(t){ return String(t==null?"":t).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];}); }
  window.lvMentionHtml=function(text,author){
    var html=esc2(text); if(author) names.add(String(author));
    if(html.indexOf("@")<0) return html;
    var list=Array.from(names).filter(function(n){return n&&n.length>1;}).sort(function(a,b){return b.length-a.length;});
    list.forEach(function(n){
      var token="@"+esc2(n); var i=html.toLowerCase().indexOf(token.toLowerCase());
      while(i>=0){ var real=html.substr(i,token.length); var rep='<span class="lv-mention" role="link" tabindex="0" data-name="'+real.slice(1)+'">'+real+'</span>'; html=html.slice(0,i)+rep+html.slice(i+token.length); i=html.toLowerCase().indexOf(token.toLowerCase(),i+rep.length); }
    });
    return html;
  };
  var box=null,seq=0,timer=0,cur=null;
  function hide(){ if(box){ box.remove(); box=null; } cur=null; }
  function show(ta,rows,start){
    hide(); if(!rows.length) return;
    cur={ta:ta,start:start};
    box=document.createElement("div"); box.className="lv-mention-list"; box.setAttribute("role","listbox");
    box.innerHTML=rows.map(function(v,i){ return '<button type="button" class="lv-mention-item" data-i="'+i+'">'+(v.logo_url?'<img src="'+esc2(v.logo_url)+'" alt="">':'<span class="lv-mention-ini">'+esc2((v.business_name||"?").charAt(0).toUpperCase())+'</span>')+'<span>'+esc2(v.business_name)+'</span></button>'; }).join("");
    var host=ta.closest(".product-comment-composer")||ta.parentNode; host.style.position=host.style.position||"relative"; host.appendChild(box);
    box.addEventListener("mousedown",function(e){ e.preventDefault(); });
    box.addEventListener("click",function(e){
      var b=e.target.closest(".lv-mention-item"); if(!b) return; var v=rows[+b.dataset.i];
      var before=ta.value.slice(0,cur.start), after=ta.value.slice(ta.selectionStart||ta.value.length);
      var ins="@"+v.business_name+" "; names.add(v.business_name);
      ta.value=before+ins+after; var pos=(before+ins).length; ta.focus(); try{ta.setSelectionRange(pos,pos);}catch(_){}
      ta.dispatchEvent(new Event("input",{bubbles:true})); hide();
    });
  }
  document.addEventListener("input",function(e){
    var ta=e.target; if(!ta||!ta.matches||!ta.matches(".product-comment-compose-row textarea")) return;
    var pos=ta.selectionStart==null?ta.value.length:ta.selectionStart, upto=ta.value.slice(0,pos);
    var at=upto.lastIndexOf("@");
    if(at<0||(at>0&&!/\s/.test(upto.charAt(at-1)))){ hide(); return; }
    var q=upto.slice(at+1); if(/\n/.test(q)||q.length>40){ hide(); return; }
    clearTimeout(timer); var my=++seq;
    timer=setTimeout(async function(){
      try{
        var req=sb.from("vendors").select("id,business_name,logo_url").eq("verification_status","verified").eq("is_active",true);
        if(q.trim()) req=req.ilike("business_name","%"+q.trim().replace(/[%_]/g,"")+"%");
        var r=await req.order("business_name").limit(6);
        if(my!==seq) return; var rows=(r&&r.data)||[]; rows.forEach(function(v){names.add(v.business_name); (window.__lvVendorIds=window.__lvVendorIds||new Map()).set(String(v.business_name).toLowerCase(),v.id);}); show(ta,rows,at);
      }catch(_){ }
    },160);
  },true);
  document.addEventListener("click",function(e){
    if(box&&!e.target.closest(".lv-mention-list")&&!e.target.closest(".product-comment-compose-row")) hide();
    if(box&&e.target.closest&&e.target.closest(".product-comment-compose-row .btn")) hide();
    var m=e.target.closest&&e.target.closest(".lv-mention"); if(m){ e.preventDefault(); e.stopPropagation(); openMention(m.dataset.name||m.textContent.replace(/^@/,"")); }
  },true);
  setInterval(function(){ if(box&&(!cur||!cur.ta.isConnected||!cur.ta.value||cur.ta.value.indexOf("@")<0)) hide(); },250);
  async function openMention(name){
    name=String(name||"").trim(); if(!name) return;
    var id=window.__lvVendorIds&&window.__lvVendorIds.get(name.toLowerCase());
    if(!id){ try{ var r=await sb.from("vendors").select("id").eq("verification_status","verified").eq("is_active",true).ilike("business_name",name.replace(/[%_]/g,"")).limit(1); id=r&&r.data&&r.data[0]&&r.data[0].id; }catch(_){ } }
    if(!id) return;
    document.querySelector("#lvCs .lv-cs-x")&&document.querySelector("#lvCs .lv-cs-x").click();
    setTimeout(function(){ try{ navigate("storefront",{vendorId:id}); }catch(_){} },60);
  }
  window.__lvVendorIds=window.__lvVendorIds||new Map();
  /* reply -> prefill "@Name " (LinkedIn style) */
  function wrapReply(name){
    var o=window[name]; if(typeof o!=="function"||o.__m) return;
    var f=function(id){
      var r=o.apply(this,arguments);
      try{
        var row=document.querySelector('.product-comment-row[data-comment-id="'+String(id).replace(/"/g,"")+'"] .lv-cr-name, .product-comment-row[data-comment-id="'+String(id).replace(/"/g,"")+'"] .product-comment-head strong');
        var who=(window.lvCommentWho&&window.lvCommentWho(id))||(row&&row.textContent.trim());
        setTimeout(function(){
          var ta=document.querySelector(".product-comment-compose-row textarea"); if(!ta||!who) return;
          names.add(who); var tag="@"+who+" ";
          if(!ta.value.trim()||/^@[^@]*\s$/.test(ta.value)&&ta.value.length<80) ta.value=tag; else if(ta.value.indexOf(tag)!==0) ta.value=tag+ta.value;
          ta.focus(); try{ta.setSelectionRange(ta.value.length,ta.value.length);}catch(_){}
          ta.dispatchEvent(new Event("input",{bubbles:true}));
        },120);
      }catch(_){}
      return r;
    };
    f.__m=true; window[name]=f;
  }
  function install(){ wrapReply("replyToProductComment"); wrapReply("replyToPackageComment"); }
  install(); window.addEventListener("load",install);
})();

/* ---- mention-preload ---- */
(function(){
  var loaded=false,done=false;
  async function load(){
    if(loaded||typeof sb==="undefined") return; loaded=true;
    try{
      for(var off=0;off<6000;off+=1000){
        var r=await sb.from("vendors").select("id,business_name").eq("verification_status","verified").eq("is_active",true).order("id").range(off,off+999);
        var d=(r&&r.data)||[]; d.forEach(function(v){ if(!v.business_name) return; window.__lvVendorNames.add(v.business_name); window.__lvVendorIds.set(String(v.business_name).toLowerCase(),v.id); });
        if(d.length<1000) break;
      }
      done=true;
    }catch(_){ loaded=false; }
    process();
  }
  function process(){
    if(!done) return;
    document.querySelectorAll(".product-comment-body:not([data-mp])").forEach(function(el){
      var t=el.textContent||""; if(t.indexOf("@")<0){ el.dataset.mp="1"; return; }
      el.innerHTML=window.lvMentionHtml(t); el.dataset.mp="1";
    });
  }
  var t=0;
  new MutationObserver(function(m){ if(t) return; t=setTimeout(function(){ t=0; if(document.querySelector(".product-comment-body")){ load(); process(); } },150); }).observe(document.body,{childList:true,subtree:true});
})();

/* ---- comment-edit-menu ---- */
/* three-dots menu on your own comments: Edit / Copy / Delete */
(function(){
  var TOP=2147483600;
  function tbl(k){return k==="package"?"package_comments":"product_comments";}
  function close(id){var e=document.getElementById(id);if(e)e.remove();}
  function sheet(id,html){
    close(id);
    var w=document.createElement("div");w.id=id;w.className="lv-cm";
    w.innerHTML='<div class="lv-cm-back"></div><div class="lv-cm-card" role="dialog" aria-modal="true">'+html+'</div>';
    document.body.appendChild(w);
    w.querySelector(".lv-cm-back").addEventListener("click",function(){close(id);});
    // drag the sheet down to dismiss it (no Cancel button needed)
    var card=w.querySelector(".lv-cm-card"),y0=null,dy=0;
    card.addEventListener("touchstart",function(e){ if(e.target.closest("textarea,input")) return; y0=e.touches[0].clientY; dy=0; card.style.transition="none"; },{passive:true});
    card.addEventListener("touchmove",function(e){ if(y0==null) return; dy=Math.max(0,e.touches[0].clientY-y0); card.style.transform="translateY("+dy+"px)"; },{passive:true});
    card.addEventListener("touchend",function(){ if(y0==null) return; card.style.transition=""; if(dy>80){ close(id); } else { card.style.transform=""; } y0=null; });
    return w;
  }
  function rowOf(id){return document.querySelector('.product-comment-row[data-comment-id="'+String(id).replace(/"/g,"")+'"]');}
  function textOf(id){var r=rowOf(id);var b=r&&r.querySelector(".product-comment-body");return b?(b.dataset.raw||b.textContent||"").trim():"";}
  function esc(t){return String(t==null?"":t).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];});}
  function hiddenSet(){try{return new Set(JSON.parse(localStorage.getItem("lv-hidden-comments")||"[]"));}catch(_){return new Set();}}
  function hideComment(id){var h=hiddenSet();h.add(String(id));try{localStorage.setItem("lv-hidden-comments",JSON.stringify([...h].slice(-500)));}catch(_){} var r=rowOf(id);if(r)r.classList.add("lv-cr-hidden");}
  var CMV=new Map(),AU=new Map(),AUT=new Map();   // CMV: user id -> vendor record (or null); AU: user id -> live author record
  function authors(uids){
    var now=Date.now(),need=[];
    uids.forEach(function(u){ if(u&&(!AU.has(u)||now-(AUT.get(u)||0)>60000)&&need.indexOf(u)<0) need.push(u); });
    if(!need.length||typeof sb==="undefined"||!sb.rpc) return Promise.resolve(AU);
    return Promise.resolve(sb.rpc("get_comment_authors",{p_user_ids:need})).then(function(r){
      var got={}; ((r&&r.data)||[]).forEach(function(a){ got[a.user_id]=a; });
      need.forEach(function(u){
        var a=got[u]||null; AU.set(u,a); AUT.set(u,Date.now());
        CMV.set(u,a&&a.vendor_id?{id:a.vendor_id,business_name:a.business_name,verification_status:a.verification_status,student_verified:a.student_verified}:null);
        if(a){ var dn=a.vendor_id&&a.business_name?a.business_name:a.name; if(dn&&window.__lvVendorNames) window.__lvVendorNames.add(dn); }
      });
      return AU;
    }).catch(function(){ return AU; });
  }
  function vendorOf(uid){
    if(!uid) return Promise.resolve(null);
    if(CMV.has(uid)) return Promise.resolve(CMV.get(uid));
    return authors([uid]).then(function(){ return CMV.get(uid)||null; });
  }
  function displayName(a,fallback){ return a?(a.vendor_id&&a.business_name?a.business_name:(a.name||fallback)):fallback; }
  function setAvatar(row,a){
    var url=a&&(a.vendor_id&&a.logo_url?a.logo_url:a.avatar_url); if(!url) return;
    var box=row.querySelector(".lv-cr-av"); if(!box) return;
    var img=box.querySelector("img");
    if(img){ if(img.getAttribute("src")!==url){ img.setAttribute("src",url); } return; }
    box.innerHTML='<img src="'+esc(url)+'" class="product-comment-avatar" style="width:2.4rem;height:2.4rem;object-fit:cover;border-radius:50%" alt="">';
  }
  // live names, pictures and the vendor marker for every comment on screen
  var VBQ=0;
  function paintVendorBadges(){
    VBQ=0;
    var rows=[].slice.call(document.querySelectorAll(".lv-cr[data-uid]:not([data-vb])"));
    if(!rows.length) return;
    rows.forEach(function(r){r.setAttribute("data-vb","1");});
    var uids=[]; rows.forEach(function(r){ var u=r.dataset.uid; if(u&&uids.indexOf(u)<0) uids.push(u); });
    authors(uids).then(function(){
      rows.forEach(function(r){
        var a=AU.get(r.dataset.uid),nm=r.querySelector(".lv-cr-name"); if(!a||!nm) return;
        var dn=displayName(a,nm.textContent); nm.textContent=dn; r.dataset.dn=dn;
        setAvatar(r,a);
        if(a.vendor_id){
          r.dataset.vid=a.vendor_id;
          if(!r.querySelector(".lv-cr-vbadge")){
            var full=a.verification_status==="verified"&&a.student_verified===true;
            nm.insertAdjacentHTML("afterend",'<span class="lv-cr-vbadge" title="Vendor" aria-label="Vendor"><i class="fa-solid fa-store"></i></span>'+(full?'<i class="fa-solid fa-circle-check lv-cr-vtick" title="Verified vendor" aria-label="Verified vendor"></i>':""));
          }
        }
        // re-link @mentions now that the names are known
        var body=r.querySelector(".product-comment-body");
        if(body&&window.lvMentionHtml&&body.textContent.indexOf("@")>-1&&!body.dataset.mp2){ body.dataset.mp2="1"; body.innerHTML=window.lvMentionHtml(body.textContent,""); }
      });
      paintReplyBanner();
    });
  }
  try{ new MutationObserver(function(){ if(!VBQ) VBQ=requestAnimationFrame(function(){ paintVendorBadges(); paintReplyBanner(); }); }).observe(document.body,{childList:true,subtree:true}); }catch(_){}
  // replying: tag the person right in the box and say who you are replying to
  function rowName(id){ return window.lvCommentWho?window.lvCommentWho(id):""; }
  function paintReplyBanner(){
    var comp=document.querySelector(".product-comment-composer"); if(!comp) return;
    var id=window.__levroActiveProductReply||window.__levroActivePackageReply||"";
    var b=comp.querySelector(".product-comment-replying"); if(!b||!id) return;
    var nm=rowName(id); if(!nm) return;
    var cb=b.querySelector("b"); if(cb&&cb.textContent===nm) return;
    var btn=b.querySelector("button"); b.innerHTML='Replying to <b></b> '; b.querySelector("b").textContent=nm; if(btn) b.appendChild(btn);
  }
  window.lvCommentWho=function(id){ var r=rowOf(id); if(!r) return ""; var a=AU.get(r.dataset.uid); return displayName(a,(r.querySelector(".lv-cr-name")||{}).textContent||"").trim(); };

  // close the comments drawer first (the real one is #lvCs), then open the storefront
  function goStore(vid){
    var x=document.querySelector("#lvCs .lv-cs-x"); if(x){ try{x.click();}catch(_){} } try{closeSocialCommentSheet();}catch(_){}
    var old=document.getElementById("lvCs"); if(old){ old.remove(); document.body.classList.remove("lv-cs-open"); }
    setTimeout(function(){ try{ navigate("storefront",{vendorId:vid}); }catch(_){} },30);
  }
  window.lvOpenAuthor=function(uid){
    var go=function(v){ if(v&&v.id) goStore(v.id); };
    if(CMV.has(uid)) go(CMV.get(uid)); else vendorOf(uid).then(go);
  };
  // One comment, laid out like TikTok: avatar, name, the text, then time + Reply underneath; the heart and its count sit on the right.
  var HEART='<svg class="lv-heart" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M12 20.6s-7.5-4.5-9.3-9.2C1.5 8.2 3.4 4.7 6.9 4.7c2 0 3.5 1 5.1 3 1.6-2 3.1-3 5.1-3 3.5 0 5.4 3.5 4.2 6.7-1.8 4.7-9.3 9.2-9.3 9.2z"/></svg>';
  window.lvCommentRowHtml=function(c,lm,ml,d,kind){
    var k=kind==="package"?"package":"product",id=String(c.id),uid=String(c.user_id||"");
    var liked=ml&&ml.has(id),n=Number((lm&&lm.get(id))||0);
    var nm=c.author_name||"Levromart user";
    var sz=d?"1.9rem":"2.4rem";
    var av=c.author_avatar_url?'<img src="'+esc(c.author_avatar_url)+'" class="product-comment-avatar" style="width:'+sz+';height:'+sz+';object-fit:cover;border-radius:50%" alt="" data-lvimg onload="this.classList.add(\'lv-ld\')">':avatarFallbackHtml(nm,sz,"product-comment-avatar",nm,c.user_id||nm);
    var edited=c.updated_at&&new Date(c.updated_at)-new Date(c.created_at)>3000?'<span class="muted lv-edited">· edited</span>':"";
    var body=window.lvMentionHtml?window.lvMentionHtml(c.content,c.author_name):esc(c.content);
    var lf=k==="package"?"togglePackageCommentLike":"toggleProductCommentLike",rf=k==="package"?"replyToPackageComment":"replyToProductComment";
    return '<div class="product-comment-row lv-cr'+(hiddenSet().has(id)?' lv-cr-hidden':'')+(String(id).indexOf("tmp-")===0?' lv-cr-pending':'')+'" data-comment-id="'+esc(id)+'" data-uid="'+esc(uid)+'" data-depth="'+(d||0)+'" style="'+(d?'margin-left:2.6rem;':'')+'">'
      +'<span class="lv-cr-av" role="button" tabindex="0" onclick="lvOpenAuthor(\''+esc(uid)+'\')">'+av+'</span>'
      +'<div class="product-comment-main"><div class="product-comment-head lv-cr-head"><button type="button" class="lv-cr-name" onclick="lvOpenAuthor(\''+esc(uid)+'\')">'+esc(nm)+'</button>'
      +'<button type="button" class="lv-cmore lv-cr-dots" onclick="lvCommentMenu(\''+k+'\',\''+esc(id)+'\')" aria-label="Comment options"><i class="fa-solid fa-ellipsis"></i></button></div>'
      +'<div class="product-comment-body">'+body+'</div>'
      +'<div class="lv-cr-meta"><span class="muted lv-cr-time">'+timeAgo(c.created_at)+'</span>'+edited+'<button type="button" class="lv-cr-reply" onclick="'+rf+'(\''+esc(id)+'\')">Reply</button></div>'
      +'</div>'
      +'<div class="lv-cr-actions"><button type="button" class="lv-cr-act product-comment-action'+(liked?' active':'')+'" onclick="'+lf+'(\''+esc(id)+'\')" aria-label="Like" aria-pressed="'+(liked?'true':'false')+'">'+HEART+'</button><span class="lv-cr-n">'+(n>0?n:'')+'</span></div>'
      +'</div>';
  };
  function openReport(kind,id){
    var R=["Spam or advert","Abusive or hateful","Misleading or scam","Something else"];
    var w=sheet("lvCmReport",'<span class="lv-cm-handle"></span><strong class="lv-cm-title">Report comment</strong>'+R.map(function(x,i){return '<button type="button" data-r="'+i+'"><i class="fa-regular fa-flag"></i><span>'+x+'</span></button>';}).join('')+'');
    w.querySelector(".lv-cm-card").addEventListener("click",async function(e){
      var b=e.target.closest("button");if(!b)return;
      if(b.dataset.r==null){close("lvCmReport");return;}
      close("lvCmReport");
      var r=await sb.from("comment_reports").insert({kind:kind,comment_id:id,reason:R[+b.dataset.r]});
      if(r.error&&!/duplicate|unique/i.test(r.error.message||"")){showToast("Could not send the report.","error");return;}
      showToast("Thanks, we'll review this comment.","success");
    });
  }
  window.lvCommentMenu=async function(kind,id){
    var r=rowOf(id),uid=r?r.dataset.uid:"",own=!!(session&&session.user&&String(session.user.id)===uid);
    var nm=(r&&r.querySelector(".lv-cr-name,.product-comment-head strong")||{}).textContent||"this user";
    var html='<span class="lv-cm-handle"></span>';
    if(own){
      html+='<button type="button" data-a="edit"><i class="fa-solid fa-pen"></i><span>Edit comment</span></button>'+
      '<button type="button" data-a="copy"><i class="fa-regular fa-copy"></i><span>Copy text</span></button>'+
      '<button type="button" data-a="delete" class="danger"><i class="fa-solid fa-trash"></i><span>Delete comment</span></button>';
    } else {
      var v=await vendorOf(uid),following=false;
      if(v&&session&&session.user){ try{ var f=await levroData.follows.isFollowing(session.user.id,v.id); following=!!(f&&f.data); }catch(_){} }
      if(v) html+='<button type="button" data-a="store"><i class="fa-solid fa-store"></i><span>View storefront</span></button>';
      if(v&&following) html+='<button type="button" data-a="unfollow"><i class="fa-solid fa-user-minus"></i><span>Unfollow '+esc(v.business_name||nm)+'</span></button>';
      html+='<button type="button" data-a="report"><i class="fa-regular fa-flag"></i><span>Report comment</span></button>'+
      '<button type="button" data-a="hide"><i class="fa-regular fa-eye-slash"></i><span>I don\'t want to see this</span></button>';
      var vend=v;
    }
    
    var w=sheet("lvCmMenu",html);
    w.querySelector(".lv-cm-card").addEventListener("click",async function(e){
      var b=e.target.closest("button[data-a]");if(!b)return;var a=b.dataset.a;close("lvCmMenu");
      if(a==="edit")openEdit(kind,id);
      else if(a==="copy"){var t=textOf(id);try{navigator.clipboard.writeText(t).then(function(){showToast("Copied.","success");});}catch(_){}}
      else if(a==="delete"){(kind==="package"?window.deletePackageComment:window.deleteProductComment)(id);}
      else if(a==="store"){ goStore(vend.id); }
      else if(a==="unfollow"){ var d=await levroData.follows.unfollow(session.user.id,vend.id); if(d.error){showToast("Could not unfollow.","error");return;} try{ var fs=window.followedVendorSet&&window.followedVendorSet(); if(fs&&fs.delete) fs.delete(String(vend.id)); }catch(_){} showToast("Unfollowed.","success"); }
      else if(a==="report"){ if(!session){showLogin();return;} openReport(kind,id); }
      else if(a==="hide"){ hideComment(id); showToast("Comment hidden.","success"); }
    });
  };
  function openEdit(kind,id){
    var w=sheet("lvCmEdit",
      '<span class="lv-cm-handle"></span><strong class="lv-cm-title">Edit comment</strong>'+
      '<textarea rows="4" maxlength="1000" aria-label="Edit your comment"></textarea>'+
      '<div class="lv-cm-row"><button type="button" class="cancel" data-a="x">Cancel</button><button type="button" class="save" data-a="save">Save</button></div>');
    var ta=w.querySelector("textarea");ta.value=textOf(id);
    setTimeout(function(){try{ta.focus();ta.setSelectionRange(ta.value.length,ta.value.length);}catch(_){}},60);
    w.querySelector(".lv-cm-card").addEventListener("click",async function(e){
      var b=e.target.closest("button[data-a]");if(!b)return;
      if(b.dataset.a==="x"){close("lvCmEdit");return;}
      var v=ta.value.trim();
      if(!v){showToast("A comment can't be empty.","error");return;}
      if(v===textOf(id)){close("lvCmEdit");return;}
      b.disabled=true;b.textContent="Saving…";
      var now=new Date().toISOString();
      var r=await sb.from(tbl(kind)).update({content:v,updated_at:now}).eq("id",id).eq("user_id",session.user.id).select("id");
      if(r.error||!r.data||!r.data.length){b.disabled=false;b.textContent="Save";showToast((r.error&&r.error.message)||"Could not save your edit.","error");return;}
      close("lvCmEdit");
      var row=rowOf(id);
      if(row){
        var body=row.querySelector(".product-comment-body");
        if(body){body.innerHTML=window.lvMentionHtml?window.lvMentionHtml(v,""):v.replace(/[&<>"]/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c];});}
        var head=row.querySelector(".product-comment-head");
        if(head&&!head.querySelector(".lv-edited")){var s=document.createElement("span");s.className="muted lv-edited";s.textContent="· edited";head.appendChild(s);}
      }
      showToast("Comment updated.","success");
    });
  }
})();

/* ---- pd-top-comment ---- */
/* comment button between heart and share: opens the comments sheet straight away */
window.lvOpenProductComments=function(id){
  var p=document.getElementById("productCommentsPanel");
  if(!p){ showToast("Comments aren't available here.","error"); return; }
  if(p.classList.contains("hidden")&&window.toggleProductComments) window.toggleProductComments(id);
};

/* ---- notif-prompt-relogin ---- */
/* logging out and back in counts as a fresh login: ask again if notifications are still off */
try{sb.auth.onAuthStateChange(function(ev){ if(ev==="SIGNED_OUT") window.__notifPromptShownFor=null; });}catch(_){}

/* ---- lv-campus-js ---- */
(function(){
  "use strict";
  var SUBS=[],DATA=null,loading=null,KIND={U:"University",P:"Polytechnic",E:"College of Education",C:"College"};
  function esc2(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];});}
  function load(){
    if(DATA) return Promise.resolve(DATA);
    if(loading) return loading;
    /* the school list and the schools people added are fetched at the same time, not one after the other
       (Home waits for both, so this saves a whole round trip on every first load) */
    var names=Promise.resolve().then(function(){return sb.rpc("campus_school_names");}).catch(function(){return null;});
    loading=fetch("/campuses.json").then(function(r){return r.json();}).then(function(rows){
      DATA=rows.map(function(r){var o={id:r[0],name:r[1],kind:r[2],fund:r[3],state:r[4],city:r[5],abbr:r[6],logo:!!r[7]};
        o.hay=(o.name+" "+o.abbr+" "+o.city+" "+o.state+" "+(KIND[o.kind]||"")).toLowerCase().replace(/[^a-z0-9 ]+/g," ");return o;});
      return names.then(function(x){
        SUBS=(x&&x.data)||[];
        SUBS.forEach(function(n){ if(n.status!=="approved") return; var id="custom:"+n.name;
          DATA.push({id:id,name:n.name,kind:"U",fund:"",state:"",city:"",abbr:"",logo:false,custom:true,hay:n.name.toLowerCase().replace(/[^a-z0-9 ]+/g," ")}); });
        return DATA;
      }).catch(function(){return DATA;});
    }).catch(function(){loading=null;DATA=[];return DATA;});
    return loading;
  }
  var byIdCache=null;
  function rec(id){
    if(!id) return null;
    if(id==="none") return {id:"none",name:"Not on a campus",none:true};
    if(id==="all") return {id:"all",name:"All campuses",all:true};
    if(String(id).indexOf("custom:")===0) return {id:id,name:String(id).slice(7),custom:true};
    if(!DATA) return null;
    if(!byIdCache){byIdCache=new Map();DATA.forEach(function(r){byIdCache.set(r.id,r);});}
    return byIdCache.get(id)||null;
  }
  function hue(s){var h=0;for(var i=0;i<s.length;i++)h=(h*31+s.charCodeAt(i))%360;return h;}
  function inits(r){
    var a=(r.abbr||"").trim(); if(a&&a.length<=5) return a.slice(0,4).toUpperCase();
    var w=String(r.name||"").replace(/\b(of|the|and|for|university|college|polytechnic|federal|state)\b/gi," ").trim().split(/\s+/).filter(Boolean);
    return ((w[0]||"?")[0]+((w[1]||"")[0]||"")).toUpperCase();
  }
  function logoHtml(r,big){
    if(r&&r.logo) return '<img src="/campus-logos/'+esc2(r.id)+'.webp" alt="" loading="lazy" decoding="async" onerror="this.parentNode.innerHTML=lvCampusIni(this.dataset.n||\'\')" data-n="'+esc2(r.id)+'">';
    return iniHtml(r);
  }
  function iniHtml(r){
    if(!r) return '<i class="fa-solid fa-location-dot"></i>';
    if(r.none) return '<i class="fa-solid fa-house"></i>';
    if(r.all) return '<i class="fa-solid fa-earth-africa"></i>';
    var h=hue(r.id||r.name||"x");
    return '<span class="lvc-ini" style="background:linear-gradient(135deg,hsl('+h+',58%,46%),hsl('+((h+40)%360)+',62%,34%))">'+esc2(inits(r))+'</span>';
  }
  window.lvCampusIni=function(id){return iniHtml(rec(id));};
  window.lvCampusLogoHtml=function(id){return logoHtml(rec(id));};
  window.lvCampuses=load;
  window.lvCampusById=function(id){return rec(id);};
  window.lvMyCampusId=function(){
    var p=null; try{p=(typeof profile!=="undefined"&&profile)?profile.campus_id:null;}catch(_){}
    if(p) return p; try{return localStorage.getItem("lv-campus")||"";}catch(_){return "";}
  };
  window.lvViewCampus=function(){try{return localStorage.getItem("lv-view-campus")||"all";}catch(_){return "all";}};
  window.lvCampusBtnHtml=function(id,label){
    var r=rec(id);
    return '<span class="ico">'+(r&&!r.none?(r.custom?'<i class="fa-solid fa-graduation-cap"></i>':logoHtml(r)):'<i class="fa-solid fa-graduation-cap"></i>')+'</span><span class="t">'+(r?esc2(r.name)+(r.state?'<small>'+esc2([r.city,r.state].filter(Boolean).join(", "))+'</small>':''):'<span style="color:var(--text-muted)">'+esc2(label||"Choose your campus")+'</span>')+'</span><i class="fa-solid fa-chevron-down" style="color:var(--text-muted);font-size:.8rem"></i>';
  };

  // Levi, the assistant: the Levromart app icon as a glassy badge (exact logo mark) with an "AI" spark and a live dot
  var MASCOT='<svg viewBox="0 0 80 80" width="74" height="74" aria-hidden="true"><defs><linearGradient id="lvcg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#34d399"/><stop offset=".55" stop-color="#0f9d6a"/><stop offset="1" stop-color="#065f46"/></linearGradient><linearGradient id="lvcr" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8b6bff"/><stop offset="1" stop-color="#3dffb4"/></linearGradient></defs>'
   +'<ellipse cx="40" cy="75" rx="19" ry="3" fill="rgba(0,0,0,.2)"/>'
   +'<rect x="9" y="9" width="62" height="62" rx="20" fill="none" stroke="url(#lvcr)" stroke-width="2.2" opacity=".9"/>'
   +'<rect x="13" y="13" width="54" height="54" rx="17" fill="url(#lvcg)"/>'
   +'<path d="M13 30q0-17 17-17h20q17 0 17 17v1q-27 -9-54 0z" fill="#fff" opacity=".16"/>'
   +'<g transform="translate(15 15) scale(.5)"><path d="M34.61 67.09A23 23 0 0 1 42.89 28.12" fill="none" stroke="#fff" stroke-width="10.3" stroke-linecap="round"/><path d="M65.39 32.91A23 23 0 0 1 57.11 71.88" fill="none" stroke="#fff" stroke-width="10.3" stroke-linecap="round"/><circle class="lvc-eye" cx="50" cy="50" r="9.8" fill="#fff"/></g>'
   +'<g transform="translate(58 14)"><circle r="9.5" fill="#1b0d3d"/><circle r="9.5" fill="none" stroke="#ffd21f" stroke-width="1.6"/><path d="M0 -5l1.5 3.5 3.5 1.5-3.5 1.5L0 5l-1.5-3.5-3.5-1.5 3.5-1.5z" fill="#ffd21f"/></g>'
   +'<circle class="lvc-ant" cx="16" cy="64" r="3.4" fill="#3dffb4"/></svg>';
  window.lvMascotSvg=MASCOT;
  var LINES=["Hi! I'm Levi. Pick your campus and I'll show you what's near you.","Tap your school's logo, it only takes a second.","Visiting another campus? Browse it any time from the Home page.","Can't find your school? Add it at the bottom, we'll sort it out."];

  // ---- is this school already on the list (or already suggested)?
  var STOP={of:1,the:1,and:1,for:1,university:1,college:1,polytechnic:1,school:1,federal:1,state:1,institute:1,uni:1,univ:1,poly:1,"in":1,at:1,nigeria:1,science:1,sciences:1,technology:1,education:1};
  function toks(s){return String(s||"").toLowerCase().replace(/[^a-z0-9 ]+/g," ").split(/\s+/).filter(Boolean);}
  function dupCandidates(input){
    var all=toks(input), key=all.filter(function(t){return !STOP[t];}), joined=all.join(""), out=[];
    if(!key.length) key=all;
    function tokIn(t,hayToks){ return hayToks.some(function(h){return h===t||(t.length>=4&&(h.indexOf(t)===0||t.indexOf(h)===0&&h.length>=4));}); }
    function score(name,abbr){
      var ht=toks(name), hk=ht.filter(function(t){return !STOP[t];}), ab=String(abbr||"").toLowerCase().replace(/[^a-z0-9]/g,"");
      if(ht.join("")===joined) return 100;
      if(ab&&ab.length>=2&&(all.indexOf(ab)>=0||joined===ab)) return 90;
      if(key.every(function(t){return tokIn(t,ht);})&&key.length>=1) return 70+Math.min(key.length,3)+10*Math.min(1,key.length/Math.max(1,hk.length));
      if(hk.length>=2&&hk.every(function(t){return tokIn(t,all);})) return 60;
      var ov=key.filter(function(t){return tokIn(t,ht);}).length; if(key.length>=2&&ov>=2&&ov/key.length>=.6) return 50;
      return 0;
    }
    (DATA||[]).forEach(function(r){ var sc=score(r.name,r.abbr); if(sc) out.push({r:r,sc:sc}); });
    (SUBS||[]).forEach(function(n){ if(n.status==="approved") return; var sc=score(n.name,""); if(sc) out.push({r:{id:"custom:"+n.name,name:n.name,custom:true,pending:true},sc:sc}); });
    out.sort(function(a,b){return b.sc-a.sc;}); return out.slice(0,5).map(function(x){return x.r;});
  }
  function dupDrawer(root,name,cands,onUse){
    var old=root.querySelector(".lvc-dup"); if(old) old.remove();
    var d=document.createElement("div"); d.className="lvc-dup";
    d.innerHTML='<div class="lvc-dup-back"></div><div class="lvc-dup-sheet"><div class="lvc-dup-grab"></div><h3>Is this your school?</h3><p>These look like “'+esc2(name)+'”. Pick yours so everyone ends up on the same page.</p><div class="lvc-dup-list">'
     +cands.map(function(r,i){return '<button type="button" class="lvc-dup-row" data-i="'+i+'"><span class="lvc-logo">'+(r.custom?'<i class="fa-solid fa-graduation-cap"></i>':logoHtml(r))+'</span><span class="t"><b>'+esc2(r.name)+'</b>'+(r.pending?'<small>Added by another student · awaiting confirmation</small>':(r.state?'<small>'+esc2([r.city,r.state].filter(Boolean).join(", "))+'</small>':''))+'</span><i class="fa-solid fa-chevron-right"></i></button>';}).join("")
     +'</div><button type="button" class="lvc-dup-new">No, add “'+esc2(name)+'” as a new school</button><small class="lvc-dup-note">New schools are checked by Levromart before they’re confirmed.</small></div>';
    root.appendChild(d); requestAnimationFrame(function(){d.classList.add("on");});
    function shut(){d.classList.remove("on");setTimeout(function(){d.remove();},220);}
    d.querySelector(".lvc-dup-back").addEventListener("click",shut);
    d.querySelector(".lvc-dup-new").addEventListener("click",function(){shut();onUse(rec("custom:"+name));});
    d.querySelector(".lvc-dup-list").addEventListener("click",function(e){var b=e.target.closest("[data-i]");if(!b)return;var r=cands[+b.dataset.i];shut();onUse(r.custom?rec(r.id):rec(r.id));});
  }
  window.lvOpenCampusPicker=function(opts){
    opts=opts||{}; var existing=document.getElementById("lvCampus"); if(existing) existing.remove();
    var w=document.createElement("div"); w.id="lvCampus"; w.setAttribute("role","dialog"); w.setAttribute("aria-modal","true");
    w.innerHTML='<div class="lvc-top">'+(opts.required?'<span style="width:.4rem"></span>':'<button type="button" class="lvc-x" aria-label="Close"><i class="fa-solid fa-arrow-left"></i></button>')+'<div class="lvc-title">'+esc2(opts.title||"Choose your campus")+'</div>'+(opts.skippable?'<button type="button" class="lvc-skip">Not now</button>':'')+'</div>'
     +'<div class="lvc-hero"><div class="lvc-mascot" role="button" aria-label="Levi">'+MASCOT+'</div><div class="lvc-bubble">'+esc2(LINES[0])+'</div></div>'
     +'<div class="lvc-search"><div class="lvc-sbox"><i class="fa-solid fa-magnifying-glass"></i><input type="search" placeholder="Search your school, e.g. UNILAG" autocomplete="off" autocapitalize="off" spellcheck="false"><button type="button" class="lvc-clear" aria-label="Clear"><i class="fa-solid fa-xmark"></i></button></div></div>'
     +'<div class="lvc-chips"></div><div class="lvc-scroll"><div class="lvc-count"></div><div class="lvc-grid"></div><div class="lvc-empty" style="display:none"></div><div class="lvc-sentinel" style="height:1px"></div></div>'
     +'<div class="lvc-foot">'+(opts.multi?'<button type="button" data-a="clear">Clear</button><button type="button" class="pri" data-a="done">Done</button>':'')+(opts.multi?'':(opts.allowAll?'<button type="button" class="pri" data-a="all"><img class="lvc-all-ico" src="/icons/campus-skyline.webp" width="22" height="22" alt="" aria-hidden="true"> All campuses</button>':'')+(opts.allowNone?'<button type="button" data-a="none"><i class="fa-solid fa-house"></i> Not on a campus</button>':'')+'<button type="button" data-a="custom"><i class="fa-solid fa-plus"></i> My school isn\'t here</button>')+'</div>'
     +'<div class="lvc-custom"><strong>Add your school</strong><input type="text" placeholder="Type your school\'s full name" maxlength="80"><div style="display:flex;gap:.6rem"><button type="button" class="lvc-chip" data-a="cancel" style="flex:1;padding:.75rem">Cancel</button><button type="button" class="lvc-chip on" data-a="addok" style="flex:1;padding:.75rem">Use this school</button></div></div>';
    document.body.appendChild(w); document.documentElement.style.overflow="hidden";
    var $=function(s){return w.querySelector(s);};
    var grid=$(".lvc-grid"),cnt=$(".lvc-count"),emp=$(".lvc-empty"),input=$(".lvc-sbox input"),clr=$(".lvc-clear"),chips=$(".lvc-chips"),sc=$(".lvc-scroll");
    var filter="all",q="",list=[],shown=0,PAGE=60,cur=opts.current||"";
    var multi=!!opts.multi,chosen=new Set(opts.selected||[]);
    function doneLabel(){var d=w.querySelector('[data-a="done"]');if(d)d.textContent="Done"+(chosen.size?" ("+chosen.size+")":"");}
    function close(){w.remove();document.documentElement.style.overflow="";if(io)io.disconnect();}
    function pick(r){close(); if(opts.onPick) opts.onPick(r);}
    var kinds=[["all","All"],["U","Universities"],["P","Polytechnics"],["E","Colleges of Education"],["C","Other colleges"]];
    chips.innerHTML=kinds.map(function(k){return '<button type="button" class="lvc-chip'+(k[0]===filter?' on':'')+'" data-k="'+k[0]+'">'+k[1]+'</button>';}).join("");
    function itemHtml(r){
      var sub=r.abbr&&r.abbr.length<=8?r.abbr:"";
      var tk=opts.taken&&opts.taken[r.id];
      return '<button type="button" class="lvc-item'+((multi?chosen.has(r.id):r.id===cur)?' sel':'')+(tk?' lvc-taken" disabled aria-disabled="true" data-tk="'+esc2(tk):'')+'" data-id="'+esc2(r.id)+'"><span class="lvc-logo">'+logoHtml(r)+'<span class="lvc-tick"><i class="fa-solid fa-check"></i></span></span><span class="lvc-name">'+esc2(r.name.replace(/,\s*[A-Z][a-z]+( State)?$/,""))+'</span>'+(sub?'<span class="lvc-sub">'+esc2(sub)+'</span>':'')+'</button>';
    }
    function apply(){
      var toks=q.toLowerCase().replace(/[^a-z0-9 ]+/g," ").split(/\s+/).filter(Boolean);
      list=(DATA||[]).filter(function(r){
        if(filter!=="all"&&r.kind!==filter) return false;
        for(var i=0;i<toks.length;i++) if(r.hay.indexOf(toks[i])<0) return false; return true;});
      if(toks.length){var t0=toks.join(" ");list.sort(function(a,b){
        function sc(r){var ab=(r.abbr||"").toLowerCase();return ab===t0?0:(r.name.toLowerCase().indexOf(t0)===0?1:(ab.indexOf(t0)===0?2:3));}
        return sc(a)-sc(b)||a.name.localeCompare(b.name);});}
      shown=0; grid.innerHTML=""; sc.scrollTop=0; more();
      cnt.textContent=list.length+(list.length===1?" school":" schools");
      emp.style.display=list.length?"none":"block";
      emp.innerHTML=list.length?"":'<i class="fa-regular fa-face-frown" style="font-size:1.6rem"></i><p>No school matches "'+esc2(q)+'".<br>Try a shorter name, or add your school below.</p>';
    }
    function more(){ if(shown>=list.length) return; var next=list.slice(shown,shown+PAGE); shown+=next.length; grid.insertAdjacentHTML("beforeend",next.map(itemHtml).join("")); }
    var io=null; if("IntersectionObserver" in window){io=new IntersectionObserver(function(es){if(es[0].isIntersecting)more();},{root:sc,rootMargin:"600px"});io.observe($(".lvc-sentinel"));}
    else sc.addEventListener("scroll",function(){if(sc.scrollTop+sc.clientHeight>sc.scrollHeight-800)more();},{passive:true});
    load().then(function(){ if(!document.body.contains(w)) return; if(cur&&!q){ } apply(); });
    var t=null; input.addEventListener("input",function(){clr.style.display=input.value?"block":"none";clearTimeout(t);t=setTimeout(function(){q=input.value.trim();apply();},120);});
    clr.addEventListener("click",function(){input.value="";clr.style.display="none";q="";apply();input.focus();});
    chips.addEventListener("click",function(e){var b=e.target.closest("[data-k]");if(!b)return;filter=b.dataset.k;chips.querySelectorAll(".lvc-chip").forEach(function(c){c.classList.toggle("on",c===b);});apply();});
    grid.addEventListener("click",function(e){var b=e.target.closest("[data-id]");if(!b)return;
      if(multi){var id=b.dataset.id;if(chosen.has(id))chosen.delete(id);else chosen.add(id);b.classList.toggle("sel",chosen.has(id));doneLabel();return;}
      var r=rec(b.dataset.id);if(r)pick(r);});
    var xb=$(".lvc-x"); if(xb) xb.addEventListener("click",function(){close();if(opts.onClose)opts.onClose();});
    if(multi) setTimeout(doneLabel,0);
    var sk=$(".lvc-skip"); if(sk) sk.addEventListener("click",function(){close();if(opts.onSkip)opts.onSkip();});
    var mas=$(".lvc-mascot"),bub=$(".lvc-bubble"),li=0;
    mas.addEventListener("click",function(){mas.classList.remove("hop");void mas.offsetWidth;mas.classList.add("hop");li=(li+1)%LINES.length;bub.textContent=LINES[li];});
    var custom=$(".lvc-custom"),cin=custom.querySelector("input");
    w.querySelector(".lvc-foot").addEventListener("click",function(e){var b=e.target.closest("[data-a]");if(!b)return;var a=b.dataset.a;
      if(a==="done"){close();if(opts.onDone)opts.onDone(Array.from(chosen));} else if(a==="clear"){chosen.clear();grid.querySelectorAll(".lvc-item.sel").forEach(function(n){n.classList.remove("sel");});doneLabel();} else if(a==="all") pick(rec("all")); else if(a==="none") pick(rec("none")); else if(a==="custom"){custom.classList.add("on");setTimeout(function(){cin.focus();},60);}});
    custom.addEventListener("click",function(e){var b=e.target.closest("[data-a]");if(!b)return;
      if(b.dataset.a==="cancel") custom.classList.remove("on");
      else{var v=cin.value.trim().replace(/\s+/g," ");if(v.length<3){cin.focus();return;}
        var cands=dupCandidates(v);
        if(!cands.length){pick(rec("custom:"+v));return;}
        dupDrawer(w,v,cands,function(r){pick(r);});}});
    if(opts.focusSearch) setTimeout(function(){input.focus();},300);
  };

  // ---- saving the chosen campus
  window.lvSaveCampus=async function(id){
    try{localStorage.setItem("lv-campus",id);}catch(_){}
    var uid=null; try{uid=session&&session.user&&session.user.id;}catch(_){}
    if(!uid){ try{var g=await sb.auth.getSession();uid=g&&g.data&&g.data.session&&g.data.session.user.id;}catch(_){} }
    if(!uid){ try{localStorage.setItem("lv-campus-pending",id);}catch(_){} return false; }
    var r=await sb.from("users").update({campus_id:id}).eq("id",uid);
    if(r.error){ try{localStorage.setItem("lv-campus-pending",id);}catch(_){} throw r.error; }
    try{localStorage.removeItem("lv-campus-pending");}catch(_){}
    if(String(id).indexOf("custom:")===0){
      try{
        var sr=await sb.rpc("submit_campus_school",{p_name:String(id).slice(7)});
        var row=sr&&sr.data&&(Array.isArray(sr.data)?sr.data[0]:sr.data);
        if(row&&row.status==="merged"&&row.merged_into){ await sb.from("users").update({campus_id:row.merged_into}).eq("id",uid); id=row.merged_into; try{localStorage.setItem("lv-campus",id);}catch(_){} }
        else if(row&&row.status==="pending"){ try{showToast("Thanks! We'll confirm your school shortly.","success");}catch(_){} }
      }catch(_){}
    }
    try{ if(profile) profile.campus_id=id; }catch(_){}
    try{ if(vendor) vendor.campus_id=id; }catch(_){}
    return true;
  };

  // ---- a "Your campus" row inside forms
  function fieldHtml(id){return '<div class="lv-campus-field"><button type="button" class="lv-campus-btn" data-lvcf>'+window.lvCampusBtnHtml(id)+'</button></div>';}
  function mountField(anchorEl,opt){
    if(!anchorEl||anchorEl.parentNode.querySelector("[data-lvcf-wrap='"+opt.key+"']")) return;
    var lab=document.createElement("label"); lab.textContent=opt.label||"Your campus"; lab.setAttribute("data-lvcf-wrap",opt.key);
    var wrap=document.createElement("div"); wrap.setAttribute("data-lvcf-wrap",opt.key); wrap.innerHTML=fieldHtml(opt.get());
    anchorEl.insertAdjacentElement("afterend",wrap); anchorEl.insertAdjacentElement("afterend",lab);
    var paint=function(){ wrap.innerHTML=fieldHtml(opt.get()); };
    wrap.addEventListener("click",function(e){ if(!e.target.closest("[data-lvcf]")) return;
      load().then(function(){ window.lvOpenCampusPicker({title:opt.title||"Choose your campus",current:opt.get(),allowNone:true,onPick:function(r){Promise.resolve(opt.set(r.id)).then(paint);}}); }); });
    load().then(paint);
  }
  window.__lvSignupCampus=window.__lvSignupCampus||"";
  function scan(){
    var sx=document.getElementById("signupExtraFields");
    var city=document.getElementById("loginCity");
    if(city&&!document.getElementById("lvSignupNotStudent")&&!city.parentNode.querySelector("[data-lvcf-wrap='signup']")){
      // (the tick is added right after the campus field is mounted, below)
    }
    if(city) mountField(city,{key:"signup",get:function(){return window.__lvSignupCampus;},set:function(id){window.__lvSignupCampus=id;return Promise.resolve();},title:"Which campus are you on?"});
    if(city&&!document.getElementById("lvSignupNotStudent")){
      var wrapEl=city.parentNode.querySelector("div[data-lvcf-wrap='signup']"), labEl=city.parentNode.querySelector("label[data-lvcf-wrap='signup']");
      if(wrapEl&&labEl){
        var tick=document.createElement("label"); tick.className="lv-su-nostu"; tick.id="lvSignupNotStudent";
        tick.innerHTML='<input type="checkbox" id="lvSuNoStu"><span>I\'m not a student</span>';
        labEl.insertAdjacentElement("beforebegin",tick);
        tick.querySelector("input").addEventListener("change",function(e){
          var on=e.target.checked; window.__lvSignupCampus=on?"none":""; labEl.classList.toggle("hidden",on); wrapEl.classList.toggle("hidden",on);
          if(!on){ var b=wrapEl.querySelector("[data-lvcf]"); if(b&&window.lvCampusBtnHtml) b.innerHTML=window.lvCampusBtnHtml(""); }
        });
      }
    }
    ["vaCity","veCity"].forEach(function(cid){
      var el=document.getElementById(cid);
      if(el&&window.lvMountVendorCampus) window.lvMountVendorCampus(el,cid);
    });
    mountHomeBar();
  }

  // ---- campus bar on Home
  function barHtml(){
    var v=window.lvViewCampus(),mine=window.lvMyCampusId(),r=v==="all"?null:rec(v);
    var chev='<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
    var pin='<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>';
    var allArt='<img class="lvcb-allart" src="/icons/campus-skyline.webp" width="30" height="30" alt="" aria-hidden="true">';
    return '<button type="button" class="lvcb-main" aria-label="Choose a campus"><span class="ico">'+(r?logoHtml(r):allArt)+'</span><span class="t"><b>'+esc2(r?r.name:"All campuses")+'</b></span><span class="chev">'+chev+'</span></button>'
      +'<div class="seg" role="tablist"><button type="button" role="tab" data-m="mine" aria-selected="'+(mine&&v===mine)+'" class="'+(mine&&v===mine?'on':'')+'">Mine</button><button type="button" role="tab" data-m="all" aria-selected="'+(v==="all")+'" class="'+(v==="all"?'on':'')+'">All</button></div>'
      +'<button type="button" class="lvcb-trophy" data-lb="1" aria-label="Vendor of the Week" title="Vendor of the Week"><i class="fa-solid fa-award"></i></button>';
  }
  function setView(id){
    try{localStorage.setItem("lv-view-campus",id);}catch(_){}
    var bar=document.getElementById("lvCampusBar");
    if(bar){ var h0=barHtml(); bar.innerHTML=h0; bar.__lvH=h0; spotIcon(bar); }
    try{window.lvApplyCampusScope&&window.lvApplyCampusScope();}catch(_){}
    try{ window.lbRerender&&window.lbRerender(); }catch(_){}
    try{ if(document.getElementById("vendorsMap")&&typeof renderVendorsMap==="function") setTimeout(renderVendorsMap,60); }catch(_){}
    setTimeout(function(){ try{window.lvApplyCampusScope&&window.lvApplyCampusScope();}catch(_){} },30);
    // fast path: re-filter the catalogue already in memory and repaint only the grid
    try{
      var grid=document.getElementById("productGrid");
      var mem=window.__homeBrowseIdxMem, raw=null;
      if(mem){ var slot=Math.floor(Date.now()/600000); raw=mem.get("levro-browse-idx3:"+slot+":all:all")||null; }
      var plainHome=!(typeof currentSectorId!=="undefined"&&currentSectorId)&&!(typeof currentHomeCategoryId!=="undefined"&&currentHomeCategoryId);
      if(grid&&raw&&plainHome&&typeof filterHomeProducts==="function"){
        var idx=id==="all"?raw:raw.filter(function(x){return x.campus_id===id;});
        window.__homeBrowseIndex=idx; window.__homeFullIndex=idx;
        try{
          var allCats=window.__levroAllCategories||[], rail=document.querySelector("#app .levro-home-cat-rail");
          if(rail&&allCats.length&&typeof homeCategoryRailHtml==="function"){
            var have=new Set(idx.map(function(x){return String(x.category_id);}));
            var cats=allCats.filter(function(c){return c.parent_category_id&&have.has(String(c.id));});
            if(cats.length){ window.__levroRailCategories=cats; var tmp=document.createElement("div"); tmp.innerHTML=homeCategoryRailHtml(cats); rail.replaceWith(tmp.firstElementChild); }
          }
        }catch(_){}
        grid.style.transition="opacity .12s"; grid.style.opacity=".45";
        Promise.resolve(filterHomeProducts()).catch(function(){}).then(function(){ grid.style.opacity=""; });
        return;
      }
    }catch(_){}
    window.__homeFullIndex=null;
    try{navigate("home",{},false);}catch(_){}
  }
  // the trophy button turns into a crown when there is a Vendor of the Week
  function spotIcon(bar){
    try{ if(!window.lvVendorSpot) return; window.lvVendorSpot().then(function(sp){ var b=bar.querySelector(".lvcb-trophy"); if(!b||!sp) return; var okv=function(x){ return x&&(typeof window.lvVendorInScope!=="function"||window.lvVendorInScope(x.vendor_id)!==false); }; var lead=(sp.leaders||[]).filter(okv)[0]; var w=lead||(okv(sp.winner)?sp.winner:null); var i=b.querySelector("i"); if(w){ i.className="fa-solid fa-award"; b.title=(lead?"Leading this week: ":"Vendor of the Week: ")+w.business_name; b.setAttribute("aria-label",b.title);
      var old=b.querySelector(".lvcb-badge"); if(old) old.remove();
      var ini=String(w.business_name||"?").trim().slice(0,1).toUpperCase();
      b.insertAdjacentHTML("beforeend",'<span class="lvcb-badge">'+(w.logo_url?'<img src="'+String(w.logo_url).replace(/"/g,"&quot;")+'" alt="" draggable="false" onerror="this.replaceWith(document.createTextNode(\''+ini.replace(/'/g,"")+'\'))">':ini)+'</span>'); } }); }catch(_){}
  }
  // change the campus view from anywhere without leaving the page (Home repaints its own grid, other pages just re-filter)
  window.lvSetViewCampus=function(id){
    if(document.getElementById("productGrid")){ var rv=setView(id); try{ document.dispatchEvent(new Event("lv-spot-changed")); }catch(_){} return rv; }   // the winner banner and "Who's winning?" change at once
    try{localStorage.setItem("lv-view-campus",id);}catch(_){}
    var bar=document.getElementById("lvCampusBar"); if(bar){ var h0=barHtml(); bar.innerHTML=h0; bar.__lvH=h0; spotIcon(bar); }
    try{window.lvApplyCampusScope&&window.lvApplyCampusScope();}catch(_){}
    try{window.lbRerender&&window.lbRerender();}catch(_){}
    window.__homeFullIndex=null;
  };
  // one delegated handler on the document: the bar can be rebuilt or restored from a saved page at any time, and a listener on the
  // element itself would be lost (taps then did nothing until a refresh)
  if(!window.__lvBarDelegated){ window.__lvBarDelegated=true; document.addEventListener("click",function(e){
    var bar=e.target.closest&&e.target.closest("#lvCampusBar"); if(!bar) return;
      if(e.target.closest("[data-lb]")){ try{navigate("leaderboard");}catch(_){} return; }
      var seg=e.target.closest("[data-m]");
      if(seg){ var m=seg.dataset.m; if(m==="all") setView("all"); else { var mine=window.lvMyCampusId(); if(mine&&mine!=="none") setView(mine); else window.lvOpenCampusPicker({title:"Choose your campus",current:"",allowNone:true,onPick:function(r){window.lvSaveCampus(r.id).catch(function(){}).then(function(){ if(r.id!=="none") setView(r.id); else bar.innerHTML=barHtml(); });}}); } return; }
      if(e.target.closest(".lvcb-main")) load().then(function(){ window.lvOpenCampusPicker({title:"Browse a campus",current:window.lvViewCampus(),allowAll:true,onPick:function(r){setView(r.all?"all":r.id);}}); });
  }); }
  function mountHomeBar(){
    var grid=document.getElementById("productGrid"); if(!grid) return;
    var bar=document.getElementById("lvCampusBar");
    // where the bar belongs: just above the banners. Before the banners exist (the quick start-up page, or banners that
    // failed to load) that is the top of the (empty) banner box, never further down under "Trending products", so the
    // bar no longer shows up in the middle of the page and then jumps back to the top.
    var vp=document.getElementById("homePromotionalViewport"), car=vp&&(vp.closest("section")||vp.parentElement);
    var hero=car?null:document.querySelector("#app .levro-home-hero");
    var browse=(car||hero)?null:document.getElementById("browseSection");
    if(!car&&!hero&&(!browse||!browse.parentNode)) return;
    function placed(b){ return car?(b.parentNode===car.parentNode&&b.nextElementSibling===car):hero?(b.parentNode===hero&&hero.firstElementChild===b):(b.nextElementSibling===browse); }
    function put(b){ if(placed(b)) return; if(car) car.parentNode.insertBefore(b,car); else if(hero) hero.insertBefore(b,hero.firstChild); else browse.parentNode.insertBefore(b,browse); }
    if(bar){
      if(!bar.dataset.painted) {bar.innerHTML=barHtml();bar.dataset.painted="1";}
      put(bar);
      return;
    }
    var kept=window.__lvBarStash;
    if(kept&&!kept.isConnected&&kept.dataset.painted){   // reuse the bar from the last Home visit: its logo is already decoded, so nothing blinks
      window.__lvBarStash=null; bar=kept; put(bar);
      var h=barHtml(); if(bar.__lvH!==h){ bar.innerHTML=h; bar.__lvH=h; spotIcon(bar); }
      return;
    }
    bar=document.createElement("div"); bar.id="lvCampusBar"; put(bar);
    load().then(function(){var h=barHtml();bar.innerHTML=h;bar.__lvH=h;bar.dataset.painted="1"; spotIcon(bar);});
  }

  // ---- ask people who haven't chosen yet
  var asked=false,vAsked=false;
  function gate(){
    try{
      if(!vAsked&&typeof session!=="undefined"&&session&&typeof vendor!=="undefined"&&vendor&&vendor.id&&typeof profile!=="undefined"&&profile&&profile.role!=="admin"&&!document.getElementById("lvCampus")&&!document.getElementById("lvSetup")&&typeof window.lvVendorSetup==="function"){
        vAsked=true; window.lvVendorSetup(); return;
      }
      if(asked||typeof session==="undefined"||!session||typeof profile==="undefined"||!profile) return;
      if(document.getElementById("lvCampus")||(document.getElementById("loginModal")&&!document.getElementById("loginModal").classList.contains("hidden"))) return;
      if(profile.campus_id) return;
      if(typeof vendor!=="undefined"&&vendor&&vendor.id) return;
      var pend=null; try{pend=localStorage.getItem("lv-campus-pending");}catch(_){}
      if(pend){ window.lvSaveCampus(pend).catch(function(){}); asked=true; return; }
      var skipAt=0; try{skipAt=Number(sessionStorage.getItem("lv-campus-skip")||0);}catch(_){}
      if(skipAt) return;
      // already chosen on this device (the choice just has not reached the account): use it quietly, never ask again
      var saved=""; try{saved=localStorage.getItem("lv-campus")||"";}catch(_){}
      if(saved&&saved!=="pending"){ asked=true; window.lvSaveCampus(saved).catch(function(){}); return; }
      // said "not now" in the last two weeks: leave it
      var laterAt=0; try{laterAt=Number(localStorage.getItem("lv-campus-later")||0);}catch(_){}
      if(laterAt&&Date.now()-laterAt<14*24*3600*1000) return;
      if(profile.role==="admin") return;
      asked=true;
      load().then(function(){ window.lvOpenCampusPicker({title:"Which campus are you on?",current:"",allowNone:true,skippable:true,
        onPick:function(r){window.lvSaveCampus(r.id).then(function(){try{showToast("Campus saved.","success");}catch(_){}}).catch(function(){try{showToast("Couldn't save your campus.","error");}catch(_){}});},
        onSkip:function(){try{sessionStorage.setItem("lv-campus-skip","1");localStorage.setItem("lv-campus-later",String(Date.now()));}catch(_){}}}); });
    }catch(_){}
  }
  try{ new MutationObserver(function(){ scan(); }).observe(document.body,{childList:true,subtree:true}); }catch(_){}
  setInterval(gate,2500); setTimeout(scan,600);
  try{ sb.auth.onAuthStateChange(function(ev){ if(ev==="SIGNED_OUT"){ try{localStorage.removeItem("lv-view-campus");}catch(_){} asked=false; window.__lvSignupCampus=""; try{sessionStorage.removeItem("lv-campus-skip");}catch(_){} } }); }catch(_){}
})();

/* ---- request-photos-js ---- */
/* photos on buyer requests + the vendor's "which requests do I receive" setting */
window.__reqPhotos=window.__reqPhotos||[];
function reqPhotosPaint(){
  var box=document.getElementById("reqPhotoBox"); if(!box) return;
  var list=window.__reqPhotos||[];
  var pick="document.getElementById('reqPhotoInput').click()";
  if(!list.length){
    box.className="req-photos empty";
    box.innerHTML='<button type="button" class="req-drop" onclick="'+pick+'"><span class="rd-ico"><i class="fa-solid fa-cloud-arrow-up"></i></span><b>Add photos</b><small>Up to 4 · helps vendors send the right offer</small></button>';
    return;
  }
  box.className="req-photos";
  box.innerHTML=list.map(function(p,i){return '<div class="req-ph"><img src="'+p.url+'" alt=""><button type="button" aria-label="Remove photo" onclick="reqPhotoRemove('+i+')"><i class="fa-solid fa-xmark"></i></button></div>';}).join("")
   +(list.length<4?'<button type="button" class="req-ph add" onclick="'+pick+'"><i class="fa-solid fa-plus"></i><span>Add</span></button>':'');
}
async function reqPhotosPicked(e){
  var files=Array.prototype.slice.call(e.target.files||[]); e.target.value="";
  var room=4-(window.__reqPhotos||[]).length;
  for(var i=0;i<files.length&&i<room;i++){
    var f=files[i]; if(!/^image\//.test(f.type)) continue;
    try{ var small=await lvPrepareImageFile(f,1600); window.__reqPhotos.push({file:small,url:URL.createObjectURL(small)}); (window.__reqDraftPhotos=window.__reqDraftPhotos||[]).push(await reqFileToDataUrl(small)); }
    catch(_){ showToast("Couldn't read one of the photos.","error"); }
  }
  if(files.length>room) showToast("You can add up to 4 photos.","info");
  reqPhotosPaint(); reqDraftSave();
}
function reqPhotoRemove(i){ var p=(window.__reqPhotos||[]).splice(i,1)[0]; if(p) try{URL.revokeObjectURL(p.url);}catch(_){} (window.__reqDraftPhotos||[]).splice(i,1); reqPhotosPaint(); reqDraftSave(); }
/* A phone can reload the page while its photo picker is open (the camera / gallery takes the memory), which used to wipe the
   form and drop the person back on the home page. The form and the picked photos are kept for a few minutes so they survive. */
var REQ_DRAFT_KEY="lv-req-draft";
function reqDraftRead(){ try{ var d=JSON.parse(sessionStorage.getItem(REQ_DRAFT_KEY)||"null"); return d&&Date.now()-d.t<30*60*1000?d:null; }catch(_){ return null; } }
function reqDraftClear(){ try{ sessionStorage.removeItem(REQ_DRAFT_KEY); }catch(_){} }
function reqDraftSave(){
  if(!document.getElementById("reqTitle")) return;
  var g=function(id){ var el=document.getElementById(id); return el?el.value:""; };
  var typeEl=document.querySelector('input[name="reqType"]:checked');
  var d={t:Date.now(),title:g("reqTitle"),desc:g("reqDesc"),city:g("reqCity"),type:typeEl?typeEl.value:"buy",sector:g("reqSector"),category:g("reqCategory"),photos:window.__reqDraftPhotos||[]};
  try{ sessionStorage.setItem(REQ_DRAFT_KEY,JSON.stringify(d)); }
  catch(_){ d.photos=[]; try{ sessionStorage.setItem(REQ_DRAFT_KEY,JSON.stringify(d)); }catch(__){} }
}
function reqFileToDataUrl(file){ return new Promise(function(res){ var r=new FileReader(); r.onload=function(){ res(String(r.result||"")); }; r.onerror=function(){ res(""); }; r.readAsDataURL(file); }); }
async function reqDraftRestore(){
  var d=reqDraftRead(); if(!d||!document.getElementById("reqTitle")) return;
  var set=function(id,v){ var el=document.getElementById(id); if(el&&v!=null&&v!=="") el.value=v; };
  set("reqTitle",d.title); set("reqDesc",d.desc); set("reqCity",d.city);
  var radio=document.querySelector('input[name="reqType"][value="'+(d.type==="rent"?"rent":"buy")+'"]'); if(radio) radio.checked=true;
  try{ updateRequestFormFields(); }catch(_){}
  if(d.sector){ set("reqSector",d.sector); var sec=(typeof sectors!=="undefined"?sectors:[]).find(function(x){return String(x.id)===String(d.sector);}); var sl=document.getElementById("reqSectorLabel"); if(sl&&sec) sl.textContent=sec.name; try{ updateRequestCategoryOptions(); }catch(_){} }
  if(d.category){ set("reqCategory",d.category); var cat=(window.__categories||[]).find(function(x){return String(x.id)===String(d.category);}); var cl=document.getElementById("reqCategoryLabel"); if(cl&&cat) cl.textContent=cat.name; }
  if((window.__reqPhotos||[]).length){ reqPhotosPaint(); return; }
  window.__reqDraftPhotos=[];
  for(var i=0;i<(d.photos||[]).length&&i<4;i++){
    try{ var blob=await (await fetch(d.photos[i])).blob(); var f=new File([blob],"photo-"+i+".jpg",{type:blob.type||"image/jpeg"}); window.__reqPhotos.push({file:f,url:URL.createObjectURL(f)}); window.__reqDraftPhotos.push(d.photos[i]); }catch(_){}
  }
  reqPhotosPaint();
}
document.addEventListener("input",function(e){ var id=e.target&&e.target.id; if(id==="reqTitle"||id==="reqDesc"||id==="reqCity") reqDraftSave(); },true);
document.addEventListener("change",function(e){ if(e.target&&e.target.name==="reqType") reqDraftSave(); },true);
document.addEventListener("click",function(e){
  if(e.target.closest&&e.target.closest("#reqPhotoBox .req-drop, #reqPhotoBox .req-ph.add")) reqDraftSave();
},true);
/* A phone can reload the whole page while its photo picker is open. Remember where the person was when any file picker
   opens; if the page comes back reloaded (the picker never reports back), open that screen again instead of the home page. */
(function(){
  var KEY="lv-picker-resume";
  document.addEventListener("click",function(e){
    var t=e.target; if(!t||t.tagName!=="INPUT"||t.type!=="file") return;
    try{ sessionStorage.setItem(KEY,JSON.stringify({t:Date.now(),view:typeof currentView!=="undefined"?currentView:"",params:typeof currentViewParams!=="undefined"?currentViewParams:{}})); }catch(_){}
  },true);
  /* the page survived the picker (it got focus back and is still here): nothing to resume */
  window.addEventListener("focus",function(){ setTimeout(function(){ try{ sessionStorage.removeItem(KEY); }catch(_){} },8000); });
  var r=null; try{ r=JSON.parse(sessionStorage.getItem(KEY)||"null"); }catch(_){}
  if(!r||!r.view||Date.now()-r.t>3*60*1000) return;
  var tries=0, timer=setInterval(function(){
    tries++;
    if(tries>60){ clearInterval(timer); return; }
    if(typeof session==="undefined"||!session||typeof navigate!=="function"||typeof currentView==="undefined"||!currentView) return;
    clearInterval(timer);
    try{ sessionStorage.removeItem(KEY); }catch(_){}
    if(currentView!==r.view) navigate(r.view,r.params||{},false);
  },250);
})();
function reqPhotosHtml(photos){
  var l=Array.isArray(photos)?photos.filter(Boolean):[]; if(!l.length) return "";
  window.__reqPhotoSets=window.__reqPhotoSets||[]; var k=window.__reqPhotoSets.push(l)-1;
  return '<div class="req-ph-row">'+l.map(function(u,i){return '<button type="button" class="req-ph-thumb" onclick="event.stopPropagation();reqPhotoOpen('+k+','+i+')"><img src="'+esc(u)+'" alt="Requested item photo" loading="lazy"></button>';}).join("")+'</div>';
}
function reqPhotoOpen(k,i){
  var l=(window.__reqPhotoSets||[])[k]||[]; if(!l.length) return;
  var w=document.createElement("div"); w.className="req-lightbox";
  w.innerHTML='<button type="button" class="x" aria-label="Close"><i class="fa-solid fa-xmark"></i></button><div class="strip">'+l.map(function(u){return '<img src="'+esc(u)+'" alt="">';}).join("")+'</div><div class="n">'+(i+1)+' / '+l.length+'</div>';
  document.body.appendChild(w);
  var strip=w.querySelector(".strip"); strip.scrollLeft=strip.clientWidth*i;
  strip.addEventListener("scroll",function(){w.querySelector(".n").textContent=(Math.round(strip.scrollLeft/strip.clientWidth)+1)+" / "+l.length;},{passive:true});
  w.addEventListener("click",function(e){ if(e.target===w||e.target.closest(".x")) w.remove(); });
}
async function setVendorRequestPref(v){
  if(!vendor||!vendor.id) return;
  var r=await sb.from("vendors").update({request_pref:v}).eq("id",vendor.id);
  if(r.error){ showToast(r.error.message||"Couldn't save that setting.","error"); return; }
  vendor.request_pref=v;
  showToast(v==="all"?"You'll see all customer requests.":v==="sector"?"You'll only see requests in your sector.":"Customer requests are off.","success");
  try{ await navigate("vendorRequests",{},false); }catch(_){}
}

/* ---- lv-campus2-js ---- */
(function(){
  "use strict";
  var LEVELS=[["Undergraduate",["100 Level","200 Level","300 Level","400 Level","500 Level","600 Level"]],["Pre-degree / A-Level / Foundation",["A-Level","JUPEB","IJMB","Pre-degree","Remedial / Foundation"]],["Polytechnic / College",["ND 1","ND 2","HND 1","HND 2","NCE 1","NCE 2","NCE 3","Diploma / Certificate"]],["Postgraduate",["PGD","Masters (MSc / MA / MBA)","MPhil","PhD","Other postgraduate programme"]]];
  function e2(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];});}
  function V(){try{return(typeof vendor!=="undefined"&&vendor&&vendor.id)?vendor:null;}catch(_){return null;}}
  function toast(m,t){try{showToast(m,t||"info");}catch(_){}}

  // ---------- where the vendor operates
  function getOps(){var v=V();if(v) return {scope:v.operating_scope||"one",list:(v.operating_campuses||[]).slice()};
    try{return JSON.parse(localStorage.getItem("lv-vendor-ops")||"null")||{scope:"one",list:[]};}catch(_){return {scope:"one",list:[]};}}
  function saveOps(st){
    var v=V(); var major=window.lvMyCampusId();
    if(st.scope==="multiple"&&major&&major!=="none"&&st.list.indexOf(major)<0) st.list.push(major);
    try{localStorage.setItem("lv-vendor-ops",JSON.stringify(st));}catch(_){}
    if(!v){ try{localStorage.setItem("lv-vendor-ops-pending","1");}catch(_){} return Promise.resolve(); }
    return sb.from("vendors").update({operating_scope:st.scope,operating_campuses:st.list}).eq("id",v.id).then(function(r){ if(r.error) throw r.error; v.operating_scope=st.scope; v.operating_campuses=st.list; });
  }
  function pickMany(st,done){
    window.lvCampuses().then(function(){ window.lvOpenCampusPicker({title:"Campuses you sell on",multi:true,selected:st.list,onDone:function(ids){st.list=ids;done(st);}}); });
  }
  function chipsHtml(st){
    if(st.scope!=="multiple") return "";
    var major=window.lvMyCampusId(); var ids=st.list.slice(); if(major&&major!=="none"&&ids.indexOf(major)<0) ids.unshift(major);
    return '<div class="lvv-chips">'+ids.map(function(id){var r=window.lvCampusById(id);return '<span>'+e2(r?(r.abbr&&r.abbr.length<=8?r.abbr:r.name):id)+'</span>';}).join("")+'</div>';
  }
  var forceStudent=false;
  function isNotStudent(){ var m=window.lvMyCampusId(); return m==="none"&&!forceStudent; }
  function notStudentHtml(on){
    return '<label class="lvv-notstudent'+(on?' on':'')+'"><input type="checkbox" id="lvNotStudent"'+(on?' checked':'')+'><span><b>I\'m not a student</b><small>'+(on?'No university or student ID needed. Everyone on Levromart can buy from you.':'Tick this if you are not in a school. You will skip the university and student ID steps.')+'</small></span></label>';
  }
  function blockHtml(){
    var st=getOps(),major=window.lvMyCampusId();
    if(isNotStudent()) return notStudentHtml(true);
    return notStudentHtml(false)+'<label>Major campus</label><div class="lv-campus-field"><button type="button" class="lv-campus-btn" data-a="major">'+window.lvCampusBtnHtml(major&&major!=="none"?major:"","Choose your major campus")+'</button></div>'
     +'<p class="lvv-hint">Your major campus is the one shown on your store, vendor cards and featured listings.</p>'
     +'<label>Where do you sell?</label><div class="lvv-seg">'+[["one","One campus"],["multiple","Selected campuses"],["all","All campuses"]].map(function(o){return '<button type="button" data-s="'+o[0]+'" class="'+(st.scope===o[0]?'on':'')+'">'+o[1]+'</button>';}).join("")+'</div>'
     +(st.scope==="multiple"?'<button type="button" class="lv-campus-btn" data-a="many"><span class="ico"><i class="fa-solid fa-list-check"></i></span><span class="t">'+(st.list.length?st.list.length+" campus"+(st.list.length===1?"":"es")+" selected":"Choose campuses")+'<small>Tick every campus you deliver to or sell on</small></span><i class="fa-solid fa-chevron-down" style="color:var(--text-muted);font-size:.8rem"></i></button>'+chipsHtml(st):'')
     +'<p class="lvv-hint">'+(st.scope==="one"?"Customers on your campus will see your products.":st.scope==="multiple"?"Customers on every campus you tick will see your products.":"Customers on every campus will see your products.")+'</p>';
  }
  window.lvMountVendorCampus=function(anchor){
    var host=anchor.parentNode; if(host.querySelector("[data-lvv]")) return;
    var wrap=document.createElement("div"); wrap.className="lvv"; wrap.setAttribute("data-lvv","1");
    anchor.insertAdjacentElement("afterend",wrap);
    function syncSV(){ var sv=host.querySelector("[data-lvsv]"); if(sv) sv.style.display=""; try{ var c=sv&&sv.querySelector("#svNotStudent"); if(c&&c.checked!==isNotStudent()) c.click(); }catch(_){} }
    function paint(){ wrap.innerHTML=blockHtml(); syncSV(); }
    window.lvCampuses().then(function(){ paint(); window.lvSvNotStudent=isNotStudent(); mountSV(wrap); syncSV(); });
    wrap.addEventListener("change",function(e){
      if(!e.target||e.target.id!=="lvNotStudent") return;
      if(e.target.checked){
        forceStudent=false;
        window.lvSaveCampus("none").then(function(){ return saveOps({scope:"all",list:[]}); }).then(paint).catch(function(){ toast("Couldn't save that. Check your connection and try again.","error"); e.target.checked=false; });
      } else { forceStudent=true; paint(); }
    });
    wrap.addEventListener("click",function(e){
      var b=e.target.closest("[data-a],[data-s]"); if(!b) return;
      if(b.dataset.a==="major"){ window.lvCampuses().then(function(){ window.lvOpenCampusPicker({title:"Your major campus",current:window.lvMyCampusId(),onPick:function(r){ window.lvSaveCampus(r.id).then(paint).catch(function(){toast("Couldn't save your campus.","error");}); }}); }); }
      else if(b.dataset.s){ var st=getOps(); st.scope=b.dataset.s; saveOps(st).then(function(){ paint(); if(st.scope==="multiple"&&!st.list.length) pickMany(st,function(s2){saveOps(s2).then(paint).catch(function(){toast("Couldn't save.","error");});}); }).catch(function(){toast("Couldn't save.","error");}); }
      else if(b.dataset.a==="many"){ var st2=getOps(); pickMany(st2,function(s3){saveOps(s3).then(paint).catch(function(){toast("Couldn't save.","error");});}); }
    });
  };
  window.lvMountSV=mountSV;
  // the page's own button calls this first: sends the verification block, and stops the page from sending if something there is missing
  window.lvSvSubmitAll=async function(){
    try{
      var b=document.querySelector("#app .lv-sv[data-lvsv]"); if(!b||!b.__lvSubmit||!b.querySelector("[data-go]")) return true;
      var ok=await b.__lvSubmit(); return ok!==false;
    }catch(_){ return true; }
  };
  // asked right after a vendor picks their major campus
  window.lvVendorScopeSheet=function(){
    var old=document.getElementById("lvScope"); if(old) old.remove();
    var w=document.createElement("div"); w.id="lvScope"; w.className="lv-cm";
    w.innerHTML='<div class="lv-cm-back"></div><div class="lv-cm-card lv-scope-card" role="dialog" aria-modal="true"><span class="lv-cm-handle"></span><strong class="lv-cm-title">Where do you sell?</strong>'
     +'<button type="button" class="opt" data-s="one"><span>Only my campus</span><small>Just the campus you picked</small></button>'
     +'<button type="button" class="opt" data-s="multiple"><span>Selected campuses</span><small>Choose the campuses you sell on</small></button>'
     +'<button type="button" class="opt" data-s="all"><span>All campuses</span><small>Everyone on the app can buy from you</small></button></div>';
    document.body.appendChild(w);
    w.addEventListener("click",function(e){ var b=e.target.closest("[data-s]"); if(!b) return;
      var st=getOps(); st.scope=b.dataset.s; w.remove();
      saveOps(st).then(function(){ if(st.scope==="multiple") pickMany(st,function(s2){saveOps(s2).catch(function(){});}); toast("Saved.","success"); }).catch(function(){toast("Couldn't save.","error");}); });
  };

  // ---------- student verification
  var svMem={}, SIGNED={};
  var DOCF=["id_card_url","biodata_url","selfie_url"];
  window.lvSignedUrl=function(u){ return (u&&SIGNED[u])||u; };
  // turns private "sbdoc:" paths into short-lived links. keepRaw leaves the row's own values alone and only fills the lookup.
  window.lvSignDocs=async function(row,keepRaw){
    try{
      if(!row) return row; var raws=DOCF.map(function(f){return row[f];}).filter(function(x){return x&&String(x).indexOf("sbdoc:")===0&&!SIGNED[x];});
      if(raws.length){
        var r=await sb.storage.from("vendor-docs").createSignedUrls(raws.map(function(x){return x.slice(6);}),3600);
        ((r&&r.data)||[]).forEach(function(d,i){ if(d&&d.signedUrl) SIGNED[raws[i]]=d.signedUrl; });
      }
      if(!keepRaw) DOCF.forEach(function(f){ if(row[f]&&SIGNED[row[f]]) row[f]=SIGNED[row[f]]; });
    }catch(_){}
    return row;
  };
  function levelOptions(sel){return '<option value="">Select your level</option>'+LEVELS.map(function(g){return '<optgroup label="'+g[0]+'">'+g[1].map(function(l){return '<option '+(l===sel?'selected':'')+'>'+l+'</option>';}).join("")+'</optgroup>';}).join("");}
  function mountSV(after,cb){
    if(after.parentNode.querySelector("[data-lvsv]")) return;
    var box=document.createElement("div"); box.className="lv-sv"; box.setAttribute("data-lvsv","1");
    after.insertAdjacentElement("afterend",box);
    var v=V(), row=null, files={id:null,bio:null}, face=null, warmed=false, up_done={}, pend={}, noDocs=false, notStu=!!window.lvSvNotStudent;
    // on the vendor apply / edit pages there is ONE button for the whole page: it sends this block too, so no second "Submit for review"
    var merged=!after.closest("#lvSetup"); box.__merged=merged; if(merged) box.classList.add("lv-sv-merged");
    function isPdfUrl(u){ return /\.pdf(\?|$)/i.test(String(u||"")); }
    function notPdf(d){ return d&&!(d.type==="application/pdf"||isPdfUrl(typeof d==="string"?d:d.name)); }
    function fthumb(f,url,label,icon){
      if(!f&&!url) return '<i class="'+icon+'"></i>'+label;
      if((f&&f.pdf)||(!f&&isPdfUrl(url))) return '<i class="fa-regular fa-file-pdf"></i><span>'+(f&&f.name?e2(f.name.slice(0,20)):label+' (PDF)')+'</span>';
      return '<img src="'+(f?f.url:e2(window.lvSignedUrl(url)))+'" alt=""><span>'+label+'</span>';
    }
    function stBadge(){ if(!row) return ""; var t={pending:["pending","fa-hourglass-half","Under review"],approved:["approved","fa-circle-check",row.not_student?"Verified seller":"Verified student"],rejected:["rejected","fa-circle-xmark","Needs attention"]}[row.status]||["pending","fa-hourglass-half","Under review"];
      if(row.matric_pending&&!row.not_student&&row.status!=="approved") t=["pending","fa-hourglass-half","Awaiting matric number"];
      return '<span class="st '+t[0]+'"><i class="fa-solid '+t[1]+'"></i> '+t[2]+'</span>'+(window.lvFaceStatusHtml?' '+window.lvFaceStatusHtml(row):'')+(row.status==="rejected"&&row.review_note?'<div class="note">'+e2(row.review_note)+'</div>':""); }
    function faceBtn(r){
      var haveDocs=!!((files.id||r.id_card_url)&&(files.bio||r.biodata_url)), done=!!(face||r.selfie_url);
      if(haveDocs&&!warmed){ warmed=true; try{ if(window.lvFacePreload&&!(navigator.connection&&navigator.connection.saveData)){ window.lvFacePreload(); window.lvFacePrepDocs([files.id?files.id.file:r.id_card_url, files.bio?files.bio.file:r.biodata_url].filter(notPdf)); } }catch(_){} }
      return '<button type="button" class="face-btn '+(done?'done':'')+'" data-face="1"><span class="fi">'+(face?'<img src="'+face.url+'" alt="">':'<i class="fa-solid fa-face-smile"></i>')+'</span><span class="t"><b>'+(done?'Selfie taken':'Take your selfie')+'</b><small>'+(done?'Tap to retake':'Step 4 · a clear selfie, in good light')+'</small></span><i class="fa-solid '+(done?'fa-circle-check':'fa-chevron-right')+'"></i></button>';
    }
    function paint(){
      if(row&&row.status==="approved"&&!box.__svEdit){ box.innerHTML='<div class="sv-head"><h4>Student verification</h4><button type="button" class="sv-edit" data-sv-edit="1" aria-label="Edit your verification"><i class="fa-solid fa-pen"></i> Edit</button></div>'+stBadge()+'<p class="sub">'+(row.not_student?'Your account has been verified. A "Verified seller" badge shows on your store.':'Your student details have been verified. A "Verified student" badge shows on your store.')+'</p>'; if(cb) cb(); return; }
      var r=row||{};
      var ns=notStu||!!r.not_student; notStu=ns;
      box.innerHTML='<h4>'+(ns?'Seller verification':'Student verification')+'</h4><p class="sub">'+(ns?'Tell us you are not a student and our team will review your account. Your documents are only seen by Levromart admins.':'Show customers you\'re a real student. Your documents are only seen by Levromart admins.')+'</p>'+stBadge()
       +'<label class="sv-nostudent"><input type="checkbox" id="svNotStudent"'+(ns?' checked':'')+'> <span><b>I\'m not a student</b><small>You can still sell. You get a Verified seller badge instead of the student one once we check you.</small></span></label>'
       +'<div class="sv-stu'+(ns?' hidden':'')+'">'
       +'<label>Matric / registration number</label><input id="svMatric" value="'+e2(r.matric_number||"")+'" placeholder="e.g. 190401001" autocomplete="off"'+(r.matric_pending?' disabled':'')+'>'
       +'<label class="sv-nomatric"><input type="checkbox" id="svNoMatric"'+(r.matric_pending?' checked':'')+'> <span>I don\'t have a matric number yet</span></label>'
       +(r.matric_pending&&row?'<p class="sv-nm-note">Your application is with the admin, but you will only be verified once you add your matric number. Untick the box, type it in and resubmit.</p>':'')
       +'<label>Faculty</label><input id="svFaculty" value="'+e2(r.faculty||"")+'" placeholder="e.g. Engineering" autocomplete="off">'
       +'<label>Department</label><input id="svDept" value="'+e2(r.department||"")+'" placeholder="e.g. Computer Science" autocomplete="off">'
       +'<label>Level of study</label><select id="svLevel">'+levelOptions(r.level)+'</select></div>'
       +'<label class="sv-nodocs"><input type="checkbox" id="svNoDocs"'+(noDocs?' checked':'')+'> <span><b>'+(ns?'I don\'t have an ID yet':'I don\'t have my ID card or biodata yet')+'</b><small>No problem: you can submit without '+(ns?'it':'them')+' and add '+(ns?'it':'them')+' later.</small></span></label>'
       +'<div class="up'+(noDocs?' hidden':'')+'"><button type="button" data-f="id" class="'+((files.id||r.id_card_url)?'has':'')+'">'+fthumb(files.id,r.id_card_url,ns?"Any valid ID":"School ID card","fa-regular fa-id-card")+'</button>'
       +'<button type="button" data-f="bio" style="'+(ns?'display:none':'')+'" class="'+((files.bio||r.biodata_url)?'has':'')+'">'+fthumb(files.bio,r.biodata_url,"Biodata page","fa-regular fa-file-lines")+'</button></div>'
       +'<p class="sv-hint'+(noDocs?' hidden':'')+'">Photos or PDF files both work.</p>'
       +'<input type="file" accept="image/*,application/pdf,.pdf" class="hidden" id="svFile">'
       +'<p class="sv-err hidden" id="svErr" role="alert"></p>'
       +'<button type="button" class="btn go" data-go="1"'+(merged?' style="display:none" tabindex="-1" aria-hidden="true"':'')+'>'+(row?"Resubmit for review":"Submit for review")+'</button>';
    }
    function srcOf(slot){ return slot==="face"?face:files[slot]; }
    function upSlot(slot){
      var src=srcOf(slot); if(!src||up_done[slot]) return Promise.resolve(up_done[slot]||null);
      var blob=slot==="face"?src.blob:src.file, pdf=slot!=="face"&&src.pdf, type=pdf?"application/pdf":"image/jpeg";
      if(typeof session==="undefined"||!session||!session.user) return Promise.resolve(null);
      var uid=session.user.id, stamp=Date.now(), ext=pdf?".pdf":".jpg";
      function within(pr,ms){ return Promise.race([pr,new Promise(function(_,rej){ setTimeout(function(){ rej(new Error("timeout")); },ms); })]); }
      // route 1: private Supabase bucket (same host the app already talks to, so it works wherever the app works). Only the owner and admins can read it.
      async function viaSupabase(){
        var path=uid+"/verification/"+slot+"-"+stamp+ext;
        var r=await within(sb.storage.from("vendor-docs").upload(path,blob,{contentType:type,upsert:true}),45000);
        if(r&&r.error) throw r.error;
        return "sbdoc:"+path;
      }
      // route 2: R2 presigned upload
      function viaR2(){ return uploadToR2(blob,"vendor-logos/verification/"+uid+"/"+slot+"-"+stamp+ext,type); }
      return (async function(){
        var last=null, routes=[viaSupabase,viaR2,viaSupabase,viaR2];
        for(var a=0;a<routes.length;a++){
          try{
            if(a>0){ await new Promise(function(r){setTimeout(r,400*a);}); try{ var rs=await sb.auth.refreshSession(); if(rs&&rs.data&&rs.data.session) session=rs.data.session; }catch(_){} }
            var u=await routes[a]();
            if(srcOf(slot)===src) up_done[slot]=u;
            return u;
          }catch(er){ last=er; }
        }
        throw last||new Error("Upload failed");
      })();
    }
    function startUp(slot){ if(up_done[slot]) return; var p=upSlot(slot); pend[slot]=p; p.catch(function(){}); }
    async function needUp(slot){
      if(up_done[slot]) return up_done[slot];
      var p=pend[slot]; if(p){ try{ var u=await p; if(u) return u; }catch(_){} }
      return await upSlot(slot);
    }
    function keepFiles(){ try{ if(!window.lvDraftFiles) return; window.lvDraftFiles.save("sv",{id:files.id?{file:files.id.file,pdf:!!files.id.pdf,name:files.id.name}:null,bio:files.bio?{file:files.bio.file,pdf:!!files.bio.pdf,name:files.bio.name}:null,face:face?{blob:face.blob,distance:face.distance,match:face.match,liveness:face.liveness}:null}); }catch(_){} }
    async function restoreFiles(){
      try{ if(!window.lvDraftFiles) return; var d=await window.lvDraftFiles.load("sv"); if(!d) return; var any=false;
        ["id","bio"].forEach(function(k){ if(!files[k]&&d[k]&&d[k].file){ files[k]={file:d[k].file,url:d[k].pdf?"":URL.createObjectURL(d[k].file),pdf:d[k].pdf,name:d[k].name}; any=true; } });
        if(!face&&d.face&&d.face.blob){ face={blob:d.face.blob,url:URL.createObjectURL(d.face.blob),distance:d.face.distance,match:d.face.match,liveness:d.face.liveness}; any=true; }
        if(any){ var k=keepInputs(); paint(); restoreInputs(k); ["id","bio","face"].forEach(function(x){ if(srcOf(x)) startUp(x); }); }
      }catch(_){}
    }
    function load(){
      setTimeout(restoreFiles,0);
      if(!v){ try{var p=JSON.parse(localStorage.getItem("lv-sv-pending")||"null"); if(p) row={matric_number:p.nm?null:p.matric,matric_pending:!!p.nm,not_student:!!p.ns,faculty:p.faculty,department:p.department,level:p.level,id_card_url:p.idUrl,biodata_url:p.bioUrl,selfie_url:p.selfieUrl,face_match:p.faceMatch,status:"pending"};}catch(_){} paint(); return; }
      sb.from("vendor_student_verification").select("*").eq("vendor_id",v.id).maybeSingle().then(function(r){ row=r&&r.data||null; return window.lvSignDocs(row,true); }).then(function(){ paint(); });
    }
    var cur=null;
    box.addEventListener("click",function(e){
      if(e.target.closest("[data-sv-edit]")){
        // changing verified details sends them to Levromart for a fresh check
        Promise.resolve(window.showConfirmDialog?window.showConfirmDialog("Change your verification details? The new details go to Levromart for review, and your badge is checked again.",{title:"Edit verification",okLabel:"Edit details",cancelLabel:"Go back"}):confirm("Edit your verification details?")).then(function(ok){ if(ok){ box.__svEdit=true; paint(); } });
        return;
      }
      if(e.target.closest("[data-face]")){ doFace(); return; }
      var f=e.target.closest("[data-f]"); if(f){ cur=f.dataset.f; document.getElementById("svFile")||0; box.querySelector("#svFile").click(); return; }
      if(e.target.closest("[data-go]")) submit(e.target.closest("[data-go]"));
    });
    box.addEventListener("change",async function(e){
      if(e.target.id==="svNoMatric"){ setNo(e.target.checked); return; }
      if(e.target.id==="svNotStudent"){ var kn=keepInputs(); notStu=e.target.checked; paint(); restoreInputs(kn); try{ var hh=document.querySelector("#lvSetup .st-top h2"); if(hh) hh.textContent=notStu?"Verify your account":"Verify you're a student"; var ss=document.querySelector("#lvSetup .st-top .st-sub"); if(ss) ss.textContent=notStu?"Tell us you are not a student. Our team reviews your account and adds a Verified seller badge.":"Add your student details and upload your ID card and biodata page. Only Levromart admins see them."; }catch(_){} return; }
      if(e.target.id==="svNoDocs"){ var kd=keepInputs(); noDocs=e.target.checked; paint(); restoreInputs(kd); return; }
      if(e.target.id!=="svFile"||!cur) return; var slot=cur, file=e.target.files[0]; e.target.value=""; if(!file) return;
      var keep={m:box.querySelector("#svMatric").value,f:box.querySelector("#svFaculty").value,d:box.querySelector("#svDept").value,l:box.querySelector("#svLevel").value,n:box.querySelector("#svNoMatric").checked};
      try{
        if(file.type==="application/pdf"||/\.pdf$/i.test(file.name||"")){
          if(file.size>10*1024*1024){ toast("That PDF is too big. Use one under 10 MB.","error"); }
          else { files[slot]={file:file,url:"",pdf:true,name:file.name||"document.pdf"}; delete up_done[slot]; keepFiles(); startUp(slot); }
        } else { var small=await lvPrepareImageFile(file,1400); files[slot]={file:small,url:URL.createObjectURL(small)}; delete up_done[slot]; keepFiles(); startUp(slot); }
      }catch(_){ toast("Couldn't read that file. Try a different photo or a PDF.","error"); }
      row=row||null; paint(); setNo(keep.n); box.querySelector("#svMatric").value=keep.m; box.querySelector("#svFaculty").value=keep.f; box.querySelector("#svDept").value=keep.d; box.querySelector("#svLevel").value=keep.l;
    });
    function ferr(msg,sels){
      var e=box.querySelector("#svErr"); if(e){ e.textContent=msg; e.classList.remove("hidden"); }
      box.querySelectorAll(".sv-bad").forEach(function(x){x.classList.remove("sv-bad");});
      (sels||[]).forEach(function(q){ var el=box.querySelector(q); if(el) el.classList.add("sv-bad"); });
      var first=box.querySelector(".sv-bad")||e; try{ first.scrollIntoView({block:"center",behavior:"smooth"}); }catch(_){}
      try{ toast(msg,"error"); }catch(_){}
    }
    function setNo(on){ var c=box.querySelector("#svNoMatric"),i=box.querySelector("#svMatric"); if(!c||!i) return; c.checked=!!on; i.disabled=!!on; if(on) i.value=""; }
    function keepInputs(){ return {m:box.querySelector("#svMatric").value,f:box.querySelector("#svFaculty").value,d:box.querySelector("#svDept").value,l:box.querySelector("#svLevel").value,n:box.querySelector("#svNoMatric").checked}; }
    function restoreInputs(k){ setNo(k.n); box.querySelector("#svMatric").value=k.m; box.querySelector("#svFaculty").value=k.f; box.querySelector("#svDept").value=k.d; box.querySelector("#svLevel").value=k.l; }
    function autoSend(){
      try{
        if(merged) return; var g=function(q){return box.querySelector(q);}; if(!g("#svMatric")) return;
        var nm=g("#svNoMatric").checked, ok=(nm||g("#svMatric").value.trim())&&g("#svFaculty").value.trim()&&g("#svDept").value.trim()&&g("#svLevel").value&&(files.id||(row&&row.id_card_url))&&(files.bio||(row&&row.biodata_url))&&(face||(row&&row.selfie_url));
        var btn=g("[data-go]"); if(ok&&btn&&!btn.disabled) setTimeout(function(){ submit(btn); },350);
      }catch(_){}
    }
    async function doFace(){
      var r=row||{};
      if(!window.lvFaceCheck){ toast("The camera isn't available right now.","error"); return; }
      var keep=keepInputs();
      var docs=[files.id?files.id.file:r.id_card_url, files.bio?files.bio.file:r.biodata_url].filter(notPdf);
      var res=await window.lvFaceCheck({docs:docs});
      
      if(!res||!res.blob) return;
      face=res; delete up_done.face; keepFiles(); startUp("face"); paint(); restoreInputs(keep);
      toast("Selfie saved.","success"); autoSend();
    }
    async function submit(btn){
      var m=box.querySelector("#svMatric").value.trim(),f=box.querySelector("#svFaculty").value.trim(),d=box.querySelector("#svDept").value.trim(),l=box.querySelector("#svLevel").value;
      var ns=box.querySelector("#svNotStudent").checked; var nm=!ns&&box.querySelector("#svNoMatric").checked; if(nm||ns) m=""; if(ns){ f=""; d=""; l=""; }
      var miss=[],bad=[]; if(!ns&&!nm&&!m){ miss.push("matric number (or tick the box)"); bad.push("#svMatric"); } if(!ns&&!f){ miss.push("faculty"); bad.push("#svFaculty"); } if(!ns&&!d){ miss.push("department"); bad.push("#svDept"); } if(!ns&&!l){ miss.push("level"); bad.push("#svLevel"); }
      if(miss.length){ ferr("Please add your "+miss.join(", ")+".",bad); return false; }
      var hasId=files.id||(row&&row.id_card_url), hasBio=files.bio||(row&&row.biodata_url);
      if(!ns&&!noDocs&&(!hasId||!hasBio)){ ferr("Please add your "+(!hasId&&!hasBio?"ID card and biodata page":!hasId?"ID card":"biodata page")+" (a photo or a PDF).",[!hasId?'[data-f="id"]':null,!hasBio?'[data-f="bio"]':null].filter(Boolean)); return false; }
      var old=btn.innerHTML; btn.disabled=true; btn.innerHTML='<i class="fa-solid fa-spinner fa-spin"></i> Sending…';
      try{
        var uid=session&&session.user&&session.user.id, base="vendor-logos/verification/"+(v?v.id:uid)+"/", ts=Date.now();
        // most files are already uploaded (they start sending the moment they're picked); only top up what's missing
        var out=await Promise.all([
          files.id?needUp("id"):Promise.resolve(row&&row.id_card_url),
          files.bio?needUp("bio"):Promise.resolve(row&&row.biodata_url),
          face?needUp("face"):Promise.resolve((row&&row.selfie_url)||null)
        ]);
        var idUrl=out[0],bioUrl=out[1],selfieUrl=out[2];
        var fd=face?{face_distance:face.distance,face_match:face.match,face_liveness:face.liveness}:{face_distance:row&&row.face_distance!=null?row.face_distance:null,face_match:(row&&row.face_match)||"unchecked",face_liveness:row&&row.face_liveness!=null?row.face_liveness:null};
        var idFile=files.id&&!files.id.pdf?files.id.file:null, bioFile=files.bio&&!files.bio.pdf?files.bio.file:null;
        if(v){
          var rec=Object.assign({vendor_id:v.id,matric_number:nm?null:m,matric_pending:nm,faculty:ns?null:f,department:ns?null:d,level:ns?null:l,id_card_url:idUrl,biodata_url:bioUrl,selfie_url:selfieUrl,face_checked_at:(face||selfieUrl)?new Date().toISOString():null,face_v:(face||selfieUrl)?2:0,status:"pending",review_note:null,updated_at:new Date().toISOString()},fd,ns?{not_student:true}:{});
          var up=await sb.from("vendor_student_verification").upsert(rec,{onConflict:"vendor_id"});
          if(up.error) throw up.error;
          row=Object.assign({},rec); files={id:null,bio:null}; face=null; up_done={}; pend={}; try{window.lvDraftClear&&window.lvDraftClear();}catch(_){}
          if(!merged) toast("Submitted. We'll review your documents shortly.","success"); if(cb) setTimeout(cb,300);
          // quietly read the ID card text so the reviewer can see whether the matric number / name appear on it
          if(false&&window.lvOcrRead&&(idFile||bioFile)){
            window.lvOcrRead([idFile,bioFile].filter(Boolean),m,(typeof profile!=="undefined"&&profile&&profile.name)||"").then(function(o){
              if(!o) return;
              return sb.from("vendor_student_verification").update({ocr_matric_found:o.matric,ocr_name_found:o.name,ocr_text:o.text,ocr_checked_at:new Date().toISOString(),status:"pending"}).eq("vendor_id",v.id);
            }).catch(function(){});
          }
        } else {
          localStorage.setItem("lv-sv-pending",JSON.stringify({ns:ns,nm:nm,matric:m,faculty:f,department:d,level:l,idUrl:idUrl,bioUrl:bioUrl,selfieUrl:selfieUrl,faceDistance:fd.face_distance,faceMatch:fd.face_match,faceLiveness:fd.face_liveness}));
          row={matric_number:nm?null:m,matric_pending:nm,not_student:ns,faculty:f,department:d,level:l,id_card_url:idUrl,biodata_url:bioUrl,selfie_url:selfieUrl,face_match:fd.face_match,status:"pending"}; files={id:null,bio:null}; face=null; up_done={}; pend={}; try{window.lvDraftClear&&window.lvDraftClear();}catch(_){}
          if(!merged) toast("Saved. It will be submitted with your application.","success");
        }
        try{ await window.lvSignDocs(row,true); }catch(_){}
        paint(); return true;
      }catch(err){ btn.disabled=false; btn.innerHTML=old; var em=String((err&&err.message)||""); ferr(/failed to fetch|load failed|network|upload/i.test(em)||!em?"Your connection dropped while uploading. Nothing was lost. Tap Submit again.":em,[]); return false; }
    }
    box.__lvSubmit=function(){ var b=box.querySelector("[data-go]"); return b?submit(b):Promise.resolve(true); };
    load();
  }

  // ---------- apply things that were saved before the vendor row existed
  setInterval(async function(){
    var v=V(); if(!v) return;
    try{
      if(localStorage.getItem("lv-vendor-ops-pending")==="1"){ localStorage.removeItem("lv-vendor-ops-pending"); var st=JSON.parse(localStorage.getItem("lv-vendor-ops")||"null"); if(st) await saveOps(st); }
      var p=JSON.parse(localStorage.getItem("lv-sv-pending")||"null");
      if(p){ localStorage.removeItem("lv-sv-pending"); var r=await sb.from("vendor_student_verification").upsert(Object.assign({vendor_id:v.id,matric_number:p.nm?null:p.matric,matric_pending:!!p.nm,faculty:p.faculty,department:p.department,level:p.level,id_card_url:p.idUrl,biodata_url:p.bioUrl,selfie_url:p.selfieUrl||null,face_distance:p.faceDistance==null?null:p.faceDistance,face_match:p.faceMatch||null,face_liveness:p.faceLiveness==null?null:p.faceLiveness,face_checked_at:p.selfieUrl?new Date().toISOString():null,status:"pending"},p.ns?{not_student:true}:{}),{onConflict:"vendor_id"}); if(r.error) localStorage.setItem("lv-sv-pending",JSON.stringify(p)); }
    }catch(_){}
  },4000);

  // ---------- campus chip on vendor cards, vendors page and storefronts
  function shortName(r){
    if(!r) return "";
    var a=(r.abbr||"").trim(); if(a&&a!=="-"&&a.length<=8) return a;
    var w=String(r.name||"").split(/[\s,]+/).filter(function(x){return x&&!/^(of|the|and|for|in|at|&)$/i.test(x);});
    if(w.length>=3){ var ac=w.map(function(x){return x[0];}).join("").toUpperCase(); if(ac.length>=3&&ac.length<=7) return ac; }
    var n=String(r.name||""); return n.length>16?n.slice(0,15).trim()+"…":n;
  }
  window.lvCampusShort=function(id){return shortName(window.lvCampusById(id));};
  var VMAP=null,VAT=0,VLOAD=null;
  function vmap(){
    if(VMAP&&Date.now()-VAT<180000) return Promise.resolve(VMAP);
    if(VLOAD) return VLOAD;
    VLOAD=Promise.all([window.lvCampuses(),sb.from("vendors").select("id,campus_id,student_verified,non_student_verified,operating_scope,operating_campuses").is("deleted_at",null).limit(5000).then(function(r){ if(r&&r.error) return sb.from("vendors").select("id,campus_id,student_verified,operating_scope,operating_campuses").is("deleted_at",null).limit(5000); return r; })]).then(function(a){
      var m=new Map(); ((a[1]&&a[1].data)||[]).forEach(function(x){m.set(String(x.id),x);}); VMAP=m; VAT=Date.now(); VLOAD=null; return m; }).catch(function(){VLOAD=null;return VMAP||new Map();});
    return VLOAD;
  }
  function chipFor(x,full){
    var r=x.campus_id?window.lvCampusById(x.campus_id):null; if(!r&&!x.student_verified) return null;
    var el=document.createElement("span"); el.className="lv-camp-line";
    var inner="";
    if(r){ var logo=r.logo?'<img src="/campus-logos/'+e2(r.id)+'.webp" alt="" loading="lazy">':'<span style="width:100%;height:100%;display:grid;place-items:center;background:hsl('+((function(s){var h=0;for(var i=0;i<s.length;i++)h=(h*31+s.charCodeAt(i))%360;return h;})(r.id))+',55%,42%)">'+e2((r.abbr||r.name).slice(0,2).toUpperCase())+'</span>';
      inner+='<span class="lcl-i">'+logo+'</span><span class="lcl-t">'+e2(full?r.name:shortName(r))+'</span>'; }
    if(x.student_verified) inner+='<span class="lcl-v" title="Verified student"><i class="fa-solid fa-user-graduate"></i></span>';
    el.innerHTML=inner; return el;
  }
  function vendorIdOf(card){
    if(card.dataset&&card.dataset.vendorId) return card.dataset.vendorId;
    var oc=card.getAttribute&&card.getAttribute("onclick")||""; var m=/vendorId:\s*'([^']+)'/.exec(oc)||/focusVendorOnMap\('([^']+)'/.exec(oc); return m?m[1]:"";
  }
  // replace "Lagos" / "Ibadan" on the card with the vendor's campus
  function swapLocation(card,x){
    if(!x.campus_id) return false; var r=window.lvCampusById(x.campus_id); if(!r) return false;
    var el=card.querySelector(".vendor-home-city,.vd-loc,.vc2-where,.vendor-directory-city"); if(!el) return false;
    var label=shortName(r), tn=null, w=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
    while(w.nextNode()){ if(w.currentNode.nodeValue.trim()){ tn=w.currentNode; break; } }
    if(!tn) return false;
    var rest=tn.nodeValue.indexOf(" · "); tn.nodeValue=(el.matches(".vc2-where")?"":" ")+label+(rest>0?tn.nodeValue.slice(rest):"");
    el.classList.add("lv-loc-campus"); el.title=r.name;
    var ic=el.querySelector("i"); if(ic) ic.className="fa-solid fa-graduation-cap";
    return true;
  }
  function curVid(){ try{ if(typeof currentViewParams!=="undefined"&&currentViewParams&&currentViewParams.vendorId) return currentViewParams.vendorId; }catch(_){} try{ if(window.currentViewParams&&window.currentViewParams.vendorId) return window.currentViewParams.vendorId; }catch(_){} var el=document.querySelector("[data-vendor-id]"); return el&&el.dataset.vendorId||""; }
  var SCOPE_SEL=".vd-card,.vc2,.vendor-card,.homepage-vendor-card,.sr-vendor-row,.sr-row,.product-card-wrap,.vendors-map-vendor-chip";
  function inScope(x,view){ return x.campus_id===view; }
  function applyScope(map){
    document.querySelectorAll(".lv-out-empty").forEach(function(n){n.classList.remove("lv-out-empty");});
    var view=window.lvViewCampus&&window.lvViewCampus()||"all";
    var skip=!!document.querySelector(".storefront-meta");
    var cards=document.querySelectorAll(SCOPE_SEL), parents=new Set();
    cards.forEach(function(card){
      var id=vendorIdOf(card)||(card.dataset&&card.dataset.vendorId)||""; var out=false;
      if(!skip&&view!=="all"&&id){
        var x=map.get(String(id)); var own=false; try{own=typeof isOwnVendorId==="function"&&isOwnVendorId(id);}catch(_){}
        out=!!x&&!own&&!inScope(x,view);
      }
      card.classList.toggle("lv-out",out); if(out&&card.parentElement) parents.add(card.parentElement);
      card.setAttribute("data-lvs","1");
    });
    parents.forEach(function(par){
      if(par.querySelector(SCOPE_SEL.split(",").map(function(q){return q+":not(.lv-out)";}).join(","))) return;
      var prev=par.previousElementSibling; if(prev&&prev.matches&&prev.matches("h3.section-title,.section-title")) prev.classList.add("lv-out-empty");
      var sec=par.closest("section")||par; 
      if(!sec.querySelector(SCOPE_SEL.split(",").map(function(q){return q+":not(.lv-out)";}).join(","))) sec.classList.add("lv-out-empty"); else par.classList.add("lv-out-empty");
    });
  }
  window.lvApplyCampusScope=function(){ vmap().then(applyScope); };
  window.lvVendorMapReady=function(){ return vmap(); };
  // exact home campus of a vendor ("" = none set, undefined = vendor list not loaded or vendor unknown); used by the leaderboard, which must not fail open
  window.lvVendorHomeCampus=function(id){ var x=VMAP&&VMAP.get(String(id)); return x?(x.campus_id||""):undefined; };
  window.lvVendorInScope=function(id){
    var view=window.lvViewCampus&&window.lvViewCampus()||"all"; if(view==="all"||!id||!VMAP) return true;
    var x=VMAP.get(String(id)); if(!x) return true;
    try{ if(typeof isOwnVendorId==="function"&&isOwnVendorId(id)) return true; }catch(_){}
    return inScope(x,view);
  };
  var busy=false,again=false;
  function revealAll(){
    document.querySelectorAll(SCOPE_SEL).forEach(function(c){ if(!c.hasAttribute("data-lvs")) c.setAttribute("data-lvs","1"); });
    document.querySelectorAll(".storefront-meta .sf-loc:not([data-lvc])").forEach(function(e){ e.setAttribute("data-lvc","1"); });
  }
  function runDecorate(map){
      document.querySelectorAll(".vd-card,.vc2,.vendor-card,.homepage-vendor-card,.sr-vendor-row").forEach(function(card){
        if(card.dataset.lvc) return; var id=vendorIdOf(card); if(!id) return; var x=map.get(String(id)); card.dataset.lvc="1"; if(!x) return;
        var swapped=swapLocation(card,x);
        var nm=card.querySelector(".vd-name,.vc2-name,.vendor-home-copy>strong,strong");
        if(x.student_verified&&nm&&!nm.querySelector(".lv-svi")){ var ic=document.createElement("i"); ic.className="fa-solid fa-user-graduate lv-svi"; ic.title="Verified student"; ic.setAttribute("aria-label","Verified student"); nm.appendChild(document.createTextNode(" ")); nm.appendChild(ic); }
        else if(x.non_student_verified&&nm&&!nm.querySelector(".lv-nsv")){ nm.querySelectorAll(".vendor-inline-verified").forEach(function(g){g.remove();}); var ic2=document.createElement("i"); ic2.className="fa-solid fa-store lv-nsv"; ic2.title="Verified seller (not a student)"; ic2.setAttribute("aria-label","Verified seller"); nm.appendChild(document.createTextNode(" ")); nm.appendChild(ic2); }
        if(!swapped){ var c=chipFor({campus_id:x.campus_id,student_verified:false},false); if(c) card.appendChild(c); }
      });
      applyScope(map);
      var sfl=document.querySelector(".storefront-meta .sf-loc");
      if(sfl&&!sfl.dataset.lvc){ var sv=curVid(); var xs=map.get(String(sv)); sfl.dataset.lvc="1"; if(xs){ var rr=xs.campus_id&&window.lvCampusById(xs.campus_id); if(rr){ sfl.innerHTML=(rr.logo?'<span class="sf-camp-ico"><img src="/campus-logos/'+e2(rr.id)+'.webp" alt=""></span>':'<i class="fa-solid fa-graduation-cap"></i>')+' '+e2(shortName(rr)); sfl.title=rr.name; } } }
      var row=document.querySelector(".storefront-name-row");
      if(row&&!row.dataset.lvc){ var sid=curVid(); var x2=map.get(String(sid)); row.dataset.lvc="1"; if(x2){ var h1=row.querySelector(".storefront-profile-name"); if(x2.non_student_verified&&h1){ h1.querySelectorAll(".vendor-inline-verified,.lv-svi").forEach(function(g){g.remove();}); if(!h1.querySelector(".lv-nsv")){ var b1=document.createElement("i"); b1.className="fa-solid fa-circle-check lv-nsv"; b1.title="Verified seller"; b1.setAttribute("aria-label","Verified seller"); h1.appendChild(b1); } } else { var c2=x2.student_verified?chipFor({campus_id:null,student_verified:true},false):null; if(c2){ c2.style.marginLeft=".5rem"; row.appendChild(c2); } else if(x2.non_student_verified){ var c3=document.createElement("i"); c3.className="fa-solid fa-circle-check lv-nsv"; c3.title="Verified seller"; c3.setAttribute("aria-label","Verified seller"); c3.style.marginLeft=".45rem"; row.appendChild(c3); } } } }
  }
  var failTimer=null;
  function armFailsafe(){ clearTimeout(failTimer); failTimer=setTimeout(revealAll,1500); }
  function decorate(){
    if(VMAP&&VMAP.size){
      try{ runDecorate(VMAP); }catch(_){ revealAll(); }
      if(Date.now()-VAT>180000) vmap().then(function(m){ if(m&&m.size) try{runDecorate(m);}catch(_){} });
      return;
    }
    if(busy){ again=true; return; } busy=true; armFailsafe();
    vmap().then(function(map){
      if(!map.size){ VMAP=null; revealAll(); return; }
      try{ runDecorate(map); }catch(_){ revealAll(); }
    }).catch(revealAll).finally(function(){busy=false; if(again){again=false; setTimeout(decorate,30);}});
  }
  window.lvRefreshVendorMap=function(){VMAP=null;VAT=0;decorate();};
  try{ new MutationObserver(function(recs){
    // runs before the browser paints, so new vendor/product cards are labelled and campus-filtered before anyone sees them
    var hit=false;
    for(var k=0;k<recs.length&&!hit;k++){ var an=recs[k].addedNodes; for(var m=0;m<an.length;m++){ var n=an[m]; if(n.nodeType===1&&((n.matches&&n.matches(SCOPE_SEL+",.storefront-meta,.sf-loc"))||(n.querySelector&&n.querySelector(SCOPE_SEL+",.storefront-meta")))){ hit=true; break; } } }
    if(hit){ decorate(); armFailsafe(); }
  }).observe(document.body,{childList:true,subtree:true}); }catch(_){}
  // load the vendor list early so the first cards are ready the moment they appear
  (function warm(n){ if(typeof sb!=="undefined"&&sb&&sb.from){ vmap().then(function(){ decorate(); }); } else if(n<20) setTimeout(function(){warm(n+1);},250); })(0);
  setTimeout(decorate,800);

  // ---------- vendor request campus scope
  window.setVendorRequestCampus=async function(scope){
    var v=V(); if(!v) return;
    var r=await sb.from("vendors").update({request_campus_scope:scope}).eq("id",v.id);
    if(r.error){ toast(r.error.message||"Couldn't save that.","error"); return; }
    v.request_campus_scope=scope;
    if(scope==="selected"&&(!v.operating_campuses||!v.operating_campuses.length)){ toast("Choose the campuses you operate in from your business profile.","info"); }
    toast(scope==="mine"?"Requests from your campus only.":scope==="selected"?"Requests from your selected campuses.":"Requests from all campuses.","success");
    try{ await navigate("vendorRequests",{},false); }catch(_){}
  };
})();

/* ---- lv-setup-js ---- */
(function(){
  "use strict";
  function e3(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];});}
  function toast(m,t){try{showToast(m,t||"info");}catch(_){}}
  function V(){try{return(typeof vendor!=="undefined"&&vendor&&vendor.id)?vendor:null;}catch(_){return null;}}

  // ---------- compulsory vendor setup: campus -> where you sell -> student verification
  window.lvVendorSetup=async function(){
    var v=V(); if(!v||document.getElementById("lvSetup")) return;
    await window.lvCampuses();
    var svRow=null; try{ var r=await sb.from("vendor_student_verification").select("status,not_student").eq("vendor_id",v.id).maybeSingle(); if(r&&r.error) r=await sb.from("vendor_student_verification").select("status").eq("vendor_id",v.id).maybeSingle(); svRow=r&&r.data; }catch(_){}
    var nsKey="lv-setup-nonstudent-"+v.id, nonStu=!!(svRow&&svRow.not_student); try{ if(localStorage.getItem(nsKey)==="1") nonStu=true; }catch(_){}
    // existing campus chosen earlier by the owner: carry it onto the store
    if(!v.campus_id&&profile&&profile.campus_id&&profile.campus_id!=="none"){ try{ await sb.from("vendors").update({campus_id:profile.campus_id}).eq("id",v.id); v.campus_id=profile.campus_id; }catch(_){} }
    // remember that "Where do you sell?" was answered, so a reload while taking the ID photo (common on phones) resumes at step 3
    var scopeKey="lv-setup-scope-"+v.id, scopeDone=false; try{ scopeDone=localStorage.getItem(scopeKey)==="1"; }catch(_){}
    var needCampus=(!v.campus_id||v.campus_id==="none")&&!nonStu, needScope=!v.campus_setup_done&&!scopeDone&&!svRow, needSv=!svRow||svRow.status==="rejected";
    if(!needCampus&&!needScope&&!needSv){ if(!v.campus_setup_done){ try{ await sb.from("vendors").update({campus_setup_done:true}).eq("id",v.id); v.campus_setup_done=true; }catch(_){} } return; }
    var step=needCampus?1:((needScope&&!nonStu)?2:3);
    var w=document.createElement("div"); w.id="lvSetup"; document.body.appendChild(w); document.documentElement.style.overflow="hidden";
    var ops={scope:v.operating_scope||"one",list:(v.operating_campuses||[]).slice()};
    function cleanup(){ w.remove(); document.documentElement.style.overflow=""; }
    function dots(){ return '<div class="st-dots">'+[1,2,3].map(function(i){return '<i class="'+(i<=step?'on':'')+'"></i>';}).join("")+'</div>'; }
    function chipsOf(){ if(ops.scope!=="multiple") return ""; var ids=ops.list.slice(); if(v.campus_id&&ids.indexOf(v.campus_id)<0) ids.unshift(v.campus_id);
      return '<div class="lvv-chips">'+ids.map(function(id){var r=window.lvCampusById(id);return '<span>'+e3(r?window.lvCampusShort(id):id)+'</span>';}).join("")+'</div>'; }
    function hero(msg){ return '<div class="st-hero"><div class="m">'+(window.lvMascotSvg||"")+'</div><div class="b">'+msg+'</div></div>'; }
    function perks(list){ return '<ul class="st-perks">'+list.map(function(x){return '<li><span><i class="fa-solid '+x[0]+'"></i></span><div><b>'+x[1]+'</b><small>'+x[2]+'</small></div></li>';}).join("")+'</ul>'; }
    function render(){
      var head='<div class="st-top">'+dots()+'<div class="st-step">Step '+step+' of 3</div>';
      var body="",foot="";
      if(step===1){
        nonStu=false;
        head+='<h2>Which campus is your business on?</h2><p class="st-sub">This is your major campus. It shows on your store, vendor cards and featured listings.</p></div>';
        body=hero("Hi! Pick your school and students nearby will find you first.")+'<label class="lvv-notstudent"><input type="checkbox" id="stNotStudent"><span><b>I\'m not a student</b><small>You can still sell. You will skip the campus step and send your details for a quick review.</small></span></label><div class="lv-campus-field"><button type="button" class="lv-campus-btn" data-a="major">'+window.lvCampusBtnHtml(v.campus_id&&v.campus_id!=="none"?v.campus_id:"","Choose your campus")+'</button></div>'
          +perks([["fa-location-dot","Be seen first on your campus","Students browsing your campus see your store before anyone else."],["fa-graduation-cap","Campus badge on your store","Your school shows on your store, vendor cards and featured listings."],["fa-users","Reach the right buyers","Customers trust sellers from their own school."]]);
        foot='<button type="button" class="btn" data-a="next1">Continue</button>';
      } else if(step===2){
        head+='<h2>Where do you sell?</h2><p class="st-sub">Customers on these campuses will see your products.</p></div>';
        body=hero("Sell on one campus or many. You can change this any time.")+[["one","Only my campus","Just "+e3(window.lvCampusShort(v.campus_id)||"your campus")],["multiple","Selected campuses","Tick every campus you sell on"],["all","All campuses","Everyone on Levromart can buy from you"]].map(function(o){return '<button type="button" class="st-opt '+(ops.scope===o[0]?'on':'')+'" data-s="'+o[0]+'"><b>'+o[1]+'</b><small>'+o[2]+'</small></button>';}).join("")
          +(ops.scope==="multiple"?'<button type="button" class="lv-campus-btn" data-a="many" style="margin-top:.4rem"><span class="ico"><i class="fa-solid fa-list-check"></i></span><span class="t">'+(ops.list.length?ops.list.length+" selected":"Choose campuses")+'<small>Tap to search and tick</small></span><i class="fa-solid fa-chevron-down" style="color:var(--text-muted);font-size:.8rem"></i></button>'+chipsOf():'');
        foot='<button type="button" class="btn btn-outline" data-a="back2" style="flex:0 0 5rem">Back</button><button type="button" class="btn" data-a="next2">Continue</button>';
      } else {
        head+=nonStu?'<h2>Verify your account</h2><p class="st-sub">Tell us you are not a student. Our team reviews your account and adds a Verified seller badge. Only Levromart admins see your documents.</p></div>':'<h2>Verify you\'re a student</h2><p class="st-sub">Add your student details and upload your ID card and biodata page. Only Levromart admins see them.</p></div>';
        body=hero("Verified students earn more trust and more orders.")+perks([["fa-shield-heart","Get a Verified student badge","Shown on your store and vendor cards once approved."],["fa-lock","Your documents stay private","Only Levromart admins can see your ID and biodata."],["fa-bolt","Reviewed quickly","Our team checks submissions as they come in."]])+'<div id="stSv"></div>'; foot=('<button type="button" class="btn btn-outline" data-a="back3" style="flex:0 0 5rem">Back</button>')+'<button type="button" class="st-out" data-a="logout">Log out</button>';
      }
      w.innerHTML=head+'<div class="st-body">'+body+'</div><div class="st-foot">'+foot+'</div>';
      if(step===3){ window.lvSvNotStudent=nonStu; var host=w.querySelector("#stSv"); var anchor=document.createElement("div"); host.appendChild(anchor); window.lvMountSV(anchor,function(){ finish(); }); }
    }
    async function finish(){
      try{ await sb.from("vendors").update({campus_setup_done:true}).eq("id",v.id); v.campus_setup_done=true; }catch(_){}
      cleanup(); toast("You're all set. Customers can now see your campus.","success"); try{window.lvRefreshVendorMap&&window.lvRefreshVendorMap();}catch(_){}
    }
    w.addEventListener("click",async function(e){
      var b=e.target.closest("[data-a],[data-s]"); if(!b) return; var a=b.dataset.a;
      if(b.dataset.s){ ops.scope=b.dataset.s; render(); if(ops.scope==="multiple"&&!ops.list.length) b=null,pickMany(); return; }
      if(a==="major"){ window.lvOpenCampusPicker({title:"Your major campus",current:v.campus_id,onPick:async function(r){ if(r.none||r.all) return; try{ await window.lvSaveCampus(r.id); v.campus_id=r.id; render(); }catch(_){ toast("Couldn't save your campus.","error"); } }}); }
      else if(a==="next1"){ var nsBox=w.querySelector("#stNotStudent"); if(nsBox&&nsBox.checked){ try{ await window.lvSaveCampus("none"); await sb.from("vendors").update({operating_scope:"all",operating_campuses:[]}).eq("id",v.id); v.operating_scope="all"; v.operating_campuses=[]; nonStu=true; try{ localStorage.setItem(nsKey,"1"); localStorage.setItem(scopeKey,"1"); }catch(_){} step=3; render(); }catch(_){ toast("Couldn't save that. Check your connection and try again.","error"); } return; }
        if(!v.campus_id||v.campus_id==="none"){ toast("Choose your campus to continue.","error"); return; } step=2; render(); }
      else if(a==="many"){ pickMany(); }
      else if(a==="back2"){ step=1; render(); }
      else if(a==="next2"){
        if(ops.scope==="multiple"&&!ops.list.length){ toast("Tick at least one campus.","error"); return; }
        if(ops.scope==="multiple"&&v.campus_id&&ops.list.indexOf(v.campus_id)<0) ops.list.push(v.campus_id);
        var up=await sb.from("vendors").update({operating_scope:ops.scope,operating_campuses:ops.list}).eq("id",v.id); if(up.error){ toast("Couldn't save. Try again.","error"); return; }
        v.operating_scope=ops.scope; v.operating_campuses=ops.list;
        try{ localStorage.setItem(scopeKey,"1"); }catch(_){}
        if(needSv){ step=3; render(); } else finish();
      }
      else if(a==="back3"){ if(nonStu){ nonStu=false; try{ localStorage.removeItem(nsKey); }catch(_){} step=1; } else step=2; render(); }
      else if(a==="logout"){ try{ await sb.auth.signOut(); }catch(_){} cleanup(); location.reload(); }
    });
    function pickMany(){ window.lvOpenCampusPicker({title:"Campuses you sell on",multi:true,selected:ops.list,onDone:function(ids){ ops.list=ids; render(); }}); }
    render();
  };

  // ---------- admin: Campuses
  var ADM=null;
  function shortOf(id){ return window.lvCampusShort(id)||id; }
  function logoOf(r){ return r&&r.logo?'<img src="/campus-logos/'+e3(r.id)+'.webp" alt="" loading="lazy">':(r?e3(shortOf(r.id).slice(0,2).toUpperCase()):'<i class="fa-solid fa-circle-question"></i>'); }
  function svTag(v){ var s=v.svs; if(v.student_verified||s==="approved") return '<span class="ac-tag ok"><i class="fa-solid fa-user-graduate"></i> Verified student</span>'; if(v.nomatric&&s!=="rejected") return '<span class="ac-tag pend"><i class="fa-solid fa-id-card"></i> Matric number not verified</span>'; if(s==="pending") return '<span class="ac-tag pend">Review pending</span>'; if(s==="rejected") return '<span class="ac-tag none">Rejected</span>'; return '<span class="ac-tag none">Not submitted</span>'; }
  function scopeTxt(v){ return v.operating_scope==="all"?"Sells on all campuses":v.operating_scope==="multiple"?(function(n){return "Sells on "+n+" campus"+(n===1?"":"es");})(((v.operating_campuses||[]).length)||1):"Sells on this campus only"; }
  function vendorRow(v){
    var init=e3(String(v.business_name||"?").slice(0,2).toUpperCase());
    return '<button type="button" class="ac-row" data-v="'+e3(v.id)+'"><span class="ac-ico">'+(v.logo_url?'<img src="'+e3(v.logo_url)+'" alt="" loading="lazy">':init)+'</span><span class="ac-t"><b>'+e3(v.business_name)+'</b><small>'+scopeTxt(v)+(v.is_active?"":" · Paused")+'</small><span style="display:block;margin-top:.25rem">'+svTag(v)+(v.verification_status!=="verified"?'<span class="ac-tag mut">'+e3(v.verification_status)+'</span>':'')+'</span></span><i class="fa-solid fa-chevron-right ac-chev"></i></button>';
  }
  function paintList(host){
    var q=(host.querySelector("input")||{}).value||""; q=q.trim().toLowerCase();
    var by=ADM.by,list=host.querySelector("#acList"),mode=ADM.mode;
    if(mode==="review"){
      var rv=(ADM.all||[]).filter(function(v){ return v.svs==="pending"&&(!q||String(v.business_name||"").toLowerCase().indexOf(q)>=0); }).sort(function(a,b){ return (a.nomatric?1:0)-(b.nomatric?1:0)||String(a.business_name).localeCompare(String(b.business_name)); });
      list.innerHTML='<div class="ac-sec" style="margin-top:.2rem">To review ('+rv.length+')</div>'+(rv.length?rv.map(vendorRow).join(""):'<p class="muted" style="padding:1rem 0">Nothing waiting for review. '+(((ADM.all||[]).length)?"":"")+'</p>');
      return;
    }
    if(mode==="verified"||mode==="unverified"){
      var flat=(ADM.all||[]).filter(function(v){ var ok=!!v.student_verified; return (mode==="verified")===ok&&(!q||String(v.business_name||"").toLowerCase().indexOf(q)>=0); }).sort(function(a,b){ return (b.nomatric?1:0)-(a.nomatric?1:0)||String(a.business_name).localeCompare(String(b.business_name)); });
      list.innerHTML='<div class="ac-sec" style="margin-top:.2rem">'+(mode==="verified"?"Verified vendors":"Unverified vendors")+' ('+flat.length+')</div>'+(flat.length?flat.map(vendorRow).join(""):'<p class="muted" style="padding:1rem 0">None yet.</p>');
      return;
    }
    var groups=Object.keys(by).filter(function(k){return k!=="__none";}).map(function(k){var r=window.lvCampusById(k)||{id:k,name:k.replace(/^custom:/,"")};return {id:k,r:r,vs:by[k]};});
    groups=groups.filter(function(g){ if(mode==="review") return g.vs.some(function(v){return v.svs==="pending";}); return !q||(g.r.name+" "+(g.r.abbr||"")+" "+(g.r.state||"")).toLowerCase().indexOf(q)>=0||g.vs.some(function(v){return String(v.business_name||"").toLowerCase().indexOf(q)>=0;}); });
    groups.sort(function(a,b){return b.vs.length-a.vs.length||String(a.r.name).localeCompare(b.r.name);});
    var none=by.__none||[];
    var html="";
    if(none.length&&!q&&mode!=="review") html+='<button type="button" class="ac-row" data-g="__none"><span class="ac-ico" style="color:#dc2626"><i class="fa-solid fa-triangle-exclamation"></i></span><span class="ac-t"><b>No campus chosen yet</b><small>Vendors still to complete setup</small></span><span class="ac-n" style="color:#dc2626">'+none.length+'</span><i class="fa-solid fa-chevron-right ac-chev"></i></button>';
    html+=groups.map(function(g){var pend=g.vs.filter(function(v){return v.svs==="pending";}).length,ver=g.vs.filter(function(v){return v.student_verified;}).length;
      return '<button type="button" class="ac-row" data-g="'+e3(g.id)+'"><span class="ac-ico">'+logoOf(g.r)+'</span><span class="ac-t"><b>'+e3(shortOf(g.id))+'</b><small>'+e3(g.r.name)+'</small><small>'+ver+' verified'+(pend?' · <span style="color:#d97706;font-weight:700">'+pend+' to review</span>':'')+'</small></span><span class="ac-n">'+g.vs.length+'</span><i class="fa-solid fa-chevron-right ac-chev"></i></button>';}).join("");
    list.innerHTML=html||'<p class="muted" style="padding:1rem 0">No campuses match.</p>';
  }
  function paintDetail(host,gid){
    var vs=gid==="__none"?(ADM.by.__none||[]):(ADM.by[gid]||[]);
    var r=gid==="__none"?null:(window.lvCampusById(gid)||{id:gid,name:gid.replace(/^custom:/,"")});
    var also=gid==="__none"?[]:ADM.all.filter(function(v){return v.campus_id!==gid&&(v.operating_scope==="all"||(v.operating_scope==="multiple"&&(v.operating_campuses||[]).indexOf(gid)>=0));});
    var list=host.querySelector("#acList"); host.querySelector("#acTop").style.display="none";
    list.innerHTML='<button type="button" class="ac-back" data-back="1"><i class="fa-solid fa-arrow-left"></i> All campuses</button>'
     +'<div class="ac-h"><span class="ac-ico" style="width:3.2rem;height:3.2rem">'+(r?logoOf(r):'<i class="fa-solid fa-triangle-exclamation" style="color:#dc2626"></i>')+'</span><div><h3>'+(r?e3(r.name):'No campus chosen yet')+'</h3><span class="muted" style="font-size:.8rem">'+vs.length+' vendor'+(vs.length===1?'':'s')+(r&&r.state?' · '+e3(r.state):'')+'</span></div></div>'
     +(vs.length?vs.map(vendorRow).join(""):'<p class="muted">No vendors yet.</p>')
     +(also.length?'<div class="ac-sec">Also sells here ('+also.length+')</div>'+also.map(vendorRow).join(""):"");
  }
  function loadSubs(host){
    var box=host.querySelector("#acSubs"); if(!box) return;
    sb.rpc("admin_campus_submissions").then(function(r){
      var rows=(r&&r.data)||[]; if(!rows.length){ box.innerHTML=""; return; }
      box.innerHTML='<div class="ac-sec" style="margin-top:0">New schools to confirm ('+rows.length+')</div>'+rows.map(function(x){
        return '<div class="ac-sub"><div class="ac-sub-h"><span class="ac-ico"><i class="fa-solid fa-graduation-cap"></i></span><div><b>'+e3(x.name)+'</b><small>'+(Number(x.users_count)||0)+' student'+(Number(x.users_count)===1?'':'s')+' · '+(Number(x.vendors_count)||0)+' vendor'+(Number(x.vendors_count)===1?'':'s')+'</small>'
          +(x.submitter_name||x.submitter_email?'<small class="ac-who"><i class="fa-solid fa-user"></i> Requested by <b>'+e3(x.submitter_name||x.submitter_email)+'</b>'+(x.submitter_email&&x.submitter_name?' · '+e3(x.submitter_email):'')+(x.submitter_phone?' · '+e3(x.submitter_phone):'')+'</small>':'')
          +(x.shop_names?'<small class="ac-who"><i class="fa-solid fa-store"></i> Shops using it: '+e3(x.shop_names)+'</small>':'')+'</div></div>'
          +'<div class="ac-sub-a"><button type="button" class="ok" data-sub="approve" data-n="'+e3(x.name_norm)+'">Approve</button><button type="button" data-sub="merge" data-n="'+e3(x.name_norm)+'">Same as…</button><button type="button" class="no" data-sub="reject" data-n="'+e3(x.name_norm)+'">Reject</button></div></div>';}).join("");
      box.dataset.rows=JSON.stringify(rows);
    }).catch(function(){});
  }
  function subAction(host,act,norm){
    var done=function(msg){ try{showToast(msg,"success");}catch(_){} loadSubs(host); };
    var fail=function(e){ try{showToast((e&&e.message)||"Couldn't save that.","error");}catch(_){} };
    if(act==="approve"){ sb.rpc("admin_review_campus_school",{p_norm:norm,p_action:"approve"}).then(function(r){ if(r.error) return fail(r.error); done("School approved."); }); }
    else if(act==="reject"){ if(!confirm("Reject this school? Everyone who picked it will be set to 'Not on a campus'.")) return; sb.rpc("admin_review_campus_school",{p_norm:norm,p_action:"reject"}).then(function(r){ if(r.error) return fail(r.error); done("School rejected."); }); }
    else if(act==="merge"){ window.lvCampuses().then(function(){ window.lvOpenCampusPicker({title:"Which school is it?",current:"",onPick:function(t){ sb.rpc("admin_review_campus_school",{p_norm:norm,p_action:"merge",p_target:t.id}).then(function(r){ if(r.error) return fail(r.error); done("Merged into "+t.name+"."); }); }}); }); }
  }
  window.lvAdminVendorsTabs=function(active){
    return '<div class="lv-avt" role="tablist"><button type="button" role="tab" class="'+(active==="applications"?"on":"")+'" onclick="navigate(\'adminPanel\',{status:\'pending\'})">Applications</button><button type="button" role="tab" class="'+(active==="students"?"on":"")+'" onclick="navigate(\'adminCampuses\')">Students &amp; campuses</button></div>';
  };
  window.renderAdminCampuses=async function(){
    var html='<h2><i class="fa-solid fa-gear"></i> Admin: Vendors</h2>'+adminNavHtml("adminCampuses")+window.lvAdminVendorsTabs("students")+'<div id="acHost"><p class="muted" style="margin:1rem 0"><i class="fa-solid fa-spinner fa-spin"></i> Loading…</p></div>';
    setTimeout(async function(){
      var host=document.getElementById("acHost"); if(!host) return;
      try{
        await window.lvCampuses();
        var res=await Promise.all([sb.from("vendors").select("id,business_name,logo_url,campus_id,operating_scope,operating_campuses,verification_status,is_active,student_verified,campus_setup_done").is("deleted_at",null).limit(5000),sb.from("vendor_student_verification").select("vendor_id,status,matric_pending")]);
        if(res[0].error) throw res[0].error;
        var svm=new Map(((res[1].data)||[]).map(function(x){return [x.vendor_id,x];}));
        var all=(res[0].data||[]).map(function(v){var x=svm.get(v.id); v.svs=x?x.status:null; v.nomatric=!!(x&&x.matric_pending); return v;});
        var by={}; all.forEach(function(v){ var k=v.campus_id&&v.campus_id!=="none"?v.campus_id:"__none"; (by[k]=by[k]||[]).push(v); });
        ADM={all:all,by:by,mode:"review"};
        var total=all.length,set=all.length-(by.__none||[]).length,ver=all.filter(function(v){return v.student_verified;}).length,pend=all.filter(function(v){return v.svs==="pending";}).length;
        host.innerHTML='<div id="acSubs"></div><div id="acTop"><details class="ac-drawer"><summary><span class="ac-sum-t">Overview</span><span class="ac-sum-v"><b>'+total+'</b> vendors<i>·</i><b>'+(by.__none||[]).length+'</b> no campus<i>·</i><b>'+pend+'</b> to review</span><span class="ac-sum-chev" aria-hidden="true"></span></summary><div class="ac-stats"><div class="ac-stat"><b>'+total+'</b><span>Vendors</span></div><div class="ac-stat ok"><b>'+set+'</b><span>With a campus</span></div><div class="ac-stat '+((by.__none||[]).length?'bad':'')+'"><b>'+(by.__none||[]).length+'</b><span>No campus yet</span></div><div class="ac-stat ok"><b>'+ver+'</b><span>Verified students</span></div><div class="ac-stat '+(pend?'warn':'')+'"><b>'+pend+'</b><span>Verifications to review</span></div><div class="ac-stat"><b>'+Object.keys(by).filter(function(k){return k!=="__none";}).length+'</b><span>Campuses with vendors</span></div></div></details>'
          +'<div class="ac-tools"><input type="search" placeholder="Search a vendor or campus…"><button type="button" class="ac-chip on" data-m="review">To review</button><button type="button" class="ac-chip" data-m="verified">Verified</button><button type="button" class="ac-chip" data-m="unverified">Unverified</button><button type="button" class="ac-chip" data-m="all">By campus</button></div></div><div id="acList"></div>';
        paintList(host); loadSubs(host);
        host.addEventListener("input",function(e){ if(e.target.matches("input")) paintList(host); });
        host.addEventListener("click",function(e){
          var sa=e.target.closest("[data-sub]"); if(sa){ subAction(host,sa.dataset.sub,sa.dataset.n); return; }
          var m=e.target.closest("[data-m]"); if(m){ ADM.mode=m.dataset.m; host.querySelectorAll("[data-m]").forEach(function(c){c.classList.toggle("on",c===m);}); paintList(host); return; }
          var g=e.target.closest("[data-g]"); if(g){ paintDetail(host,g.dataset.g); window.scrollTo({top:0}); return; }
          if(e.target.closest("[data-back]")){ host.querySelector("#acTop").style.display=""; paintList(host); return; }
          var v=e.target.closest("[data-v]"); if(v){
            var vv=(ADM.all||[]).filter(function(x){return String(x.id)===String(v.dataset.v);})[0];
            if(window.lvAdminSvReview){ window.lvAdminSvReview(v.dataset.v,vv&&vv.business_name,function(){ try{navigate("adminCampuses",{},false);}catch(_){} }); }
            else { try{navigate("storefront",{vendorId:v.dataset.v});}catch(_){} }
          }
        });
      }catch(err){ host.innerHTML='<div class="empty-state">Couldn\'t load campuses. '+e3(err&&err.message||"")+'</div>'; }
    },0);
    return html;
  };
})();


/* ---- instant tab feedback: the tapped tab lights up at once, before the page finishes loading ---- */
(function(){
  document.addEventListener("click",function(e){
    var t=e.target&&e.target.closest&&e.target.closest(".order-status-pill,.vendor-orders-perspective-tabs button,.vendor-request-tab");
    if(!t||t.classList.contains("active")) return;
    var sib=t.parentNode&&t.parentNode.children; if(!sib) return;
    for(var i=0;i<sib.length;i++){ if(sib[i].classList&&(sib[i].tagName==="BUTTON"||sib[i].getAttribute("role")==="tab")) sib[i].classList.toggle("active",sib[i]===t); }
    var wrap=document.getElementById("orderListWrap"); if(wrap&&t.closest(".order-status-pills-rail,.vendor-orders-perspective-tabs")){ wrap.style.transition="opacity .12s"; wrap.style.opacity=".4"; }
  },true);
})();

/* Fully verified ticks: show a tick only when the vendor is admin-approved AND student-verified */
(function(){
  var SET=null,NAMES=null,NSSET=null,NSNAMES=null,T=0,Q=0;
  function norm(t){ return String(t||"").replace(/\s+/g," ").trim().toLowerCase(); }
  var TICKED=/(^|\s)(lv-svi|lv-nsv|lv-cr-vtick|lv-cr-vbadge)(\s|$)/;
  function hasTick(el){
    var p=el.parentElement;
    if(el.querySelector("[data-vt],.lv-svi,.lv-nsv,.lv-cr-vtick")) return true;
    if(p&&p.querySelector(":scope > [data-vt], :scope > .lv-svi, :scope > .lv-nsv, :scope > .lv-cr-vtick, :scope > .lv-cr-vbadge")) return true;
    return false;
  }
  // Any place that prints a verified vendor's name (leaderboard, podium, follower lists, cart, orders ...) gets the green tick
  // right after it, so the tick does not depend on every page's template remembering to add one.
  function scanNames(){
    if(!NAMES||(!NAMES.size&&!(NSNAMES&&NSNAMES.size))) return;
    var root=document.getElementById("app"); if(!root) return;
    root.querySelectorAll("strong,h1,h2,h3,h4,b,.nm,[class*='-name']").forEach(function(el){
      if(el.dataset.lvnt) return;
      if(el.closest(".product-card-wrap,.product-comment-row,.search-page-chip,button,input,textarea,select")&&!el.closest(".lb-row,.lb-pod")) return;
      var text="",ok=true;
      el.childNodes.forEach(function(n){ if(n.nodeType===3) text+=n.nodeValue; else if(!(n.nodeType===1&&(TICKED.test(n.className||"")||n.hasAttribute("data-vt")))) ok=false; });
      if(!ok||!text.trim()) return;
      var nk=norm(text), isNs=!!(NSNAMES&&NSNAMES.has(nk));
      if(!NAMES.has(nk)&&!isNs) return;
      el.dataset.lvnt="1";
      if(hasTick(el)) return;
      var i=document.createElement("i"); i.className=isNs?"fa-solid fa-circle-check lv-nsv":"fa-solid fa-circle-check lv-svi"; i.title=isNs?"Verified seller":"Verified vendor"; i.setAttribute("aria-label",isNs?"Verified seller":"Verified vendor");
      el.appendChild(document.createTextNode(" ")); el.appendChild(i);
    });
  }
  function paint(){
    Q=0; if(!SET) return;
    document.querySelectorAll("[data-vt]").forEach(function(el){
      var vid=String(el.getAttribute("data-vt")), ns=!!(NSSET&&NSSET.has(vid)), on=SET.has(vid)||ns;
      if(on!==el.classList.contains("lv-on")) el.classList.toggle("lv-on",on);
      if(ns!==el.classList.contains("lv-blue")) el.classList.toggle("lv-blue",ns);
    });
    scanNames();
    keepTicksVisible();
  }
  // A long name is cut with "..." and would swallow the tick printed after it: keep the name's text shrinkable and the tick always visible.
  function keepTicksVisible(){
    document.querySelectorAll("#app [data-vt].lv-on, #app .lv-svi, #app .lv-cr-vtick").forEach(function(t){
      var h=t.parentElement; if(!h||h.dataset.lvfx||h.dataset.lvck||t.classList.contains("vmp-tick")||h.classList.contains("vmp-pin")) return;
      if(!h.clientWidth) return;
      h.dataset.lvck="1";
      var cs=getComputedStyle(h);
      if(cs.textOverflow!=="ellipsis"||h.scrollWidth<=h.clientWidth+1) return;
      h.dataset.lvfx="1";
      var span=document.createElement("span"); span.className="lv-nm-t";
      var n=h.firstChild, moved=false;
      while(n&&n!==t){ var nx=n.nextSibling; if(n.nodeType===3||(n.nodeType===1&&n.tagName!=="I")){ span.appendChild(n); moved=true; } n=nx; }
      if(!moved) return;
      h.insertBefore(span,t); h.classList.add("lv-nm-flex");
    });
  }
  function sched(){ if(!Q){ Q=setTimeout(function(){ requestAnimationFrame(paint); },300); } }
  function load(){
    if(typeof sb==="undefined"||!sb||!sb.from){ setTimeout(load,400); return; }
    T=Date.now();
    sb.from("vendors").select("id,business_name").eq("verification_status","verified").eq("student_verified",true).is("deleted_at",null).limit(5000)
      .then(function(r){ if(r&&!r.error&&r.data){ SET=new Set(r.data.map(function(x){return String(x.id);})); NAMES=new Set(r.data.map(function(x){return norm(x.business_name);}).filter(Boolean)); sched(); } });
    // verified sellers who are not students: their blue tick follows them everywhere, like the green one follows students
    sb.from("vendors").select("id,business_name").eq("verification_status","verified").eq("non_student_verified",true).is("deleted_at",null).limit(5000)
      .then(function(r){ if(r&&!r.error&&r.data){ NSSET=new Set(r.data.map(function(x){return String(x.id);})); NSNAMES=new Set(r.data.map(function(x){return norm(x.business_name);}).filter(Boolean)); sched(); } });
  }
  load();
  setInterval(function(){ if(Date.now()-T>180000) load(); },60000);
  new MutationObserver(sched).observe(document.documentElement,{childList:true,subtree:true});
})();

/* Always run the newest version: when the app comes back to the front, compare the running build with the deployed one and reload if it is behind */
(function(){
  var run=null; try{ var m=/[?&]v=(\d+)/.exec((document.querySelector('script[src*="01-app.js"]')||{}).src||""); run=m?+m[1]:null; }catch(_){}
  if(!run) return;
  var busy=false,last=0;
  function typing(){ var a=document.activeElement; return !!(a&&/^(INPUT|TEXTAREA)$/.test(a.tagName)&&String(a.value||"").trim().length>1); }
  async function check(){
    if(busy||Date.now()-last<20000) return; busy=true; last=Date.now();
    try{
      var r=await fetch("/sw.js?_="+Date.now(),{cache:"no-store"}); var t=await r.text();
      var m=/levromart-shell-v(\d+)/.exec(t); var live=m?+m[1]:0;
      if(live>run&&!typing()){
        try{ var reg=await navigator.serviceWorker.getRegistration(); if(reg) await reg.update(); }catch(_){}
        try{ var ks=await caches.keys(); await Promise.all(ks.filter(function(k){return /shell/.test(k);}).map(function(k){return caches.delete(k);})); }catch(_){}
        location.reload();
      }
    }catch(_){} finally{ busy=false; }
  }
  document.addEventListener("visibilitychange",function(){ if(document.visibilityState==="visible") check(); });
  window.addEventListener("pageshow",function(){ check(); });
  setTimeout(check,4000); setInterval(check,300000);
})();


/* Search page: say which campus the results are limited to */
(function(){
  function fill(){
    var n=document.getElementById("searchScopeNote"); if(!n||!window.lvViewCampus) return;
    var v=window.lvViewCampus(); if(v==="all"){ n.hidden=true; return; }
    window.lvCampuses().then(function(){
      var r=window.lvCampusById(v); if(!r){ n.hidden=true; return; }
      n.innerHTML='<i class="fa-solid fa-graduation-cap"></i><span>Showing <b></b> only</span><button type="button">Change</button>';
      n.querySelector("b").textContent=r.name;
      n.querySelector("button").onclick=function(){ window.lvOpenCampusPicker({title:"Browse a campus",current:v,allowAll:true,onPick:function(x){ try{localStorage.setItem("lv-view-campus",x.all?"all":x.id);}catch(_){} fill(); try{window.lvApplyCampusScope&&window.lvApplyCampusScope();}catch(_){} var t=document.getElementById("searchPageInput"); if(t&&t.value.trim()&&typeof runSearchPageQuery==="function") runSearchPageQuery(t.value.trim(),false); }}); };
      n.hidden=false;
    });
  }
  document.addEventListener("levromart:view-rendered",function(){ setTimeout(fill,0); });
  try{ new MutationObserver(function(){ var n=document.getElementById("searchScopeNote"); if(n&&n.hidden&&!n.dataset.f){ n.dataset.f="1"; fill(); } }).observe(document.body,{childList:true,subtree:true}); }catch(_){}
})();

/* sign-up form: the two account-type cards drive the (hidden) select the form reads */
document.addEventListener("click",function(e){
  var b=e.target.closest&&e.target.closest("#loginRoleSeg button[data-r]"); if(!b) return;
  var sel=document.getElementById("loginRole"); if(sel) sel.value=b.dataset.r;
  b.parentNode.querySelectorAll("button").forEach(function(x){ var on=x===b; x.classList.toggle("on",on); x.setAttribute("aria-checked",String(on)); });
});


/* The bell next to "Following" shows the chosen notification mode: All = blue bell, Most relevant = star, Off = bell with a slash. */
(function(){
  var ICON={all:"fa-solid fa-bell",relevant:"fa-solid fa-star",off:"fa-regular fa-bell-slash"};
  var Q=0;
  function paint(){
    Q=0;
    document.querySelectorAll(".storefront-follow-wrap").forEach(function(w){
      var bell=w.querySelector(".follow-settings-btn"); if(!bell) return;
      var vid=w.getAttribute("data-follow-vendor-id")||"";
      var menu=w.querySelector(".follow-menu")||(vid&&document.querySelector('.follow-menu[data-follow-sheet-vendor-id="'+CSS.escape(vid)+'"]'));
      var row=menu&&menu.querySelector('.follow-mode-row[aria-pressed="true"]');
      var mode=(row&&row.getAttribute("data-notify-mode"))||"all";
      bell.setAttribute("data-mode",mode);
      var i=bell.querySelector("i"); if(i&&i.className!==ICON[mode]) i.className=ICON[mode];
    });
  }
  function sched(){ if(!Q) Q=requestAnimationFrame(paint); }
  try{ new MutationObserver(sched).observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:["aria-pressed","disabled"]}); }catch(_){}
  sched();
})();

// "Map" button on the Vendors page (and everything that asks for the map view) opens this page; the first-visit tour keeps the small inline map.
(function () {
  const inline = window.switchVendorsView; if (typeof inline !== "function") return;
  window.switchVendorsView = function (mode) {
    if (mode === "map" && !window.__lvInlineMap) { try { return navigate("vendorsMap"); } catch (_) {} }
    return inline.apply(this, arguments);
  };
})();

