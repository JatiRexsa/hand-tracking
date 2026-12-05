const VERSION = "0.10.14";
const CDN = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION}`;
const MODEL =
  "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";

// Mode performa: resolusi kamera dan batas deteksi per detik
const MODES = {
  lancar: { label: "Lancar", width: 480, height: 360, maxFps: 24 },
  tajam:  { label: "Tajam",  width: 640, height: 480, maxFps: 30 },
};

const BONES = [
  [0,1],[1,2],[2,3],[3,4],
  [0,5],[5,6],[6,7],[7,8],
  [5,9],[9,10],[10,11],[11,12],
  [9,13],[13,14],[14,15],[15,16],
  [13,17],[17,18],[18,19],[19,20],[0,17],
];

const $ = (id) => document.getElementById(id);
const video = $("video");
const canvas = $("overlay");
const ctx = canvas.getContext("2d");
const startBtn = $("startBtn");
const flipBtn = $("flipBtn");
const handsBtn = $("handsBtn");
const modeBtn = $("modeBtn");

let landmarker = null;
let stream = null;
let running = false;
let facing = "user";
let numHands = 1;
let mode = "lancar";

let lastRun = 0;
let lastVideoTime = -1;
let avgCost = 0;
let frames = 0;
let fpsStart = performance.now();
const previous = new Map(); // untuk menghaluskan titik

const setStatus = (text) => { $("status").textContent = text; };

async function createLandmarker() {
  const { FilesetResolver, HandLandmarker } = await import(`${CDN}/vision_bundle.mjs`);
  const files = await FilesetResolver.forVisionTasks(`${CDN}/wasm`);
  const options = (delegate) => ({
    baseOptions: { modelAssetPath: MODEL, delegate },
    runningMode: "VIDEO",
    numHands,
    minHandDetectionConfidence: 0.5,
    minHandPresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
  });
  try {
    return await HandLandmarker.createFromOptions(files, options("GPU"));
  } catch (err) {
    console.warn("GPU gagal, pakai CPU:", err);
    return await HandLandmarker.createFromOptions(files, options("CPU"));
  }
}

function stopCamera() {
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
}

async function startCamera() {
  stopCamera();
  const m = MODES[mode];
  stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: {
      facingMode: facing,
      width: { ideal: m.width },
      height: { ideal: m.height },
      frameRate: { ideal: 30, max: 30 },
    },
  });
  video.srcObject = stream;
  await video.play();
  $("stage").classList.toggle("mirror", facing === "user");
  lastVideoTime = -1;
  previous.clear();
}

// Haluskan getaran: gerakan kecil diredam, gerakan cepat langsung diikuti
function smooth(key, points) {
  const old = previous.get(key);
  const result = points.map((p, i) => {
    if (!old) return { x: p.x, y: p.y };
    const o = old[i];
    const a = Math.min(1, 0.35 + Math.hypot(p.x - o.x, p.y - o.y) * 20);
    return { x: o.x + (p.x - o.x) * a, y: o.y + (p.y - o.y) * a };
  });
  previous.set(key, result);
  return result;
}

function countFingers(points) {
  const ratio = canvas.width / canvas.height;
  const dist = (a, b) =>
    Math.hypot((points[a].x - points[b].x) * ratio, points[a].y - points[b].y);

  let count = dist(4, 17) > dist(3, 17) * 1.1 ? 1 : 0; // jempol
  for (const tip of [8, 12, 16, 20]) {
    if (dist(tip, 0) > dist(tip - 2, 0) * 1.1) count++;
  }
  return count;
}

function draw(hands, handedness) {
  if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
  }
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const counts = [];
  const seen = new Set();

  hands.forEach((raw, h) => {
    let key = handedness[h]?.[0]?.categoryName ?? String(h);
    if (seen.has(key)) key += h;
    seen.add(key);

    const pts = smooth(key, raw);
    const px = (p) => [p.x * canvas.width, p.y * canvas.height];

    // Semua garis digambar dalam satu path supaya ringan
    ctx.beginPath();
    for (const [a, b] of BONES) {
      ctx.moveTo(...px(pts[a]));
      ctx.lineTo(...px(pts[b]));
    }
    ctx.strokeStyle = "#00e5ff";
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.beginPath();
    for (const p of pts) {
      const [x, y] = px(p);
      ctx.moveTo(x + 4, y);
      ctx.arc(x, y, 4, 0, Math.PI * 2);
    }
    ctx.fillStyle = "#ffeb3b";
    ctx.fill();

    counts.push(countFingers(pts));
  });

  for (const key of previous.keys()) {
    if (!seen.has(key)) previous.delete(key);
  }
  $("fingers").textContent = `Jari: ${counts.length ? counts.join(" + ") : "-"}`;
}

function loop(now) {
  if (!running) return;
  requestAnimationFrame(loop);

  // Jeda menyesuaikan kemampuan HP agar tampilan tetap responsif
  const gap = Math.max(1000 / MODES[mode].maxFps, avgCost * 1.5);
  if (now - lastRun < gap - 2) return;
  if (video.readyState < 2 || video.currentTime === lastVideoTime) return;

  lastRun = now;
  lastVideoTime = video.currentTime;

  const t0 = performance.now();
  const result = landmarker.detectForVideo(video, t0);
  avgCost = avgCost * 0.9 + (performance.now() - t0) * 0.1;

  draw(result.landmarks, result.handedness ?? result.handednesses ?? []);

  frames++;
  if (t0 - fpsStart >= 1000) {
    const fps = Math.round((frames * 1000) / (t0 - fpsStart));
    $("stats").textContent = `FPS: ${fps} · ${Math.round(avgCost)} ms`;
    frames = 0;
    fpsStart = t0;
  }
}

function startLoop() {
  if (running) return;
  running = true;
  frames = 0;
  fpsStart = performance.now();
  requestAnimationFrame(loop);
}

// Jalankan aksi tombol tanpa bisa ditekan dobel
async function guarded(task) {
  const buttons = [startBtn, flipBtn, handsBtn, modeBtn];
  buttons.forEach((b) => (b.disabled = true));
  try {
    await task();
    setStatus("");
  } catch (err) {
    console.error(err);
    running = false;
    stopCamera();
    setStatus(
      err.name === "NotAllowedError"
        ? "Izin kamera ditolak. Aktifkan izin kamera di pengaturan browser."
        : `Gagal: ${err.message}`
    );
  } finally {
    const active = Boolean(stream);
    startBtn.disabled = active;
    flipBtn.disabled = !active;
    handsBtn.disabled = !active;
    modeBtn.disabled = false;
  }
}

startBtn.onclick = () => guarded(async () => {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error("Kamera butuh HTTPS dan browser modern (Chrome/Safari).");
  }
  setStatus("Membuka kamera...");
  await startCamera();
  setStatus("Memuat model (pertama kali agak lama)...");
  landmarker ??= await createLandmarker();
  startLoop();
});

flipBtn.onclick = () => guarded(async () => {
  facing = facing === "user" ? "environment" : "user";
  await startCamera();
});

handsBtn.onclick = () => guarded(async () => {
  numHands = numHands === 1 ? 2 : 1;
  await landmarker.setOptions({ numHands });
  handsBtn.textContent = `${numHands} Tangan`;
});

modeBtn.onclick = () => guarded(async () => {
  mode = mode === "lancar" ? "tajam" : "lancar";
  modeBtn.textContent = `Mode: ${MODES[mode].label}`;
  if (stream) await startCamera();
});

// Matikan kamera saat pindah aplikasi/tab supaya hemat baterai
document.addEventListener("visibilitychange", () => {
  if (document.hidden && stream) {
    running = false;
    stopCamera();
    startBtn.disabled = false;
    flipBtn.disabled = true;
    handsBtn.disabled = true;
    setStatus('Dijeda. Tekan "Mulai" untuk lanjut.');
  }
});
