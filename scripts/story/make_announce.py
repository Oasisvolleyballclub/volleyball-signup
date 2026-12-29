"""Game announcement (sign-ups open) in the same game night style.

python3 make_announce.py PHOTO OUT.jpg --game 42 --date "MON 4 JAN" --venue "ICS Khalidiya" \
    --time "8:00-10:00 PM" --spots 18 [--price 35] [--size story|post]
story = 1080x1920, post = 1080x1350 (Instagram portrait feed post).
"""
import argparse, os
from PIL import Image, ImageOps, ImageFilter, ImageDraw, ImageEnhance
import make_story as ms

def make(photo, out, game, date, venue, time, spots, price=35, size="story"):
    W, H = 1080, (1920 if size == "story" else 1350)
    ms.W, ms.H = W, H                      # label() and shade() use these
    im = ImageOps.exif_transpose(Image.open(photo)).convert("RGB")
    bg = ImageOps.fit(im, (W, H)).resize((W // 4, H // 4)).filter(ImageFilter.GaussianBlur(14)).resize((W, H))
    canvas = ImageEnhance.Brightness(bg).enhance(0.55)
    ph = im.resize((W, round(im.height * W / im.width)))
    if ph.height > H:
        ph = ImageOps.fit(ph, (W, H), centering=(0.5, 0.55))
    canvas.paste(ph, (0, (H - ph.height) // 2))
    ms.shade(canvas, int(H * 0.32), int(H * 0.36))
    d = ImageDraw.Draw(canvas)

    top = 150 if size == "story" else 60
    logo = Image.open(os.path.join(ms.HERE, "logo-white.png")).convert("RGBA")
    lw = 250 if size == "story" else 190
    logo = logo.resize((lw, round(logo.height * lw / logo.width)))
    canvas.paste(logo, ((W - logo.width) // 2, top), logo)

    big, mid = ms.font("BigShoulders-900.ttf", 74), ms.font("BigShoulders-800.ttf", 50)
    y = top + logo.height + 30
    y = ms.label(d, y, f"GAME NIGHT {game:03d}", big, ms.AQUA, ms.NAVY) + 12
    y = ms.label(d, y, "SIGN-UPS ARE OPEN.", mid, ms.WHITE, ms.NAVY) + 12
    ms.label(d, y, f"{date.upper()}  |  {venue.upper()}", mid, ms.WHITE, ms.NAVY)

    small = ms.font("Schibsted-600.ttf", 36)
    y = H - (600 if size == "story" else 330)
    y = ms.label(d, y, f"{time.upper()}  ·  {price} AED  ·  {spots} SPOTS", mid, ms.AQUA, ms.NAVY) + 12
    ms.label(d, y, "SIGN UP HERE" if size == "story" else "SIGN UP: LINK IN BIO", small, ms.WHITE, ms.NAVY, pad_y=14)
    canvas.save(out, quality=90)

if __name__ == "__main__":
    a = argparse.ArgumentParser()
    a.add_argument("photo"); a.add_argument("out")
    a.add_argument("--game", type=int, required=True); a.add_argument("--date", required=True)
    a.add_argument("--venue", required=True); a.add_argument("--time", required=True)
    a.add_argument("--spots", type=int, required=True); a.add_argument("--price", type=int, default=35)
    a.add_argument("--size", default="story", choices=["story", "post"])
    o = a.parse_args()
    make(o.photo, o.out, o.game, o.date, o.venue, o.time, o.spots, o.price, o.size)
