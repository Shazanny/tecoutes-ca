"""Images animées de la partie Documentation du README (docs/readme/doc/) et logo de l'orga (docs/readme/logo/).

    pip install fonttools pillow
    python docs/readme/generer_doc.py
    python docs/readme/generer_doc.py --png     # + logo en PNG 512 px pour l'avatar GitHub (Playwright)

Même principe que generer_svg.py, dont il reprend les couleurs et les outils : des SVG autonomes (GitHub
n'y charge ni image ni police externe), animés en CSS, figés sur leur état final si le lecteur demande
moins d'animations. Icônes : Lucide (licence ISC) et Simple Icons (CC0), versions figées, intégrées en
tracés. Logo : police Fredoka (OFL), convertie en tracés.
"""

from __future__ import annotations

import functools
import math
import pathlib
import re
import sys
from xml.sax.saxutils import escape

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import generer_svg as g  # noqa: E402

from fontTools.ttLib import TTFont  # noqa: E402
from fontTools.varLib import instancer  # noqa: E402

DOC = g.OUT / "doc"
LOGO = g.OUT / "logo"
LUCIDE = "https://cdn.jsdelivr.net/npm/lucide-static@1.64.0/icons/{}.svg"
FREDOKA_URL = "https://github.com/google/fonts/raw/main/ofl/fredoka/Fredoka%5Bwdth,wght%5D.ttf"
FREDOKA_CACHE = g.OUT / ".cache" / "Fredoka.ttf"

COLORS = {p["id"]: p["color"] for p in g.PEOPLE}
RED, BLUE, PINK = COLORS["lenny"], COLORS["hamza"], COLORS["shaleena"]
CYAN, VIOLET, GREEN, YELLOW = "#22d3ee", "#a78bfa", "#4ade80", "#fbbf24"
CARD = "#16161a"
MONO = "'Cascadia Code', Consolas, 'SF Mono', Menlo, monospace"

# ---------------------------------------------------------------------------
# Outils


@functools.cache
def lucide(name: str) -> str:
    """Contenu (tracés) d'une icône Lucide, dans un carré de 24 px."""
    svg = re.sub(r"<!--.*?-->", "", g.fetch(LUCIDE.format(name)).decode("utf-8"), flags=re.S)
    inner = svg[svg.index(">", svg.index("<svg")) + 1 : svg.rindex("</svg>")]
    return re.sub(r">\s+<", "><", re.sub(r"\s+", " ", inner)).strip()


brand_path = functools.cache(g.icon_path)


def icon(name: str, cx: float, cy: float, size: float, color: str, width: float = 2, cls: str = "") -> str:
    """Icône Lucide centrée sur (cx, cy). La classe (animation) est sur un groupe sans transform."""
    k = size / 24
    inner = (
        f'<g transform="translate({cx - size / 2:.1f} {cy - size / 2:.1f}) scale({k:.4f})" fill="none" stroke="{color}" '
        f'stroke-width="{width}" stroke-linecap="round" stroke-linejoin="round">{lucide(name)}</g>'
    )
    return f'<g class="{cls}">{inner}</g>' if cls else inner


def brand(slug: str, cx: float, cy: float, size: float, color: str) -> str:
    """Logo Simple Icons centré sur (cx, cy)."""
    k = size / 24
    return f'<path d="{brand_path(slug)}" transform="translate({cx - size / 2:.1f} {cy - size / 2:.1f}) scale({k:.4f})" fill="{color}"/>'


def text(x: float, y: float, s: str, size: float = 18, color: str = g.TEXT, weight: int = 400, anchor: str = "start", font: str = g.FONT_STACK, extra: str = "") -> str:
    return (
        f'<text x="{x:.1f}" y="{y:.1f}" font-family="{font}" font-size="{size}" font-weight="{weight}" '
        f'fill="{color}" text-anchor="{anchor}"{extra}>{escape(s)}</text>'
    )


def chip(cx: float, cy: float, label: str, icon_name: str | None = None, color: str = g.MUTED, size: float = 16) -> tuple[str, float]:
    """Pastille arrondie avec une icône et un texte, centrée sur (cx, cy). Renvoie (svg, largeur)."""
    w = len(label) * size * 0.53 + (58 if icon_name else 32)
    h = size * 2.4
    x = cx - w / 2
    out = f'<rect x="{x:.1f}" y="{cy - h / 2:.1f}" width="{w:.1f}" height="{h:.1f}" rx="{h / 2:.1f}" fill="{CARD}" stroke="{g.LINE}" stroke-width="1.5"/>'
    tx = x + 16
    if icon_name:
        out += icon(icon_name, x + 26, cy, size * 1.25, color)
        tx = x + 44
    out += text(tx, cy + size * 0.36, label, size, g.TEXT)
    return out, w


def appear(name: str, at: float, end: float = 95, hidden: str = "opacity: 0", shown: str = "opacity: 1", dur: float = 3) -> str:
    """Images clés : caché jusqu'à at %, visible de at + dur à end %, puis caché (la boucle recommence)."""
    a = max(at, 0.01)
    return f"@keyframes {name} {{ 0%, {a:.2f}% {{ {hidden}; }} {min(a + dur, end - 0.5):.2f}%, {end:.2f}% {{ {shown}; }} 100% {{ {hidden}; }} }}"


def window(name: str, start: float, stop: float, hidden: str = "opacity: 0", shown: str = "opacity: 1", dur: float = 2) -> str:
    """Images clés : visible seulement entre start et stop %."""
    return (
        f"@keyframes {name} {{ 0%, {start:.2f}% {{ {hidden}; }} {start + dur:.2f}%, {stop:.2f}% {{ {shown}; }} "
        f"{stop + dur:.2f}%, 100% {{ {hidden}; }} }}"
    )


def frame(W: int, H: int, title: str, desc: str, css: str, body: str, reduced: str = "") -> str:
    """SVG complet : carte sombre arrondie comme la bannière. Sans animation, l'état final s'affiche."""
    return f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" role="img" aria-labelledby="t d">
<title id="t">{escape(title)}</title>
<desc id="d">{escape(desc)}</desc>
<style>
{css}
  @media (prefers-reduced-motion: reduce) {{ * {{ animation: none !important; }} {reduced} }}
</style>
<rect width="{W}" height="{H}" rx="22" fill="{g.BG}"/>
<rect x=".5" y=".5" width="{W - 1}" height="{H - 1}" rx="22" fill="none" stroke="{g.LINE}"/>
{body}
</svg>
"""


def fmt(n: int) -> str:
    return f"{n:,}".replace(",", " ")


# ---------------------------------------------------------------------------
# Sommaire : une tuile par section, qui flotte doucement (décalées pour faire une vague).

HUB = [
    ("installer", "hard-drive-download", PINK),
    ("lancer", "gamepad-2", BLUE),
    ("simulation", "bot", RED),
    ("paroles", "scroll-text", PINK),
    ("reseau", "wifi", BLUE),
    ("deroule", "trophy", RED),
    ("pouces", "thumbs-up", PINK),
    ("bibliotheques", "list-music", BLUE),
    ("profils", "circle-user-round", RED),
    ("musique", "disc-3", PINK),
    ("en-ligne", "cloud", BLUE),
    ("sauvegarde", "archive", RED),
    ("commandes", "terminal", PINK),
    ("contribuer", "git-pull-request", BLUE),
    ("confidentialite", "lock", RED),
]


def tile(i: int, name: str, color: str) -> str:
    delay = -i * 0.27
    return f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="120" height="120" aria-hidden="true">
<style>
  .bob {{ transform-box: fill-box; transform-origin: center; animation: bob 3.2s ease-in-out {delay:.2f}s infinite; }}
  .ring {{ animation: ring 3.2s ease-in-out {delay:.2f}s infinite; }}
  @keyframes bob {{ 0%, 100% {{ transform: translateY(3px) rotate(-4deg); }} 50% {{ transform: translateY(-4px) rotate(4deg); }} }}
  @keyframes ring {{ 0%, 100% {{ opacity: .3; }} 50% {{ opacity: 1; }} }}
  @media (prefers-reduced-motion: reduce) {{ .bob, .ring {{ animation: none; }} }}
</style>
<rect x="6" y="6" width="108" height="108" rx="30" fill="{CARD}" stroke="{g.LINE}" stroke-width="2"/>
<rect class="ring" x="6" y="6" width="108" height="108" rx="30" fill="{color}" fill-opacity=".08" stroke="{color}" stroke-width="2.5"/>
{icon(HUB[i][1], 60, 60, 54, color, 2, "bob")}
</svg>
"""


# ---------------------------------------------------------------------------
# Installer : trois étapes qui se cochent l'une après l'autre.


def installer() -> str:
    W, H = 1200, 250
    w, y, h = 330, 40, 170
    gap = (W - 80 - 3 * w) / 2
    steps = [
        ("nodedotjs", "#5fa04e", "Node.js 22.13+", ["winget install OpenJS.NodeJS.LTS", "brew install node"]),
        ("git", "#f05032", "Git + accès", ["membre de l'orga Shazanny", "gh auth login"]),
        ("npm", "#cb3837", "Le jeu", ["git clone …/tecoutes-ca.git", "npm install"]),
    ]
    css, body = [], []
    for i, (slug, bcolor, title, subs) in enumerate(steps):
        x = 40 + i * (w + gap)
        color = [PINK, BLUE, RED][i]
        at = 6 + i * 26
        css += [
            f"  .lit{i} {{ animation: lit{i} 7s linear infinite; }}",
            f"  .ok{i} {{ transform-box: fill-box; transform-origin: center; animation: ok{i} 7s ease-out infinite; }}",
            "  " + appear(f"lit{i}", at),
            "  " + appear(f"ok{i}", at + 14, hidden="opacity: 0; transform: scale(.3)", shown="opacity: 1; transform: none"),
        ]
        lines = "".join(
            text(x + 26, y + 110 + k * 28, ("$ " if s.split()[0] in ("winget", "brew", "gh", "git", "npm") else "") + s, 14, g.MUTED, font=MONO)
            for k, s in enumerate(subs)
        )
        body.append(f"""<g>
  <rect x="{x:.1f}" y="{y}" width="{w}" height="{h}" rx="20" fill="{CARD}" stroke="{g.LINE}" stroke-width="2"/>
  <rect class="lit{i}" x="{x:.1f}" y="{y}" width="{w}" height="{h}" rx="20" fill="{color}" fill-opacity=".07" stroke="{color}" stroke-width="2.5"/>
  {brand(slug, x + 52, y + 50, 42, bcolor)}
  {text(x + 88, y + 59, title, 24, g.TEXT, 700)}
  {lines}
  <circle cx="{x + w - 32:.1f}" cy="{y + 32}" r="17" fill="none" stroke="{g.LINE}" stroke-width="2"/>
  {text(x + w - 32, y + 38, str(i + 1), 16, g.MUTED, 700, "middle")}
  <g class="ok{i}"><circle cx="{x + w - 32:.1f}" cy="{y + 32}" r="17" fill="{GREEN}"/>{icon("check", x + w - 32, y + 32, 20, "#0c0c0e", 3.2)}</g>
</g>""")
        if i < 2:
            ax = x + w + 12
            body.append(
                f'<path class="flow" d="M{ax:.1f} {y + h / 2}h{gap - 30:.1f}" stroke="{g.MUTED}" stroke-width="3" stroke-dasharray="4 8" stroke-linecap="round"/>'
                f'<path d="M{ax + gap - 34:.1f} {y + h / 2 - 8}l8 8l-8 8" fill="none" stroke="{g.MUTED}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>'
            )
    css += ["  .flow { animation: flow 1s linear infinite; }", "  @keyframes flow { to { stroke-dashoffset: -12; } }"]
    return frame(
        W, H, "Installer le jeu",
        "Trois étapes qui se cochent : Node.js 22.13 ou plus, Git avec l'accès à l'orga Shazanny, puis git clone et npm install.",
        "\n".join(css), "\n".join(body),
    )


# ---------------------------------------------------------------------------
# Lancer une partie : un terminal qui tape « npm run partie », puis les joueurs qui rejoignent.


def terminal() -> str:
    W, H = 1200, 340
    x0, y0, step, cw = 72, 112, 34, 12
    cmd = "npm run partie"
    css = [
        f"  .cover {{ animation: type 10s linear infinite; }}",
        f"  @keyframes type {{ 0%, 4% {{ transform: none; animation-timing-function: steps({len(cmd)}, end); }} 18%, 100% {{ transform: translateX({len(cmd) * cw}px); }} }}",
    ]
    lines = [
        (24, text(x0 + 24, y0 + step, "✓ Build terminé, le serveur écoute sur le port 4747", 19, GREEN, font=MONO)),
        (30, text(x0 + 24, y0 + 2 * step, "Sur ce PC", 19, g.MUTED, font=MONO) + text(x0 + 260, y0 + 2 * step, "http://localhost:4747", 19, g.TEXT, font=MONO)),
        (35, text(x0 + 24, y0 + 3 * step, "Sur le réseau", 19, g.MUTED, font=MONO) + text(x0 + 260, y0 + 3 * step, "http://quiecoute.local:4747", 19, PINK, 700, font=MONO)),
        (40, text(x0 + 260, y0 + 4 * step, "http://192.168.1.23:4747", 19, g.TEXT, font=MONO) + text(x0 + 600, y0 + 4 * step, "(Wi-Fi)", 19, g.MUTED, font=MONO)),
    ]
    joins = [(52, "Lenny", RED), (60, "Hamza", BLUE), (68, "Shaleena", PINK)]
    body = [
        f'<rect x="40" y="24" width="1120" height="292" rx="16" fill="#0f0f13" stroke="{g.LINE}" stroke-width="2"/>',
        f'<line x1="40" y1="64" x2="1160" y2="64" stroke="{g.LINE}"/>',
        "".join(f'<circle cx="{72 + k * 24}" cy="44" r="7" fill="{c}"/>' for k, c in enumerate((RED, BLUE, PINK))),
        text(600, 50, "tecoutes-ca — npm run partie", 15, g.MUTED, anchor="middle", font=MONO),
        text(x0, y0, "$", 20, YELLOW, 700, font=MONO),
        text(x0 + 24, y0, cmd, 20, g.TEXT, 700, font=MONO, extra=f' textLength="{len(cmd) * cw}" lengthAdjust="spacingAndGlyphs"'),
        f'<rect class="cover" x="{x0 + 22}" y="{y0 - 22}" width="{len(cmd) * cw + 8}" height="30" fill="#0f0f13"/>',
    ]
    for k, (at, svg) in enumerate(lines):
        css += [f"  .l{k} {{ animation: l{k} 10s linear infinite; }}", "  " + appear(f"l{k}", at, dur=1.5)]
        body.append(f'<g class="l{k}">{svg}</g>')
    yj = y0 + 5 * step + 14
    for k, (at, name, color) in enumerate(joins):
        css += [
            f"  .j{k} {{ transform-box: fill-box; transform-origin: left center; animation: j{k} 10s ease-out infinite; }}",
            "  " + appear(f"j{k}", at, hidden="opacity: 0; transform: translateX(-14px)", shown="opacity: 1; transform: none"),
        ]
        jx = x0 + 24 + k * 300
        body.append(f'<g class="j{k}"><circle cx="{jx + 8}" cy="{yj - 6}" r="8" fill="{color}"/>{text(jx + 26, yj, f"{name} a rejoint", 19, g.TEXT, font=MONO)}</g>')
    return frame(
        W, H, "Lancer une partie",
        "Un terminal tape npm run partie, affiche les adresses (localhost:4747, quiecoute.local:4747, l'adresse IP), puis Lenny, Hamza et Shaleena rejoignent le salon.",
        "\n".join(css), "\n".join(body), ".cover { display: none; }",
    )


# ---------------------------------------------------------------------------
# Partie de test : toi et cinq bots, qui se disent prêts puis votent (et changent d'avis).


def simulation() -> str:
    W, H = 1200, 300
    seats = [
        ("Toi", "humain", "user-round", g.TEXT),
        ("Alice", "pop", "bot", PINK),
        ("Bastien", "rock", "bot", RED),
        ("Chloé", "rap", "bot", YELLOW),
        ("Dylan", "électro", "bot", CYAN),
        ("Emma", "R&B", "bot", VIOLET),
    ]
    ready = [30, 6, 10, 14, 18, 22]
    # (siège, texte, début, fin) : Dylan change d'avis, Emma ne vote pas.
    votes = [(1, "→ Bastien", 40, 95), (2, "→ Toi", 44, 95), (3, "→ Emma", 49, 95), (4, "→ Toi", 46, 60), (4, "→ Emma", 62, 95), (5, "zzz…", 56, 95), (0, "→ Chloé", 68, 95)]
    css, body = [], []
    for i, (name, genre, ic, color) in enumerate(seats):
        cx, cy = 140 + i * 184, 150
        css += [
            f"  .r{i} {{ transform-box: fill-box; transform-origin: center; animation: r{i} 9s ease-out infinite; }}",
            "  " + appear(f"r{i}", ready[i], hidden="opacity: 0; transform: scale(.3)", shown="opacity: 1; transform: none"),
            f"  .bob{i} {{ transform-box: fill-box; transform-origin: center bottom; animation: bob 1.6s ease-in-out {-i * 0.37:.2f}s infinite; }}",
        ]
        body.append(f"""<g>
  <circle cx="{cx}" cy="{cy}" r="46" fill="{CARD}" stroke="{color}" stroke-width="3"/>
  {icon(ic, cx, cy, 50, color, 2, f"bob{i}")}
  <g class="r{i}"><rect x="{cx + 14}" y="{cy + 26}" width="58" height="24" rx="12" fill="{GREEN}"/>{text(cx + 43, cy + 43, "PRÊT", 13, "#0c0c0e", 800, "middle")}</g>
  {text(cx, cy + 76, name, 19, g.TEXT, 700, "middle")}
  {text(cx, cy + 99, genre, 15, g.MUTED, anchor="middle")}
</g>""")
    for k, (seat, label, start, stop) in enumerate(votes):
        cx = 140 + seat * 184
        color = g.MUTED if label.startswith("zzz") else g.TEXT
        css += [
            f"  .v{k} {{ transform-box: fill-box; transform-origin: center bottom; animation: v{k} 9s ease-out infinite; }}",
            "  " + window(f"v{k}", start, stop, "opacity: 0; transform: translateY(8px) scale(.6)", "opacity: 1; transform: none"),
        ]
        body.append(
            f'<g class="v{k}"><rect x="{cx - 62}" y="44" width="124" height="38" rx="12" fill="{CARD}" stroke="{g.LINE}" stroke-width="2"/>'
            f'<path d="M{cx - 8} 81l8 10l8-10z" fill="{CARD}" stroke="{g.LINE}" stroke-width="2" stroke-linejoin="round"/>'
            f'<rect x="{cx - 10}" y="78" width="20" height="4" fill="{CARD}"/>'
            f'{text(cx, 69, label, 17, color, 700, "middle")}</g>'
        )
    css += ["  @keyframes bob { 0%, 100% { transform: none; } 50% { transform: translateY(-3px); } }"]
    body.append(text(600, 284, "make simulation  ·  localhost:4848  ·  données à part, jamais les vraies", 15, g.MUTED, anchor="middle", font=MONO))
    return frame(
        W, H, "Partie de test avec des bots",
        "Toi et cinq bots (Alice pop, Bastien rock, Chloé rap, Dylan électro, Emma R&B) se disent prêts puis votent ; Dylan change d'avis, Emma ne vote pas.",
        "\n".join(css), "\n".join(body),
    )


# ---------------------------------------------------------------------------
# Réseau : le PC serveur, le wifi, les téléphones des joueurs, et des paquets qui circulent.


def reseau() -> str:
    W, H = 1200, 330
    lap, hub = (190, 125), (600, 120)
    phones = [(930, 62, RED), (930, 128, BLUE), (930, 194, PINK)]
    css = [
        "  .pulse { transform-box: fill-box; transform-origin: center; animation: pulse 1.8s ease-in-out infinite; }",
        "  @keyframes pulse { 0%, 100% { transform: scale(1); opacity: .85; } 50% { transform: scale(1.08); opacity: 1; } }",
    ]
    body = [
        icon("laptop", *lap, 120, g.TEXT, 1.6),
        text(lap[0], 215, "PC serveur", 20, g.TEXT, 700, "middle"),
        text(lap[0], 240, "npm run partie", 15, YELLOW, font=MONO, anchor="middle"),
        icon("wifi", *hub, 84, PINK, 2, "pulse"),
        text(hub[0], 192, "même wifi", 16, g.MUTED, anchor="middle"),
    ]
    segs = [((262, 122), (548, 122))] + [((652, 122), (900, y)) for _, y, _ in phones]
    for k, ((ax, ay), (bx, by)) in enumerate(segs):
        body.append(f'<line x1="{ax}" y1="{ay}" x2="{bx}" y2="{by}" stroke="{g.LINE}" stroke-width="3" stroke-dasharray="2 9" stroke-linecap="round"/>')
        for d in (0, 1):  # un paquet dans chaque sens
            p0, p1 = ((ax, ay), (bx, by)) if d == 0 else ((bx, by), (ax, ay))
            c = [YELLOW, RED, BLUE, PINK][k] if d == 0 else g.TEXT
            name = f"p{k}{d}"
            css += [
                f"  .{name} {{ animation: {name} 2.4s linear {-(k * 0.5 + d * 1.2):.2f}s infinite; }}",
                f"  @keyframes {name} {{ 0% {{ transform: translate({p0[0]}px, {p0[1]}px); opacity: 0; }} 10%, 85% {{ opacity: 1; }} "
                f"100% {{ transform: translate({p1[0]}px, {p1[1]}px); opacity: 0; }} }}",
            ]
            body.append(f'<g class="pk"><circle class="{name}" r="{5 if d == 0 else 3.5}" fill="{c}"/></g>')
    for x, y, c in phones:
        body.append(icon("smartphone", x, y, 50, c, 2))
        body.append(text(x + 34, y + 6, "quiecoute.local:4747", 16, g.TEXT, font=MONO))
    chips = [("npm run pare-feu (Windows)", "shield-check", GREEN), ("tout le monde sur le même wifi", "wifi", PINK), ("wifi d'école ? partage de connexion", "smartphone", YELLOW)]
    widths = [len(c[0]) * 16 * 0.53 + 58 for c in chips]
    x = (W - sum(widths) - 2 * 18) / 2
    for (label, ic, c), w in zip(chips, widths):
        svg, _ = chip(x + w / 2, 286, label, ic, c)
        body.append(svg)
        x += w + 18
    return frame(
        W, H, "Réseau local",
        "Le PC serveur lance npm run partie ; les téléphones des joueurs, sur le même wifi, ouvrent quiecoute.local:4747. Sous Windows : npm run pare-feu. Sur un wifi d'école : partage de connexion.",
        "\n".join(css), "\n".join(body), ".pk { display: none; }",
    )


# ---------------------------------------------------------------------------
# Déroulé : les cinq temps d'une manche, une tête de lecture qui avance et allume chaque étape.


def deroule() -> str:
    W, H = 1200, 290
    xs = [130, 365, 600, 835, 1070]
    cy = 110
    steps = [
        ("megaphone", "Annonce", "3, 2, 1, GO!"),
        ("timer", "Vote", "15 à 45 s, ou sans limite"),
        ("eye", "Révélation", "à qui c'était, qui a voté quoi"),
        ("list-ordered", "Classement", "les places bougent"),
        ("trophy", "Podium", "3e, 2e, puis 1er"),
    ]
    colors = [PINK, BLUE, RED, YELLOW, VIOLET]
    css = [
        "  .bar { transform-box: fill-box; transform-origin: left center; animation: bar 8s linear infinite; }",
        "  @keyframes bar { 0%, 5% { transform: scaleX(0); } 85%, 95% { transform: scaleX(1); } 100% { transform: scaleX(0); } }",
        "  .head { animation: head 8s linear infinite; }",
        f"  @keyframes head {{ 0%, 5% {{ transform: translateX(0); opacity: 1; }} 85%, 95% {{ transform: translateX({xs[-1] - xs[0]}px); opacity: 1; }} 100% {{ transform: translateX(0); opacity: 0; }} }}",
    ]
    body = [
        f'<line x1="{xs[0]}" y1="{cy}" x2="{xs[-1]}" y2="{cy}" stroke="{g.LINE}" stroke-width="6" stroke-linecap="round"/>',
        f'<defs><linearGradient id="trace" x1="0" x2="1"><stop offset="0" stop-color="{PINK}"/><stop offset=".5" stop-color="{BLUE}"/><stop offset="1" stop-color="{RED}"/></linearGradient></defs>',
        f'<rect class="bar" x="{xs[0]}" y="{cy - 3}" width="{xs[-1] - xs[0]}" height="6" rx="3" fill="url(#trace)"/>',
    ]
    for i, ((ic, name, sub), x, c) in enumerate(zip(steps, xs, colors)):
        at = 5 + i * 20
        css += [
            f"  .n{i} {{ transform-box: fill-box; transform-origin: center; animation: n{i} 8s ease-out infinite; }}",
            "  " + appear(f"n{i}", at, hidden="opacity: 0; transform: scale(.7)", shown="opacity: 1; transform: none", dur=4),
        ]
        body.append(f"""<g>
  <circle cx="{x}" cy="{cy}" r="48" fill="{CARD}" stroke="{g.LINE}" stroke-width="3"/>
  <g class="n{i}"><circle cx="{x}" cy="{cy}" r="48" fill="{c}" fill-opacity=".14" stroke="{c}" stroke-width="3.5"/></g>
  {icon(ic, x, cy, 40, g.TEXT, 2)}
  {text(x, cy + 84, name, 21, g.TEXT, 700, "middle")}
  {text(x, cy + 110, sub, 15, g.MUTED, anchor="middle")}
</g>""")
    body.append(f'<circle class="head" cx="{xs[0]}" cy="{cy}" r="9" fill="#fff" stroke="{g.BG}" stroke-width="3"/>')
    body.append(text(600, 270, "Une manche = un extrait de 30 s, ou quelques lignes de paroles en mode difficile.", 16, g.MUTED, anchor="middle"))
    return frame(
        W, H, "Déroulé d'une manche",
        "Annonce (3, 2, 1, GO!), vote (15 à 45 s), révélation (à qui c'était, qui a voté quoi), classement, puis podium.",
        "\n".join(css), "\n".join(body),
    )


# ---------------------------------------------------------------------------
# Points : la barre se remplit jusqu'à 150, puis le malus du propriétaire tombe.


def points() -> str:
    W, H = 1200, 250
    x0, y, h, unit = 60, 82, 48, 7.2
    segs = [
        (g.TEXT, "Bonne réponse  +50", "tu as trouvé à qui c'était"),
        (PINK, "Difficulté  jusqu'à +50", "+50 si tu es seul à trouver"),
        (YELLOW, "Rapidité  jusqu'à +50", "baisse à chaque seconde"),
    ]
    css, body = [], [text(x0, 56, "Une manche rapporte jusqu'à 150 points", 22, g.TEXT, 700)]
    body.append(f'<rect x="{x0}" y="{y}" width="{150 * unit}" height="{h}" rx="12" fill="{CARD}" stroke="{g.LINE}" stroke-width="2"/>')
    for i, (c, label, sub) in enumerate(segs):
        x = x0 + i * 50 * unit
        at = 6 + i * 16
        css += [
            f"  .s{i} {{ transform-box: fill-box; transform-origin: left center; animation: s{i} 8s cubic-bezier(.2,.8,.2,1) infinite; }}",
            "  " + appear(f"s{i}", at, hidden="transform: scaleX(0)", shown="transform: none", dur=7),
            f"  .t{i} {{ animation: t{i} 8s linear infinite; }}",
            "  " + appear(f"t{i}", at + 5),
        ]
        rx = 12 if i in (0, 2) else 0
        body.append(f'<g class="s{i}"><rect x="{x + (2 if i else 0)}" y="{y}" width="{50 * unit - (2 if i else 0)}" height="{h}" rx="{rx}" fill="{c}"/></g>')
        body.append(f'<g class="t{i}">{text(x + 25 * unit, y + 31, label, 18, "#0c0c0e", 800, "middle")}{text(x + 25 * unit, y + h + 28, sub, 15, g.MUTED, anchor="middle")}</g>')
    css += [
        "  .malus { transform-box: fill-box; transform-origin: center; animation: malus 8s ease-out infinite; }",
        "  " + appear("malus", 62, hidden="opacity: 0; transform: translateY(-16px) rotate(-3deg)", shown="opacity: 1; transform: none", dur=4),
    ]
    body.append(
        f'<g class="malus"><rect x="{x0}" y="{y + 108}" width="{50 * unit}" height="{h - 6}" rx="12" fill="{RED}"/>'
        f'{text(x0 + 25 * unit, y + 108 + 29, "Malus  −50", 18, "#0c0c0e", 800, "middle")}'
        f'{text(x0 + 50 * unit + 24, y + 108 + 28, "c’est ton morceau, et tu ne votes pas pour toi", 18, g.TEXT)}</g>'
    )
    return frame(
        W, H, "Points d'une manche",
        "Bonne réponse +50, difficulté jusqu'à +50, rapidité jusqu'à +50 : 150 au maximum. Malus de −50 si c'est ton morceau et que tu ne votes pas pour toi.",
        "\n".join(css), "\n".join(body),
    )


# ---------------------------------------------------------------------------
# Annonces arcade : les neuf, de la plus rare à la plus courante, qui claquent chacune à leur tour.

CALLOUTS = [
    ("WTF ??", "0,4 %"), ("MYSTERY", "2,6 %"), ("MASTERCLASS", "4,4 %"),
    ("CHAOS", "9 %"), ("PERFECT", "10 %"), ("T'ÉCOUTES ÇA ?", "12 %"),
    ("LOOSER", "15 %"), ("FLASH", "22 %"), ("OBVIOUS", "32 %"),
]


def annonces(font: TTFont) -> str:
    W, H = 1200, 400
    cw = (W - 80) / 3
    palette = [PINK, YELLOW, RED, BLUE, VIOLET, GREEN]
    css, body = [], []
    for i, (word, freq) in enumerate(CALLOUTS):
        col, row = i % 3, i // 3
        cx, top = 40 + cw * (col + 0.5), 36 + row * 108
        d, tw = g.text_path(font, word, 30)
        bw, bh = tw + 40, 56
        c = palette[i % len(palette)]
        at = 4 + i * 10
        css += [
            f"  .a{i} {{ transform-box: fill-box; transform-origin: center; animation: a{i} 10s ease-out infinite; }}",
            f"  @keyframes a{i} {{ 0%, {at:.1f}% {{ opacity: .22; transform: scale(.94); }} {at + 1.5:.1f}% {{ opacity: 1; transform: scale(1.45) rotate(-6deg); }} "
            f"{at + 3.5:.1f}% {{ transform: scale(.94) rotate(1deg); }} {at + 5:.1f}%, 95% {{ opacity: 1; transform: none; }} 100% {{ opacity: .22; transform: scale(.94); }} }}",
        ]
        body.append(f"""<g class="a{i}">
  <rect x="{cx - bw / 2 + 5:.1f}" y="{top + 6}" width="{bw:.1f}" height="{bh}" rx="10" fill="#000"/>
  <rect x="{cx - bw / 2:.1f}" y="{top}" width="{bw:.1f}" height="{bh}" rx="10" fill="{c}" stroke="#000" stroke-width="3"/>
  <path d="{d}" transform="translate({cx - tw / 2:.1f} {top + 40})" fill="#0c0c0e"/>
</g>
{text(cx, top + 86, freq, 16, g.MUTED, 700, "middle", font=MONO)}""")
    body.append(text(600, 378, "Une seule annonce par manche : la plus rare gagne. Fréquences mesurées sur 200 000 manches simulées.", 16, g.MUTED, anchor="middle"))
    return frame(
        W, H, "Annonces arcade",
        "Les neuf annonces, de la plus rare à la plus courante : " + ", ".join(f"{w} ({f})" for w, f in CALLOUTS) + ".",
        "\n".join(css), "\n".join(body),
    )


# ---------------------------------------------------------------------------
# Bibliothèques : de la plateforme de streaming au jeu, en passant par TuneMyMusic et le CSV.


def bibliotheques() -> str:
    W, H = 1200, 270
    xs = [140, 380, 620, 860, 1080]
    cy = 112
    css = ["  .flow { animation: flow 1s linear infinite; }", "  @keyframes flow { to { stroke-dashoffset: -12; } }"]
    body = []
    # 1. Les plateformes, en carré 2 × 2.
    for k, (slug, c) in enumerate([("spotify", "#1ed760"), ("deezer", "#a238ff"), ("applemusic", "#fa243c"), ("youtubemusic", "#ff3333")]):
        tx, ty = xs[0] - 42 + (k % 2) * 84, cy - 42 + (k // 2) * 84
        css += [
            f"  .pf{k} {{ transform-box: fill-box; transform-origin: center; animation: pf 4s ease-in-out {-k * 1:.1f}s infinite; }}",
        ]
        body.append(f'<g class="pf{k}"><rect x="{tx - 36}" y="{ty - 36}" width="72" height="72" rx="18" fill="{CARD}" stroke="{g.LINE}" stroke-width="2"/>{brand(slug, tx, ty, 36, c)}</g>')
    css.append("  @keyframes pf { 0%, 70%, 100% { transform: none; } 80% { transform: translateY(-5px) rotate(-4deg); } }")
    # 2. TuneMyMusic, 3. le CSV, 4. le profil, 5. le jeu.
    body.append(f'<rect x="{xs[1] - 72}" y="{cy - 52}" width="144" height="104" rx="22" fill="{CARD}" stroke="{YELLOW}" stroke-width="2.5"/>')
    body.append(icon("arrow-left-right", xs[1], cy - 12, 40, YELLOW, 2.2))
    body.append(text(xs[1], cy + 32, "TuneMyMusic", 16, g.TEXT, 700, "middle"))
    body.append(icon("file-spreadsheet", xs[2], cy - 6, 84, GREEN, 1.6))
    body.append(text(xs[2], cy + 56, "mes-titres.csv", 14, g.MUTED, anchor="middle", font=MONO))
    body.append(icon("circle-user-round", xs[3], cy - 4, 86, PINK, 1.6))
    body.append(f'<circle cx="{xs[4]}" cy="{cy}" r="52" fill="{CARD}" stroke="{RED}" stroke-width="2.5"/>')
    body.append(f'<g class="spin">{icon("disc-3", xs[4], cy, 64, RED, 1.8)}</g>')
    css += ["  .spin { transform-box: fill-box; transform-origin: center; animation: spin 3s linear infinite; }", "  @keyframes spin { to { transform: rotate(360deg); } }"]
    captions = [
        ("ta plateforme", "tes titres likés"),
        ("export", "tunemymusic.com, en CSV"),
        ("le fichier", "un ou plusieurs CSV"),
        ("ton profil", "« Ajouter des musiques »"),
        ("le jeu", "retrouve tout sur Deezer"),
    ]
    for x, (a, b) in zip(xs, captions):
        body.append(text(x, 214, a, 19, g.TEXT, 700, "middle"))
        body.append(text(x, 240, b, 15, g.MUTED, anchor="middle"))
    for k in range(4):
        ax, bx = xs[k] + (92 if k == 0 else 82), xs[k + 1] - (64 if k + 1 == 4 else 80)
        body.append(f'<path class="flow" d="M{ax} {cy}H{bx - 8}" stroke="{g.MUTED}" stroke-width="3" stroke-dasharray="4 8" stroke-linecap="round"/>')
        body.append(f'<path d="M{bx - 12} {cy - 8}l8 8l-8 8" fill="none" stroke="{g.MUTED}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>')
        name = f"dot{k}"
        css += [
            f"  .{name} {{ animation: {name} 5s ease-in-out infinite; }}",
            f"  @keyframes {name} {{ 0%, {k * 20:.0f}% {{ transform: translateX({ax}px); opacity: 0; }} {k * 20 + 2:.0f}% {{ opacity: 1; }} "
            f"{k * 20 + 18:.0f}% {{ transform: translateX({bx - 14}px); opacity: 1; }} {k * 20 + 20:.0f}%, 100% {{ transform: translateX({bx - 14}px); opacity: 0; }} }}",
        ]
        body.append(f'<g class="pk" transform="translate(0 {cy})"><circle class="{name}" r="6" fill="{YELLOW}"/></g>')
    return frame(
        W, H, "Importer sa bibliothèque",
        "Spotify, Deezer, Apple Music ou YouTube Music, exporté en CSV avec TuneMyMusic, importé dans son profil avec « Ajouter des musiques » ; le jeu retrouve chaque titre sur Deezer.",
        "\n".join(css), "\n".join(body), ".pk { display: none; }",
    )


# ---------------------------------------------------------------------------
# Profils : la carte de profil (photo, couleur du contour, phrase) et un CSV glissé dans la zone d'import.


def profils() -> str:
    W, H = 1200, 270
    count, _ = g.library_stats("hamza")
    photo = g.avatar_data_uri("CodeByHaamza", 160)
    tag = "« Ouais my G »"
    cw = 11
    ring = [BLUE, PINK, CYAN, VIOLET, RED, BLUE]
    stops = " ".join(f"{k * 20}% {{ stroke: {c}; }}" for k, c in enumerate(ring))
    css = [
        "  .ring { animation: ring 6s steps(1) infinite; }",
        f"  @keyframes ring {{ {stops} }}",
        "  .cover { animation: type 6s linear infinite; }",
        f"  @keyframes type {{ 0%, 8% {{ transform: none; animation-timing-function: steps({len(tag)}, end); }} 30%, 100% {{ transform: translateX({len(tag) * cw}px); }} }}",
        "  .drop { transform-box: fill-box; transform-origin: center; animation: drop 6s cubic-bezier(.5,0,.6,1.4) infinite; }",
        "  " + appear("drop", 36, hidden="opacity: 0; transform: translateY(-70px) rotate(-14deg)", shown="opacity: 1; transform: none", dur=8),
        "  .plus { transform-box: fill-box; transform-origin: center; animation: plus 6s ease-out infinite; }",
        "  " + appear("plus", 50, hidden="opacity: 0; transform: scale(.4)", shown="opacity: 1; transform: none"),
    ]
    c1, _ = chip(282, 200, f"{fmt(count)} titres", "list-music", BLUE, 15)
    c2, _ = chip(446, 200, "liste privée", "lock", PINK, 15)
    body = [
        f'<rect x="40" y="30" width="590" height="210" rx="22" fill="{CARD}" stroke="{g.LINE}" stroke-width="2"/>',
        '<defs><clipPath id="ph"><circle cx="138" cy="135" r="62"/></clipPath></defs>',
        f'<image href="{photo}" x="76" y="73" width="124" height="124" clip-path="url(#ph)"/>',
        f'<circle class="ring" cx="138" cy="135" r="66" fill="none" stroke="{BLUE}" stroke-width="7"/>',
        text(232, 104, "Hamza", 30, g.TEXT, 800),
        text(232, 146, tag, 20, g.MUTED, font=MONO, extra=f' textLength="{len(tag) * cw}" lengthAdjust="spacingAndGlyphs"'),
        f'<rect class="cover" x="230" y="124" width="{len(tag) * cw + 6}" height="30" fill="{CARD}"/>',
        c1, c2,
        f'<rect x="660" y="30" width="500" height="210" rx="22" fill="none" stroke="{g.MUTED}" stroke-width="2.5" stroke-dasharray="10 9"/>',
        f'<g class="drop">{icon("file-spreadsheet", 910, 112, 64, GREEN, 1.8)}</g>',
        text(910, 184, "Glisse tes CSV ici", 19, g.TEXT, 700, "middle"),
        text(910, 210, "rien n'est remplacé, pas de doublon", 15, g.MUTED, anchor="middle"),
        f'<g class="plus"><rect x="1012" y="48" width="132" height="34" rx="17" fill="{GREEN}"/>{text(1078, 71, "+ 42 titres", 16, "#0c0c0e", 800, "middle")}</g>',
    ]
    return frame(
        W, H, "Profils",
        f"La carte de profil de Hamza : photo au contour de couleur, phrase d'accroche, {fmt(count)} titres, liste privée. À côté, un CSV glissé dans la zone d'import ajoute des titres.",
        "\n".join(css), "\n".join(body), ".cover { display: none; }",
    )


# ---------------------------------------------------------------------------
# Logo Shazanny : SHAleena + hamZA + leNNY. Un S en trois morceaux, un par personne.


def load_fredoka() -> TTFont:
    if not FREDOKA_CACHE.exists():
        FREDOKA_CACHE.parent.mkdir(parents=True, exist_ok=True)
        FREDOKA_CACHE.write_bytes(g.fetch(FREDOKA_URL))
    return instancer.instantiateVariableFont(TTFont(str(FREDOKA_CACHE)), {"wght": 700, "wdth": 100})


def arc(cx: float, cy: float, r: float, a0: float, a1: float) -> str:
    """Arc de cercle de a0 à a1 degrés (sens horaire si a1 > a0), sans le M de départ."""
    x1, y1 = cx + r * math.cos(math.radians(a1)), cy + r * math.sin(math.radians(a1))
    large = 1 if abs(a1 - a0) > 180 else 0
    sweep = 1 if a1 > a0 else 0
    return f"A{r} {r} 0 {large} {sweep} {x1:.2f} {y1:.2f}"


def pt(cx: float, cy: float, r: float, a: float) -> tuple[float, float]:
    return cx + r * math.cos(math.radians(a)), cy + r * math.sin(math.radians(a))


def s_mark(cx: float, cy: float, r: float, stroke: float, cls: tuple[str, str, str] = ("", "", "")) -> str:
    """Le S : haut (Shaleena), milieu (Hamza), bas (Lenny). Deux cercles empilés, de rayon r."""
    top, bot = (cx, cy - r), (cx, cy + r)
    gap = 5  # degrés entre deux morceaux
    parts = [
        # Shaleena : de l'attaque en haut à droite jusqu'au flanc gauche du haut.
        (PINK, pt(*top, r, -38), arc(*top, r, -38, -180 + gap)),
        # Hamza : du flanc gauche, par le centre, jusqu'au flanc droit du bas.
        (BLUE, pt(*top, r, -180 - gap / 2 + gap), arc(*top, r, -180, -270) + arc(*bot, r, -90, -gap)),
        # Lenny : du flanc droit du bas jusqu'à la queue en bas à gauche.
        (RED, pt(*bot, r, 0 + gap / 2), arc(*bot, r, gap / 2, 142)),
    ]
    out = []
    for (color, (sx, sy), d), c in zip(parts, cls):
        attr = f' class="{c}"' if c else ""
        out.append(f'<path{attr} d="M{sx:.2f} {sy:.2f}{d}" fill="none" stroke="{color}" stroke-width="{stroke}" pathLength="100"/>')
    # Bouts arrondis seulement aux deux extrémités du S (les jonctions restent nettes).
    (hx, hy), (tx, ty) = pt(*top, r, -38), pt(*bot, r, 142)
    out.insert(0, f'<circle cx="{hx:.2f}" cy="{hy:.2f}" r="{stroke / 2}" fill="{PINK}"/>')
    out.append(f'<circle cx="{tx:.2f}" cy="{ty:.2f}" r="{stroke / 2}" fill="{RED}"/>')
    return "".join(out)


def logo_square(transparent: bool = False) -> str:
    bg = "" if transparent else (
        '<rect width="512" height="512" fill="#0c0c0e"/>'
        '<radialGradient id="glow" cx="50%" cy="50%" r="60%"><stop offset="0" stop-color="#3b82f6" stop-opacity=".18"/>'
        '<stop offset="1" stop-color="#3b82f6" stop-opacity="0"/></radialGradient><rect width="512" height="512" fill="url(#glow)"/>'
    )
    return f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512" role="img" aria-labelledby="t">
<title id="t">Shazanny</title>
{bg}
{s_mark(256, 256, 88, 64)}
</svg>
"""


def wordmark_parts(font: TTFont, size: float) -> list[tuple[str, float, str]]:
    """SHA, ZA, NNY : (tracé, largeur, couleur)."""
    return [(*g.text_path(font, s, size), c) for s, c in (("SHA", PINK), ("ZA", BLUE), ("NNY", RED))]


def logo_horizontal(font: TTFont) -> str:
    W, H = 1200, 360
    parts = wordmark_parts(font, 150)
    total = sum(w for _, w, _ in parts)
    mark_w, gap = 240 * 0.55, 44
    x = (W - mark_w - gap - total) / 2 + mark_w + gap
    mark_cx = x - gap - mark_w / 2
    words = []
    for d, w, c in parts:
        words.append(f'<path d="{d}" transform="translate({x:.1f} 238)" fill="{c}"/>')
        x += w
    sub_x = (W - mark_w - gap - total) / 2 + mark_w + gap
    return f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" role="img" aria-labelledby="t">
<title id="t">Shazanny : Shaleena, Hamza et Lenny</title>
<rect width="{W}" height="{H}" rx="28" fill="#0c0c0e"/>
<g transform="translate({mark_cx - 256 * 0.55:.1f} {186 - 256 * 0.55:.1f}) scale(.55)">{s_mark(256, 256, 88, 64)}</g>
{''.join(words)}
{text(sub_x + 6, 290, "SHAleena · hamZA · leNNY", 30, g.MUTED, 600)}
</svg>
"""


def logo_animated(font: TTFont) -> str:
    """Les trois prénoms, leurs syllabes qui se détachent et se rejoignent en SHAZANNY, puis le S se dessine."""
    W, H = 1200, 330
    size = 92
    names = [("SHA", "LEENA", "", PINK), ("ZA", "", "HAM", BLUE), ("NNY", "", "LE", RED)]  # (syllabe, après, avant, couleur)
    # Départ : les prénoms empilés, alignés à gauche, au centre de l'image.
    widths = []
    for syl, after, before, _ in names:
        wb = g.text_path(font, before, size)[1] if before else 0
        ws = g.text_path(font, syl, size)[1]
        wa = g.text_path(font, after, size)[1] if after else 0
        widths.append((wb, ws, wa))
    block = max(wb + ws + wa for wb, ws, wa in widths)
    sx0 = (W - block) / 2
    ys = [104, 196, 288]
    # Arrivée : le S puis SHAZANNY sur une ligne.
    mark_w, gap = 240 * 0.36, 34
    total = sum(ws for _, ws, _ in widths)
    ex = (W - mark_w - gap - total) / 2 + mark_w + gap
    ey = 200
    mark_cx = ex - gap - mark_w / 2
    C = "9s"
    css = [
        f"  .fade {{ animation: fade {C} ease-in-out infinite; }}",
        "  @keyframes fade { 0%, 22% { opacity: 1; } 32%, 100% { opacity: 0; } }",
        f"  .sub {{ animation: sub {C} ease-out infinite; }}",
        "  " + appear("sub", 74, end=96, dur=5),
    ]
    body = []
    for k, ((syl, after, before, color), (wb, ws, wa)) in enumerate(zip(names, widths)):
        x_start = sx0 + wb
        dx, dy = ex - x_start, ey - ys[k]
        css += [
            f"  .m{k} {{ transform: translate({dx:.1f}px, {dy:.1f}px); animation: m{k} {C} cubic-bezier(.6,0,.2,1) infinite; }}",
            f"  @keyframes m{k} {{ 0%, {30 + k * 3}% {{ transform: none; }} {48 + k * 3}%, 96% {{ transform: translate({dx:.1f}px, {dy:.1f}px); }} 100% {{ transform: none; }} }}",
        ]
        if before:
            body.append(f'<g class="fade"><path d="{g.text_path(font, before, size)[0]}" transform="translate({sx0:.1f} {ys[k]})" fill="#4a4a55"/></g>')
        if after:
            body.append(f'<g class="fade"><path d="{g.text_path(font, after, size)[0]}" transform="translate({x_start + ws:.1f} {ys[k]})" fill="#4a4a55"/></g>')
        body.append(f'<g class="m{k}"><path d="{g.text_path(font, syl, size)[0]}" transform="translate({x_start:.1f} {ys[k]})" fill="{color}"/></g>')
        ex += ws
    for k in range(3):
        at = 56 + k * 6
        css += [
            f"  .d{k} {{ stroke-dasharray: 100; animation: d{k} {C} ease-in-out infinite; }}",
            f"  @keyframes d{k} {{ 0%, {at}% {{ stroke-dashoffset: 100; }} {at + 7}%, 96% {{ stroke-dashoffset: 0; }} 100% {{ stroke-dashoffset: 100; }} }}",
            f"  .e{k} {{ animation: e{k} {C} linear infinite; }}",
            "  " + (appear(f"e{k}", at, end=96, dur=1) if k == 0 else appear(f"e{k}", at + 7, end=96, dur=1)),
        ]
    k = 0.36
    mark = s_mark(256, 256, 88, 64, ("d0", "d1", "d2"))
    # Les deux bouts ronds apparaissent avec leur morceau.
    mark = mark.replace(f'fill="{PINK}"/>', f'fill="{PINK}" class="e0"/>', 1)
    mark = mark[::-1].replace(f'fill="{RED}"/>'[::-1], f'fill="{RED}" class="e2"/>'[::-1], 1)[::-1]
    body.append(f'<g transform="translate({mark_cx - 256 * k:.1f} {ey - 33 - 256 * k:.1f}) scale({k})">{mark}</g>')
    body.append(f'<g class="sub">{text(W / 2, 290, "Shaleena · Hamza · Lenny", 26, g.MUTED, 600, "middle")}</g>')
    return frame(
        W, H, "Shazanny",
        "Shaleena, Hamza et Lenny : SHA, ZA et NNY se détachent des trois prénoms et se rejoignent en SHAZANNY, puis un S en trois couleurs se dessine.",
        "\n".join(css), "\n".join(body), ".fade { opacity: 0; } .sub { opacity: 1; }",
    )


def export_png(svg_path: pathlib.Path, png_path: pathlib.Path, size: int = 512) -> None:
    from playwright.sync_api import sync_playwright

    with sync_playwright() as p:
        b = p.chromium.launch()
        page = b.new_page(viewport={"width": size, "height": size})
        page.goto(svg_path.resolve().as_uri())
        page.screenshot(path=str(png_path), omit_background=False)
        b.close()


# ---------------------------------------------------------------------------

# ---------------------------------------------------------------------------
# Mode difficile : les paroles arrivent ligne par ligne, titre et mots cachés ; à la révélation, le son part.
# Paroles inventées pour l'exemple.


def mode_paroles() -> str:
    W, H = 1200, 300
    cw, size = 12, 20
    hidden = "toujours ça"
    lyrics = [
        ("On roule la nuit, les vitres baissées", False),
        ("Le son à fond, on chante ", True),
        ("Tout le monde connaît les paroles", False),
        ("Mais personne n'avoue écouter ", True),
    ]
    css = [
        "  .bars { animation: bars 10s linear infinite; }",
        "  @keyframes bars { 0%, 58% { opacity: 1; } 61%, 100% { opacity: 0; } }",
        "  .words { animation: words 10s linear infinite; }",
        "  " + appear("words", 59),
        "  .mute { animation: mute 10s linear infinite; }",
        "  @keyframes mute { 0%, 58% { opacity: 1; } 61%, 100% { opacity: 0; } }",
        "  .sound { animation: sound 10s linear infinite; }",
        "  " + appear("sound", 59),
        "  .eq { transform-box: fill-box; transform-origin: bottom; animation: eq .8s ease-in-out infinite alternate; }",
        "  @keyframes eq { from { transform: scaleY(.2); } to { transform: scaleY(1); } }",
    ]
    x0 = 76
    bars, words = [], []
    # En-tête : titre et artiste cachés.
    head = [text(x0, 74, "Titre", 16, g.MUTED), text(x0 + 330, 74, "Artiste", 16, g.MUTED)]
    for x, w, label in ((x0 + 56, 150, "Toujours ça"), (x0 + 404, 120, "Les Trois")):
        bars.append(f'<rect x="{x}" y="56" width="{w}" height="24" rx="6" fill="{RED}"/>')
        words.append(text(x, 75, label, 19, g.TEXT, 800))
    body = [f'<rect x="40" y="28" width="740" height="244" rx="20" fill="{CARD}" stroke="{g.LINE}" stroke-width="2"/>'] + head
    for k, (line, has_hidden) in enumerate(lyrics):
        y = 130 + k * 38
        at = 6 + k * 10
        css += [f"  .ly{k} {{ animation: ly{k} 10s ease-out infinite; }}", "  " + appear(f"ly{k}", at, hidden="opacity: 0; transform: translateY(6px)", shown="opacity: 1; transform: none")]
        shown = line.rstrip()  # l'espace de fin ne compte pas dans un <text> : on la laisse avant la barre
        parts = text(x0, y, shown, size, g.TEXT, font=MONO, extra=f' textLength="{len(shown) * cw}" lengthAdjust="spacingAndGlyphs"')
        if has_hidden:
            hx = x0 + len(line) * cw
            bars.append(f'<g class="ly{k}"><rect x="{hx}" y="{y - 17}" width="{len(hidden) * cw}" height="22" rx="5" fill="{RED}"/></g>')
            words.append(
                f'<rect x="{hx - 4}" y="{y - 19}" width="{len(hidden) * cw + 8}" height="26" rx="6" fill="{PINK}" fill-opacity=".25"/>'
                + text(hx, y, hidden, size, PINK, 800, font=MONO, extra=f' textLength="{len(hidden) * cw}" lengthAdjust="spacingAndGlyphs"')
            )
        body.append(f'<g class="ly{k}">{parts}</g>')
    body.append(f'<g class="bars">{"".join(bars)}</g>')
    body.append(f'<g class="words">{"".join(words)}</g>')
    # À droite : pas de son pendant le vote, puis l'extrait à la révélation.
    body.append(f'<rect x="810" y="28" width="350" height="244" rx="20" fill="{CARD}" stroke="{g.LINE}" stroke-width="2"/>')
    body.append(f'<g class="mute">{icon("volume-x", 985, 118, 64, g.MUTED, 1.8)}{text(985, 196, "pas de son pendant le vote", 17, g.MUTED, anchor="middle")}'
                f'{text(985, 222, "lis, devine le titre, puis à qui", 15, g.MUTED, anchor="middle")}</g>')
    eq = "".join(
        f'<rect class="eq" x="{905 + i * 16}" y="{88}" width="10" height="56" rx="3" fill="{[PINK, BLUE, RED][i % 3]}" style="animation-delay:{-i * 0.13:.2f}s"/>'
        for i in range(11)
    )
    body.append(f'<g class="sound">{eq}{text(985, 196, "révélation : l’extrait part", 17, g.TEXT, 700, "middle")}'
                f'{text(985, 222, "sur tous les PC en même temps", 15, g.MUTED, anchor="middle")}</g>')
    return frame(
        W, H, "Mode difficile : les paroles",
        "Quatre lignes de paroles (inventées pour l'exemple) arrivent une par une ; le titre, l'artiste et les mots du titre sont cachés par des barres rouges. Pas de son pendant le vote ; à la révélation, les mots cachés apparaissent et l'extrait part sur tous les PC.",
        "\n".join(css), "\n".join(body), ".bars, .mute { opacity: 0; }",
    )


# ---------------------------------------------------------------------------
# Pouces, titres et statistiques : trois panneaux.

TITLES = [
    ("🎧", "Oreille absolue", "le plus de bonnes réponses"),
    ("⚡", "L'éclair", "les réponses les plus rapides"),
    ("💎", "Meilleurs goûts", "le plus de pouces en l'air reçus"),
    ("🚽", "Goûts de chiotte", "le pire bilan de pouces"),
    ("🕵️", "Mystère ambulant", "ses morceaux, personne ne les trouve"),
]


def pouces_titres() -> str:
    W, H = 1200, 300
    css, body = [], []
    panels = [(40, 340, "Ce son, t'en penses quoi ?"), (400, 400, "Titres de fin de partie"), (820, 340, "Mes stats : styles de mes morceaux")]
    for x, w, label in panels:
        body.append(f'<rect x="{x}" y="28" width="{w}" height="244" rx="20" fill="{CARD}" stroke="{g.LINE}" stroke-width="2"/>')
        body.append(text(x + w / 2, 62, label, 16, g.MUTED, 700, "middle"))
    # Pouces : les compteurs montent (3 en l'air, 1 vers le bas).
    for side, (ic, color, cx, n) in enumerate((("thumbs-up", GREEN, 140, 3), ("thumbs-down", RED, 280, 1))):
        css += [f"  .th{side} {{ transform-box: fill-box; transform-origin: center; animation: th{side} 10s ease-out infinite; }}"]
        hits = [8 + k * 9 for k in range(n)] if side == 0 else [22]
        frames = " ".join(f"{h}% {{ transform: none; }} {h + 1.5}% {{ transform: scale(1.25) rotate({-12 if side == 0 else 12}deg); }} {h + 4}% {{ transform: none; }}" for h in hits)
        css.append(f"  @keyframes th{side} {{ {frames} }}")
        body.append(f'<g class="th{side}"><circle cx="{cx}" cy="150" r="46" fill="{color}" fill-opacity=".12" stroke="{color}" stroke-width="2.5"/>{icon(ic, cx, 150, 44, color, 2)}</g>')
        for k in range(n + 1):
            start = 0 if k == 0 else hits[k - 1] + 1.5
            stop = hits[k] + 1.5 if k < n else 95
            name = f"c{side}{k}"
            if k == n:
                css += [f"  .{name} {{ animation: {name} 10s linear infinite; }}", f"  @keyframes {name} {{ 0%, {start - 0.01:.2f}% {{ opacity: 0; }} {start:.2f}%, 95% {{ opacity: 1; }} 100% {{ opacity: 0; }} }}"]
            else:
                css += [f"  .{name} {{ opacity: 0; animation: {name} 10s linear infinite; }}", f"  @keyframes {name} {{ 0%, {stop - 0.01:.2f}% {{ opacity: {1 if k == 0 or start <= 0 else 0}; }} {stop:.2f}%, 100% {{ opacity: 0; }} }}" if k == 0 else
                        f"  @keyframes {name} {{ 0%, {start - 0.01:.2f}% {{ opacity: 0; }} {start:.2f}%, {stop - 0.01:.2f}% {{ opacity: 1; }} {stop:.2f}%, 100% {{ opacity: 0; }} }}"]
            body.append(f'<g class="{name}">{text(cx, 236, str(k), 30, g.TEXT, 800, "middle")}</g>')
    # Titres : un par un, chacun claque au centre du panneau.
    for k, (emoji, name, rule) in enumerate(TITLES):
        start = 4 + k * 18.5
        css += [
            f"  .ti{k} {{ transform-box: fill-box; transform-origin: center; animation: ti{k} 10s ease-out infinite; }}",
            "  " + window(f"ti{k}", start, start + 15, "opacity: 0; transform: scale(.5) rotate(-8deg)", "opacity: 1; transform: none", dur=2.5),
        ]
        color = [BLUE, YELLOW, CYAN, "#84cc16", VIOLET][k]
        body.append(f'<g class="ti{k}"><text x="600" y="150" font-size="64" text-anchor="middle">{emoji}</text>'
                    f'{text(600, 206, name, 28, color, 800, "middle")}{text(600, 236, rule, 15, g.MUTED, anchor="middle")}</g>')
    # Stats : barres des styles qui se remplissent.
    genres = [("Rap/Hip Hop", 38, PINK), ("Pop", 21, BLUE), ("Rock", 14, RED), ("Électro", 9, CYAN), ("R&B", 7, VIOLET)]
    for k, (label, pct, color) in enumerate(genres):
        y = 96 + k * 34
        css += [
            f"  .gb{k} {{ transform-box: fill-box; transform-origin: left center; animation: gb{k} 10s cubic-bezier(.2,.8,.2,1) infinite; }}",
            "  " + appear(f"gb{k}", 6 + k * 4, hidden="transform: scaleX(0)", shown="transform: none", dur=8),
        ]
        body.append(text(850, y + 5, label, 15, g.TEXT))
        body.append(f'<rect x="950" y="{y - 9}" width="146" height="18" rx="9" fill="#202027"/>')
        body.append(f'<g class="gb{k}"><rect x="950" y="{y - 9}" width="{146 * pct / 40:.1f}" height="18" rx="9" fill="{color}"/></g>')
        body.append(text(1140, y + 5, f"{pct} %", 13, g.MUTED, anchor="end", font=MONO))
    return frame(
        W, H, "Pouces, titres et statistiques",
        "Les pouces en l'air et vers le bas sur un morceau ; les titres de fin de partie un par un (Oreille absolue, L'éclair, Meilleurs goûts, Goûts de chiotte, Mystère ambulant) ; les styles de ses morceaux dans Mes stats (exemple).",
        "\n".join(css), "\n".join(body), ".ti1, .ti2, .ti3, .ti4 { opacity: 0; }",
    )


# ---------------------------------------------------------------------------
# Sauvegarde : data/accounts copié dans sauvegardes/<date>, puis ailleurs (clé USB, cloud).


def sauvegarde() -> str:
    W, H = 1200, 290
    xs = [170, 600, 1030]
    cy = 112
    css = ["  .flow { animation: flow 1s linear infinite; }", "  @keyframes flow { to { stroke-dashoffset: -12; } }"]
    body = [
        icon("folder-lock", xs[0], cy, 96, PINK, 1.6),
        text(xs[0], cy + 80, "data/accounts/", 18, g.TEXT, 700, "middle", font=MONO),
        text(xs[0], cy + 104, "profils, photos, stats, base SQLite", 15, g.MUTED, anchor="middle"),
        icon("archive", xs[1], cy, 96, BLUE, 1.6),
        text(xs[1], cy + 80, "sauvegardes/2026-11-13_20h00/", 18, g.TEXT, 700, "middle", font=MONO),
        text(xs[1], cy + 104, "npm run sauvegarde  ·  --garder 10", 15, g.MUTED, anchor="middle", font=MONO),
        icon("usb", xs[2] - 44, cy, 72, RED, 1.8),
        icon("cloud-upload", xs[2] + 44, cy, 72, RED, 1.8),
        text(xs[2], cy + 80, "et ailleurs", 18, g.TEXT, 700, "middle"),
        text(xs[2], cy + 104, "clé USB, cloud", 15, g.MUTED, anchor="middle"),
    ]
    for k, (a, b) in enumerate(((xs[0] + 70, xs[1] - 74), (xs[1] + 74, xs[2] - 96))):
        body.append(f'<path class="flow" d="M{a} {cy}H{b - 8}" stroke="{g.MUTED}" stroke-width="3" stroke-dasharray="4 8" stroke-linecap="round"/>')
        body.append(f'<path d="M{b - 12} {cy - 8}l8 8l-8 8" fill="none" stroke="{g.MUTED}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>')
        for j in range(3):
            name = f"f{k}{j}"
            css += [
                f"  .{name} {{ animation: {name} 3s ease-in-out {-(j * 1.0 + k * 0.5):.1f}s infinite; }}",
                f"  @keyframes {name} {{ 0% {{ transform: translate({a}px, {cy - 30}px); opacity: 0; }} 15%, 80% {{ opacity: 1; }} "
                f"100% {{ transform: translate({b - 30}px, {cy - 30}px); opacity: 0; }} }}",
            ]
            body.append(f'<g class="pk"><g class="{name}">{icon("file", 15, 15, 30, [PINK, BLUE, RED][j], 1.8)}</g></g>')
    chips = [("make maj fait une sauvegarde avant", "refresh-cw", BLUE), ("npm run verifier-supabase", "database", GREEN), ("npm run migrer-bibliotheques", "list-music", PINK)]
    widths = [len(c[0]) * 16 * 0.53 + 58 for c in chips]
    x = (W - sum(widths) - 2 * 18) / 2
    for (label, ic, c), w in zip(chips, widths):
        svg, _ = chip(x + w / 2, 258, label, ic, c)
        body.append(svg)
        x += w + 18
    return frame(
        W, H, "Sauvegarde et migration",
        "npm run sauvegarde copie data/accounts (profils, photos, stats, base SQLite) dans sauvegardes/ avec la date, à recopier ensuite sur une clé USB ou dans le cloud. make maj sauvegarde avant chaque mise à jour.",
        "\n".join(css), "\n".join(body), ".pk { display: none; }",
    )


def main() -> None:
    DOC.mkdir(parents=True, exist_ok=True)
    LOGO.mkdir(parents=True, exist_ok=True)
    bungee = g.load_font()
    fredoka = load_fredoka()
    files = {
        DOC / "installer-etapes.svg": installer(),
        DOC / "terminal.svg": terminal(),
        DOC / "simulation-bots.svg": simulation(),
        DOC / "reseau-local.svg": reseau(),
        DOC / "deroule-manche.svg": deroule(),
        DOC / "points.svg": points(),
        DOC / "annonces.svg": annonces(bungee),
        DOC / "import-bibliotheque.svg": bibliotheques(),
        DOC / "profil-carte.svg": profils(),
        DOC / "mode-paroles.svg": mode_paroles(),
        DOC / "pouces-titres.svg": pouces_titres(),
        DOC / "sauvegarde.svg": sauvegarde(),
        LOGO / "shazanny.svg": logo_square(),
        LOGO / "shazanny-transparent.svg": logo_square(transparent=True),
        LOGO / "shazanny-horizontal.svg": logo_horizontal(fredoka),
        LOGO / "shazanny-anime.svg": logo_animated(fredoka),
    }
    for i, (name, _, color) in enumerate(HUB):
        files[DOC / "icones" / f"{name}.svg"] = tile(i, name, color)
    for path, content in files.items():
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(content, encoding="utf-8", newline="\n")
        print(f"{path.relative_to(g.OUT)} : {len(content.encode()) // 1024} Ko")
    if "--png" in sys.argv:
        export_png(LOGO / "shazanny.svg", LOGO / "shazanny-512.png")
        print("logo/shazanny-512.png")


if __name__ == "__main__":
    main()
