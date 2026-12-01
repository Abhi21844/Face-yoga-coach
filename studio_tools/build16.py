import json, math
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
W,H,FPS=720,1280,30
D='/tmp/claude-0/w/'
AN=lambda s:ImageFont.truetype(D+'fonts/anton.ttf',s)
MO=lambda s:ImageFont.truetype(D+'fonts/mont.ttf',s)
YEL=(255,214,10);GOLD=(222,172,64)
TOTAL=14.6;N=int(TOTAL*FPS)
def _lut():
    out=[]
    for v in range(256):
        x=v/255.0;l=x/12.92 if x<=0.04045 else ((x+0.055)/1.055)**2.4
        E=l*0.2646
        sg=math.sqrt(3*E) if E<=1/12 else 0.17883277*math.log(12*E-0.28466892)+0.55991073
        out.append(int(round(min(1,max(0,sg))*255)))
    return np.array(out,np.uint8)
LUT=_lut()
ease=lambda x:1-(1-max(0,min(1,x)))**3
def rr(im,r):
    m=Image.new('L',im.size,0);ImageDraw.Draw(m).rounded_rectangle((0,0,im.width-1,im.height-1),r,fill=255);o=im.convert('RGBA');o.putalpha(m);return o
def card(im,r=22,b=5):
    o=Image.new('RGBA',(im.width+2*b,im.height+2*b),(255,255,255,255))
    m=Image.new('L',o.size,0);ImageDraw.Draw(m).rounded_rectangle((0,0,o.width-1,o.height-1),r+b,fill=255);o.putalpha(m);o.alpha_composite(rr(im,r),(b,b));return o
def clipf(t):
    i=min(int(t*FPS)+1,356);return Image.open(D+f'clip_slow/{i:04d}.jpg').convert('RGB')
# before/after panel (user's image)
r2=Image.open(D+'ba2.png').convert('RGB');hw=r2.width//2
PAN=[r2.crop((40,230,hw-30,660)).resize((320,156)),r2.crop((hw+44,230,r2.width-30,660)).resize((320,156))]
# B-roll images
def prep(p):
    im=Image.open(D+p).convert('RGB');return im
AL=prep('anat_lid.jpg');AE=prep('anat_eye.jpg')
BROLL=[(2.3,3.5,AL,0.55,"THE UPPER EYELID"),(7.2,8.4,AE,0.45,"MUSCLE AROUND THE EYE")]
def broll(base,t):
    for a,b,im,cx,lab in BROLL:
        if a<=t<b:
            z=1+0.05*(t-a)/(b-a);w,h=im.size
            sc=1280/h*z;im2=im.resize((int(w*sc),int(h*sc)),Image.LANCZOS)
            x0=int(min(max(cx*im2.width-360,0),im2.width-720));y0=int((im2.height-1280)/2)
            fr=im2.crop((x0,y0,x0+720,y0+1280)).convert('RGBA')
            al=max(0,min(1,(t-a)/0.15,(b-t)/0.15));fr.putalpha(int(255*al))
            base=Image.alpha_composite(base,fr)
            d=ImageDraw.Draw(base);f=AN(64);w2=d.textlength(lab,font=f)
            lay=Image.new('RGBA',base.size,(0,0,0,0));ld=ImageDraw.Draw(lay)
            ld.text(((720-w2)/2,300),lab,font=f,fill=(255,255,255,int(255*al)),stroke_width=6,stroke_fill=(20,20,20,int(255*al)))
            base=Image.alpha_composite(base,lay)
    return base
def popword(base,txt,x,y,col,age,size=76):
    f=AN(size);d0=ImageDraw.Draw(base);w=int(d0.textlength(txt,font=f))+30;h=int(size*1.5)
    ov=Image.new('RGBA',(w,h),(0,0,0,0));od=ImageDraw.Draw(ov)
    od.text((17,10),txt,font=f,fill=(0,0,0,200),stroke_width=8,stroke_fill=(0,0,0,200))
    od.text((15,6),txt,font=f,fill=col,stroke_width=6,stroke_fill=(20,16,6) if col==YEL else (18,18,18))
    p=ease(age/0.16);s_=1.22-0.22*p
    ov=ov.resize((max(1,int(w*s_)),max(1,int(h*s_))),Image.LANCZOS)
    ov.putalpha(ov.getchannel('A').point(lambda v:int(v*min(1,age/0.06))))
    base.alpha_composite(ov,(int(x-ov.width/2),int(y-(ov.height-h)/2)))
vo={'v2':(2.6,2.55,"MOVE ONE PRESS BOTH HANDS ON YOUR BROWS AND LIFT GENTLY",{'BROWS','LIFT'}),
    'v3':(6.0,3.73,"MOVE TWO HOLD THE BROW STILL AND SOFTLY LIFT THE OUTER EYE CORNER",{'OUTER','LIFT','STILL'})}
caps=[]
for k,(st,du,txt,key) in vo.items():
    ws=txt.split();chunks=[];i=0
    while i<len(ws):
        n=3 if len(ws)-i!=4 else 2;chunks.append(ws[i:i+n]);i+=n
    tot=sum(len(' '.join(c)) for c in chunks);t=st
    for c in chunks:
        dd=du*len(' '.join(c))/tot;caps.append((t,t+dd,c,key));t+=dd
def draw_caption(base,t):
    for a_,b_,c,key in caps:
        if a_<=t<b_:
            d0=ImageDraw.Draw(base);f=AN(76);sp=22
            lw=sum(d0.textlength(w,font=f) for w in c)+sp*(len(c)-1);x=W/2-lw/2;tot=sum(len(w) for w in c);cum=0
            for w in c:
                wd=d0.textlength(w,font=f);st=a_+(b_-a_)*cum/tot*0.8;cum+=len(w)
                if t>=st:popword(base,w,x+wd/2,790,YEL if w in key else (255,255,255),t-st)
                x+=wd+sp
def smalltext(base,txt,y,a):
    d=ImageDraw.Draw(base);f=MO(30);w=d.textlength(txt,font=f)
    lay=Image.new('RGBA',base.size,(0,0,0,0));ld=ImageDraw.Draw(lay)
    ld.text(((720-w)/2,y),txt,font=f,fill=(255,255,255,int(255*a)),stroke_width=4,stroke_fill=(0,0,0,int(255*a)))
    return Image.alpha_composite(base,lay)
def steplabel(base,txt,a):
    lay=Image.new('RGBA',base.size,(0,0,0,0));ld=ImageDraw.Draw(lay);f=AN(46)
    ld.text((40,140),txt,font=f,fill=YEL+(int(255*a),),stroke_width=5,stroke_fill=(20,16,6,int(255*a)))
    return Image.alpha_composite(base,lay)
LM={int(k):v for k,v in json.load(open(D+'lm_orig.json')).items()}
def lmp(i,k):
    xs=[];ys=[]
    for j in range(i-4,i+5):
        if j in LM:xs.append(LM[j][k][0]);ys.append(LM[j][k][1])
    return (sum(xs)/len(xs),sum(ys)/len(ys)) if xs else None
def dashed(d,pts,off,dash=14,gap=10,w=4):
    tot=0
    for (x0,y0),(x1,y1) in zip(pts[:-1],pts[1:]):
        L=math.hypot(x1-x0,y1-y0);n=max(1,int(L))
        for q in range(n):
            u=q/n
            if (tot+q+off)%(dash+gap)<dash:d.ellipse((x0+(x1-x0)*u-w/2,y0+(y1-y0)*u-w/2,x0+(x1-x0)*u+w/2,y0+(y1-y0)*u+w/2),fill=(255,255,255,235))
        tot+=n
def arrow(d,p0,p1,off):
    dashed(d,[p0,p1],off);a=math.atan2(p1[1]-p0[1],p1[0]-p0[0])
    for da in (2.6,-2.6):d.line((p1[0],p1[1],p1[0]+26*math.cos(a+da),p1[1]+26*math.sin(a+da)),fill=(255,255,255,240),width=5)
def overlay(base,t):
    i=min(239,int(t*30/1.5)+1);off=t*40
    lay=Image.new('RGBA',base.size,(0,0,0,0));d=ImageDraw.Draw(lay)
    if 3.5<=t<5.2:
        al=min(1,(t-3.5)/0.25,(5.2-t)/0.2)
        for k in (0,1):
            p=lmp(i,k)
            if p:arrow(d,(p[0],p[1]-125),(p[0],p[1]-205),off)
    elif 6.4<=t<7.2 or 8.4<=t<9.6:
        al=min(1,(t-6.4)/0.25) if t<7.2 else min(1,(t-8.4)/0.25,(9.6-t)/0.2);p=lmp(i,1)
        if p:
            dashed(d,[(p[0]+86*math.cos(a/40*2*math.pi),p[1]+62*math.sin(a/40*2*math.pi)) for a in range(41)],off)
            arrow(d,(p[0]+70,p[1]+14),(p[0]+130,p[1]-46),off)
    else:return base
    lay.putalpha(lay.getchannel('A').point(lambda v:int(v*max(0,al))))
    return Image.alpha_composite(base,lay)
def wm(im):
    return im
def ctext(d,y,s,f,fill):
    w=d.textlength(s,font=f);d.text(((W-w)/2,y),s,font=f,fill=fill)
def save(im,fi):
    a=np.array(im.convert('RGBA'));a[...,:3]=LUT[a[...,:3]];Image.fromarray(a).save(D+f'ov/{fi:04d}.png',compress_level=1)
for fi in range(N):
    t=fi/FPS
    if t>=12.0:
        bg=Image.new('RGBA',(W,H),(0,0,0,int(255*0.58*ease((t-12.0)/0.25))));d=ImageDraw.Draw(bg);p=ease((t-12.0)/0.3)
        ctext(d,400,"WANT THE ROUTINE?",AN(78),(255,255,255))
        f=AN(60);s_="COMMENT  EYES";w=d.textlength(s_,font=f)+90;y=520+int((1-p)*40)
        d.rounded_rectangle(((W-w)/2,y,(W+w)/2,y+110),55,fill=(10,10,10),outline=GOLD,width=4);ctext(d,y+22,s_,f,GOLD)
        ctext(d,700,"May help lift tired-looking eyes. Not medical advice.",MO(26),(235,235,235))
        save(bg,fi);continue
    base=Image.new('RGBA',(W,H),(0,0,0,0))
    base=overlay(base,t)
    base=broll(base,t)
    d=ImageDraw.Draw(base)
    if t<2.3:
        # hook: title + before/after at the bottom (start only)
        tf=AN(76);w1=d.textlength("DROOPY",font=tf);w2=d.textlength("EYELIDS?",font=tf);x1=360-(w1+w2+22)/2+w1/2;x2=x1+w1/2+22+w2/2
        if t>=0.2:popword(base,"DROOPY",x1,720,(255,255,255),t-0.2)
        if t>=0.35:popword(base,"EYELIDS?",x2,720,YEL,t-0.35)
        if t>=0.6:
            p=ease((t-0.6)/0.3);yo=int((1-p)*40)
            for k in (0,1):
                x=30+k*345;base.alpha_composite(card(PAN[k],18,4),(x-4,870+yo-4))
            d=ImageDraw.Draw(base);f=AN(30)
            for k,(lab,col) in enumerate((("HEAVY LID",(190,50,45)),("LIGHTER LID",(40,140,80)))):
                x=30+k*345;w=d.textlength(lab,font=f)+28;d.rounded_rectangle((x+8,870+yo+8,x+8+w,870+yo+46),19,fill=col+(255,));d.text((x+22,870+yo+11),lab,font=f,fill=(255,255,255))
            d.text((30,870+yo+168),"AI illustration, not my result",font=MO(24),fill=(255,255,255),stroke_width=3,stroke_fill=(0,0,0))
    if t>=3.5 and t<6.0:base=steplabel(base,"1. BROW LIFT",min(1,(t-3.5)/0.3));
    if 6.0<=t<12.0:base=steplabel(base,"2. EYELID LIFT",min(1,(t-6.0)/0.3))
    if 3.6<=t<5.6:base=smalltext(base,"Light touch on the bone, never the eyeball",945,min(1,(t-3.6)/0.3,(5.6-t)/0.3))
    if 6.2<=t<8.6:base=smalltext(base,"Go gently. Stop if you feel pain.",945,min(1,(t-6.2)/0.3,(8.6-t)/0.3))
    if t>=2.6:draw_caption(base,t)
    save(base,fi)
print('frames',N)
