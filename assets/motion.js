// Motion Engine 2.0 — selection also works without animation.
(function () {
  'use strict';
  var hub = document.querySelector('.universe');
  var reduced = matchMedia('(prefers-reduced-motion: reduce)');
  var pointer = matchMedia('(hover: hover) and (pointer: fine) and (min-width: 761px)');
  if (hub) {
    var links = hub.querySelectorAll('.universe-link');
    function preview(event) {
      var link = event.target.closest('.universe-link');
      if (!link || link.dataset.sector === hub.dataset.scene) return;
      links.forEach(function (item) { item.classList.toggle('is-preview', item === link); });
      hub.dataset.scene = link.dataset.sector;
      hub.querySelector('.sector b').textContent = hub.dataset.scene;
    }
    hub.addEventListener('focusin', preview);
    hub.addEventListener('pointerover', preview);
  }

  // Match a visible course link to the other document. No interception of clicks.
  function stage(event) {
    var vt = event.viewTransition;
    if (!vt) return;
    if (reduced.matches) return vt.skipTransition();
    var swap = event.type === 'pageswap';
    // Remove the real layers after their live snapshots finish.
    var impact = !swap && document.querySelector('.impact');
    if (impact) {
      var clear = () => delete impact.dataset.on;
      vt.finished.then(clear, clear);
      impact.dataset.on = '';
    }
    var nav = swap ? event.activation : window.navigation?.activation;
    var url = (swap ? nav?.entry : nav?.from)?.url;
    if (!url) return;
    var root = document.documentElement;
    var here = location.pathname, other = new URL(url).pathname;
    var course = /\/d\/[^/]+\.html$/;
    if (!course.test(here) && !course.test(other)) return;
    var pair = here + ' ' + other;
    var kind = pair.includes('/academic-map.html') ? 'orbit' :
      pair.includes('/disciplines.html') ? 'folder' :
      course.test(here) && course.test(other) ? 'course' : '';
    if (!kind) return;
    var scope = document.querySelector('dialog[open]') || document;
    var item = (swap || scrollY || kind === 'folder') && Array.from(scope.querySelectorAll('a')).find(function (a) {
      if (a.pathname !== other || !a.matches('.file-link,.open-file,.net-node,.atlas-jump,.map-node,#case-body a')) return false;
      var r = a.getBoundingClientRect();
      return r.bottom > 0 && r.top < innerHeight;
    });
    var target = (item && item.closest('.folder,dialog,#dossier')) || item || document.querySelector('.desk-hero,#sun');
    root.dataset.cut = kind;
    if (target) target.dataset.shared = '';
    vt.finished.finally(function () {
      delete root.dataset.cut;
      if (target) delete target.dataset.shared;
    });
  }
  window.addEventListener('pageswap', stage);
  window.addEventListener('pagereveal', stage);

  // Delegate to support dynamically rendered cards, with one frame per paint.
  var active, frame;
  function reset() {
    cancelAnimationFrame(frame);
    frame = 0;
    if (!active) return;
    active.classList.remove('is-tilting');
    ['--tilt-x', '--tilt-y', '--shine-x', '--shine-y'].forEach(function (key) {
      active.style.removeProperty(key);
    });
    active = null;
  }
  document.documentElement.classList.add('motion-ready');
  document.addEventListener('pointermove', function (e) {
    if (reduced.matches || !pointer.matches || e.pointerType === 'touch') return;
    var plane = hub ? e.target.closest('.universe') : e.target.closest('.samples a,.net-node,.map-node');
    if (active !== plane) reset();
    if (!plane || frame) return;
    active = plane;
    frame = requestAnimationFrame(function () {
      frame = 0;
      var r = plane.getBoundingClientRect();
      var x = (e.clientX - r.left) / r.width;
      var y = (e.clientY - r.top) / r.height;
      if (!hub) plane.classList.add('tilt-card', 'is-tilting');
      plane.style.setProperty('--tilt-x', (.5 - y) * (hub ? 18 : 6) + 'deg');
      plane.style.setProperty('--tilt-y', (x - .5) * (hub ? 22 : 6) + 'deg');
      plane.style.setProperty('--shine-x', x * 100 + '%');
      plane.style.setProperty('--shine-y', y * 100 + '%');
    });
  }, {passive:true});
  document.addEventListener('pointerleave', reset);
  window.addEventListener('blur', reset);
  reduced.addEventListener('change', reset);
  pointer.addEventListener('change', reset);

  if (reduced.matches || !('IntersectionObserver' in window)) return;
  var observer = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry, i) {
      if (!entry.isIntersecting) return;
      observer.unobserve(entry.target);
      entry.target.style.setProperty('--delay', Math.min(i, 4) * 32 + 'ms');
      entry.target.classList.add('motion-entry');
    });
  });
  document.querySelectorAll('.drow,.dmain > section,.dside > section').forEach(function (node) {
    observer.observe(node);
  });
})();
