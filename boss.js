// ラスボス戦（弾幕シューティング）とエンディング
// 教室を上から見下ろす固定視点。弾は 2D キャンバス（360×640 の座標）に描き、オブジェクトプールで使い回す
export function createBoss(api) {
  const { CFG, W, H } = api;
  const BC = CFG.boss;
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rand = (a, b) => a + Math.random() * (b - a);

  // ───────── 画像（ボス・弾の絵は最初に1回だけ作る） ─────────
  const bossImg = new Image();
  bossImg.src = BC.image;
  const sprite = (w, h, draw) => {
    const c = document.createElement('canvas');
    c.width = w * 2;
    c.height = h * 2;
    const g = c.getContext('2d');
    g.scale(2, 2);
    draw(g);
    return c;
  };
  const SPR = {
    chalk: sprite(6, 16, (g) => {
      g.fillStyle = '#ffffff';
      g.strokeStyle = '#ff4d6d';
      g.lineWidth = 1;
      g.beginPath();
      g.roundRect(1, 1, 4, 14, 2);
      g.fill();
      g.stroke();
    }),
    eraser: sprite(24, 14, (g) => {
      g.fillStyle = '#3a4a8c';
      g.fillRect(1, 1, 22, 7);
      g.fillStyle = '#ddd6c4';
      g.fillRect(1, 8, 22, 5);
    }),
    dust: sprite(10, 10, (g) => {
      g.fillStyle = 'rgba(240,240,250,0.95)';
      g.beginPath();
      g.arc(5, 5, 4, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = '#7a8cff';
      g.stroke();
    }),
    paper: sprite(14, 14, (g) => {
      g.fillStyle = '#fffdf2';
      g.fillRect(1, 1, 12, 12);
      g.strokeStyle = '#ff5a3c';
      g.strokeRect(1, 1, 12, 12);
      g.fillStyle = '#999';
      for (let i = 0; i < 3; i++) g.fillRect(3, 4 + i * 3, 8, 1);
    }),
    orb: sprite(14, 14, (g) => {
      g.fillStyle = '#ff3b6b';
      g.beginPath();
      g.arc(7, 7, 6, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#fff';
      g.beginPath();
      g.arc(7, 7, 3, 0, Math.PI * 2);
      g.fill();
    }),
    meat: sprite(12, 12, (g) => {
      g.fillStyle = '#8a4a22';
      g.beginPath();
      g.arc(6, 6, 5, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#c77a3a';
      g.beginPath();
      g.arc(4.5, 4.5, 2, 0, Math.PI * 2);
      g.fill();
    }),
  };
  // 弾の当たりの半径と描く大きさ
  const KIND = {
    chalk: { r: 3, w: 6, h: 16, rot: true },
    eraser: { r: 8, w: 24, h: 14, rot: false },
    dust: { r: 4, w: 10, h: 10, rot: false },
    paper: { r: 5, w: 14, h: 14, rot: true },
    orb: { r: 5, w: 14, h: 14, rot: false },
  };

  // ───────── オブジェクトプール ─────────
  const pool = (n, make) => Array.from({ length: n }, make);
  const bullets = pool(900, () => ({ on: false, x: 0, y: 0, vx: 0, vy: 0, kind: 'orb', t: 0, grazed: false, land: 0, spin: 0, r: 4, scale: 1 }));
  const shots = pool(320, () => ({ on: false, x: 0, y: 0, vx: 0, vy: 0, dmg: 1, kind: 'meat', size: 1, pierce: false, hitPanel: false }));
  const sparks = pool(60, () => ({ on: false, x: 0, y: 0, t: 0, text: '' }));
  let bi = 0;
  function fire(kind, x, y, ang, spd, extra) {
    for (let k = 0; k < bullets.length; k++) {
      bi = (bi + 1) % bullets.length;
      const b = bullets[bi];
      if (b.on) continue;
      const sp = spd * (BC.bulletSpeed ?? 1);
      Object.assign(b, { on: true, x, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, kind, t: 0, grazed: false, land: 0, spin: 0, r: KIND[kind].r * bulletScale(), scale: bulletScale() }, extra);
      return b;
    }
    return null;
  }
  function shoot(x, y, vx, vy, dmg, kind = 'meat', size = 1, pierce = false) {
    const s = shots.find((s) => !s.on);
    if (s) Object.assign(s, { on: true, x, y, vx, vy, dmg, kind, size, pierce, hitPanel: false });
  }
  function spark(x, y, text = '') {
    const p = sparks.find((p) => !p.on);
    if (p) Object.assign(p, { on: true, x, y, t: 0, text });
  }
  const clearBullets = (score = false) => {
    for (const b of bullets) if (b.on) ((b.on = false), score && spark(b.x, b.y));
    laser = null;
  };

  // ───────── 状態 ─────────
  let S = null; // 戦いの状態
  let laser = null; // { x, y, ang, t }
  const bulletScale = () => (api.skillOn('hirashima') ? 0.6 : 1);
  const bulletSlow = () => (api.skillOn('yuta') ? CFG.skills.list.yuta.slow ?? 0.4 : 1);
  const SLOTS = [[-36, 8], [36, 8], [-22, 38], [22, 38], [0, 50], [-58, 26], [58, 26], [-44, 58], [44, 58], [0, 76]];

  /** 戦いの始まり（allies：退出した生徒） */
  function start(allies, replay = false) {
    clearBullets();
    for (const s of shots) s.on = false;
    S = {
      phase: 'intro',
      t: 0,
      replay,
      px: W / 2,
      py: 560,
      lives: BC.lives,
      bombs: BC.bombs,
      inv: 0,
      graze: 0,
      grazeStreak: 0,
      grazeT: 0,
      score: 0,
      fireT: 0,
      allies: allies.map((who, i) => ({ who, slot: SLOTS[i % SLOTS.length], x: 330, y: 60, fireT: Math.random() * 0.3, line: 0, power: 1 })),
      bx: W / 2,
      by: 150,
      bossIn: 0,
      pi: 0, // 段階
      hp: BC.phases[0].hp,
      card: 0, // 技名の表示
      pt: 0, // 段階の経過
      emitT: 0,
      emitT2: 0,
      spiral: 0,
      itaT: 0,
      hitFlash: 0,
      bomb: 0,
      endT: 0,
      clearTime: 0,
      fly: 0,
      tauntWho: null,
      tauntT: 0,
      dash: 0,
      ghost: 0,
      star: 0,
    };
  }

  // ───────── 毎フレーム ─────────
  function update(dt) {
    if (!S) return;
    S.t += dt;
    for (const p of sparks) if (p.on && (p.t += dt) > 0.5) p.on = false;
    if (S.phase === 'intro') return updateIntro(dt);
    if (S.phase === 'fight') return updateFight(dt);
    if (S.phase === 'lose') {
      if (S.t > 3) api.onLose(stats());
      return;
    }
    if (S.phase === 'win') {
      S.fly += dt;
      if (S.t > 4.6) {
        S.phase = 'ending';
        S.t = 0;
        api.onEnding();
      }
      return;
    }
    if (S.phase === 'ending') {
      if (S.t > ENDING.length * 2.6 + 1.5 && !S.endDone) {
        S.endDone = true;
        api.onEndingDone(stats());
      }
    }
  }
  const stats = () => ({ graze: S.graze, lives: S.lives, score: S.score, clearTime: S.clearTime, replay: S.replay });

  // 登場：分身が消える → 暗い教室にスポットライト → 「助けてくれ」→ ドーン！向井謙信 → 仲間が戻ってくる → 戦い
  const T_HELP = 1.0;
  const T_REVEAL = 3.4;
  const T_ALLY = 6.6;
  const T_FIGHT = 9.4;
  function updateIntro(dt) {
    const t = S.t;
    if (t > T_REVEAL && !S.revealed) {
      S.revealed = true;
      api.sfx.caught();
      api.shake(1);
      api.voice('nandeinno');
    }
    if (t > T_ALLY && !S.allyIn) {
      S.allyIn = true;
      if (S.allies.length) {
        api.sfx.bang();
        api.shake(0.7);
      }
    }
    // 仲間がドア（右上）から入ってきて並ぶ
    if (t > T_ALLY) for (const a of S.allies) ((a.x = lerp(a.x, S.px + a.slot[0], dt * 3)), (a.y = lerp(a.y, S.py + a.slot[1], dt * 3)));
    if (t > T_FIGHT) {
      S.phase = 'fight';
      S.t = 0;
      S.card = 2.2;
      api.sfx.banner();
    }
  }

  function updateFight(dt) {
    S.clearTime += dt;
    const P = BC.phases[S.pi];
    // 自機：なぞった分だけ動く（スマホ）。キーでも動く。集中で低速
    const focus = api.input.focus();
    const spd = focus ? BC.focusSpeed : BC.moveSpeed;
    const d = api.input.drag();
    const mv = api.input.move();
    S.px = clamp(S.px + d.x * (focus ? 0.5 : 1) + mv.x * spd * dt, 12, W - 12);
    S.py = clamp(S.py + d.y * (focus ? 0.5 : 1) + mv.y * spd * dt, 240, H - 16);
    S.inv = Math.max(0, S.inv - dt);
    S.bomb = Math.max(0, S.bomb - dt);
    S.hitFlash = Math.max(0, S.hitFlash - dt);
    S.itaT = Math.max(0, S.itaT - dt);
    S.ghost = Math.max(0, S.ghost - dt);
    if (S.dash > 0) S.dash -= dt;
    // ボスは左右に揺れる（向井の顔が見えるように動く）
    S.bx = W / 2 + Math.sin(S.clearTime * (0.6 + S.pi * 0.12)) * 95;
    S.by = 150 + Math.sin(S.clearTime * 1.3) * 12;
    // 自機と仲間の連射
    S.fireT -= dt;
    if (S.fireT <= 0) {
      S.fireT = BC.shotEvery;
      playerShot();
    }
    for (const a of S.allies) {
      a.x = lerp(a.x, S.px + a.slot[0], Math.min(1, dt * 10));
      a.y = lerp(a.y, S.py + a.slot[1], Math.min(1, dt * 10));
      a.fireT -= dt;
      if (a.fireT <= 0) {
        a.fireT = BC.allyEvery * (api.skillOn('yusuke') ? 0.45 : 1);
        const ang = Math.atan2(S.by - 110 - a.y, S.bx - 45 - a.x); // 向井の顔のほうへ
        shoot(a.x, a.y - 10, Math.cos(ang) * 460, Math.sin(ang) * 460, BC.allyDamage * a.power, 'meat', a.power > 1 ? 1.5 : 1);
      }
      if (a.line > 0) a.line -= dt;
    }
    // 仲間がときどき「ほらこいよ」と挑発
    if (S.allies.length && Math.random() < (BC.tauntChance ?? 0.05) * dt && !api.voiceBusy()) {
      const a = S.allies[Math.floor(Math.random() * S.allies.length)];
      if (api.voice('horakoiyo')) a.line = 1.4;
    }
    // ボスの攻撃（技名の表示中は待つ）
    if (S.card > 0) S.card -= dt;
    else {
      S.pt += dt;
      attack(P, dt * bulletSlow());
    }
    moveBullets(dt * bulletSlow());
    moveShots(dt);
    skillStg(dt);
    // グレイズが続いたら「危ない！危ない！」
    S.grazeT -= dt;
    if (S.grazeT <= 0) S.grazeStreak = 0;
    // 段階の終わり
    if (S.hp <= 0) {
      clearBullets(true);
      if (S.pi + 1 < BC.phases.length) {
        S.pi++;
        S.hp = BC.phases[S.pi].hp;
        S.pt = 0;
        S.card = 2.2;
        api.sfx.caught();
        api.shake(0.8);
      } else {
        S.phase = 'win';
        S.t = 0;
        api.sfx.caught();
        api.shake(1);
        api.win(stats());
      }
    }
  }

  function playerShot() {
    const me = api.me();
    const id = me?.id;
    const y = S.py - 14;
    // スキルによって弾が変わる［STG］
    if (api.skillOn('satake')) for (let k = -3; k <= 3; k++) shoot(S.px, y, k * 70, -480, BC.shotDamage, 'gunkan', 1.2);
    else if (api.skillOn('endo')) shoot(S.px, y, Math.sin(S.clearTime * 9) * 120, -420, BC.shotDamage * 2.2, 'plate', 1.4, true);
    else if (api.skillOn('miyazato')) {
      shoot(S.px - 6, y, 0, -620, BC.shotDamage, 'xlb');
      shoot(S.px + 6, y, 0, -620, BC.shotDamage, 'xlb');
      if (Math.random() < 0.08) shoot(S.px, y, 0, -300, BC.shotDamage * 8, 'nikuman', 3, true);
    } else if (api.skillOn('hoshino')) for (let k = 0; k < 6; k++) shoot(S.px, y, Math.cos(-Math.PI / 2 + (k - 2.5) * 0.35) * 460, Math.sin(-Math.PI / 2 + (k - 2.5) * 0.35) * 460, BC.shotDamage, 'star', 1.2);
    else {
      shoot(S.px - 5, y, 0, -560, BC.shotDamage);
      shoot(S.px + 5, y, 0, -560, BC.shotDamage);
    }
    void id;
  }

  // ───────── ボスの技 ─────────
  const aim = (x, y) => Math.atan2(S.py - y, S.px - x);
  function attack(P, dt) {
    const den = BC.density ?? 1;
    const ox = S.bx - 30;
    const oy = S.by + 20;
    S.emitT -= dt * den;
    S.emitT2 -= dt * den;
    if (S.pi === 0) {
      // チョーク乱れ撃ち：自機のほうへ扇形にばらまく＋ときどき輪
      if (S.emitT <= 0) {
        S.emitT = 0.75;
        const a = aim(ox, oy);
        for (let k = -4; k <= 4; k++) fire('chalk', ox, oy, a + k * 0.16, 170 + Math.abs(k) * 6);
        api.sfx.tick();
      }
      if (S.emitT2 <= 0) {
        S.emitT2 = 2.2;
        const r0 = Math.random() * 6;
        for (let k = 0; k < 20; k++) fire('chalk', ox, oy, r0 + (k / 20) * Math.PI * 2, 110);
      }
    } else if (S.pi === 1) {
      // 黒板消しの雨：上から降ってきて、着地で粉が広がる
      if (S.emitT <= 0) {
        S.emitT = 0.32;
        fire('eraser', rand(20, W - 20), 60, Math.PI / 2, rand(120, 190), { land: rand(300, 600) });
      }
      if (S.emitT2 <= 0) {
        S.emitT2 = 1.6;
        const a = aim(ox, oy);
        for (let k = -1; k <= 1; k++) fire('orb', ox, oy, a + k * 0.12, 210);
      }
    } else if (S.pi === 2) {
      // 宿題プリント渦巻き
      if (S.emitT <= 0) {
        S.emitT = 0.07;
        S.spiral += 0.21;
        for (let k = 0; k < 3; k++) fire('paper', ox, oy, S.spiral + (k * Math.PI * 2) / 3, 120, { spin: 1 });
      }
      if (S.emitT2 <= 0) {
        S.emitT2 = 1.4;
        const a = aim(ox, oy);
        for (let k = -2; k <= 2; k++) fire('chalk', ox, oy, a + k * 0.09, 230);
      }
    } else {
      // 最終技「強制補習」：残り時間が少ないほど激しい。チョークのレーザー（予告線のあとに発射）
      const I = clamp(S.pt / (P.timeLimit ?? 60), 0, 1);
      if (S.emitT <= 0) {
        S.emitT = lerp(0.11, 0.05, I);
        S.spiral += 0.17 + I * 0.08;
        const arms = 3 + Math.floor(I * 3);
        for (let k = 0; k < arms; k++) fire(k % 2 ? 'paper' : 'dust', ox, oy, S.spiral * (k % 2 ? -1 : 1) + (k * Math.PI * 2) / arms, 100 + I * 50, { spin: 1 });
      }
      if (S.emitT2 <= 0) {
        S.emitT2 = lerp(1.6, 0.8, I);
        const a = aim(ox, oy);
        for (let k = -3; k <= 3; k++) fire('chalk', ox, oy, a + k * 0.13, 200 + I * 60);
      }
      if (!laser && S.pt > 2 && Math.random() < dt / lerp(4, 1.8, I)) laser = { x: ox, y: oy, ang: aim(ox, oy), t: 0 };
    }
    if (laser) {
      laser.t += dt;
      if (laser.t > 1.0 && laser.t - dt <= 1.0) api.sfx.glass();
      if (laser.t > 1.6) laser = null;
    }
  }

  function moveBullets(dt) {
    const hitR = BC.hitRadius;
    const grazeR = BC.grazeRadius;
    const ghost = S.ghost > 0 || (api.skillOn('okada') && S.dash <= 0);
    for (const b of bullets) {
      if (!b.on) continue;
      b.t += dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.kind === 'eraser' && b.y >= b.land) {
        // 着地：粉が輪になって広がる
        b.on = false;
        const r0 = Math.random() * 6;
        for (let k = 0; k < 10; k++) fire('dust', b.x, b.y, r0 + (k / 10) * Math.PI * 2, 70);
        continue;
      }
      if (b.x < -30 || b.x > W + 30 || b.y < -30 || b.y > H + 30) {
        b.on = false;
        continue;
      }
      // バイク（藤田）は通り道の弾を消す
      if (S.dash > 0 && Math.hypot(b.x - S.px, b.y - S.py) < 40) {
        b.on = false;
        continue;
      }
      const d = Math.hypot(b.x - S.px, b.y - S.py);
      if (d < b.r + hitR && S.inv <= 0 && !ghost) {
        hit();
        return;
      }
      if (!b.grazed && d < b.r + grazeR) graze(b);
    }
    // レーザー（発射中だけ当たる）
    if (laser && laser.t > 1.0 && S.inv <= 0 && !ghost) {
      const dx = S.px - laser.x;
      const dy = S.py - laser.y;
      const along = dx * Math.cos(laser.ang) + dy * Math.sin(laser.ang);
      const off = Math.abs(-dx * Math.sin(laser.ang) + dy * Math.cos(laser.ang));
      if (along > 0 && off < 9 + hitR) hit();
    }
  }
  function graze(b) {
    b.grazed = true;
    S.graze++;
    S.score += BC.grazeScore;
    S.grazeStreak++;
    S.grazeT = 1.5;
    api.addGauge(CFG.skills.gaugeGraze ?? 0.01);
    api.sfx.graze();
    if (S.grazeStreak === (BC.abunaiGrazes ?? 6) && Math.random() < 0.6) api.abunai();
  }
  function hit() {
    S.lives--;
    S.inv = BC.invincible;
    clearBullets(); // 被弾したら画面の弾を消して立て直させる
    api.sfx.caught();
    api.shake(1);
    if (S.lives <= 0) {
      S.phase = 'lose';
      S.t = 0;
      api.sfx.shout();
    }
  }

  function moveShots(dt) {
    // 当たり判定（ボス画像の中の位置）
    const bw = BC.width;
    const bh = bw * (bossImg.naturalHeight / bossImg.naturalWidth || 1.29);
    const x0 = S.bx - bw / 2;
    const y0 = S.by - bh / 2;
    const fx = x0 + BC.face.x * bw;
    const fy = y0 + BC.face.y * bh;
    const fr = BC.face.r * bw;
    const pan = BC.panel;
    for (const s of shots) {
      if (!s.on) continue;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      if (s.y < -20 || s.x < -20 || s.x > W + 20) {
        s.on = false;
        continue;
      }
      if (Math.hypot(s.x - fx, s.y - fy) < fr + 5 * s.size) {
        S.hp -= s.dmg;
        S.score += 1;
        S.hitFlash = 0.08;
        api.addGauge(CFG.skills.gaugeBoss ?? 0.012);
        if (Math.random() < 0.3) spark(s.x, s.y);
        if (!s.pierce) s.on = false;
      } else if (s.x > x0 + pan.x0 * bw && s.x < x0 + pan.x1 * bw && s.y > y0 + pan.y0 * bh && s.y < y0 + pan.y1 * bh) {
        // 宮田先生のパネル：ダメージにならない
        s.on = false;
        if (S.itaT <= 0) {
          S.itaT = 0.7;
          spark(s.x, s.y, 'いたっ！');
          api.sfx.pop();
        }
      }
    }
  }

  /** ボム：仲間全員の「一斉射撃！」で画面の弾を全部消す */
  function bomb() {
    if (!S || S.phase !== 'fight' || S.bombs <= 0) return;
    S.bombs--;
    S.bomb = 1.6;
    S.inv = Math.max(S.inv, 2);
    clearBullets(true);
    S.hp -= 12;
    api.sfx.bang();
    api.shake(1);
  }

  /** スキル［STG］の続く効果 */
  function skillStg(dt) {
    void dt;
  }
  /** スキル［STG］が始まった瞬間 */
  function skillStart(id) {
    if (!S || S.phase !== 'fight') return;
    if (id === 'kano') S.inv = Math.max(S.inv, CFG.skills.list.kano.stgInv ?? 3); // 3位の実力：しばらく無敵
    if (id === 'fujita') ((S.dash = 1.2), (S.inv = Math.max(S.inv, 1.2))); // バイクで突進
    if (id === 'okada') S.ghost = CFG.skills.list.okada.ghostSec ?? 3; // 当たり判定が消える
  }
  function skillEnd(id) {
    if (!S) return;
    if (id === 'hoshino' && S.phase === 'fight') {
      // 流れ星がボスに落ちて大ダメージ
      S.star = 1.2;
      S.hp -= BC.phases[S.pi].hp * (CFG.skills.list.hoshino.starDamage ?? 0.08);
      api.sfx.secret();
    }
  }

  // ───────── 描画 ─────────
  function draw(g) {
    if (!S) return;
    const { text, rr, circle, drawFace, bubble } = api;
    const t = S.t;
    if (S.phase === 'ending') return drawEnding(g);
    // 暗い教室
    const dark = S.phase === 'intro' ? clamp(t / T_HELP, 0, 1) * 0.55 : 0.55;
    g.fillStyle = `rgba(5,5,15,${dark})`;
    g.fillRect(0, 0, W, H);
    if (S.phase === 'intro') {
      // スポットライトの中で宮田先生「……た、助けてくれ」
      if (t > T_HELP && t < T_REVEAL + 0.3) {
        const k = clamp((t - T_HELP) / 0.4, 0, 1);
        const sg = g.createRadialGradient(W / 2, 230, 10, W / 2, 230, 170);
        sg.addColorStop(0, `rgba(255,250,210,${0.35 * k})`);
        sg.addColorStop(1, 'rgba(255,250,210,0)');
        g.fillStyle = sg;
        g.fillRect(0, 0, W, H);
        if (t > T_HELP + 0.5) bubble(W / 2 + 40, 130, BC.helpLine);
      }
      if (t > T_REVEAL) {
        // ドーン！向井謙信
        const k = clamp((t - T_REVEAL) / 0.25, 0, 1);
        const sc = lerp(2.2, 1, k);
        const bw = 230 * sc;
        const bh = bw * (bossImg.naturalHeight / bossImg.naturalWidth || 1.29);
        if (bossImg.complete) g.drawImage(bossImg, W / 2 - bw / 2, 270 - bh / 2, bw, bh);
        if (t > T_REVEAL + 0.4) {
          rr(10, 448, W - 20, 54, 12, 'rgba(0,0,0,0.75)');
          g.font = '900 15px sans-serif';
          text(BC.revealLine, W / 2, 475, Math.min(15, (15 * (W - 40)) / g.measureText(BC.revealLine).width), '#fff');
        }
        if (t > T_REVEAL + 1.0) {
          rr(0, 512, W, 62, 0, 'rgba(140,0,20,0.9)');
          text('ラスボス', W / 2, 528, 13, '#ffe08a');
          text(BC.name, W / 2, 553, 28, '#fff', 400, 'center', api.FONT);
        }
      }
      if (t > T_ALLY && S.allies.length) {
        drawAllies(g);
        if (t < T_ALLY + 2.2) {
          rr(30, 92, W - 60, 46, 14, '#fff');
          text(`${S.allies.length}人の仲間「${BC.alliesLine}」`, W / 2, 115, 16, '#c0392b');
        }
      } else if (t > T_ALLY && t < T_ALLY + 2.2) {
        rr(30, 92, W - 60, 46, 14, 'rgba(255,255,255,0.9)');
        text('仲間はいない……1人で戦え！', W / 2, 115, 15, '#2b2620');
      }
      return;
    }
    // ボス（勝ったら吹っ飛ぶ）
    const bw = BC.width;
    const bh = bw * (bossImg.naturalHeight / bossImg.naturalWidth || 1.29);
    let bx = S.bx;
    let by = S.by;
    g.save();
    if (S.phase === 'win') {
      bx += S.fly * 120;
      by -= S.fly * 260 - S.fly * S.fly * 30;
      g.translate(bx, by);
      g.rotate(S.fly * 8);
      g.translate(-bx, -by);
    }
    if (bossImg.complete && (S.phase !== 'win' || S.fly < 1.6)) g.drawImage(bossImg, bx - bw / 2, by - bh / 2, bw, bh);
    if (S.hitFlash > 0) circle(bx - bw / 2 + BC.face.x * bw, by - bh / 2 + BC.face.y * bh, BC.face.r * bw, 'rgba(255,60,60,0.45)');
    g.restore();
    // 弾
    const base = g.getTransform();
    for (const b of bullets) {
      if (!b.on) continue;
      const K = KIND[b.kind];
      const w = K.w * b.scale;
      const h = K.h * b.scale;
      if (K.rot) {
        const a = b.spin ? b.t * 6 : Math.atan2(b.vy, b.vx) + Math.PI / 2;
        const c = Math.cos(a);
        const s = Math.sin(a);
        g.setTransform(base.a * c, base.b + base.a * s, -base.d * s, base.d * c, base.e + base.a * b.x, base.f + base.d * b.y);
        g.drawImage(SPR[b.kind], -w / 2, -h / 2, w, h);
      } else {
        g.setTransform(base);
        g.drawImage(SPR[b.kind], b.x - w / 2, b.y - h / 2, w, h);
      }
    }
    g.setTransform(base);
    // レーザー
    if (laser) {
      const L = 900;
      g.save();
      g.translate(laser.x, laser.y);
      g.rotate(laser.ang);
      if (laser.t < 1.0) {
        g.fillStyle = `rgba(255,60,60,${0.3 + 0.3 * Math.sin(laser.t * 30)})`;
        g.fillRect(0, -1, L, 2);
      } else {
        g.fillStyle = 'rgba(255,255,255,0.95)';
        g.fillRect(0, -8, L, 16);
        g.fillStyle = 'rgba(255,90,120,0.6)';
        g.fillRect(0, -12, L, 24);
      }
      g.restore();
    }
    // 古宮：次の攻撃の予告線
    if (api.skillOn('komiya') && S.phase === 'fight') {
      const a = aim(S.bx - 30, S.by + 20);
      g.strokeStyle = 'rgba(120,220,255,0.6)';
      g.setLineDash([6, 6]);
      g.lineWidth = 2;
      for (let k = -1; k <= 1; k++) {
        g.beginPath();
        g.moveTo(S.bx - 30, S.by + 20);
        g.lineTo(S.bx - 30 + Math.cos(a + k * 0.16) * 700, S.by + 20 + Math.sin(a + k * 0.16) * 700);
        g.stroke();
      }
      g.setLineDash([]);
    }
    // 自分と仲間の弾
    for (const s of shots) {
      if (!s.on) continue;
      if (s.kind === 'meat') g.drawImage(SPR.meat, s.x - 5 * s.size, s.y - 5 * s.size, 10 * s.size, 10 * s.size);
      else text({ gunkan: '🍣', plate: '🍽️', xlb: '🥟', nikuman: '🍙', star: '⭐' }[s.kind] || '●', s.x, s.y, 12 * s.size, '#fff');
    }
    for (const p of sparks) {
      if (!p.on) continue;
      if (p.text) text(p.text, p.x, p.y - p.t * 40, 15, '#ff5a5a');
      else circle(p.x, p.y, 3 + p.t * 16, `rgba(255,220,120,${1 - p.t * 2})`);
    }
    drawAllies(g);
    // 自機（顔）。当たり判定は顔の真ん中の点だけ
    const blink = S.inv > 0 && Math.floor(S.inv * 12) % 2 === 0;
    const me = api.me();
    if (S.phase !== 'lose' && !blink) {
      if (S.dash > 0) text('🏍️', S.px, S.py + 4, 34, '#fff');
      g.globalAlpha = S.ghost > 0 || api.skillOn('okada') ? 0.45 : 1;
      if (me) drawFace(me, S.px, S.py, 15);
      g.globalAlpha = 1;
    }
    if (api.input.focus() && S.phase === 'fight') {
      circle(S.px, S.py, BC.hitRadius + 2.5, '#e8273c');
      circle(S.px, S.py, BC.hitRadius, '#fff');
      g.strokeStyle = 'rgba(255,255,255,0.4)';
      g.beginPath();
      g.arc(S.px, S.py, BC.grazeRadius, 0, Math.PI * 2);
      g.stroke();
    }
    // 流れ星（星野）・一斉射撃（ボム）
    if (S.star > 0) {
      S.star -= 1 / 60;
      const k = 1 - S.star / 1.2;
      text('🌠', lerp(W + 20, S.bx, k), lerp(-20, S.by, k), 46, '#fff');
    }
    if (S.bomb > 0) {
      g.fillStyle = `rgba(255,240,200,${0.4 * Math.min(1, S.bomb)})`;
      g.fillRect(0, 0, W, H);
      text('一斉射撃！', W / 2, 330, 40, '#c0392b', 400, 'center', api.FONT);
    }
    drawBossHud(g);
    // 技名と決めゼリフ
    if (S.card > 0 && S.phase === 'fight') {
      const P = BC.phases[S.pi];
      const a = Math.min(1, S.card * 3, (2.2 - S.card) * 4);
      g.globalAlpha = a;
      rr(0, 260, W, 84, 0, 'rgba(120,0,30,0.85)');
      text(`第${S.pi + 1}の技`, W / 2, 278, 12, '#ffe08a');
      g.font = '900 24px sans-serif';
      text(P.name, W / 2, 302, Math.min(24, (24 * (W - 30)) / g.measureText(P.name).width), '#fff', 400, 'center', api.FONT);
      text(`「${P.line}」`, W / 2, 328, 14, '#ffe08a');
      g.globalAlpha = 1;
    }
    if (S.phase === 'lose') {
      // 向井謙信の高笑い
      if (bossImg.complete) {
        const sc = 1.6 + Math.sin(t * 20) * 0.03;
        g.drawImage(bossImg, W / 2 - (bw * sc) / 2, 250 - (bh * sc) / 2, bw * sc, bh * sc);
      }
      rr(14, 440, W - 28, 60, 14, '#fff');
      g.font = '900 17px sans-serif';
      text(BC.laughLine, W / 2, 470, Math.min(17, (17 * (W - 50)) / g.measureText(BC.laughLine).width), '#c0392b');
    }
    if (S.phase === 'win') {
      const k = clamp((t - 1.4) / 0.5, 0, 1);
      if (k > 0) {
        g.globalAlpha = k;
        drawFace(CFG.teacher, W / 2, 300, 70);
        rr(14, 400, W - 28, 64, 14, '#fff');
        g.font = '900 15px sans-serif';
        text(BC.winLine, W / 2, 432, Math.min(15, (15 * (W - 50)) / g.measureText(BC.winLine).width), '#2b5a3d');
        g.globalAlpha = 1;
      }
      text('撃破！', W / 2, 200, 46, '#ffe08a', 400, 'center', api.FONT);
    }
  }
  function drawAllies(g) {
    for (const a of S.allies) {
      if (a.power > 1) api.circle(a.x, a.y, 16, 'rgba(255,200,60,0.5)');
      api.drawFace(a.who, a.x, a.y, 11);
      if (a.line > 0) api.bubble(clamp(a.x, 60, W - 60), a.y - 30, 'ほらこいよ');
    }
    void g;
  }
  function drawBossHud(g) {
    const { text, rr } = api;
    rr(0, 0, W, 50, 0, 'rgba(20,10,20,0.85)');
    text(`❤️×${Math.max(0, S.lives)}`, 12, 16, 14, '#fff', 900, 'left');
    text(`💣×${S.bombs}`, 12, 36, 13, '#fff', 900, 'left');
    text(`グレイズ ${S.graze}`, 90, 36, 12, '#9fe8ff', 900, 'left');
    text(`${S.clearTime.toFixed(1)}秒`, 90, 16, 13, '#fff', 900, 'left');
    // 体力（段階ごと）
    const n = BC.phases.length;
    for (let i = 0; i < n; i++) {
      const x = 170 + i * 46;
      rr(x, 12, 42, 10, 4, 'rgba(255,255,255,0.2)');
      const k = i < S.pi ? 0 : i > S.pi ? 1 : clamp(S.hp / BC.phases[i].hp, 0, 1);
      rr(x, 12, 42 * k, 10, 4, i === S.pi ? '#ff4d6d' : '#a33');
    }
    text(BC.name, 255, 36, 12, '#ffb3c1', 900, 'center');
    if (S.phase === 'fight' && S.pi === BC.phases.length - 1) {
      const P = BC.phases[S.pi];
      const left = Math.max(0, (P.timeLimit ?? 60) - S.pt);
      text(`補習 あと${left.toFixed(0)}秒`, W - 8, 62, 12, left < 15 ? '#ff6b6b' : '#ffe08a', 900, 'right');
    }
    // 操作ボタン（集中・ボム）
    const btn = api.buttons();
    for (const b of btn) {
      if (b.id === 'focus') {
        api.circle(b.x, b.y, b.r, api.input.focus() ? '#3a8ee8' : 'rgba(0,0,0,0.5)');
        text('集中', b.x, b.y, 14, '#fff');
      }
      if (b.id === 'bomb') {
        api.circle(b.x, b.y, b.r, S.bombs > 0 ? '#e8573c' : 'rgba(0,0,0,0.4)');
        text('ボム', b.x, b.y, 12, '#fff');
      }
    }
    if (S.phase === 'fight' && S.clearTime < 4) text('画面をなぞって移動（指で隠れない）', W / 2, 628, 11, 'rgba(255,255,255,0.8)', 700);
    void g;
  }

  // ───────── エンディング：みんなで弁当 ─────────
  const ENDING = ['……お前ら、よくやった', '今日の早弁は見逃してやる', 'みんなで弁当にしよう', 'いただきます！', '〜 完 〜'];
  function startEnding(replay = false) {
    if (!S) start([], replay);
    S.phase = 'ending';
    S.t = 0;
    S.replay = replay || S.replay;
    S.endDone = false;
  }
  function drawEnding(g) {
    const { text, rr } = api;
    const t = S.t;
    g.fillStyle = 'rgba(255,170,90,0.12)';
    g.fillRect(0, 0, W, H);
    const i = Math.min(ENDING.length - 1, Math.floor(t / 2.6));
    const a = clamp((t - i * 2.6) / 0.4, 0, 1);
    g.globalAlpha = a;
    rr(20, 470, W - 40, 70, 16, 'rgba(255,255,255,0.92)');
    text(ENDING[i], W / 2, 505, i === ENDING.length - 1 ? 26 : 19, '#5c2a3d');
    g.globalAlpha = 1;
    text(i < 3 ? '宮田先生' : 'みんな', W / 2, 560, 16, '#fff');
  }

  return {
    start,
    update,
    draw,
    bomb,
    skillStart,
    skillEnd,
    startEnding,
    phase: () => S?.phase,
    introT: () => (S && S.phase === 'intro' ? S.t : 99),
    stats: () => (S ? stats() : null),
    T_HELP,
    T_REVEAL,
  };
}
