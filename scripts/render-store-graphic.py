#!/usr/bin/env python3
"""Draws the Play Store feature graphic (1024 x 500) to store/feature-graphic.png.

Uses the character from assets/brand/icon.svg and the app's own fonts.
Rendering needs Google Chrome, run headless with a profile of its own:

    python3 scripts/render-store-graphic.py
"""
import re
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
FONTS = ROOT / 'node_modules' / '@expo-google-fonts'
SOURCE = (ROOT / 'assets' / 'brand' / 'icon.svg').read_text()
CHARACTER = re.search(r'<g transform="[^"]*">(.*?)</g>', SOURCE, re.S).group(1).strip()

PAGE = f'''<!doctype html>
<html>
<head>
<style>
  @font-face {{ font-family: Fredoka; src: url("{(FONTS / 'fredoka/700Bold/Fredoka_700Bold.ttf').as_uri()}"); }}
  @font-face {{ font-family: Nunito; src: url("{(FONTS / 'nunito/700Bold/Nunito_700Bold.ttf').as_uri()}"); }}
  body {{ margin: 0; width: 1024px; height: 500px; background: #FFC531; overflow: hidden;
         display: flex; align-items: center; color: #1F1A3A; }}
  .buddy {{ width: 370px; height: 370px; margin-left: 48px; flex: none; }}
  .words {{ margin-left: 28px; }}
  h1 {{ font: 82px/1 Fredoka; margin: 0 0 22px; letter-spacing: -1px; }}
  p {{ font: 34px/1.3 Nunito; margin: 0; max-width: 520px; }}
</style>
</head>
<body>
  <svg class="buddy" viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg">
    <ellipse cx="100" cy="190" rx="52" ry="6" fill="#1F1A3A" opacity="0.14"/>
    {CHARACTER}
  </svg>
  <div class="words">
    <h1>Grow2gether</h1>
    <p>Build habits with friends who will not let you skip them.</p>
  </div>
</body>
</html>
'''


def main() -> None:
    if not Path(CHROME).exists():
        sys.exit('Google Chrome is needed to render the graphic.')
    out = ROOT / 'store' / 'feature-graphic.png'
    out.parent.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory() as profile:
        page = Path(profile) / 'page.html'
        page.write_text(PAGE)
        subprocess.run(
            [
                CHROME, '--headless=new', '--disable-gpu', '--hide-scrollbars',
                f'--user-data-dir={profile}/chrome', '--force-device-scale-factor=1',
                '--window-size=1024,500', '--virtual-time-budget=2000',
                f'--screenshot={out}', page.as_uri(),
            ],
            check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        )
    print(out.relative_to(ROOT))


if __name__ == '__main__':
    main()
