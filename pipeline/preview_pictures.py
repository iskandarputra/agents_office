"""Makes the smaller pictures for the preview on a website, into tools/light/. Phones close a page that takes too much memory.
tools/preview.mjs puts them in place of the big ones. The app keeps those. Run it again after changing site/tex or site/people:
    python pipeline/preview_pictures.py        needs Pillow
"""
import hashlib, json, shutil
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SITE, OUT = ROOT / 'site', ROOT / 'tools' / 'light'


def small(f):
    p, to = SITE / f, OUT / f
    with Image.open(p) as im:
        w, h = im.size
        if max(w, h) <= 512:
            return None
        to.parent.mkdir(parents=True, exist_ok=True)
        im = im.resize((w // 2, h // 2), Image.LANCZOS)
        if p.suffix == '.jpg':
            im.save(to, quality=88, subsampling=0, optimize=True)  # the light of the room: no blocks in it
        else:
            im.save(to, quality=82, method=6)
    return f, hashlib.sha256(p.read_bytes()).hexdigest()[:16]


if __name__ == '__main__':
    shutil.rmtree(OUT, ignore_errors=True)
    files = sorted(p.relative_to(SITE).as_posix() for d in ('tex', 'people') for p in (SITE / d).iterdir() if p.suffix in ('.webp', '.jpg'))
    with ProcessPoolExecutor(8) as pool:
        made = dict(x for x in pool.map(small, files) if x)
    # what each was made from: the preview leaves out one that is out of date
    (OUT / 'made-from.json').write_text(json.dumps(made, indent=1) + '\n')
    print(len(made), 'pictures,', round(sum(p.stat().st_size for p in OUT.rglob('*') if p.is_file()) / 1e6, 1), 'MB')
