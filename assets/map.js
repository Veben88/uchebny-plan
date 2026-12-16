/* Interactive curriculum relationship atlas. No dependencies. */
(function () {
  'use strict';
  var dataEl = document.getElementById('mapdata');
  if (!dataEl) return;
  var data;
  try { data = JSON.parse(dataEl.textContent); } catch (e) { return; }
  var viewport = document.getElementById('map-viewport');
  var canvas = document.getElementById('map-canvas');
  var svg = document.getElementById('map-edges');
  var columns = document.getElementById('map-columns');
  var nodesBox = document.getElementById('map-nodes');
  var search = document.getElementById('map-search');
  var type = document.getElementById('map-type');
  var count = document.getElementById('map-count');
  var byId = {};
  data.nodes.forEach(function (n) { byId[n.id] = n; });
  var sems = Array.from(new Set(data.nodes.map(function (n) { return n.sem; }))).sort(function (a,b) { return a-b; });
  var colWidth = 250, rowHeight = 86, nodeWidth = 206, nodeHeight = 68;
  var positions = {}, paths = [], anchors = [], scale = 1, pinned = '';

  function make(tag, cls, text) {
    var el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    return el;
  }
  function draw() {
    var grouped = {};
    sems.forEach(function (s) { grouped[s] = []; });
    data.nodes.forEach(function (n) { grouped[n.sem].push(n); });
    sems.forEach(function (s) {
      grouped[s].sort(function (a,b) { return a.title.localeCompare(b.title, 'ru'); });
    });
    var maxRows = Math.max.apply(null, sems.map(function (s) { return grouped[s].length; }).concat([1]));
    var width = sems.length * colWidth + 32, height = maxRows * rowHeight + 112;
    canvas.style.width = width + 'px';
    canvas.style.height = height + 'px';
    svg.setAttribute('viewBox', '0 0 ' + width + ' ' + height);
    svg.setAttribute('width', width);
    svg.setAttribute('height', height);
    svg.innerHTML = '<defs><marker id="atlas-arrow-need" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto"><path d="M0,0 L6,3 L0,6" fill="none" stroke="#D71920" stroke-width="1.2"/></marker><marker id="atlas-arrow-helps" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto"><path d="M0,0 L6,3 L0,6" fill="none" stroke="#BFC0C5" stroke-width="1.2"/></marker></defs>';
    columns.textContent = '';
    nodesBox.textContent = '';
    positions = {}; paths = []; anchors = [];
    sems.forEach(function (s, ci) {
      var col = make('div', 'atlas-column');
      col.style.left = (16 + ci * colWidth) + 'px';
      col.style.height = (height - 24) + 'px';
      var h = make('div', 'atlas-column-head');
      h.appendChild(make('b', '', String(s).padStart(2, '0')));
      h.appendChild(make('span', '', 'СЕМЕСТР'));
      col.appendChild(h);
      columns.appendChild(col);
      grouped[s].forEach(function (n, ri) {
        var x = 28 + ci * colWidth, y = 66 + ri * rowHeight;
        positions[n.id] = { x: x, y: y, cx: x + nodeWidth / 2, cy: y + nodeHeight / 2 };
        var a = make('a', 'map-node');
        a.href = 'd/' + n.id + '.html';
        a.setAttribute('data-id', n.id);
        a.setAttribute('data-q', (n.title + ' ' + n.idx + ' ' + n.type).toLowerCase().replace(/ё/g, 'е'));
        a.style.left = x + 'px'; a.style.top = y + 'px';
        a.appendChild(make('span', 'map-node-code', n.idx));
        a.appendChild(make('b', 'map-node-title', n.title));
        a.appendChild(make('small', 'map-node-meta', n.type));
        a.addEventListener('pointerenter', function () { highlight(n.id); });
        a.addEventListener('focus', function () { highlight(n.id); });
        a.addEventListener('pointerleave', function () { if (!pinned) clearHighlight(); });
        a.addEventListener('blur', function () { if (!pinned) clearHighlight(); });
        a.addEventListener('click', function (e) {
          if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
          pinned = n.id;
          highlight(n.id);
        });
        nodesBox.appendChild(a); anchors.push(a);
      });
    });
    data.links.forEach(function (l) {
      var p1 = positions[l.from], p2 = positions[l.to];
      if (!p1 || !p2) return;
      var startX = p1.x + nodeWidth, startY = p1.cy;
      var endX = p2.x, endY = p2.cy;
      var bend = Math.max(34, Math.abs(endX - startX) * .42);
      var d = 'M ' + startX + ' ' + startY + ' C ' + (startX + bend) + ' ' + startY + ', ' + (endX - bend) + ' ' + endY + ', ' + endX + ' ' + endY;
      var path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', d);
      path.setAttribute('class', 'atlas-link ' + l.type);
      path.setAttribute('marker-end', 'url(#atlas-arrow-' + l.type + ')');
      path.setAttribute('data-from', l.from); path.setAttribute('data-to', l.to); path.setAttribute('data-type', l.type);
      path.setAttribute('aria-label', byId[l.from].title + ' → ' + byId[l.to].title + ': ' + l.why);
      svg.appendChild(path); paths.push(path);
    });
    apply();
  }
  function highlight(id) {
    var connected = {};
    data.links.forEach(function (l) {
      if (l.from === id) connected[l.to] = true;
      if (l.to === id) connected[l.from] = true;
    });
    anchors.forEach(function (a) {
      var key = a.getAttribute('data-id');
      a.classList.toggle('is-active', key === id);
      a.classList.toggle('is-connected', !!connected[key]);
      a.classList.toggle('is-muted', key !== id && !connected[key]);
    });
    paths.forEach(function (p) {
      var active = p.getAttribute('data-from') === id || p.getAttribute('data-to') === id;
      p.classList.toggle('is-active', active);
      p.classList.toggle('is-muted', !active);
    });
  }
  function clearHighlight() {
    anchors.forEach(function (a) { a.classList.remove('is-active','is-connected','is-muted'); });
    paths.forEach(function (p) { p.classList.remove('is-active','is-muted'); });
  }
  function apply() {
    var q = (search.value || '').toLowerCase().replace(/ё/g, 'е').trim();
    var kind = type.value;
    var visible = {};
    anchors.forEach(function (a) {
      var ok = !q || a.getAttribute('data-q').indexOf(q) >= 0;
      a.hidden = !ok; visible[a.getAttribute('data-id')] = ok;
    });
    var shown = 0;
    paths.forEach(function (p) {
      var ok = visible[p.getAttribute('data-from')] && visible[p.getAttribute('data-to')] &&
        (kind === 'all' || p.getAttribute('data-type') === kind);
      p.classList.toggle('is-filtered', !ok);
      if (ok) shown++;
    });
    count.textContent = 'Дисциплин: ' + anchors.filter(function (a) { return !a.hidden; }).length +
      ' из ' + anchors.length + ' · связей: ' + shown;
    if (pinned && !visible[pinned]) { pinned = ''; clearHighlight(); }
  }
  function setScale(next) {
    scale = Math.max(.65, Math.min(1.35, next));
    canvas.style.transform = 'scale(' + scale + ')';
    canvas.style.transformOrigin = 'top left';
    document.getElementById('zoom-reset').textContent = Math.round(scale * 100) + '%';
  }
  search.addEventListener('input', apply);
  type.addEventListener('change', apply);
  document.getElementById('zoom-in').addEventListener('click', function () { setScale(scale + .1); });
  document.getElementById('zoom-out').addEventListener('click', function () { setScale(scale - .1); });
  document.getElementById('zoom-reset').addEventListener('click', function () { setScale(1); viewport.scrollTo({ left: 0, top: 0, behavior: 'smooth' }); pinned = ''; clearHighlight(); });
  viewport.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { pinned = ''; clearHighlight(); search.value = ''; type.value = 'all'; apply(); }
  });
  draw();
})();
