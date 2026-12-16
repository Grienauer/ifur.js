/*! iFur.js – gives any element a strokeable fur. No dependencies.
 *  Copyright (c) 2026 Nico Grienauer – https://grienauer.com
 *  Released under the MIT License (see bottom of this file).
 *
 *   const fur = iFur(document.querySelector('.box'), { color: '#7d8a9b' });
 *   fur.set({ color: '#c8834a' });   // change options live
 *   fur.destroy();
 *
 *   iFur.requestMotion();   // iOS: call from a tap/click to allow tilt + shake
 *
 * The fur grows out of the element's shape (border-radius is respected) and
 * hangs over its edges. Don't put `overflow: hidden` on the element or its
 * parents, or the overhanging hair gets cut off.
 */
(function (root) {
  'use strict';

  var DEFAULTS = {
    color: '#7d8a9b',   // base fur color (gray-blue)
    length: 16,         // hair length in px
    spacing: 3.2,       // px between hair roots (smaller = denser, slower)
    width: 1.1,         // hair width in px
    angle: 90,          // grain direction in degrees (90 = hairs point down)
    swirl: 0.35,        // how much the grain wanders (0 = perfectly combed)
    overhang: 1,        // how much hair sticks out over the edge (0 = none)
    radius: 38,         // brush radius in px
    strength: 1,        // how strongly the cursor moves the hair
    stiffness: 0.035,   // spring back to rest (0.01 floppy … 0.1 stiff)
    damping: 0.9,       // 0..1, higher = longer wobble
    memory: 0.35,       // 0..1, how much a stroke stays combed (like real fur)
    view: 'lying',      // 'lying' (flat, seen at an angle) | 'hanging' (on a wall,
                        // gravity pulls down) | 'top' (seen from straight above,
                        // hair stands up toward you)
    gravity: 1,         // how strongly gravity acts on the hair
    motion: true,       // react to device tilt + movement (phones/tablets)
    sway: 1,            // how much the hair swings when the device moves
    shake: true,        // shaking the device (or browser window) tousles the fur
    windowMotion: true, // moving the browser window swings the hair (desktop)
    grow: false,        // on load, show bare skin first and let the hair grow
    growDuration: 2600, // ms until the fur is fully grown
    skin: '#d9a99b',    // skin color under the fur (visible while growing)
    reducedMotion: 'gentle' // when the user prefers reduced motion:
                        // 'gentle' (no wobble, no device motion, stroking still
                        // works) | 'static' (frozen) | 'ignore'
  };

  var CELL = 6; // physics grid resolution in px

  function hexToRgb(hex) {
    var h = hex.replace('#', '');
    if (h.length === 3) h = h.replace(/./g, '$&$&');
    var n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function smooth(a, b, x) { var t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }

  function rand(seed) { // deterministic hash noise
    var x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  }

  // Reads the element's border-radius and returns an inside(x, y) test.
  function shapeOf(el, W, H) {
    var cs = getComputedStyle(el);
    function corner(v) {
      var p = v.split(' '), rx = p[0], ry = p[1] || p[0];
      function px(s, ref) { return s.indexOf('%') > 0 ? parseFloat(s) / 100 * ref : parseFloat(s) || 0; }
      return [px(rx, W), px(ry, H)];
    }
    var c = [corner(cs.borderTopLeftRadius), corner(cs.borderTopRightRadius),
             corner(cs.borderBottomRightRadius), corner(cs.borderBottomLeftRadius)];
    // CSS scales radii down when they overlap
    var f = Math.min(1,
      W / ((c[0][0] + c[1][0]) || 1), W / ((c[3][0] + c[2][0]) || 1),
      H / ((c[0][1] + c[3][1]) || 1), H / ((c[1][1] + c[2][1]) || 1));
    c.forEach(function (r) { r[0] *= f; r[1] *= f; });

    function inside(x, y) {
      if (x < 0 || y < 0 || x > W || y > H) return false;
      var r, cx, cy;
      if (x < c[0][0] && y < c[0][1]) { r = c[0]; cx = r[0]; cy = r[1]; }
      else if (x > W - c[1][0] && y < c[1][1]) { r = c[1]; cx = W - r[0]; cy = r[1]; }
      else if (x > W - c[2][0] && y > H - c[2][1]) { r = c[2]; cx = W - r[0]; cy = H - r[1]; }
      else if (x < c[3][0] && y > H - c[3][1]) { r = c[3]; cx = r[0]; cy = H - r[1]; }
      else return true;
      var dx = (x - cx) / r[0], dy = (y - cy) / r[1];
      return dx * dx + dy * dy <= 1;
    }
    return { inside: inside, radii: c };
  }

  // rounded rect with elliptical per-corner radii, shrunk/grown by `ins`
  // (manual path instead of ctx.roundRect for older browsers)
  function roundRect(c, x, y, w, h, radii, ins) {
    var r = radii.map(function (q) {
      return [Math.max(0, Math.min(w / 2, q[0] - ins)), Math.max(0, Math.min(h / 2, q[1] - ins))];
    });
    var K = 0.5523; // bezier circle constant
    c.moveTo(x + r[0][0], y);
    c.lineTo(x + w - r[1][0], y);
    c.bezierCurveTo(x + w - r[1][0] * (1 - K), y, x + w, y + r[1][1] * (1 - K), x + w, y + r[1][1]);
    c.lineTo(x + w, y + h - r[2][1]);
    c.bezierCurveTo(x + w, y + h - r[2][1] * (1 - K), x + w - r[2][0] * (1 - K), y + h, x + w - r[2][0], y + h);
    c.lineTo(x + r[3][0], y + h);
    c.bezierCurveTo(x + r[3][0] * (1 - K), y + h, x, y + h - r[3][1] * (1 - K), x, y + h - r[3][1]);
    c.lineTo(x, y + r[0][1]);
    c.bezierCurveTo(x, y + r[0][1] * (1 - K), x + r[0][0] * (1 - K), y, x + r[0][0], y);
    c.closePath();
  }

  // ---------------------------------------------------------------------------
  // Shared device motion (one set of listeners for all instances)
  // ---------------------------------------------------------------------------
  var D2R = Math.PI / 180;
  var motion = {
    has: false,           // got an orientation reading
    gx: 0, gy: 0,         // gravity in screen space (x right, y down), -1..1
    ax: 0, ay: 0,         // linear acceleration in screen space, m/s²
    shake: 0,             // 0..1, how hard the device is being shaken
    listening: false,
    subs: []
  };

  function screenAngle() {
    return (screen.orientation && screen.orientation.angle) || window.orientation || 0;
  }
  // device portrait axes (x right, y up) → current screen axes (x right, y down)
  function toScreen(x, y) {
    var px = x, py = -y, a = screenAngle() * D2R, c = Math.cos(a), s = Math.sin(a);
    return [px * c - py * s, px * s + py * c];
  }
  function onOrientation(e) {
    if (e.beta == null || e.gamma == null) return;
    var b = e.beta * D2R, g = e.gamma * D2R;
    var v = toScreen(Math.cos(b) * Math.sin(g), -Math.sin(b));
    var changed = !motion.has || Math.abs(v[0] - motion.gx) + Math.abs(v[1] - motion.gy) > 0.01;
    motion.gx = v[0]; motion.gy = v[1]; motion.has = true;
    // sensors fire all the time; only wake the fur when something really changed
    if (changed) motion.subs.forEach(function (f) { f(); });
  }
  function onDeviceMotion(e) {
    var a = e.acceleration;
    if (!a || a.x == null) return;
    var v = toScreen(a.x, a.y);
    motion.ax = v[0]; motion.ay = v[1];
    var mag = Math.hypot(a.x, a.y, a.z || 0);
    motion.shake = Math.max(motion.shake * 0.9, Math.min(1, Math.max(0, (mag - 9) / 16)));
    if (mag > 0.4 || motion.shake > 0.01) motion.subs.forEach(function (f) { f(); });
  }
  function listenMotion() {
    if (motion.listening || typeof window === 'undefined') return;
    motion.listening = true;
    window.addEventListener('deviceorientation', onOrientation);
    window.addEventListener('devicemotion', onDeviceMotion);
  }
  function needsPermission() {
    return typeof DeviceMotionEvent !== 'undefined' &&
      typeof DeviceMotionEvent.requestPermission === 'function';
  }
  // iOS asks the user once. Must be called from a tap/click.
  function requestMotion() {
    if (!needsPermission()) { listenMotion(); return Promise.resolve(true); }
    var asks = [DeviceMotionEvent.requestPermission()];
    if (typeof DeviceOrientationEvent !== 'undefined' &&
        typeof DeviceOrientationEvent.requestPermission === 'function') {
      asks.push(DeviceOrientationEvent.requestPermission());
    }
    return Promise.all(asks).then(function (r) {
      var ok = r.every(function (x) { return x === 'granted'; });
      if (ok) listenMotion();
      return ok;
    }, function () { return false; });
  }

  // ---------------------------------------------------------------------------
  // Browser window movement (desktop): poll window.screenX/Y, feed velocity
  // changes to all instances. Runs only while some instance wants it.
  // ---------------------------------------------------------------------------
  var win = { subs: [], timer: 0, x: 0, y: 0, vx: 0, vy: 0, t: 0 };
  function pollWindow() {
    if (document.hidden) return;
    var now = performance.now(), x = window.screenX, y = window.screenY;
    var dt = Math.max(0.016, (now - win.t) / 1000);
    var vx = (x - win.x) / dt, vy = (y - win.y) / dt;
    var dvx = vx - win.vx, dvy = vy - win.vy;          // ≈ acceleration × dt, px/s
    win.x = x; win.y = y; win.vx = vx; win.vy = vy; win.t = now;
    if (Math.abs(dvx) + Math.abs(dvy) > 30) {
      win.subs.forEach(function (f) { f(dvx, dvy); });
    }
  }
  function subscribeWindow(f) {
    win.subs.push(f);
    if (!win.timer && typeof window !== 'undefined' && 'screenX' in window) {
      win.x = window.screenX; win.y = window.screenY; win.vx = win.vy = 0;
      win.t = performance.now();
      win.timer = setInterval(pollWindow, 33);
    }
  }
  function unsubscribeWindow(f) {
    win.subs = win.subs.filter(function (g) { return g !== f; });
    if (!win.subs.length && win.timer) { clearInterval(win.timer); win.timer = 0; }
  }

  var reduceMQ = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;

  function iFur(el, options) {
    var o = Object.assign({}, DEFAULTS, options);
    var canvas = document.createElement('canvas');
    var ctx = canvas.getContext('2d');
    var dpr = 1, W = 0, H = 0, P = 0, gw = 0, gh = 0;
    var bend, vel, rest, hairs, tones = [], raf = 0;
    var under = document.createElement('canvas'); // soft undercoat, prerendered
    var skinC = document.createElement('canvas');  // bare skin with follicles, for growing
    var growStart = -1, growT = 1;                 // growT: 0 = bare skin … 1 = full fur
    var pointer = null;
    var Fx = 0, Fy = 0;              // smoothed gravity force on the hair
    var kickX = 0, kickY = 0;        // pending inertia kick (window movement)
    var winShake = 0;                // 0..1, how hard the window is being shaken
    var motionGranted = false;

    if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
    el.insertBefore(canvas, el.firstChild);

    // 'none' | 'gentle' | 'static', depending on the OS setting + option
    function reduced() {
      if (o.reducedMotion === 'ignore' || !reduceMQ || !reduceMQ.matches) return 'none';
      return o.reducedMotion === 'static' ? 'static' : 'gentle';
    }
    function useMotion() { return o.motion && reduced() === 'none'; }

    function buildTones() {
      var c = hexToRgb(o.color);
      tones = [];
      for (var i = 0; i < 6; i++) {
        var f = 0.5 + i * 0.16; // dark undercoat … light tips
        tones.push('rgb(' + c.map(function (v) {
          return Math.min(255, Math.round(v * f + (f > 1 ? (f - 1) * 60 : 0)));
        }).join(',') + ')');
      }
    }

    function build() {
      W = el.clientWidth; H = el.clientHeight;
      P = Math.ceil(o.length * 1.3 + 4);                 // room for overhanging hair
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.style.cssText = 'position:absolute;pointer-events:none;' +
        'left:' + -P + 'px;top:' + -P + 'px;width:' + (W + 2 * P) + 'px;height:' + (H + 2 * P) + 'px;';
      canvas.width = Math.round((W + 2 * P) * dpr);
      canvas.height = Math.round((H + 2 * P) * dpr);
      gw = Math.ceil((W + 2 * P) / CELL) + 1;
      gh = Math.ceil((H + 2 * P) / CELL) + 1;
      bend = new Float32Array(gw * gh * 2);
      vel = new Float32Array(gw * gh * 2);
      rest = new Float32Array(gw * gh * 2);
      // start already settled under gravity (no droop animation on load)
      var G0 = gravityTarget(); Fx = G0[0]; Fy = G0[1];
      for (var q = 0; q < bend.length; q += 2) { bend[q] = Fx; bend[q + 1] = Fy; }

      var shape = shapeOf(el, W, H), inside = shape.inside;

      // undercoat: the shape filled with the darkest tone, slightly inset and
      // feathered (stacked translucent layers – works in every browser, no
      // canvas filter needed) so there is no hard edge under the overhanging hair
      under.width = canvas.width; under.height = canvas.height;
      var u = under.getContext('2d');
      u.setTransform(dpr, 0, 0, dpr, P * dpr, P * dpr);
      u.fillStyle = tones[0];
      var layers = 6;
      for (var l = 0; l < layers; l++) {
        var ins = o.length * (-0.15 + 0.6 * l / (layers - 1)); // outside → inside
        u.globalAlpha = l === layers - 1 ? 1 : 0.22;
        u.beginPath();
        roundRect(u, ins, ins, W - 2 * ins, H - 2 * ins, shape.radii, ins);
        u.fill();
      }
      u.globalAlpha = 1;
      var skinShape = shape;
      var probe = o.length * 0.9, dirs = [];
      for (var d = 0; d < 12; d++) dirs.push([Math.cos(d * Math.PI / 6), Math.sin(d * Math.PI / 6)]);

      // hair roots on a jittered grid, only inside the shape
      hairs = [];
      var s = o.spacing, i = 0, a0 = o.angle * Math.PI / 180;
      var view = o.view;
      if (view === 'top') s *= 0.8; // standing hair covers less, so grow more of it
      var swirl = view === 'hanging' ? o.swirl * 0.7 : o.swirl;
      for (var y = 0; y <= H; y += s) {
        for (var x = 0; x <= W; x += s) {
          i++;
          var px = x + (rand(i) - 0.5) * s * 1.6;
          var py = y + (rand(i + 7.3) - 0.5) * s * 1.6;
          if (!inside(px, py)) continue;
          // grain: base angle + slow swirl field + per-hair jitter
          var a = a0 + swirl * (Math.sin(px * 0.013 + Math.cos(py * 0.011) * 2) +
                  Math.sin(py * 0.021 - px * 0.007)) + (rand(i + 3.1) - 0.5) * 0.35;
          // seen from above, standing hair leans in all directions
          if (view === 'top') a += (rand(i + 4.4) - 0.5) * 2.0;
          if (view === 'hanging') a += (rand(i + 4.4) - 0.5) * 0.5;
          var gx = Math.cos(a), gy = Math.sin(a);
          // near the edge: hair turns outward and pokes over the rim
          var ox = 0, oy = 0, out = 0;
          for (var k = 0; k < 12; k++) {
            if (!inside(px + dirs[k][0] * probe, py + dirs[k][1] * probe)) {
              ox += dirs[k][0]; oy += dirs[k][1]; out++;
            }
          }
          var edge = 0;
          if (out) {
            var om = Math.hypot(ox, oy) || 1, w = Math.min(1, out / 5) * o.overhang;
            gx += ox / om * w * 0.9; gy += oy / om * w * 0.9;
            var gm = Math.hypot(gx, gy) || 1; gx /= gm; gy /= gm;
            edge = w;
          }
          // lean: how far the hair lies over by itself (1 = flat on the skin)
          var lean = view === 'top' ? 0.22 + rand(i + 2.2) * 0.12 + edge * 0.9
                   : view === 'hanging' ? 0.55 + edge * 0.5 : 1;
          hairs.push({
            x: px, y: py, gx: gx, gy: gy, lean: lean,
            len: o.length * (0.7 + rand(i + 1.7) * 0.5) * (1 + edge * 0.25),
            tone: Math.min(5, Math.floor(rand(i + 9.9) * 5.2 + (py / (H || 1)) * 0.4)),
            curl: (rand(i + 5.5) - 0.5) * (0.5 + edge * 0.6)
          });
        }
      }
      // sort by tone so each tone is one path (fast), dark first
      hairs.sort(function (a, b) { return a.tone - b.tone; });

      // bare skin: the shape in skin color, a little mottled, with a tiny
      // darker follicle at every hair root
      skinC.width = canvas.width; skinC.height = canvas.height;
      var sk = skinC.getContext('2d'), sc = hexToRgb(o.skin);
      sk.setTransform(dpr, 0, 0, dpr, P * dpr, P * dpr);
      sk.beginPath(); roundRect(sk, 0, 0, W, H, skinShape.radii, 0);
      sk.fillStyle = o.skin; sk.fill();
      sk.save(); sk.clip();
      for (var b = 0; b < 40; b++) {                      // soft blotches
        var bxp = rand(b + 50) * W, byp = rand(b + 80) * H, br = (0.08 + rand(b + 20) * 0.18) * Math.max(W, H);
        var grd = sk.createRadialGradient(bxp, byp, 0, bxp, byp, br);
        var dk = rand(b + 9) > 0.5 ? 1.06 : 0.92;
        grd.addColorStop(0, 'rgba(' + sc.map(function (v) { return Math.min(255, Math.round(v * dk)); }).join(',') + ',0.35)');
        grd.addColorStop(1, 'rgba(' + sc.join(',') + ',0)');
        sk.fillStyle = grd; sk.fillRect(bxp - br, byp - br, br * 2, br * 2);
      }
      sk.restore();
      sk.fillStyle = 'rgba(' + sc.map(function (v) { return Math.round(v * 0.62); }).join(',') + ',0.55)';
      sk.beginPath();
      for (var f = 0; f < hairs.length; f++) {
        sk.moveTo(hairs[f].x + 0.55, hairs[f].y);
        sk.arc(hairs[f].x, hairs[f].y, 0.55, 0, Math.PI * 2);
      }
      sk.fill();

      // each hair starts growing a little later than its neighbours (patchy, natural)
      for (var g = 0; g < hairs.length; g++) {
        var hh = hairs[g];
        hh.delay = 0.35 * (0.6 * rand(g + 33.3) +
          0.4 * (0.5 + 0.25 * Math.sin(hh.x * 0.02 + hh.y * 0.013) + 0.25 * Math.sin(hh.y * 0.027 - hh.x * 0.009)));
      }
      wake();
    }

    // grid index for element-local coordinates (grid covers the overhang too)
    function idx(x, y) {
      var cx = Math.max(0, Math.min(gw - 1, Math.round((x + P) / CELL)));
      var cy = Math.max(0, Math.min(gh - 1, Math.round((y + P) / CELL)));
      return (cy * gw + cx) * 2;
    }

    function brush(x, y, dx, dy) {
      if (reduced() === 'static') return;
      var d = Math.hypot(dx, dy);
      if (d < 0.3) return;
      var nx = dx / d, ny = dy / d, sp = Math.min(1, d / 14) * o.strength;
      var R = o.radius, gx = x + P, gy = y + P;
      var c0 = Math.floor((gx - R) / CELL), c1 = Math.ceil((gx + R) / CELL);
      var r0 = Math.floor((gy - R) / CELL), r1 = Math.ceil((gy + R) / CELL);
      for (var cy = Math.max(0, r0); cy <= Math.min(gh - 1, r1); cy++) {
        for (var cx = Math.max(0, c0); cx <= Math.min(gw - 1, c1); cx++) {
          var f = 1 - Math.hypot(cx * CELL - gx, cy * CELL - gy) / R;
          if (f <= 0) continue;
          f = f * f * sp;
          var k = (cy * gw + cx) * 2;
          // pull the hair toward the stroke direction
          bend[k] += (nx * 1.1 - bend[k]) * f * 0.6;
          bend[k + 1] += (ny * 1.1 - bend[k + 1]) * f * 0.6;
          if (!calm()) {
            vel[k] += nx * f * 0.25;
            vel[k + 1] += ny * f * 0.25;
          }
          // fur remembers how it was combed; seen from above, pressed-down
          // hair stays down and only slowly stands up again
          if (o.view === 'top') {
            // seen from above: hair stays exactly where the finger left it
            rest[k] = bend[k] - Fx; rest[k + 1] = bend[k + 1] - Fy;
          } else {
            rest[k] += (bend[k] * 0.6 - rest[k]) * f * o.memory;
            rest[k + 1] += (bend[k + 1] * 0.6 - rest[k + 1]) * f * o.memory;
          }
        }
      }
      wake();
    }

    // gravity in screen space: real device tilt if available, else a default
    function gravityTarget() {
      var mode = reduced(), gx = 0, gy = o.view === 'hanging' ? 1 : 0;
      if (mode === 'static') return [0, 0];
      if (useMotion() && motion.has) { gx = motion.gx; gy = motion.gy; }
      var w = o.view === 'hanging' ? 1.4 : o.view === 'top' ? 0.7 : 0.3;
      return [gx * w * o.gravity, gy * w * o.gravity];
    }

    // no springy wobble: reduced motion, or fur seen from above (standing
    // hair that was pressed down doesn't bounce, it just slowly rises)
    function calm() { return reduced() !== 'none' || o.view === 'top'; }

    function step() {
      var energy = 0, k = o.stiffness, dmp = o.damping, i, n = bend.length;
      var mode = reduced(), moving = useMotion();
      var G = gravityTarget();
      Fx += (G[0] - Fx) * 0.12; Fy += (G[1] - Fy) * 0.12;
      energy += Math.abs(G[0] - Fx) + Math.abs(G[1] - Fy);

      // inertia from device movement + window movement: the hair lags behind
      var sx = 0, sy = 0, shake = 0, winOK = o.windowMotion && mode === 'none';
      if (moving) {
        sx -= motion.ax * 0.012 * o.sway; sy -= motion.ay * 0.012 * o.sway;
        if (o.shake) shake = motion.shake;
      }
      if (winOK) {
        sx += kickX; sy += kickY;
        if (o.shake) shake = Math.max(shake, winShake);
      }
      kickX = kickY = 0;
      winShake *= 0.9;
      if (moving) motion.shake *= 0.97;

      if (calm()) {
        // glide to the target, no overshoot, no wobble
        var maxStep = 0, rate = mode !== 'none' ? 0.15 : 0.1, relax = o.view === 'top' ? 0.9998 : 0.9995; // top: rises again over about a minute
        for (i = 0; i < n; i += 2) {
          vel[i] = vel[i + 1] = 0;
          if (shake > 0) { // tousled fur seen from above
            rest[i] = Math.max(-1, Math.min(1, rest[i] + (Math.random() - 0.5) * shake * 0.35));
            rest[i + 1] = Math.max(-1, Math.min(1, rest[i + 1] + (Math.random() - 0.5) * shake * 0.35));
          }
          bend[i] += sx * 0.6; bend[i + 1] += sy * 0.6;    // brief lean, then back
          var tx = rest[i] + Fx - bend[i], ty = rest[i + 1] + Fy - bend[i + 1];
          bend[i] += tx * rate; bend[i + 1] += ty * rate;
          rest[i] *= relax; rest[i + 1] *= relax;
          maxStep = Math.max(maxStep, Math.abs(tx * rate), Math.abs(ty * rate));
        }
        // stop rendering once no hair visibly moves anymore (saves CPU)
        return (maxStep > 0.004 ? 1 : 0) + energy + shake;
      }

      for (i = 0; i < n; i += 2) {
        var vx = vel[i] + (rest[i] + Fx - bend[i]) * k + sx;
        var vy = vel[i + 1] + (rest[i + 1] + Fy - bend[i + 1]) * k + sy;
        if (shake > 0) {
          // shaking tousles the fur: random kicks, and it stays messy for a while
          var rx = (Math.random() - 0.5) * shake, ry = (Math.random() - 0.5) * shake;
          vx += rx * 0.5; vy += ry * 0.5;
          rest[i] = Math.max(-1.2, Math.min(1.2, rest[i] + rx * 0.25));
          rest[i + 1] = Math.max(-1.2, Math.min(1.2, rest[i + 1] + ry * 0.25));
        }
        vel[i] = vx * dmp; vel[i + 1] = vy * dmp;
        bend[i] += vel[i]; bend[i + 1] += vel[i + 1];
        rest[i] *= 0.9995; rest[i + 1] *= 0.9995; // combed fur relaxes very slowly
        energy += Math.abs(vel[i]) + Math.abs(vel[i + 1]);
      }
      return energy + shake;
    }

    function draw() {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      var growing = growT < 1;
      if (growing) {
        // skin color fades into the fur color while the hair grows
        ctx.globalAlpha = smooth(0, 0.75, growT);
        ctx.drawImage(under, 0, 0);
        ctx.globalAlpha = 1 - smooth(0.1, 1, growT);
        ctx.drawImage(skinC, 0, 0);
        ctx.globalAlpha = 1;
      } else {
        ctx.drawImage(under, 0, 0);
      }
      ctx.setTransform(dpr, 0, 0, dpr, P * dpr, P * dpr);
      ctx.lineCap = 'round';
      ctx.lineWidth = o.width;
      var t = -1, top = o.view === 'top';
      for (var i = 0; i < hairs.length; i++) {
        var h = hairs[i];
        if (h.tone !== t) {
          if (t >= 0) ctx.stroke();
          t = h.tone;
          ctx.strokeStyle = tones[t];
          ctx.beginPath();
        }
        var k = idx(h.x + h.gx * h.len * 0.6, h.y + h.gy * h.len * 0.6); // sample near the tip
        var bx = bend[k], by = bend[k + 1];
        // tip follows own lean + bend (stroke, gravity, motion)
        var dx = h.gx * h.lean + bx, dy = h.gy * h.lean + by;
        var m = Math.hypot(dx, dy) || 1;
        var L = top
          ? h.len * (0.16 + 0.84 * Math.pow(Math.min(1, m), 1.6)) // standing hair looks short
          : h.len * (1 - Math.min(0.35, Math.hypot(bx, by) * 0.15)); // bent hair lies flatter
        if (growing) {
          var gp = Math.min(1, Math.max(0, (growT - h.delay) / 0.65));
          L *= gp * (1.6 - 0.6 * gp);                       // steady growth, slowing slightly at the end
          if (L < 0.3) continue;
        }
        var ux = dx / m, uy = dy / m;
        var tx = h.x + ux * L, ty = h.y + uy * L;
        var mx = h.gx + ux, my = h.gy + uy, mm = Math.hypot(mx, my) || 1; // curve leaves the root along the grain
        mx /= mm; my /= mm;
        var cx = h.x + mx * L * 0.45 - my * h.curl * L * 0.3;
        var cy = h.y + my * L * 0.45 + mx * h.curl * L * 0.3;
        ctx.moveTo(h.x, h.y);
        ctx.quadraticCurveTo(cx, cy, tx, ty);
      }
      if (t >= 0) ctx.stroke();
    }

    function frame(now) {
      raf = 0;
      var e = step();
      if (growT < 1) {
        if (growStart < 0) growStart = now;
        growT = Math.min(1, (now - growStart) / Math.max(1, o.growDuration));
        if (growT < 1) e += 1;
      }
      draw();
      if (e > 0.02 || pointer) raf = requestAnimationFrame(frame);
      // otherwise: nothing moves → no CPU use until the next stroke
    }

    function startGrow() {
      // reduced motion: skip the animation, show the finished fur
      if (reduced() !== 'none') { growT = 1; wake(); return; }
      growStart = -1; growT = 0; wake();
    }

    function wake() {
      if (!raf) raf = requestAnimationFrame(frame);
    }

    // device motion: wake up when the phone moves
    function onMotion() { if (useMotion()) wake(); }
    motion.subs.push(onMotion);
    function onTapForPermission() {
      if (motionGranted || !useMotion()) return;
      requestMotion().then(function (ok) { motionGranted = ok; });
    }
    if (o.motion) {
      if (needsPermission()) el.addEventListener('click', onTapForPermission);
      else listenMotion();
    }
    // browser window moved: velocity change → inertia kick; hard back-and-forth → shake
    function onWindow(dvx, dvy) {
      if (!o.windowMotion || reduced() !== 'none') return;
      kickX += -dvx * 0.0005 * o.sway; kickY += -dvy * 0.0005 * o.sway;
      var hard = Math.hypot(dvx, dvy);
      winShake = Math.max(winShake, Math.min(1, Math.max(0, (hard - 1500) / 4000)));
      wake();
    }
    subscribeWindow(onWindow);
    function onReduceChange() { wake(); }
    if (reduceMQ && reduceMQ.addEventListener) reduceMQ.addEventListener('change', onReduceChange);

    // listen on window so the overhanging hair outside the element reacts too
    function onMove(ev) {
      var r = el.getBoundingClientRect();
      var x = ev.clientX - r.left, y = ev.clientY - r.top;
      var R = o.radius;
      if (x < -P - R || y < -P - R || x > W + P + R || y > H + P + R) { pointer = null; return; }
      if (pointer) brush(x, y, x - pointer.x, y - pointer.y);
      pointer = { x: x, y: y };
    }
    function onLeave() { pointer = null; }

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onLeave);
    document.addEventListener('pointerleave', onLeave);
    var ro = new ResizeObserver(build);
    ro.observe(el);

    buildTones();
    build();
    if (o.grow) startGrow();

    return {
      set: function (opts) {
        Object.assign(o, opts);
        if (o.motion && !needsPermission()) listenMotion();
        buildTones();
        build();
      },
      grow: startGrow,  // replay the growing animation
      destroy: function () {
        cancelAnimationFrame(raf);
        ro.disconnect();
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onLeave);
        document.removeEventListener('pointerleave', onLeave);
        el.removeEventListener('click', onTapForPermission);
        if (reduceMQ && reduceMQ.removeEventListener) reduceMQ.removeEventListener('change', onReduceChange);
        motion.subs = motion.subs.filter(function (f) { return f !== onMotion; });
        unsubscribeWindow(onWindow);
        canvas.remove();
      }
    };
  }

  iFur.defaults = DEFAULTS;
  iFur.requestMotion = requestMotion;
  iFur.needsMotionPermission = needsPermission;
  if (typeof module === 'object' && module.exports) module.exports = iFur;
  else root.iFur = iFur;
})(typeof self !== 'undefined' ? self : this);

/*
 * MIT License
 *
 * Copyright (c) 2026 Nico Grienauer (https://grienauer.com)
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in
 * all copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */
