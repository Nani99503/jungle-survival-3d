import * as THREE from "three";
import { SurvivalCarryController } from "./js/animations/survivalCarry.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { KTX2Loader } from "three/addons/loaders/KTX2Loader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { Reflector } from "three/addons/objects/Reflector.js";

const mount = document.querySelector("#scene");
const loading = document.querySelector("#loading");
const hint = document.querySelector("#hint");
const mapCanvas = document.querySelector("#miniMap");
const mapCtx = mapCanvas?.getContext("2d");
if (!mount) throw new Error("Missing #scene element");

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9db8a0);
scene.fog = new THREE.Fog(0x9db8a0, 55, 210);

// Procedural tropical atmosphere: layered blue zenith, warm horizon, soft sun halo
// and animated volumetric-style cloud fields. No external sky textures required.
const skyUniforms = {
  uTime: { value: 0 },
  uWeather: { value: 0 },
  uSunDirection: { value: new THREE.Vector3(-0.48, 0.72, 0.5).normalize() }
};
const skyMaterial = new THREE.ShaderMaterial({
  uniforms: skyUniforms,
  side: THREE.BackSide,
  depthWrite: false,
  fog: false,
  vertexShader: `
    varying vec3 vSkyDirection;
    void main() {
      vSkyDirection = normalize(position);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    varying vec3 vSkyDirection;
    uniform float uTime;
    uniform float uWeather;
    uniform vec3 uSunDirection;

    float hash(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }
    float noise(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      f = f*f*(3.0-2.0*f);
      return mix(mix(hash(i),hash(i+vec2(1.0,0.0)),f.x),
                 mix(hash(i+vec2(0.0,1.0)),hash(i+vec2(1.0,1.0)),f.x),f.y);
    }
    float fbm(vec2 p) {
      float value = 0.0, amplitude = 0.52;
      for (int i=0; i<5; i++) {
        value += amplitude * noise(p);
        p = p * 2.03 + vec2(17.7,9.2);
        amplitude *= 0.49;
      }
      return value;
    }
    void main() {
      vec3 d = normalize(vSkyDirection);
      float h = clamp(d.y,0.0,1.0);
      vec3 zenith = vec3(0.055,0.19,0.36);
      vec3 upperSky = vec3(0.13,0.37,0.58);
      vec3 horizon = vec3(0.69,0.79,0.79);
      vec3 sky = mix(horizon,upperSky,pow(h,0.48));
      sky = mix(sky,zenith,smoothstep(0.35,0.98,h)*0.82);
      float haze = exp(-abs(d.y-0.025)*24.0);
      sky = mix(sky,vec3(0.83,0.84,0.77),haze*0.42);

      vec3 sunDir = normalize(uSunDirection);
      float sunDot = max(dot(d,sunDir),0.0);
      float halo = pow(sunDot,5.0);
      float glow = pow(sunDot,24.0);
      float sunDisc = pow(sunDot,620.0);
      sky += vec3(1.0,0.57,0.28)*halo*0.12;
      sky += vec3(1.0,0.76,0.48)*glow*0.26;
      sky += vec3(1.0,0.91,0.72)*sunDisc*2.4;

      // Broad cumulus banks with soft edges, bright sunlit tops and shaded bases.
      vec2 cloudUV = d.xz / max(d.y+0.20,0.16);
      vec2 drift = vec2(uTime*0.0065,uTime*0.0022);
      vec2 baseUV = cloudUV*1.35 + drift;
      float broad = fbm(baseUV*1.65);
      float detail = fbm(baseUV*4.2 + vec2(8.3,3.1));
      float billow = broad*0.78 + detail*0.22;
      float cloudMask = smoothstep(0.43,0.70,billow + (1.0-h)*0.10);
      float cloudBand = smoothstep(-0.08,0.08,d.y) * (1.0-smoothstep(0.66,0.91,d.y));
      float cloud = cloudMask*cloudBand;

      // Fine broken wisps sit above the larger tropical cloud formations.
      vec2 wispUV = cloudUV*3.4 + vec2(-uTime*0.0025,uTime*0.001);
      float wisps = fbm(wispUV*2.1);
      float wispMask = smoothstep(0.60,0.78,wisps)*smoothstep(0.30,0.62,d.y);
      float wispAmount = wispMask*0.22;

      float sunFacing = smoothstep(-0.15,0.72,dot(normalize(vec3(d.x,0.55,d.z)),sunDir));
      vec3 cloudTop = mix(vec3(0.60,0.69,0.72),vec3(1.0,0.91,0.76),sunFacing);
      vec3 cloudBase = vec3(0.34,0.43,0.47);
      float verticalLight = smoothstep(0.0,0.55,detail);
      vec3 cloudColor = mix(cloudBase,cloudTop,verticalLight);
      cloudColor += vec3(1.0,0.77,0.51)*glow*cloud*0.16;
      sky = mix(sky,cloudColor,cloud*0.84);
      sky = mix(sky,vec3(0.78,0.84,0.86),wispAmount);

      // Weather blends retain the cloud structure while changing atmospheric depth.
      vec3 rainSky = mix(vec3(0.22,0.31,0.36),vec3(0.39,0.51,0.57),pow(h,0.72));
      vec3 stormSky = mix(vec3(0.055,0.075,0.095),vec3(0.22,0.29,0.34),pow(h,0.72));
      vec3 rainCloud = mix(vec3(0.19,0.25,0.29),vec3(0.48,0.56,0.59),verticalLight);
      sky = mix(sky,rainSky,clamp(uWeather,0.0,1.0)*0.88);
      sky = mix(sky,stormSky,clamp(uWeather-1.0,0.0,1.0));
      sky = mix(sky,rainCloud,cloud*clamp(uWeather,0.0,1.0)*0.68);
      gl_FragColor = vec4(sky,1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `
});
// Keep the sky dome inside the camera far plane so it renders in the normal view
// as well as inside the water reflection camera.
const skyDome = new THREE.Mesh(new THREE.SphereGeometry(180,96,64),skyMaterial);
skyDome.frustumCulled = false;
skyDome.material.depthTest = false;
skyDome.renderOrder = -1000;
scene.add(skyDome);

const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 260);
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.shadowMap.autoUpdate = true;
renderer.setClearColor(0x9db8a0, 1);
renderer.info.autoReset = true;
renderer.shadowMap.enabled = true; // High-quality directional shadows for the desktop graphics preset.
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.98;
mount.appendChild(renderer.domElement);

// Dedicated warm architectural key light aimed at the city district.
const cityKeyLight=new THREE.DirectionalLight(0xffd8ad,0.92);
cityKeyLight.position.set(54,58,-34);
cityKeyLight.target.position.set(82,3,2);
cityKeyLight.castShadow=false;
scene.add(cityKeyLight,cityKeyLight.target);

// Layered outdoor lighting: cool canopy fill, warm sun and a restrained ambient lift.
const hemi = new THREE.HemisphereLight(0xd9eafa, 0x26351f, 1.28);
scene.add(hemi);
const ambientFill = new THREE.AmbientLight(0x8a9b78, 0.18);
scene.add(ambientFill);
const sun = new THREE.DirectionalLight(0xffe6c2, 2.75);
sun.position.set(-35, 55, 25);
sun.target.position.set(0,0,0);
sun.castShadow = true;
sun.shadow.mapSize.set(2048,2048);
sun.shadow.camera.left = -58;
sun.shadow.camera.right = 58;
sun.shadow.camera.top = 58;
sun.shadow.camera.bottom = -58;
sun.shadow.camera.near = 1;
sun.shadow.camera.far = 150;
sun.shadow.bias = -0.00018;
sun.shadow.normalBias = 0.025;
sun.shadow.radius = 3;
sun.shadow.mapSize.set(3072, 3072);
sun.shadow.bias = -0.00008;
sun.shadow.normalBias = 0.018;
sun.shadow.camera.left = -48; sun.shadow.camera.right = 48;
sun.shadow.camera.top = 48; sun.shadow.camera.bottom = -48;
sun.shadow.camera.near = 1; sun.shadow.camera.far = 125;
sun.shadow.radius = 4;
sun.shadow.autoUpdate = true;
sun.target.position.set(0,0,0);
scene.add(sun,sun.target);

// Cinematic CGI/PBR image-based lighting: gives physically based materials
// soft environmental reflections and richer highlights without external assets.
const pmremGenerator = new THREE.PMREMGenerator(renderer);
const studioEnvironment = new RoomEnvironment();
scene.environment = pmremGenerator.fromScene(studioEnvironment, 0.04).texture;
studioEnvironment.dispose();
pmremGenerator.dispose();

function heightAt(x,z){
  return Math.sin(x*0.055)*1.2 + Math.cos(z*0.07)*0.9
    + Math.sin((x+z)*0.025)*1.7
    + Math.sin(x*0.16+Math.cos(z*0.11))*0.28
    + Math.cos(z*0.19-x*0.07)*0.18;
}
const groundGeo = new THREE.PlaneGeometry(220, 220, 300, 300);
function enableAoUv(geometry) {
  const uv = geometry.attributes.uv;
  if (uv && !geometry.attributes.uv2) geometry.setAttribute("uv2", new THREE.BufferAttribute(uv.array.slice(), 2));
  return geometry;
}
enableAoUv(groundGeo);
groundGeo.rotateX(-Math.PI / 2);
const pos = groundGeo.attributes.position;
const groundColors = [];
const groundColor = new THREE.Color();
for (let i = 0; i < pos.count; i++) {
  const x = pos.getX(i), z = pos.getZ(i);
  const h = heightAt(x,z);
  pos.setY(i,h);
  const variation = (Math.sin(x*0.31+z*0.17)+Math.cos(z*0.27-x*0.13))*0.035;
  const damp = Math.max(0,Math.sin(x*0.08)*Math.cos(z*0.06))*0.055;
  groundColor.setHSL(0.255 + variation*0.12,0.34 + damp,0.24 + variation + damp);
  groundColors.push(groundColor.r,groundColor.g,groundColor.b);
}
groundGeo.setAttribute("color",new THREE.Float32BufferAttribute(groundColors,3));
groundGeo.computeVertexNormals();
// Procedural soil texture with mottled earth, tiny stones and damp variation.
function makeSoilTexture(){
 const c=document.createElement("canvas");c.width=c.height=512;const g=c.getContext("2d");
 g.fillStyle="#554b35";g.fillRect(0,0,512,512);let n=24680;const rnd=()=>{n=(n*16807)%2147483647;return(n-1)/2147483646;};
 for(let i=0;i<7200;i++){const x=rnd()*512,y=rnd()*512,r=.35+rnd()*4.2,v=Math.floor(48+rnd()*105);g.fillStyle=rnd()>.48?"rgba("+(v+14)+","+(v+7)+","+(v-12)+","+(.1+rnd()*.26)+")":"rgba(18,22,14,"+(.08+rnd()*.22)+")";g.beginPath();g.ellipse(x,y,r*1.9,r,rnd()*Math.PI,0,Math.PI*2);g.fill();}
  // Fine root fibres, scattered grit, leaf fragments and darker damp soil pockets.
  for(let i=0;i<620;i++){const x=rnd()*512,y=rnd()*512;g.strokeStyle=i%3?"rgba(34,27,17,.24)":"rgba(161,133,83,.22)";g.lineWidth=.5+rnd()*1.4;g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(x+8+rnd()*16,y-4+rnd()*8,x+12+rnd()*30,y+2+rnd()*18);g.stroke();}
  for(let i=0;i<150;i++){const x=rnd()*512,y=rnd()*512;g.fillStyle=i%2?"rgba(35,65,28,.5)":"rgba(112,91,51,.45)";g.beginPath();g.ellipse(x,y,2+rnd()*7,1+rnd()*3,rnd()*Math.PI,0,Math.PI*2);g.fill();}
 const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(8,8);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;return t;
}
const soilTexture=makeSoilTexture();
const soilHeight=makeHeightTexture(soilTexture,0.72);

function makePBRCompanions(heightTexture, albedoTexture, strength = 2.2) {
  const size=512;
  const source=document.createElement("canvas");source.width=source.height=size;
  const sg=source.getContext("2d",{willReadFrequently:true});
  sg.drawImage(heightTexture.image,0,0,size,size);
  const src=sg.getImageData(0,0,size,size).data;
  const albedo=document.createElement("canvas");albedo.width=albedo.height=size;
  const ag=albedo.getContext("2d",{willReadFrequently:true});
  ag.drawImage(albedoTexture.image,0,0,size,size);
  const alb=ag.getImageData(0,0,size,size).data;
  const normalCanvas=document.createElement("canvas");normalCanvas.width=normalCanvas.height=size;
  const roughCanvas=document.createElement("canvas");roughCanvas.width=roughCanvas.height=size;
  const aoCanvas=document.createElement("canvas");aoCanvas.width=aoCanvas.height=size;
  const ng=normalCanvas.getContext("2d"),rg=roughCanvas.getContext("2d"),og=aoCanvas.getContext("2d");
  const ni=ng.createImageData(size,size),ri=rg.createImageData(size,size),oi=og.createImageData(size,size);
  const sample=(x,y)=>src[(Math.max(0,Math.min(size-1,y))*size+Math.max(0,Math.min(size-1,x)))*4]/255;
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const i=(y*size+x)*4;
    const dx=(sample(x+1,y)-sample(x-1,y))*strength;
    const dy=(sample(x,y+1)-sample(x,y-1))*strength;
    const nx=-dx,ny=-dy,nz=1/Math.sqrt(nx*nx+ny*ny+1),len=Math.sqrt(nx*nx+ny*ny+1);
    ni.data[i]=Math.round((nx/len*.5+.5)*255);
    ni.data[i+1]=Math.round((ny/len*.5+.5)*255);
    ni.data[i+2]=Math.round(nz*255);ni.data[i+3]=255;
    const lum=(alb[i]*.299+alb[i+1]*.587+alb[i+2]*.114)/255;
    const cavity=1-Math.min(1,Math.abs(dx)+Math.abs(dy));
    const ao=Math.max(.48,Math.min(1,.76+lum*.16+cavity*.08));
    oi.data[i]=oi.data[i+1]=oi.data[i+2]=Math.round(ao*255);oi.data[i+3]=255;
    const rough=Math.max(.28,Math.min(1,.72+(1-lum)*.22+(1-cavity)*.12));
    ri.data[i]=ri.data[i+1]=ri.data[i+2]=Math.round(rough*255);ri.data[i+3]=255;
  }
  ng.putImageData(ni,0,0);rg.putImageData(ri,0,0);og.putImageData(oi,0,0);
  const makeMap=(canvas)=>{const t=new THREE.CanvasTexture(canvas);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.copy(albedoTexture.repeat);t.anisotropy=4;return t;};
  return {normalMap:makeMap(normalCanvas),roughnessMap:makeMap(roughCanvas),aoMap:makeMap(aoCanvas)};
}

const soilPBR=makePBRCompanions(soilHeight,soilTexture,2.8);

const ground = new THREE.Mesh(groundGeo, new THREE.MeshStandardMaterial({ color: 0xd5d0b5, map:soilTexture, normalMap:soilPBR.normalMap, normalScale:new THREE.Vector2(0.42,0.42), roughnessMap:soilPBR.roughnessMap, aoMap:soilPBR.aoMap, aoMapIntensity:0.55, bumpMap:soilHeight, bumpScale:0.045, vertexColors:true, roughness:0.94, envMapIntensity:0.32 }));
ground.receiveShadow = true; scene.add(ground);

// Seeded random generator must be initialized before any procedural river/forest props use it.
let seed = 92741;
function rand(){ seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }

const waterGeometry = new THREE.PlaneGeometry(22, 13, 112, 72);
// Darker river colour and high-resolution planar reflections give the water more visual depth.
const water = new Reflector(waterGeometry, { clipBias:0.0015, textureWidth:1024, textureHeight:1024, color:0x456e70 });
water.material.uniforms.color.value.setHex(0x456e70);
// Let the riverbed and submerged stones show through the reflective surface.
water.material.transparent=true;
water.material.opacity=0.76;
water.material.depthWrite=false;
water.material.needsUpdate=true;
water.rotation.x=-Math.PI/2;water.position.set(10,0.18,-35);water.receiveShadow=true;scene.add(water);
// Procedural riverbed PBR maps: mottled mineral sediment, fine grain and varied roughness.
function makeRiverBedMaps(){
 const size=256,albedo=document.createElement("canvas"),normal=document.createElement("canvas"),rough=document.createElement("canvas");
 albedo.width=albedo.height=normal.width=normal.height=rough.width=rough.height=size;
 const ac=albedo.getContext("2d"),nc=normal.getContext("2d"),rc=rough.getContext("2d");
 const ai=ac.createImageData(size,size),ni=nc.createImageData(size,size),ri=rc.createImageData(size,size);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const i=(y*size+x)*4;
  const wave=Math.sin(x*.11+Math.sin(y*.07)*2)*5+Math.sin(y*.19+x*.035)*4;
  const grit=(rand()-.5)*36,base=THREE.MathUtils.clamp(93+wave+grit,38,145);
  ai.data[i]=base*.72;ai.data[i+1]=base*.83;ai.data[i+2]=base*.73;ai.data[i+3]=255;
  const n=128+(rand()-.5)*38;ni.data[i]=n;ni.data[i+1]=n;ni.data[i+2]=245;ni.data[i+3]=255;
  const rv=THREE.MathUtils.clamp(190+(rand()-.5)*55,125,245);ri.data[i]=ri.data[i+1]=ri.data[i+2]=rv;ri.data[i+3]=255;
 }
 ac.putImageData(ai,0,0);nc.putImageData(ni,0,0);rc.putImageData(ri,0,0);
 const make=(canvas,srgb=false)=>{const t=new THREE.CanvasTexture(canvas);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(3,2);t.anisotropy=8;if(srgb)t.colorSpace=THREE.SRGBColorSpace;return t;};
 return {map:make(albedo,true),normalMap:make(normal),roughnessMap:make(rough)};
}
const riverBedMaps=makeRiverBedMaps();
// Subtle depth bed beneath the water: darker in the channel centre, textured at the edges.
const riverBedGeo=new THREE.PlaneGeometry(22,13,48,28);
riverBedGeo.rotateX(-Math.PI/2);
const bedPos=riverBedGeo.attributes.position,bedColors=[];
const bedNear=new THREE.Color(0x78816a),bedDeep=new THREE.Color(0x16343a);
for(let i=0;i<bedPos.count;i++){
 const x=bedPos.getX(i),edge=THREE.MathUtils.clamp(Math.abs(x)/11,0,1);
 const c=bedDeep.clone().lerp(bedNear,Math.pow(edge,.72)*.78);
 bedColors.push(c.r,c.g,c.b);
}
riverBedGeo.setAttribute("color",new THREE.Float32BufferAttribute(bedColors,3));
const riverBed=new THREE.Mesh(riverBedGeo,new THREE.MeshStandardMaterial({color:0xffffff,map:riverBedMaps.map,normalMap:riverBedMaps.normalMap,normalScale:new THREE.Vector2(.45,.45),roughnessMap:riverBedMaps.roughnessMap,vertexColors:true,roughness:.9}));
riverBed.position.set(10,0.015,-35);scene.add(riverBed);
// Rounded, naturally irregular river stones with mineral mottling and PBR surface response.
const stoneCanvas=document.createElement("canvas");stoneCanvas.width=stoneCanvas.height=256;
const stoneCtx=stoneCanvas.getContext("2d"),stonePixels=stoneCtx.createImageData(256,256);
for(let y=0;y<256;y++)for(let x=0;x<256;x++){
 const i=(y*256+x)*4,n=(rand()-.5)*44,vein=Math.sin(x*.075+Math.sin(y*.04)*2)*8;
 stonePixels.data[i]=THREE.MathUtils.clamp(105+n+vein,42,170);
 stonePixels.data[i+1]=THREE.MathUtils.clamp(116+n+vein,48,178);
 stonePixels.data[i+2]=THREE.MathUtils.clamp(108+n+vein,45,166);stonePixels.data[i+3]=255;
}
stoneCtx.putImageData(stonePixels,0,0);
const stoneAlbedo=new THREE.CanvasTexture(stoneCanvas);stoneAlbedo.colorSpace=THREE.SRGBColorSpace;stoneAlbedo.wrapS=stoneAlbedo.wrapT=THREE.RepeatWrapping;stoneAlbedo.anisotropy=8;
const riverStoneMat=new THREE.MeshPhysicalMaterial({color:0xffffff,map:stoneAlbedo,roughness:.82,metalness:.015,clearcoat:.12,clearcoatRoughness:.72,bumpMap:riverBedMaps.normalMap,bumpScale:.025});
for(let i=0;i<52;i++){
 const x=10+(rand()-.5)*18,z=-35+(rand()-.5)*9,scale=.13+rand()*.34;
 const geo=new THREE.IcosahedronGeometry(scale,2),p=geo.attributes.position;
 for(let v=0;v<p.count;v++){const k=1+(rand()-.5)*.14;p.setXYZ(v,p.getX(v)*k,p.getY(v)*(0.82+rand()*.25),p.getZ(v)*k);}
 p.needsUpdate=true;geo.computeVertexNormals();
 const stone=new THREE.Mesh(geo,riverStoneMat);
 stone.position.set(x,0.045+rand()*.045,z);stone.scale.y=.48+rand()*.34;
 stone.rotation.set(rand()*.4,rand()*Math.PI,rand()*.4);stone.receiveShadow=true;scene.add(stone);
}
// Thin physically based water coat adds screen-space transmission/refraction over planar reflections.
const waterRefractionMat=new THREE.MeshPhysicalMaterial({color:0x9ac5c3,metalness:0,roughness:.12,ior:1.333,transmission:.22,thickness:.75,clearcoat:.9,clearcoatRoughness:.1,transparent:true,opacity:.3,depthWrite:false});
const waterRefraction=new THREE.Mesh(waterGeometry,waterRefractionMat);
waterRefraction.rotation.x=-Math.PI/2;waterRefraction.position.set(10,0.195,-35);waterRefraction.renderOrder=2;scene.add(waterRefraction);
// Broken shoreline foam and small ripples soften the boundary between water and mud.
const shoreMat=new THREE.MeshBasicMaterial({color:0xc8d5c8,transparent:true,opacity:.19,depthWrite:false});
for(let i=0;i<24;i++){
 const foam=new THREE.Mesh(new THREE.TorusGeometry(.28+randSafe(i)*.5,.018,5,24),shoreMat);
 foam.rotation.x=-Math.PI/2;foam.position.set(1+(i%8)*2.55,.205,-29-Math.floor(i/8)*3.0);foam.scale.set(1.5,.65,1);scene.add(foam);
}
function randSafe(i){return ((i*37+13)%97)/97;}

// Separate forest pond: a small still-water habitat, independent from the existing river.
const pondX=-36, pondZ=24, pondY=heightAt(pondX,pondZ)-0.22;
const pondBedGeo=new THREE.CircleGeometry(5.9,72);pondBedGeo.scale(1,0.72,1);
const pondBed=new THREE.Mesh(pondBedGeo,new THREE.MeshStandardMaterial({color:0x263d32,roughness:0.96}));
pondBed.rotation.x=-Math.PI/2;pondBed.position.set(pondX,pondY-0.42,pondZ);scene.add(pondBed);
const pondWaterGeo=new THREE.CircleGeometry(5.55,96);pondWaterGeo.scale(1,0.72,1);
const pondWaterMat=new THREE.MeshPhysicalMaterial({color:0x477f79,roughness:0.19,metalness:0,ior:1.333,transmission:0.12,thickness:0.55,clearcoat:0.85,clearcoatRoughness:0.14,transparent:true,opacity:0.88,depthWrite:false});
const pondWater=new THREE.Mesh(pondWaterGeo,pondWaterMat);pondWater.rotation.x=-Math.PI/2;pondWater.position.set(pondX,pondY,pondZ);pondWater.renderOrder=1;scene.add(pondWater);
const pondShoreMat=new THREE.MeshPhysicalMaterial({color:0x6c6850,roughness:0.94});
const pondStoneMat=new THREE.MeshPhysicalMaterial({color:0x77796b,roughness:0.86,clearcoat:0.08});
for(let i=0;i<34;i++){
 const a=(i/34)*Math.PI*2+(rand()-.5)*0.16,radius=5.45+rand()*.95;
 const x=pondX+Math.cos(a)*radius,z=pondZ+Math.sin(a)*radius*0.72,size=0.12+rand()*.34;
 const stone=new THREE.Mesh(new THREE.IcosahedronGeometry(size,2),i%3===0?pondShoreMat:pondStoneMat);
 stone.position.set(x,heightAt(x,z)+0.04,z);stone.scale.set(1.25,0.48+rand()*.35,0.85);
 stone.rotation.set(rand()*0.25,rand()*Math.PI,rand()*0.2);stone.castShadow=true;stone.receiveShadow=true;scene.add(stone);
}
const lilyMat=new THREE.MeshStandardMaterial({color:0x416b3d,roughness:0.82,side:THREE.DoubleSide});
const lilyVeinMat=new THREE.MeshStandardMaterial({color:0x91a66a,roughness:0.9});
for(let i=0;i<7;i++){
 const a=rand()*Math.PI*2,r=1.1+rand()*3.1;
 const pad=new THREE.Mesh(new THREE.CircleGeometry(0.28+rand()*0.2,12,0.18,Math.PI*1.82),lilyMat);
 pad.rotation.x=-Math.PI/2;pad.rotation.z=rand()*Math.PI;pad.position.set(pondX+Math.cos(a)*r,pondY+0.025,pondZ+Math.sin(a)*r*0.72);pad.scale.set(1.25,0.8,1);scene.add(pad);
 const vein=new THREE.Mesh(new THREE.CylinderGeometry(0.008,0.008,0.17,5),lilyVeinMat);
 vein.position.copy(pad.position).add(new THREE.Vector3(0,0.012,0));vein.rotation.z=Math.PI/2;scene.add(vein);
}
const reedMat=new THREE.MeshStandardMaterial({color:0x66713b,roughness:0.9});
const reedHeadMat=new THREE.MeshStandardMaterial({color:0x79583a,roughness:1});
for(let i=0;i<38;i++){
 const a=rand()*Math.PI*2,r=5.45+rand()*0.85,x=pondX+Math.cos(a)*r,z=pondZ+Math.sin(a)*r*0.72,y=heightAt(x,z),h=0.55+rand()*0.95;
 const reed=new THREE.Mesh(new THREE.CylinderGeometry(0.018,0.035,h,6),reedMat);reed.position.set(x,y+h*0.5,z);reed.rotation.z=(rand()-.5)*0.18;scene.add(reed);
 if(i%3===0){const head=new THREE.Mesh(new THREE.CapsuleGeometry(0.045,0.2,3,6),reedHeadMat);head.position.set(x,y+h+0.08,z);scene.add(head);}
}
const pondRipples=[];
for(let i=0;i<3;i++){
 const ring=new THREE.Mesh(new THREE.RingGeometry(0.18,0.22,48),new THREE.MeshBasicMaterial({color:0xb5d5c6,transparent:true,opacity:0.22,depthWrite:false}));
 ring.rotation.x=-Math.PI/2;ring.position.set(pondX+(i-1)*1.25,pondY+0.035,pondZ+(i%2?0.7:-0.65));ring.userData.phase=i*0.34;scene.add(ring);pondRipples.push(ring);
}

// Irregular tapered trunk with subtle natural bends and surface variation.
const trunkGeo = new THREE.CylinderGeometry(0.22, 0.52, 4.8, 40, 22);
{
  const p=trunkGeo.attributes.position;
  for(let i=0;i<p.count;i++){
    const y=p.getY(i), radial=Math.sqrt(p.getX(i)*p.getX(i)+p.getZ(i)*p.getZ(i));
    const angle=Math.atan2(p.getZ(i),p.getX(i));
    const taper=1+0.035*Math.sin(y*2.4+angle*3)+0.018*Math.sin(angle*7+y*4);
    p.setX(i,p.getX(i)*taper+0.045*Math.sin(y*0.75));
    p.setZ(i,p.getZ(i)*taper+0.035*Math.cos(y*0.62));
  }
  p.needsUpdate=true;trunkGeo.computeVertexNormals();
}
enableAoUv(trunkGeo);
// Individual curved tropical leaves replace the obvious spherical low-poly canopy blobs.
function makeTropicalLeafGeometry() {
  const vertices = [], uvs = [], indices = [];
  const rows = 7;
  for (let i = 0; i <= rows; i++) {
    const t = i / rows;
    const width = Math.sin(Math.PI * t) * 0.12;
    const y = t * 0.78;
    vertices.push(-width, y, Math.sin(Math.PI*t)*0.025, 0, y, Math.sin(Math.PI*t)*0.055, width, y, Math.sin(Math.PI*t)*0.025);
    uvs.push(0,t,0.5,t,1,t);
    if (i < rows) {
      const b = i * 3;
      indices.push(b,b+3,b+1, b+1,b+3,b+4, b+1,b+4,b+2, b+2,b+4,b+5);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(vertices,3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs,2));
  geo.setIndex(indices); geo.computeVertexNormals();
  return geo;
}
const leafGeo = makeTropicalLeafGeometry();
// Procedural vertical bark grain shared by trunks.
function makeBarkTexture(){
 const c=document.createElement("canvas");c.width=256;c.height=512;const g=c.getContext("2d");g.fillStyle="#493321";g.fillRect(0,0,256,512);
 let q=9137;const rnd=()=>{q=(q*16807)%2147483647;return(q-1)/2147483646;};
 for(let i=0;i<240;i++){const x=rnd()*256,w=1+rnd()*9;g.fillStyle=["#65472d","#755235","#38291f","#8a633d","#9a7047","#b08351"][Math.floor(rnd()*6)];g.globalAlpha=.12+rnd()*.42;g.fillRect(x,0,w,512);}g.globalAlpha=1;
  // Fine fissures, flaky bark plates and broken highlights.
  for(let i=0;i<460;i++){const x=rnd()*256,y=rnd()*512;g.strokeStyle=i%2?"rgba(18,12,8,.34)":"rgba(201,158,101,.2)";g.lineWidth=.45+rnd()*1.5;g.beginPath();g.moveTo(x,y);g.lineTo(x+(rnd()-.5)*5,y+12+rnd()*52);g.stroke();}
  for(let i=0;i<95;i++){const x=rnd()*256,y=rnd()*512;g.fillStyle="rgba(20,15,9,.2)";g.beginPath();g.ellipse(x,y,1+rnd()*3,3+rnd()*8,rnd(),0,Math.PI*2);g.fill();}
 // Long split grooves, broken ridges and dark knot scars create layered bark relief.
 for(let i=0;i<210;i++){const x=rnd()*256,y=rnd()*512;g.strokeStyle=i%3?"rgba(20,14,9,.34)":"rgba(190,143,88,.22)";g.lineWidth=.6+rnd()*2.2;g.beginPath();g.moveTo(x,y);g.bezierCurveTo(x+(rnd()-.5)*8,y+35,x+(rnd()-.5)*12,y+75,x+(rnd()-.5)*5,y+110);g.stroke();}
 for(let i=0;i<18;i++){const x=rnd()*256,y=rnd()*512;g.fillStyle="rgba(24,16,10,.34)";g.beginPath();g.ellipse(x,y,2+rnd()*4,5+rnd()*10,rnd()*.5,0,Math.PI*2);g.fill();}
 const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;return t;
}
const barkTexture=makeBarkTexture();
// Procedural height detail gives bark real surface response under directional lighting.
function makeHeightTexture(baseTexture, contrast = 1) {
  const c=document.createElement("canvas");c.width=c.height=512;
  const g=c.getContext("2d");g.drawImage(baseTexture.image,0,0,512,512);
  const pixels=g.getImageData(0,0,512,512),d=pixels.data;
  for(let i=0;i<d.length;i+=4){
    const lum=(d[i]*.299+d[i+1]*.587+d[i+2]*.114)/255;
    const h=Math.max(0,Math.min(255,128+(lum-.5)*190*contrast));
    d[i]=d[i+1]=d[i+2]=h;d[i+3]=255;
  }
  g.putImageData(pixels,0,0);
  const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;
  t.repeat.copy(baseTexture.repeat);t.anisotropy=8;return t;
}
const barkHeight=makeHeightTexture(barkTexture,1.35);
const barkPBR=makePBRCompanions(barkHeight,barkTexture,3.4);
const trunkMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map:barkTexture, normalMap:barkPBR.normalMap, normalScale:new THREE.Vector2(0.72,0.72), roughnessMap:barkPBR.roughnessMap, aoMap:barkPBR.aoMap, aoMapIntensity:0.72, bumpMap:barkHeight, bumpScale:0.055, roughness:0.9, envMapIntensity:0.38 });
// Shared GLSL foliage wind: vertex-level movement keeps thousands of leaves and grass blades alive.
const foliageWindUniforms = { uFoliageTime: { value: 0 } };
function addFoliageWind(material, strength = 0.12, frequency = 1.0) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uFoliageTime = foliageWindUniforms.uFoliageTime;
    shader.vertexShader = shader.vertexShader.replace(
      "#include <common>",
      `#include <common>
       uniform float uFoliageTime;`
    );
    shader.vertexShader = shader.vertexShader.replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>
       float foliageHeight = max(position.y, 0.0);
       float foliageWave = sin((position.x * 1.7 + position.z * 1.25) * ${frequency.toFixed(2)} + uFoliageTime * 1.35);
       float foliageGust = sin(uFoliageTime * 0.47 + position.x * 0.22) * 0.45;
       transformed.x += (foliageWave * 0.72 + foliageGust) * foliageHeight * ${strength.toFixed(3)};
       transformed.z += cos(position.x * 1.4 + position.z * 1.8 + uFoliageTime) * foliageHeight * ${(strength * 0.42).toFixed(3)};`
    );
  };
  material.customProgramCacheKey = () => "jungle-foliage-wind-v1-" + strength + "-" + frequency;
  return material;
}
// Procedural broadleaf atlas: layered leaf silhouettes, midribs and fine veins.
function makeCanopyLeafTexture(){
  const c=document.createElement("canvas");c.width=c.height=512;const g=c.getContext("2d");
  g.fillStyle="#426b35";g.fillRect(0,0,512,512);
  let q=41329;const rnd=()=>{q=(q*16807)%2147483647;return(q-1)/2147483646;};
  const greens=["#244b2b","#315d32","#47783b","#5c8742","#78964a","#385f30"];
  for(let i=0;i<1050;i++){
    const x=rnd()*512,y=rnd()*512,a=(rnd()-.5)*Math.PI,w=5+rnd()*13,h=11+rnd()*25;
    g.save();g.translate(x,y);g.rotate(a);
    g.fillStyle=greens[Math.floor(rnd()*greens.length)];g.beginPath();g.ellipse(0,0,w*.48,h*.5,0,0,Math.PI*2);g.fill();
    g.strokeStyle="rgba(190,205,125,.34)";g.lineWidth=1;g.beginPath();g.moveTo(0,-h*.42);g.lineTo(0,h*.42);g.stroke();
    for(let v=-1;v<=1;v++){g.beginPath();g.moveTo(0,v*h*.13);g.lineTo(v*w*.34,v*h*.13-h*.13);g.moveTo(0,v*h*.13);g.lineTo(-v*w*.34,v*h*.13+h*.13);g.stroke();}
    g.restore();
  }
  const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;return t;
}
const canopyLeafTexture=makeCanopyLeafTexture();
const canopyLeafHeight=makeHeightTexture(canopyLeafTexture,0.48);
const leafMats = [0x315c35, 0x3d7040, 0x527b3c, 0x294d32].map(color => new THREE.MeshPhysicalMaterial({ color, map:canopyLeafTexture, bumpMap:canopyLeafHeight, bumpScale:0.018, roughness:0.9, sheen:0.12, sheenColor:0x78965a, sheenRoughness:0.96, envMapIntensity:0.28, side:THREE.DoubleSide }));
leafMats.forEach((material) => addFoliageWind(material, 0.16, 0.82));
const animatedTrees = [];
for (let i = 0; i < 82; i++) {
  const a = rand() * Math.PI * 2, r = 13 + rand() * 91;
  const x = Math.cos(a) * r, z = Math.sin(a) * r;
  if (Math.abs(x - 10) < 13 && Math.abs(z + 35) < 9) continue;
  const y = heightAt(x,z);
  const tree = new THREE.Group();
  const trunk = new THREE.Mesh(trunkGeo, trunkMat);
  trunk.position.y = 2.3; trunk.castShadow = true; trunk.receiveShadow = true; tree.add(trunk);
  // Sculpted buttress roots: curved flares with tapered tips, merging into the trunk base.
  for (let rootIndex = 0; rootIndex < 7; rootIndex++) {
    const angle = rootIndex * Math.PI * 2 / 7 + rand() * 0.22;
    const dx = Math.cos(angle), dz = Math.sin(angle), reach = 0.95 + rand() * 0.42;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(dx*.16,.95,dz*.16),
      new THREE.Vector3(dx*.34,.66,dz*.34),
      new THREE.Vector3(dx*.68,.24,dz*.68),
      new THREE.Vector3(dx*reach,.055,dz*reach)
    ]);
    const root = new THREE.Mesh(new THREE.TubeGeometry(curve,18,0.13,8,false),trunkMat);
    root.scale.set(1.05,1,1.05);root.castShadow=true;root.receiveShadow=true;tree.add(root);
    const rootRidge = new THREE.Mesh(new THREE.CylinderGeometry(.025,.09,.8,8),trunkMat);
    rootRidge.position.set(dx*.52,.36,dz*.52);rootRidge.rotation.z=dx*.72;rootRidge.rotation.x=-dz*.72;
    rootRidge.castShadow=true;tree.add(rootRidge);
  }
  // Small moss pads cling to the shaded lower bark.
  const mossMat = new THREE.MeshStandardMaterial({color:0x405c32,roughness:1, bumpScale:0.04});
  for(let mossIndex=0;mossIndex<3;mossIndex++){
    const ma=mossIndex*Math.PI*2/3+rand()*.4;
    const moss=new THREE.Mesh(new THREE.SphereGeometry(.22,10,7),mossMat);
    moss.scale.set(.72,.42,.18);moss.position.set(Math.cos(ma)*.235,.72+rand()*.45,Math.sin(ma)*.235);
    moss.rotation.y=ma;moss.receiveShadow=true;tree.add(moss);
  }
  // Tapered limbs create a branching silhouette beneath the canopy.
  for (let branchIndex = 0; branchIndex < 7; branchIndex++) {
    const angle = branchIndex * 2.399;
    const start = new THREE.Vector3(Math.cos(angle) * 0.08, 2.25 + (branchIndex % 3) * 0.48, Math.sin(angle) * 0.08);
    const end = new THREE.Vector3(Math.cos(angle) * (1.15 + rand() * 0.45), 3.35 + (branchIndex % 3) * 0.48, Math.sin(angle) * (1.15 + rand() * 0.45));
    const delta = new THREE.Vector3().subVectors(end, start);
    const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.16, delta.length(), 10, 2), trunkMat);
    branch.position.copy(start).add(end).multiplyScalar(0.5);
    branch.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize());
    branch.castShadow = true; branch.receiveShadow = true; tree.add(branch);
  }
  // One consolidated canopy batch per tree: hundreds of individually posed leaves,
  // but far fewer draw calls than separate cluster meshes.
  const leafBatch = new THREE.InstancedMesh(leafGeo, leafMats[0], 540);
  const leafDummy = new THREE.Object3D();
  let leafIndex = 0;
  for (let cluster = 0; cluster < 9; cluster++) {
    const centerAngle = cluster * 2.399;
    const ring = cluster === 0 ? 0 : 0.72 + rand() * 0.68;
    const center = new THREE.Vector3(Math.cos(centerAngle)*ring, 3.2+(cluster%4)*0.62, Math.sin(centerAngle)*ring);
    for (let localLeaf = 0; localLeaf < 60; localLeaf++) {
      const azimuth = rand()*Math.PI*2, elevation = (rand()-0.38)*1.35, radius = 0.18+rand()*0.72;
      leafDummy.position.set(center.x+Math.cos(azimuth)*radius,center.y+Math.sin(elevation)*radius,center.z+Math.sin(azimuth)*radius);
      leafDummy.rotation.set(-0.45+rand()*0.9,azimuth,(rand()-0.5)*0.8);
      const size=0.32+rand()*0.22;
      leafDummy.scale.set(size,size*(0.8+rand()*0.45),size);
      leafDummy.updateMatrix(); leafBatch.setMatrixAt(leafIndex,leafDummy.matrix);
      leafBatch.setColorAt(leafIndex,new THREE.Color().setHSL(0.25+rand()*0.08,0.42+rand()*0.22,0.27+rand()*0.2));
      leafIndex++;
    }
  }
  leafBatch.instanceMatrix.needsUpdate=true;
  if(leafBatch.instanceColor)leafBatch.instanceColor.needsUpdate=true;
  leafBatch.castShadow=true;leafBatch.receiveShadow=true;tree.add(leafBatch);
  // Thin hanging lianas add vertical detail and depth beneath the canopy.
  for(let vineIndex=0;vineIndex<3;vineIndex++){
    const va=vineIndex*Math.PI*2/3+rand()*0.5, vr=0.65+rand()*0.45;
    const points=[
      new THREE.Vector3(Math.cos(va)*vr,4.9,Math.sin(va)*vr),
      new THREE.Vector3(Math.cos(va)*vr*1.15,3.9,Math.sin(va)*vr*1.15),
      new THREE.Vector3(Math.cos(va+0.12)*vr,2.8-rand()*0.45,Math.sin(va+0.12)*vr)
    ];
    const vineCurve=new THREE.CatmullRomCurve3(points);
    const vine=new THREE.Mesh(new THREE.TubeGeometry(vineCurve,12,0.018,5,false),new THREE.MeshStandardMaterial({color:0x344d28,roughness:0.96}));
    vine.castShadow=true;tree.add(vine);
  }
  tree.position.set(x, y, z); tree.rotation.y = rand() * Math.PI * 2; tree.scale.setScalar(0.75 + rand() * 0.8); scene.add(tree); animatedTrees.push({ tree, phase: rand() * Math.PI * 2, sway: 0.012 + rand() * 0.018 });
}
// Separate weathered stone material: mineral mottling, granular roughness and chipped edges.
function makeRockTexture(){
  const c=document.createElement("canvas");c.width=c.height=1024;const g=c.getContext("2d");
  // Cool grey mineral base with subtle warm sediment layers.
  const grad=g.createLinearGradient(0,0,1024,1024);
  grad.addColorStop(0,"#777b78");grad.addColorStop(.28,"#555b59");grad.addColorStop(.58,"#77756b");grad.addColorStop(1,"#414b4a");
  g.fillStyle=grad;g.fillRect(0,0,1024,1024);
  let q=98231;const rnd=()=>{q=(q*16807)%2147483647;return(q-1)/2147483646;};
  // Broad mineral clouds and weathered discoloration.
  for(let i=0;i<1900;i++){
    const x=rnd()*1024,y=rnd()*1024,rx=8+rnd()*42,ry=5+rnd()*27;
    const tone=Math.floor(75+rnd()*105);
    g.fillStyle=i%3===0?`rgba(35,43,42,${.025+rnd()*.075})`:`rgba(${tone},${tone},${tone-5},${.025+rnd()*.085})`;
    g.beginPath();g.ellipse(x,y,rx,ry,rnd()*Math.PI,0,Math.PI*2);g.fill();
  }
  // Fine crystalline grains, quartz flecks and dark inclusions.
  for(let i=0;i<26000;i++){
    const x=rnd()*1024,y=rnd()*1024,r=.25+rnd()*1.7,v=Math.floor(75+rnd()*145);
    g.fillStyle=i%4===0?`rgba(27,32,31,${.10+rnd()*.28})`:i%5===0?`rgba(205,204,188,${.12+rnd()*.32})`:`rgba(${v},${v+2},${v-4},${.07+rnd()*.22})`;
    g.beginPath();g.ellipse(x,y,r*1.4,r,rnd()*Math.PI,0,Math.PI*2);g.fill();
  }
  // Layered mineral veins, fractured seams and branching hairline cracks.
  for(let i=0;i<145;i++){
    const x=rnd()*1024,y=rnd()*1024,dx=(rnd()-.5)*150,dy=45+rnd()*210;
    g.strokeStyle=i%3===0?"rgba(194,190,168,.28)":"rgba(25,31,30,.34)";
    g.lineWidth=.6+rnd()*2.8;g.beginPath();g.moveTo(x,y);
    g.bezierCurveTo(x+dx*.3,y+dy*.25,x-dx*.2,y+dy*.72,x+dx,y+dy);g.stroke();
    if(i%4===0){g.strokeStyle="rgba(26,31,29,.25)";g.lineWidth=.65;g.beginPath();g.moveTo(x+dx*.3,y+dy*.35);g.lineTo(x+dx*.3+12+rnd()*24,y+dy*.35+18+rnd()*32);g.stroke();}
  }
  // Soft moss/lichen staining concentrated in broken, irregular patches.
  for(let i=0;i<115;i++){
    const x=rnd()*1024,y=rnd()*1024,rx=5+rnd()*23,ry=4+rnd()*16;
    g.fillStyle=i%2?"rgba(91,111,70,.16)":"rgba(157,143,103,.12)";
    g.beginPath();g.ellipse(x,y,rx,ry,rnd()*Math.PI,0,Math.PI*2);g.fill();
  }
  // Micro-pitting and chipped mineral edges.
  for(let i=0;i<950;i++){
    const x=rnd()*1024,y=rnd()*1024,r=1+rnd()*4;
    g.fillStyle="rgba(18,23,22,"+(.10+rnd()*.22)+")";g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill();
    g.strokeStyle="rgba(205,202,185,.20)";g.lineWidth=.55;g.beginPath();g.arc(x-r*.25,y-r*.2,r*.7,.2,2.5);g.stroke();
  }
  const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;return t;
}
const rockTexture=makeRockTexture();
const rockHeight=makeHeightTexture(rockTexture,1.55);
const rockPBR=makePBRCompanions(rockHeight,rockTexture,4.1);
const rockMat = new THREE.MeshStandardMaterial({color:0xffffff,map:rockTexture,roughness:0.94,roughnessMap:rockPBR.roughnessMap,normalMap:rockPBR.normalMap,normalScale:new THREE.Vector2(.92,.92),aoMap:rockPBR.aoMap,aoMapIntensity:.92,metalness:0.015,bumpMap:rockHeight,bumpScale:.065});
for (let i = 0; i < 145; i++) {
  const a=rand()*Math.PI*2,r=7+rand()*94,base=.28+rand()*1.05;
  const geo=new THREE.DodecahedronGeometry(base,2);
  const p=geo.attributes.position;
  for(let v=0;v<p.count;v++){
    const wobble=1+(rand()-.5)*.16;
    p.setXYZ(v,p.getX(v)*wobble,p.getY(v)*(0.82+rand()*.28),p.getZ(v)*wobble);
  }
  p.needsUpdate=true;geo.computeVertexNormals();enableAoUv(geo);
  const rock=new THREE.Mesh(geo,rockMat),x=Math.cos(a)*r,z=Math.sin(a)*r;
  rock.position.set(x,heightAt(x,z)+base*.24,z);
  rock.rotation.set(rand()*.45,rand()*Math.PI,rand()*.45);
  rock.scale.set(.85+rand()*.55,.55+rand()*.55,.78+rand()*.58);
  rock.castShadow=true;rock.receiveShadow=true;scene.add(rock);
}


// FOREST FLOOR DETAIL INSTANCES: fallen leaves, small twigs and scattered litter.
{
  const leafGeo = new THREE.PlaneGeometry(0.34, 0.19, 2, 3);
  const lp = leafGeo.attributes.position;
  for (let i=0;i<lp.count;i++) {
    const x=lp.getX(i), y=lp.getY(i);
    lp.setZ(i, Math.sin((x/0.34+0.5)*Math.PI)*0.025*(1-Math.abs(y)/0.19));
  }
  leafGeo.computeVertexNormals();
  leafGeo.rotateX(-Math.PI/2);
  const leafMat = new THREE.MeshStandardMaterial({
    color:0xffffff, roughness:0.96, side:THREE.DoubleSide,
    vertexColors:false, envMapIntensity:0.12
  });
  const leafCount=1050;
  const leaves=new THREE.InstancedMesh(leafGeo,leafMat,leafCount);
  const dummy=new THREE.Object3D();
  const palette=[0x5b4b2c,0x77613a,0x3d542d,0x8a7044,0x4b422b,0x68713a];
  for(let i=0;i<leafCount;i++){
    const a=rand()*Math.PI*2, r=5+Math.sqrt(rand())*101;
    const x=Math.cos(a)*r+(rand()-.5)*5;
    const z=Math.sin(a)*r+(rand()-.5)*5;
    dummy.position.set(x,heightAt(x,z)+0.035+rand()*0.018,z);
    dummy.rotation.set((rand()-.5)*0.18,rand()*Math.PI*2,(rand()-.5)*0.18);
    const s=0.55+rand()*1.15;
    dummy.scale.set(s,s,s*(0.7+rand()*.45));
    dummy.updateMatrix();
    leaves.setMatrixAt(i,dummy.matrix);
    leaves.setColorAt(i,new THREE.Color(palette[Math.floor(rand()*palette.length)]));
  }
  leaves.instanceMatrix.needsUpdate=true;
  if(leaves.instanceColor) leaves.instanceColor.needsUpdate=true;
  leaves.receiveShadow=true;
  scene.add(leaves);

  // Thin weathered sticks, distributed sparsely so the ground stays readable.
  const twigGeo=new THREE.CylinderGeometry(0.012,0.022,1,5,1);
  const twigMat=new THREE.MeshStandardMaterial({color:0x493522,roughness:1});
  const twigCount=190;
  const twigs=new THREE.InstancedMesh(twigGeo,twigMat,twigCount);
  const axis=new THREE.Vector3(0,1,0);
  for(let i=0;i<twigCount;i++){
    const a=rand()*Math.PI*2,r=7+Math.sqrt(rand())*96;
    const x=Math.cos(a)*r,z=Math.sin(a)*r;
    const length=0.28+rand()*0.9;
    dummy.position.set(x,heightAt(x,z)+0.045,z);
    dummy.quaternion.setFromUnitVectors(axis,new THREE.Vector3((rand()-.5)*0.16,1,(rand()-.5)*0.16).normalize());
    dummy.rotation.y=rand()*Math.PI*2;
    dummy.scale.set(0.7+rand()*.6,length,0.7+rand()*.6);
    dummy.updateMatrix();
    twigs.setMatrixAt(i,dummy.matrix);
  }
  twigs.instanceMatrix.needsUpdate=true;
  twigs.receiveShadow=true;
  scene.add(twigs);
}

// Dense, fine tropical grass tufts with individually curved, tapered blades.
const grassGeometry = new THREE.BufferGeometry();
const bladePositions = [], bladeUvs = [], bladeIndices = [];
let grassVertex = 0;
for (let blade = 0; blade < 8; blade++) {
  const angle = blade * 2.399 + rand() * 0.24;
  const height = 0.34 + rand() * 0.48;
  const spread = 0.045 + rand() * 0.12;
  const bend = (rand() - 0.5) * 0.22;
  const dx = Math.cos(angle), dz = Math.sin(angle);
  const width = 0.018 + rand() * 0.014;
  const base = grassVertex;
  for (let row = 0; row <= 4; row++) {
    const t = row / 4;
    const taper = Math.pow(1 - t, 0.82);
    const side = width * taper;
    const outward = spread * t + bend * t * t;
    const cx = dx * outward, cz = dz * outward;
    const cy = height * t;
    bladePositions.push(cx-dz*side,cy,cz+dx*side, cx+dz*side,cy,cz-dx*side);
    bladeUvs.push(0,t,1,t);
    if (row < 4) {
      const b = base + row * 2;
      bladeIndices.push(b,b+1,b+2,b+1,b+3,b+2);
    }
  }
  grassVertex += 10;
}
grassGeometry.setAttribute("position",new THREE.Float32BufferAttribute(bladePositions,3));
grassGeometry.setAttribute("uv",new THREE.Float32BufferAttribute(bladeUvs,2));
grassGeometry.setIndex(bladeIndices);
grassGeometry.computeVertexNormals();
// Layered green variation and fine blade streaks in the procedural grass atlas.
function makeGrassTexture(){
  const c=document.createElement("canvas");c.width=512;c.height=512;const g=c.getContext("2d");
  const grad=g.createLinearGradient(0,0,512,512);grad.addColorStop(0,"#344f27");grad.addColorStop(.48,"#789348");grad.addColorStop(1,"#b1ad65");g.fillStyle=grad;g.fillRect(0,0,512,512);
  let q=78123;const rnd=()=>{q=(q*16807)%2147483647;return(q-1)/2147483646;};
  for(let i=0;i<1900;i++){
    const x=rnd()*512,y=rnd()*512,h=24+rnd()*190;
    g.strokeStyle=["rgba(20,48,20,.42)","rgba(154,185,83,.48)","rgba(207,197,112,.28)","rgba(53,91,37,.38)"][Math.floor(rnd()*4)];
    g.lineWidth=.5+rnd()*2.2;g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(x+(rnd()-.5)*15,y-h*.5,x+(rnd()-.5)*22,y-h);g.stroke();
  }
  const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;return t;
}
const grassTexture=makeGrassTexture();
const grassHeight=makeHeightTexture(grassTexture,0.34);
const grassMaterial = new THREE.MeshPhysicalMaterial({ color: 0xffffff, map:grassTexture, bumpMap:grassHeight, bumpScale:0.009, roughness:0.96, sheen:0.16, sheenColor:0x9aa96a, sheenRoughness:0.98, side:THREE.DoubleSide });
addFoliageWind(grassMaterial, 0.24, 1.15);
const grassCount = 14000;
const grass = new THREE.InstancedMesh(grassGeometry, grassMaterial, grassCount);
const grassDummy = new THREE.Object3D();
const grassColor = new THREE.Color();
for (let i = 0; i < grassCount; i++) {
  const a = rand() * Math.PI * 2, r = 7 + rand() * 95;
  const x = Math.cos(a) * r, z = Math.sin(a) * r;
  if (Math.abs(x - 10) < 13 && Math.abs(z + 35) < 9) { grassDummy.position.set(1000, -100, 1000); }
  else { grassDummy.position.set(x, heightAt(x,z), z); }
  grassDummy.rotation.set(0,rand()*Math.PI*2,(rand()-0.5)*0.16);
  const scale = 0.72 + rand() * 0.62;
  grassDummy.scale.set(scale,scale,scale);
  grassDummy.updateMatrix();
  grass.setMatrixAt(i, grassDummy.matrix);
  grassColor.setHSL(0.22 + rand() * 0.075, 0.42 + rand() * 0.2, 0.34 + rand() * 0.16);
  grass.setColorAt(i, grassColor);
}
grass.instanceMatrix.needsUpdate = true;


// Shared procedural PBR texture set for the city: concrete, plaster, asphalt and masonry.
function makeCityPBRMaterial(baseHex,kind="concrete",repeatX=2,repeatY=2){
  const size=512,canvas=document.createElement("canvas");canvas.width=canvas.height=size;
  const ctx=canvas.getContext("2d"),base=new THREE.Color(baseHex);
  const channel=v=>Math.round(THREE.MathUtils.clamp(v,0,1)*255);
  ctx.fillStyle="#"+base.getHexString();ctx.fillRect(0,0,size,size);
  let q=(baseHex+kind.length*9773) % 2147483647;if(q<1)q=8173;
  const rnd=()=>{q=(q*16807)%2147483647;return(q-1)/2147483646;};
  // Fine grain, pores, weather streaks and aggregate flecks vary by surface type.
  for(let i=0;i<(kind==="asphalt"?11500:kind==="plaster"?4200:6800);i++){
    const x=rnd()*size,y=rnd()*size,r=kind==="asphalt"?.4+rnd()*2.8:.5+rnd()*3.8;
    const shade=(rnd()-.5)*(kind==="asphalt"?.22:.16);
    ctx.fillStyle=shade>0?"rgba(225,220,202,"+Math.abs(shade)+")":"rgba(20,24,22,"+Math.abs(shade)+")";
    ctx.beginPath();ctx.ellipse(x,y,r*(.7+rnd()),r*(.6+rnd()),rnd()*Math.PI,0,Math.PI*2);ctx.fill();
  }
  if(kind==="plaster"||kind==="concrete"||kind==="masonry"){
    for(let i=0;i<180;i++){
      const x=rnd()*size,y=rnd()*size;
      ctx.strokeStyle="rgba(35,32,27,"+(.035+rnd()*.09)+")";ctx.lineWidth=.5+rnd()*1.4;
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+(rnd()-.5)*8,y+5+rnd()*34);ctx.stroke();
    }
  }
  if(kind==="masonry"){
    ctx.strokeStyle="rgba(45,40,33,.28)";ctx.lineWidth=2;
    for(let y=0,row=0;y<size;y+=42,row++){
      ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(size,y);ctx.stroke();
      for(let x=(row%2)*38;x<size;x+=76){ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x,y+42);ctx.stroke();}
    }
  }
  const albedo=new THREE.CanvasTexture(canvas);albedo.colorSpace=THREE.SRGBColorSpace;
  albedo.wrapS=albedo.wrapT=THREE.RepeatWrapping;albedo.repeat.set(repeatX,repeatY);albedo.anisotropy=8;
  const height=makeHeightTexture(albedo,kind==="asphalt"?.8:1.15);
  const maps=makePBRCompanions(height,albedo,kind==="asphalt"?3.4:2.5);
  return new THREE.MeshStandardMaterial({color:0xffffff,map:albedo,normalMap:maps.normalMap,normalScale:new THREE.Vector2(kind==="asphalt"?.38:.78,kind==="asphalt"?.38:.78),roughnessMap:maps.roughnessMap,aoMap:maps.aoMap,aoMapIntensity:.62,bumpMap:height,bumpScale:kind==="asphalt"?.022:.052,roughness:kind==="asphalt"?.96:.88,metalness:0,envMapIntensity:.42});
}
const cityAsphaltPBR=makeCityPBRMaterial(0x343a39,"asphalt",5,1.4);
const cityConcretePBR=makeCityPBRMaterial(0x858477,"concrete",3,3);
const cityPlasterPBR=[
  makeCityPBRMaterial(0xb1ad9e,"plaster",2,2),
  makeCityPBRMaterial(0xb8aa94,"plaster",2,2),
  makeCityPBRMaterial(0x929e9a,"concrete",2,2),
  makeCityPBRMaterial(0xc0b8a5,"plaster",2,2),
  makeCityPBRMaterial(0x9eaaa4,"concrete",2,2),
  makeCityPBRMaterial(0xb4b0a1,"masonry",2,2)
];
const cityRoofPBR=makeCityPBRMaterial(0x555b57,"concrete",2,2);
const cityPavementPBR=makeCityPBRMaterial(0x8b897c,"concrete",4,2);

// SMALL CITY ON THE EASTERN OUTSKIRTS: a low-rise edge district beyond the dense jungle.
{
  const cityX=82, cityZ=2;
  const asphaltMat=cityAsphaltPBR;
  const road=new THREE.Mesh(new THREE.PlaneGeometry(72,7),asphaltMat);
  road.rotation.x=-Math.PI/2;road.position.set(72,heightAt(72,cityZ)+0.035,cityZ);scene.add(road);
  const shoulderMat=cityConcretePBR;
  for(const side of [-1,1]){
    const shoulder=new THREE.Mesh(new THREE.PlaneGeometry(72,1.25),shoulderMat);
    shoulder.rotation.x=-Math.PI/2;shoulder.position.set(72,heightAt(72,cityZ+side*4.05)+0.02,cityZ+side*4.05);scene.add(shoulder);
  }
  const lineMat=new THREE.MeshBasicMaterial({color:0xd7c99a});
  for(let x=39;x<108;x+=8){
    const dash=new THREE.Mesh(new THREE.PlaneGeometry(3.2,0.13),lineMat);
    dash.rotation.x=-Math.PI/2;dash.position.set(x,heightAt(x,cityZ)+0.065,cityZ);scene.add(dash);
  }
  const facades=[0xaaa99b,0xb7aa94,0x8f9b98,0xc0b8a5,0x9caaa5,0xb5b1a2];
  const windowMats=[
    new THREE.MeshStandardMaterial({color:0x263d48,roughness:0.3,metalness:0.12,emissive:0x101d25}),
    new THREE.MeshStandardMaterial({color:0x78918e,roughness:0.28,metalness:0.18})
  ];
  const roofMat=cityRoofPBR;
  const buildingSpecs=[
    [59,-15,7,9,8],[66,15,8,12,9],[76,-18,10,15,10],[80,17,9,11,8],
    [91,-15,11,19,12],[96,13,9,14,10],[105,-4,8,10,9],[108,19,7,8,8],
    [73,1,8,8,8],[87,5,10,25,11]
  ];
  for(let bi=0;bi<buildingSpecs.length;bi++){
    const [x,z,w,h,d]=buildingSpecs[bi],base=heightAt(x,z);
    const group=new THREE.Group();
    const facade=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),cityPlasterPBR[bi%cityPlasterPBR.length]);
    facade.position.y=h/2;facade.castShadow=true;facade.receiveShadow=true;group.add(facade);
    const roof=new THREE.Mesh(new THREE.BoxGeometry(w+0.18,0.22,d+0.18),roofMat);
    roof.position.y=h+0.11;roof.castShadow=true;group.add(roof);
    // Repeated inset-looking window panels on each visible facade.
    const cols=Math.max(2,Math.floor(w/2.1)),rows=Math.max(2,Math.floor(h/2.5));
    for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){
      const wx=-w/2+(col+0.5)*w/cols,wy=1.05+row*2.15;
      if(wy>h-0.65)continue;
      const win=new THREE.Mesh(new THREE.PlaneGeometry(Math.min(0.82,w/cols*0.58),0.95),windowMats[(bi+row+col)%2]);
      win.position.set(wx,wy,d/2+0.012);group.add(win);
      const sideWin=new THREE.Mesh(new THREE.PlaneGeometry(Math.min(0.82,d/Math.max(2,Math.floor(d/2))*0.58),0.95),windowMats[(bi+row+col+1)%2]);
      sideWin.rotation.y=Math.PI/2;sideWin.position.set(w/2+0.012,wy,-d/2+(col%Math.max(2,Math.floor(d/2))+0.5)*2);group.add(sideWin);
    }
    // Small rooftop water tank / utility room gives the skyline a lived-in silhouette.
    if(bi%3===0){
      const utility=new THREE.Mesh(new THREE.BoxGeometry(w*.32,1.05,d*.3),roofMat);
      utility.position.set(w*.2,h+.72,-d*.16);group.add(utility);
    }
    group.position.set(x,base,z);scene.add(group);
  }
  // Street lamps and roadside trees mark the transition from forest to town.
  const poleMat=new THREE.MeshStandardMaterial({color:0x343c3a,metalness:0.62,roughness:0.42});
  const lampMat=new THREE.MeshStandardMaterial({color:0xe7d9a9,emissive:0x8b7444,emissiveIntensity:0.28});
  for(let i=0;i<6;i++){
    const x=43+i*11,z=cityZ+(i%2?5.25:-5.25),y=heightAt(x,z);
    const pole=new THREE.Mesh(new THREE.CylinderGeometry(.055,.075,4.4,8),poleMat);
    pole.position.set(x,y+2.2,z);scene.add(pole);
    const arm=new THREE.Mesh(new THREE.BoxGeometry(.85,.07,.07),poleMat);
    arm.position.set(x+.35,y+4.25,z);scene.add(arm);
    const lamp=new THREE.Mesh(new THREE.BoxGeometry(.38,.12,.22),lampMat);
    lamp.position.set(x+.72,y+4.18,z);scene.add(lamp);
  }
  // A few small roadside trees soften the hard boundary between buildings and forest.
  const vergeMat=new THREE.MeshStandardMaterial({color:0x42613a,roughness:0.95});
  for(let i=0;i<7;i++){
    const x=48+i*8,z=i%2?8.1:-8.1,y=heightAt(x,z);
    const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.12,.2,2.4,8),trunkMat);
    trunk.position.set(x,y+1.2,z);scene.add(trunk);
    const crown=new THREE.Mesh(new THREE.SphereGeometry(1.25,12,9),vergeMat);
    crown.position.set(x,y+3,z);crown.scale.set(1.05,1.2,1);scene.add(crown);
  }
}


// CITY 3D ARCHITECTURE PASS: layered facades, framed glazing, balconies,
// entrances, rooftop equipment, sidewalks and street-level detail.
{
  const specs=[
    [59,-15,7,9,8],[66,15,8,12,9],[76,-18,10,15,10],[80,17,9,11,8],
    [91,-15,11,19,12],[96,13,9,14,10],[105,-4,8,10,9],[108,19,7,8,8],
    [73,1,8,8,8],[87,5,10,25,11]
  ];
  const frameMat=new THREE.MeshStandardMaterial({color:0xddd7c5,roughness:.72});
  const glassMat=new THREE.MeshPhysicalMaterial({color:0x6d9da5,metalness:.22,roughness:.19,clearcoat:.85,clearcoatRoughness:.12});
  const darkGlass=new THREE.MeshPhysicalMaterial({color:0x263e49,metalness:.28,roughness:.24,clearcoat:.65});
  const concreteMat=cityConcretePBR;
  const metalMat=new THREE.MeshStandardMaterial({color:0x3e4948,metalness:.72,roughness:.38});
  const doorMat=new THREE.MeshStandardMaterial({color:0x493a2b,roughness:.72});
  const signMat=new THREE.MeshStandardMaterial({color:0x263c3b,roughness:.6,metalness:.12});
  const trimMat=new THREE.MeshStandardMaterial({color:0xc6bda8,roughness:.84});
  for(let bi=0;bi<specs.length;bi++){
    const [x,z,w,h,d]=specs[bi],base=heightAt(x,z);
    // Main entrance, recessed surround and raised entry steps.
    const doorW=Math.min(1.45,w*.24);
    const entry=new THREE.Mesh(new THREE.BoxGeometry(doorW+.28,2.45,.12),frameMat);
    entry.position.set(x-w*.18,base+1.225,z+d/2+.075);scene.add(entry);
    const door=new THREE.Mesh(new THREE.BoxGeometry(doorW,2.25,.07),doorMat);
    door.position.set(x-w*.18,base+1.125,z+d/2+.15);scene.add(door);
    const handle=new THREE.Mesh(new THREE.SphereGeometry(.045,8,6),metalMat);
    handle.position.set(x-w*.18+doorW*.34,base+1.1,z+d/2+.2);scene.add(handle);
    const step=new THREE.Mesh(new THREE.BoxGeometry(doorW+1.1,.16,.72),concreteMat);
    step.position.set(x-w*.18,base+.08,z+d/2+.48);scene.add(step);
    // Projecting window frames and reflective inset glass on the street facade.
    const cols=Math.max(2,Math.floor(w/2.25)),rows=Math.max(2,Math.floor((h-1.4)/2.45));
    for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){
      const wx=x-w/2+(col+.5)*w/cols,wy=base+1.25+row*2.25;
      if(wy>base+h-1.05)continue;
      const ww=Math.min(1.12,w/cols*.76),wh=1.28;
      const frame=new THREE.Mesh(new THREE.BoxGeometry(ww+.16,wh+.16,.13),frameMat);
      frame.position.set(wx,wy,z+d/2+.09);scene.add(frame);
      const pane=new THREE.Mesh(new THREE.PlaneGeometry(ww,wh),bi%3===0?darkGlass:glassMat);
      pane.position.set(wx,wy,z+d/2+.165);scene.add(pane);
      const mullion=new THREE.Mesh(new THREE.BoxGeometry(.045,wh,.035),trimMat);
      mullion.position.set(wx,wy,z+d/2+.19);scene.add(mullion);
      const sill=new THREE.Mesh(new THREE.BoxGeometry(ww+.3,.1,.28),concreteMat);
      sill.position.set(wx,wy-wh/2-.09,z+d/2+.19);scene.add(sill);
      // Slim balcony slabs and railings on selected upper floors.
      if((bi+row+col)%4===0 && row>0){
        const balcony=new THREE.Mesh(new THREE.BoxGeometry(ww+.65,.14,.72),concreteMat);
        balcony.position.set(wx,wy-.76,z+d/2+.42);scene.add(balcony);
        const rail=new THREE.Mesh(new THREE.BoxGeometry(ww+.55,.055,.055),metalMat);
        rail.position.set(wx,wy-.22,z+d/2+.73);scene.add(rail);
        for(let post=0;post<4;post++){
          const p=new THREE.Mesh(new THREE.CylinderGeometry(.022,.022,.52,6),metalMat);
          p.position.set(wx-(ww+.45)/2+post*(ww+.45)/3,wy-.49,z+d/2+.73);scene.add(p);
        }
      }
    }
    // Horizontal floor bands and corner pilasters add architectural scale.
    for(let floor=1;floor<Math.floor(h/3);floor++){
      const band=new THREE.Mesh(new THREE.BoxGeometry(w+.12,.095,d+.12),trimMat);
      band.position.set(x,base+floor*2.85,z);scene.add(band);
    }
    for(const sx of [-1,1]){
      const pilaster=new THREE.Mesh(new THREE.BoxGeometry(.16,h,d+.12),concreteMat);
      pilaster.position.set(x+sx*(w/2-.12),base+h/2,z);scene.add(pilaster);
    }
    // Roof parapet, service pipes and rooftop water tank.
    const parapet=new THREE.Mesh(new THREE.BoxGeometry(w+.28,.48,d+.28),concreteMat);
    parapet.position.set(x,base+h+.24,z);scene.add(parapet);
    const roofTop=new THREE.Mesh(new THREE.BoxGeometry(w-.25,.08,d-.25),trimMat);
    roofTop.position.set(x,base+h+.5,z);scene.add(roofTop);
    const tank=new THREE.Mesh(new THREE.CylinderGeometry(.62,.68,1.45,16),new THREE.MeshStandardMaterial({color:0x536b70,metalness:.38,roughness:.48}));
    tank.position.set(x+w*.23,base+h+1.27,z-d*.18);scene.add(tank);
    const tankCap=new THREE.Mesh(new THREE.CylinderGeometry(.64,.64,.12,16),metalMat);
    tankCap.position.set(x+w*.23,base+h+2.05,z-d*.18);scene.add(tankCap);
    // Small signboard and canopy for street-facing buildings.
    if(bi%2===0){
      const canopy=new THREE.Mesh(new THREE.BoxGeometry(w*.62,.16,.95),signMat);
      canopy.position.set(x,base+3.15,z+d/2+.55);scene.add(canopy);
      const sign=new THREE.Mesh(new THREE.BoxGeometry(w*.56,.58,.1),signMat);
      sign.position.set(x,base+4.05,z+d/2+.12);scene.add(sign);
      for(let awn=0;awn<3;awn++){
        const support=new THREE.Mesh(new THREE.CylinderGeometry(.035,.035,.82,6),metalMat);
        support.position.set(x-w*.25+awn*w*.25,base+2.65,z+d/2+.83);scene.add(support);
      }
    }
    // Exterior AC condenser units and drain pipes.
    if(bi%3!==1){
      const ac=new THREE.Mesh(new THREE.BoxGeometry(.85,.58,.38),new THREE.MeshStandardMaterial({color:0x9a9c94,metalness:.25,roughness:.7}));
      ac.position.set(x+w*.27,base+2.15,z+d/2+.27);scene.add(ac);
      const fan=new THREE.Mesh(new THREE.CylinderGeometry(.19,.19,.035,12),metalMat);
      fan.rotation.x=Math.PI/2;fan.position.set(x+w*.27,base+2.15,z+d/2+.48);scene.add(fan);
    }
  }
  // Raised pavements and kerbs run along both sides of the town road.
  const pavementMat=cityPavementPBR;
  const kerbMat=new THREE.MeshStandardMaterial({color:0xb8b4a4,roughness:.9});
  for(const side of [-1,1]){
    const sidewalk=new THREE.Mesh(new THREE.BoxGeometry(72,.22,1.35),pavementMat);
    sidewalk.position.set(72,heightAt(72,side*5.15)+.12,side*5.15);scene.add(sidewalk);
    const kerb=new THREE.Mesh(new THREE.BoxGeometry(72,.2,.2),kerbMat);
    kerb.position.set(72,heightAt(72,side*4.38)+.13,side*4.38);scene.add(kerb);
    for(let x=40;x<108;x+=4){
      const joint=new THREE.Mesh(new THREE.BoxGeometry(.035,.012,1.12),concreteMat);
      joint.position.set(x,heightAt(x,side*5.15)+.235,side*5.15);scene.add(joint);
    }
  }
  // Crosswalk bars and a small junction apron make the road read as a 3D town street.
  const markingMat=new THREE.MeshStandardMaterial({color:0xe5e0cf,roughness:.85});
  for(let i=0;i<7;i++){
    const stripe=new THREE.Mesh(new THREE.BoxGeometry(.62,.025,5.9),markingMat);
    stripe.position.set(68+i*.95,heightAt(68+i*.95,2)+.075,2);scene.add(stripe);
  }
  // Utility poles, overhead cables and drain covers add scale to the streetscape.
  const cableMat=new THREE.MeshStandardMaterial({color:0x202a2b,metalness:.35,roughness:.7});
  for(let i=0;i<4;i++){
    const x=51+i*17,z=-9;
    const pole=new THREE.Mesh(new THREE.CylinderGeometry(.065,.09,6.8,8),metalMat);
    pole.position.set(x,heightAt(x,z)+3.4,z);scene.add(pole);
    const crossArm=new THREE.Mesh(new THREE.BoxGeometry(1.5,.09,.1),metalMat);
    crossArm.position.set(x,heightAt(x,z)+6.45,z);scene.add(crossArm);
    const cableCurve=new THREE.CatmullRomCurve3([
      new THREE.Vector3(x-8,heightAt(x-8,z)+6.25,z),
      new THREE.Vector3(x,heightAt(x,z)+5.95,z-.15),
      new THREE.Vector3(x+8,heightAt(x+8,z)+6.25,z)
    ]);
    const cable=new THREE.Mesh(new THREE.TubeGeometry(cableCurve,18,.018,5,false),cableMat);scene.add(cable);
  }
  for(let i=0;i<5;i++){
    const cover=new THREE.Mesh(new THREE.CylinderGeometry(.32,.32,.035,20),metalMat);
    cover.position.set(45+i*13,heightAt(45+i*13,6.2)+.26,6.2);scene.add(cover);
  }
}

if (grass.instanceColor) grass.instanceColor.needsUpdate = true;
grass.receiveShadow = false;
scene.add(grass);


// Detailed tropical fern: curved rachis with paired tapered leaflets and a raised terminal tip.
const fernGeo=new THREE.BufferGeometry(),fernV=[],fernI=[];
for(let frond=0;frond<7;frond++){
  const a=frond*Math.PI*2/7,dx=Math.cos(a),dz=Math.sin(a),base=fernV.length/3;
  fernV.push(0,0,0,dx*.16,.16,dz*.16,dx*.34,.42,dz*.34,dx*.5,.72,dz*.5,dx*.53,.96,dz*.53);
  fernI.push(base,base+1,base+2,base+1,base+2,base+3,base+2,base+3,base+4);
  for(let pair=1;pair<=6;pair++){
    const t=pair/7,px=dx*(.12+t*.38),pz=dz*(.12+t*.38),py=.12+t*.72;
    const sideX=-dz,sideZ=dx,leafLen=.19*(1-t*.58);
    for(const sign of [-1,1]){
      const b=fernV.length/3;
      fernV.push(px,py,pz,px+sideX*leafLen*sign+dx*.055,py+.035,pz+sideZ*leafLen*sign+dz*.055,px+sideX*leafLen*.82*sign+dx*.12,py+.01,pz+sideZ*leafLen*.82*sign+dz*.12);
      fernI.push(b,b+1,b+2);
    }
  }
}
fernGeo.setAttribute("position",new THREE.Float32BufferAttribute(fernV,3));fernGeo.setIndex(fernI);fernGeo.computeVertexNormals();
const fernLeafMat=new THREE.MeshStandardMaterial({color:0x568344,roughness:.92,side:THREE.DoubleSide});
addFoliageWind(fernLeafMat, 0.2, 0.95);
const fernCountDense=230,fernDense=new THREE.InstancedMesh(fernGeo,fernLeafMat,fernCountDense);
for(let i=0;i<fernCountDense;i++){const a=rand()*Math.PI*2,r=5+rand()*86,x=Math.cos(a)*r,z=Math.sin(a)*r;grassDummy.position.set(x,heightAt(x,z)+.02,z);grassDummy.rotation.set((rand()-.5)*.18,rand()*Math.PI*2,0);const sc=.55+rand()*1.05;grassDummy.scale.set(sc,sc,sc);grassDummy.updateMatrix();fernDense.setMatrixAt(i,grassDummy.matrix);fernDense.setColorAt(i,new THREE.Color().setHSL(.25+rand()*.07,.42+rand()*.2,.27+rand()*.18));}
fernDense.instanceMatrix.needsUpdate=true;if(fernDense.instanceColor)fernDense.instanceColor.needsUpdate=true;fernDense.castShadow=false;scene.add(fernDense);

// Irregular damp-soil patches and shallow puddles.
const mudMat=new THREE.MeshStandardMaterial({color:0x302b20,roughness:.96,transparent:true,opacity:.78});
const puddleMat=new THREE.MeshStandardMaterial({color:0x344d48,roughness:.16,metalness:.12,transparent:true,opacity:.72});
for(let i=0;i<95;i++){const a=rand()*Math.PI*2,r=5+rand()*88,x=Math.cos(a)*r,z=Math.sin(a)*r,wet=i%4===0;const patch=new THREE.Mesh(new THREE.CircleGeometry(.5+rand()*1.7,12),wet?puddleMat:mudMat);patch.rotation.x=-Math.PI/2;patch.rotation.z=rand()*Math.PI;patch.scale.set(1.2+rand()*1.8,.55+rand()*.9,1);patch.position.set(x,heightAt(x,z)+.025,z);patch.receiveShadow=true;scene.add(patch);}

// Soft translucent canopy light shafts.
const sunRays=[];
for(let i=0;i<6;i++){const ray=new THREE.Mesh(new THREE.CylinderGeometry(.12,2.8,24,12,1,true),new THREE.MeshBasicMaterial({color:0xffe6b2,transparent:true,opacity:.03,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide}));ray.position.set(-18+i*7,13,-15-i*3);ray.rotation.z=-.42+(i%3)*.12;ray.rotation.x=.16;scene.add(ray);sunRays.push(ray);}

// Scattered low ferns to break up the repeated grass silhouette.
const fernMaterial = new THREE.MeshStandardMaterial({ color: 0x315e35, roughness: 1, side: THREE.DoubleSide });
addFoliageWind(fernMaterial, 0.18, 0.9);
const fernGeometry = new THREE.PlaneGeometry(0.18, 1.1);
const fernCount = 170;
const fernInstances = new THREE.InstancedMesh(fernGeometry, fernMaterial, fernCount);
for (let i = 0; i < fernCount; i++) {
  const a = rand() * Math.PI * 2, r = 8 + rand() * 88;
  const x = Math.cos(a) * r, z = Math.sin(a) * r;
  grassDummy.position.set(x, heightAt(x,z) + 0.48, z);
  grassDummy.rotation.set((rand()-0.5)*0.7, rand()*Math.PI*2, (rand()-0.5)*0.7);
  grassDummy.scale.setScalar(0.7 + rand()*1.1);
  grassDummy.updateMatrix();
  fernInstances.setMatrixAt(i, grassDummy.matrix);
}
fernInstances.instanceMatrix.needsUpdate = true;
scene.add(fernInstances);


// Physically based survivor materials: soft cloth sheen, layered leather and natural skin response.
const shirtMat = new THREE.MeshPhysicalMaterial({color:0x3f5140,roughness:0.88,sheen:0.18,sheenColor:0x52634c,sheenRoughness:0.92});
const vestMat = new THREE.MeshPhysicalMaterial({color:0x28382c,roughness:0.94,sheen:0.08,sheenColor:0x394a36,sheenRoughness:0.98});
const pantsMat = new THREE.MeshPhysicalMaterial({color:0x343a32,roughness:0.91,sheen:0.12,sheenColor:0x454a3e,sheenRoughness:0.96});
const bootMat = new THREE.MeshStandardMaterial({color:0x29251f,roughness:0.88});
const strapMat = new THREE.MeshPhysicalMaterial({color:0x9a7548,roughness:0.82,clearcoat:0.08,clearcoatRoughness:0.72});
const eyeWhiteMat = new THREE.MeshStandardMaterial({color:0xe8e4d5,roughness:0.48});
const pupilMat = new THREE.MeshStandardMaterial({color:0x171b17,roughness:0.28});
const detailMat = new THREE.MeshStandardMaterial({color:0x4a2e22,roughness:0.78});
const toolSteel = new THREE.MeshStandardMaterial({color:0x9da7a2,metalness:0.72,roughness:0.32});

const player = new THREE.Group();
const bodyMat = new THREE.MeshPhysicalMaterial({color:0x526b48,roughness:0.86,sheen:0.14,sheenColor:0x657c55,sheenRoughness:0.96});
const skinMat = new THREE.MeshPhysicalMaterial({color:0xc58b65,roughness:0.72,clearcoat:0.035,clearcoatRoughness:0.62,sheen:0.1,sheenColor:0xd49b78,sheenRoughness:0.88});
const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 0.8, 8, 20), bodyMat); body.position.y = 1.15; body.castShadow = true; player.add(body);
const head = new THREE.Mesh(new THREE.SphereGeometry(0.34, 32, 24), skinMat); head.position.y = 1.95; head.castShadow = true; player.add(head);
const hair = new THREE.Mesh(new THREE.SphereGeometry(0.35, 32, 20, 0, Math.PI * 2, 0, Math.PI * 0.55), new THREE.MeshStandardMaterial({ color: 0x28251e, roughness:0.92 })); hair.position.y = 2.08; player.add(hair);
const legMat = new THREE.MeshStandardMaterial({ color: 0x303c32 });
const playerLegs = [];
for (const x of [-0.2, 0.2]) {
 const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.125,0.42,10,16), pantsMat);
 leg.position.set(x,0.35,0);leg.scale.set(1,1,.9);leg.castShadow=true;player.add(leg);playerLegs.push(leg);
 const shinGuard=new THREE.Mesh(new THREE.CapsuleGeometry(.13,.2,5,12),vestMat);
 shinGuard.scale.set(1,.75,.55);shinGuard.position.set(x,.27,.095);player.add(shinGuard);
}
scene.add(player);

// Detailed third-person survivor: layered clothes, face, backpack, arms and boots.
const chest = new THREE.Mesh(new THREE.CapsuleGeometry(0.34,0.42,12,24),shirtMat);
chest.position.set(0,1.42,0.015); chest.scale.set(1,1,0.72); chest.castShadow=true; player.add(chest);
// Neck and shoulder transitions soften the mannequin-like silhouette.
const neck = new THREE.Mesh(new THREE.CylinderGeometry(.115,.14,.22,16),skinMat);
neck.position.set(0,1.82,.015); neck.castShadow=true; player.add(neck);
for(const side of [-1,1]){
 const shoulder=new THREE.Mesh(new THREE.SphereGeometry(.19,16,12),shirtMat);
 shoulder.scale.set(1.05,.9,.82);shoulder.position.set(side*.39,1.59,0);shoulder.castShadow=true;player.add(shoulder);
 const elbowPad=new THREE.Mesh(new THREE.SphereGeometry(.115,12,10),vestMat);
 elbowPad.scale.set(.9,1.15,.75);elbowPad.position.set(side*.52,1.12,.01);player.add(elbowPad);
}
const waist = new THREE.Mesh(new THREE.CylinderGeometry(.245,.29,.28,18),pantsMat);
waist.position.set(0,.91,0);waist.castShadow=true;player.add(waist);
for(const side of [-1,1]){
 const knee=new THREE.Mesh(new THREE.SphereGeometry(.14,14,10),pantsMat);
 knee.scale.set(.9,1.1,.78);knee.position.set(side*.2,.48,.015);player.add(knee);
}
const vest = new THREE.Mesh(new THREE.CapsuleGeometry(0.36,0.34,8,18),vestMat);
vest.position.set(0,1.43,0.025); vest.scale.set(1,1,0.75); vest.castShadow=true; player.add(vest);
const vestPocketGeo = new THREE.BoxGeometry(0.19,0.16,0.035);
for(const x of [-0.2,0.2]){
 const pocket=new THREE.Mesh(vestPocketGeo,strapMat);pocket.position.set(x,1.34,0.29);player.add(pocket);
 const button=new THREE.Mesh(new THREE.SphereGeometry(0.025,8,6),toolSteel);button.position.set(x,1.43,0.315);player.add(button);
}
const backpack = new THREE.Group();
const packBody = new THREE.Mesh(new THREE.BoxGeometry(0.62,0.78,0.32),new THREE.MeshStandardMaterial({color:0x55452d,roughness:1}));
packBody.position.set(0,1.43,-0.34);packBody.castShadow=true;backpack.add(packBody);
const packTop = new THREE.Mesh(new THREE.BoxGeometry(0.48,0.18,0.34),new THREE.MeshStandardMaterial({color:0x6b5838,roughness:1}));
packTop.position.set(0,1.86,-0.34);backpack.add(packTop);
for(const x of [-0.22,0.22]){
 const strap=new THREE.Mesh(new THREE.BoxGeometry(0.075,0.62,0.055),strapMat);
 strap.position.set(x,1.48,0.18);strap.rotation.z=x*0.35;backpack.add(strap);
 const sidePocket=new THREE.Mesh(new THREE.BoxGeometry(0.13,0.25,0.22),vestMat);
 sidePocket.position.set(x*2.15,1.36,-0.31);backpack.add(sidePocket);
}
// Rolled sleeping mat and metal water flask on the backpack.
const bedroll=new THREE.Mesh(new THREE.CylinderGeometry(.12,.12,.58,12),new THREE.MeshStandardMaterial({color:0x8b7652,roughness:1}));
bedroll.rotation.z=Math.PI/2;bedroll.position.set(0,1.91,-.53);backpack.add(bedroll);
const flask=new THREE.Mesh(new THREE.CylinderGeometry(.075,.085,.28,10),new THREE.MeshStandardMaterial({color:0x87918a,metalness:.55,roughness:.35}));
flask.position.set(.38,1.42,-.31);backpack.add(flask);
player.add(backpack);
const playerArms=[];
for(const x of [-0.49,0.49]){
 const armPivot=new THREE.Group();armPivot.position.set(x,1.62,0);
 const upper=new THREE.Mesh(new THREE.CapsuleGeometry(0.13,0.36,4,8),shirtMat);
 upper.position.y=-0.2;upper.castShadow=true;armPivot.add(upper);
 const forearm=new THREE.Mesh(new THREE.CapsuleGeometry(0.105,0.32,8,14),shirtMat);
 forearm.position.set(0,-0.56,0.025);forearm.castShadow=true;armPivot.add(forearm);
 const cuff=new THREE.Mesh(new THREE.TorusGeometry(.108,.018,6,14),vestMat);
 cuff.rotation.x=Math.PI/2;cuff.position.set(0,-.73,.025);armPivot.add(cuff);
 const handMesh=new THREE.Mesh(new THREE.SphereGeometry(0.12,16,12),skinMat);
 handMesh.position.set(0,-0.79,0.045);armPivot.add(handMesh);
 // Five individually modelled fingers and a thumb on each hand.
 for(let finger=0;finger<4;finger++){
   const digit=new THREE.Mesh(new THREE.CapsuleGeometry(.026,.105,3,6),skinMat);
   digit.position.set((finger-1.5)*.052,-.89,.105);digit.rotation.x=-.18;armPivot.add(digit);
 }
 const thumb=new THREE.Mesh(new THREE.CapsuleGeometry(.03,.1,3,6),skinMat);
 thumb.position.set(x<0?.105:-.105,-.82,.11);thumb.rotation.z=x<0?-.65:.65;armPivot.add(thumb);
 player.add(armPivot);playerArms.push(armPivot);
}
for(let i=0;i<2;i++){
 const boot=new THREE.Mesh(new THREE.CapsuleGeometry(.14,.2,6,12),bootMat);
 boot.rotation.x=Math.PI/2;boot.scale.set(1,1,.88);boot.position.set(i===0?-.2:.2,.13,.105);boot.castShadow=true;player.add(boot);
 const toe=new THREE.Mesh(new THREE.SphereGeometry(.145,14,10),bootMat);
 toe.scale.set(1,.68,1.2);toe.position.set(i===0?-.2:.2,.105,.245);player.add(toe);
 const sole=new THREE.Mesh(new THREE.BoxGeometry(.28,.045,.43),detailMat);
 sole.position.set(i===0?-.2:.2,.035,.12);player.add(sole);
}
const faceGroup=new THREE.Group();faceGroup.position.set(0,1.95,0.0);player.add(faceGroup);
for(const x of [-0.125,0.125]){
 const eye=new THREE.Mesh(new THREE.SphereGeometry(0.052,12,8),eyeWhiteMat);
 eye.position.set(x,0.015,0.295);faceGroup.add(eye);
 const pupil=new THREE.Mesh(new THREE.SphereGeometry(0.026,10,8),pupilMat);
 pupil.position.set(x,0.012,0.338);faceGroup.add(pupil);
}
const nose=new THREE.Mesh(new THREE.SphereGeometry(0.055,10,8),skinMat);
nose.scale.set(0.75,0.8,0.9);nose.position.set(0,-0.075,0.32);faceGroup.add(nose);
const mouth=new THREE.Mesh(new THREE.BoxGeometry(0.13,0.018,0.018),detailMat);
mouth.position.set(0,-0.17,0.302);faceGroup.add(mouth);
const hairFront=new THREE.Mesh(new THREE.SphereGeometry(0.34,24,18,0,Math.PI*2,0,Math.PI*0.42),new THREE.MeshStandardMaterial({color:0x211e19,roughness:0.96}));
hairFront.position.set(0,0.17,0.035);hairFront.scale.set(1.08,0.82,1.05);faceGroup.add(hairFront);
// Ears, brow ridges and subtle cheek volume give the fallback face a more human silhouette.
for(const side of [-1,1]){
 const ear=new THREE.Mesh(new THREE.SphereGeometry(.075,12,10),skinMat);ear.scale.set(.62,1.18,.58);ear.position.set(side*.315,-.015,.015);faceGroup.add(ear);
 const brow=new THREE.Mesh(new THREE.CapsuleGeometry(.018,.085,3,7),detailMat);brow.position.set(side*.125,.095,.31);brow.rotation.z=side*-.12;faceGroup.add(brow);
 const cheek=new THREE.Mesh(new THREE.SphereGeometry(.085,12,9),skinMat);cheek.scale.set(1,.55,.5);cheek.position.set(side*.19,-.105,.255);faceGroup.add(cheek);
}
for(let strand=0;strand<9;strand++){
 const angle=(strand/9)*Math.PI*1.45-.72;
 const lock=new THREE.Mesh(new THREE.CapsuleGeometry(.018,.18,3,6),new THREE.MeshStandardMaterial({color:strand%2?0x29251f:0x171612,roughness:1}));
 lock.position.set(Math.sin(angle)*.22,.25+Math.cos(angle)*.06,.2+Math.cos(angle)*.12);lock.rotation.z=angle*.35;faceGroup.add(lock);
}
// Load a real textured GLB survivor instead of relying on the block-built placeholder.
const survivorAssetRoot = new THREE.Group();
player.add(survivorAssetRoot);
// tevy character GLBs use Meshopt geometry and KTX2 textures; configure both decoders.
const survivorKtx2 = new KTX2Loader()
  .setTranscoderPath("https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/basis/")
  .detectSupport(renderer);
const survivorLoader = new GLTFLoader()
  .setKTX2Loader(survivorKtx2)
  .setMeshoptDecoder(MeshoptDecoder);
// CC0 character: Casual Walker by tevy.dev (hoodie, jeans, shoes; rigged with idle/walk/look-around/wave).
// Pinned model URL: https://tevy.dev/models/casual-walker/v1/lod0.glb
const survivorModelUrl = "https://tevy.dev/models/casual-walker/v1/lod0.glb";
let survivorModelReady = false;
let survivorMixer = null;
let survivorActions = {};
let activeSurvivorAction = null;
survivorLoader.load(
  survivorModelUrl,
  (gltf) => {
    const model = gltf.scene;
    const bounds = new THREE.Box3().setFromObject(model);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    bounds.getSize(size);
    bounds.getCenter(center);
    const scale = 1.78 / Math.max(size.y, 0.001);
    model.scale.setScalar(scale);
    model.position.set(-center.x * scale, -bounds.min.y * scale, -center.z * scale);
    model.traverse((node) => {
      if (node.isMesh) {
        node.castShadow = true;
        node.receiveShadow = true;
        if (node.material) {
          node.material.needsUpdate = true;
          if ("roughness" in node.material && node.material.roughness == null) node.material.roughness = 0.82;
        }
      }
    });
    survivorAssetRoot.add(model);
    const clips = gltf.animations || [];
    const choose = (terms) => clips.find(c => terms.some(t => c.name.toLowerCase().includes(t)));
    const exactWalk = clips.find(c => c.name.toLowerCase() === "walk");
    const exactIdle = clips.find(c => c.name.toLowerCase() === "idle");
    const walk = exactWalk || choose(["walk","walking","locomotion"]);
    const run = choose(["run","sprint","jog"]);
    const idle = exactIdle || choose(["idle","stand","breath"]);
    const lookAround = choose(["look_around","look around","look"]);
    // Only use the external model when it contains a usable locomotion animation.
    // Otherwise keep the rounded, detailed built-in survivor visible.
    if (walk || run) {
      player.children.forEach((child) => { if (child !== survivorAssetRoot) child.visible = false; });
      survivorAssetRoot.visible = true;
      survivorMixer = new THREE.AnimationMixer(model);
      survivorActions = { idle: survivorMixer.clipAction(idle || walk || run) };
      if (lookAround) survivorActions.lookAround = survivorMixer.clipAction(lookAround);
      survivorActions.walk = survivorMixer.clipAction(walk || run);
      survivorActions.run = survivorMixer.clipAction(run || walk);
      const jump = choose(["jump","leap"]);
      if (jump) survivorActions.jump = survivorMixer.clipAction(jump);
      activeSurvivorAction = survivorActions.idle;
      activeSurvivorAction.play();
      survivorModelReady = true;
      if (hint) hint.textContent = "CC0 HUMAN SURVIVOR LOADED · DRAG TO LOOK · PAD TO MOVE";
    } else {
      survivorAssetRoot.visible = false;
      player.children.forEach((child) => { if (child !== survivorAssetRoot) child.visible = true; });
      survivorModelReady = false;
      if (hint) hint.textContent = "DETAILED PROCEDURAL SURVIVOR · DRAG TO LOOK · PAD TO MOVE";
    }
  },
  undefined,
  (error) => {
    console.warn("Survivor GLB could not be loaded; using built-in fallback model.", error);
    if (hint) hint.textContent = "SURVIVOR MODEL OFFLINE · USING LOCAL FALLBACK";
  }
);
const hairTuftGeo=new THREE.ConeGeometry(0.11,0.22,5);
for(let i=0;i<5;i++){
 const tuft=new THREE.Mesh(hairTuftGeo,hairFront.material);
 tuft.position.set((i-2)*0.11,0.27,0.12);tuft.rotation.z=(i-2)*-0.16;faceGroup.add(tuft);
}

// ===== SURVIVAL CAMP · props, firelight, sparks and drifting smoke =====
const camp=new THREE.Group();camp.position.set(6,heightAt(6,3),3);scene.add(camp);
const stoneMat=new THREE.MeshStandardMaterial({color:0x57594d,roughness:1}),logMat=new THREE.MeshStandardMaterial({color:0x4a3020,roughness:1});
for(let i=0;i<11;i++){const a=i/11*Math.PI*2;const stone=new THREE.Mesh(new THREE.DodecahedronGeometry(.28+rand()*.12,1),stoneMat);stone.position.set(Math.cos(a)*.9,.16,Math.sin(a)*.9);stone.scale.set(1,.7,.9);stone.castShadow=true;camp.add(stone);}
for(let i=0;i<4;i++){const log=new THREE.Mesh(new THREE.CylinderGeometry(.095,.12,1.15,9),logMat);log.rotation.z=Math.PI/2;log.rotation.y=i*Math.PI/2;log.position.set(0,.22,i%2?.22:-.22);log.castShadow=true;camp.add(log);}
const flameMatA=new THREE.MeshStandardMaterial({color:0xff9a27,emissive:0xff4a08,emissiveIntensity:2.8}),flameMatB=new THREE.MeshStandardMaterial({color:0xffe08a,emissive:0xff9a21,emissiveIntensity:3.2}),flames=[];
for(let i=0;i<7;i++){const flame=new THREE.Mesh(new THREE.ConeGeometry(.16+rand()*.1,.7+rand()*.55,7),i%2?flameMatA:flameMatB);flame.position.set((rand()-.5)*.42,.55+rand()*.12,(rand()-.5)*.42);camp.add(flame);flames.push(flame);}
const fireLight=new THREE.PointLight(0xff7a2b,2.8,13,2);fireLight.position.set(0,1.1,0);camp.add(fireLight);
const emberCount=34,emberPositions=new Float32Array(emberCount*3),emberPhases=[];
for(let i=0;i<emberCount;i++){emberPositions[i*3]=(rand()-.5)*.7;emberPositions[i*3+1]=rand()*2.2;emberPositions[i*3+2]=(rand()-.5)*.7;emberPhases.push(rand()*6.28);}
const emberGeo=new THREE.BufferGeometry();emberGeo.setAttribute("position",new THREE.BufferAttribute(emberPositions,3));camp.add(new THREE.Points(emberGeo,new THREE.PointsMaterial({color:0xffb34f,size:.075,transparent:true,opacity:.9,depthWrite:false})));
const smokePositions=new Float32Array(22*3),smokePhases=[];
for(let i=0;i<22;i++){smokePositions[i*3]=(rand()-.5)*.22;smokePositions[i*3+1]=rand()*3;smokePositions[i*3+2]=(rand()-.5)*.22;smokePhases.push(rand()*6.28);}
const smokeGeo=new THREE.BufferGeometry();smokeGeo.setAttribute("position",new THREE.BufferAttribute(smokePositions,3));camp.add(new THREE.Points(smokeGeo,new THREE.PointsMaterial({color:0xb7b9aa,size:.2,transparent:true,opacity:.22,depthWrite:false})));
const shelter=new THREE.Group();shelter.position.set(-3,0,1.5);camp.add(shelter);const poleMat=new THREE.MeshStandardMaterial({color:0x5b4029,roughness:1});
for(const x of [-1.25,1.25]){const pole=new THREE.Mesh(new THREE.CylinderGeometry(.055,.07,1.9,7),poleMat);pole.position.set(x,.95,0);shelter.add(pole);}
const tarp=new THREE.Mesh(new THREE.BoxGeometry(2.9,.08,1.9),new THREE.MeshStandardMaterial({color:0x77714e,roughness:1,side:THREE.DoubleSide}));tarp.position.set(0,1.85,0);tarp.rotation.z=-.16;tarp.castShadow=true;shelter.add(tarp);
for(let i=0;i<5;i++){const wood=new THREE.Mesh(new THREE.CylinderGeometry(.09,.1,.85,7),logMat);wood.rotation.z=Math.PI/2;wood.position.set(2.1,.12+i*.12,-.5);camp.add(wood);}
// Fallen branches, broadleaf clusters and leaf litter break up the repeated forest floor.
const fallenLogMat=new THREE.MeshStandardMaterial({color:0x493321,roughness:1});
for(let i=0;i<34;i++){
 const a=rand()*Math.PI*2,r=9+rand()*77,x=Math.cos(a)*r,z=Math.sin(a)*r;
 if(Math.abs(x-10)<14&&Math.abs(z+35)<10)continue;
 const log=new THREE.Mesh(new THREE.CylinderGeometry(.12,.16,1.7+rand()*1.8,7),fallenLogMat);
 log.position.set(x,heightAt(x,z)+.16,z);log.rotation.set((rand()-.5)*.15,rand()*Math.PI,(rand()-.5)*.12);log.castShadow=true;log.receiveShadow=true;scene.add(log);
}
// Real flattened leaf silhouettes on the forest floor, with a centre vein and tapered outline.
const groundLeafGeo=new THREE.BufferGeometry();
groundLeafGeo.setAttribute("position",new THREE.Float32BufferAttribute([0,0,0,-.12,.008,.2,0,.018,.48,.12,.008,.2,0,.026,.48],3));
groundLeafGeo.setAttribute("uv",new THREE.Float32BufferAttribute([.5,0,0,.4,.5,1,1,.4,.5,1],2));
groundLeafGeo.setIndex([0,1,4,1,2,4,2,3,4,3,0,4]);groundLeafGeo.computeVertexNormals();
const leafGroundMat=new THREE.MeshStandardMaterial({color:0x71804a,roughness:1,side:THREE.DoubleSide});
const leafInstances=new THREE.InstancedMesh(groundLeafGeo,leafGroundMat,1150);
for(let i=0;i<1150;i++){
 const a=rand()*Math.PI*2,r=5+rand()*89,x=Math.cos(a)*r,z=Math.sin(a)*r;
 grassDummy.position.set(x,heightAt(x,z)+.045,z);grassDummy.rotation.set((rand()-.5)*.08,rand()*Math.PI*2,(rand()-.5)*.08);
 const scale=.42+rand()*1.25;grassDummy.scale.set(scale,scale,scale*(.72+rand()*.65));grassDummy.updateMatrix();leafInstances.setMatrixAt(i,grassDummy.matrix);
 leafInstances.setColorAt(i,new THREE.Color().setHSL(.19+rand()*.11,.28+rand()*.28,.19+rand()*.24));
}
leafInstances.instanceMatrix.needsUpdate=true;if(leafInstances.instanceColor)leafInstances.instanceColor.needsUpdate=true;scene.add(leafInstances);
const mistMat=new THREE.MeshBasicMaterial({color:0xc4d4c0,transparent:true,opacity:.06,depthWrite:false,side:THREE.DoubleSide}),mist=[];
for(let i=0;i<5;i++){const m=new THREE.Mesh(new THREE.PlaneGeometry(5.5,.65),mistMat);m.rotation.x=-Math.PI/2;m.position.set(-8+i*3,heightAt(-8+i*3,7)+.35,7+(i%2)*2);scene.add(m);mist.push(m);}

// First-person hands and a simple equipped field axe, parented to the camera.
const viewModel = new THREE.Group();
const viewArmMat = new THREE.MeshStandardMaterial({color:0x8f5e43,roughness:0.88});
const sleeveMat = new THREE.MeshStandardMaterial({color:0x4b5540,roughness:0.95});
const toolWood = new THREE.MeshStandardMaterial({color:0x68452c,roughness:0.9});
function makeViewArm(x,rotation){
  const arm=new THREE.Group();
  const sleeve=new THREE.Mesh(new THREE.CapsuleGeometry(0.075,0.26,3,7),sleeveMat);
  sleeve.position.set(x,0,-0.12); arm.add(sleeve);
  const hand=new THREE.Mesh(new THREE.SphereGeometry(0.085,12,10),viewArmMat);
  hand.position.set(x*1.08,-0.12,-0.28); arm.add(hand);
  arm.position.set(0,-0.36,-0.28);
  arm.rotation.z=rotation; viewModel.add(arm); return arm;
}
const leftViewArm=makeViewArm(-0.34,-0.28);
const rightViewArm=makeViewArm(0.34,0.42);
const weaponGroups={};
function weaponPart(geo,mat,parent,pos,rot){const mesh=new THREE.Mesh(geo,mat);mesh.position.set(...pos);if(rot)mesh.rotation.set(...rot);mesh.castShadow=true;parent.add(mesh);return mesh;}
const gripMat=new THREE.MeshStandardMaterial({color:0x292b28,roughness:.78});
const darkMetal=new THREE.MeshStandardMaterial({color:0x303a3b,metalness:.78,roughness:.28});
const edgeMat=new THREE.MeshStandardMaterial({color:0xb9c5bf,metalness:.86,roughness:.2});
const glowMat=new THREE.MeshBasicMaterial({color:0x64d9e8});
const axeGroup=new THREE.Group();weaponGroups.axe=axeGroup;viewModel.add(axeGroup);
weaponPart(new THREE.CylinderGeometry(.035,.047,.72,12),toolWood,axeGroup,[.48,-.32,-.78],[0,0,-.72]);
weaponPart(new THREE.BoxGeometry(.31,.2,.09),darkMetal,axeGroup,[.68,-.06,-.82],[0,0,-.25]);
weaponPart(new THREE.ConeGeometry(.12,.24,12),edgeMat,axeGroup,[.85,-.07,-.82],[0,0,-Math.PI/2]);
weaponPart(new THREE.TorusGeometry(.052,.012,8,16),darkMetal,axeGroup,[.48,-.54,-.78],[Math.PI/2,0,0]);
const knifeGroup=new THREE.Group();weaponGroups.knife=knifeGroup;viewModel.add(knifeGroup);
weaponPart(new THREE.BoxGeometry(.095,.31,.07),gripMat,knifeGroup,[.5,-.38,-.77],[0,0,-.18]);
weaponPart(new THREE.BoxGeometry(.2,.045,.075),darkMetal,knifeGroup,[.5,-.2,-.77]);
weaponPart(new THREE.ConeGeometry(.085,.52,6),edgeMat,knifeGroup,[.5,.08,-.77],[0,0,Math.PI]);
const gunGroup=new THREE.Group();weaponGroups.gun=gunGroup;viewModel.add(gunGroup);
weaponPart(new THREE.BoxGeometry(.25,.2,.48),darkMetal,gunGroup,[.5,-.18,-.84]);
weaponPart(new THREE.BoxGeometry(.16,.26,.18),gripMat,gunGroup,[.5,-.39,-.7],[.18,0,0]);
weaponPart(new THREE.CylinderGeometry(.055,.055,.3,16),edgeMat,gunGroup,[.5,-.12,-1.12],[Math.PI/2,0,0]);
weaponPart(new THREE.BoxGeometry(.11,.055,.25),glowMat,gunGroup,[.5,-.055,-.87]);
weaponPart(new THREE.BoxGeometry(.19,.045,.16),darkMetal,gunGroup,[.5,-.055,-.68]);
for(const group of Object.values(weaponGroups))group.visible=false;
viewModel.visible=false;camera.add(viewModel);

// Third-person equipment is attached directly to the survivor's right hand.
const worldWeaponRoot=new THREE.Group();
player.add(worldWeaponRoot);
worldWeaponRoot.position.set(0,-.78,.12);
worldWeaponRoot.rotation.set(-.25,0,-.12);
const worldWeaponGroups={};
function worldPart(parent,geometry,material,pos,rot){
 const mesh=new THREE.Mesh(geometry,material);mesh.position.set(...pos);
 if(rot)mesh.rotation.set(...rot);mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh;
}
const worldAxe=new THREE.Group();worldWeaponGroups.axe=worldAxe;worldWeaponRoot.add(worldAxe);
worldPart(worldAxe,new THREE.CylinderGeometry(.035,.045,.78,12),toolWood,[0,-.05,0],[0,0,-.08]);
worldPart(worldAxe,new THREE.BoxGeometry(.34,.22,.11),darkMetal,[.11,.36,0],[0,0,-.18]);
worldPart(worldAxe,new THREE.ConeGeometry(.13,.26,12),edgeMat,[.30,.36,0],[0,0,-Math.PI/2]);
worldPart(worldAxe,new THREE.TorusGeometry(.052,.012,8,16),darkMetal,[0,-.38,0],[Math.PI/2,0,0]);
const worldKnife=new THREE.Group();worldWeaponGroups.knife=worldKnife;worldWeaponRoot.add(worldKnife);
worldPart(worldKnife,new THREE.BoxGeometry(.10,.27,.075),gripMat,[0,-.22,0]);
worldPart(worldKnife,new THREE.BoxGeometry(.22,.05,.08),darkMetal,[0,-.06,0]);
worldPart(worldKnife,new THREE.ConeGeometry(.075,.48,7),edgeMat,[0,.20,0],[0,0,Math.PI]);
const worldGun=new THREE.Group();worldWeaponGroups.gun=worldGun;worldWeaponRoot.add(worldGun);
worldPart(worldGun,new THREE.BoxGeometry(.24,.19,.43),darkMetal,[0,.02,0]);
worldPart(worldGun,new THREE.BoxGeometry(.15,.26,.17),gripMat,[0,-.20,.08],[.15,0,0]);
worldPart(worldGun,new THREE.CylinderGeometry(.045,.045,.32,14),edgeMat,[0,.03,-.34],[Math.PI/2,0,0]);
worldPart(worldGun,new THREE.BoxGeometry(.12,.045,.18),glowMat,[0,.12,-.12]);
for(const group of Object.values(worldWeaponGroups))group.visible=false;

let selectedWeapon="axe",attackTimer=0,attackCooldown=0,attackPulse=null;
function selectWeapon(name){
 selectedWeapon=name;
 for(const [key,group] of Object.entries(weaponGroups))group.visible=key===name;
 for(const [key,group] of Object.entries(worldWeaponGroups))group.visible=key===name;
 worldWeaponRoot.visible=true;
 const label=document.querySelector("#weaponButton");
 if(label)label.textContent="WEAPON: "+name.toUpperCase();
 if(hint)hint.textContent=name.toUpperCase()+" EQUIPPED";
}
selectWeapon("axe");
function attack(){
 if(attackCooldown>0)return;
 attackTimer=.42;attackCooldown=.62;
 if(selectedWeapon==="gun"){
   const origin=new THREE.Vector3();camera.getWorldPosition(origin);
   const direction=new THREE.Vector3(0,0,-1).applyQuaternion(camera.quaternion);
   const pulse=new THREE.Mesh(new THREE.SphereGeometry(.105,12,10),new THREE.MeshBasicMaterial({color:0x78e7f4}));
   pulse.position.copy(origin).addScaledVector(direction,.9);scene.add(pulse);
   attackPulse={mesh:pulse,direction,life:.48};
 }else{
   if(hint)hint.textContent=selectedWeapon==="axe"?"HEAVY SWING":"QUICK SLASH";
 }
}


const state = { x: 0, z: 8, yaw: 0, moving: false, running: false, jump: 0, weather: 0, sound: false, firstPerson: false, velocityX: 0, velocityZ: 0 };
const carryController = new SurvivalCarryController(THREE, { scene, player, camera, viewModel, leftViewArm, rightViewArm, heightAt, hint });
const keys = {};
let mapLastDraw=-1;
function drawWorldMap(){
  const w=240,h=160, image=mapCtx.createImageData(w,h), data=image.data;
  // Orthographic top-down projection of the actual 220 x 220 playable terrain.
  for(let py=0;py<h;py++) for(let px=0;px<w;px++){
    const wx=(px/w)*220-110, wz=(py/h)*220-110;
    const elevation=heightAt(wx,wz);
    const grain=Math.sin(wx*1.7+wz*.8)*Math.cos(wz*1.25-wx*.42);
    const canopy=(Math.sin(wx*.19+Math.sin(wz*.12)*2)*Math.cos(wz*.17-wx*.08)+1)*.5;
    const shade=THREE.MathUtils.clamp(.72+(elevation+2.8)*.055+grain*.045,.48,1.12);
    const i=(py*w+px)*4;
    const river=Math.abs(wx-10)<11 && Math.abs(wz+35)<6.5;
    let r,g,b;
    if(river){ r=37;g=112+Math.round(18*shade);b=139+Math.round(24*shade); }
    else if(canopy>.43){ r=35+Math.round(23*shade);g=67+Math.round(39*shade);b=34+Math.round(14*shade); }
    else { r=83+Math.round(23*shade);g=91+Math.round(23*shade);b=52+Math.round(13*shade); }
    // Fine terrain grain and subtle elevation relief.
    const relief=Math.round((elevation+2.5)*3+grain*5);
    data[i]=THREE.MathUtils.clamp(r+relief,0,255);
    data[i+1]=THREE.MathUtils.clamp(g+relief,0,255);
    data[i+2]=THREE.MathUtils.clamp(b+relief,0,255);
    data[i+3]=255;
  }
  mapCtx.putImageData(image,0,0);
  // Contour traces and subtle map frame.
  mapCtx.save();
  mapCtx.globalAlpha=.22;mapCtx.strokeStyle="#d4d8a0";mapCtx.lineWidth=.55;
  for(let k=0;k<7;k++){
    const y=12+k*23;mapCtx.beginPath();mapCtx.moveTo(0,y);
    mapCtx.bezierCurveTo(58,y-13,92,y+13,145,y-2);
    mapCtx.stroke();
  }
  mapCtx.restore();
  // Compass rose.
  mapCtx.save();mapCtx.translate(222,15);mapCtx.fillStyle="#e9f1d9";
  mapCtx.font="bold 8px sans-serif";mapCtx.textAlign="center";mapCtx.fillText("N",0,-7);
  mapCtx.beginPath();mapCtx.moveTo(0,-4);mapCtx.lineTo(-3,3);mapCtx.lineTo(0,1);mapCtx.lineTo(3,3);mapCtx.closePath();mapCtx.fill();
  mapCtx.restore();
  // Player marker follows the live world coordinates and facing direction.
  const mx=(state.x+110)/220*w,my=(state.z+110)/220*h;
  mapCtx.save();mapCtx.translate(mx,my);mapCtx.rotate(state.yaw);
  mapCtx.shadowColor="#e9ffb0";mapCtx.shadowBlur=7;
  mapCtx.fillStyle="#f2ffbf";mapCtx.strokeStyle="#152719";mapCtx.lineWidth=1.5;
  mapCtx.beginPath();mapCtx.moveTo(0,-6);mapCtx.lineTo(4,5);mapCtx.lineTo(0,3);mapCtx.lineTo(-4,5);mapCtx.closePath();mapCtx.fill();mapCtx.stroke();
  mapCtx.restore();
  // Scale and live coordinate readout.
  mapCtx.fillStyle="rgba(5,15,9,.72)";mapCtx.fillRect(5,143,66,12);
  mapCtx.fillStyle="#e5efd9";mapCtx.font="7px monospace";
  mapCtx.fillText("X "+state.x.toFixed(0)+"  Z "+state.z.toFixed(0),9,152);
}
let joyX = 0, joyY = 0, dragging = false, lastX = 0, lookPitch = 0;
const joystick = document.querySelector("#joystick");
const stick = document.querySelector("#stick");
function setStick(e) {
  const rect = joystick.getBoundingClientRect();
  const dx = e.clientX - (rect.left + rect.width / 2), dy = e.clientY - (rect.top + rect.height / 2);
  const len = Math.hypot(dx, dy), scale = len > 34 ? 34 / len : 1;
  joyX = dx * scale / 34; joyY = dy * scale / 34;
  if (stick) stick.style.transform = `translate(${joyX * 27}px,${joyY * 27}px)`;
}
joystick?.addEventListener("pointerdown", e => { joystick.setPointerCapture(e.pointerId); setStick(e); });
joystick?.addEventListener("pointermove", e => { if (e.buttons) setStick(e); });
function resetStick(){ joyX = joyY = 0; if(stick) stick.style.transform = ""; }
joystick?.addEventListener("pointerup", resetStick); joystick?.addEventListener("pointercancel", resetStick);
addEventListener("keydown", e => { keys[e.key.toLowerCase()] = true; if(e.code === "Space") state.jump = 1; });
addEventListener("keyup", e => keys[e.key.toLowerCase()] = false);
renderer.domElement.addEventListener("pointerdown", e => { if(e.pointerType === "mouse"){ dragging = true; lastX = e.clientX; } });
addEventListener("pointerup", () => dragging = false);
addEventListener("pointermove", e => { if(dragging){ state.yaw -= (e.clientX - lastX) * 0.006; lookPitch = THREE.MathUtils.clamp(lookPitch - (e.movementY || 0) * 0.004, -0.48, 0.48); lastX = e.clientX; } });
document.querySelector("#runButton")?.addEventListener("click", e => { state.running = !state.running; e.currentTarget.textContent = state.running ? "RUN: ON" : "RUN"; });
const cameraButton=document.querySelector("#cameraButton");
function setCameraMode(firstPerson){
  state.firstPerson=firstPerson;
  player.visible=!firstPerson;
  viewModel.visible=firstPerson;
  if(cameraButton){cameraButton.textContent=firstPerson?"VIEW: 1P":"VIEW: 3P";cameraButton.setAttribute("aria-pressed",String(firstPerson));}
  if(hint) hint.textContent=firstPerson?"FIRST PERSON · DRAG TO LOOK · USE THE PAD":"THIRD PERSON · DRAG TO LOOK · USE THE PAD";
}
cameraButton?.addEventListener("click",e=>{e.preventDefault();e.stopPropagation();setCameraMode(!state.firstPerson);});
addEventListener("keydown",e=>{if(e.key.toLowerCase()==="v")setCameraMode(!state.firstPerson);});
let lookPointer=null,lookLastX=0,lookLastY=0;
renderer.domElement.style.touchAction="none";
renderer.domElement.addEventListener("pointerdown",e=>{
  if(e.pointerType==="touch" || e.pointerType==="pen"){lookPointer=e.pointerId;lookLastX=e.clientX;lookLastY=e.clientY;renderer.domElement.setPointerCapture(e.pointerId);}
  else if(e.pointerType==="mouse"){dragging=true;lastX=e.clientX;}
});
renderer.domElement.addEventListener("pointermove",e=>{
  if(lookPointer===e.pointerId){state.yaw-=(e.clientX-lookLastX)*0.006;lookPitch=THREE.MathUtils.clamp(lookPitch-(e.clientY-lookLastY)*0.004,-0.48,0.48);lookLastX=e.clientX;lookLastY=e.clientY;}
});
renderer.domElement.addEventListener("pointerup",e=>{if(lookPointer===e.pointerId)lookPointer=null;});
renderer.domElement.addEventListener("pointercancel",()=>lookPointer=null);

document.querySelector("#jumpButton")?.addEventListener("click", () => state.jump = 1);
document.querySelector("#diveButton")?.addEventListener("click", e => { e.currentTarget.textContent = e.currentTarget.textContent === "DIVE" ? "SURFACE" : "DIVE"; if(hint) hint.textContent = "WATER EXPLORATION"; });
// Volumetric-feeling rain streaks and drifting pollen, driven by the live weather state.
const rainCount=1100,rainPositions=new Float32Array(rainCount*3),rainSpeeds=new Float32Array(rainCount);
for(let i=0;i<rainCount;i++){rainPositions[i*3]=(rand()-.5)*115;rainPositions[i*3+1]=rand()*34;rainPositions[i*3+2]=(rand()-.5)*115;rainSpeeds[i]=12+rand()*13;}
const rainGeometry=new THREE.BufferGeometry();rainGeometry.setAttribute("position",new THREE.BufferAttribute(rainPositions,3));
const rainMaterial=new THREE.PointsMaterial({color:0xb9d8df,size:.075,transparent:true,opacity:.58,depthWrite:false});
const rainField=new THREE.Points(rainGeometry,rainMaterial);rainField.visible=false;scene.add(rainField);
const pollenCount=180,pollenPositions=new Float32Array(pollenCount*3),pollenPhase=[];
for(let i=0;i<pollenCount;i++){pollenPositions[i*3]=(rand()-.5)*90;pollenPositions[i*3+1]=1+rand()*13;pollenPositions[i*3+2]=(rand()-.5)*90;pollenPhase.push(rand()*6.28);}
const pollenGeo=new THREE.BufferGeometry();pollenGeo.setAttribute("position",new THREE.BufferAttribute(pollenPositions,3));
const pollen=new THREE.Points(pollenGeo,new THREE.PointsMaterial({color:0xe0d9a1,size:.055,transparent:true,opacity:.32,depthWrite:false}));scene.add(pollen);
document.querySelector("#weatherButton")?.addEventListener("click", e => {
  state.weather = (state.weather + 1) % 3;
  const labels = ["SKY: CLEAR","SKY: RAIN","SKY: STORM"];
  const sky = [0x9db8a0,0x667e80,0x3e4b52][state.weather];
  skyUniforms.uWeather.value = state.weather;
  const fogRanges = [[58,220],[32,145],[18,92]][state.weather];
  const sunLevels = [2.65,1.65,0.85];
  const fillLevels = [1.05,0.82,0.58];
  e.currentTarget.textContent = labels[state.weather];
  scene.fog.color.set(sky);
  scene.background = scene.fog.color;
  scene.fog.near = fogRanges[0];
  scene.fog.far = fogRanges[1];
  sun.intensity = sunLevels[state.weather];
  cityKeyLight.intensity = [0.92,0.62,0.34][state.weather];
  hemi.intensity = fillLevels[state.weather];
  sun.color.set([0xffe6c2,0xb9cbd0,0x8799aa][state.weather]);
  sunRays.forEach(ray => { ray.visible = state.weather === 0; });
  rainField.visible = state.weather > 0;
  rainMaterial.opacity = state.weather === 2 ? .78 : .42;
  water.material.uniforms.color.value.setHex([0x456e70,0x536d70,0x354d55][state.weather]);
});
document.querySelector("#soundButton")?.addEventListener("click", e => { state.sound = !state.sound; e.currentTarget.textContent = state.sound ? "SOUND: ON" : "SOUND: OFF"; });
document.querySelector("#actionButton")?.addEventListener("click", () => carryController.interact(state));
document.querySelector("#weaponButton")?.addEventListener("click",()=>{const order=["axe","gun","knife"];selectWeapon(order[(order.indexOf(selectedWeapon)+1)%order.length]);});
document.querySelector("#attackButton")?.addEventListener("click",attack);
addEventListener("keydown",e=>{if(e.repeat)return;if(e.key.toLowerCase()==="f")attack();if(e.key.toLowerCase()==="e")carryController.interact(state);if(e.key.toLowerCase()==="q"){const order=["axe","gun","knife"];selectWeapon(order[(order.indexOf(selectedWeapon)+1)%order.length]);}});
document.querySelector("#gearButton")?.addEventListener("click", () => { sun.intensity = sun.intensity > 2 ? 1.2 : 2.2; });

function resize(){
  const w = mount.clientWidth || innerWidth, h = mount.clientHeight || innerHeight;
  camera.aspect = w/h; camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, w < 900 ? 1 : 1.15));
  renderer.setSize(w,h);
}
addEventListener("resize", resize); resize();
const clock = new THREE.Clock();
const birds = [];
const birdMat = new THREE.MeshStandardMaterial({ color: 0x18271c, roughness: 0.8 });
for(let i=0;i<7;i++){ const bird=new THREE.Group(); const body=new THREE.Mesh(new THREE.SphereGeometry(0.12,8,6),birdMat); body.scale.set(1.5,0.65,0.65); bird.add(body); const wingGeo=new THREE.BoxGeometry(0.34,0.035,0.16); const left=new THREE.Mesh(wingGeo,birdMat); left.position.x=-0.2; bird.add(left); const right=new THREE.Mesh(wingGeo,birdMat); right.position.x=0.2; bird.add(right); bird.userData={left,right,phase:rand()*6.28,radius:22+rand()*32,height:12+rand()*12,speed:0.12+rand()*0.1}; scene.add(bird); birds.push(bird); }
const butterflies=[];
const butterflyMat=new THREE.MeshStandardMaterial({color:0xf0c65a,emissive:0x503010,roughness:0.65,side:THREE.DoubleSide});
for(let i=0;i<12;i++){const b=new THREE.Group();for(const side of [-1,1]){const wing=new THREE.Mesh(new THREE.CircleGeometry(0.13,8),butterflyMat);wing.position.x=side*0.12;wing.rotation.y=side*0.3;b.add(wing);}b.userData={phase:rand()*6.28,radius:5+rand()*24,height:1.2+rand()*3};scene.add(b);butterflies.push(b);}
function animate(){
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.04);
  if (survivorMixer) survivorMixer.update(dt);
  attackCooldown=Math.max(0,attackCooldown-dt);
  if(attackTimer>0){
    attackTimer=Math.max(0,attackTimer-dt);
    const swing= Math.sin((1-attackTimer/.42)*Math.PI);
    const active=weaponGroups[selectedWeapon];
    if(active){active.rotation.x=(selectedWeapon==="gun"?-.08:-.95)*swing;active.rotation.y=(selectedWeapon==="gun"?0:.22)*swing;}
  }else{
    for(const group of Object.values(weaponGroups)){group.rotation.set(0,0,0);}
  }
  if(attackPulse){
    attackPulse.life-=dt;attackPulse.mesh.position.addScaledVector(attackPulse.direction,34*dt);
    attackPulse.mesh.scale.setScalar(1+Math.max(0,.48-attackPulse.life)*1.6);
    if(attackPulse.life<=0){scene.remove(attackPulse.mesh);attackPulse.mesh.geometry.dispose();attackPulse.mesh.material.dispose();attackPulse=null;}
  }
  let forward = (keys.w || keys.arrowup ? 1 : 0) - (keys.s || keys.arrowdown ? 1 : 0) - joyY;
  let side = (keys.d || keys.arrowright ? 1 : 0) - (keys.a || keys.arrowleft ? 1 : 0) + joyX;
  const inputLength = Math.hypot(forward, side);
  if (inputLength > 1) { forward /= inputLength; side /= inputLength; }
  state.moving = inputLength > 0.08;
  const speed = state.running ? 8.2 : 4.6;
  const targetVX = (Math.sin(state.yaw) * forward + Math.cos(state.yaw) * side) * speed;
  const targetVZ = (Math.cos(state.yaw) * forward - Math.sin(state.yaw) * side) * speed;
  state.velocityX = THREE.MathUtils.damp(state.velocityX || 0, targetVX, state.moving ? 12 : 16, dt);
  state.velocityZ = THREE.MathUtils.damp(state.velocityZ || 0, targetVZ, state.moving ? 12 : 16, dt);
  state.x += state.velocityX * dt;
  state.z += state.velocityZ * dt;
  state.jump = Math.max(0, state.jump - dt * 1.7);
  const gaitRate=state.running?13.2:9.2,gaitPhase=clock.elapsedTime*gaitRate;
  const gaitAmount=state.moving?(state.running?1:.78):0;
  const stride=Math.sin(gaitPhase),lift=Math.max(0,Math.cos(gaitPhase));
  const oppositeLift=Math.max(0,Math.cos(gaitPhase+Math.PI));
  const bob=state.moving?Math.abs(stride)*(state.running?.105:.065):0;
  player.position.set(state.x,heightAt(state.x,state.z)+bob+Math.sin((1-state.jump)*Math.PI)*Math.max(0,state.jump)*.5,state.z);
  playerLegs[0].rotation.x=stride*.62*gaitAmount;
  playerLegs[1].rotation.x=-stride*.62*gaitAmount;
  playerLegs[0].position.y=.35+lift*.055*gaitAmount;
  playerLegs[1].position.y=.35+oppositeLift*.055*gaitAmount;
  playerArms[0].rotation.x=-stride*.48*gaitAmount;
  playerArms[1].rotation.x=stride*.48*gaitAmount;
  const attackPhase=attackTimer>0?1-attackTimer/.42:0;
  const attackEnvelope=attackTimer>0?Math.sin(attackPhase*Math.PI):0;
  playerArms[1].rotation.x=(state.moving?stride*.48*gaitAmount:0)+(attackTimer>0?-1.05*attackEnvelope:0);
  playerArms[1].rotation.z=(state.moving?.035:0)+(attackTimer>0?-.42*attackEnvelope:0);
  body.rotation.x=attackTimer>0?-.10*attackEnvelope:0;
  worldWeaponRoot.rotation.x=attackTimer>0?-.25*attackEnvelope: -.25;
  viewModel.visible=state.firstPerson;
  worldWeaponRoot.visible=!state.firstPerson && worldWeaponGroups[selectedWeapon].visible;
  playerArms[0].rotation.z=state.moving?-.035:0;
  playerArms[1].rotation.z=state.moving?.035:0;
  chest.rotation.x=state.moving?.025+Math.sin(gaitPhase*2)*.018:0;
  backpack.rotation.x=state.moving?Math.sin(gaitPhase*2)*.025:0;
  faceGroup.rotation.y=state.moving?Math.sin(gaitPhase*.5)*.025:0;
  player.rotation.y = state.yaw + Math.atan2(side, Math.max(0.01,forward));
  if (survivorMixer) {
    const desired = state.jump > 0.72 && survivorActions.jump ? survivorActions.jump : state.moving ? (state.running ? survivorActions.run : survivorActions.walk) : survivorActions.idle;
    if (desired && desired !== activeSurvivorAction) {
      activeSurvivorAction?.fadeOut(0.16);
      desired.reset().fadeIn(0.16).play();
      activeSurvivorAction = desired;
    }
    if (activeSurvivorAction && (activeSurvivorAction === survivorActions.run)) activeSurvivorAction.timeScale = 1.25;
  }
  if(state.firstPerson){
    const eye=new THREE.Vector3(state.x,heightAt(state.x,state.z)+1.62,state.z);
    camera.position.lerp(eye,1-Math.exp(-12*dt));
    camera.rotation.order="YXZ";
    camera.lookAt(eye.x+Math.sin(state.yaw),eye.y+Math.sin(lookPitch),eye.z+Math.cos(state.yaw));
    viewModel.position.set(0,-0.05,-0.55);
    viewModel.rotation.set(Math.sin(clock.elapsedTime*2)*0.008,0,0);
    leftViewArm.rotation.x=state.moving?Math.sin(clock.elapsedTime*10)*0.045:0;
    rightViewArm.rotation.x=state.moving?-Math.sin(clock.elapsedTime*10)*0.045:0;
  }else{
    const target = new THREE.Vector3(state.x - Math.sin(state.yaw)*8, heightAt(state.x,state.z)+5.3, state.z - Math.cos(state.yaw)*8);
    camera.position.lerp(target, 1 - Math.exp(-4*dt));
    camera.lookAt(state.x, heightAt(state.x,state.z)+1.1+lookPitch*3, state.z);
  }
  // Living campsite VFX: flame flicker, rising embers, smoke and drifting mist.
  const t=clock.elapsedTime;
  skyUniforms.uTime.value = t;
  skyDome.position.copy(camera.position);
  foliageWindUniforms.uFoliageTime.value = t;
  // Live atmospheric motion: rain falls through the scene, pollen drifts in warm air.
  const rp=rainGeometry.attributes.position;
  if(rainField.visible){
    for(let i=0;i<rainCount;i++){
      let y=rp.getY(i)-rainSpeeds[i]*dt;
      if(y<0)y=25+rand()*12;
      rp.setY(i,y);rp.setX(i,rp.getX(i)+dt*1.8);
    }
    rp.needsUpdate=true;
  }
  const pp=pollenGeo.attributes.position;
  for(let i=0;i<pollenCount;i++){
    pp.setX(i,pp.getX(i)+Math.sin(t*.6+pollenPhase[i])*dt*.18);
    pp.setY(i,1.5+((pp.getY(i)+dt*(.08+Math.sin(pollenPhase[i])*.025))%14));
    pp.setZ(i,pp.getZ(i)+Math.cos(t*.4+pollenPhase[i])*dt*.12);
  }
  pp.needsUpdate=true;
  flames.forEach((flame,i)=>{flame.scale.y=.78+Math.sin(t*8+i*1.7)*.24;flame.rotation.z=Math.sin(t*4+i)*.18;});
  fireLight.intensity=2.35+Math.sin(t*13)*.48+Math.sin(t*21)*.22;
  const ep=emberGeo.attributes.position;
  for(let i=0;i<emberCount;i++){ep.setY(i,(ep.getY(i)+dt*(.55+(i%5)*.12))%2.5);ep.setX(i,Math.sin(t*1.7+emberPhases[i])*.38);}ep.needsUpdate=true;
  const sp=smokeGeo.attributes.position;
  for(let i=0;i<22;i++){sp.setY(i,(sp.getY(i)+dt*.34)%3.2);sp.setX(i,Math.sin(t*.7+smokePhases[i])*.32);}sp.needsUpdate=true;
  mist.forEach((m,i)=>{m.position.x+=Math.sin(t*.18+i)*dt*.12;m.material.opacity=.045+Math.sin(t*.6+i)*.018;});
  sunRays.forEach((ray,i)=>{ray.material.opacity=.022+.012*Math.sin(t*.35+i*1.7);ray.rotation.y=Math.sin(t*.12+i)*.08;});
  if(!state.moving){chest.scale.y=1+Math.sin(t*1.7)*.012;faceGroup.rotation.y=Math.sin(t*.42)*.035;}
  water.position.y = 0.18 + Math.sin(clock.elapsedTime*0.8)*0.018;
  pondRipples.forEach(ring=>{const phase=(t*0.22+ring.userData.phase)%1,scale=0.45+phase*3.2;ring.scale.set(scale,scale,1);ring.material.opacity=(1-phase)*0.2;});
  waterRefraction.position.y = water.position.y + 0.015;
  const waterPos=waterGeometry.attributes.position;
  for(let i=0;i<waterPos.count;i++){
    const x=waterPos.getX(i),z=waterPos.getY(i);
    const broad=Math.sin(x*0.48+t*1.05+Math.sin(z*.32+t*.42))*0.105;
    const cross=Math.cos(z*.82-t*0.86+x*.18)*0.052;
    const ripple=Math.sin((x+z)*1.65+t*2.1)*0.018;
    waterPos.setZ(i,broad+cross+ripple);
  }
  waterPos.needsUpdate=true;waterGeometry.computeVertexNormals();
  for(const item of animatedTrees){item.tree.rotation.z=Math.sin(clock.elapsedTime*0.75+item.phase)*item.sway;item.tree.rotation.x=Math.cos(clock.elapsedTime*0.58+item.phase)*item.sway*0.55;}
  for(let i=0;i<birds.length;i++){const b=birds[i],u=b.userData,a=clock.elapsedTime*u.speed+u.phase;b.position.set(state.x+Math.cos(a)*u.radius,u.height+Math.sin(a*2)*1.4,state.z+Math.sin(a)*u.radius);b.rotation.y=-a+Math.PI/2;u.left.rotation.z=Math.sin(clock.elapsedTime*12+u.phase)*0.65;u.right.rotation.z=-Math.sin(clock.elapsedTime*12+u.phase)*0.65;}
  for(const b of butterflies){const u=b.userData,a=clock.elapsedTime*0.55+u.phase;b.position.set(state.x+Math.cos(a)*u.radius,u.height+Math.sin(a*2)*0.45,state.z+Math.sin(a)*u.radius);b.rotation.y=-a; b.scale.y=0.75+Math.abs(Math.sin(clock.elapsedTime*10+u.phase))*0.5;}
  if(mapCtx && clock.elapsedTime-mapLastDraw>0.18){
    mapLastDraw=clock.elapsedTime;
    drawWorldMap();
  }
  carryController.update(dt, state, player, chest, playerArms);
  renderer.render(scene,camera);
}
animate();
if(loading) loading.remove();
if(hint) hint.textContent = "USE THE PAD OR WASD TO MOVE · DRAG TO LOOK";
