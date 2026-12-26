const cvs = document.getElementById("classCanvas"), cctx = cvs.getContext("2d");
const tipEl = document.getElementById("classTip");
const sv = document.createElement("video");
sv.muted = true; sv.playsInline = true;
const d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

let fm2 = null, busy = false, lastFaces = [], sharing = false;

function faceScore(P) {
  const w = d(P[234], P[454]), h = d(P[10], P[152]);
  const yaw = (d(P[1], P[234]) - d(P[1], P[454])) / w;
  const pitch = (P[1].y - P[10].y) / h;
  const ear = (d(P[160], P[144]) + d(P[158], P[153])) / (2 * d(P[33], P[133]));
  let s = 0;
  if (Math.abs(yaw) < 0.2) s += 50;
  if (pitch > 0.3 && pitch < 0.8) s += 30;
  if (ear > 0.17) s += 20;
  return s;
}

function updateStats() {
  const scores = lastFaces.map(faceScore);
  const avg = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0;
  document.getElementById("faceCount").textContent = scores.length;
  document.getElementById("classAvg").textContent = scores.length ? avg + "%" : "--";
  tipEl.textContent = !scores.length ? "No faces detected (try gallery view)"
    : avg < 60 ? "Class attention is dropping. Ask a question 🙋" : "The class is engaged ✅";
}

// Each frame: draw the shared screen and face boxes
function drawLoop() {
  if (sharing && sv.videoWidth > 0) {
    if (cvs.width !== sv.videoWidth) { cvs.width = sv.videoWidth; cvs.height = sv.videoHeight; }
    cctx.drawImage(sv, 0, 0, cvs.width, cvs.height);
    lastFaces.forEach(P => {
      const s = faceScore(P);
      const xs = P.map(p => p.x * cvs.width), ys = P.map(p => p.y * cvs.height);
      const x = Math.min(...xs), y = Math.min(...ys);
      cctx.lineWidth = Math.max(3, cvs.width / 400);
      cctx.strokeStyle = cctx.fillStyle = s >= 60 ? "#34d399" : "#f87171";
      cctx.strokeRect(x, y, Math.max(...xs) - x, Math.max(...ys) - y);
      cctx.font = `bold ${Math.max(18, cvs.width / 50)}px Arial`;
      cctx.fillText(s + "%", x, y - 6);
    });
  }
  requestAnimationFrame(drawLoop);
}
drawLoop();

async function initMesh() {
  fm2 = new FaceMesh({
    locateFile: f => `https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh@0.4.1633559619/${f}`
  });
  fm2.setOptions({ maxNumFaces: 15, refineLandmarks: false, minDetectionConfidence: 0.4, minTrackingConfidence: 0.4 });
  fm2.onResults(res => { lastFaces = res.multiFaceLandmarks || []; updateStats(); });
  await fm2.initialize();
}

document.getElementById("shareBtn").onclick = async () => {
  try {
    tipEl.textContent = "Waiting for screen sharing permission...";
    const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
    sv.srcObject = stream;
    await sv.play();
    sharing = true;
    tipEl.textContent = "Sharing started ✅ Loading the face model (10-20 seconds)...";

    if (!fm2) await initMesh();
    tipEl.textContent = "Detection started ✅";

    const loop = setInterval(async () => {
      if (!stream.active) { clearInterval(loop); sharing = false; tipEl.textContent = "Sharing has stopped"; return; }
      if (busy || sv.videoWidth === 0) return;
      busy = true;
      try { await fm2.send({ image: sv }); }
      catch (e) { tipEl.textContent = "Detection error: " + e.message; console.error(e); }
      busy = false;
    }, 700);
  } catch (e) {
    tipEl.textContent = "Error: " + e.message;
    console.error(e);
  }
};