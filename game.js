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
  let ctx = cv.getContext('2d');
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

  // ───────── 効果音（Web Audio で作る） ─────────
  let ac = null;
  function audio() {
    if (!ac) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ac = new AC();
    }
    if (ac.state === 'suspended') ac.resume();
    return ac;
  }
  /** 音を1つ鳴らす。type：波形、f0→f1：音の高さの変化、vol：大きさ、len：長さ（秒） */
  function tone(type, f0, f1, vol, len, delay = 0) {
    const a = ac;
    if (!a) return;
    const t = a.currentTime + delay;
    const o = a.createOscillator();
    const g = a.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + len);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(a.destination);
    o.start(t);
    o.stop(t + len + 0.05);
  }
  /** ノイズ（シュッ・ガサッ）。hp：これより低い音を消す（高いほど軽い音） */
  function noise(vol, len, hp = 800, delay = 0) {
    const a = ac;
    if (!a) return;
    const t = a.currentTime + delay;
    const buf = a.createBuffer(1, Math.ceil(a.sampleRate * len), a.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    const src = a.createBufferSource();
    src.buffer = buf;
    const f = a.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = hp;
    const g = a.createGain();
    g.gain.value = vol;
    src.connect(f).connect(g).connect(a.destination);
    src.start(t);
  }
  const sfx = {
    chew: () => noise(0.05, 0.06, 2500), // もぐっ
    book: () => noise(0.12, 0.1, 1200), // 教科書をパタッ
    done: () => (tone('triangle', 880, 880, 0.15, 0.12), tone('triangle', 1320, 1320, 0.15, 0.2, 0.1)), // 完食
    chalk: () => noise(0.025, 0.03, 4000), // カッ
    warn: () => tone('sine', 300, 200, 0.12, 0.25), // ……ん？
    turn: () => noise(0.12, 0.18, 400), // バッ
    caught: () => (tone('square', 160, 60, 0.18, 0.5), tone('sawtooth', 420, 180, 0.12, 0.6, 0.05)), // ドーン！
    banner: () => [0, 0.12, 0.24].forEach((d) => tone('square', 110, 90, 0.12, 0.1, d)),
    // 怒鳴り声：ゆれる低いノコギリ波＋ガーッというノイズ＋ドンッ
    shout: () => {
      tone('square', 90, 40, 0.3, 0.5);
      noise(0.25, 0.6, 300);
      for (let i = 0; i < 6; i++) tone('sawtooth', 260 - i * 15, 200 - i * 15, 0.13, 0.12, i * 0.09);
    },
    secret: () => [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, f, 0.1, 0.4, i * 0.18)),
  };
  window.addEventListener('pointerdown', audio);
  window.addEventListener('keydown', audio);

  // ───────── 記録（ハイスコア・図鑑） ─────────
  const load = (k, d) => {
    try {
      return JSON.parse(localStorage.getItem(k)) ?? d;
    } catch {
      return d;
    }
  };
  const save = (k, v) => {
    try {
      localStorage.setItem(k, JSON.stringify(v));
    } catch {
      // 保存できなくても遊べる
    }
  };
  let best = load('hayaben.best', { time: 0, count: 0 });
  /** 図鑑：退出シーンを見た生徒の id */
  let zukan = new Set(load('hayaben.zukan', []));
  let newUnlocks = [];

  // ───────── ゲームの状態 ─────────
  let mode = 'title'; // title | play | over
  let time = 0; // 生存時間（秒）
  let anger = 0; // 先生の怒り（0〜1）
  const teacher = { state: 'writing', t: 0, dur: 3, feint: false, face: 0, chalk: 0, line: 0, chars: 0, twitch: 0 };
  const player = { holding: false, cover: 1, eat: 0, count: 0, chew: 0 };
  let me = null; // プレイヤーに選んだ生徒
  let pickReady = false; // 選択ボタンを作れるようになったか
  let npcs = []; // クラスメイト
  let cut = null; // 「出ていけ！」の場面 { npc, t }
  let banner = null; // 画面の真ん中に出す大きな文字 { text, sub, t }
  let duel = false; // 全員いなくなった：先生と一騎打ち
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
    npcs = makeNpcs();
    newUnlocks = [];
    cut = null;
    banner = null;
    duel = false;
    overT = 0;
    shake = 0;
    show('title', false);
    show('result', false);
    resultShown = false;
  }

  /** プレイヤーが見つかる状態か：食べている、または教科書を立てきれていない */
  const exposed = () => player.holding || player.cover < 1;

  function gameOver() {
    mode = 'over';
    overT = 0;
    shake = 1;
    player.holding = false;
    angryLine = CFG.teacher.angryLines[Math.floor(Math.random() * CFG.teacher.angryLines.length)];
    sfx.turn();
    sfx.shout();
  }

  // ───────── クラスメイト ─────────
  // 席：奥から3列（奥ほど小さい）。人数に合わせて1列の人数を増やす。x, y は頭の中心、s は大きさ
  const SEATS = [];
  {
    const need = Math.max(9, CFG.students.length - 1);
    const rows = [[290, 0.7], [346, 0.84], [404, 0.98]];
    rows.forEach(([y, s], ri) => {
      const cnt = Math.floor(need / 3) + (ri >= 3 - (need % 3) ? 1 : 0); // 余りは手前の列に
      const gap = Math.min(112, 300 / cnt) * (0.55 + s * 0.45);
      for (let c = 0; c < cnt; c++) SEATS.push({ x: 180 + (c - (cnt - 1) / 2) * gap, y, s });
    });
  }
  const DOOR = { x: -30, y: 250 };

  /** 退出の時刻（秒）：config の times があればそれ、なければ firstAt から約 interval 秒ごと */
  function exitTimes(n) {
    const S = CFG.exitSchedule;
    const out = [];
    let t = S.firstAt;
    for (let i = 0; i < n; i++) {
      out.push(S.times && S.times[i] !== undefined ? S.times[i] : t);
      t += S.interval + rand(-S.jitter, S.jitter);
    }
    return out;
  }

  function makeNpcs() {
    const others = CFG.students.filter((s) => s !== me);
    const order = CFG.exitOrder.map((id) => others.find((s) => s.id === id)).filter(Boolean);
    for (const s of others) if (!order.includes(s)) order.push(s); // 順番に書かれていない人は最後
    const times = exitTimes(order.length);
    // 席はランダムに
    const seats = SEATS.slice().sort(() => Math.random() - 0.5);
    return others.map((who, i) => ({
      who,
      seat: seats[i],
      state: 'seated', // seated | leaving | gone
      exitAt: times[order.indexOf(who)],
      hide: 1, // 教科書の立ち具合
      eating: false,
      chew: Math.random() * 10,
      next: rand(0.5, 2), // 次に食べる／休むを切りかえるまで
      walk: 0,
    }));
  }

  /** 先生の気配に合わせて隠す（性格で隠すタイミングが違う）。捕まる時刻を過ぎた人は夢中で食べ続ける */
  function updateNpcs(dt) {
    const T = teacher;
    for (const n of npcs) {
      if (n.state === 'leaving') {
        n.walk += dt / 2.6;
        if (n.walk >= 1) n.state = 'gone';
        continue;
      }
      if (n.state !== 'seated') continue;
      n.next -= dt;
      if (n.next <= 0) {
        n.eating = !n.eating;
        n.next = n.eating ? rand(1, 3) : rand(0.5, 2);
      }
      const p = n.who.personality;
      const danger =
        T.state === 'watching' || T.state === 'turning' || (T.state === 'warn' && (p === '慎重' || (p === 'ふつう' && T.t > 0.15)));
      const want = n.eating && (time >= n.exitAt || !danger);
      if (want) {
        n.hide = Math.max(0, n.hide - dt / 0.1);
        n.chew += dt;
      } else n.hide = Math.min(1, n.hide + dt / D.hideTime);
    }
  }

  /** 先生が振り向き終わった：時刻を過ぎたクラスメイトを1人捕まえる */
  function catchNpc() {
    const due = npcs.filter((n) => n.state === 'seated' && time >= n.exitAt).sort((a, b) => a.exitAt - b.exitAt)[0];
    if (!due) return;
    cut = { npc: due, t: 0 };
    player.holding = false;
    sfx.caught();
    if (!zukan.has(due.who.id)) {
      zukan.add(due.who.id);
      newUnlocks.push(due.who.name);
      save('hayaben.zukan', [...zukan]);
    }
  }

  function updateCut(dt) {
    cut.t += dt;
    if (cut.t < 2.6) return;
    const n = cut.npc;
    n.state = 'leaving';
    n.walk = 0;
    cut = null;
    anger = Math.min(1, anger + D.angerPerCatch);
    setState('watching', rand(D.watchMin, D.watchMax)); // 怒ったあと、もう一度こっちを見る
    const left = npcs.filter((x) => x.state === 'seated').length;
    if (left <= 1) sfx.banner();
    if (left === 1) banner = { text: '最後の1人！', sub: CFG.teacher.lastOneLine, t: 0 };
    if (left === 0) {
      duel = true;
      anger = Math.min(1, anger + 0.2);
      banner = { text: '一騎打ち！', sub: CFG.teacher.duelLine, t: 0 };
    }
  }

  // ───────── 先生の動き ─────────
  function updateTeacher(dt) {
    const T = teacher;
    T.t += dt;
    T.twitch = Math.max(0, T.twitch - dt * 4);
    switch (T.state) {
      case 'writing': // 黒板に書いている（安全）
        T.chalk += dt;
        if (Math.random() < dt * 5) sfx.chalk();
        if (T.t >= T.dur) {
          T.feint = Math.random() < feintProb();
          T.twitch = 1;
          setState('warn', warnDur());
          sfx.warn();
        }
        break;
      case 'warn': // 予兆：チョークが止まる・肩がピクッ・「……ん？」
        if (T.t >= T.dur) {
          if (!T.feint) sfx.turn();
          setState(T.feint ? 'writing' : 'turning', T.feint ? writeDur() : turnDur());
        }
        break;
      case 'turning':
        T.face = clamp(T.t / T.dur, 0, 1);
        if (T.t >= T.dur) {
          T.face = 1;
          setState('watching', rand(D.watchMin, D.watchMax));
          if (exposed()) return gameOver();
          catchNpc();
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
        const before = Math.floor(P.chew * 4);
        P.chew += dt;
        if (Math.floor(P.chew * 4) !== before) sfx.chew();
        if (P.eat >= 1) {
          P.eat = 0;
          P.count++;
          sfx.done();
        }
      }
    } else {
      if (P.cover === 0) sfx.book();
      P.cover = Math.min(1, P.cover + dt / D.hideTime); // 教科書を立てる
    }
  }

  // ───────── 入力（長押し） ─────────
  const press = (v) => {
    if (mode === 'play' && !cut) player.holding = v;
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
  // ───────── 顔写真 ─────────
  // 読み込めた写真だけ使う。見つからないときは名前入りの仮の丸のまま（止まらない）
  const faces = new Map();
  for (const who of [CFG.teacher, ...CFG.students]) {
    const img = new Image();
    img.onload = () => {
      faces.set(who, img);
      if (mode === 'title' && pickReady) buildPick(); // 選択ボタンの顔も写真にする
    };
    img.onerror = () => console.warn(`顔写真が見つかりません：${who.image}（仮の丸で表示します）`);
    img.src = who.image;
  }

  /** 顔（丸く切り抜いた写真）。写真の位置と大きさは config の offsetX / offsetY / scale で合わせる */
  function drawFace(who, x, y, r) {
    const img = faces.get(who);
    // 背景を透過した切り抜き写真（cutout: true）は丸で切らずに、頭の形のまま描く
    if (img && who.cutout) {
      const s = who.scale || 1;
      const size = 3 * r * s; // 画像の1辺。顔がだいたい丸の大きさに収まる
      ctx.drawImage(img, x - size / 2 + (who.offsetX || 0) * r, y - size * 0.556 + (who.offsetY || 0) * r, size, size);
      return;
    }
    circle(x, y, r + 1.5, '#2b2620');
    if (!img) {
      circle(x, y, r, nameColor(who.name));
      text(who.name, x, y, Math.max(7, r * 0.42), '#fff');
      return;
    }
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.clip();
    // 丸に収まるように短い辺を直径に合わせ、scale 倍してから offset だけずらす（顔の半径に対する割合）
    const k = ((2 * r) / Math.min(img.width, img.height)) * (who.scale || 1);
    const w = img.width * k;
    const h = img.height * k;
    ctx.drawImage(img, x - w / 2 + (who.offsetX || 0) * r, y - h / 2 + (who.offsetY || 0) * r, w, h);
    ctx.restore();
  }

  /** 別のキャンバスに顔を描く（タイトルの選択ボタン用） */
  function faceCanvas(g, who) {
    const keep = ctx;
    ctx = g;
    drawFace(who, 56, 56, 52);
    ctx = keep;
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

  function drawDoor() {
    rr(-6, 150, 26, 112, 3, '#8a5e33');
    rr(-2, 158, 16, 40, 2, '#cfe3ea');
    circle(15, 210, 2.5, '#d9b36b');
  }

  /** クラスメイト1人（席に座っている・出ていくところ） */
  function drawNpc(n) {
    let { x, y, s } = n.seat;
    const leaving = n.state === 'leaving';
    if (leaving) {
      // トボトボ歩いてドアへ（少し上下に揺れる）
      const k = n.walk;
      x = lerp(x, DOOR.x, k);
      y = lerp(y, DOOR.y, k) - Math.abs(Math.sin(k * 18)) * 3;
      s = lerp(s, 0.66, k);
    }
    if (!leaving) {
      // 机（席が空いても机は残る）
      rr(x - 32 * s, y + 24 * s, 64 * s, 16 * s, 3 * s, '#b07d47');
      rr(x - 32 * s, y + 38 * s, 64 * s, 6 * s, 2 * s, '#8a5e33');
    }
    if (n.state === 'gone') return;
    const eating = !leaving && n.hide <= 0.05;
    const bob = eating ? Math.sin(n.chew * 12) * 1.5 * s : 0;
    // 体（学ラン）
    rr(x - 22 * s, y + 10 * s, 44 * s, 30 * s, 10 * s, '#1e2a44');
    circle(x, y + 22 * s, 1.6 * s, '#d9b36b');
    circle(x, y + 30 * s, 1.6 * s, '#d9b36b');
    const tilt = leaving ? 0.35 : 0;
    ctx.save();
    ctx.translate(x, y + bob + (leaving ? 3 * s : 0));
    ctx.rotate(tilt);
    drawFace(n.who, 0, 0, 15 * s);
    ctx.restore();
    if (leaving) {
      // ズーン…
      ctx.strokeStyle = 'rgba(70,90,160,0.7)';
      ctx.lineWidth = 1.5;
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(x + i * 6 * s, y - 20 * s);
        ctx.lineTo(x + i * 6 * s, y - 10 * s);
        ctx.stroke();
      }
      return;
    }
    // 机の上：弁当（教科書を立てると隠れる）
    rr(x - 12 * s, y + 18 * s, 24 * s, 9 * s, 2 * s, '#f6f2e6');
    rr(x - 12 * s, y + 18 * s, 10 * s, 9 * s, 2 * s, '#e0a050');
    if (eating) {
      // 箸を口へ
      const k = Math.abs(Math.sin(n.chew * 10));
      ctx.strokeStyle = '#6b3d1e';
      ctx.lineWidth = 1.5 * s;
      ctx.beginPath();
      ctx.moveTo(x + 14 * s, y + 22 * s - k * 8 * s);
      ctx.lineTo(x + 2 * s, y + 8 * s - k * 6 * s);
      ctx.stroke();
      circle(x + 15 * s, y + 24 * s - k * 8 * s, 4 * s, '#f1c9a5');
    }
    const bh = 13 * s * n.hide; // 顔は隠さない高さ
    if (bh > 0.5) rr(x - 20 * s, y + 26 * s - bh, 40 * s, bh, 2 * s, '#3d6fb6');
    text(n.who.name, x, y + 50 * s, 9 * s + 1, 'rgba(40,25,10,0.8)', 900);
  }

  /** 「〇〇！出ていけ！」：先生の顔アップと、捕まった生徒 */
  function drawCut() {
    const t = cut.t;
    const n = cut.npc;
    const k = clamp(t / 0.25, 0, 1);
    ctx.fillStyle = `rgba(10,10,20,${0.75 * k})`;
    ctx.fillRect(0, 0, W, H);
    // 集中線
    ctx.strokeStyle = `rgba(255,255,255,${0.12 * k})`;
    ctx.lineWidth = 3;
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2 + t * 0.4;
      ctx.beginPath();
      ctx.moveTo(180 + Math.cos(a) * 120, 230 + Math.sin(a) * 120);
      ctx.lineTo(180 + Math.cos(a) * 520, 230 + Math.sin(a) * 520);
      ctx.stroke();
    }
    const r = lerp(30, 96, 1 - Math.pow(1 - k, 3));
    const jolt = t > 0.3 && t < 0.6 ? (Math.random() - 0.5) * 8 : 0;
    drawFace(CFG.teacher, 180 + jolt, 210, r);
    if (t > 0.3) {
      const line = CFG.teacher.catchLine.replace('{name}', n.who.name);
      ctx.font = '900 26px sans-serif';
      const tw = ctx.measureText(line).width;
      const size = Math.min(30, (30 * (W - 40)) / tw);
      rr(16, 326, W - 32, 60, 16, '#fff');
      text(line, W / 2, 356, size, '#c0392b');
    }
    if (t > 0.9) {
      // 捕まった生徒
      const sk = clamp((t - 0.9) / 0.25, 0, 1);
      drawFace(n.who, 120, 470, 40 * sk);
      if (t > 1.2) {
        ctx.font = '700 15px sans-serif';
        const w = Math.min(W - 180, ctx.measureText(n.who.exitLine).width + 22);
        rr(170, 452, w, 36, 12, 'rgba(255,255,255,0.92)');
        text(n.who.exitLine, 170 + w / 2, 470, Math.min(15, (15 * (w - 16)) / ctx.measureText(n.who.exitLine).width), '#2b2620', 700);
      }
    }
  }

  function drawBanner(dt) {
    banner.t += dt;
    const t = banner.t;
    if (t > 2.4) {
      banner = null;
      return;
    }
    const a = Math.min(1, t * 4, (2.4 - t) * 3);
    ctx.globalAlpha = a;
    rr(0, 250, W, 90, 0, 'rgba(160,20,30,0.85)');
    text(banner.text, W / 2, 285, 36, '#fff');
    text(banner.sub, W / 2, 322, 16, '#ffe08a');
    ctx.globalAlpha = 1;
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
    const seated = npcs.filter((n) => n.state === 'seated').length;
    text(duel ? '一騎打ち' : `残り ${seated + 1}人`, 140, 17, 12, duel ? '#ff9a8a' : '#cfe8d8', 900, 'left');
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
    // ブチギレ：顔を赤く
    ctx.globalCompositeOperation = 'multiply';
    circle(x, y, r, `rgba(255,${Math.round(lerp(255, 120, k))},${Math.round(lerp(255, 110, k))},1)`);
    ctx.globalCompositeOperation = 'source-over';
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
      rr(W / 2 - w / 2, 62, w, 56, 16, '#fff');
      text(angryLine, W / 2, 90, Math.min(22, (22 * (W - 50)) / ctx.measureText(angryLine).width), '#c0392b');
    }
  }

  function draw() {
    ctx.save();
    if (shake > 0) ctx.translate((Math.random() - 0.5) * 14 * shake, (Math.random() - 0.5) * 14 * shake);
    drawRoom();
    drawDoor();
    drawTeacher();
    for (const n of npcs) drawNpc(n);
    if (duel) {
      ctx.fillStyle = 'rgba(120,0,0,0.12)';
      ctx.fillRect(0, 0, W, H);
    }
    drawDesk();
    drawHud();
    ctx.restore();
    if (cut) drawCut();
    if (banner && !cut) drawBanner(lastDt);
    if (mode === 'over') drawOver();
    if (mode === 'secret') drawSecret();
  }

  /** 隠しシーン：図鑑を全部解放したときの、宮田先生の特別なひとこと */
  let secretT = 0;
  function drawSecret() {
    const lines = CFG.teacher.secretLines;
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#f6b26b');
    g.addColorStop(1, '#7a3d5c');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    // 夕日の差す窓
    ctx.fillStyle = 'rgba(255,240,200,0.25)';
    for (let i = 0; i < 3; i++) ctx.fillRect(30 + i * 110, 60, 80, 150);
    const k = clamp(secretT / 0.8, 0, 1);
    drawFace(CFG.teacher, 180, 300 - k * 20, 90);
    text('宮田先生', 180, 410, 18, '#fff');
    const i = Math.min(lines.length - 1, Math.floor(secretT / 2.4));
    if (secretT > 0.8) {
      ctx.font = '900 18px sans-serif';
      const tw = ctx.measureText(lines[i]).width;
      rr(20, 440, W - 40, 70, 16, 'rgba(255,255,255,0.92)');
      text(lines[i], W / 2, 475, Math.min(18, (18 * (W - 70)) / tw), '#5c2a3d');
    }
    text('タップでもどる', W / 2, 600, 12, 'rgba(255,255,255,0.8)', 700);
  }

  // ───────── 画面（タイトル・リザルト） ─────────
  const $ = (id) => document.getElementById(id);
  const show = (id, v) => ($(id).hidden = !v);
  let resultShown = false;
  function showResult() {
    if (mode !== 'over') return;
    resultShown = true;
    const out = npcs.filter((n) => n.state !== 'seated').map((n) => n.who.name);
    const newBest = time > best.time;
    const prev = best;
    if (newBest || player.count > best.count) {
      best = { time: Math.max(best.time, time), count: Math.max(best.count, player.count) };
      save('hayaben.best', best);
    }
    $('resBody').innerHTML = `${newBest ? '<div class="newbest">ハイスコア更新！</div>' : ''}
      <div style="font-size:30px;font-weight:900;margin:2px 0">${time.toFixed(1)}秒</div>
      <div>完食した弁当：<b>${player.count}個</b></div>
      <div class="sub" style="margin-top:4px">退出させられたクラスメイト：${out.length ? out.join('、') : 'なし'}</div>
      ${newUnlocks.length ? `<div style="margin-top:4px;font-weight:900;color:#c0392b">図鑑に追加：${newUnlocks.join('、')}</div>` : ''}
      <div class="sub" style="margin-top:4px">ハイスコア ${Math.max(prev.time, time).toFixed(1)}秒 ／ 最多 ${best.count}個</div>`;
    show('result', true);
  }

  // ───────── 図鑑 ─────────
  function showZukan() {
    mode = 'title';
    cut = null;
    show('title', false);
    show('zukan', true);
    const all = CFG.students.every((s) => zukan.has(s.id));
    const box = $('zukanGrid');
    box.innerHTML = '';
    for (const s of CFG.students) {
      const open = zukan.has(s.id);
      const b = document.createElement('button');
      b.className = 'face' + (open ? '' : ' lock');
      const c = document.createElement('canvas');
      c.width = c.height = 112;
      if (open) faceCanvas(c.getContext('2d'), s);
      else silhouette(c.getContext('2d'));
      b.appendChild(c);
      b.insertAdjacentHTML('beforeend', `<span>${open ? s.name : '？？？'}</span>`);
      if (open) b.onclick = () => replay(s);
      box.appendChild(b);
    }
    // 全員解放で隠しシーン
    const sec = $('secretBtn');
    sec.hidden = !all;
    $('zukanNote').textContent = all
      ? '全員そろった！宮田先生から何かあるようだ…'
      : `${zukan.size} / ${CFG.students.length} 人。生き残って退出シーンを見ると解放（自分以外の人で遊ぶと、その人にも会える）`;
  }
  function silhouette(g) {
    g.fillStyle = '#4a4438';
    g.beginPath();
    g.arc(56, 56, 52, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#f0e8d4';
    g.font = '900 40px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('？', 56, 58);
  }
  /** 図鑑から退出シーンを見直す */
  function replay(who) {
    show('zukan', false);
    mode = 'replay';
    npcs = [];
    cut = { npc: { who }, t: 0 };
    sfx.caught();
  }
  function playSecret() {
    show('zukan', false);
    mode = 'secret';
    secretT = 0;
    sfx.secret();
  }
  cv.addEventListener('pointerdown', () => {
    if (mode === 'secret' && secretT > 1) showZukan();
  });
  $('zukanBtn').onclick = showZukan;
  $('zukanBack').onclick = () => {
    show('zukan', false);
    show('title', true);
  };
  $('secretBtn').onclick = playSecret;
  // プレイヤーを選ぶ（前回選んだ人を覚えておく）
  const pick = $('pick');
  me = CFG.students.find((s) => s.id === localStorage.getItem('hayaben.me')) || null;
  function buildPick() {
    pick.innerHTML = '';
    for (const s of CFG.students) {
      const b = document.createElement('button');
      b.className = 'face' + (s === me ? ' on' : '');
      const c = document.createElement('canvas');
      c.width = c.height = 112;
      const g = c.getContext('2d');
      faceCanvas(g, s);
      b.appendChild(c);
      b.insertAdjacentHTML('beforeend', `<span>${s.name}</span>`);
      b.onclick = () => {
        me = s;
        localStorage.setItem('hayaben.me', s.id);
        buildPick();
      };
      pick.appendChild(b);
    }
    $('startBtn').disabled = !me;
    $('startBtn').textContent = me ? `${me.name}でスタート` : '自分を選んでね';
  }
  pickReady = true;
  buildPick();
  $('startBtn').onclick = () => me && startGame();
  $('retryBtn').onclick = startGame;
  $('toTitleBtn').onclick = () => {
    mode = 'title';
    show('result', false);
    show('title', true);
  };

  // ───────── 毎フレーム ─────────
  let last = performance.now();
  let lastDt = 0;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    lastDt = dt;
    if (mode === 'replay') {
      cut.t += dt;
      if (cut.t > 2.8) showZukan();
    } else if (mode === 'secret') {
      secretT += dt;
      if (secretT > CFG.teacher.secretLines.length * 2.4 + 1.5) showZukan();
    } else if (mode === 'play' && cut) updateCut(dt);
    else if (mode === 'play') {
      time += dt;
      updatePlayer(dt);
      updateTeacher(dt);
      updateNpcs(dt);
    } else if (mode === 'over') {
      overT += dt;
      shake = Math.max(0, shake - dt * 1.2);
      if (overT > 1.8 && !resultShown) showResult();
    }
    draw();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
