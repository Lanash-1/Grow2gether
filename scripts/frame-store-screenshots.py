#!/usr/bin/env python3
"""Frames phone screenshots for the Play Store listing.

Play refuses screenshots more than twice as tall as they are wide, which a
modern phone's are. This sets each one on the app's yellow, in a picture
exactly twice as tall as wide, and writes them to store/ in name order:

    adb exec-out screencap -p > shots/1-today.png      # and so on
    python3 scripts/frame-store-screenshots.py shots

Rendering needs Google Chrome, run headless with a profile of its own.
"""
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
WIDTH, HEIGHT = 1242, 2484


def main() -> None:
    if len(sys.argv) != 2 or not Path(sys.argv[1]).is_dir():
        sys.exit('Give the folder of screenshots: scripts/frame-store-screenshots.py <folder>')
    if not Path(CHROME).exists():
        sys.exit('Google Chrome is needed to frame the screenshots.')
    shots = sorted(Path(sys.argv[1]).resolve().glob('*.png'))
    out = ROOT / 'store'
    out.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory() as profile:
        for number, shot in enumerate(shots, start=1):
            page = Path(profile) / 'page.html'
            page.write_text(
                '<!doctype html><html><body style="margin:0;background:#FFC531;'
                f'width:{WIDTH}px;height:{HEIGHT}px;display:flex;align-items:center;'
                'justify-content:center">'
                f'<img src="{shot.as_uri()}" style="height:{HEIGHT - 120}px;border-radius:64px;'
                'border:8px solid #1F1A3A;box-shadow:0 14px 0 #1F1A3A"></body></html>'
            )
            target = out / f'screenshot-{number}.png'
            subprocess.run(
                [
                    CHROME, '--headless=new', '--disable-gpu', '--hide-scrollbars',
                    f'--user-data-dir={profile}/chrome', '--force-device-scale-factor=1',
                    f'--window-size={WIDTH},{HEIGHT}', f'--screenshot={target}', page.as_uri(),
                ],
                check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
            )
            print(f'{target.relative_to(ROOT)}  from {shot.name}')


if __name__ == '__main__':
    main()
