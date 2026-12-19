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
    // 3Dの教室に立つ全身の写真（背景を透過した切り抜き）
    //   height … 身長（m）。headX / headY … 写真の中の顔の中心（左上が0、右下が1の割合）。headSize … 顔のあたりの高さ（写真の高さに対する割合）
    body: { image: './assets/faces/miyata_body.webp', height: 1.9, headX: 0.6, headY: 0.088, headSize: 0.19 },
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
    { id: 'kano', name: '加納', image: './assets/faces/kano.webp', cutout: true, offsetX: 0, offsetY: 0, scale: 1, personality: '慎重', exitLine: 'なんで僕が…' },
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

  // 遠藤のボイス（assets/voices/ の音声。最初に画面に触れたときに読み込む）
  voices: {
    enabled: true, // false でボイスを全部止める
    volume: 1.0, // ボイスの音量（0〜1 くらい。大きくしたいときは 1.5 なども可）
    // 「ほらこいよ」：先生が板書中の隙に、遠藤が振り向いて手招きしながら挑発する
    horakoiyo: {
      on: true,
      file: './assets/voices/endo_horakoiyo.mp3',
      line: 'ほらこいよ',
      who: 'endo', // しゃべる生徒の id（この人をプレイヤーに選んだときは出ない）
      firstMin: 3, // 最初の1回はスタートからこの秒数のあいだに必ず出す
      firstMax: 6,
      intervalMin: 4, // その後はこの秒数ごとにランダム
      intervalMax: 8,
      hallwayChance: 0.8, // （今は使っていない）退出したあとは、しゃべるときだけドアから顔を出す
      hallwayVolume: 0.35, // 廊下から聞こえるときの音量（こもった声）
    },
    // 「なんでいんの？」：びっくり登場で先生が飛び出した瞬間（フェイントでは流さない）
    nandeinno: { on: true, who: 'endo', file: './assets/voices/endo_nandeinno.mp3', line: 'なんでいんの？' },
    // 「危ない！危ない！」：先生が振り向きそうなとき（予兆）と、見つからずに済んだとき（先生が黒板に戻るとき）
    abunai: {
      on: true,
      file: './assets/voices/abunai.mp3',
      line: '危ない！危ない！',
      who: null, // しゃべる生徒の id。null なら、その回は席にいる生徒からランダムに1人（遠藤とプレイヤーは除く）
      warnChance: 0.35, // 予兆のときに言う確率
      safeChance: 0.25, // 見つからずに済んだときに言う確率
      intervalMin: 8, // 一度言ったら、次はこの秒数以上あける（ほかのボイスとは重ならない）
      intervalMax: 14,
    },
  },

  // 後半の「宮田先生びっくり登場」
  // startAt 秒をすぎると、板書のあとに ときどき先生が職員室へ出ていき、どこかから突然戻ってくる
  surprise: {
    enabled: true, // false で出なくなる
    startAt: 90, // 出始める時刻（秒）
    leaveLine: 'ちょっと職員室行ってくる',
    chanceStart: 0.25, // 板書のあとに出ていく確率（出始め）
    chanceLate: 0.6, // 〃（lateAt 秒のころ）
    lateAt: 240,
    minGap: 10, // 前に戻ってきてから、次に出ていくまでの最短の秒数
    awayMin: 2.5, // 出ていっている（安心できる）時間
    awayMax: 5.5,
    omenStart: 0.8, // 予兆の長さ（出始め）。だんだん omenLate へ短くなる（0.4〜0.8 秒）
    omenLate: 0.4,
    stay: 1.3, // 現れてからこっちを見ている時間
    feintChance: 0.3, // 予兆だけで何も出てこない確率
    doubleFrom: 150, // この秒をすぎると、2か所から続けて現れることがある
    doubleChance: 0.35,
    // 登場の種類。on：出すか、from：出始める秒、weight：出やすさ、title：図鑑の名前
    // omen：予兆の文字、feint：フェイントのときの文字、overLine：やられたときの怒鳴りセリフ
    kinds: {
      door: { on: true, from: 90, weight: 1, title: '廊下から全力疾走', omen: 'コツ…コツ…', feint: '……通りすぎた', overLine: '廊下まで匂っとるぞ！！' },
      window: { on: true, from: 100, weight: 1, title: '窓ガラスを突き破る', omen: 'タッタッタッ…', feint: 'ハトだった', overLine: '窓の外から丸見えだ！！' },
      locker: { on: true, from: 110, weight: 1, title: '掃除用具入れから', omen: 'ガタガタッ', feint: 'モップが倒れただけ', overLine: 'ずっと中から見とったぞ！！' },
      podium: { on: true, from: 120, weight: 1, title: '教卓の下から', omen: 'ギシ…', feint: 'ネコ？', overLine: '教卓の下は先生の特等席だ！！' },
      ceiling: { on: true, from: 135, weight: 0.8, title: '天井からぶら下がる', omen: 'パラパラ…', feint: 'ネズミだった', overLine: '上から全部見えとるわ！！' },
      behind: { on: true, from: 150, weight: 0.8, title: 'クラスメイトの後ろから', omen: 'ゾクッ…', feint: 'くしゃみだった', overLine: '先生はどこにでもおるぞ！！' },
    },
  },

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
