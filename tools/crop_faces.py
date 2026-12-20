# 元写真から顔の切り抜き（768px・背景透過・ふちをぼかす）を作る
# 準備: python3 -m venv venv && venv/bin/pip install --only-binary=:all: "rembg[cpu]" pillow
# 使い方: venv/bin/python tools/crop_faces.py <元写真フォルダ> <出力フォルダ> [名前…]
#   名前を書くとその人だけ作り直す（例: ... kano）。出力は PNG。assets/faces には WebP にして入れている（下の save_webp）
import sys
import numpy as np
from PIL import Image, ImageOps, ImageFilter
from rembg import remove, new_session

SRC, OUT = sys.argv[1], sys.argv[2]
SIZE = 768
# 出力名: (元写真, 頭の中心x, 頭の中心y（写真の幅・高さに対する割合）, 切り抜く正方形の1辺（写真の幅に対する割合）)
FACES = {
    'miyata': ('miyatakanta.jpg', 0.563, 0.33, 0.17),
    'yusuke': ('yusuke3.jpg', 0.36, 0.345, 0.56),
    'endo': ('endo3.jpg', 0.50, 0.52, 0.80),
    'satake': ('satake3.jpg', 0.43, 0.40, 0.80),
    'komiya': ('komiya3.jpg', 0.44, 0.33, 1.05),
    'hoshino': ('hosino.jpg', 0.48, 0.62, 0.52),
    'fujita': ('fuzita2.jpg', 0.51, 0.47, 0.72),
    'okada': ('okada.jpg', 0.44, 0.37, 0.80),
    'hirashima': ('hirasima.jpg', 0.56, 0.30, 0.95),
    'yuta': ('yuuta.jpg', 0.27, 0.445, 0.40),
    'miyazato': ('miyazato5.jpg', 0.45, 0.37, 0.88),
    'kano': ('kano.jpg', 0.455, 0.27, 0.66),  # 元写真は assets/faces/src/kano.jpg（白い食事用エプロンをつけた写真）
}

session = new_session('isnet-general-use')
# 白いマスクやパーカーで背景と区別しにくい写真は、人物用のモデルで
HUMAN = {'yusuke', 'kano'}
human = new_session('u2net_human_seg')
only = sys.argv[3:]
for name, (file, cx, cy, side) in FACES.items():
    if only and name not in only:
        continue
    im = ImageOps.exif_transpose(Image.open(f'{SRC}/{file}')).convert('RGB')
    w, h = im.size
    s = side * w
    box = (round(cx * w - s / 2), round(cy * h - s / 2), round(cx * w + s / 2), round(cy * h + s / 2))
    # はみ出したところは白で埋めてから正方形に切る（背景透過で消える）
    pad = Image.new('RGB', (box[2] - box[0], box[3] - box[1]), (255, 255, 255))
    pad.paste(im, (-box[0], -box[1]))
    crop = pad.resize((SIZE, SIZE), Image.LANCZOS)
    cut = remove(crop, session=human if name in HUMAN else session)  # RGBA
    a = np.asarray(cut.getchannel('A'), dtype=np.float32) / 255
    # 輪郭を少しぼかす
    a = np.asarray(Image.fromarray((a * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(2.5)), dtype=np.float32) / 255
    # 肩から下はなめらかに消す（下 18% でフェード）と、正方形のふちに触れないようにする
    yy, xx = np.mgrid[0:SIZE, 0:SIZE] / SIZE
    fs = {'miyata': 0.80, 'kano': 0.80}.get(name, 0.86)  # 先生は裸の肩、加納は写真の下の端が入るので早めに消す
    fade = np.clip((fs + 0.13 - yy) / 0.13, 0, 1)
    edge = np.clip(np.minimum.reduce([xx, 1 - xx, yy + 0.5]) / 0.04, 0, 1)
    a = a * fade * fade * edge
    if name == 'kano':
        # 右下のスマホを持った手と、後ろの壁の絵の残りを消す
        a = a * (1 - np.clip((xx - 0.73) / 0.04, 0, 1) * np.clip((yy - 0.6) / 0.05, 0, 1))
        import cv2
        # あごの右側に残る壁の絵：あごの線に沿ってななめに切る
        lim = np.where(yy < 0.62, 2.0, 0.72 - (yy - 0.62) * 0.55)
        a = a * np.clip((lim - xx) / 0.02, 0, 1)
        # 指先とスマホの上の端（右側の小さな島）を消す
        isl = (a > 0.3).astype(np.uint8)
        n, lab, st, _ = cv2.connectedComponentsWithStats(isl, 8)
        if n > 2:
            big = 1 + np.argmax(st[1:, cv2.CC_STAT_AREA])
            a = a * cv2.dilate((lab == big).astype(np.uint8), np.ones((5, 5), np.uint8))
    if name == 'yusuke':
        a = a * np.clip((xx - 0.1) / 0.12, 0, 1)  # 左に残る店の棚を消す
    out = Image.merge('RGBA', (*crop.split(), Image.fromarray((a * 255).astype(np.uint8))))
    out.save(f'{OUT}/{name}.png', optimize=True)
    # 公開用は WebP（PNG の約7分の1の大きさ）。透明なところの色は捨てて小さくする
    px = np.array(out)
    px[px[..., 3] == 0, :3] = 0
    Image.fromarray(px).save(f'{OUT}/{name}.webp', 'WEBP', quality=88, method=6)
    print(name, file, box)
