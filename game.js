// ミヤタカンタにバレずに早弁せよ（本体）
// 教室・先生・クラスメイトは scene3d.js（Three.js）で3Dに描き、文字や演出はその上の 2D キャンバス（縦長 360×640 の座標）に重ねる
import { createView } from './scene3d.js?v=20261220a';
import { createBoss } from './boss.js?v=20261220a';
(() => {
  'use strict';
  const CFG = window.HAYABEN_CONFIG;
  const URLP = new URLSearchParams(location.search);
  const D = CFG.difficulty;
  const RK = CFG.ranking || { enabled: false };
  // 見出し・バナー・カットイン用のWebフォント（読み込めないときはいつものフォント）
  const BODY_FONT = '"Hiragino Maru Gothic ProN", "Hiragino Sans", "Noto Sans JP", sans-serif';
  const FONT = `"Dela Gothic One", ${BODY_FONT}`;
  // canvas の文字は自動で読み込まれないので、使う字（設定の文字ぜんぶ）を先に読み込む
  document.fonts?.load(`20px "Dela Gothic One"`, [...new Set(JSON.stringify(CFG) + '0123456789第回位個秒ランキング発表最下位脱落危険')].join('')).catch(() => {});
  const W = 360;
  const H = 640;

  // ───────── スマホでズームさせない（iOS Safari・LINE のブラウザ対策） ─────────
  for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
  let lastTouchEnd = 0;
  document.addEventListener(
    'touchend',
    (e) => {
      const now = performance.now();
      // 短い間隔の2回目のタップ（ダブルタップのズーム）を止める。画面のパネルのボタンは touch-action で止まっているので除く
      if (now - lastTouchEnd < 350 && !e.target.closest?.('.panel, button')) e.preventDefault();
      lastTouchEnd = now;
    },
    { passive: false },
  );
  document.addEventListener('touchmove', (e) => e.touches.length > 1 && e.preventDefault(), { passive: false }); // ピンチ

  // ───────── 画面の大きさ ─────────
  const cv = document.getElementById('game');
  let ctx = cv.getContext('2d');
  const view = createView(document.getElementById('three'), CFG);
  let scale = 1;
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    scale = Math.min(window.innerWidth / W, window.innerHeight / H);
    cv.style.width = W * scale + 'px';
    cv.style.height = H * scale + 'px';
    cv.width = Math.round(W * scale * dpr);
    cv.height = Math.round(H * scale * dpr);
    ctx.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0);
    view.resize(W * scale, H * scale, dpr);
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
    // びっくり登場
    step: (v = 1) => tone('sine', 120, 55, 0.3 * v, 0.09), // 足音
    skill: () => (noise(0.2, 0.35, 1500), [660, 880, 1320].forEach((f, i) => tone('square', f, f * 1.5, 0.1, 0.12, i * 0.07))), // カットイン
    ready: () => tone('triangle', 1200, 1800, 0.08, 0.15), // スキルゲージ満タン
    graze: () => tone('sine', 1800, 2400, 0.035, 0.04), // グレイズ
    bang: () => (tone('square', 85, 35, 0.3, 0.35), noise(0.3, 0.3, 150)), // バーン！
    glass: () => {
      noise(0.4, 0.8, 2500);
      for (let i = 0; i < 6; i++) tone('triangle', 2400 + i * 330, 1800, 0.06, 0.25, i * 0.05);
    }, // ガシャーン！
    rattle: () => noise(0.14, 0.05, 500), // ガタガタ
    creak: () => tone('sawtooth', 190, 105, 0.05, 0.4), // ギシ…
    dust: () => noise(0.03, 0.15, 5000), // パラパラ
    shiver: () => tone('sine', 520, 470, 0.06, 0.3), // ゾクッ
    pop: () => tone('triangle', 220, 760, 0.16, 0.2), // ニュッ
    feint: () => (tone('sine', 620, 900, 0.08, 0.14), tone('sine', 700, 1000, 0.08, 0.14, 0.18)),
    crack: () => tone('square', 1900, 900, 0.04, 0.05), // ピキッ
    rumble: () => tone('sine', 70, 50, 0.2, 0.55), // ゴゴゴ
    swish: () => noise(0.08, 0.12, 2600), // シュッ
    tick: () => tone('square', 2300, 2300, 0.03, 0.02), // チクタク
  };
  // ───────── ボイス（遠藤）。最初に画面に触れたときに読み込む（スマホでも鳴るように） ─────────
  const VC = CFG.voices || { enabled: false };
  const HV = VC.horakoiyo || { on: false };
  const voiceBuf = {};
  let voicesLoading = false;
  function loadVoices() {
    if (voicesLoading || !ac || !VC.enabled) return;
    voicesLoading = true;
    for (const k of ['horakoiyo', 'nandeinno', 'abunai']) {
      const v = VC[k];
      if (!v || !v.on) continue;
      fetch(v.file)
        .then((r) => r.arrayBuffer())
        .then((b) => new Promise((ok, ng) => ac.decodeAudioData(b, ok, ng)))
        .then((buf) => (voiceBuf[k] = buf))
        .catch(() => console.warn(`ボイスが読み込めません：${v.file}`));
    }
  }
  // ボイスが重ならないように、いま鳴っているボイスが終わる時刻を覚えておく
  let voiceEnd = 0;
  let voiceSrc = null;
  const voiceBusy = () => !!ac && ac.currentTime < voiceEnd + 0.15;
  /** ボイスを鳴らす。muffled：廊下から聞こえるこもった小さな声 */
  function voice(k, muffled = false) {
    const buf = voiceBuf[k];
    if (!ac || !buf || !VC.enabled || !VC[k]?.on) return false;
    if (k === 'nandeinno' && voiceSrc) {
      try {
        voiceSrc.stop(); // 本物の登場は必ず鳴らす（ほかのボイスは止めて重ねない）
      } catch {
        // もう止まっている
      }
      voiceEnd = 0;
    }
    voiceEnd = Math.max(voiceEnd, ac.currentTime + buf.duration);
    const src = ac.createBufferSource();
    src.buffer = buf;
    const g = ac.createGain();
    g.gain.value = (VC.volume ?? 1) * (muffled ? HV.hallwayVolume ?? 0.35 : 1);
    let node = src;
    if (muffled) {
      const f = ac.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 650;
      src.connect(f);
      node = f;
    }
    node.connect(g).connect(ac.destination);
    src.start();
    voiceSrc = src;
    return true;
  }

  // ───────── 「危ない！危ない！」：先生が振り向きそうなとき・見つからずに済んだとき ─────────
  const AV = VC.abunai || { on: false };
  let abunaiAt = 0; // この時刻までは言わない（言いすぎないように）
  let abunaiWho = null; // しゃべる生徒（その回のあいだは同じ人）
  function pickAbunaiWho() {
    const ok = (n) => n.state === 'seated' && n.who.id !== HV.who;
    if (AV.who) return npcs.find((n) => n.who.id === AV.who && n.state === 'seated') || null;
    if (abunaiWho && ok(abunaiWho)) return abunaiWho;
    const c = npcs.filter(ok);
    abunaiWho = c.length ? c[Math.floor(Math.random() * c.length)] : null;
    return abunaiWho;
  }
  /** kind：'warn'（振り向きそう）か 'safe'（見つからずに済んだ） */
  function tryAbunai(kind) {
    if (!VC.enabled || !AV.on || mode !== 'play' || cut || amb || time < abunaiAt || voiceBusy()) return;
    if (Math.random() > (kind === 'warn' ? AV.warnChance ?? 0.6 : AV.safeChance ?? 0.5)) return;
    const n = pickAbunaiWho();
    if (!n || !voice('abunai')) return;
    n.abunai = voiceBuf.abunai.duration;
    abunaiAt = time + rand(AV.intervalMin ?? 4, AV.intervalMax ?? 8);
  }
  const unlockAudio = () => (audio(), loadVoices());
  window.addEventListener('pointerdown', unlockAudio);
  window.addEventListener('keydown', unlockAudio);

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
  let rank = { next: 1e9, iv: 0, n: 0 }; // ランキング発表の予定 { next: 次の発表の時刻, iv: 今の間隔, n: 発表した回数 }
  let rankAnn = null; // 発表の演出 { t, who: 脱落する人（npc か 'me'）, reason, list }
  let patrolStartT = 1e9; // 見回りが始まる時刻（一騎打ちになってから決まる）
  let overT = 0; // ゲームオーバーの演出の経過
  let angryLine = '';
  let shake = 0;
  // 後半のびっくり登場
  const SP = CFG.surprise || { enabled: false, kinds: {} };
  let amb2 = null; // 同時に起きるもう1か所（いつもフェイント）
  let amb = null; // いま起きている登場 { kind, phase: omen|appear|stay|feint, t, dur, feint, npc, look, broken, tick }
  let trip = null; // 職員室へ出ていってから戻るまで { feints, count, last }
  let lastTripEnd = -999;
  const seenKinds = new Set(); // この回にもう出た登場（まだの登場を優先して、全種類が見られるようにする）
  let tauntAt = 0; // 次に遠藤が「ほらこいよ」と言う時刻
  let hallT = 0; // 廊下から声が聞こえている残り時間
  let overKind = null; // どこから現れた先生にやられたか（黒板の前なら null）
  let stagePhase = 'class'; // class（教室：通常・びっくり登場・見回り） | tps | boss | ending
  let stageIntro = null; // 段階が切りかわるときの演出 { kind, t }
  function bossBomb() {} // ラスボス戦で入れる
  let replaying = false; // 図鑑から登場シーンを見直している
  /** 図鑑：やられた登場の種類 */
  let ambZukan = new Set(load('hayaben.ambush', []));

  /** 終盤にどれだけ近いか（0〜1）。怒りでも早まる */
  const late = () => clamp(time / D.lateAt + anger * 0.5, 0, 1);
  const writeDur = () => rand(lerp(D.writeMin, D.writeMinLate, late()), lerp(D.writeMax, D.writeMaxLate, late()));
  const warnDur = () => rand(D.warnMin, Math.max(D.warnMin, lerp(D.warnMax, D.warnMin + 0.1, late()))) * (skillOn('hirashima') ? SK.list.hirashima.warnMul ?? 2 : 1);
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
    rank = { next: RK.firstAt ?? 15, iv: RK.interval ?? 9, n: 0 };
    rankAnn = null;
    patrolStartT = RK.enabled ? 1e9 : ST.patrolAt;
    amb = amb2 = null;
    trip = null;
    lastTripEnd = -999;
    seenKinds.clear();
    overKind = null;
    replaying = false;
    tauntAt = rand(HV.firstMin ?? 10, HV.firstMax ?? 20); // 最初の1回は必ずこのあいだに
    hallT = 0;
    abunaiAt = 0;
    abunaiWho = null;
    overT = 0;
    shake = 0;
    Object.assign(skill, { gauge: URLP.get('skill') === 'full' ? 1 : 0, t: 0, cut: 0, flash: 0, shield: 0, grace: 0, freeze: 0, plate: null }); // ?skill=full で満タンから
    skillFx = [];
    overRetort = '';
    stagePhase = 'class';
    stageIntro = null;
    tp = null;
    vanish = 0;
    pat = null;
    fans = [];
    patrolStarted = false;
    npcCatchAt = 0;
    seenNow = nearNow = false;
    sayLine = null;
    stageBanners = new Set();
    show('title', false);
    // ?stage=surprise / patrol / tps / boss：その段階から始める（それまでに捕まるはずの人は退出済み）
    const jump = { surprise: SP.startAt, patrol: ST.patrolAt, tps: ST.tpsAt, boss: ST.tpsAt + ST.tpsDuration }[URLP.get('stage')];
    if (jump != null) {
      time = Math.max(0, jump - 0.3);
      // 飛ばした段階のバナーは出さない
      if (time > SP.startAt + 1) stageBanners.add('surprise');
      if (time > ST.patrolAt + 1) stageBanners.add('patrol');
      if (['patrol', 'tps', 'boss'].includes(URLP.get('stage'))) {
        // 見回りより後から始めるときは、ランキングで全員脱落したことにする
        for (const n of npcs) n.state = 'gone';
        duel = true;
        patrolStartT = ST.patrolAt;
      }
      if (URLP.get('stage') === 'boss') startBossIntro();
      setState('writing', 0.5);
    }
    show('result', false);
    resultShown = false;
  }

  /** プレイヤーが見つかる状態か：食べている、または教科書を立てきれていない */
  const exposed = () => player.holding || player.cover < 1;

  function gameOver(kind = null) {
    mode = 'over';
    overT = 0;
    shake = 1;
    player.holding = false;
    overKind = kind;
    const OVER = { patrol: PT.overLine, tpsSeen: TP.overSeen, tpsBump: TP.overBump, tpsSus: TP.overSus };
    angryLine = (kind && (SP.kinds[kind]?.overLine || OVER[kind])) || CFG.teacher.angryLines[Math.floor(Math.random() * CFG.teacher.angryLines.length)];
    if (kind && SP.kinds[kind] && !replaying && !ambZukan.has(kind)) {
      ambZukan.add(kind);
      save('hayaben.ambush', [...ambZukan]);
      newUnlocks.push(`先生「${SP.kinds[kind].title}」`);
    }
    overRetort = skill.t > 0 && mySkill() ? `${me.name}「${mySkill().overLine}」` : '';
    sfx.turn();
    sfx.shout();
  }
  let overRetort = '';

  // ───────── クラスメイト ─────────
  // 席の位置は 3D の教室（scene3d.js）が決める
  const SEATS = view.seats;

  function makeNpcs() {
    const others = CFG.students.filter((s) => s !== me);
    // 席はランダムに
    const seats = SEATS.slice().sort(() => Math.random() - 0.5);
    return others.map((who, i) => {
      const pr = (RK.pace || {})[who.personality] || [0.7, 0.9];
      return {
        who,
        seat: seats[i],
        state: 'seated', // seated | leaving | gone
        exitAt: Infinity, // 退出はランキング発表で決まる
        ate: 0, // 食べた弁当の数（小数）
        pace: rand(pr[0], pr[1]), // 標準ペースの何倍か
        band: 1, // 追いつき補正（ゆっくり変わる）
        hide: 1, // 教科書の立ち具合
        eating: false,
        chew: Math.random() * 10,
        next: rand(0.5, 2), // 次に食べる／休むを切りかえるまで
        walk: 0,
      };
    });
  }

  // ───────── 最下位脱落（ランキング発表） ─────────
  /** 先生が黒板を向いていて、食べても安全なとき（クラスメイトはこの間だけ食べ進む＝標準ペース） */
  const safeNow = () => !amb && !cut && ['writing', 'leaving', 'away', 'window'].includes(teacher.state);
  const myTotal = () => player.count + player.eat;
  const rampMul = () => 1 + ((RK.rampPerMin ?? 0) * time) / 60;
  function updateRanking(dt) {
    if (!RK.enabled || duel || stagePhase !== 'class') return;
    const pt = myTotal();
    const safe = safeNow();
    for (const n of npcs) {
      if (n.state !== 'seated') continue;
      // 追いつき補正：プレイヤーに迫ると少し遅く、大差で負けていると少し粘る
      const d = n.ate - pt;
      let target = 1;
      if (d + RK.catchupBias > 0) target = 1 - RK.catchupDown * Math.tanh((d + RK.catchupBias) / RK.catchupScale);
      else if (-d > RK.catchupUpFrom) target = 1 + RK.catchupUp * Math.tanh((-d - RK.catchupUpFrom) / RK.catchupScale);
      n.band += (target - n.band) * Math.min(1, dt * RK.catchupRate);
      n.rate = n.pace * rampMul() * n.band; // 標準ペースの何倍か（?debug=1 で表示）
      if (safe) n.ate += D.eatSpeed * n.rate * dt;
    }
    // 発表：先生が黒板の前にいて、びっくり登場の途中でないとき
    if (time >= rank.next && !amb && !cut && !stageIntro && skill.cut <= 0 && ['writing', 'leaving', 'away'].includes(teacher.state)) startRankAnn();
  }
  /** いまの順位（多い順）。同じ数ならプレイヤーが上 */
  function rankList() {
    const list = npcs.filter((n) => n.state === 'seated').map((n) => ({ who: n.who, n, v: n.ate, c: Math.floor(n.ate) }));
    list.push({ who: me, n: 'me', v: myTotal(), c: player.count });
    return list.sort((a, b) => b.c - a.c || (a.n === 'me' ? -1 : b.n === 'me' ? 1 : b.v - a.v));
  }
  function startRankAnn() {
    // 先生は黒板の前に戻ってこっちを向く
    trip = null;
    lastTripEnd = time;
    teacherX = 0;
    teacher.face = 1;
    setState('watching', 99);
    player.holding = false;
    const list = rankList();
    const last = list[list.length - 1];
    const R = RK.reasons || ['出ていけ！'];
    rankAnn = { t: 0, list, who: last.n, reason: R[Math.floor(Math.random() * R.length)], num: rank.n + 1 };
    rank.n++;
    rank.iv = Math.max(RK.minInterval ?? 4, rank.iv * (rank.n > 1 ? RK.decay ?? 0.88 : 1));
    rank.next = time + rank.iv;
    sfx.banner();
  }
  function updateRankAnn(dt) {
    const A = rankAnn;
    const was = A.t;
    A.t += dt;
    if (was < 1.1 && A.t >= 1.1) (sfx.turn(), (shake = 0.5)); // 最下位が決まる
    if (A.t < (RK.announceTime ?? 2.4)) return;
    rankAnn = null;
    if (A.who === 'me') return playerOut(A.reason);
    catchNpc(A.who, A.reason);
  }
  /** プレイヤーが最下位：理由を言われて教室から出ていく */
  function playerOut(reason) {
    gameOver('rank');
    angryLine = reason;
  }
  // 脱落して出ていく自分（ドアまで歩く道）
  const OUT_PATH = [[0, 0.7], [2.6, 0.7], [2.6, -6.2], [2.45, -6.95]];
  function outAvatar() {
    if (mode !== 'over' || overKind !== 'rank' || overT < 0.9 || !me) return null;
    const k = clamp((overT - 1.7) / 3.2, 0, 1) * (OUT_PATH.length - 1);
    const i = Math.min(OUT_PATH.length - 2, Math.floor(k));
    const f = k - i;
    const [x0, z0] = OUT_PATH[i];
    const [x1, z1] = OUT_PATH[i + 1];
    avatar.who = me;
    Object.assign(avatar.pos, { x: lerp(x0, x1, f), z: lerp(z0, z1, f), ang: overT < 1.7 ? 0 : Math.atan2(x1 - x0, z1 - z0), walk: overT < 1.7 ? 0 : overT, eating: false });
    return avatar;
  }

  /** 先生の気配に合わせて隠す（性格で隠すタイミングが違う）。捕まる時刻を過ぎた人は夢中で食べ続ける */
  function updateNpcs(dt) {
    const T = teacher;
    for (const n of npcs) {
      if (n.taunt > 0) n.taunt -= dt;
      if (n.abunai > 0) n.abunai -= dt;
      if (n.surprise > 0) n.surprise -= dt;
      if (n.state === 'leaving') {
        n.walk += dt / 2.6; // 教壇の前を通って出ていく
        if (n.walk >= 1) n.state = 'gone';
        continue;
      }
      if (n.state === 'peek') {
        n.peek -= dt;
        if (n.peek <= 0) n.state = 'gone';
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
        T.state === 'watching' ||
        T.state === 'turning' ||
        (T.state === 'warn' && (p === '慎重' || (p === 'ふつう' && T.t > 0.15))) ||
        (amb && amb.phase !== 'feint' && (amb.phase !== 'omen' || p === '慎重' || amb.t > 0.15)) ||
        fans.some((f) => inFan(f, n.seat.x, n.seat.z + 0.42, p === '慎重' ? 1.6 : p === 'ふつう' ? 0.9 : 0.5));
      const want = n.eating && !danger;
      if (want) {
        n.hide = Math.max(0, n.hide - dt / 0.1);
        n.chew += dt;
      } else n.hide = Math.min(1, n.hide + dt / D.hideTime);
    }
  }

  /** 先生が振り向き終わった：時刻を過ぎたクラスメイトを1人捕まえる */
  function catchNpc(who = null, reason = null) {
    if (cut) return;
    let due = who;
    if (!due) {
      // 振り向いた瞬間に、大胆なクラスメイトが食べていて捕まることがたまにある
      if (Math.random() >= (RK.turnCatchChance ?? 0.08)) return;
      const bold = npcs.filter((n) => n.state === 'seated' && n.who.personality === '大胆');
      due = bold[Math.floor(Math.random() * bold.length)];
      if (!due) return;
      due.hide = 0;
    }
    if (!reason && skillOn('yusuke')) return; // 集団授業中は全員セーフ
    if (!reason && due.saved) {
      due.saved = false;
      due.exitAt = time + 15;
      fx(`${due.who.name}は個別指導でセーフ！`);
      return;
    }
    cut = { npc: due, t: 0, reason };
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
    if (cut.t < 1.8) return; // テンポよく（先生の顔 → 捕まった人の顔 → 歩いて出ていく）
    const n = cut.npc;
    // 出ていく生徒をカメラで追いかける（ドアから出たら自分の席に戻る）
    if (n.state === 'seated') {
      n.state = 'leaving';
      n.walk = 0;
    }
    n.walk += dt / 2.6;
    if (n.walk < 1) return;
    n.state = 'gone';
    cut = null;
    anger = Math.min(1, anger + D.angerPerCatch);
    // 戻ったら先生は黒板に向き直っている（先生へのズームはしない）
    if (!amb && teacher.state !== 'patrol') {
      teacher.face = 0;
      setState('writing', writeDur());
    }
    const left = npcs.filter((x) => x.state === 'seated').length;
    if (left <= 1) sfx.banner();
    if (left === 1) banner = { text: '最後の1人！', sub: CFG.teacher.lastOneLine, t: 0 };
    if (left === 0) {
      duel = true;
      patrolStartT = Math.max(ST.patrolAt, time + (ST.patrolAfterDuel ?? 5));
      anger = Math.min(1, anger + 0.2);
      banner = { text: '一騎打ち！', sub: CFG.teacher.duelLine, t: 0 };
    }
  }

  // ───────── 先生の動き ─────────
  function updateTeacher(dt) {
    const T = teacher;
    if (amb) return updateAmb(dt);
    T.t += dt;
    T.twitch = Math.max(0, T.twitch - dt * 4);
    switch (T.state) {
      case 'writing': // 黒板に書いている（安全）
        T.chalk += dt;
        if (Math.random() < dt * 5) sfx.chalk();
        if (T.t >= T.dur && inPatrolEra() && !(SP.enabled && unseenLeft()) && (!patrolStarted || Math.random() > (PT.boardChance ?? 0.35))) {
          startPatrol(); // 教卓を離れて見回り（見回りの時代はこれがいちばん多い）
          break;
        }
        if (T.t >= T.dur && canTrip()) {
          // ちょっと職員室行ってくる
          setState('leaving', 2.4);
          trip = { feints: 0, count: 0, last: null };
          break;
        }
        if (T.t >= T.dur) {
          T.feint = Math.random() < feintProb();
          T.twitch = 1;
          setState('warn', warnDur());
          sfx.warn();
          tryAbunai('warn');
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
          if (exposed()) return detected(null);
          catchNpc();
        }
        break;
      case 'watching': // こっちを見ている：食べたらアウト
        if (exposed()) return detected(null);
        if (T.t >= T.dur) {
          setState('returning', turnDur());
          tryAbunai('safe'); // 見つからずに済んだ
        }
        break;
      case 'leaving': // ドアまで歩いて出ていく（安全）
        if (T.t >= T.dur) setState('away', rand(SP.awayMin, SP.awayMax));
        break;
      case 'away': // 教室にいない。安心しきってしまうが……
        if (T.t >= T.dur) startOmen();
        break;
      case 'patrol':
        updatePatrol(dt);
        break;
      case 'window': // バイクの音で窓を見に行っている（安全）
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

  // ───────── 後半：宮田先生びっくり登場 ─────────
  const spLate = () => clamp((time - SP.startAt) / Math.max(1, SP.lateAt - SP.startAt), 0, 1);
  const spHard = () => clamp((time - SP.startAt) / Math.max(1, (SP.hardAt ?? 180) - SP.startAt), 0, 1);
  /** いちばん手前の席にいるクラスメイト（「後ろから」の登場に使う） */
  const frontNpc = () => npcs.filter((n) => n.state === 'seated').sort((a, b) => b.seat.z - a.seat.z)[0] || null;
  function availKinds(except) {
    return Object.entries(SP.kinds).filter(([k, v]) => v.on && time >= v.from && k !== except && (k !== 'behind' || frontNpc())).map(([k]) => k);
  }
  /** まだこの回に出ていない登場が、もう出せる状態で残っているか */
  const unseenLeft = () => availKinds().some((k) => !seenKinds.has(k));
  function canTrip() {
    // まだ出ていない登場が残っている間は必ず出ていく（全種類を見られるように）
    return SP.enabled && time >= SP.startAt && time - lastTripEnd >= SP.minGap && availKinds().length > 0 && (lastTripEnd < 0 || unseenLeft() || Math.random() < lerp(SP.chanceStart, SP.chanceLate, spLate())); // 最初の1回は必ず
  }
  function startOmen() {
    const all = availKinds(trip?.last);
    if (!all.length) return endTrip();
    // まだ出ていない登場を優先する（出始めの早いものから順に）。全部出たあとは重みでランダム
    const fresh = all.filter((k) => !seenKinds.has(k)).sort((a, b) => SP.kinds[a].from - SP.kinds[b].from);
    const ks = fresh.length ? [fresh[0]] : all;
    let r = Math.random() * ks.reduce((a, k) => a + SP.kinds[k].weight, 0);
    const kind = ks.find((k) => (r -= SP.kinds[k].weight) <= 0) || ks[0];
    if (trip) trip.last = kind;
    amb = {
      kind,
      phase: 'omen',
      t: 0,
      dur: clamp(lerp(SP.omenStart, SP.omenLate, spHard()), 0.4, 0.8), // 必ず 0.4〜0.8 秒の予兆
      feint: !replaying && trip && trip.feints < 1 && Math.random() < SP.feintChance,
      npc: kind === 'behind' ? frontNpc() : null,
      pick: Math.floor(Math.random() * 3), // 分身：振り向く1人
      look: 0,
      broken: false,
      tick: 0,
    };
    // 2か所で同時に予兆（片方はフェイント、もう片方は本物）
    amb2 = null;
    const ks2 = availKinds(kind).filter((k) => k !== 'door');
    if (!replaying && ks2.length && time >= (SP.dualFrom ?? 999) && Math.random() < lerp(SP.dualChance ?? 0, SP.dualChanceLate ?? 0, spHard())) {
      amb.feint = false;
      amb2 = { ...amb, kind: ks2[Math.floor(Math.random() * ks2.length)], feint: true, tick: 0.1 };
      if (amb2.kind === 'behind') amb2.npc = frontNpc();
    }
  }
  function endTrip() {
    amb = amb2 = null;
    trip = null;
    lastTripEnd = time;
    teacher.face = 0;
    setState('writing', writeDur());
  }
  /** 予兆の音（足音はだんだん速く） */
  function omenSound(A, dt) {
    A.tick -= dt;
    if (A.tick > 0) return;
    const p = A.t / A.dur;
    const k = A.kind;
    if (k === 'door' || k === 'window') (sfx.step(), (A.tick = lerp(0.24, 0.1, p)));
    else if (k === 'locker') (sfx.rattle(), (A.tick = 0.07));
    else if (k === 'podium') (sfx.creak(), (A.tick = 0.3));
    else if (k === 'ceiling') (sfx.dust(), (A.tick = 0.12));
    else if (k === 'board') (sfx.crack(), (A.tick = lerp(0.2, 0.06, p)));
    else if (k === 'bento') (sfx.rattle(), (A.tick = 0.08));
    else if (k === 'desk') (sfx.rattle(), (A.tick = 0.2));
    else if (k === 'giant') (sfx.rumble(), (A.tick = 0.5));
    else if (k === 'clone') (sfx.swish(), (A.tick = 0.14));
    else if (k === 'floor') (sfx.creak(), (A.tick = 0.22));
    else if (k === 'clock') (sfx.tick(), (A.tick = lerp(0.12, 0.04, p)));
    else if (k === 'rope') (sfx.swish(), (A.tick = 0.25));
    else (sfx.shiver(), (A.tick = 0.35));
  }
  const APPEAR_DUR = { door: 0.8, window: 0.6, locker: 0.55 };
  const APPEAR_SFX = { door: 'bang', window: 'glass', locker: 'bang', podium: 'pop', ceiling: 'bang', behind: 'pop', board: 'glass', bento: 'pop', desk: 'bang', giant: 'bang', clone: 'turn', floor: 'bang', clock: 'pop', rope: 'pop' };
  function updateAmb(dt) {
    const A = amb;
    // 同時のもう1か所：予兆のあとはフェイントで終わる
    if (amb2) {
      const B = amb2;
      B.t += dt;
      if (B.phase === 'omen') {
        omenSound(B, dt);
        if (B.t >= B.dur) ((B.phase = 'feint'), (B.t = 0), (B.dur = 1.3));
      } else if (B.t >= B.dur) amb2 = null;
    }
    A.t += dt;
    A.look = Math.min(1, A.look + dt / 0.3);
    if (A.phase === 'omen') {
      omenSound(A, dt);
      if (A.t < A.dur) return;
      A.t = 0;
      if (A.feint) {
        A.phase = 'feint';
        A.dur = 1.3;
        sfx.feint();
      } else {
        A.phase = 'appear';
        A.dur = A.adur = APPEAR_DUR[A.kind] || 0.22; // 飛び込んでくる登場は着地した瞬間に判定
        A.broken = A.kind === 'window';
        sfx[APPEAR_SFX[A.kind]]();
        shake = 0.9; // 飛び出しでカメラが揺れる
        // 本物の登場のときだけ「なんでいんの？」。遠藤が席にいれば驚く
        voice('nandeinno');
        const e = npcs.find((x) => x.who.id === (VC.nandeinno?.who || 'endo'));
        if (e && e.state === 'seated') e.surprise = 1.3;
        if (A.kind === 'ceiling') sfx.pop();
      }
    } else if (A.phase === 'appear') {
      if (A.t < A.dur) return;
      // 現れた瞬間に食べていたらアウト（黒板の前の振り向きと同じ）
      A.t = 0;
      A.phase = 'stay';
      A.dur = SP.stay;
      if (replaying) return;
      if (exposed()) return detected(A.kind);
      catchNpc();
    } else if (A.phase === 'stay') {
      if (replaying) {
        if (A.t > 0.7) replayOver(A.kind);
        return;
      }
      if (exposed()) return detected(A.kind);
      if (A.t < A.dur) return;
      seenKinds.add(A.kind);
      // まだ出ていない登場が残っていれば、続けて別の場所から現れやすい（全種類を見られるように）
      const unseen = availKinds(A.kind).some((k) => !seenKinds.has(k));
      const chain = unseen ? (SP.unseenChainChance ?? 0.6) : lerp(SP.doubleChance, SP.doubleChanceLate ?? SP.doubleChance, spHard());
      const maxChain = unseen ? (SP.unseenChainMax ?? 2) : 1;
      // 後半は2か所から続けて現れることも
      if ((unseen || time >= SP.doubleFrom) && trip && trip.count < maxChain && Math.random() < chain) {
        trip.count++;
        startOmen();
      } else endTrip();
    } else if (A.t >= A.dur) {
      // フェイント：何も出てこなかった。まだ戻ってこない
      if (trip) trip.feints++;
      amb = amb2 = null;
      setState('away', rand(1, 2.2));
    }
  }

  // ───────── 見回りモード：先生が通路を歩き、床の赤い扇形が視界 ─────────
  const PT = CFG.patrol || {};
  const TP = CFG.tps || {};
  const ST = CFG.stages || {};
  const DEG = Math.PI / 180;
  const TEACHER_Z = -5.95; // 黒板の前（scene3d.js と同じ）
  const AX = [-2.6, -1.25, 0, 1.25, 2.6]; // 縦の通路
  const AZ = [-4.6, -3.15, -1.95, -0.6]; // 横の通路
  const SEAT_ME = { x: 0, z: 0.1 }; // 自分の弁当のあたり
  let pat = null; // 見回り中の先生 { x, z, path, node, prev, look, walkAng, sweepT, stepT, left, quick, back }
  let patrolStarted = false;
  let npcCatchAt = 0; // この時刻まではクラスメイトを視界で捕まえない // 最初の見回りをしたか（見回りの時代になったら最初の1回は必ず）
  let fans = []; // いまの視界（扇形）。見た目（3D）と判定で同じものを使う
  let seenNow = false; // 自分の席が視界に入っている
  let nearNow = false; // 視界のふちが近い
  const inPatrolEra = () => stagePhase === 'class' && time >= patrolStartT;
  const patK = () => clamp((time - patrolStartT) / (PT.lateAt || 90), 0, 1);
  const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
  const lerpAng = (a, b, t) => a + angDiff(b, a) * t;

  // 扇形：中心から FAN_N+1 本の光線を飛ばし、障害物（TPS の机など）で止める。描くときも判定もこの光線を使う
  const FAN_N = 24;
  function rayCast(x, z, dx, dz, len, obs) {
    let best = len;
    for (const o of obs) {
      // 箱（x0..x1, z0..z1）と線の交わり
      let t0 = 0;
      let t1 = best;
      for (const [p, d, lo, hi] of [[x, dx, o.x0, o.x1], [z, dz, o.z0, o.z1]]) {
        if (Math.abs(d) < 1e-6) {
          if (p < lo || p > hi) t0 = Infinity;
          continue;
        }
        let a = (lo - p) / d;
        let b = (hi - p) / d;
        if (a > b) [a, b] = [b, a];
        t0 = Math.max(t0, a);
        t1 = Math.min(t1, b);
      }
      if (t0 <= t1 && t0 < best) best = Math.max(0.05, t0);
    }
    return best;
  }
  function makeFan(x, z, ang, half, len, obs = null) {
    const rays = new Float32Array(FAN_N + 1);
    for (let i = 0; i <= FAN_N; i++) {
      const a = ang - half + (2 * half * i) / FAN_N;
      rays[i] = obs ? rayCast(x, z, Math.sin(a), Math.cos(a), len, obs) : len;
    }
    return { x, z, ang, half, len, rays, warn: false, hit: false };
  }
  /** 点が扇形の中か。margin（m）だけ外側まで広げて調べられる（ふちが近いかどうか） */
  function inFan(f, px, pz, margin = 0) {
    const dx = px - f.x;
    const dz = pz - f.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.05) return true;
    const da = angDiff(Math.atan2(dx, dz), f.ang);
    if (Math.abs(da) > f.half + (margin ? Math.atan2(margin, d) : 0)) return false;
    const u = clamp((da + f.half) / (2 * f.half), 0, 1) * FAN_N;
    const i = Math.min(FAN_N - 1, Math.floor(u));
    return d <= lerp(f.rays[i], f.rays[i + 1], u - i) + margin;
  }

  function startPatrol() {
    const side = teacherX >= 0 ? 1.25 : -1.25;
    pat = { x: teacherX, z: TEACHER_Z, path: [{ x: side, z: TEACHER_Z }, { x: side, z: AZ[0] }], node: [AX.indexOf(side), 0], prev: null, look: Math.PI, walkAng: Math.PI, sweepT: 0, stepT: 0, left: rand(PT.walkMin, PT.walkMax), quick: null, back: false };
    if (!patrolStarted) {
      patrolStarted = true;
      say(PT.line);
    }
    teacher.face = 0;
    setState('patrol', 999);
  }
  /** 先生の動きの速さ（スキルでスローになる） */
  const slowMul = () => (skillOn('yuta') ? SK.list.yuta.slow ?? 0.4 : 1);
  /** 見回りの視界の倍率（スキルで狭くなる） */
  const fanMul = () => (skillOn('hirashima') ? SK.list.hirashima.fanMul ?? 0.6 : 1);
  function updatePatrol(dt) {
    const p = pat;
    const k = patK();
    const sm = 1; // スローは updateTeacher に渡す時間で効かせている
    const spd = lerp(PT.walkSpeed, PT.lateWalkSpeed, k) * sm;
    // 道順：着いたら次の交差点へ（来た道はなるべく戻らない。少しだけ自分の席のほうへ寄りやすい）
    if (!p.path.length) {
      if (p.back) {
        pat = null;
        fans = [];
        teacherX = 0;
        setState('writing', writeDur());
        return;
      }
      const [i, j] = p.node;
      const opts = [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]].filter(([a, b]) => a >= 0 && a < AX.length && b >= 0 && b < AZ.length);
      let cand = opts.filter(([a, b]) => !p.prev || a !== p.prev[0] || b !== p.prev[1]);
      if (!cand.length) cand = opts;
      const w = cand.map(([, b]) => (b > j ? 1.6 : 1));
      let r = Math.random() * w.reduce((a, b) => a + b, 0);
      const nx = cand.find((_, q) => (r -= w[q]) <= 0) || cand[0];
      p.prev = p.node;
      p.node = nx;
      p.path.push({ x: AX[nx[0]], z: AZ[nx[1]] });
    }
    if (!p.quick || p.quick.t < (PT.quickTurnOmen ?? 0.5)) {
      // クルッと振り向いている間は立ち止まる
      const tg = p.path[0];
      const dx = tg.x - p.x;
      const dz = tg.z - p.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.01) p.path.shift();
      else {
        const m = Math.min(d, spd * dt);
        p.x += (dx / d) * m;
        p.z += (dz / d) * m;
        p.walkAng = lerpAng(p.walkAng, Math.atan2(dx, dz), Math.min(1, dt * 8));
      }
      // 足音：近いほど大きい
      p.stepT -= dt;
      if (p.stepT <= 0) {
        p.stepT = 0.42 / Math.max(0.3, spd / 0.9);
        sfx.step(clamp(1.6 - Math.hypot(p.x - SEAT_ME.x, p.z - SEAT_ME.z) / 3.5, 0.12, 1.3));
      }
    }
    // 視線：歩く向き＋首振り。ときどき予兆（!?）のあと急にクルッと自分の席のほうへ
    p.sweepT += dt * PT.sweepSpeed * sm;
    let look = p.walkAng + Math.sin(p.sweepT) * PT.sweep * DEG;
    const omen = PT.quickTurnOmen ?? 0.5;
    if (p.quick) {
      p.quick.t += dt * sm;
      if (p.quick.t > omen) look = lerpAng(look, p.quick.to, clamp((p.quick.t - omen) / 0.15, 0, 1));
      if (p.quick.t > omen + 1.4) p.quick = null;
    } else if (!p.back && Math.random() < PT.quickTurnChance * dt * sm) {
      p.quick = { t: 0, to: Math.atan2(SEAT_ME.x - p.x, SEAT_ME.z - p.z) };
      sfx.warn();
    }
    p.look = look;
    // 見回りが終わったら黒板の前へ戻る（通路を通って）
    p.left -= dt;
    if (p.left <= 0 && !p.back && !p.quick) {
      const tg = p.path[0] || { x: p.x, z: p.z };
      const sx = tg.x >= 0 ? 1.25 : -1.25;
      p.back = true;
      p.path = [tg, { x: tg.x, z: AZ[0] }, { x: sx, z: AZ[0] }, { x: sx, z: TEACHER_Z }, { x: 0, z: TEACHER_Z }];
    }
    // 視界と判定
    const half = (lerp(PT.fanAngle, PT.lateFanAngle, k) / 2) * DEG * fanMul();
    const len = lerp(PT.fanLength, PT.lateFanLength, k) * fanMul();
    const f = makeFan(p.x, p.z, p.look, half, len);
    fans = [f];
    seenNow = inFan(f, SEAT_ME.x, SEAT_ME.z, bigMargin());
    nearNow = !seenNow && inFan(f, SEAT_ME.x, SEAT_ME.z, PT.warnDist ?? 1);
    f.warn = nearNow;
    f.hit = seenNow;
    if (seenNow && exposed()) return detected('patrol');
    // クラスメイトも、視界の中で食べていたら捕まる
    if (!cut && time >= npcCatchAt) {
      const n = npcs.find((n) => n.state === 'seated' && n.hide < 0.5 && inFan(f, n.seat.x, n.seat.z + 0.42));
      if (n) {
        npcCatchAt = time + (PT.npcCatchGap ?? 8);
        catchNpc(n);
      }
    }
  }
  /** 見つかった（スキルで1回かわせるときはかわす） */
  let kanoSayT = 0; // 加納のスキルで見逃されたセリフを出しすぎないように
  function detected(kind) {
    if (skill.grace > 0 || skill.freeze > 0) return; // かわした直後・流れ星に見とれている間
    if (skillOn('kano')) {
      // 定期テスト最高3位の実力者：何をしてもバレない
      if (performance.now() > kanoSayT) {
        kanoSayT = performance.now() + 1500;
        say(mySkill().dodgeLine || '……さすが3位だ', 1.6);
        fx('見逃された！', W / 2, 380);
      }
      if (tp) tp.sus = Math.min(tp.sus, 0.3);
      return;
    }
    if (skill.shield > 0 && skill.t > 0) {
      skill.shield--;
      skill.grace = 1.6;
      say(mySkill().dodgeLine || '……ん？気のせいか', 2);
      fx('セーフ！', W / 2, 380);
      sfx.feint();
      if (tp) tp.sus = Math.min(tp.sus, 0.5);
      return;
    }
    gameOver(kind);
  }
  /** 先生のひとこと（吹き出し） */
  let sayLine = null;
  function say(text, t = 2.2) {
    sayLine = { text, t };
  }

  // ───────── 最終決戦（TPS視点） ─────────
  // 机・椅子・ロッカー・教卓は障害物（ぶつかる・視界をさえぎる）
  const OBS = [
    ...SEATS.map((q) => ({ x0: q.x - 0.36, x1: q.x + 0.36, z0: q.z - 0.24, z1: q.z + 0.67 })),
    { x0: -0.55, x1: 0.55, z0: -0.38, z1: 0.28 }, // 自分の机
    { x0: -0.7, x1: 0.7, z0: -5.55, z1: -4.85 }, // 教卓
    { x0: -2.83, x1: -2.07, z0: -6.98, z1: -6.47 }, // 掃除用具入れ
  ];
  const ROOM_B = { x0: -3.8, x1: 3.8, z0: -6.8, z1: 2.3 };
  let tp = null; // { x, z, ang, walk, sus, clones, chaseAt, t, intro }
  const PLAYER_R = 0.22;
  /** 円（半径 r）が障害物と重ならないように動かす（軸ごとに動かして、ぶつかった軸だけ止める） */
  function moveCircle(o, dx, dz, r) {
    const hit = (x, z) => x < ROOM_B.x0 || x > ROOM_B.x1 || z < ROOM_B.z0 || z > ROOM_B.z1 || OBS.some((b) => x > b.x0 - r && x < b.x1 + r && z > b.z0 - r && z < b.z1 + r);
    if (!hit(o.x + dx, o.z)) o.x += dx;
    if (!hit(o.x, o.z + dz)) o.z += dz;
  }
  const tpK = () => clamp(tp ? tp.t / Math.max(1, ST.tpsDuration) : 0, 0, 1);
  function startTpsIntro() {
    stageIntro = { kind: 'tps', t: 0 };
    player.holding = false;
    amb = amb2 = null;
    pat = null;
    fans = [];
    teacher.face = 0;
    setState('turning', 0.5);
    say(TP.line, 1.8);
    sfx.turn();
  }
  function updateTpsIntro(dt) {
    const I = stageIntro;
    I.t += dt;
    teacher.face = clamp(I.t / 0.5, 0, 1);
    if (I.t > 1.6 && !I.banner) {
      I.banner = true;
      banner = { text: TP.banner || '移動キー解禁！', sub: '分身の視界に入るな！', t: 0, big: true };
      sfx.caught();
      shake = 0.8;
    }
    if (I.t > 3.2) {
      stageIntro = null;
      stagePhase = 'tps';
      tp = { x: 0, z: 0.7, ang: Math.PI, walk: 0, sus: 0, clones: [], chaseAt: 0, t: 0, focus: null };
      setState('away', 9999); // 黒板の先生は分身に入れかわる
      for (let i = 0; i < (TP.clonesStart ?? 2); i++) spawnClone();
    }
  }
  function spawnClone() {
    // 自分から遠い交差点に、煙とともに現れる
    const nodes = [];
    for (let i = 0; i < AX.length; i++) for (let j = 0; j < AZ.length; j++) nodes.push([i, j]);
    nodes.sort((a, b) => Math.hypot(AX[b[0]] - tp.x, AZ[b[1]] - tp.z) - Math.hypot(AX[a[0]] - tp.x, AZ[a[1]] - tp.z));
    const nd = nodes[Math.floor(Math.random() * Math.min(5, nodes.length))];
    tp.clones.push({ x: AX[nd[0]], z: AZ[nd[1]], node: nd, prev: null, path: [], look: Math.random() * 6.28, walkAng: 0, sweepT: Math.random() * 6, spawn: 0, chase: 0, stepT: 0 });
    sfx.swish();
  }
  function updateTps(dt) {
    tp.t += dt;
    const k = tpK();
    // 分身が増える
    const want = Math.min(TP.clonesMax ?? 6, (TP.clonesStart ?? 2) + Math.floor(tp.t / (TP.cloneEvery ?? 10)));
    if (tp.clones.length < want) spawnClone();
    // プレイヤー：食べている間は動けない
    const mv = moveInput();
    const moving = !player.holding && Math.hypot(mv.x, mv.y) > 0.1;
    player.holding = holdInput() && !moving;
    if (moving) {
      const spd = (TP.moveSpeed ?? 2.6) * tpsSpeedMul();
      moveCircle(tp, mv.x * spd * dt, mv.y * spd * dt, PLAYER_R);
      tp.ang = lerpAng(tp.ang, Math.atan2(mv.x, mv.y), Math.min(1, dt * 12));
      tp.walk += dt;
    }
    // 分身：通路を歩き回る。ときどき1人が「見つけた！」と走ってくる
    const sm = slowMul();
    const spd = lerp(TP.cloneSpeed ?? 0.9, TP.lateCloneSpeed ?? 1.6, k) * sm;
    if (!tp.clones.some((c) => c.chase > 0) && Math.random() < (TP.chaseChance ?? 0.06) * dt * sm && tp.clones.length) {
      const c = tp.clones[Math.floor(Math.random() * tp.clones.length)];
      c.chase = TP.chaseTime ?? 4;
      c.found = 1.2;
      sfx.warn();
    }
    fans = [];
    seenNow = false;
    nearNow = false;
    const frozen = skill.freeze > 0; // 流れ星に見とれて止まる
    for (const c of tp.clones) {
      c.spawn = Math.min(1, c.spawn + dt * 2.5);
      if (frozen) {
        if (c.spawn >= 1) fans.push(makeFan(c.x, c.z, c.look, ((TP.fanAngle ?? 60) / 2) * DEG * fanMul(), (TP.fanLength ?? 3.5) * fanMul(), OBS));
        continue;
      }
      if (c.found > 0) c.found -= dt;
      if (c.chase > 0) {
        c.chase -= dt;
        const dx = tp.x - c.x;
        const dz = tp.z - c.z;
        const d = Math.hypot(dx, dz) || 1;
        moveCircle(c, (dx / d) * (TP.chaseSpeed ?? 2.3) * sm * dt, (dz / d) * (TP.chaseSpeed ?? 2.3) * sm * dt, 0.2);
        c.walkAng = Math.atan2(dx, dz);
        c.look = c.walkAng;
        if (c.chase <= 0) {
          // 振り切られた：いちばん近い交差点へ戻る
          let bi = 0;
          let bj = 0;
          for (let i = 0; i < AX.length; i++) for (let j = 0; j < AZ.length; j++) if (Math.hypot(AX[i] - c.x, AZ[j] - c.z) < Math.hypot(AX[bi] - c.x, AZ[bj] - c.z)) ((bi = i), (bj = j));
          c.node = [bi, bj];
          c.prev = null;
          c.path = [{ x: AX[bi], z: AZ[bj] }];
        }
      } else {
        walkGraph(c, spd, dt);
        c.sweepT += dt * (PT.sweepSpeed ?? 1.6) * sm;
        c.look = c.walkAng + Math.sin(c.sweepT) * (PT.sweep ?? 35) * DEG;
      }
      c.stepT -= dt;
      if (c.stepT <= 0) {
        c.stepT = c.chase > 0 ? 0.22 : 0.45;
        const d = Math.hypot(c.x - tp.x, c.z - tp.z);
        if (d < 4) sfx.step(clamp(1.3 - d / 3.5, 0.1, 1));
      }
      if (c.spawn < 1) continue;
      const f = makeFan(c.x, c.z, c.look, ((TP.fanAngle ?? 60) / 2) * DEG * fanMul(), (TP.fanLength ?? 3.5) * fanMul(), OBS);
      f.hit = inFan(f, tp.x, tp.z, bigMargin());
      f.warn = !f.hit && inFan(f, tp.x, tp.z, PT.warnDist ?? 1);
      if (f.hit) ((seenNow = true), (tp.focus = c));
      if (f.warn) nearNow = true;
      fans.push(f);
      if (Math.hypot(c.x - tp.x, c.z - tp.z) < (TP.bumpDist ?? 0.45)) {
        tp.focus = c;
        return detected('tpsBump');
      }
    }
    if (seenNow && exposed()) return detected('tpsSeen');
    tp.sus = clamp(tp.sus + (seenNow && !skillOn('okada') && !skillOn('kano') ? TP.susUp ?? 0.7 : -(TP.susDown ?? 0.4)) * dt, 0, 1);
    if (tp.sus >= 1) {
      tp.focus = tp.focus || tp.clones[0];
      return detected('tpsSus');
    }
    if (tp.t >= (ST.tpsDuration ?? 60)) startBossIntro();
  }
  /** 交差点から交差点へ歩く（見回りと同じ道） */
  function walkGraph(c, spd, dt) {
    if (!c.path.length) {
      const [i, j] = c.node;
      const opts = [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]].filter(([a, b]) => a >= 0 && a < AX.length && b >= 0 && b < AZ.length);
      let cand = opts.filter(([a, b]) => !c.prev || a !== c.prev[0] || b !== c.prev[1]);
      if (!cand.length) cand = opts;
      const nx = cand[Math.floor(Math.random() * cand.length)];
      c.prev = c.node;
      c.node = nx;
      c.path.push({ x: AX[nx[0]], z: AZ[nx[1]] });
    }
    const tg = c.path[0];
    const dx = tg.x - c.x;
    const dz = tg.z - c.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.02) return c.path.shift();
    const m = Math.min(d, spd * dt);
    c.x += (dx / d) * m;
    c.z += (dz / d) * m;
    c.walkAng = lerpAng(c.walkAng, Math.atan2(dx, dz), Math.min(1, dt * 8));
  }
  /** TPS の移動の速さの倍率（藤田のバイク） */
  const tpsSpeedMul = () => (skillOn('fujita') ? SK.list.fujita.tpsSpeed ?? 2.2 : 1);
  // ───────── ラスボス戦（boss.js）とエンディング ─────────
  const BC = CFG.boss;
  let vanish = 0; // 分身が煙のように消えていく
  let clearRec = load('hayaben.clear', null); // クリア記録 { clearTime, total, graze, lives, count, clears }
  let special = new Set(load('hayaben.special', [])); // 図鑑：ラスボス撃破・エンディング
  const boss = createBoss({
    CFG,
    FONT,
    W,
    H,
    text: (...a) => text(...a),
    rr: (...a) => rr(...a),
    circle: (...a) => circle(...a),
    drawFace: (...a) => drawFace(...a),
    bubble: (...a) => bubble(...a),
    sfx,
    voice: (k) => voice(k),
    voiceBusy: () => voiceBusy(),
    abunai: () => !voiceBusy() && voice('abunai'),
    shake: (v) => (shake = Math.max(shake, v)),
    me: () => me,
    skillOn: (id) => skillOn(id),
    addGauge: (v) => addGauge(v),
    buttons: () => uiButtons(),
    input: {
      move: () => moveInput(),
      focus: () => focusInput(),
      drag: () => {
        const d = { x: dragDX, y: dragDY };
        dragDX = dragDY = 0;
        return d;
      },
    },
    win: () => unlockSpecial('boss', 'ラスボス撃破'),
    onLose: (st) => bossResult(false, st),
    onEnding: () => {
      // みんな席に戻って弁当（退出した人も）
      for (const n of npcs) ((n.state = 'seated'), (n.hide = 0), (n.eating = true), (n.exitAt = 1e9));
      teacher.face = 1;
      setState('watching', 9999);
      sfx.secret();
    },
    onEndingDone: (st) => {
      unlockSpecial('ending', 'エンディング');
      if (st.replay) return showZukan();
      bossResult(true, st);
    },
  });
  function unlockSpecial(k, name) {
    if (special.has(k)) return;
    special.add(k);
    save('hayaben.special', [...special]);
    newUnlocks.push(name);
  }
  function startBossIntro() {
    stagePhase = 'boss';
    player.holding = false;
    fans = [];
    vanish = 1;
    if (tp) for (const c of tp.clones) c.found = 0;
    // 仲間：その回に退出させられた生徒（?allies=人数 で決めることもできる）
    let allies = npcs.filter((n) => n.state !== 'seated').map((n) => n.who);
    const q = URLP.get('allies');
    if (q !== null) allies = npcs.map((n) => n.who).slice(0, clamp(parseInt(q, 10) || 0, 0, 10));
    for (const n of npcs) if (allies.includes(n.who)) n.state = 'gone';
    teacher.face = 1;
    teacherX = 0;
    setState('watching', 9999);
    boss.start(allies);
    sfx.banner();
  }
  function bossBomb() {
    if (mode === 'play' && stagePhase === 'boss') boss.bomb();
  }
  function bossResult(win, st) {
    mode = 'over';
    overT = 99;
    resultShown = true;
    const total = time + st.clearTime;
    let rec = '';
    if (win) {
      const prev = clearRec;
      clearRec = {
        clearTime: Math.min(prev?.clearTime ?? 1e9, st.clearTime),
        total: Math.min(prev?.total ?? 1e9, total),
        graze: Math.max(prev?.graze ?? 0, st.graze),
        lives: Math.max(prev?.lives ?? 0, st.lives),
        count: Math.max(prev?.count ?? 0, player.count),
        clears: (prev?.clears ?? 0) + 1,
      };
      save('hayaben.clear', clearRec);
      rec = `<div class="sub" style="margin-top:4px">クリア記録：最速 ${clearRec.clearTime.toFixed(1)}秒 ／ グレイズ最多 ${clearRec.graze} ／ クリア ${clearRec.clears}回</div>`;
    }
    $('resTitle').textContent = win ? '🎉 クリア！' : 'ラスボスに敗北…';
    $('resBody').innerHTML = `${win ? '<div class="newbest">ラスボス撃破！</div>' : ''}
      <div style="font-size:26px;font-weight:900;margin:2px 0">${win ? 'クリアタイム' : 'ボス戦'} ${st.clearTime.toFixed(1)}秒</div>
      <div>完食した弁当：<b>${player.count}個</b> ／ グレイズ：<b>${st.graze}</b> ／ 残りライフ：<b>${Math.max(0, st.lives)}</b></div>
      <div class="sub">ここまでの合計 ${total.toFixed(1)}秒</div>
      ${newUnlocks.length ? `<div style="margin-top:4px;font-weight:900;color:#c0392b">図鑑に追加：${newUnlocks.join('、')}</div>` : ''}${rec}`;
    show('result', true);
  }

  // ───────── 段階の切りかわり（バナー・効果音） ─────────
  let stageBanners = new Set();
  function stageBanner(key, text, sub) {
    if (stageBanners.has(key)) return;
    stageBanners.add(key);
    banner = { text, sub, t: 0 };
    sfx.banner();
  }
  function checkStage() {
    if (stagePhase !== 'class') return;
    if (SP.enabled && time >= SP.startAt) stageBanner('surprise', SP.banner || '先生の様子がおかしい…', SP.bannerSub || '');
    if (time >= patrolStartT) stageBanner('patrol', PT.banner || '見回りモード', PT.bannerSub || '');
    const tpsAt = Math.max(ST.tpsAt, patrolStartT + (ST.patrolMin ?? 25)); // 見回りを少しはやってから
    // 最終決戦：先生が黒板の前にいるとき（びっくり登場・捕まえる場面の途中は待つ）
    // まだ出ていない登場が残っていれば、TPS を少しだけ（最大 tpsHold 秒）待って全種類を見せる
    const holdTps = SP.enabled && unseenLeft() && time < tpsAt + (ST.tpsHold ?? 15);
    if (time >= tpsAt && !holdTps && !trip && !stageIntro && !amb && !cut && ['writing', 'warn', 'away', 'leaving', 'returning', 'watching', 'patrol'].includes(teacher.state)) {
      if (teacher.state === 'patrol' || teacher.state === 'away' || teacher.state === 'leaving') teacherX = 0;
      startTpsIntro();
    }
  }

  // ───────── 遠藤の「ほらこいよ」 ─────────
  // 先生が板書中でこっちを見ていない隙だけ（予兆・振り向き・監視中は先生の合図を聞きやすくするため出さない）
  function updateTaunt(dt) {
    hallT = Math.max(0, hallT - dt);
    if (!VC.enabled || !HV.on || !me || me.id === HV.who || time < tauntAt) return;
    const T = teacher;
    if (amb || cut || T.state !== 'writing' || T.dur - T.t < 1.3 || voiceBusy()) return; // 言い終わる前に先生が動かないときだけ（ほかのボイスと重ねない）
    const n = npcs.find((x) => x.who.id === HV.who);
    if (!n || n.state === 'leaving' || n.state === 'peek') return;
    tauntAt = time + rand(HV.intervalMin, HV.intervalMax);
    if (n.state === 'gone') {
      // 退出したあとは、しゃべるときだけドアからひょっこり顔を出す
      n.state = 'peek';
      n.peek = 1.9;
    }
    n.taunt = 1.4;
    voice('horakoiyo');
  }

  // ───────── プレイヤー ─────────
  function updatePlayer(dt) {
    const P = player;
    if (P.holding) {
      P.cover = Math.max(0, P.cover - dt / 0.08); // 教科書を倒す
      if (P.cover <= 0) {
        P.eat += dt * D.eatSpeed * eatMul();
        addGauge(dt * D.eatSpeed * (SK.gaugePerBento ?? 0.6));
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

  // ───────── 入力 ─────────
  // 指ごとに役わり（eat 食べる・skill・stick 移動・drag なぞって移動・focus 集中・bomb）を決める
  const keys = new Set();
  const ptrs = new Map();
  const toLogical = (e) => {
    const r = cv.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
  };
  /** いまの画面にあるボタン（画面の座標） */
  function uiButtons() {
    const out = [];
    if (mode !== 'play' || cut) return out;
    if (mySkill()) out.push(stagePhase === 'boss' ? { id: 'skill', x: W - 120, y: 592, r: 26 } : stagePhase === 'tps' ? { id: 'skill', x: W - 62, y: 486, r: 28 } : { id: 'skill', x: W - 44, y: 548, r: 28 });
    if (stagePhase === 'tps') out.push({ id: 'eat', x: W - 62, y: 578, r: 40 });
    if (stagePhase === 'boss') out.push({ id: 'focus', x: W - 52, y: 590, r: 34 }, { id: 'bomb', x: W - 52, y: 512, r: 26 });
    return out;
  }
  const STICK_R = 50;
  window.addEventListener('keydown', (e) => {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    keys.add(e.code);
    if (e.code === 'KeyE') activateSkill();
    if (e.code === 'KeyX') bossBomb();
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  cv.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    cv.setPointerCapture(e.pointerId);
    const p = toLogical(e);
    const b = uiButtons().find((b) => Math.hypot(p.x - b.x, p.y - b.y) < b.r + 8);
    let role = b ? b.id : stagePhase === 'tps' ? (p.x < W / 2 ? 'stick' : 'eat') : stagePhase === 'boss' ? 'drag' : 'eat';
    ptrs.set(e.pointerId, { role, x: p.x, y: p.y, sx: p.x, sy: p.y });
    if (role === 'skill') activateSkill();
    if (role === 'bomb') bossBomb();
  });
  cv.addEventListener('pointermove', (e) => {
    const q = ptrs.get(e.pointerId);
    if (!q) return;
    const p = toLogical(e);
    if (q.role === 'drag') ((dragDX += p.x - q.x), (dragDY += p.y - q.y));
    q.x = p.x;
    q.y = p.y;
  });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) cv.addEventListener(ev, (e) => ptrs.delete(e.pointerId));
  window.addEventListener('blur', () => (keys.clear(), ptrs.clear()));
  document.addEventListener('contextmenu', (e) => e.preventDefault());
  let dragDX = 0; // ボス戦：前のフレームからなぞった量
  let dragDY = 0;
  const holdInput = () => keys.has('Space') || [...ptrs.values()].some((q) => q.role === 'eat');
  const focusInput = () => keys.has('ShiftLeft') || keys.has('ShiftRight') || [...ptrs.values()].some((q) => q.role === 'focus');
  /** 移動の入力（-1〜1）。スティックかキー */
  function moveInput() {
    let x = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
    let y = (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0);
    const st = [...ptrs.values()].find((q) => q.role === 'stick');
    if (st) {
      x = clamp((st.x - st.sx) / STICK_R, -1, 1);
      y = clamp((st.y - st.sy) / STICK_R, -1, 1);
    }
    const l = Math.hypot(x, y);
    return l > 1 ? { x: x / l, y: y / l } : { x, y };
  }

  // ───────── 得意スキル ─────────
  const SK = CFG.skills || { enabled: false, list: {} };
  const skill = { gauge: 0, t: 0, cut: 0, flash: 0 }; // t：効果の残り秒、cut：カットインの残り秒
  const mySkill = () => (SK.enabled && me && SK.list[me.id]) || null;
  const skillOn = (id) => skill.t > 0 && me && me.id === id; // その人のスキルが発動中か
  const skillReady = () => !!mySkill() && skill.gauge >= 1 && skill.t <= 0 && skill.cut <= 0 && !stageIntro && (stagePhase !== 'boss' || boss.phase() === 'fight'); // 登場演出の間は使えない
  function addGauge(v) {
    if (!mySkill() || skill.t > 0 || skill.cut > 0) return;
    v *= mySkill().gaugeMul ?? 1; // キャラごとのたまりやすさ（加納は強いのでたまりにくい）
    const was = skill.gauge;
    skill.gauge = Math.min(1, skill.gauge + v);
    if (was < 1 && skill.gauge >= 1) sfx.ready();
  }
  function activateSkill() {
    if (mode !== 'play' || cut || !skillReady() || stageIntro) return;
    skill.gauge = 0;
    skill.cut = SK.cutinTime ?? 1.1;
    sfx.skill();
  }
  /** カットインが終わって効果が始まる */
  function startSkillEffect() {
    const S = mySkill();
    skill.t = S.duration;
    onSkillStart(me.id, S);
  }
  // ───────── スキルの中身（どのモードでも効く。［STG］の分は boss.js） ─────────
  let skillFx = []; // 画面に出すひとこと { text, x, y, t }
  const fx = (text, x = W / 2, y = 300) => skillFx.push({ text, x, y, t: 1.4 });
  /** 食べ進める（弁当1個を超えたら完食の数に入れる） */
  function addEat(v) {
    player.eat += v;
    while (player.eat >= 1) {
      player.eat -= 1;
      player.count++;
      sfx.done();
    }
  }
  /** 食べる速さの倍率 */
  function eatMul() {
    if (!me) return 1;
    const L = SK.list;
    let m = 1;
    if (me.id === 'hoshino') m *= skillOn('hoshino') ? L.hoshino.eatMul ?? 3 : 1 + Math.min(player.count, 8) * 0.08; // 食べるほど大きく・速く
    if (skillOn('yuta')) m *= L.yuta.eatMul ?? 1.5;
    if (skillOn('kano')) m *= L.kano.eatMul ?? 1.8;
    if (skillOn('komiya')) m *= L.komiya.eatMul ?? 2.2;
    if (skillOn('yusuke')) m *= 1 + (L.yusuke.eatPerPerson ?? 0.15) * npcs.filter((n) => n.state === 'seated').length;
    if (sim) m *= sim.k; // シミュレーション：標準ペースの k 倍で食べる
    return m;
  }
  /** 星野は食べるほど体が大きくなり、視界に入りやすい（見回り・TPS の判定を広げる m） */
  const bigMargin = () => (me && me.id === 'hoshino' ? (skillOn('hoshino') ? 0.6 : Math.min(player.count, 8) * 0.05) : 0);
  function onSkillStart(id, S) {
    skill.shield = id === 'satake' || id === 'okada' ? 1 : 0; // 1回だけ見つかってもセーフ
    skill.plateT = 0.4;
    skill.plate = null;
    skill.combo = 0;
    skill.comboT = 0;
    if (stagePhase === 'boss') return boss.skillStart(id);
    if (id === 'satake') {
      addEat(S.boost ?? 0.5); // 軍艦1個で大きく食べ進む
      fx('へいお待ち！', W / 2, 420);
    }
    if (id === 'kano') fx('定期テスト最高3位の実力者！', W / 2, 260);
    if (id === 'yusuke') fx('早弁の解き方、教えます！');
    if (id === 'fujita') {
      fx('ブォンブォン！', 80, 220);
      sfx.rumble();
      addEat(1); // バイク便で弁当が届く
      fx('バイク便！', W / 2, 420);
      if (stagePhase === 'class') {
        // 先生が窓を見に行く（その間は安全）
        amb = amb2 = null;
        trip = null;
        pat = null;
        fans = [];
        teacher.face = 0;
        setState('window', S.duration);
        say('ん？なんだ、うるさいな', 1.6);
      }
    }
    if (id === 'miyazato') fx('ようこそ中華街へ！');
    if (id === 'hoshino') fx('爆食い！', W / 2, 420);
    if (id === 'hirashima') fx('…………', W / 2, 260);
  }
  function onSkillEnd(id) {
    if (stagePhase === 'boss') return boss.skillEnd(id);
    if (id === 'hoshino') {
      // 流れ星：先生（分身）が「おっ」と見とれて数秒止まる
      skill.freeze = SK.list.hoshino.starStop ?? 3;
      say(SK.list.hoshino.dodgeLine || 'おっ……流れ星', 2);
      sfx.secret();
    }
    if (id === 'fujita' && teacher.state === 'window') {
      teacherX = 0;
      setState('writing', writeDur());
    }
  }
  /** 発動中に毎フレーム */
  function tickSkill(dt) {
    for (const f of skillFx) f.t -= dt;
    skillFx = skillFx.filter((f) => f.t > 0);
    skill.grace = Math.max(0, (skill.grace || 0) - dt);
    skill.freeze = Math.max(0, (skill.freeze || 0) - dt);
    const was = skill.t;
    skill.t = Math.max(0, skill.t - dt);
    if (was > 0 && skill.t <= 0) onSkillEnd(me.id);
    if (skill.t <= 0 || stagePhase === 'boss') return;
    const S = mySkill();
    if (skillOn('endo')) {
      // ミニ回転レーン：「ピンポーン」で注文 → 皿が流れてきて、手元に来た瞬間に長押しで1皿ぶん
      skill.plateT -= dt;
      if (skill.plateT <= 0 && !skill.plate) {
        skill.plate = { t: 0 };
        sfx.done();
        fx('ピンポーン♪', W - 70, 470);
      }
      if (skill.plate) {
        skill.plate.t += dt;
        const p = skill.plate.t;
        if (p > 0.55 && p < 0.85 && player.holding) {
          addEat(S.plate ?? 0.3);
          fx('1皿ゲット！', W / 2, 470);
          skill.plate = null;
          skill.plateT = S.plateEvery ?? 1.2;
        } else if (p > 1.4) {
          skill.plate = null;
          skill.plateT = S.plateEvery ?? 1.2;
        }
      }
    }
    if (skillOn('miyazato')) {
      // 続けて食べるとコンボ
      if (player.holding) {
        skill.comboT += dt;
        if (skill.comboT >= (S.comboEvery ?? 0.8)) {
          skill.comboT = 0;
          skill.combo++;
          addEat(S.comboBonus ?? 0.08);
          fx(`${['肉まん', '小籠包', '餃子', 'ごま団子'][skill.combo % 4]}！コンボ×${skill.combo}`, W / 2, 440);
        }
      } else skill.combo = 0;
    }
  }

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
  function text(s, x, y, size, color, weight = 900, align = 'center', font = BODY_FONT) {
    ctx.font = `${weight} ${size}px ${font}`;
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
      const size = 2.1 * r * s; // 画像の1辺。頭がだいたい丸の大きさに収まる
      ctx.drawImage(img, x - size / 2 + (who.offsetX || 0) * r, y - size * 0.5 + (who.offsetY || 0) * r, size, size);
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

  // ───────── 描画（3D に渡す状態と、上に重ねる 2D） ─────────
  /** 黒板に見えている行（最後の4行。書いている行は途中まで） */
  function boardLines() {
    const T = teacher;
    const out = [];
    for (let idx = Math.max(0, T.line - 3); idx <= T.line; idx++) {
      const line = CFG.boardLines[idx % CFG.boardLines.length];
      out.push(idx === T.line ? line.slice(0, Math.floor(T.chars)) : line);
    }
    return out;
  }

  /** カメラ：ふだんは自分の席。捕まった場面は先生→捕まった人の顔へ、ゲームオーバーは先生のブチギレ顔へ寄る */
  function camState() {
    if (cut) {
      if (cut.t < 1.0) return { mode: 'teacher', k: 1 };
      return { mode: 'student', npc: cut.npc, k: 1, wide: cut.npc.state === 'leaving' ? clamp(cut.npc.walk / 0.15, 0, 1) : 0 };
    }
    // ラスボス戦：登場はスポットライトの先生に寄り、戦いは教室を上から見下ろす。エンディングは自分の席から
    if (stagePhase === 'boss' || mode === 'replayEnd') {
      const ph = boss.phase();
      if (ph === 'ending') return { mode: 'play', k: 0, noZoom: true }; // 教室のみんなが見えるように寄らない
      const it = boss.introT();
      if (ph === 'intro' && it < boss.T_REVEAL) return { mode: 'teacher', k: clamp((it - 0.6) / 0.8, 0, 1), dist: 2.4 };
      return { mode: 'top', k: 1 };
    }
    if (mode === 'over' && overKind === 'rank' && overT > 1.7) return { mode: 'tps', k: clamp((overT - 1.7) / 0.5, 0, 1), target: avatar.pos }; // 脱落：自分が出ていくのを後ろから
    if (mode === 'over') return { mode: 'teacher', k: 1, dist: lerp(2.2, 1.45, clamp(overT / 0.35, 0, 1)) };
    // TPS：一人称から背中越しへ引く
    if (stageIntro && stageIntro.kind === 'tps') return { mode: 'tps', k: clamp((stageIntro.t - 1.7) / 1.3, 0, 1), target: { x: 0, z: 0.7 } };
    if (stagePhase === 'tps' && tp) return { mode: 'tps', k: 1, target: tp };
    if (mode === 'secret') return { mode: 'teacher', k: clamp(secretT / 3, 0.35, 0.8), dist: 1.6 };
    if (mode === 'title') return { mode: 'orbit', t: titleT };
    return { mode: 'play', k: 0 };
  }

  function render3d(dt) {
    const T = teacher;
    const facing = mode === 'secret' || mode === 'replay' ? 1 : T.face; // 演出中は先生がこっちを向く
    view.render({
      dt,
      teacher: {
        x: T.state === 'writing' ? Math.sin(T.chalk * 1.3) * 0.9 : teacherX,
        face: facing,
        writing: facing < 0.5 && (T.state === 'writing' || T.state === 'warn'),
        twitch: T.twitch,
        chalk: T.chalk,
        present: stagePhase === 'boss' || mode === 'replayEnd' ? boss.phase() === 'ending' || (boss.phase() === 'intro' && boss.introT() < boss.T_REVEAL) : !(amb || T.state === 'away'),
        leave: T.state === 'leaving' ? T.t / T.dur : 0,
        pos: T.state === 'window' ? { x: lerp(teacherX, -3.3, clamp(T.t / 0.8, 0, 1)), z: lerp(TEACHER_Z, -2.6, clamp(T.t / 0.8, 0, 1)), look: -Math.PI / 2 } : pat ? { x: pat.x, z: pat.z, look: cut || mode === 'over' ? Math.atan2(-pat.x, 1.3 - pat.z) : pat.look } : null, // 見回り中（捕まえるときはこっちを向く）
      },
      fans: cut || mode !== 'play' ? [] : fans, // 寄りの場面では消す
      amb,
      amb2,
      player,
      npcs: outAvatar() ? [...npcs, outAvatar()] : tpsAvatar() && stagePhase === 'tps' ? [...npcs, tpsAvatar()] : npcs,
      tpsClones: tp && (stagePhase === 'tps' || vanish > 0) ? tp.clones.map((c) => ({ x: c.x, z: c.z, spawn: stagePhase === 'boss' ? vanish : c.spawn, chase: c.chase > 0 && stagePhase === 'tps', look: mode === 'over' && c === tp.focus ? Math.atan2(-c.x, 9 - c.z) : c.look })) : [],
      focusClone: tp && mode === 'over' ? tp.clones.indexOf(tp.focus) : -1,
      board: boardLines(),
      cam: camState(),
      shake,
      anger: mode === 'over' ? clamp(overT / 0.35, 0, 1) : 0,
      duel,
      sunset: mode === 'secret',
    });
    if (T.state === 'writing') teacherX = Math.sin(T.chalk * 1.3) * 0.9;
  }
  let teacherX = 0;
  // TPS で立ち上がったプレイヤー（3D ではクラスメイトと同じ体を使う）
  const avatar = { who: null, seat: { x: 0, z: 0.7 }, state: 'free', hide: 1, chew: 0, pos: { x: 0, z: 0.7, ang: Math.PI, walk: 0, eating: false } };
  function tpsAvatar() {
    const intro = stageIntro && stageIntro.kind === 'tps' && stageIntro.t > 2.3; // カメラが引いてから立ち上がる
    if (!(tp || intro) || !me) return null;
    avatar.who = me;
    const P = tp || { x: 0, z: 0.7, ang: Math.PI, walk: 0 };
    Object.assign(avatar.pos, { x: P.x, z: P.z, ang: P.ang, walk: P.walk, eating: player.holding && player.cover <= 0 });
    avatar.chew = player.chew;
    return avatar;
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

  /** 3D の上に重ねる文字：先生の「……ん？」、クラスメイトの名前、しょんぼり線 */
  function drawLabels() {
    if (teacher.state === 'warn') {
      const h = view.teacherHead();
      bubble(h.x + 58, h.y - 40, '……ん？');
    }
    if (teacher.state === 'leaving' && teacher.t < 1.8) {
      const h = view.teacherHead();
      bubble(clamp(h.x + 40, 110, W - 110), h.y - 40, SP.leaveLine);
    }
    // 先生のひとこと・クルッと振り向く予兆
    if (sayLine && sayLine.t > 0 && !amb && teacher.state !== 'away') {
      const h = view.teacherHead();
      bubble(clamp(h.x + 30, 100, W - 100), clamp(h.y - 50, 80, 560), sayLine.text);
    }
    if (pat && pat.quick && pat.quick.t < (PT.quickTurnOmen ?? 0.5)) {
      const h = view.teacherHead();
      text('!?', h.x, h.y - 44 - Math.sin(pat.quick.t * 30) * 3, 30, '#ff3b30');
    }
    // 視界が自分の席に近い・入っている（席は画面の下なので、画面のふちで知らせる）
    if (seenNow || nearNow) {
      const a = seenNow ? 0.55 : 0.25 + 0.25 * Math.sin(performance.now() / 70);
      const g = ctx.createLinearGradient(0, H, 0, H - 240);
      g.addColorStop(0, `rgba(230,30,30,${a})`);
      g.addColorStop(1, 'rgba(230,30,30,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, H - 240, W, 240);
      text(seenNow ? '見られてる！食べるな！' : '視界が近い！', W / 2, 572, 18, '#fff');
    }
    // 遠藤：挑発の吹き出し・驚き
    for (const n of npcs) {
      if (!(n.taunt > 0) && !(n.surprise > 0) && !(n.abunai > 0)) continue;
      const h = view.npcHead(n);
      if (!h) continue;
      if (n.abunai > 0) bubble(clamp(h.x + 40, 110, W - 110), h.y - 58, `${n.who.name}「${AV.line || '危ない！危ない！'}」`);
      if (n.taunt > 0) bubble(clamp(h.x + 40, 80, W - 80), h.y - 58, HV.line || 'ほらこいよ');
      if (n.surprise > 0) {
        text('！', h.x + 30, h.y - 50, 34, '#e8273c');
        // 遠藤が画面の外のこともあるので、だれの声か分かるように名前をつける
        // 先生に重ならないように、先生と反対側（上か下）に出す
        const ty = view.teacherHead().y;
        if (n.surprise > 0.4) bubble(clamp(h.x + 40, 110, W - 110), ty < 330 ? 560 : 100, `${n.who.name}「${VC.nandeinno?.line || 'なんでいんの？'}」`);
      }
    }
    if (hallT > 0) {
      const d = view.doorPos();
      ctx.globalAlpha = Math.min(1, hallT * 2) * 0.85;
      text(`…${HV.line || 'ほらこいよ'}…`, clamp(d.x - 20, 70, W - 70), d.y - 60, 13, '#e9e2cf', 700);
      ctx.globalAlpha = 1;
    }
    // びっくり登場の予兆の文字（音が出せないときも気づけるように）
    for (const [i, a] of [amb, amb2].entries()) {
      if (!a || (a.phase !== 'omen' && a.phase !== 'feint')) continue;
      const f = view.ambFocus(i);
      if (f) {
        const s = a.phase === 'omen' ? SP.kinds[a.kind].omen : SP.kinds[a.kind].feint;
        const x = clamp(f.x, 70, W - 70);
        const y = clamp(f.y - 50, 80, 560);
        ctx.save();
        ctx.translate(x + (a.phase === 'omen' ? Math.sin(a.t * 50) * 2 : 0), y);
        ctx.rotate(-0.08);
        ctx.lineWidth = 5;
        ctx.strokeStyle = 'rgba(30,20,10,0.8)';
        ctx.font = '900 22px sans-serif';
        ctx.textAlign = 'center';
        ctx.strokeText(s, 0, 0);
        text(s, 0, 0, 22, a.phase === 'omen' ? '#ffe08a' : '#fff');
        ctx.restore();
      }
    }
    for (const n of npcs) {
      if (n.state === 'gone') continue;
      const h = view.npcHead(n);
      if (!h) continue;
      if (n.state === 'leaving') {
        text(n.who.name, h.x, h.y + 34, 11, '#fff');
        ctx.strokeStyle = 'rgba(70,90,160,0.8)';
        ctx.lineWidth = 2;
        for (let i = -1; i <= 1; i++) {
          ctx.beginPath();
          ctx.moveTo(h.x + i * 8, h.y - 34);
          ctx.lineTo(h.x + i * 8, h.y - 20);
          ctx.stroke();
        }
      }
    }
  }

  /** TPS：スティック・食べるボタン・頭の上のあやしいゲージ・「見つけた！」 */
  function drawTpsUi() {
    if (!tp) return;
    const h = view.npcHead(avatar);
    if (h) {
      rr(h.x - 30, h.y - 46, 60, 9, 4, 'rgba(0,0,0,0.5)');
      rr(h.x - 29, h.y - 45, 58 * tp.sus, 7, 3, tp.sus > 0.7 ? '#ff3b30' : '#ffb340');
      if (tp.sus > 0.02) text('あやしい', h.x, h.y - 56, 10, '#fff');
    }
    for (const c of tp.clones) {
      if (!(c.found > 0)) continue;
      const q = view.cloneHead(tp.clones.indexOf(c));
      if (q) bubble(clamp(q.x, 70, W - 70), clamp(q.y - 30, 80, 560), '見つけた！');
    }
    if (seenNow || nearNow) {
      ctx.strokeStyle = `rgba(230,30,30,${seenNow ? 0.9 : 0.4 + 0.4 * Math.sin(performance.now() / 70)})`;
      ctx.lineWidth = seenNow ? 14 : 8;
      ctx.strokeRect(0, 50, W, H - 50);
      text(seenNow ? '見られてる！' : '視界が近い！', W / 2, 74, 16, '#fff');
    }
    // スティック（左下）と食べるボタン（右下）
    const st = [...ptrs.values()].find((q) => q.role === 'stick');
    const cx = st ? st.sx : 72;
    const cy = st ? st.sy : 568;
    circle(cx, cy, STICK_R, 'rgba(255,255,255,0.15)');
    const mv = moveInput();
    circle(cx + mv.x * STICK_R * 0.7, cy + mv.y * STICK_R * 0.7, 22, 'rgba(255,255,255,0.55)');
    if (!st) text('移動', cx, cy + STICK_R + 12, 11, '#fff', 700);
    const b = uiButtons().find((x) => x.id === 'eat');
    circle(b.x, b.y, b.r, player.holding ? '#e8573c' : 'rgba(0,0,0,0.5)');
    text(player.holding ? 'もぐもぐ' : '食べる', b.x, b.y, 14, '#fff');
  }

  /** 長押しの案内 */
  function drawHint() {
    const P = player;
    rr(30, 598, W - 60, 34, 17, P.holding ? '#e8573c' : 'rgba(0,0,0,0.45)');
    text(P.holding ? 'もぐもぐ…' : '長押しで食べる（離すと隠す）', W / 2, 615, 14, '#fff');
  }

  /** 「〇〇！出ていけ！」：カメラが先生の顔に寄り、次に捕まった生徒の顔へ振られる（3D）。ここでは文字と集中線を重ねる */
  function speedLines(cx, cy, a, t) {
    ctx.strokeStyle = `rgba(255,255,255,${a})`;
    ctx.lineWidth = 3;
    for (let i = 0; i < 36; i++) {
      const ang = (i / 36) * Math.PI * 2 + t * 0.4;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * 190, cy + Math.sin(ang) * 230);
      ctx.lineTo(cx + Math.cos(ang) * 520, cy + Math.sin(ang) * 520);
      ctx.stroke();
    }
  }
  function drawCut() {
    const t = cut.t;
    const n = cut.npc;
    const k = clamp(t / 0.25, 0, 1);
    // ふちを暗く（真ん中の顔は見せる）
    const g = ctx.createRadialGradient(W / 2, 250, 120, W / 2, 300, 420);
    g.addColorStop(0, 'rgba(10,10,20,0)');
    g.addColorStop(1, `rgba(10,10,20,${0.7 * k})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    speedLines(W / 2, 260, 0.18 * k, t);
    if (t > 0.2 && t < 1.0 && cut.reason) {
      // ランキング最下位：名前と理由の2行
      const pop = 1 + Math.max(0, 0.45 - t) * 1.2;
      ctx.save();
      ctx.translate(W / 2, 486);
      ctx.scale(pop, pop);
      rr(-(W - 24) / 2, -46, W - 24, 92, 16, '#fff');
      text(`${n.who.name}！`, 0, -20, 28, '#c0392b', 900, 'center', FONT);
      ctx.font = `900 18px ${FONT}`;
      text(cut.reason, 0, 18, Math.min(18, (18 * (W - 44)) / ctx.measureText(cut.reason).width), '#c0392b', 900, 'center', FONT);
      ctx.restore();
    } else if (t > 0.2 && t < 1.0) {
      const line = CFG.teacher.catchLine.replace('{name}', n.who.name);
      ctx.font = '900 26px sans-serif';
      const tw = ctx.measureText(line).width;
      const size = Math.min(32, (32 * (W - 40)) / tw);
      const pop = 1 + Math.max(0, 0.45 - t) * 1.2;
      ctx.save();
      ctx.translate(W / 2, 486);
      ctx.scale(pop, pop);
      rr(-(W - 32) / 2, -32, W - 32, 64, 16, '#fff');
      text(line, 0, 0, size, '#c0392b');
      ctx.restore();
    }
    if (t > 1.05) {
      // 捕まった生徒のひとこと
      const line = n.who.exitLine;
      ctx.font = '700 17px sans-serif';
      const w = Math.min(W - 40, ctx.measureText(line).width + 30);
      rr(W / 2 - w / 2, 470, w, 44, 14, 'rgba(255,255,255,0.94)');
      text(line, W / 2, 492, Math.min(17, (17 * (w - 20)) / ctx.measureText(line).width), '#2b2620', 700);
      text(n.who.name, W / 2, 536, 15, '#fff');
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
    if (banner.big) {
      // 画面いっぱいに
      const pop = 1 + Math.max(0, 0.3 - t) * 2;
      rr(0, 200, W, 190, 0, 'rgba(160,20,30,0.9)');
      ctx.save();
      ctx.translate(W / 2, 280);
      ctx.scale(pop, pop);
      ctx.font = `400 46px ${FONT}`;
      text(banner.text, 0, 0, Math.min(46, (46 * (W - 30)) / ctx.measureText(banner.text).width), '#fff', 400, 'center', FONT);
      ctx.restore();
      text(banner.sub, W / 2, 345, 16, '#ffe08a');
    } else {
      rr(0, 250, W, 90, 0, 'rgba(160,20,30,0.85)');
      ctx.font = `400 36px ${FONT}`;
      text(banner.text, W / 2, 285, Math.min(36, (36 * (W - 30)) / ctx.measureText(banner.text).width), '#fff', 400, 'center', FONT);
      text(banner.sub, W / 2, 322, 16, '#ffe08a');
    }
    ctx.globalAlpha = 1;
  }

  /** 画面の右端：全員の食べた数（自分は黄色、最下位に「危険」） */
  function drawRanking() {
    if (!RK.enabled || duel || stagePhase !== 'class' || !me) return;
    const list = rankList();
    const x = W - 98;
    const y0 = 58;
    const rh = DEBUG ? 15 : 13;
    rr(x - 4, y0 - 4, 100, 22 + list.length * rh, 8, 'rgba(15,25,20,0.55)');
    const left = Math.max(0, rank.next - time);
    text(`発表まで ${left.toFixed(DEBUG ? 1 : 0)}秒`, x + 46, y0 + 6, 10, left < 4 ? '#ff8a7a' : '#cfe8d8', 900);
    list.forEach((e, i) => {
      const y = y0 + 20 + i * rh;
      const mine = e.n === 'me';
      const lastOne = i === list.length - 1;
      if (mine) rr(x - 2, y - rh / 2, 96, rh, 4, lastOne ? '#e8473c' : '#f3c86b');
      const col = mine ? '#2b2620' : lastOne ? '#ff8a7a' : '#f4f1e8';
      text(`${i + 1}`, x + 4, y, 10, col, 900);
      text(e.who.name.slice(0, 5), x + 12, y, 10, col, 900, 'left');
      text(DEBUG ? e.v.toFixed(1) : `${e.c}`, x + 92, y, 10, col, 900, 'right');
      if (lastOne) text('⚠危険', x - 8, y, 9, '#ff5a4a', 900, 'right');
      if (DEBUG && e.n !== 'me') text(`×${e.n.rate?.toFixed(2) ?? '-'}`, x - (lastOne ? 44 : 8), y, 9, '#ff0', 700, 'right');
    });
  }
  /** ランキング発表：順位をドンと出して、最下位を赤く */
  function drawRankAnn() {
    const A = rankAnn;
    const t = A.t;
    ctx.fillStyle = 'rgba(10,10,20,0.6)';
    ctx.fillRect(0, 0, W, H);
    const pop = 1 + Math.max(0, 0.25 - t) * 2;
    ctx.save();
    ctx.translate(W / 2, 112);
    ctx.scale(pop, pop);
    rr(-W / 2 + 14, -30, W - 28, 60, 14, '#c0392b');
    text(`第${A.num}回 ${RK.title || 'ランキング発表'}`, 0, 0, 26, '#fff', 900, 'center', FONT);
    ctx.restore();
    const rh = Math.min(30, 330 / A.list.length);
    A.list.forEach((e, i) => {
      const y = 170 + i * rh;
      const show = t > 0.1 + i * 0.05;
      if (!show) return;
      const lastOne = i === A.list.length - 1;
      const mine = e.n === 'me';
      const red = lastOne && t > 1.1;
      rr(30, y, W - 60, rh - 4, 8, red ? (Math.floor(t * 8) % 2 ? '#e8473c' : '#b02a1c') : mine ? '#f3c86b' : 'rgba(255,255,255,0.88)');
      const col = red ? '#fff' : '#2b2620';
      text(`${i + 1}位`, 62, y + rh / 2 - 2, 14, col, 900, 'center', FONT);
      drawFace(e.who, 100, y + rh / 2 - 2, rh / 2 - 3);
      text(e.who.name + (mine ? '（自分）' : ''), 122, y + rh / 2 - 2, 14, col, 900, 'left');
      text(`${e.c}個`, W - 44, y + rh / 2 - 2, 15, col, 900, 'right', FONT);
    });
    if (t > 1.1) {
      const last = A.list[A.list.length - 1];
      text(last.n === 'me' ? 'まさかの最下位…！' : `最下位は ${last.who.name}！`, W / 2, 170 + A.list.length * rh + 26, 22, '#ffe08a', 900, 'center', FONT);
    }
  }
  function drawHud() {
    rr(0, 0, W, 50, 0, 'rgba(20,30,24,0.85)');
    text(`⏱ ${time.toFixed(1)}秒`, 14, 17, 15, '#fff', 900, 'left');
    text(`🍱 ${player.count}個`, 14, 37, 13, '#ffe08a', 900, 'left');
    // 食べかけ
    rr(78, 32, 50, 8, 4, 'rgba(255,255,255,0.2)');
    rr(78, 32, 50 * player.eat, 8, 4, '#ffe08a');
    const seated = npcs.filter((n) => n.state === 'seated').length;
    if (stagePhase === 'tps' && tp) text(`生き残れ あと${Math.max(0, (ST.tpsDuration ?? 60) - tp.t).toFixed(0)}秒`, 140, 17, 12, '#ff9a8a', 900, 'left');
    else text(duel ? '一騎打ち' : `残り ${seated + 1}人`, 140, 17, 12, duel ? '#ff9a8a' : '#cfe8d8', 900, 'left');
    // 怒りゲージ
    text('怒り', 206, 25, 12, '#ffb3a6', 900, 'left');
    rr(236, 18, 108, 14, 7, 'rgba(255,255,255,0.2)');
    rr(236, 18, 108 * anger, 14, 7, '#e8473c');
  }

  /** スキル：ボタン（ゲージの輪・満タンで光る）と、発動中の残り時間 */
  /** スキル発動中の見た目（教室・TPS。ボス戦は boss.js） */
  function drawSkillFx() {
    const now = performance.now() / 1000;
    if (stagePhase !== 'boss' && skill.t > 0) {
      if (skillOn('yuta')) {
        // 色あせて zzz
        ctx.fillStyle = 'rgba(190,180,160,0.35)';
        ctx.fillRect(0, 0, W, H);
        for (let i = 0; i < 3; i++) text('z', 250 + i * 18, 420 - ((now * 30 + i * 22) % 70), 14 + i * 5, 'rgba(80,80,120,0.8)');
      }
      if (skillOn('kano')) {
        // 金色のオーラと残り秒数
        const gg = ctx.createRadialGradient(W / 2, H / 2, 140, W / 2, H / 2, 440);
        gg.addColorStop(0, 'rgba(255,215,80,0)');
        gg.addColorStop(1, `rgba(255,200,40,${0.4 + 0.12 * Math.sin(now * 8)})`);
        ctx.fillStyle = gg;
        ctx.fillRect(0, 0, W, H);
        text(`3位の実力 あと${skill.t.toFixed(1)}秒`, W / 2, 600, 15, '#b8860b');
      }
      if (skillOn('okada')) {
        ctx.fillStyle = 'rgba(200,220,255,0.18)';
        ctx.fillRect(0, 0, W, H);
        text('気配ゼロ', W / 2, 600, 13, 'rgba(60,80,120,0.7)');
      }
      if (skillOn('hirashima')) {
        const g = ctx.createRadialGradient(W / 2, H / 2, 120, W / 2, H / 2, 420);
        g.addColorStop(0, 'rgba(0,0,0,0)');
        g.addColorStop(1, 'rgba(20,0,40,0.55)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
      }
      if (skillOn('miyazato')) for (let i = 0; i < 5; i++) text('🏮', 36 + i * 72, 80 + Math.sin(now * 3 + i) * 4, 26, '#fff');
      if (skillOn('hoshino')) for (let i = 0; i < 6; i++) text('✦', (i * 67 + now * 20) % W, 90 + ((i * 53) % 120), 12, 'rgba(255,240,150,0.9)');
      if (skillOn('komiya') && stagePhase === 'class') {
        // 先生が振り向くまで「あと○秒」
        const T = teacher;
        const left = T.state === 'writing' ? T.dur - T.t : T.state === 'warn' ? 0 : null;
        if (left !== null) {
          rr(W / 2 - 70, 96, 140, 34, 10, left < 1.2 ? '#c0392b' : 'rgba(0,0,0,0.65)');
          text(`振り向くまで あと${Math.max(0, left).toFixed(1)}秒`, W / 2, 113, 13, '#fff');
        }
      }
      if (skillOn('endo')) {
        // ミニ回転レーン：皿が右から流れ、枠に来た瞬間に長押し
        rr(0, 450, W, 40, 0, '#ffffff');
        rr(0, 452, W, 36, 0, '#7a3b16');
        rr(W / 2 - 26, 452, 52, 36, 6, 'rgba(255,220,120,0.35)');
        if (skill.plate) {
          const x = W + 30 - (skill.plate.t / 1.4) * (W + 60);
          text('🍣', x, 470, 24, '#fff');
        }
      }
    }
    for (const f of skillFx) {
      ctx.globalAlpha = Math.min(1, f.t * 2);
      text(f.text, f.x, f.y - (1.4 - f.t) * 30, 18, '#ffe08a');
    }
    ctx.globalAlpha = 1;
  }
  function drawSkillUi() {
    const S = mySkill();
    if (!S) return;
    const b = uiButtons().find((x) => x.id === 'skill');
    if (b) {
      const ready = skillReady();
      const pulse = ready ? 0.5 + 0.5 * Math.sin(performance.now() / 120) : 0;
      if (ready) circle(b.x, b.y, b.r + 6 + pulse * 4, `rgba(255,220,80,${0.35 + pulse * 0.3})`);
      circle(b.x, b.y, b.r, ready ? '#e8573c' : 'rgba(0,0,0,0.55)');
      ctx.strokeStyle = skill.t > 0 ? '#7fe0ff' : '#ffe08a';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r - 2, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (skill.t > 0 ? skill.t / S.duration : skill.gauge));
      ctx.stroke();
      text(skill.t > 0 ? '発動中' : 'スキル', b.x, b.y - 4, 12, '#fff');
      text(skill.t > 0 ? `${skill.t.toFixed(1)}` : ready ? 'E' : `${Math.floor(skill.gauge * 100)}%`, b.x, b.y + 10, 10, '#fff', 700);
    }
    if (skill.t > 0) {
      rr(8, 56, 200, S.short ? 36 : 22, 11, 'rgba(20,60,90,0.8)');
      text(`★ ${S.name}`, 16, 67, 12, '#fff', 900, 'left');
      rr(150, 63, 52 * (skill.t / S.duration), 8, 4, '#7fe0ff');
      if (S.short) text(S.short, 16, 82, 10, '#bfe9ff', 700, 'left'); // ひとこと説明
    }
  }
  /** スキルのカットイン：顔写真のアップ＋技名 */
  function drawCutin() {
    const S = mySkill();
    const T = SK.cutinTime ?? 1.1;
    const t = T - skill.cut; // 0 → T
    const inK = clamp(t / 0.18, 0, 1);
    const outK = clamp(skill.cut / 0.18, 0, 1);
    const k = Math.min(inK, outK);
    ctx.fillStyle = `rgba(0,0,0,${0.45 * k})`;
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.translate((1 - inK) * -W + (1 - outK) * W, 0);
    // ななめの帯
    ctx.beginPath();
    ctx.moveTo(0, 210);
    ctx.lineTo(W, 170);
    ctx.lineTo(W, 380);
    ctx.lineTo(0, 420);
    ctx.closePath();
    ctx.fillStyle = '#e8573c';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,240,180,0.5)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 14; i++) {
      const y = 190 + ((i * 23 + t * 900) % 220);
      ctx.beginPath();
      ctx.moveTo(0, y + 20);
      ctx.lineTo(W, y - 20);
      ctx.stroke();
    }
    drawFace(me, 95, 295, 78 + Math.sin(t * 30) * 2);
    text(me.name, 250, 240, 18, '#ffe08a', 900, 'center', FONT);
    ctx.font = `400 26px ${FONT}`;
    const tw = ctx.measureText(S.name).width;
    text(S.name, 250, 278, Math.min(26, (26 * 190) / tw), '#fff', 400, 'center', FONT);
    text('発動！', 250, 312, 22, '#ffe08a', 400, 'center', FONT);
    ctx.restore();
    // ひとこと説明（肩書き ― 何が起きるか）
    if (S.short) {
      const line = S.title ? `${S.title} ― ${S.short}` : S.short;
      ctx.font = `900 15px ${BODY_FONT}`;
      const lw = Math.min(W - 16, ctx.measureText(line).width + 24);
      ctx.globalAlpha = k;
      rr(W / 2 - lw / 2, 432, lw, 34, 10, 'rgba(255,255,255,0.95)');
      text(line, W / 2, 449, Math.min(15, (15 * (lw - 20)) / ctx.measureText(line).width), '#c0392b');
      ctx.globalAlpha = 1;
    }
  }

  /** ゲームオーバー：カメラが先生のブチギレ顔へズームイン（3D）。赤いフラッシュ・怒りマーク・怒鳴りセリフを重ねる */
  function drawOver() {
    if (overKind === 'rank' && overT > 1.7) {
      // 出ていく自分の後ろ姿に、理由とひとこと
      rr(14, 70, W - 28, 74, 16, 'rgba(255,255,255,0.94)');
      text(`${me.name}、脱落…`, W / 2, 94, 22, '#c0392b', 900, 'center', FONT);
      ctx.font = `900 15px ${BODY_FONT}`;
      text(angryLine, W / 2, 124, Math.min(15, (15 * (W - 50)) / ctx.measureText(angryLine).width), '#5c3a00');
      if (overT > 2.6) {
        rr(W / 2 - 130, 520, 260, 44, 14, 'rgba(255,255,255,0.9)');
        text(me.exitLine, W / 2, 542, 16, '#2b2620', 700);
      }
      return;
    }
    const k = clamp(overT / 0.35, 0, 1);
    ctx.fillStyle = `rgba(200,20,20,${0.45 * Math.max(0, 1 - overT * 1.5)})`;
    ctx.fillRect(0, 0, W, H);
    speedLines(W / 2, 280, 0.16 * k, overT);
    // 怒りマーク
    if (k > 0.6) {
      ctx.strokeStyle = '#e8273c';
      ctx.lineWidth = 7;
      const ax = W * 0.8,
        ay = 165;
      for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        ctx.beginPath();
        ctx.moveTo(ax + dx * 7, ay + dy * 19);
        ctx.quadraticCurveTo(ax + dx * 7, ay + dy * 7, ax + dx * 19, ay + dy * 7);
        ctx.stroke();
      }
    }
    if (k >= 1) {
      ctx.font = '900 22px sans-serif';
      const w = Math.min(W - 20, ctx.measureText(angryLine).width + 30);
      rr(W / 2 - w / 2, 62, w, 56, 16, '#fff');
      text(angryLine, W / 2, 90, Math.min(22, (22 * (W - 50)) / ctx.measureText(angryLine).width), '#c0392b');
      if (overRetort && overT > 0.8) {
        ctx.font = '900 16px sans-serif';
        const w2 = Math.min(W - 30, ctx.measureText(overRetort).width + 26);
        rr(W / 2 - w2 / 2, 128, w2, 40, 12, '#fff3c4');
        text(overRetort, W / 2, 148, Math.min(16, (16 * (W - 56)) / ctx.measureText(overRetort).width), '#5c3a00');
      }
    }
  }

  function draw() {
    render3d(lastDt);
    ctx.clearRect(0, 0, W, H);
    if (duel) {
      ctx.fillStyle = 'rgba(120,0,0,0.12)';
      ctx.fillRect(0, 0, W, H);
    }
    if ((mode === 'play' || mode === 'replayAmb') && !cut && stagePhase !== 'boss') drawLabels();
    if (stagePhase === 'boss' || mode === 'replayEnd') {
      boss.draw(ctx);
    } else if (mode === 'play' && stagePhase === 'tps') {
      drawTpsUi();
      drawHud();
    } else if (mode === 'play' && !cut) {
      drawHint();
      drawHud();
      if (mode === 'play' && !rankAnn) drawRanking();
    }
    if (rankAnn) drawRankAnn();
    if (DEBUG) {
      fps = lerp(fps, 1 / Math.max(lastDt, 0.001), 0.05);
      text(`${fps.toFixed(0)}fps  描画${view.calls()}回`, W - 8, 62, 11, '#ff0', 700, 'right');
    }
    if (mode === 'play' && !cut) (drawSkillFx(), drawSkillUi());
    if (cut) drawCut();
    if (banner && !cut) drawBanner(lastDt);
    if (skill.cut > 0) drawCutin();
    if (mode === 'over' && stagePhase !== 'boss') drawOver();
    if (mode === 'secret') drawSecret();
  }

  /** 隠しシーン：図鑑を全部解放したときの、宮田先生の特別なひとこと */
  let secretT = 0;
  function drawSecret() {
    const lines = CFG.teacher.secretLines;
    ctx.fillStyle = 'rgba(255,140,60,0.12)'; // 夕方の色
    ctx.fillRect(0, 0, W, H);
    const i = Math.min(lines.length - 1, Math.floor(secretT / 2.4));
    if (secretT > 0.8) {
      ctx.font = '900 18px sans-serif';
      const tw = ctx.measureText(lines[i]).width;
      rr(20, 470, W - 40, 70, 16, 'rgba(255,255,255,0.92)');
      text(lines[i], W / 2, 505, Math.min(18, (18 * (W - 70)) / tw), '#5c2a3d');
    }
    text('宮田先生', W / 2, 560, 18, '#fff');
    text('タップでもどる', W / 2, 600, 12, 'rgba(255,255,255,0.85)', 700);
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
    $('resTitle').textContent = overKind === 'rank' ? `第${rank.n}回のランキング発表で脱落…` : 'ゲームオーバー';
    $('resBody').innerHTML = `${newBest ? '<div class="newbest">ハイスコア更新！</div>' : ''}
      <div style="font-size:30px;font-weight:900;margin:2px 0">${time.toFixed(1)}秒</div>
      <div>完食した弁当：<b>${player.count}個</b></div>
      <div class="sub" style="margin-top:4px">退出させられたクラスメイト：${out.length ? out.join('、') : 'なし'}</div>
      ${newUnlocks.length ? `<div style="margin-top:4px;font-weight:900;color:#c0392b">図鑑に追加：${newUnlocks.join('、')}</div>` : ''}
      <div class="sub" style="margin-top:4px">ハイスコア ${Math.max(prev.time, time).toFixed(1)}秒 ／ 最多 ${best.count}個</div>`;
    show('result', true);
  }

  // ───────── 図鑑 ─────────
  /** 演出のあとの片付け（先生を黒板の前に戻す） */
  function resetStage() {
    stagePhase = 'class';
    stageIntro = null;
    tp = null;
    vanish = 0;
    pat = null;
    fans = [];
    npcs = [];
    amb = amb2 = null;
    trip = null;
    overKind = null;
    replaying = false;
    cut = null;
    teacher.face = 0;
    setState('writing', 3);
  }
  function showZukan() {
    mode = 'title';
    resetStage();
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
    // 宮田先生の登場シーン（その登場で初めてやられると解放）
    const kinds = Object.entries(SP.kinds).filter(([, v]) => v.on);
    $('ambSection').hidden = !SP.enabled || !kinds.length;
    const ag = $('ambGrid');
    ag.innerHTML = '';
    for (const [k, v] of kinds) {
      const open = ambZukan.has(k);
      const b = document.createElement('button');
      b.className = 'face wide' + (open ? '' : ' lock');
      const c = document.createElement('canvas');
      c.width = c.height = 112;
      if (open) faceCanvas(c.getContext('2d'), CFG.teacher);
      else silhouette(c.getContext('2d'));
      b.appendChild(c);
      b.insertAdjacentHTML('beforeend', `<span>${open ? v.title : '？？？'}</span>`);
      if (open) b.onclick = () => replayAmb(k);
      ag.appendChild(b);
    }
    // 特別：ラスボス撃破・エンディング（押すと見直せる）
    const sg = $('spGrid');
    sg.innerHTML = '';
    for (const [k, title] of [['boss', 'ラスボス撃破'], ['ending', 'エンディング']]) {
      const open = special.has(k);
      const b = document.createElement('button');
      b.className = 'face wide' + (open ? '' : ' lock');
      const c = document.createElement('canvas');
      c.width = c.height = 112;
      const g = c.getContext('2d');
      if (open && k === 'boss' && bossThumb.complete) g.drawImage(bossThumb, 0, 0, 112, 112 * 1.29);
      else if (open) faceCanvas(g, CFG.teacher);
      else silhouette(g);
      b.appendChild(c);
      b.insertAdjacentHTML('beforeend', `<span>${open ? title : '？？？'}</span>`);
      if (open) b.onclick = () => replaySpecial(k);
      sg.appendChild(b);
    }
    $('spNote').textContent = clearRec ? `クリア ${clearRec.clears}回 ／ 最速 ${clearRec.clearTime.toFixed(1)}秒 ／ グレイズ最多 ${clearRec.graze}` : '最終決戦を生き残ると…';
    $('ambNote').textContent = `${kinds.filter(([k]) => ambZukan.has(k)).length} / ${kinds.length}。後半、先生が職員室へ行ったあとに…`;
  }
  const bossThumb = new Image();
  bossThumb.src = BC.image;
  /** 図鑑から見直す：ラスボスの登場・エンディング */
  function replaySpecial(k) {
    show('zukan', false);
    replaying = true;
    npcs = makeNpcs();
    if (k === 'boss') {
      mode = 'play';
      stagePhase = 'boss';
      teacher.face = 1;
      setState('watching', 9999);
      boss.start(npcs.slice(0, 4).map((n) => n.who), true);
      for (const n of npcs.slice(0, 4)) n.state = 'gone';
    } else {
      mode = 'replayEnd';
      for (const n of npcs) ((n.state = 'seated'), (n.hide = 0), (n.eating = true), (n.exitAt = 1e9));
      teacher.face = 1;
      setState('watching', 9999);
      boss.startEnding(true);
    }
  }
  /** 図鑑から先生の登場シーンを見直す */
  function replayAmb(kind) {
    show('zukan', false);
    mode = 'replayAmb';
    replaying = true;
    const who = me || CFG.students[0];
    npcs = [{ who, seat: SEATS[0], state: 'seated', hide: 1, eating: false, chew: 0, next: 99, walk: 0, exitAt: 0 }];
    teacher.state = 'away';
    trip = null;
    startOmenOf(kind);
  }
  function startOmenOf(kind) {
    const keepFrom = SP.kinds[kind].from;
    const others = Object.keys(SP.kinds).filter((k) => k !== kind && SP.kinds[k].on);
    for (const k of others) SP.kinds[k].on = false;
    SP.kinds[kind].from = -1;
    startOmen();
    SP.kinds[kind].from = keepFrom;
    for (const k of others) SP.kinds[k].on = true;
  }
  /** 見直し：やられたときの演出まで見せて図鑑へ戻る */
  function replayOver(kind) {
    mode = 'over';
    overT = 0;
    shake = 1;
    overKind = kind;
    angryLine = SP.kinds[kind].overLine;
    sfx.shout();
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
    const n = { who, seat: SEATS[Math.floor(SEATS.length / 2)], state: 'seated', hide: 1, eating: false, chew: 0, next: 99, walk: 0, exitAt: 0 };
    npcs = [n];
    cut = { npc: n, t: 0 };
    sfx.caught();
  }
  function playSecret() {
    show('zukan', false);
    mode = 'secret';
    secretT = 0;
    npcs = []; // 先生と2人きり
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
  // ───────── タイトル・キャラ選択（カルーセル） ─────────
  // 前回選んだ人を覚えておき、次は最初からその人を真ん中に
  me = CFG.students.find((s) => s.id === localStorage.getItem('hayaben.me')) || null;
  let selIdx = Math.max(0, CFG.students.indexOf(me));
  let dragX = null; // スワイプ中の指の位置
  let dragOff = 0; // スワイプ中のずれ（カード何枚ぶんか）
  const CARD_W = 118;
  const cards = [];
  function buildPick() {
    const track = $('track');
    track.innerHTML = '';
    cards.length = 0;
    CFG.students.forEach((s, i) => {
      const c = document.createElement('div');
      c.className = 'card';
      const cv2 = document.createElement('canvas');
      cv2.width = cv2.height = 112;
      faceCanvas(cv2.getContext('2d'), s);
      c.appendChild(cv2);
      c.insertAdjacentHTML('beforeend', `<span class="dela">${s.name}</span>`);
      c.onclick = () => dragOff === 0 && i !== selIdx && setSel(i);
      track.appendChild(c);
      cards.push(c);
    });
    layoutCards();
    showCardInfo();
    $('toSelect').disabled = false;
    $('toSelect').textContent = 'スタート';
  }
  /** 真ん中のカードは大きく手前、左右は小さく奥へ */
  function layoutCards() {
    const n = cards.length;
    cards.forEach((c, i) => {
      let off = i - selIdx - dragOff;
      if (off > n / 2) off -= n; // ぐるっと一周つながる
      if (off < -n / 2) off += n;
      const a = Math.abs(off);
      c.style.transform = `translateX(${off * CARD_W * (a < 1 ? 1 : 0.78) + Math.sign(off) * (a < 1 ? 0 : CARD_W * 0.22)}px) translateZ(${-a * 140}px) rotateY(${-clamp(off, -2, 2) * 28}deg) scale(${a < 0.5 ? 1.12 : 1})`;
      c.style.opacity = a > 2.6 ? 0 : 1 - a * 0.18;
      c.style.zIndex = String(100 - Math.round(a * 10));
      c.style.transition = dragX === null ? '' : 'none';
      c.classList.toggle('on', i === selIdx && dragX === null);
    });
  }
  function setSel(i) {
    const n = CFG.students.length;
    selIdx = (i + n) % n;
    sfx.swish();
    layoutCards();
    showCardInfo();
  }
  const stars = (v) => '★'.repeat(v) + `<i>${'★'.repeat(3 - v)}</i>`;
  function showCardInfo() {
    const s = CFG.students[selIdx];
    const S = SK.list[s.id] || {};
    $('ciName').innerHTML = `<span class="ext">${s.name}</span>`;
    $('ciTitle').textContent = S.title ? `「${S.title}」` : `（${s.personality}）`;
    $('ciSkill').textContent = S.name ? `スキル：${S.name}` : '';
    $('ciShort').textContent = S.short || '';
    const st = S.stats || [2, 2, 2];
    $('ciStats').innerHTML = `<span>食べる速さ</span><span class="stars">${stars(st[0])}</span><span>隠れ上手</span><span class="stars">${stars(st[1])}</span><span>スキルの強さ</span><span class="stars">${stars(st[2])}</span>`;
    $('ciDesc').textContent = S.desc || '';
    $('ciDesc').hidden = true;
    $('ciMore').textContent = 'くわしく ▼';
  }
  $('ciMore').onclick = () => {
    const d = $('ciDesc');
    d.hidden = !d.hidden;
    $('ciMore').textContent = d.hidden ? 'くわしく ▼' : 'とじる ▲';
  };
  $('prevBtn').onclick = (e) => (e.stopPropagation(), setSel(selIdx - 1));
  $('nextBtn').onclick = (e) => (e.stopPropagation(), setSel(selIdx + 1));
  // スワイプ（PCはドラッグ）で切りかえ
  const car = $('carousel');
  car.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.arrow')) return;
    dragX = e.clientX;
    dragOff = 0;
    car.setPointerCapture(e.pointerId);
  });
  car.addEventListener('pointermove', (e) => {
    if (dragX === null) return;
    dragOff = -(e.clientX - dragX) / CARD_W;
    layoutCards();
  });
  const dragEnd = () => {
    if (dragX === null) return;
    const moved = Math.round(dragOff + Math.sign(dragOff) * 0.2); // 少しのスワイプでも1枚動く
    const was = dragOff;
    dragX = null;
    dragOff = 0;
    if (Math.abs(was) > 0.12) setSel(selIdx + moved);
    else layoutCards();
    if (Math.abs(was) > 0.05) {
      dragOff = 1e-9; // スワイプの直後のクリックで別のカードを選ばない
      setTimeout(() => (dragOff = 0), 0);
    }
  };
  car.addEventListener('pointerup', dragEnd);
  car.addEventListener('pointercancel', dragEnd);
  addEventListener('keydown', (e) => {
    if ($('select').hidden) return;
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') setSel(selIdx - 1);
    if (e.code === 'ArrowRight' || e.code === 'KeyD') setSel(selIdx + 1);
    if (e.code === 'Enter' || e.code === 'Space') $('startBtn').click();
  });
  pickReady = true;
  buildPick();
  let starting = false;
  $('toSelect').onclick = () => {
    show('title', false);
    show('select', true);
    layoutCards();
    sfx.banner();
  };
  $('selBack').onclick = () => {
    show('select', false);
    show('title', true);
  };
  $('howBtn').onclick = () => (show('title', false), show('howto', true));
  $('howBack').onclick = () => (show('howto', false), show('title', true));
  // 決定：キャラのひとことと効果音のあとに始める
  $('startBtn').onclick = () => {
    if (starting) return;
    starting = true;
    me = CFG.students[selIdx];
    localStorage.setItem('hayaben.me', me.id);
    const S = SK.list[me.id] || {};
    const el = document.createElement('div');
    el.id = 'startLine';
    el.className = 'dela';
    el.textContent = `${me.name}「${S.startLine || 'いくぞ！'}」`;
    $('select').appendChild(el);
    sfx.skill();
    setTimeout(() => {
      el.remove();
      starting = false;
      show('select', false);
      startGame();
    }, 950);
  };
  $('retryBtn').onclick = startGame;
  $('toTitleBtn').onclick = () => {
    mode = 'title';
    resetStage();
    show('result', false);
    show('title', true);
  };

  // ───────── 毎フレーム ─────────
  let last = performance.now();
  let lastDt = 0;
  const DEBUG = new URLSearchParams(location.search).has('debug'); // ?debug=1 で fps と描画回数を表示
  let fps = 60;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    lastDt = dt;
    if (sim) for (let i = 0; i < SIM_STEPS && sim; i++) (step(1 / 60), simCheck());
    else step(dt);
    draw();
    requestAnimationFrame(frame);
  }
  let titleT = 0;
  function step(dt) {
    if (mode === 'title') {
      // タイトルの背景：先生は板書しながら、ときどきチラッと振り向く
      titleT += dt;
      const T = teacher;
      T.state = 'writing';
      T.chalk += dt;
      T.chars += dt * 4;
      if (T.chars > 14) ((T.chars = 0), (T.line = (T.line + 1) % 50));
      const ph = titleT % 7;
      T.face = ph > 5.2 && ph < 6.4 ? Math.sin(((ph - 5.2) / 1.2) * Math.PI) * 0.85 : 0;
      T.twitch = ph > 4.9 && ph < 5.3 ? 1 : Math.max(0, T.twitch - dt * 4);
      return;
    }
    if (mode === 'replay') {
      cut.t += dt;
      if (cut.t > 2.9) showZukan();
    } else if (mode === 'secret') {
      secretT += dt;
      if (secretT > CFG.teacher.secretLines.length * 2.4 + 1.5) showZukan();
    } else if (mode === 'replayAmb') {
      shake = Math.max(0, shake - dt * 1.2);
      updateAmb(dt);
      updateNpcs(dt);
    } else if (mode === 'play' && skill.cut > 0) {
      // カットイン中は止まる
      player.holding = false;
      skill.cut -= dt;
      if (skill.cut <= 0) startSkillEffect();
    } else if (mode === 'play' && rankAnn) updateRankAnn(dt);
    else if (mode === 'play' && cut) updateCut(dt);
    else if (mode === 'play') {
      shake = Math.max(0, shake - dt * 1.5);
      if (sayLine) sayLine.t -= dt;
      if (stageIntro && stageIntro.kind === 'tps') updateTpsIntro(dt);
      else if (stagePhase === 'tps') {
        time += dt;
        tickSkill(dt);
        updateTps(dt);
        updatePlayer(dt);
        updateNpcs(dt);
      } else if (stagePhase === 'boss') {
        tickSkill(dt);
        if (vanish > 0) vanish = Math.max(0, vanish - dt * 1.2);
        boss.update(dt);
        if (replaying && boss.phase() === 'fight') showZukan(); // 図鑑から見直し：登場が終わったら戻る
      } else if (stagePhase === 'class') {
        time += dt;
        player.holding = sim ? simHold() : holdInput();
        tickSkill(dt);
        updatePlayer(dt);
        if (skill.freeze <= 0) updateTeacher(dt * slowMul()); // ゆうたさん：先生の動きが全部スロー。星野：流れ星で止まる
        updateNpcs(dt);
        updateRanking(dt);
        updateTaunt(dt);
        checkStage();
      }
    } else if (mode === 'replayEnd') {
      boss.update(dt);
    } else if (mode === 'over') {
      overT += dt;
      shake = Math.max(0, shake - dt * 1.2);
      if (replaying) {
        if (overT > 2.6) showZukan();
      } else if (overT > (overKind === 'rank' ? 5.2 : 1.8) && !resultShown) showResult();
    }
  }
  // ───────── 調整用シミュレーション（?sim=1） ─────────
  // プレイヤーを自動で動かす：安全なときだけ食べ、予兆ですぐ隠す（＝標準ペース）。食べる速さを k 倍にして、何回目の発表で脱落するかを数える
  // ?sim=1&runs=20 で各 k を20回。結果は画面とコンソール（window.simResult）に出る
  const SIM_STEPS = +(URLP.get('speed') || 40); // 1フレームで進める回数（早送り。&speed=1 で等速）
  let sim = null;
  function simHold() {
    return sim.k > 0 && safeNow();
  }
  function simNext() {
    const S = sim;
    if (S.i >= S.runs) {
      S.ki++;
      S.i = 0;
      if (S.ki >= S.ks.length) {
        window.simResult = S.res;
        console.log('SIM', JSON.stringify(S.res));
        sim = null;
        return;
      }
    }
    S.k = S.ks[S.ki];
    S.i++;
    me = CFG.students[Math.floor(Math.random() * CFG.students.length)];
    startGame();
  }
  function simCheck() {
    const k = String(sim.k);
    const rec = (v) => ((sim.res[k] = sim.res[k] || []).push(v), simNext());
    if (mode === 'over') return rec(overKind === 'rank' ? rank.n : `捕${overKind || '振'}${rank.n}`);
    if (duel) return rec('残');
    if (time > 300) return rec('時間');
  }
  if (URLP.has('sim')) {
    sim = { ks: (URLP.get('ks') || '0,0.7,0.9,1.1').split(',').map(Number), runs: +(URLP.get('runs') || 20), ki: 0, i: 0, k: 0, res: {} };
    VC.enabled = false;
    setTimeout(simNext, 300);
  }
  requestAnimationFrame(frame);
})();
