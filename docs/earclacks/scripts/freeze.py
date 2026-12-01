import sys, csv
import numpy as np
from collections import defaultdict
path=sys.argv[1]; thr=float(sys.argv[2]) if len(sys.argv)>2 else 1.0
ser=defaultdict(dict)
for r in csv.DictReader(open(path)):
    ser[r['class']][int(r['frame'])]=(float(r['cx']),float(r['cy']))
for c,d in ser.items():
    fr=sorted(d); runs=[]; start=None
    for i in range(1,len(fr)):
        a,b=fr[i-1],fr[i]
        slow = b-a==1 and np.hypot(d[b][0]-d[a][0],d[b][1]-d[a][1])<thr
        if slow:
            if start is None: start=a
        else:
            if start is not None and fr[i-1]-start>=3: runs.append((start,fr[i-1]))
            start=None
    print(c,'slow runs (>=3 frames, step<%.1f px):'%thr, [(s,e,e-s+1) for s,e in runs])
