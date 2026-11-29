import sys, subprocess, numpy as np
from scipy import ndimage
W,H=480,854
video,f0,f1=sys.argv[1],int(sys.argv[2]),int(sys.argv[3])
xmin,xmax,ymin,ymax=[int(v) for v in sys.argv[4].split(',')]
amin,amax=int(sys.argv[5]),int(sys.argv[6])
raw=subprocess.run(['ffmpeg','-v','error','-i',video,'-vf',f'select=between(n\\,{f0}\\,{f1})','-vsync','0','-f','rawvideo','-pix_fmt','rgb24','-'],capture_output=True).stdout
n=len(raw)//(W*H*3)
for i in range(n):
    f=f0+i
    im=np.frombuffer(raw[i*W*H*3:(i+1)*W*H*3],np.uint8).reshape(H,W,3).astype(int)
    R,G,B=im[...,0],im[...,1],im[...,2]
    m=((R+G+B)<330)|(((R>170)&(G>130)&(B>90)&(R-B>25)&(R-B<110)&(R+G+B<700)))
    box=np.zeros_like(m); box[ymin:ymax,xmin:xmax]=True; m&=box
    lab,k=ndimage.label(m)
    out=[]
    for j,sl in enumerate(ndimage.find_objects(lab),start=1):
        b=lab[sl]==j; a=int(b.sum())
        if a<amin or a>amax: continue
        ys,xs=np.nonzero(b)
        out.append('(%.0f,%.0f a%d %dx%d)'%(xs.mean()+sl[1].start,ys.mean()+sl[0].start,a,sl[1].stop-sl[1].start,sl[0].stop-sl[0].start))
    print(f,' '.join(out))
