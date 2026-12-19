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
const DOOR = new THREE.Vector3(3.9, 0, -5.62); // 右の壁の前の隅
const STUDENT_HEAD = 0.64; // クラスメイトの顔の大きさ（2〜3頭身）
const TEACHER_HEAD = 1.1;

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
  box(4.9, 1.75, 0.08, mat('#7a5a35'), 0, 1.95, ROOM.front + 0.05, scene, false);
  const boardMesh = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 1.52), mat('#ffffff', { map: boardTex }));
  boardMesh.position.set(0, 1.95, ROOM.front + 0.1);
  scene.add(boardMesh);
  box(4.6, 0.05, 0.12, mat('#7a5a35'), 0, 1.17, ROOM.front + 0.12, scene, false); // チョーク置き
  let boardKey = '';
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
    lines.forEach((s, i) => g.fillText(s, 60, 58 + i * 76));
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
  for (const z of [-5.2, -2.6, 0]) {
    const win = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.5), glass);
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

  // ドア（右の壁の前のほう）
  const door = new THREE.Group();
  box(0.06, 2.1, 1.0, mat('#8a5e33'), 0, 1.05, 0, door, false);
  const doorWin = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.6), glass);
  doorWin.position.set(-0.035, 1.5, 0);
  doorWin.rotation.y = -Math.PI / 2;
  door.add(doorWin);
  box(0.08, 0.06, 0.06, mat('#d9b36b'), -0.04, 1.0, -0.38, door, false);
  door.position.set(ROOM.right - 0.03, 0, DOOR.z);
  scene.add(door);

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

  // ───────── 先生（2〜3頭身） ─────────
  const suit = mat('#3b4458');
  const skin = mat('#f1c9a5');
  const hairMat = mat('#1d1b1a');
  const teacher = new THREE.Group();
  const capsule = (r, len, material, parent) => {
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 4, 10), material);
    m.castShadow = true;
    parent.add(m);
    return m;
  };
  for (const x of [-0.13, 0.13]) box(0.17, 0.62, 0.2, mat('#2d3446'), x, 0.31, 0, teacher);
  const torso = new THREE.Group();
  torso.position.y = 0.62;
  teacher.add(torso);
  const body = capsule(0.3, 0.3, suit, torso);
  body.position.y = 0.33;
  body.scale.z = 0.75;
  const shirt = new THREE.Mesh(new THREE.CircleGeometry(0.14, 3), mat('#f4f4f0'));
  shirt.position.set(0, 0.6, 0.226);
  shirt.rotation.z = -Math.PI / 2;
  torso.add(shirt);
  const tie = box(0.06, 0.32, 0.02, mat('#b83a3a'), 0, 0.44, 0.235, torso, false);
  // 腕：肩を支点に回す
  const arm = (side) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.36, 0.55, 0);
    const a = capsule(0.085, 0.36, suit, pivot);
    a.position.y = -0.24;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), skin);
    hand.position.y = -0.48;
    pivot.add(hand);
    torso.add(pivot);
    return pivot;
  };
  const armL = arm(-1);
  const armR = arm(1);
  const tHead = new THREE.Group();
  tHead.position.y = 1.18;
  torso.add(tHead);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.37, 18, 14), hairMat);
  skull.castShadow = true;
  skull.scale.set(1, 1.05, 0.95);
  tHead.add(skull);
  for (const x of [-0.4, 0.4]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), skin);
    ear.position.set(x, -0.02, -0.02);
    tHead.add(ear);
  }
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.2, 10), skin);
  neck.position.y = -0.4;
  tHead.add(neck);
  const tFace = makeFace(CFG.teacher, TEACHER_HEAD);
  tFace.position.z = 0.43; // 頭の球より前に出す（球が顔から透けないように）
  tHead.add(tFace);
  teacher.position.set(0, STAGE_H, TEACHER_Z);
  scene.add(teacher);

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
  mergeStatic([...scene.children, ...podium.children, ...door.children].filter((m) => m.isMesh && m !== boardMesh && !m.material.transparent));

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
    drawBoard(s.board);

    // 先生：振り向き（体ごと回す）。書いているときは右腕を黒板へ
    const f = T.face;
    const ease = f * f * (3 - 2 * f);
    teacher.rotation.y = Math.PI * (1 - ease);
    teacher.position.x = T.x;
    const tw = Math.sin(T.twitch * 30) * T.twitch * 0.05;
    torso.position.y = 0.62 + tw;
    tHead.position.y = 1.18 + tw * 1.4;
    if (T.writing) {
      armR.rotation.set(0, 0, 2.6 + Math.sin(T.chalk * 9) * 0.08);
      armR.rotation.x = -0.3;
    } else {
      armR.rotation.set(0, 0, 0.12);
    }
    armL.rotation.set(0, 0, -0.12);
    const red = clamp(s.anger, 0, 1);
    tFace.userData.mat.color.setRGB(1, lerp(1, 0.55, red), lerp(1, 0.5, red));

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

    // 自分の机
    const P = s.player;
    myBook.rotation.x = -(1 - P.cover) * (Math.PI / 2) * 0.96; // 倒すと奥へ寝かせる
    const left = 1 - P.eat;
    okazu.forEach((m, i) => (m.visible = left * 4 > i));
    rice.scale.z = Math.max(0.02, left);
    rice.position.z = (1 - left) * 0.1;
    ume.visible = left > 0.3;
    const eating = P.holding && P.cover <= 0;
    myHand.visible = eating;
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
    // 先生がこっちを向くと、目が先生に吸い寄せられる（ズームして顔が画面の半分くらいに）
    if (c.mode === 'play' && ease > 0) {
      const head = headWorld(tHead);
      const zoomFov = (2 * Math.atan((TEACHER_HEAD * 1.25) / camPos.distanceTo(head)) * 180) / Math.PI;
      fov = lerp(FOV, zoomFov, ease);
      wantLook.lerp(head.setY(head.y - 0.1), ease);
    }
    if (c.mode === 'teacher' || c.mode === 'student') {
      const target = c.mode === 'teacher' ? headWorld(tHead) : headWorld(npcObj.get(c.npc)?.head || tHead);
      const size = c.mode === 'teacher' ? TEACHER_HEAD : STUDENT_HEAD;
      // 顔が画面の半分くらいになる距離
      const dist = (size / Math.tan(((FOV / 2) * Math.PI) / 180) / 1.05) * (c.dist || 1);
      const dir = tmp.copy(EYE).sub(target).setY(0).normalize();
      const close = target.clone().addScaledVector(dir, dist);
      close.y += c.mode === 'teacher' ? -0.05 : 0.32; // 生徒は少し上から（机の上の手が顔にかからないように）
      const k = c.k;
      want.lerp(close, k);
      wantLook.lerp(target.clone().setY(target.y - (c.mode === 'teacher' ? 0.28 : 0.3)), k);
    }
    const sp = c.snap || (c.mode === 'play' && ease > 0) ? 1 : 1 - Math.exp(-s.dt * (c.mode === 'play' ? 10 : 14));
    camPos.lerp(want, sp);
    camLook.lerp(wantLook, sp);
    camera.position.copy(camPos);
    if (s.shake > 0) {
      camera.position.x += (Math.random() - 0.5) * 0.08 * s.shake;
      camera.position.y += (Math.random() - 0.5) * 0.08 * s.shake;
    }
    curFov = sp === 1 ? fov : lerp(curFov, fov, sp);
    camera.fov = curFov;
    camera.updateProjectionMatrix();
    camera.lookAt(camLook);

    // 顔の板はいつもカメラに向ける（先生の顔は頭に貼ってあるので回さない）
    // 体が回っていても顔はカメラへ（親の回転を打ち消してから向ける）
    for (const o of npcObj.values()) o.head.quaternion.copy(o.g.quaternion).invert().multiply(camera.quaternion).multiply(o.tilt || IDENT);
    renderer.render(scene, camera);
  }
  const IDENT = new THREE.Quaternion();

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
    o.props.visible = n.state !== 'leaving';
    o.props.position.set(x, 0, z);
    o.props.rotation.y = 0;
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
      const k = eating ? Math.abs(Math.sin(n.chew * 10)) : 0;
      o.hands[1].position.set(0.2 - k * 0.12, 0.75 + k * 0.2, 0.26 - k * 0.12);
      o.book.rotation.x = (1 - n.hide) * 1.45; // 倒すとこちら側へ寝かせる
      return;
    }
    // 出ていく：立って通路へ、前のドアまでトボトボ
    path.length = 0;
    // 席の横の通路を前へ → 教壇に上がって黒板の前を横切り、右前のドアへ（大きな顔に隠れないように）
    const aisle = x + (x > 0 ? -0.5 : 0.5) * (rows[0].z === z ? 0 : 1);
    path.push([x, z], [aisle, z - 0.05], [aisle, -5.62], [DOOR.x + 0.4, -5.62]);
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
    teacherHead: () => project(headWorld(tHead)),
    npcHead: (n) => (npcObj.has(n) ? project(headWorld(npcObj.get(n).head)) : null),
  };
}
