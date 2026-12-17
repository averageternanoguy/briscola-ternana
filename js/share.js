/*
 * Briscola Ternana - shareable story image (1080x1920 PNG) built client-side on a canvas.
 * window.BriscolaShare.render(opts) -> Promise<Blob>
 * window.BriscolaShare.share(blob, text) -> Promise<'shared'|'downloaded'|'cancelled'>
 * opts: { outcome: 'win'|'lose'|'draw', name, levelLabel, level, me, opp, portrait (url),
 *         table (url), logo (url), cards: [url, url, url] }
 */
(function () {
  'use strict';
  var W = 1080, H = 1920;
  var C = { green: '#2E7759', red: '#C53417', cream: '#FDFAF3', yellow: '#FFD129', ink: '#101010' };
  var RING = { facile: C.green, normale: C.yellow, inguastito: C.red };

  function load(src) {
    return new Promise(function (res, rej) {
      var im = new Image();
      im.onload = function () { res(im); };
      im.onerror = function () { rej(new Error('img ' + src)); };
      im.src = src;
    });
  }

  function rrect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  // Shrink font until text fits maxW
  function fit(ctx, text, font, size, maxW) {
    do { ctx.font = font.replace('{s}', size); size -= 4; } while (ctx.measureText(text).width > maxW && size > 20);
    return size + 4;
  }

  function shadowed(ctx, fn, sx, sy, blur, color) {
    ctx.save(); ctx.shadowOffsetX = sx; ctx.shadowOffsetY = sy; ctx.shadowBlur = blur; ctx.shadowColor = color; fn(); ctx.restore();
  }

  function render(o) {
    var fontsReady = document.fonts ? Promise.all([
      document.fonts.load('100px Anton'), document.fonts.load('800 40px Inter'), document.fonts.load('700 40px Inter')
    ]).catch(function () {}) : Promise.resolve();
    var imgs = [o.table, o.portrait, o.logo, o.title].concat(o.cards || []).map(function (s) { return load(s).catch(function () { return null; }); });
    return Promise.all([fontsReady].concat(imgs)).then(function (r) {
      var table = r[1], portrait = r[2], logo = r[3], title = r[4], cards = r.slice(5);
      var cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      var ctx = cv.getContext('2d');

      // background: tablecloth + warm vignette
      if (table) ctx.drawImage(table, 0, 0, W, H); else { ctx.fillStyle = '#b8352a'; ctx.fillRect(0, 0, W, H); }
      var g = ctx.createRadialGradient(W / 2, H * 0.45, 200, W / 2, H * 0.5, 1250);
      g.addColorStop(0, 'rgba(16,8,5,0.30)'); g.addColorStop(1, 'rgba(16,8,5,0.82)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

      // card fan behind the portrait
      var cy = 840;
      ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
      var angles = cards.length === 4 ? [-33, -11, 11, 33] : [-24, 0, 24];
      cards.forEach(function (im, i) {
        if (!im) return;
        ctx.save(); ctx.translate(W / 2, cy + 120); ctx.rotate(angles[i] * Math.PI / 180);
        var cw = 270, ch = cw * 1049 / 664;
        shadowed(ctx, function () { ctx.drawImage(im, -cw / 2, -ch - 110, cw, ch); }, 10, 16, 26, 'rgba(30,5,2,.5)');
        ctx.restore();
      });

      // portrait with ring
      var R = 230, ring = RING[o.level] || C.green;
      shadowed(ctx, function () {
        ctx.beginPath(); ctx.arc(W / 2, cy, R + 26, 0, Math.PI * 2); ctx.fillStyle = ring; ctx.fill();
      }, 10, 20, 40, 'rgba(0,0,0,.55)');
      ctx.beginPath(); ctx.arc(W / 2, cy, R + 12, 0, Math.PI * 2); ctx.fillStyle = C.cream; ctx.fill();
      if (portrait) {
        ctx.save(); ctx.beginPath(); ctx.arc(W / 2, cy, R, 0, Math.PI * 2); ctx.clip();
        ctx.drawImage(portrait, W / 2 - R, cy - R, R * 2, R * 2); ctx.restore();
      }
      // level badge on the ring
      ctx.font = '800 34px Inter';
      var lbl = o.levelLabel.toUpperCase();
      var bw = ctx.measureText(lbl).width + 60;
      shadowed(ctx, function () { rrect(ctx, W / 2 - bw / 2, cy + R - 6, bw, 64, 32); ctx.fillStyle = ring; ctx.fill(); }, 4, 8, 16, 'rgba(0,0,0,.4)');
      ctx.fillStyle = o.level === 'normale' ? C.ink : C.cream;
      if ('letterSpacing' in ctx) ctx.letterSpacing = '4px';
      ctx.fillText(lbl, W / 2 + 2, cy + R + 38);
      if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';

      // title logo (same artwork as the home screen), over the top of the fan
      if (title) {
        var tw = 880, th = tw * title.height / title.width;
        ctx.drawImage(title, W / 2 - tw / 2, 40, tw, th);
      } else {
      ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
      ctx.font = '170px Anton';
      ctx.fillStyle = C.ink; ctx.fillText('BRISCOLA', W / 2 + 7, 300 + 9);
      shadowed(ctx, function () { ctx.fillStyle = C.cream; ctx.fillText('BRISCOLA', W / 2, 300); }, 0, 14, 30, 'rgba(0,0,0,.45)');
      // red ribbon "TERNANA"
      ctx.save(); ctx.translate(W / 2, 372); ctx.rotate(-3 * Math.PI / 180);
      var rw = 520, rh = 96;
      ctx.fillStyle = C.green; ctx.fillRect(-rw / 2, -rh / 2 + 10, rw, rh);
      shadowed(ctx, function () {
        ctx.beginPath();
        ctx.moveTo(-rw / 2, -rh / 2); ctx.lineTo(rw / 2, -rh / 2); ctx.lineTo(rw / 2 - 22, 0); ctx.lineTo(rw / 2, rh / 2);
        ctx.lineTo(-rw / 2, rh / 2); ctx.lineTo(-rw / 2 + 22, 0); ctx.closePath();
        ctx.fillStyle = C.red; ctx.fill();
      }, 6, 12, 20, 'rgba(0,0,0,.45)');
      ctx.font = '74px Anton'; ctx.fillStyle = C.cream;
      if ('letterSpacing' in ctx) { ctx.letterSpacing = '16px'; ctx.fillText('TERNANA', 8, 27); ctx.letterSpacing = '0px'; }
      else ctx.fillText('T E R N A N A', 0, 27);
      ctx.restore();

      }

      // text panel
      var py = 1190, ph = 520;
      shadowed(ctx, function () { rrect(ctx, 70, py, W - 140, ph, 48); ctx.fillStyle = 'rgba(18,14,12,.80)'; ctx.fill(); }, 8, 16, 36, 'rgba(0,0,0,.45)');
      ctx.strokeStyle = 'rgba(253,250,243,.14)'; ctx.lineWidth = 2; rrect(ctx, 70, py, W - 140, ph, 48); ctx.stroke();

      var l1, l2, l3;
      if (o.outcome === 'win') { l1 = 'HO BATTUTO'; l2 = o.name.toUpperCase(); l3 = 'a ' + o.levelLabel; }
      else if (o.outcome === 'lose') { l1 = o.name.toUpperCase(); l2 = 'MI HA BATTUTO…'; l3 = 'a ' + o.levelLabel; }
      else { l1 = 'PATTA CON'; l2 = o.name.toUpperCase(); l3 = 'a ' + o.levelLabel; }
      ctx.textAlign = 'center';
      var s1 = fit(ctx, l1, '{s}px Anton', 76, W - 240);
      ctx.font = s1 + 'px Anton'; ctx.fillStyle = o.outcome === 'win' ? C.yellow : C.cream;
      ctx.fillText(l1, W / 2, py + 110);
      var s2 = fit(ctx, l2, '{s}px Anton', 112, W - 220);
      ctx.font = s2 + 'px Anton'; ctx.fillStyle = o.outcome === 'lose' ? C.yellow : C.cream;
      ctx.fillText(l2, W / 2, py + 110 + s2 + 6);
      ctx.font = '700 40px Inter'; ctx.fillStyle = 'rgba(253,250,243,.78)';
      ctx.fillText(l3, W / 2, py + 300);

      // score
      ctx.font = '150px Anton'; ctx.fillStyle = C.cream;
      var sc = o.me + ' a ' + o.opp;
      ctx.font = '150px Anton';
      var mew = ctx.measureText(String(o.me)).width, aw = ctx.measureText(' a ').width + 40;
      var tot = ctx.measureText(sc).width + 40, sx = W / 2 - tot / 2;
      ctx.textAlign = 'left';
      ctx.fillStyle = o.outcome === 'lose' ? C.cream : C.yellow; ctx.fillText(String(o.me), sx, py + 470);
      ctx.font = '70px Anton'; ctx.fillStyle = 'rgba(253,250,243,.55)';
      var aw2 = ctx.measureText('a').width; ctx.fillText('a', sx + mew + aw / 2 - aw2 / 2, py + 460);
      ctx.font = '150px Anton'; ctx.fillStyle = o.outcome === 'lose' ? C.yellow : C.cream;
      ctx.fillText(String(o.opp), sx + mew + aw, py + 470);
      ctx.textAlign = 'center';

      // footer logo
      if (logo) {
        var lw = 440, lh = lw * logo.height / logo.width;
        shadowed(ctx, function () { ctx.drawImage(logo, W / 2 - lw / 2, H - 150, lw, lh); }, 0, 4, 12, 'rgba(0,0,0,.6)');
      }
      ctx.font = '700 30px Inter'; ctx.fillStyle = 'rgba(253,250,243,.8)';
      ctx.fillText('@averageternanoguy', W / 2, H - 50);

      return new Promise(function (res) { cv.toBlob(function (b) { res(b); }, 'image/png'); });
    });
  }

  function download(blob, name) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a'); a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }

  function share(blob, text) {
    var name = 'briscola-ternana.png';
    var file = null;
    try { file = new File([blob], name, { type: 'image/png' }); } catch (e) { file = null; }
    if (file && navigator.canShare && navigator.canShare({ files: [file] }) && navigator.share) {
      return navigator.share({ files: [file], text: text, title: 'Briscola Ternana' })
        .then(function () { return 'shared'; })
        .catch(function (e) { return e && e.name === 'AbortError' ? 'cancelled' : (download(blob, name), 'downloaded'); });
    }
    download(blob, name);
    return Promise.resolve('downloaded');
  }

  window.BriscolaShare = { render: render, share: share };
})();
