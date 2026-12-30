// Finds the face in small pictures from the camera, away from the game so that it never holds up a frame.
// Google's MediaPipe Face Landmarker (Apache 2.0), fetched only when somebody asks to fly this way. Nothing about the player leaves this computer: the library may fetch its own parts and nothing else, not even its usage reports.
const LIB = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0', MODEL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
const get = self.fetch.bind(self); self.fetch = (u, o) => { const s = String(u?.url || u), m = (o?.method || u?.method || 'GET').toUpperCase(); return m === 'GET' && (s.startsWith(LIB) || s === MODEL || s.startsWith('data:') || s.startsWith('blob:')) ? get(u, o) : Promise.reject(new TypeError('not from here')); };
let face = null, t0 = 0; const gap = (p, a, b, w, h) => Math.hypot((p[a].x - p[b].x) * w, (p[a].y - p[b].y) * h);
const open = async () => { const { FaceLandmarker, FilesetResolver } = await import(LIB + '/vision_bundle.mjs'), set = await FilesetResolver.forVisionTasks(LIB + '/wasm', true); face = await FaceLandmarker.createFromOptions(set, { baseOptions: { modelAssetPath: MODEL, delegate: 'CPU' }, runningMode: 'VIDEO', numFaces: 1, outputFacialTransformationMatrixes: true, outputFaceBlendshapes: false }); /* the first look is always a slow one, so it is had now, at nothing */ for (let i = 0; i < 2; i++) { const c = new OffscreenCanvas(320, 240); c.getContext('2d').fillRect(0, 0, 320, 240); const p = c.transferToImageBitmap(); face.detectForVideo(p, ++t0); p.close(); } };
onmessage = async e => {
  if (e.data.init) { try { await open(); postMessage({ ready: 1 }); } catch (x) { postMessage({ fail: String(x?.message || x) }); } return; }
  const { pic } = e.data; let out = null; const a = performance.now();
  try { t0 = Math.max(t0 + 1, a); const r = face.detectForVideo(pic, t0), m = r.facialTransformationMatrixes?.[0]?.data, p = r.faceLandmarks?.[0], w = pic.width, h = pic.height;
    /* the way the face points (third column) and the way its top points (second), as the camera sees them: his right is the camera's left. The mouth is measured against the face, so that near or far makes no difference */
    if (m && p) out = { x: Math.atan2(-m[8], m[10]), y: Math.asin(Math.max(-1, Math.min(1, m[9]))), r: Math.atan2(-m[4], m[5]), z: Math.abs(m[14]), m: gap(p, 13, 14, w, h) / gap(p, 10, 152, w, h) };
  } catch (x) { postMessage({ fail: String(x?.message || x) }); return; } finally { pic.close(); }
  postMessage({ out, ms: performance.now() - a });
};
