// Camera + on-device body tracking (MediaPipe Pose). Video frames are processed in the browser and never uploaded or stored.
const MP_VERSION = '0.10.14';
const MP_BASE = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VERSION}`;
const POSE_MODEL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';

let landmarker = null, loading = null;
async function loadLandmarker() {
  if (landmarker) return landmarker;
  if (!loading) loading = (async () => {
    const mod = await import(`${MP_BASE}/vision_bundle.mjs`);
    const fileset = await mod.FilesetResolver.forVisionTasks(`${MP_BASE}/wasm`);
    const make = (delegate) => mod.PoseLandmarker.createFromOptions(fileset, { baseOptions: { modelAssetPath: POSE_MODEL, delegate }, runningMode: 'VIDEO', numPoses: 1 });
    try { landmarker = await make('GPU'); } catch { landmarker = await make('CPU'); }
    return landmarker;
  })().catch((e) => { loading = null; throw e; });
  return loading;
}

const BONES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28]];

// Plain-language reasons for the common camera failures.
export function explainError(e) {
  const n = e && e.name;
  if (n === 'NotAllowedError' || n === 'SecurityError') return 'Camera permission was blocked. Allow the camera for this site in your browser settings, or tap Set done to count yourself.';
  if (n === 'NotFoundError' || n === 'OverconstrainedError') return 'No camera was found on this device.';
  if (n === 'NotReadableError') return 'The camera is in use by another app.';
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return 'This browser cannot open the camera (a secure https page is required).';
  return 'The body tracker could not start. Check your connection (it downloads once) and try again.';
}

export function createCoach(video, canvas) {
  let stream = null, raf = 0, last = 0, counter = null, cb = () => {}, paused = true, active = false, facing = 'user', frames = 0, hits = 0;
  const g = canvas.getContext('2d');
  video.muted = true; video.playsInline = true;

  function draw(lm) {
    if (canvas.width !== video.videoWidth) { canvas.width = video.videoWidth || 640; canvas.height = video.videoHeight || 480; }
    g.clearRect(0, 0, canvas.width, canvas.height);
    if (!lm) return;
    g.lineWidth = Math.max(3, canvas.width / 160); g.strokeStyle = '#c6ff3d'; g.fillStyle = '#ffffff'; g.lineCap = 'round';
    for (const [a, b] of BONES) { const p = lm[a], q = lm[b]; if ((p.visibility ?? 1) < 0.4 || (q.visibility ?? 1) < 0.4) continue; g.beginPath(); g.moveTo(p.x * canvas.width, p.y * canvas.height); g.lineTo(q.x * canvas.width, q.y * canvas.height); g.stroke(); }
    for (const i of [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]) { const p = lm[i]; if ((p.visibility ?? 1) < 0.4) continue; g.beginPath(); g.arc(p.x * canvas.width, p.y * canvas.height, g.lineWidth * 0.9, 0, 7); g.fill(); }
  }

  function loop(now) {
    raf = requestAnimationFrame(loop);
    if (paused || !landmarker || video.readyState < 2 || now - last < 60) return; // about 15 fps is plenty for counting
    last = now;
    let res; try { res = landmarker.detectForVideo(video, now); } catch { return; }
    const lm = res.landmarks && res.landmarks[0], w = res.worldLandmarks && res.worldLandmarks[0];
    frames++; if (lm) hits++;
    draw(lm || null);
    if (counter) cb(counter.update(lm || null, now, w || null));
  }

  return {
    get active() { return active; },
    get stats() { return { frames, hits }; },
    async start(face = 'user', onStatus = () => {}) {
      facing = face; onStatus('model');
      await loadLandmarker();
      onStatus('camera');
      if (stream) stream.getTracks().forEach((t) => t.stop());
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
      video.srcObject = stream; await video.play();
      active = true; paused = false; cancelAnimationFrame(raf); raf = requestAnimationFrame(loop); onStatus('running');
    },
    set(c, callback) { counter = c; if (callback) cb = callback; if (c && video.videoWidth) c.aspect = video.videoWidth / video.videoHeight; },
    pause(p) { paused = p; if (p) g.clearRect(0, 0, canvas.width, canvas.height); },
    stop() { cancelAnimationFrame(raf); if (stream) stream.getTracks().forEach((t) => t.stop()); stream = null; video.srcObject = null; active = false; paused = true; counter = null; },
  };
}
