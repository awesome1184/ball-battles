import sys, subprocess, numpy as np
from PIL import Image, ImageDraw
video, out = sys.argv[1], sys.argv[2]
frames = [int(x) for x in sys.argv[3].split(',')]
W,H=480,854; sc=0.5
tiles=[]
for f in frames:
    raw=subprocess.run(['ffmpeg','-v','error','-i',video,'-vf',f'select=eq(n\\,{f})','-vsync','0','-f','rawvideo','-pix_fmt','rgb24','-'],capture_output=True).stdout
    im=Image.fromarray(np.frombuffer(raw[:W*H*3],np.uint8).reshape(H,W,3)).crop((0,200,480,700)).resize((int(480*sc),int(500*sc)))
    ImageDraw.Draw(im).text((3,3),f'n={f}',fill=(0,0,0)); tiles.append(im)
cols=6; rows=(len(tiles)+cols-1)//cols; tw,th=tiles[0].size
sheet=Image.new('RGB',(cols*tw,rows*th),(30,30,30))
for i,t in enumerate(tiles): sheet.paste(t,((i%cols)*tw,(i//cols)*th))
sheet.save(out); print('saved',out,len(tiles))
