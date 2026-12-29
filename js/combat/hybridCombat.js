export class HybridCombatController {
  constructor(THREE, options) {
    this.THREE = THREE;
    this.options = options;
    this.weapon = "axe";
    this.mode = "idle";
    this.elapsed = 0;
    this.duration = 0.62;
    this.attackDuration = 0.78;
    this.lastRigDelta = new Map();
    this.rig = {};
    this.worldWeaponScale = 1;
    this.leftViewRest = options.leftViewArm.position.clone();
  }

  bindRig(model) {
    const bones = [];
    model.traverse((node) => {
      if (node.isBone) bones.push(node);
    });
    const find = (patterns) => bones.find((bone) => {
      const name = bone.name.toLowerCase().replace(/[^a-z]/g, "");
      return patterns.some((pattern) => name.includes(pattern));
    });
    this.rig = {
      rightUpper: find(["mixamorigrightarm", "rightupperarm", "rightarm"]),
      leftUpper: find(["mixamorigleftarm", "leftupperarm", "leftarm"]),
      rightFore: find(["mixamorigrightforearm", "rightforearm", "rightlowerarm"]),
      leftFore: find(["mixamorigleftforearm", "leftforearm", "leftlowerarm"]),
      rightHand: find(["mixamorigrighthand", "righthand", "handr"])
    };
    if (this.rig.rightHand) {
      this.rig.rightHand.add(this.options.worldWeaponRoot);
      this.options.worldWeaponRoot.position.set(0, 0, 0);
      this.options.worldWeaponRoot.rotation.set(0, 0, 0);
      this.worldWeaponScale = 0.56;
    }
  }

  clearRigPose() {
    for (const [bone, delta] of this.lastRigDelta) {
      bone.quaternion.multiply(delta.clone().invert());
    }
    this.lastRigDelta.clear();
  }

  applyRigRotation(bone, x, y, z) {
    if (!bone) return;
    const delta = new this.THREE.Quaternion().setFromEuler(
      new this.THREE.Euler(x, y, z, "XYZ")
    );
    bone.quaternion.multiply(delta);
    this.lastRigDelta.set(bone, delta);
  }

  equip(name) {
    this.weapon = name;
    this.mode = "equip";
    this.elapsed = 0;
    this.duration = name === "gun" ? 0.72 : 0.62;

    const { weaponGroups, worldWeaponGroups } = this.options;
    for (const [key, group] of Object.entries(weaponGroups)) {
      group.visible = key === name;
      if (key === name) group.scale.setScalar(0.72);
    }
    for (const [key, group] of Object.entries(worldWeaponGroups)) {
      group.visible = key === name;
      if (key === name) group.scale.setScalar(0.72);
    }
  }

  attack() {
    if (this.mode === "attack") return false;
    this.mode = "attack";
    this.elapsed = 0;
    this.duration = this.weapon === "gun" ? 0.28 : this.weapon === "axe" ? 0.86 : 0.52;
    this.attackDuration = this.duration;
    return true;
  }

  update(dt, frame) {
    const {
      playerArms, leftViewArm, rightViewArm, weaponGroups,
      worldWeaponGroups, worldWeaponRoot, viewModel
    } = this.options;

    if (this.mode === "equip" || this.mode === "attack") {
      this.elapsed = Math.min(this.duration, this.elapsed + dt);
      if (this.elapsed >= this.duration) this.mode = "idle";
    }

    const progress = this.mode === "equip"
      ? this.elapsed / this.duration
      : this.mode === "attack"
        ? this.elapsed / this.duration
        : 0;
    const envelope = this.mode === "equip"
      ? Math.sin(Math.PI * progress)
      : this.mode === "attack"
        ? Math.sin(Math.PI * progress)
        : 0;
    const equipIn = this.mode === "equip"
      ? 1 - Math.pow(1 - Math.min(1, progress), 3)
      : 1;
    const movingSway = frame.moving ? Math.sin(frame.gaitPhase) * 0.035 : 0;
    const gun = this.weapon === "gun";
    const axe = this.weapon === "axe";

    // Third-person procedural pose is layered over the walk/run base pose.
    const right = playerArms[1];
    const left = playerArms[0];
    right.rotation.x += (this.mode === "equip" ? -0.72 * envelope : 0)
      + (this.mode === "attack" ? (gun ? -0.22 : -1.18) * envelope : 0);
    right.rotation.z += (this.mode === "equip" ? -0.22 * envelope : 0)
      + (this.mode === "attack" ? (axe ? -0.52 : -0.12) * envelope : 0);
    left.rotation.x += (gun ? -0.18 : 0) * equipIn;
    left.rotation.z += (gun ? 0.42 : 0) * equipIn;

    // The weapon is parented to the right-hand pivot, so it follows the hand.
    worldWeaponRoot.scale.setScalar(this.worldWeaponScale * (this.mode === "equip" ? 0.72 + equipIn * 0.28 : 1));
    worldWeaponRoot.rotation.x = -0.25
      + (this.mode === "equip" ? -0.18 * envelope : 0)
      + (this.mode === "attack" ? (gun ? 0.12 : -0.95) * envelope : 0);
    worldWeaponRoot.rotation.z = -0.12 + (this.mode === "attack" && !gun ? -0.22 * envelope : 0);

    // First-person arms use the same state clock and matching weapon motion.
    const supportHandTarget = new this.THREE.Vector3(0.85, -0.27, -0.42);
    leftViewArm.position.copy(this.leftViewRest).lerp(supportHandTarget, gun ? equipIn : 0);
    leftViewArm.rotation.x = (frame.moving ? Math.sin(frame.gaitPhase) * 0.045 : 0)
      - (gun ? 0.12 * equipIn : 0) + (this.mode === "equip" ? -0.34 * envelope : 0);
    rightViewArm.rotation.x = (frame.moving ? -Math.sin(frame.gaitPhase) * 0.045 : 0)
      + (this.mode === "equip" ? -0.52 * envelope : 0)
      + (this.mode === "attack" ? (gun ? 0.18 : -1.05) * envelope : 0);
    rightViewArm.rotation.z = 0.42 + (this.mode === "equip" ? -0.16 * envelope : 0)
      + (this.mode === "attack" && !gun ? -0.34 * envelope : 0);

    for (const group of Object.values(weaponGroups)) {
      if (group.visible) {
        group.scale.setScalar(this.mode === "equip" ? 0.72 + equipIn * 0.28 : 1);
        group.rotation.x = this.mode === "attack" ? (gun ? -0.12 : -0.88) * envelope : 0;
        group.rotation.y = this.mode === "attack" && axe ? 0.24 * envelope : 0;
      }
    }
    for (const group of Object.values(worldWeaponGroups)) {
      if (group.visible) {
        group.scale.setScalar(this.mode === "equip" ? 0.72 + equipIn * 0.28 : 1);
        group.rotation.x = this.mode === "attack" ? (gun ? -0.08 : -0.72) * envelope : 0;
        group.rotation.y = this.mode === "attack" && axe ? 0.16 * envelope : 0;
      }
    }

    // Apply a small additive pose to the imported rig after its locomotion clip.
    const rigArmX = this.mode === "equip" ? -0.48 * envelope
      : this.mode === "attack" ? (gun ? 0.12 : -0.72) * envelope : 0;
    this.applyRigRotation(this.rig.rightUpper, rigArmX, 0, this.mode === "attack" && !gun ? -0.22 * envelope : 0);
    this.applyRigRotation(this.rig.leftUpper, gun ? -0.10 * equipIn : 0, 0, gun ? 0.22 * equipIn : 0);
    this.applyRigRotation(this.rig.rightFore, this.mode === "attack" && !gun ? -0.28 * envelope : 0, 0, 0);
    this.applyRigRotation(this.rig.leftFore, gun ? -0.12 * equipIn : 0, 0, 0);

    viewModel.visible = frame.firstPerson;
    if (frame.hint && this.mode === "equip" && progress > 0.78) {
      frame.hint.textContent = this.weapon.toUpperCase() + " READY";
    }
  }
}
