const $ = id => document.getElementById(id);
const video = $("video"), overlay = $("overlay"), octx = overlay.getContext("2d");
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// ---------- Chart ----------
const chart = new Chart($("chart"), {
  type: "line",
  data: { labels: [], datasets: [
    { label: "Attention", data: [], borderColor: "#34d399" },
    { label: "Stress (camera)", data: [], borderColor: "#f87171" },
    { label: "Stress (mouse)", data: [], borderColor: "#fbbf24" },
  ]},
  options: { animation: false, scales: { y: { min: 0, max: 100 } } }
});

// ---------- State ----------
let latest = null;               // latest raw metrics
let base = null;                 // calibrated baseline
let calib = { active: true, frames: [], need: 60 };
let attention = 100, stressCam = 0, mouseStress = 0, emotion = "Neutral 😐";
let closedSince = null, blinkTimes = [], startTime = performance.now();
let prevYaw = null, prevPitch = null, moveEMA = 0;

// Eye landmark indices [p1, p2, p3, p4, p5, p6]
const L_EYE = [33, 160, 158, 133, 153, 144];
const R_EYE = [362, 385, 387, 263, 373, 380];
const EAR = (P, i) => (dist(P[i[1]], P[i[5]]) + dist(P[i[2]], P[i[4]])) / (2 * dist(P[i[0]], P[i[3]]));

function measure(P) {
  const faceW = dist(P[234], P[454]);
  const faceH = dist(P[10], P[152]);
  const ear = (EAR(P, L_EYE) + EAR(P, R_EYE)) / 2;
  // head pose (approx)
  const yaw = (dist(P[1], P[234]) - dist(P[1], P[454])) / faceW;
  const pitch = (P[1].y - P[10].y) / faceH;
  // gaze: iris position inside eye (0.5 = center) -> needs refineLandmarks
  const gl = dist(P[468], P[33]) / dist(P[33], P[133]);
  const gr = dist(P[473], P[362]) / dist(P[362], P[263]);
  const gazeX = (gl + gr) / 2;
  // face expression features
  const smile = dist(P[61], P[291]) / faceW;
  const mouthOpen = dist(P[13], P[14]) / faceH;
  const browGap = dist(P[107], P[336]) / faceW;
  const browRaise = ((P[159].y - P[105].y) + (P[386].y - P[334].y)) / 2 / faceH;
  return { ear, yaw, pitch, gazeX, smile, mouthOpen, browGap, browRaise };
}

function setBaseline() {
  const keys = Object.keys(calib.frames[0]);
  base = {};
  keys.forEach(k => base[k] = calib.frames.reduce((a, f) => a + f[k], 0) / calib.frames.length);
  calib.active = false;
  $("status").textContent = "Calibrated ✅ (scores are now meaningful)";
}

$("calib").onclick = () => {
  calib = { active: true, frames: [], need: 60 };
  base = null;
  $("status").textContent = "Calibrating... look straight ahead and keep a neutral face";
};

// ---------- Main per-frame logic ----------
function onResults(res) {
  overlay.width = video.videoWidth; overlay.height = video.videoHeight;
  octx.clearRect(0, 0, overlay.width, overlay.height);

  if (!res.multiFaceLandmarks || !res.multiFaceLandmarks.length) {
    latest = null;
    attention = attention * 0.95;           // attention decreases when no face is visible
    $("emotion").textContent = "Face not detected";
    render();
    return;
  }
  const P = res.multiFaceLandmarks[0];

  // eye + iris dots draw
  octx.fillStyle = "#38bdf8";
  [...L_EYE, ...R_EYE, 468, 473].forEach(i => {
    octx.beginPath();
    octx.arc(P[i].x * overlay.width, P[i].y * overlay.height, 2.5, 0, 7);
    octx.fill();
  });

  const m = measure(P);
  latest = m;

  if (calib.active) {
    calib.frames.push(m);
    $("status").textContent = `Calibrating ${calib.frames.length}/${calib.need}`;
    if (calib.frames.length >= calib.need) setBaseline();
    return;
  }

  const now = performance.now();

  // --- blink detection ---
  const closed = m.ear < 0.2;
  let eyesClosedLong = false;
  if (closed && closedSince === null) closedSince = now;
  if (!closed && closedSince !== null) {
    if (now - closedSince < 400) blinkTimes.push(now);   // brief closure = blink
    closedSince = null;
  }
  if (closedSince !== null && now - closedSince > 1000) eyesClosedLong = true; // drowsy
  blinkTimes = blinkTimes.filter(t => now - t < 60000);
  const elapsed = Math.min((now - startTime) / 1000, 60);
  const blinkRate = Math.round(blinkTimes.length * 60 / Math.max(elapsed, 10));

  // --- attention ---
  const headOff = Math.abs(m.yaw - base.yaw) > 0.2 || Math.abs(m.pitch - base.pitch) > 0.15;
  const gazeOff = Math.abs(m.gazeX - base.gazeX) > 0.1;
  let target = 100 - (headOff ? 40 : 0) - (gazeOff ? 30 : 0) - (eyesClosedLong ? 60 : 0);
  attention += (clamp(target, 0, 100) - attention) * 0.1;      // smoothing

  // --- emotion (rule-based approximation) ---
  if (m.smile > base.smile * 1.12) emotion = "Happy 😊";
  else if (m.mouthOpen > base.mouthOpen + 0.05 && m.browRaise > base.browRaise * 1.15) emotion = "Surprised 😮";
  else if (m.browGap < base.browGap * 0.88) emotion = "Tense 😠";
  else emotion = "Neutral 😐";

  // --- stress (camera) ---
  const furrow = clamp((base.browGap - m.browGap) / (base.browGap * 0.15), 0, 1);
  const blinkC = blinkRate > 25 ? clamp((blinkRate - 25) / 15, 0, 1) : 0;
  if (prevYaw !== null) moveEMA = moveEMA * 0.95 + (Math.abs(m.yaw - prevYaw) + Math.abs(m.pitch - prevPitch)) * 0.05;
  prevYaw = m.yaw; prevPitch = m.pitch;
  const moveC = clamp(moveEMA / 0.01, 0, 1);
  const s = 100 * (0.4 * furrow + 0.3 * blinkC + 0.3 * moveC);
  stressCam += (s - stressCam) * 0.1;

  $("blinks").textContent = blinkRate + " /min" + (eyesClosedLong ? " 😴" : "");
  $("headgaze").textContent = (headOff ? "Head: turned" : "Head: OK") + " | " + (gazeOff ? "Gaze: off" : "Gaze: OK");
  render();
}

function render() {
  $("attention").textContent = Math.round(attention) + "%";
  $("emotion").textContent = emotion;
  $("stressCam").textContent = Math.round(stressCam) + "%";
  $("stressMouse").textContent = Math.round(mouseStress) + "%";
  let tip = "Everything looks okay ✅";
  if (attention < 40) tip = "Your focus is dropping. Take a 5-minute break 👀";
  if (stressCam > 60 || mouseStress > 60) tip = "Stress appears high. Try 2 minutes of deep breathing 🌬️";
  $("tip").textContent = tip;
}

// ---------- Mouse stress ----------
let last = null, speeds = [], clicks = [];
document.addEventListener("mousemove", e => {
  const now = performance.now();
  if (last) { const dt = now - last.t; if (dt > 0) speeds.push(Math.hypot(e.clientX - last.x, e.clientY - last.y) / dt); }
  last = { x: e.clientX, y: e.clientY, t: now };
});
document.addEventListener("click", () => clicks.push(performance.now()));

setInterval(() => {
  const now = performance.now();
  clicks = clicks.filter(t => now - t < 3000);
  const rage = Math.min(clicks.length / 5, 1);
  let jitter = 0;
  if (speeds.length > 5) {
    const m = speeds.reduce((a, b) => a + b) / speeds.length;
    const sd = Math.sqrt(speeds.reduce((a, b) => a + (b - m) ** 2, 0) / speeds.length);
    jitter = Math.min(sd / (m + 0.01) / 3, 1);
  }
  speeds = [];
  const target = (0.5 * rage + 0.5 * jitter) * 100;
  mouseStress += (target - mouseStress) * 0.3;

  // chart update (1 sec)
  const t = new Date().toLocaleTimeString();
  chart.data.labels.push(t);
  chart.data.datasets[0].data.push(Math.round(attention));
  chart.data.datasets[1].data.push(Math.round(stressCam));
  chart.data.datasets[2].data.push(Math.round(mouseStress));
  if (chart.data.labels.length > 40) { chart.data.labels.shift(); chart.data.datasets.forEach(d => d.data.shift()); }
  chart.update();
}, 1000);

// ---------- Camera + MediaPipe ----------
const faceMesh = new FaceMesh({
  locateFile: f => `https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh@0.4.1633559619/${f}`
});
faceMesh.setOptions({ maxNumFaces: 1, refineLandmarks: true, minDetectionConfidence: 0.5, minTrackingConfidence: 0.5 });
faceMesh.onResults(onResults);

const cam = new Camera(video, {
  onFrame: async () => { await faceMesh.send({ image: video }); },
  width: 640, height: 480
});
$("start").onclick = () => {
  cam.start();
  $("status").textContent = "Camera is running. Calibration is in progress (neutral face)...";
};