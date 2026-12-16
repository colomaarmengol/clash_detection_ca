/*
 * ElementIndex.js
 *
 * The IFC elements of the scene that take part in the clash tests: their
 * model, discipline, world bounding box and, only when a test needs it,
 * their world geometry with a BVH (three-mesh-bvh) for the exact tests.
 *
 * An element is an object with IFC data (userData.IFC) and its own
 * representation (child "IfcRepresentation"). Spaces, openings and other
 * non physical classes are left out.
 *
 * @author Coloma+Armengol
 */

import { Disciplines } from "./Disciplines.js";
import { MeshBVH } from "../lib/three-mesh-bvh/three-mesh-bvh.module.js";
import * as THREE from "three";

const REPRESENTATION_NAME = "IfcRepresentation";

const EXCLUDED_CLASSES = new Set([
  "IfcOpeningElement", "IfcOpeningStandardCase", "IfcVoidingFeature",
  "IfcSite", "IfcBuilding", "IfcBuildingStorey", "IfcProject",
  "IfcAnnotation", "IfcGrid", "IfcVirtualElement", "IfcSpatialZone",
  "IfcExternalSpatialElement", "IfcGeographicElement", "IfcAlignment",
  "IfcFacility", "IfcFacilityPart", "IfcZone"
]);

class ClashElement
{
  constructor(id, object, representation, model, modelName)
  {
    const ifc = object.userData.IFC;

    this.id = id;
    this.object = object;
    this.representation = representation;
    this.model = model;
    this.modelName = modelName || ClashElement.getModelName(model);
    this.ifcClassName = ifc.ifcClassName;
    this.name = ifc.Name || object.name || ifc.ifcClassName;
    this.globalId = ifc.GlobalId || object.uuid;
    this.storey = ClashElement.findStorey(object);
    this.discipline = "ALT";
    this.box = new THREE.Box3();
    this.triangleCount = 0;
    this._geometry = null;
    this._bvh = null;

    this.updateBox();
  }

  static getModelName(model)
  {
    return model?.name || model?.userData?.IFC?.Name || "model";
  }

  static findStorey(object)
  {
    let parent = object.parent;
    while (parent)
    {
      const ifc = parent.userData?.IFC;
      if (ifc?.ifcClassName === "IfcBuildingStorey")
      {
        return ifc.Name || parent.name || "";
      }
      parent = parent.parent;
    }
    return "";
  }

  /* meshes of the representation (faces of the solids) */
  getMeshes()
  {
    const meshes = [];
    this.representation.traverse(object =>
    {
      if (object.isMesh && object.geometry?.attributes?.position)
      {
        meshes.push(object);
      }
    });
    return meshes;
  }

  updateBox()
  {
    const box = this.box.makeEmpty();
    const meshBox = new THREE.Box3();
    let triangles = 0;

    for (let mesh of this.getMeshes())
    {
      const geometry = mesh.geometry;
      if (geometry.boundingBox === null) geometry.computeBoundingBox();
      meshBox.copy(geometry.boundingBox).applyMatrix4(mesh.matrixWorld);
      box.union(meshBox);
      triangles += geometry.index ?
        geometry.index.count / 3 : geometry.attributes.position.count / 3;
    }
    this.triangleCount = Math.floor(triangles);
  }

  get isEmpty()
  {
    return this.box.isEmpty() || this.triangleCount === 0;
  }

  /* world geometry of all the meshes, with its BVH as boundsTree */
  get geometry()
  {
    if (this._geometry === null) this.buildGeometry();
    return this._geometry;
  }

  get bvh()
  {
    if (this._bvh === null) this.buildGeometry();
    return this._bvh;
  }

  buildGeometry()
  {
    const meshes = this.getMeshes();
    let count = 0;
    for (let mesh of meshes)
    {
      const geometry = mesh.geometry;
      count += geometry.index ?
        geometry.index.count : geometry.attributes.position.count;
    }

    const positions = new Float32Array(count * 3);
    const vertex = new THREE.Vector3();
    let offset = 0;

    for (let mesh of meshes)
    {
      const geometry = mesh.geometry;
      const position = geometry.attributes.position;
      const index = geometry.index;
      const matrix = mesh.matrixWorld;
      const n = index ? index.count : position.count;

      for (let i = 0; i < n; i++)
      {
        const vi = index ? index.getX(i) : i;
        vertex.fromBufferAttribute(position, vi).applyMatrix4(matrix);
        positions[offset++] = vertex.x;
        positions[offset++] = vertex.y;
        positions[offset++] = vertex.z;
      }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    this._bvh = new MeshBVH(geometry, { maxLeafSize : 8 });
    geometry.boundsTree = this._bvh;
    this._geometry = geometry;
  }

  /* frees the world geometry (it is built again when needed) */
  releaseGeometry()
  {
    if (this._geometry)
    {
      this._geometry.boundsTree = null;
      this._geometry.dispose();
    }
    this._geometry = null;
    this._bvh = null;
  }
}

class ElementIndex
{
  /**
   * @param {THREE.Object3D} baseObject - the root of the models
   * @param {Object} options
   * @param {boolean} [options.visibleOnly=true] - skip the hidden elements
   * @param {boolean} [options.includeSpaces=false] - take the IfcSpaces
   * @param {Map<string,string>} [options.modelDisciplines] - discipline
   *   assigned to every model (by model name), "" or "AUTO" for none
   */
  static build(baseObject, options = {})
  {
    const visibleOnly = options.visibleOnly !== false;
    const includeSpaces = options.includeSpaces === true;
    const modelDisciplines = options.modelDisciplines || new Map();

    baseObject.updateMatrixWorld(true);

    const elements = [];
    const hiddenPrefix = THREE.Object3D.HIDDEN_PREFIX || ".";

    const visit = (object, model, modelName, visible, modelDiscipline) =>
    {
      if (object.name?.startsWith(hiddenPrefix)) return;
      visible = visible && object.visible;
      if (!visible && visibleOnly) return;

      const ifc = object.userData?.IFC;
      const className = ifc?.ifcClassName;
      let representation = null;

      if (className && !EXCLUDED_CLASSES.has(className) &&
          (includeSpaces || className !== "IfcSpace"))
      {
        representation = object.children.find(child =>
          child.name === REPRESENTATION_NAME);
        if (representation && (representation.visible || !visibleOnly))
        {
          const element = new ClashElement(elements.length, object,
            representation, model, modelName);
          if (!element.isEmpty)
          {
            element.discipline = modelDiscipline ?
              Disciplines.fromModel(object, modelDiscipline) :
              Disciplines.fromClass(object);
            elements.push(element);
          }
        }
      }

      for (let child of object.children)
      {
        if (child !== representation)
        {
          visit(child, model, modelName, visible, modelDiscipline);
        }
      }
    };

    for (let { name, object } of this.listModels(baseObject))
    {
      let discipline = modelDisciplines.get(name);
      if (!discipline || discipline === "AUTO") discipline = null;
      visit(object, object, name, true, discipline);
    }
    return elements;
  }

  /**
   * @returns {Object[]} the models of the scene: { name, object, guess }
   */
  static listModels(baseObject)
  {
    const hiddenPrefix = THREE.Object3D.HIDDEN_PREFIX || ".";
    // the IFC models take the name of their IfcProject, which can repeat:
    // the repeated names are numbered in the order of the scene
    const used = new Map();
    return baseObject.children
      .filter(model => !model.name?.startsWith(hiddenPrefix))
      .map(model =>
      {
        const baseName = ClashElement.getModelName(model);
        const n = (used.get(baseName) || 0) + 1;
        used.set(baseName, n);
        const name = n === 1 ? baseName : baseName + " (" + n + ")";
        return { name, object : model, guess : Disciplines.guessFromName(name) };
      });
  }
}

export { ElementIndex, ClashElement };
