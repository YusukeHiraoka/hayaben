# ミヤタカンタにバレずに早弁せよ

先生が黒板を向いている隙に弁当を早食いするチキンレースゲーム。

- 遊ぶ：https://yusukehiraoka.github.io/hayaben/
- 操作：スマホは画面を長押し、PCはスペースキーかマウスの長押しで食べる。離すと教科書を立てて隠す

## ファイル
- `index.html` … 画面の枠（タイトル・リザルト・図鑑）
- `game.js` … ゲーム本体
- `config.js` … 名前・顔写真・セリフ・退出の順番と時刻・難しさ（ここだけ書きかえればよい）
- `assets/faces/` … 顔写真（miyata.jpg、yusuke.jpg、endo.jpg、satake.jpg、kano.jpg、komiya.jpg、hoshino.jpg、fujita.jpg、okada.jpg、hirashima.jpg、yuta.jpg）

## 顔写真の合わせ方
`config.js` の各人の `scale`（拡大率）、`offsetX`・`offsetY`（ずらす量）を変えて、ページを再読み込みする。タイトルの「自分はだれ？」の丸で確認できる。写真がないときは名前入りの丸で表示される。

## 記録
ハイスコアと図鑑は端末（localStorage）に保存する。
