/* VORTEX X1: Interactive flight and range simulator.
   A simple, explainable flight model. Numbers are design targets, not test data. */
(function () {
  'use strict';

  var VX = (window.VX = window.VX || {});
  var $ = function (sel, scope) { return (scope || document).querySelector(sel); };
  var $$ = function (sel, scope) { return Array.prototype.slice.call((scope || document).querySelectorAll(sel)); };

  var labRoot = $('[data-lab]');
  if (!labRoot) return;

  var CHART_SRC = 'https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.js';
  var GOLD = '#F5B700';
  var SILVER = '#E5E7EB';
  var SLATE = '#9CA3AF';

  var BASE_MINUTES = 45;     // standard battery, calm air, no payload, daylight
  var RESERVE = 10;          // % kept for landing
  var RTH_ALERT = 25;        // % that triggers the return-home alert
  var WIND_LIMIT = 38;       // km/h, Level 5
  var LINK_RANGE_KM = 15;
  var RADAR_RANGE_M = 30;

  var els = {
    payload: $('#payload'), wind: $('#wind'), battery: $('#battery'),
    payloadOut: $('#payload-out'), windOut: $('#wind-out'), batteryOut: $('#battery-out'),
    lights: $$('input[name="light"]'),
    presets: $$('[data-preset]'),
    time: $('#r-time'), rth: $('#r-rth'), radius: $('#r-radius'), speed: $('#r-speed'),
    conf: $('#r-conf'), confBar: $('#r-conf-bar'),
    status: $('#r-status'), statusText: $('#r-status .status__text'),
    deck: $('#deck'), live: $('#lab-live'),
    radar: $('#radar'), radarDesc: $('#radar-desc'),
    chart: $('#battery-chart'), chartDesc: $('#chart-desc')
  };

  /* Obstacles: bearing in degrees clockwise from north, distance as a share of radar range */
  var OBSTACLES = {
    campus: [{ a: 32, d: 0.62 }, { a: 96, d: 0.38 }, { a: 158, d: 0.8 }, { a: 228, d: 0.5 }, { a: 302, d: 0.72 }],
    night: [{ a: 48, d: 0.3 }, { a: 140, d: 0.56 }, { a: 248, d: 0.44 }, { a: 322, d: 0.2 }],
    rooftop: [{ a: 12, d: 0.26 }, { a: 72, d: 0.6 }, { a: 118, d: 0.18 }, { a: 200, d: 0.4 }, { a: 266, d: 0.33 }, { a: 334, d: 0.7 }]
  };

  var PRESETS = {
    campus: { label: 'Campus mapping', payload: 0, wind: 10, battery: 100, light: 'day', windDir: 225 },
    night: { label: 'Night patrol', payload: 35, wind: 6, battery: 90, light: 'night', windDir: 180 },
    rooftop: { label: 'Windy rooftop', payload: 0, wind: 32, battery: 80, light: 'day', windDir: 300 }
  };

  var state = { payload: 0, wind: 10, battery: 100, light: 'day', windDir: 225, obstacles: 'campus' };

  /* ---------- Flight model ---------- */
  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }

  function simulate(s) {
    var payloadFactor = 1 - (s.payload / 249) * 0.62;
    var windFactor = 1 - Math.pow(s.wind / 45, 1.6) * 0.42;
    var lightFactor = s.light === 'night' ? 0.93 : s.light === 'dusk' ? 0.97 : 1;
    var usable = Math.max(0, (s.battery - RESERVE) / (100 - RESERVE));
    var minutes = BASE_MINUTES * payloadFactor * windFactor * lightFactor * usable;

    var confidence = 99
      - (s.wind / 45) * 11
      - (s.light === 'night' ? 9 : s.light === 'dusk' ? 3 : 0)
      - (s.payload > 60 ? ((s.payload - 60) / 90) * 6 : 0);
    confidence = clamp(confidence, 55, 99);

    var groundSpeed = clamp(43 - s.wind * 0.35, 20, 43);              // km/h, averaged into and with the wind
    var radius = Math.min(LINK_RANGE_KM, (minutes / 60) * groundSpeed / 2 * 0.85);

    var rthMinutes = s.battery <= RTH_ALERT ? 0 : timeAtLevel(s.battery, minutes, RTH_ALERT);

    var status = 'clear';
    if (s.wind > WIND_LIMIT || s.battery < 30 || minutes < 8) status = 'hold';
    else if (s.wind > 28 || confidence < 85 || minutes < 18) status = 'caution';

    return { minutes: minutes, confidence: confidence, groundSpeed: groundSpeed, radius: radius, rth: rthMinutes, status: status };
  }

  // Battery share used after fraction f of the flight (slightly accelerating, like a real pack)
  function drained(f) { return 0.92 * f + 0.08 * f * f; }

  function levelAt(start, f) { return start - (start - RESERVE) * drained(f); }

  function timeAtLevel(start, minutes, level) {
    if (minutes <= 0) return 0;
    for (var i = 0; i <= 200; i++) {
      if (levelAt(start, i / 200) <= level) return (i / 200) * minutes;
    }
    return minutes;
  }

  function curve(start, minutes) {
    var pts = [];
    for (var i = 0; i <= 40; i++) {
      var f = i / 40;
      pts.push({ x: +(minutes * f).toFixed(2), y: +levelAt(start, f).toFixed(1) });
    }
    return pts;
  }

  /* ---------- Formatting ---------- */
  function mmss(minutes) {
    var total = Math.max(0, Math.round(minutes * 60));
    var m = Math.floor(total / 60);
    var s = total % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  }
  var COMPASS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
  function compass(deg) { return COMPASS[Math.round((((deg % 360) + 360) % 360) / 45) % 8]; }

  var STATUS_TEXT = { clear: 'Clear to fly', caution: 'Fly with caution', hold: 'Hold: outside safe limits' };

  /* ---------- Render ---------- */
  function syncRange(input, valueText) {
    var min = +input.min, max = +input.max, val = +input.value;
    input.style.setProperty('--pct', (((val - min) / (max - min)) * 100).toFixed(1) + '%');
    input.setAttribute('aria-valuetext', valueText);
  }

  var liveTimer = null;
  var last = null;

  function render() {
    var r = simulate(state);
    last = r;

    els.payloadOut.textContent = state.payload + ' g';
    els.windOut.textContent = state.wind + ' km/h';
    els.batteryOut.textContent = state.battery + '%';
    syncRange(els.payload, state.payload + ' grams');
    syncRange(els.wind, state.wind + ' kilometres per hour');
    syncRange(els.battery, state.battery + ' percent');

    els.time.textContent = mmss(r.minutes);
    els.rth.textContent = r.rth <= 0 ? 'At take-off' : Math.floor(r.rth) + ' min';
    els.radius.textContent = r.radius.toFixed(1) + ' km';
    els.speed.textContent = Math.round(r.groundSpeed) + ' km/h';
    els.conf.textContent = Math.round(r.confidence) + '%';
    els.confBar.style.width = r.confidence.toFixed(1) + '%';

    els.status.dataset.state = r.status;
    els.statusText.textContent = STATUS_TEXT[r.status];

    updateChart(r);
    updateRadarText(r);

    clearTimeout(liveTimer);
    liveTimer = setTimeout(function () {
      els.live.textContent = 'Estimated flight time ' + Math.floor(r.minutes) + ' minutes. Avoidance confidence '
        + Math.round(r.confidence) + ' percent. ' + STATUS_TEXT[r.status] + '.';
    }, 600);
  }

  function setPressed(name) {
    els.presets.forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.preset === name)); });
  }

  function flashDeck() {
    if (!els.deck) return;
    els.deck.classList.remove('is-updated');
    void els.deck.offsetWidth; // restart the animation
    els.deck.classList.add('is-updated');
  }

  function applyPreset(name) {
    var p = PRESETS[name];
    if (!p) return;
    state.payload = p.payload;
    state.wind = p.wind;
    state.battery = p.battery;
    state.light = p.light;
    state.windDir = p.windDir;
    state.obstacles = name;
    els.payload.value = p.payload;
    els.wind.value = p.wind;
    els.battery.value = p.battery;
    els.lights.forEach(function (r) { r.checked = r.value === p.light; });
    setPressed(name);
    render();
    flashDeck();
  }

  /* ---------- Inputs ---------- */
  [['payload', els.payload], ['wind', els.wind], ['battery', els.battery]].forEach(function (pair) {
    pair[1].addEventListener('input', function () {
      state[pair[0]] = +pair[1].value;
      setPressed(null);
      render();
    });
  });
  els.lights.forEach(function (radio) {
    radio.addEventListener('change', function () {
      if (!radio.checked) return;
      state.light = radio.value;
      setPressed(null);
      render();
    });
  });
  els.presets.forEach(function (btn) {
    btn.addEventListener('click', function () { applyPreset(btn.dataset.preset); });
  });

  document.addEventListener('vx:launch-demo', function () { applyPreset('campus'); });

  /* Public hooks used by the accessories quick view */
  VX.lab = {
    applyPreset: applyPreset,
    setPayload: function (grams) {
      var g = clamp(Math.round(grams), 0, +els.payload.max);
      state.payload = g;
      els.payload.value = g;
      setPressed(null);
      render();
      flashDeck();
      return g;
    },
    focusPayload: function () { els.payload.focus({ preventScroll: true }); }
  };

  /* ---------- Battery chart (Chart.js loads only when the lab is near) ---------- */
  var chart = null;

  function chartData(r) {
    var base = simulate({ payload: 0, wind: 0, battery: state.battery, light: 'day' });
    var xMax = Math.max(50, Math.ceil(base.minutes / 5) * 5);
    return {
      flight: curve(state.battery, r.minutes),
      baseline: curve(state.battery, base.minutes),
      alert: [{ x: 0, y: RTH_ALERT }, { x: xMax, y: RTH_ALERT }],
      xMax: xMax
    };
  }

  function chartSummary(r) {
    return 'Battery falls from ' + state.battery + '% to the ' + RESERVE + '% reserve in ' + Math.floor(r.minutes)
      + ' minutes. ' + (r.rth > 0 ? 'Return-home alert at ' + Math.floor(r.rth) + ' minutes.' : 'Battery starts below the return-home alert level.');
  }

  function updateChart(r) {
    var summary = chartSummary(r);
    if (els.chart) els.chart.setAttribute('aria-label', 'Battery level over the flight. ' + summary);
    if (!chart) return;
    els.chartDesc.textContent = summary;
    var d = chartData(r);
    chart.data.datasets[0].data = d.flight;
    chart.data.datasets[1].data = d.baseline;
    chart.data.datasets[2].data = d.alert;
    chart.options.scales.x.max = d.xMax;
    chart.update();
  }

  function initChart() {
    var Chart = window.Chart;
    if (!Chart || !els.chart || chart) return;
    var r = last || simulate(state);
    var d = chartData(r);
    Chart.defaults.font.family = '"Plus Jakarta Sans", system-ui, sans-serif';
    Chart.defaults.color = SLATE;

    chart = new Chart(els.chart.getContext('2d'), {
      type: 'line',
      data: {
        datasets: [
          { label: 'This flight', data: d.flight, borderColor: GOLD, backgroundColor: 'rgba(245, 183, 0, 0.12)', fill: true, borderWidth: 2, tension: 0.3, pointRadius: 0 },
          { label: 'Calm air, no payload', data: d.baseline, borderColor: SLATE, borderDash: [5, 5], borderWidth: 1.5, tension: 0.3, pointRadius: 0, fill: false },
          { label: 'Return-home alert (' + RTH_ALERT + '%)', data: d.alert, borderColor: 'rgba(248, 113, 113, 0.7)', borderDash: [2, 4], borderWidth: 1.5, pointRadius: 0, fill: false }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        parsing: false,
        animation: VX.prefersReducedMotion() ? false : { duration: 450 },
        interaction: { mode: 'nearest', axis: 'x', intersect: false },
        scales: {
          x: {
            type: 'linear', min: 0, max: d.xMax,
            title: { display: true, text: 'Minutes in the air', color: SLATE },
            ticks: { color: SLATE, stepSize: 10 },
            grid: { color: 'rgba(229, 231, 235, 0.06)' }
          },
          y: {
            min: 0, max: 100,
            ticks: { color: SLATE, stepSize: 25, callback: function (v) { return v + '%'; } },
            grid: { color: 'rgba(229, 231, 235, 0.06)' }
          }
        },
        plugins: {
          legend: { labels: { color: SILVER, boxWidth: 14, boxHeight: 2, padding: 16 } },
          tooltip: {
            backgroundColor: '#121216', borderColor: 'rgba(245, 183, 0, 0.4)', borderWidth: 1,
            titleColor: SILVER, bodyColor: SILVER,
            callbacks: {
              title: function (items) { return items.length ? items[0].parsed.x.toFixed(1) + ' min' : ''; },
              label: function (item) { return ' ' + item.dataset.label + ': ' + Math.round(item.parsed.y) + '%'; }
            }
          }
        }
      }
    });
    els.chartDesc.textContent = chartSummary(r);
  }

  function loadChartLib() {
    if (window.Chart) return Promise.resolve();
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = CHART_SRC;
      s.async = true;
      s.onload = function () { resolve(); };
      s.onerror = function () { reject(new Error('Chart.js could not load')); };
      document.head.appendChild(s);
    });
  }

  function startChart() {
    loadChartLib().then(initChart).catch(function () {
      // Offline or blocked: keep the text summary instead of the chart
      var box = els.chart && els.chart.parentElement;
      if (box) box.hidden = true;
      els.chartDesc.textContent = chartSummary(last || simulate(state));
    });
  }

  if ('IntersectionObserver' in window) {
    var chartObserver = new IntersectionObserver(function (entries) {
      if (entries.some(function (e) { return e.isIntersecting; })) {
        chartObserver.disconnect();
        startChart();
      }
    }, { rootMargin: '600px 0px' });
    chartObserver.observe(labRoot);
  } else {
    startChart();
  }

  /* ---------- Radar ---------- */
  var radar = { ctx: null, size: 0, angle: -Math.PI / 2, running: false, visible: false, last: 0, raf: 0 };

  function updateRadarText(r) {
    var list = OBSTACLES[state.obstacles] || [];
    var nearest = list.reduce(function (a, b) { return b.d < a.d ? b : a; }, list[0]);
    var text = 'Tracking ' + list.length + ' obstacles.';
    if (nearest) text += ' Nearest ' + (nearest.d * RADAR_RANGE_M).toFixed(1) + ' m to the ' + compass(nearest.a) + '.';
    text += ' Wind from the ' + compass(state.windDir) + ' at ' + state.wind + ' km/h.';
    if (r.confidence < 85) text += ' Low-confidence contacts are shown with a wider halo.';
    els.radarDesc.textContent = text;
    if (els.radar) els.radar.setAttribute('aria-label', 'Obstacle radar. ' + text);
    if (!radar.running) drawRadar();
  }

  function sizeRadar() {
    if (!els.radar) return;
    var rect = els.radar.getBoundingClientRect();
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var size = Math.max(160, Math.round(rect.width));
    els.radar.width = Math.round(size * dpr);
    els.radar.height = Math.round(size * dpr);
    radar.ctx = els.radar.getContext('2d');
    radar.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    radar.size = size;
    drawRadar();
  }

  function drawRadar() {
    var ctx = radar.ctx;
    if (!ctx) return;
    var s = radar.size, c = s / 2, R = c - 18;
    var conf = last ? last.confidence / 100 : 0.97;
    var animated = radar.running;
    ctx.clearRect(0, 0, s, s);

    // Range rings and cross-hair
    ctx.lineWidth = 1;
    for (var i = 1; i <= 3; i++) {
      ctx.beginPath();
      ctx.arc(c, c, (R * i) / 3, 0, Math.PI * 2);
      ctx.strokeStyle = i === 3 ? 'rgba(245, 183, 0, 0.35)' : 'rgba(245, 183, 0, 0.16)';
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(c - R, c); ctx.lineTo(c + R, c);
    ctx.moveTo(c, c - R); ctx.lineTo(c, c + R);
    ctx.strokeStyle = 'rgba(229, 231, 235, 0.08)';
    ctx.stroke();

    // Compass letters and range label
    ctx.fillStyle = SLATE;
    ctx.font = '500 11px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('N', c, 8);
    ctx.fillText('S', c, s - 8);
    ctx.fillText('E', s - 8, c);
    ctx.fillText('W', 8, c);
    ctx.textAlign = 'left';
    ctx.fillText(RADAR_RANGE_M + ' m', c + 6, c - R + 10);

    // Sweep
    var a = radar.angle;
    var wedge = Math.PI / 3;
    ctx.beginPath();
    ctx.moveTo(c, c);
    ctx.arc(c, c, R, a - wedge, a);
    ctx.closePath();
    if (ctx.createConicGradient) {
      var g = ctx.createConicGradient(a - wedge, c, c);
      var stop = wedge / (Math.PI * 2);
      g.addColorStop(0, 'rgba(245, 183, 0, 0)');
      g.addColorStop(stop, 'rgba(245, 183, 0, 0.3)');
      g.addColorStop(Math.min(1, stop + 0.001), 'rgba(245, 183, 0, 0)');
      g.addColorStop(1, 'rgba(245, 183, 0, 0)');
      ctx.fillStyle = g;
    } else {
      ctx.fillStyle = 'rgba(245, 183, 0, 0.12)';
    }
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(c, c);
    ctx.lineTo(c + Math.cos(a) * R, c + Math.sin(a) * R);
    ctx.strokeStyle = 'rgba(245, 183, 0, 0.9)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Obstacles: brightest just after the sweep passes
    var list = OBSTACLES[state.obstacles] || [];
    var halo = 4 + (1 - conf) * 34;
    list.forEach(function (o) {
      var th = ((o.a - 90) * Math.PI) / 180;
      var x = c + Math.cos(th) * o.d * R;
      var y = c + Math.sin(th) * o.d * R;
      var since = (((a - th) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      var b = animated ? Math.max(0.25, 1 - since / (Math.PI * 2)) : 0.85;
      var grad = ctx.createRadialGradient(x, y, 0, x, y, halo + 4);
      grad.addColorStop(0, 'rgba(245, 183, 0, ' + (0.45 * b).toFixed(3) + ')');
      grad.addColorStop(1, 'rgba(245, 183, 0, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, halo + 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(229, 231, 235, ' + b.toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(x, y, 3, 0, Math.PI * 2);
      ctx.fill();
    });

    // Wind arrow on the rim, pointing where the wind blows
    var w = state.wind;
    if (w > 0) {
      var from = ((state.windDir - 90) * Math.PI) / 180;
      var len = 10 + Math.min(w, 45) * 0.7;
      var sx = c + Math.cos(from) * (R - 2);
      var sy = c + Math.sin(from) * (R - 2);
      var ex = c + Math.cos(from) * (R - 2 - len);
      var ey = c + Math.sin(from) * (R - 2 - len);
      ctx.strokeStyle = w > WIND_LIMIT ? '#F87171' : SILVER;
      ctx.fillStyle = ctx.strokeStyle;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.stroke();
      var head = Math.atan2(ey - sy, ex - sx);
      ctx.beginPath();
      ctx.moveTo(ex, ey);
      ctx.lineTo(ex - Math.cos(head - 0.5) * 7, ey - Math.sin(head - 0.5) * 7);
      ctx.lineTo(ex - Math.cos(head + 0.5) * 7, ey - Math.sin(head + 0.5) * 7);
      ctx.closePath();
      ctx.fill();
    }

    // The drone at the centre
    ctx.strokeStyle = SILVER;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(c - 6, c - 6); ctx.lineTo(c + 6, c + 6);
    ctx.moveTo(c + 6, c - 6); ctx.lineTo(c - 6, c + 6);
    ctx.stroke();
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.arc(c, c, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  function tick(ts) {
    if (!radar.running) return;
    var dt = radar.last ? ts - radar.last : 16;
    radar.last = ts;
    radar.angle = (radar.angle + Math.min(dt, 64) * 0.0016) % (Math.PI * 2);
    drawRadar();
    radar.raf = requestAnimationFrame(tick);
  }

  function updateRadarLoop() {
    var shouldRun = radar.visible && !document.hidden && !VX.prefersReducedMotion();
    if (shouldRun && !radar.running) {
      radar.running = true;
      radar.last = 0;
      radar.raf = requestAnimationFrame(tick);
    } else if (!shouldRun && radar.running) {
      radar.running = false;
      cancelAnimationFrame(radar.raf);
      drawRadar();
    }
  }

  if (els.radar && els.radar.getContext) {
    sizeRadar();
    if ('ResizeObserver' in window) new ResizeObserver(sizeRadar).observe(els.radar);
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        radar.visible = entries[0].isIntersecting;
        updateRadarLoop();
      }).observe(els.radar);
    }
    document.addEventListener('visibilitychange', updateRadarLoop);
    var rm = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (rm.addEventListener) rm.addEventListener('change', updateRadarLoop);
  }

  /* ---------- First paint ---------- */
  applyPreset('campus');
  els.deck && els.deck.classList.remove('is-updated');
})();
