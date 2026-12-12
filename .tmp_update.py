"""Update all Death & Plays files after the wing change."""
import re
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.varLib.instancer import instantiateVariableFont

BASE = r"C:/Users/Atomikray/Desktop/React/Marvel/Marvel-api/brand/death-and-plays"
FONT = r"C:/Users/Atomikray/AppData/Local/Temp/fonts/cinzel-700.woff2"
GOLD, DARKBONE, IVORY, INK = "#e5b567", "#a9742c", "#f8fafc", "#0b0f16"

src = open(BASE + "/death-and-plays-symbol-gold.svg", encoding="utf-8").read()
inner = re.search(r"<g>\n(.*)\n  </g>", src, re.S).group(1)


def mono(color, name, title):
    body = inner.replace(GOLD, color).replace(DARKBONE, color)
    open(f"{BASE}/{name}.svg", "w", encoding="utf-8").write(
        f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256" role="img" aria-labelledby="{name}-title">
  <title id="{name}-title">{title}</title>
  <g>
{body}
  </g>
</svg>
''')


mono(INK, "death-and-plays-symbol-black", "Death &amp; Plays — símbolo negro")
mono(IVORY, "death-and-plays-symbol-white", "Death &amp; Plays — símbolo blanco")

icon_body = inner.replace('<g transform="translate(256 0) scale(-1 1)">', '<g transform="translate(256 0) scale(-1 1)">')
open(BASE + "/death-and-plays-icon.svg", "w", encoding="utf-8").write(
    f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512" role="img" aria-labelledby="icon-title">
  <title id="icon-title">Death &amp; Plays — ícono de app</title>
  <rect width="512" height="512" rx="112" fill="#11151f"/>
  <g transform="translate(64 64) scale(1.5)">
{icon_body}
  </g>
</svg>
''')

font = TTFont(FONT)
if "fvar" in font:
    font = instantiateVariableFont(font, {"wght": 700})
upem = font["head"].unitsPerEm
cap = font["OS/2"].sCapHeight
cmap = font.getBestCmap()
glyphs = font.getGlyphSet()
adv = font["hmtx"]
WORD = "DEATH & PLAYS"
TRACK = 0.07 * upem


def outline(ch):
    name = cmap[ord(ch)]
    pen = SVGPathPen(glyphs, ntos=lambda v: f"{v:.1f}")
    glyphs[name].draw(pen)
    return pen.getCommands(), adv[name][0]


def word_width(s, amp):
    total = sum(adv[cmap[ord(c)]][0] * (amp if c == "&" else 1) for c in WORD)
    return (total + TRACK * (len(WORD) - 1)) * s


def glyphs_svg(tx, baseline, s, amp):
    parts, x = [], 0.0
    for ch in WORD:
        if ch == " ":
            x += adv[cmap[ord(" ")]][0] + TRACK
            continue
        d, width = outline(ch)
        if ch == "&":
            s2 = s * amp
            y = baseline + (s2 - s) * 352
            parts.append(f'<g transform="translate({tx + x * s:.1f} {y:.1f}) scale({s2:.4f} -{s2:.4f})"><path fill="{GOLD}" d="{d}"/></g>')
            x += width * amp + TRACK
        else:
            parts.append(f'<g transform="translate({tx + x * s:.1f} {baseline}) scale({s:.4f} -{s:.4f})"><path fill="{IVORY}" d="{d}"/></g>')
            x += width + TRACK
    return parts


cap_px, pad, scale, gap, amp = 84, 24, 0.62, 44, 1.14
s = cap_px / cap
vw = pad + 256 * scale + gap + word_width(s, amp) + pad
parts = [f'<g transform="translate({pad} {(256 - 256 * scale) / 2:.1f}) scale({scale})">\n{inner}\n</g>']
parts += glyphs_svg(pad + 256 * scale + gap, 167, s, amp)
open(BASE + "/death-and-plays-lockup.svg", "w", encoding="utf-8").write(
    f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {vw:.0f} 256" width="{vw:.0f}" height="256" role="img" aria-labelledby="lockup-title">
  <title id="lockup-title">Death &amp; Plays — lockup horizontal</title>
{chr(10).join(parts)}
</svg>
''')

cap2, pad2, sym2, amp2 = 58, 34, 132, 1.14
s2 = cap2 / cap
vw2 = word_width(s2, amp2) + pad2 * 2
vh2 = pad2 * 2 + sym2 + 46 + cap2
parts2 = [f'<g transform="translate({(vw2 - sym2) / 2:.1f} {pad2}) scale({sym2 / 256:.4f})">\n{inner}\n</g>']
parts2 += glyphs_svg(pad2, pad2 + sym2 + 46 + cap2, s2, amp2)
open(BASE + "/death-and-plays-lockup-stacked.svg", "w", encoding="utf-8").write(
    f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {vw2:.0f} {vh2:.0f}" width="{vw2:.0f}" height="{vh2:.0f}" role="img" aria-labelledby="stacked-title">
  <title id="stacked-title">Death &amp; Plays — lockup vertical</title>
{chr(10).join(parts2)}
</svg>
''')
print("ok")
