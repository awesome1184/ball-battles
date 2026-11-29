import sys, csv
import numpy as np
from collections import defaultdict
path=sys.argv[1]
ser=defaultdict(dict)
for r in csv.DictReader(open(path)):
    ser[r['class']][int(r['frame'])]=(float(r['cx']),float(r['cy']),int(r['area']),int(r['bw']),int(r['bh']))
np.save('/dev/null',0)
out={}
for c,d in ser.items():
    fr=np.array(sorted(d)); xs=np.array([d[f][0] for f in fr]); ys=np.array([d[f][1] for f in fr])
    out[c]=(fr,xs,ys)
# speed per frame where consecutive frames exist
for c,(fr,xs,ys) in out.items():
    print('==',c,'frames',fr.min(),fr.max(),'n',len(fr))
    dx=np.diff(xs); dy=np.diff(ys); df=np.diff(fr)
    ok=df==1
    sp=np.sqrt(dx**2+dy**2)[ok]
    print(' speed px/frame: median %.2f p10 %.2f p90 %.2f max %.2f'%(np.median(sp),np.percentile(sp,10),np.percentile(sp,90),sp.max()))
    print(' x range %.1f..%.1f  y range %.1f..%.1f'%(xs.min(),xs.max(),ys.min(),ys.max()))
