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
      if (type.value !== 'all' && type.value !== l.type) return;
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
    if (!viewport.hidden) {
      results.hidden = true;
    } else {
      results.replaceChildren();
      var found = anchors.filter(function (a) { return a.dataset.q.includes(q); });
      if (q) found.forEach(function (a) {
        var node = byId[a.dataset.id];
        var option = make('button', '', node.idx + ' · ' + node.title);
        option.onclick = function () { selectNode(node.id); };
        results.appendChild(option);
      });
      results.hidden = !q;
      if (q && !found.length) results.textContent = 'Совпадений нет. Измени запрос.';
      render();
      if (q) count.textContent = 'Найдено дисциплин: ' + found.length;
      return;
    }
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
    if (q) {
      var first = anchors.find(function (a) { return !a.hidden; });
      if (first) viewport.scrollTo(first.offsetLeft * scale - 16, first.offsetTop * scale - 60);
    } else viewport.scrollTo(0, 0);
    if (pinned && !visible[pinned]) { pinned = ''; clearHighlight(); }
  }
  function setScale(next) {
    scale = Math.max(.65, Math.min(1.35, next));
    canvas.style.zoom = scale;
    sky.style.zoom = scale;
    get('zoom-in').disabled = scale >= 1.35;
    get('zoom-out').disabled = scale <= .65;
    centerSky();
    document.getElementById('zoom-reset').textContent = Math.round(scale * 100) + '%';
  }
  search.addEventListener('input', apply);
  type.addEventListener('change', function () { offset = 0; apply(); });
  document.getElementById('zoom-in').addEventListener('click', function () { setScale(scale + .1); });
  document.getElementById('zoom-out').addEventListener('click', function () { setScale(scale - .1); });
  document.getElementById('zoom-reset').addEventListener('click', function () { setScale(1); viewport.scrollTo({ left: 0, top: 0, behavior: 'instant' }); pinned = ''; clearHighlight(); });
  viewport.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { pinned = ''; clearHighlight(); search.value = ''; type.value = 'all'; apply(); }
  });
  // Focus mode uses the same directed edges as the semester grid.
  var get = function (id) { return document.getElementById(id); };
  var sky = get('sky'), sun = get('sun'), results = get('matches-list');
  var subject = new URLSearchParams(location.search).get('subject');
  var current = data.nodes.find(function (n) { return n.id === subject; }) || byId['b1-o-18-01'] || data.nodes[0];
  var trail = [], offset = 0;
  function centerSky() {
    var box = sky.parentElement;
    if (!box.clientWidth) return;
    sky.style.width = box.clientWidth + 'px';
    box.scrollLeft = (box.scrollWidth - box.clientWidth) / 2;
    box.scrollTop = (box.scrollHeight - box.clientHeight) / 2;
  }
  if ('ResizeObserver' in window) {
    new ResizeObserver(centerSky).observe(sky.parentElement);
  } else window.addEventListener('resize', centerSky);
  function selectNode(id, back) {
    if (!back && id !== current.id) trail.push(current.id);
    current = byId[id];
    search.value = '';
    offset = 0;
    apply();
    centerSky();
    sun.focus({preventScroll:true});
    sky.parentElement.scrollIntoView({block:'nearest'});
  }
  function render() {
    var links = data.links.filter(function (edge) {
      return (edge.from === current.id || edge.to === current.id) &&
        (type.value === 'all' || type.value === edge.type);
    });
    if (offset >= links.length) offset = 0;
    var visible = links.slice(offset, offset + 6);
    count.textContent = 'Связей: ' + links.length + ' · дисциплин в атласе: ' + data.nodes.length;
    get('return-node').disabled = !trail.length;
    get('more').hidden = links.length <= 6;
    get('range').textContent = !links.length ? 'Нет связей по этому фильтру' :
      links.length > 6 ? (offset + 1) + '–' + (offset + visible.length) + ' из ' + links.length : 'Выбери соседнюю дисциплину';
    sun.replaceChildren(make('small', '', current.idx), make('b', '', current.title));
    sun.setAttribute('aria-label', current.title + ' — перейти к досье');
    var body = get('case-body'), heading = make('h2', '', current.title);
    heading.id = 'subject-name';
    heading.tabIndex = -1;
    var card = make('a', 'btn');
    card.appendChild(make('span', '', 'Открыть карточку →'));
    card.href = 'd/' + current.id + '.html';
    body.replaceChildren(make('small', '', current.idx), heading,
      make('p', 'course-load', 'Семестр ' + current.semester + ' · ' + current.load),
      make('p', '', current.brief), card);
    var caption = make('h3', 'why-title', 'Почему связаны');
    if (links.length) body.appendChild(caption);
    var list = get('satellites'), rays = get('rays');
    list.replaceChildren();
    rays.replaceChildren();
    links.forEach(function (edge, index) {
      var i = index - offset;
      var incoming = edge.to === current.id;
      var node = byId[incoming ? edge.from : edge.to];
      if (i >= 0 && i < 6) {
        var side = i % 2 ? 1 : -1;
        var rows = Math.ceil((visible.length - i % 2) / 2);
        var row = Math.floor(i / 2) - (rows - 1) / 2;
        if (rows === 2) row *= 1.65;
        var x = 50 + side * (34 - Math.abs(row) * 6), y = 50 + row * 34;
        var ray = document.createElementNS(svg.namespaceURI, 'line');
        ray.setAttribute('x1', 400); ray.setAttribute('y1', 230);
        ray.setAttribute('x2', x * 8); ray.setAttribute('y2', y * 4.6);
        ray.setAttribute('class', edge.type);
        rays.appendChild(ray);
        var button = make('button', 'sat ' + edge.type);
        if (row) button.classList.add('outer');
        button.style.left = x + '%'; button.style.top = y + '%';
        button.title = node.title + ' — ' + edge.why;
        button.append(make('small', '', (incoming ? 'К центру' : 'От центра') + ' / ' + node.sem + ' сем.'), make('b', '', node.title));
        button.setAttribute('aria-label', node.title + ', ' + (incoming ? 'входящая' : 'исходящая') +
          ' связь, ' + (edge.type === 'need' ? 'нужен как основа' : 'помогает изучать'));
        button.onclick = function () {
          var origin = button.getBoundingClientRect();
          selectNode(node.id);
          if (!sun.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
          var end = sun.getBoundingClientRect();
          var dx = (origin.x + origin.width / 2 - end.x - end.width / 2) / scale;
          var dy = (origin.y + origin.height / 2 - end.y - end.height / 2) / scale;
          sun.animate([
            {transform:'translate(-50%,-50%) translate(' + dx + 'px,' + dy + 'px) scale(.5)', opacity:.4},
            {transform:'translate(-50%,-50%) scale(1)', opacity:1}
          ], {duration:350, easing:'cubic-bezier(.22,1,.36,1)'});
        };
        list.appendChild(button);
      }
      var detail = make('details'), summary = make('summary', '', node.title);
      detail.append(summary, make('p', '', (incoming ? 'К центру' : 'От центра') +
        ' · ' + (edge.type === 'need' ? 'Нужен как основа' : 'Помогает изучать')), make('p', '', edge.why));
      body.appendChild(detail);
    });
  }
  get('return-node').onclick = function () { if (trail.length) selectNode(trail.pop(), true); };
  get('more').onclick = function () { offset += 6; render(); get('satellites').firstChild.focus(); };
  sun.onclick = function () { get('subject-name').focus(); };
  function switchMode(grid) {
    get('grid').setAttribute('aria-pressed', String(grid));
    get('stars').setAttribute('aria-pressed', String(!grid));
    viewport.hidden = !grid;
    get('constellation').hidden = grid;
    clearHighlight();
    apply();
    centerSky();
  }
  get('grid').onclick = function () { switchMode(true); };
  get('stars').onclick = function () { switchMode(false); };
  search.addEventListener('keydown', function (e) {
    if (!results.hidden && results.firstElementChild && e.key === 'Enter') {
      e.preventDefault();
      results.firstElementChild.click();
    }
  });

  draw();
})();
