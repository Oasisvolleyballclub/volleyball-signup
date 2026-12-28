"""Turn a social-game group photo into a 1080x1920 Instagram story,
in a "game night" style: the whole photo, stacked label boxes.

python3 make_story.py PHOTO OUT.jpg "MON 28 DEC" "Next game: Mon 4 Jan, ICS" [--game 41] [--venue "ICS Khalidiya"]
"""
import argparse, os
from PIL import Image, ImageOps, ImageFilter, ImageDraw, ImageFont, ImageEnhance

HERE = os.path.dirname(os.path.abspath(__file__))
W, H = 1080, 1920
NAVY, AQUA, WHITE = (13, 27, 94), (18, 205, 189), (255, 255, 255)

def font(name, size):
    return ImageFont.truetype(os.path.join(HERE, name), size)

def label(d, y, text, f, bg, fg, pad_x=26, pad_y=12):
    """A Before-9-style box: solid block behind one line of text, centred."""
    l, t, r, b = d.textbbox((0, 0), text, font=f)
    w, h = r - l, b - t
    x = (W - w) // 2
    d.rounded_rectangle((x - pad_x, y, x + w + pad_x, y + h + 2 * pad_y), radius=10, fill=bg)
    d.text((x - l, y + pad_y - t), text, font=f, fill=fg)
    return y + h + 2 * pad_y

def shade(canvas, top, bottom):
    """Soft dark fade at the top and bottom so the labels read on any photo."""
    g = Image.new("L", (1, H))
    for y in range(H):
        a = 0
        if y < top: a = int(150 * (1 - y / top))
        if y > H - bottom: a = int(170 * (y - (H - bottom)) / bottom)
        g.putpixel((0, y), a)
    canvas.paste(Image.new("RGB", (W, H), (0, 0, 0)), (0, 0), g.resize((W, H)))

def make(photo, out, date_label, next_label="", game=None, venue=""):
    im = ImageOps.exif_transpose(Image.open(photo)).convert("RGB")
    # whole photo, full width (nobody at the edges gets cut off);
    # a blurred, darker copy fills any space above and below
    bg = ImageOps.fit(im, (W, H)).resize((W // 4, H // 4)).filter(ImageFilter.GaussianBlur(14)).resize((W, H))
    canvas = ImageEnhance.Brightness(bg).enhance(0.55)
    ph = im.resize((W, round(im.height * W / im.width)))
    if ph.height > H:
        ph = ImageOps.fit(ph, (W, H), centering=(0.5, 0.55))
    canvas.paste(ph, (0, (H - ph.height) // 2))
    shade(canvas, 560, 640)
    d = ImageDraw.Draw(canvas)

    logo = Image.open(os.path.join(HERE, "logo-white.png")).convert("RGBA")
    logo = logo.resize((250, round(logo.height * 250 / logo.width)))
    canvas.paste(logo, ((W - logo.width) // 2, 150), logo)

    big, mid = font("BigShoulders-900.ttf", 74), font("BigShoulders-800.ttf", 50)
    y = 150 + logo.height + 30
    y = label(d, y, f"GAME NIGHT {game:03d}" if game else "GAME NIGHT", big, AQUA, NAVY) + 12
    y = label(d, y, "THANK YOU FOR PLAYING.", mid, WHITE, NAVY) + 12
    label(d, y, f"{date_label.upper()}  |  {venue.upper()}" if venue else date_label.upper(), mid, WHITE, NAVY)

    if next_label:
        y = H - 600  # leaves room under it for a link sticker
        y = label(d, y, next_label.upper(), mid, AQUA, NAVY) + 12
        label(d, y, "SIGN UP HERE", font("Schibsted-600.ttf", 36), WHITE, NAVY, pad_y=14)
    canvas.save(out, quality=90)

if __name__ == "__main__":
    a = argparse.ArgumentParser()
    a.add_argument("photo"); a.add_argument("out"); a.add_argument("date_label")
    a.add_argument("next_label", nargs="?", default="")
    a.add_argument("--game", type=int); a.add_argument("--venue", default="")
    o = a.parse_args()
    make(o.photo, o.out, o.date_label, o.next_label, o.game, o.venue)
