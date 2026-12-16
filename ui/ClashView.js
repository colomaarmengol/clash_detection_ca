/*
 * ClashView.js
 *
 * Shows a clash on the model: element A in red and element B in green, the
 * rest of the model as it is, transparent or hidden, and the camera of the
 * Orbit tool centred on the clash. Everything is temporary: the original
 * materials are kept by ObjectUtils.applyMaterial and restored by clear().
 *
 * @author Coloma+Armengol
 */

import { ObjectUtils } from "platform/utils/ObjectUtils.js";
import { Solid } from "platform/core/Solid.js";
import * as THREE from "three";

const COLOR_A = 0xe5484d;
const COLOR_B = 0x30a46c;

class ClashView
{
  static MODES = ["color", "ghost", "isolate"];

  constructor(application)
  {
    this.application = application;
    this.mode = "ghost";
    this.current = null;
    this._changed = false;
    this._hiddenEdges = [];

    this.materialA = new THREE.MeshPhongMaterial({
      name : "ClashA", color : COLOR_A, side : THREE.DoubleSide,
      polygonOffset : true, polygonOffsetFactor : 1, shininess : 10 });
    this.materialB = new THREE.MeshPhongMaterial({
      name : "ClashB", color : COLOR_B, side : THREE.DoubleSide,
      polygonOffset : true, polygonOffsetFactor : 1, shininess : 10 });
    this.ghostMaterial = new THREE.MeshLambertMaterial({
      name : "ClashGhost", color : 0xb8bcc2, transparent : true,
      opacity : 0.12, depthWrite : false, side : THREE.DoubleSide });
    this.hiddenMaterial = new THREE.MeshBasicMaterial({
      name : "ClashHidden", visible : false });
    this.ghostEdgeMaterial = new THREE.LineBasicMaterial({
      name : "ClashGhostEdges", color : 0x000000, transparent : true,
      opacity : 0.06, depthWrite : false });

    for (let material of [this.materialA, this.materialB,
      this.ghostMaterial, this.hiddenMaterial, this.ghostEdgeMaterial])
    {
      // the materials are shared: applyMaterial must never dispose them
      material.dispose = () => {};
    }
  }

  static get colorA()
  {
    return "#" + COLOR_A.toString(16).padStart(6, "0");
  }

  static get colorB()
  {
    return "#" + COLOR_B.toString(16).padStart(6, "0");
  }

  /**
   * @param {Object} clash - with a, b (ClashElement), point and box
   * @param {Object} [options]
   * @param {boolean} [options.camera=true] - move the camera to the clash
   */
  show(clash, { camera = true } = {})
  {
    this.restoreMaterials();
    this.current = clash;

    const objectA = clash.a?.object;
    const objectB = clash.b?.object;
    if (!objectA || !objectB) return; // a resolved clash (no objects)

    const otherMaterial = this.mode === "ghost" ? this.ghostMaterial :
      this.mode === "isolate" ? this.hiddenMaterial : null;

    const materials = new Map([[objectA, this.materialA],
      [objectB, this.materialB]]);

    // like the Histogram: the material goes down the groups to the solids
    // and meshes (a Solid applies it to its faces)
    const apply = (object, material) =>
    {
      const own = materials.get(object);
      if (own) material = own;

      if (object instanceof Solid || object.isMesh)
      {
        if (material)
        {
          ObjectUtils.applyMaterial(object, material, false);
          if (material === this.ghostMaterial && object instanceof Solid &&
              object.edgesObject)
          {
            ObjectUtils.applyMaterial(object.edgesObject,
              this.ghostEdgeMaterial, false);
          }
          if (material === this.hiddenMaterial && object instanceof Solid &&
              object.edgesVisible)
          {
            object.edgesVisible = false;
            this._hiddenEdges.push(object);
          }
        }
      }
      else if (object.isLine)
      {
        // loose lines (axes, annotations) are hidden only when isolating
        if (material === this.hiddenMaterial)
        {
          ObjectUtils.applyMaterial(object, material, false);
        }
      }
      else if (object.type === "Object3D" || object.type === "Group" ||
               object === this.application.baseObject)
      {
        for (let child of object.children)
        {
          apply(child, material);
        }
      }
    };

    if (otherMaterial)
    {
      apply(this.application.baseObject, otherMaterial);
    }
    else
    {
      apply(objectA, this.materialA);
      apply(objectB, this.materialB);
    }
    this._changed = true;

    this.application.destroyBatchedGroup?.();

    if (camera) this.focusCamera(clash);
    this.application.repaint();
  }

  setMode(mode)
  {
    if (!ClashView.MODES.includes(mode)) return;
    this.mode = mode;
    if (this.current) this.show(this.current, { camera : false });
  }

  /* centres the orbit camera on the clash */
  focusCamera(clash)
  {
    const application = this.application;
    const box = clash.box || new THREE.Box3().setFromCenterAndSize(
      clash.point, new THREE.Vector3(1, 1, 1));
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3()).length();

    // some context around the clash, also for the very small ones
    const radius = THREE.MathUtils.clamp(size * 3, 4, 40);

    const orbit = application.tools?.orbit;
    if (orbit)
    {
      // the clash seen from above at an angle, keeping the user's heading.
      // The camera is placed now with the Orbit math, also when Orbit is not
      // the active tool (it then goes on from here when it is activated).
      orbit.center.copy(center);
      orbit.radius = radius;
      orbit.phi = 0.95;
      orbit.updateCamera = true;
      if (typeof orbit.animate === "function") orbit.animate({ delta : 0 });
      application.repaint();
      return;
    }

    // other navigation tool: the camera looks at the clash
    const camera = application.camera;
    const direction = new THREE.Vector3();
    camera.getWorldDirection(direction);
    const position = center.clone().addScaledVector(direction, -radius);
    if (camera.parent)
    {
      camera.parent.updateMatrixWorld(true);
      camera.parent.worldToLocal(position);
    }
    camera.position.copy(position);
    camera.updateMatrix();
    camera.updateMatrixWorld(true);
    application.notifyObjectsChanged(camera, this);
  }

  restoreMaterials()
  {
    if (!this._changed) return;

    this.application.baseObject.traverse(object =>
    {
      ObjectUtils.applyMaterial(object, null, false);
    });
    for (let solid of this._hiddenEdges)
    {
      solid.edgesVisible = true;
    }
    this._hiddenEdges = [];
    this._changed = false;
    this.application.destroyBatchedGroup?.();
  }

  clear()
  {
    this.restoreMaterials();
    this.current = null;
    this.application.repaint();
  }
}

export { ClashView };
