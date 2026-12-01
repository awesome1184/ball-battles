import sys, csv
import numpy as np
sys.path.insert(0,'/home/claude/measure')
from track import read_frames
from collections import defaultdict
video, csvp, cls, f0, f1 = sys.argv[1], sys.argv[2], sys.argv[3], int(sys.argv[4]), int(sys.argv[5])
ser={}
for r in csv.DictReader(open(csvp)):
    if r['class']==cls: ser[int(r['frame'])]=(float(r['cx']),float(r['cy']))
rows=[]
for n,im in read_frames(video,f0,f1):
    if n not in ser: continue
    cx,cy=ser[n]
    R,G,B=im[...,0].astype(int),im[...,1].astype(int),im[...,2].astype(int)
    m=(R>200)&(G>150)&(B<130)&(R-B>110)
    yy,xx=np.nonzero(m)
    dx=xx-cx; dy=yy-cy; rr=np.hypot(dx,dy)
    keep=(rr>34)&(rr<75)&(yy<620)&(yy>200)
    if keep.sum()<15: continue
    # angle of centroid of blade pixels relative to ball centre
    ang=np.degrees(np.arctan2(dy[keep],dx[keep]))
    # circular mean
    a=np.arctan2(np.sin(np.radians(ang)).mean(),np.cos(np.radians(ang)).mean())
    rows.append((n,np.degrees(a),int(keep.sum()), float(rr[keep].mean())))
np.save(f'/home/claude/measure/spin_{cls}_{f0}_{f1}.npy',np.array(rows))
for r in rows[:40]: print('%d ang=%.1f n=%d r=%.1f'%r)
print('count',len(rows))
