import sys, csv
import numpy as np
from collections import defaultdict
path=sys.argv[1]; g=float(sys.argv[2]) if len(sys.argv)>2 else 0.965
ser=defaultdict(dict)
for r in csv.DictReader(open(path)):
    ser[r['class']][int(r['frame'])]=(float(r['cx']),float(r['cy']))
for c,d in ser.items():
    out=[]
    for k in sorted(d):
        if k-6 not in d or k+6 not in d: continue
        y=d[k][1]
        if y<585: continue
        if not all(d[k][1]>=d[j][1] for j in range(k-3,k+4) if j in d): continue
        # pre: frames k-6..k-1 ; post: k+1..k+6, fit with fixed g
        pre=[j for j in range(k-6,k) if j in d]; post=[j for j in range(k+1,k+7) if j in d]
        if len(pre)<4 or len(post)<4: continue
        # fit y(t)=y0+v*t+0.5*g*t^2 with t relative to k
        def fit(idx):
            t=np.array(idx,float)-k; yy=np.array([d[j][1] for j in idx])-0.5*g*t**2
            A=np.vstack([np.ones_like(t),t]).T
            s=np.linalg.lstsq(A,yy,rcond=None)[0]; return s  # y0,v
        s_pre=fit(pre); s_post=fit(post)
        # velocities at t=0 (approx peak frame)
        v_pre=s_pre[1]+g*0; v_post=s_post[1]
        # x velocity
        xpre=np.polyfit(np.array(pre)-k,[d[j][0] for j in pre],1)[0]
        xpost=np.polyfit(np.array(post)-k,[d[j][0] for j in post],1)[0]
        out.append((k,round(y,1),round(v_pre,2),round(v_post,2),round(abs(v_post)/abs(v_pre),3),round(xpre,2),round(xpost,2)))
    print(c)
    for o in out: print('  frame %d y=%.1f vy_pre=%.2f vy_post=%.2f ratio=%.3f vx_pre=%.2f vx_post=%.2f'%o)
