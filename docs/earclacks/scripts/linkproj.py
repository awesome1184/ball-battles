import sys, subprocess, csv, numpy as np
from scipy import ndimage
from collections import defaultdict
W,H=480,854
video=sys.argv[1]; trk=sys.argv[2]; out=sys.argv[3]
balls=defaultdict(dict)
for r in csv.DictReader(open(trk)): balls[int(r['frame'])][r['class']]=(float(r['cx']),float(r['cy']))
raw=subprocess.run(['ffmpeg','-v','error','-i',video,'-vf','select=gte(n\\,0)','-vsync','0','-f','rawvideo','-pix_fmt','rgb24','-'],capture_output=True).stdout
N=len(raw)//(W*H*3)
yy,xx=np.mgrid[0:H,0:W]
per=[]
for f in range(N):
    im=np.frombuffer(raw[f*W*H*3:(f+1)*W*H*3],np.uint8).reshape(H,W,3).astype(int)
    R,G,B=im[...,0],im[...,1],im[...,2]
    m=((R+G+B)<330)|((R>170)&(G>130)&(B>90)&(R-B>25)&(R-B<110)&(R+G+B<700))
    box=np.zeros_like(m); box[224:626,38:442]=True; m&=box
    for c,(bx,by) in balls.get(f,{}).items():
        m&=((xx-bx)**2+(yy-by)**2)>36**2
    lab,k=ndimage.label(m)
    bl=[]
    for j,sl in enumerate(ndimage.find_objects(lab),start=1):
        b=lab[sl]==j; a=int(b.sum())
        if a<12 or a>260: continue
        ys,xs=np.nonzero(b)
        bl.append((xs.mean()+sl[1].start, ys.mean()+sl[0].start, a))
    per.append(bl)
# static removal: blobs whose centre is within 2px of a blob in >=12 frames
cnt=defaultdict(int)
keys=[]
for f,bl in enumerate(per):
    ks=[]
    for x,y,a in bl:
        kk=(round(x/3),round(y/3)); ks.append(kk); cnt[kk]+=1
    keys.append(ks)
tracks=[]; active=[]
for f,bl in enumerate(per):
    cand=[(x,y,a) for (x,y,a),kk in zip(bl,keys[f]) if cnt[kk]<12]
    newactive=[]; used=set()
    for t in active:
        if f-t['last']>2: continue
        best=None; bd=40
        for ci,(x,y,a) in enumerate(cand):
            if ci in used: continue
            d=np.hypot(x-t['x'],y-t['y'])
            if d<bd: bd=d; best=ci
        if best is not None:
            used.add(best); x,y,a=cand[best]
            t['pts'].append((f,x,y,a)); t['x'],t['y'],t['last']=x,y,f
        newactive.append(t)
    for ci,(x,y,a) in enumerate(cand):
        if ci in used: continue
        t={'pts':[(f,x,y,a)],'x':x,'y':y,'last':f}; newactive.append(t); tracks.append(t)
    active=newactive
keep=[t for t in tracks if len(t['pts'])>=4]
with open(out,'w') as fh:
    fh.write('track,frame,cx,cy,area\n')
    for i,t in enumerate(keep):
        for f,x,y,a in t['pts']: fh.write('%d,%d,%.2f,%.2f,%d\n'%(i,f,x,y,a))
print('frames',N,'tracks kept',len(keep))
