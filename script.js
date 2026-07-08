const THREE = window.THREE;
const revealTargets = document.querySelectorAll(".reveal, .concept-section");
const crossfadeGroups = document.querySelectorAll("[data-crossfade]");
const hero = document.querySelector(".hero");
const webScene = document.querySelector(".web-scene");
let webHasDrawn = false;
let webExperience = null;

const spiderSpokes = [-164, -137, -112, -86, -61, -36, -14, 10, 35, 62, 91, 121, 149, 176].map(
  (angle) => (angle * Math.PI) / 180,
);
const spiderRings = [0.16, 0.27, 0.39, 0.51, 0.64, 0.78, 0.92];
const ringWobble = [
  [0.02, -0.01, 0.03, -0.02, 0.01, 0.04, -0.01, 0.02, -0.03, 0.01, 0.02, -0.02, 0.03, -0.01],
  [-0.01, 0.03, -0.02, 0.02, 0.04, -0.02, 0.02, -0.01, 0.03, -0.03, 0.01, 0.04, -0.02, 0.02],
  [0.03, 0.01, -0.03, 0.04, -0.01, 0.02, -0.02, 0.03, 0.01, -0.02, 0.04, -0.01, 0.02, -0.03],
  [-0.02, 0.04, 0.01, -0.03, 0.03, -0.01, 0.04, -0.02, 0.02, 0.01, -0.04, 0.03, -0.01, 0.02],
  [0.01, -0.03, 0.04, 0.02, -0.02, 0.03, -0.01, 0.04, -0.03, 0.02, 0.01, -0.02, 0.03, -0.04],
  [0.04, -0.02, 0.02, -0.01, 0.03, -0.04, 0.02, 0.01, -0.02, 0.04, -0.01, 0.03, -0.03, 0.02],
  [-0.03, 0.02, -0.01, 0.03, -0.04, 0.02, 0.04, -0.03, 0.01, 0.02, -0.02, 0.04, -0.01, 0.03],
];

function easeOutCubic(value) {
  return 1 - Math.pow(1 - value, 3);
}

function clamp(value, min = 0, max = 1) {
  return Math.min(max, Math.max(min, value));
}

function setupCrossfade(group) {
  const frames = Array.from(group.querySelectorAll("img"));
  if (frames.length < 2) {
    if (frames[0]) frames[0].style.opacity = "1";
    return;
  }

  let activeIndex = 0;
  let frameId = null;
  const speed = Number(group.dataset.speed) || 7600;
  const fadeMs = 800;

  frames.forEach((frame, index) => {
    frame.style.opacity = index === 0 ? "1" : "0";
  });

  function fadeTo(frame, target, duration, done) {
    const startedAt = performance.now();
    const from = Number.parseFloat(frame.style.opacity || "0") || 0;

    function tick(now) {
      const progress = clamp((now - startedAt) / duration);
      const eased = easeOutCubic(progress);
      frame.style.opacity = String(from + (target - from) * eased);
      if (progress < 1) {
        frameId = requestAnimationFrame(tick);
      } else if (done) {
        done();
      }
    }

    frameId = requestAnimationFrame(tick);
  }

  function swapFrame() {
    const current = frames[activeIndex];
    const nextIndex = (activeIndex + 1) % frames.length;
    const next = frames[nextIndex];

    if (frameId) cancelAnimationFrame(frameId);
    next.style.opacity = next.style.opacity || "0";
    fadeTo(current, 0, fadeMs);
    fadeTo(next, 1, fadeMs, () => {
      activeIndex = nextIndex;
    });
  }

  window.setInterval(swapFrame, speed);
}

function spiderPoint(angle, radius, ringIndex, spokeIndex) {
  const wobble = ringWobble[ringIndex]?.[spokeIndex] || 0;
  const stretched = radius + wobble;
  const lean = Math.sin(angle * 2.1 + ringIndex * 0.7) * 0.12 * radius;
  return new THREE.Vector3(
    Math.cos(angle) * 2.72 * stretched + lean,
    Math.sin(angle) * 1.28 * stretched,
    Math.sin(angle * 1.7 + ringIndex * 0.66) * 0.22 * radius,
  );
}

function makeThreadMaterial(opacity) {
  return new THREE.MeshBasicMaterial({
    color: 0xf5f1e5,
    transparent: true,
    opacity,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

function makeThreadSegment(start, end, radius, opacity, delay, duration, group) {
  const curve = new THREE.LineCurve3(start, end);
  const geometry = new THREE.TubeGeometry(curve, 2, radius, 5, false);
  const mesh = new THREE.Mesh(geometry, makeThreadMaterial(opacity));
  mesh.userData = { baseOpacity: opacity, delay, duration };
  mesh.visible = false;
  group.add(mesh);
  return mesh;
}

function makeBrokenThread(start, end, radius, opacity, delay, duration, group, patternOffset = 0) {
  const pattern = [0.08, 0.15, 0.07, 0.19, 0.11, 0.16];
  const created = [];
  let cursor = 0;
  let patternIndex = patternOffset % pattern.length;
  let draw = true;

  while (cursor < 1) {
    const next = Math.min(1, cursor + pattern[patternIndex]);
    if (draw) {
      const from = start.clone().lerp(end, cursor);
      const to = start.clone().lerp(end, next);
      created.push(makeThreadSegment(from, to, radius, opacity, delay + cursor * duration * 0.35, duration, group));
    }
    cursor = next;
    patternIndex = (patternIndex + 1) % pattern.length;
    draw = !draw;
  }

  return created;
}

function setThreadReveal(object, progress) {
  const local = clamp((progress - object.userData.delay) / object.userData.duration);
  const opacity = object.userData.baseOpacity * easeOutCubic(local);
  object.visible = opacity > 0.01;
  object.material.opacity = opacity;
}

function setupThreeWeb() {
  if (!webScene || webExperience) return webExperience;
  if (typeof THREE === "undefined") {
    webScene.classList.add("is-webgl-unavailable");
    return null;
  }

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-3.8, 3.8, 2.2, -2.2, 0.1, 20);
  camera.position.set(0, 0, 7);

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  webScene.appendChild(renderer.domElement);

  const root = new THREE.Group();
  root.rotation.x = -0.18;
  root.rotation.z = -0.03;
  scene.add(root);

  const glowMaterial = new THREE.MeshBasicMaterial({
    color: 0x8b9a89,
    transparent: true,
    opacity: 0.06,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const glow = new THREE.Mesh(new THREE.SphereGeometry(1.1, 32, 16), glowMaterial);
  glow.scale.set(2.8, 1.2, 0.22);
  root.add(glow);

  const threads = [];
  const center = new THREE.Vector3(0, 0, 0.02);

  spiderSpokes.forEach((angle, index) => {
    const end = spiderPoint(angle, 0.99, spiderRings.length - 1, index);
    const radius = 0.005 + (index % 4) * 0.002 + (index % 3 === 0 ? 0.003 : 0);
    threads.push(...makeBrokenThread(center, end, radius, 0.35, index * 0.012, 0.55, root, index));
  });

  spiderRings.forEach((radius, ringIndex) => {
    const points = spiderSpokes.map((angle, spokeIndex) => spiderPoint(angle, radius, ringIndex, spokeIndex));
    for (let index = 0; index < points.length - 1; index += 1) {
      const tubeRadius = 0.004 + ringIndex * 0.0011 + (ringIndex % 2) * 0.0015;
      const opacity = 0.19 + ringIndex * 0.025;
      threads.push(
        ...makeBrokenThread(
          points[index],
          points[index + 1],
          tubeRadius,
          opacity,
          0.16 + ringIndex * 0.065 + index * 0.006,
          0.5,
          root,
          ringIndex + index,
        ),
      );
    }
  });

  [
    [1, 6, 0.18, 0.78],
    [3, 9, 0.35, 0.92],
    [5, 11, 0.26, 0.72],
    [8, 13, 0.22, 0.86],
    [0, 4, 0.5, 1],
  ].forEach(([fromSpoke, toSpoke, fromRadius, toRadius], index) => {
    threads.push(
      ...makeBrokenThread(
        spiderPoint(spiderSpokes[fromSpoke], fromRadius, 1, fromSpoke),
        spiderPoint(spiderSpokes[toSpoke], toRadius, 5, toSpoke),
        0.004 + index * 0.001,
        0.14,
        0.5 + index * 0.045,
        0.45,
        root,
        index + 2,
      ),
    );
  });

  const knot = new THREE.Mesh(
    new THREE.SphereGeometry(0.035, 18, 12),
    new THREE.MeshBasicMaterial({ color: 0xf5f1e5, transparent: true, opacity: 0.42, depthWrite: false }),
  );
  knot.userData = { baseOpacity: 0.42, delay: 0.02, duration: 0.55 };
  threads.push(knot);
  root.add(knot);

  let drawStartedAt = null;
  let drawProgress = 0;

  function resize() {
    const rect = webScene.getBoundingClientRect();
    const width = Math.max(1, Math.round(rect.width));
    const height = Math.max(1, Math.round(rect.height));
    const aspect = width / height;
    camera.left = -3.1 * aspect;
    camera.right = 3.1 * aspect;
    camera.top = 2.12;
    camera.bottom = -2.12;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
  }

  function start() {
    if (!drawStartedAt) drawStartedAt = performance.now();
  }

  function render(now) {
    if (drawStartedAt) {
      drawProgress = clamp((now - drawStartedAt) / 4400);
    }

    threads.forEach((thread) => setThreadReveal(thread, drawProgress));
    const drift = now * 0.00022;
    root.rotation.y = Math.sin(drift) * 0.18;
    root.rotation.x = -0.18 + Math.sin(drift * 0.72) * 0.045;
    root.position.y = Math.sin(drift * 1.4) * 0.045;
    glow.material.opacity = 0.035 + 0.035 * drawProgress;

    renderer.render(scene, camera);
    requestAnimationFrame(render);
  }

  resize();
  requestAnimationFrame(render);
  webExperience = { resize, start };
  return webExperience;
}

function startConceptWeb() {
  const experience = setupThreeWeb();
  if (!experience || webHasDrawn) return;
  webHasDrawn = true;
  experience.start();
}
function setupImageLightbox() {
  const zoomableImages = document.querySelectorAll(".look-card > img, .detail-item > img, .material-card > img, .sketch-card > img");
  if (!zoomableImages.length) return;

  const overlay = document.createElement("div");
  overlay.className = "image-lightbox";
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.setAttribute("aria-label", "Expanded garment image");

  const stage = document.createElement("div");
  stage.className = "lightbox-stage";

  const image = document.createElement("img");
  image.className = "lightbox-image";
  image.alt = "";
  image.draggable = false;

  stage.appendChild(image);
  overlay.appendChild(stage);
  document.body.appendChild(overlay);

  let scale = 1;
  let panX = 0;
  let panY = 0;
  let savedScrollY = 0;
  let isOpen = false;
  let isPanning = false;
  let panStartX = 0;
  let panStartY = 0;
  let panOriginX = 0;
  let panOriginY = 0;

  function applyScale() {
    image.style.setProperty("--lightbox-scale", scale.toFixed(2));
    image.style.setProperty("--lightbox-pan-x", `${panX.toFixed(1)}px`);
    image.style.setProperty("--lightbox-pan-y", `${panY.toFixed(1)}px`);
  }

  function stopPanning() {
    isPanning = false;
    overlay.classList.remove("is-panning");
  }

  function lockPageScroll() {
    savedScrollY = window.scrollY || window.pageYOffset || 0;
    document.body.classList.add("lightbox-open");
    document.body.style.position = "fixed";
    document.body.style.top = `-${savedScrollY}px`;
    document.body.style.left = "0";
    document.body.style.right = "0";
    document.body.style.width = "100%";
  }

  function unlockPageScroll() {
    const restoreY = savedScrollY;
    const html = document.documentElement;
    const previousScrollBehavior = html.style.scrollBehavior;
    html.style.scrollBehavior = "auto";
    document.body.classList.remove("lightbox-open");
    document.body.style.position = "";
    document.body.style.top = "";
    document.body.style.left = "";
    document.body.style.right = "";
    document.body.style.width = "";
    window.scrollTo({ top: restoreY, left: 0, behavior: "auto" });
    requestAnimationFrame(() => window.scrollTo({ top: restoreY, left: 0, behavior: "auto" }));
    window.setTimeout(() => {
      window.scrollTo({ top: restoreY, left: 0, behavior: "auto" });
      html.style.scrollBehavior = previousScrollBehavior;
    }, 80);
  }

  function openLightbox(sourceImage) {
    scale = 1;
    panX = 0;
    panY = 0;
    stopPanning();
    image.src = sourceImage.currentSrc || sourceImage.src;
    image.alt = sourceImage.alt || "Expanded garment image";
    applyScale();
    lockPageScroll();
    overlay.classList.add("is-open");
    isOpen = true;
  }

  function closeLightbox() {
    if (!isOpen) return;
    overlay.classList.remove("is-open");
    stopPanning();
    isOpen = false;
    window.setTimeout(() => {
      if (!isOpen) {
        image.removeAttribute("src");
      }
    }, 240);
    unlockPageScroll();
  }

  zoomableImages.forEach((zoomableImage) => {
    zoomableImage.addEventListener("click", () => openLightbox(zoomableImage));
  });

  overlay.addEventListener("click", (event) => {
    if (event.target === overlay || event.target === stage) {
      closeLightbox();
    }
  });

  image.addEventListener("mousedown", (event) => {
    if (!isOpen || event.button !== 1) return;
    event.preventDefault();
    event.stopPropagation();
    isPanning = true;
    panStartX = event.clientX;
    panStartY = event.clientY;
    panOriginX = panX;
    panOriginY = panY;
    overlay.classList.add("is-panning");
  });

  image.addEventListener("auxclick", (event) => {
    if (event.button === 1) {
      event.preventDefault();
      event.stopPropagation();
    }
  });

  window.addEventListener("mousemove", (event) => {
    if (!isOpen || !isPanning) return;
    event.preventDefault();
    panX = panOriginX + event.clientX - panStartX;
    panY = panOriginY + event.clientY - panStartY;
    applyScale();
  });

  window.addEventListener("mouseup", (event) => {
    if (event.button === 1) {
      stopPanning();
    }
  });

  overlay.addEventListener(
    "wheel",
    (event) => {
      if (!isOpen) return;
      event.preventDefault();
      event.stopPropagation();
      const delta = event.deltaY < 0 ? 0.12 : -0.12;
      scale = clamp(scale + delta, 0.5, 3.2);
      applyScale();
    },
    { passive: false },
  );

  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      closeLightbox();
    }
  });
}

const observer = new IntersectionObserver(
  (entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add("is-visible");
      if (entry.target.classList.contains("concept-section")) {
        startConceptWeb();
      }
      observer.unobserve(entry.target);
    });
  },
  {
    rootMargin: "0px 0px -12% 0px",
    threshold: 0.14,
  },
);

revealTargets.forEach((target) => observer.observe(target));
crossfadeGroups.forEach(setupCrossfade);
setupThreeWeb();
setupImageLightbox();

window.addEventListener("resize", () => webExperience?.resize(), { passive: true });

window.addEventListener(
  "scroll",
  () => {
    const scrolled = Math.min(window.scrollY, window.innerHeight);
    hero?.style.setProperty("--parallax", `${scrolled * 0.08}px`);
  },
  { passive: true },
);













