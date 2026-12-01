import sys, subprocess
import numpy as np
from PIL import Image, ImageDraw
video, start, end, out = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4]
cols = int(sys.argv[5]) if len(sys.argv) > 5 else 6
sc = float(sys.argv[6]) if len(sys.argv) > 6 else 0.5
W, H = 480, 854
cmd = ["ffmpeg", "-v", "error", "-i", video, "-vf", f"select=between(n\\,{start}\\,{end})", "-vsync", "0", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"]
raw = subprocess.run(cmd, capture_output=True).stdout
n = len(raw) // (W * H * 3)
tw, th = int(W * sc), int(H * sc)
rows = (n + cols - 1) // cols
sheet = Image.new("RGB", (cols * tw, rows * th), (30, 30, 30))
for i in range(n):
    im = Image.fromarray(np.frombuffer(raw[i*W*H*3:(i+1)*W*H*3], np.uint8).reshape(H, W, 3)).resize((tw, th))
    d = ImageDraw.Draw(im); d.text((3, 3), "n=%d" % (start + i), fill=(0, 0, 0))
    sheet.paste(im, ((i % cols) * tw, (i // cols) * th))
sheet.save(out); print("frames", n, "saved", out)
