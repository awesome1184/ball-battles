import sys, numpy as np
sys.path.insert(0,'/home/claude/measure')
from track import read_frames
from PIL import Image, ImageDraw
video, tag = sys.argv[1], sys.argv[2]
# HUD boxes: left (x 25-160, y 638-676), right (x 250-460, y 638-676)
LB=(slice(636,678),slice(25,165)); RB=(slice(636,678),slice(250,462))
prev={}; changes=[]; crops=[]
for n,im in read_frames(video):
    l=im[LB].astype(np.int16); r=im[RB].astype(np.int16)
    key=(l.tobytes()[:0],)  # placeholder
    cur=(l,r)
    if prev:
        dl=np.abs(cur[0]-prev['l']).sum(); dr=np.abs(cur[1]-prev['r']).sum()
        if dl>2000 or dr>2000:
            changes.append((n,int(dl),int(dr)))
    prev={'l':cur[0],'r':cur[1]}
    crops.append((n,im[LB].copy(),im[RB].copy()))
print('change frames:',len(changes))
for c in changes: print(c)
# save crops at change frames (frame just after change) and first frame
import pickle
np.save(f'/home/claude/measure/{tag}_hud_changes.npy', np.array([c[0] for c in changes]))
# montage: for each change frame, the two crops stacked
W=460; rows=[]
sel=[c for c in changes]
H=42*2+10
sheet=Image.new('RGB',(W*2,H*((len(sel)+1)//2)+10),(255,255,255))
d=ImageDraw.Draw(sheet)
for k,(n,_,_) in enumerate(sel):
    fr=[c for c in crops if c[0]==n][0]
    L=Image.fromarray(fr[1]).resize((320,42)); R=Image.fromarray(fr[2]).resize((440,42))
    x=(k%2)*W; y=(k//2)*H
    sheet.paste(L,(x,y+14)); sheet.paste(R.resize((320,42)),(x+130,y+14))
    d.text((x+2,y+1),f'f{n}',fill=(0,0,0))
sheet.save(f'/home/claude/measure/{tag}_hud_montage.png')
print('montage saved')
