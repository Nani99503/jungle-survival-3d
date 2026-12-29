// Detailed survival-supplies pickup and carry controller.
// Keeps the existing interaction API and changes only the harmless field-supplies prop.
export class SurvivalCarryController {
  constructor(THREE, { scene, player, camera, viewModel, leftViewArm, rightViewArm, heightAt, hint }) {
    this.THREE = THREE;
    this.scene = scene;
    this.player = player;
    this.camera = camera;
    this.viewModel = viewModel;
    this.leftViewArm = leftViewArm;
    this.rightViewArm = rightViewArm;
    this.heightAt = heightAt;
    this.hint = hint;
    this.phase = "ground";
    this.elapsed = 0;
    this.duration = 0.88;
    this.start = new THREE.Vector3(0, heightAt(0, 10.7) + 0.12, 10.7);

    // Small procedural canvas textures: no external downloads or paid assets.
    const fabricCanvas = document.createElement("canvas");
    fabricCanvas.width = fabricCanvas.height = 512;
    const fg = fabricCanvas.getContext("2d");
    fg.fillStyle = "#756247";
    fg.fillRect(0, 0, 512, 512);
    let seed = 72831;
    const random = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
    for (let i = 0; i < 15000; i++) {
      const x = random() * 512, y = random() * 512;
      const a = 0.035 + random() * 0.12;
      fg.strokeStyle = random() > 0.5 ? `rgba(24,20,14,${a})` : `rgba(220,198,153,${a})`;
      fg.lineWidth = 0.5 + random() * 1.1;
      fg.beginPath(); fg.moveTo(x, y); fg.lineTo(x + 1.5 + random() * 4, y + 1); fg.stroke();
    }
    for (let i = 0; i < 90; i++) {
      fg.fillStyle = `rgba(30,25,17,${0.025 + random() * 0.045})`;
      fg.beginPath(); fg.ellipse(random() * 512, random() * 512, 5 + random() * 20, 2 + random() * 8, random() * 3, 0, Math.PI * 2); fg.fill();
    }
    const fabricTexture = new THREE.CanvasTexture(fabricCanvas);
    fabricTexture.colorSpace = THREE.SRGBColorSpace;
    fabricTexture.wrapS = fabricTexture.wrapT = THREE.RepeatWrapping;
    fabricTexture.repeat.set(1.7, 1.25);
    fabricTexture.anisotropy = 8;

    const fabric = new THREE.MeshStandardMaterial({ map: fabricTexture, color: 0xd1c5a6, roughness: 0.96, bumpMap: fabricTexture, bumpScale: 0.018 });
    const canvasDark = new THREE.MeshStandardMaterial({ color: 0x29291f, roughness: 0.88 });
    const seamMat = new THREE.MeshStandardMaterial({ color: 0xb6a078, roughness: 1 });
    const bottleMat = new THREE.MeshPhysicalMaterial({ color: 0x526f67, roughness: 0.24, metalness: 0.12, clearcoat: 0.65, clearcoatRoughness: 0.2 });
    const capMat = new THREE.MeshStandardMaterial({ color: 0x242b27, roughness: 0.58 });
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x8a8978, metalness: 0.78, roughness: 0.28 });

    const makeTube = (points, radius, material, segments = 48) => {
      const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
      const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, segments, radius, 8, false), material);
      mesh.castShadow = true;
      return mesh;
    };

    const makeBundle = () => {
      const bundle = new THREE.Group();
      // Soft duffel/supply roll silhouette with enough segments for smooth highlights.
      const sack = new THREE.Mesh(new THREE.SphereGeometry(0.34, 48, 32), fabric);
      sack.scale.set(1.28, 0.82, 0.82);
      sack.position.y = 0.015;
      sack.castShadow = true;
      sack.receiveShadow = true;
      bundle.add(sack);

      // Rounded end panels and stitched perimeter seams.
      for (const side of [-1, 1]) {
        const panel = new THREE.Mesh(new THREE.SphereGeometry(0.275, 32, 24), fabric);
        panel.scale.set(0.22, 0.78, 0.78);
        panel.position.x = side * 0.405;
        panel.position.y = 0.015;
        panel.castShadow = true;
        bundle.add(panel);
      }
      bundle.add(makeTube([[-0.36,0.11,0.12],[-0.2,0.27,0.25],[0,0.30,0.27],[0.2,0.27,0.25],[0.36,0.11,0.12]], 0.009, seamMat));
      bundle.add(makeTube([[-0.36,-0.08,0.12],[-0.2,-0.22,0.25],[0,-0.25,0.27],[0.2,-0.22,0.25],[0.36,-0.08,0.12]], 0.007, seamMat));

      // Rolled canvas blanket, with end discs and subtle wrap bands.
      const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.64, 40, 1), new THREE.MeshStandardMaterial({ color: 0x9b8964, roughness: 0.98, bumpMap: fabricTexture, bumpScale: 0.012 }));
      roll.rotation.z = Math.PI / 2;
      roll.position.set(0, 0.235, -0.045);
      roll.castShadow = true;
      bundle.add(roll);
      for (const x of [-0.22, 0.22]) {
        const band = new THREE.Mesh(new THREE.TorusGeometry(0.107, 0.012, 8, 32), canvasDark);
        band.rotation.y = Math.PI / 2;
        band.position.set(x, 0.235, -0.045);
        bundle.add(band);
      }

      // Curved webbing strap and two metal adjustment loops.
      bundle.add(makeTube([[-0.39,0.20,0.13],[-0.30,0.36,0.20],[0,0.40,0.22],[0.30,0.36,0.20],[0.39,0.20,0.13]], 0.027, canvasDark));
      bundle.add(makeTube([[-0.39,-0.17,0.13],[-0.28,-0.31,0.18],[0,-0.34,0.19],[0.28,-0.31,0.18],[0.39,-0.17,0.13]], 0.025, canvasDark));
      for (const x of [-0.29, 0.29]) {
        const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.09, 0.025), metalMat);
        buckle.position.set(x, 0.315, 0.205);
        buckle.castShadow = true;
        bundle.add(buckle);
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.075, 0.03), canvasDark);
        bar.position.set(x, 0.315, 0.222);
        bundle.add(bar);
      }

      // Rounded reusable bottle with shoulder, neck, cap and grip rings.
      const bottle = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.064, 0.13, 8, 24), bottleMat);
      body.scale.set(0.9, 1, 0.9);
      body.position.y = 0.01;
      body.castShadow = true;
      bottle.add(body);
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.055, 24), bottleMat);
      neck.position.y = 0.105;
      bottle.add(neck);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.039, 0.039, 0.045, 24), capMat);
      cap.position.y = 0.155;
      bottle.add(cap);
      const capRim = new THREE.Mesh(new THREE.TorusGeometry(0.039, 0.004, 6, 24), metalMat);
      capRim.position.y = 0.132;
      bottle.add(capRim);
      bottle.position.set(0.27, -0.015, 0.17);
      bottle.rotation.z = -0.12;
      bundle.add(bottle);

      // Small side pouch, zipper track and pull tab.
      const pouch = new THREE.Mesh(new THREE.SphereGeometry(0.13, 28, 20), fabric);
      pouch.scale.set(0.55, 0.72, 0.38);
      pouch.position.set(-0.24, -0.11, 0.265);
      pouch.castShadow = true;
      bundle.add(pouch);
      bundle.add(makeTube([[-0.31,-0.035,0.305],[-0.24,0.005,0.31],[-0.17,-0.035,0.305]], 0.006, metalMat, 16));
      return bundle;
    };

    this.groundBundle = makeBundle();
    this.groundBundle.position.copy(this.start);
    this.groundBundle.rotation.y = 0.35;
    this.scene.add(this.groundBundle);

    this.thirdPersonBundle = makeBundle();
    this.thirdPersonBundle.scale.setScalar(0.82);
    this.thirdPersonBundle.position.set(0, 1.12, 0.48);
    this.thirdPersonBundle.rotation.set(-0.12, 0, 0);
    this.thirdPersonBundle.visible = false;
    this.player.add(this.thirdPersonBundle);

    this.firstPersonBundle = makeBundle();
    this.firstPersonBundle.scale.setScalar(0.52);
    this.firstPersonBundle.position.set(0, -0.48, -0.86);
    this.firstPersonBundle.rotation.set(-0.12, 0, 0);
    this.firstPersonBundle.visible = false;
    this.camera.add(this.firstPersonBundle);

    this.pickupFrom = new THREE.Vector3();
    this.pickupTo = new THREE.Vector3();
  }

  setHint(message) { if (this.hint) this.hint.textContent = message; }

  interact(state) {
    if (this.phase === "ground") {
      const distance = Math.hypot(state.x - this.start.x, state.z - this.start.z);
      if (distance > 2.8) { this.setHint("MOVE CLOSER TO THE FIELD SUPPLIES · PRESS E / ACT"); return; }
      this.phase = "pickup";
      this.elapsed = 0;
      this.pickupFrom.copy(this.groundBundle.position);
      this.pickupTo.set(state.x + Math.sin(state.yaw) * 0.48, this.heightAt(state.x, state.z) + 1.08, state.z + Math.cos(state.yaw) * 0.48);
      this.setHint("PICKING UP FIELD SUPPLIES...");
      return;
    }
    if (this.phase === "carried") {
      this.phase = "drop";
      this.elapsed = 0;
      this.pickupFrom.set(state.x + Math.sin(state.yaw) * 0.48, this.heightAt(state.x, state.z) + 1.08, state.z + Math.cos(state.yaw) * 0.48);
      const dx = Math.sin(state.yaw) * 0.95, dz = Math.cos(state.yaw) * 0.95;
      this.pickupTo.set(state.x + dx, this.heightAt(state.x + dx, state.z + dz) + 0.12, state.z + dz);
      this.groundBundle.position.copy(this.pickupFrom);
      this.groundBundle.visible = true;
      this.setHint("SETTING DOWN FIELD SUPPLIES...");
    }
  }

  update(dt, state, player, chest, playerArms) {
    const distance = Math.hypot(state.x - this.start.x, state.z - this.start.z);
    if (this.phase === "ground" && distance < 3.2) this.setHint("FIELD SUPPLIES NEARBY · PRESS E / ACT TO PICK UP");

    let pose = 0;
    if (this.phase === "pickup" || this.phase === "drop") {
      this.elapsed += dt;
      const raw = Math.min(1, this.elapsed / this.duration);
      const eased = raw * raw * (3 - 2 * raw);
      pose = Math.sin(raw * Math.PI);
      this.groundBundle.position.lerpVectors(this.pickupFrom, this.pickupTo, eased);
      this.groundBundle.rotation.x = (this.phase === "pickup" ? -0.28 : 0.28) * pose;
      this.groundBundle.rotation.z = Math.sin(raw * Math.PI) * 0.12;
      if (raw >= 1) {
        if (this.phase === "pickup") {
          this.phase = "carried";
          this.groundBundle.visible = false;
          this.setHint("FIELD SUPPLIES COLLECTED · CARRYING");
        } else {
          this.phase = "ground";
          this.groundBundle.position.copy(this.pickupTo);
          this.groundBundle.rotation.set(0, state.yaw, 0);
          this.groundBundle.visible = true;
          this.start.copy(this.pickupTo);
          this.setHint("FIELD SUPPLIES SET DOWN");
        }
      }
    }

    if (this.phase === "pickup" || this.phase === "drop") {
      const reach = this.phase === "pickup" ? 1 : -1;
      chest.rotation.x = -0.14 * pose * reach;
      playerArms[0].rotation.x = -0.82 * pose * reach;
      playerArms[1].rotation.x = -0.82 * pose * reach;
      playerArms[0].rotation.z = -0.22 * pose;
      playerArms[1].rotation.z = 0.22 * pose;
      this.leftViewArm.rotation.x = -0.16 * pose;
      this.rightViewArm.rotation.x = -0.16 * pose;
    } else if (this.phase === "carried") {
      chest.rotation.x = -0.035;
      playerArms[0].rotation.x = -0.72;
      playerArms[1].rotation.x = -0.72;
      playerArms[0].rotation.z = -0.22;
      playerArms[1].rotation.z = 0.22;
      this.leftViewArm.rotation.x = -0.12;
      this.rightViewArm.rotation.x = -0.12;
    }
    this.thirdPersonBundle.visible = this.phase === "carried" && !state.firstPerson;
    this.firstPersonBundle.visible = this.phase === "carried" && state.firstPerson;
  }
}
