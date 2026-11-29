"""Track coloured balls frame by frame from an mp4 by streaming raw RGB via ffmpeg.

Usage: python3 track.py VIDEO OUT_CSV CLASSES_JSON [start_frame end_frame]
CLASSES_JSON: {"name": [[R,G,B], tol, min_area, max_area]} ; colour = distance tolerance (Euclidean).
Writes CSV rows: frame,class,cx,cy,area,bw,bh (blob bbox width/height) for each detected blob.
Blobs are colour-thresholded, holes (HP digits) filled, then labelled.
"""
import sys, json, subprocess
import numpy as np
from scipy import ndimage

W, H = 480, 854


def read_frames(path, start=0, end=None):
    cmd = ["ffmpeg", "-v", "error", "-i", path]
    if end is not None:
        cmd += ["-vf", f"select=between(n\\,{start}\\,{end})", "-vsync", "0"]
    cmd += ["-f", "rawvideo", "-pix_fmt", "rgb24", "-"]
    p = subprocess.Popen(cmd, stdout=subprocess.PIPE)
    n = start
    fsize = W * H * 3
    while True:
        buf = p.stdout.read(fsize)
        if len(buf) < fsize:
            break
        yield n, np.frombuffer(buf, np.uint8).reshape(H, W, 3)
        n += 1
    p.stdout.close()
    p.wait()


def main():
    video, out_csv, classes_json = sys.argv[1], sys.argv[2], sys.argv[3]
    classes = json.loads(classes_json)
    start = int(sys.argv[4]) if len(sys.argv) > 4 else 0
    end = int(sys.argv[5]) if len(sys.argv) > 5 else None
    rows = ["frame,class,cx,cy,area,bw,bh"]
    for n, im in read_frames(video, start, end):
        f = im.astype(np.int32)
        for name, (col, tol, amin, amax) in classes.items():
            d = np.sqrt(((f - np.array(col)) ** 2).sum(axis=2))
            m = d < tol
            m = ndimage.binary_fill_holes(m)
            lab, k = ndimage.label(m)
            if k == 0:
                continue
            for i, sl in enumerate(ndimage.find_objects(lab), start=1):
                blob = lab[sl] == i
                a = int(blob.sum())
                if a < amin or a > amax:
                    continue
                ys, xs = np.nonzero(blob)
                cy = ys.mean() + sl[0].start
                cx = xs.mean() + sl[1].start
                bh = sl[0].stop - sl[0].start
                bw = sl[1].stop - sl[1].start
                rows.append(f"{n},{name},{cx:.2f},{cy:.2f},{a},{bw},{bh}")
    with open(out_csv, "w") as fh:
        fh.write("\n".join(rows) + "\n")
    print("wrote", len(rows) - 1, "rows to", out_csv)


if __name__ == "__main__":
    main()
