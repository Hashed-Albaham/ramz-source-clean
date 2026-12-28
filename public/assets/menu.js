(function(){
"use strict";
var P = new URLSearchParams(location.search);
var MODE = (P.get('p')==='menu') ? 'menu' : 'catalog';
var D = window.DATA[MODE];
var SECS = D.items;

var I18N = {
  ar:{
    brand:'مطعم بيت الشام', brandSub:'قائمة الطعام',
    demo:'صفحة تجريبية — البيانات والطلبات للعرض فقط.',
    searchPh:'ابحث في {n} صنفاً…', all:'الكل', results:'نتائج البحث',
    result:'نتيجة', results2:'نتائج', noRes:'لا يوجد صنف بهذا الاسم',
    noResSub:'جرّب كلمة أقصر أو ابحث باسم الطبق فقط.',
    viewAll:'عرض كل الأصناف', more:'و{n} صنفاً آخر', of:'من',
    addToOrder:'أضف إلى الطلب', featured:'مميز', cartTitle:'طلبك',
    cartGo:'عرض الطلب', cartNote:'شاشة السلة الحالية تبقى كما هي في هذا النموذج.',
    back:'رجوع', close:'إغلاق', prev:'السابق', next:'التالي', item:'صنف',
    secMeta:'{n} · {m}', sheetMeta:'{n} في {m}'
  },
  en:{
    brand:'Beit Al-Sham Restaurant', brandSub:'Food menu',
    demo:'Demo page — data and orders are for display only.',
    searchPh:'Search {n} items…', all:'All', results:'Search results',
    result:'result', results2:'results', noRes:'No item matches that name',
    noResSub:'Try a shorter word or the dish name only.',
    viewAll:'View all items', more:'{n} more items', of:'of',
    addToOrder:'Add to order', featured:'Featured', cartTitle:'Your order',
    cartGo:'View order', cartNote:'The current cart screen is unchanged in this prototype.',
    back:'Back', close:'Close', prev:'Previous', next:'Next', item:'item',
    secMeta:'{n} · {m}', sheetMeta:'{n} in {m}'
  }
};
var L = 'ar';
function t(k){ return I18N[L][k]; }
function nfmt(n){ return String(n); }
function itemsWord(n){ if(L==='en') return n===1?'1 item':n+' items';
  if(n===1) return 'صنف واحد'; if(n===2) return 'صنفان'; if(n>=3&&n<=10) return n+' أصناف'; return n+' صنفاً'; }
function secsWord(n){ if(L==='en') return n===1?'1 section':n+' sections';
  if(n===1) return 'قسم واحد'; if(n===2) return 'قسمان'; if(n>=3&&n<=10) return n+' أقسام'; return n+' قسماً'; }
function price(p){ var s=String(p); return s.replace(/\.00$/,''); }
// المصغّر يُعرض 58×58 CSS (116 بكسل جهازياً على 2x)، والمصدر 480 — أربعة
// أضعاف الحاجة. النسخ 320 و360 موجودة في R2 أصلاً (يولّدها خطّ الرفع)، فـsrcset
// يجعل الهاتف ينزل 320 (8.5 ك.ب) بدل 480 (22 ك.ب). ولا يُعلَن مرشّح لا وجود له:
// المتصفح لا يرجع إلى src حين يفشل المرشّح، فيرى الزائر صورة مكسورة.
function thumbSet(u){
  if(!/^\/media\/.*\.webp$/.test(u||'')) return '';
  return ' srcset="'+esc(u.replace(/\.webp$/,'-320.webp'))+' 320w, '+esc(u.replace(/\.webp$/,'-360.webp'))+' 360w, '+esc(u)+' 480w" sizes="58px"';
}
function esc(s){ return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
function q(sel,root){ return (root||document).querySelector(sel); }
function qa(sel,root){ return Array.prototype.slice.call((root||document).querySelectorAll(sel)); }

var TOTAL = SECS.reduce(function(a,s){ return a+s.items.length; },0);
var state = { cart:{}, openSec:null, list:[], pi:0, qty:1, query:'' };

function itemKey(si,ii){ return si+':'+ii; }
function allItems(){
  var out=[];
  SECS.forEach(function(s,si){ s.items.forEach(function(it,ii){ out.push({it:it,si:si,ii:ii,sec:s.name,key:itemKey(si,ii)}); }); });
  return out;
}

/* ---------- hero ---------- */
function renderHero(){
  var pick = SECS[1] || SECS[0];
  var hero = pick.items.filter(function(i){return i.f;})[0] || pick.items[0];
  var cover = D.cover || hero.i;   /* غلاف الصفحة إن وُجد، وإلا صورة الصنف المميز للقسم الأول */
  q('#heroimg').src = cover;
  q('#heroimg').alt = D.cover ? D.name : hero.n;
  q('#h1').textContent = L==='en' ? t('brand') : D.name;
  q('#herosub').innerHTML = '<span>'+esc(itemsWord(TOTAL))+'</span><span class="dot"></span><span>'+esc(secsWord(SECS.length))+'</span>';
  q('.brand .nm').textContent = L==='en' ? t('brand') : D.name;
  q('.brand .mt').textContent = t('brandSub');
  q('.sbox input').placeholder = t('searchPh').replace('{n}',TOTAL);
  q('.demo-note').textContent = t('demo');
  document.title = (L==='en'?t('brand'):D.name)+' — '+(L==='en'?'Menu':'القائمة');
}

/* ---------- tabs ---------- */
function renderTabs(){
  var h = '<button class="chip" data-tab="all" aria-selected="'+(state.query?'false':'true')+'">'+esc(t('all'))+'</button>';
  SECS.forEach(function(s){ h += '<button class="chip" data-tab="'+s.id+'" aria-selected="false">'+esc(s.name)+'</button>'; });
  q('#tabs').innerHTML = h;
}

/* ---------- section cards ---------- */
function renderCards(){
  var h='';
  SECS.forEach(function(s,si){
    var hero = s.items.filter(function(i){return i.f;})[0] || s.items[0];
    var heroIdx = s.items.indexOf(hero);
    var small = s.items.length <= 4;
    var rest = small ? s.items.slice() : s.items.filter(function(_,i){ return i!==heroIdx; });
    var sample = rest.slice(0, small ? 4 : 3);
    var left = rest.length - sample.length;
    h += '<article class="card" id="card-'+s.id+'" data-sec="'+si+'">';
    h += '<button class="ph" data-open="'+si+'" aria-label="'+esc(s.name)+'"><img src="'+esc(hero.i)+'" alt="'+esc(hero.n)+'" loading="lazy" decoding="async">';
    h += '<span class="ov"><span class="h2">'+esc(s.name)+'</span><span class="cnt num">'+esc(itemsWord(s.items.length))+'</span></span></button>';
    h += '<div class="sample">';
    sample.forEach(function(it){
      var ii = s.items.indexOf(it);
      // صفّ العيّنة صار حاوية لا زراً: الزر لا يُوضع داخل زر. النقر على الصف
      // يفتح المعاينة، وزر «+» يضيف مباشرة بنفس مسار الإضافة داخل القسم.
      h += '<div class="srow" data-pv="'+si+':'+ii+'">'
        +  '<img class="th" src="'+esc(it.i)+'"'+thumbSet(it.i)+' alt="" loading="lazy" decoding="async">'
        +  '<span class="tx"><span class="nm">'+esc(it.n)+'</span><span class="ds">'+esc(it.d)+'</span></span>'
        +  '<span class="pr num">'+price(it.p)+'<span class="cur">ر.س</span></span>'
        +  '<button class="sadd" type="button" data-add="'+si+':'+ii+'" aria-label="'+esc(t('addToOrder'))+'"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M12 6v12M6 12h12"/></svg></button>'
        +  '</div>';
    });
    h += '</div>';
    if(left>0){
      h += '<button class="more" data-open="'+si+'">'+esc(t('viewAll'))+' <span class="num">('+s.items.length+')</span>'
        +  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m14 6-6 6 6 6"/></svg></button>';
    } else {
      h += '<span class="gap6"></span>';
    }
    h += '</article>';
  });
  q('#secs').innerHTML = h;
}

/* ---------- section sheet ---------- */
function rowHTML(x){
  var it=x.it;
  return '<div class="irow" data-pv="'+x.key+'">'
    + '<img class="th" src="'+esc(it.i)+'"'+thumbSet(it.i)+' alt="" loading="lazy" decoding="async">'
    + '<span class="tx"><span class="nm">'+esc(it.n)+(it.f?'<span class="tag">'+esc(t('featured'))+'</span>':'')+'</span>'
    + '<span class="ds">'+esc(it.d)+'</span>'
    + '<span class="pr num">'+price(it.p)+'<span class="cur">ر.س</span></span></span>'
    + '<button class="add" data-add="'+x.key+'" aria-label="'+esc(t('addToOrder'))+'"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg></button>'
    + '</div>';
}
function openSheet(si){
  var s=SECS[si];
  state.openSec=si;
  var hero = s.items.filter(function(i){return i.f;})[0] || s.items[0];
  q('#st').textContent = s.name;
  q('#sm').textContent = itemsWord(s.items.length);
  var h = '<div class="hero2"><img src="'+esc(hero.i)+'" alt="" loading="lazy"></div><div class="list">';
  s.items.forEach(function(it,ii){ h += rowHTML({it:it,si:si,ii:ii,key:itemKey(si,ii),sec:s.name}); });
  h += '</div>';
  q('#sb').innerHTML=h;
  q('#sb').scrollTop=0;
  q('#sheet').dataset.open='1';
  document.body.dataset.lock='1';
  q('#sheet .ibtn').focus({preventScroll:true});
}
function closeSheet(){ q('#sheet').dataset.open='0'; state.openSec=null; unlock(); }
function unlock(){ if(q('#pv').dataset.open!=='1' && q('#sheet').dataset.open!=='1') document.body.dataset.lock='0'; }

/* ---------- item preview ---------- */
function openPreview(list, index){
  state.list=list; state.pi=index; state.qty=1;
  var x=list[index], it=x.it;
  q('#pimg').src=it.i; q('#pimg').alt=it.n;
  q('#pname').textContent=it.n;
  q('#pmeta').innerHTML = '<span>'+esc(x.sec)+'</span>'+(it.f?'<span class="tag">'+esc(t('featured'))+'</span>':'');
  q('#pdesc').textContent=it.d;
  q('#qval').textContent='1';
  q('#pcntr').textContent=(index+1)+' '+t('of')+' '+list.length;
  q('#pprev').disabled = index<=0;
  q('#pnext').disabled = index>=list.length-1;
  updateAddLabel();
  q('#pv').dataset.open='1';
  document.body.dataset.lock='1';
}
function updateAddLabel(){
  var x=state.list[state.pi]; if(!x) return;
  var unit=parseFloat(x.it.p)||0;
  q('#paddp').textContent = price((unit*state.qty).toFixed(2))+' ر.س';
}
function closePreview(){ q('#pv').dataset.open='0'; unlock(); }
function stepPreview(d){ var n=state.pi+d; if(n>=0 && n<state.list.length) openPreview(state.list,n); }

/* ---------- tab scroller ---------- */
function syncTabs(){
  var el=q('#tabs'), nav=document.querySelector('.tabs');
  var max=el.scrollWidth-el.clientWidth, sl=Math.abs(el.scrollLeft);
  nav.dataset.can = max>4 ? '1':'0';
  nav.dataset.start = sl<6 ? '1':'0';
  nav.dataset.end = (max-sl)<6 ? '1':'0';
}
q('#tabL') && q('#tabL').addEventListener('click',function(){ q('#tabs').scrollBy({left: (document.documentElement.dir==='rtl'?1:-1)*260, behavior:'smooth'}); });
q('#tabR') && q('#tabR').addEventListener('click',function(){ q('#tabs').scrollBy({left: (document.documentElement.dir==='rtl'?-1:1)*260, behavior:'smooth'}); });

/* ---------- search ---------- */
function renderSearch(){
  var qq=state.query.trim().toLowerCase();
  var resEl=q('#res'), secsEl=q('#secs');
  if(!qq){ resEl.dataset.on='0'; secsEl.classList.remove('is-hidden'); return; }
  var hits=allItems().filter(function(x){
    return (x.it.n+' '+x.it.d).toLowerCase().indexOf(qq)>-1;
  });
  state.searchHits=hits;
  secsEl.classList.add('is-hidden'); resEl.dataset.on='1';
  var word = hits.length===1? t('result') : t('results2');
  var h='<div class="hd"><h2>'+esc(t('results'))+'</h2><span class="c num">'+hits.length+' '+word+'</span></div>';
  if(!hits.length){ h+='<div class="list"><div class="empty"><b>'+esc(t('noRes'))+'</b>'+esc(t('noResSub'))+'</div></div>'; }
  else { h+='<div class="list">'; hits.slice(0,60).forEach(function(x){ h+=rowHTML(x); }); h+='</div>'; }
  resEl.innerHTML=h;
}

/* ---------- cart ---------- */
// سعر الصنف بالمعرّف الحقيقي: الشريط يقرأ من السلة الحقيقية لا من نسخة.
var IDPRICE = {};
SECS.forEach(function(sec){ (sec.items||[]).forEach(function(it){ if(it.id) IDPRICE[String(it.id)] = parseFloat(it.p)||0; }); });
function cartTotals(){
  var api = window.RamzCart;
  if(api && typeof api.state === 'function'){
    var st = api.state() || {};
    var n=0,sum=0;
    (st.lines||[]).forEach(function(l){
      var qy = Number(l.qty)||0;
      n += qy; sum += (IDPRICE[String(l.id)]||0)*qy;
    });
    return {n:n,sum:sum};
  }
  var n2=0,sum2=0;
  Object.keys(state.cart).forEach(function(k){
    var qy=state.cart[k]; if(!qy) return;
    var parts=k.split(':'), it=SECS[+parts[0]].items[+parts[1]];
    n2+=qy; sum2+=(parseFloat(it.p)||0)*qy;
  });
  return {n:n2,sum:sum2};
}
function renderCart(){
  var c=cartTotals();
  q('#cn').textContent=c.n;
  q('#ct').textContent=price(c.sum.toFixed(2))+' ر.س';
  q('#cartbar').dataset.open = c.n? '1':'0';
  document.body.dataset.cart = c.n? '1':'0';
}
document.addEventListener('ramz:cart',function(){ renderCart(); });
function addToCart(key,qy){
  state.cart[key]=(state.cart[key]||0)+(qy||1);
  renderCart();
  var b=q('[data-add="'+key+'"]');
  if(b){ b.dataset.in='1'; setTimeout(function(){ b.dataset.in='0'; },700); }
}

/* ---------- events ---------- */
document.addEventListener('click',function(e){
  var el=e.target.closest ? e.target.closest('[data-close],[data-open],[data-pv],[data-add],[data-tab]') : null;
  if(!el) return;
  if(el.hasAttribute('data-close')){ closePreview(); closeSheet(); return; }
  if(el.hasAttribute('data-open')){ openSheet(+el.getAttribute('data-open')); return; }
  if(el.hasAttribute('data-add')){ e.stopPropagation(); addToCart(el.getAttribute('data-add'),1); return; }
  if(el.hasAttribute('data-pv')){
    var key=el.getAttribute('data-pv'), p=key.split(':'), si=+p[0];
    var list = state.query.trim()? state.searchHits.map(function(x){return x;}) : SECS[si].items.map(function(it,ii){ return {it:it,si:si,ii:ii,key:itemKey(si,ii),sec:SECS[si].name}; });
    var idx = list.findIndex(function(x){ return x.key===key; });
    openPreview(list, idx<0?0:idx); return;
  }
  if(el.hasAttribute('data-tab')){
    var id=el.getAttribute('data-tab');
    qa('.chip').forEach(function(c){ c.setAttribute('aria-selected', c===el?'true':'false'); });
    if(id==='all'){ window.scrollTo({top:0,behavior:'smooth'}); return; }
    var card=q('#card-'+id);
    if(card){ card.scrollIntoView({behavior:'smooth',block:'start'}); card.classList.add('flash'); setTimeout(function(){card.classList.remove('flash');},1200); }
    return;
  }
});
q('#q').addEventListener('input',function(e){ state.query=e.target.value; renderSearch(); });
q('#msearch').addEventListener('click',function(){ var b=q('.sbox'); b.classList.toggle('open'); if(b.classList.contains('open')) q('#q').focus(); });
q('#pprev').addEventListener('click',function(){ stepPreview(-1); });
q('#pnext').addEventListener('click',function(){ stepPreview(1); });
q('#qplus').addEventListener('click',function(){ state.qty=Math.min(99,state.qty+1); q('#qval').textContent=state.qty; updateAddLabel(); });
q('#qminus').addEventListener('click',function(){ state.qty=Math.max(1,state.qty-1); q('#qval').textContent=state.qty; updateAddLabel(); });
q('#padd').addEventListener('click',function(){ var x=state.list[state.pi]; if(!x) return; addToCart(x.key,state.qty); closePreview(); });
q('#cgo').addEventListener('click',function(){ toast(t('cartNote')); });
q('#share').addEventListener('click',function(){ if(navigator.share){ navigator.share({title:document.title,url:location.href}); } else { toast(location.href); } });
q('#lang').addEventListener('click',function(){ L = (L==='ar')?'en':'ar'; applyLang(); });
document.addEventListener('keydown',function(e){
  if(e.key==='Escape'){ closePreview(); closeSheet(); }
  if(q('#pv').dataset.open==='1'){ var rtl=document.documentElement.dir==='rtl'; if(e.key==='ArrowLeft') stepPreview(rtl?1:-1); if(e.key==='ArrowRight') stepPreview(rtl?-1:1); }
});
function toast(msg){
  var d=document.createElement('div');
  d.textContent=msg;
  d.className='toast';
  document.body.appendChild(d); setTimeout(function(){ d.remove(); },2600);
}
function applyLang(){
  document.documentElement.lang = L;
  document.documentElement.dir = L==='ar'?'rtl':'ltr';
  q('#lang').textContent = L==='ar'?'EN':'ع';
  q('#lang').setAttribute('aria-label', L==='ar'?'English':'العربية');
  renderHero(); renderTabs(); renderCards(); renderSearch(); renderCart(); syncTabs();
}
renderHero(); renderTabs(); renderCards(); renderCart(); syncTabs();
q('#tabs').addEventListener('scroll',syncTabs);
window.addEventListener('resize',syncTabs);
})();
