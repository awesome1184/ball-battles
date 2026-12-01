import csv, numpy as np
from collections import defaultdict
d=defaultdict(list)
for r in csv.DictReader(open('proj_all.csv')): d[int(r['track'])].append((int(r['frame']),float(r['cx']),float(r['cy']),int(r['area'])))
rows=[]
for t,p in sorted(d.items()):
    p.sort(); f=np.array([q[0] for q in p],float); x=np.array([q[1] for q in p]); y=np.array([q[2] for q in p]); a=np.array([q[3] for q in p])
    if len(p)<6 or np.diff(f).max()>2: continue
    net=np.hypot(x[-1]-x[0],y[-1]-y[0]); path=np.sum(np.hypot(np.diff(x),np.diff(y)))
    if net<60 or net/path<0.93: continue
    tt=f-f[0]
    px=np.polyfit(tt,x,1); py=np.polyfit(tt,y,2)
    ry=y-np.polyval(py,tt); rx=x-np.polyval(px,tt)
    vx,vy=px[0],py[1]
    sp=np.hypot(vx,vy)
    kind='bolt' if np.median(a)>=35 else 'arrow'
    rows.append(dict(track=t,f0=int(f[0]),f1=int(f[-1]),n=len(p),kind=kind,area=int(np.median(a)),
        speed=sp,vx=vx,vy=vy,acc_y=2*py[0],rms_x=float(np.sqrt((rx**2).mean())),rms_y=float(np.sqrt((ry**2).mean())),
        start=(round(x[0]),round(y[0])),end=(round(x[-1]),round(y[-1]))))
for r in rows:
    print('%3d %6s f%d-%d n=%d area=%d  speed=%.1f px/f (vx %.1f vy %.1f)  acc_y=%.2f  rms(x,y)=%.1f,%.1f  %s->%s'%(r['track'],r['kind'],r['f0'],r['f1'],r['n'],r['area'],r['speed'],r['vx'],r['vy'],r['acc_y'],r['rms_x'],r['rms_y'],r['start'],r['end']))
