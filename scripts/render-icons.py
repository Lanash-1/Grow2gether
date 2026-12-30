#!/usr/bin/env python3
"""Draws the app's icons from the one character in assets/brand/icon.svg.

Writes an SVG for each icon to assets/brand and renders the PNGs the apps use
to assets/images and public/icons. Rendering needs Google Chrome, which is
run headless with a profile of its own:

    python3 scripts/render-icons.py
"""
import re
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BRAND = ROOT / 'assets' / 'brand'
IMAGES = ROOT / 'assets' / 'images'
WEB = ROOT / 'public' / 'icons'
CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'

SUN = '#FFC531'
SOURCE = (BRAND / 'icon.svg').read_text()
# The character, as drawn in its own 200-unit box: it spans x 34..166 and
# y 10..188, so its middle is (100, 99).
CHARACTER = re.search(r'<g transform="[^"]*">(.*?)</g>', SOURCE, re.S).group(1).strip()
MIDDLE = (100, 99)


def silhouette(color: str) -> str:
    """The character as one flat shape, with eyes and mouth cut out of it."""
    return f'''<defs>
      <mask id="face" maskUnits="userSpaceOnUse" x="0" y="0" width="200" height="200">
        <rect width="200" height="200" fill="#fff"/>
        <circle cx="78" cy="118" r="11" fill="#000"/>
        <circle cx="122" cy="118" r="11" fill="#000"/>
        <path d="M88 137 Q100 159 112 137 Z" fill="#000" stroke="#000" stroke-width="5" stroke-linejoin="round"/>
      </mask>
    </defs>
    <g mask="url(#face)" fill="{color}" stroke="{color}" stroke-linejoin="round" stroke-linecap="round">
      <path d="M100 60 L100 36" stroke-width="7" fill="none"/>
      <path d="M100 38 C112 14 138 10 148 17 C146 37 123 49 100 38 Z" stroke-width="5"/>
      <path d="M100 42 C91 25 71 21 62 27 C65 43 83 51 100 42 Z" stroke-width="5"/>
      <ellipse cx="76" cy="180" rx="15" ry="8" stroke-width="5"/>
      <ellipse cx="124" cy="180" rx="15" ry="8" stroke-width="5"/>
      <path d="M100 52 C141 52 166 84 166 122 C166 160 139 180 100 180 C61 180 34 160 34 122 C34 84 59 52 100 52 Z" stroke-width="6"/>
    </g>'''


def picture(inner: str, scale: float, background: str | None = None) -> str:
    """A 512-unit square with the drawing in its middle at the given scale."""
    x, y = 256 - MIDDLE[0] * scale, 256 - MIDDLE[1] * scale
    rect = f'\n  <rect width="512" height="512" fill="{background}"/>' if background else ''
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">{rect}\n'
        f'  <g transform="translate({x:g} {y:g}) scale({scale:g})">\n    {inner}\n  </g>\n</svg>\n'
    )


# name: (drawing, [(file to write, pixels)])
ICONS = {
    # A launcher shows the middle two thirds of these layers for certain, and
    # may cut the rest to any shape.
    'android-foreground': (picture(CHARACTER, 1.6), [(IMAGES / 'android-icon-foreground.png', 1024)]),
    'android-monochrome': (
        picture(silhouette('#000000'), 1.6),
        [(IMAGES / 'android-icon-monochrome.png', 432)],
    ),
    # The character alone, filling the picture.
    'splash': (picture(CHARACTER, 2.6), [(IMAGES / 'splash-icon.png', 512)]),
    # Android draws a notification's icon from its shape alone.
    'notification': (
        picture(silhouette('#FFFFFF'), 2.6),
        [(IMAGES / 'notification-icon.png', 96)],
    ),
}
# The full icon, on its yellow square, is the source file itself.
FULL = [
    (IMAGES / 'icon.png', 1024),
    (IMAGES / 'favicon.png', 96),
    (WEB / 'icon-192.png', 192),
    (WEB / 'icon-512.png', 512),
    (WEB / 'apple-touch-icon.png', 180),
]


def render(svg: Path, png: Path, pixels: int, profile: str) -> None:
    page = Path(profile) / 'page.html'
    page.write_text(
        '<!doctype html><html><body style="margin:0;background:transparent">'
        f'<img src="{svg.as_uri()}" width="{pixels}" height="{pixels}" style="display:block">'
        '</body></html>'
    )
    subprocess.run(
        [
            CHROME, '--headless=new', '--disable-gpu', '--hide-scrollbars',
            f'--user-data-dir={profile}/chrome', '--force-device-scale-factor=1',
            f'--window-size={pixels},{pixels}', '--default-background-color=00000000',
            f'--screenshot={png}', page.as_uri(),
        ],
        check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    print(f'{png.relative_to(ROOT)}  {pixels}px')


def main() -> None:
    if not Path(CHROME).exists():
        sys.exit('Google Chrome is needed to render the icons.')
    with tempfile.TemporaryDirectory() as profile:
        for name, (drawing, outputs) in ICONS.items():
            svg = BRAND / f'{name}.svg'
            svg.write_text(drawing)
            for png, pixels in outputs:
                render(svg, png, pixels, profile)
        for png, pixels in FULL:
            render(BRAND / 'icon.svg', png, pixels, profile)


if __name__ == '__main__':
    main()
