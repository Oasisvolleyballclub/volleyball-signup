"""Turn a social-game group photo into a 1080x1920 Instagram story.

python3 make_story.py PHOTO OUT.jpg "MON 28 DEC" "Next game: Fri 1 Jan, Raha"
"""
import os, sys
from PIL import Image, ImageOps, ImageFilter, ImageDraw, ImageFont, ImageEnhance

HERE = os.path.dirname(os.path.abspath(__file__))
W, H = 1080, 1920
NAVY, AQUA = (13, 27, 94), (18, 205, 189)

def font(name, size):
    return ImageFont.truetype(os.path.join(HERE, name), size)

def centered(d, y, text, f, fill):
    w = d.textlength(text, font=f)
    d.text(((W - w) / 2, y), text, font=f, fill=fill)

def make(photo, out, date_label, next_label):
    im = ImageOps.exif_transpose(Image.open(photo)).convert("RGB")
    # background: the photo, cover-cropped, blurred and darkened
    bg = ImageOps.fit(im, (W, H))
    bg = bg.resize((W // 4, H // 4)).filter(ImageFilter.GaussianBlur(12)).resize((W, H))
    bg = ImageEnhance.Brightness(bg).enhance(0.45)
    canvas = bg
    # the photo itself, as big as fits under the header
    scale = min(W / im.width, 800 / im.height)
    ph = im.resize((round(im.width * scale), round(im.height * scale)))
    top = 600
    canvas.paste(ph, ((W - ph.width) // 2, top))
    d = ImageDraw.Draw(canvas)
    # header (kept below Instagram's top bar)
    logo = Image.open(os.path.join(HERE, "logo-white.png")).convert("RGBA")
    logo = logo.resize((170, round(logo.height * 170 / logo.width)))
    canvas.paste(logo, ((W - logo.width) // 2, 200), logo)
    centered(d, 335, "SOCIAL GAME", font("Schibsted-600.ttf", 38), AQUA)
    centered(d, 385, date_label.upper(), font("BigShoulders-900.ttf", 120), "white")
    # footer
    y = top + ph.height + 50
    centered(d, y, "THANK YOU FOR PLAYING", font("BigShoulders-800.ttf", 78), "white")
    if next_label:
        centered(d, y + 105, next_label, font("Schibsted-600.ttf", 40), AQUA)
        centered(d, y + 165, "Sign up: link in bio", font("Schibsted-600.ttf", 36), (225, 228, 240))
    canvas.save(out, quality=90)

if __name__ == "__main__":
    make(sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4] if len(sys.argv) > 4 else "")
