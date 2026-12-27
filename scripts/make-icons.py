# assets/icon-only.png（1024×1024）から、Android とストアのアイコンを作る。使い方: python3 scripts/make-icons.py
from PIL import Image, ImageDraw, ImageOps
import os
src = Image.open('assets/icon-only.png').convert('RGB').resize((1024, 1024)); R = 'android/app/src/main/res/'
# アダプティブアイコンは、まわりの3分の1が切り取られる。絵を少し縮め、外側は折り返した絵で埋める
W = 1296; k = int(W * .80); m = (W - k) // 2; s = src.resize((k, k), Image.LANCZOS); big = Image.new('RGB', (W, W))
for x in (-1, 0, 1):
    for y in (-1, 0, 1):
        t = ImageOps.mirror(s) if x else s; big.paste(ImageOps.flip(t) if y else t, (m + x * k, m + y * k))
for d, n in {'mdpi': 48, 'hdpi': 72, 'xhdpi': 96, 'xxhdpi': 144, 'xxxhdpi': 192}.items():
    p = f'{R}mipmap-{d}/'; a = n * 108 // 48; big.resize((a, a), Image.LANCZOS).save(p + 'ic_launcher_background.png'); Image.new('RGBA', (a, a), (0, 0, 0, 0)).save(p + 'ic_launcher_foreground.png')
    for name, r in (('ic_launcher', .2), ('ic_launcher_round', .5)):
        mask = Image.new('L', (n * 4, n * 4), 0); ImageDraw.Draw(mask).rounded_rectangle((0, 0, n * 4 - 1, n * 4 - 1), n * 4 * r, fill=255)
        i = src.resize((n, n), Image.LANCZOS).convert('RGBA'); i.putalpha(mask.resize((n, n), Image.LANCZOS)); i.save(p + name + '.png')
x = '<?xml version="1.0" encoding="utf-8"?>\n<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n    <background android:drawable="@mipmap/ic_launcher_background" />\n    <foreground android:drawable="@mipmap/ic_launcher_foreground" />\n</adaptive-icon>\n'
for n in ('ic_launcher', 'ic_launcher_round'): open(f'{R}mipmap-anydpi-v26/{n}.xml', 'w').write(x)
os.makedirs('docs/store/play', exist_ok=True); src.resize((512, 512), Image.LANCZOS).save('docs/store/play/icon-512.png')
