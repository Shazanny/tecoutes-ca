"""Génère les images animées du README : la bannière, l'équipe (photos avec casque, notes, styles),
une manche et la rangée des technos.

    pip install fonttools pillow
    python docs/readme/generer_svg.py

- Les photos viennent de GitHub (avatar de chaque compte), réduites et intégrées au SVG : un SVG
  affiché par GitHub ne peut charger ni image ni police externes.
- Le titre est écrit avec la police du jeu (Bungee, licence OFL), convertie en tracés.
- Les artistes les plus présents sont comptés dans data/players/<id>/*.csv.
- Les logos des technos viennent de Simple Icons (licence CC0), version figée dans SIMPLE_ICONS.
- Animations en CSS dans le SVG : elles tournent sur GitHub, et s'arrêtent si le lecteur a demandé
  moins d'animations (prefers-reduced-motion).
"""

from __future__ import annotations

import base64
import collections
import csv
import io
import json
import math
import pathlib
import random
import urllib.parse
import urllib.request
from xml.sax.saxutils import escape

from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
from PIL import Image, ImageFilter

ROOT = pathlib.Path(__file__).resolve().parents[2]
OUT = ROOT / "docs" / "readme"
FONT_URL = "https://github.com/google/fonts/raw/main/ofl/bungee/Bungee-Regular.ttf"
FONT_CACHE = OUT / ".cache" / "Bungee-Regular.ttf"

# Les trois joueurs : couleur du contour (et des notes), tempo du hochement de tête, motif de leur style.
PEOPLE = [
    {
        "id": "lenny",
        "name": "Lenny",
        "github": "lennymgrd",
        "color": "#ef4444",
        "deep": "#991b1b",
        "bpm": 168,
        "motif": "metal",
        "styles": "Metal · rock alternatif",
    },
    {
        "id": "hamza",
        "name": "Hamza",
        "github": "CodeByHaamza",
        "color": "#fbbf24",
        "deep": "#a16207",
        "bpm": 92,
        "motif": "rap",
        "styles": "Rap · pop",
    },
    {
        "id": "shaleena",
        "name": "Shaleena",
        "github": "shalee-pnt",
        "color": "#ff4f8b",
        "deep": "#be185d",
        "bpm": 128,
        "motif": "electro",
        "styles": "Rap FR · indie · électro",
    },
]

FONT_STACK = "'Segoe UI', 'Helvetica Neue', Helvetica, Arial, sans-serif"
BG = "#0c0c0e"
LINE = "#2c2c33"
MUTED = "#a3a3ad"
TEXT = "#f2f2f4"


# ---------------------------------------------------------------------------
# Données


def fetch(url: str) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": "qui-ecoute-ca-readme"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read()


def avatar_data_uri(github: str, size: int = 220) -> str:
    """Photo GitHub du compte, carrée, réduite et en JPEG (quelques dizaines de Ko)."""
    user = json.loads(fetch(f"https://api.github.com/users/{github}"))
    img = Image.open(io.BytesIO(fetch(f"{user['avatar_url']}&s={size * 2}"))).convert("RGB")
    side = min(img.size)
    img = img.crop(((img.width - side) // 2, (img.height - side) // 2, (img.width + side) // 2, (img.height + side) // 2))
    img = img.resize((size, size), Image.LANCZOS)
    buf = io.BytesIO()
    img.save(buf, "JPEG", quality=82, optimize=True, progressive=True)
    return "data:image/jpeg;base64," + base64.b64encode(buf.getvalue()).decode()


def library_stats(person_id: str) -> tuple[int, list[tuple[str, int]]]:
    """Nombre de titres et artistes les plus présents, d'après les CSV du joueur."""
    artists: collections.Counter[str] = collections.Counter()
    seen: set[tuple[str, str]] = set()
    for path in sorted((ROOT / "data" / "players" / person_id).glob("*.csv")):
        text = path.read_text(encoding="utf-8-sig", errors="replace")
        for line in text.splitlines()[1:]:
            row = next(csv.reader([line]), [])
            if len(row) == 1:  # ligne entièrement entre guillemets
                row = next(csv.reader([row[0]]), [])
            if len(row) < 2 or not row[0].strip() or not row[1].strip():
                continue
            key = (row[0].strip().lower(), row[1].strip().lower())
            if key in seen:
                continue
            seen.add(key)
            artists[row[1].strip()] += 1
    return len(seen), artists.most_common(3)


# ---------------------------------------------------------------------------
# Titre en tracés (police Bungee)


def load_font() -> TTFont:
    if not FONT_CACHE.exists():
        FONT_CACHE.parent.mkdir(parents=True, exist_ok=True)
        FONT_CACHE.write_bytes(fetch(FONT_URL))
    return TTFont(str(FONT_CACHE))


def text_path(font: TTFont, text: str, size: float) -> tuple[str, float]:
    """Tracé SVG du texte (origine : ligne de base, à gauche) et sa largeur."""
    glyphs = font.getGlyphSet()
    cmap = font.getBestCmap()
    scale = size / font["head"].unitsPerEm
    pen = SVGPathPen(glyphs)
    x = 0.0
    for ch in text:
        name = cmap.get(ord(ch))
        if name is None:
            continue
        glyphs[name].draw(TransformPen(pen, (scale, 0, 0, -scale, x, 0)))
        x += glyphs[name].width * scale
    return pen.getCommands(), x


# ---------------------------------------------------------------------------
# Formes


NOTE_PATHS = {
    # Croche et double croche, dessinées autour de (0, 0), hauteur ~ 30 px.
    "croche": "M-6 0a7 5.4 -20 1 0 14 0a7 5.4 -20 1 0 -14 0zM6 -1.5V-28c6 2 11 6 10 13 2-5-3-8-7-9V-1.5z",
    "double": "M-14 2a6.4 4.8 -20 1 0 12.8 0a6.4 4.8 -20 1 0 -12.8 0zM12 -2a6.4 4.8 -20 1 0 12.8 0a6.4 4.8 -20 1 0 -12.8 0z"
    "M-3.5 0.5V-24L23 -30V-3.5H20V-21.5L-0.5 -16.5V0.5z",
}


def note(cls: str, kind: str, x: float, y: float, color: str) -> str:
    return f'<g transform="translate({x:.1f} {y:.1f})"><path class="{cls}" d="{NOTE_PATHS[kind]}" fill="{color}"/></g>'


def sparkle(cx: float, cy: float, r: float, color: str, cls: str) -> str:
    k = r * 0.28
    d = f"M{cx} {cy - r}Q{cx + k} {cy - k} {cx + r} {cy}Q{cx + k} {cy + k} {cx} {cy + r}Q{cx - k} {cy + k} {cx - r} {cy}Q{cx - k} {cy - k} {cx} {cy - r}z"
    return f'<path class="{cls}" d="{d}" fill="{color}"/>'


def bolt(x: float, y: float, s: float, color: str, cls: str, flip: bool = False) -> str:
    pts = [(0, 0), (22, 0), (12, 26), (26, 26), (-4, 70), (6, 36), (-8, 36)]
    sx = -1 if flip else 1
    p = " ".join(f"{x + px * s * sx:.1f},{y + py * s:.1f}" for px, py in pts)
    return f'<polygon class="{cls}" points="{p}" fill="{color}" stroke="#000" stroke-width="2" stroke-linejoin="round"/>'


# ---------------------------------------------------------------------------
# Bannière


def banner(font: TTFont) -> str:
    W, H = 1200, 330
    size = 88
    d, width = text_path(font, "QUI ÉCOUTE ÇA ?", size)
    tx, ty = (W - width) / 2, 168
    badge_d, badge_w = text_path(font, "T'ÉCOUTES ÇA ?", 26)
    rnd = random.Random(7)

    # Égaliseur en bas : des barres aux trois couleurs de l'équipe.
    bars = []
    n = 48
    colors = [p["color"] for p in PEOPLE]
    for i in range(n):
        bx = 40 + i * (W - 80) / n
        c = colors[i * 3 // n]
        dur = rnd.uniform(0.7, 1.6)
        delay = -rnd.uniform(0, 1.5)
        bars.append(
            f'<rect class="eq" x="{bx:.1f}" y="{H - 64}" width="{(W - 80) / n - 6:.1f}" height="44" rx="3" fill="{c}" '
            f'style="animation-duration:{dur:.2f}s;animation-delay:{delay:.2f}s"/>'
        )

    # Notes qui montent lentement derrière le titre.
    notes = []
    for i in range(14):
        c = colors[i % 3]
        x = rnd.uniform(60, W - 60)
        y = rnd.uniform(200, 260)
        notes.append(
            f'<g transform="translate({x:.0f} {y:.0f})"><path class="float" d="{NOTE_PATHS["croche" if i % 2 else "double"]}" fill="{c}" '
            f'style="animation-duration:{rnd.uniform(6, 10):.1f}s;animation-delay:{-rnd.uniform(0, 10):.1f}s"/></g>'
        )

    # Rayons qui tournent lentement derrière le titre, comme le compte à rebours du jeu.
    rays = []
    for i in range(24):
        a = math.radians(i * 15)
        a2 = math.radians(i * 15 + 6)
        r = 900
        rays.append(f"M600 160L{600 + r * math.cos(a):.0f} {160 + r * math.sin(a):.0f}L{600 + r * math.cos(a2):.0f} {160 + r * math.sin(a2):.0f}z")

    extrusion = "".join(f'<use href="#ttl" transform="translate({tx:.1f} {ty + k:.1f})" fill="#7f1d1d"/>' for k in range(1, 8))
    return f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" role="img" aria-labelledby="t d">
<title id="t">Qui écoute ça ?</title>
<desc id="d">Le blind test entre potes : un extrait passe, devine dans la playlist de qui il se trouve.</desc>
<defs>
  <radialGradient id="glow" cx="50%" cy="48%" r="55%">
    <stop offset="0" stop-color="#dc2626" stop-opacity=".42"/>
    <stop offset=".55" stop-color="#dc2626" stop-opacity=".08"/>
    <stop offset="1" stop-color="#dc2626" stop-opacity="0"/>
  </radialGradient>
  <clipPath id="card"><rect width="{W}" height="{H}" rx="22"/></clipPath>
  <path id="ttl" d="{d}"/>
</defs>
<style>
  .rays {{ transform-origin: 600px 160px; animation: spin 40s linear infinite; }}
  .eq {{ transform-box: fill-box; transform-origin: bottom; animation: eq 1s ease-in-out infinite alternate; }}
  .float {{ transform-box: fill-box; transform-origin: center; animation: float 8s linear infinite; opacity: 0; }}
  .badge {{ transform-origin: 952px 74px; animation: pulse 1.4s ease-in-out infinite; }}
  .title {{ transform-origin: 600px 140px; animation: beat 0.65s ease-in-out infinite; }}
  @keyframes spin {{ to {{ transform: rotate(360deg); }} }}
  @keyframes eq {{ 0% {{ transform: scaleY(.15); }} 100% {{ transform: scaleY(1); }} }}
  @keyframes float {{ 0% {{ opacity: 0; transform: translateY(0) rotate(-8deg); }} 15% {{ opacity: .55; }}
    85% {{ opacity: .25; }} 100% {{ opacity: 0; transform: translateY(-190px) rotate(14deg); }} }}
  @keyframes pulse {{ 0%, 100% {{ transform: rotate(-7deg) scale(1); }} 50% {{ transform: rotate(-2deg) scale(1.08); }} }}
  @keyframes beat {{ 0%, 100% {{ transform: scale(1); }} 12% {{ transform: scale(1.018); }} }}
  @media (prefers-reduced-motion: reduce) {{ .rays, .eq, .float, .badge, .title {{ animation: none; }} .float {{ opacity: .3; }} }}
</style>
<g clip-path="url(#card)">
  <rect width="{W}" height="{H}" fill="{BG}"/>
  <g class="rays"><path d="{''.join(rays)}" fill="#fff" opacity=".035"/></g>
  <rect width="{W}" height="{H}" fill="url(#glow)"/>
  {''.join(notes)}
  {''.join(bars)}
</g>
<rect x=".5" y=".5" width="{W - 1}" height="{H - 1}" rx="22" fill="none" stroke="{LINE}"/>
<g class="title">
  {extrusion}
  <use href="#ttl" transform="translate({tx:.1f} {ty + 8:.1f})" fill="#000"/>
  <use href="#ttl" transform="translate({tx:.1f} {ty:.1f})" fill="#ef4444" stroke="#000" stroke-width="5" paint-order="stroke" stroke-linejoin="round"/>
</g>
<g class="badge">
  <rect x="{952 - badge_w / 2 - 16:.1f}" y="52" width="{badge_w + 32:.1f}" height="44" rx="9" fill="#f472b6" stroke="#000" stroke-width="3"/>
  <path d="{badge_d}" transform="translate({952 - badge_w / 2:.1f} 86)" fill="#000"/>
</g>
<text x="600" y="222" text-anchor="middle" font-family="{FONT_STACK}" font-size="22" fill="{TEXT}">Un extrait passe. Devine dans la playlist de qui il se trouve.</text>
</svg>
"""


# ---------------------------------------------------------------------------
# Équipe


def headphones(cx: float, cy: float, r: float, color: str) -> str:
    """Casque posé sur la photo : arceau au-dessus, écouteurs sur les côtés."""
    # Arc qui part du haut d'un écouteur, passe au-dessus de la tête et rejoint l'autre.
    half, top_y, apex = r + 6, cy - 30, cy - (r + 26)
    sag = top_y - apex
    radius = (half**2 + sag**2) / (2 * sag)
    band = f"M{cx - half:.1f} {top_y:.1f}A{radius:.1f} {radius:.1f} 0 0 1 {cx + half:.1f} {top_y:.1f}"
    cups = []
    for side in (-1, 1):
        x = cx + side * (r + 6)
        cups.append(
            f'<rect x="{x - 17:.1f}" y="{cy - 32:.1f}" width="34" height="64" rx="15" fill="#151518" stroke="{color}" stroke-width="4"/>'
            f'<rect x="{x - (17 if side > 0 else -9) + (0 if side > 0 else -16):.1f}" y="{cy - 22:.1f}" width="8" height="44" rx="4" fill="{color}" opacity=".85"/>'
        )
    return (
        f'<path d="{band}" fill="none" stroke="#000" stroke-width="15" stroke-linecap="round"/>'
        f'<path d="{band}" fill="none" stroke="{color}" stroke-width="10" stroke-linecap="round"/>'
        f'<path d="{band}" fill="none" stroke="#151518" stroke-width="3" stroke-linecap="round" stroke-dasharray="2 9"/>'
        + "".join(cups)
    )


def motif(p: dict, cx: float, cy: float, rnd: random.Random) -> tuple[str, str]:
    """Éléments du style musical, (derrière la photo, devant la photo)."""
    c, deep = p["color"], p["deep"]
    back, front = [], []
    if p["motif"] == "metal":
        # Baguettes croisées derrière la tête, éclairs qui claquent, médiators qui volent.
        for ang in (-38, 38):
            back.append(
                f'<g transform="rotate({ang} {cx} {cy})"><rect x="{cx - 5}" y="{cy - 168}" width="10" height="250" rx="5" fill="#d6c3a5" stroke="#000" stroke-width="2"/>'
                f'<ellipse cx="{cx}" cy="{cy - 168}" rx="9" ry="13" fill="#e8dcc6" stroke="#000" stroke-width="2"/></g>'
            )
        front.append(bolt(cx - 150, cy - 120, 0.9, c, "flash f1"))
        front.append(bolt(cx + 150, cy - 110, 0.8, c, "flash f2", flip=True))
        for i, (dx, dy) in enumerate([(-165, 40), (150, 55)]):
            x, y = cx + dx, cy + dy
            front.append(
                f'<g transform="translate({x} {y})"><g class="pick k{i}"><path d="M0 -16C12 -16 17 -10 15 -2C13 7 6 15 0 19C-6 15 -13 7 -15 -2C-17 -10 -12 -16 0 -16z" '
                f'fill="{deep}" stroke="{c}" stroke-width="2.5"/><path d="M2 -9L-5 2H0L-2 10L5 -1H0z" fill="#fff"/></g></g>'
            )
    elif p["motif"] == "rap":
        # Vinyle qui tourne derrière la tête, micro, étoiles qui scintillent.
        grooves = "".join(f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="none" stroke="#2a2a30" stroke-width="1.2"/>' for r in range(112, 150, 7))
        back.append(
            f'<g class="vinyl" style="transform-origin:{cx}px {cy}px"><circle cx="{cx}" cy="{cy}" r="152" fill="#111114" stroke="#000" stroke-width="3"/>{grooves}'
            f'<path d="M{cx - 140} {cy - 30}A143 143 0 0 1 {cx - 60} {cy - 130}" fill="none" stroke="#fff" stroke-opacity=".18" stroke-width="7" stroke-linecap="round"/>'
            f'<path d="M{cx + 140} {cy + 30}A143 143 0 0 1 {cx + 60} {cy + 130}" fill="none" stroke="{c}" stroke-opacity=".35" stroke-width="5" stroke-linecap="round"/></g>'
        )
        mx, my = cx + 150, cy + 60
        front.append(
            f'<g class="mic" style="transform-origin:{mx}px {my + 60}px"><rect x="{mx - 7}" y="{my + 8}" width="14" height="62" rx="6" fill="#26262c" stroke="#000" stroke-width="2"/>'
            f'<circle cx="{mx}" cy="{my}" r="20" fill="#3a3a42" stroke="#000" stroke-width="2.5"/>'
            f'<path d="M{mx - 14} {my - 6}H{mx + 14}M{mx - 16} {my + 2}H{mx + 16}M{mx - 13} {my + 10}H{mx + 13}" stroke="#55555f" stroke-width="2"/>'
            f'<rect x="{mx - 11}" y="{my + 14}" width="22" height="7" rx="2" fill="{c}"/></g>'
        )
        for i, (dx, dy, r) in enumerate([(-170, -95, 14), (165, -120, 11), (-150, 70, 9), (-95, -165, 8)]):
            front.append(sparkle(cx + dx, cy + dy, r, c, f"twinkle w{i}"))
    else:
        # Blocs de jeu de rythme qui arrivent, onde sonore, étincelles.
        for i, (dx, dy, col, rot) in enumerate([(-175, -90, c, 0), (165, -105, "#22d3ee", 90), (-160, 75, "#22d3ee", 180), (170, 70, c, 270)]):
            x, y = cx + dx, cy + dy
            front.append(
                f'<g transform="translate({x} {y})"><g class="block b{i}"><rect x="-19" y="-19" width="38" height="38" rx="7" fill="{col}" stroke="#000" stroke-width="2.5"/>'
                f'<path d="M-10 -3L0 -12L10 -3" transform="rotate({rot})" fill="none" stroke="#fff" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/></g></g>'
            )
        pts = []
        for i in range(41):
            x = cx - 120 + i * 6
            pts.append(f"{x},{cy + 146 + 9 * math.sin(i * 0.8) * math.sin(i * 0.15 + 0.5):.1f}")
        back.append(f'<polyline class="wave" style="transform-origin:{cx}px {cy + 146}px" points="{" ".join(pts)}" fill="none" stroke="{c}" stroke-width="3" stroke-linecap="round" opacity=".6"/>')
        for i, (dx, dy, r) in enumerate([(-120, -150, 9), (130, -160, 12), (-195, -10, 8)]):
            front.append(sparkle(cx + dx, cy + dy, r, "#fff", f"twinkle w{i}"))
    return "".join(back), "".join(front)


def team() -> str:
    W, H = 1200, 540
    rnd = random.Random(42)
    cols = [210, 600, 990]
    cy, r = 225, 92
    styles = []
    groups = []
    for i, (p, cx) in enumerate(zip(PEOPLE, cols)):
        c = p["color"]
        count, top = library_stats(p["id"])
        top = top[:2]
        img = avatar_data_uri(p["github"])
        beat = 60 / p["bpm"] * 2  # aller-retour de la tête sur deux temps
        back, front = motif(p, cx, cy, rnd)

        # Notes qui sortent des écouteurs.
        notes = []
        for k in range(6):
            side = -1 if k % 2 == 0 else 1
            x = cx + side * (r + 8)
            y = cy - 10
            cls = f"n{i}{k}"
            dx = side * rnd.uniform(40, 95)
            dur = rnd.uniform(2.4, 3.6)
            styles.append(
                f"@keyframes {cls} {{ 0% {{ opacity: 0; transform: translate(0,0) scale(.5) rotate(0); }} 12% {{ opacity: 1; }}"
                f" 80% {{ opacity: .8; }} 100% {{ opacity: 0; transform: translate({dx:.0f}px,-{rnd.uniform(120, 175):.0f}px) scale(1.15) rotate({side * 25}deg); }} }}"
                f" .{cls} {{ transform-box: fill-box; transform-origin: center; opacity: 0; animation: {cls} {dur:.2f}s ease-out {k * dur / 6:.2f}s infinite; }}"
            )
            notes.append(note(cls, "croche" if k % 3 else "double", x, y, c))

        styles.append(
            f".head{i} {{ transform-origin: {cx}px {cy + 40}px; animation: bob{i} {beat:.3f}s ease-in-out infinite; }}"
            f" @keyframes bob{i} {{ 0%, 100% {{ transform: rotate(-3.5deg); }} 50% {{ transform: rotate(3.5deg) translateY(-3px); }} }}"
        )
        top_line = " · ".join(f"{escape(a)}" + (f" ×{n}" if j == 0 else "") for j, (a, n) in enumerate(top))
        groups.append(
            f"""<g>
  <circle cx="{cx}" cy="{cy}" r="170" fill="{c}" opacity=".07"/>
  {back}
  <g class="head{i}">
    <circle cx="{cx}" cy="{cy}" r="{r + 9}" fill="{c}"/>
    <circle cx="{cx}" cy="{cy}" r="{r + 2}" fill="#000"/>
    <image href="{img}" x="{cx - r}" y="{cy - r}" width="{2 * r}" height="{2 * r}" clip-path="url(#clip{i})" preserveAspectRatio="xMidYMid slice"/>
    {headphones(cx, cy, r, c)}
  </g>
  {''.join(notes)}
  {front}
  <text x="{cx}" y="{cy + 200}" text-anchor="middle" font-family="{FONT_STACK}" font-size="30" font-weight="800" fill="{TEXT}">{escape(p["name"])}</text>
  <text x="{cx}" y="{cy + 226}" text-anchor="middle" font-family="{FONT_STACK}" font-size="16" fill="{c}">@{escape(p["github"])}</text>
  <text x="{cx}" y="{cy + 256}" text-anchor="middle" font-family="{FONT_STACK}" font-size="17" font-weight="600" fill="{TEXT}">{escape(p["styles"])}</text>
  <text x="{cx}" y="{cy + 282}" text-anchor="middle" font-family="{FONT_STACK}" font-size="14" fill="{MUTED}">{f"{count:,}".replace(",", " ")} titres · {top_line}</text>
</g>"""
        )

    clips = "".join(f'<clipPath id="clip{i}"><circle cx="{cx}" cy="{cy}" r="{r}"/></clipPath>' for i, cx in enumerate(cols))
    return f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" role="img" aria-labelledby="t d">
<title id="t">L'équipe : Lenny, Hamza et Shaleena</title>
<desc id="d">Les photos de profil de Lenny, Hamza et Shaleena, chacune avec un casque sur les oreilles. Elles battent la mesure, des notes de leur couleur sortent des écouteurs, entourées des éléments de leur style : éclairs et baguettes de batterie pour le metal de Lenny, vinyle et micro pour le rap de Hamza, blocs de jeu de rythme pour l'électro de Shaleena.</desc>
<defs>{clips}<clipPath id="card"><rect width="{W}" height="{H}" rx="22"/></clipPath></defs>
<style>
  {' '.join(styles)}
  .flash {{ animation: flash 1.1s steps(1) infinite; }} .f2 {{ animation-delay: .55s; }}
  @keyframes flash {{ 0% {{ opacity: 1; }} 8% {{ opacity: .15; }} 14% {{ opacity: 1; }} 55% {{ opacity: .35; }} 62% {{ opacity: 1; }} }}
  .pick {{ animation: pick 2.6s ease-in-out infinite; }} .k1 {{ animation-delay: -1.3s; }}
  @keyframes pick {{ 0%, 100% {{ transform: translateY(0) rotate(-12deg); }} 50% {{ transform: translateY(-14px) rotate(14deg); }} }}
  .vinyl {{ animation: spin 2.4s linear infinite; }}
  @keyframes spin {{ to {{ transform: rotate(360deg); }} }}
  .mic {{ animation: mic 1.3s ease-in-out infinite; }}
  @keyframes mic {{ 0%, 100% {{ transform: rotate(-8deg); }} 50% {{ transform: rotate(8deg); }} }}
  .twinkle {{ transform-box: fill-box; transform-origin: center; animation: twinkle 1.8s ease-in-out infinite; }}
  .w1 {{ animation-delay: -.6s; }} .w2 {{ animation-delay: -1.2s; }} .w3 {{ animation-delay: -.3s; }}
  @keyframes twinkle {{ 0%, 100% {{ transform: scale(.4) rotate(0); opacity: .3; }} 50% {{ transform: scale(1.1) rotate(45deg); opacity: 1; }} }}
  .block {{ animation: block 1.9s cubic-bezier(.5,0,.5,1) infinite; }}
  .b1 {{ animation-delay: -.5s; }} .b2 {{ animation-delay: -1s; }} .b3 {{ animation-delay: -1.4s; }}
  @keyframes block {{ 0% {{ transform: scale(.55); opacity: 0; }} 25% {{ opacity: 1; }} 70% {{ transform: scale(1.05); opacity: 1; }} 85% {{ transform: scale(1.35); opacity: 0; }} 100% {{ transform: scale(.55); opacity: 0; }} }}
  .wave {{ animation: wave .47s ease-in-out infinite alternate; }}
  @keyframes wave {{ from {{ transform: scaleY(.3); }} to {{ transform: scaleY(1.4); }} }}
  @media (prefers-reduced-motion: reduce) {{ * {{ animation: none !important; }} [class^="n"] {{ opacity: .8; }} }}
</style>
<g clip-path="url(#card)"><rect width="{W}" height="{H}" fill="{BG}"/></g>
<rect x=".5" y=".5" width="{W - 1}" height="{H - 1}" rx="22" fill="none" stroke="{LINE}"/>
{''.join(groups)}
</svg>
"""



# ---------------------------------------------------------------------------
# Une manche en animation : la musique joue, chacun pointe quelqu'un, la pochette se défloute.

# (artiste, titre, propriétaires, votes {votant: choix}, phrase, couleur, relief). Les morceaux et
# leurs propriétaires viennent de nos CSV (data/players).
ROUNDS = [
    ("Marilyn Manson", "The Beautiful People", ["lenny"], {"lenny": "lenny", "hamza": "lenny", "shaleena": "lenny"}, "LENNY LE MÉTALLIQUE", "#ef4444", "#7f1d1d"),
    ("Foo Fighters", "The Pretender", ["lenny", "hamza"], {"lenny": "lenny", "hamza": "hamza", "shaleena": "lenny"}, "OUAIS MY G", "#facc15", "#a16207"),
    ("Orelsan", "Paradis", ["shaleena"], {"lenny": "shaleena", "hamza": "shaleena", "shaleena": "shaleena"}, "OBVIOUS", "#4ade80", "#15803d"),
    ("Post Malone & Swae Lee", "Sunflower", ["hamza"], {"lenny": "hamza", "hamza": "hamza", "shaleena": "hamza"}, "SPIDER-HAMZA", "#ef4444", "#1d4ed8"),
    ("Queen", "Bohemian Rhapsody", ["lenny", "hamza"], {"lenny": "lenny", "hamza": "hamza", "shaleena": "lenny"}, "OUAIS MY G", "#facc15", "#a16207"),
    ("Diam's", "Confessions nocturnes", ["hamza"], {"lenny": "shaleena", "hamza": "hamza", "shaleena": "lenny"}, "T'ÉCOUTES ÇA !?", "#f472b6", "#be185d"),
]

# Icône « pointer » de Lucide (licence ISC), le doigt vers le haut, dans un carré de 24 px.
POINTER = [
    "M22 14a8 8 0 0 1-8 8",
    "M18 11v-1a2 2 0 0 0-2-2a2 2 0 0 0-2 2",
    "M14 10V9a2 2 0 0 0-2-2a2 2 0 0 0-2 2v1",
    "M10 9.5V4a2 2 0 0 0-2-2a2 2 0 0 0-2 2v10",
    "M18 11a2 2 0 1 1 4 0v3a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15",
]


def cover_uris(artist: str, title: str, album: str = "") -> tuple[str, str]:
    """Pochette Deezer du morceau : nette (petite) et floutée (encore plus petite). `album` : mot de l'album voulu."""
    q = urllib.parse.quote(f"{artist} {title} {album}".strip())
    data = json.loads(fetch(f"https://api.deezer.com/search?q={q}&limit=25"))
    first_artist = artist.split(" & ")[0].lower()
    hits = [t for t in data.get("data", []) if first_artist in t["artist"]["name"].lower()] or data["data"]
    hit = next((t for t in hits if album.lower() in t["album"]["title"].lower()), hits[0])
    img = Image.open(io.BytesIO(fetch(hit["album"]["cover_medium"]))).convert("RGB")
    out = []
    for size, blur in ((200, 0), (90, 6)):
        im = img.resize((size, size), Image.LANCZOS)
        if blur:
            im = im.filter(ImageFilter.GaussianBlur(blur))
        buf = io.BytesIO()
        im.save(buf, "JPEG", quality=60 if blur else 78, optimize=True)
        out.append("data:image/jpeg;base64," + base64.b64encode(buf.getvalue()).decode())
    return out[0], out[1]


def rounds_svg(font: TTFont) -> str:
    W, H = 1200, 700
    D = 6.0  # durée d'une manche (s)
    T = D * len(ROUNDS)
    ccx, ccy, cs = 600, 300, 210  # centre et taille de la pochette
    r = 62
    pos = {"lenny": (290, 235), "hamza": (910, 235), "shaleena": (600, 575)}
    PHRASE_Y = 78  # la phrase de fin de manche, au-dessus de la pochette
    person = {p["id"]: p for p in PEOPLE}
    css: list[str] = []
    phrase_defs: list[str] = []  # tracés des phrases, définis une fois et réutilisés (relief, contour)

    def kf(name: str, i: int, steps: list[tuple[float, str]], extra: str = "") -> str:
        """Images clés d'un élément de la manche i, sur la boucle complète de toutes les manches."""
        start = i * D
        frames = [] if start == 0 else [f"0% {{ {steps[0][1]} }}"]
        frames += [f"{(start + t) / T * 100:.3f}% {{ {decl} }}" for t, decl in steps]
        if start + steps[-1][0] < T:
            frames.append(f"100% {{ {steps[-1][1]} }}")
        css.append(f"@keyframes {name} {{ {' '.join(frames)} }} .{name} {{ animation: {name} {T:.1f}s linear infinite; {extra} }}")
        return name

    hidden, shown = "opacity: 0", "opacity: 1"
    pop = "transform-box: fill-box; transform-origin: center;"

    # Les trois joueurs, toujours là, qui battent la mesure.
    people_svg = []
    for i, p in enumerate(PEOPLE):
        x, y = pos[p["id"]]
        img = avatar_data_uri(p["github"], 140)
        css.append(
            f".bob{i} {{ transform-origin: {x}px {y + 30}px; animation: bob{i} {60 / p['bpm'] * 2:.3f}s ease-in-out infinite; }}"
            f" @keyframes bob{i} {{ 0%, 100% {{ transform: rotate(-3deg); }} 50% {{ transform: rotate(3deg) translateY(-2px); }} }}"
        )
        people_svg.append(
            f'<clipPath id="rc{i}"><circle cx="{x}" cy="{y}" r="{r}"/></clipPath>'
            f'<g class="bob{i}"><circle cx="{x}" cy="{y}" r="{r + 7}" fill="{p["color"]}"/><circle cx="{x}" cy="{y}" r="{r + 1.5}" fill="#000"/>'
            f'<image href="{img}" x="{x - r}" y="{y - r}" width="{2 * r}" height="{2 * r}" clip-path="url(#rc{i})"/>'
            f"{headphones(x, y, r, p['color'])}</g>"
            f'<text x="{x}" y="{y + r + 34}" text-anchor="middle" font-family="{FONT_STACK}" font-size="22" font-weight="800" fill="{TEXT}">{escape(p["name"])}</text>'
        )

    icon = "".join(f'<path d="{d}"/>' for d in POINTER)
    rounds_out = []
    for i, (artist, title, owners, votes, phrase, color, depth) in enumerate(ROUNDS):
        sharp, blurred = cover_uris(artist, title, "Spider" if title == "Sunflower" else "")
        g = []
        behind: list[str] = []  # traits de vote, dessinés sous la pochette
        x0, y0 = ccx - cs / 2, ccy - cs / 2

        # Pochette floutée pendant l'écoute, nette à la révélation.
        sh = kf(f"sh{i}", i, [(0, hidden), (3.8, hidden), (4.15, shown), (6.0, shown)])
        g.append(
            f'<clipPath id="cv{i}"><rect x="{x0}" y="{y0}" width="{cs}" height="{cs}" rx="16"/></clipPath>'
            f'<g clip-path="url(#cv{i})"><image href="{blurred}" x="{x0 - 20}" y="{y0 - 20}" width="{cs + 40}" height="{cs + 40}" preserveAspectRatio="none"/>'
            f'<rect x="{x0}" y="{y0}" width="{cs}" height="{cs}" fill="#000" opacity=".25"/>'
            f'<image class="{sh}" href="{sharp}" x="{x0}" y="{y0}" width="{cs}" height="{cs}"/></g>'
            f'<rect x="{x0}" y="{y0}" width="{cs}" height="{cs}" rx="16" fill="none" stroke="{LINE}" stroke-width="2"/>'
        )

        # Pendant l'écoute : « ? », barre de progression, question.
        q_cls = kf(f"q{i}", i, [(0, shown), (3.7, shown), (3.9, hidden), (6.0, hidden)])
        pg_cls = kf(
            f"pg{i}",
            i,
            [(0, "transform: scaleX(0)"), (0.3, "transform: scaleX(0)"), (2.9, "transform: scaleX(1)"), (6.0, "transform: scaleX(1)")],
            "transform-box: fill-box; transform-origin: left;",
        )
        g.append(
            f'<g class="{q_cls}"><text x="{ccx}" y="{ccy + 32}" text-anchor="middle" font-family="{FONT_STACK}" font-size="96" font-weight="900" fill="#fff" opacity=".85">?</text>'
            f'<rect x="{ccx - 100}" y="{ccy + cs / 2 + 22}" width="200" height="6" rx="3" fill="#2c2c33"/>'
            f'<rect class="{pg_cls}" x="{ccx - 100}" y="{ccy + cs / 2 + 22}" width="200" height="6" rx="3" fill="#dc2626"/>'
            f'<text x="{ccx}" y="{ccy + cs / 2 + 54}" text-anchor="middle" font-family="{FONT_STACK}" font-size="17" fill="{MUTED}">À qui est ce morceau ?</text>'
            + "".join(
                note(f"mn{j}", "croche" if j % 2 else "double", ccx + dx, ccy + dy, PEOPLE[j % 3]["color"])
                for j, (dx, dy) in enumerate([(-120, -40), (118, -70), (-125, 60), (122, 40), (-60, -118), (70, -115)])
            )
            + "</g>"
        )

        # Votes : chaque joueur pointe quelqu'un du doigt (ou lui-même).
        for k, (voter, target) in enumerate(votes.items()):
            vx, vy = pos[voter]
            p = person[voter]
            aim = (ccx, ccy) if voter == target else pos[target]
            ux, uy = aim[0] - vx, aim[1] - vy
            n = math.hypot(ux, uy)
            ux, uy = ux / n, uy / n
            if voter == target and abs(uy) > abs(ux):
                # Sous la pochette, la main irait sur le titre : on la tourne sur le côté.
                a = math.radians(70)
                ux, uy = ux * math.cos(a) - uy * math.sin(a), ux * math.sin(a) + uy * math.cos(a)
            bx, by = vx + ux * (r + 36), vy + uy * (r + 36)
            # Le doigt vers la cible ; vers soi-même, il revient vers le joueur.
            ang = math.degrees(math.atan2(uy, ux)) + 90 + (180 if voter == target else 0)
            t0 = 2.95 + k * 0.22
            hand = kf(
                f"h{i}{k}",
                i,
                [(0, f"{hidden}; transform: scale(0)"), (t0, f"{hidden}; transform: scale(0)"), (t0 + 0.2, f"{shown}; transform: scale(1.2)"),
                 (t0 + 0.3, f"{shown}; transform: scale(1)"), (5.7, f"{shown}; transform: scale(1)"), (6.0, f"{hidden}; transform: scale(1)")],
                pop,
            )
            line = ""
            if voter != target:
                tx, ty = pos[target][0] - ux * (r + 14), pos[target][1] - uy * (r + 14)
                sx, sy = bx + ux * 26, by + uy * 26
                length = math.hypot(tx - sx, ty - sy)
                ln = kf(
                    f"l{i}{k}",
                    i,
                    [(0, f"opacity: 0; stroke-dashoffset: {length:.0f}"), (t0 + 0.1, f"opacity: 0; stroke-dashoffset: {length:.0f}"),
                     (t0 + 0.15, f"opacity: .75; stroke-dashoffset: {length * 0.85:.0f}"), (t0 + 0.45, "opacity: .75; stroke-dashoffset: 0"),
                     (5.7, "opacity: .75; stroke-dashoffset: 0"), (6.0, f"opacity: 0; stroke-dashoffset: {length:.0f}")],
                )
                line = (
                    f'<line class="{ln}" x1="{sx:.1f}" y1="{sy:.1f}" x2="{tx:.1f}" y2="{ty:.1f}" stroke="{p["color"]}" stroke-width="4" '
                    f'stroke-linecap="round" stroke-dasharray="{length:.0f}"/>'
                )
            me = (
                f'<text x="{ux * 44:.1f}" y="{uy * 44 + 5:.1f}" text-anchor="middle" font-family="{FONT_STACK}" font-size="15" font-weight="800" fill="#fff">moi !</text>'
                if voter == target
                else ""
            )
            behind.append(line)
            g.append(
                f'<g transform="translate({bx:.1f} {by:.1f})"><g class="{hand}">'
                f'<circle r="23" fill="{p["color"]}" stroke="#000" stroke-width="3"/>'
                f'<g transform="rotate({ang:.1f}) translate(-15.6 -15.6) scale(1.3)" fill="none" stroke="#fff" stroke-width="2.3" '
                f'stroke-linecap="round" stroke-linejoin="round">{icon}</g>{me}</g></g>'
            )

        # Révélation : contour des propriétaires, titre et artiste.
        for owner in owners:
            ox, oy = pos[owner]
            ring = kf(f"o{i}{owner[0]}", i, [(0, hidden), (3.85, hidden), (4.15, shown), (5.7, shown), (6.0, hidden)])
            oc = person[owner]["color"]
            g.append(
                f'<g class="{ring}"><circle cx="{ox}" cy="{oy}" r="{r + 20}" fill="none" stroke="{oc}" stroke-width="5"/>'
                f'<circle class="ping" cx="{ox}" cy="{oy}" r="{r + 20}" fill="none" stroke="{oc}" stroke-width="3"/></g>'
            )
        names = " et ".join(person[o]["name"] for o in owners)
        info = kf(f"t{i}", i, [(0, hidden), (3.95, hidden), (4.25, shown), (5.7, shown), (6.0, hidden)])
        g.append(
            f'<g class="{info}"><text x="{ccx}" y="{ccy + cs / 2 + 36}" text-anchor="middle" font-family="{FONT_STACK}" font-size="24" font-weight="800" fill="{TEXT}">{escape(title)}</text>'
            f'<text x="{ccx}" y="{ccy + cs / 2 + 62}" text-anchor="middle" font-family="{FONT_STACK}" font-size="17" fill="{MUTED}">{escape(artist)} · dans la playlist de '
            f'<tspan fill="{TEXT}" font-weight="700">{escape(names)}</tspan></text></g>'
        )

        # La phrase de fin de manche, qui claque au centre.
        size = 66.0
        d, w = text_path(font, phrase, size)
        if w > 860:
            size *= 860 / w
            d, w = text_path(font, phrase, size)
        ph = kf(
            f"ph{i}",
            i,
            [(0, f"{hidden}; transform: scale(2.6) rotate(-10deg)"), (4.3, f"{hidden}; transform: scale(2.6) rotate(-10deg)"),
             (4.5, f"{shown}; transform: scale(.94) rotate(-2deg)"), (4.62, f"{shown}; transform: scale(1) rotate(-3deg)"),
             (5.65, f"{shown}; transform: scale(1.04) rotate(-3deg)"), (5.85, f"{hidden}; transform: scale(.8) rotate(-3deg)"),
             (6.0, f"{hidden}; transform: scale(.8) rotate(-3deg)")],
            f"transform-origin: {ccx}px {PHRASE_Y}px;",
        )
        tx, ty = ccx - w / 2, PHRASE_Y + size * 0.36
        g.append(
            f'<g class="{ph}"><ellipse cx="{ccx}" cy="{PHRASE_Y}" rx="{w / 2 + 60:.0f}" ry="{size * 0.9:.0f}" fill="url(#halo)"/>'
            + "".join(f'<use href="#pp{i}" transform="translate({tx:.1f} {ty + k:.1f})" fill="{depth}"/>' for k in (2, 4, 6))
            + f'<use href="#pp{i}" transform="translate({tx:.1f} {ty + 8:.1f})" fill="#000"/>'
            + f'<use href="#pp{i}" transform="translate({tx:.1f} {ty:.1f})" fill="{color}" stroke="#000" stroke-width="4" paint-order="stroke" stroke-linejoin="round"/></g>'
        )
        phrase_defs.append(f'<path id="pp{i}" d="{d}"/>')

        rd = kf(f"rd{i}", i, [(0, hidden), (0.3, shown), (5.75, shown), (6.0, hidden)])
        label = (
            f'<text x="{ccx}" y="{ccy - cs / 2 - 22}" text-anchor="middle" font-family="{FONT_STACK}" font-size="15" font-weight="700" '
            f'letter-spacing="4" fill="{MUTED}">MANCHE {i + 1} SUR {len(ROUNDS)}</text>'
        )
        rounds_out.append(f'<g class="{rd}">{label}{"".join(behind)}{"".join(g)}</g>')

    for j in range(6):
        drift = (-1 if j % 2 == 0 else 1) * (30 + 6 * j)
        css.append(
            f"@keyframes mn{j} {{ 0% {{ opacity: 0; transform: translate(0, 0) scale(.6) rotate(0); }} 20% {{ opacity: 1; }} "
            f"100% {{ opacity: 0; transform: translate({drift}px, -70px) scale(1.1) rotate({drift // 2}deg); }} }} "
            f".mn{j} {{ transform-box: fill-box; transform-origin: center; animation: mn{j} {1.5 + 0.17 * j:.2f}s ease-out {-0.3 * j:.1f}s infinite; }}"
        )
    css.append(".ping { transform-box: fill-box; transform-origin: center; animation: ping 1s ease-out infinite; }")
    css.append("@keyframes ping { 0% { transform: scale(1); opacity: .9; } 100% { transform: scale(1.35); opacity: 0; } }")
    others = " ".join(f".rd{i} {{ display: none; }}" for i in range(1, len(ROUNDS)))
    css.append(f"@media (prefers-reduced-motion: reduce) {{ * {{ animation: none !important; }} {others} .q0 {{ opacity: 0; }} }}")

    return f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" role="img" aria-labelledby="t d">
<title id="t">Une partie de Qui écoute ça ?</title>
<desc id="d">Six manches en boucle. Une pochette floutée au centre, la musique joue, puis Lenny, Hamza et Shaleena pointent du doigt celui ou celle à qui le morceau appartient selon eux. La pochette se défloute et une phrase tombe : « Lenny le métallique » pour Marilyn Manson, « Ouais my G » pour The Pretender et Bohemian Rhapsody qu'ont Lenny et Hamza, « Obvious » pour Orelsan chez Shaleena, « Spider-Hamza » pour Sunflower, et « T'écoutes ça !? » pour Confessions nocturnes de Diam's, dans la playlist de Hamza.</desc>
<defs>{''.join(phrase_defs)}<radialGradient id="halo"><stop offset="0" stop-color="#000" stop-opacity=".85"/><stop offset=".7" stop-color="#000" stop-opacity=".55"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
<radialGradient id="spot" cx="50%" cy="42%" r="50%"><stop offset="0" stop-color="#dc2626" stop-opacity=".22"/><stop offset="1" stop-color="#dc2626" stop-opacity="0"/></radialGradient>
<clipPath id="card2"><rect width="{W}" height="{H}" rx="22"/></clipPath></defs>
<style>{' '.join(css)}</style>
<g clip-path="url(#card2)"><rect width="{W}" height="{H}" fill="{BG}"/><rect width="{W}" height="{H}" fill="url(#spot)"/></g>
<rect x=".5" y=".5" width="{W - 1}" height="{H - 1}" rx="22" fill="none" stroke="{LINE}"/>
{''.join(people_svg)}
{''.join(rounds_out)}
</svg>
"""

# ---------------------------------------------------------------------------
# Technos : une tuile par outil, qui saute à tour de rôle comme sur un égaliseur.

SIMPLE_ICONS = "https://cdn.jsdelivr.net/npm/simple-icons@16.35.0/icons/{}.svg"

# (logo Simple Icons, nom, à quoi ça sert dans le jeu, couleur). Les couleurs des marques trop sombres
# sur fond noir (Next.js, SQLite, ESLint) sont éclaircies.
TECHS = [
    ("nextdotjs", "Next.js 16", "le site et l'API", "#ffffff"),
    ("react", "React 19", "l'interface", "#61dafb"),
    ("typescript", "TypeScript", "typé strict", "#3178c6"),
    ("tailwindcss", "Tailwind 4", "le style", "#06b6d4"),
    ("nodedotjs", "Node.js 22+", "le serveur", "#5fa04e"),
    ("sqlite", "SQLite", "la base locale", "#44a8e0"),
    ("supabase", "Supabase", "en ligne, en option", "#3fcf8e"),
    ("deezer", "Deezer", "les extraits", "#a238ff"),
    ("lucide", "Lucide", "les icônes", "#f56565"),
    ("eslint", "ESLint 9", "la relecture", "#8080f2"),
]


def icon_path(slug: str) -> str:
    """Tracé du logo (carré de 24 px) tiré du SVG de Simple Icons."""
    svg = fetch(SIMPLE_ICONS.format(slug)).decode("utf-8")
    start = svg.index(' d="') + 4
    return svg[start : svg.index('"', start)]


def techs_svg() -> str:
    W, H = 1200, 214
    slot = (W - 80) / len(TECHS)
    tile = 84
    beat = 0.13  # décalage entre deux tuiles, en secondes
    cycle = 2.6
    colors = [p["color"] for p in PEOPLE]
    tiles = []
    for i, (slug, name, role, color) in enumerate(TECHS):
        cx = 40 + slot * (i + 0.5)
        x, y = cx - tile / 2, 60
        delay = f"animation-delay:{i * beat:.2f}s"
        scale = 46 / 24
        tiles.append(f"""<g>
  <g transform="translate({cx:.1f} 44)"><path class="pop" d="{NOTE_PATHS["croche" if i % 2 else "double"]}" fill="{colors[i % 3]}" style="{delay}"/></g>
  <g class="hop" style="{delay}">
    <rect x="{x:.1f}" y="{y}" width="{tile}" height="{tile}" rx="20" fill="#16161a" stroke="{LINE}" stroke-width="2"/>
    <rect class="lit" x="{x:.1f}" y="{y}" width="{tile}" height="{tile}" rx="20" fill="{color}" fill-opacity=".1" stroke="{color}" stroke-width="2.5" style="{delay}"/>
    <path d="{icon_path(slug)}" transform="translate({cx - 23:.1f} {y + tile / 2 - 23:.1f}) scale({scale:.4f})" fill="{color}"/>
  </g>
  <text x="{cx:.1f}" y="{y + tile + 28}" text-anchor="middle" font-family="{FONT_STACK}" font-size="15" font-weight="700" fill="{TEXT}">{escape(name)}</text>
  <text x="{cx:.1f}" y="{y + tile + 48}" text-anchor="middle" font-family="{FONT_STACK}" font-size="12.5" fill="{MUTED}">{escape(role)}</text>
</g>""")
    names = ", ".join(f"{name} ({role})" for _, name, role, _ in TECHS)
    return f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" role="img" aria-labelledby="t d">
<title id="t">Les technos du jeu</title>
<desc id="d">{escape(names)}.</desc>
<style>
  .hop {{ transform-box: fill-box; transform-origin: center bottom; animation: hop {cycle}s ease-out infinite; }}
  .lit {{ opacity: 0; animation: lit {cycle}s ease-out infinite; }}
  .pop {{ transform-box: fill-box; transform-origin: center; opacity: 0; animation: pop {cycle}s ease-out infinite; }}
  @keyframes hop {{ 0%, 22%, 100% {{ transform: none; }} 7% {{ transform: translateY(-9px) scale(1.05); }} 14% {{ transform: translateY(1px) scale(.99); }} }}
  @keyframes lit {{ 0%, 30%, 100% {{ opacity: 0; }} 6% {{ opacity: 1; }} }}
  @keyframes pop {{ 0% {{ opacity: 0; transform: translateY(8px) scale(.6) rotate(-10deg); }} 6% {{ opacity: 1; }}
    30% {{ opacity: 0; transform: translateY(-14px) scale(1) rotate(12deg); }} 100% {{ opacity: 0; }} }}
  @media (prefers-reduced-motion: reduce) {{ .hop, .lit, .pop {{ animation: none; }} }}
</style>
<rect width="{W}" height="{H}" rx="22" fill="{BG}"/>
<rect x=".5" y=".5" width="{W - 1}" height="{H - 1}" rx="22" fill="none" stroke="{LINE}"/>
{''.join(tiles)}
</svg>
"""


def main() -> None:
    font = load_font()
    (OUT / "banniere.svg").write_text(banner(font), encoding="utf-8")
    (OUT / "equipe.svg").write_text(team(), encoding="utf-8")
    (OUT / "manche.svg").write_text(rounds_svg(font), encoding="utf-8")
    (OUT / "technos.svg").write_text(techs_svg(), encoding="utf-8")
    for name in ("banniere.svg", "equipe.svg", "manche.svg", "technos.svg"):
        print(f"{name} : {(OUT / name).stat().st_size // 1024} Ko")


if __name__ == "__main__":
    main()
