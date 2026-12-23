/* TeachMap motion layer: restrained motion, no dependencies. */
(function () {
  'use strict';
  var root = document.documentElement;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce) { root.classList.add('motion-reduced'); return; }
  root.classList.add('motion-ready');

  var revealSelector = [
    '.poster > div:first-child', '.poster .art', '.stages li',
    '.mission', '.step > *', '.target', '.big3 > *',
    '.samples > li', '.sem', '.drow', '.dmain > section', '.dside > section'
  ].join(',');
  var revealObserver = 'IntersectionObserver' in window ? new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('is-visible');
      revealObserver.unobserve(entry.target);
    });
  }, { rootMargin: '0px 0px -7% 0px', threshold: 0.08 }) : null;
  function bindReveal(scope) {
    var nodes = [];
    if (scope.nodeType === 1 && scope.matches && scope.matches(revealSelector)) nodes.push(scope);
    if (scope.querySelectorAll) nodes = nodes.concat(Array.prototype.slice.call(scope.querySelectorAll(revealSelector)));
    nodes.forEach(function (node, i) {
      if (node.dataset.revealBound) return;
      node.dataset.revealBound = '1';
      node.classList.add('motion-reveal');
      node.style.setProperty('--reveal-delay', Math.min(i % 5, 4) * 55 + 'ms');
      if (revealObserver) revealObserver.observe(node);
      else node.classList.add('is-visible');
    });
  }
  bindReveal(document);

  var finePointer = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  

  /* Mouse parallax: foreground and background planes move at different depth. */
  var poster = document.querySelector('.poster');
  if (poster && finePointer) {
    poster.addEventListener('pointermove', function (event) {
      var rect = poster.getBoundingClientRect();
      var x = (event.clientX - rect.left) / rect.width - .5;
      var y = (event.clientY - rect.top) / rect.height - .5;
      poster.style.setProperty('--pointer-x', ((x + .5) * 100).toFixed(1) + '%');
      poster.style.setProperty('--pointer-y', ((y + .5) * 100).toFixed(1) + '%');
      poster.style.setProperty('--parallax-x', (x * -10).toFixed(1) + 'px');
      poster.style.setProperty('--parallax-y', (y * -10).toFixed(1) + 'px');
      poster.style.setProperty('--bg-parallax-x', (x * 4.5).toFixed(1) + 'px');
      poster.style.setProperty('--bg-parallax-y', (y * 4.5).toFixed(1) + 'px');
      poster.style.setProperty('--slash-parallax-x', (x * -2.5).toFixed(1) + 'px');
      poster.style.setProperty('--slash-parallax-y', (y * -2.5).toFixed(1) + 'px');
      var art = poster.querySelector('.art');
      if (art) art.style.setProperty('--art-depth', (x * 3).toFixed(2) + 'deg');
    }, { passive: true });
    poster.addEventListener('pointerleave', function () {
      ['--pointer-x','--pointer-y','--parallax-x','--parallax-y','--bg-parallax-x','--bg-parallax-y','--slash-parallax-x','--slash-parallax-y'].forEach(function (key) { poster.style.removeProperty(key); });
      var art = poster.querySelector('.art');
      if (art) art.style.removeProperty('--art-depth');
    }, { passive: true });
  }

  /* True perspective tilt on information planes, never on form controls. */
  var tiltSelector = '.drow a,.samples a,.net-node,.map-node';
  function bindTilt(scope) {
    if (!finePointer) return;
    var cards = [];
    if (scope.nodeType === 1 && scope.matches && scope.matches(tiltSelector)) cards.push(scope);
    if (scope.querySelectorAll) cards = cards.concat(Array.prototype.slice.call(scope.querySelectorAll(tiltSelector)));
    cards.forEach(function (card) {
      if (card.dataset.tiltBound) return;
      card.dataset.tiltBound = '1';
      card.classList.add('tilt-card');
      card.addEventListener('pointermove', function (event) {
        var rect = card.getBoundingClientRect();
        var px = (event.clientX - rect.left) / rect.width;
        var py = (event.clientY - rect.top) / rect.height;
        card.style.setProperty('--tilt-x', ((0.5 - py) * 5).toFixed(2) + 'deg');
        card.style.setProperty('--tilt-y', ((px - 0.5) * 6).toFixed(2) + 'deg');
        card.style.setProperty('--shine-x', (px * 100).toFixed(1) + '%');
        card.style.setProperty('--shine-y', (py * 100).toFixed(1) + '%');
        card.classList.add('is-tilting');
      }, { passive: true });
      card.addEventListener('pointerleave', function () {
        ['--tilt-x','--tilt-y','--shine-x','--shine-y'].forEach(function (key) { card.style.removeProperty(key); });
        card.classList.remove('is-tilting');
      }, { passive: true });
    });
  }
  /* Scene camera: one update per animation frame, independent of text. */
  var hub = document.querySelector('.universe');
  if (hub) {
    var links = hub.querySelectorAll('[data-sector]');
    function select(link) {
      hub.dataset.scene = link.dataset.sector;
      links.forEach(function (item) { item.classList.toggle('is-preview', item === link); });
      hub.querySelector('.universe-caption').textContent = link.dataset.caption;
      hub.querySelector('.universe-number').textContent = link.dataset.sector;
    }
    links.forEach(function (link) {
      link.addEventListener('focus', function () { select(link); });
      if (finePointer) link.addEventListener('pointerenter', function () { select(link); });
    });
    if (finePointer) {
      var frame = 0, point;
      hub.addEventListener('pointermove', function (e) {
        point = [e.clientX, e.clientY];
        if (frame) return;
        frame = requestAnimationFrame(function () {
          frame = 0;
          var r = hub.getBoundingClientRect();
          hub.style.setProperty('--cx', ((point[0]-r.left)/r.width-.5)*24+'px');
          hub.style.setProperty('--cy', ((point[1]-r.top)/r.height-.5)*24+'px');
        });
      }, {passive:true});
      hub.addEventListener('pointerleave', function () {
        cancelAnimationFrame(frame); frame=0;
        hub.style.removeProperty('--cx'); hub.style.removeProperty('--cy');
      });
    }
  }
  bindTilt(document);
  if ('MutationObserver' in window) {
    var tiltObserver = new MutationObserver(function (records) {
      records.forEach(function (record) {
        Array.prototype.forEach.call(record.addedNodes, function (node) {
          if (node.nodeType === 1) bindTilt(node);
        });
      });
    });
    tiltObserver.observe(document.body, { childList: true, subtree: true });
    var revealMutationObserver = new MutationObserver(function (records) {
      records.forEach(function (record) {
        Array.prototype.forEach.call(record.addedNodes, function (node) {
          if (node.nodeType === 1) bindReveal(node);
        });
      });
    });
    revealMutationObserver.observe(document.body, { childList: true, subtree: true });
  }
})();
