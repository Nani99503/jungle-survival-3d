// Isolated survival pickup/carry controller.
// Adds a harmless field-supplies bundle without changing the existing world or controls.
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
    this.duration = 0.82;
    this.start = new THREE.Vector3(0, heightAt(0, 10.7) + 0.12, 10.7);

    const canvasMat = new THREE.MeshStandardMaterial({ color: 0x7a6848, roughness: 0.96 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x403a2c, roughness: 0.92 });
    const clothMat = new THREE.MeshStandardMaterial({ color: 0x9a8a63, roughness: 1 });
    const bottleMat = new THREE.MeshStandardMaterial({ color: 0x71877e, metalness: 0.28, roughness: 0.42 });

    const makeBundle = () => {
      const bundle = new THREE.Group();
      const sack = new THREE.Mesh(new THREE.SphereGeometry(0.31, 18, 14), canvasMat);
      sack.scale.set(1.25, 0.82, 0.82);
      sack.position.y = 0.03;
      sack.castShadow = true;
      bundle.add(sack);

      const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.58, 14), clothMat);
      roll.rotation.z = Math.PI / 2;
      roll.position.set(0, 0.22, -0.02);
      roll.castShadow = true;
      bundle.add(roll);

      const strap = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.025, 7, 20), darkMat);
      strap.rotation.y = Math.PI / 2;
      strap.scale.set(0.78, 1, 1);
      strap.position.y = 0.02;
      bundle.add(strap);

      const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.23, 12), bottleMat);
      bottle.position.set(0.25, -0.02, 0.12);
      bottle.castShadow = true;
      bundle.add(bottle);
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
    this.lastFirstPerson = false;
  }

  setHint(message) {
    if (this.hint) this.hint.textContent = message;
  }

  interact(state) {
    if (this.phase === "ground") {
      const distance = Math.hypot(state.x - this.start.x, state.z - this.start.z);
      if (distance > 2.8) {
        this.setHint("MOVE CLOSER TO THE FIELD SUPPLIES · PRESS E / ACT");
        return;
      }
      this.phase = "pickup";
      this.elapsed = 0;
      this.pickupFrom.copy(this.groundBundle.position);
      this.pickupTo.set(
        state.x + Math.sin(state.yaw) * 0.48,
        this.heightAt(state.x, state.z) + 1.08,
        state.z + Math.cos(state.yaw) * 0.48
      );
      this.setHint("PICKING UP FIELD SUPPLIES...");
      return;
    }
    if (this.phase === "carried") {
      this.phase = "drop";
      this.elapsed = 0;
      this.pickupFrom.set(
        state.x + Math.sin(state.yaw) * 0.48,
        this.heightAt(state.x, state.z) + 1.08,
        state.z + Math.cos(state.yaw) * 0.48
      );
      this.pickupTo.set(
        state.x + Math.sin(state.yaw) * 0.95,
        this.heightAt(state.x + Math.sin(state.yaw) * 0.95, state.z + Math.cos(state.yaw) * 0.95) + 0.12,
        state.z + Math.cos(state.yaw) * 0.95
      );
      this.groundBundle.position.copy(this.pickupFrom);
      this.groundBundle.visible = true;
      this.setHint("SETTING DOWN FIELD SUPPLIES...");
    }
  }

  update(dt, state, player, chest, playerArms) {
    const distance = Math.hypot(state.x - this.start.x, state.z - this.start.z);
    if (this.phase === "ground" && distance < 3.2) {
      this.setHint("FIELD SUPPLIES NEARBY · PRESS E / ACT TO PICK UP");
    }

    let pose = 0;
    if (this.phase === "pickup" || this.phase === "drop") {
      this.elapsed += dt;
      const raw = Math.min(1, this.elapsed / this.duration);
      const eased = raw * raw * (3 - 2 * raw);
      pose = Math.sin(raw * Math.PI);
      const rising = this.phase === "pickup" ? eased : 1 - eased;
      this.groundBundle.position.lerpVectors(this.pickupFrom, this.pickupTo, eased);
      this.groundBundle.rotation.x = (this.phase === "pickup" ? -0.28 : 0.28) * pose;
      this.groundBundle.rotation.z = Math.sin(raw * Math.PI) * 0.12;

      if (raw >= 1) {
        if (this.phase === "pickup") {
          this.phase = "carried";
          this.groundBundle.visible = false;
          this.thirdPersonBundle.visible = true;
          this.firstPersonBundle.visible = true;
          this.setHint("FIELD SUPPLIES COLLECTED · CARRYING");
        } else {
          this.phase = "ground";
          this.groundBundle.position.copy(this.pickupTo);
          this.groundBundle.rotation.set(0, state.yaw, 0);
          this.groundBundle.visible = true;
          this.thirdPersonBundle.visible = false;
          this.firstPersonBundle.visible = false;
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
