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
    { id: 'kano', name: '加納', image: './assets/faces/kano2.webp', cutout: true, offsetX: 0, offsetY: 0, scale: 1, personality: '慎重', exitLine: 'なんで僕が…' },
    { id: 'komiya', name: '古宮', image: './assets/faces/komiya.webp', cutout: true, offsetX: 0, offsetY: 0, scale: 1, personality: 'ふつう', exitLine: 'はい…行ってきます…' },
    { id: 'hoshino', name: '星野', image: './assets/faces/hoshino.webp', cutout: true, offsetX: 0, offsetY: 0, scale: 1, personality: '慎重', exitLine: 'バレてないと思ったのに' },
    { id: 'fujita', name: '藤田', image: './assets/faces/fujita.webp', cutout: true, offsetX: 0, offsetY: 0, scale: 1, personality: '大胆', exitLine: 'ごちそうさまでした！' },
    { id: 'okada', name: '岡田', image: './assets/faces/okada.webp', cutout: true, offsetX: 0, offsetY: 0, scale: 1, personality: 'ふつう', exitLine: '水筒だけ持っていっていいですか' },
    { id: 'hirashima', name: '平島', image: './assets/faces/hirashima.webp', cutout: true, offsetX: 0, offsetY: 0, scale: 1, personality: '慎重', exitLine: '…………' },
    { id: 'yuta', name: 'ゆうたさん', image: './assets/faces/yuta.webp', cutout: true, offsetX: 0, offsetY: 0, scale: 1, personality: '大胆', exitLine: 'ふっ…悔いはない' },
    { id: 'miyazato', name: '宮里', image: './assets/faces/miyazato.webp', cutout: true, offsetX: 0, offsetY: 0, scale: 1, personality: 'ふつう', exitLine: 'ほっぺに詰めたのバレた…' },
  ],

  // 「最下位脱落」ルール：全員が食べた弁当の数を競い、ランキング発表のたびに最下位が退出する
  // 標準ペース＝先生が黒板を向いている間だけ食べ、予兆ですぐ隠す人の速さ（difficulty.eatSpeed × 安全な時間）
  ranking: {
    enabled: true,
    firstAt: 15, // 1回目の発表（秒）
    interval: 9, // 2回目までの間隔（秒）。そのあと decay 倍ずつ短くなり、minInterval より短くはならない
    decay: 0.88,
    minInterval: 4,
    announceTime: 2.4, // 発表の演出の長さ（この間はゲームが止まる）
    // クラスメイトのペース（標準ペースの何倍か）。性格ごとに [最小, 最大] の間でランダム
    pace: { 慎重: [0.65, 0.8], ふつう: [0.72, 0.9], 大胆: [0.82, 1.0] },
    rampPerMin: 0.08, // 時間がたつほど速くなる（1分で +8%）
    // 追いつき補正：プレイヤーとの差でペースを少しだけ上下させる（急に変わらないよう、ゆっくり近づける）
    catchupDown: 0.2, // クラスメイトがプレイヤーに追いつきそう・勝っているとき、最大でこの割合だけ遅くなる
    catchupBias: 0.9, // プレイヤーより何個ぶん手前から遅くなりはじめるか
    catchupUp: 0.12, // プレイヤーが大差で勝っているとき、最大でこの割合だけ粘る（速くなる）
    catchupUpFrom: 2, // 何個以上の差で粘りはじめるか
    catchupScale: 0.6, // 補正のかかり方のなだらかさ（個）
    catchupRate: 0.6, // 補正がどれくらいの速さで変わるか（1秒あたり）
    turnCatchChance: 0.08, // 先生が振り向いたとき、大胆なクラスメイトが食べていて捕まる確率（たまに起きる演出）
    title: 'ランキング発表',
    // 脱落の理由（毎回ランダム。{name} は名前）
    reasons: [
      '食べるのが遅い！購買でパン買ってこい！',
      '弁当を家に忘れたやつは帰れ！',
      '食欲がないなら保健室へ行け！',
      'ゆっくり味わうやつは家庭科室で食え！',
      '腹いっぱいなら校庭10周してこい！',
      'そんなに残すなら給食センターに謝ってこい！',
      '箸が止まっとるぞ！食堂で修行してこい！',
      'ダイエット中なら体育館を走ってこい！',
    ],
  },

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

  // 「宮田先生びっくり登場」
  // startAt 秒をすぎると、板書のあとに先生が職員室へ出ていき、どこかから突然戻ってくる
  surprise: {
    enabled: true, // false で出なくなる
    startAt: 8, // 最初の退出はこの秒をすぎた最初の板書のあと
    leaveLine: 'ちょっと職員室行ってくる',
    banner: '先生の様子がおかしい…',
    bannerSub: 'どこから戻ってくるか分からない！',
    chanceStart: 0.8, // 板書のあとに出ていく確率（出始め）
    chanceLate: 0.95, // 〃（lateAt 秒のころ。0.95 ならほぼ毎回）
    lateAt: 30,
    minGap: 2, // 前に戻ってきてから、次に出ていくまでの最短の秒数
    awayMin: 1.2, // 出ていっている（安心できる）時間
    awayMax: 2.5,
    omenStart: 0.8, // 予兆の長さ（出始め）。hardAt 秒にかけて omenLate へ短くなる（0.4〜0.8 秒）
    omenLate: 0.4,
    hardAt: 80, // 予兆の短さ・連続登場・同時登場がいちばん厳しくなる秒
    stay: 1.3, // 現れてからこっちを見ている時間
    feintChance: 0.25, // 予兆だけで何も出てこない確率
    doubleFrom: 25, // この秒をすぎると、続けてもう1か所から現れることがある
    doubleChance: 0.15, // 〃の確率（出始め）。hardAt 秒にかけて doubleChanceLate へ
    doubleChanceLate: 0.5,
    unseenChainChance: 0.85, // まだ出ていない登場が残っているとき、続けて別の場所から現れる確率
    unseenChainMax: 5, // 〃 1回の退出で続けて現れる最大回数
    dualFrom: 35, // この秒をすぎると、2か所で同時に予兆が起きる（片方はフェイント）
    dualChance: 0.15, // 〃の確率（出始め）。hardAt 秒にかけて dualChanceLate へ
    dualChanceLate: 0.55,
    // 登場の種類。on：出すか、from：出始める秒、weight：出やすさ、title：図鑑の名前
    // omen：予兆の文字、feint：フェイントのときの文字、overLine：やられたときの怒鳴りセリフ
    kinds: {
      door: { on: true, from: 8, weight: 1, title: 'ドアを蹴破ってスライディング', omen: 'ダッダッダッ…', feint: '……通りすぎた', overLine: '廊下まで匂っとるぞ！！' },
      window: { on: true, from: 12, weight: 1, title: '窓ガラスにダイブ', omen: 'タタタタタッ！', feint: 'ハトだった', overLine: '窓の外から丸見えだ！！' },
      locker: { on: true, from: 10, weight: 1, title: '掃除用具入れから', omen: 'ガタガタッ', feint: 'モップが倒れただけ', overLine: 'ずっと中から見とったぞ！！' },
      podium: { on: true, from: 15, weight: 1, title: '教卓の下から', omen: 'ギシ…', feint: 'ネコ？', overLine: '教卓の下は先生の特等席だ！！' },
      ceiling: { on: true, from: 18, weight: 0.8, title: '天井からぶら下がる', omen: 'パラパラ…', feint: 'ネズミだった', overLine: '上から全部見えとるわ！！' },
      behind: { on: true, from: 21, weight: 0.8, title: 'クラスメイトの後ろから', omen: 'ゾクッ…', feint: 'くしゃみだった', overLine: '先生はどこにでもおるぞ！！' },
      board: { on: true, from: 24, weight: 1, title: '黒板を突き破る', omen: 'ピキ…ピキピキ…', feint: 'チョークの跡だった', overLine: '黒板の中から見とったぞ！！' },
      bento: { on: true, from: 30, weight: 0.9, title: '自分の弁当箱から', omen: 'カタカタ…', feint: 'ウインナーが跳ねただけ', overLine: 'その弁当、先生が入っとるぞ！！' },
      desk: { on: true, from: 27, weight: 0.9, title: '自分の机の下から', omen: 'ガタッ！', feint: '貧乏ゆすりだった', overLine: 'ずっと足元におったぞ！！' },
      giant: { on: true, from: 33, weight: 0.7, title: '窓いっぱいの巨大な顔', omen: '……暗い？', feint: '雲だった', overLine: '外から全部見えとるわ！！！' },
      clone: { on: true, from: 36, weight: 0.8, title: '分身の術', omen: 'シュシュシュッ', feint: '残像だった', overLine: '本物はこの私だ！！' },
      floor: { on: true, from: 39, weight: 0.8, title: '床を突き破って生えてくる', omen: 'ミシミシ…', feint: '床がきしんだだけ', overLine: '下の階から匂ったぞ！！' },
      clock: { on: true, from: 42, weight: 0.7, title: '時計の中から', omen: 'チクタクチクタク!?', feint: '電池切れだった', overLine: '時間は止まらんぞ！！' },
      rope: { on: true, from: 45, weight: 0.8, title: '忍者のようにロープで', omen: 'スルスル…', feint: 'クモの糸だった', overLine: '天井裏は先生の通り道だ！！' },
    },
  },

  // ゲーム全体の段階（秒）。びっくり登場の始まりは surprise.startAt
  // URL に ?stage=surprise / patrol / tps / boss をつけると、その段階から始められる（ボス戦は ?allies=5 で仲間の人数も）
  stages: {
    patrolAt: 55, // 見回りモードが始まる
    tpsAt: 85, // 最終決戦（TPS視点）が始まる
    tpsDuration: 25, // TPSでこの秒数を生き残るとラスボス戦
    tpsHold: 15, // まだ出ていないびっくり登場が残っていれば、TPS をこの秒数まで待って全種類を見せる
    patrolAfterDuel: 5, // 一騎打ちになってから見回りが始まるまで（秒）。patrolAt より早くはならない
    patrolMin: 25, // 見回りを最低この秒数やってから TPS へ（tpsAt より早くはならない）
  },

  // キャラごとの得意スキル。食べるとゲージがたまり、満タンで「スキル」ボタン（PCは E キー）
  // title：肩書き。short：ひとこと説明（キャラ選択のカード・カットイン・発動中の表示）。stats：[食べる速さ, 隠れ上手, スキルの強さ]（★1〜3、カードの表示だけ）
  // startLine：キャラ選択で決定したときのひとこと
  // duration：効果の秒数。overLine：発動中に見つかったときの本人のひとこと。dodgeLine：スキルで振り向きをかわしたときの先生のひとこと
  // ［STG］はラスボス戦での効果
  skills: {
    enabled: true,
    gaugePerBento: 0.6, // 弁当1個ぶん食べるとたまる量（1 で満タン）
    gaugeBoss: 0.012, // ラスボス戦：ボスに1発当てるとたまる量
    gaugeGraze: 0.01, // ラスボス戦：グレイズ1回でたまる量
    cutinTime: 1.1, // カットインの秒数（この間はゲームが止まる）
    list: {
      satake: { name: '軍艦握りフェイント', title: '回転寿司みさきの職人', short: '1回だけ見つかってもセーフ', stats: [3, 1, 2], startLine: 'へいお待ち！', duration: 6, desc: '回転寿司みさきの腕前。軍艦を握って「へいお待ち！」と客に出すふりをして自分で食べる。発動中は振り向かれても1回セーフ。軍艦1個で大きく食べ進む。［STG］軍艦を横に広がる弾で撃つ', overLine: '客に出すやつです！', dodgeLine: '……ん？握ってるだけか', boost: 0.5 },
      endo: { name: 'はま寿司タイム', title: 'はま寿司の常連', short: '皿が来たら長押しで一気食い', stats: [2, 2, 2], startLine: 'ほらこいよ', duration: 8, desc: '机にミニ回転レーン。「ピンポーン」で皿が届く。皿が手元に来た瞬間に長押しすると1皿でぐっと食べ進む。［STG］皿を手裏剣のように投げる', overLine: 'ご注文の品です！', dodgeLine: '……ん？気のせいか', plate: 0.3, plateEvery: 1.2 },
      yuta: { name: 'ニートタイム', title: '自由を愛するニート', short: '先生の動きがスローに', stats: [2, 2, 3], startLine: '働いたら負けなんで', duration: 7, desc: '画面が色あせて「zzz…」。先生の動きが全部スローになる。お土産のお菓子も食べられて、食べるのも速い。［STG］ボスの弾がスロー', overLine: '働いたら負けなんで', dodgeLine: '……なんか眠いな', slow: 0.4, eatMul: 1.5 },
      kano: { name: '過去3位をとった実力者', short: '5秒間ぜったいバレない', stats: [1, 3, 3], startLine: '3位の実力、見せてやる', title: '定期テスト最高3位の実力者', duration: 5, gaugeMul: 0.67, desc: '定期テスト最高3位の実力者。5秒間、何をしても宮田先生にバレない（振り向き・見回り・びっくり登場・分身、全部）。強いぶんゲージがたまりにくい。［STG］3秒間無敵', overLine: '3位の実力、なめないでください！', dodgeLine: '……さすが3位だ', stgInv: 3 },
      yusuke: { name: '集団授業', title: '集団授業の講師', short: 'クラス全員が捕まらない', stats: [3, 1, 2], startLine: 'さあ、授業を始めよう', duration: 8, desc: 'クラス全員に「早弁の解き方」を授業。席にいる全員がしばらく捕まらない。人数が多いほど自分の食べる速さも上がる。［STG］仲間全員の連射が速くなる', overLine: '今は授業中なんで！', dodgeLine: '……ん？自習か', eatPerPerson: 0.15 },
      fujita: { name: 'バイク', title: 'バイク通学の風雲児', short: '先生を窓へ誘導＋弁当1個', stats: [2, 1, 3], startLine: 'エンジン全開でいくぞ！', duration: 5, desc: '窓の外でエンジンを「ブォンブォン！」。先生が窓を見に行く（その間は安全）。バイク便で弁当が1個ぶん届く。TPSではバイクで高速移動。［STG］バイクで突進して通り道の弾を消す', overLine: 'エンジンかけっぱなしでした！', dodgeLine: 'うるさいバイクだな……', tpsSpeed: 2.2 },
      miyazato: { name: '中華街モード', title: '横浜中華街の申し子', short: '続けて食べるとコンボ', stats: [3, 2, 2], startLine: '中華街の味、なめんなよ', duration: 8, desc: '赤い提灯が下がり、肉まん・小籠包・餃子・ごま団子が次々に出る。続けて食べるとコンボでボーナス。［STG］小籠包を連射し、ときどき大きな肉まん弾', overLine: '横浜の味です！', dodgeLine: '……ん？いい匂いがするな', comboEvery: 0.8, comboBonus: 0.08 },
      komiya: { name: '受験飯', title: '4浪の受験戦士', short: '振り向くまでの秒数が見える', stats: [2, 2, 3], startLine: '今年こそ合格する！', duration: 8, desc: '4浪の経験で、先生が振り向くまでの残り時間が「あと○秒」と見える。おにぎりの山を猛スピードで食べる。［STG］ボスの次の攻撃の予告線が見える', overLine: '受験生なんで！', dodgeLine: '……ん？気のせいか', eatMul: 2.2 },
      okada: { name: 'インキャの極み', title: '存在感ゼロの男', short: '1回だけ気づかれない', stats: [1, 3, 2], startLine: '……あ、いますよ', duration: 7, desc: '存在感ゼロで体が半透明。発動中は振り向きや視界に1回入っても気づかれない。誰も話しかけてこない。［STG］数秒間当たり判定が消える', overLine: 'あ、いたんですけど…', dodgeLine: '……ん？誰もいないか', ghostSec: 3 },
      hoshino: { name: '大食い×天文学部', title: '大食いの天文学部員', short: '爆食い＋流れ星で先生が止まる', stats: [3, 2, 2], startLine: 'まだ腹三分目です', duration: 6, desc: '食べるほど体が大きくなり、食べる速さが上がるが見つかりやすくなる。発動中は最大サイズで爆食い。最後に流れ星を呼び、先生が「おっ」と見とれて数秒止まる。［STG］星形の弾を放射状に撃ち、最後に流れ星がボスに落ちて大ダメージ', overLine: 'まだ腹三分目です！', dodgeLine: 'おっ……流れ星', eatMul: 3, starStop: 3, starDamage: 0.08 },
      hirashima: { name: '無言の圧', title: '無言の圧の使い手', short: '予兆が長く、視界がせまく', stats: [1, 3, 2], startLine: '…………', duration: 7, desc: '（指定がなかったので仮のスキル）黙って見つめ返すと先生がたじろぐ。発動中は先生の予兆が長くなり、見回りの視界も狭くなる。［STG］ボスの弾が小さくなる', overLine: '…………', dodgeLine: '……な、なんだその目は', warnMul: 2, fanMul: 0.6 },
    },
  },

  // 見回りモード：先生が机の間を歩いて見回る。床の赤い扇形が先生の視界
  patrol: {
    line: '……見回りだ',
    banner: '見回りモード',
    bannerSub: '先生が机の間を歩き回る！赤い視界に注意',
    overLine: '見回り中に食うとはいい度胸だ！！',
    walkSpeed: 0.9, // 歩く速さ（m/秒）。lateWalkSpeed へだんだん速くなる
    lateWalkSpeed: 1.6,
    fanAngle: 50, // 視界の広さ（度）→ lateFanAngle
    lateFanAngle: 80,
    fanLength: 3.2, // 視界の長さ（m）→ lateFanLength
    lateFanLength: 5.0,
    lateAt: 25, // 見回りが始まってからこの秒で一番きびしくなる
    sweep: 35, // 首振りの幅（度）
    sweepSpeed: 1.6, // 首振りの速さ
    quickTurnChance: 0.25, // 1秒あたりの、急にクルッと振り向く確率
    quickTurnOmen: 0.5, // クルッと振り向く前の予兆（「!?」が出る秒数）
    walkMin: 8, // 見回りを続ける秒数
    walkMax: 14,
    boardChance: 0.5, // 見回りのあとに黒板の前へ戻る確率（戻ったら少し板書して、また見回り）
    warnDist: 1.0, // 扇形のふちからこの距離（m）より近いと、ふちが点滅する
    npcCatchGap: 8, // クラスメイトが視界で捕まったあと、次に捕まるまでの最短の秒数
  },

  // 最終決戦（TPS視点）
  tps: {
    line: '……もう許さん',
    overSeen: '逃げても無駄だ！！',
    overBump: '捕まえたぞ！！',
    overSus: 'さっきから怪しいと思っとったんだ！！',
    banner: '移動キー解禁！',
    moveSpeed: 2.6, // プレイヤーの移動の速さ（m/秒）
    clonesStart: 2, // 分身の数（はじめ）→ clonesMax まで増える
    clonesMax: 6,
    cloneEvery: 10, // この秒数ごとに1人増える
    cloneSpeed: 0.9, // 分身の歩く速さ → lateCloneSpeed
    lateCloneSpeed: 1.6,
    fanAngle: 60, // 分身の視界の広さ（度）
    fanLength: 3.5, // 分身の視界の長さ（m）
    susUp: 0.7, // 扇形の中にいると、あやしいゲージが1秒にたまる量（1 で満タン）
    susDown: 0.4, // 扇形から出ると1秒に減る量
    chaseChance: 0.06, // 1秒あたりの「見つけた！」と走ってくる確率
    chaseSpeed: 2.3, // 走ってくる速さ（プレイヤーより少し遅い）
    chaseTime: 4, // 走ってくる秒数
    bumpDist: 0.45, // 分身とこの距離（m）まで近づくとぶつかる
  },

  // ラスボス戦（弾幕シューティング）
  boss: {
    image: './assets/boss/mukai_hostage.webp',
    name: '向井謙信',
    helpLine: '……た、助けてくれ',
    revealLine: '今までの暴走は、全部こいつに操られていた！',
    alliesLine: '待たせたな！',
    laughLine: 'フハハハハ！早弁なんぞ百年早いわ！',
    winLine: '……お前ら、よくやった。今日の早弁は見逃してやる',
    // 画像の中の当たり判定（画像の幅・高さに対する割合）。face：向井謙信の顔（ここだけダメージ）、panel：宮田先生のパネル（当たっても「いたっ！」）
    face: { x: 0.3, y: 0.19, r: 0.11 },
    panel: { x0: 0.4, y0: 0.0, x1: 1.0, y1: 1.0 },
    width: 150, // 画面に描く幅（画面は 360×640）
    lives: 3,
    bombs: 2,
    invincible: 2.0, // 被弾後の無敵（秒）
    moveSpeed: 150, // 自機の速さ（画面の点/秒）
    focusSpeed: 60, // 低速のとき
    hitRadius: 2.5, // 自機の当たり判定（点の半径）
    grazeRadius: 14, // これより近くをかすめるとグレイズ
    grazeScore: 10,
    shotDamage: 1, // ミートボール1発のダメージ
    shotEvery: 0.09, // 自機の連射の間隔（秒）
    allyEvery: 0.25, // 仲間の連射の間隔
    allyDamage: 0.5,
    // 段階：hp（体力）、name（技名）、line（決めゼリフ）
    phases: [
      { hp: 110, name: 'チョーク乱れ撃ち', line: 'チョークの雨を受けてみろ！' },
      { hp: 120, name: '黒板消しの雨', line: '粉まみれにしてやる！' },
      { hp: 130, name: '宿題プリント渦巻き', line: '提出期限は今だ！' },
      { hp: 180, name: '最終技「強制補習」', line: '一生帰さんぞ！！', timeLimit: 40 },
    ],
    bulletSpeed: 1, // ボスの弾の速さの倍率
    density: 1, // ボスの弾の多さの倍率
    tauntChance: 0.05, // 1秒あたりの、仲間が「ほらこいよ」と挑発する確率
    abunaiGrazes: 6, // グレイズがこの回数続くと「危ない！危ない！」（ときどき）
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
    lateAt: 75, // この秒数で「終盤」の難しさになる
    angerPerCatch: 0.12, // 生徒が1人捕まるごとに上がる怒り（0〜1）
    eatSpeed: 0.28, // 弁当を食べる速さ（1秒あたり。0.28 なら約3.6秒で1個）
    hideTime: 0.15, // 教科書を立てて隠すのにかかる時間
  },
};
