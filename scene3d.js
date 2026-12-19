// 3Dの教室（Three.js）。ゲームの仕組みは game.js、ここは見た目だけ
// 単位はメートル。z がマイナスの方向が黒板、プレイヤーの席はカメラのある z = 1.25 あたり
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// カメラ（プレイヤーの目）。少し見下ろして、手前の机と奥の黒板が両方入る
const EYE = new THREE.Vector3(0, 1.78, 1.3);
const PITCH = -0.33; // 見下ろす角度（ラジアン）
const FOV = 64;
// 教室の大きさ
const ROOM = { left: -4, right: 4, front: -7, back: 2.6, height: 3.2 };
const TEACHER_Z = -5.95;
const DOOR = new THREE.Vector3(2.45, 0, -6.98); // 前の壁の右（黒板の右）
const LOCKER = new THREE.Vector3(-2.45, 0, -6.72); // 前の壁の左：掃除用具入れ
const CEIL_PANEL = new THREE.Vector3(0.6, 3.19, -3.6); // 外れる天井の板
const WINDOW_Z = -2.6; // 突き破られる窓
const CLOCK = new THREE.Vector3(2.45, 2.62, -6.94); // 前の壁の時計（ドアの上）
const FLOOR_SPOT = new THREE.Vector3(-1.3, 0, -0.85); // 床を突き破る場所（左の通路）
const ROPE = new THREE.Vector3(1.25, 3.2, -2.0); // 天井からロープが下りる場所
const STUDENT_HEAD = 0.64; // クラスメイトの顔の大きさ（2〜3頭身）

export function createView(canvas, CFG) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#e9dfc6');
  scene.fog = new THREE.Fog('#e9dfc6', 9, 16);
  const camera = new THREE.PerspectiveCamera(FOV, 360 / 640, 0.05, 30);

  // ───────── 光：窓（左）から差し込む光1灯＋全体の明るさ ─────────
  const hemi = new THREE.HemisphereLight('#fff6e6', '#8a6a48', 1.5);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#fff1d6', 2.4);
  sun.position.set(-7, 6.5, -0.5);
  sun.target.position.set(0.6, 0, -2.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 20 });
  sun.shadow.bias = -0.0008;
  sun.shadow.normalBias = 0.02;
  scene.add(sun, sun.target);

  const mat = (color, opts = {}) => new THREE.MeshLambertMaterial({ color, ...opts });
  const box = (w, h, d, material, x = 0, y = 0, z = 0, parent = scene, cast = true) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    m.position.set(x, y, z);
    m.castShadow = cast;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  const canvasTex = (w, h, draw) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  };

  // ───────── 教室 ─────────
  const W = ROOM.right - ROOM.left;
  const DEPTH = ROOM.back - ROOM.front;
  // 床（木の板）
  const floorTex = canvasTex(512, 512, (g) => {
    for (let i = 0; i < 8; i++) {
      g.fillStyle = `hsl(30, ${38 + (i % 3) * 4}%, ${50 + ((i * 7) % 5) * 2}%)`;
      g.fillRect(0, i * 64, 512, 64);
      g.fillStyle = 'rgba(70,40,15,0.35)';
      g.fillRect(0, i * 64, 512, 3);
      g.fillRect(((i * 197) % 400) + 60, i * 64, 3, 64);
    }
  });
  floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping;
  floorTex.repeat.set(W / 2, DEPTH / 2);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, DEPTH), mat('#ffffff', { map: floorTex }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, (ROOM.front + ROOM.back) / 2);
  floor.receiveShadow = true;
  scene.add(floor);
  // 壁と天井
  const wallMat = mat('#efe6cf');
  const wall = (w, h, x, y, z, ry) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), wallMat);
    m.position.set(x, y, z);
    m.rotation.y = ry;
    m.receiveShadow = true;
    scene.add(m);
    return m;
  };
  wall(W, ROOM.height, 0, ROOM.height / 2, ROOM.front, 0);
  wall(DEPTH, ROOM.height, ROOM.left, ROOM.height / 2, (ROOM.front + ROOM.back) / 2, Math.PI / 2);
  wall(DEPTH, ROOM.height, ROOM.right, ROOM.height / 2, (ROOM.front + ROOM.back) / 2, -Math.PI / 2);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, DEPTH), mat('#f6f1e4'));
  ceil.rotation.x = Math.PI / 2;
  ceil.position.set(0, ROOM.height, (ROOM.front + ROOM.back) / 2);
  scene.add(ceil);
  // 腰板（壁の下のほうの木）
  const woodMat = mat('#a8794a');
  box(W, 0.9, 0.04, woodMat, 0, 0.45, ROOM.front + 0.02, scene, false);
  box(0.04, 0.9, DEPTH, woodMat, ROOM.right - 0.02, 0.45, (ROOM.front + ROOM.back) / 2, scene, false);
  box(0.04, 0.9, DEPTH, woodMat, ROOM.left + 0.02, 0.45, (ROOM.front + ROOM.back) / 2, scene, false);

  // 黒板（板書は canvas に書いて貼る）
  const board = document.createElement('canvas');
  board.width = 1024;
  board.height = 340;
  const boardG = board.getContext('2d');
  const boardTex = new THREE.CanvasTexture(board);
  boardTex.colorSpace = THREE.SRGBColorSpace;
  boardTex.anisotropy = 4;
  box(4.0, 1.75, 0.08, mat('#7a5a35'), 0, 1.95, ROOM.front + 0.05, scene, false);
  const boardMesh = new THREE.Mesh(new THREE.PlaneGeometry(3.75, 1.52), mat('#ffffff', { map: boardTex }));
  boardMesh.position.set(0, 1.95, ROOM.front + 0.1);
  scene.add(boardMesh);
  box(3.75, 0.05, 0.12, mat('#7a5a35'), 0, 1.17, ROOM.front + 0.12, scene, false); // チョーク置き
  let boardKey = null; // 最初は必ず描く（行が空でも黒板の色を塗る）
  function drawBoard(lines) {
    const key = lines.join('\n');
    if (key === boardKey) return;
    boardKey = key;
    const g = boardG;
    g.fillStyle = '#2f5a43';
    g.fillRect(0, 0, 1024, 340);
    g.fillStyle = 'rgba(255,255,255,0.05)'; // 消し跡
    for (let i = 0; i < 5; i++) g.fillRect(80 + i * 190, 30 + (i % 2) * 120, 150, 90);
    g.font = '700 54px "Hiragino Maru Gothic ProN", "Hiragino Sans", "Noto Sans JP", sans-serif';
    g.textBaseline = 'middle';
    g.fillStyle = 'rgba(255,255,255,0.88)';
    lines.forEach((s, i) => g.fillText(s, 60, 58 + i * 76, 920));
    boardTex.needsUpdate = true;
  }

  // 教壇（先生が立つ一段高い台）
  const STAGE_H = 0.22;
  box(W, STAGE_H, 1.9, mat('#9b6b3c'), 0, STAGE_H / 2, ROOM.front + 0.95, scene, false);
  // 教卓
  const podium = new THREE.Group();
  box(1.3, 0.95, 0.6, mat('#8a5e33'), 0, 0.475, 0, podium);
  box(1.36, 0.05, 0.66, mat('#a3743f'), 0, 0.97, 0, podium);
  podium.position.set(0, STAGE_H, TEACHER_Z + 0.75);
  scene.add(podium);

  // 窓（左の壁）。光の筋も少し
  const glass = new THREE.MeshBasicMaterial({ color: '#dff1fb' });
  const frameMat = mat('#c9cfd3');
  const shaftMat = new THREE.MeshBasicMaterial({ color: '#fff4d8', transparent: true, opacity: 0.08, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  let breakable = null;
  for (const z of [-5.2, WINDOW_Z, 0]) {
    const win = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.5), z === WINDOW_Z ? glass.clone() : glass);
    if (z === WINDOW_Z) breakable = win;
    win.position.set(ROOM.left + 0.03, 1.75, z);
    win.rotation.y = Math.PI / 2;
    scene.add(win);
    box(0.06, 1.6, 0.06, frameMat, ROOM.left + 0.05, 1.75, z, scene, false);
    box(0.06, 0.06, 2.0, frameMat, ROOM.left + 0.05, 1.75, z, scene, false);
    box(0.08, 0.08, 2.0, frameMat, ROOM.left + 0.05, 0.99, z, scene, false);
    const shaft = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 4.2), shaftMat);
    shaft.position.set(ROOM.left + 1.6, 1.0, z + 0.3);
    shaft.rotation.set(0, Math.PI / 2, -0.95);
    scene.add(shaft);
  }

  // ドア（前の壁の右）。蝶番（左のふち）を軸に開く。小窓から先生がのぞく
  box(1.02, 2.16, 0.06, mat('#6e4a28'), DOOR.x, 1.08, ROOM.front + 0.02, scene, false); // 枠
  const door = new THREE.Group();
  door.position.set(DOOR.x - 0.45, 0, ROOM.front + 0.07);
  box(0.9, 2.05, 0.05, mat('#8a5e33'), 0.45, 1.03, 0, door, false);
  box(0.06, 0.06, 0.08, mat('#d9b36b'), 0.8, 1.0, 0.03, door, false);
  const doorGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.5), new THREE.MeshBasicMaterial({ color: '#cfe6f2', transparent: true, opacity: 0.55 }));
  doorGlass.position.set(0.45, 1.55, 0.04);
  doorGlass.renderOrder = 3;
  door.add(doorGlass);
  scene.add(door);

  // 掃除用具入れ（ロッカー）。扉は左のふちを軸に開く
  const locker = new THREE.Group();
  locker.position.set(LOCKER.x, 0.22, LOCKER.z);
  box(0.72, 1.8, 0.46, mat('#8f9aa3'), 0, 0.9, 0, locker);
  const lockerDoor = new THREE.Group();
  lockerDoor.position.set(-0.35, 0, 0.235);
  box(0.7, 1.74, 0.03, mat('#a7b2ba'), 0.35, 0.9, 0, lockerDoor, false);
  for (let i = 0; i < 4; i++) box(0.4, 0.02, 0.01, mat('#6d777f'), 0.35, 1.45 + i * 0.06, 0.02, lockerDoor, false); // 通気口
  locker.add(lockerDoor);
  scene.add(locker);

  // 天井の板（外れて先生がぶら下がる）
  const ceilPanel = new THREE.Group();
  ceilPanel.position.set(CEIL_PANEL.x - 0.45, CEIL_PANEL.y, CEIL_PANEL.z);
  box(0.9, 0.02, 0.9, mat('#e8e1cf'), 0.45, 0, 0, ceilPanel, false);
  scene.add(ceilPanel);
  box(0.94, 0.01, 0.94, mat('#b8b09c'), CEIL_PANEL.x, CEIL_PANEL.y + 0.005, CEIL_PANEL.z, scene, false); // 穴の縁

  // ───────── 顔（写真を貼った板） ─────────
  // 写真がないときは名前入りの丸。ふちは画像の側でぼかしてある
  const loader = new THREE.TextureLoader();
  const faceTex = new Map();
  function placeholder(who) {
    let h = 0;
    for (const c of who.name) h = (h * 31 + c.charCodeAt(0)) % 360;
    return canvasTex(256, 256, (g) => {
      g.fillStyle = '#2b2620';
      g.beginPath();
      g.arc(128, 132, 92, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = `hsl(${h},55%,62%)`;
      g.beginPath();
      g.arc(128, 132, 86, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#fff';
      g.font = `900 ${who.name.length > 3 ? 34 : 46}px sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(who.name, 128, 134);
    });
  }
  function getFaceTex(who) {
    if (!faceTex.has(who)) {
      const entry = { tex: placeholder(who), photo: false };
      faceTex.set(who, entry);
      loader.load(who.image, (t) => {
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = 4;
        entry.tex = t;
        entry.photo = true;
        for (const m of entry.mats || []) {
          m.map = t;
          m.needsUpdate = true;
        }
      });
    }
    return faceTex.get(who);
  }
  /** 顔の板。config の scale / offsetX / offsetY で写真の位置を合わせる */
  function makeFace(who, size) {
    const e = getFaceTex(who);
    const m = new THREE.MeshLambertMaterial({ map: e.tex, transparent: true, alphaTest: 0.02, depthWrite: false });
    (e.mats ||= []).push(m);
    const s = size * (who.scale || 1);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(s, s), m);
    mesh.position.set((who.offsetX || 0) * size * 0.33, -(who.offsetY || 0) * size * 0.33, 0);
    mesh.renderOrder = 2;
    const g = new THREE.Group(); // 位置合わせの外側（回転・傾き用）
    g.add(mesh);
    g.userData.mat = m;
    return g;
  }

  const skin = mat('#f1c9a5');
  const capsule = (r, len, material, parent) => {
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 4, 10), material);
    m.castShadow = true;
    parent.add(m);
    return m;
  };

  // ───────── 宮田先生（全身の切り抜き写真を板に貼る） ─────────
  // 正面＝写真、後ろ向き＝同じ切り抜きを暗く塗ったシルエット。板を縦軸で回して振り向く
  const TB = { image: CFG.teacher.image, height: 1.9, headX: 0.6, headY: 0.088, headSize: 0.19, aspect: 0.49, ...CFG.teacher.body };
  const BODY_H = TB.height;
  const FACE_SIZE = TB.headSize * BODY_H; // 顔のあたりの大きさ（m）
  const bodyTex = loader.load(TB.image, (t) => {
    TB.aspect = t.image.width / t.image.height;
    rebuildTeacher();
  });
  bodyTex.colorSpace = THREE.SRGBColorSpace;
  bodyTex.anisotropy = 4;
  /** 写真の一部（x0,y0〜x1,y1：左上が0の割合）を切り出したテクスチャ */
  const part = (x0, y0, x1, y1) => {
    const t = bodyTex.clone();
    t.offset.set(x0, 1 - y1);
    t.repeat.set(x1 - x0, y1 - y0);
    return t;
  };
  const photoMat = (map) => new THREE.MeshBasicMaterial({ map, transparent: true, alphaTest: 0.05, side: THREE.DoubleSide });
  const shadowDepth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: bodyTex, alphaTest: 0.5 });
  const fullMat = photoMat(bodyTex);
  const silMat = new THREE.MeshBasicMaterial({ map: bodyTex, color: '#16141b', transparent: true, alphaTest: 0.05, side: THREE.DoubleSide });
  const UPPER = 0.5; // 上半身＝写真の上から半分
  const upperMat = photoMat(part(0, 0, 1, UPPER));
  const faceRect = () => {
    const w = TB.headSize / TB.aspect / 2;
    return [TB.headX - w, Math.max(0, TB.headY - TB.headSize / 2), TB.headX + w, TB.headY + TB.headSize / 2];
  };
  const faceMat = photoMat(part(...faceRect()));
  const blob = new THREE.Mesh(new THREE.CircleGeometry(0.42, 20), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.28, depthWrite: false }));
  blob.rotation.x = -Math.PI / 2;
  blob.scale.y = 0.55;

  /** 板を1枚つくる。足もと（下の真ん中）が原点。head は顔の中心（板の中の位置） */
  function makePlank(kind) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), kind === 'full' ? fullMat : kind === 'upper' ? upperMat : faceMat);
    m.userData.kind = kind;
    m.castShadow = kind === 'full';
    m.customDepthMaterial = shadowDepth;
    return m;
  }
  function sizePlank(m) {
    const k = m.userData.kind;
    if (k === 'full') {
      m.scale.set(BODY_H * TB.aspect, BODY_H, 1);
      m.userData.head = new THREE.Vector3(TB.headX - 0.5, 1 - TB.headY, 0.01);
    } else if (k === 'upper') {
      m.scale.set(BODY_H * TB.aspect, BODY_H * UPPER, 1);
      m.userData.head = new THREE.Vector3(TB.headX - 0.5, 1 - TB.headY / UPPER, 0.01);
    } else {
      m.scale.set(FACE_SIZE, FACE_SIZE, 1);
      m.userData.head = new THREE.Vector3(0, 0.5, 0.01);
    }
  }
  // 黒板の前の先生
  const teacher = new THREE.Group();
  const tPlank = makePlank('full');
  teacher.add(tPlank, blob);
  teacher.position.set(0, STAGE_H, TEACHER_Z);
  scene.add(teacher);
  // びっくり登場用の先生（全身・上半身・顔だけ）
  const amb = { full: makePlank('full'), upper: makePlank('upper'), face: makePlank('face') };
  const ambG = new THREE.Group();
  ambG.add(amb.full, amb.upper, amb.face);
  scene.add(ambG);
  const ambSil = makePlank('upper'); // 窓の外を通る影
  ambSil.material = new THREE.MeshBasicMaterial({ map: upperMat.map, color: '#2a3440', transparent: true, opacity: 0.55, depthWrite: false });
  ambSil.rotation.y = Math.PI / 2;
  scene.add(ambSil);
  let clones = []; // 分身（あとで作る）
  function rebuildTeacher() {
    for (const m of [tPlank, amb.full, amb.upper, amb.face, ambSil, ...clones]) sizePlank(m);
    const r = faceRect();
    faceMat.map.offset.set(r[0], 1 - r[3]);
    faceMat.map.repeat.set(r[2] - r[0], r[3] - r[1]);
  }
  rebuildTeacher();

  // フェイントで出てくるもの（絵文字の板）
  const emoji = (ch) => {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: canvasTex(128, 128, (g) => {
      g.font = '96px sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(ch, 64, 70);
    }), transparent: true }));
    sp.visible = false;
    scene.add(sp);
    return sp;
  };
  const FEINT = { window: emoji('🐦'), locker: emoji('🧹'), podium: emoji('🐈'), ceiling: emoji('🐭'), bento: emoji('🌭'), rope: emoji('🕷️') };
  // ガラスの破片・天井のホコリ
  const shardMat = new THREE.MeshBasicMaterial({ color: '#e6f6ff', transparent: true, opacity: 0.9, side: THREE.DoubleSide });
  const shardGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0.13, 0.03, 0, 0.04, 0.14, 0], 3));
  const shards = Array.from({ length: 22 }, (_, i) => {
    const m = new THREE.Mesh(shardGeo, shardMat);
    m.userData.v = new THREE.Vector3(((i * 37) % 10) / 4.5 - 1, ((i * 53) % 10) / 4.5 - 0.6, ((i * 71) % 10) / 4.5 - 1);
    m.userData.p = new THREE.Vector3(((i * 17) % 10) / 9 - 0.5, ((i * 29) % 10) / 7 - 0.7, ((i * 13) % 10) / 6 - 0.8);
    m.visible = false;
    scene.add(m);
    return m;
  });
  const dustMat = new THREE.MeshBasicMaterial({ color: '#d8d2c0' });
  const dust = Array.from({ length: 16 }, (_, i) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.025, 0.025), dustMat);
    m.userData.o = [((i * 37) % 10) / 11, ((i * 53) % 10) / 11, ((i * 71) % 10) / 10];
    m.visible = false;
    scene.add(m);
    return m;
  });

  // ───────── 席（机と椅子）。クラスメイトはここに座る ─────────
  const deskTop = mat('#c99a62');
  const deskLeg = mat('#7d8288');
  function makeDesk(parent, x, z, wide = 0.7, deep = 0.48) {
    box(wide, 0.04, deep, deskTop, x, 0.7, z, parent);
    box(wide - 0.04, 0.2, deep - 0.06, mat('#9a6e3f'), x, 0.58, z, parent);
    for (const dx of [-1, 1]) box(0.04, 0.48, 0.04, deskLeg, x + dx * (wide / 2 - 0.04), 0.24, z, parent);
  }
  function makeChair(parent, x, z) {
    box(0.42, 0.04, 0.4, deskTop, x, 0.44, z, parent);
    box(0.42, 0.34, 0.04, deskTop, x, 0.68, z - 0.2, parent);
    for (const dx of [-1, 1]) box(0.03, 0.44, 0.03, deskLeg, x + dx * 0.18, 0.22, z, parent);
  }
  // 奥から3列。手前の列ほど人が少ない（縦長の画面に収まるように）
  const need = Math.max(9, CFG.students.length - 1);
  const rows = [
    { z: -1.45, cnt: 2 },
    { z: -2.65, cnt: Math.ceil((need - 2) / 2) },
    { z: -3.85, cnt: need - 2 - Math.ceil((need - 2) / 2) },
  ];
  const seats = [];
  for (const r of rows) {
    const half = Math.tan(((FOV / 2) * Math.PI) / 180) * (360 / 640) * (EYE.z - r.z) - 0.3;
    const gap = r.cnt > 1 ? Math.min(1.25, (2 * half) / (r.cnt - 1)) : 0;
    for (let c = 0; c < r.cnt; c++) {
      const x = (c - (r.cnt - 1) / 2) * gap;
      // 机はプレイヤー側、椅子は奥（こちらを向いて座る）
      makeDesk(scene, x, r.z + 0.42);
      makeChair(scene, x, r.z);
      seats.push({ x, z: r.z });
    }
  }
  mergeStatic(scene.children.filter((m) => m.isMesh && m !== boardMesh && !m.material.transparent && m.geometry.type !== 'BufferGeometry' && m.geometry.type !== 'CircleGeometry' && !m.isSprite && m !== breakable && !dust.includes(m)));

  // ───────── ぶっ飛んだ登場の小道具（動かすので mergeStatic の後に作る） ─────────
  // 黒板のヒビと穴
  const crackTex = canvasTex(512, 256, (g) => {
    g.strokeStyle = 'rgba(240,245,240,0.95)';
    g.lineCap = 'round';
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 14; i++) {
      let x = 256;
      let y = 128;
      const a = (i / 14) * Math.PI * 2;
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(x, y);
      for (let k = 0; k < 6; k++) {
        x += Math.cos(a + (rnd() - 0.5) * 0.9) * 32;
        y += Math.sin(a + (rnd() - 0.5) * 0.9) * 18;
        g.lineTo(x, y);
        g.lineWidth = 4 - k * 0.5;
      }
      g.stroke();
    }
  });
  const crack = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.9), new THREE.MeshBasicMaterial({ map: crackTex, transparent: true, depthWrite: false }));
  crack.position.set(0.4, 1.95, ROOM.front + 0.115);
  scene.add(crack);
  const darkMat = new THREE.MeshBasicMaterial({ color: '#0c0c10' });
  const boardHole = new THREE.Mesh(new THREE.CircleGeometry(0.5, 14), darkMat);
  boardHole.position.set(0.4, 1.9, ROOM.front + 0.112);
  scene.add(boardHole);
  // 床板と穴
  const floorBoard = box(0.95, 0.04, 0.28, mat('#b88a55'), FLOOR_SPOT.x, 0.02, FLOOR_SPOT.z, scene, false);
  const floorHole = new THREE.Mesh(new THREE.CircleGeometry(0.42, 14), darkMat);
  floorHole.rotation.x = -Math.PI / 2;
  floorHole.position.set(FLOOR_SPOT.x, 0.006, FLOOR_SPOT.z);
  scene.add(floorHole);
  // 時計（文字盤ごとパカッと開く）
  const clockFaceTex = canvasTex(128, 128, (g) => {
    g.fillStyle = '#fbf8ef';
    g.beginPath();
    g.arc(64, 64, 62, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#333';
    for (let i = 0; i < 12; i++) g.fillRect(64 + Math.cos((i / 12) * Math.PI * 2) * 50 - 3, 64 + Math.sin((i / 12) * Math.PI * 2) * 50 - 3, 6, 6);
  });
  const clockRim = new THREE.Mesh(new THREE.CircleGeometry(0.32, 24), mat('#3a3a40'));
  clockRim.position.copy(CLOCK);
  scene.add(clockRim);
  const clockHole = new THREE.Mesh(new THREE.CircleGeometry(0.27, 20), darkMat);
  clockHole.position.set(CLOCK.x, CLOCK.y, CLOCK.z + 0.005);
  scene.add(clockHole);
  const clockLid = new THREE.Group(); // 左のふちが蝶番
  clockLid.position.set(CLOCK.x - 0.28, CLOCK.y, CLOCK.z + 0.012);
  const clockFace = new THREE.Mesh(new THREE.CircleGeometry(0.28, 24), new THREE.MeshBasicMaterial({ map: clockFaceTex }));
  clockFace.position.x = 0.28;
  clockLid.add(clockFace);
  const hand = (len, w) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, len).translate(0, len / 2, 0), new THREE.MeshBasicMaterial({ color: '#222' }));
    m.position.set(0.28, 0, 0.004);
    clockLid.add(m);
    return m;
  };
  const hourHand = hand(0.14, 0.025);
  const minHand = hand(0.22, 0.016);
  scene.add(clockLid);
  // 天井から下りるロープ
  const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1, 6).translate(0, -0.5, 0), mat('#c9a66b'));
  rope.position.copy(ROPE);
  scene.add(rope);
  // 窓いっぱいの巨大な顔（窓ガラスと窓わくのあいだ）
  const giant = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), faceMat);
  giant.rotation.y = Math.PI / 2;
  giant.position.set(ROOM.left + 0.04, 1.75, WINDOW_Z);
  scene.add(giant);
  // 分身（黒板の前に3人）
  clones = [0, 1, 2].map((i) => {
    const m = makePlank('full');
    sizePlank(m);
    m.position.set((i - 1) * 1.3, STAGE_H, TEACHER_Z);
    scene.add(m);
    return m;
  });
  const props = [crack, boardHole, floorHole, rope, giant, ...clones];
  for (const m of props) m.visible = false;

  /** 動かない物（壁・机・椅子など）を、同じ色ごとに1つの形にまとめて描く回数を減らす（スマホで軽く） */
  function mergeStatic(meshes) {
    const groups = new Map();
    for (const m of meshes) {
      m.updateWorldMatrix(true, false);
      const key = `${m.material.color.getHexString()}|${m.material.map?.uuid || ''}|${m.castShadow}`;
      if (!groups.has(key)) groups.set(key, { mat: m.material, cast: m.castShadow, geos: [] });
      groups.get(key).geos.push(m.geometry.clone().applyMatrix4(m.matrixWorld));
      m.removeFromParent();
    }
    for (const g of groups.values()) {
      const merged = new THREE.Mesh(mergeGeometries(g.geos), g.mat);
      merged.castShadow = g.cast;
      merged.receiveShadow = true;
      scene.add(merged);
    }
  }

  // ───────── クラスメイト（2〜3頭身） ─────────
  const npcObj = new Map();
  const gakuran = mat('#1e2a44');
  // 形と色は全員で使い回す。腕は胴に、両脚は1つにまとめて描く回数を減らす
  const geo = (g, x, y, z, rx = 0, sx = 1, sy = 1, sz = 1) =>
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, 0)), new THREE.Vector3(sx, sy, sz)));
  const capGeo = (r, len) => new THREE.CapsuleGeometry(r, len, 4, 10);
  const SG = {
    body: mergeGeometries([capGeo(0.19, 0.08).applyMatrix4(new THREE.Matrix4().makeScale(1, 1, 0.75)).translate(0, 0.66, 0), geo(capGeo(0.055, 0.18), -0.2, 0.72, 0.12, 1.2), geo(capGeo(0.055, 0.18), 0.2, 0.72, 0.12, 1.2)]),
    legs: mergeGeometries([capGeo(0.07, 0.28).translate(-0.08, 0.24, 0), capGeo(0.07, 0.28).translate(0.08, 0.24, 0)]),
    hand: new THREE.SphereGeometry(0.05, 8, 6),
    chop: mergeGeometries([new THREE.BoxGeometry(0.01, 0.01, 0.22).translate(-0.012, 0, -0.1), new THREE.BoxGeometry(0.01, 0.01, 0.22).translate(0.012, 0, -0.1)]),
    bento: new THREE.BoxGeometry(0.22, 0.05, 0.14).translate(0, 0.745, 0.42),
    okazu: new THREE.BoxGeometry(0.08, 0.051, 0.12).translate(-0.06, 0.746, 0.42),
    book: new THREE.BoxGeometry(0.34, 0.2, 0.02).translate(0, 0.1, 0),
  };
  const SM = { chop: mat('#6b3d1e'), bento: mat('#f6f2e6'), okazu: mat('#e0a050'), book: mat('#3d6fb6') };
  const mesh = (g, m, parent, cast = false) => {
    const o = new THREE.Mesh(g, m);
    o.castShadow = cast;
    parent.add(o);
    return o;
  };
  function makeStudent(who) {
    const g = new THREE.Group();
    const torso = new THREE.Group();
    g.add(torso);
    mesh(SG.body, gakuran, torso, true);
    const legs = new THREE.Group();
    mesh(SG.legs, gakuran, legs, true);
    g.add(legs);
    const hands = [-1, 1].map((x) => {
      const h = mesh(SG.hand, skin, torso);
      h.position.set(x * 0.2, 0.75, 0.26);
      return h;
    });
    const chop = mesh(SG.chop, SM.chop, hands[1]); // 箸
    chop.visible = false;
    const head = makeFace(who, STUDENT_HEAD);
    head.position.y = 1.08;
    g.add(head);
    // 机の上の弁当と教科書（座っているあいだだけ）
    const props = new THREE.Group();
    mesh(SG.bento, SM.bento, props);
    mesh(SG.okazu, SM.okazu, props);
    const book = new THREE.Group();
    book.position.set(0, 0.72, 0.6);
    mesh(SG.book, SM.book, book, true);
    props.add(book);
    scene.add(g, props);
    return { g, torso, legs, head, hands, chop, props, book };
  }

  // ───────── プレイヤーの机・弁当・教科書・手 ─────────
  const my = new THREE.Group();
  scene.add(my);
  makeDesk(my, 0, -0.05, 1.05, 0.62);
  const bento = new THREE.Group();
  bento.position.set(0, 0.72, -0.06);
  my.add(bento);
  box(0.42, 0.07, 0.26, mat('#1f1f24'), 0, 0.035, 0, bento);
  box(0.39, 0.02, 0.23, mat('#f6f2e6'), 0, 0.065, 0, bento, false);
  const okazu = ['#c46a2b', '#f2d14b', '#4f9d4a', '#d9533a'].map((c, i) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), mat(c));
    m.position.set(-0.13 + (i % 2) * 0.09, 0.085, -0.05 + Math.floor(i / 2) * 0.1);
    m.scale.y = 0.7;
    bento.add(m);
    return m;
  });
  const rice = box(0.17, 0.05, 0.2, mat('#ffffff'), 0.09, 0.08, 0, bento, false);
  const ume = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), mat('#d6304a'));
  ume.position.set(0.09, 0.11, 0);
  bento.add(ume);
  // 弁当のふた（奥のふちを軸に開く）
  const lid = new THREE.Group();
  lid.position.set(0, 0.08, -0.135);
  box(0.44, 0.035, 0.28, mat('#2f62a8'), 0, 0.017, 0.14, lid, false);
  bento.add(lid);
  // 教科書：机の奥のふちを支点に立てる・倒す
  const myBook = new THREE.Group();
  myBook.position.set(0, 0.72, -0.3);
  my.add(myBook);
  const coverTex = canvasTex(256, 192, (g) => {
    g.fillStyle = '#3d6fb6';
    g.fillRect(0, 0, 256, 192);
    g.fillStyle = '#5c8dd6';
    g.fillRect(10, 10, 236, 172);
    g.fillStyle = '#fff';
    g.textAlign = 'center';
    g.font = '900 52px sans-serif';
    g.fillText('数学Ⅰ', 128, 92);
    g.font = '700 24px sans-serif';
    g.fillText('教科書', 128, 140);
  });
  const bookMesh = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.34, 0.025), [
    mat('#e8e2d2'), mat('#e8e2d2'), mat('#e8e2d2'), mat('#e8e2d2'), mat('#ffffff', { map: coverTex }), mat('#3d6fb6'),
  ]);
  bookMesh.position.y = 0.17;
  bookMesh.castShadow = true;
  myBook.add(bookMesh);
  // 箸を持つ手
  const myHand = new THREE.Group();
  const palm = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 10), skin);
  palm.scale.set(1.2, 0.9, 1);
  myHand.add(palm);
  for (const dx of [-0.012, 0.012]) box(0.012, 0.012, 0.3, mat('#6b3d1e'), dx - 0.04, 0.02, -0.14, myHand, false);
  const sleeve = capsule(0.07, 0.3, gakuran, myHand);
  sleeve.rotation.x = Math.PI / 2;
  sleeve.position.set(0.04, -0.02, 0.24);
  myHand.rotation.y = 0.35;
  my.add(myHand);

  // ───────── 大きさ ─────────
  function resize(w, h, dpr) {
    renderer.setPixelRatio(Math.min(dpr, 1.5)); // スマホで重くならないように
    renderer.setSize(w, h, false);
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
  }

  // ───────── カメラ ─────────
  const camPos = EYE.clone();
  let curFov = FOV;
  const camLook = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  const lookAtPitch = (pos, pitch, out) => out.set(pos.x, pos.y + Math.tan(pitch) * 5, pos.z - 5);
  lookAtPitch(EYE, PITCH, camLook);

  /** 画面上の位置（360×640 の座標）。名前や吹き出しを 2D で重ねるのに使う */
  function project(v) {
    tmp.copy(v).project(camera);
    return { x: ((tmp.x + 1) / 2) * 360, y: ((1 - tmp.y) / 2) * 640, behind: tmp.z > 1 };
  }
  const headWorld = (obj) => obj.getWorldPosition(new THREE.Vector3());

  // ───────── 毎フレーム：ゲームの状態を見た目に写す ─────────
  /**
   * s.teacher: { x, face(0〜1), writing, twitch, chalk }
   * s.player: { cover, eat, holding, chew }
   * s.npcs: [{ who, seat, state, hide, chew, walk }]
   * s.board: 黒板の行
   * s.cam: { mode: 'play' | 'teacher' | 'student', npc, k(寄り具合 0〜1) }
   * s.shake, s.anger(顔の赤さ 0〜1), s.duel, s.sunset, s.dt
   */
  function render(s) {
    const T = s.teacher;
    const c0 = s.cam;
    drawBoard(s.board);

    // 先生：板を縦軸で回して振り向く（後ろ向きはシルエット）。板書中は少し揺れる、予兆では一瞬縮む
    const f = T.face;
    const ease = f * f * (3 - 2 * f);
    teacher.visible = T.present;
    teacher.rotation.y = Math.PI * (1 - ease);
    tPlank.material = ease < 0.5 ? silMat : fullMat;
    let tx = T.x;
    if (T.leave > 0) tx = lerp(T.x, DOOR.x, clamp(T.leave / 0.8, 0, 1)); // 職員室へ：ドアまで歩く
    teacher.position.set(tx, STAGE_H + (T.leave > 0 ? Math.abs(Math.sin(T.leave * 30)) * 0.04 : 0), lerp(TEACHER_Z, ROOM.front + 0.3, clamp((T.leave - 0.8) / 0.2, 0, 1)));
    if (T.pos) {
      // 見回り：通路を歩く。こっちを向いているときは写真、向こうを向いているときはシルエット
      const { x, z, look } = T.pos;
      const toCam = Math.atan2(camera.position.x - x, camera.position.z - z);
      teacher.position.set(x, (z < ROOM.front + 1.9 ? STAGE_H : 0) + Math.abs(Math.sin(performance.now() * 0.011)) * 0.03, z);
      teacher.rotation.y = toCam;
      tPlank.material = Math.cos(look - toCam) > 0 ? fullMat : silMat;
    }
    updateFans(s.fans || []);
    updateTpsClones(s.tpsClones || []);
    const pulse = Math.sin(T.twitch * Math.PI); // ピクッ
    tPlank.scale.y = BODY_H * (1 - pulse * 0.07);
    tPlank.rotation.z = T.writing && !T.pos ? Math.sin(T.chalk * 9) * 0.03 : 0;
    const red = clamp(s.anger, 0, 1);
    for (const m of [fullMat, upperMat, faceMat]) m.color.setRGB(1, lerp(1, 0.6, red), lerp(1, 0.55, red));
    // ドア：職員室へ出ていくとき・廊下から飛び込むとき
    const A = s.amb;
    let doorOpen = T.leave > 0.7 ? Math.sin(clamp((T.leave - 0.7) / 0.3, 0, 1) * Math.PI) * 1.3 : 0; // こちら側へ開く

    // クラスメイト
    const alive = new Set();
    for (const n of s.npcs) {
      alive.add(n);
      let o = npcObj.get(n);
      if (!o) {
        o = makeStudent(n.who);
        npcObj.set(n, o);
      }
      updateStudent(o, n);
    }
    for (const [n, o] of npcObj) {
      if (alive.has(n)) continue;
      scene.remove(o.g, o.props);
      npcObj.delete(n);
    }

    // びっくり登場（クラスメイトの後ろから出るので、生徒を動かしたあと）
    door.position.set(DOOR.x - 0.45, 0, ROOM.front + 0.07);
    updateAmbush(A, s.amb2, s);
    if (s.focusClone >= 0 && tpsPool[s.focusClone]) ambMesh = tpsPool[s.focusClone];
    if (s.npcs.some((n) => n.state === 'peek')) doorOpen = Math.max(doorOpen, 1.5); // 遠藤がドアから顔を出す
    // 蹴破られたドアはこちらへ倒れて床を滑る
    door.rotation.y = doorKick ? 0 : lerp(door.rotation.y, -doorOpen, 0.2);
    door.rotation.x = (doorKick * Math.PI) / 2;
    door.position.z += doorKick * 1.3;

    // 自分の机
    const P = s.player;
    myBook.rotation.x = -(1 - P.cover) * (Math.PI / 2) * 0.96; // 倒すと奥へ寝かせる
    const left = 1 - P.eat;
    okazu.forEach((m, i) => (m.visible = left * 4 > i));
    rice.scale.z = Math.max(0.02, left);
    rice.position.z = (1 - left) * 0.1;
    ume.visible = left > 0.3;
    const eating = P.holding && P.cover <= 0;
    myHand.visible = eating && c0.mode !== 'tps' && c0.mode !== 'orbit';
    if (eating) {
      const k = Math.abs(Math.sin(P.chew * 10));
      myHand.position.set(0.2 - k * 0.08, 0.82 + k * 0.42, 0.05 + k * 0.6);
      myHand.rotation.x = 0.2 + k * 0.6;
    }

    // 光と色（一騎打ちは赤く、隠しシーンは夕焼け）
    sun.color.set(s.sunset ? '#ffb070' : '#fff1d6');
    hemi.color.set(s.sunset ? '#ffc9a0' : s.duel ? '#ffd0c8' : '#fff6e6');
    scene.background.set(s.sunset ? '#f0b080' : '#e9dfc6');

    // カメラ：ふだんは自分の席。長押し中は前かがみ。捕まった場面では顔に寄る
    const lean = eating ? 1 : 0;
    const want = EYE.clone();
    want.z -= lean * 0.16;
    want.y -= lean * 0.1;
    const wantLook = lookAtPitch(want, PITCH - lean * 0.06, new THREE.Vector3());
    let fov = FOV;
    const c = s.cam;
    // 先生がこっちを向くと、目が先生に吸い寄せられる（全身が画面に大きく入るくらいにズーム）
    if (c.mode === 'play' && ease > 0 && T.present && !c.noZoom) {
      const mid = teacher.localToWorld(new THREE.Vector3(0, BODY_H * 0.55, 0));
      const zoomFov = (2 * Math.atan((BODY_H * 0.72) / camPos.distanceTo(mid)) * 180) / Math.PI;
      fov = lerp(FOV, zoomFov, ease);
      wantLook.lerp(mid, ease);
    }
    // びっくり登場：気配のするほうへ目が向く
    if (c.mode === 'play' && A && ambFocus) {
      const k = clamp(A.look, 0, 1);
      // 2か所同時のときは、どちらが本物か分からないように真ん中を見る
      const both = s.amb2 && ambFocus2 && A.phase === 'omen';
      wantLook.lerp(both ? ambFocus.clone().lerp(ambFocus2, 0.5) : ambFocus, k * 0.9);
      fov = lerp(FOV, FOV * (both ? 0.95 : 0.62), k); // 目をこらす
    }
    if (c.mode === 'orbit') {
      // タイトル：教室の中をゆっくり回り込みながら、黒板の前の先生を見る
      const a = Math.sin(c.t * 0.13) * 0.85;
      want.set(Math.sin(a) * 3.5, 2.2 + Math.sin(c.t * 0.21) * 0.25, -2.6 + Math.cos(a) * 3.5);
      wantLook.set(Math.sin(a) * 0.6, 1.35, -5.4);
      fov = 58;
    }
        if (c.mode === 'top') {
      // ラスボス戦：教室を真上から見下ろす（画面の上が黒板）
      want.set(0, 9.5, -2.3);
      wantLook.set(0, 0, -2.35);
      fov = 62;
    }
        if (c.mode === 'tps') {
      // 背中越し：プレイヤーの後ろ上から、教室の前のほうを見る
      const P = c.target;
      want.lerp(new THREE.Vector3(P.x, 3.0, P.z + 3.0), c.k);
      wantLook.lerp(new THREE.Vector3(P.x, 0.6, P.z - 1.6), c.k);
      fov = lerp(fov, 60, c.k);
    }
    if (c.mode === 'teacher' || c.mode === 'student') {
      const target = c.mode === 'teacher' ? teacherFace() : headWorld(npcObj.get(c.npc)?.head || teacher);
      // 先生は写真が粗いので寄りすぎない（顔が画面の3割くらい）。生徒は半分くらい
      // 歩いて出ていく生徒は少し引いて、全身が入るように追いかける
      const dist = c.mode === 'teacher' ? (ambSize / Math.tan(((FOV / 2) * Math.PI) / 180)) * 1.6 * (c.dist || 1) : (STUDENT_HEAD / Math.tan(((FOV / 2) * Math.PI) / 180) / 1.05) * lerp(1, 3.2, c.wide || 0);
      const dir = tmp.copy(EYE).sub(target).setY(0).normalize();
      const close = target.clone().addScaledVector(dir, dist);
      close.y += c.mode === 'teacher' ? 0 : lerp(0.32, 0.5, c.wide || 0); // 生徒は少し上から（机の上の手が顔にかからないように）
      const k = c.k;
      want.lerp(close, k);
      wantLook.lerp(target.clone().setY(target.y - (c.mode === 'teacher' ? (ambMesh ? 0 : FACE_SIZE * 0.6) : lerp(0.3, 0.55, c.wide || 0))), k);
    }
    const sp = c.snap || (c.mode === 'play' && ease > 0 && T.present && !c.noZoom) ? 1 : 1 - Math.exp(-s.dt * (c.mode === 'play' ? 10 : 14));
    camPos.lerp(want, sp);
    camLook.lerp(wantLook, sp);
    camera.position.copy(camPos);
    const shk = s.shake + quake * 0.8;
    if (shk > 0) {
      camera.position.x += (Math.random() - 0.5) * 0.08 * shk;
      camera.position.y += (Math.random() - 0.5) * 0.08 * shk;
    }
    curFov = sp === 1 ? fov : lerp(curFov, fov, sp);
    camera.fov = curFov;
    camera.updateProjectionMatrix();
    camera.lookAt(camLook);

    // 体が回っていても顔はカメラへ（親の回転を打ち消してから向ける）
    for (const o of npcObj.values()) o.head.quaternion.copy(o.g.quaternion).invert().multiply(camera.quaternion).multiply(o.tilt || IDENT);
    // 登場した先生の板もカメラへ向ける（縦軸だけ回す。逆さまは z で）
    if (ambG.visible) ambG.rotation.y = Math.atan2(camera.position.x - ambG.position.x, camera.position.z - ambG.position.z);
    for (const sp of shards) if (sp.visible) sp.quaternion.copy(camera.quaternion);
    renderer.render(scene, camera);
  }
  const IDENT = new THREE.Quaternion();

  // ───────── TPS の分身（同じ板を使い回す。影は落とさない） ─────────
  const tpsPool = [];
  function updateTpsClones(list) {
    list.forEach((c, i) => {
      let m = tpsPool[i];
      if (!m) {
        m = makePlank('full');
        sizePlank(m);
        m.castShadow = false;
        scene.add(m);
        tpsPool[i] = m;
      }
      const toCam = Math.atan2(camera.position.x - c.x, camera.position.z - c.z);
      const sp = c.spawn < 1 ? Math.sin(c.spawn * Math.PI * 0.75) / Math.sin(Math.PI * 0.75) : 1; // ポンと出てくる
      m.visible = true;
      m.position.set(c.x, (c.z < ROOM.front + 1.9 ? STAGE_H : 0) + Math.abs(Math.sin(performance.now() * (c.chase ? 0.02 : 0.011) + i)) * 0.04, c.z);
      m.rotation.set(0, toCam, c.chase ? Math.sin(performance.now() * 0.02) * 0.08 : 0);
      m.material = Math.cos(c.look - toCam) > 0 ? fullMat : silMat;
      m.scale.set(BODY_H * TB.aspect * sp, BODY_H * sp, 1);
    });
    for (let i = list.length; i < tpsPool.length; i++) tpsPool[i].visible = false;
  }

  // ───────── 視界の扇形（床に半透明の赤）。game.js が光線の長さを計算し、判定にも同じものを使う ─────────
  // 机などの上にも見えるように、奥行きを気にせず床の上に描く（顔の板はその上に描かれる）
  const fanPool = [];
  function fanObj(i, n) {
    if (fanPool[i]) return fanPool[i];
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((n + 2) * 3), 3));
    const idx = [];
    for (let k = 1; k <= n; k++) idx.push(0, k, k + 1);
    geo.setIndex(idx);
    const fill = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: '#ff2a2a', transparent: true, opacity: 0.22, depthTest: false, depthWrite: false, side: THREE.DoubleSide }));
    const edgeGeo = new THREE.BufferGeometry(); // ふちは同じ頂点を順につなぐ（三角形の並びは使わない）
    edgeGeo.setAttribute('position', geo.attributes.position);
    const edge = new THREE.LineLoop(edgeGeo, new THREE.LineBasicMaterial({ color: '#ff6a5a', transparent: true, depthTest: false }));
    for (const m of [fill, edge]) {
      m.renderOrder = -1;
      m.frustumCulled = false;
      scene.add(m);
    }
    return (fanPool[i] = { fill, edge, geo, n });
  }
  function updateFans(fans) {
    const blink = 0.5 + 0.5 * Math.sin(performance.now() / 60);
    fans.forEach((f, i) => {
      const n = f.rays.length - 1;
      const o = fanObj(i, n);
      const pos = o.geo.attributes.position.array;
      pos[0] = f.x;
      pos[1] = 0.03;
      pos[2] = f.z;
      for (let k = 0; k <= n; k++) {
        const a = f.ang - f.half + (2 * f.half * k) / n;
        pos[(k + 1) * 3] = f.x + Math.sin(a) * f.rays[k];
        pos[(k + 1) * 3 + 1] = 0.03;
        pos[(k + 1) * 3 + 2] = f.z + Math.cos(a) * f.rays[k];
      }
      o.geo.attributes.position.needsUpdate = true;
      o.fill.material.opacity = f.hit ? 0.42 : f.warn ? 0.2 + 0.18 * blink : 0.2;
      o.edge.material.opacity = f.warn || f.hit ? 0.4 + 0.6 * blink : 0.55;
      o.edge.material.color.set(f.warn || f.hit ? '#ffff60' : '#ff6a5a');
      o.fill.visible = o.edge.visible = true;
    });
    for (let i = fans.length; i < fanPool.length; i++) fanPool[i].fill.visible = fanPool[i].edge.visible = false;
  }

  /** いま見えている先生の顔の位置（黒板の前か、びっくり登場の場所） */
  let ambFocus = null;
  function teacherFace() {
    const m = ambMesh || tPlank;
    m.updateWorldMatrix(true, false);
    return m.localToWorld((m.userData.head || new THREE.Vector3()).clone());
  }

  /**
   * びっくり登場の見た目。A = { kind, phase: 'omen'|'appear'|'stay'|'feint', t, dur, look, npc, broken, pick }
   * A2 は同時に起きるもう1か所（いつもフェイント）
   */
  let lockerOpen = 0;
  let panelOpen = 0;
  let doorKick = 0;
  let clockOpen = 0;
  let quake = 0; // 着地で床が揺れる（カメラを揺らす）
  let ambMesh = null; // いま見えている本物の先生の板
  let ambSize = FACE_SIZE; // その顔の大きさ（m）
  let ambFocus2 = null;
  const GLASS = new THREE.Color('#dff1fb');
  const NIGHT = new THREE.Color('#15181f');
  function updateAmbush(A, A2, s) {
    ambG.visible = false;
    ambSil.visible = false;
    ambG.rotation.z = 0;
    ambG.scale.setScalar(1);
    for (const k in FEINT) FEINT[k].visible = false;
    for (const m of shards) m.visible = false;
    for (const m of dust) m.visible = false;
    for (const m of props) m.visible = false;
    breakable.visible = !(A && A.broken);
    glass.color.copy(GLASS);
    breakable.material.color.copy(GLASS);
    locker.position.x = LOCKER.x;
    podium.rotation.z = 0;
    podium.position.y = STAGE_H;
    my.position.y = 0;
    lid.visible = false;
    lid.rotation.set(0, 0, 0);
    floorBoard.position.set(FLOOR_SPOT.x, 0.02, FLOOR_SPOT.z);
    floorBoard.rotation.set(0, 0, 0);
    minHand.rotation.z = -1.2;
    hourHand.rotation.z = 2.2;
    lockerOpen = panelOpen = doorKick = clockOpen = quake = 0;
    ambMesh = null;
    ambSize = FACE_SIZE;
    ambFocus = A2 ? applyAmb(A2, s) : null;
    ambFocus2 = ambFocus;
    if (A) ambFocus = applyAmb(A, s);
    lockerDoor.rotation.y = lerp(lockerDoor.rotation.y, -lockerOpen, A ? 0.5 : 0.2);
    ceilPanel.rotation.z = lerp(ceilPanel.rotation.z, -panelOpen, A ? 0.4 : 0.2);
    clockLid.rotation.y = lerp(clockLid.rotation.y, -clockOpen, A ? 0.5 : 0.2);
  }

  /** 1か所ぶんの登場を描く。気配のする場所（3D）を返す */
  function applyAmb(A, s) {
    const { kind, phase, t } = A;
    const p = phase === 'omen' ? clamp(t / A.dur, 0, 1) : 1; // 予兆の進み
    const out = phase === 'appear' ? clamp(t / A.dur, 0, 1) : phase === 'stay' ? 1 : 0; // 出てくる進み
    const st = phase === 'stay' ? t : 0;
    const ft = phase === 'appear' ? t : (A.adur ?? 0.22) + st; // 飛び出してからの時間
    const shown = phase === 'appear' || phase === 'stay';
    let focus = null;
    const show = (k, base = 1) => {
      ambG.visible = true;
      for (const n in amb) amb[n].visible = n === k;
      ambMesh = amb[k];
      ambSize = FACE_SIZE * base;
      ambG.scale.setScalar(base);
    };
    const shake = (a) => Math.sin(t * 70) * a;
    // 伸び縮み：tt < 0 は飛び出し中（pre なら縦に伸びる）、tt >= 0 は着地してボヨン（床も揺れる）
    const boing = (base, tt, pre = true) => {
      let sx = 1;
      let sy = 1;
      if (tt < 0) {
        if (pre) {
          const w = Math.sin(clamp(1 + tt, 0, 1) * Math.PI);
          sy += 0.5 * w;
          sx -= 0.28 * w;
        }
      } else {
        const w = Math.exp(-tt * 6) * Math.cos(tt * 22);
        sy -= 0.32 * w;
        sx += 0.24 * w;
        if (tt < 0.3) quake = Math.max(quake, 1 - tt / 0.3);
      }
      ambG.scale.set(base * sx, base * sy, base);
    };
    const popT = phase === 'appear' ? out - 1 : st; // 飛び出す系の時間（-1〜0 が飛び出し中）
    // 破片を飛ばす（o から d の向きへ）
    const spray = (o, d, color) => {
      shardMat.color.set(color);
      for (const m of shards) {
        const { v, p: p0 } = m.userData;
        m.visible = ft < 1.5;
        m.position.set(o.x + p0.x * 0.4 + (d.x * 2.6 + v.x * 1.4) * ft, o.y + p0.y * 0.3 + (d.y * 2.6 + v.y * 1.4) * ft - 4.9 * ft * ft, o.z + p0.z * 0.3 + (d.z * 2.6 + v.z * 1.4) * ft);
        if (m.position.y < 0.02) m.position.y = 0.02;
      }
    };
    const emojiAt = (k, sc, x, y, z) => {
      const f = FEINT[k];
      f.visible = true;
      f.scale.setScalar(sc);
      f.position.set(x, y, z);
      return f;
    };
    if (kind === 'door') {
      focus = new THREE.Vector3(DOOR.x, 1.4, ROOM.front);
      if (phase === 'omen') {
        door.position.x = DOOR.x - 0.45 + shake(0.012 * p); // ドアがガタつく
        if (p > 0.35) {
          // 小窓に先生の顔がチラッ
          show('face');
          ambG.position.set(DOOR.x + lerp(0.25, 0, clamp((p - 0.35) * 4, 0, 1)), 1.33, ROOM.front + 0.06);
        }
      }
      if (shown) {
        // ドアを蹴破って、スライディングで滑り込んでくる
        doorKick = clamp(ft / 0.2, 0, 1);
        spray(new THREE.Vector3(DOOR.x, 1.2, ROOM.front + 0.2), new THREE.Vector3(-0.3, 0.3, 1), '#8a5e33');
        show('full');
        const slide = 1 - Math.pow(1 - clamp(ft / 0.65, 0, 1), 3); // だんだん止まる
        const z = lerp(ROOM.front + 0.4, -0.7, slide);
        ambG.position.set(lerp(DOOR.x, 1.35, slide), z < ROOM.front + 1.9 ? STAGE_H : 0, z);
        ambG.rotation.z = lerp(-1.25, 0, clamp((ft - 0.6) / 0.2, 0, 1)); // 寝そべって滑り、止まったら立ち上がる
        boing(1, ft - 0.8, false);
        focus = teacherFace();
      }
    } else if (kind === 'window') {
      focus = new THREE.Vector3(ROOM.left, 1.6, WINDOW_Z);
      if (phase === 'omen') {
        // 外を全力疾走してくる人影
        ambSil.visible = true;
        ambSil.position.set(ROOM.left + 0.05, 0.95 + Math.abs(Math.sin(t * 28)) * 0.08, lerp(WINDOW_Z + 3, WINDOW_Z + 0.3, p));
      }
      if (phase === 'feint') emojiAt('window', 0.4, ROOM.left + 0.3, 1.9 + Math.sin(t * 20) * 0.05, lerp(WINDOW_Z - 1, WINDOW_Z + 1.2, t / A.dur));
      if (shown) {
        // ダイブでガシャーン！頭から飛び込んで、床に着地
        show('full');
        const fly = clamp(ft / 0.55, 0, 1);
        ambG.position.set(lerp(ROOM.left - 0.4, ROOM.left + 1.6, fly), lerp(1.55, 0, fly * fly), WINDOW_Z + fly * 0.4);
        ambG.rotation.z = lerp(-1.5, 0, clamp((ft - 0.45) / 0.15, 0, 1));
        boing(1, ft - 0.6, false);
        spray(new THREE.Vector3(ROOM.left + 0.05, 1.75, WINDOW_Z), new THREE.Vector3(1, 0.25, 0.25), '#e6f6ff');
        focus = teacherFace();
      }
    } else if (kind === 'locker') {
      focus = new THREE.Vector3(LOCKER.x, 1.3, LOCKER.z);
      if (phase === 'omen') locker.position.x = LOCKER.x + shake(0.03 * (0.4 + p)); // ガタガタ
      if (phase === 'feint') {
        lockerOpen = 1.6;
        const f = emojiAt('locker', 0.7, LOCKER.x + 0.2, 0.22 + 0.9 - Math.min(0.6, t * 1.5), LOCKER.z + 0.45);
        f.material.rotation = Math.min(1.4, t * 3);
      }
      if (shown) {
        // 扉が吹っ飛ぶほど開いて、大ジャンプで飛び出してくる
        lockerOpen = 2.6;
        show('full');
        const j = clamp(ft / 0.55, 0, 1);
        ambG.position.set(lerp(LOCKER.x, LOCKER.x + 1.0, j), 0.22 * (1 - j) + Math.sin(j * Math.PI) * 0.45, lerp(LOCKER.z, LOCKER.z + 1.6, j));
        boing(1, ft - 0.55);
        focus = teacherFace();
      }
    } else if (kind === 'podium') {
      focus = new THREE.Vector3(0.7, 1.55, TEACHER_Z + 0.75);
      if (phase === 'omen') podium.rotation.z = shake(0.012 * (0.3 + p)); // ギシ…
      if (phase === 'feint') emojiAt('podium', 0.45, lerp(0.5, 0.95, clamp(t * 4, 0, 1)), STAGE_H + 0.35, TEACHER_Z + 1.1);
      if (shown) {
        // 教卓がドンと跳ねて、角から顔だけニュッ
        podium.position.y = STAGE_H + Math.max(0, Math.sin(clamp(ft / 0.3, 0, 1) * Math.PI)) * 0.12;
        show('face', 1.8);
        ambG.position.set(lerp(0.35, 0.8, out), STAGE_H + lerp(0.6, 1.05, out), TEACHER_Z + 1.12);
        boing(1.8, popT);
        focus = teacherFace();
      }
    } else if (kind === 'ceiling') {
      focus = CEIL_PANEL.clone().setY(2.7);
      if (phase === 'omen' || phase === 'feint') {
        for (const m of dust) {
          const [a, b, c] = m.userData.o;
          m.visible = true;
          m.position.set(CEIL_PANEL.x + (a - 0.5) * 0.8, CEIL_PANEL.y - ((t * 0.9 + c) % 1) * 1.6, CEIL_PANEL.z + (b - 0.5) * 0.8);
        }
      }
      if (phase === 'feint') {
        panelOpen = 0.5;
        emojiAt('ceiling', 0.35, CEIL_PANEL.x, CEIL_PANEL.y - 0.18, CEIL_PANEL.z + 0.2);
      }
      if (shown) {
        // 板が外れて逆さまにビヨーンとぶら下がる
        panelOpen = 2.2;
        show('upper');
        ambG.rotation.z = Math.PI;
        const bounce = Math.sin(st * 14) * Math.exp(-st * 4) * 0.3;
        ambG.position.set(CEIL_PANEL.x, CEIL_PANEL.y + lerp(0.9, -0.15, out) + bounce, CEIL_PANEL.z);
        boing(1, popT);
        spray(CEIL_PANEL.clone().setY(3.1), new THREE.Vector3(0, -0.6, 0.3), '#e8e1cf');
        focus = teacherFace();
      }
    } else if (kind === 'behind') {
      const o = npcObj.get(A.npc);
      const head = o ? headWorld(o.head) : new THREE.Vector3(0, 1.1, -1.45);
      focus = head;
      if (o && phase === 'omen') o.head.position.x = Math.sin(t * 60) * 0.015; // ゾクッ
      if (o && phase === 'feint') o.head.position.y += Math.max(0, 0.12 - t * 0.4) * Math.sin(t * 40); // ハクション
      if (shown) {
        // 前の席の生徒の背中から顔だけヌッ
        show('face', 1.8);
        ambG.position.set(head.x + 0.3, head.y + lerp(-0.6, -0.15, out), head.z - 0.3);
        boing(1.8, popT);
        focus = teacherFace();
      }
    } else if (kind === 'board') {
      focus = new THREE.Vector3(0.4, 1.95, ROOM.front);
      if (phase === 'omen' || phase === 'feint') {
        crack.visible = true;
        crack.material.opacity = phase === 'omen' ? p : 1 - t / A.dur;
        crack.scale.setScalar(phase === 'omen' ? 0.3 + p * 0.7 : 1);
      }
      if (shown) {
        // 黒板を突き破って上半身を突き出す
        crack.visible = boardHole.visible = true;
        crack.material.opacity = 1;
        crack.scale.setScalar(1.15);
        show('upper', 1.35);
        ambG.position.set(0.4, 1.9 - 0.8 * 1.35, lerp(ROOM.front - 0.2, ROOM.front + 1.6, out));
        boing(1.35, popT);
        spray(new THREE.Vector3(0.4, 1.95, ROOM.front + 0.2), new THREE.Vector3(0, 0.3, 1), '#2f5a43');
        focus = teacherFace();
      }
    } else if (kind === 'bento') {
      const b = bento.getWorldPosition(new THREE.Vector3());
      focus = b.clone().setY(b.y + 0.1);
      lid.visible = phase !== 'feint' || t < 0.15;
      if (phase === 'omen') {
        // ふたがカタカタ
        lid.position.y = 0.08 + Math.abs(Math.sin(t * 45)) * 0.02 * (0.5 + p);
        lid.rotation.z = shake(0.04);
      }
      if (phase === 'feint') {
        lid.rotation.x = -1.9;
        emojiAt('bento', 0.12, b.x, b.y + 0.12 + Math.abs(Math.sin(t * 8)) * 0.12, b.z);
      }
      if (shown) {
        // ふたをパカッと開けて、小さい先生が顔を出す
        lid.visible = true;
        lid.rotation.x = -2.0 * out;
        show('face', 0.42);
        ambG.position.set(b.x, b.y + lerp(-0.05, 0.08, out), b.z);
        boing(0.42, popT);
        focus = teacherFace();
      }
    } else if (kind === 'desk') {
      focus = new THREE.Vector3(0.6, 0.9, -0.2);
      if (phase === 'omen' || phase === 'feint') my.position.y = Math.abs(Math.sin(t * 26)) * (phase === 'omen' ? 0.035 * (0.4 + p) : 0.012); // ガタッ
      if (shown) {
        // 机がドンと浮いて、机の下から顔だけ
        my.position.y = Math.max(0, Math.sin(clamp(ft / 0.3, 0, 1) * Math.PI)) * 0.12;
        show('face', 1.2);
        ambG.position.set(0.62, lerp(0.2, 0.62, out), -0.22);
        boing(1.2, popT);
        focus = teacherFace();
      }
    } else if (kind === 'giant') {
      focus = new THREE.Vector3(ROOM.left, 1.75, WINDOW_Z);
      // 窓の外が急に暗くなる（フェイントはだんだん明るく戻る）
      const dark = phase === 'omen' ? p : phase === 'feint' ? 1 - clamp(t / 0.8, 0, 1) : 1;
      glass.color.copy(GLASS).lerp(NIGHT, dark * 0.85);
      breakable.material.color.copy(GLASS).lerp(NIGHT, dark);
      if (shown) {
        // 窓いっぱいの巨大な顔がのぞき込む
        giant.visible = true;
        const sc = 1.45 * (1 + (phase === 'appear' ? (1 - out) * -0.4 : Math.exp(-st * 6) * Math.cos(st * 22) * 0.08));
        giant.scale.set(sc, sc, 1);
        ambMesh = giant;
        ambSize = 0.8; // やられたときに寄りすぎない程度に近づく
        if (phase === 'stay' && st < 0.3) quake = Math.max(quake, 1 - st / 0.3);
        focus = teacherFace();
      }
    } else if (kind === 'clone') {
      focus = new THREE.Vector3(0, 1.6, TEACHER_Z);
      // 黒板の前の先生が3人に増え、どれか1人だけが振り向く
      const gone = phase === 'feint' ? clamp(1 - t / 0.25, 0, 1) : 1; // フェイントは消える
      clones.forEach((m, i) => {
        m.visible = gone > 0;
        const real = shown && i === A.pick;
        const f = real ? clamp(out, 0, 1) : 0;
        const e = f * f * (3 - 2 * f);
        m.rotation.set(0, Math.PI * (1 - e), real ? 0 : Math.sin(t * 9 + i * 2) * 0.03);
        m.material = e < 0.5 ? silMat : fullMat;
        const tw = phase === 'omen' && p > 0.6 ? Math.sin(((p - 0.6) / 0.4) * Math.PI) * 0.08 : 0; // そろって肩がピクッ
        m.scale.set(BODY_H * TB.aspect * gone, BODY_H * (1 - tw) * gone, 1);
        m.position.x = (i - 1) * 1.3 + (phase === 'omen' ? Math.sin(t * 40 + i) * 0.03 : 0);
      });
      if (shown) {
        ambMesh = clones[A.pick];
        focus = teacherFace();
      }
    } else if (kind === 'floor') {
      focus = FLOOR_SPOT.clone().setY(0.6);
      if (phase === 'omen' || phase === 'feint') floorBoard.position.y = 0.02 + Math.abs(Math.sin(t * 38)) * (phase === 'omen' ? 0.03 * (0.3 + p) : 0.01); // ミシミシ
      if (shown) {
        // 床を突き破って下から生えてくる
        floorHole.visible = true;
        floorBoard.position.set(FLOOR_SPOT.x + ft * 0.8, 0.02 + Math.max(0, ft * 3.2 - 4.9 * ft * ft), FLOOR_SPOT.z + ft * 0.5);
        floorBoard.rotation.set(ft * 6, 0, ft * 3);
        show('full');
        ambG.position.set(FLOOR_SPOT.x, lerp(-BODY_H, 0, out), FLOOR_SPOT.z);
        boing(1, popT);
        spray(FLOOR_SPOT.clone().setY(0.05), new THREE.Vector3(0, 1, 0.2), '#b88a55');
        focus = teacherFace();
      }
    } else if (kind === 'clock') {
      focus = CLOCK.clone();
      if (phase === 'omen') {
        // 針がグルグル
        minHand.rotation.z = -t * (14 + p * 30);
        hourHand.rotation.z = -t * 3;
      }
      if (phase === 'feint') minHand.rotation.z = -0.3; // 止まった
      if (shown) {
        // 文字盤がパカッと開いて顔が出る
        clockOpen = 2.0;
        show('face', 1.7);
        ambG.position.set(CLOCK.x, CLOCK.y - FACE_SIZE * 1.7 * 0.5, CLOCK.z + lerp(0.02, 0.4, out));
        boing(1.7, popT);
        focus = teacherFace();
      }
    } else if (kind === 'rope') {
      focus = new THREE.Vector3(ROPE.x, 2.3, ROPE.z);
      const len = 3.2 - 1.3;
      if (phase === 'omen' || phase === 'feint') {
        rope.visible = true;
        rope.scale.y = phase === 'omen' ? Math.max(0.01, p * len) : len;
      }
      if (phase === 'feint') emojiAt('rope', 0.3, ROPE.x, 3.2 - len * clamp(t * 2, 0, 1), ROPE.z);
      if (shown) {
        // 忍者のように逆さまにシュルシュル下りてくる
        rope.visible = true;
        rope.scale.y = len;
        show('full');
        ambG.rotation.z = Math.PI;
        const headLocal = (1 - TB.headY) * BODY_H;
        const bounce = Math.sin(st * 12) * Math.exp(-st * 4) * 0.25;
        ambG.position.set(ROPE.x, lerp(3.2 + BODY_H, 1.4 + headLocal, out) + bounce, ROPE.z);
        boing(1, popT);
        focus = teacherFace();
      }
    }
    return focus;
  }

  /** 3D のクラスメイト1人：座って早弁・出ていく */
  const path = [];
  function updateStudent(o, n) {
    const { x, z } = n.seat;
    const camYaw = Math.atan2(EYE.x - x, EYE.z - z);
    if (n.state === 'gone') {
      o.g.visible = false;
      o.props.visible = false;
      return;
    }
    o.props.visible = n.state !== 'leaving' && n.state !== 'peek' && n.state !== 'free';
    o.props.position.set(x, 0, z);
    o.props.rotation.y = 0;
    if (n.state === 'free') {
      // TPS：立ち上がって歩く（食べている間は止まって箸を動かす）
      const P = n.pos;
      const step = Math.sin(P.walk * 14);
      o.g.visible = true;
      o.g.position.set(P.x, Math.abs(step) * 0.03 + (P.z < ROOM.front + 1.95 ? STAGE_H : 0), P.z);
      o.g.rotation.y = P.ang;
      o.legs.rotation.x = step * 0.4;
      o.legs.position.set(0, 0.06, 0);
      o.torso.position.y = 0.18;
      o.head.position.set(0, 1.3, 0);
      o.head.scale.setScalar(1.25);
      o.chop.visible = P.eating;
      const k = P.eating ? Math.abs(Math.sin(n.chew * 10)) : 0;
      o.hands[0].position.set(-0.2, 0.95, 0.25);
      o.hands[1].position.set(0.2, 0.9 + k * 0.3, 0.28);
      o.tilt = null;
      return;
    }
    if (n.state === 'seated') {
      const eating = n.hide <= 0.05;
      const bob = eating ? Math.sin(n.chew * 12) * 0.02 : 0;
      o.g.position.set(x, 0, z);
      o.g.rotation.y = camYaw * 0.6 + (x > 0 ? 0.25 : -0.25); // 少しこちら向き（斜め）
      o.legs.rotation.x = Math.PI / 2 - 0.1;
      o.legs.position.set(0, 0.5, 0.05);
      o.torso.position.y = 0;
      o.head.position.set(0, 1.08 + bob, 0.02);
      o.head.scale.setScalar(1);
      o.tilt = null;
      o.chop.visible = eating;
      o.hands[0].position.set(-0.2, 0.75, 0.26);
      const k = eating ? Math.abs(Math.sin(n.chew * 10)) : 0;
      o.hands[1].position.set(0.2 - k * 0.12, 0.75 + k * 0.2, 0.26 - k * 0.12);
      o.book.rotation.x = (1 - n.hide) * 1.45; // 倒すとこちら側へ寝かせる
      if (n.taunt > 0) {
        // こっちを振り向いて手招き「ほらこいよ」
        const tt = 1.4 - n.taunt;
        o.g.rotation.y = camYaw;
        o.chop.visible = false;
        o.hands[1].position.set(0.24, 0.98 + Math.max(0, Math.sin(tt * 13)) * 0.09, 0.3 - Math.max(0, Math.sin(tt * 13)) * 0.06);
        o.head.position.y = 1.1 + Math.sin(tt * 6) * 0.015;
        o.tilt = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -0.12); // ちょっと首をかしげて挑発
      }
      if (n.surprise > 0) {
        // 先生のほうを見て驚く（ビクッと跳ねてのけぞる）
        const st = 1.3 - n.surprise;
        const toward = ambG.visible ? Math.sign(ambG.position.x - x) || 1 : 1;
        o.head.position.y = 1.08 + Math.max(0, Math.sin(Math.min(1, st * 4) * Math.PI)) * 0.14;
        o.g.rotation.y = camYaw * 0.6 + toward * 0.7;
        o.tilt = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -toward * 0.22);
        o.chop.visible = false;
        o.hands.forEach((h, i) => h.position.set((i ? 1 : -1) * 0.22, 0.95, 0.2));
      }
      return;
    }
    if (n.state === 'peek') {
      // 退出したあと：ドアからひょっこり顔を出して「ほらこいよ」と手招き
      const tt = 1.9 - (n.peek || 0);
      const inK = clamp(tt / 0.25, 0, 1) * clamp((n.peek || 0) / 0.25, 0, 1); // 出てきて、引っこむ
      o.g.visible = true;
      o.g.position.set(DOOR.x - 0.7 * inK, STAGE_H, lerp(ROOM.front - 0.6, ROOM.front + 0.45, inK)); // 廊下からドアをくぐって、画面に入るところまで出てくる
      o.g.rotation.y = camYaw;
      o.legs.rotation.x = 0;
      o.legs.position.set(0, 0.06, 0);
      o.torso.position.y = 0.18;
      o.head.position.set(0, 1.3 + Math.sin(tt * 6) * 0.02, 0);
      o.head.scale.setScalar(1.5);
      o.chop.visible = false;
      o.hands[0].position.set(-0.2, 0.75, 0.2);
      o.hands[1].position.set(0.26, 1.05 + Math.max(0, Math.sin(tt * 13)) * 0.1, 0.3 - Math.max(0, Math.sin(tt * 13)) * 0.06);
      o.tilt = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -0.15);
      return;
    }
    // 出ていく：立って通路へ、前のドアまでトボトボ
    path.length = 0;
    // 席の横の通路を前へ → 教壇に上がって黒板の前を横切り、右前のドアへ（大きな顔に隠れないように）
    const aisle = x + (x > 0 ? -0.5 : 0.5) * (rows[0].z === z ? 0 : 1);
    path.push([x, z], [aisle, z - 0.05], [aisle, -5.62], [DOOR.x, -5.62], [DOOR.x, ROOM.front + 0.1]);
    const k = clamp(n.walk, 0, 1);
    const stand = clamp(k / 0.1, 0, 1);
    const wk = clamp((k - 0.1) / 0.9, 0, 1);
    let total = 0;
    const lens = [];
    for (let i = 1; i < path.length; i++) {
      const l = Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
      lens.push(l);
      total += l;
    }
    let d = wk * total;
    let px = x,
      pz = z,
      dir = 0;
    for (let i = 0; i < lens.length; i++) {
      const [ax, az] = path[i];
      const [bx, bz] = path[i + 1];
      dir = Math.atan2(bx - ax, bz - az);
      if (d <= lens[i] || i === lens.length - 1) {
        const t = clamp(d / lens[i], 0, 1);
        px = lerp(ax, bx, t);
        pz = lerp(az, bz, t);
        break;
      }
      d -= lens[i];
    }
    const step = Math.sin(wk * 40);
    o.g.position.set(px, Math.abs(step) * 0.03 * stand + (pz < ROOM.front + 1.95 ? STAGE_H : 0), pz);
    o.g.rotation.y = lerp(camYaw * 0.6, dir, stand);
    o.legs.rotation.x = lerp(Math.PI / 2 - 0.1, step * 0.35, stand);
    o.legs.position.set(0, lerp(0.5, 0.06, stand), lerp(0.05, 0, stand));
    o.torso.position.y = lerp(0, 0.18, stand);
    o.head.position.set(0, lerp(1.08, 1.3, stand), 0);
    o.head.scale.setScalar(lerp(1, 1.4, stand)); // 遠くを歩くので少し大きく
    o.chop.visible = false;
    o.hands[1].position.set(0.2, 0.75, 0.26);
    o.tilt = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), 0.3 * stand); // しょんぼり
    o.g.visible = k < 0.98;
  }

  return {
    seats,
    resize,
    calls: () => renderer.info.render.calls,
    render,
    project,
    /** 先生の頭・クラスメイトの頭の画面上の位置 */
    teacherHead: () => project(teacherFace()),
    doorPos: () => project(new THREE.Vector3(DOOR.x, 1.5, ROOM.front)),
    /** びっくり登場の気配のする場所（画面上） */
    ambFocus: (i = 0) => {
      const f = i ? ambFocus2 : ambFocus;
      return f ? project(f) : null;
    },
    cloneHead: (i) => (tpsPool[i] ? project(tpsPool[i].localToWorld(tpsPool[i].userData.head.clone())) : null),
    npcHead: (n) => (npcObj.has(n) ? project(headWorld(npcObj.get(n).head)) : null),
  };
}
