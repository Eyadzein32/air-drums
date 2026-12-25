// Work the menus with your hands: point, hold still on a button, and it presses.
const Air = (() => {
  const el = document.getElementById('air'), hint = document.getElementById('airHint'), NEAR = 34, SLOW = ['mQuit', 'del', 'leave', 'reCam'];
  let x = 0, y = 0, on = false, who = -1, tgt = null, held = 0, last = 0, from = null, moved = false, scr = '', since = 0, mouse = -1e9, wait = null, drag = null, pinchWas = false, corner = 0, count = 0, seen = 0;
  const rows = () => [...document.querySelectorAll('.screen:not([hidden]) button, .screen:not([hidden]) input[type=range]')].filter(e => !e.disabled && e.offsetParent !== null);
  const gap = (r, px, py) => Math.hypot(Math.max(r.left - px, 0, px - r.right), Math.max(r.top - py, 0, py - r.bottom));
  function aim(px, py) {
    let best = null, bd = NEAR;
    for (const e of rows()) {
      const r = e.getBoundingClientRect(); if (!r.width) continue;
      const box = e.closest('#rows,#lrows'); if (box) { const b = box.getBoundingClientRect(); if (r.bottom < b.top + 8 || r.top > b.bottom - 8) continue; }
      let d = gap(r, px, py); if (e === tgt) d -= 12;                       // stay on the button you are already on
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }
  // Pointing at the top or bottom edge of a list that has more in it scrolls it.
  function scroll(px, py, dt) {
    for (const b of document.querySelectorAll('.screen:not([hidden]) #rows, .screen:not([hidden]) #lrows, .screen:not([hidden]) .card')) {
      if (b.scrollHeight <= b.clientHeight + 4) continue; const r = b.getBoundingClientRect(); if (px < r.left - 20 || px > r.right + 20) continue; const foot = b.querySelector('#sActs'), bot = foot && foot.offsetParent ? foot.getBoundingClientRect().top : r.bottom; if (py > bot) continue;   // the fixed row of buttons never scrolls
      const z = Math.min(90, r.height * .18), up = r.top + z - py, dn = py - (bot - z), k = Math.min(1, Math.max(up, dn) / z); if (k <= 0) continue;
      const was = b.scrollTop; b.scrollTop += (up > dn ? -1 : 1) * (150 + 650 * k) * dt; if (Math.abs(b.scrollTop - was) > .2) return true;
    }
    return false;
  }
  function mark(e) { if (tgt === e) return; if (tgt) tgt.classList.remove('aired'); tgt = e; held = 0; if (e) e.classList.add('aired'); }
  function press(e) {
    count++; el.classList.remove('hit'); void el.offsetWidth; el.classList.add('hit'); held = 0; wait = e; AudioKit.init().then(() => { vols(); AudioKit.hit('chick', .35); });
    if (e.type === 'range') { drag = { e, y }; return; }
    if (e.id === 'add') { tip2(PHONE ? 'Tap the button with your finger to choose a file.' : 'Choosing a file needs the mouse.'); return; }
    e.click();
  }
  function tip2(t) { hint.textContent = t; hint.hidden = false; hint.dataset.until = performance.now() + 3500; }
  function hide() { on = false; el.hidden = true; mark(null); drag = null; who = -1; }
  addEventListener('mousemove', e => { if (Math.abs(e.movementX) + Math.abs(e.movementY) > 2) mouse = performance.now(); });

  // Hold a hand in the top right corner while playing to pause or leave.
  function cornerPause(hands, now, dt) {
    const a = W / H, up = hands.some(k => k.cx0 > a * .84 && k.cy0 < .22); corner = up ? corner + dt : 0;
    if (corner > .25) { el.hidden = false; el.style.transform = `translate(${W - 74}px,74px)`; el.style.setProperty('--p', Math.min(1, (corner - .25) / 1.1)); el.classList.add('pause'); } else if (!on) { el.hidden = true; el.classList.remove('pause'); }
    if (corner > 1.35) { corner = 0; el.hidden = true; el.classList.remove('pause'); pause(); }
  }
  function tick(now) {
    const dt = Math.min(.1, (now - last) / 1000 || 0); last = now;
    if (scr !== screen) { scr = screen; since = now; moved = false; from = null; mark(null); drag = null; wait = null; corner = 0; el.classList.remove('pause'); if (screen === 'play') hide(); }
    const menu = !['play', 'edit', 'calib'].includes(screen), hands = P.air === 'on' ? Track.tips() : [];
    const left = +hint.dataset.until - now; hint.hidden = !(left > 0 || (menu && P.air === 'on' && hands.length && count < 3 && now - mouse > 2500)); if (!(left > 0) && !hint.hidden) hint.textContent = 'Point with your hand and hold still on a button to press it';
    if (P.air !== 'on') return hide(); if (screen === 'play') return cornerPause(hands, now, dt); if (!menu || now - mouse < 2000) return hide();
    // the hand that is raised higher does the pointing; low, resting hands do nothing
    const a = W / H, up = hands.filter(k => k.cy0 < .84).sort((p, q) => p.cy0 - q.cy0); let k = up[0], cur = up.find(q => q.id === who); if (cur && k !== cur && cur.cy0 - k.cy0 < .12) k = cur; if (!k) { if (on && now - seen < 350) return; return hide(); } seen = now;     // ride out a moment of lost tracking
    const tx = Math.max(0, Math.min(W, (.5 + (k.cx0 / a - .5) * 1.4) * W)), ty = Math.max(0, Math.min(H, (.5 + (k.cy0 - .47) * 1.55) * H));
    if (!on || k.id !== who) { x = tx; y = ty; on = true; who = k.id; from = null; } const far = Math.hypot(tx - x, ty - y) / H, s = 1 - Math.pow(1 - Math.min(.55, .06 + far * 5), dt * 60); x += (tx - x) * s; y += (ty - y) * s;   // calm when still, quick when moving
    if (!from) from = [x, y]; if (Math.hypot(x - from[0], y - from[1]) > H * .035) moved = true;       // a hand that was already there must move first
    const f = document.activeElement; if (f && f !== document.body && !drag) f.blur();      // one highlight at a time
    el.hidden = false; el.style.transform = `translate(${x}px,${y}px)`;
    if (drag) { const r = drag.e.getBoundingClientRect(), e = drag.e; if (Math.abs(y - (r.top + r.height / 2)) > 60) { drag = null; e.dispatchEvent(new Event('change', { bubbles: true })); } else { e.value = +e.min + (e.max - e.min) * Math.max(0, Math.min(1, (x - r.left) / r.width)); e.dispatchEvent(new Event('input', { bubbles: true })); el.style.setProperty('--p', 1); return; } }
    const moving = scroll(x, y, dt), t = moving ? null : aim(x, y); mark(t); if (wait && t !== wait) wait = null;
    const pinch = !!(k.pts && k.pts.pinch), tap = pinch && !pinchWas; pinchWas = pinch;
    if (!t || wait || !moved || now - since < 450) { el.style.setProperty('--p', 0); return; }
    held += dt; const need = (+P.hold || .9) * (SLOW.includes(t.id) ? 1.8 : 1); el.style.setProperty('--p', Math.min(1, held / need)); if (held >= need || (tap && !SLOW.includes(t.id))) press(t);
  }
  return { tick };
})();
window.airReady = true;
