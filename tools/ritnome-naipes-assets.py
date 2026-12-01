#!/usr/bin/env python3
"""Builds the Naipes Boricuas card assets used by Ritnome (Solitario Boricua) from the approved deck.

Source: naipes-boricuas repository, public/deck/la-isla (deck.json + 1024x1536 WebP faces and backs, approved
commit 4205b4a). Output (in the ritnome-bpm site): naipes/cards/<code>.webp (400x600, table play),
naipes/large/<code>.webp (768x1152, artwork enlargement) and naipes/deck.json.

Only the image background outside each card's rounded corners is made transparent (corner flood fill limited to
each corner, plus one uniform rounded edge) so every card sits cleanly on the green table. The artwork is never
cropped, stretched, redrawn or recoloured.

  python3 tools/ritnome-naipes-assets.py <naipes-boricuas checkout> <ritnome-bpm checkout>
"""
import json, os, sys, hashlib
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as nd

SRC, SITE = sys.argv[1], sys.argv[2]
DECK = os.path.join(SRC, 'public/deck/la-isla')
OUT = os.path.join(SITE, 'naipes')
SIZES = {'cards': (400, 600, 82), 'large': (768, 1152, 84)}
CORNER_BOX = 150      # px at 1024 wide: only the four corner regions are examined
RADIUS = 56           # uniform rounded edge at 1024 wide (cards that run edge to edge get rounded corners)

def clean(path):
    im = Image.open(path).convert('RGBA')
    a = np.asarray(im).astype(int)
    h, w = a.shape[:2]
    alpha = a[..., 3].copy()
    rgb = a[..., :3]
    for (y, x) in [(0, 0), (0, w - 1), (h - 1, 0), (h - 1, w - 1)]:
        y0, y1 = (0, CORNER_BOX) if y == 0 else (h - CORNER_BOX, h)
        x0, x1 = (0, CORNER_BOX) if x == 0 else (w - CORNER_BOX, w)
        sub = rgb[y0:y1, x0:x1]
        c = rgb[y, x]
        near = np.abs(sub - c).sum(-1) < 48
        lab, _ = nd.label(near)
        seed = lab[y - y0, x - x0]
        if seed:
            alpha[y0:y1, x0:x1][lab == seed] = 0
    mask = Image.new('L', (w, h), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, w - 1, h - 1), radius=RADIUS, fill=255)
    m = np.minimum(alpha, np.asarray(mask))
    m = np.asarray(Image.fromarray(m.astype('uint8')).filter(ImageFilter.GaussianBlur(1.0)))
    a[..., 3] = np.minimum(m, a[..., 3])
    return Image.fromarray(a.astype('uint8'), 'RGBA')

def main():
    deck = json.load(open(os.path.join(DECK, 'deck.json'), encoding='utf8'))
    assert deck['counts']['faces'] == 54 and deck['counts']['missing'] == 0 and len(deck['backs']) == 6, 'deck is not complete'
    for d in SIZES:
        os.makedirs(os.path.join(OUT, d), exist_ok=True)
    def build(item):
        code = item['code'].lower()
        img = clean(os.path.join(SRC, 'public', item['image'].lstrip('/')))
        for d, (w, h, q) in SIZES.items():
            img.resize((w, h), Image.LANCZOS).save(os.path.join(OUT, d, code + '.webp'), 'WEBP', quality=q, method=6)
        return {'cards': f'/naipes/cards/{code}.webp', 'large': f'/naipes/large/{code}.webp'}
    faces = []
    for f in deck['faces']:
        p = build(f)
        faces.append({k: f[k] for k in ('code', 'kind', 'rank', 'suit', 'suitName', 'symbol', 'color', 'title')} | {'image': p['cards'], 'large': p['large']})
    backs = []
    for b in deck['backs']:
        p = build(b)
        backs.append({'code': b['code'], 'edition': b['edition'], 'title': b['title'], 'image': p['cards'], 'large': p['large']})
    out = {'deck': 'la-isla', 'name': {'es': 'Naipes Boricuas · La Isla', 'en': 'Naipes Boricuas · La Isla'},
           'source': {'repository': 'hooporiapr-oss/naipes-boricuas', 'manifest': 'public/deck/la-isla/deck.json',
                      'sha256': hashlib.sha256(open(os.path.join(DECK, 'deck.json'), 'rb').read()).hexdigest()},
           'sizes': {'cards': [400, 600], 'large': [768, 1152]}, 'faces': faces, 'backs': backs}
    with open(os.path.join(OUT, 'deck.json'), 'w', encoding='utf8') as fh:
        json.dump(out, fh, ensure_ascii=False, indent=1); fh.write('\n')
    print(f"{len(faces)} faces, {len(backs)} backs -> {OUT}")

main()
