/* شرائح الأقسام: الحالة النشطة أثناء التمرير. ملف خارجي لأن CSP يمنع inline. */
(function(){
  var nav = document.querySelector('[data-chips]');
  if (!nav) return;
  var chips = Array.prototype.slice.call(nav.querySelectorAll('[data-chip]'));
  function select(index){
    chips.forEach(function(item, i){
      if (i === index) item.setAttribute('aria-selected', 'true');
      else item.removeAttribute('aria-selected');
    });
  }
  nav.addEventListener('click', function(event){
    var chip = event.target.closest ? event.target.closest('[data-chip]') : null;
    if (!chip) return;
    select(chips.indexOf(chip));
  });
  // الشريط يعرف مكانه أثناء التمرير: القسم الظاهر هو المحدد.
  var sections = Array.prototype.slice.call(document.querySelectorAll('.sect'));
  if (!sections.length || !('IntersectionObserver' in window)) return;
  var visible = {};
  var observer = new IntersectionObserver(function(entries){
    entries.forEach(function(entry){ visible[entry.target.id] = entry.isIntersecting ? entry.intersectionRatio : 0; });
    var bestIndex = 0;
    var bestRatio = 0;
    sections.forEach(function(section, i){
      var ratio = visible[section.id] || 0;
      if (ratio > bestRatio) { bestRatio = ratio; bestIndex = i + 1; }
    });
    // عند أعلى الصفحة قبل أول قسم يبقى «الكل».
    if (window.scrollY < 80) bestIndex = 0;
    select(bestIndex);
  }, { rootMargin: '-72px 0px -55% 0px', threshold: [0, 0.25, 0.5, 1] });
  sections.forEach(function(section){ observer.observe(section); });
})();
