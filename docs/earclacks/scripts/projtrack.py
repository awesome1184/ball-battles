"""Track projectile blobs (dark shafts + tan fletching) in the arena, excluding disks around the balls.

Usage: python3 projtrack.py VIDEO CB_TRACKS_CSV OUT_CSV START END
Writes rows: frame,blob_id,cx,cy,area,bw,bh,ext  (ext = max bbox dimension)
Linking: nearest blob within MAXJUMP px from the previous frame's blob continues a track.
"""
import sys, csv, subprocess
import numpy as np
from scipy import ndimage

W, H = 480, 854
video, trk, out_csv, f0, f1 = sys.argv[1], sys.argv[2], sys.argv[3], int(sys.argv[4]), int(sys.argv[5])
MAXJUMP = 45.0
BALL_R = 34.0  # exclusion radius around ball centres (ball radius ~26 + weapon overlap)

balls = {}
for r in csv.DictReader(open(trk)):
    balls.setdefault(int(r['frame']), {})[r['class']] = (float(r['cx']), float(r['cy']))

cmd = ["ffmpeg", "-v", "error", "-i", video, "-vf", f"select=between(n\\,{f0}\\,{f1})", "-vsync", "0",
       "-f", "rawvideo", "-pix_fmt", "rgb24", "-"]
raw = subprocess.run(cmd, capture_output=True).stdout
n = len(raw) // (W * H * 3)

yy, xx = np.mgrid[0:H, 0:W]
tracks = {}  # id -> list of (frame, cx, cy, area, bw, bh)
next_id = 0
last = {}  # id -> (frame, cx, cy)
rows = []
for i in range(n):
    f = f0 + i
    im = np.frombuffer(raw[i * W * H * 3:(i + 1) * W * H * 3], np.uint8).reshape(H, W, 3).astype(int)
    R, G, B = im[..., 0], im[..., 1], im[..., 2]
    dark = (R + G + B < 330) & (np.abs(R - G) < 90)  # shafts / weapons (brown-black)
    tan = (R > 170) & (G > 130) & (B > 90) & (R - B > 25) & (R - B < 110) & (R + G + B < 700)
    m = dark | tan
    # exclude area near balls and the title/footer bands
    m[:215, :] = False
    m[640:, :] = False
    for c, (bx, by) in balls.get(f, {}).items():
        m &= ((xx - bx) ** 2 + (yy - by) ** 2) > BALL_R ** 2
    m[:, :25] = False; m[:, 455:] = False
    lab, k = ndimage.label(m)
    cands = []
    for j, sl in enumerate(ndimage.find_objects(lab), start=1):
        blob = lab[sl] == j
        a = int(blob.sum())
        if a < 12:
            continue
        ys, xs = np.nonzero(blob)
        cy = ys.mean() + sl[0].start; cx = xs.mean() + sl[1].start
        bh = sl[0].stop - sl[0].start; bw = sl[1].stop - sl[1].start
        if max(bh, bw) < 8:
            continue
        cands.append((cx, cy, a, bw, bh))
    # link to existing tracks
    used = set()
    for tid, (lf, lx, ly) in list(last.items()):
        if f - lf > 3:
            continue
        best = None; bd = MAXJUMP
        for ci, c in enumerate(cands):
            if ci in used: continue
            d = np.hypot(c[0] - lx, c[1] - ly)
            if d < bd: bd = d; best = ci
        if best is not None:
            used.add(best)
            cx, cy, a, bw, bh = cands[best]
            tracks[tid].append((f, cx, cy, a, bw, bh))
            last[tid] = (f, cx, cy)
    for ci, c in enumerate(cands):
        if ci in used: continue
        tid = next_id; next_id += 1
        tracks[tid] = [(f, c[0], c[1], c[2], c[3], c[4])]
        last[tid] = (f, c[0], c[1])

with open(out_csv, 'w') as fh:
    fh.write('track,frame,cx,cy,area,bw,bh\n')
    for tid, pts in tracks.items():
        for p in pts:
            fh.write('%d,%d,%.2f,%.2f,%d,%d,%d\n' % ((tid,) + p))
print('tracks', len(tracks), 'frames', n)
