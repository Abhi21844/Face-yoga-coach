import numpy as np, mediapipe as mp, json
from PIL import Image
D='/tmp/claude-0/w/'
fl=mp.tasks.vision.FaceLandmarker.create_from_options(mp.tasks.vision.FaceLandmarkerOptions(
 base_options=mp.tasks.BaseOptions(model_asset_path=D+'face_landmarker.task'),num_faces=1,min_face_detection_confidence=0.2,min_face_presence_confidence=0.2,min_tracking_confidence=0.2))
out={}
for i in range(1,240):
    im=Image.open(D+f'clip_raw/{i:03d}.jpg').convert('RGB').crop((0,150,720,1280)).resize((816,1280)).crop((48,0,768,1280))
    r=fl.detect(mp.Image(image_format=mp.ImageFormat.SRGB,data=np.asarray(im)))
    if r.face_landmarks:
        L=r.face_landmarks[0]
        # iris centres 468 (right eye of subject), 473 (left)
        out[i]=[[L[468].x*720,L[468].y*1280],[L[473].x*720,L[473].y*1280]]
json.dump(out,open(D+'lm.json','w'))
print(len(out),'of 239 frames detected')
