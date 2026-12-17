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

const ZERO = new THREE.Vector3();
const _offset = new THREE.Vector3();

/* distance from the centre of the models beyond which an element is far */
const FAR_DISTANCE = 1000;

/* properties that keep the classification code when there is no reference */
const CODE_PROPERTY =
  /(ClassificacioCodi|ClasificacionCodigo|ClassificationCode|Classification\.Code|Assembly Code)$/i;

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
    this.sets = []; // indices of the element sets it belongs to
    this.box = new THREE.Box3();
    // the exact tests work near a local origin: the models in UTM
    // coordinates (millions of metres) lose the precision of the 32 bit
    // geometry far from the origin
    this.origin = ZERO;
    this.localBox = new THREE.Box3();
    this.triangleCount = 0;
    this._geometry = null;
    this._bvh = null;

    this.updateBox();
  }

  static getModelName(model)
  {
    return model?.name || model?.userData?.IFC?.Name || "model";
  }

  /* type of the element (Revit: family:type) */
  get typeName()
  {
    return this.object.userData.IFC?.ObjectType || "";
  }

  /*
   * Classification code (GuBIMclass, Uniclass...): the ItemReference of its
   * IfcClassificationReference or, when there is none, a property such as
   * "104.AMB.ClassificacioCodi" or "ClassificationCode".
   */
  get code()
  {
    if (this._code === undefined)
    {
      this._code = ClashElement.findCode(this.object);
    }
    return this._code;
  }

  static findCode(object)
  {
    const userData = object.userData;
    for (let key in userData)
    {
      if (!key.startsWith("IFC_classification")) continue;
      const reference = userData[key];
      const code = reference?.ItemReference ?? reference?.Identification;
      if (code !== undefined && code !== null && String(code).trim() !== "")
      {
        return String(code).trim();
      }
    }
    const value = ClashElement.findProperty(object, CODE_PROPERTY);
    return value === null ? "" : value;
  }

  /*
   * Value of a property of any property set, by its name (or a regular
   * expression), as text; null if the element does not have it.
   */
  getProperty(name)
  {
    return ClashElement.findProperty(this.object, name);
  }

  static findProperty(object, name)
  {
    const userData = object.userData;
    const test = name instanceof RegExp ? key => name.test(key) :
      key => key === name;
    const ifc = userData.IFC;
    if (ifc && typeof name === "string" && name in ifc &&
        typeof ifc[name] !== "object")
    {
      return String(ifc[name]);
    }
    for (let key in userData)
    {
      if (!key.startsWith("IFC_") || key.startsWith("IFC_ps_") ||
          key.startsWith("IFC_rel_") || key.startsWith("IFC_classification"))
      {
        continue;
      }
      const pset = userData[key];
      if (!pset || typeof pset !== "object") continue;
      for (let property in pset)
      {
        if (!test(property)) continue;
        const value = pset[property];
        if (value === null || value === undefined ||
            typeof value === "object") continue;
        return String(value);
      }
    }
    return null;
  }

  /* names of the properties of the element (for the set editor) */
  static listPropertyNames(object, names)
  {
    const userData = object.userData;
    for (let key in userData)
    {
      if (!key.startsWith("IFC_") || key.startsWith("IFC_ps_") ||
          key.startsWith("IFC_rel_") || key.startsWith("IFC_classification") ||
          key === "IFC_type" || key.startsWith("IFC_material"))
      {
        continue;
      }
      const pset = userData[key];
      if (!pset || typeof pset !== "object") continue;
      for (let property in pset)
      {
        if (property.endsWith("_metadata")) continue;
        const value = pset[property];
        if (value === null || typeof value === "object") continue;
        names.add(property);
      }
    }
    return names;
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

  /* meshes of the representation (faces of the solids).
   * Invisible subtrees are skipped: they are the operands of boolean
   * operations (unvoided solids, clipping half spaces...) that BIMrocket
   * keeps hidden under the resulting solid. */
  getMeshes()
  {
    const meshes = [];
    const visit = object =>
    {
      if (object.isMesh && object.geometry?.attributes?.position)
      {
        meshes.push(object);
      }
      for (let child of object.children)
      {
        if (child.visible) visit(child);
      }
    };
    visit(this.representation);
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
    this.localBox.copy(box);
  }

  setOrigin(origin)
  {
    this.origin = origin;
    this.localBox.copy(this.box).translate(_offset.copy(origin).negate());
    this.releaseGeometry();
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
    const origin = this.origin;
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
        vertex.fromBufferAttribute(position, vi).applyMatrix4(matrix)
          .sub(origin);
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

    const origin = this.findCentre(elements);
    for (let element of elements) element.setOrigin(origin);
    return elements;
  }

  /*
   * Centre of the models: the median of the centres of the elements (an
   * element lost far away does not move it).
   */
  static findCentre(elements)
  {
    if (elements.length === 0) return new THREE.Vector3();
    const centre = new THREE.Vector3();
    const values = [[], [], []];
    for (let element of elements)
    {
      element.box.getCenter(centre);
      values[0].push(centre.x);
      values[1].push(centre.y);
      values[2].push(centre.z);
    }
    const median = list =>
    {
      list.sort((p, q) => p - q);
      return list[Math.floor(list.length / 2)];
    };
    return new THREE.Vector3(median(values[0]), median(values[1]),
      median(values[2]));
  }

  /* elements far (more than 1 km) from the centre of the models */
  static findFarElements(elements)
  {
    const centre = new THREE.Vector3();
    return elements.filter(element =>
      element.box.getCenter(centre).distanceTo(element.origin) > FAR_DISTANCE);
  }

  /**
   * @returns {Object[]} the storeys of the models: { key, model, name, z }
   *   (z: world height of the storey origin, in model units)
   */
  static listStoreys(baseObject)
  {
    baseObject.updateMatrixWorld(true);
    const storeys = [];
    const position = new THREE.Vector3();
    for (let { name : modelName, object } of this.listModels(baseObject))
    {
      object.traverse(child =>
      {
        const ifc = child.userData?.IFC;
        if (ifc?.ifcClassName !== "IfcBuildingStorey") return;
        position.setFromMatrixPosition(child.matrixWorld);
        const name = ifc.Name || child.name || "";
        storeys.push({ key : modelName + "|" + name, model : modelName,
          name, z : position.z });
      });
    }
    return storeys;
  }

  /**
   * The storey that is the ground level (planta baixa): NPB, PB, P.0...
   * of the first model that has one.
   */
  static findGroundStorey(storeys)
  {
    const regex = /^(N?PB|P\.?\s?0|P\.?\s?B|Planta\s+(baixa|baja|0)|Ground(\s+floor)?|Level\s+0|Nivell\s+0|Nivel\s+0|N\.?\s?0|PLANTA BAIXA)$/i;
    return storeys.find(storey => regex.test(storey.name.trim())) || null;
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
