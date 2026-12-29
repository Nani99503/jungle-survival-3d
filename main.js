import * as THREE from "three";

const mount = document.querySelector("#scene");
const waterVision = document.querySelector("#waterVision");
const loading = document.querySelector("#loading");
const hint = document.querySelector("#hint");
const playLandscapeButton = document.querySelector("#playLandscape");
const rotateMessage = document.querySelector("#rotateMessage");
playLandscapeButton?.addEventListener("click", async () => {
  try {
    if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
      await document.documentElement.requestFullscreen();
    }
    if (screen.orientation?.lock) await screen.orientation.lock("landscape");
    rotateMessage.textContent = "Landscape mode requested. If the screen stays upright, rotate your phone manually.";
  } catch (error) {
    rotateMessage.textContent = "Please rotate your phone sideways. Your browser does not allow automatic landscape mode here.";
  }
});

const isMobileDevice = matchMedia("(max-width: 900px), (pointer: coarse)").matches;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x819b83);
scene.fog = new THREE.FogExp2(0x819b83, 0.009);

// Procedural tropical sky dome: blue zenith, warm horizon, soft cloud banks and sun glow.
scene.background = new THREE.Color(0x9ab8c5);
scene.fog = new THREE.FogExp2(0x91a99a, 0.0085);
const skyUniforms = {
  uSunDirection: { value: new THREE.Vector3(-0.42, 0.78, 0.46).normalize() },
  uTime: { value: 0 },
  uWeatherDim: { value: 0 },
  uDaylight: { value: 1 },
  uSunWarmth: { value: 0 }
};
const skyMaterial = new THREE.ShaderMaterial({
  uniforms: skyUniforms,
  side: THREE.BackSide,
  depthWrite: false,
  depthTest: false,
  vertexShader: `
    varying vec3 vSkyDirection;
    void main() {
      vSkyDirection = normalize(position);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform vec3 uSunDirection;
    uniform float uTime;
    uniform float uWeatherDim;
    uniform float uDaylight;
    uniform float uSunWarmth;
    varying vec3 vSkyDirection;
    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
    }
    float noise(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
                 mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
    }
    float cloudField(vec2 p) {
      float n = 0.0;
      float a = 0.55;
      for (int i = 0; i < 4; i++) {
        n += noise(p) * a;
        p = p * 2.03 + vec2(13.7, 7.1);
        a *= 0.5;
      }
      return n;
    }
    void main() {
      vec3 d = normalize(vSkyDirection);
      float h = clamp(d.y * 0.5 + 0.5, 0.0, 1.0);
      vec3 nightHorizon = vec3(0.055, 0.075, 0.13);
      vec3 nightMid = vec3(0.025, 0.045, 0.105);
      vec3 nightZenith = vec3(0.008, 0.018, 0.055);
      vec3 horizon = mix(nightHorizon, vec3(0.77, 0.82, 0.76), uDaylight);
      vec3 midSky = mix(nightMid, vec3(0.34, 0.61, 0.73), uDaylight);
      vec3 zenith = mix(nightZenith, vec3(0.10, 0.31, 0.53), uDaylight);
      horizon = mix(horizon, vec3(0.95, 0.43, 0.22), uSunWarmth * 0.48);
      midSky = mix(midSky, vec3(0.42, 0.27, 0.38), uSunWarmth * 0.32);
      vec3 sky = mix(horizon, midSky, smoothstep(0.02, 0.48, h));
      sky = mix(sky, zenith, smoothstep(0.40, 0.98, h));
      float horizonGlow = exp(-abs(d.y) * 8.0);
      sky += vec3(0.20, 0.16, 0.09) * horizonGlow * 0.28;
      vec2 cloudUV = d.xz / max(0.22, d.y + 0.48);
      cloudUV = cloudUV * vec2(2.1, 1.35) + vec2(uTime * 0.006, uTime * 0.002);
      float broadCloud = cloudField(cloudUV);
      float cloudDetail = cloudField(cloudUV * 2.7 + vec2(4.2, -2.8));
      float cloudMask = smoothstep(0.47, 0.72, broadCloud + (cloudDetail - 0.5) * 0.12)
                      * smoothstep(-0.10, 0.34, d.y);
      float cloudSilver = smoothstep(0.52, 0.78, cloudDetail) * cloudMask;
      float cloudLight = 0.72 + 0.28 * max(d.y, 0.0);
      vec3 cloudColor = mix(vec3(0.66, 0.76, 0.77), vec3(0.96, 0.96, 0.88), cloudSilver);
      sky = mix(sky, cloudColor * cloudLight, cloudMask * 0.68);
      float highCloud = cloudField(cloudUV * 0.48 + vec2(-uTime * 0.002, uTime * 0.001));
      float highMask = smoothstep(0.58, 0.79, highCloud) * smoothstep(0.18, 0.62, d.y);
      sky = mix(sky, vec3(0.76, 0.84, 0.85), highMask * 0.16);
      float sunDot = max(dot(d, normalize(uSunDirection)), 0.0);
      float sunDisk = smoothstep(0.9991, 0.99975, sunDot);
      float sunHalo = pow(sunDot, 18.0) * 0.38 + pow(sunDot, 5.0) * 0.10;
      float wideSunGlow = pow(sunDot, 2.2) * 0.055;
      sky += vec3(1.0, 0.72, 0.40) * (sunHalo + sunDisk * 1.8 + wideSunGlow);
      sky *= 1.0 - uWeatherDim * 0.22;
    gl_FragColor = vec4(sky, 1.0);
    }
  `
});
const skyDome = new THREE.Mesh(new THREE.SphereGeometry(240, 48, 32), skyMaterial);
skyDome.renderOrder = -1000;
scene.add(skyDome);

// Lightweight night sky: fixed star points and a softly glowing moon.
const starPositions = [];
for (let i = 0; i < 260; i++) {
  const y = 0.12 + Math.random() * 0.86;
  const angle = Math.random() * Math.PI * 2;
  const ring = Math.sqrt(1 - y * y);
  starPositions.push(Math.cos(angle) * ring * 218, y * 218, Math.sin(angle) * ring * 218);
}
const starGeometry = new THREE.BufferGeometry();
starGeometry.setAttribute("position", new THREE.Float32BufferAttribute(starPositions, 3));
const starMaterial = new THREE.PointsMaterial({
  color: 0xdce8ff, size: isMobileDevice ? 1.05 : 1.35,
  sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false
});
const nightStars = new THREE.Points(starGeometry, starMaterial);
nightStars.frustumCulled = false;
nightStars.renderOrder = -999;
scene.add(nightStars);

const moonMaterial = new THREE.MeshBasicMaterial({
  color: 0xdce6ff, transparent: true, opacity: 0,
  fog: false, depthWrite: false
});
const moon = new THREE.Mesh(new THREE.SphereGeometry(4.2, 20, 16), moonMaterial);
moon.renderOrder = -998;
scene.add(moon);
const moonGlow = new THREE.Mesh(
  new THREE.SphereGeometry(6.2, 16, 12),
  new THREE.MeshBasicMaterial({ color: 0x819bd0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })
);
moonGlow.renderOrder = -999;
scene.add(moonGlow);
const moonLight = new THREE.DirectionalLight(0x9eb9f0, 0);
moonLight.castShadow = false;
scene.add(moonLight);

const viewWidth = mount.clientWidth || innerWidth;
const viewHeight = mount.clientHeight || innerHeight;
const camera = new THREE.PerspectiveCamera(70, viewWidth / viewHeight, 0.1, 500);
camera.position.set(0, 1.7, 8);
const renderer = new THREE.WebGLRenderer({
  antialias: !isMobileDevice,
  powerPreference: "high-performance",
  alpha: false,
  stencil: false,
  depth: true
});
// Adaptive resolution keeps the scene sharp without overwhelming mid-range phones.
const maxRenderPixelRatio = isMobileDevice ? 1.15 : 1.6;
let activeRenderPixelRatio = Math.min(devicePixelRatio || 1, maxRenderPixelRatio);
const renderPixelRatio = () => activeRenderPixelRatio;
renderer.setPixelRatio(renderPixelRatio());
renderer.setSize(viewWidth, viewHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
// pmndrs handles tone mapping at the end of the post-processing chain.
renderer.toneMapping = THREE.NoToneMapping;
renderer.toneMappingExposure = isMobileDevice ? 1.08 : 1.12;
renderer.useLegacyLights = false;
renderer.domElement.setAttribute("aria-label", "3D jungle game view");
renderer.domElement.style.touchAction = "none";
mount.appendChild(renderer.domElement);

// pmndrs post-processing: restrained bloom and vignette for a cinematic image.
// Mobile uses reduced effect resolution and no MSAA to keep GPU cost controlled.
let composer = null;
let weatherHueSaturation = null;
let weatherBrightnessContrast = null;
try {
  // Optional visual effects must never prevent the core game from starting.
  const {
    BloomEffect, BrightnessContrastEffect, EffectComposer, EffectPass,
    HueSaturationEffect, RenderPass, ToneMappingEffect, ToneMappingMode, VignetteEffect
  } = await import("postprocessing");
  const bloomEffect = new BloomEffect({
    intensity: isMobileDevice ? 0.42 : 0.58,
    luminanceThreshold: 0.76,
    luminanceSmoothing: 0.16,
    mipmapBlur: true,
    resolutionScale: isMobileDevice ? 0.45 : 0.7
  });
  const vignetteEffect = new VignetteEffect({ offset: 0.32, darkness: 0.22 });
  // Natural jungle grade: gently richer foliage, restrained saturation and contrast.
  weatherHueSaturation = new HueSaturationEffect({ hue: 0, saturation: 0.075 });
  weatherBrightnessContrast = new BrightnessContrastEffect({ brightness: 0.015, contrast: 0.055 });
  const toneMappingEffect = new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC });
  composer = new EffectComposer(renderer, {
    multisampling: isMobileDevice ? 0 : Math.min(2, renderer.capabilities.maxSamples)
  });
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new EffectPass(camera, bloomEffect, vignetteEffect));
  composer.addPass(new EffectPass(camera, weatherHueSaturation, weatherBrightnessContrast));
  composer.addPass(new EffectPass(camera, toneMappingEffect));
  composer.setSize(viewWidth * activeRenderPixelRatio, viewHeight * activeRenderPixelRatio);
} catch (postFxError) {
  console.warn("Post-processing unavailable; using standard Three.js rendering.", postFxError);
  composer = null;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
}

scene.add(new THREE.HemisphereLight(0xcfe6d0, 0x283322, 1.65));
const sun = new THREE.DirectionalLight(0xffedc6, 2.2);
sun.position.set(-35, 65, 25);
sun.castShadow = true;
sun.shadow.mapSize.set(isMobileDevice ? 1024 : 2048, isMobileDevice ? 1024 : 2048);
sun.shadow.camera.left = -45; sun.shadow.camera.right = 45;
sun.shadow.camera.top = 45; sun.shadow.camera.bottom = -45;
sun.shadow.camera.near = 0.5;
sun.shadow.camera.far = 150;
sun.shadow.bias = -0.00022;
sun.shadow.normalBias = 0.035;
sun.shadow.radius = isMobileDevice ? 3 : 5;
// Stable cinematic shadow tuning: tighter camera bounds retain useful detail
// around the playable jungle while a soft fill prevents crushed dark foliage.
sun.shadow.camera.left = -38; sun.shadow.camera.right = 38;
sun.shadow.camera.top = 38; sun.shadow.camera.bottom = -38;
sun.shadow.autoUpdate = true;
const jungleFill = new THREE.DirectionalLight(0x9bb8a0, isMobileDevice ? 0.28 : 0.34);
jungleFill.position.set(24, 18, -30);
jungleFill.castShadow = false;
scene.add(jungleFill);
scene.add(sun);
const baseSunIntensity = sun.intensity;
const baseSunColor = sun.color.clone();
const baseHemisphere = scene.children.find(object => object.isHemisphereLight);
const baseHemisphereIntensity = baseHemisphere ? baseHemisphere.intensity : 1.65;
const baseHemisphereGroundColor = baseHemisphere ? baseHemisphere.groundColor.clone() : new THREE.Color(0x283322);
const clearFogColor = new THREE.Color(0x91a99a);
const rainFogColor = new THREE.Color(0x788b87);
const stormFogColor = new THREE.Color(0x4b5b60);

// Cinematic canopy light shafts. These soft additive cones suggest sunlight
// filtering through gaps in the foliage without requiring expensive volumetrics.
const shaftUniforms = { uTime: { value: 0 } };
const shaftMaterial = new THREE.ShaderMaterial({
  uniforms: shaftUniforms,
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  side: THREE.DoubleSide,
  vertexShader: `
    varying vec3 vLocal;
    varying float vHeight;
    void main() {
      vLocal = position;
      vHeight = uv.y;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform float uTime;
    varying vec3 vLocal;
    varying float vHeight;
    void main() {
      float radiusAtHeight = mix(2.35, 0.10, vHeight);
      float radial = length(vLocal.xz) / max(radiusAtHeight, 0.001);
      float softCore = 1.0 - smoothstep(0.12, 1.0, radial);
      float edgeFade = smoothstep(0.0, 0.16, vHeight) * (1.0 - smoothstep(0.72, 1.0, vHeight));
      float shimmer = 0.84 + 0.16 * sin(uTime * 0.7 + vLocal.y * 0.22);
      float canopyPulse = 0.92 + 0.08 * sin(uTime * 0.19 + vLocal.x * 0.12 + vLocal.z * 0.08);
      float alpha = softCore * edgeFade * shimmer * canopyPulse * 0.115;
      vec3 warmLight = vec3(0.82, 0.91, 0.68);
      gl_FragColor = vec4(warmLight, alpha);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `
});
const lightShafts = new THREE.Group();
const shaftLayout = [
  [-24, 14, -17, -0.18, 0.12],
  [-11, 15, -30, 0.22, -0.15],
  [7, 16, -24, -0.14, 0.18],
  [25, 14, -9, 0.16, -0.12],
  [-31, 13, 9, -0.12, 0.2],
  [17, 15, 18, 0.18, 0.1]
];
for (const [x, y, z, tiltX, tiltZ] of shaftLayout) {
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.10, 2.35, 23, 14, 1, true),
    shaftMaterial
  );
  beam.position.set(x, y, z);
  beam.rotation.x = tiltX;
  beam.rotation.z = tiltZ;
  lightShafts.add(beam);
}
scene.add(lightShafts);

// Fine airborne particles catch the light and add scale to the forest depth.
const dustCount = 520;
const dustPositions = new Float32Array(dustCount * 3);
const dustPhases = new Float32Array(dustCount);
for (let i = 0; i < dustCount; i++) {
  const a = i * 2.399963;
  const radius = 5 + (i % 47) * 0.78;
  dustPositions[i * 3] = Math.cos(a) * radius;
  dustPositions[i * 3 + 1] = 0.8 + (i % 19) * 0.48;
  dustPositions[i * 3 + 2] = Math.sin(a) * radius - 13;
  dustPhases[i] = (i * 0.6180339) % 1;
}
const dustGeometry = new THREE.BufferGeometry();
dustGeometry.setAttribute("position", new THREE.BufferAttribute(dustPositions, 3));
dustGeometry.setAttribute("aPhase", new THREE.BufferAttribute(dustPhases, 1));
const dustMaterial = new THREE.ShaderMaterial({
  uniforms: { uTime: { value: 0 } },
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  vertexShader: `
    uniform float uTime;
    attribute float aPhase;
    varying float vAlpha;
    void main() {
      vec3 p = position;
      p.x += sin(uTime * 0.34 + aPhase * 6.283) * 0.42;
      p.y += sin(uTime * 0.52 + aPhase * 12.0) * 0.24;
      p.z += cos(uTime * 0.29 + aPhase * 8.0) * 0.32;
      vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
      gl_Position = projectionMatrix * mvPosition;
      gl_PointSize = clamp(2.2 * (30.0 / max(1.0, -mvPosition.z)), 1.0, 3.0);
      vAlpha = 0.22 + 0.28 * (0.5 + 0.5 * sin(uTime * 0.8 + aPhase * 18.0));
    }
  `,
  fragmentShader: `
    varying float vAlpha;
    void main() {
      vec2 p = gl_PointCoord - 0.5;
      float d = length(p);
      float glow = 1.0 - smoothstep(0.08, 0.5, d);
      gl_FragColor = vec4(0.83, 0.91, 0.68, glow * vAlpha);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `
});
const forestDust = new THREE.Points(dustGeometry, dustMaterial);
scene.add(forestDust);

// Fireflies: soft bioluminescent points drift through the understory.
const fireflyCount = 180;
const fireflyPositions = new Float32Array(fireflyCount*3);
const fireflyPhases = new Float32Array(fireflyCount);
for(let i=0;i<fireflyCount;i++){
  const a=i*2.399963, radius=7+(i%29)*1.05;
  fireflyPositions[i*3]=Math.cos(a)*radius;
  fireflyPositions[i*3+1]=0.45+(i%17)*0.34;
  fireflyPositions[i*3+2]=Math.sin(a)*radius-12;
  fireflyPhases[i]=(i*0.754877)%1;
}
const fireflyGeometry=new THREE.BufferGeometry();
fireflyGeometry.setAttribute("position",new THREE.BufferAttribute(fireflyPositions,3));
fireflyGeometry.setAttribute("aPhase",new THREE.BufferAttribute(fireflyPhases,1));
const fireflyMaterial=new THREE.ShaderMaterial({
  uniforms:{uTime:{value:0}},transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
  vertexShader:`
    uniform float uTime; attribute float aPhase; varying float vGlow;
    void main(){
      vec3 p=position;
      p.x+=sin(uTime*0.32+aPhase*18.0)*0.72;
      p.y+=sin(uTime*0.58+aPhase*31.0)*0.42;
      p.z+=cos(uTime*0.27+aPhase*22.0)*0.62;
      vec4 mv=modelViewMatrix*vec4(p,1.0);
      gl_Position=projectionMatrix*mv;
      gl_PointSize=clamp(4.2*(34.0/max(1.0,-mv.z)),1.2,5.0);
      vGlow=0.22+0.78*(0.5+0.5*sin(uTime*1.7+aPhase*40.0));
    }`,
  fragmentShader:`
    varying float vGlow;
    void main(){
      vec2 p=gl_PointCoord-0.5; float d=length(p);
      float halo=exp(-d*8.0); float core=1.0-smoothstep(0.02,0.18,d);
      gl_FragColor=vec4(0.72,1.0,0.42,(halo*0.22+core*0.78)*vGlow);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
});
const fireflies=new THREE.Points(fireflyGeometry,fireflyMaterial);
scene.add(fireflies);

// Layered ground mist sprites drift slowly through clearings. A soft radial
// texture avoids hard billboard edges and complements the scene's distance fog.
const mistCanvas = document.createElement("canvas");
mistCanvas.width = 128; mistCanvas.height = 128;
const mistCtx = mistCanvas.getContext("2d");
const mistGradient = mistCtx.createRadialGradient(64, 64, 4, 64, 64, 62);
mistGradient.addColorStop(0, "rgba(205,224,194,0.42)");
mistGradient.addColorStop(0.42, "rgba(180,207,184,0.20)");
mistGradient.addColorStop(1, "rgba(160,190,170,0)");
mistCtx.fillStyle = mistGradient;
mistCtx.fillRect(0, 0, 128, 128);
const mistTexture = new THREE.CanvasTexture(mistCanvas);
const mistMaterial = new THREE.SpriteMaterial({
  map: mistTexture, color: 0xc9dbc6, transparent: true,
  opacity: 0.22, depthWrite: false, blending: THREE.NormalBlending
});
const mistLayers = [];
for (let i = 0; i < (9); i++) {
  const mist = new THREE.Sprite(mistMaterial.clone());
  const angle = i * 2.399963;
  const radius = 13 + (i % 4) * 7;
  mist.position.set(Math.cos(angle) * radius, 1.1 + (i % 3) * 0.38, Math.sin(angle) * radius - 17);
  mist.scale.set(13 + (i % 3) * 3, 4.2 + (i % 2) * 1.1, 1);
  mist.userData.phase = i * 1.71;
  mist.userData.baseX = mist.position.x;
  mistLayers.push(mist);
  scene.add(mist);
}

const groundGeo = new THREE.PlaneGeometry(260, 260, 100, 100);
groundGeo.rotateX(-Math.PI / 2);
const pos = groundGeo.attributes.position;
for (let i = 0; i < pos.count; i++) {
  const x = pos.getX(i), z = pos.getZ(i);
  const h = Math.sin(x * 0.055) * 1.2 + Math.cos(z * 0.07) * 0.9 + Math.sin((x + z) * 0.025) * 1.7;
  pos.setY(i, h);
}
groundGeo.computeVertexNormals();
// Build a lightweight procedural forest-floor texture (no paid asset required).
const floorCanvas = document.createElement("canvas");
floorCanvas.width = 512; floorCanvas.height = 512;
const floorCtx = floorCanvas.getContext("2d");
let floorSeed = 9317;
floorCtx.fillStyle = "#4b5935";
floorCtx.fillRect(0, 0, 512, 512);
for (let i = 0; i < 5200; i++) {
  const x = randomFloor() * 512, y = randomFloor() * 512;
  const shade = Math.floor(38 + randomFloor() * 65);
  floorCtx.fillStyle = `rgba(${shade},${shade + 12},${Math.max(20, shade - 18)},${0.12 + randomFloor() * 0.24})`;
  floorCtx.beginPath();
  floorCtx.ellipse(x, y, 1 + randomFloor() * 5, 1 + randomFloor() * 2.5, randomFloor() * 3, 0, Math.PI * 2);
  floorCtx.fill();
}
for (let i = 0; i < 95; i++) {
  const x = randomFloor() * 512, y = randomFloor() * 512;
  floorCtx.fillStyle = "rgba(27, 48, 25, 0.22)";
  floorCtx.beginPath(); floorCtx.ellipse(x, y, 5 + randomFloor() * 15, 3 + randomFloor() * 8, randomFloor() * 3, 0, Math.PI * 2); floorCtx.fill();
}
// Layered soil variation: muted clay, damp earth and tiny mineral flecks.
for (let i = 0; i < 150; i++) {
  const x = randomFloor() * 512, y = randomFloor() * 512;
  const rx = 7 + randomFloor() * 27, ry = 4 + randomFloor() * 16;
  const wet = randomFloor();
  floorCtx.fillStyle = wet > 0.48
    ? `rgba(35, 43, 30, ${0.08 + randomFloor() * 0.13})`
    : `rgba(112, 76, 43, ${0.07 + randomFloor() * 0.12})`;
  floorCtx.beginPath();
  floorCtx.ellipse(x, y, rx, ry, randomFloor() * Math.PI, 0, Math.PI * 2);
  floorCtx.fill();
}
for (let i = 0; i < 2600; i++) {
  const x = randomFloor() * 512, y = randomFloor() * 512;
  const size = 0.45 + randomFloor() * 1.65;
  const tone = Math.floor(65 + randomFloor() * 75);
  floorCtx.fillStyle = `rgba(${tone}, ${tone - 5}, ${Math.max(28, tone - 24)}, ${0.10 + randomFloor() * 0.22})`;
  floorCtx.fillRect(x, y, size, size * (0.5 + randomFloor()));
}
function randomFloor() { floorSeed = (floorSeed * 16807) % 2147483647; return (floorSeed - 1) / 2147483646; }
const floorTexture = new THREE.CanvasTexture(floorCanvas);
floorTexture.colorSpace = THREE.SRGBColorSpace;
floorTexture.wrapS = floorTexture.wrapT = THREE.RepeatWrapping;
floorTexture.repeat.set(12, 12);
floorTexture.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 4);
const groundMat = new THREE.MeshStandardMaterial({ map: floorTexture, color: 0xb0bd8a, roughness: 1 });
const ground = new THREE.Mesh(groundGeo, groundMat);
ground.receiveShadow = true;
scene.add(ground);

// Procedural bark grain keeps the tree detail self-contained and offline.
const barkCanvas = document.createElement("canvas");
barkCanvas.width = 512; barkCanvas.height = 1024;
const barkCtx = barkCanvas.getContext("2d");
barkCtx.fillStyle = "#493426"; barkCtx.fillRect(0, 0, 512, 1024);
// Layered, irregular bark grain: broad color variation, deep fissures and raised ridges.
for (let i = 0; i < 420; i++) {
  const px = randomFloor() * 512, py = randomFloor() * 1024;
  const w = 5 + randomFloor() * 28, h = 24 + randomFloor() * 180;
  barkCtx.fillStyle = i % 3 === 0 ? "rgba(164,111,69,.10)" : "rgba(8,7,5,.075)";
  barkCtx.beginPath(); barkCtx.ellipse(px, py, w, h, (randomFloor() - .5) * .16, 0, Math.PI * 2); barkCtx.fill();
}
for (let i = 0; i < 185; i++) {
  const px = randomFloor() * 512;
  const bend = (randomFloor() - .5) * 34;
  barkCtx.strokeStyle = i % 5 === 0 ? "rgba(205,157,105,.34)" : "rgba(12,8,5,.48)";
  barkCtx.lineWidth = 1.2 + randomFloor() * 5.5;
  barkCtx.beginPath(); barkCtx.moveTo(px, -20);
  barkCtx.bezierCurveTo(px + bend, 260, px - bend * .7, 690, px + bend * .4, 1044);
  barkCtx.stroke();
  if (i % 3 === 0) {
    barkCtx.strokeStyle = "rgba(226,178,121,.16)";
    barkCtx.lineWidth = 1 + randomFloor() * 2;
    barkCtx.beginPath(); barkCtx.moveTo(px + 5, 0);
    barkCtx.bezierCurveTo(px + bend + 9, 260, px - bend * .7 + 7, 690, px + bend * .4 + 5, 1024);
    barkCtx.stroke();
  }
}
for (let i = 0; i < 14000; i++) {
  const px = randomFloor() * 512, py = randomFloor() * 1024;
  barkCtx.fillStyle = i % 3 ? "rgba(8,7,5,.13)" : "rgba(210,160,105,.13)";
  barkCtx.fillRect(px, py, .7 + randomFloor() * 1.8, 2 + randomFloor() * 13);
}
const barkTexture = new THREE.CanvasTexture(barkCanvas);
barkTexture.colorSpace = THREE.SRGBColorSpace;
barkTexture.wrapS = barkTexture.wrapT = THREE.RepeatWrapping;
barkTexture.repeat.set(1.5, 1);
const barkBumpTexture = new THREE.CanvasTexture(barkCanvas);
barkBumpTexture.wrapS = barkBumpTexture.wrapT = THREE.RepeatWrapping;
barkBumpTexture.repeat.set(1.5, 1);
const trunkMat = new THREE.MeshStandardMaterial({
  map: barkTexture, bumpMap: barkBumpTexture, bumpScale: 0.075,
  color: 0xc1a184, roughness: 0.94
});
// Procedural foliage texture: mottled greens, soft veins and tiny light gaps.
const leafCanvas = document.createElement("canvas");
leafCanvas.width = 256; leafCanvas.height = 256;
const leafCtx = leafCanvas.getContext("2d");
const leafGradient = leafCtx.createLinearGradient(0, 0, 256, 256);
leafGradient.addColorStop(0, "#739b50");
leafGradient.addColorStop(.48, "#376d37");
leafGradient.addColorStop(1, "#173e25");
leafCtx.fillStyle = leafGradient; leafCtx.fillRect(0, 0, 256, 256);
for (let i = 0; i < 2400; i++) {
  const x = randomFloor() * 256, y = randomFloor() * 256;
  const light = randomFloor() > .52;
  leafCtx.fillStyle = light ? "rgba(170,198,104,.12)" : "rgba(4,28,16,.16)";
  leafCtx.beginPath(); leafCtx.ellipse(x, y, 1 + randomFloor() * 4, 1 + randomFloor() * 2, randomFloor() * 3, 0, Math.PI * 2); leafCtx.fill();
}
// A clear midrib and fine branching veins repeat along the leaf UV length.
leafCtx.save();
leafCtx.translate(128, 0);
leafCtx.strokeStyle = "rgba(190,220,145,.42)";
leafCtx.lineWidth = 2.2;
leafCtx.beginPath(); leafCtx.moveTo(0, 10); leafCtx.quadraticCurveTo(-3, 128, 0, 246); leafCtx.stroke();
for (let y = 28; y < 238; y += 17) {
  const t = y / 256;
  const halfWidth = Math.sin(Math.PI * t) * 92;
  for (const side of [-1, 1]) {
    leafCtx.strokeStyle = "rgba(190,220,145,.25)";
    leafCtx.lineWidth = 1.15;
    leafCtx.beginPath(); leafCtx.moveTo(0, y);
    leafCtx.quadraticCurveTo(side * halfWidth * .52, y - 3, side * halfWidth, y - 13);
    leafCtx.stroke();
  }
}
leafCtx.restore();
const leafTexture = new THREE.CanvasTexture(leafCanvas);
leafTexture.colorSpace = THREE.SRGBColorSpace;
leafTexture.wrapS = leafTexture.wrapT = THREE.RepeatWrapping;
leafTexture.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 4);
const leafMats = [0x315f36, 0x3d7040, 0x4b8047, 0x285632, 0x58834a, 0x668d4b, 0x244a2b].map(c => new THREE.MeshStandardMaterial({ map: leafTexture, color: c, roughness: 0.88 }));
const trunkGeo = new THREE.CylinderGeometry(0.19, 0.46, 5.5, 18, 5);
const branchGeo = new THREE.CylinderGeometry(0.035, 0.11, 1.05, 9);
const rootGeo = new THREE.CylinderGeometry(0.055, 0.38, 1.25, 9, 1);
// Natural tree architecture: irregular limbs, fine twigs and dense individual leaves.
const canopyLeafGeo = new THREE.BufferGeometry();
const leafVertices = [], leafUvs = [], leafIndices = [];
for (let k = 0; k <= 10; k++) {
  const t = k / 10;
  const y = t - 0.5;
  const width = Math.pow(Math.sin(Math.PI * t), 0.72) * 0.235;
  const ridge = Math.sin(Math.PI * t) * 0.045;
  const q = k * 3;
  // Three vertices across each section create a gently folded, veined leaf.
  leafVertices.push(-width, y, 0, 0, y, ridge, width, y, 0);
  leafUvs.push(0, t, 0.5, t, 1, t);
  if (k < 10) {
    const n = q + 3;
    leafIndices.push(q, q + 1, n, q + 1, n + 1, n,
                     q + 1, q + 2, n + 1, q + 2, n + 2, n + 1);
  }
}
canopyLeafGeo.setAttribute("position", new THREE.Float32BufferAttribute(leafVertices, 3));
canopyLeafGeo.setAttribute("uv", new THREE.Float32BufferAttribute(leafUvs, 2));
canopyLeafGeo.setIndex(leafIndices);
canopyLeafGeo.computeVertexNormals();
const canopyLeafMat = new THREE.MeshStandardMaterial({
  map: leafTexture, color: 0xffffff, roughness: 0.82,
  metalness: 0, side: THREE.DoubleSide
});
const canopyLeafMesh = new THREE.InstancedMesh(canopyLeafGeo, canopyLeafMat, 150000);
canopyLeafMesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);
const leafWorldDummy = new THREE.Object3D();
const leafWorldColor = new THREE.Color();
let canopyLeafIndex = 0;
const leafTones = [0x9dbd68,0x83a954,0x6f9849,0x568541,0x3e7138,0x2e5d32,0xb0c879,0x477b3b];

// Shared instanced branch collars soften the join between large limbs and trunk.
// One draw call keeps these organic junction details affordable on mobile GPUs.
const branchCollarGeo = new THREE.SphereGeometry(1, 9, 7);
const branchCollarMat = new THREE.MeshStandardMaterial({ map: barkTexture, color: 0x9a7958, roughness: 0.96 });
const branchCollars = new THREE.InstancedMesh(branchCollarGeo, branchCollarMat, 2400);
branchCollars.instanceMatrix.setUsage(THREE.StaticDrawUsage);
const collarDummy = new THREE.Object3D();
let branchCollarIndex = 0;

function addBranch(tree, start, end, radius, scale) {
  const direction = new THREE.Vector3().subVectors(end, start);
  const length = direction.length();
  const geometry = new THREE.CylinderGeometry(radius * 0.38 * scale, radius * scale, length, 7, 1);
  const branch = new THREE.Mesh(geometry, trunkMat);
  branch.position.copy(start).add(end).multiplyScalar(0.5);
  branch.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
  branch.castShadow = true;
  branch.receiveShadow = true;
  tree.add(branch);
}


const rootMossGeo = new THREE.SphereGeometry(1, 8, 5);
const rootMossMaterials = [0x3c6230, 0x4b7135, 0x5b7d3c, 0x304f2b].map(color =>
  new THREE.MeshStandardMaterial({ color, roughness: 1 })
);

function addButtressRoot(tree, start, middle, end, scale) {
  const curve = new THREE.CatmullRomCurve3([start, middle, end]);
  const segments = 7;
  for (let s = 0; s < segments; s++) {
    const p0 = curve.getPoint(s / segments);
    const p1 = curve.getPoint((s + 1) / segments);
    const axis = new THREE.Vector3().subVectors(p1, p0);
    const t = (s + 0.5) / segments;
    const baseRadius = (0.34 * (1 - t) + 0.018) * scale;
    const tipRadius = (0.34 * (1 - (s + 1) / segments) + 0.012) * scale;
    const rootSegment = new THREE.Mesh(
      new THREE.CylinderGeometry(tipRadius, baseRadius, axis.length(), 8, 1),
      trunkMat
    );
    rootSegment.position.copy(p0).add(p1).multiplyScalar(0.5);
    rootSegment.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.normalize());
    rootSegment.castShadow = true;
    rootSegment.receiveShadow = true;
    tree.add(rootSegment);
  }
}

function addLeaf(localPosition, localDirection, tree, leafLength, huePick) {
  if (canopyLeafIndex >= 150000) return;
  const worldPosition = tree.localToWorld(localPosition.clone());
  const worldDirection = localDirection.clone().normalize().transformDirection(tree.matrixWorld);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), worldDirection);
  q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), random() * Math.PI * 2));
  const widthScale = 0.72 + random() * 0.52;
  leafWorldDummy.position.copy(worldPosition);
  leafWorldDummy.quaternion.copy(q);
  leafWorldDummy.scale.set(widthScale, leafLength, 0.8 + random() * 0.35);
  leafWorldDummy.updateMatrix();
  canopyLeafMesh.setMatrixAt(canopyLeafIndex, leafWorldDummy.matrix);
  leafWorldColor.setHex(leafTones[huePick % leafTones.length]);
  canopyLeafMesh.setColorAt(canopyLeafIndex, leafWorldColor);
  canopyLeafIndex++;
}

const trees = new THREE.Group();
scene.add(trees);
let seed = 8341;
function random(){ seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }

for (let i = 0; i < (190); i++) {
  const angle = random() * Math.PI * 2;
  const radius = 9 + random() * 105;
  const x = Math.cos(angle) * radius;
  const z = Math.sin(angle) * radius;
  if (Math.abs(x) < 5 && z < 7 && z > -18) continue;

  // Three rainforest growth forms break up the repeated tree silhouettes.
  // 0 = giant buttress, 1 = dense broadleaf, 2 = tall emergent.
  const species = i % 3;
  const scale = 0.62 + random() * 0.72;
  const tree = new THREE.Group();
  tree.position.set(x, terrainHeight(x, z), z);
  tree.rotation.y = random() * Math.PI * 2;
  tree.updateMatrixWorld(true);

  const heightFactor = species === 2 ? 1.38 : (species === 1 ? 0.91 : 1.04);
  const trunkHeight = (5.1 + random() * 2.0) * scale * heightFactor;
  const topRadius = (species === 2 ? 0.19 : (species === 0 ? 0.17 : 0.14)) * scale;
  const baseRadius = (species === 0 ? 0.52 : (species === 2 ? 0.40 : 0.34)) * scale;
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(topRadius, baseRadius, trunkHeight, 16, 7),
    trunkMat
  );
  trunk.position.y = trunkHeight * 0.5;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  tree.add(trunk);

  // Buttress roots spread unevenly over the forest floor.
  const rootCount = (species === 0 ? 8 : (species === 2 ? 6 : 5)) + Math.floor(random() * 3);
  for (let r = 0; r < rootCount; r++) {
    const a = (r / rootCount) * Math.PI * 2 + (random() - 0.5) * 0.55;
    const reach = (0.75 + random() * 1.0) * scale * (species === 0 ? 1.32 : 1.0);
    const rootStart = new THREE.Vector3(Math.cos(a) * 0.12 * scale, 0.48 * scale, Math.sin(a) * 0.12 * scale);
    const rootMid = new THREE.Vector3(Math.cos(a) * reach * 0.58, 0.19 * scale, Math.sin(a) * reach * 0.58);
    const rootEnd = new THREE.Vector3(Math.cos(a) * reach, 0.025 * scale, Math.sin(a) * reach);
    addButtressRoot(tree, rootStart, rootMid, rootEnd, scale);

    // Small irregular moss cushions cling to the shaded upper side of buttress roots.
    const rootMossMat = rootMossMaterials[Math.floor(random() * rootMossMaterials.length)];
    for (let patch = 0; patch < (3); patch++) {
      const t = 0.34 + random() * 0.54;
      const patchPoint = rootStart.clone().lerp(rootEnd, t);
      const mossPatch = new THREE.Mesh(rootMossGeo, rootMossMat);
      mossPatch.position.copy(patchPoint);
      mossPatch.position.y += 0.035 * scale;
      mossPatch.rotation.y = a + (random() - 0.5) * 0.8;
      mossPatch.scale.set(
        (0.16 + random() * 0.16) * scale,
        (0.035 + random() * 0.025) * scale,
        (0.10 + random() * 0.12) * scale
      );
      mossPatch.castShadow = true;
      tree.add(mossPatch);
    }

    // Fine surface roots fork away from the main buttress and settle into the soil.
    if (r % 2 === 0) {
      const forkAngle = a + (random() - 0.5) * 0.75;
      const forkStart = rootMid.clone();
      const forkEnd = rootMid.clone().add(new THREE.Vector3(
        Math.cos(forkAngle) * (0.55 + random() * 0.55) * scale,
        -0.13 * scale,
        Math.sin(forkAngle) * (0.55 + random() * 0.55) * scale
      ));
      addBranch(tree, forkStart, forkEnd, 0.055 + random() * 0.025, scale);
    }
  }

  // A non-symmetrical crown: primary limbs split into smaller, angled branches.
  const limbCount = (species === 1 ? 14 : (species === 2 ? 9 : 10)) + Math.floor(random() * 4);
  for (let b = 0; b < limbCount; b++) {
    const a = (b / limbCount) * Math.PI * 2 + (random() - 0.5) * 0.8;
    const startY = (species === 2 ? 4.2 + random() * 2.0 : 3.25 + random() * 2.1) * scale;
    const start = new THREE.Vector3(
      Math.cos(a) * 0.13 * scale, startY, Math.sin(a) * 0.13 * scale
    );
    const reach = (1.25 + random() * 1.55) * scale * (species === 1 ? 0.92 : (species === 0 ? 1.18 : 1.12));
    const rise = (0.45 + random() * 1.65) * scale;
    const end = new THREE.Vector3(
      Math.cos(a) * reach, startY + rise, Math.sin(a) * reach
    );
    addBranch(tree, start, end, (0.105 + random() * 0.045), scale);
    // A tapered swelling at the limb base creates a more believable branch collar.
    if (b % 2 === 0 && branchCollarIndex < 2400) {
      const collarPoint = start.clone().lerp(end, 0.12);
      const collarDirection = end.clone().sub(start).normalize();
      const collarWorldPosition = tree.localToWorld(collarPoint);
      const collarWorldQuaternion = tree.getWorldQuaternion(new THREE.Quaternion())
        .multiply(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), collarDirection));
      collarDummy.position.copy(collarWorldPosition);
      collarDummy.quaternion.copy(collarWorldQuaternion);
      collarDummy.scale.set((0.19 + random() * 0.07) * scale, (0.42 + random() * 0.16) * scale, (0.19 + random() * 0.07) * scale);
      collarDummy.updateMatrix();
      branchCollars.setMatrixAt(branchCollarIndex++, collarDummy.matrix);
    }

    // Two or three secondary twigs split off at different points on each limb.
    const twigCount = (species === 1 ? 5 : (species === 2 ? 3 : 4)) + Math.floor(random() * 2);
    for (let t = 0; t < twigCount; t++) {
      const along = 0.42 + random() * 0.58;
      const base = start.clone().lerp(end, along);
      const sideAngle = a + (random() > 0.5 ? 1 : -1) * (0.45 + random() * 0.85);
      const twigLength = (0.55 + random() * 0.95) * scale;
      const twigEnd = base.clone().add(new THREE.Vector3(
        Math.cos(sideAngle) * twigLength,
        (0.18 + random() * 0.75) * scale,
        Math.sin(sideAngle) * twigLength
      ));
      addBranch(tree, base, twigEnd, 0.045 + random() * 0.025, scale);

      // Leaves grow in small overlapping sprays along the twig, not as a ball.
      const leafCount = (species === 1 ? 29 : 22) + Math.floor(random() * 12);
      for (let l = 0; l < leafCount; l++) {
        const alongTwig = 0.12 + random() * 0.98;
        const leafBase = base.clone().lerp(twigEnd, alongTwig);
        const side = random() * Math.PI * 2;
        const spread = (0.20 + random() * 0.42) * scale;
        leafBase.add(new THREE.Vector3(Math.cos(side) * spread, (random() - 0.25) * spread, Math.sin(side) * spread));
        const leafDirection = new THREE.Vector3(
          Math.cos(side) * (0.45 + random() * 0.7),
          (random() - 0.15) * 0.9,
          Math.sin(side) * (0.45 + random() * 0.7)
        ).add(twigEnd.clone().sub(base).normalize().multiplyScalar(0.25));
        addLeaf(leafBase, leafDirection, tree, 0.54 + random() * 0.50, Math.floor(random() * leafTones.length));
      }
    }
  }


  // Hanging rainforest vines: curved stems with alternating leaf clusters.
  // They are children of each tree, so the whole vine sways with its host tree.
  const vineCount = species === 1 ? (i % 4 === 0 ? 1 : 0) : ((i % 3 === 0) ? 2 : (i % 4 === 0 ? 1 : 0));
  for (let v = 0; v < vineCount; v++) {
    const vineAngle = random() * Math.PI * 2;
    const vineReach = (1.55 + random() * 1.35) * scale;
    const vineStart = new THREE.Vector3(
      Math.cos(vineAngle) * vineReach,
      (trunkHeight * 0.72) + random() * (trunkHeight * 0.22),
      Math.sin(vineAngle) * vineReach
    );
    const vineDrop = (1.8 + random() * 2.8) * scale;
    const vineEnd = new THREE.Vector3(
      vineStart.x + Math.cos(vineAngle + 0.65) * (0.35 + random() * 0.55) * scale,
      Math.max(0.75, vineStart.y - vineDrop),
      vineStart.z + Math.sin(vineAngle + 0.65) * (0.35 + random() * 0.55) * scale
    );
    const vineMid = vineStart.clone().lerp(vineEnd, 0.52);
    vineMid.x += Math.cos(vineAngle + 1.2) * 0.38 * scale;
    vineMid.z += Math.sin(vineAngle + 1.2) * 0.38 * scale;
    const vineCurve = new THREE.CatmullRomCurve3([
      vineStart,
      vineStart.clone().lerp(vineMid, 0.48),
      vineMid,
      vineEnd
    ]);
    const vine = new THREE.Mesh(
      new THREE.TubeGeometry(vineCurve, 18, 0.018 * scale, 5, false),
      new THREE.MeshStandardMaterial({
        color: v % 2 === 0 ? 0x354f25 : 0x49632c,
        roughness: 0.96
      })
    );
    vine.castShadow = true;
    tree.add(vine);

    const vineLeafCount = 10 + Math.floor(random() * 7);
    for (let l = 0; l < vineLeafCount; l++) {
      const t = 0.12 + (l / vineLeafCount) * 0.82;
      const point = vineCurve.getPoint(t);
      const tangent = vineCurve.getTangent(t).normalize();
      const side = (l % 2 === 0 ? 1 : -1) * (0.22 + random() * 0.28);
      const leafPoint = point.clone().add(new THREE.Vector3(
        Math.cos(vineAngle + Math.PI / 2) * side,
        (random() - 0.5) * 0.18,
        Math.sin(vineAngle + Math.PI / 2) * side
      ));
      const vineLeaf = new THREE.Mesh(canopyLeafGeo, leafMats[Math.floor(random() * leafMats.length)]);
      vineLeaf.position.copy(leafPoint);
      const leafDirection = tangent.clone().multiplyScalar(0.38)
        .add(new THREE.Vector3(Math.cos(vineAngle + Math.PI / 2) * side, 0.22 + random() * 0.25,
                               Math.sin(vineAngle + Math.PI / 2) * side));
      vineLeaf.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), leafDirection.normalize());
      vineLeaf.rotateY(random() * Math.PI * 2);
      vineLeaf.scale.set(0.48 + random() * 0.28, 0.52 + random() * 0.42, 0.8);
      tree.add(vineLeaf);
    }
  }

  tree.userData.windPhase = i * 0.61;
  tree.userData.windAmount = 0.006 + (i % 5) * 0.0014;
  trees.add(tree);
  tree.updateMatrixWorld(true);
}

// Small canopy monkeys cling to selected trunks and move naturally in the trees.
const canopyMonkeys = [];
const monkeyFurMat = new THREE.MeshStandardMaterial({ color: 0x6a4934, roughness: 0.94 });
const monkeyFaceMat = new THREE.MeshStandardMaterial({ color: 0xb98d69, roughness: 0.98 });
const monkeyDarkMat = new THREE.MeshStandardMaterial({ color: 0x241b17, roughness: 0.9 });
const monkeyBodyGeo = new THREE.SphereGeometry(0.19, 10, 8);
const monkeyHeadGeo = new THREE.SphereGeometry(0.14, 10, 8);
const monkeyLimbGeo = new THREE.CapsuleGeometry(0.045, 0.24, 3, 5);
for (let i = 0; i < 4; i++) {
  const hostTree = trees.children[(i * 37 + 12) % trees.children.length];
  if (!hostTree) continue;
  const trunkHeight = hostTree.children.find(child => child.geometry?.parameters?.height)?.geometry.parameters.height || 6;
  const monkey = new THREE.Group();
  const torso = new THREE.Mesh(monkeyBodyGeo, monkeyFurMat);
  torso.scale.set(0.82, 1.18, 0.72);
  monkey.add(torso);
  const head = new THREE.Mesh(monkeyHeadGeo, monkeyFaceMat);
  head.position.set(0, 0.25, -0.035);
  monkey.add(head);
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.045, 7, 5), monkeyFaceMat);
    ear.position.set(side * 0.125, 0.27, -0.02);
    monkey.add(ear);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 5), monkeyDarkMat);
    eye.position.set(side * 0.052, 0.27, -0.158);
    monkey.add(eye);
  }
  const arms = [];
  for (const side of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(side * 0.14, 0.12, -0.015);
    const limb = new THREE.Mesh(monkeyLimbGeo, monkeyFurMat);
    limb.rotation.z = side * -0.65;
    limb.position.y = -0.13;
    arm.add(limb);
    monkey.add(arm);
    arms.push(arm);
    const leg = new THREE.Mesh(monkeyLimbGeo, monkeyFurMat);
    leg.position.set(side * 0.11, -0.25, 0.025);
    leg.rotation.z = side * 0.38;
    monkey.add(leg);
  }
  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.08, 0.12),
    new THREE.Vector3(0.12, -0.24, 0.22),
    new THREE.Vector3(0.05, -0.38, 0.34),
    new THREE.Vector3(-0.10, -0.32, 0.42)
  ]);
  const tail = new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 10, 0.025, 5, false), monkeyFurMat);
  monkey.add(tail);
  monkey.position.set(Math.cos(i * 2.4) * 0.42, trunkHeight * (0.48 + (i % 3) * 0.10), Math.sin(i * 2.4) * 0.42);
  monkey.rotation.y = i * 1.7;
  hostTree.add(monkey);
  canopyMonkeys.push({ monkey, arms, baseY: monkey.position.y, phase: i * 1.9, climb: 0.18 + i * 0.025 });
}

branchCollars.count = branchCollarIndex;
branchCollars.instanceMatrix.needsUpdate = true;
branchCollars.computeBoundingSphere();
scene.add(branchCollars);

canopyLeafMesh.count = canopyLeafIndex;
canopyLeafMat.onBeforeCompile = shader => {
  shader.uniforms.uLeafWindTime = { value: 0 };
  shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nuniform float uLeafWindTime;");
  shader.vertexShader = shader.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
    float leafPhase = uLeafWindTime * 0.78 + instanceMatrix[3].x * 0.17 + instanceMatrix[3].z * 0.13;
    float leafGust = 0.72 + 0.28 * sin(uLeafWindTime * 0.21 + instanceMatrix[3].x * 0.025);
    float leafWind = sin(leafPhase) * leafGust;
    float leafTip = max(position.y + 0.5, 0.0);
    transformed.x += leafWind * 0.038 * leafTip;
    transformed.z += cos(uLeafWindTime * 0.63 + instanceMatrix[3].z * 0.11 + position.y * 1.8) * 0.019 * leafTip;`);
  canopyLeafMat.userData.windShader = shader;
};
canopyLeafMat.customProgramCacheKey = () => "jungle-natural-leaf-wind-v3";
canopyLeafMesh.instanceMatrix.needsUpdate = true;
if (canopyLeafMesh.instanceColor) canopyLeafMesh.instanceColor.needsUpdate = true;
canopyLeafMesh.computeBoundingSphere();
scene.add(canopyLeafMesh);

// Shared terrain-height function keeps vegetation grounded on the rolling landscape.
function terrainHeight(x, z) {
  return Math.sin(x * 0.055) * 1.2 + Math.cos(z * 0.07) * 0.9 + Math.sin((x + z) * 0.025) * 1.7;
}

// Bioluminescent mushroom patches use shared geometry and materials.
const mushroomStemGeo = new THREE.CylinderGeometry(0.045, 0.07, 0.22, 6);
const mushroomCapGeo = new THREE.SphereGeometry(0.14, 8, 6);
const mushroomStemMat = new THREE.MeshStandardMaterial({ color: 0xc5c6a5, roughness: 0.9 });
const mushroomCapMat = new THREE.MeshStandardMaterial({ color: 0x356b69, emissive: 0x28b9a4, emissiveIntensity: 0.12, roughness: 0.55 });
const mushroomGlowMat = new THREE.MeshBasicMaterial({ color: 0x52f5d0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
const mushroomPatches = [];
for (let i = 0; i < 24; i++) {
  const a = random() * Math.PI * 2, r = 9 + random() * 66;
  const x = Math.cos(a) * r, z = Math.sin(a) * r;
  if (Math.abs(x) < 4 && z < 12 && z > -20) continue;
  const patch = new THREE.Group();
  patch.position.set(x, terrainHeight(x, z) + 0.02, z);
  const count = 2 + Math.floor(random() * 3);
  for (let j = 0; j < count; j++) {
    const mushroom = new THREE.Group(), scale = 0.65 + random() * 0.7;
    const stem = new THREE.Mesh(mushroomStemGeo, mushroomStemMat);
    stem.position.y = 0.11 * scale; stem.scale.setScalar(scale);
    const cap = new THREE.Mesh(mushroomCapGeo, mushroomCapMat);
    cap.position.y = 0.23 * scale; cap.scale.set(1, 0.48, 1); cap.scale.multiplyScalar(scale);
    mushroom.add(stem, cap);
    mushroom.position.set((random() - 0.5) * 0.7, 0, (random() - 0.5) * 0.7);
    patch.add(mushroom);
  }
  const glow = new THREE.Mesh(new THREE.SphereGeometry(0.55, 8, 6), mushroomGlowMat);
  glow.position.y = 0.22; glow.scale.set(1.25, 0.45, 1.25); patch.add(glow);
  scene.add(patch); mushroomPatches.push({ patch, glow, phase: random() * Math.PI * 2 });
}
// Small drifting firefly points, with lower counts on phones.
const fireflyCount = isMobileDevice ? 34 : 58;
const fireflyPositions = new Float32Array(fireflyCount * 3);
const fireflyPhases = Array.from({ length: fireflyCount }, () => random() * Math.PI * 2);
const fireflySpeeds = Array.from({ length: fireflyCount }, () => 0.35 + random() * 0.55);
const fireflyRadii = Array.from({ length: fireflyCount }, () => 4 + random() * 19);
const fireflyAngles = Array.from({ length: fireflyCount }, () => random() * Math.PI * 2);
const fireflyGeometry = new THREE.BufferGeometry();
fireflyGeometry.setAttribute('position', new THREE.BufferAttribute(fireflyPositions, 3));
const fireflyMaterial = new THREE.PointsMaterial({ color: 0xbaff8a, size: isMobileDevice ? 3 : 3.8, sizeAttenuation: false, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
const fireflies = new THREE.Points(fireflyGeometry, fireflyMaterial);
fireflies.frustumCulled = false; fireflies.renderOrder = 3; scene.add(fireflies);

// Low shrubs and saplings add a second vegetation layer between the trees and grass.
const shrubMats = [0x315f35, 0x426d3c, 0x527b43, 0x294f2d].map(c =>
  new THREE.MeshStandardMaterial({ color: c, roughness: 1 })
);
const shrubGeo = new THREE.IcosahedronGeometry(0.62, 1);
for (let i = 0; i < (105); i++) {
  const a = random() * Math.PI * 2;
  const r = 7 + random() * 72;
  const x = Math.cos(a) * r, z = Math.sin(a) * r;
  if (Math.abs(x) < 4 && z < 12 && z > -20) continue;
  const shrub = new THREE.Group();
  const pieces = 3 + Math.floor(random() * 4);
  for (let j = 0; j < pieces; j++) {
    const leaf = new THREE.Mesh(shrubGeo, shrubMats[Math.floor(random() * shrubMats.length)]);
    leaf.position.set((random() - .5) * .9, .28 + random() * .45, (random() - .5) * .9);
    leaf.scale.set(.72 + random() * .5, .55 + random() * .45, .72 + random() * .5);
    leaf.rotation.set(random() * .4, random() * Math.PI, random() * .35);
    shrub.add(leaf);
  }
  shrub.position.set(x, terrainHeight(x, z), z);
  shrub.scale.setScalar(.65 + random() * .8);
  scene.add(shrub);
}

// Crossed, curved-looking grass blades: more natural silhouettes without heavy models.
const grassPositions = [];
const grassIndices = [];
for (let blade = 0; blade < 5; blade++) {
  const angle = blade * (Math.PI * 2 / 5) + 0.18;
  const dx = Math.cos(angle), dz = Math.sin(angle);
  const sideX = -dz * (0.045 + (blade % 2) * 0.012);
  const sideZ = dx * (0.045 + (blade % 2) * 0.012);
  const base = grassPositions.length / 3;
  const height = 0.25 + (blade % 3) * 0.075;
  const lean = 0.06 + (blade % 2) * 0.035;
  grassPositions.push(
    -sideX, 0, -sideZ,
    sideX, 0, sideZ,
    dx * lean, height, dz * lean,
    dx * lean * 1.5 - sideX * .45, height * .52, dz * lean * 1.5 - sideZ * .45
  );
  grassIndices.push(base, base + 1, base + 2, base, base + 2, base + 3);
}
const grassGeometry = new THREE.BufferGeometry();
grassGeometry.setAttribute("position", new THREE.Float32BufferAttribute(grassPositions, 3));
grassGeometry.setIndex(grassIndices);
grassGeometry.computeVertexNormals();
const grassMaterial = new THREE.MeshStandardMaterial({
  color: 0x789b50, roughness: 1, side: THREE.DoubleSide,
  emissive: 0x17240c, emissiveIntensity: 0.18
});
// Per-instance wind animation keeps each grass blade moving at a slightly different phase.
grassMaterial.onBeforeCompile = shader => {
  shader.uniforms.uGrassTime = { value: 0 };
  shader.vertexShader = shader.vertexShader.replace(
    "#include <common>",
    "#include <common>\nuniform float uGrassTime;"
  );
  shader.vertexShader = shader.vertexShader.replace(
    "#include <begin_vertex>",
    `#include <begin_vertex>
    #ifdef USE_INSTANCING
      float grassPhase = uGrassTime * 1.55 + instanceMatrix[3].x * 0.31 + instanceMatrix[3].z * 0.27;
      float grassGust = 0.72 + 0.28 * sin(uGrassTime * 0.24 + instanceMatrix[3].x * 0.04);
      float bladeTip = max(position.y, 0.0);
      float grassBend = sin(grassPhase) * 0.14 * grassGust * bladeTip;
      transformed.x += grassBend;
      transformed.z += cos(grassPhase * 0.83 + position.y * 2.0) * 0.065 * grassGust * bladeTip;
    #endif`
  );
  grassMaterial.userData.windShader = shader;
};
grassMaterial.customProgramCacheKey = () => "jungle-grass-wind-v1";
const grassCount = 1850;
const grass = new THREE.InstancedMesh(grassGeometry, grassMaterial, grassCount);
const grassDummy = new THREE.Object3D();
for (let i = 0; i < grassCount; i++) {
  const a = random() * Math.PI * 2;
  const r = 4 + Math.sqrt(random()) * 58;
  const x = Math.cos(a) * r;
  const z = Math.sin(a) * r;
  const inOpenStartArea = Math.abs(x) < 3.2 && z < 13 && z > -24;
  if (inOpenStartArea) {
    grassDummy.position.set(x, -100, z);
    grassDummy.scale.setScalar(0.001);
  } else {
    const size = 0.58 + random() * 0.62;
    grassDummy.position.set(x, terrainHeight(x, z) + 0.015, z);
    grassDummy.rotation.set(0, random() * Math.PI * 2, (random() - 0.5) * 0.12);
    grassDummy.scale.set(size, size, size);
  }
  grassDummy.updateMatrix();
  grass.setMatrixAt(i, grassDummy.matrix);
  const shade = 0.72 + random() * 0.5;
  grass.setColorAt(i, new THREE.Color(0x8eaa62).multiplyScalar(shade));
}
grass.instanceMatrix.needsUpdate = true;
if (grass.instanceColor) grass.instanceColor.needsUpdate = true;
scene.add(grass);

const rockPalette = [0x555b59,0x70746f,0x817e73,0x5d6867,0x8b8679,0x4d5751,0x766b60];
const rockMat = new THREE.MeshPhysicalMaterial({
  color: 0xffffff, roughness: 0.88, metalness: 0.015,
  clearcoat: 0.16, clearcoatRoughness: 0.72
});
for(let i=0;i<(48);i++){
  const a=random()*Math.PI*2, r=7+random()*95;
  const rockGeo=new THREE.DodecahedronGeometry(0.45+random()*1.15,2);
  // Small deterministic vertex variation breaks the perfectly smooth procedural rock silhouette.
  const rockPositions = rockGeo.attributes.position;
  for (let v = 0; v < rockPositions.count; v++) {
    const vx = rockPositions.getX(v), vy = rockPositions.getY(v), vz = rockPositions.getZ(v);
    const grain = 1 + 0.045 * Math.sin(vx * 17.0 + vz * 11.0) * Math.cos(vy * 13.0 - vx * 5.0);
    rockPositions.setXYZ(v, vx * grain, vy * grain, vz * grain);
  }
  rockPositions.needsUpdate = true;
  rockGeo.computeVertexNormals();
  const rock=new THREE.Mesh(rockGeo,rockMat.clone());
  rock.material.color.setHex(rockPalette[Math.floor(random()*rockPalette.length)]);
  rock.material.roughness=0.78+random()*0.2;
  rock.material.clearcoat=0.08+random()*0.2;
  const rockX=Math.cos(a)*r, rockZ=Math.sin(a)*r;
  rock.position.set(rockX,Math.sin(rockX*0.055)*1.2+Math.cos(rockZ*0.07)*0.9+Math.sin((rockX+rockZ)*0.025)*1.7+0.15,rockZ);
  rock.scale.y=0.55; rock.rotation.set(random(),random()*3,random()); rock.castShadow=true; rock.receiveShadow=true; scene.add(rock);
}


// Forest-floor detail pass: fallen leaves, moss cushions and small twigs.
const forestFloorDetails = new THREE.Group();
scene.add(forestFloorDetails);
const fallenLeafShape = new THREE.Shape();
fallenLeafShape.moveTo(0, -0.42);
fallenLeafShape.quadraticCurveTo(0.24, -0.12, 0.17, 0.2);
fallenLeafShape.quadraticCurveTo(0.08, 0.43, 0, 0.52);
fallenLeafShape.quadraticCurveTo(-0.08, 0.43, -0.17, 0.2);
fallenLeafShape.quadraticCurveTo(-0.24, -0.12, 0, -0.42);
const fallenLeafGeo = new THREE.ShapeGeometry(fallenLeafShape, 5);
const fallenLeafMat = new THREE.MeshStandardMaterial({ color: 0x8a7946, roughness: 1, side: THREE.DoubleSide });
const fallenLeafCount = 1050;
const fallenLeaves = new THREE.InstancedMesh(fallenLeafGeo, fallenLeafMat, fallenLeafCount);
const leafDummy = new THREE.Object3D();
for (let i = 0; i < fallenLeafCount; i++) {
  const a = random() * Math.PI * 2, r = 3 + Math.sqrt(random()) * 82;
  const x = Math.cos(a) * r, z = Math.sin(a) * r;
  leafDummy.position.set(x, terrainHeight(x, z) + 0.035, z);
  leafDummy.rotation.set(-Math.PI / 2 + (random() - 0.5) * 0.12, random() * Math.PI * 2, (random() - 0.5) * 0.08);
  const size = 0.18 + random() * 0.28;
  leafDummy.scale.set(size, size * (0.8 + random() * 0.5), size);
  leafDummy.updateMatrix();
  fallenLeaves.setMatrixAt(i, leafDummy.matrix);
  const leafColors = [0x79633a, 0x9a854e, 0x566b37, 0x6c783e, 0x4b5b32];
  fallenLeaves.setColorAt(i, new THREE.Color(leafColors[Math.floor(random() * leafColors.length)]));
}
fallenLeaves.instanceMatrix.needsUpdate = true;
if (fallenLeaves.instanceColor) fallenLeaves.instanceColor.needsUpdate = true;
forestFloorDetails.add(fallenLeaves);

// Low, irregular moss patches soften the repeated grass/soil pattern.
const mossGeo = new THREE.SphereGeometry(1, 10, 7);
const mossMat = new THREE.MeshPhysicalMaterial({ color: 0x536b35, roughness: 0.98, clearcoat: 0.06, clearcoatRoughness: 0.95 });
const mossPatches = new THREE.InstancedMesh(mossGeo, mossMat, 360);
const mossDummy = new THREE.Object3D();
for (let i = 0; i < (360); i++) {
  const a = random() * Math.PI * 2, r = 4 + Math.sqrt(random()) * 88;
  const x = Math.cos(a) * r, z = Math.sin(a) * r;
  mossDummy.position.set(x, terrainHeight(x, z) + 0.025, z);
  mossDummy.rotation.y = random() * Math.PI;
  mossDummy.scale.set(0.35 + random() * 0.8, 0.018 + random() * 0.018, 0.22 + random() * 0.55);
  mossDummy.updateMatrix();
  mossPatches.setMatrixAt(i, mossDummy.matrix);
  mossPatches.setColorAt(i, new THREE.Color().setHSL(0.22 + random() * 0.07, 0.28 + random() * 0.2, 0.2 + random() * 0.12));
}
mossPatches.instanceMatrix.needsUpdate = true;
if (mossPatches.instanceColor) mossPatches.instanceColor.needsUpdate = true;
forestFloorDetails.add(mossPatches);

// Thin fallen branches add scale cues and natural clutter without heavy geometry.
const twigGeo = new THREE.CylinderGeometry(0.018, 0.028, 1.1, 5);
const twigMat = new THREE.MeshStandardMaterial({ color: 0x493626, roughness: 1 });
const twigCount = 125;
const twigs = new THREE.InstancedMesh(twigGeo, twigMat, twigCount);
const twigDummy = new THREE.Object3D();
for (let i = 0; i < twigCount; i++) {
  const a = random() * Math.PI * 2, r = 5 + Math.sqrt(random()) * 84;
  const x = Math.cos(a) * r, z = Math.sin(a) * r;
  twigDummy.position.set(x, terrainHeight(x, z) + 0.055, z);
  twigDummy.rotation.set(Math.PI / 2 + (random() - 0.5) * 0.2, random() * Math.PI * 2, (random() - 0.5) * 0.2);
  twigDummy.scale.setScalar(0.35 + random() * 0.75);
  twigDummy.updateMatrix();
  twigs.setMatrixAt(i, twigDummy.matrix);
}
twigs.instanceMatrix.needsUpdate = true;
forestFloorDetails.add(twigs);

// Fallen rainforest trunks: bark-covered logs with cut wood ends, broken limbs and moss.
const fallenTrunks = new THREE.Group();
scene.add(fallenTrunks);
const logEndMat = new THREE.MeshStandardMaterial({ color: 0x98704a, roughness: 1 });
const logRingMat = new THREE.MeshStandardMaterial({ color: 0x5a402c, roughness: 1 });
const logMossMat = new THREE.MeshStandardMaterial({ color: 0x426b35, roughness: 1 });
const logCount = 32;
for (let i = 0; i < logCount; i++) {
  const angle = random() * Math.PI * 2;
  const radius = 9 + random() * 69;
  const x = Math.cos(angle) * radius;
  const z = Math.sin(angle) * radius;
  if (Math.abs(x) < 5 && z < 15 && z > -23) continue;
  const length = 2.8 + random() * 4.8;
  const logRadius = 0.18 + random() * 0.28;
  const directionAngle = random() * Math.PI * 2;
  const start = new THREE.Vector3(
    x - Math.cos(directionAngle) * length * 0.5,
    terrainHeight(x, z) + logRadius * 0.78,
    z - Math.sin(directionAngle) * length * 0.5
  );
  const end = new THREE.Vector3(
    x + Math.cos(directionAngle) * length * 0.5,
    terrainHeight(x, z) + logRadius * 0.78,
    z + Math.sin(directionAngle) * length * 0.5
  );
  const axis = new THREE.Vector3().subVectors(end, start);
  const center = start.clone().add(end).multiplyScalar(0.5);
  const orientation = new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, 1, 0), axis.clone().normalize()
  );
  const log = new THREE.Mesh(
    new THREE.CylinderGeometry(logRadius * 0.78, logRadius, length, 12, 3),
    trunkMat
  );
  log.position.copy(center);
  log.quaternion.copy(orientation);
  log.castShadow = true;
  log.receiveShadow = true;
  fallenTrunks.add(log);

  // Visible cut ends with subtle concentric growth rings.
  for (const endpoint of [start, end]) {
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(logRadius * 0.79, logRadius * 0.79, 0.045, 14),
      logEndMat
    );
    cap.position.copy(endpoint);
    cap.quaternion.copy(orientation);
    cap.castShadow = true;
    fallenTrunks.add(cap);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(logRadius * 0.43, 0.012, 5, 18),
      logRingMat
    );
    ring.position.copy(endpoint);
    ring.position.add(axis.clone().normalize().multiplyScalar(0.027));
    ring.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 0, 1), axis.clone().normalize()
    );
    fallenTrunks.add(ring);
  }

  // Moss grows in uneven patches along the upper surface of damp trunks.
  const mossCount = 3 + Math.floor(random() * 5);
  for (let m = 0; m < mossCount; m++) {
    const t = 0.12 + random() * 0.76;
    const point = start.clone().lerp(end, t);
    const sideAngle = directionAngle + Math.PI / 2 + (random() - 0.5) * 1.0;
    const moss = new THREE.Mesh(
      new THREE.SphereGeometry(1, 7, 5),
      logMossMat
    );
    moss.position.set(
      point.x + Math.cos(sideAngle) * logRadius * 0.68,
      point.y + logRadius * (0.72 + random() * 0.15),
      point.z + Math.sin(sideAngle) * logRadius * 0.68
    );
    moss.scale.set(0.22 + random() * 0.38, 0.045 + random() * 0.035, 0.13 + random() * 0.22);
    moss.rotation.y = directionAngle;
    moss.castShadow = true;
    fallenTrunks.add(moss);
  }

  // A few snapped branch stubs make the silhouette less manufactured.
  if (i % 2 === 0) {
    const t = 0.28 + random() * 0.44;
    const point = start.clone().lerp(end, t);
    const stubDirection = new THREE.Vector3(
      Math.cos(directionAngle + Math.PI / 2) * (0.35 + random() * 0.3),
      0.35 + random() * 0.35,
      Math.sin(directionAngle + Math.PI / 2) * (0.35 + random() * 0.3)
    );
    const stub = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.09, stubDirection.length(), 7),
      trunkMat
    );
    stub.position.copy(point).addScaledVector(stubDirection, 0.5);
    stub.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), stubDirection.normalize());
    stub.castShadow = true;
    fallenTrunks.add(stub);
  }
}

// Epiphytic climbing vines grow up selected trunks, with small leaf clusters.
const climbingVines = new THREE.Group();
scene.add(climbingVines);
const climbingVineMat = new THREE.MeshStandardMaterial({ color: 0x354f28, roughness: 1 });
const climbingLeafMat = [0x315f32,0x477b3b,0x5b9148].map(color =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.9, side: THREE.DoubleSide })
);
for (let i = 0; i < (34); i++) {
  const tree = trees.children[(i * 5 + 7) % trees.children.length];
  if (!tree) continue;
  const trunkHeight = tree.children[0]?.geometry?.parameters?.height || 5;
  const angle = random() * Math.PI * 2;
  const height = trunkHeight * (0.55 + random() * 0.32);
  const radius = 0.22 + random() * 0.08;
  const points = [];
  for (let p = 0; p <= 8; p++) {
    const t = p / 8;
    points.push(new THREE.Vector3(
      Math.cos(angle + Math.sin(t * 5) * 0.22) * radius,
      0.35 + t * height,
      Math.sin(angle + Math.sin(t * 5) * 0.22) * radius
    ));
  }
  const curve = new THREE.CatmullRomCurve3(points);
  const vine = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.014, 5, false), climbingVineMat);
  vine.castShadow = true;
  tree.add(vine);
  for (let leaf = 0; leaf < (12); leaf++) {
    const t = 0.12 + leaf * 0.067;
    const point = curve.getPoint(t);
    const side = leaf % 2 === 0 ? 1 : -1;
    const leafMesh = new THREE.Mesh(canopyLeafGeo, climbingLeafMat[leaf % climbingLeafMat.length]);
    leafMesh.position.copy(point);
    leafMesh.position.x += Math.cos(angle + Math.PI / 2) * side * (0.16 + random() * 0.08);
    leafMesh.position.z += Math.sin(angle + Math.PI / 2) * side * (0.16 + random() * 0.08);
    leafMesh.quaternion.setFromUnitVectors(
      new THREE.Vector3(0,1,0),
      new THREE.Vector3(Math.cos(angle + Math.PI/2) * side, 0.35, Math.sin(angle + Math.PI/2) * side).normalize()
    );
    leafMesh.scale.set(0.42 + random() * 0.18, 0.48 + random() * 0.22, 0.8);
    tree.add(leafMesh);
  }
}

// Detailed fern colonies: curved rachises with paired, individually shaped leaflets.
const fernLeafShape = new THREE.Shape();
fernLeafShape.moveTo(-0.035, 0);
fernLeafShape.quadraticCurveTo(-0.11, 0.12, -0.075, 0.28);
fernLeafShape.lineTo(-0.045, 0.38);
fernLeafShape.lineTo(-0.018, 0.31);
fernLeafShape.lineTo(0, 0.46);
fernLeafShape.lineTo(0.022, 0.31);
fernLeafShape.lineTo(0.052, 0.38);
fernLeafShape.lineTo(0.078, 0.27);
fernLeafShape.quadraticCurveTo(0.11, 0.11, 0.035, 0);
const fernLeafGeo = new THREE.ShapeGeometry(fernLeafShape, 4);
const fernLeafMats = [0x315f32,0x477b3b,0x5b9148,0x729f50].map(color =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.9, side: THREE.DoubleSide })
);
const fernStemMat = new THREE.MeshStandardMaterial({ color: 0x536c36, roughness: 1 });
const fernColonies = new THREE.Group();
scene.add(fernColonies);
for (let i = 0; i < (58); i++) {
  const a = random() * Math.PI * 2;
  const r = 5 + Math.sqrt(random()) * 39;
  const x = Math.cos(a) * r, z = Math.sin(a) * r;
  const fern = new THREE.Group();
  const frondCount = 4 + Math.floor(random() * 3);
  for (let f = 0; f < frondCount; f++) {
    const angle = (f / frondCount) * Math.PI * 2 + random() * 0.45;
    const length = 0.72 + random() * 0.72;
    const rise = 0.48 + random() * 0.55;
    const direction = new THREE.Vector3(Math.cos(angle) * length, rise, Math.sin(angle) * length);
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.009, 0.022, direction.length(), 5),
      fernStemMat
    );
    stem.position.copy(direction).multiplyScalar(0.5);
    stem.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0), direction.clone().normalize());
    fern.add(stem);

    // Alternating leaflets form a feathered fern silhouette along each curved frond.
    for (let pair = 0; pair < (7); pair++) {
      const t = 0.18 + pair * 0.105;
      const center = direction.clone().multiplyScalar(t);
      const taper = 1 - t * 0.72;
      for (const side of [-1, 1]) {
        const sideDir = new THREE.Vector3(
          Math.cos(angle + side * 0.95) * (0.42 + random() * 0.16),
          0.12 + random() * 0.16,
          Math.sin(angle + side * 0.95) * (0.42 + random() * 0.16)
        ).normalize();
        const leaflet = new THREE.Mesh(fernLeafGeo, fernLeafMats[Math.floor(random() * fernLeafMats.length)]);
        leaflet.position.copy(center).addScaledVector(sideDir, 0.055);
        leaflet.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0), sideDir);
        leaflet.scale.setScalar((0.42 + random() * 0.2) * taper);
        fern.add(leaflet);
      }
    }
    const tip = new THREE.Mesh(fernLeafGeo, fernLeafMats[Math.floor(random() * fernLeafMats.length)]);
    tip.position.copy(direction);
    tip.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0), direction.clone().normalize());
    tip.scale.setScalar(0.48);
    fern.add(tip);
  }
  fern.position.set(x, terrainHeight(x,z) + 0.025, z);
  fern.rotation.y = random() * Math.PI * 2;
  fern.userData.windPhase = random() * Math.PI * 2;
  fern.userData.windAmount = 0.025 + random() * 0.018;
  fern.scale.setScalar(0.72 + random() * 0.65);
  fernColonies.add(fern);
}

// Tropical understory accents: broad banana leaves, hanging vines and fallen logs.
const jungleAccentPlants = new THREE.Group();
const bananaLeafMat = new THREE.MeshStandardMaterial({ color: 0x397d38, roughness: 0.88, side: THREE.DoubleSide });
const bananaVeinMat = new THREE.MeshStandardMaterial({ color: 0x9ab66a, roughness: 0.95 });
const vineMat = new THREE.MeshStandardMaterial({ color: 0x365f32, roughness: 0.96 });
const logMat = new THREE.MeshStandardMaterial({ color: 0x59402c, roughness: 1 });
const logEndMat = new THREE.MeshStandardMaterial({ color: 0x9a7650, roughness: 1 });
const flowerMats = [0xe7a6c4,0xf0c94b,0xd7d5e9].map(color => new THREE.MeshStandardMaterial({ color, roughness: 0.82, side: THREE.DoubleSide }));
const accentWindGroups = [];
for (let i = 0; i < 24; i++) {
  const a = random() * Math.PI * 2;
  const r = 8 + random() * 43;
  const x = Math.cos(a) * r, z = Math.sin(a) * r;
  const plant = new THREE.Group();
  const leafCount = 4 + Math.floor(random() * 3);
  for (let j = 0; j < leafCount; j++) {
    const angle = j / leafCount * Math.PI * 2 + random() * 0.5;
    const length = 0.8 + random() * 0.65;
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.5, 9, 6), bananaLeafMat);
    leaf.scale.set(0.12, 0.045, length * 0.72);
    leaf.position.set(Math.cos(angle) * length * 0.35, 0.35 + random() * 0.12, Math.sin(angle) * length * 0.35);
    leaf.rotation.y = -angle;
    leaf.rotation.x = -0.18 - random() * 0.2;
    plant.add(leaf);
    const vein = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.012, length, 5), bananaVeinMat);
    vein.position.set(Math.cos(angle) * length * 0.25, 0.37, Math.sin(angle) * length * 0.25);
    vein.rotation.z = Math.cos(angle) * 0.55;
    vein.rotation.x = Math.sin(angle) * 0.55;
    plant.add(vein);
  }
  plant.position.set(x, terrainHeight(x,z) + 0.04, z);
  plant.rotation.y = random() * Math.PI * 2;
  plant.scale.setScalar(0.75 + random() * 0.65);
  jungleAccentPlants.add(plant);
  accentWindGroups.push({ plant, phase: random() * Math.PI * 2, amount: 0.018 + random() * 0.02 });
}
for (let i = 0; i < 18; i++) {
  const a = random() * Math.PI * 2;
  const r = 10 + random() * 47;
  const x = Math.cos(a) * r, z = Math.sin(a) * r;
  const vine = new THREE.Group();
  const points = [];
  const length = 1.5 + random() * 2.2;
  for (let j = 0; j <= 6; j++) {
    const t = j / 6;
    points.push(new THREE.Vector3(Math.sin(t * Math.PI) * 0.22, -t * length, Math.cos(t * Math.PI * 1.5) * 0.12));
  }
  const curve = new THREE.CatmullRomCurve3(points);
  const strand = new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.018, 5, false), vineMat);
  vine.add(strand);
  vine.position.set(x, terrainHeight(x,z) + 3.1 + random() * 2.0, z);
  jungleAccentPlants.add(vine);
  accentWindGroups.push({ plant: vine, phase: random() * Math.PI * 2, amount: 0.012 });
}
for (let i = 0; i < 12; i++) {
  const a = random() * Math.PI * 2;
  const r = 7 + random() * 42;
  const x = Math.cos(a) * r, z = Math.sin(a) * r;
  const log = new THREE.Group();
  const length = 1.2 + random() * 1.8;
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.21, length, 7), logMat);
  trunk.rotation.z = Math.PI / 2;
  log.add(trunk);
  for (const side of [-1,1]) {
    const end = new THREE.Mesh(new THREE.CircleGeometry(0.16, 8), logEndMat);
    end.position.x = side * length * 0.5;
    end.rotation.y = side * Math.PI / 2;
    log.add(end);
  }
  log.position.set(x, terrainHeight(x,z) + 0.19, z);
  log.rotation.y = random() * Math.PI * 2;
  jungleAccentPlants.add(log);
}
for (let i = 0; i < 30; i++) {
  const a = random() * Math.PI * 2;
  const r = 5 + random() * 38;
  const x = Math.cos(a) * r, z = Math.sin(a) * r;
  const flower = new THREE.Group();
  for (let p = 0; p < 5; p++) {
    const petal = new THREE.Mesh(new THREE.SphereGeometry(0.07, 7, 5), flowerMats[i % flowerMats.length]);
    petal.scale.set(1, 0.35, 0.62);
    petal.position.set(Math.cos(p * Math.PI * 0.4) * 0.09, 0.16, Math.sin(p * Math.PI * 0.4) * 0.09);
    petal.rotation.y = -p * Math.PI * 0.4;
    flower.add(petal);
  }
  const center = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 5), bananaVeinMat);
  center.position.y = 0.17;
  flower.add(center);
  flower.position.set(x, terrainHeight(x,z) + 0.02, z);
  jungleAccentPlants.add(flower);
}
scene.add(jungleAccentPlants);

// Broadleaf ground plants and tiny flowering accents break up repeated grass tufts.
const broadLeafMat = new THREE.MeshStandardMaterial({ color: 0x477c3c, roughness: 1, side: THREE.DoubleSide });
const broadLeafGeo = new THREE.PlaneGeometry(.22, .72);
for (let i = 0; i < (34); i++) {
  const a = random() * Math.PI * 2, r = 6 + random() * 34;
  const x = Math.cos(a) * r, z = Math.sin(a) * r;
  const plant = new THREE.Group();
  for (let j = 0; j < (4); j++) {
    const leaf = new THREE.Mesh(broadLeafGeo, broadLeafMat);
    leaf.position.set((random() - .5) * .18, .25 + random() * .18, (random() - .5) * .18);
    leaf.rotation.set(-.25 - random() * .35, j * Math.PI / 2, (random() - .5) * .35);
    leaf.scale.set(.7 + random() * .5, .7 + random() * .55, 1);
    plant.add(leaf);
  }
  plant.position.set(x, terrainHeight(x, z), z);
  plant.rotation.y = random() * Math.PI * 2;
  scene.add(plant);
}
const flowerStemMat = new THREE.MeshStandardMaterial({ color: 0x587d39, roughness: 1 });
const flowerPetalMat = new THREE.MeshStandardMaterial({ color: 0xd2c879, roughness: 1, side: THREE.DoubleSide });
for (let i = 0; i < (22); i++) {
  const a = random() * Math.PI * 2, r = 9 + random() * 38;
  const x = Math.cos(a) * r, z = Math.sin(a) * r;
  const flower = new THREE.Group();
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(.012, .018, .28, 5), flowerStemMat);
  stem.position.y = .14; flower.add(stem);
  const bloom = new THREE.Mesh(new THREE.IcosahedronGeometry(.075, 0), flowerPetalMat);
  bloom.position.y = .3; bloom.scale.set(1, .65, 1); flower.add(bloom);
  flower.position.set(x, terrainHeight(x, z), z);
  scene.add(flower);
}

// Micro-scale rainforest life: clustered mushrooms, damp stones and lichen.
 // Shared instancing adds close-up ground detail without hundreds of extra draw calls.
const mushroomStemGeo = new THREE.CylinderGeometry(0.025, 0.038, 0.16, 7);
const mushroomCapGeo = new THREE.SphereGeometry(0.085, 9, 6);
const mushroomStemMat = new THREE.MeshStandardMaterial({ color: 0xd0c5a0, roughness: 1 });
const mushroomCapMats = [0x9b5638, 0xb4774b, 0x6e4938].map(color =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.92 })
);
const mushroomStems = new THREE.InstancedMesh(mushroomStemGeo, mushroomStemMat, 520);
const mushroomCaps = mushroomCapMats.map(mat => new THREE.InstancedMesh(mushroomCapGeo, mat, 180));
const groundDetailDummy = new THREE.Object3D();
let mushroomIndex = 0;
const mushroomCapCounts = [0, 0, 0];
for (let cluster = 0; cluster < 175; cluster++) {
  const a = random() * Math.PI * 2;
  const r = 4 + random() * 43;
  const cx = Math.cos(a) * r, cz = Math.sin(a) * r;
  const members = 2 + Math.floor(random() * 4);
  for (let m = 0; m < members && mushroomIndex < 520; m++) {
    const x = cx + (random() - 0.5) * 0.72;
    const z = cz + (random() - 0.5) * 0.72;
    if (Math.abs(x) < 4 && z < 9 && z > -19) continue;
    const y = terrainHeight(x, z);
    const h = 0.11 + random() * 0.12;
    groundDetailDummy.position.set(x, y + h * 0.5, z);
    groundDetailDummy.rotation.set(0, random() * Math.PI * 2, (random() - 0.5) * 0.18);
    groundDetailDummy.scale.set(0.8 + random() * 0.5, h / 0.16, 0.8 + random() * 0.5);
    groundDetailDummy.updateMatrix();
    mushroomStems.setMatrixAt(mushroomIndex++, groundDetailDummy.matrix);
    const tone = Math.floor(random() * mushroomCaps.length);
    const capIndex = mushroomCapCounts[tone]++;
    if (capIndex < 180) {
      groundDetailDummy.position.set(x, y + h + 0.045, z);
      groundDetailDummy.scale.set(0.75 + random() * 0.5, 0.42 + random() * 0.2, 0.75 + random() * 0.5);
      groundDetailDummy.updateMatrix();
      mushroomCaps[tone].setMatrixAt(capIndex, groundDetailDummy.matrix);
    }
  }
}
mushroomStems.count = mushroomIndex;
mushroomStems.castShadow = true;
scene.add(mushroomStems);
mushroomCaps.forEach((mesh, i) => { mesh.count = mushroomCapCounts[i]; mesh.castShadow = true; scene.add(mesh); });

const dampStoneGeo = new THREE.DodecahedronGeometry(0.22, 2);
const dampStoneMat = new THREE.MeshPhysicalMaterial({
  color: 0xffffff, roughness: 0.82, metalness: 0.01,
  clearcoat: 0.24, clearcoatRoughness: 0.62
});
const dampStones = new THREE.InstancedMesh(dampStoneGeo, dampStoneMat, 260);
const lichenGeo = new THREE.SphereGeometry(0.12, 7, 5);
const lichenMats = [0x8b9852, 0x657c42, 0xa3a36a].map(color =>
  new THREE.MeshPhysicalMaterial({ color, roughness: 0.96, clearcoat: 0.04, clearcoatRoughness: 0.95 })
);
const lichenMeshes = lichenMats.map(mat => new THREE.InstancedMesh(lichenGeo, mat, 110));
const lichenCounts = [0, 0, 0];
let stoneIndex = 0;
for (let i = 0; i < 260; i++) {
  const a = random() * Math.PI * 2, r = 5 + random() * 48;
  const x = Math.cos(a) * r, z = Math.sin(a) * r;
  if (Math.abs(x) < 4 && z < 9 && z > -19) continue;
  const y = terrainHeight(x, z);
  const size = 0.35 + random() * 1.15;
  groundDetailDummy.position.set(x, y + size * 0.17, z);
  groundDetailDummy.rotation.set(random() * 0.3, random() * Math.PI, random() * 0.25);
  groundDetailDummy.scale.set(size, size * (0.45 + random() * 0.35), size * (0.75 + random() * 0.5));
  groundDetailDummy.updateMatrix();
  const dampStoneTones = [0x4c5651,0x626b66,0x77776b,0x4d5c61,0x827d70,0x59635a];
  dampStones.setMatrixAt(stoneIndex, groundDetailDummy.matrix);
  dampStones.setColorAt(stoneIndex, new THREE.Color(dampStoneTones[Math.floor(random()*dampStoneTones.length)]));
  stoneIndex++;
  if (random() > 0.28) {
    const tone = Math.floor(random() * lichenMeshes.length);
    const li = lichenCounts[tone]++;
    if (li < 110) {
      groundDetailDummy.position.set(x + (random() - 0.5) * size, y + size * 0.35, z + (random() - 0.5) * size);
      groundDetailDummy.scale.set(size * 0.32, 0.035 + random() * 0.035, size * 0.24);
      groundDetailDummy.updateMatrix();
      lichenMeshes[tone].setMatrixAt(li, groundDetailDummy.matrix);
    }
  }
}
dampStones.count = stoneIndex;
dampStones.castShadow = true;
scene.add(dampStones);
lichenMeshes.forEach((mesh, i) => { mesh.count = lichenCounts[i]; scene.add(mesh); });

// Extra micro-detail pass: gravel clusters and low moss cushions add scale to
// nearby ground. Instancing keeps the added draw calls low on Android devices.
const gravelGeo = new THREE.DodecahedronGeometry(0.11, 1);
const gravelMats = [0x77766b,0x5d655d,0x958b78].map(color =>
  new THREE.MeshStandardMaterial({color,roughness:0.94})
);
const gravelMeshes = gravelMats.map(mat => new THREE.InstancedMesh(gravelGeo,mat,260));
const gravelCounts = [0,0,0];
const groundMossGeo = new THREE.SphereGeometry(1,9,6);
const groundMossMat = new THREE.MeshStandardMaterial({color:0x405b2d,roughness:1});
const groundMoss = new THREE.InstancedMesh(groundMossGeo,groundMossMat,190);
let groundMossCount = 0;
for(let cluster=0;cluster<145;cluster++){
  const a=random()*Math.PI*2;
  const radius=5+Math.sqrt(random())*54;
  const cx=Math.cos(a)*radius, cz=Math.sin(a)*radius;
  const members=2+Math.floor(random()*5);
  for(let j=0;j<members;j++){
    const x=cx+(random()-0.5)*1.35;
    const z=cz+(random()-0.5)*1.35;
    if(Math.abs(x)<4&&z<9&&z>-19) continue;
    const y=terrainHeight(x,z);
    const tone=Math.floor(random()*gravelMeshes.length);
    const index=gravelCounts[tone]++;
    if(index<260){
      const size=0.45+random()*1.15;
      groundDetailDummy.position.set(x,y+0.035,z);
      groundDetailDummy.rotation.set(random()*0.25,random()*Math.PI,random()*0.2);
      groundDetailDummy.scale.set(size,0.45+random()*0.45,size*(0.7+random()*0.5));
      groundDetailDummy.updateMatrix();
      gravelMeshes[tone].setMatrixAt(index,groundDetailDummy.matrix);
    }
    if(random()>0.62&&groundMossCount<190){
      groundDetailDummy.position.set(x+(random()-0.5)*0.35,y+0.045,z+(random()-0.5)*0.35);
      groundDetailDummy.rotation.set(0,random()*Math.PI,0);
      groundDetailDummy.scale.set(0.22+random()*0.38,0.035+random()*0.025,0.16+random()*0.3);
      groundDetailDummy.updateMatrix();
      groundMoss.setMatrixAt(groundMossCount++,groundDetailDummy.matrix);
    }
  }
}
gravelMeshes.forEach((mesh,i)=>{mesh.count=gravelCounts[i];mesh.receiveShadow=true;scene.add(mesh);});
groundMoss.count=groundMossCount;
scene.add(groundMoss);

// A winding forest stream adds a landmark and depth without external assets.
const streamPoints = [
  new THREE.Vector3(15, 0, -72),
  new THREE.Vector3(10, 0, -54),
  new THREE.Vector3(13, 0, -37),
  new THREE.Vector3(7, 0, -22),
  new THREE.Vector3(1, 0, -7),
  new THREE.Vector3(-7, 0, 10),
  new THREE.Vector3(-5, 0, 29),
  new THREE.Vector3(5, 0, 48),
  new THREE.Vector3(2, 0, 68),
  new THREE.Vector3(12, 0, 88)
];
const streamCurve = new THREE.CatmullRomCurve3(streamPoints);
const streamPositions = [];
const streamIndices = [];
const streamSegments = 150;
for (let i = 0; i <= streamSegments; i++) {
  const t = i / streamSegments;
  const point = streamCurve.getPoint(t);
  const tangent = streamCurve.getTangent(t);
  const side = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
  const width = 4.8 + Math.sin(t * Math.PI * 7) * 0.75;
  const left = point.clone().addScaledVector(side, width);
  const right = point.clone().addScaledVector(side, -width);
  left.y = terrainHeight(left.x, left.z) + 0.48;
  right.y = terrainHeight(right.x, right.z) + 0.48;
  streamPositions.push(left.x, left.y, left.z, right.x, right.y, right.z);
  if (i < streamSegments) {
    const n = i * 2;
    streamIndices.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
  }
}
const streamGeometry = new THREE.BufferGeometry();
streamGeometry.setAttribute("position", new THREE.Float32BufferAttribute(streamPositions, 3));
streamGeometry.setIndex(streamIndices);
streamGeometry.computeVertexNormals();
// Animated water surface: layered waves, moving light bands and a view-angle sheen.
const waterUniforms = { uTime: { value: 0 }, uSunDirection: { value: new THREE.Vector3(-0.35, 0.82, 0.42) }, uMoonDirection: { value: new THREE.Vector3(0.28, 0.9, -0.32) } };
const streamMaterial = new THREE.ShaderMaterial({
  uniforms: waterUniforms,
  transparent: true,
  side: THREE.DoubleSide,
  depthWrite: true,
  vertexShader: `
    uniform float uTime;
    uniform vec3 uSunDirection;
    uniform vec3 uMoonDirection;
    varying vec3 vWorldPosition;
    varying vec3 vWorldNormal;
    varying float vWave;
    void main() {
      vec3 p = position;
      float waveA = sin(p.x * 0.48 + p.z * 0.22 + uTime * 1.25);
      float waveB = sin(p.z * 0.72 - uTime * 0.86 + p.x * 0.16);
      float wave = waveA * 0.045 + waveB * 0.026;
      p.y += wave;
      vWave = waveA * 0.5 + waveB * 0.5;
      float slopeX = cos(p.x * 0.48 + p.z * 0.22 + uTime * 1.25) * 0.02112
                   + cos(p.z * 0.72 - uTime * 0.86 + p.x * 0.16) * 0.00416;
      float slopeZ = cos(p.x * 0.48 + p.z * 0.22 + uTime * 1.25) * 0.00968
                   + cos(p.z * 0.72 - uTime * 0.86 + p.x * 0.16) * 0.01872;
      vec4 worldPosition = modelMatrix * vec4(p, 1.0);
      vWorldPosition = worldPosition.xyz;
      vWorldNormal = normalize(mat3(modelMatrix) * normalize(vec3(-slopeX, 1.0, -slopeZ)));
      gl_Position = projectionMatrix * viewMatrix * worldPosition;
    }
  `,
  fragmentShader: `
    uniform float uTime;
    varying vec3 vWorldPosition;
    varying vec3 vWorldNormal;
    varying float vWave;
    void main() {
      vec3 N = normalize(vWorldNormal);
      vec3 V = normalize(cameraPosition - vWorldPosition);
      float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.2);
      float flowA = sin(vWorldPosition.x * 1.55 + vWorldPosition.z * 0.38 - uTime * 1.9);
      float flowB = sin(vWorldPosition.z * 2.15 + vWorldPosition.x * 0.72 + uTime * 1.25);
      float fineRipples = sin(vWorldPosition.x * 5.2 - vWorldPosition.z * 2.1 - uTime * 3.4)
                        * sin(vWorldPosition.z * 4.4 + uTime * 2.7);
      float sparkle = pow(max(0.0, flowA * flowB * 0.5 + 0.5), 8.0);
      float glintPattern = pow(max(0.0, fineRipples * 0.5 + 0.5), 12.0);
      vec3 reflectedView = reflect(-V, N);
      float skyReflection = pow(fresnel, 0.72) * smoothstep(-0.18, 0.72, reflectedView.y);
      float sunReflection = pow(max(0.0, dot(reflectedView, normalize(uSunDirection))), 34.0);
      float moonReflection = pow(max(0.0, dot(reflectedView, normalize(uMoonDirection))), 42.0);
      float bands = smoothstep(0.68, 0.98, sin(vWorldPosition.x * 0.72 + vWorldPosition.z * 1.18 - uTime * 1.55));
      float causticA = sin(vWorldPosition.x * 2.8 + uTime * 0.72) * sin(vWorldPosition.z * 2.35 - uTime * 0.58);
      float causticB = sin((vWorldPosition.x + vWorldPosition.z) * 3.1 + uTime * 0.44);
      float caustics = pow(max(0.0, causticA * 0.5 + causticB * 0.25 + 0.25), 5.0);
      vec3 lightDir = normalize(vec3(-0.42, 0.82, 0.34));
      vec3 halfDir = normalize(lightDir + V);
      float specular = pow(max(dot(N, halfDir), 0.0), 54.0) * (0.35 + sparkle * 0.8);
      float softSpecular = pow(max(dot(N, halfDir), 0.0), 13.0) * 0.16;
      float depthTint = smoothstep(-0.2, 0.65, vWave);
      vec3 deepWater = vec3(0.012, 0.105, 0.135);
      vec3 shallowWater = vec3(0.035, 0.34, 0.36);
      vec3 color = mix(deepWater, shallowWater, 0.34 + depthTint * 0.24);
      color += vec3(0.08, 0.22, 0.22) * bands * 0.28;
      color += vec3(0.34, 0.62, 0.60) * sparkle * 0.30;
      color += vec3(0.48, 0.68, 0.62) * glintPattern * 0.10;
      color += vec3(0.70, 0.88, 0.78) * (specular + softSpecular);
      color += vec3(0.20, 0.42, 0.38) * fresnel * 0.48;
      vec3 reflectedCanopy = mix(vec3(0.025, 0.075, 0.065), vec3(0.16, 0.27, 0.18), bands * 0.55 + fresnel * 0.2);
      vec3 reflectedSky = mix(vec3(0.025, 0.075, 0.12), vec3(0.30, 0.48, 0.52), skyReflection);
      reflectedCanopy = mix(reflectedCanopy, reflectedSky, skyReflection * 0.62);
      color += vec3(1.0, 0.82, 0.58) * sunReflection * 0.42;
      color += vec3(0.48, 0.65, 1.0) * moonReflection * 0.18;
      color = mix(color, reflectedCanopy, fresnel * 0.28);
      color += vec3(0.10, 0.27, 0.22) * caustics * (0.16 + depthTint * 0.12);
      gl_FragColor = vec4(color, 0.98);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `
});
const stream = new THREE.Mesh(streamGeometry, streamMaterial);
stream.receiveShadow = true;
scene.add(stream);

// Subtle moving highlights make the water read as flowing rather than a flat strip.
const rippleMaterial = new THREE.MeshBasicMaterial({
  color: 0xd5f5ef, transparent: true, opacity: 0.38, side: THREE.DoubleSide,
  depthWrite: false
});
const ripples = [];
for (let i = 0; i < 18; i++) {
  const t = (i + 0.35) / 18;
  const point = streamCurve.getPoint(t);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.12, 0.2, 20), rippleMaterial.clone());
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(point.x, terrainHeight(point.x, point.z) + 0.52, point.z);
  ring.userData.phase = i * 0.47;
  ripples.push(ring);
  scene.add(ring);
}

// A small pool widens the stream at a bend and provides a clear water landmark.
// Player interaction effects for shallow water and changing ground surfaces.
const playerStepRingGeo = new THREE.TorusGeometry(0.13,0.018,5,14);
const playerStepRingMat = new THREE.MeshBasicMaterial({color:0xc3e6e8,transparent:true,opacity:0,depthWrite:false});
const playerStepRing = new THREE.Mesh(playerStepRingGeo,playerStepRingMat);
playerStepRing.rotation.x=-Math.PI/2;
playerStepRing.visible=false;
scene.add(playerStepRing);
const stepDropCount=12;
const stepDropGeo=new THREE.SphereGeometry(0.045,6,5);
const stepDropMat=new THREE.MeshBasicMaterial({color:0xb8dce2,transparent:true,opacity:0,depthWrite:false});
const stepDrops=new THREE.InstancedMesh(stepDropGeo,stepDropMat,stepDropCount);
stepDrops.frustumCulled=false;
const stepDropDummy=new THREE.Object3D();
const stepDropData=Array.from({length:stepDropCount},(_,i)=>({angle:i*2.399963,phase:(i/stepDropCount),speed:1.4+(i%4)*0.22}));
for(let i=0;i<stepDropCount;i++){
  stepDropDummy.position.set(0,-100,0);stepDropDummy.scale.setScalar(0.001);
  stepDropDummy.updateMatrix();stepDrops.setMatrixAt(i,stepDropDummy.matrix);
}
scene.add(stepDrops);
let stepEffectUntil=0;
let stepSurface="grass";
let lastStepAt=0;
function updatePlayerSurfaceEffects(elapsed, moving, airborne, terrainY) {
  const dx=(player.x-poolX)/10.44;
  const dz=(player.z-poolZ)/6.84;
  const inPool=(dx*dx+dz*dz)<1;
  const slopeX=Math.abs(terrainHeight(player.x+0.8,player.z)-terrainHeight(player.x-0.8,player.z));
  const slopeZ=Math.abs(terrainHeight(player.x,player.z+0.8)-terrainHeight(player.x,player.z-0.8));
  stepSurface=inPool?"water":((slopeX+slopeZ)>1.05?"stone":(weatherModeIndex>0?"mud":"grass"));
  const active=inPool&&moving&&!airborne;
  if(moving&&!airborne&&elapsed-lastStepAt>(running?0.31:0.43)){
    lastStepAt=elapsed;
    if(soundEnabled&&jungleAudio){
      const ctx=jungleAudio.ctx,now=ctx.currentTime;
      const master=jungleAudio.master;
      const wet=stepSurface==="water",mud=stepSurface==="mud",stone=stepSurface==="stone";
      const osc=ctx.createOscillator(),gain=ctx.createGain(),filter=ctx.createBiquadFilter();
      osc.type="triangle";
      const base=wet?115:mud?72:stone?165:98;
      osc.frequency.setValueAtTime(base*(running?1.12:1),now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(38,base*0.48),now+0.085);
      filter.type="lowpass";filter.frequency.value=wet?900:stone?1250:620;
      gain.gain.setValueAtTime(0.0001,now);
      gain.gain.exponentialRampToValueAtTime(wet?0.055:stone?0.045:0.028,now+0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001,now+0.12);
      osc.connect(filter).connect(gain).connect(master);
      osc.start(now);osc.stop(now+0.13);
    }
  }
  playerStepRing.visible=active;
  stepDrops.visible=active;
  if(!active){playerStepRingMat.opacity=0;stepDropMat.opacity=0;return;}
  const phase=(elapsed*2.2)%1;
  const ringScale=0.55+phase*1.9;
  playerStepRing.position.set(player.x,terrainY+0.09,player.z);
  playerStepRing.scale.set(ringScale,ringScale,ringScale);
  playerStepRingMat.opacity=(1-phase)*0.48;
  stepDropMat.opacity=(1-phase)*0.7;
  for(let i=0;i<stepDropCount;i++){
    const item=stepDropData[i];
    const t=(phase+item.phase)%1;
    const a=item.angle+elapsed*0.4;
    const radius=0.22+t*0.62;
    stepDropDummy.position.set(
      player.x+Math.cos(a)*radius,
      terrainY+0.07+Math.sin(t*Math.PI)*0.5,
      player.z+Math.sin(a)*radius
    );
    stepDropDummy.scale.setScalar((1-t)*0.8+0.05);
    stepDropDummy.updateMatrix();
    stepDrops.setMatrixAt(i,stepDropDummy.matrix);
  }
  stepDrops.instanceMatrix.needsUpdate=true;
}
const poolX = 10, poolZ = -35;
const pool = new THREE.Mesh(
  new THREE.CircleGeometry(7.2, 64),
  streamMaterial
);
pool.rotation.x = -Math.PI / 2;
pool.position.set(poolX, terrainHeight(poolX, poolZ) + 0.55, poolZ);
pool.scale.set(1.45, 0.95, 1);
scene.add(pool);

// Freshwater life beneath the pool surface: small fish and aquatic plant clusters.
const poolFish = [];
const aquaticPlantGroups = [];
const fishBodyMats = [0xd5a84c,0x4d9db1,0xc96f4e].map(color =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.58, metalness: 0.04 })
);
const fishFinMat = new THREE.MeshStandardMaterial({ color: 0x9bc4a0, roughness: 0.7, side: THREE.DoubleSide });
const aquaticLeafMat = new THREE.MeshStandardMaterial({ color: 0x397b55, roughness: 0.9, side: THREE.DoubleSide });
const waterY = terrainHeight(poolX, poolZ) + 0.55;
for (let i = 0; i < 7; i++) {
  const fish = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 7), fishBodyMats[i % fishBodyMats.length]);
  body.scale.set(0.72, 0.7, 1.35);
  fish.add(body);
  const tail = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), fishFinMat);
  tail.scale.set(0.16, 0.85, 1.0);
  tail.position.z = 0.23;
  fish.add(tail);
  const dorsal = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.18, 5), fishFinMat);
  dorsal.position.y = 0.12;
  dorsal.rotation.x = -Math.PI / 2;
  fish.add(dorsal);
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 5), monkeyDarkMat);
  eye.position.set(0.085, 0.035, -0.13);
  fish.add(eye);
  const eye2 = eye.clone();
  eye2.position.x = -0.085;
  fish.add(eye2);
  scene.add(fish);
  poolFish.push({ fish, tail, phase: i * 1.47, radius: 1.5 + (i % 4) * 0.9, jumpPhase: i * 2.3 });
}
for (let i = 0; i < 5; i++) {
  const plant = new THREE.Group();
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.045, 0.62, 6), aquaticLeafMat);
  stem.position.y = 0.31;
  plant.add(stem);
  for (let j = 0; j < 4; j++) {
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 5), aquaticLeafMat);
    leaf.scale.set(0.28, 0.08, 0.9);
    leaf.position.set(Math.cos(j * Math.PI * 0.5) * 0.18, 0.22 + j * 0.08, Math.sin(j * Math.PI * 0.5) * 0.18);
    leaf.rotation.y = -j * Math.PI * 0.5;
    plant.add(leaf);
  }
  const angle = i * 1.256;
  const radius = 3.4 + (i % 2) * 1.1;
  const x = poolX + Math.cos(angle) * radius;
  const z = poolZ + Math.sin(angle) * radius * 0.58;
  plant.position.set(x, terrainHeight(poolX, poolZ) + 0.04, z);
  scene.add(plant);
  aquaticPlantGroups.push({ plant, phase: i * 1.2 });
}

// Crocodiles rest and drift quietly in the widened river pool.
const riverCrocodiles = [];
const crocHideMat = new THREE.MeshStandardMaterial({ color: 0x435b3d, roughness: 0.88 });
const crocScaleMat = new THREE.MeshStandardMaterial({ color: 0x293d2b, roughness: 0.94 });
const crocUnderMat = new THREE.MeshStandardMaterial({ color: 0x9a956c, roughness: 0.96 });
const crocEyeMat = new THREE.MeshStandardMaterial({ color: 0xd4b84c, roughness: 0.5 });
for (let i = 0; i < 2; i++) {
  const croc = new THREE.Group();
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.72, 14, 9), crocHideMat);
  torso.scale.set(0.78, 0.42, 1.65);
  torso.position.y = 0.02;
  croc.add(torso);
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.62, 12, 8), crocUnderMat);
  belly.scale.set(0.72, 0.20, 1.45);
  belly.position.set(0, -0.15, 0.02);
  croc.add(belly);
  const snout = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.22, 0.88), crocHideMat);
  snout.position.set(0, 0.10, -1.05);
  croc.add(snout);
  const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.43, 0.09, 0.78), crocUnderMat);
  jaw.position.set(0, -0.035, -1.08);
  croc.add(jaw);
  for (const side of [-1, 1]) {
    const eyeBump = new THREE.Mesh(new THREE.SphereGeometry(0.105, 8, 6), crocHideMat);
    eyeBump.position.set(side * 0.27, 0.25, -0.72);
    croc.add(eyeBump);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), crocEyeMat);
    eye.position.set(side * 0.30, 0.285, -0.75);
    croc.add(eye);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 5), monkeyDarkMat);
    pupil.position.set(side * 0.31, 0.29, -0.78);
    croc.add(pupil);
    for (let k = 0; k < 4; k++) {
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.24, 3, 6), crocHideMat);
      leg.position.set(side * 0.49, -0.08, -0.38 + k * 0.34);
      leg.rotation.z = side * 0.9;
      croc.add(leg);
    }
  }
  for (let k = 0; k < 7; k++) {
    const scute = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.13, 4), crocScaleMat);
    scute.position.set(0, 0.25, -0.15 + k * 0.22);
    scute.rotation.x = Math.PI / 2;
    croc.add(scute);
  }
  const tailSegments = [];
  for (let k = 0; k < 5; k++) {
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.24 - k * 0.032, 0.42, 8), crocHideMat);
    tail.rotation.x = -Math.PI / 2;
    tail.position.set(0, 0, 0.78 + k * 0.34);
    tail.scale.set(1, 1, 1.35);
    croc.add(tail);
    tailSegments.push(tail);
  }
  scene.add(croc);
  riverCrocodiles.push({ croc, tailSegments, phase: i * Math.PI, radius: i === 0 ? 2.8 : 4.5 });
}

// Tiny riverbank wildlife: frogs make occasional hops while turtles paddle slowly.
const riverFrogs = [];
const riverTurtles = [];
const frogSkinMat = new THREE.MeshStandardMaterial({ color: 0x62a64d, roughness: 0.88 });
const frogBellyMat = new THREE.MeshStandardMaterial({ color: 0xc4c47b, roughness: 0.95 });
const frogEyeMat = new THREE.MeshStandardMaterial({ color: 0xd9c85a, roughness: 0.55 });
const turtleShellMat = new THREE.MeshStandardMaterial({ color: 0x526344, roughness: 0.94 });
const turtlePlateMat = new THREE.MeshStandardMaterial({ color: 0x303f2d, roughness: 0.96 });
const turtleSkinMat = new THREE.MeshStandardMaterial({ color: 0x829568, roughness: 0.95 });
for (let i = 0; i < 5; i++) {
  const frog = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 7), frogSkinMat);
  body.scale.set(1.15, 0.72, 1.35);
  frog.add(body);
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), frogBellyMat);
  belly.scale.set(1, 0.45, 1.1);
  belly.position.y = -0.08;
  frog.add(belly);
  for (const side of [-1, 1]) {
    const eyeBump = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), frogSkinMat);
    eyeBump.position.set(side * 0.14, 0.12, -0.13);
    frog.add(eyeBump);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.035, 7, 5), frogEyeMat);
    eye.position.set(side * 0.14, 0.16, -0.19);
    frog.add(eye);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.016, 6, 5), monkeyDarkMat);
    pupil.position.set(side * 0.14, 0.16, -0.218);
    frog.add(pupil);
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.17, 3, 5), frogSkinMat);
    leg.position.set(side * 0.18, -0.08, 0.12);
    leg.rotation.x = -0.65;
    frog.add(leg);
  }
  scene.add(frog);
  riverFrogs.push({ frog, phase: i * 1.8, radius: 8.2 + (i % 3) * 0.65 });
}
for (let i = 0; i < 3; i++) {
  const turtle = new THREE.Group();
  const shell = new THREE.Mesh(new THREE.SphereGeometry(0.36, 12, 8), turtleShellMat);
  shell.scale.set(1.0, 0.62, 1.25);
  shell.position.y = 0.17;
  turtle.add(shell);
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.31, 10, 7), turtlePlateMat);
  belly.scale.set(0.95, 0.25, 1.15);
  belly.position.y = -0.02;
  turtle.add(belly);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 9, 7), turtleSkinMat);
  head.position.set(0, 0.10, -0.43);
  turtle.add(head);
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 5), monkeyDarkMat);
    eye.position.set(side * 0.085, 0.16, -0.49);
    turtle.add(eye);
    for (const front of [-1, 1]) {
      const foot = new THREE.Mesh(new THREE.SphereGeometry(0.10, 7, 5), turtleSkinMat);
      foot.scale.set(0.72, 0.55, 1.25);
      foot.position.set(side * 0.29, -0.06, front * 0.23);
      turtle.add(foot);
    }
  }
  scene.add(turtle);
  riverTurtles.push({ turtle, phase: i * 2.1, radius: 5.4 + i * 0.7 });
}

// Small insect life: dragonflies patrol the water while beetles crawl along the bank.
const jungleDragonflies = [];
const jungleBeetles = [];
const insectBodyMat = new THREE.MeshStandardMaterial({ color: 0x267b70, roughness: 0.48, metalness: 0.12 });
const insectWingMat = new THREE.MeshPhysicalMaterial({ color: 0x9bded1, roughness: 0.22, transparent: true, opacity: 0.58, side: THREE.DoubleSide });
const beetleShellMat = new THREE.MeshStandardMaterial({ color: 0x254d36, roughness: 0.42, metalness: 0.18 });
const beetleMarkMat = new THREE.MeshStandardMaterial({ color: 0x9caa58, roughness: 0.72 });
for (let i = 0; i < 7; i++) {
  const insect = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.27, 3, 6), insectBodyMat);
  body.rotation.x = Math.PI / 2;
  insect.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), insectBodyMat);
  head.position.z = -0.17;
  insect.add(head);
  const wings = [];
  for (const side of [-1, 1]) for (const front of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 5), insectWingMat);
    wing.scale.set(0.34, 0.055, 1.35);
    wing.position.set(side * 0.13, 0.055, front * 0.015 - 0.015);
    insect.add(wing);
    wings.push({ wing, side, front });
  }
  scene.add(insect);
  jungleDragonflies.push({ insect, wings, phase: i * 1.7, radius: 3.8 + (i % 4) * 1.25, height: 1.25 + (i % 3) * 0.42 });
}
for (let i = 0; i < 8; i++) {
  const beetle = new THREE.Group();
  const shell = new THREE.Mesh(new THREE.SphereGeometry(0.12, 9, 7), beetleShellMat);
  shell.scale.set(0.82, 0.62, 1.25);
  shell.position.y = 0.10;
  beetle.add(shell);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 0.22), beetleMarkMat);
  stripe.position.set(0, 0.17, 0);
  beetle.add(stripe);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.055, 7, 5), beetleShellMat);
  head.position.z = -0.14;
  head.position.y = 0.07;
  beetle.add(head);
  for (const side of [-1, 1]) for (const front of [-1, 0, 1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.012, 0.13, 5), beetleShellMat);
    leg.position.set(side * 0.09, 0.035, front * 0.075);
    leg.rotation.z = side * 0.8;
    beetle.add(leg);
  }
  scene.add(beetle);
  jungleBeetles.push({ beetle, phase: i * 1.31, radius: 9.2 + (i % 3) * 0.55 });
}

// Wet riverbanks: layered stones, moss cushions and broken foam at the water edge.
const bankStoneGeo = new THREE.DodecahedronGeometry(1, 1);
const bankStoneMat = new THREE.MeshPhysicalMaterial({
  color: 0xffffff, roughness: 0.84, metalness: 0.015,
  clearcoat: 0.2, clearcoatRoughness: 0.68
});
const bankStones = new THREE.InstancedMesh(bankStoneGeo, bankStoneMat, 300);
const bankMossGeo = new THREE.SphereGeometry(1, 7, 5);
const bankMossMat = new THREE.MeshPhysicalMaterial({ color: 0x426b3c, roughness: 0.96, clearcoat: 0.08, clearcoatRoughness: 0.9 });
const bankMoss = new THREE.InstancedMesh(bankMossGeo, bankMossMat, 180);
const bankDummy = new THREE.Object3D();
let bankStoneIndex = 0, bankMossIndex = 0;
for (let i = 0; i < 150; i++) {
  const t = 0.025 + random() * 0.95;
  const point = streamCurve.getPoint(t);
  const tangent = streamCurve.getTangent(t);
  const side = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
  for (const sign of [-1, 1]) {
    const offset = 5.0 + random() * 2.0;
    const x = point.x + side.x * sign * offset + (random() - 0.5) * 0.7;
    const z = point.z + side.z * sign * offset + (random() - 0.5) * 0.7;
    const size = 0.22 + random() * 0.62;
    bankDummy.position.set(x, terrainHeight(x, z) + size * 0.22, z);
    bankDummy.rotation.set(random() * 0.5, random() * Math.PI, random() * 0.5);
    bankDummy.scale.set(size * (0.9 + random() * 0.5), size * 0.55, size * (0.8 + random() * 0.5));
    bankDummy.updateMatrix();
    const stoneTone = [0x56615e,0x737a72,0x8b877a,0x5c686b,0x766d61,0x465451];
    bankStones.setMatrixAt(bankStoneIndex, bankDummy.matrix);
    bankStones.setColorAt(bankStoneIndex, new THREE.Color(stoneTone[Math.floor(random()*stoneTone.length)]));
    bankStoneIndex++;
    if (random() < 0.58 && bankMossIndex < 180) {
      bankDummy.position.set(x, terrainHeight(x, z) + size * 0.48, z);
      bankDummy.rotation.set(random() * 0.3, random() * Math.PI, random() * 0.3);
      bankDummy.scale.set(size * 0.85, size * 0.18, size * 0.62);
      bankDummy.updateMatrix();
      bankMoss.setMatrixAt(bankMossIndex++, bankDummy.matrix);
    }
  }
}
bankStones.count = bankStoneIndex;
bankMoss.count = bankMossIndex;
bankStones.castShadow = true;
scene.add(bankStones, bankMoss);

// Broken edge foam and tiny splash beads gather where the current meets stones.
const foamGeo = new THREE.SphereGeometry(1, 6, 4);
const foamMat = new THREE.MeshBasicMaterial({ color: 0xd9eee3, transparent: true, opacity: 0.48 });
const bankFoam = new THREE.InstancedMesh(foamGeo, foamMat, 220);
let foamIndex = 0;
for (let i = 0; i < 110; i++) {
  const t = 0.03 + random() * 0.94;
  const point = streamCurve.getPoint(t);
  const tangent = streamCurve.getTangent(t);
  const side = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
  for (const sign of [-1, 1]) {
    const offset = 4.45 + random() * 0.55;
    const x = point.x + side.x * sign * offset;
    const z = point.z + side.z * sign * offset;
    const size = 0.08 + random() * 0.19;
    bankDummy.position.set(x, terrainHeight(x, z) + 0.51, z);
    bankDummy.rotation.set(0, random() * Math.PI, random() * 0.12);
    bankDummy.scale.set(size * 1.8, 0.035, size * 0.65);
    bankDummy.updateMatrix();
    bankFoam.setMatrixAt(foamIndex++, bankDummy.matrix);
  }
}
bankFoam.count = foamIndex;
scene.add(bankFoam);

// Small fallen leaves drift down the stream, following its bends.
const floatingLeafGeo = new THREE.CircleGeometry(0.13, 6);
const floatingLeafMat = new THREE.MeshBasicMaterial({ color: 0x8c9b48, side: THREE.DoubleSide });
const floatingLeaves = new THREE.InstancedMesh(floatingLeafGeo, floatingLeafMat, 18);
const floatingLeafData = [];
for (let i = 0; i < 18; i++) {
  floatingLeafData.push({ t: random(), side: (random() - 0.5) * 5.2, phase: random() * Math.PI * 2, size: 0.55 + random() * 0.75 });
}
floatingLeaves.count = 18;
scene.add(floatingLeaves);

// Compact jungle cascade: a translucent animated water curtain with a foamy plunge pool.
const cascadeT = 0.365;
const cascadePoint = streamCurve.getPoint(cascadeT);
const cascadeTangent = streamCurve.getTangent(cascadeT);
const cascadeSide = new THREE.Vector3(-cascadeTangent.z, 0, cascadeTangent.x).normalize();
const cascadeBaseY = terrainHeight(cascadePoint.x, cascadePoint.z) + 0.46;
const cascadeWidth = 5.4;
const cascadeHeight = 2.65;
const cascadeGeo = new THREE.PlaneGeometry(cascadeWidth, cascadeHeight, 18, 12);
const cascadeMat = new THREE.ShaderMaterial({
  uniforms: { uTime: { value: 0 } },
  transparent: true, depthWrite: false, side: THREE.DoubleSide,
  vertexShader: `
    uniform float uTime;
    varying vec2 vUv;
    void main() {
      vUv = uv;
      vec3 p = position;
      p.x += sin(uv.y * 18.0 + uTime * 1.8 + uv.x * 7.0) * 0.055
           + sin(uv.y * 31.0 - uTime * 2.7) * 0.018;
      p.z += cos(uv.y * 13.0 - uTime * 1.4 + uv.x * 9.0) * 0.04
           + sin(uv.y * 24.0 + uTime * 2.1) * 0.014;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
    }
  `,
  fragmentShader: `
    uniform float uTime;
    varying vec2 vUv;
    void main() {
      float streak = sin(vUv.x * 95.0 + sin(vUv.y * 16.0 - uTime * 3.0) * 2.2 - uTime * 5.0);
      float fine = sin(vUv.x * 173.0 - uTime * 6.0 + vUv.y * 21.0);
      float turbulence = sin(vUv.x * 38.0 + vUv.y * 29.0 - uTime * 4.2)
                     * cos(vUv.x * 57.0 - vUv.y * 19.0 + uTime * 2.8);
    float flow = 0.58 + 0.19 * streak + 0.11 * fine + 0.12 * turbulence;
      float edge = smoothstep(0.0, 0.12, vUv.x) * (1.0 - smoothstep(0.88, 1.0, vUv.x));
      float fade = smoothstep(0.0, 0.13, vUv.y) * (1.0 - smoothstep(0.82, 1.0, vUv.y));
      float alpha = (0.2 + flow * 0.36) * edge * fade;
    float brightThreads = pow(max(0.0, streak * 0.5 + fine * 0.25 + 0.25), 4.0);
      vec3 color = mix(vec3(0.10, 0.36, 0.42), vec3(0.82, 0.96, 0.94), flow);
    color += vec3(0.24, 0.34, 0.31) * brightThreads;
      gl_FragColor = vec4(color, alpha);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `
});
const cascade = new THREE.Mesh(cascadeGeo, cascadeMat);
cascade.position.set(cascadePoint.x, cascadeBaseY + cascadeHeight * 0.48, cascadePoint.z);
cascade.rotation.y = Math.atan2(cascadeSide.z, cascadeSide.x);
scene.add(cascade);

// Dark boulders frame the falling water and help anchor it into the riverbank.
const cascadeRockGeo = new THREE.DodecahedronGeometry(1, 1);
const cascadeRockMat = new THREE.MeshStandardMaterial({ color: 0x4e6256, roughness: 0.94 });
for (let sideSign of [-1, 1]) {
  for (let i = 0; i < 5; i++) {
    const rock = new THREE.Mesh(cascadeRockGeo, cascadeRockMat);
    const spread = 2.45 + random() * 1.15;
    const x = cascadePoint.x + cascadeSide.x * sideSign * spread + (random() - 0.5) * 0.65;
    const z = cascadePoint.z + cascadeSide.z * sideSign * spread + (random() - 0.5) * 0.65;
    const size = 0.55 + random() * 0.85;
    rock.position.set(x, terrainHeight(x, z) + size * 0.28, z);
    rock.scale.set(size * 1.25, size * 0.78, size);
    rock.rotation.set(random() * 0.5, random() * Math.PI, random() * 0.5);
    rock.castShadow = true;
    rock.receiveShadow = true;
    scene.add(rock);
  }
}

// Plunge-pool foam and rising droplets use instancing to keep draw calls low.
const plungeFoam = new THREE.Mesh(
  new THREE.CircleGeometry(3.1, 48),
  new THREE.MeshBasicMaterial({ color: 0xe0f5ef, transparent: true, opacity: 0.28, depthWrite: false })
);
plungeFoam.rotation.x = -Math.PI / 2;
plungeFoam.position.set(cascadePoint.x, cascadeBaseY + 0.08, cascadePoint.z);
plungeFoam.scale.set(1.45, 0.7, 1);
scene.add(plungeFoam);
const splashGeo = new THREE.SphereGeometry(0.075, 6, 5);
const splashMat = new THREE.MeshBasicMaterial({ color: 0xd9f2ef, transparent: true, opacity: 0.78 });
const splashDrops = new THREE.InstancedMesh(splashGeo, splashMat, 36);
const splashData = [];
for (let i = 0; i < 36; i++) splashData.push({ phase: random(), angle: random() * Math.PI * 2, radius: 0.35 + random() * 2.0 });
scene.add(splashDrops);

// Wind gently moves whole tree silhouettes. The motion is intentionally restrained
// so the forest remains comfortable to view and inexpensive on mobile GPUs.
trees.children.forEach((tree, index) => {
  tree.userData.windPhase = index * 0.61;
  tree.userData.windAmount = 0.012 + (index % 5) * 0.0022;
});

// Visible articulated survival character. Built from reusable Three.js primitives
// so the player is available offline and does not depend on a remote model download.
const playerVisual = new THREE.Group();
playerVisual.name = "SurvivalPlayer";
const characterRoot = new THREE.Group();
playerVisual.add(characterRoot);

// Detailed smooth survival explorer model: layered clothing, facial features,
// articulated limbs, backpack equipment and refined materials.
// Fine procedural fabric grain gives the explorer's clothes a woven PBR surface.
const fabricCanvas = document.createElement("canvas");
fabricCanvas.width = 128; fabricCanvas.height = 128;
const fabricCtx = fabricCanvas.getContext("2d");
fabricCtx.fillStyle = "#858585"; fabricCtx.fillRect(0,0,128,128);
for(let y=0;y<128;y++) for(let x=0;x<128;x++){
  const n=112+Math.floor(random()*42);
  fabricCtx.fillStyle="rgba("+n+","+n+","+n+",0.22)"; fabricCtx.fillRect(x,y,1,1);
}
fabricCtx.strokeStyle="rgba(35,35,35,0.18)";
for(let i=0;i<128;i+=4){fabricCtx.beginPath();fabricCtx.moveTo(i,0);fabricCtx.lineTo(i,128);fabricCtx.stroke();}
const fabricTexture = new THREE.CanvasTexture(fabricCanvas);
fabricTexture.wrapS=fabricTexture.wrapT=THREE.RepeatWrapping;
fabricTexture.repeat.set(2,3); fabricTexture.colorSpace=THREE.SRGBColorSpace;
// High-resolution subtle skin microtexture: fine pores and natural tonal variation.
const skinCanvas=document.createElement("canvas");
skinCanvas.width=256; skinCanvas.height=256;
const skinCtx=skinCanvas.getContext("2d");
const skinPixels=skinCtx.createImageData(256,256);
for(let i=0;i<skinPixels.data.length;i+=4){
  const n=112+Math.floor(random()*32);
  skinPixels.data[i]=n; skinPixels.data[i+1]=n; skinPixels.data[i+2]=n; skinPixels.data[i+3]=255;
}
skinCtx.putImageData(skinPixels,0,0);
for(let i=0;i<900;i++){
  const x=random()*256,y=random()*256,r=0.35+random()*0.85;
  skinCtx.fillStyle="rgba(35,25,18,"+(0.025+random()*0.035)+")";
  skinCtx.beginPath(); skinCtx.arc(x,y,r,0,Math.PI*2); skinCtx.fill();
}
const skinTexture=new THREE.CanvasTexture(skinCanvas);
skinTexture.wrapS=skinTexture.wrapT=THREE.RepeatWrapping;
skinTexture.repeat.set(2,2); skinTexture.colorSpace=THREE.SRGBColorSpace;
const skinMat = new THREE.MeshPhysicalMaterial({color:0xb9825d,map:skinTexture,bumpMap:skinTexture,bumpScale:0.012,roughness:0.76,clearcoat:0.035,clearcoatRoughness:0.88});
const skinLightMat = new THREE.MeshPhysicalMaterial({color:0xc99570,map:skinTexture,bumpMap:skinTexture,bumpScale:0.009,roughness:0.78,clearcoat:0.025});
const shirtMat = new THREE.MeshPhysicalMaterial({color:0x536747,map:fabricTexture,roughness:0.94,bumpMap:fabricTexture,bumpScale:0.018});
const shirtDarkMat = new THREE.MeshStandardMaterial({color:0x354a35,roughness:0.96,map:fabricTexture});
const trouserMat = new THREE.MeshPhysicalMaterial({color:0x393f32,map:fabricTexture,roughness:0.97,bumpMap:fabricTexture,bumpScale:0.022});
const trouserLightMat = new THREE.MeshStandardMaterial({color:0x515744,roughness:0.96,map:fabricTexture});
const bootMat = new THREE.MeshStandardMaterial({color:0x211f19,roughness:0.88});
const bootTrimMat = new THREE.MeshStandardMaterial({color:0x756345,roughness:0.82});
const hairMat = new THREE.MeshStandardMaterial({color:0x211b16,roughness:0.92});
const packMat = new THREE.MeshStandardMaterial({color:0x4a5031,roughness:0.96});
const packDarkMat = new THREE.MeshStandardMaterial({color:0x293729,roughness:0.96});
const detailMat = new THREE.MeshStandardMaterial({color:0x9b895e,roughness:0.76,metalness:0.12});
const eyeMat = new THREE.MeshStandardMaterial({color:0x171a16,roughness:0.42});
const eyeWhiteMat = new THREE.MeshStandardMaterial({color:0xded9c8,roughness:0.6});
const seamMat = new THREE.MeshStandardMaterial({color:0x263529,roughness:0.95});
function characterPart(parent,geometry,material,position,scale){
  const mesh=new THREE.Mesh(geometry,material);
  mesh.position.set(position[0],position[1],position[2]);
  if(scale) mesh.scale.set(scale[0],scale[1],scale[2]);
  mesh.castShadow=true; mesh.receiveShadow=true; parent.add(mesh); return mesh;
}
function characterCapsule(parent,material,position,radius,length,scale=[1,1,1]){
  const geometry=new THREE.CapsuleGeometry(radius,length,20,48);
  geometry.computeVertexNormals();
  return characterPart(parent,geometry,material,position,scale);
}
function characterSphere(parent,material,position,scale){
  const geometry=new THREE.SphereGeometry(1,64,48);
  geometry.computeVertexNormals();
  return characterPart(parent,geometry,material,position,scale);
}

// Torso and layered field clothing.
characterCapsule(characterRoot,shirtMat,[0,1.19,0],0.245,0.48,[1,1.04,0.78]);
characterSphere(characterRoot,shirtDarkMat,[0,1.015,0],[0.245,0.12,0.19]);
characterSphere(characterRoot,shirtMat,[0,1.42,-0.005],[0.245,0.12,0.19]);
characterPart(characterRoot,new THREE.BoxGeometry(0.16,0.16,0.055),shirtDarkMat,[0,1.43,-0.183]);
characterPart(characterRoot,new THREE.BoxGeometry(0.035,0.22,0.018),detailMat,[0,1.22,-0.194]);
for(let side of [-1,1]){
  characterPart(characterRoot,new THREE.BoxGeometry(0.075,0.045,0.018),detailMat,[side*0.055,1.31,-0.205]);
  characterPart(characterRoot,new THREE.BoxGeometry(0.105,0.15,0.035),shirtDarkMat,[side*0.205,1.12,-0.015]);
  characterPart(characterRoot,new THREE.BoxGeometry(0.07,0.07,0.025),detailMat,[side*0.205,1.12,-0.037]);
}
// Rounded shoulder shaping, collar layers and tailored cloth details.
for(const side of [-1,1]){
  characterSphere(characterRoot,shirtMat,[side*0.225,1.385,-0.005],[0.125,0.135,0.145]);
  const sleeveBand=characterPart(characterRoot,new THREE.TorusGeometry(0.078,0.012,10,28),detailMat,[side*0.265,1.075,-0.005]);
  sleeveBand.rotation.x=Math.PI/2;
  characterPart(characterRoot,new THREE.BoxGeometry(0.018,0.24,0.012),seamMat,[side*0.205,1.19,-0.205]);
}
characterSphere(characterRoot,shirtDarkMat,[0,1.455,-0.115],[0.13,0.055,0.095]);
characterPart(characterRoot,new THREE.BoxGeometry(0.11,0.018,0.014),detailMat,[0,1.445,-0.207]);
// Neck and natural-shaped head.
characterCapsule(characterRoot,skinMat,[0,1.49,-0.005],0.085,0.12,[0.9,1,0.9]);
characterSphere(characterRoot,skinMat,[0,1.665,-0.025],[0.205,0.255,0.185]);
characterSphere(characterRoot,skinLightMat,[0,1.615,-0.176],[0.145,0.105,0.045]);
// Hair cap and separate swept locks create a less toy-like silhouette.
characterSphere(characterRoot,hairMat,[0,1.835,-0.012],[0.213,0.135,0.194]);
characterSphere(characterRoot,hairMat,[-0.145,1.78,-0.045],[0.075,0.115,0.105]);
characterSphere(characterRoot,hairMat,[0.14,1.79,-0.035],[0.075,0.105,0.105]);
characterSphere(characterRoot,hairMat,[0,1.89,0.055],[0.16,0.075,0.15]);
// Ears, eyes, brows, nose and mouth face the character's forward (-Z) direction.
for(const side of [-1,1]){
  characterSphere(characterRoot,skinMat,[side*0.202,1.66,-0.005],[0.045,0.065,0.045]);
  characterSphere(characterRoot,eyeWhiteMat,[side*0.079,1.687,-0.193],[0.043,0.027,0.018]);
  characterSphere(characterRoot,eyeMat,[side*0.079,1.687,-0.209],[0.019,0.022,0.012]);
  characterPart(characterRoot,new THREE.BoxGeometry(0.075,0.018,0.022),hairMat,[side*0.079,1.729,-0.192]);
  characterSphere(characterRoot,skinLightMat,[side*0.078,1.642,-0.188],[0.052,0.025,0.018]);
}
characterSphere(characterRoot,skinLightMat,[0,1.645,-0.219],[0.035,0.048,0.04]);
characterPart(characterRoot,new THREE.BoxGeometry(0.075,0.012,0.012),hairMat,[0,1.565,-0.203]);
// Refined face: layered eyelids, irises, pupils, catchlights, nose bridge and shaped lips.
for(const side of [-1,1]){
  characterSphere(characterRoot,skinLightMat,[side*0.079,1.687,-0.207],[0.031,0.021,0.012]);
  characterSphere(characterRoot,new THREE.MeshStandardMaterial({color:0x76543b,roughness:0.38}),[side*0.079,1.687,-0.219],[0.014,0.017,0.008]);
  characterSphere(characterRoot,eyeMat,[side*0.079,1.687,-0.226],[0.007,0.011,0.005]);
  characterSphere(characterRoot,eyeWhiteMat,[side*0.074,1.694,-0.231],[0.0045,0.005,0.003]);
  characterSphere(characterRoot,skinMat,[side*0.078,1.712,-0.197],[0.049,0.014,0.018]);
  characterSphere(characterRoot,skinMat,[side*0.105,1.60,-0.176],[0.052,0.035,0.025]);
}
characterCapsule(characterRoot,skinLightMat,[0,1.665,-0.197],0.018,0.075,[0.72,1.0,0.7]);
characterSphere(characterRoot,skinMat,[0,1.638,-0.226],[0.037,0.025,0.026]);
for(const side of [-1,1]){
  characterSphere(characterRoot,skinMat,[side*0.018,1.634,-0.246],[0.012,0.008,0.006]);
}
characterSphere(characterRoot,skinLightMat,[0,1.574,-0.209],[0.055,0.018,0.012]);
characterPart(characterRoot,new THREE.BoxGeometry(0.075,0.009,0.009),seamMat,[0,1.572,-0.22]);
characterSphere(characterRoot,skinMat,[0,1.552,-0.198],[0.058,0.018,0.018]);
// Subtle cheek and jaw shaping softens the transition from face to neck.
for(const side of [-1,1]){
  characterSphere(characterRoot,skinLightMat,[side*0.135,1.605,-0.145],[0.048,0.052,0.038]);
  characterSphere(characterRoot,skinMat,[side*0.105,1.565,-0.135],[0.052,0.043,0.042]);
}
// More natural chest, ribcage and abdomen silhouette beneath layered field clothing.
characterSphere(characterRoot,shirtMat,[-0.105,1.285,-0.132],[0.105,0.155,0.072]);
characterSphere(characterRoot,shirtMat,[0.105,1.285,-0.132],[0.105,0.155,0.072]);
characterSphere(characterRoot,shirtDarkMat,[0,1.115,-0.142],[0.155,0.105,0.058]);
characterSphere(characterRoot,shirtMat,[0,1.055,-0.135],[0.155,0.085,0.058]);
characterPart(characterRoot,new THREE.BoxGeometry(0.012,0.18,0.012),seamMat,[0,1.23,-0.199]);
// Tailored chest panels, pocket flaps, stitching and subtle abdomen form under the shirt.
characterSphere(characterRoot,shirtMat,[0,1.285,-0.145],[0.17,0.19,0.055]);
for(const side of [-1,1]){
  characterPart(characterRoot,new THREE.BoxGeometry(0.105,0.095,0.025),shirtDarkMat,[side*0.135,1.29,-0.183]);
  characterPart(characterRoot,new THREE.BoxGeometry(0.112,0.018,0.028),detailMat,[side*0.135,1.345,-0.195]);
  characterPart(characterRoot,new THREE.BoxGeometry(0.008,0.07,0.009),seamMat,[side*0.135,1.285,-0.202]);
  characterSphere(characterRoot,shirtDarkMat,[side*0.07,1.12,-0.155],[0.075,0.075,0.045]);
}
for(let stitch=0;stitch<5;stitch++){
  characterPart(characterRoot,new THREE.BoxGeometry(0.012,0.006,0.006),detailMat,[-0.035+stitch*0.018,1.39,-0.207]);
}
characterPart(characterRoot,new THREE.BoxGeometry(0.018,0.26,0.012),seamMat,[0,1.245,-0.201]);
// Backpack, padded straps, pockets and buckles.
characterPart(characterRoot,new THREE.BoxGeometry(0.36,0.47,0.19),packMat,[0,1.29,0.205]);
characterSphere(characterRoot,packDarkMat,[0,1.48,0.205],[0.19,0.16,0.105]);
characterPart(characterRoot,new THREE.BoxGeometry(0.29,0.18,0.12),packDarkMat,[0,1.08,0.22]);
characterPart(characterRoot,new THREE.BoxGeometry(0.24,0.12,0.045),packMat,[0,1.25,0.31]);
for(const side of [-1,1]){
  const strap=characterPart(characterRoot,new THREE.BoxGeometry(0.055,0.43,0.035),packDarkMat,[side*0.185,1.28,-0.105]);
  strap.rotation.z=side*-0.12;
  characterPart(characterRoot,new THREE.BoxGeometry(0.065,0.045,0.025),detailMat,[side*0.185,1.18,-0.13]);
}
characterPart(characterRoot,new THREE.BoxGeometry(0.13,0.035,0.025),detailMat,[0,1.28,0.345]);

const armPivots=[];
const forearmPivots=[];
const handFingerGroups=[];
for(const side of [-1,1]){
  const arm=new THREE.Group();
  arm.position.set(side*0.265,1.385,-0.005); characterRoot.add(arm);
  characterCapsule(arm,shirtMat,[0,-0.205,0],0.09,0.31,[1,1,0.98]);
  characterSphere(arm,shirtDarkMat,[0,-0.36,0],[0.092,0.065,0.09]);
  const forearm=new THREE.Group(); forearm.position.set(0,-0.37,0); arm.add(forearm);
  forearmPivots.push(forearm);
  characterCapsule(forearm,skinMat,[0,-0.12,-0.005],0.067,0.18,[1,1,0.92]);
  characterSphere(forearm,skinLightMat,[0,-0.245,-0.012],[0.072,0.07,0.065]);
  for(let finger=0;finger<4;finger++){
    characterCapsule(forearm,skinMat,[-0.045+finger*0.03,-0.29,-0.026],0.012,0.045);
  }
  // Anatomical hand silhouette: palm, four articulated fingers, knuckles and a separate thumb.
  characterSphere(forearm,skinMat,[0,-0.265,-0.018],[0.075,0.067,0.047]);
  for(let finger=0;finger<4;finger++){
    const fx=-0.045+finger*0.03;
    characterSphere(forearm,skinLightMat,[fx,-0.294,-0.038],[0.013,0.018,0.012]);
    characterSphere(forearm,skinMat,[fx,-0.318,-0.037],[0.010,0.014,0.010]);
    // Fine finger crease and nail details improve the hand silhouette at close range.
    characterPart(forearm,new THREE.BoxGeometry(0.012,0.003,0.003),seamMat,[fx,-0.307,-0.050]);
    characterSphere(forearm,skinLightMat,[fx,-0.329,-0.043],[0.006,0.004,0.003]);
  }
  const thumb=characterCapsule(forearm,skinMat,[side*0.075,-0.265,-0.02],0.018,0.065);
  thumb.rotation.z=side*0.72;
  characterSphere(forearm,skinLightMat,[side*0.087,-0.286,-0.035],[0.017,0.018,0.014]);
  armPivots.push(arm);
  handFingerGroups.push(forearm);
  const leg=new THREE.Group(); leg.position.set(side*0.13,0.86,0); characterRoot.add(leg);
  characterCapsule(leg,trouserMat,[0,-0.22,0],0.12,0.34,[1,1.02,0.98]);
  characterSphere(leg,trouserLightMat,[0,-0.43,-0.006],[0.105,0.12,0.105]);
  characterCapsule(leg,trouserMat,[0,-0.55,0],0.09,0.25,[1,1,1.02]);
  characterPart(leg,new THREE.BoxGeometry(0.19,0.045,0.19),seamMat,[0,-0.68,-0.015]);
  characterPart(leg,new THREE.BoxGeometry(0.18,0.16,0.29),bootMat,[0,-0.755,-0.055]);
  characterPart(leg,new THREE.BoxGeometry(0.185,0.045,0.30),bootTrimMat,[0,-0.842,-0.065]);
  for(let lace=0;lace<3;lace++){
    characterPart(leg,new THREE.BoxGeometry(0.09,0.012,0.012),detailMat,[0,-0.70-lace*0.025,-0.205]);
  }
  // Refined boots: rounded toe caps, raised ankle collars, tread blocks and side panels.
  characterSphere(leg,bootMat,[0,-0.775,-0.19],[0.091,0.072,0.115]);
  characterPart(leg,new THREE.BoxGeometry(0.19,0.045,0.31),seamMat,[0,-0.86,-0.065]);
  characterPart(leg,new THREE.BoxGeometry(0.035,0.12,0.20),bootTrimMat,[side*0.092,-0.765,-0.07]);
  for(let tread=0;tread<4;tread++){
    characterPart(leg,new THREE.BoxGeometry(0.035,0.012,0.045),bootTrimMat,[-0.055+tread*0.037,-0.889,-0.17]);
  }
  characterSphere(leg,trouserLightMat,[0,-0.555,-0.075],[0.095,0.065,0.025]);
  leg.userData.side=side;
  if(!playerVisual.userData.legs) playerVisual.userData.legs=[];
  playerVisual.userData.legs.push(leg);
}
characterPart(characterRoot,new THREE.BoxGeometry(0.43,0.075,0.30),shirtDarkMat,[0,0.91,0]);
characterPart(characterRoot,new THREE.BoxGeometry(0.18,0.055,0.12),detailMat,[0,0.91,-0.02]);
// A compact, purely visual survival flashlight sits in the character's right hand.
const flashlight = new THREE.Group();
flashlight.position.set(0.015,-0.64,-0.02);
flashlight.rotation.x = -0.12;
armPivots[1].add(flashlight);
const flashlightBodyMat = new THREE.MeshStandardMaterial({color:0x303a35,metalness:0.62,roughness:0.38});
const flashlightLensMat = new THREE.MeshStandardMaterial({color:0xc8e6bd,emissive:0x789d62,emissiveIntensity:0.2});
characterPart(flashlight,new THREE.CylinderGeometry(0.035,0.045,0.2,12),flashlightBodyMat,[0,0,-0.055]);
const flashlightHead = characterPart(flashlight,new THREE.CylinderGeometry(0.052,0.038,0.055,12),detailMat,[0,0.0,-0.17]);
flashlightHead.rotation.x = Math.PI/2;
const flashlightLens = characterPart(flashlight,new THREE.CircleGeometry(0.037,12),flashlightLensMat,[0,0,-0.202]);
flashlightLens.rotation.x = 0;
const flashlightBeam = new THREE.Mesh(
  new THREE.ConeGeometry(0.72,5.2,20,1,true),
  new THREE.MeshBasicMaterial({color:0xd9edc2,transparent:true,opacity:0.10,depthWrite:false,side:THREE.DoubleSide})
);
flashlightBeam.rotation.x = -Math.PI/2;
flashlightBeam.position.set(0,-0.02,-2.75);
flashlight.add(flashlightBeam);
flashlight.visible = false;
const flashlightGlow = new THREE.PointLight(0xd9edc2,0,7,2);
flashlightGlow.position.set(0,0,-0.22);
flashlight.add(flashlightGlow);
scene.add(playerVisual);

// A small procedural flock circles high above the canopy; lightweight meshes keep it mobile-friendly.
const canopyFlock = new THREE.Group();
const flockBirds = [];
const birdBodyMat = new THREE.MeshStandardMaterial({color:0x26352d,roughness:0.88});
const birdWingMat = new THREE.MeshStandardMaterial({color:0x35483a,roughness:0.9,side:THREE.DoubleSide});
for(let i=0;i<7;i++){
  const bird=new THREE.Group();
  const body=new THREE.Mesh(new THREE.SphereGeometry(0.075,8,6),birdBodyMat);
  body.scale.set(0.72,0.62,1.8); bird.add(body);
  const leftWing=new THREE.Mesh(new THREE.BoxGeometry(0.28,0.018,0.11),birdWingMat);
  leftWing.position.x=-0.13; leftWing.rotation.z=0.12; bird.add(leftWing);
  const rightWing=new THREE.Mesh(new THREE.BoxGeometry(0.28,0.018,0.11),birdWingMat);
  rightWing.position.x=0.13; rightWing.rotation.z=-0.12; bird.add(rightWing);
  canopyFlock.add(bird);
  flockBirds.push({bird,leftWing,rightWing,phase:i*0.9,radius:15+(i%3)*3,height:10+(i%4)*1.2,speed:0.055+(i%3)*0.009});
}
scene.add(canopyFlock);

// Colourful canopy birds: small parrots and toucans fly in a second, lower flock.
const tropicalBirds = [];
const tropicalBirdMats = [
  new THREE.MeshStandardMaterial({ color: 0x16a66a, roughness: 0.72 }),
  new THREE.MeshStandardMaterial({ color: 0xe34b2f, roughness: 0.72 }),
  new THREE.MeshStandardMaterial({ color: 0x2379c9, roughness: 0.72 }),
  new THREE.MeshStandardMaterial({ color: 0xf0b52f, roughness: 0.72 })
];
const tropicalWingMat = new THREE.MeshStandardMaterial({ color: 0x176d50, roughness: 0.78, side: THREE.DoubleSide });
const toucanBeakMat = new THREE.MeshStandardMaterial({ color: 0xf0a52b, roughness: 0.55 });
for (let i = 0; i < 5; i++) {
  const bird = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 7), tropicalBirdMats[i % tropicalBirdMats.length]);
  body.scale.set(0.82, 0.9, 1.45);
  bird.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.105, 9, 7), tropicalBirdMats[i % tropicalBirdMats.length]);
  head.position.set(0, 0.12, -0.16);
  bird.add(head);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(i % 2 ? 0.07 : 0.045, i % 2 ? 0.22 : 0.12, 7), toucanBeakMat);
  beak.rotation.x = -Math.PI / 2;
  beak.position.set(0, 0.08, -0.31);
  bird.add(beak);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.34, 6), tropicalWingMat);
  tail.rotation.x = Math.PI / 2;
  tail.position.set(0, -0.015, 0.29);
  bird.add(tail);
  const wings = [];
  for (const side of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.SphereGeometry(0.19, 8, 5), tropicalWingMat);
    wing.scale.set(1.0, 0.10, 0.55);
    wing.position.set(side * 0.14, 0.015, 0.01);
    bird.add(wing);
    wings.push({ wing, side });
  }
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 5), monkeyDarkMat);
    eye.position.set(side * 0.075, 0.15, -0.235);
    bird.add(eye);
  }
  scene.add(bird);
  tropicalBirds.push({ bird, wings, phase: i * 1.24, radius: 8.5 + (i % 3) * 2.1, height: 6.2 + (i % 3) * 0.8, speed: 0.12 + (i % 2) * 0.025 });
}

// Ground-dwelling jungle snakes: smooth segmented bodies follow a slow S-curve.
const jungleSnakes = [];
const snakeBodyMat = new THREE.MeshStandardMaterial({ color: 0x45633a, roughness: 0.86 });
const snakeBellyMat = new THREE.MeshStandardMaterial({ color: 0xb4a16b, roughness: 0.92 });
const snakeMarkMat = new THREE.MeshStandardMaterial({ color: 0x263b29, roughness: 0.9 });
const snakeSegmentGeo = new THREE.SphereGeometry(0.105, 8, 6);
for (let i = 0; i < 3; i++) {
  const snake = new THREE.Group();
  const segments = [];
  for (let j = 0; j < 17; j++) {
    const segment = new THREE.Mesh(snakeSegmentGeo, j % 3 === 0 ? snakeMarkMat : snakeBodyMat);
    const taper = 1 - (j / 17) * 0.66;
    segment.scale.set(0.82 * taper, 0.62 * taper, 1.55);
    snake.add(segment);
    segments.push(segment);
  }
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 7), snakeBodyMat);
  head.scale.set(0.92, 0.68, 1.28);
  snake.add(head);
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), snakeBellyMat);
  belly.scale.set(0.82, 0.24, 1.0);
  snake.add(belly);
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 5), snakeBellyMat);
    eye.position.set(side * 0.095, 0.055, -0.10);
    head.add(eye);
  }
  scene.add(snake);
  jungleSnakes.push({ snake, segments, head, belly, phase: i * 2.2, radius: 7 + i * 4, speed: 0.12 + i * 0.025 });
}

// Colourful butterflies flutter through nearby clearings. Each insect uses
// only a few low-poly meshes and shares materials to stay friendly to mobile GPUs.
const jungleButterflies = [];
const butterflyBodyMat = new THREE.MeshStandardMaterial({ color: 0x29251d, roughness: 0.82 });
const butterflyWingMats = [
  new THREE.MeshStandardMaterial({ color: 0xf2a33b, roughness: 0.72, side: THREE.DoubleSide, emissive: 0x241000 }),
  new THREE.MeshStandardMaterial({ color: 0x54c9c0, roughness: 0.72, side: THREE.DoubleSide, emissive: 0x08201e }),
  new THREE.MeshStandardMaterial({ color: 0xb68adf, roughness: 0.72, side: THREE.DoubleSide, emissive: 0x170d24 }),
  new THREE.MeshStandardMaterial({ color: 0xe8799b, roughness: 0.72, side: THREE.DoubleSide, emissive: 0x260b13 })
];
const butterflyBodyGeo = new THREE.CapsuleGeometry(0.025, 0.13, 3, 5);
const butterflyWingGeo = new THREE.SphereGeometry(1, 8, 6);
for (let i = 0; i < 9; i++) {
  const butterfly = new THREE.Group();
  const body = new THREE.Mesh(butterflyBodyGeo, butterflyBodyMat);
  body.rotation.x = Math.PI / 2;
  butterfly.add(body);
  const wingMat = butterflyWingMats[i % butterflyWingMats.length];
  const leftPivot = new THREE.Group();
  const rightPivot = new THREE.Group();
  leftPivot.position.x = -0.025;
  rightPivot.position.x = 0.025;
  const leftWing = new THREE.Mesh(butterflyWingGeo, wingMat);
  leftWing.scale.set(0.17, 0.012, 0.12);
  leftWing.position.x = -0.13;
  const rightWing = new THREE.Mesh(butterflyWingGeo, wingMat);
  rightWing.scale.set(0.17, 0.012, 0.12);
  rightWing.position.x = 0.13;
  leftPivot.add(leftWing);
  rightPivot.add(rightWing);
  butterfly.add(leftPivot, rightPivot);
  scene.add(butterfly);
  jungleButterflies.push({
    butterfly, leftPivot, rightPivot,
    phase: i * 1.73,
    radius: 5.5 + (i % 4) * 1.7,
    height: 1.35 + (i % 3) * 0.62,
    speed: 0.24 + (i % 3) * 0.035
  });
}

// Quiet forest deer: simple articulated procedural meshes with gentle roaming and grazing.
const forestDeer = [];
const deerCoat = new THREE.MeshStandardMaterial({color:0x98613a,roughness:0.94});
const deerLight = new THREE.MeshStandardMaterial({color:0xd2b18a,roughness:0.98});
const deerDark = new THREE.MeshStandardMaterial({color:0x39291f,roughness:0.9});
const deerGeo = {
  body:new THREE.SphereGeometry(0.52,12,9),
  neck:new THREE.CylinderGeometry(0.17,0.24,0.66,9),
  head:new THREE.SphereGeometry(0.22,10,8),
  ear:new THREE.ConeGeometry(0.075,0.25,6),
  leg:new THREE.CylinderGeometry(0.055,0.07,0.62,7),
  hoof:new THREE.CylinderGeometry(0.075,0.085,0.12,6),
  tail:new THREE.ConeGeometry(0.09,0.28,6)
};
for(let i=0;i<3;i++){
  const deer=new THREE.Group();
  const torso=new THREE.Mesh(deerGeo.body,deerCoat);
  torso.scale.set(0.82,0.88,1.48); torso.position.y=1.02; deer.add(torso);
  const belly=new THREE.Mesh(new THREE.SphereGeometry(0.37,10,7),deerLight);
  belly.scale.set(0.78,0.42,1.12); belly.position.set(0,0.78,0.03); deer.add(belly);
  const neck=new THREE.Mesh(deerGeo.neck,deerCoat);
  neck.position.set(0,1.38,-0.48); neck.rotation.x=-0.34; deer.add(neck);
  const headPivot=new THREE.Group(); headPivot.position.set(0,1.66,-0.72); deer.add(headPivot);
  const head=new THREE.Mesh(deerGeo.head,deerCoat); head.scale.set(0.9,0.9,1.25); head.position.z=-0.12; headPivot.add(head);
  const muzzle=new THREE.Mesh(new THREE.SphereGeometry(0.12,8,6),deerLight);
  muzzle.scale.set(0.9,0.72,1.2); muzzle.position.set(0,-0.08,-0.31); headPivot.add(muzzle);
  for(const side of [-1,1]){
    const ear=new THREE.Mesh(deerGeo.ear,deerCoat);
    ear.position.set(side*0.17,0.13,-0.03); ear.rotation.z=side*0.45; headPivot.add(ear);
    const eye=new THREE.Mesh(new THREE.SphereGeometry(0.035,8,6),deerDark);
    eye.position.set(side*0.19,0.015,-0.20); headPivot.add(eye);
  }
  const tail=new THREE.Mesh(deerGeo.tail,deerLight);
  tail.position.set(0,1.13,0.72); tail.rotation.x=Math.PI/2; deer.add(tail);
  const legs=[];
  for(const x of [-0.27,0.27]) for(const z of [-0.43,0.43]){
    const pivot=new THREE.Group(); pivot.position.set(x,0.82,z); deer.add(pivot);
    const leg=new THREE.Mesh(deerGeo.leg,deerCoat); leg.position.y=-0.31; pivot.add(leg);
    const hoof=new THREE.Mesh(deerGeo.hoof,deerDark); hoof.position.set(0,-0.62,-0.015); pivot.add(hoof);
    legs.push(pivot);
  }
  deer.scale.setScalar(i===0?1:0.88+(i*0.04));
  scene.add(deer);
  forestDeer.push({deer,headPivot,tail,legs,phase:i*2.1,radius:11+i*5,pace:0.13+i*0.025});
}

const player = { x:0, z:8, yaw:0, pitch:0, speed:0 };

// Dynamic weather: clear skies, tropical rain and a stronger monsoon squall.
// The rain is a single GPU point layer; forest geometry and vegetation counts stay unchanged.
const weatherButton = document.querySelector("#weatherButton");
const soundButton = document.querySelector("#soundButton");
let jungleAudio = null;
let soundEnabled = false;
let soundWeatherGain = null;
let soundBirdAt = 0;
function makeJungleSoundscape() {
  const AudioCtor = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtor) {
    hint.textContent = "AUDIO NOT SUPPORTED ON THIS DEVICE";
    hintResetToken++;
    return false;
  }
  const ctx = new AudioCtor();
  const master = ctx.createGain();
  master.gain.value = 0.0001;
  master.connect(ctx.destination);

  // Soft filtered noise creates distant river and foliage ambience without audio files.
  const noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const noiseData = noiseBuffer.getChannelData(0);
  for (let i = 0; i < noiseData.length; i++) noiseData[i] = (Math.random() * 2 - 1) * 0.32;
  const noise = ctx.createBufferSource();
  noise.buffer = noiseBuffer;
  noise.loop = true;
  const riverFilter = ctx.createBiquadFilter();
  riverFilter.type = "lowpass";
  riverFilter.frequency.value = 520;
  const riverGain = ctx.createGain();
  riverGain.gain.value = 0.12;
  noise.connect(riverFilter).connect(riverGain).connect(master);
  noise.start();

  const windFilter = ctx.createBiquadFilter();
  windFilter.type = "bandpass";
  windFilter.frequency.value = 340;
  windFilter.Q.value = 0.45;
  const windGain = ctx.createGain();
  windGain.gain.value = 0.035;
  const windNoise = ctx.createBufferSource();
  windNoise.buffer = noiseBuffer;
  windNoise.loop = true;
  windNoise.connect(windFilter).connect(windGain).connect(master);
  windNoise.start();

  const insect = ctx.createOscillator();
  insect.type = "sine";
  insect.frequency.value = 2850;
  const insectPulse = ctx.createGain();
  insectPulse.gain.value = 0.008;
  insect.connect(insectPulse).connect(master);
  insect.start();

  const weatherGain = ctx.createGain();
  weatherGain.gain.value = 0.0;
  const rainFilter = ctx.createBiquadFilter();
  rainFilter.type = "highpass";
  rainFilter.frequency.value = 900;
  const rainNoise = ctx.createBufferSource();
  rainNoise.buffer = noiseBuffer;
  rainNoise.loop = true;
  rainNoise.connect(rainFilter).connect(weatherGain).connect(master);
  rainNoise.start();

  jungleAudio = { ctx, master, windGain, riverGain, insectPulse, weatherGain };
  soundWeatherGain = weatherGain;
  return true;
}
function toggleJungleSound() {
  if (!jungleAudio && !makeJungleSoundscape()) return;
  soundEnabled = !soundEnabled;
  const { ctx, master } = jungleAudio;
  if (soundEnabled) ctx.resume();
  master.gain.cancelScheduledValues(ctx.currentTime);
  master.gain.setTargetAtTime(soundEnabled ? 0.72 : 0.0001, ctx.currentTime, 0.35);
  soundButton.textContent = soundEnabled ? "SOUND: ON" : "SOUND: OFF";
  soundButton.setAttribute("aria-pressed", String(soundEnabled));
  soundButton.classList.toggle("active", soundEnabled);
}
soundButton?.addEventListener("click", toggleJungleSound);
function updateJungleAudio(elapsed) {
  if (!soundEnabled || !jungleAudio) return;
  const { ctx, windGain, riverGain, insectPulse, weatherGain } = jungleAudio;
  const now = ctx.currentTime;
  const storm = weatherModeIndex === 2;
  const rain = weatherModeIndex === 1;
  windGain.gain.setTargetAtTime(storm ? 0.09 : rain ? 0.055 : 0.035, now, 0.8);
  riverGain.gain.setTargetAtTime(storm ? 0.16 : 0.12, now, 0.8);
  insectPulse.gain.setTargetAtTime(storm ? 0.002 : 0.008, now, 1.2);
  weatherGain.gain.setTargetAtTime(storm ? 0.16 : rain ? 0.085 : 0.0, now, 0.8);

  // Short, quiet synthetic bird calls are spaced out to avoid constant repetition.
  if (elapsed > soundBirdAt) {
    soundBirdAt = elapsed + 5.5 + Math.random() * 7.0;
    const osc = ctx.createOscillator();
    const tone = ctx.createGain();
    osc.type = "sine";
    const start = now;
    const base = 1350 + Math.random() * 650;
    osc.frequency.setValueAtTime(base, start);
    osc.frequency.exponentialRampToValueAtTime(base * (1.25 + Math.random() * 0.25), start + 0.11);
    osc.frequency.exponentialRampToValueAtTime(base * 0.82, start + 0.24);
    tone.gain.setValueAtTime(0.0001, start);
    tone.gain.exponentialRampToValueAtTime(0.035, start + 0.035);
    tone.gain.exponentialRampToValueAtTime(0.0001, start + 0.28);
    osc.connect(tone).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.3);
  }
}

// Distant procedural lightning: lightweight line geometry and a brief scene-wide flash.
const lightningMaterial = new THREE.LineBasicMaterial({
  color: 0xd8edff, transparent: true, opacity: 0.0, depthWrite: false
});
const lightningPoints = [
  new THREE.Vector3(0, 34, 0), new THREE.Vector3(-1.2, 29, 0.4),
  new THREE.Vector3(-0.3, 25, 0.8), new THREE.Vector3(-2.0, 20, 1.1),
  new THREE.Vector3(-1.5, 15, 1.4), new THREE.Vector3(-3.2, 10, 1.8),
  new THREE.Vector3(-1.5, 25, 0.8), new THREE.Vector3(1.3, 21, 1.0),
  new THREE.Vector3(1.0, 18, 1.4)
];
const lightningGeometry = new THREE.BufferGeometry().setFromPoints(lightningPoints);
const lightningBolt = new THREE.LineSegments(lightningGeometry, lightningMaterial);
lightningBolt.visible = false;
lightningBolt.frustumCulled = false;
scene.add(lightningBolt);
const lightningFlash = new THREE.PointLight(0xc9e5ff, 0, 95, 1.6);
scene.add(lightningFlash);
let nextLightningAt = 7;
let lightningFlashEnd = 0;
let nextThunderAt = 0;
let lightningStrikeX = 0;
let lightningStrikeZ = 0;
function triggerThunder() {
  if (!soundEnabled || !jungleAudio) return;
  const { ctx, master } = jungleAudio;
  const now = ctx.currentTime;
  const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 2.4), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) {
    const fade = Math.pow(1 - i / data.length, 2.2);
    data[i] = (Math.random() * 2 - 1) * fade * 0.7;
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const low = ctx.createBiquadFilter();
  low.type = "lowpass";
  low.frequency.value = 125;
  const rumble = ctx.createGain();
  rumble.gain.setValueAtTime(0.0001, now);
  rumble.gain.exponentialRampToValueAtTime(0.22, now + 0.12);
  rumble.gain.exponentialRampToValueAtTime(0.0001, now + 2.3);
  source.connect(low).connect(rumble).connect(master);
  source.start(now);
}
function updateLightning(elapsed) {
  if (weatherModeIndex !== 2) {
    lightningBolt.visible = false;
    lightningMaterial.opacity = 0;
    lightningFlash.intensity = 0;
    return;
  }
  if (elapsed >= nextLightningAt) {
    nextLightningAt = elapsed + 5.5 + Math.random() * 9.5;
    lightningFlashEnd = elapsed + 0.16 + Math.random() * 0.09;
    lightningStrikeX = player.x + (Math.random() - 0.5) * 65;
    lightningStrikeZ = player.z - 42 - Math.random() * 32;
    lightningBolt.position.set(lightningStrikeX, terrainHeight(lightningStrikeX, lightningStrikeZ), lightningStrikeZ);
    lightningBolt.rotation.y = Math.random() * 0.5 - 0.25;
    lightningBolt.visible = true;
    lightningMaterial.opacity = 0.95;
    lightningFlash.position.set(lightningStrikeX, 20, lightningStrikeZ);
    lightningFlash.intensity = 5.5;
    nextThunderAt = elapsed + 0.65 + Math.random() * 1.1;
  }
  if (lightningBolt.visible && elapsed > lightningFlashEnd) {
    lightningBolt.visible = false;
    lightningMaterial.opacity = 0;
    lightningFlash.intensity = 0;
  }
  if (nextThunderAt > 0 && elapsed >= nextThunderAt) {
    triggerThunder();
    nextThunderAt = 0;
  }
}

const weatherModes = ["CLEAR", "RAIN", "STORM"];
let weatherModeIndex = 0;
let windStrength = 1;
const weatherRainCount = 1900;
const weatherRainPositions = new Float32Array(weatherRainCount * 3);
for (let i = 0; i < weatherRainCount; i++) {
  const a = i * 2.399963;
  const radius = 3 + (i % 31) * 0.48;
  weatherRainPositions[i * 3] = Math.cos(a) * radius;
  weatherRainPositions[i * 3 + 1] = (i % 97) * 0.255;
  weatherRainPositions[i * 3 + 2] = Math.sin(a) * radius;
}
const weatherRainGeometry = new THREE.BufferGeometry();
weatherRainGeometry.setAttribute("position", new THREE.BufferAttribute(weatherRainPositions, 3));
const weatherRainMaterial = new THREE.ShaderMaterial({
  uniforms: { uTime: { value: 0 }, uOpacity: { value: 0 } },
  transparent: true, depthWrite: false, blending: THREE.NormalBlending,
  vertexShader: `
    uniform float uTime;
    uniform float uOpacity;
    varying float vAlpha;
    void main() {
      vec3 p = position;
      p.y = mod(p.y - uTime * 20.0, 25.0) - 1.0;
      p.x += sin(uTime * 0.7 + position.z) * 0.65 - uTime * 0.9;
      p.z += uTime * 1.4;
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      gl_Position = projectionMatrix * mv;
      gl_PointSize = clamp(2.0 * (28.0 / max(1.0, -mv.z)), 1.1, 2.8);
      vAlpha = uOpacity * (0.55 + 0.45 * fract(position.y * 0.37));
    }
  `,
  fragmentShader: `
    varying float vAlpha;
    void main() {
      vec2 p = gl_PointCoord - 0.5;
      float streak = smoothstep(0.48, 0.05, abs(p.x)) * smoothstep(0.5, 0.0, abs(p.y));
      gl_FragColor = vec4(0.68, 0.82, 0.88, streak * vAlpha);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `
});
const weatherRain = new THREE.Points(weatherRainGeometry, weatherRainMaterial);
weatherRain.frustumCulled = false;
weatherRain.visible = false;
scene.add(weatherRain);

// Small expanding rings appear around the player during rain to suggest ground impacts.
const groundSplashCount = 72;
const groundSplashGeo = new THREE.TorusGeometry(0.12, 0.018, 5, 12);
const groundSplashMat = new THREE.MeshBasicMaterial({
  color: 0xb5d5d8, transparent: true, opacity: 0.0, depthWrite: false
});
const groundSplashes = new THREE.InstancedMesh(groundSplashGeo, groundSplashMat, groundSplashCount);
groundSplashes.frustumCulled = false;
const splashDummy = new THREE.Object3D();
const groundSplashData = Array.from({length:groundSplashCount},(_,i)=>({
  angle:i*2.399963, radius:2.5+(i%9)*0.72, phase:(i*0.173)%1
}));
for(let i=0;i<groundSplashCount;i++){
  splashDummy.position.set(0,-100,0); splashDummy.scale.setScalar(0.001);
  splashDummy.updateMatrix(); groundSplashes.setMatrixAt(i,splashDummy.matrix);
}
scene.add(groundSplashes);

// Shallow reflective puddles and secondary ripple rings around the player.
const puddleCount = 26;
const puddleGeometry = new THREE.CircleGeometry(1, 20);
const puddleMaterial = new THREE.MeshPhysicalMaterial({
  color: 0x536d70, roughness: 0.16, metalness: 0.12,
  transparent: true, opacity: 0.0, depthWrite: false,
  clearcoat: 0.72, clearcoatRoughness: 0.12,
  side: THREE.DoubleSide
});
const puddles = new THREE.InstancedMesh(puddleGeometry, puddleMaterial, puddleCount);
puddles.frustumCulled = false;
const puddleData = Array.from({length:puddleCount},(_,i)=>({
  angle:i*2.399963, radius:3.4+(i%7)*0.82,
  width:0.42+(i%4)*0.16, depth:0.28+(i%3)*0.12,
  phase:i*0.71
}));
const puddleDummy = new THREE.Object3D();
for(let i=0;i<puddleCount;i++){
  puddleDummy.position.set(0,-100,0);
  puddleDummy.scale.setScalar(0.001);
  puddleDummy.updateMatrix();
  puddles.setMatrixAt(i,puddleDummy.matrix);
}
scene.add(puddles);
const puddleRippleCount = 18;
const puddleRippleGeometry = new THREE.TorusGeometry(0.12,0.012,4,14);
const puddleRippleMaterial = new THREE.MeshBasicMaterial({
  color:0xb7d8dc,transparent:true,opacity:0,depthWrite:false
});
const puddleRipples = new THREE.InstancedMesh(puddleRippleGeometry,puddleRippleMaterial,puddleRippleCount);
puddleRipples.frustumCulled = false;
for(let i=0;i<puddleRippleCount;i++){
  puddleDummy.position.set(0,-100,0);
  puddleDummy.scale.setScalar(0.001);
  puddleDummy.updateMatrix();
  puddleRipples.setMatrixAt(i,puddleDummy.matrix);
}
scene.add(puddleRipples);
function updatePuddles(elapsed, weatherMode) {
  const wet = weatherMode === "STORM" ? 1 : weatherMode === "RAIN" ? 0.68 : 0;
  puddles.visible = wet > 0.01;
  puddleRipples.visible = wet > 0.01;
  puddleMaterial.opacity = wet * 0.48;
  puddleRippleMaterial.opacity = wet * 0.34;
  for(let i=0;i<puddleCount;i++){
    const item=puddleData[i];
    const angle=item.angle+elapsed*0.018;
    const x=player.x+Math.cos(angle)*item.radius;
    const z=player.z+Math.sin(angle)*item.radius;
    puddleDummy.position.set(x,terrainHeight(x,z)+0.035,z);
    puddleDummy.rotation.set(-Math.PI/2,0,0);
    const shimmer=1+Math.sin(elapsed*2.1+item.phase)*0.035;
    puddleDummy.scale.set(item.width*shimmer,item.depth*shimmer,1);
    puddleDummy.updateMatrix();
    puddles.setMatrixAt(i,puddleDummy.matrix);
  }
  puddles.instanceMatrix.needsUpdate=true;
  for(let i=0;i<puddleRippleCount;i++){
    const item=puddleData[i];
    const phase=(elapsed*0.72+item.phase)%1;
    const angle=item.angle+elapsed*0.018;
    const x=player.x+Math.cos(angle)*(item.radius*0.72);
    const z=player.z+Math.sin(angle)*(item.radius*0.72);
    puddleDummy.position.set(x,terrainHeight(x,z)+0.055,z);
    puddleDummy.rotation.set(-Math.PI/2,0,0);
    const scale=0.18+phase*0.65;
    puddleDummy.scale.set(scale,scale,scale);
    puddleDummy.updateMatrix();
    puddleRipples.setMatrixAt(i,puddleDummy.matrix);
  }
  puddleRipples.instanceMatrix.needsUpdate=true;
}
function cycleWeather(){
  weatherModeIndex=(weatherModeIndex+1)%weatherModes.length;
  const mode=weatherModes[weatherModeIndex];
  weatherRain.visible=mode!=="CLEAR";
  weatherButton.textContent="SKY: "+mode;
  weatherButton.classList.toggle("active",mode!=="CLEAR");
  hint.textContent=mode==="CLEAR"?"WEATHER CLEARED":mode==="RAIN"?"TROPICAL RAIN · WATCH YOUR STEP":"MONSOON SQUALL · STRONG WIND";
  hintResetToken++;
}
weatherButton?.addEventListener("click",cycleWeather);

const keys = {};
addEventListener("keydown",e=>{keys[e.key.toLowerCase()]=true;});
addEventListener("keyup",e=>{keys[e.key.toLowerCase()]=false;});
let joyX=0, joyY=0, running=false;
let diving=false;
let underwaterAir=30;
const diveButton=document.querySelector("#diveButton");
const oxygenVital=document.querySelector("#oxygenVital");
const oxygenFill=document.querySelector("#oxygenFill");
const oxygenValue=document.querySelector("#oxygenValue");
function setDiving(next){
  const dx=(player.x-poolX)/10.44, dz=(player.z-poolZ)/6.84;
  const insidePool=dx*dx+dz*dz<0.72;
  if(next && (!insidePool || jumpHeight>0.18)){
    if(hint){hint.textContent="MOVE INTO THE POOL TO DIVE";hintResetToken++;}
    return;
  }
  diving=next;
  if(diving){underwaterAir=30;}
  diveButton?.classList.toggle("active",diving);
  if(diveButton) diveButton.textContent=diving?"SURFACE":"DIVE";
  if(hint){hint.textContent=diving?"UNDERWATER · EXPLORE THE POOL":"BACK AT THE SURFACE";hintResetToken++;}
}
diveButton?.addEventListener("click",()=>setDiving(!diving));
addEventListener("keydown",e=>{if(e.key.toLowerCase()==="q")setDiving(!diving);});
const joy=document.querySelector("#joystick"), stick=document.querySelector("#stick");
let joyPointer=null;
function setJoy(e){
  const r=joy.getBoundingClientRect();
  const dx=e.clientX-(r.left+r.width/2), dy=e.clientY-(r.top+r.height/2);
  const radius=Math.max(24, Math.min(r.width,r.height)*0.34);
  const distance=Math.hypot(dx,dy);
  const scale=distance>radius ? radius/distance : 1;
  const px=dx*scale, py=dy*scale;
  joyX=px/radius;
  joyY=py/radius;
  stick.style.transform=`translate3d(${px}px,${py}px,0)`;
}
joy.addEventListener("pointerdown",e=>{
  e.preventDefault(); e.stopPropagation();
  if(joyPointer!==null) return;
  joyPointer=e.pointerId;
  joy.setPointerCapture(e.pointerId);
  setJoy(e);
});
joy.addEventListener("pointermove",e=>{
  if(e.pointerId!==joyPointer) return;
  e.preventDefault(); setJoy(e);
});
function resetJoy(){
  joyPointer=null; joyX=0; joyY=0;
  stick.style.transform="translate3d(0,0,0)";
}
joy.addEventListener("pointerup",resetJoy);
joy.addEventListener("pointercancel",resetJoy);
joy.addEventListener("lostpointercapture",resetJoy);

// RUN is hold-to-run. Pointer capture ensures release is detected even if the finger drifts.
const runButton=document.querySelector("#runButton");
runButton.addEventListener("pointerdown",e=>{e.preventDefault();running=true;runButton.setPointerCapture(e.pointerId);});
function stopRunning(){running=false;}
runButton.addEventListener("pointerup",stopRunning);
runButton.addEventListener("pointercancel",stopRunning);
runButton.addEventListener("lostpointercapture",stopRunning);

// Equipment toggle: the flashlight is attached to the character's hand.
let flashlightOn = false;
const gearButton = document.querySelector("#gearButton");
function toggleEquipment() {
  flashlightOn = !flashlightOn;
  flashlight.visible = flashlightOn;
  flashlightGlow.intensity = flashlightOn ? 1.35 : 0;
  gearButton?.classList.toggle("active", flashlightOn);
  if (hint) hint.textContent = flashlightOn ? "FLASHLIGHT EQUIPPED · LIGHT ON" : "FLASHLIGHT STORED";
}
gearButton?.addEventListener("click", toggleEquipment);

// Interact checks proximity to the existing river and gives contextual feedback.
const actionButton = document.querySelector("#actionButton");
let hintResetToken = 0;
function interact() {
  let nearest = Infinity;
  for (let i=0;i<=24;i++) {
    const p = streamCurve.getPoint(i/24);
    nearest = Math.min(nearest, Math.hypot(player.x-p.x,player.z-p.z));
  }
  const message = nearest < 5.5
    ? "FRESHWATER STREAM FOUND · EXPLORE THE BANK"
    : "NO INTERACTION NEARBY · EXPLORE THE JUNGLE";
  if (hint) {
    hint.textContent = message;
    const token = ++hintResetToken;
    setTimeout(()=>{if(token===hintResetToken) hint.textContent="DRAG TO LOOK · USE THE PAD TO MOVE";},2400);
  }
}
actionButton?.addEventListener("click",interact);
addEventListener("keydown",e=>{if(e.key.toLowerCase()==="e") interact();});

// Jump uses a small physics arc; the camera follows the offset every animation frame.
let jumpHeight=0, jumpVelocity=0;
let previousJumpHeight=0;
let landingPulse=0;
const jumpButton=document.querySelector("#jumpButton");
jumpButton.addEventListener("pointerdown",e=>{
  e.preventDefault();
  if(jumpHeight<=0.001){
    // Brief crouch/anticipation before take-off makes the jump feel less mechanical.
    characterRoot.userData.jumpAnticipation=1;
    jumpVelocity=6.2;
  }
});

let lookPointer=null,lastX=0,lastY=0;
renderer.domElement.addEventListener("pointerdown",e=>{lookPointer=e.pointerId;lastX=e.clientX;lastY=e.clientY;renderer.domElement.setPointerCapture(e.pointerId);});
renderer.domElement.addEventListener("pointermove",e=>{
  if(e.pointerId!==lookPointer)return;
  const dx=e.clientX-lastX,dy=e.clientY-lastY;lastX=e.clientX;lastY=e.clientY;
  player.yaw-=dx*0.004;player.pitch=Math.max(-0.8,Math.min(0.8,player.pitch-dy*0.003));
});
renderer.domElement.addEventListener("pointerup",()=>lookPointer=null);
renderer.domElement.addEventListener("pointercancel",()=>lookPointer=null);


/* Live minimap: fixed world overview with the player position and facing direction. */
const mapCanvas = document.querySelector("#miniMap");
const mapCtx = mapCanvas?.getContext("2d");
function drawMiniMap() {
  if (!mapCtx || !mapCanvas) return;
  const w = mapCanvas.width, h = mapCanvas.height;
  mapCtx.clearRect(0, 0, w, h);
  mapCtx.fillStyle = "rgba(10,24,17,.84)";
  mapCtx.fillRect(0, 0, w, h);
  const pad = 12, range = 112;
  const mx = x => pad + (x + range) / (range * 2) * (w - pad * 2);
  const mz = z => h - pad - (z + range) / (range * 2) * (h - pad * 2);
  mapCtx.strokeStyle = "rgba(193,218,163,.12)";
  mapCtx.lineWidth = 1;
  for (let i = 1; i < 4; i++) {
    const x = pad + i * (w - pad * 2) / 4;
    const y = pad + i * (h - pad * 2) / 4;
    mapCtx.beginPath(); mapCtx.moveTo(x,pad); mapCtx.lineTo(x,h-pad); mapCtx.stroke();
    mapCtx.beginPath(); mapCtx.moveTo(pad,y); mapCtx.lineTo(w-pad,y); mapCtx.stroke();
  }
  // River route and pool are drawn before trees so they remain easy to identify.
  mapCtx.beginPath();
  for (let i = 0; i <= 100; i++) {
    const p = streamCurve.getPoint(i / 100);
    if (i === 0) mapCtx.moveTo(mx(p.x), mz(p.z));
    else mapCtx.lineTo(mx(p.x), mz(p.z));
  }
  mapCtx.strokeStyle = "#55c8df"; mapCtx.lineWidth = 5; mapCtx.lineCap = "round"; mapCtx.stroke();
  const px = mx(poolX), pz = mz(poolZ);
  mapCtx.beginPath(); mapCtx.ellipse(px,pz,9,6,0,0,Math.PI*2);
  mapCtx.fillStyle = "#70d9e8"; mapCtx.fill();
  for (const tree of trees.children) {
    const x = mx(tree.position.x), y = mz(tree.position.z);
    mapCtx.fillStyle = "rgba(139,190,105,.75)";
    mapCtx.beginPath(); mapCtx.arc(x,y,1.8,0,Math.PI*2); mapCtx.fill();
  }
  // Player marker: triangle points in the camera's forward direction.
  const x = mx(player.x), y = mz(player.z);
  mapCtx.save(); mapCtx.translate(x,y); mapCtx.rotate(-player.yaw);
  mapCtx.beginPath(); mapCtx.moveTo(0,-8); mapCtx.lineTo(5,6); mapCtx.lineTo(0,3); mapCtx.lineTo(-5,6); mapCtx.closePath();
  mapCtx.fillStyle = "#fff3a6"; mapCtx.strokeStyle = "#172417"; mapCtx.lineWidth = 1.5; mapCtx.fill(); mapCtx.stroke();
  mapCtx.restore();
}

// PBR finishing pass: keep procedural materials physically plausible and
// let rain leave a subtle wet sheen on the forest floor and foliage.
const pbrMaterials = [];
scene.traverse(object => {
  if (!object.isMesh || !object.material) return;
  const materials = Array.isArray(object.material) ? object.material : [object.material];
  for (const material of materials) {
    if (material && (material.isMeshStandardMaterial || material.isMeshPhysicalMaterial)) {
      pbrMaterials.push(material);
      material.needsUpdate = true;
    }
  }
});
const originalRoughness = new Map();
for (const material of pbrMaterials) originalRoughness.set(material, material.roughness);
let currentWetness = 0;
let wetnessUpdateAt = 0;
function updateForestWetness(target, dt, elapsed) {
  currentWetness = THREE.MathUtils.damp(currentWetness, target, 1.15, dt);
  if (elapsed < wetnessUpdateAt) return;
  wetnessUpdateAt = elapsed + 0.35;
  for (const material of pbrMaterials) {
    const base = originalRoughness.get(material);
    if (typeof base !== "number") continue;
    // Only slightly lower roughness; avoid a plastic-looking wet forest.
    material.roughness = THREE.MathUtils.lerp(base, Math.max(0.48, base - 0.22), currentWetness);
  }
}

// Detect sustained frame pressure and lower render resolution gradually.
// The game keeps its existing 45 FPS cap and automatically recovers quality.
let performanceSample = 0;
let performanceSamples = 0;
let qualityCheckAt = 0;
function adaptRenderQuality(frameSeconds, elapsed) {
  performanceSample += frameSeconds;
  performanceSamples++;
  if (elapsed < qualityCheckAt || performanceSamples < 45) return;
  const average = performanceSample / performanceSamples;
  performanceSample = 0;
  performanceSamples = 0;
  qualityCheckAt = elapsed + 2.5;
  const minimum = isMobileDevice ? 0.72 : 0.9;
  let next = activeRenderPixelRatio;
  if (average > 0.031 && next > minimum) next = Math.max(minimum, next - 0.1);
  else if (average < 0.022 && next < Math.min(devicePixelRatio || 1, maxRenderPixelRatio)) {
    next = Math.min(devicePixelRatio || 1, maxRenderPixelRatio, next + 0.05);
  }
  if (Math.abs(next - activeRenderPixelRatio) > 0.01) {
    activeRenderPixelRatio = next;
    renderer.setPixelRatio(activeRenderPixelRatio);
    renderer.setSize(mount.clientWidth || innerWidth, mount.clientHeight || innerHeight, false);
    if (composer) composer.setSize((mount.clientWidth || innerWidth) * activeRenderPixelRatio, (mount.clientHeight || innerHeight) * activeRenderPixelRatio);
  }
}

const dayClockLabel = document.querySelector(".eyebrow");
const GAME_DAY_SECONDS = 1440; // One full in-game day takes 24 real minutes.
const dayCycle = { phase: (7.5 / 24) * Math.PI * 2 };
const clock = new THREE.Clock();
let lastMapDraw = -1;
let lastFrameTime = 0;
const targetFrameInterval = 1000 / 45;
function animate(now = 0) {
  requestAnimationFrame(animate);
  // Cap rendering to a steady rate on phones instead of overworking the GPU.
  if (now - lastFrameTime < targetFrameInterval) return;
  const dt = Math.min(lastFrameTime ? (now - lastFrameTime) / 1000 : 1 / 30, 0.05);
  lastFrameTime = now;
  const elapsed = clock.getElapsedTime();
  updateJungleAudio(elapsed);
  updateLightning(elapsed);
  // Birds glide in a loose formation and flap gently above the moving player.
  for(const item of flockBirds){
    const angle=elapsed*item.speed+item.phase;
    item.bird.position.set(
      player.x+Math.cos(angle)*item.radius,
      terrainHeight(player.x,player.z)+item.height+Math.sin(angle*1.7)*0.45,
      player.z+Math.sin(angle)*item.radius
    );
    item.bird.rotation.y=-angle+Math.PI/2;
    const flap=Math.sin(elapsed*7.5+item.phase)*0.48;
    item.leftWing.rotation.z=0.12+flap;
    item.rightWing.rotation.z=-0.12-flap;
  }
  // Parrots and toucans sweep through the mid-canopy in a loose flock.
  for (const item of tropicalBirds) {
    const flight = elapsed * item.speed + item.phase;
    const x = player.x + Math.cos(flight) * item.radius;
    const z = player.z + Math.sin(flight) * item.radius * 0.72;
    item.bird.position.set(x, terrainHeight(player.x, player.z) + item.height + Math.sin(flight * 2.0) * 0.32, z);
    item.bird.rotation.y = -flight + Math.PI * 0.5;
    item.bird.rotation.z = Math.sin(elapsed * 1.7 + item.phase) * 0.08;
    for (const part of item.wings) {
      part.wing.rotation.z = part.side * (0.12 + Math.sin(elapsed * 9.5 + item.phase) * 0.48);
    }
  }
  // Butterflies weave gently between clearings with a quick, alternating wing beat.
  for (const item of jungleButterflies) {
    const flight = elapsed * item.speed + item.phase;
    const drift = Math.sin(flight * 1.7) * 1.15;
    const x = player.x + Math.cos(flight) * item.radius + drift;
    const z = player.z + Math.sin(flight * 0.82) * item.radius - 2;
    item.butterfly.position.set(
      x,
      terrainHeight(x, z) + item.height + Math.sin(flight * 2.2) * 0.34,
      z
    );
    item.butterfly.rotation.y = -Math.atan2(Math.cos(flight * 0.82) * 0.82, -Math.sin(flight));
    item.butterfly.rotation.x = Math.sin(flight * 1.3) * 0.12;
    const flap = Math.sin(elapsed * 13.5 + item.phase) * 0.72;
    item.leftPivot.rotation.z = flap;
    item.rightPivot.rotation.z = -flap;
  }
  // Canopy monkeys climb in short bursts and swing their arms while holding the trunks.
  for (const item of canopyMonkeys) {
    const climbCycle = elapsed * item.climb + item.phase;
    const burst = Math.max(0, Math.sin(climbCycle * 0.72));
    item.monkey.position.y = item.baseY + burst * 0.48 + Math.sin(climbCycle * 2.1) * 0.055;
    item.monkey.rotation.z = Math.sin(climbCycle * 1.8) * 0.10;
    item.monkey.rotation.y = item.phase * 0.35 + Math.sin(climbCycle * 0.35) * 0.08;
    item.arms[0].rotation.z = Math.sin(elapsed * 3.4 + item.phase) * 0.42 - 0.28;
    item.arms[1].rotation.z = -Math.sin(elapsed * 3.4 + item.phase + 1.1) * 0.42 + 0.28;
  }
  // Deer graze and look around, but smoothly flee when the player approaches.
  for(const item of forestDeer){
    const travel=elapsed*item.pace+item.phase;
    const homeX=player.x+Math.cos(travel)*item.radius;
    const homeZ=player.z+Math.sin(travel*0.78)*item.radius;
    if(item.x===undefined){item.x=homeX;item.z=homeZ;}
    const awayX=item.x-player.x, awayZ=item.z-player.z;
    const playerDistance=Math.hypot(awayX,awayZ);
    item.alert=THREE.MathUtils.damp(item.alert||0,playerDistance<10?1:0,2.2,dt);
    let targetX=homeX,targetZ=homeZ;
    if(playerDistance<12){
      const inv=1/Math.max(0.001,playerDistance);
      targetX=item.x+awayX*inv*5.5;
      targetZ=item.z+awayZ*inv*5.5;
    }
    item.x=THREE.MathUtils.damp(item.x,targetX,item.alert>0.2?2.8:0.65,dt);
    item.z=THREE.MathUtils.damp(item.z,targetZ,item.alert>0.2?2.8:0.65,dt);
    const x=item.x,z=item.z;
    item.deer.position.set(x,terrainHeight(x,z),z);
    const moveX=targetX-x,moveZ=targetZ-z;
    item.deer.rotation.y=playerDistance<12?-Math.atan2(awayX,awayZ):-Math.atan2(Math.cos(travel*0.78)*item.radius*0.78,-Math.sin(travel)*item.radius);
    const gait=Math.sin(elapsed*(item.alert>0.2?8.0:3.2)+item.phase);
    const moving=item.alert>0.2||Math.abs(Math.sin(travel*0.32+item.phase))>0.28;
    item.legs.forEach((leg,index)=>{leg.rotation.x=moving?gait*(index%2===0?0.38:-0.38):0.025*Math.sin(elapsed+index);});
    const graze=0.5+0.5*Math.sin(elapsed*0.34+item.phase);
    item.headPivot.rotation.x=item.alert>0.2?-0.16:(graze>0.82?0.42:0.06*Math.sin(elapsed*0.7+item.phase));
    item.tail.rotation.x=Math.PI/2+Math.sin(elapsed*2.1+item.phase)*0.16;
  }
  // Tropical understory leaves and hanging vines sway softly in the breeze.
  for (const item of accentWindGroups) {
    item.plant.rotation.z = Math.sin(elapsed * 1.15 + item.phase) * item.amount;
    item.plant.rotation.x = Math.cos(elapsed * 0.82 + item.phase) * item.amount * 0.55;
  }
  // Dragonflies hover and circle above the pool with rapidly fluttering wings.
  for (const item of jungleDragonflies) {
    const flight = elapsed * 0.32 + item.phase;
    const x = poolX + Math.cos(flight) * item.radius;
    const z = poolZ + Math.sin(flight * 1.18) * item.radius * 0.58;
    item.insect.position.set(x, terrainHeight(poolX, poolZ) + item.height + Math.sin(elapsed * 3.2 + item.phase) * 0.16, z);
    item.insect.rotation.y = -flight + Math.PI * 0.5;
    item.insect.rotation.z = Math.sin(elapsed * 2.1 + item.phase) * 0.12;
    for (const part of item.wings) {
      part.wing.rotation.z = part.side * (0.35 + Math.sin(elapsed * 27 + item.phase + part.front) * 0.48);
    }
  }
  // Beetles follow short wandering paths over the damp riverbank.
  for (const item of jungleBeetles) {
    const crawl = elapsed * 0.11 + item.phase;
    const x = poolX + Math.cos(crawl) * item.radius;
    const z = poolZ + Math.sin(crawl * 1.23) * item.radius * 0.78;
    item.beetle.position.set(x, terrainHeight(x, z) + 0.015, z);
    item.beetle.rotation.y = -crawl * 1.23;
  }
  // Frogs pause on the damp bank, then make small, gentle hops.
  for (const item of riverFrogs) {
    const cycle = elapsed * 0.72 + item.phase;
    const hop = Math.pow(Math.max(0, Math.sin(cycle)), 5);
    const angle = item.phase + item.radius * 0.31;
    const x = poolX + Math.cos(angle) * item.radius;
    const z = poolZ + Math.sin(angle) * item.radius * 0.72;
    item.frog.position.set(x, terrainHeight(x, z) + 0.16 + hop * 0.48, z);
    item.frog.rotation.y = angle + Math.PI * 0.5;
    item.frog.rotation.z = hop * 0.22;
  }
  // Small fish circle underwater; occasional leaps create a brief surface splash arc.
  for (const item of poolFish) {
    const swim = elapsed * 0.42 + item.phase;
    const x = poolX + Math.cos(swim) * item.radius;
    const z = poolZ + Math.sin(swim * 1.35) * item.radius * 0.58;
    const leap = Math.pow(Math.max(0, Math.sin(elapsed * 0.55 + item.jumpPhase)), 14);
    item.fish.position.set(x, waterY - 0.28 + Math.sin(elapsed * 2.0 + item.phase) * 0.045 + leap * 0.72, z);
    item.fish.rotation.y = -swim + Math.PI;
    item.fish.rotation.x = leap * 0.75;
    item.tail.rotation.y = Math.sin(elapsed * 11 + item.phase) * 0.5;
  }
  // Aquatic plants gently sway below the waterline.
  for (const item of aquaticPlantGroups) {
    item.plant.rotation.z = Math.sin(elapsed * 1.1 + item.phase) * 0.07;
    item.plant.rotation.x = Math.cos(elapsed * 0.8 + item.phase) * 0.045;
  }
  // Turtles paddle in a slow loop near the shallow pool edge.
  for (const item of riverTurtles) {
    const swim = elapsed * 0.045 + item.phase;
    const x = poolX + Math.cos(swim) * item.radius;
    const z = poolZ + Math.sin(swim) * item.radius * 0.62;
    item.turtle.position.set(x, terrainHeight(poolX, poolZ) + 0.53 + Math.sin(elapsed * 1.1 + item.phase) * 0.025, z);
    item.turtle.rotation.y = -swim;
    item.turtle.rotation.z = Math.sin(elapsed * 1.5 + item.phase) * 0.035;
  }
  // Crocodiles drift around the pool with gentle bobbing and a slow tail sweep.
  for (const item of riverCrocodiles) {
    const swim = elapsed * 0.075 + item.phase;
    const x = poolX + Math.cos(swim) * item.radius;
    const z = poolZ + Math.sin(swim) * item.radius * 0.55;
    item.croc.position.set(x, terrainHeight(poolX, poolZ) + 0.48 + Math.sin(elapsed * 1.3 + item.phase) * 0.035, z);
    item.croc.rotation.y = -swim;
    item.tailSegments.forEach((tail, index) => {
      tail.rotation.y = Math.sin(elapsed * 1.7 + item.phase - index * 0.48) * (0.12 + index * 0.035);
    });
  }
  // Snakes glide across the forest floor; each body segment follows the same
  // curved path with a small delay to create a continuous slithering motion.
  for (const item of jungleSnakes) {
    const travel = elapsed * item.speed + item.phase;
    const pathX = player.x + Math.cos(travel) * item.radius;
    const pathZ = player.z + Math.sin(travel * 0.72) * item.radius;
    const pathAngle = travel * 0.72;
    const pointAt = t => {
      const x = pathX + Math.cos(t) * 2.1;
      const z = pathZ + Math.sin(t * 0.72) * 1.8;
      return new THREE.Vector3(x, terrainHeight(x, z) + 0.13, z);
    };
    for (let j = 0; j < item.segments.length; j++) {
      const t = travel - j * 0.105;
      const p = pointAt(t);
      const next = pointAt(t + 0.035);
      const segment = item.segments[j];
      segment.position.copy(p);
      segment.rotation.y = Math.atan2(next.x - p.x, next.z - p.z);
      segment.rotation.x = Math.sin(t * 2.2) * 0.08;
    }
    const headPos = pointAt(travel + 0.10);
    item.head.position.copy(headPos);
    item.head.rotation.y = Math.atan2(Math.cos(pathAngle) * 0.72, -Math.sin(travel));
    item.belly.position.set(headPos.x, headPos.y - 0.055, headPos.z);
    item.belly.rotation.y = item.head.rotation.y;
  }
  shaftUniforms.uTime.value = elapsed;
  dustMaterial.uniforms.uTime.value = elapsed;
  fireflyMaterial.uniforms.uTime.value = elapsed;
  for (const mist of mistLayers) {
    mist.position.x = mist.userData.baseX + Math.sin(elapsed * 0.075 + mist.userData.phase) * 1.8;
    mist.position.z += Math.sin(elapsed * 0.045 + mist.userData.phase) * 0.0015;
    mist.position.y = 1.1 + (mist.userData.phase % 3) * 0.12
      + Math.sin(elapsed * 0.16 + mist.userData.phase) * 0.10;
    const mistBreath = 0.5 + 0.5 * Math.sin(elapsed * 0.22 + mist.userData.phase);
    mist.material.opacity = 0.15 + 0.075 * mistBreath;
  }
  // Soft canopy sway simulates a light breeze without moving tree bases.
  for (const tree of trees.children) {
    tree.rotation.z = Math.sin(elapsed * (0.72 + windStrength * 0.18) + tree.userData.windPhase) * tree.userData.windAmount * windStrength;
    tree.rotation.x = Math.cos(elapsed * (0.53 + windStrength * 0.14) + tree.userData.windPhase * 1.3) * tree.userData.windAmount * 0.42 * windStrength;
  }
  for (const fern of fernColonies.children) {
    const fernGust = 0.78 + 0.22 * Math.sin(elapsed * 0.24 + fern.userData.windPhase * 1.7);
    fern.rotation.x = Math.sin(elapsed * (1.05 + windStrength * 0.22) + fern.userData.windPhase) * fern.userData.windAmount * windStrength * fernGust;
    fern.rotation.z = Math.cos(elapsed * (0.82 + windStrength * 0.18) + fern.userData.windPhase) * fern.userData.windAmount * 0.7 * windStrength * fernGust;
  }
  // Water shader and drifting ripple rings animate together along the stream.
  waterUniforms.uTime.value = elapsed;
  cascadeMat.uniforms.uTime.value = elapsed;
  for (let i = 0; i < splashData.length; i++) {
    const drop = splashData[i];
    const phase = (drop.phase + elapsed * 0.72) % 1;
    const radius = drop.radius * (0.35 + phase * 0.75);
    const x = cascadePoint.x + Math.cos(drop.angle) * radius;
    const z = cascadePoint.z + Math.sin(drop.angle) * radius * 0.58;
    bankDummy.position.set(x, cascadeBaseY + 0.1 + Math.sin(phase * Math.PI) * (0.42 + drop.radius * 0.24), z);
    const dropSize = (0.22 + Math.sin(phase * Math.PI) * 0.78) * (0.65 + drop.radius * 0.12);
    bankDummy.scale.set(dropSize * 0.72, dropSize * 1.25, dropSize * 0.72);
    bankDummy.updateMatrix();
    splashDrops.setMatrixAt(i, bankDummy.matrix);
  }
  splashDrops.instanceMatrix.needsUpdate = true;
  plungeFoam.material.opacity = 0.22 + Math.sin(elapsed * 2.1) * 0.075;
  plungeFoam.scale.set(1.4 + Math.sin(elapsed * 1.7) * 0.045, 0.68 + Math.sin(elapsed * 1.7) * 0.025, 1);
  for (let i = 0; i < floatingLeafData.length; i++) {
    const leaf = floatingLeafData[i];
    const t = (leaf.t + elapsed * 0.009) % 1;
    const point = streamCurve.getPoint(t);
    const tangent = streamCurve.getTangent(t);
    const side = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
    bankDummy.position.set(
      point.x + side.x * leaf.side,
      terrainHeight(point.x, point.z) + 0.59 + Math.sin(elapsed * 1.4 + leaf.phase) * 0.035,
      point.z + side.z * leaf.side
    );
    bankDummy.rotation.set(-Math.PI / 2, 0, elapsed * 0.18 + leaf.phase);
    bankDummy.scale.setScalar(leaf.size);
    bankDummy.updateMatrix();
    floatingLeaves.setMatrixAt(i, bankDummy.matrix);
  }
  floatingLeaves.instanceMatrix.needsUpdate = true;
  if (grassMaterial.userData.windShader) grassMaterial.userData.windShader.uniforms.uGrassTime.value = elapsed;
  if (canopyLeafMat.userData.windShader) canopyLeafMat.userData.windShader.uniforms.uLeafWindTime.value = elapsed;
  for (const ring of ripples) {
    const phase = (elapsed * 0.055 + ring.userData.phase / (Math.PI * 2)) % 1;
    const point = streamCurve.getPoint(phase);
    ring.position.set(point.x, terrainHeight(point.x, point.z) + 0.54, point.z);
    const pulse = (elapsed * 0.62 + ring.userData.phase) % 1;
    const size = 0.42 + pulse * 1.7;
    ring.scale.set(size, size, size);
    ring.material.opacity = 0.24 * (1 - pulse);
  }
  const weatherMode = weatherModes[weatherModeIndex];
  // Accelerated day/night cycle, beginning at 07:30.
  dayCycle.phase = ((7.5 / 24) * Math.PI * 2 + elapsed / GAME_DAY_SECONDS * Math.PI * 2) % (Math.PI * 2);
  const sunHeight = Math.sin(dayCycle.phase - Math.PI * 0.5);
  const daylight = THREE.MathUtils.smoothstep(sunHeight, -0.22, 0.24);
  const sunriseSunset = Math.max(0, 1 - Math.abs(sunHeight) / 0.34) * daylight;
  const nightFactor = 1 - daylight;
  const dayHour = (7.5 + elapsed / GAME_DAY_SECONDS * 24) % 24;
  if (dayClockLabel) {
    const hh = Math.floor(dayHour), mm = Math.floor((dayHour - hh) * 60);
    dayClockLabel.textContent = "DAY 01 · " + String(hh % 12 || 12).padStart(2,"0") + ":" + String(mm).padStart(2,"0") + (hh < 12 ? " AM" : " PM");
  }
  skyUniforms.uDaylight.value = THREE.MathUtils.damp(skyUniforms.uDaylight.value, daylight, 0.65, dt);
  // Fade stars and moon in naturally after sunset; keep moon lighting shadow-free for mobile.
  const nightVisibility = THREE.MathUtils.smoothstep(nightFactor, 0.12, 0.82);
  fireflyMaterial.opacity = THREE.MathUtils.damp(fireflyMaterial.opacity, nightVisibility * 0.95, 0.8, dt);
  for (let i = 0; i < fireflyCount; i++) {
    const angle = fireflyAngles[i] + elapsed * fireflySpeeds[i] * 0.22;
    const radius = fireflyRadii[i] + Math.sin(elapsed * 0.7 + fireflyPhases[i]) * 1.2;
    const x = player.x + Math.cos(angle) * radius, z = player.z + Math.sin(angle) * radius;
    fireflyPositions[i * 3] = x;
    fireflyPositions[i * 3 + 1] = terrainHeight(x, z) + 0.7 + (Math.sin(elapsed * fireflySpeeds[i] * 1.8 + fireflyPhases[i]) + 1) * 1.15;
    fireflyPositions[i * 3 + 2] = z;
  }
  fireflyGeometry.attributes.position.needsUpdate = true;
  for (const item of mushroomPatches) {
    const pulse = 0.72 + Math.sin(elapsed * 1.25 + item.phase) * 0.28;
    item.glow.material.opacity = nightVisibility * 0.16 * pulse;
    item.glow.scale.set(1.25 * pulse, 0.45, 1.25 * pulse);
  }
  mushroomCapMat.emissiveIntensity = 0.08 + nightVisibility * 0.72;
  starMaterial.opacity = THREE.MathUtils.damp(starMaterial.opacity, nightVisibility * 0.92, 0.55, dt);
  moonMaterial.opacity = THREE.MathUtils.damp(moonMaterial.opacity, nightVisibility * 0.92, 0.5, dt);
  moonGlow.material.opacity = THREE.MathUtils.damp(moonGlow.material.opacity, nightVisibility * 0.12, 0.5, dt);
  const sunAngle = dayCycle.phase - Math.PI * 0.5;
  const moonAngle = sunAngle + Math.PI;
  const moonDirection = new THREE.Vector3(Math.cos(moonAngle) * 0.72, Math.max(0.08, Math.sin(moonAngle)), -0.46).normalize();
  moon.position.set(player.x + moonDirection.x * 190, terrainHeight(player.x, player.z) + 2 + moonDirection.y * 190, player.z + moonDirection.z * 190);
  moonGlow.position.copy(moon.position);
  moonLight.position.set(player.x + moonDirection.x * 65, 20 + moonDirection.y * 55, player.z + moonDirection.z * 65);
  moonLight.intensity = THREE.MathUtils.damp(moonLight.intensity, nightVisibility * 0.42, 0.7, dt);
  if (baseHemisphere) baseHemisphere.groundColor.copy(baseHemisphereGroundColor).lerp(new THREE.Color(0x111a2a), nightVisibility * 0.72);
  skyUniforms.uSunWarmth.value = THREE.MathUtils.damp(skyUniforms.uSunWarmth.value, sunriseSunset, 0.8, dt);
  sun.position.set(player.x - Math.cos(sunAngle) * 55, 8 + Math.max(0,sunHeight) * 58, player.z + 24);
  skyUniforms.uSunDirection.value.set(-Math.cos(sunAngle), Math.max(0.02,sunHeight), 0.46).normalize();
  waterUniforms.uSunDirection.value.copy(skyUniforms.uSunDirection.value);
  waterUniforms.uMoonDirection.value.set(Math.cos(sunAngle + Math.PI) * 0.72, Math.max(0.08, -sunHeight), -0.46).normalize();
  sun.color.copy(baseSunColor).lerp(new THREE.Color(0xffa36b), sunriseSunset * 0.72);
  updatePuddles(elapsed, weatherMode);
  updateForestWetness(weatherMode === "STORM" ? 1 : weatherMode === "RAIN" ? 0.68 : 0, dt, elapsed);
  windStrength = weatherMode==="STORM" ? 2.15 : weatherMode==="RAIN" ? 1.42 : 1.0;
  weatherRain.position.set(player.x, terrainHeight(player.x,player.z)+1.0, player.z);
  weatherRainMaterial.uniforms.uTime.value = elapsed;
  weatherRainMaterial.uniforms.uOpacity.value = weatherMode==="STORM" ? 0.78 : weatherMode==="RAIN" ? 0.48 : 0.0;
  const targetFog = weatherMode==="STORM" ? 0.015 : weatherMode==="RAIN" ? 0.011 : 0.0085;
  scene.fog.density = THREE.MathUtils.damp(scene.fog.density,targetFog,1.8,dt);
  // Weather changes the whole scene mood, not only the rain particles.
  const weatherDimTarget = weatherMode==="STORM" ? 0.92 : weatherMode==="RAIN" ? 0.42 : 0;
  skyUniforms.uWeatherDim.value = THREE.MathUtils.damp(skyUniforms.uWeatherDim.value,weatherDimTarget,1.35,dt);
  const dayFogTarget = new THREE.Color(0x101b2a).lerp(clearFogColor, daylight);
  const fogTargetColor = weatherMode==="STORM" ? stormFogColor : weatherMode==="RAIN" ? rainFogColor : dayFogTarget;
  scene.fog.color.lerp(fogTargetColor,1-Math.exp(-1.2*dt));
  sun.intensity = THREE.MathUtils.damp(sun.intensity,baseSunIntensity*(0.10 + daylight * 0.90)*(weatherMode==="STORM"?0.48:weatherMode==="RAIN"?0.76:1),1.4,dt);
  if(baseHemisphere) baseHemisphere.intensity = THREE.MathUtils.damp(baseHemisphere.intensity,baseHemisphereIntensity*(0.28 + daylight * 0.72)*(weatherMode==="STORM"?0.72:weatherMode==="RAIN"?0.88:1),1.2,dt);
  const exposureTarget = (isMobileDevice ? 1.08 : 1.12) * (0.72 + daylight * 0.28);
  renderer.toneMappingExposure = THREE.MathUtils.damp(renderer.toneMappingExposure,exposureTarget*(weatherMode==="STORM"?0.9:weatherMode==="RAIN"?0.96:1),1.1,dt);
  // Smoothly shift the post-processing grade with the current weather.
  // Clear: vivid natural greens; rain: cooler and slightly muted; storm: darker, moodier contrast.
  if (weatherHueSaturation && weatherBrightnessContrast) {
    const gradeSaturation = (weatherMode === "STORM" ? -0.12 : weatherMode === "RAIN" ? 0.015 : 0.075) - nightFactor * 0.08;
    const gradeBrightness = weatherMode === "STORM" ? -0.035 : weatherMode === "RAIN" ? -0.005 : 0.015;
    const gradeContrast = weatherMode === "STORM" ? 0.12 : weatherMode === "RAIN" ? 0.08 : 0.055;
    weatherHueSaturation.saturation = THREE.MathUtils.damp(weatherHueSaturation.saturation, gradeSaturation, 1.35, dt);
    weatherBrightnessContrast.brightness = THREE.MathUtils.damp(weatherBrightnessContrast.brightness, gradeBrightness, 1.35, dt);
    weatherBrightnessContrast.contrast = THREE.MathUtils.damp(weatherBrightnessContrast.contrast, gradeContrast, 1.35, dt);
  }
  groundSplashes.visible = weatherMode!=="CLEAR";
  groundSplashMat.opacity = weatherMode==="STORM" ? 0.48 : 0.28;
  for(let i=0;i<groundSplashCount;i++){
    const splash=groundSplashData[i];
    const phase=(elapsed*1.35+splash.phase)%1;
    const a=splash.angle+elapsed*0.035;
    const x=player.x+Math.cos(a)*splash.radius;
    const z=player.z+Math.sin(a)*splash.radius;
    splashDummy.position.set(x,terrainHeight(x,z)+0.045,z);
    splashDummy.rotation.set(-Math.PI/2,0,0);
    const size=0.25+phase*0.8;
    splashDummy.scale.set(size,size,size);
    splashDummy.updateMatrix();
    groundSplashes.setMatrixAt(i,splashDummy.matrix);
  }
  groundSplashes.instanceMatrix.needsUpdate=true;
  const forward=(keys.w||keys.arrowup?1:0)-(keys.s||keys.arrowdown?1:0)-joyY;
  const side=(keys.d||keys.arrowright?1:0)-(keys.a||keys.arrowleft?1:0)+joyX;
  const length=Math.hypot(forward,side);
  const pace=diving?2.6:(running?9:5);
  if(length>0.08){
    const f=forward/Math.max(1,length),s=side/Math.max(1,length);
    player.x+=(-Math.sin(player.yaw)*f+Math.cos(player.yaw)*s)*pace*dt;
    player.z+=(-Math.cos(player.yaw)*f-Math.sin(player.yaw)*s)*pace*dt;
  }
  const terrainY=terrainHeight(player.x, player.z) + 0.1;
  jumpVelocity-=16*dt;
  jumpHeight=Math.max(0,jumpHeight+jumpVelocity*dt);
  const landedThisFrame=previousJumpHeight>0.08&&jumpHeight===0;
  if(jumpHeight===0) jumpVelocity=0;
  if(landedThisFrame) landingPulse=1;
  landingPulse=Math.max(0,landingPulse-dt*3.8);
  previousJumpHeight=jumpHeight;
  // Keep the visible avatar grounded to the same movement and jump physics as the HUD controls.
  playerVisual.position.set(player.x, terrainY + jumpHeight - (diving?0.42:0), player.z);
  playerVisual.rotation.y = player.yaw;
  const moveAmount = Math.min(1, length);
  updatePlayerSurfaceEffects(elapsed, length > 0.08, jumpHeight > 0.12, terrainY);
  const gaitSpeed = running ? 12.5 : 8.2;
  const gait = elapsed * gaitSpeed;
  const airborne = jumpHeight > 0.12;
  const jumpBlend=THREE.MathUtils.clamp(jumpHeight/0.9,0,1);
  const anticipation=characterRoot.userData.jumpAnticipation||0;
  characterRoot.userData.jumpAnticipation=Math.max(0,anticipation-dt*5.5);
  const stride = moveAmount > 0.08 && !airborne ? Math.sin(gait) * (running ? 0.72 : 0.48) : 0;
  // Add a small alternating knee/hip response and lateral weight transfer to the gait.
  playerVisual.userData.legs.forEach((leg, index) => {
    const phase = index === 0 ? 0 : Math.PI;
    const legCycle = gait + phase;
    const swing = Math.sin(legCycle);
    const target = airborne ? -0.42 + index * 0.12 : stride * Math.cos(phase);
    const kneeFlex = !airborne && moveAmount > 0.08 ? Math.max(0, swing) * (running ? 0.20 : 0.11) : 0;
    leg.rotation.x = THREE.MathUtils.damp(leg.rotation.x,target + kneeFlex,14,dt);
    leg.rotation.z = THREE.MathUtils.damp(leg.rotation.z,moveAmount > 0.08 && !airborne ? Math.sin(legCycle) * 0.025 : 0,9,dt);
  });
  armPivots.forEach((arm, index) => {
    const phase = index === 0 ? Math.PI : 0;
    const target = airborne ? (index === 0 ? -0.42 : -0.62) : (moveAmount > 0.08 ? stride * Math.cos(phase) * 0.82 : Math.sin(elapsed * 1.4 + index) * 0.025);
    arm.rotation.x = THREE.MathUtils.damp(arm.rotation.x,target,12,dt);
    arm.rotation.z = THREE.MathUtils.damp(arm.rotation.z,moveAmount > 0.08 ? Math.sin(gait + phase) * 0.035 : 0,8,dt);
  });
  // Elbow follow-through adds a second motion layer to the arm swing.
  forearmPivots.forEach((forearm,index) => {
    const phase=index===0?Math.PI:0;
    const elbowTarget=airborne?-0.24:(moveAmount>0.08?Math.max(0,stride*Math.cos(phase))*0.48:Math.sin(elapsed*1.1+index)*0.018);
    forearm.rotation.x=THREE.MathUtils.damp(forearm.rotation.x,elbowTarget,10,dt);
    forearm.rotation.z=THREE.MathUtils.damp(forearm.rotation.z,(index===0?-1:1)*0.025,5,dt);
  });
  // A restrained backpack counter-sway makes the equipment respond to movement.
  const packSway=moveAmount>0.08&&!airborne?Math.sin(gait*2+0.35)*0.018:Math.sin(elapsed*0.8)*0.006;
  characterRoot.rotation.y=THREE.MathUtils.damp(characterRoot.rotation.y,packSway,5,dt);
  characterRoot.rotation.z = moveAmount > 0.08 && !airborne ? Math.sin(gait * 2) * 0.025 : 0;
  // Subtle breathing and weight-shift keep the explorer alive while standing still.
  const idleBreath = Math.sin(elapsed * 1.65) * 0.006;
  const gaitBounce = moveAmount > 0.08 && !airborne ? Math.abs(Math.sin(gait * 2)) * (running ? 0.028 : 0.014) : 0;
  const landingCrouch=landingPulse*0.105;
  const takeoffCrouch=anticipation*0.075;
  characterRoot.scale.y = 1 + idleBreath - gaitBounce * 0.18 - landingCrouch*0.55 - takeoffCrouch;
  characterRoot.position.y = Math.sin(elapsed * 1.65) * 0.012 + gaitBounce - landingCrouch + takeoffCrouch*0.35;
  characterRoot.rotation.x = THREE.MathUtils.damp(
    characterRoot.rotation.x,
    moveAmount > 0.08 ? (running ? 0.055 : 0.028) + Math.sin(gait) * 0.018 : Math.sin(elapsed * 0.72) * 0.012,
    4.5,
    dt
  );
  // Arms tuck slightly in flight and release smoothly as the explorer lands.
  forearmPivots.forEach((forearm,index)=>{
    const flightCurl=jumpBlend*0.20+landingPulse*0.10;
    forearm.rotation.x=THREE.MathUtils.damp(forearm.rotation.x,forearm.rotation.x-flightCurl*0.18,7,dt);
  });
  const cameraTarget = new THREE.Vector3(player.x, diving ? waterY - 0.78 : terrainY + 1.38 + jumpHeight * 0.72, player.z);
  const cameraDistance = diving ? 3.9 : 5.8;
  const cameraHeight = diving ? waterY - terrainY - 0.35 : 2.55 + Math.sin(player.pitch) * 2.1;
  const cameraDesired = new THREE.Vector3(
    player.x + Math.sin(player.yaw) * cameraDistance,
    diving ? waterY - 0.28 : terrainY + cameraHeight + jumpHeight * 0.72,
    player.z + Math.cos(player.yaw) * cameraDistance
  );
  camera.position.lerp(cameraDesired, 1 - Math.exp(-7.5 * dt));
  camera.lookAt(cameraTarget);
  const waterDX=(player.x-poolX)/10.44,waterDZ=(player.z-poolZ)/6.84;
  const insidePool=waterDX*waterDX+waterDZ*waterDZ<0.78;
  if(diving && (!insidePool || jumpHeight>0.18)) setDiving(false);
  if(diving){
    underwaterAir=Math.max(0,underwaterAir-dt);
    if(underwaterAir<=0) setDiving(false);
  }else if(insidePool){
    underwaterAir=Math.min(30,underwaterAir+dt*2.4);
  }else{
    underwaterAir=30;
  }
  const wading=insidePool && jumpHeight<0.18;
  if(waterVision){
    waterVision.style.opacity=diving?"1":(wading?"0.45":"0");
    waterVision.classList.toggle("underwater",diving);
  }
  if(oxygenVital) oxygenVital.style.display=insidePool||diving?"grid":"none";
  if(oxygenFill) oxygenFill.style.width=`${(underwaterAir/30)*100}%`;
  if(oxygenValue) oxygenValue.textContent=String(Math.ceil(underwaterAir));
  skyUniforms.uTime.value = elapsed;
  skyDome.position.copy(camera.position);
  if (composer) composer.render(dt);
  else renderer.render(scene,camera);
  if (elapsed - lastMapDraw > 0.16) { drawMiniMap(); lastMapDraw = elapsed; }
}
animate();
setTimeout(()=>loading?.remove(),1600);
addEventListener("resize",()=>{
  const w=mount.clientWidth||innerWidth, h=mount.clientHeight||innerHeight;
  camera.aspect=w/h;camera.updateProjectionMatrix();
  activeRenderPixelRatio = Math.min(devicePixelRatio || 1, maxRenderPixelRatio, activeRenderPixelRatio);
  renderer.setPixelRatio(renderPixelRatio());renderer.setSize(w,h);
  if (composer) composer.setSize(w * activeRenderPixelRatio, h * activeRenderPixelRatio);
});
