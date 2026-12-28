import * as THREE from "three";

const mount = document.querySelector("#scene");
const loading = document.querySelector("#loading");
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

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x819b83);
scene.fog = new THREE.FogExp2(0x819b83, 0.009);

const viewWidth = mount.clientWidth || innerWidth;
const viewHeight = mount.clientHeight || innerHeight;
const camera = new THREE.PerspectiveCamera(70, viewWidth / viewHeight, 0.1, 500);
camera.position.set(0, 1.7, 8);
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
renderer.setSize(viewWidth, viewHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
mount.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xcfe6d0, 0x283322, 1.65));
const sun = new THREE.DirectionalLight(0xffedc6, 2.2);
sun.position.set(-35, 65, 25);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.left = -45; sun.shadow.camera.right = 45;
sun.shadow.camera.top = 45; sun.shadow.camera.bottom = -45;
sun.shadow.bias = -0.0003;
scene.add(sun);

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
barkCanvas.width = 128; barkCanvas.height = 256;
const barkCtx = barkCanvas.getContext("2d");
barkCtx.fillStyle = "#493426"; barkCtx.fillRect(0, 0, 128, 256);
for (let i = 0; i < 95; i++) {
  const px = (i * 37) % 128;
  barkCtx.strokeStyle = i % 4 === 0 ? "rgba(176,125,76,.22)" : "rgba(15,10,7,.2)";
  barkCtx.lineWidth = 1 + (i % 3);
  barkCtx.beginPath(); barkCtx.moveTo(px, 0);
  barkCtx.lineTo(px + ((i % 5) - 2) * 3, 256); barkCtx.stroke();
}
const barkTexture = new THREE.CanvasTexture(barkCanvas);
barkTexture.colorSpace = THREE.SRGBColorSpace;
barkTexture.wrapS = barkTexture.wrapT = THREE.RepeatWrapping;
barkTexture.repeat.set(1.5, 1);
const trunkMat = new THREE.MeshStandardMaterial({ map: barkTexture, color: 0xc1a184, roughness: 1 });
const leafMats = [0x315f36, 0x3d7040, 0x4b8047, 0x285632, 0x58834a].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.96 }));
const trunkGeo = new THREE.CylinderGeometry(0.22, 0.42, 5.2, 10);
const branchGeo = new THREE.CylinderGeometry(0.045, 0.095, 0.9, 7);
const canopyGeo = new THREE.SphereGeometry(1.55, 12, 9);
const trees = new THREE.Group();
scene.add(trees);

let seed = 8341;
function random(){ seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
for(let i=0;i<155;i++){
  const angle = random() * Math.PI * 2;
  const radius = 9 + random() * 105;
  const x = Math.cos(angle) * radius;
  const z = Math.sin(angle) * radius;
  if(Math.abs(x)<5 && z<7 && z>-18) continue;
  const scale = 0.62 + random() * 0.72;
  const tree = new THREE.Group();
  const trunk = new THREE.Mesh(trunkGeo, trunkMat);
  trunk.position.y = 2.25 * scale; trunk.scale.setScalar(scale); trunk.castShadow = true; trunk.receiveShadow = true; tree.add(trunk);
  // Short, tapered limbs sit beneath the foliage instead of poking through it.
  for (let b = 0; b < 3; b++) {
    const branch = new THREE.Mesh(branchGeo, trunkMat);
    const branchAngle = b * (Math.PI * 2 / 3) + random() * 0.35;
    branch.position.set(Math.cos(branchAngle) * 0.28 * scale, (3.85 + b * 0.16) * scale, Math.sin(branchAngle) * 0.28 * scale);
    branch.rotation.z = Math.cos(branchAngle) * 0.72;
    branch.rotation.x = Math.sin(branchAngle) * 0.72;
    branch.scale.setScalar(scale);
    branch.castShadow = true;
    tree.add(branch);
  }
  // Layered canopy clusters create a fuller tree silhouette than one angular crown.
  const canopy = new THREE.Group();
  const canopyParts = [
    [-1.05, 4.75, 0.05, 1.0],
    [ 0.95, 4.85, 0.10, 1.02],
    [ 0.00, 5.65, 0.00, 1.12],
    [-0.15, 4.95, 1.05, 0.82],
    [ 0.95, 5.55, -0.85, 0.78],
    [-1.05, 5.35, -0.85, 0.76]
  ];
  for (const [cx, cy, cz, size] of canopyParts) {
    const foliage = new THREE.Mesh(canopyGeo, leafMats[Math.floor(random() * leafMats.length)]);
    foliage.position.set(cx * scale, cy * scale, cz * scale);
    foliage.scale.set(size * scale, size * 0.82 * scale, size * scale);
    foliage.rotation.y = random() * Math.PI;
    foliage.castShadow = false;
    canopy.add(foliage);
  }
  tree.add(canopy);
  tree.position.set(x, Math.sin(x * 0.055) * 1.2 + Math.cos(z * 0.07) * 0.9 + Math.sin((x + z) * 0.025) * 1.7, z); tree.rotation.y = random()*Math.PI; trees.add(tree);
}

// Shared terrain-height function keeps vegetation grounded on the rolling landscape.
function terrainHeight(x, z) {
  return Math.sin(x * 0.055) * 1.2 + Math.cos(z * 0.07) * 0.9 + Math.sin((x + z) * 0.025) * 1.7;
}

// Instanced grass tufts: broad leaf-like blades with stable bright colour on mobile.
const grassPositions = [];
const grassIndices = [];
for (let blade = 0; blade < 3; blade++) {
  const angle = blade * (Math.PI * 2 / 3);
  const dx = Math.cos(angle), dz = Math.sin(angle);
  const sideX = -dz * 0.075, sideZ = dx * 0.075;
  const base = grassPositions.length / 3;
  const height = 0.24 + blade * 0.055;
  const lean = 0.07 + blade * 0.02;
  grassPositions.push(
    -sideX, 0, -sideZ,
    sideX, 0, sideZ,
    dx * lean, height, dz * lean
  );
  grassIndices.push(base, base + 1, base + 2);
}
const grassGeometry = new THREE.BufferGeometry();
grassGeometry.setAttribute("position", new THREE.Float32BufferAttribute(grassPositions, 3));
grassGeometry.setIndex(grassIndices);
grassGeometry.computeVertexNormals();
// Basic material prevents the blades becoming black under low-angle forest lighting.
const grassMaterial = new THREE.MeshBasicMaterial({
  color: 0x5f8745, side: THREE.DoubleSide
});
const grassCount = 1150;
const grass = new THREE.InstancedMesh(grassGeometry, grassMaterial, grassCount);
const grassDummy = new THREE.Object3D();
for (let i = 0; i < grassCount; i++) {
  const a = random() * Math.PI * 2;
  const r = 5 + Math.sqrt(random()) * 48;
  const x = Math.cos(a) * r;
  const z = Math.sin(a) * r;
  const inOpenStartArea = Math.abs(x) < 3.2 && z < 13 && z > -24;
  if (inOpenStartArea) {
    grassDummy.position.set(x, -100, z);
    grassDummy.scale.setScalar(0.001);
  } else {
    const size = 0.52 + random() * 0.42;
    grassDummy.position.set(x, terrainHeight(x, z) + 0.015, z);
    grassDummy.rotation.set(0, random() * Math.PI * 2, (random() - 0.5) * 0.12);
    grassDummy.scale.set(size, size, size);
  }
  grassDummy.updateMatrix();
  grass.setMatrixAt(i, grassDummy.matrix);
}
grass.instanceMatrix.needsUpdate = true;
scene.add(grass);

const rockMat = new THREE.MeshStandardMaterial({ color: 0x686b59, roughness: 1 });
for(let i=0;i<48;i++){
  const a=random()*Math.PI*2, r=7+random()*95;
  const rock=new THREE.Mesh(new THREE.DodecahedronGeometry(0.45+random()*1.15,0),rockMat);
  const rockX=Math.cos(a)*r, rockZ=Math.sin(a)*r;
  rock.position.set(rockX,Math.sin(rockX*0.055)*1.2+Math.cos(rockZ*0.07)*0.9+Math.sin((rockX+rockZ)*0.025)*1.7+0.15,rockZ);
  rock.scale.y=0.55; rock.rotation.set(random(),random()*3,random()); rock.castShadow=true; rock.receiveShadow=true; scene.add(rock);
}

// Broad fern leaves replace the old cone-shaped plants that appeared as black spikes.
const plantMat = new THREE.MeshBasicMaterial({ color: 0x5f9f45, side: THREE.DoubleSide });
const fernLeafGeometry = new THREE.BufferGeometry();
fernLeafGeometry.setAttribute("position", new THREE.Float32BufferAttribute([
  -0.13,0,0, 0.13,0,0, 0.02,0.78,0.13,
  -0.13,0,0, 0.02,0.78,0.13, -0.02,0.78,-0.13
],3));
fernLeafGeometry.setIndex([0,1,2,3,4,5]);
fernLeafGeometry.computeVertexNormals();
for(let i=0;i<48;i++){
  const a=random()*Math.PI*2, r=5+random()*32, x=Math.cos(a)*r, z=Math.sin(a)*r;
  const group=new THREE.Group();
  const leafCount=4+Math.floor(random()*3);
  for(let j=0;j<leafCount;j++){
    const leaf=new THREE.Mesh(fernLeafGeometry,plantMat);
    leaf.rotation.y=(j/leafCount)*Math.PI*2;
    leaf.rotation.x=0.12+random()*0.28;
    leaf.scale.setScalar(0.8+random()*0.35);
    group.add(leaf);
  }
  group.position.set(x,terrainHeight(x,z),z);
  group.scale.setScalar(0.55+random()*0.45);
  scene.add(group);
}

const player = { x:0, z:8, yaw:0, pitch:0, speed:0 };
const keys = {};
addEventListener("keydown",e=>{keys[e.key.toLowerCase()]=true;});
addEventListener("keyup",e=>{keys[e.key.toLowerCase()]=false;});
let joyX=0, joyY=0, running=false;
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

// Jump uses a small physics arc; the camera follows the offset every animation frame.
let jumpHeight=0, jumpVelocity=0;
const jumpButton=document.querySelector("#jumpButton");
jumpButton.addEventListener("pointerdown",e=>{
  e.preventDefault();
  if(jumpHeight<=0.001){jumpVelocity=6.2;}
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

const clock=new THREE.Clock();
function animate(){
  requestAnimationFrame(animate);
  const dt=Math.min(clock.getDelta(),0.04);
  const forward=(keys.w||keys.arrowup?1:0)-(keys.s||keys.arrowdown?1:0)-joyY;
  const side=(keys.d||keys.arrowright?1:0)-(keys.a||keys.arrowleft?1:0)+joyX;
  const length=Math.hypot(forward,side);
  const pace=running?9:5;
  if(length>0.08){
    const f=forward/Math.max(1,length),s=side/Math.max(1,length);
    player.x+=(-Math.sin(player.yaw)*f+Math.cos(player.yaw)*s)*pace*dt;
    player.z+=(-Math.cos(player.yaw)*f-Math.sin(player.yaw)*s)*pace*dt;
  }
  const terrainY=terrainHeight(player.x, player.z) + 0.1;
  jumpVelocity-=16*dt;
  jumpHeight=Math.max(0,jumpHeight+jumpVelocity*dt);
  if(jumpHeight===0) jumpVelocity=0;
  camera.position.set(player.x,terrainY+1.7+jumpHeight,player.z);
  camera.rotation.order="YXZ";camera.rotation.y=player.yaw;camera.rotation.x=player.pitch;
  renderer.render(scene,camera);
}
animate();
setTimeout(()=>loading?.remove(),1600);
addEventListener("resize",()=>{
  const w=mount.clientWidth||innerWidth, h=mount.clientHeight||innerHeight;
  camera.aspect=w/h;camera.updateProjectionMatrix();
  renderer.setSize(w,h);renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));
});
