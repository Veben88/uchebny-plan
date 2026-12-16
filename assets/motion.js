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

  var poster = document.querySelector('.poster');
  if (poster && window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    poster.addEventListener('pointermove', function (event) {
      var rect = poster.getBoundingClientRect();
      poster.style.setProperty('--pointer-x', ((event.clientX - rect.left) / rect.width * 100).toFixed(1) + '%');
      poster.style.setProperty('--pointer-y', ((event.clientY - rect.top) / rect.height * 100).toFixed(1) + '%');
    }, { passive: true });
    poster.addEventListener('pointerleave', function () {
      poster.style.removeProperty('--pointer-x');
      poster.style.removeProperty('--pointer-y');
    }, { passive: true });
  }
})();
