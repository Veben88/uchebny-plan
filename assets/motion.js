/* TeachMap motion layer: restrained motion, no dependencies. */
(function () {
  'use strict';
  var root = document.documentElement;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce) { root.classList.add('motion-reduced'); return; }
  root.classList.add('motion-ready');

  var reveal = [
    '.poster > div:first-child', '.poster .art', '.stages li',
    '.mission', '.step > *', '.target', '.big3 > *',
    '.samples > li', '.sem', '.drow', '.dmain > section', '.dside > section'
  ].join(',');
  var nodes = Array.prototype.slice.call(document.querySelectorAll(reveal));
  nodes.forEach(function (node, i) {
    node.classList.add('motion-reveal');
    node.style.setProperty('--reveal-delay', Math.min(i % 5, 4) * 55 + 'ms');
  });

  if ('IntersectionObserver' in window) {
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      });
    }, { rootMargin: '0px 0px -7% 0px', threshold: 0.08 });
    nodes.forEach(function (node) { observer.observe(node); });
  } else {
    nodes.forEach(function (node) { node.classList.add('is-visible'); });
  }

  var finePointer = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  if (!finePointer) return;

  /* Mouse parallax: foreground and background planes move at different depth. */
  var poster = document.querySelector('.poster');
  if (poster) {
    poster.addEventListener('pointermove', function (event) {
      var rect = poster.getBoundingClientRect();
      var x = (event.clientX - rect.left) / rect.width - .5;
      var y = (event.clientY - rect.top) / rect.height - .5;
      poster.style.setProperty('--pointer-x', ((x + .5) * 100).toFixed(1) + '%');
      poster.style.setProperty('--pointer-y', ((y + .5) * 100).toFixed(1) + '%');
      poster.style.setProperty('--parallax-x', (x * -10).toFixed(1) + 'px');
      poster.style.setProperty('--parallax-y', (y * -10).toFixed(1) + 'px');
      var art = poster.querySelector('.art');
      if (art) art.style.setProperty('--art-depth', (x * 3).toFixed(2) + 'deg');
    }, { passive: true });
    poster.addEventListener('pointerleave', function () {
      ['--pointer-x','--pointer-y','--parallax-x','--parallax-y'].forEach(function (key) { poster.style.removeProperty(key); });
      var art = poster.querySelector('.art');
      if (art) art.style.removeProperty('--art-depth');
    }, { passive: true });
  }

  /* True perspective tilt on information planes, never on form controls. */
  var tiltSelector = '.target .paper,.big,.drow a,.samples a,.net-node,.dmain .paper,.dside .dark';
  var tiltCards = Array.prototype.slice.call(document.querySelectorAll(tiltSelector));
  tiltCards.forEach(function (card) {
    card.classList.add('tilt-card');
    card.addEventListener('pointermove', function (event) {
      var rect = card.getBoundingClientRect();
      var px = (event.clientX - rect.left) / rect.width;
      var py = (event.clientY - rect.top) / rect.height;
      var rx = (0.5 - py) * 5;
      var ry = (px - 0.5) * 6;
      card.style.setProperty('--tilt-x', rx.toFixed(2) + 'deg');
      card.style.setProperty('--tilt-y', ry.toFixed(2) + 'deg');
      card.style.setProperty('--shine-x', (px * 100).toFixed(1) + '%');
      card.style.setProperty('--shine-y', (py * 100).toFixed(1) + '%');
      card.classList.add('is-tilting');
    }, { passive: true });
    card.addEventListener('pointerleave', function () {
      card.style.removeProperty('--tilt-x');
      card.style.removeProperty('--tilt-y');
      card.style.removeProperty('--shine-x');
      card.style.removeProperty('--shine-y');
      card.classList.remove('is-tilting');
    }, { passive: true });
  });
})();
