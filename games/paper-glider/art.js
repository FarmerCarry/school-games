/* Paper Glider (طائرة الفصل) — 60fps Canvas 2D Cartoon Renderer.
 * Cached { alpha: false } zone backdrops (created once, reused across restarts),
 * zero per-frame gradients, thick #1c2250 dark-ink cartoon outlines, 6 folded craft skins. */
(function () {
  'use strict';
  var PG = window.PG;
  var INK = '#1c2250';
  var zoneBgs = null;

  var BALLOON_COLS = ['#ff5964', '#ffd23f', '#45d4ff', '#9c6bff'];
  var BOOK_COLS = ['#ff5964', '#29a8ff', '#3ddc84', '#ffd23f', '#a66bff'];

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function drawStarShape(ctx, cx, cy, outerR, innerR, pts) {
    ctx.beginPath();
    for (var i = 0; i < pts * 2; i++) {
      var r = (i % 2 === 0) ? outerR : innerR;
      var a = (i * Math.PI) / pts - Math.PI * 0.5;
      var x = cx + Math.cos(a) * r;
      var y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  function buildZoneBg(zoneIdx) {
    var c = document.createElement('canvas');
    c.width = PG.W;
    c.height = PG.H;
    var g = c.getContext('2d', { alpha: false });
    var W = PG.W, H = PG.H, FY = PG.FLOOR_Y;

    if (zoneIdx === 0) {
      // ZONE 0: Sunny Classroom («الفصل المشمس»)
      var wall = g.createLinearGradient(0, 0, 0, FY);
      wall.addColorStop(0, '#fff7dc');
      wall.addColorStop(0.6, '#ffecbc');
      wall.addColorStop(1, '#ffd996');
      g.fillStyle = wall;
      g.fillRect(0, 0, W, H);

      // Subtle warm wallpaper stripes
      g.fillStyle = 'rgba(235, 168, 72, 0.11)';
      for (var sx = 0; sx < W; sx += 80) g.fillRect(sx, 0, 40, FY);

      // Sunbeams through classroom windows
      g.fillStyle = 'rgba(255, 253, 224, 0.34)';
      g.beginPath(); g.moveTo(140, 80); g.lineTo(350, 80); g.lineTo(490, FY); g.lineTo(220, FY); g.closePath(); g.fill();
      g.beginPath(); g.moveTo(880, 80); g.lineTo(1090, 80); g.lineTo(1230, FY); g.lineTo(960, FY); g.closePath(); g.fill();

      // Two big sunny classroom windows
      var wins = [120, 860];
      for (var wi = 0; wi < wins.length; wi++) {
        var wx = wins[wi], wy = 110, ww = 220, wh = 210;
        g.save();
        roundRect(g, wx, wy, ww, wh, 16);
        g.clip();
        var sky = g.createLinearGradient(0, wy, 0, wy + wh);
        sky.addColorStop(0, '#5ec8ff');
        sky.addColorStop(1, '#d8f6ff');
        g.fillStyle = sky;
        g.fillRect(wx, wy, ww, wh);
        // Clouds
        g.fillStyle = '#ffffff';
        g.beginPath();
        g.arc(wx + 66, wy + 72, 24, 0, Math.PI * 2);
        g.arc(wx + 98, wy + 62, 30, 0, Math.PI * 2);
        g.arc(wx + 132, wy + 72, 22, 0, Math.PI * 2);
        g.fill();
        // Distant green schoolyard hills
        g.fillStyle = '#6ad45b';
        g.beginPath();
        g.arc(wx + 55, wy + wh + 10, 68, Math.PI, 0);
        g.arc(wx + 165, wy + wh + 14, 78, Math.PI, 0);
        g.fill();
        g.restore();
        g.strokeStyle = '#d48b42';
        g.lineWidth = 8;
        roundRect(g, wx, wy, ww, wh, 16); g.stroke();
        g.lineWidth = 5;
        g.beginPath();
        g.moveTo(wx + ww * 0.5, wy); g.lineTo(wx + ww * 0.5, wy + wh);
        g.moveTo(wx, wy + wh * 0.52); g.lineTo(wx + ww, wy + wh * 0.52);
        g.stroke();
        g.strokeStyle = INK;
        g.lineWidth = 3.5;
        roundRect(g, wx - 4, wy - 4, ww + 8, wh + 8, 18); g.stroke();
      }

      // Big green classroom chalkboard in middle
      g.fillStyle = '#c87c35';
      g.strokeStyle = INK;
      g.lineWidth = 4;
      roundRect(g, 420, 128, 360, 212, 14); g.fill(); g.stroke();
      g.fillStyle = '#205242';
      roundRect(g, 436, 144, 328, 180, 8); g.fill();
      // Cute chalk doodles (paper plane path + stars + geometry)
      g.strokeStyle = 'rgba(255, 250, 232, 0.72)';
      g.lineWidth = 3.5;
      g.setLineDash([8, 8]);
      g.beginPath(); g.moveTo(468, 285); g.quadraticCurveTo(580, 165, 712, 204); g.stroke();
      g.setLineDash([]);
      // Little chalk paper plane silhouette
      g.fillStyle = 'rgba(255, 250, 232, 0.85)';
      g.beginPath(); g.moveTo(732, 198); g.lineTo(694, 188); g.lineTo(704, 214); g.closePath(); g.fill();
      // Chalk star & ruler marks
      g.strokeStyle = '#ffd23f';
      g.lineWidth = 3;
      drawStarShape(g, 520, 194, 18, 8, 5); g.stroke();
      // Chalk tray
      g.fillStyle = '#a86022';
      g.strokeStyle = INK;
      g.lineWidth = 3.5;
      roundRect(g, 460, 336, 280, 14, 5); g.fill(); g.stroke();

      // Colorful bunting flags along classroom ceiling
      var fCols = ['#ff5964', '#ffd23f', '#45d4ff', '#3ddc84', '#ff8a24'];
      g.strokeStyle = INK;
      g.lineWidth = 3;
      for (var fx = 0; fx < W; fx += 64) {
        g.fillStyle = fCols[((fx / 64) | 0) % fCols.length];
        g.beginPath();
        g.moveTo(fx, 0); g.lineTo(fx + 64, 0); g.lineTo(fx + 32, 46); g.closePath();
        g.fill(); g.stroke();
      }

      // Wainscoting + background student desks silhouette
      g.fillStyle = '#e7b97c';
      g.fillRect(0, FY - 84, W, 84);
      g.fillStyle = '#c88c4b';
      g.fillRect(0, FY - 88, W, 8);
      for (var dx = 70; dx < W; dx += 320) {
        g.fillStyle = '#d48d46';
        g.strokeStyle = INK;
        g.lineWidth = 3;
        roundRect(g, dx, FY - 64, 130, 16, 6); g.fill(); g.stroke();
        g.fillStyle = '#6f7c99';
        g.fillRect(dx + 16, FY - 48, 10, 48);
        g.fillRect(dx + 104, FY - 48, 10, 48);
      }

      // Classroom oak floor
      var fl0 = g.createLinearGradient(0, FY, 0, H);
      fl0.addColorStop(0, '#d88c44');
      fl0.addColorStop(1, '#9d551e');
      g.fillStyle = fl0;
      g.fillRect(0, FY, W, H - FY);
      g.strokeStyle = INK;
      g.lineWidth = 5;
      g.beginPath(); g.moveTo(0, FY); g.lineTo(W, FY); g.stroke();

    } else if (zoneIdx === 1) {
      // ZONE 1: Express Hallway («الممر السريع»)
      var hw = g.createLinearGradient(0, 0, 0, FY);
      hw.addColorStop(0, '#d8f6ff');
      hw.addColorStop(0.55, '#eafaff');
      hw.addColorStop(1, '#c8eef7');
      g.fillStyle = hw;
      g.fillRect(0, 0, W, H);

      // Subtle ceramic wall tile grid
      g.strokeStyle = 'rgba(40, 130, 175, 0.14)';
      g.lineWidth = 2;
      for (var tx = 0; tx <= W; tx += 64) { g.beginPath(); g.moveTo(tx, 54); g.lineTo(tx, FY); g.stroke(); }
      for (var ty = 54; ty <= FY; ty += 64) { g.beginPath(); g.moveTo(0, ty); g.lineTo(W, ty); g.stroke(); }

      // Ceiling trim & glowing light bars
      g.fillStyle = '#364f8a';
      g.fillRect(0, 0, W, 46);
      for (var lx = 90; lx < W; lx += 320) {
        g.fillStyle = '#fffde6';
        g.strokeStyle = INK;
        g.lineWidth = 3;
        roundRect(g, lx, 24, 150, 20, 8); g.fill(); g.stroke();
      }

      // Row of bright school lockers!
      var lockerCols = ['#3ca6ff', '#2d8ee6', '#ffd23f', '#f2bd24'];
      for (var lk = 0; lk < 10; lk++) {
        var lkx = 28 + lk * 124;
        if (lk === 4 || lk === 5) continue; // Gap for bulletin board!
        g.fillStyle = lockerCols[lk % lockerCols.length];
        g.strokeStyle = INK;
        g.lineWidth = 4;
        roundRect(g, lkx, 236, 108, FY - 236, 10); g.fill(); g.stroke();
        // Locker vents
        g.fillStyle = 'rgba(28, 34, 80, 0.45)';
        for (var v = 0; v < 4; v++) roundRect(g, lkx + 22, 260 + v * 14, 64, 6, 3), g.fill();
        // Handle & tag plate
        g.fillStyle = '#ffffff';
        roundRect(g, lkx + 36, 336, 36, 16, 4); g.fill();
        g.fillStyle = '#e5eef9';
        g.strokeStyle = INK;
        g.lineWidth = 3;
        roundRect(g, lkx + 82, 412, 12, 34, 5); g.fill(); g.stroke();
      }

      // Cork bulletin board with colorful student drawings
      g.fillStyle = '#d48d46';
      g.strokeStyle = INK;
      g.lineWidth = 4;
      roundRect(g, 520, 156, 244, 180, 12); g.fill(); g.stroke();
      g.fillStyle = '#c47b3a';
      roundRect(g, 534, 170, 216, 152, 6); g.fill();
      var notes = [[554, 186, '#fff8d6'], [618, 194, '#ffd4e0'], [682, 182, '#d4f7e4'], [576, 250, '#d6ebff'], [654, 254, '#ffe6b3']];
      for (var ni = 0; ni < notes.length; ni++) {
        g.fillStyle = notes[ni][2];
        g.strokeStyle = INK; g.lineWidth = 2.5;
        g.fillRect(notes[ni][0], notes[ni][1], 48, 52); g.strokeRect(notes[ni][0], notes[ni][1], 48, 52);
        g.fillStyle = '#ff5964';
        g.beginPath(); g.arc(notes[ni][0] + 24, notes[ni][1] + 6, 4.5, 0, Math.PI * 2); g.fill();
      }

      // Hallway checkered terrazzo floor
      g.fillStyle = '#89b4d4';
      g.fillRect(0, FY, W, H - FY);
      for (var cx = 0; cx < W; cx += 64) {
        g.fillStyle = ((cx / 64) | 0) % 2 === 0 ? '#eef7ff' : '#9cc8e8';
        g.fillRect(cx, FY, 64, H - FY);
      }
      g.strokeStyle = INK;
      g.lineWidth = 5;
      g.beginPath(); g.moveTo(0, FY); g.lineTo(W, FY); g.stroke();

    } else if (zoneIdx === 2) {
      // ZONE 2: School Gym («صالة الرياضة»)
      var gw = g.createLinearGradient(0, 0, 0, FY);
      gw.addColorStop(0, '#ffe8cc');
      gw.addColorStop(0.6, '#ffd2a6');
      gw.addColorStop(1, '#f4b57e');
      g.fillStyle = gw;
      g.fillRect(0, 0, W, H);

      // Gym steel roof rafters
      g.strokeStyle = '#5c6b8c';
      g.lineWidth = 8;
      g.beginPath(); g.moveTo(0, 48); g.lineTo(W, 48); g.stroke();
      for (var rx = 0; rx < W; rx += 128) {
        g.beginPath(); g.moveTo(rx, 0); g.lineTo(rx + 64, 48); g.lineTo(rx + 128, 0); g.stroke();
      }

      // High gym windows
      for (var gwx = 80; gwx < W; gwx += 310) {
        g.fillStyle = '#9be2ff';
        g.strokeStyle = INK;
        g.lineWidth = 4;
        roundRect(g, gwx, 82, 180, 96, 12); g.fill(); g.stroke();
        g.strokeStyle = '#fff';
        g.lineWidth = 4;
        g.beginPath(); g.moveTo(gwx + 90, 82); g.lineTo(gwx + 90, 178); g.stroke();
      }

      // Team pennants & decorative gym scoreboard
      var penCols = ['#ff5964', '#29a8ff', '#ffd23f', '#3ddc84'];
      for (var pi = 0; pi < 4; pi++) {
        var px = 110 + pi * 305;
        g.fillStyle = penCols[pi];
        g.strokeStyle = INK; g.lineWidth = 4;
        g.beginPath();
        g.moveTo(px, 210); g.lineTo(px + 96, 210); g.lineTo(px + 96, 290);
        g.lineTo(px + 48, 326); g.lineTo(px, 290); g.closePath();
        g.fill(); g.stroke();
        g.fillStyle = '#fff';
        drawStarShape(g, px + 48, 258, 20, 9, 5); g.fill();
      }

      // Mounted gym basketball hoop silhouette on wall
      g.fillStyle = '#ffffff';
      g.strokeStyle = INK; g.lineWidth = 4;
      roundRect(g, 570, 210, 140, 96, 8); g.fill(); g.stroke();
      g.strokeStyle = '#ff5964'; g.lineWidth = 5;
      g.strokeRect(612, 248, 56, 42);
      g.fillStyle = '#ff6b35';
      g.strokeStyle = INK; g.lineWidth = 3.5;
      roundRect(g, 608, 286, 64, 10, 5); g.fill(); g.stroke();

      // Padded royal-blue gym safety wall mats along lower wall
      g.fillStyle = '#2d68d8';
      g.fillRect(0, FY - 120, W, 120);
      g.strokeStyle = '#1b459c';
      g.lineWidth = 3;
      for (var mx = 0; mx < W; mx += 128) {
        g.beginPath(); g.moveTo(mx, FY - 120); g.lineTo(mx, FY); g.stroke();
      }
      g.strokeStyle = INK; g.lineWidth = 4;
      g.beginPath(); g.moveTo(0, FY - 120); g.lineTo(W, FY - 120); g.stroke();

      // Glossy maple hardwood gym floor
      var fl2 = g.createLinearGradient(0, FY, 0, H);
      fl2.addColorStop(0, '#f3b762');
      fl2.addColorStop(1, '#c9802c');
      g.fillStyle = fl2;
      g.fillRect(0, FY, W, H - FY);
      g.fillStyle = '#ff5964';
      g.fillRect(0, FY + 14, W, 8);
      g.strokeStyle = INK; g.lineWidth = 5;
      g.beginPath(); g.moveTo(0, FY); g.lineTo(W, FY); g.stroke();

    } else {
      // ZONE 3: Sunny Playground («ساحة الفسحة»)
      var psky = g.createLinearGradient(0, 0, 0, FY);
      psky.addColorStop(0, '#3bb8ff');
      psky.addColorStop(0.58, '#8be0ff');
      psky.addColorStop(1, '#dcf8ff');
      g.fillStyle = psky;
      g.fillRect(0, 0, W, H);

      // Cheerful warm cartoon sun
      g.fillStyle = 'rgba(255, 232, 105, 0.32)';
      g.beginPath(); g.arc(1040, 125, 92, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#ffe047';
      g.strokeStyle = '#f29f05'; g.lineWidth = 5;
      g.beginPath(); g.arc(1040, 125, 56, 0, Math.PI * 2); g.fill(); g.stroke();

      // Fluffy clouds
      var clouds = [[190, 118, 1], [540, 92, 1.15], [840, 152, 0.9], [1160, 108, 0.85]];
      g.fillStyle = '#ffffff';
      for (var ci = 0; ci < clouds.length; ci++) {
        var cx0 = clouds[ci][0], cy0 = clouds[ci][1], cs = clouds[ci][2];
        g.beginPath();
        g.arc(cx0 - 30 * cs, cy0 + 6 * cs, 24 * cs, 0, Math.PI * 2);
        g.arc(cx0, cy0 - 6 * cs, 32 * cs, 0, Math.PI * 2);
        g.arc(cx0 + 34 * cs, cy0 + 4 * cs, 24 * cs, 0, Math.PI * 2);
        g.fill();
      }

      // Rolling sunlit hills
      g.fillStyle = '#8ce063';
      g.beginPath();
      g.moveTo(0, FY);
      g.quadraticCurveTo(280, FY - 170, 620, FY - 70);
      g.quadraticCurveTo(960, FY - 185, W, FY - 55);
      g.lineTo(W, FY); g.closePath(); g.fill();

      g.fillStyle = '#5ac94f';
      g.beginPath();
      g.moveTo(0, FY);
      g.quadraticCurveTo(360, FY - 95, 720, FY - 40);
      g.quadraticCurveTo(1040, FY - 110, W, FY - 25);
      g.lineTo(W, FY); g.closePath(); g.fill();

      // Colorful schoolyard slide & trees in background
      var trees = [150, 560, 1080];
      for (var ti = 0; ti < trees.length; ti++) {
        var trx = trees[ti];
        g.fillStyle = '#a86432';
        g.strokeStyle = INK; g.lineWidth = 3.5;
        roundRect(g, trx - 12, FY - 112, 24, 112, 6); g.fill(); g.stroke();
        g.fillStyle = '#36b554';
        g.beginPath();
        g.arc(trx - 26, FY - 124, 34, 0, Math.PI * 2);
        g.arc(trx + 26, FY - 124, 34, 0, Math.PI * 2);
        g.arc(trx, FY - 154, 40, 0, Math.PI * 2);
        g.fill(); g.stroke();
      }
      // Sunny yellow playground slide
      g.fillStyle = '#ffd23f';
      g.strokeStyle = INK; g.lineWidth = 4;
      g.beginPath();
      g.moveTo(760, FY - 120); g.lineTo(810, FY - 120);
      g.quadraticCurveTo(855, FY - 55, 930, FY - 6);
      g.lineTo(894, FY - 6);
      g.quadraticCurveTo(835, FY - 50, 795, FY - 102);
      g.lineTo(760, FY - 102); g.closePath();
      g.fill(); g.stroke();
      g.fillStyle = '#ff5964';
      g.fillRect(758, FY - 120, 12, 120); g.strokeRect(758, FY - 120, 12, 120);

      // Emerald playground grass & track floor
      var fl3 = g.createLinearGradient(0, FY, 0, H);
      fl3.addColorStop(0, '#49c956');
      fl3.addColorStop(0.32, '#35a646');
      fl3.addColorStop(1, '#e8b66b');
      g.fillStyle = fl3;
      g.fillRect(0, FY, W, H - FY);
      g.strokeStyle = INK; g.lineWidth = 5;
      g.beginPath(); g.moveTo(0, FY); g.lineTo(W, FY); g.stroke();
    }

    return c;
  }

  function ensureZoneBgs() {
    if (zoneBgs) return;
    zoneBgs = [buildZoneBg(0), buildZoneBg(1), buildZoneBg(2), buildZoneBg(3)];
  }

  function drawTiledBg(ctx, bg, camX) {
    var W = PG.W;
    var ox = -((camX * 0.42) % W);
    if (ox > 0) ox -= W;
    ctx.drawImage(bg, Math.round(ox), 0);
    ctx.drawImage(bg, Math.round(ox + W), 0);
  }

  function drawBackdrop(ctx, w) {
    ensureZoneBgs();
    var camX = w.camX;
    var W = PG.W;
    // Determine if a zone transition archway is currently visible on screen
    var splitScreenX = -1;
    var leftZone = w.zone;
    var rightZone = w.zone;

    for (var zi = 1; zi < PG.ZONES.length; zi++) {
      var boundaryX = PG.START_X + PG.ZONES[zi].startM * PG.PX_PER_M;
      var sx = boundaryX - camX;
      if (sx > -40 && sx < W + 40) {
        splitScreenX = sx;
        leftZone = zi - 1;
        rightZone = zi;
        break;
      }
    }

    if (splitScreenX >= 0) {
      ctx.save();
      ctx.beginPath(); ctx.rect(0, 0, splitScreenX, PG.H); ctx.clip();
      drawTiledBg(ctx, zoneBgs[leftZone], camX);
      ctx.restore();

      ctx.save();
      ctx.beginPath(); ctx.rect(splitScreenX, 0, W - splitScreenX, PG.H); ctx.clip();
      drawTiledBg(ctx, zoneBgs[rightZone], camX);
      ctx.restore();

      // Bold cartoon school archway pillar at zone boundary!
      ctx.save();
      ctx.fillStyle = '#fff5d6';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 5;
      roundRect(ctx, splitScreenX - 18, 0, 36, PG.H, 6);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = PG.ZONES[rightZone].accent;
      roundRect(ctx, splitScreenX - 24, 34, 48, 36, 10);
      ctx.fill(); ctx.stroke();
      ctx.restore();
    } else {
      // Pick backdrop by center of screen so backdrop stays synced smoothly
      var midDist = Math.max(0, (camX + W * 0.5 - PG.START_X) / PG.PX_PER_M);
      var zc = PG.zoneIndexForDist(midDist);
      drawTiledBg(ctx, zoneBgs[zc], camX);
    }
  }

  function drawSlingshotDesk(ctx, w) {
    var sx = PG.START_X - w.camX;
    if (sx < -220 || sx > PG.W + 200) return;

    ctx.save();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.5;
    ctx.lineJoin = 'round';

    // Launch desk
    ctx.fillStyle = '#cf7d34';
    roundRect(ctx, sx - 125, PG.LAUNCH_Y + 46, 175, 26, 8);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#607094';
    ctx.fillRect(sx - 108, PG.LAUNCH_Y + 72, 16, PG.FLOOR_Y - (PG.LAUNCH_Y + 72));
    ctx.strokeRect(sx - 108, PG.LAUNCH_Y + 72, 16, PG.FLOOR_Y - (PG.LAUNCH_Y + 72));
    ctx.fillRect(sx + 16, PG.LAUNCH_Y + 72, 16, PG.FLOOR_Y - (PG.LAUNCH_Y + 72));
    ctx.strokeRect(sx + 16, PG.LAUNCH_Y + 72, 16, PG.FLOOR_Y - (PG.LAUNCH_Y + 72));

    // Twin yellow pencils standing as slingshot posts
    ctx.fillStyle = '#ffd23f';
    roundRect(ctx, sx - 32, PG.LAUNCH_Y - 38, 16, 86, 5); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ff6b8b';
    roundRect(ctx, sx - 32, PG.LAUNCH_Y - 46, 16, 12, 4); ctx.fill(); ctx.stroke();

    // Snapping rubber band! Pulls from plane tail during launch snap, then twangs!
    var px = w.plane.x - w.camX;
    var bandX = (w.plane.x < PG.START_X - 18)
      ? Math.min(sx - 24, px - 14)
      : sx - 24 + (w.launchT > 0 ? Math.sin((1 - w.launchT / 0.28) * Math.PI * 2.5) * 34 : 0);
    var bandY = (w.plane.x < PG.START_X - 18) ? w.plane.y : PG.LAUNCH_Y + 2;
    ctx.strokeStyle = '#ff4f6d';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(sx - 24, PG.LAUNCH_Y - 22);
    ctx.quadraticCurveTo(bandX, bandY, sx - 24, PG.LAUNCH_Y + 24);
    ctx.stroke();

    ctx.restore();
  }

  function drawItem(ctx, it, w) {
    var sx = it.x - w.camX;
    if (sx < -220 || sx > PG.W + 220) return;

    if (it.type === 'fan') {
      // Rising shimmering updraft column
      ctx.save();
      var topY = it.y - it.h;
      ctx.fillStyle = 'rgba(130, 232, 255, 0.20)';
      roundRect(ctx, sx - it.w * 0.48, topY, it.w * 0.96, it.h, 22);
      ctx.fill();

      // Animated rising wind ribbons
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
      ctx.lineWidth = 4.5;
      ctx.lineCap = 'round';
      for (var r = 0; r < 4; r++) {
        var prog = ((w.animTime * 1.45 + r * 0.25 + it.phase) % 1);
        var ry = it.y - 38 - prog * (it.h - 46);
        var rx = sx + ((r - 1.5) * (it.w * 0.22)) + Math.sin(w.animTime * 6 + r) * 6;
        ctx.globalAlpha = Math.sin(prog * Math.PI) * 0.85;
        ctx.beginPath();
        ctx.moveTo(rx, ry + 26);
        ctx.quadraticCurveTo(rx + 8, ry + 12, rx, ry - 12);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      // Desk fan / air vent unit at floor
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4;
      ctx.fillStyle = it.zone >= 2 ? '#ff7849' : '#29b6f6';
      roundRect(ctx, sx - 36, it.y - 34, 72, 34, 10);
      ctx.fill(); ctx.stroke();
      // Spinning fan blades inside top vent
      var spin = Math.cos(w.animTime * 24 + it.phase) * 24;
      ctx.fillStyle = '#ffd23f';
      ctx.fillRect(sx - Math.abs(spin), it.y - 42, Math.abs(spin) * 2, 10);
      ctx.strokeRect(sx - Math.abs(spin), it.y - 42, Math.abs(spin) * 2, 10);
      // Upward chevron badge on fan
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(sx - 12, it.y - 12); ctx.lineTo(sx, it.y - 23); ctx.lineTo(sx + 12, it.y - 12);
      ctx.stroke();
      ctx.restore();

    } else if (it.type === 'hoop' && !it.got) {
      // Golden Star Hoop («حلقة النجوم»)
      ctx.save();
      ctx.translate(sx, it.y);
      var pulse = 1 + Math.sin(w.animTime * 6 + it.phase) * 0.05;
      ctx.scale(pulse, pulse);

      // Soft golden halo
      ctx.fillStyle = 'rgba(255, 224, 71, 0.18)';
      ctx.beginPath(); ctx.ellipse(0, 0, 26, it.r + 12, 0, 0, Math.PI * 2); ctx.fill();

      // Crisp 3D golden ellipse ring
      ctx.strokeStyle = INK;
      ctx.lineWidth = 15;
      ctx.beginPath(); ctx.ellipse(0, 0, 18, it.r, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = '#ffd23f';
      ctx.lineWidth = 8;
      ctx.beginPath(); ctx.ellipse(0, 0, 18, it.r, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = '#fff9c4';
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.ellipse(-3, 0, 14, it.r - 4, 0, -1.2, 1.2); ctx.stroke();

      // Top golden star emblem
      ctx.fillStyle = '#ffe14f';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3.5;
      drawStarShape(ctx, 0, -it.r - 4, 15, 7, 5);
      ctx.fill(); ctx.stroke();
      ctx.restore();

    } else if (it.type === 'coin' && !it.got) {
      ctx.save();
      var bob = Math.sin(w.animTime * 5 + it.phase) * 5;
      var spinW = 0.55 + Math.abs(Math.cos(w.animTime * 4 + it.phase)) * 0.45;
      ctx.translate(sx, it.y + bob);
      ctx.scale(spinW, 1);
      ctx.fillStyle = '#ffd23f';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(0, 0, it.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff59d';
      drawStarShape(ctx, 0, 0, 9, 4, 5); ctx.fill();
      ctx.restore();

    } else if (it.type === 'bumper') {
      ctx.save();
      var sq = it.squash;
      ctx.translate(sx, it.y + sq * 8);
      ctx.scale(1 + sq * 0.24, 1 - sq * 0.28);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4.5;
      if (it.style === 'trampoline') {
        // Springy Gym Trampoline Mat
        ctx.fillStyle = '#55658a';
        ctx.fillRect(-it.w * 0.44, 6, 12, 22);
        ctx.fillRect(it.w * 0.44 - 12, 6, 12, 22);
        ctx.fillStyle = '#2979ff';
        roundRect(ctx, -it.w * 0.5, -it.h * 0.5, it.w, it.h, 12);
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#ff5252';
        roundRect(ctx, -it.w * 0.34, -it.h * 0.5, it.w * 0.68, it.h * 0.55, 8);
        ctx.fill(); ctx.stroke();
      } else {
        // Classic Pink-and-Blue School Rubber Eraser!
        ctx.fillStyle = '#ff6b9d';
        roundRect(ctx, -it.w * 0.5, -it.h * 0.5, it.w * 0.65, it.h, 10);
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#3ca6ff';
        roundRect(ctx, it.w * 0.08, -it.h * 0.5, it.w * 0.42, it.h, 10);
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-it.w * 0.06, -it.h * 0.5, it.w * 0.22, it.h);
        ctx.strokeRect(-it.w * 0.06, -it.h * 0.5, it.w * 0.22, it.h);
      }
      ctx.restore();

    } else if (it.type === 'tailwind') {
      ctx.save();
      ctx.fillStyle = 'rgba(61, 220, 132, 0.20)';
      roundRect(ctx, sx - it.w * 0.5, it.y - it.h * 0.5, it.w, it.h, 36);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (var k = 0; k < 3; k++) {
        var shift = ((w.animTime * 210 + k * 64) % (it.w - 30)) - (it.w * 0.5 - 15);
        ctx.globalAlpha = 0.85;
        ctx.beginPath();
        ctx.moveTo(sx + shift - 12, it.y - 16);
        ctx.lineTo(sx + shift + 8, it.y);
        ctx.lineTo(sx + shift - 12, it.y + 16);
        ctx.stroke();
      }
      ctx.restore();

    } else if (it.type === 'balloon' && !it.got) {
      ctx.save();
      ctx.translate(sx, it.y);
      // Curly string
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, it.r);
      ctx.quadraticCurveTo(8, it.r + 18, -5, it.r + 36);
      ctx.stroke();
      // Glossy balloon body
      ctx.fillStyle = BALLOON_COLS[it.colorIdx % BALLOON_COLS.length];
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.ellipse(0, 0, it.r * 0.9, it.r * 1.05, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.beginPath(); ctx.ellipse(-9, -10, 6, 11, -0.35, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  }

  function drawHazard(ctx, hz, w) {
    var sx = hz.x - w.camX;
    if (sx < -180 || sx > PG.W + 180) return;

    ctx.save();
    if (hz.hit) ctx.globalAlpha = 0.42;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.lineJoin = 'round';

    if (hz.kind === 'books') {
      var bookH = 26;
      var count = Math.max(2, Math.round(hz.h / bookH));
      var topY = PG.FLOOR_Y - count * bookH;
      for (var bi = 0; bi < count; bi++) {
        var bw = hz.w + ((bi % 2) * 8 - 4);
        var bx = sx - bw * 0.5 + ((bi % 3) - 1) * 3;
        var by = topY + bi * bookH;
        ctx.fillStyle = BOOK_COLS[(bi + hz.id) % BOOK_COLS.length];
        roundRect(ctx, bx, by, bw, bookH - 2, 5);
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#fffaf0';
        ctx.fillRect(bx + 8, by + 6, bw - 16, bookH - 14);
      }
    } else if (hz.kind === 'clips') {
      // Interlocking giant paperclips hanging from ceiling
      var links = Math.max(3, Math.round(hz.h / 32));
      var sway = Math.sin(w.animTime * 2.5 + hz.phase) * 5;
      for (var li = 0; li < links; li++) {
        var ly = PG.CEIL_Y + li * 30;
        var lx = sx + sway * (li / links);
        ctx.strokeStyle = INK;
        ctx.lineWidth = 10;
        roundRect(ctx, lx - 10, ly, 20, 34, 9); ctx.stroke();
        ctx.strokeStyle = li % 2 === 0 ? '#dbe8ff' : '#ffd23f';
        ctx.lineWidth = 4.5;
        roundRect(ctx, lx - 10, ly, 20, 34, 9); ctx.stroke();
      }
    } else if (hz.kind === 'ball') {
      // Bouncing Gym Basketball!
      var sh = Math.max(0.25, 1 - (PG.FLOOR_Y - hz.y) / 360);
      ctx.fillStyle = 'rgba(28, 34, 80, 0.22)';
      ctx.beginPath(); ctx.ellipse(sx, PG.FLOOR_Y - 2, hz.r * sh, 7 * sh, 0, 0, Math.PI * 2); ctx.fill();

      ctx.translate(sx, hz.y);
      ctx.rotate(w.animTime * 3.5 + hz.phase);
      ctx.fillStyle = '#ff7a29';
      ctx.beginPath(); ctx.arc(0, 0, hz.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-hz.r, 0); ctx.lineTo(hz.r, 0);
      ctx.moveTo(0, -hz.r); ctx.lineTo(0, hz.r);
      ctx.stroke();
    } else if (hz.kind === 'kite') {
      // Playground Diamond Kite
      ctx.translate(sx, hz.y);
      // Fluttering tail with ribbons
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-24, 18);
      ctx.quadraticCurveTo(-48, 34 + Math.sin(w.animTime * 9) * 8, -76, 44);
      ctx.stroke();
      ctx.fillStyle = '#ffd23f';
      ctx.beginPath(); ctx.arc(-48, 34, 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

      ctx.rotate(Math.sin(w.animTime * 3 + hz.phase) * 0.14);
      ctx.fillStyle = '#ff5964';
      ctx.beginPath(); ctx.moveTo(0, -34); ctx.lineTo(28, 0); ctx.lineTo(0, 34); ctx.lineTo(-28, 0); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffd23f';
      ctx.beginPath(); ctx.moveTo(0, -34); ctx.lineTo(28, 0); ctx.lineTo(0, 0); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(0, 34); ctx.lineTo(-28, 0); ctx.lineTo(0, 0); ctx.closePath(); ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawPlane(ctx, w) {
    var p = w.plane;
    var sk = PG.SKINS[w.skin] || PG.SKINS[0];

    // Smooth ribbon flight trail!
    if (p.trail.length > 2) {
      ctx.save();
      ctx.lineCap = 'round';
      for (var i = 1; i < p.trail.length; i++) {
        var a = p.trail[i - 1], b = p.trail[i];
        var frac = i / p.trail.length;
        ctx.strokeStyle = b.boost ? '#ff9f1c' : sk.trail;
        ctx.globalAlpha = frac * (b.boost ? 0.78 : 0.42);
        ctx.lineWidth = frac * (b.boost ? 14 : 8);
        ctx.beginPath();
        ctx.moveTo(a.x - w.camX, a.y);
        ctx.lineTo(b.x - w.camX, b.y);
        ctx.stroke();
      }
      ctx.restore();
    }

    var sx = p.x - w.camX;
    var sy = p.y;

    // Ground contact shadow
    var shadowScale = Math.max(0.22, 1 - (PG.FLOOR_Y - sy) / 560);
    ctx.fillStyle = 'rgba(28, 34, 80, 0.22)';
    ctx.beginPath();
    ctx.ellipse(sx, PG.FLOOR_Y - 2, 34 * shadowScale, 8 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(sx, sy);
    var flutter = p.flutter > 0 ? Math.sin(w.animTime * 48) * 0.24 : 0;
    ctx.rotate(p.angle + flutter);
    ctx.scale(p.squashX, p.squashY);

    // Origami Turbo Booster Flame («نفاث الورق 🚀»)
    if (p.boosting) {
      var fl = 28 + Math.sin(w.animTime * 60) * 10;
      ctx.fillStyle = '#ff6b35';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(-28, -8);
      ctx.lineTo(-28 - fl, 0);
      ctx.lineTo(-28, 10);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffe14f';
      ctx.beginPath();
      ctx.moveTo(-26, -4);
      ctx.lineTo(-24 - fl * 0.6, 0);
      ctx.lineTo(-26, 5);
      ctx.closePath();
      ctx.fill();
    }

    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.2;
    ctx.lineJoin = 'round';

    // Back / underside keel fold
    ctx.fillStyle = sk.fold;
    ctx.beginPath();
    ctx.moveTo(38, 2);
    ctx.lineTo(-28, 16);
    ctx.lineTo(-18, 4);
    ctx.closePath();
    ctx.fill(); ctx.stroke();

    // Lower belly crease
    ctx.fillStyle = sk.wing;
    ctx.beginPath();
    ctx.moveTo(38, 2);
    ctx.lineTo(-26, 6);
    ctx.lineTo(-30, -4);
    ctx.closePath();
    ctx.fill(); ctx.stroke();

    // Main upper folded wing
    ctx.fillStyle = sk.main;
    ctx.beginPath();
    ctx.moveTo(38, 2);
    ctx.lineTo(-32, -20);
    ctx.lineTo(-24, 2);
    ctx.closePath();
    ctx.fill(); ctx.stroke();

    // Skin-specific decorative craft details!
    if (sk.id === 'white') {
      // Notebook blue ruled lines + red margin stripe
      ctx.strokeStyle = '#7db9ff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-20, -10); ctx.lineTo(8, -4);
      ctx.moveTo(-22, -4); ctx.lineTo(18, 0);
      ctx.stroke();
      ctx.strokeStyle = '#ff4f6d';
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(-14, -14); ctx.lineTo(-10, 2); ctx.stroke();
    } else if (sk.id === 'notebook') {
      // Racing cyan stripe & red tip
      ctx.fillStyle = sk.trim;
      ctx.beginPath(); ctx.moveTo(14, -4); ctx.lineTo(-26, -15); ctx.lineTo(-24, -7); ctx.lineTo(14, 0); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ff4f6d';
      ctx.beginPath(); ctx.moveTo(38, 2); ctx.lineTo(22, -3); ctx.lineTo(22, 2); ctx.closePath(); ctx.fill();
    } else if (sk.id === 'origami') {
      // Gold geometric origami triangle
      ctx.fillStyle = sk.trim;
      ctx.beginPath(); ctx.moveTo(4, -3); ctx.lineTo(-16, -11); ctx.lineTo(-12, -1); ctx.closePath(); ctx.fill();
    } else if (sk.id === 'stars') {
      // Glowing golden stars on twilight wing
      ctx.fillStyle = sk.trim;
      drawStarShape(ctx, -10, -7, 6.5, 3, 5); ctx.fill();
      drawStarShape(ctx, 8, -2, 4.5, 2, 5); ctx.fill();
    } else if (sk.id === 'shuttle') {
      // Vertical space shuttle tail fin + blue cockpit
      ctx.fillStyle = sk.wing;
      ctx.strokeStyle = INK; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.moveTo(-18, -8); ctx.lineTo(-34, -28); ctx.lineTo(-28, -4); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = sk.trim;
      ctx.beginPath(); ctx.ellipse(10, -3, 7, 3.5, 0.1, 0, Math.PI * 2); ctx.fill();
    } else if (sk.id === 'dragon') {
      // Golden dragon crest + cute fierce eye!
      ctx.fillStyle = sk.trim;
      ctx.strokeStyle = INK; ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-26, -16); ctx.lineTo(-16, -24); ctx.lineTo(-8, -12);
      ctx.lineTo(2, -16); ctx.lineTo(8, -6);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(16, -2, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = INK;
      ctx.beginPath(); ctx.arc(18, -2, 2.3, 0, Math.PI * 2); ctx.fill();
    }

    ctx.restore();
  }

  function drawPopups(ctx, popups) {
    ctx.save();
    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (var i = 0; i < popups.length; i++) {
      var pop = popups[i];
      var a = Math.max(0, pop.life / pop.max);
      ctx.globalAlpha = a;
      ctx.font = '700 ' + pop.size + 'px Fredoka, sans-serif';
      ctx.lineWidth = 8;
      ctx.strokeStyle = INK;
      ctx.strokeText(pop.text, pop.x, pop.y);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);
    }
    ctx.restore();
  }

  function drawZoneBanner(ctx, banner) {
    if (!banner || banner.life <= 0) return;
    var a = Math.min(1, banner.life / 0.45, (banner.max - banner.life) / 0.25 + 0.15);
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, a));
    ctx.translate(PG.W * 0.5, 146);
    ctx.fillStyle = '#1c2250';
    ctx.strokeStyle = banner.color || '#ffd23f';
    ctx.lineWidth = 5;
    roundRect(ctx, -210, -32, 420, 64, 32);
    ctx.fill(); ctx.stroke();

    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 30px Fredoka, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(banner.text, 0, 2);
    ctx.restore();
  }

  function drawCoach(ctx, w, screen) {
    if (screen !== 'play' || w.phase !== 'fly' || w.actions > 0 || w.time < 1.2 || w.time > 6.5) return;
    ctx.save();
    var pulse = 1 + Math.sin(w.animTime * 6) * 0.05;
    ctx.translate(PG.W * 0.5, 650);
    ctx.scale(pulse, pulse);
    ctx.fillStyle = 'rgba(28, 34, 80, 0.92)';
    ctx.strokeStyle = '#ffd23f';
    ctx.lineWidth = 4;
    roundRect(ctx, -250, -26, 500, 52, 26);
    ctx.fill(); ctx.stroke();

    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 22px Fredoka, sans-serif';
    ctx.fillStyle = '#fff';
    ctx.fillText('اضغط ↑ للتحليق أو ↓ للغوص أو مسافة للنفاث 🚀', 0, 2);
    ctx.restore();
  }

  function draw(ctx, w, fx, screen) {
    ctx.save();
    if (fx && fx.shake) {
      ctx.translate(fx.shake.x, fx.shake.y);
    }

    drawBackdrop(ctx, w);
    drawSlingshotDesk(ctx, w);

    // Draw items & hazards
    for (var i = 0; i < w.items.length; i++) drawItem(ctx, w.items[i], w);
    for (var j = 0; j < w.hazards.length; j++) drawHazard(ctx, w.hazards[j], w);

    // Draw paper airplane hero
    drawPlane(ctx, w);

    // Particles & floating Arabic feedback popups
    if (fx && fx.particles) fx.particles.draw(ctx);
    if (fx && fx.popups) drawPopups(ctx, fx.popups);
    if (screen === 'play') {
      if (fx && fx.zoneBanner) drawZoneBanner(ctx, fx.zoneBanner);
      drawCoach(ctx, w, screen);
    }

    ctx.restore();
  }

  PG.art = { draw: draw };
})();
