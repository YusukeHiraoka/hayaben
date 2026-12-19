// ミヤタカンタにバレずに早弁せよ（本体）
// 画面は縦長 360×640 の座標で描き、端末の大きさに合わせて拡大する
(() => {
  'use strict';
  const CFG = window.HAYABEN_CONFIG;
  const D = CFG.difficulty;
  const W = 360;
  const H = 640;

  // ───────── 画面の大きさ ─────────
  const cv = document.getElementById('game');
  const ctx = cv.getContext('2d');
  let scale = 1;
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    scale = Math.min(window.innerWidth / W, window.innerHeight / H);
    cv.style.width = W * scale + 'px';
    cv.style.height = H * scale + 'px';
    cv.width = Math.round(W * scale * dpr);
    cv.height = Math.round(H * scale * dpr);
    ctx.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0);
  }
  window.addEventListener('resize', resize);
  resize();

  const rand = (a, b) => a + Math.random() * (b - a);
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // ───────── ゲームの状態 ─────────
  let mode = 'title'; // title | play | over
  let time = 0; // 生存時間（秒）
  let anger = 0; // 先生の怒り（0〜1）
  const teacher = { state: 'writing', t: 0, dur: 3, feint: false, face: 0, chalk: 0, line: 0, chars: 0, twitch: 0 };
  const player = { holding: false, cover: 1, eat: 0, count: 0, chew: 0 };
  let overT = 0; // ゲームオーバーの演出の経過
  let angryLine = '';
  let shake = 0;

  /** 終盤にどれだけ近いか（0〜1）。怒りでも早まる */
  const late = () => clamp(time / D.lateAt + anger * 0.5, 0, 1);
  const writeDur = () => rand(lerp(D.writeMin, D.writeMinLate, late()), lerp(D.writeMax, D.writeMaxLate, late()));
  const warnDur = () => rand(D.warnMin, Math.max(D.warnMin, lerp(D.warnMax, D.warnMin + 0.1, late())));
  const turnDur = () => D.turnTime * (1 - anger * 0.35);
  const feintProb = () => lerp(D.feintStart, D.feintLate, late());

  function setState(s, dur) {
    teacher.state = s;
    teacher.t = 0;
    teacher.dur = dur;
  }

  function startGame() {
    mode = 'play';
    time = 0;
    anger = 0;
    Object.assign(teacher, { face: 0, chalk: 0, line: 0, chars: 0, twitch: 0 });
    setState('writing', writeDur() + 1.5); // 最初は少し長めに
    Object.assign(player, { holding: false, cover: 1, eat: 0, count: 0, chew: 0 });
    overT = 0;
    shake = 0;
    show('title', false);
    show('result', false);
  }

  /** プレイヤーが見つかる状態か：食べている、または教科書を立てきれていない */
  const exposed = () => player.holding || player.cover < 1;

  function gameOver() {
    mode = 'over';
    overT = 0;
    shake = 1;
    player.holding = false;
    angryLine = CFG.teacher.angryLines[Math.floor(Math.random() * CFG.teacher.angryLines.length)];
    setTimeout(showResult, 1800);
  }

  // ───────── 先生の動き ─────────
  function updateTeacher(dt) {
    const T = teacher;
    T.t += dt;
    T.twitch = Math.max(0, T.twitch - dt * 4);
    switch (T.state) {
      case 'writing': // 黒板に書いている（安全）
        T.chalk += dt;
        if (T.t >= T.dur) {
          T.feint = Math.random() < feintProb();
          T.twitch = 1;
          setState('warn', warnDur());
        }
        break;
      case 'warn': // 予兆：チョークが止まる・肩がピクッ・「……ん？」
        if (T.t >= T.dur) setState(T.feint ? 'writing' : 'turning', T.feint ? writeDur() : turnDur());
        break;
      case 'turning':
        T.face = clamp(T.t / T.dur, 0, 1);
        if (T.t >= T.dur) {
          T.face = 1;
          setState('watching', rand(D.watchMin, D.watchMax));
          if (exposed()) return gameOver();
        }
        break;
      case 'watching': // こっちを見ている：食べたらアウト
        if (exposed()) return gameOver();
        if (T.t >= T.dur) setState('returning', turnDur());
        break;
      case 'returning':
        T.face = 1 - clamp(T.t / T.dur, 0, 1);
        if (T.t >= T.dur) {
          T.face = 0;
          setState('writing', writeDur());
        }
        break;
    }
    // 板書の文字が少しずつ増える
    if (T.state === 'writing') {
      T.chars += dt * 3;
      const line = CFG.boardLines[T.line % CFG.boardLines.length];
      if (T.chars > line.length + 2) {
        T.chars = 0;
        T.line++;
      }
    }
  }

  // ───────── プレイヤー ─────────
  function updatePlayer(dt) {
    const P = player;
    if (P.holding) {
      P.cover = Math.max(0, P.cover - dt / 0.08); // 教科書を倒す
      if (P.cover <= 0) {
        P.eat += dt * D.eatSpeed;
        P.chew += dt;
        if (P.eat >= 1) {
          P.eat = 0;
          P.count++;
        }
      }
    } else P.cover = Math.min(1, P.cover + dt / D.hideTime); // 教科書を立てる
  }

  // ───────── 入力（長押し） ─────────
  const press = (v) => {
    if (mode === 'play') player.holding = v;
  };
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') {
      e.preventDefault();
      if (!e.repeat) press(true);
    }
  });
  window.addEventListener('keyup', (e) => e.code === 'Space' && press(false));
  cv.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    cv.setPointerCapture(e.pointerId);
    press(true);
  });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) cv.addEventListener(ev, () => press(false));
  window.addEventListener('blur', () => press(false));
  document.addEventListener('contextmenu', (e) => e.preventDefault());

  // ───────── 描画のための小道具 ─────────
  function rr(x, y, w, h, r, fill) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fillStyle = fill;
    ctx.fill();
  }
  function circle(x, y, r, fill) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
  }
  function text(s, x, y, size, color, weight = 900, align = 'center') {
    ctx.font = `${weight} ${size}px "Hiragino Maru Gothic ProN", "Hiragino Sans", "Noto Sans JP", sans-serif`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.fillText(s, x, y);
  }
  /** 名前から決まる色（仮の顔の丸に使う） */
  function nameColor(name) {
    let h = 0;
    for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 360;
    return `hsl(${h},55%,62%)`;
  }
  /** 顔（丸）。今は名前入りの仮の丸 */
  function drawFace(who, x, y, r) {
    circle(x, y, r + 1.5, '#2b2620');
    circle(x, y, r, nameColor(who.name));
    text(who.name, x, y, Math.max(7, r * 0.42), '#fff');
  }

  // ───────── 描画 ─────────
  function drawRoom() {
    // 壁と床
    ctx.fillStyle = '#e9dfc6';
    ctx.fillRect(0, 0, W, 270);
    ctx.fillStyle = '#b58a5a';
    ctx.fillRect(0, 262, W, H - 262);
    ctx.strokeStyle = 'rgba(80,50,20,0.25)';
    ctx.lineWidth = 1;
    for (let y = 280; y < H; y += 26) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }
    // 黒板
    rr(16, 58, W - 32, 140, 6, '#7a5a35');
    rr(22, 64, W - 44, 128, 3, '#2f5a43');
    ctx.fillStyle = '#7a5a35';
    ctx.fillRect(22, 192, W - 44, 6); // チョーク置き
    // 板書
    const T = teacher;
    for (let i = 0; i <= T.line; i++) {
      const idx = Math.max(0, T.line - 3) + i;
      if (idx > T.line) break;
      const s = CFG.boardLines[idx % CFG.boardLines.length];
      const shown = idx === T.line ? s.slice(0, Math.floor(T.chars)) : s;
      text(shown, 34, 82 + (idx - Math.max(0, T.line - 3)) * 26, 15, 'rgba(255,255,255,0.85)', 700, 'left');
    }
  }

  function drawTeacher() {
    const T = teacher;
    const cx = 180 + (T.state === 'writing' ? Math.sin(T.chalk * 1.3) * 26 : 0);
    const base = 262; // 足もと
    // 振り向き：横幅を一度細くして入れかえる
    const f = T.face;
    const front = f > 0.5;
    const sx = Math.max(0.08, Math.abs(Math.cos(f * Math.PI)));
    const twitch = Math.sin(T.twitch * 30) * T.twitch * 3;
    ctx.save();
    ctx.translate(cx, 0);
    ctx.scale(sx, 1);
    // 脚
    rr(-20, base - 48, 16, 48, 4, '#2d3446');
    rr(4, base - 48, 16, 48, 4, '#2d3446');
    // 胴（スーツ）
    rr(-34, 150 + twitch * 0.3, 68, 78, 14, '#3b4458');
    if (front) {
      // シャツとネクタイ
      ctx.fillStyle = '#f4f4f0';
      ctx.beginPath();
      ctx.moveTo(-12, 152);
      ctx.lineTo(12, 152);
      ctx.lineTo(0, 196);
      ctx.fill();
      ctx.fillStyle = '#b83a3a';
      ctx.beginPath();
      ctx.moveTo(-4, 156);
      ctx.lineTo(4, 156);
      ctx.lineTo(6, 190);
      ctx.lineTo(0, 198);
      ctx.lineTo(-6, 190);
      ctx.fill();
    }
    // 腕：書いているあいだは右腕を黒板へ上げる
    const writing = !front && (T.state === 'writing' || T.state === 'warn');
    ctx.strokeStyle = '#3b4458';
    ctx.lineWidth = 13;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-28, 162 + twitch);
    ctx.lineTo(-36, 218);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(28, 162 + twitch);
    if (writing) ctx.lineTo(46, 112 + (T.state === 'writing' ? Math.sin(T.chalk * 9) * 4 : 0));
    else ctx.lineTo(36, 218);
    ctx.stroke();
    if (writing) circle(46, 108, 6, '#f1c9a5');
    // 頭
    const hy = 128 + twitch;
    if (front) drawFace(CFG.teacher, 0, hy, 26);
    else {
      circle(0, hy, 26, '#f1c9a5');
      // 後ろ頭（髪）
      ctx.fillStyle = '#222';
      ctx.beginPath();
      ctx.arc(0, hy - 2, 26, Math.PI * 0.95, Math.PI * 2.05);
      ctx.lineTo(24, hy + 12);
      ctx.quadraticCurveTo(0, hy + 22, -24, hy + 12);
      ctx.fill();
      circle(-26, hy + 2, 5, '#e8b892');
      circle(26, hy + 2, 5, '#e8b892');
    }
    ctx.restore();
    // 教卓
    rr(118, 228, 124, 40, 4, '#8a5e33');
    rr(118, 228, 124, 8, 4, '#a3743f');
    // 予兆の吹き出し
    if (T.state === 'warn') bubble(cx + 50, 104, '……ん？');
  }

  function bubble(x, y, s) {
    ctx.font = '900 15px sans-serif';
    const w = ctx.measureText(s).width + 20;
    rr(x - w / 2, y - 15, w, 30, 12, '#fff');
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.moveTo(x - 18, y + 12);
    ctx.lineTo(x - 30, y + 24);
    ctx.lineTo(x - 6, y + 13);
    ctx.fill();
    text(s, x, y, 15, '#2b2620');
  }

  /** 手前の自分の机：弁当・箸・教科書 */
  function drawDesk() {
    const P = player;
    // 机
    rr(10, 470, W - 20, 120, 10, '#c9955c');
    rr(10, 470, W - 20, 10, 10, '#deae74');
    // 弁当箱
    const bx = 112,
      by = 500,
      bw = 136,
      bh = 70;
    rr(bx - 4, by - 4, bw + 8, bh + 8, 10, '#1f1f24');
    rr(bx, by, bw, bh, 8, '#f6f2e6');
    // 食べ進みで減っていくおかず（左）とごはん（右）
    const left = 1 - P.eat;
    ctx.save();
    ctx.beginPath();
    ctx.rect(bx, by, bw, bh);
    ctx.clip();
    for (let i = 0; i < 4; i++) {
      if (left * 4 > i) {
        const ox = bx + 18 + (i % 2) * 30;
        const oy = by + 18 + Math.floor(i / 2) * 30;
        circle(ox, oy, 12, ['#c46a2b', '#f2d14b', '#4f9d4a', '#d9533a'][i]);
      }
    }
    rr(bx + 72, by + 6 + (1 - left) * 58, 58, 58 * left, 6, '#fff');
    if (left > 0.3) circle(bx + 101, by + 35, 7, '#d6304a'); // 梅干し
    ctx.restore();
    // 箸を持つ手（食べているときは口へ運ぶ）
    if (P.holding && P.cover <= 0) {
      const k = Math.abs(Math.sin(P.chew * 10));
      ctx.strokeStyle = '#6b3d1e';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(268, 560 - k * 40);
      ctx.lineTo(200, 520 - k * 60);
      ctx.moveTo(274, 556 - k * 40);
      ctx.lineTo(206, 512 - k * 60);
      ctx.stroke();
      circle(280, 566 - k * 40, 16, '#f1c9a5');
    }
    // 教科書：立てる（cover=1）と弁当が隠れる
    const c = P.cover;
    const bookH = 118 * c;
    if (c > 0.02) {
      rr(84, 586 - bookH, 192, bookH, 6, '#3d6fb6');
      rr(92, 586 - bookH + 6, 176, Math.max(0, bookH - 12), 4, '#5c8dd6');
      if (c > 0.6) {
        text('数学Ⅰ', 180, 586 - bookH + 34, 22, '#fff');
        text('教科書', 180, 586 - bookH + 62, 13, 'rgba(255,255,255,0.85)', 700);
      }
    }
    // 長押しの案内
    rr(30, 598, W - 60, 34, 17, P.holding ? '#e8573c' : 'rgba(0,0,0,0.35)');
    text(P.holding ? 'もぐもぐ…' : '長押しで食べる（離すと隠す）', W / 2, 615, 14, '#fff');
  }

  function drawHud() {
    rr(0, 0, W, 50, 0, 'rgba(20,30,24,0.85)');
    text(`⏱ ${time.toFixed(1)}秒`, 14, 17, 15, '#fff', 900, 'left');
    text(`🍱 ${player.count}個`, 14, 37, 13, '#ffe08a', 900, 'left');
    // 食べかけ
    rr(78, 32, 50, 8, 4, 'rgba(255,255,255,0.2)');
    rr(78, 32, 50 * player.eat, 8, 4, '#ffe08a');
    // 怒りゲージ
    text('怒り', 206, 25, 12, '#ffb3a6', 900, 'left');
    rr(236, 18, 108, 14, 7, 'rgba(255,255,255,0.2)');
    rr(236, 18, 108 * anger, 14, 7, '#e8473c');
  }

  /** ゲームオーバー：先生のブチギレ顔がズームイン・赤いフラッシュ */
  function drawOver() {
    const k = clamp(overT / 0.35, 0, 1);
    ctx.fillStyle = `rgba(200,20,20,${0.45 * Math.max(0, 1 - overT * 1.5)})`;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = `rgba(0,0,0,${0.5 * k})`;
    ctx.fillRect(0, 0, W, H);
    const r = lerp(26, 120, 1 - Math.pow(1 - k, 3));
    const x = 180 + (Math.random() - 0.5) * 8 * shake;
    const y = lerp(128, 280, k);
    drawFace(CFG.teacher, x, y, r);
    // 怒りマーク
    if (k > 0.6) {
      ctx.strokeStyle = '#e8273c';
      ctx.lineWidth = 6;
      const ax = x + r * 0.7,
        ay = y - r * 0.8;
      for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        ctx.beginPath();
        ctx.moveTo(ax + dx * 6, ay + dy * 16);
        ctx.quadraticCurveTo(ax + dx * 6, ay + dy * 6, ax + dx * 16, ay + dy * 6);
        ctx.stroke();
      }
    }
    if (k >= 1) {
      ctx.font = '900 22px sans-serif';
      const w = Math.min(W - 20, ctx.measureText(angryLine).width + 30);
      rr(W / 2 - w / 2, 430, w, 56, 16, '#fff');
      text(angryLine, W / 2, 458, Math.min(22, (22 * (W - 50)) / ctx.measureText(angryLine).width), '#c0392b');
    }
  }

  function draw() {
    ctx.save();
    if (shake > 0) ctx.translate((Math.random() - 0.5) * 14 * shake, (Math.random() - 0.5) * 14 * shake);
    drawRoom();
    drawTeacher();
    drawDesk();
    drawHud();
    ctx.restore();
    if (mode === 'over') drawOver();
  }

  // ───────── 画面（タイトル・リザルト） ─────────
  const $ = (id) => document.getElementById(id);
  const show = (id, v) => ($(id).hidden = !v);
  function showResult() {
    if (mode !== 'over') return;
    $('resBody').innerHTML = `<div style="font-size:30px;font-weight:900;margin:6px 0">${time.toFixed(1)}秒</div><div>完食した弁当：${player.count}個</div>`;
    show('result', true);
  }
  $('startBtn').onclick = startGame;
  $('retryBtn').onclick = startGame;
  $('toTitleBtn').onclick = () => {
    mode = 'title';
    show('result', false);
    show('title', true);
  };

  // ───────── 毎フレーム ─────────
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (mode === 'play') {
      time += dt;
      updatePlayer(dt);
      updateTeacher(dt);
    } else if (mode === 'over') {
      overT += dt;
      shake = Math.max(0, shake - dt * 1.2);
    }
    draw();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
