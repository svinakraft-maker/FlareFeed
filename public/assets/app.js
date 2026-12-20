/* =========================================================
   FlareFeed site — app.js
   Renders subscriptions, mirrors, the 3D globe and stats
   from window.FF_DATA / window.FF_GLOBE (no external requests).
   ========================================================= */
(function () {
  'use strict';

  var D = window.FF_DATA;
  var G = window.FF_GLOBE;
  if (!D || !G) {
    if (window.console) console.error('FlareFeed: data.js / globe.js не загружены');
    return;
  }

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  var ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) { return ESC[c]; });
  }
  function fmt(n) { return Number(n).toLocaleString('ru-RU'); }
  function flag(cc) {
    if (!/^[A-Z]{2}$/.test(cc)) return '';
    return String.fromCodePoint.apply(null, cc.split('').map(function (c) { return 0x1F1E6 + c.charCodeAt(0) - 65; }));
  }

  var PROTO_SHORT = {
    vless: 'VLESS', vmess: 'VMess', trojan: 'Trojan', ss: 'SS',
    hysteria2: 'Hysteria2', hysteria: 'Hysteria', tuic: 'TUIC', ssr: 'SSR'
  };
  var ENGINE_NAMES = { xray: 'Xray', singbox: 'sing-box' };
  function protoName(id) { return PROTO_SHORT[id] || id; }

  /* ---------------- shared bindings ---------------- */

  var cdnSummary = D.cdn.map(function (c) { return c.name + ' — ' + fmt(c.n); }).join(', ');
  var bindings = {
    updated: D.updated_label,
    total: fmt(D.total),
    countries: D.countries_count,
    protocols: D.protocols.length,
    minlat: D.latency.min,
    latMin: D.latency.min + ' мс',
    latAvg: D.latency.avg + ' мс',
    latMax: D.latency.max + ' мс',
    cdnCount: D.cdn.length,
    cdnNote: 'Ещё ' + cdnSummary + ' нод — это CDN-сети (anycast), они не привязаны к стране и вынесены отдельными карточками.',
    checked: D.mirrors_checked
  };
  var NUMERIC_KEYS = {
    total: { value: D.total, format: fmt },
    countries: { value: D.countries_count, format: String },
    protocols: { value: D.protocols.length, format: String },
    minlat: { value: D.latency.min, format: String },
    cdnCount: { value: D.cdn.length, format: String }
  };
  var numericTargets = [];
  $$('[data-bind]').forEach(function (el) {
    var key = el.getAttribute('data-bind');
    if (!Object.prototype.hasOwnProperty.call(bindings, key)) return;
    el.textContent = bindings[key];
    if (Object.prototype.hasOwnProperty.call(NUMERIC_KEYS, key)) {
      numericTargets.push({ el: el, target: NUMERIC_KEYS[key].value, format: NUMERIC_KEYS[key].format });
    }
  });

  /* ---------------- toast + copy ---------------- */

  var toastEl = $('#toast');
  var toastTimer = null;
  function toast(message) {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('is-visible'); }, 2200);
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return legacyCopy(text); });
    }
    return Promise.resolve(legacyCopy(text));
  }
  function legacyCopy(text) {
    var area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
    area.remove();
    return ok;
  }

  var COPY_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>';
  var OPEN_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  /* ---------------- hero terminal ---------------- */

  (function renderTerm() {
    var el = $('#termDemo');
    if (!el) return;
    var g = D.generated_at || '';
    var announce = g.length >= 16
      ? g.slice(11, 16) + ' ' + g.slice(8, 10) + '/' + g.slice(5, 7) + '/' + g.slice(0, 4)
      : D.updated_label;
    var samples = D.countries.slice(0, 4);
    var schemes = ['vless', 'vmess', 'trojan', 'ss'];
    var lines = [
      '<span class="t-c">#profile-title: ALL PROTOCOLS t.me/FlareFeedtg</span>',
      '<span class="t-c">#profile-update-interval: 1</span>',
      '<span class="t-c">#announce: t.me/FlareFeedtg · ' + fmt(D.total) + ' configs · last update: ' + esc(announce) + '</span>'
    ];
    samples.forEach(function (c, i) {
      var num = String(i + 1).padStart(4, '0');
      lines.push(
        '<span class="t-s">' + schemes[i] + '://</span>…@server:443' +
        '<span class="t-c">#</span><span class="t-w">' + num + ' | ' + flag(c.cc) + ' ' + esc(c.ru) +
        ' | [' + c.min + 'ms] | 🏴 Black | TG: @FlareFeedtg</span>'
      );
    });
    el.innerHTML = lines.map(function (line, i) {
      return '<span class="t-line" style="--i:' + i + '">' + line + '</span>';
    }).join('') + '<span class="t-cursor" aria-hidden="true"></span>';
    /* Lines are revealed by CSS animation; if animations are disabled or
       throttled, show them anyway. */
    function showLines() {
      $$('.t-line', el).forEach(function (line) { line.style.opacity = '1'; });
    }
    window.setTimeout(showLines, 1800);
    window.setTimeout(showLines, 4200);
  })();

  /* ---------------- subscriptions ---------------- */

  function fileUrl(file) { return D.site_url + '/' + file; }

  function fileCount(file) {
    if (file.file === 'podpiska.txt') return D.total;
    if (file.file === 'fastest.txt') return 100;
    if (file.file === 'Top500.txt') return 500;
    var proto = D.protocols.filter(function (p) { return p.id === file.id; })[0];
    return proto ? proto.n : null;
  }

  (function renderFiles() {
    var grid = $('#filesGrid');
    if (!grid) return;
    grid.innerHTML = D.files.map(function (f, i) {
      var count = fileCount(f);
      var countLabel = count == null ? 'обновляется отдельно' : '<b>' + fmt(count) + '</b> конфигов';
      var url = fileUrl(f.file);
      return '' +
        '<article class="file-card tone-' + esc(f.tone) + '" data-tilt data-tilt-max="7" data-reveal style="--reveal-delay:' + (i * 55) + 'ms">' +
          '<div class="file-top">' +
            '<span class="file-badge">' + esc(f.badge) + '</span>' +
            '<span class="file-count">' + countLabel + '</span>' +
          '</div>' +
          '<h3>' + esc(f.title) + '</h3>' +
          '<code class="file-name">' + esc(f.file) + '</code>' +
          '<p>' + esc(f.desc) + '</p>' +
          '<div class="file-actions">' +
            '<button class="btn btn-primary" type="button" data-copy="' + esc(url) + '">' + COPY_ICON + ' Копировать</button>' +
            '<a class="btn btn-dark" href="' + esc(url) + '" target="_blank" rel="noopener">Открыть</a>' +
            '<button class="btn btn-ghost" type="button" data-goto-mirror="' + esc(f.file) + '">Зеркала</button>' +
          '</div>' +
        '</article>';
    }).join('');
  })();

  /* ---------------- mirrors ---------------- */

  var selectedFile = 'podpiska.txt';

  function mirrorUrl(template, file) { return template.replace('{file}', file); }

  function renderMirrorChips() {
    var box = $('#mirrorChips');
    if (!box) return;
    box.innerHTML = D.files.map(function (f) {
      return '<button class="chip' + (f.file === selectedFile ? ' is-active' : '') + '" type="button" ' +
        'data-file="' + esc(f.file) + '" aria-pressed="' + (f.file === selectedFile) + '">' + esc(f.file) + '</button>';
    }).join('');
  }

  function renderMirrors() {
    var rows = $('#mirrorRows');
    if (!rows) return;
    rows.innerHTML = D.mirrors.map(function (host, i) {
      var url = mirrorUrl(host.template, selectedFile);
      return '' +
        '<div class="mirror-row" style="--i:' + i + '">' +
          '<span class="status-dot' + (host.status === 'slow' ? ' slow' : '') + '" aria-hidden="true"></span>' +
          '<div class="mirror-main">' +
            '<div class="mirror-name">' + esc(host.name) +
              (host.primary ? ' <em>основной</em>' : '') +
              (host.note ? ' <span class="mirror-note">' + esc(host.note) + '</span>' : '') +
            '</div>' +
            '<code class="mirror-url">' + esc(url) + '</code>' +
          '</div>' +
          '<div class="mirror-actions">' +
            '<button class="icon-btn" type="button" data-copy="' + esc(url) + '" aria-label="Скопировать ссылку ' + esc(host.name) + '" title="Скопировать">' + COPY_ICON + '</button>' +
            '<a class="icon-btn" href="' + esc(url) + '" target="_blank" rel="noopener" aria-label="Открыть ' + esc(host.name) + '" title="Открыть">' + OPEN_ICON + '</a>' +
          '</div>' +
        '</div>';
    }).join('');

    var ok = $('#mirrorCountOk');
    if (ok) ok.textContent = D.mirrors.length + ' из ' + (D.mirrors.length + D.mirrors_broken.length) + ' отвечают';
    var bad = $('#mirrorCountBad');
    if (bad) bad.textContent = D.mirrors_broken.length;
    var broken = $('#brokenRows');
    if (broken) {
      broken.innerHTML = D.mirrors_broken.map(function (host) {
        return '<li><b>' + esc(host.name) + '</b><span>' + esc(host.reason) + '</span></li>';
      }).join('');
    }
  }

  function selectFile(file) {
    if (D.files.every(function (f) { return f.file !== file; })) return;
    selectedFile = file;
    renderMirrorChips();
    renderMirrors();
  }

  (function initMirrors() {
    var chips = $('#mirrorChips');
    if (chips) {
      chips.addEventListener('click', function (ev) {
        var btn = ev.target.closest('[data-file]');
        if (btn) selectFile(btn.getAttribute('data-file'));
      });
    }
    selectFile(selectedFile);
  })();

  /* ---------------- globe map ---------------- */

  var dataByCc = {};
  D.countries.forEach(function (c) { dataByCc[c.cc] = c; });

  function tier(n) {
    if (n >= 200) return 5;
    if (n >= 50) return 4;
    if (n >= 15) return 3;
    if (n >= 5) return 2;
    return 1;
  }

  var TIER_COLORS = { 1: '#6f3c13', 2: '#9c4e0f', 3: '#d2670c', 4: '#f6801c', 5: '#ffb057' };
  var LAND_COLOR = '#1c1c27';
  var TAU = Math.PI * 2;
  var DEG = Math.PI / 180;
  var globePolys = {};
  var globeCentroids = {};
  var globeMarkers = {};

  function unitVec(lonDeg, latDeg) {
    var lon = lonDeg * DEG, lat = latDeg * DEG;
    var cl = Math.cos(lat);
    return [cl * Math.cos(lon), Math.sin(lat), cl * Math.sin(lon)];
  }

  (function prepareGlobeGeometry() {
    if (!G) return;
    Object.keys(G.polys).forEach(function (cc) {
      globePolys[cc] = G.polys[cc].map(function (flat) {
        var count = flat.length / 2;
        var vec = new Float32Array(count * 3);
        for (var i = 0, k = 0; i < flat.length; i += 2, k += 3) {
          var lon = flat[i] / 10 * DEG;
          var lat = flat[i + 1] / 10 * DEG;
          var cl = Math.cos(lat);
          vec[k] = cl * Math.cos(lon);
          vec[k + 1] = Math.sin(lat);
          vec[k + 2] = cl * Math.sin(lon);
        }
        return vec;
      });
    });
    Object.keys(G.centroids).forEach(function (cc) {
      var c = G.centroids[cc];
      globeCentroids[cc] = unitVec(c[0] / 10, c[1] / 10);
    });
    Object.keys(G.markers).forEach(function (cc) {
      var m = G.markers[cc];
      globeMarkers[cc] = unitVec(m[0] / 10, m[1] / 10);
    });
  })();

  var mapWrap = null, tooltip = null;
  var hoverCc = null, previewCc = null, activeCc = null, pinnedCc = null;
  var pointerInside = false;
  var globe = null;
  var shownTooltipCc = null;

  function tooltipHtml(info) {
    var protos = Object.keys(info.protos).map(function (p) {
      return '<span>' + esc(protoName(p)) + ' · ' + info.protos[p] + '</span>';
    }).join('');
    return '' +
      '<div class="tt-head"><span class="flag">' + flag(info.cc) + '</span><b>' + esc(info.ru) + '</b><code>' + esc(info.cc) + '</code></div>' +
      '<div class="tt-row"><span>нод в пуле</span><b>' + fmt(info.n) + ' · ' + String(info.share).replace('.', ',') + '%</b></div>' +
      '<div class="tt-row"><span>мин. задержка</span><b>' + fmt(info.min) + ' мс</b></div>' +
      '<div class="tt-row"><span>средняя</span><b>' + fmt(info.avg) + ' мс</b></div>' +
      '<div class="tt-protos">' + protos + '</div>';
  }

  function showTooltip(cc, x, y) {
    if (!tooltip) return;
    var info = dataByCc[cc];
    if (!info) return;
    if (shownTooltipCc !== cc) {
      shownTooltipCc = cc;
      tooltip.innerHTML = tooltipHtml(info);
    }
    tooltip.classList.add('is-visible');
    var width = mapWrap.clientWidth || 0;
    var tw = tooltip.offsetWidth || 200;
    var left = Math.max(tw / 2 + 4, Math.min(width - tw / 2 - 4, x));
    tooltip.style.left = left + 'px';
    tooltip.style.top = Math.max(72, y - 4) + 'px';
  }

  function hideTooltip() {
    if (tooltip) tooltip.classList.remove('is-visible');
    shownTooltipCc = null;
  }

  function setActive(cc, fromMap) {
    activeCc = cc;
    $$('.country-row.is-active', countryList).forEach(function (el) { el.classList.remove('is-active'); });
    if (!cc) {
      pinnedCc = null;
      if (globe) globe.focusOn(null);
      if (!pointerInside) hideTooltip();
      return;
    }
    var row = countryList && countryList.querySelector('.country-row[data-cc="' + cc + '"]');
    if (row) {
      row.classList.add('is-active');
      if (fromMap && row.scrollIntoView) row.scrollIntoView({ block: 'nearest' });
    }
    if (!fromMap && globe) {
      pinnedCc = cc;
      globe.focusOn(cc);
    } else {
      pinnedCc = null;
    }
  }

  function previewOnMap(cc, on) {
    previewCc = on ? cc : (previewCc === cc ? null : previewCc);
    if (globe) globe.invalidate();
  }

  function initMap() {
    mapWrap = $('#mapWrap');
    tooltip = $('#mapTooltip');
    var canvas = $('#globeCanvas');
    var stage = $('#globeStage');
    if (!mapWrap || !tooltip || !canvas || !stage || !G) return;
    var ctx = canvas.getContext('2d');
    if (!ctx) return;

    var W = 0, H = 0, cx = 0, cy = 0, R = 0, dpr = 1;
    var view = { lon: -28, lat: 28 };
    var velocity = { lon: 0, lat: 0 };
    var drag = { active: false, id: null, x: 0, y: 0, moved: 0, t: 0, vlon: 0, vlat: 0 };
    var focusTarget = null;
    var inView = true;
    var dirty = true;
    var frameHits = {};
    var frameMarkers = {};

    var maxPts = 64;
    Object.keys(globePolys).forEach(function (cc) {
      globePolys[cc].forEach(function (vec) {
        if (vec.length / 3 > maxPts) maxPts = vec.length / 3;
      });
    });
    var px = new Float32Array(maxPts);
    var py = new Float32Array(maxPts);
    var pz = new Float32Array(maxPts);

    /* Graticule: meridians every 30°, parallels every 30°, as 3D unit vectors. */
    var grat = [];
    (function buildGraticule() {
      var lon, lat, v, arr;
      for (lon = -180; lon < 180; lon += 30) {
        arr = [];
        for (lat = -80; lat <= 80; lat += 4) {
          v = unitVec(lon, lat);
          arr.push(v[0], v[1], v[2]);
        }
        grat.push({ vec: new Float32Array(arr), equator: false });
      }
      for (lat = -60; lat <= 60; lat += 30) {
        arr = [];
        for (lon = -180; lon <= 180; lon += 4) {
          v = unitVec(lon, lat);
          arr.push(v[0], v[1], v[2]);
        }
        grat.push({ vec: new Float32Array(arr), equator: lat === 0 });
      }
    })();

    var basis = { rx: 1, ry: 0, rz: 0, ux: 0, uy: 1, uz: 0, fx: 0, fy: 0, fz: 1 };

    function wrapLon(lon) {
      return ((lon + 180) % 360 + 360) % 360 - 180;
    }
    function clampLat(lat) {
      return Math.max(-72, Math.min(72, lat));
    }

    function setBasis() {
      var lon = view.lon * DEG, lat = view.lat * DEG;
      var slon = Math.sin(lon), clon = Math.cos(lon);
      var slat = Math.sin(lat), clat = Math.cos(lat);
      basis.rx = -slon; basis.ry = 0; basis.rz = clon;
      basis.ux = -slat * clon; basis.uy = clat; basis.uz = -slat * slon;
      basis.fx = clat * clon; basis.fy = slat; basis.fz = clat * slon;
    }

    function resize() {
      var rect = canvas.getBoundingClientRect();
      var w = Math.round(rect.width || stage.clientWidth || 0);
      var h = Math.round(rect.height || stage.clientHeight || w);
      if (!w || !h) return;
      var nextDpr = Math.min(window.devicePixelRatio || 1, 2);
      if (w === W && h === H && nextDpr === dpr) return;
      W = w; H = h; dpr = nextDpr;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      cx = W / 2; cy = H / 2;
      R = Math.min(W, H) / 2 - Math.max(8, Math.min(W, H) * 0.022);
      dirty = true;
    }

    /* Project every ring onto the visible hemisphere and clip it at the
       horizon (z = 0).  Returns runs of screen-space points, each flat
       [x0, y0, x1, y1, ...]; a ring that leaves and re-enters the visible
       side yields several runs. */
    function computeRuns(rings) {
      var out = [];
      var rx = basis.rx, ry = basis.ry, rz = basis.rz;
      var ux = basis.ux, uy = basis.uy, uz = basis.uz;
      var fx = basis.fx, fy = basis.fy, fz = basis.fz;
      var scx = cx, scy = cy, sr = R;
      for (var r = 0; r < rings.length; r++) {
        var vec = rings[r];
        var n = vec.length / 3;
        var any = false;
        for (var i = 0, k = 0; i < n; i++, k += 3) {
          var vx = vec[k], vy = vec[k + 1], vz = vec[k + 2];
          px[i] = scx + (vx * rx + vy * ry + vz * rz) * sr;
          py[i] = scy - (vx * ux + vy * uy + vz * uz) * sr;
          pz[i] = vx * fx + vy * fy + vz * fz;
          if (pz[i] > 0) any = true;
        }
        if (!any) continue;
        var cur = null;
        for (var a = 0; a < n; a++) {
          var b = a + 1 === n ? 0 : a + 1;
          var za = pz[a] > 0, zb = pz[b] > 0;
          if (za) {
            if (!cur) { cur = []; out.push(cur); }
            cur.push(px[a], py[a]);
          }
          if (za !== zb) {
            var t = pz[a] / (pz[a] - pz[b]);
            var ix = px[a] + (px[b] - px[a]) * t;
            var iy = py[a] + (py[b] - py[a]) * t;
            if (za) {
              cur.push(ix, iy);
              cur = null;
            } else {
              cur = [ix, iy];
              out.push(cur);
            }
          }
        }
      }
      return out;
    }

    function traceRuns(runs) {
      for (var i = 0; i < runs.length; i++) {
        var run = runs[i];
        if (run.length < 6) continue;
        ctx.moveTo(run[0], run[1]);
        for (var k = 2; k < run.length; k += 2) ctx.lineTo(run[k], run[k + 1]);
        ctx.closePath();
      }
    }

    function drawGraticule() {
      for (var g = 0; g < grat.length; g++) {
        var line = grat[g];
        var vec = line.vec;
        var started = false;
        ctx.beginPath();
        for (var k = 0; k < vec.length; k += 3) {
          var vx = vec[k], vy = vec[k + 1], vz = vec[k + 2];
          var z = vx * basis.fx + vy * basis.fy + vz * basis.fz;
          if (z <= 0) { started = false; continue; }
          var x = cx + (vx * basis.rx + vy * basis.ry + vz * basis.rz) * R;
          var y = cy - (vx * basis.ux + vy * basis.uy + vz * basis.uz) * R;
          if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y);
        }
        ctx.lineWidth = line.equator ? 0.8 : 0.55;
        ctx.strokeStyle = line.equator ? 'rgba(255, 140, 50, 0.17)' : 'rgba(255, 255, 255, 0.055)';
        ctx.stroke();
      }
    }

    function pointInRuns(runs, x, y) {
      var inside = false;
      for (var r = 0; r < runs.length; r++) {
        var p = runs[r];
        var len = p.length;
        if (len < 6) continue;
        var minX = p[0], maxX = p[0], minY = p[1], maxY = p[1];
        for (var i = 2; i < len; i += 2) {
          var vx = p[i], vy = p[i + 1];
          if (vx < minX) minX = vx; else if (vx > maxX) maxX = vx;
          if (vy < minY) minY = vy; else if (vy > maxY) maxY = vy;
        }
        if (x < minX || x > maxX || y < minY || y > maxY) continue;
        for (var a = 0, b = len - 2; a < len; b = a, a += 2) {
          var ax = p[a], ay = p[a + 1], bx = p[b], by = p[b + 1];
          if (((ay > y) !== (by > y)) && (x < (bx - ax) * (y - ay) / (by - ay) + ax)) inside = !inside;
        }
      }
      return inside;
    }

    function hitTest(x, y) {
      var mcc;
      for (mcc in frameMarkers) {
        if (!Object.prototype.hasOwnProperty.call(frameMarkers, mcc)) continue;
        var m = frameMarkers[mcc];
        var dx = x - m.x, dy = y - m.y;
        if (dx * dx + dy * dy <= m.r * m.r) return mcc;
      }
      var cc;
      for (cc in frameHits) {
        if (!Object.prototype.hasOwnProperty.call(frameHits, cc)) continue;
        if (pointInRuns(frameHits[cc], x, y)) return cc;
      }
      return null;
    }

    function localPoint(ev) {
      var rect = canvas.getBoundingClientRect();
      return { x: ev.clientX - rect.left, y: ev.clientY - rect.top };
    }
    function tooltipPoint(ev) {
      var rect = mapWrap.getBoundingClientRect();
      return { x: ev.clientX - rect.left, y: ev.clientY - rect.top };
    }

    function render(time) {
      if (!W || !H) return;
      setBasis();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);

      /* soft outer halo inside the canvas padding */
      var halo = ctx.createRadialGradient(cx, cy, R * 0.9, cx, cy, R + 16);
      halo.addColorStop(0, 'rgba(255, 122, 26, 0)');
      halo.addColorStop(0.5, 'rgba(255, 122, 26, 0.22)');
      halo.addColorStop(1, 'rgba(255, 122, 26, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy, R + 15, 0, TAU);
      ctx.fill();

      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, TAU);
      ctx.closePath();
      ctx.clip();

      /* ocean */
      var ocean = ctx.createRadialGradient(cx - R * 0.32, cy - R * 0.36, R * 0.08, cx, cy, R * 1.02);
      ocean.addColorStop(0, '#1b1c28');
      ocean.addColorStop(0.55, '#11111a');
      ocean.addColorStop(1, '#07070c');
      ctx.fillStyle = ocean;
      ctx.fillRect(cx - R, cy - R, R * 2, R * 2);

      drawGraticule();

      /* countries: plain land first, then lit countries grouped by tier */
      var newHits = {};
      var plainRuns = [];
      var tierRuns = { 1: [], 2: [], 3: [], 4: [], 5: [] };
      var cc;
      for (cc in globePolys) {
        if (!Object.prototype.hasOwnProperty.call(globePolys, cc)) continue;
        var runs = computeRuns(globePolys[cc]);
        if (!runs.length) continue;
        var info = dataByCc[cc];
        if (info) {
          newHits[cc] = runs;
          tierRuns[tier(info.n)].push(runs);
        } else {
          plainRuns.push(runs);
        }
      }
      frameHits = newHits;

      if (plainRuns.length) {
        ctx.beginPath();
        for (var pr = 0; pr < plainRuns.length; pr++) traceRuns(plainRuns[pr]);
        ctx.fillStyle = LAND_COLOR;
        ctx.fill();
        ctx.lineWidth = 0.5;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.075)';
        ctx.stroke();
      }

      for (var t = 1; t <= 5; t++) {
        var groups = tierRuns[t];
        if (!groups.length) continue;
        ctx.beginPath();
        for (var gi = 0; gi < groups.length; gi++) traceRuns(groups[gi]);
        ctx.fillStyle = TIER_COLORS[t];
        ctx.fill();
        ctx.lineWidth = 0.55;
        ctx.strokeStyle = 'rgba(7, 7, 11, 0.72)';
        ctx.stroke();
      }

      /* lighting: light from upper-left, shadow lower-right, dark rim */
      var light = ctx.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
      light.addColorStop(0, 'rgba(255, 214, 170, 0.14)');
      light.addColorStop(0.28, 'rgba(255, 255, 255, 0.03)');
      light.addColorStop(0.55, 'rgba(0, 0, 0, 0)');
      light.addColorStop(1, 'rgba(0, 0, 0, 0.62)');
      ctx.fillStyle = light;
      ctx.fillRect(cx - R, cy - R, R * 2, R * 2);

      var rim = ctx.createRadialGradient(cx, cy, R * 0.62, cx, cy, R);
      rim.addColorStop(0, 'rgba(0, 0, 0, 0)');
      rim.addColorStop(0.82, 'rgba(0, 0, 0, 0.30)');
      rim.addColorStop(1, 'rgba(0, 0, 0, 0.72)');
      ctx.fillStyle = rim;
      ctx.fillRect(cx - R, cy - R, R * 2, R * 2);

      /* highlighted countries above the shading */
      var highlights = [];
      if (activeCc) highlights.push(activeCc);
      if (hoverCc && hoverCc !== activeCc) highlights.push(hoverCc);
      if (previewCc && previewCc !== activeCc && previewCc !== hoverCc) highlights.push(previewCc);
      highlights.forEach(function (hcc) {
        var hruns = newHits[hcc];
        var hinfo = dataByCc[hcc];
        if (!hruns || !hinfo) return;
        var isActive = hcc === activeCc;
        ctx.save();
        ctx.beginPath();
        traceRuns(hruns);
        ctx.fillStyle = TIER_COLORS[tier(hinfo.n)];
        ctx.fill();
        ctx.fillStyle = isActive ? 'rgba(255, 255, 255, 0.20)' : 'rgba(255, 255, 255, 0.12)';
        ctx.fill();
        ctx.lineJoin = 'round';
        ctx.lineWidth = isActive ? 1.5 : 1.1;
        ctx.strokeStyle = isActive ? '#ffffff' : '#ffe0bf';
        ctx.shadowColor = 'rgba(255, 140, 40, 0.95)';
        ctx.shadowBlur = (isActive ? 16 : 10) * dpr;
        ctx.stroke();
        ctx.restore();
      });

      /* markers for small states without a polygon */
      var newMarkers = {};
      var hot = reducedMotion ? 0 : ((time || 0) / 1400);
      Object.keys(globeMarkers).forEach(function (mcc, idx) {
        var minfo = dataByCc[mcc];
        if (!minfo) return;
        var mv = globeMarkers[mcc];
        var mz = mv[0] * basis.fx + mv[1] * basis.fy + mv[2] * basis.fz;
        if (mz <= 0.02) return;
        var mx = cx + (mv[0] * basis.rx + mv[1] * basis.ry + mv[2] * basis.rz) * R;
        var my = cy - (mv[0] * basis.ux + mv[1] * basis.uy + mv[2] * basis.uz) * R;
        var mr = 3.2 + 2.4 * Math.sqrt(Math.min(1, minfo.n / 200));
        var isHot = mcc === activeCc || mcc === hoverCc || mcc === previewCc;
        var phase = reducedMotion ? 0 : ((hot + idx * 0.27) % 1);
        ctx.save();
        ctx.beginPath();
        ctx.arc(mx, my, mr + 1.5 + phase * 7, 0, TAU);
        ctx.strokeStyle = 'rgba(255, 150, 60, ' + (0.55 * (1 - phase)).toFixed(3) + ')';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(mx, my, mr, 0, TAU);
        ctx.fillStyle = TIER_COLORS[tier(minfo.n)];
        ctx.shadowColor = 'rgba(255, 140, 40, 0.95)';
        ctx.shadowBlur = (isHot ? 22 : 13) * dpr;
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.beginPath();
        ctx.arc(mx, my, Math.max(1.2, mr * 0.42), 0, TAU);
        ctx.fillStyle = '#fff1e0';
        ctx.fill();
        if (isHot) {
          ctx.beginPath();
          ctx.arc(mx, my, mr + 3, 0, TAU);
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.4;
          ctx.stroke();
        }
        ctx.restore();
        newMarkers[mcc] = { x: mx, y: my, r: mr + 5 };
      });
      frameMarkers = newMarkers;

      ctx.restore();

      /* sphere rim */
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, TAU);
      ctx.lineWidth = 1.1;
      ctx.strokeStyle = 'rgba(255, 160, 80, 0.55)';
      ctx.shadowColor = 'rgba(255, 122, 26, 0.8)';
      ctx.shadowBlur = 16 * dpr;
      ctx.stroke();
      ctx.restore();

      updatePinnedTooltip();
    }

    function updatePinnedTooltip() {
      if (!pinnedCc || pointerInside || pinnedCc !== activeCc) return;
      var mv = globeCentroids[pinnedCc] || globeMarkers[pinnedCc];
      if (!mv) { hideTooltip(); return; }
      var z = mv[0] * basis.fx + mv[1] * basis.fy + mv[2] * basis.fz;
      if (z <= 0.04) { hideTooltip(); return; }
      var x = cx + (mv[0] * basis.rx + mv[1] * basis.ry + mv[2] * basis.rz) * R;
      var y = cy - (mv[0] * basis.ux + mv[1] * basis.uy + mv[2] * basis.uz) * R;
      var crect = canvas.getBoundingClientRect();
      var wrect = mapWrap.getBoundingClientRect();
      showTooltip(pinnedCc, crect.left - wrect.left + x, crect.top - wrect.top + y);
    }

    function focusOn(cc) {
      if (!cc) { focusTarget = null; return; }
      var lon, lat;
      if (G.centroids[cc]) {
        lon = G.centroids[cc][0] / 10; lat = G.centroids[cc][1] / 10;
      } else if (G.markers[cc]) {
        lon = G.markers[cc][0] / 10; lat = G.markers[cc][1] / 10;
      } else {
        focusTarget = null;
        return;
      }
      velocity.lon = 0; velocity.lat = 0;
      if (reducedMotion) {
        view.lon = wrapLon(lon);
        view.lat = clampLat(lat);
        focusTarget = null;
        dirty = true;
        return;
      }
      focusTarget = { lon: wrapLon(lon), lat: clampLat(lat) };
    }

    globe = {
      focusOn: focusOn,
      invalidate: function () { dirty = true; }
    };

    /* ---- pointer interaction ---- */

    canvas.addEventListener('pointerdown', function (ev) {
      if (ev.pointerType === 'mouse' && ev.button !== 0) return;
      drag.active = true;
      drag.id = ev.pointerId;
      drag.x = ev.clientX; drag.y = ev.clientY;
      drag.moved = 0;
      drag.t = ev.timeStamp || Date.now();
      drag.vlon = 0; drag.vlat = 0;
      velocity.lon = 0; velocity.lat = 0;
      focusTarget = null;
      pinnedCc = null;
      hideTooltip();
      hoverCc = null;
      pointerInside = true;
      canvas.style.cursor = '';
      canvas.classList.add('is-dragging');
      stage.classList.add('is-used');
      if (canvas.setPointerCapture) {
        try { canvas.setPointerCapture(ev.pointerId); } catch (err) { /* ignore */ }
      }
    });

    canvas.addEventListener('pointermove', function (ev) {
      if (drag.active && ev.pointerId === drag.id) {
        var dx = ev.clientX - drag.x, dy = ev.clientY - drag.y;
        drag.x = ev.clientX; drag.y = ev.clientY;
        drag.moved += Math.abs(dx) + Math.abs(dy);
        var now = ev.timeStamp || Date.now();
        var dt = Math.max(1, now - drag.t) / 1000;
        drag.t = now;
        var k = 180 / (Math.PI * Math.max(40, R));
        var dLon = -dx * k, dLat = dy * k;
        view.lon = wrapLon(view.lon + dLon);
        view.lat = clampLat(view.lat + dLat);
        drag.vlon = Math.max(-360, Math.min(360, dLon / dt));
        drag.vlat = Math.max(-240, Math.min(240, dLat / dt));
        dirty = true;
        return;
      }
      pointerInside = true;
      var p = localPoint(ev);
      var cc = hitTest(p.x, p.y);
      if (cc !== hoverCc) { hoverCc = cc; dirty = true; }
      canvas.style.cursor = cc ? 'pointer' : 'grab';
      if (cc) {
        var tp = tooltipPoint(ev);
        showTooltip(cc, tp.x, tp.y);
      } else {
        hideTooltip();
      }
    });

    function endDrag(ev, cancelled) {
      if (!drag.active) return;
      drag.active = false;
      canvas.classList.remove('is-dragging');
      if (canvas.releasePointerCapture && drag.id != null) {
        try { canvas.releasePointerCapture(drag.id); } catch (err) { /* ignore */ }
      }
      drag.id = null;
      if (!cancelled && drag.moved <= 6) {
        var p = localPoint(ev);
        var cc = hitTest(p.x, p.y);
        if (cc) setActive(cc === activeCc ? null : cc, true);
        else setActive(null, false);
        if (cc && activeCc) {
          /* On touch there is no hover: keep the tooltip pinned to the
             tapped country after the finger is lifted. */
          if (ev.pointerType === 'touch') pinnedCc = cc;
          var tp = tooltipPoint(ev);
          showTooltip(cc, tp.x, tp.y);
        }
      } else if (!cancelled && !reducedMotion) {
        velocity.lon = drag.vlon;
        velocity.lat = drag.vlat;
      }
      canvas.style.cursor = '';
      dirty = true;
    }
    canvas.addEventListener('pointerup', function (ev) { endDrag(ev, false); });
    canvas.addEventListener('pointercancel', function (ev) { endDrag(ev, true); });

    canvas.addEventListener('pointerenter', function () { pointerInside = true; });
    canvas.addEventListener('pointerleave', function () {
      pointerInside = false;
      hoverCc = null;
      canvas.style.cursor = '';
      if (!pinnedCc) hideTooltip();
      dirty = true;
    });

    canvas.addEventListener('keydown', function (ev) {
      var step = ev.shiftKey ? 2 : 10;
      var handled = true;
      if (ev.key === 'ArrowLeft') view.lon = wrapLon(view.lon - step);
      else if (ev.key === 'ArrowRight') view.lon = wrapLon(view.lon + step);
      else if (ev.key === 'ArrowUp') view.lat = clampLat(view.lat + step);
      else if (ev.key === 'ArrowDown') view.lat = clampLat(view.lat - step);
      else handled = false;
      if (!handled) return;
      ev.preventDefault();
      focusTarget = null;
      velocity.lon = 0; velocity.lat = 0;
      pinnedCc = null;
      dirty = true;
    });

    /* ---- animation loop ---- */

    var lastTs = 0, lastRender = 0;

    function frame(ts) {
      window.requestAnimationFrame(frame);
      if (!inView || !W || !H) { lastTs = ts; return; }
      var dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0;
      lastTs = ts;

      if (!reducedMotion) {
        if (focusTarget) {
          var dl = wrapLon(focusTarget.lon - view.lon);
          var dp = focusTarget.lat - view.lat;
          var ease = Math.min(1, dt * 7);
          if (Math.abs(dl) < 0.25 && Math.abs(dp) < 0.25) {
            view.lon = focusTarget.lon;
            view.lat = focusTarget.lat;
            focusTarget = null;
          } else {
            view.lon = wrapLon(view.lon + dl * ease);
            view.lat = clampLat(view.lat + dp * ease);
          }
          dirty = true;
        } else if (!drag.active) {
          if (Math.abs(velocity.lon) > 0.5 || Math.abs(velocity.lat) > 0.5) {
            view.lon = wrapLon(view.lon + velocity.lon * dt);
            view.lat = clampLat(view.lat + velocity.lat * dt);
            var decay = Math.exp(-3.4 * dt);
            velocity.lon *= decay;
            velocity.lat *= decay;
            dirty = true;
          } else if (!pointerInside && !activeCc && document.activeElement !== canvas) {
            view.lon = wrapLon(view.lon - 3.6 * dt);
          }
        }
        /* redraw continuously for pulses + rotation, capped at ~30 fps */
        if (ts - lastRender >= 33 || dirty) {
          lastRender = ts;
          dirty = false;
          render(ts);
        }
      } else if (dirty) {
        dirty = false;
        render(ts);
      }
    }

    window.addEventListener('resize', resize);
    if (typeof ResizeObserver === 'function') {
      new ResizeObserver(resize).observe(stage);
    }
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) { inView = entry.isIntersecting; });
      }, { threshold: 0.01 }).observe(mapWrap);
    }
    document.addEventListener('visibilitychange', function () { dirty = true; });

    resize();
    render(0);
    window.requestAnimationFrame(frame);
  }

  /* ---------------- country list + CDN ---------------- */

  var countryList = null;

  (function renderCountries() {
    countryList = $('#countryList');
    if (!countryList) return;

    var maxN = D.countries.length ? D.countries[0].n : 1;
    countryList.innerHTML = D.countries.map(function (c) {
      var width = Math.max(2, (c.n / maxN) * 100);
      return '' +
        '<li>' +
          '<button class="country-row" type="button" data-cc="' + esc(c.cc) + '" title="' + esc(c.ru + ' · ' + fmt(c.n) + ' нод') + '">' +
            '<span class="flag" aria-hidden="true">' + flag(c.cc) + '</span>' +
            '<span class="country-name">' + esc(c.ru) + '</span>' +
            '<span class="country-n">' + fmt(c.n) + '</span>' +
            '<span class="country-bar" aria-hidden="true"><i style="width:' + width.toFixed(1) + '%"></i></span>' +
          '</button>' +
        '</li>';
    }).join('');

    countryList.addEventListener('click', function (ev) {
      var row = ev.target.closest('.country-row');
      if (!row) return;
      var cc = row.getAttribute('data-cc');
      setActive(cc === activeCc ? null : cc, false);
    });
    countryList.addEventListener('mouseover', function (ev) {
      var row = ev.target.closest('.country-row');
      if (row) previewOnMap(row.getAttribute('data-cc'), true);
    });
    countryList.addEventListener('mouseout', function (ev) {
      var row = ev.target.closest('.country-row');
      if (row) previewOnMap(row.getAttribute('data-cc'), false);
    });

    var cdnBox = $('#cdnCards');
    if (cdnBox) {
      cdnBox.innerHTML = D.cdn.map(function (c) {
        return '' +
          '<div class="cdn-card">' +
            '<span class="cdn-tag">CDN</span>' +
            '<div><b>' + esc(c.name) + '</b>' +
            '<span class="cdn-meta">' + fmt(c.n) + ' нод · мин. ' + fmt(c.min) + ' мс · средняя ' + fmt(c.avg) + ' мс</span></div>' +
          '</div>';
      }).join('');
    }

    var search = $('#countrySearch');
    var empty = $('#countryEmpty');
    if (search) {
      search.addEventListener('input', function () {
        var q = search.value.trim().toLowerCase();
        var visible = 0;
        $$('li', countryList).forEach(function (li) {
          var btn = li.firstElementChild;
          var c = dataByCc[btn.getAttribute('data-cc')];
          var hay = (c.cc + ' ' + c.ru + ' ' + (c.en || '')).toLowerCase();
          var match = !q || hay.indexOf(q) !== -1;
          li.hidden = !match;
          if (match) visible += 1;
        });
        if (empty) empty.hidden = visible !== 0;
      });
    }
  })();

  /* ---------------- protocols / engines / clients ---------------- */

  (function renderProtocols() {
    var bars = $('#protoBars');
    if (bars) {
      var maxP = 1;
      D.protocols.forEach(function (p) { if (p.n > maxP) maxP = p.n; });
      bars.innerHTML = D.protocols.map(function (p) {
        var width = Math.max(2, (p.n / maxP) * 100);
        return '' +
          '<div class="bar-row">' +
            '<span class="bar-label">' + esc(protoName(p.id)) + '</span>' +
            '<div class="bar-track"><i style="--w:' + width.toFixed(1) + '%"></i></div>' +
            '<span class="bar-n">' + fmt(p.n) + '</span>' +
          '</div>';
      }).join('');
    }

    var engines = $('#engineList');
    if (engines) {
      var maxE = 1;
      D.engines.forEach(function (e) { if (e.n > maxE) maxE = e.n; });
      engines.innerHTML = D.engines.map(function (e) {
        var width = Math.max(3, (e.n / maxE) * 100);
        return '' +
          '<div class="engine-row">' +
            '<span class="engine-name">' + esc(ENGINE_NAMES[e.id] || e.id) + '</span>' +
            '<div class="bar-track"><i style="--w:' + width.toFixed(1) + '%"></i></div>' +
            '<b>' + fmt(e.n) + '</b>' +
          '</div>';
      }).join('');
    }

    var clients = $('#clientList');
    if (clients) {
      clients.innerHTML = D.clients.map(function (c) {
        return '<li><a href="' + esc(c.url) + '" target="_blank" rel="noopener">' +
          '<b>' + esc(c.name) + '</b><span>' + esc(c.platforms) + '</span></a></li>';
      }).join('');
    }
  })();


  /* ---------------- FX: motion, 3D, depth ---------------- */

  var reducedMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  function hasFinePointer() {
    return !!(window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches);
  }

  function initScrollFx() {
    var bar = $('#scrollBar');
    var header = $('#siteHeader');
    var ticking = false;
    function update() {
      ticking = false;
      var doc = document.documentElement;
      var max = doc.scrollHeight - window.innerHeight;
      var p = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
      if (bar) bar.style.width = (p * 100).toFixed(2) + '%';
      if (header) header.classList.toggle('is-scrolled', window.scrollY > 12);
    }
    function onScroll() {
      if (!ticking) { ticking = true; window.requestAnimationFrame(update); }
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    update();
  }

  function initReveal() {
    var items = $$('[data-reveal]');
    if (!('IntersectionObserver' in window) || reducedMotion) {
      items.forEach(function (el) { el.classList.add('is-visible'); });
      numericTargets.forEach(function (n) { n.el.textContent = n.format(n.target); });
      return;
    }
    /* Elements already on screen at load appear right away (staggered by
       their --reveal-delay), so the first paint is never empty. */
    var vh0 = window.innerHeight || document.documentElement.clientHeight || 0;
    items.forEach(function (el) {
      var rect = el.getBoundingClientRect();
      if (rect.top < vh0 * 0.96) el.classList.add('is-visible');
    });
    /* If the page is opened at an anchor (e.g. #map), reveal everything
       above the target so scrolling back up never shows blank sections. */
    function revealAbove() {
      var vh = window.innerHeight || document.documentElement.clientHeight || 0;
      items.forEach(function (el) {
        if (el.classList.contains('is-visible')) return;
        var rect = el.getBoundingClientRect();
        if (rect.bottom < vh * 0.5) {
          el.classList.add('is-visible');
          io.unobserve(el);
        }
      });
    }
    revealAbove();
    window.addEventListener('hashchange', function () { window.setTimeout(revealAbove, 60); });
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-visible');
        io.unobserve(entry.target);
      });
    }, { threshold: 0.1, rootMargin: '0px 0px -5% 0px' });
    items.forEach(function (el) { io.observe(el); });

    /* Safety net: content must never stay hidden. Elements that are already
       on screen (or above the viewport) are revealed immediately; the rest
       are revealed by the observer or by the scroll fallback. */
    function revealVisible() {
      var vh = window.innerHeight || document.documentElement.clientHeight || 0;
      items.forEach(function (el) {
        if (el.classList.contains('is-visible')) return;
        var rect = el.getBoundingClientRect();
        if (rect.top < vh * 0.96) {
          el.classList.add('is-visible');
          io.unobserve(el);
        }
      });
    }
    revealVisible();
    window.setTimeout(revealVisible, 900);
    window.addEventListener('load', revealVisible);
    window.addEventListener('scroll', function () {
      if (revealVisible._raf) return;
      revealVisible._raf = window.requestAnimationFrame(function () {
        revealVisible._raf = 0;
        revealVisible();
      });
    }, { passive: true });

    function animateNumber(item) {
      var start = null;
      var duration = 1200;
      var target = item.target;
      var format = item.format;
      var el = item.el;
      var done = false;
      function finish() {
        if (done) return;
        done = true;
        el.textContent = format(target);
      }
      function step(ts) {
        if (done) return;
        if (start === null) start = ts;
        var p = Math.min(1, (ts - start) / duration);
        var eased = 1 - Math.pow(1 - p, 3);
        el.textContent = format(Math.round(target * eased));
        if (p < 1) window.requestAnimationFrame(step);
        else finish();
      }
      window.requestAnimationFrame(step);
      /* If animation frames are throttled (background tab, headless),
         the final value must still be shown. */
      window.setTimeout(finish, duration + 250);
    }
    var cio = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        var item = entry.target.__ffNum;
        cio.unobserve(entry.target);
        if (!item || entry.target.__ffDone) return;
        entry.target.__ffDone = true;
        animateNumber(item);
      });
    }, { threshold: 0.3 });
    numericTargets.forEach(function (n) {
      n.el.__ffNum = n;
      cio.observe(n.el);
    });
    /* Numbers that are already on screen must not stay at zero. */
    function animateVisibleNumbers() {
      var vh = window.innerHeight || document.documentElement.clientHeight || 0;
      numericTargets.forEach(function (n) {
        if (n.el.__ffDone) return;
        var rect = n.el.getBoundingClientRect();
        if (rect.top < vh && rect.bottom > 0) {
          n.el.__ffDone = true;
          cio.unobserve(n.el);
          animateNumber(n);
        }
      });
    }
    window.setTimeout(animateVisibleNumbers, 700);
    window.setTimeout(function () {
      numericTargets.forEach(function (n) {
        if (n.el.__ffDone) return;
        n.el.__ffDone = true;
        cio.unobserve(n.el);
        n.el.textContent = n.format(n.target);
      });
    }, 2600);
    /* Last resort: never leave a counter at zero. */
    window.setTimeout(function () {
      numericTargets.forEach(function (n) { n.el.textContent = n.format(n.target); });
    }, 4200);
    /* Last resort for reveal: nothing may stay invisible. */
    window.setTimeout(function () {
      items.forEach(function (el) { el.classList.add('is-visible'); });
    }, 4200);
  }

  function initTilt() {
    if (reducedMotion || !hasFinePointer()) return;
    $$('[data-tilt]').forEach(function (el) {
      var max = parseFloat(el.getAttribute('data-tilt-max') || '8');
      var raf = 0;
      function reset() {
        el.classList.remove('is-tilting');
        el.style.setProperty('--rx', '0deg');
        el.style.setProperty('--ry', '0deg');
        el.style.setProperty('--mx', '50%');
        el.style.setProperty('--my', '50%');
      }
      el.addEventListener('pointerenter', function () { el.classList.add('is-tilting'); });
      el.addEventListener('pointermove', function (ev) {
        if (ev.pointerType && ev.pointerType !== 'mouse' && ev.pointerType !== 'pen') return;
        if (raf) return;
        raf = window.requestAnimationFrame(function () {
          raf = 0;
          var rect = el.getBoundingClientRect();
          if (!rect.width || !rect.height) return;
          var px = (ev.clientX - rect.left) / rect.width - 0.5;
          var py = (ev.clientY - rect.top) / rect.height - 0.5;
          el.style.setProperty('--ry', (px * max * 2).toFixed(2) + 'deg');
          el.style.setProperty('--rx', (-py * max * 2).toFixed(2) + 'deg');
          el.style.setProperty('--mx', ((px + 0.5) * 100).toFixed(1) + '%');
          el.style.setProperty('--my', ((py + 0.5) * 100).toFixed(1) + '%');
        });
      });
      el.addEventListener('pointerleave', reset);
      el.addEventListener('pointercancel', reset);
    });
  }

  function initHeroParallax() {
    var hero = $('#top');
    if (!hero || reducedMotion || !hasFinePointer()) return;
    var raf = 0;
    var last = null;
    function apply() {
      raf = 0;
      if (!last) return;
      hero.style.setProperty('--hx', last.x.toFixed(1) + 'px');
      hero.style.setProperty('--hy', last.y.toFixed(1) + 'px');
    }
    hero.addEventListener('pointermove', function (ev) {
      if (ev.pointerType && ev.pointerType !== 'mouse') return;
      var rect = hero.getBoundingClientRect();
      var x = ((ev.clientX - rect.left) / rect.width - 0.5) * 26;
      var y = ((ev.clientY - rect.top) / rect.height - 0.5) * 18;
      last = { x: x, y: y };
      if (!raf) raf = window.requestAnimationFrame(apply);
    });
    hero.addEventListener('pointerleave', function () {
      last = { x: 0, y: 0 };
      if (!raf) raf = window.requestAnimationFrame(apply);
    });
  }

  function initParticles() {
    var canvas = $('#heroParticles');
    var hero = $('#top');
    if (!canvas || !hero || reducedMotion) return;
    var ctx = canvas.getContext && canvas.getContext('2d');
    if (!ctx) return;

    var COLORS = ['255,122,26', '255,178,77', '255,77,0', '160,160,175'];
    var particles = [];
    var w = 0, h = 0, dpr = 1, raf = 0, running = false, inView = true;

    function spawn(initial) {
      return {
        x: Math.random() * w,
        y: initial ? Math.random() * h : h + 10 + Math.random() * 40,
        r: 0.7 + Math.random() * 2.1,
        vy: 0.18 + Math.random() * 0.55,
        vx: (Math.random() - 0.5) * 0.25,
        a: 0.15 + Math.random() * 0.55,
        tw: Math.random() * Math.PI * 2,
        ts: 0.01 + Math.random() * 0.03,
        c: COLORS[Math.floor(Math.random() * COLORS.length)]
      };
    }

    function resize() {
      var rect = hero.getBoundingClientRect();
      w = Math.max(1, rect.width);
      h = Math.max(1, rect.height);
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.width = w + 'px';
      canvas.style.height = h + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var target = Math.min(90, Math.max(28, Math.round(w * h / 24000)));
      while (particles.length < target) particles.push(spawn(true));
      particles.length = target;
    }

    function draw() {
      raf = 0;
      if (!running) return;
      ctx.clearRect(0, 0, w, h);
      for (var i = 0; i < particles.length; i++) {
        var p = particles[i];
        p.y -= p.vy;
        p.x += p.vx;
        p.tw += p.ts;
        if (p.y < -12 || p.x < -12 || p.x > w + 12) {
          particles[i] = spawn(false);
          continue;
        }
        var alpha = p.a * (0.55 + 0.45 * Math.sin(p.tw));
        if (alpha < 0.02) continue;
        ctx.beginPath();
        ctx.fillStyle = 'rgba(' + p.c + ',' + alpha.toFixed(3) + ')';
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      raf = window.requestAnimationFrame(draw);
    }

    function start() {
      if (running || !inView || document.hidden) return;
      running = true;
      if (!raf) raf = window.requestAnimationFrame(draw);
    }
    function stop() {
      running = false;
      if (raf) { window.cancelAnimationFrame(raf); raf = 0; }
    }

    resize();
    start();
    var resizeTimer = 0;
    window.addEventListener('resize', function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () { resize(); if (running) start(); }, 150);
    });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          inView = entry.isIntersecting;
          if (inView) start(); else stop();
        });
      }, { threshold: 0.02 }).observe(hero);
    }
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) stop(); else start();
    });
  }

  function initCursorGlow() {
    var glow = $('#cursorGlow');
    if (!glow || reducedMotion || !hasFinePointer()) return;
    var tx = window.innerWidth / 2, ty = window.innerHeight / 3;
    var x = tx, y = ty, raf = 0, active = false;
    function loop() {
      raf = 0;
      x += (tx - x) * 0.12;
      y += (ty - y) * 0.12;
      glow.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0)';
      if (Math.abs(tx - x) > 0.5 || Math.abs(ty - y) > 0.5) raf = window.requestAnimationFrame(loop);
    }
    window.addEventListener('pointermove', function (ev) {
      if (ev.pointerType && ev.pointerType !== 'mouse' && ev.pointerType !== 'pen') return;
      tx = ev.clientX;
      ty = ev.clientY;
      if (!active) { active = true; glow.classList.add('is-on'); }
      if (!raf) raf = window.requestAnimationFrame(loop);
    }, { passive: true });
    document.addEventListener('pointerleave', function () { glow.classList.remove('is-on'); });
  }

  function initTicker() {
    var track = $('#tickerTrack');
    if (!track) return;
    var items = [
      '<b>' + fmt(D.total) + '</b> живых нод',
      '<b>' + D.countries_count + '</b> стран на карте',
      '<b>' + D.protocols.length + '</b> протоколов',
      'VLESS', 'VMess', 'Trojan', 'Shadowsocks', 'Hysteria2',
      '<b>' + D.mirrors.length + '</b> рабочих зеркал',
      'обновление каждый час',
      'проверено из РФ'
    ];
    var group = '<div class="ticker-group">' + items.map(function (t) {
      return '<span>' + t + '</span><i>◆</i>';
    }).join('') + '</div>';
    track.innerHTML = group + group;
  }

  /* ---------------- global click handling ---------------- */

  document.addEventListener('click', function (ev) {
    var copyBtn = ev.target.closest('[data-copy]');
    if (copyBtn) {
      var text = copyBtn.getAttribute('data-copy');
      copyText(text).then(function (ok) {
        toast(ok ? 'Ссылка скопирована' : 'Не удалось скопировать — выдели ссылку вручную');
      });
      return;
    }
    var goto = ev.target.closest('[data-goto-mirror]');
    if (goto) {
      selectFile(goto.getAttribute('data-goto-mirror'));
      var section = $('#mirrors');
      if (section && section.scrollIntoView) section.scrollIntoView({ behavior: 'smooth' });
    }
  });

  /* Close the active selection with Escape. */
  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape') { setActive(null, false); hideTooltip(); }
  });

  initMap();
  initScrollFx();
  initReveal();
  initTilt();
  initHeroParallax();
  initParticles();
  initCursorGlow();
  initTicker();
})();
