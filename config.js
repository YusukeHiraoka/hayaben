// ゲームの設定。名前・画像・セリフ・登場順・難しさはここを書きかえるだけで変えられます
// 顔写真の位置合わせ（写真ごと）：
//   scale   … 拡大率。1 で写真の短い辺が丸にぴったり。顔が小さく写っている写真は 1.5〜2 くらいに
//   offsetX … 写真を横にずらす量（丸の半径に対する割合）。+ で写真が右へ、- で左へ動く（顔が右に寄って写っていたら - にする）
//   offsetY … 写真を縦にずらす量。+ で下へ、- で上へ動く（顔が写真の上のほうにあれば + にする）
//   cutout  … true なら背景を透過した画像（PNG・WebP）として、丸で切らずに頭の形のまま描く（scale 1 で頭が丸の大きさくらい）
// 写真が見つからないときは、名前入りの仮の丸で表示されます

window.HAYABEN_CONFIG = {
  // 先生
  teacher: {
    name: '宮田寛太',
    image: './assets/faces/miyata.webp',
    cutout: true,
    offsetX: 0,
    offsetY: 0,
    scale: 1,
    // 生徒を捕まえたときのセリフ（{name} が生徒の名前になる）
    catchLine: '{name}！出ていけ！',
    // ゲームオーバーの怒鳴りセリフ（ランダムに1つ）
    angryLines: ['授業中に何を食っとるんだ！！', 'おい！！弁当をしまえ！！', '昼まで待てんのか！！', 'ずっと見とったぞ！！', '廊下に立っとれ！！'],
    // 残り1人になったとき
    lastOneLine: '……あと1人だな',
    // 全員いなくなって一騎打ちになったとき
    duelLine: 'さあ、お前だけだ',
    // 図鑑を全部解放したときの隠しシーン
    secretLines: ['……まったく、お前らときたら', '先生もな、昔はよく早弁したもんだ', '……今日のことは黙っといてやる'],
  },

  // 生徒（最初の画面で1人をプレイヤーに選ぶ。残りはクラスメイトとして席に座る）
  // personality：'慎重'（先生の気配ですぐ隠す）・'ふつう'・'大胆'（ギリギリまで食べる）
  // exitLine：退出するときのひとこと
  students: [
    { id: 'yusuke', name: 'ゆうすけ', image: './assets/faces/yusuke.webp', cutout: true, offsetX: 0, offsetY: 0, scale: 1, personality: '大胆', exitLine: 'まだ半分残ってるのに…' },
    { id: 'endo', name: 'えんどう', image: './assets/faces/endo.webp', cutout: true, offsetX: 0, offsetY: 0, scale: 1, personality: 'ふつう', exitLine: 'すみませんでした…' },
    { id: 'satake', name: '佐竹', image: './assets/faces/satake.webp', cutout: true, offsetX: 0, offsetY: 0, scale: 1, personality: '大胆', exitLine: 'からあげだけは…！' },
    { id: 'kano', name: '加納', image: './assets/faces/kano.png', cutout: true, offsetX: 0, offsetY: 0, scale: 1, personality: '慎重', exitLine: 'なんで僕が…' },
    { id: 'komiya', name: '古宮', image: './assets/faces/komiya.webp', cutout: true, offsetX: 0, offsetY: 0, scale: 1, personality: 'ふつう', exitLine: 'はい…行ってきます…' },
    { id: 'hoshino', name: '星野', image: './assets/faces/hoshino.webp', cutout: true, offsetX: 0, offsetY: 0, scale: 1, personality: '慎重', exitLine: 'バレてないと思ったのに' },
    { id: 'fujita', name: '藤田', image: './assets/faces/fujita.webp', cutout: true, offsetX: 0, offsetY: 0, scale: 1, personality: '大胆', exitLine: 'ごちそうさまでした！' },
    { id: 'okada', name: '岡田', image: './assets/faces/okada.webp', cutout: true, offsetX: 0, offsetY: 0, scale: 1, personality: 'ふつう', exitLine: '水筒だけ持っていっていいですか' },
    { id: 'hirashima', name: '平島', image: './assets/faces/hirashima.webp', cutout: true, offsetX: 0, offsetY: 0, scale: 1, personality: '慎重', exitLine: '…………' },
    { id: 'yuta', name: 'ゆうたさん', image: './assets/faces/yuta.webp', cutout: true, offsetX: 0, offsetY: 0, scale: 1, personality: '大胆', exitLine: 'ふっ…悔いはない' },
    { id: 'miyazato', name: '宮里', image: './assets/faces/miyazato.webp', cutout: true, offsetX: 0, offsetY: 0, scale: 1, personality: 'ふつう', exitLine: 'ほっぺに詰めたのバレた…' },
  ],

  // 退出させられる順番（生徒の id）。プレイヤーに選んだ人は飛ばして、残りの人がこの順に捕まる
  exitOrder: ['satake', 'fujita', 'endo', 'miyazato', 'okada', 'komiya', 'yuta', 'hoshino', 'kano', 'hirashima', 'yusuke'],
  // 退出の時刻（秒）。1人目は firstAt 秒、以降は約 interval 秒ごと（± jitter 秒ずれる）
  // 人ごとに決めたいときは times に秒を並べる（例：[30, 48, 70, ...]）。times が優先
  exitSchedule: { firstAt: 30, interval: 20, jitter: 3, times: [] },

  // 黒板に書かれていく文字
  boardLines: ['第3章　二次関数', 'y = ax² + bx + c', '頂点 (p, q)', 'y = a(x − p)² + q', '軸は x = p', '※テストに出る'],

  // 難しさ（秒）
  difficulty: {
    writeMin: 2.2, // 板書の長さ（最初）
    writeMax: 5.0,
    writeMinLate: 0.9, // 板書の長さ（終盤）
    writeMaxLate: 2.2,
    warnMax: 0.8, // 予兆の長さの上限（最初）。だんだん warnMin に近づく
    warnMin: 0.3,
    turnTime: 0.3, // 振り向きにかかる時間
    watchMin: 1.0, // こっちを見ている時間
    watchMax: 2.0,
    feintStart: 0.1, // フェイント（予兆だけで振り向かない）の確率（最初）
    feintLate: 0.45, // フェイントの確率（終盤）
    lateAt: 180, // この秒数で「終盤」の難しさになる
    angerPerCatch: 0.12, // 生徒が1人捕まるごとに上がる怒り（0〜1）
    eatSpeed: 0.28, // 弁当を食べる速さ（1秒あたり。0.28 なら約3.6秒で1個）
    hideTime: 0.15, // 教科書を立てて隠すのにかかる時間
  },
};
