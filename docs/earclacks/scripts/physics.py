import sys, csv
import numpy as np
from collections import defaultdict
path=sys.argv[1]
ser=defaultdict(dict)
for r in csv.DictReader(open(path)):
    ser[r['class']][int(r['frame'])]=(float(r['cx']),float(r['cy']))
W=int(sys.argv[2]) if len(sys.argv)>2 else 9
res={}
for c,d in ser.items():
    fr=sorted(d)
    accs=[]; segs=[]
    for i in range(len(fr)-W+1):
        win=fr[i:i+W]
        if win[-1]-win[0]!=W-1: continue
        t=np.array(win,float)-win[0]
        x=np.array([d[f][0] for f in win]); y=np.array([d[f][1] for f in win])
        if x.min()<80 or x.max()>400 or y.min()<270 or y.max()>585: continue
        # parabola fit y
        py=np.polyfit(t,y,2); px=np.polyfit(t,x,1)
        ry=y-np.polyval(py,t); rx=x-np.polyval(px,t)
        if np.abs(ry).max()>2.5 or np.abs(rx).max()>2.5: continue
        # stall check: movement must be non-trivial
        if np.hypot(x[-1]-x[0],y[-1]-y[0])<8: continue
        accs.append((win[0],2*py[0],abs(px[0]),np.hypot(px[0],np.polyval([2*py[0],py[1]],t[len(t)//2]))))
    res[c]=accs
    if accs:
        a=np.array([q[1] for q in accs]); vx=np.array([q[2] for q in accs])
        print(c,'windows',len(accs),'y-accel px/frame^2 median %.3f IQR %.3f..%.3f'%(np.median(a),np.percentile(a,25),np.percentile(a,75)),
              '| |vx| median %.2f px/frame'%np.median(vx))
        print('  frames with accel:',[q[0] for q in accs][:60])
