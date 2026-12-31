# Builds public/portraits/<id>.webp: transparent head-and-shoulders cut-outs for the home cards, and
# public/portraits/index.json listing who has one and where each photo came from.
#
# Photos: official congressional portraits (public domain, U.S. government works) from
# https://github.com/unitedstates/images, for everyone in research.json with a Bioguide ID (the toss-up nominees in
# liteRaces too, keyed by their FEC candidate ID, as the Races page shows them) and every other sitting senator
# in public/senate.json (from scripts/build-senate.mjs) and every member of the House in public/house.json (from
# scripts/build-house.mjs). Other photos, supplied
# for use here, are kept in data/portraits/ and listed in scripts/portrait-extra.json, which takes precedence:
#   {"<person id>": {"file": "data/portraits/<id>.jpg", "credit": "Photo: <who>, used with permission", "url": optional}}
# For a photo whose cut-out keeps a halo of a light background, add "tighten": true (refit the edge to the photo's own
# colors), "tighten": "left" or "right" (only that side of the photo, keeping the hair on top),, "erase": [[x0, y0, x1, y1]] (clear a stray mark in the finished 264 x 312 picture), and/or "choke": <px> (trim
# that many output pixels off the edge). Where the outline strays into a background of a similar color (blond hair against
# a light wall), "model": 1 uses MediaPipe's other segmentation model; where a checked shirt steps the edge, "smooth": true
# follows the outline more loosely. Where a red flag stripe is kept beside the jaw or collar, "clear": "red" drops it, and
# where a bright background shows through the hair, "clear": "light" paints it over with the hair (above the eyes only).
# For something wider than the frame on one
# side, such as a hat brim, "nudge": <px> moves the portrait sideways (positive is right) without changing its size;
# if it is wider than the whole frame, "zoom": <factor below 1> shrinks that portrait to fit.
# "hires": true also writes <id>@2x.webp, the same picture at twice the size, which the share card uses.
# A supplied photo that already has a transparent background (a PNG cut-out) keeps its own outline.
# {"<id>": {"skip": "<why>"}} leaves someone on initials, for an official photo that can't be cut out (cropped at the chin).
# Add "lookup": false when the reason is that their Wikipedia photo was looked at and can't be used, so that
# npm run portraits:fetch (scripts/fetch-portrait-photos.mjs) doesn't fetch it again.
# People with neither keep the initials circle.
#
# Outlines made elsewhere: data/portraits/masks/<id>.webp is a person's outline from Adobe's background remover (white is
# the person), and data/portraits/masks/index.json says which photo it was made from (its SHA-1) and where it sits on that
# photo. It is used only while the photo is still that same file: supply a new photo and the outline is ignored, and the
# steps below make one. With an outline, "tighten", "model", "smooth" and "clear" do nothing.
#
# Each photo's background is removed with MediaPipe selfie segmentation, and the face is found with MediaPipe face
# detection so every portrait is framed the same way: same eye height, same distance between the eyes.
#
#   python3 -m venv .local/pv && .local/pv/bin/pip install mediapipe==0.10.35 pillow opencv-python-headless numpy
#   .local/pv/bin/python scripts/build-portraits.py            downloads photos into .local/portraits/
#   .local/pv/bin/python scripts/build-portraits.py --refresh  downloads them again
#   .local/pv/bin/python scripts/build-portraits.py --only osborn,alme   rebuilds just those, keeping the rest
import hashlib, json, os, sys, urllib.request
from datetime import date

import cv2
import mediapipe as mp
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = os.path.join(ROOT, '.local', 'portraits')
OUT = os.environ.get('PORTRAIT_OUT') or os.path.join(ROOT, 'public', 'portraits')  # PORTRAIT_OUT: build somewhere else, to try a change
MASKS = os.path.join(ROOT, 'data', 'portraits', 'masks')
BASE = 'https://raw.githubusercontent.com/unitedstates/images/gh-pages/congress'
SIZES = ('450x550', 'original')  # the full-size original often shows more of the head and shoulders
OFFICIAL = 'Official congressional portrait (public domain), via the unitedstates/images project'

# Output canvas: 3x the card's 88 x 104 px portrait box. Eyes are centered at EYE_Y, EYE_GAP px apart.
W, H, EYE_Y, EYE_GAP = 264, 312, 124, 50
AUTOZOOM_CAP = float(os.environ.get('AUTOZOOM_CAP') or 1.25)  # 1 = every head the same size, whatever the crop


def fetch(bioguide, size):
    folder = os.path.join(CACHE, size)
    os.makedirs(folder, exist_ok=True)
    path, url = os.path.join(folder, bioguide + '.jpg'), f'{BASE}/{size}/{bioguide}.jpg'
    if '--refresh' in sys.argv and os.path.exists(path):
        os.remove(path)
    if not os.path.exists(path):
        try:
            with urllib.request.urlopen(url, timeout=60) as r:
                data = r.read()
        except Exception:
            return None
        with open(path, 'wb') as f:
            f.write(data)
    return path, url


MODELS = os.path.join(ROOT, '.local', 'mp-models')
MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/'
MODEL_PATH = {
    'selfie_segmenter': 'image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite',
    'selfie_segmenter_landscape': 'image_segmenter/selfie_segmenter_landscape/float16/latest/selfie_segmenter_landscape.tflite',
    'blaze_face_short_range': 'face_detector/blaze_face_short_range/float16/latest/blaze_face_short_range.tflite',
    'blaze_face_full_range': 'face_detector/blaze_face_full_range/float16/latest/blaze_face_full_range.tflite',
}


def model_file(name):
    """MediaPipe 0.10.30 and later dropped mp.solutions; its models are plain files, downloaded once into .local/mp-models."""
    path = os.path.join(MODELS, name + '.tflite')
    if not os.path.exists(path):
        os.makedirs(MODELS, exist_ok=True)
        with urllib.request.urlopen(MODEL_URL + MODEL_PATH[name], timeout=120) as r:
            data = r.read()
        with open(path + '.part', 'wb') as f:
            f.write(data)
        os.replace(path + '.part', path)
    return path


def mp_image(rgb):
    return mp.Image(image_format=mp.ImageFormat.SRGB, data=np.ascontiguousarray(rgb))


class Segmenter:
    """process(rgb) -> the person's probability, 0..1, one value per pixel."""
    def __init__(self, name):
        from mediapipe.tasks.python import vision, BaseOptions
        self.s = vision.ImageSegmenter.create_from_options(vision.ImageSegmenterOptions(
            base_options=BaseOptions(model_asset_path=model_file(name)), output_confidence_masks=True, output_category_mask=False))

    def process(self, rgb):
        return np.array(self.s.segment(mp_image(rgb)).confidence_masks[0].numpy_view(), dtype=np.float32).reshape(rgb.shape[:2])


class Detector:
    """process(rgb) -> the faces found (bounding_box in pixels; keypoints 0 = right eye, 1 = left eye, as 0..1 of the photo)."""
    def __init__(self, name):
        from mediapipe.tasks.python import vision, BaseOptions
        self.d = vision.FaceDetector.create_from_options(vision.FaceDetectorOptions(
            base_options=BaseOptions(model_asset_path=model_file(name)), min_detection_confidence=0.5))

    def process(self, rgb):
        return self.d.detect(mp_image(rgb)).detections


def save_webp(img, path):
    """Written to a side file, read back, then moved into place, so a stop halfway (npm start restarted while the job runs)
    can never leave an empty or cut-off portrait over a good one."""
    tmp = path + '.part'
    img.save(tmp, 'WEBP', quality=82, method=6)
    with Image.open(tmp) as check:
        check.load()
    os.replace(tmp, path)


def eyes(rgb, detectors):
    for detector in detectors:  # the full-range model first, then the close-up one, which finds tightly framed faces
        faces = detector.process(rgb)
        if faces:
            break
    else:
        return None
    # The largest face is the person; a smaller one can be a painting or poster behind them.
    d = max(faces, key=lambda d: d.bounding_box.width)
    k = d.keypoints  # 0 = right eye, 1 = left eye
    h, w = rgb.shape[:2]
    return (k[0].x * w, k[0].y * h), (k[1].x * w, k[1].y * h)


def extend(rgba, pad_b, pad_s, k):
    """Carry a cropped photo's clothing on past its bottom and side edges, blurred along the edge so it reads as fabric."""
    f = rgba.astype(np.float32)
    f[..., :3] *= f[..., 3:4] / 255  # premultiplied, so transparent pixels add no color
    solid = np.where(f[..., 3:4] >= 217, f, 0)  # only clothing that reaches the edge is carried on, not stray background
    h = f.shape[0]
    bottom = cv2.GaussianBlur(solid[h - 6:].mean(axis=0, keepdims=True), (2 * k + 1, 1), 0)
    # Below the photo, the carried-on clothing blends toward its average color, so stripes such as a shirt and tie fade into
    # the fabric instead of running on, down to the bottom of the frame (the portrait box is a rectangle, so the shoulders
    # run to its edge). It keeps the clothing's own brightness: no shading toward the bottom.
    t = np.minimum(1, np.arange(pad_b, dtype=np.float32) / max(1, 0.9 * k))[:, None, None]
    a = bottom[..., 3:4]
    avg = bottom[..., :3].sum(axis=1, keepdims=True) / max(1e-3, a.sum()) * a  # the average color, at each column's opacity
    edge = solid[h - 3:].mean(axis=0, keepdims=True)  # the photo's own last rows, unblurred, so there is no seam
    below = np.repeat(bottom, pad_b, axis=0)
    below[..., :3] = (1 - t) * edge[..., :3] + t * avg
    f = np.vstack([f, below])
    solid = np.vstack([solid, below])
    left = cv2.GaussianBlur(solid[:, :4].mean(axis=1, keepdims=True), (1, k), 0)
    right = cv2.GaussianBlur(solid[:, -4:].mean(axis=1, keepdims=True), (1, k), 0)
    f = np.hstack([np.repeat(left, pad_s, axis=1), f, np.repeat(right, pad_s, axis=1)])
    a = f[..., 3:4] / 255
    f[..., :3] = np.where(a > 1e-3, f[..., :3] / np.maximum(a, 1e-3), 0)
    return np.clip(f, 0, 255).astype(np.uint8)


def measure(path, detector):
    """Eyes, and how much of the frame the photo covers once scaled (more head room and shoulders is better)."""
    raw = cv2.imread(path, cv2.IMREAD_UNCHANGED)
    if raw is None:
        return None
    if raw.ndim == 2:
        raw = cv2.cvtColor(raw, cv2.COLOR_GRAY2BGR)
    bgr, own = raw[..., :3].copy(), None
    if raw.shape[2] == 4 and (raw[..., 3] < 128).mean() > 0.05:  # already cut out: use its own transparency
        own = raw[..., 3].astype(np.float32) / 255
    rgb = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)
    e = eyes(rgb, detector)
    if not e:
        return None
    (rx, ry), (lx, ly) = e
    gap = abs(lx - rx)
    if gap > 150:  # far more detail than the card needs; shrink first so the cut-out is quick
        f = 150 / gap
        bgr = cv2.resize(bgr, None, fx=f, fy=f, interpolation=cv2.INTER_AREA)
        rgb = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)
        if own is not None:
            own = cv2.resize(own, None, fx=f, fy=f, interpolation=cv2.INTER_AREA)
        (rx, ry), (lx, ly), gap = (rx * f, ry * f), (lx * f, ly * f), 150.0
        e = (rx, ry), (lx, ly)
    s = EYE_GAP / max(1.0, gap)
    cy = (ry + ly) / 2
    cover = min(cy * s, EYE_Y - 20) + min((rgb.shape[0] - cy) * s, H - EYE_Y)
    with open(path, 'rb') as f:
        sha = hashlib.sha1(f.read()).hexdigest()
    return {'bgr': bgr, 'rgb': rgb, 'own': own, 'eyes': e, 'gap': gap, 'cover': cover, 'sha': sha}


def saved_outline(m, person, masks):
    """The outline kept for this photo (see "Outlines made elsewhere" above), laid over the measured photo, or None."""
    entry = masks.get(person)
    if not entry or m['sha'] != entry['sha1']:
        return None
    mask = cv2.imread(os.path.join(MASKS, person + '.webp'), cv2.IMREAD_GRAYSCALE)
    if mask is None:
        return None
    h, w = m['bgr'].shape[:2]
    # "at" is [scale, x, y]: a point at x of the photo's width is at scale * x + at[1] on the outline. Past the outline's
    # own edge its last pixels carry on, so clothing below it stays part of the person.
    scale, x, y = entry['at']
    alpha = cv2.warpAffine(mask, np.float32([[scale / w, 0, x], [0, scale / w, y]]), (w, h),
                           flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_REPLICATE).astype(np.float32) / 255
    # The outline goes soft in the last few pixels before the photo's bottom and side edges, which would show as a pale line where the
    # clothing is carried on (extend): use the outline just inside instead.
    b = max(2, round(m['gap'] * 0.07))
    return np.pad(alpha[:h - b, b:w - b], ((0, b), (b, b)), mode='edge')


def tighten(bgr, mask, r):
    """Refit the person's outline to the photo's own colors (GrabCut), starting from the segmentation."""
    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (4 * r + 1, 4 * r + 1))
    gc = np.where(mask > 0.5, cv2.GC_PR_FGD, cv2.GC_PR_BGD).astype(np.uint8)
    gc[cv2.erode((mask > 0.9).astype(np.uint8), k) > 0] = cv2.GC_FGD
    gc[cv2.dilate((mask > 0.1).astype(np.uint8), k) == 0] = cv2.GC_BGD
    # GrabCut starts from OpenCV's shared random generator: reset it, so a portrait comes out the same whichever other
    # portraits were built before it in the run.
    cv2.setRNGSeed(0)
    cv2.grabCut(bgr, gc, None, np.zeros((1, 65)), np.zeros((1, 65)), 5, cv2.GC_INIT_WITH_MASK)
    return np.isin(gc, (cv2.GC_FGD, cv2.GC_PR_FGD)).astype(np.float32)


def defringe(rgb, alpha, sigma):
    """Edge pixels carry some of the old background's color; give them the person's own color from just inside."""
    solid = (alpha > 0.95).astype(np.float32)
    fg = np.zeros_like(rgb, dtype=np.float32)
    for sg in (sigma, sigma * 4):  # near the person first, then further out for anything left
        den = cv2.GaussianBlur(solid, (0, 0), sg)
        num = cv2.GaussianBlur(rgb.astype(np.float32) * solid[..., None], (0, 0), sg)
        est = num / np.maximum(den, 1e-6)[..., None]
        fill = (den > 0.02) & (fg.sum(axis=2) == 0)
        fg[fill] = est[fill]
    w = np.clip((0.95 - alpha) / 0.95, 0, 1)[..., None] * (fg.sum(axis=2) > 0)[..., None]
    return np.clip(rgb * (1 - w) + fg * w, 0, 255).astype(np.uint8)


def cutout(m, segmenter, opts):
    bgr, rgb = m['bgr'], m['rgb']
    if m['own'] is not None:
        alpha = m['own']
    else:
        mask = segmenter.process(rgb).astype(np.float32)
        if opts.get('tighten'):
            fit = tighten(bgr, mask, max(2, int(m['gap'] / 20)))
            # "tighten": "left" or "right" refits only that side of the photo, as seen (past one eye gap from the face's
            # center), so a bright background beside one ear is cleared without trimming the hair on top.
            side = opts['tighten'] if opts['tighten'] in ('left', 'right') else None
            if side:
                (rx, _), (lx, _) = m['eyes']
                cut = int((rx + lx) / 2 + (m['gap'] if side == 'right' else -m['gap']))
                cols = np.arange(mask.shape[1])[None, :]
                fit = np.where(cols >= cut if side == 'right' else cols < cut, fit, mask)
            mask = fit
        # Snap the soft mask to the photo's own edges (hair, collar), then firm it up. "smooth" snaps more loosely, for a
        # checked or striped shirt whose pattern would otherwise step the edge.
        mask = cv2.ximgproc.guidedFilter(guide=bgr, src=mask, radius=max(4, int(m['gap'] / 16)), eps=1e-2 if opts.get('smooth') else 1e-4)
        alpha = np.clip((mask - 0.35) / 0.3, 0, 1)
        if opts.get('clear'):
            # A red flag stripe touching the outline (under a jaw, beside a collar), or a bright background seen through
            # the hair, can be kept as part of the person. "red" drops strongly red pixels near the edge, anywhere, since
            # lips and a red tie sit well inside the outline. "light" paints near-white pixels near the edge over with
            # the hair around them (cutting them out would leave holes in the hair), only above the eyes, so earrings
            # and white collars stay.
            r, g, b = (rgb[..., i].astype(np.float32) for i in range(3))
            edge = cv2.distanceTransform((alpha > 0.5).astype(np.uint8), cv2.DIST_L2, 5) < 0.4 * m['gap']
            if opts['clear'] == 'red':
                alpha[(r > 110) & (r > 2 * g) & (r > 1.6 * b) & edge] = 0
            else:
                lo, hi = np.minimum(np.minimum(r, g), b), np.maximum(np.maximum(r, g), b)
                hit = (lo > 170) & (hi - lo < 30) & edge
                hit[int(min(m['eyes'][0][1], m['eyes'][1][1])):] = False
                hit = cv2.dilate(hit.astype(np.uint8), np.ones((3, 3), np.uint8), iterations=2)
                rgb = cv2.inpaint(np.ascontiguousarray(rgb), hit, 3, cv2.INPAINT_TELEA)
    matted = os.environ.get('NOMATTE') is None and 'file' in opts and not opts.get('nomatte')
    if matted:
        # A stronger background cut (rembg's IS-Net): removes background only, never redraws the person.
        from rembg import remove, new_session
        global _MATTE
        try:
            _MATTE
        except NameError:
            _MATTE = new_session('isnet-general-use')
        mt = np.array(remove(Image.fromarray(np.ascontiguousarray(rgb)), session=_MATTE, only_mask=True)).astype(np.float32) / 255.0
        alpha_new = np.clip((mt - 0.3) / 0.4, 0, 1).astype(np.float32)
        # The stronger cut sometimes shaves an ear: beside the head (eye level to a bit below the mouth), also keep what the
        # first cut kept, as long as it is part of the person's skin/hair side (within 0.9 gaps of the outer eye).
        ey_ = (m['eyes'][0][1] + m['eyes'][1][1]) / 2
        zone = np.zeros(alpha.shape, np.float32)
        zone[int(ey_ - 0.7 * m['gap']):int(ey_ + 1.3 * m['gap'])] = 1
        xs_ = sorted((m['eyes'][0][0], m['eyes'][1][0]))
        zone[:, :int(xs_[0] - 1.25 * m['gap'])] = 0
        zone[:, int(xs_[1] + 1.25 * m['gap']):] = 0
        alpha = np.maximum(alpha_new, np.minimum(alpha, 1) * zone * (alpha > 0.5))
        if False and opts.get('clear') == 'red':  # off with the new cut: sunlit ears look flag red and were being eaten
            r_, g_, b_ = (rgb[..., i].astype(np.float32) for i in range(3))
            edge_ = cv2.distanceTransform((alpha > 0.5).astype(np.uint8), cv2.DIST_L2, 5) < 0.4 * m['gap']
            alpha[(r_ > 110) & (r_ > 2 * g_) & (r_ > 1.6 * b_) & edge_] = 0
    # Keep only the person: drop loose specks of background the segmentation picked up.
    r = max(2, int(m['gap'] / 20))
    disk = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1))
    core = cv2.morphologyEx((alpha > 0.5).astype(np.uint8), cv2.MORPH_OPEN, disk)  # cut thin bridges to specks
    n, lab, stats, _ = cv2.connectedComponentsWithStats(core, connectivity=8)
    if n > 1:
        body = (lab == 1 + int(np.argmax(stats[1:, cv2.CC_STAT_AREA]))).astype(np.uint8)
        near = cv2.dilate(body, disk, iterations=2)
        # Below the chin there are only clothes, with a smooth edge: keep less around the body there, which also drops
        # thin lines of a light background traced along the shoulders.
        chin = int((m['eyes'][0][1] + m['eyes'][1][1]) / 2 + 1.3 * m['gap'])
        near[chin:] = cv2.dilate(body, np.ones((3, 3), np.uint8), iterations=2)[chin:]
        alpha *= near
    # Small see-through holes beside the ears and jaw are the cut-out wrongly dropping real skin: put the photo's own pixels back.
    if not opts.get('keepholes'):
        hole = (alpha < 0.5).astype(np.uint8)
        hn, hl, hs, hc = cv2.connectedComponentsWithStats(hole, connectivity=4)
        ey = (m['eyes'][0][1] + m['eyes'][1][1]) / 2
        for i in range(1, hn):
            x, y, w, h, a = hs[i]
            if x > 0 and y > 0 and x + w < hole.shape[1] and y + h < hole.shape[0] and a < 0.12 * m['gap'] ** 2 \
                    and ey - 0.5 * m['gap'] < hc[i][1] < ey + 1.6 * m['gap']:
                alpha[hl == i] = 1.0
    s = EYE_GAP / max(1.0, m['gap']) * opts.get('zoom', 1)
    if 'zoom' not in opts:
        # A tight crop leaves part of the frame's bottom as painted-on clothing. Enlarge up to AUTOZOOM_CAP so more of
        # the frame is the real photo; the frame stays the same size for everyone, only the head grows a little.
        real = (rgb.shape[0] - (m['eyes'][0][1] + m['eyes'][1][1]) / 2) * s
        grow = min(AUTOZOOM_CAP, max(1.0, (H - EYE_Y) / max(1.0, real)))
        # ...but never so far that the top of the hair or hat runs off the frame.
        rows = np.where((alpha > 0.5).any(axis=1))[0]
        if len(rows):
            above = (m['eyes'][0][1] + m['eyes'][1][1]) / 2 - rows[0]
            if above * s > EYE_Y - 4:
                grow = 1.0
            else:
                grow = min(grow, (EYE_Y - 4) / (above * s))
        s *= max(1.0, grow)
    if opts.get('choke'):
        c = max(1, round(opts['choke'] / s))
        alpha = cv2.erode(alpha, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * c + 1, 2 * c + 1)))
    rgb = defringe(rgb, alpha, max(1.5, m['gap'] / 30))
    (rx, ry), (lx, ly) = m['eyes']
    cx, cy = (rx + lx) / 2, (ry + ly) / 2
    # A tightly cropped photo ends before the frame does: carry its clothing on to the frame's bottom and side edges, so
    # it reads as more of the jacket rather than a cut-off line.
    pad = int(H / s)
    k = int(m['gap'] * 0.35) | 1
    rgba = extend(np.dstack([rgb, (alpha * 255).astype(np.uint8)]), pad, pad, k)
    t = np.float32([[s, 0, W / 2 + opts.get('nudge', 0) - (cx + pad) * s], [0, s, EYE_Y - cy * s]])
    out = cv2.warpAffine(rgba, t, (W, H), flags=cv2.INTER_AREA if s < 1 else cv2.INTER_CUBIC,
                         borderMode=cv2.BORDER_CONSTANT, borderValue=(0, 0, 0, 0))
    # Edge pixels still carry the old backdrop's colour (a pale fringe on a dark card): repaint the outermost ring of
    # the person with the colour of the solid pixels just inside it. Only colours change, never the shape.
    a_ = out[..., 3]
    solid = (a_ >= 250).astype(np.uint8)
    rk = int(opts.get('ring', 5))
    inner = cv2.erode(solid, np.ones((rk, rk), np.uint8))
    ring = (a_ > 0) & (inner == 0)
    if inner.any() and ring.any():
        w_ = inner.astype(np.float32)
        num = cv2.GaussianBlur(out[..., :3].astype(np.float32) * w_[..., None], (0, 0), 3)
        den = cv2.GaussianBlur(w_, (0, 0), 3)
        fill = num / np.maximum(den, 1e-3)[..., None]
        ok = ring & (den > 0.02)
        out[..., :3][ok] = np.clip(fill[ok], 0, 255).astype(np.uint8)
    # The hand boxes below were drawn for the older cut; on the new cut they would bite real hair and clothes.
    if opts.get('keeppoly'):
        # Put the photo's own pixels back inside hand-traced polygons (an ear the cut dropped).
        full = rgba.copy()
        full[..., 3] = 255
        out2 = cv2.warpAffine(full, t, (W, H), flags=cv2.INTER_AREA if s < 1 else cv2.INTER_CUBIC,
                              borderMode=cv2.BORDER_CONSTANT, borderValue=(0, 0, 0, 0))
        msk = np.zeros((H, W), np.uint8)
        for poly in opts['keeppoly']:
            cv2.fillPoly(msk, [np.array(poly, np.int32)], 1)
        out[msk > 0] = out2[msk > 0]
    for x0, y0, x1, y1 in ([] if matted else opts.get('erase', [])):
        out[y0:y1, x0:x1] = 0  # clear a stray mark: box in the finished 264 x 312 picture
    for poly in ([] if matted else opts.get('clearpoly', [])):
        cv2.fillPoly(out, [np.array(poly, np.int32)], (0, 0, 0, 0))  # clear everything inside a hand-traced polygon (finished 264 x 312 picture)
    for poly in opts.get('cutpoly', []):
        cv2.fillPoly(out, [np.array(poly, np.int32)], (0, 0, 0, 0))  # hand-traced cut that always applies
    for x0, y0, x1, y1, r, g, b in ([] if matted else opts.get('paint', [])):
        out[y0:y1, x0:x1] = (r, g, b, 255)  # fill a gap (missing hair, say) with a solid colour in the finished picture
    if opts.get('redring'):
        # Flag-red leftovers hugging the outline (strictly saturated red within a few pixels of the edge): clear them.
        al_ = out[..., 3] > 40
        d_ = cv2.distanceTransform(al_.astype(np.uint8), cv2.DIST_L2, 3)
        r_, g_, b_ = (out[..., i].astype(np.float32) for i in range(3))
        hit = al_ & (d_ < 7) & (r_ > 110) & (r_ > 3.0 * g_) & (r_ > 2.2 * b_) & (g_ < 55)
        out[hit] = 0
    if opts.get('despeckle'):
        # Drop small stray bits (a bystander's hair at the edge, say) that are not joined to the person.
        n, lab, st, _ = cv2.connectedComponentsWithStats((out[..., 3] > 20).astype(np.uint8), connectivity=8)
        if n > 2:
            big = st[1:, cv2.CC_STAT_AREA].max()
            for i in range(1, n):
                if st[i, cv2.CC_STAT_AREA] < 0.05 * big:
                    out[lab == i] = 0
    img = Image.fromarray(out, 'RGBA')
    if opts.get('hires'):
        # A second, double-size copy for the big picture on the share card (the card's 264 x 312 one looks soft there).
        t2 = t * 2
        img.hires = Image.fromarray(cv2.warpAffine(rgba, t2, (2 * W, 2 * H), flags=cv2.INTER_AREA if s * 2 < 1 else cv2.INTER_CUBIC,
                                                   borderMode=cv2.BORDER_CONSTANT, borderValue=(0, 0, 0, 0)), 'RGBA')
    return img


def visible(img):
    """The share of the cut-out that is solid: near zero when the segmentation lost the person."""
    return 0 if img is None else float((np.array(img.convert('RGBA'))[..., 3] > 200).mean())


def main():
    D = json.load(open(os.path.join(ROOT, 'public', 'research.json'), encoding='utf8'))
    extra_path = os.path.join(ROOT, 'scripts', 'portrait-extra.json')
    extra = json.load(open(extra_path, encoding='utf8')) if os.path.exists(extra_path) else {}
    masks_path = os.path.join(MASKS, 'index.json')
    masks = json.load(open(masks_path, encoding='utf8'))['people'] if os.path.exists(masks_path) else {}
    os.makedirs(OUT, exist_ok=True)
    old_path = os.path.join(OUT, 'index.json')
    old = json.load(open(old_path, encoding='utf8'))['people'] if os.path.exists(old_path) else {}
    people, missing, listed = {}, [], set()
    seg = Segmenter('selfie_segmenter')            # the square model (the old model_selection 0)
    seg_alt = Segmenter('selfie_segmenter_landscape')  # the landscape model (the old model_selection 1)
    det = [Detector(n) for n in ('blaze_face_full_range', 'blaze_face_short_range')]
    only = set(sys.argv[sys.argv.index('--only') + 1].split(',')) if '--only' in sys.argv else None
    # Every other sitting senator (public/senate.json) gets the same official portrait, for their basic profile's card.
    senate_path = os.path.join(ROOT, 'public', 'senate.json')
    senate = json.load(open(senate_path, encoding='utf8'))['senators'] if os.path.exists(senate_path) else []
    profiled = {s['id'] for s in D['members'] + D.get('cands', []) + D.get('featured', [])}
    basic = [{'id': x['id'], 'bioguide': x['bioguide']} for x in senate if x['id'] not in profiled]
    # Every member of the House without a profile (public/house.json, from scripts/build-house.mjs), the same way.
    house_path = os.path.join(ROOT, 'public', 'house.json')
    house = json.load(open(house_path, encoding='utf8'))['members'] if os.path.exists(house_path) else []
    basic += [{'id': x['id'], 'bioguide': x['bioguide']} for x in house if x['id'] not in profiled]
    # The House members-elect (public/members-elect.json, from scripts/build-members-elect.mjs): a former member by their
    # official portrait, the others by the photo scripts/fetch-portrait-photos.mjs found for them.
    elect_path = os.path.join(ROOT, 'public', 'members-elect.json')
    elect = json.load(open(elect_path, encoding='utf8'))['members'] if os.path.exists(elect_path) else []
    basic += [{'id': x['id'], 'bioguide': x.get('bioguide')} for x in elect if x['id'] not in profiled]
    # Results-only nominees, for their tiles on the Races page: known by "id" when they have one (a sitting senator's
    # directory ID, whose portrait is the same), else by their FEC candidate ID (public/results.js nomineeKey).
    nominees = [{'id': n.get('id') or n['fecCand'], 'bioguide': n.get('bioguide')} for r in D.get('liteRaces', []) for n in r['nominees']]
    done = set()
    for s in D['members'] + D.get('cands', []) + D.get('featured', []) + basic + nominees:
        if s['id'] in done:
            continue  # a sitting senator who is also a results-only nominee: one portrait
        done.add(s['id'])
        if only is not None and s['id'] not in only:
            if s['id'] in old:
                people[s['id']] = old[s['id']]
                listed.add(s['id'])
            continue
        if extra.get(s['id'], {}).get('skip'):
            continue  # its photo doesn't make a usable cut-out (the reason is in portrait-extra.json): initials until one is supplied
        if 'file' in extra.get(s['id'], {}):
            x = extra[s['id']]
            options, credit = [(os.path.join(ROOT, x['file']), x.get('url'))], x['credit']
        elif s.get('bioguide'):
            options, credit = [o for o in (fetch(s['bioguide'], z) for z in SIZES) if o], OFFICIAL
        else:
            continue
        listed.add(s['id'])
        # Of the versions of the photo, use the one that fills the frame best; on a near tie, the sharper one.
        best, measured = None, []
        for path, url in options:
            m = measure(path, det)
            if m and m['gap'] >= 36:
                measured.append((m, url))
                if not best or m['cover'] > best[0]['cover'] + 8 or (m['cover'] > best[0]['cover'] - 8 and m['gap'] > best[0]['gap']):
                    best = (m, url)
        opts = extra.get(s['id'], {})
        for m, url in measured:
            outline = saved_outline(m, s['id'], masks)
            if outline is not None:
                m['own'], best = outline, (m, url)
                break
        first, other = (seg_alt, seg) if opts.get('model') == 1 else (seg, seg_alt)
        img = cutout(best[0], first, opts) if best else None
        # Now and then the segmentation loses the person and leaves an empty cut-out: try the other segmentation model,
        # then the other versions of the photo.
        if best and visible(img) < 0.2:
            img = cutout(best[0], other, opts)
            for alt in [x for x in measured if x is not best]:
                if visible(img) >= 0.2:
                    break
                img, best = cutout(alt[0], first, opts), alt
            if visible(img) < 0.2:
                img = None
        if img is None:
            missing.append(s['id'])
            if s['id'] in old and os.path.exists(os.path.join(OUT, s['id'] + '.webp')):
                people[s['id']] = old[s['id']]  # keep the portrait already built rather than lose it
            continue
        save_webp(img, os.path.join(OUT, s['id'] + '.webp'))
        people[s['id']] = {'file': f'portraits/{s["id"]}.webp', 'credit': credit}
        if getattr(img, 'hires', None) is not None:
            save_webp(img.hires, os.path.join(OUT, s['id'] + '@2x.webp'))
            people[s['id']]['hires'] = f'portraits/{s["id"]}@2x.webp'
        if best[1]:
            people[s['id']]['src'] = best[1]
    for f in os.listdir(OUT):  # drop portraits of people no longer listed
        if f.endswith('.webp') and f[:-5].removesuffix('@2x') not in listed:
            os.remove(os.path.join(OUT, f))
    index = {'about': 'Transparent portraits for the home cards. See scripts/build-portraits.py.',
             'built': date.today().isoformat(), 'people': people}
    with open(os.path.join(OUT, 'index.json'), 'w', encoding='utf8') as f:
        json.dump(index, f, indent=2)
    print(f'Wrote {len(people)} portraits to public/portraits/.' + (f' No photo or no face found: {", ".join(missing)}.' if missing else ''))


if __name__ == '__main__':
    main()
