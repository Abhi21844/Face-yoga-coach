import numpy as np, cv2, json, mediapipe as mp
from PIL import Image
D='/tmp/claude-0/w/'
LM={int(k):v for k,v in json.load(open(D+'lm.json')).items()}
seg=mp.tasks.vision.ImageSegmenter.create_from_options(mp.tasks.vision.ImageSegmenterOptions(
  base_options=mp.tasks.BaseOptions(model_asset_path=D+'selfie_segmenter.tflite'),running_mode=mp.tasks.vision.RunningMode.IMAGE,output_category_mask=False,output_confidence_masks=True))
H,W=1280,720
yy,xx=np.mgrid[0:H,0:W].astype(np.float32)
# plain soft studio backdrop (seamless pastel, light pool behind head)
t=yy/H
top=np.array([206,196,214],np.float32);bot=np.array([226,200,204],np.float32)
back=top[None,None,:]*(1-t[...,None])+bot[None,None,:]*t[...,None]
pool=np.exp(-(((xx-360)/330)**2+((yy-420)/380)**2))[...,None]
back=back*(0.86+0.20*pool)
vig=1-0.18*np.clip(np.sqrt(((xx-W/2)/(W/2))**2+((yy-H/2)/(H/2))**2)-0.55,0,1)
back=np.clip(back*vig[...,None],0,255)
def grade(a,fc):
    a=np.clip(a/255.0,0,1)
    a=a*a*(3-2*a)*0.22+a*0.78                       # gentle S curve
    a=a*0.94+0.035                                   # matte lifted blacks
    # soft key light on face
    g=np.exp(-(((xx-fc[0])/230)**2+((yy-fc[1])/260)**2))
    a=a*(1+0.08*g[...,None])
    a[...,0]*=1.035;a[...,2]*=0.955                  # warm
    a=np.where(a>0.68,0.68+(a-0.68)*0.5,a)
    hsv=cv2.cvtColor((np.clip(a,0,1)*255).astype(np.uint8),cv2.COLOR_RGB2HSV).astype(np.float32)
    mk=((hsv[...,0]>=24)&(hsv[...,0]<=48)&(hsv[...,1]>40)).astype(np.float32);mk=cv2.GaussianBlur(mk,(0,0),2)
    hsv[...,0]-=3*mk;hsv[...,2]*=(1-0.12*mk);hsv[...,1]*=(1+0.1*mk)
    a=cv2.cvtColor(np.clip(hsv,0,255).astype(np.uint8),cv2.COLOR_HSV2RGB).astype(np.float32)/255
    return np.clip(a*255,0,255)
prev=None
for i in range(1,240):
    im=Image.open(D+f'clip_raw/{i:03d}.jpg').convert('RGB').crop((0,150,720,1280)).resize((816,1280),Image.LANCZOS).crop((48,0,768,1280))
    a=np.asarray(im)
    r=seg.segment(mp.Image(image_format=mp.ImageFormat.SRGB,data=a))
    m=r.confidence_masks[0].numpy_view().astype(np.float32)
    if m.shape[:2]!=a.shape[:2]:m=cv2.resize(m,(W,H))
    m=cv2.GaussianBlur(m,(0,0),1.4);m=np.clip((m-0.3)/0.45,0,1)
    prev=m if prev is None else 0.5*prev+0.5*m
    k=[LM[j] for j in range(max(1,i-4),min(239,i+4)+1) if j in LM]
    fc=(np.mean([p[0][0]+p[1][0] for p in k])/2,np.mean([p[0][1]+p[1][1] for p in k])/2+40) if k else (360,420)
    # A: original background, soft depth-of-field
    inv=1-cv2.dilate(prev,np.ones((9,9),np.uint8))
    num=cv2.GaussianBlur(a.astype(np.float32)*inv[...,None],(0,0),11);den=cv2.GaussianBlur(inv,(0,0),11)[...,None]+1e-4
    A=a.astype(np.float32)*prev[...,None]+(num/den)*(1-prev[...,None])
    Image.fromarray(grade(A,fc).astype(np.uint8)).save(D+f'clip_A/{i:03d}.jpg',quality=94)
    # B: plain soft studio backdrop; shrink matte slightly to avoid dark fringe
    mb=cv2.erode(prev,np.ones((3,3),np.uint8));mb=cv2.GaussianBlur(mb,(0,0),1.2)[...,None]
    B=a.astype(np.float32)*mb+back*(1-mb)
    Image.fromarray(grade(B,fc).astype(np.uint8)).save(D+f'clip_B/{i:03d}.jpg',quality=94)
print('done')
