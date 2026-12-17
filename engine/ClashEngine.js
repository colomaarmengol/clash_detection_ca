/*
 * ClashEngine.js
 *
 * Runs the clash tests on the elements of an ElementIndex. Every test
 * compares the elements of the sets of its side A with the ones of its side
 * B (optionally only some combinations, like the cells of a clash matrix),
 * like the rule-based tests of BIMcollab Zoom or BIMvision:
 *
 *   - hard: the geometries intersect (or one is inside the other) and the
 *     penetration is greater than the tolerance. Elements that only touch
 *     (a wall on a slab, a door in its opening) are not clashes.
 *   - clearance: the free distance between the elements is less than the
 *     clearance (soft clash).
 *
 * Steps:
 *   1. broad phase: sweep and prune of the world bounding boxes on X;
 *   2. narrow phase: triangle tests with the BVH of both elements;
 *   3. penetration: the edges of each element are sampled inside the other
 *      one; the deepest sample gives the penetration (an estimation that
 *      ignores the faces that only touch).
 *
 * The work is split in slices so that the interface keeps responding, and
 * it can be cancelled.
 *
 * @author Coloma+Armengol
 */

import { Disciplines } from "./Disciplines.js";
import * as THREE from "three";

const SLICE_MILLIS = 24;

/* property that tells the system of an installation element */
const SYSTEM_PROPERTY = /(AMB\.Servei|^System ?Name|^Sistema|^System Classification)$/i;
const MAX_SAMPLES_PER_SIDE = 900;
const MAX_POINTS_PER_EDGE = 24;
const RAY_DIRECTIONS = [
  new THREE.Vector3(0.5773, 0.5774, 0.5776).normalize(),
  new THREE.Vector3(-0.6411, 0.3123, 0.7011).normalize(),
  new THREE.Vector3(0.2713, -0.8817, -0.3861).normalize()
];

const _ray = new THREE.Ray();
const _point = new THREE.Vector3();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _identity = new THREE.Matrix4();

class ClashEngine
{
  /**
   * @param {ClashElement[]} elements
   * @param {Object} options
   * @param {boolean} [options.ignoreFittings=true] - skip a fitting against
   *   the segments and fittings of its own discipline
   * @param {number} [options.unitsToMm=1000] - model units to millimetres
   * @param {number|null} [options.groundZ=null] - height of the ground level
   *   (model units) for the tests of a zone (below or above ground)
   */
  constructor(elements, options = {})
  {
    this.elements = elements;
    this.ignoreFittings = options.ignoreFittings !== false;
    this.unitsToMm = options.unitsToMm || 1000;
    this.groundZ = Number.isFinite(options.groundZ) ? options.groundZ : null;
    this.cancelled = false;
  }

  cancel()
  {
    this.cancelled = true;
  }

  /**
   * @param {Object[]} tests - compiled tests (ElementSets.compileTest):
   *   { id, name, type:"hard"|"clearance", tolerance (mm), clearance (mm),
   *   zone, inA(e), inB(e), orient(e1, e2), setNames(ea, eb) }
   * @param {function} onProgress - ({ test, done, total, clashes })
   * @returns {Promise<Object[]>} the clashes found
   */
  async run(tests, onProgress = () => {})
  {
    const clashes = [];
    const activeTests = tests.filter(test => !test.empty);

    // candidate pairs of every test (broad phase)
    const plans = activeTests.map(test =>
      ({ test, pairs : this.findCandidatePairs(test) }));
    const total = plans.reduce((sum, plan) => sum + plan.pairs.length, 0);

    let done = 0;
    let sliceStart = performance.now();
    const used = new Set();

    for (let plan of plans)
    {
      const test = plan.test;
      const tolerance = (Number(test.tolerance) || 0) / this.unitsToMm;
      const clearance = (Number(test.clearance) || 0) / this.unitsToMm;

      for (let [ea, eb] of plan.pairs)
      {
        if (this.cancelled) return clashes;

        used.add(ea);
        used.add(eb);

        let clash = null;
        try
        {
          clash = test.type === "clearance" ?
            this.testClearance(ea, eb, clearance) :
            this.testHard(ea, eb, tolerance);
        }
        catch (ex)
        {
          console.warn("Clash test error", ea.globalId, eb.globalId, ex);
        }

        if (clash && !this.isInZone(test, clash.point))
        {
          clash = null;
        }

        if (clash)
        {
          const [setA, setB] = test.setNames(ea, eb);
          clash.setA = setA;
          clash.setB = setB;
          clash.test = test;
          clash.a = ea;
          clash.b = eb;
          clashes.push(clash);
        }

        done++;
        if (performance.now() - sliceStart > SLICE_MILLIS)
        {
          onProgress({ test, done, total, clashes : clashes.length });
          await nextSlice();
          sliceStart = performance.now();
        }
      }
    }

    for (let element of used) element.releaseGeometry();

    onProgress({ test : null, done : total, total, clashes : clashes.length });
    return clashes;
  }

  /* the clash point is in the zone of the test (below or above ground) */
  isInZone(test, point)
  {
    if (!test.zone || test.zone === "all" || this.groundZ === null || !point)
    {
      return true;
    }
    return test.zone === "below" ? point.z < this.groundZ :
      point.z >= this.groundZ;
  }

  /* the boxes can not give a clash in the zone of the test */
  isOutOfZone(test, box1, box2)
  {
    if (!test.zone || test.zone === "all" || this.groundZ === null)
    {
      return false;
    }
    const minZ = Math.max(box1.min.z, box2.min.z);
    const maxZ = Math.min(box1.max.z, box2.max.z);
    return test.zone === "below" ? minZ >= this.groundZ :
      maxZ < this.groundZ;
  }

  /* pairs of elements (A, B) whose boxes overlap: sweep and prune on X */
  findCandidatePairs(test)
  {
    const margin = test.type === "clearance" ?
      (Number(test.clearance) || 0) / this.unitsToMm : 0;

    const entries = [];
    for (let element of this.elements)
    {
      const inA = test.inA(element);
      const inB = test.inB(element);
      if (inA || inB) entries.push({ element, inA, inB });
    }
    entries.sort((p, q) => p.element.box.min.x - q.element.box.min.x);

    const pairs = [];
    const active = [];

    for (let entry of entries)
    {
      const box = entry.element.box;
      const minX = box.min.x - margin;

      // remove the entries that end before this one starts
      for (let i = active.length - 1; i >= 0; i--)
      {
        if (active[i].element.box.max.x < minX) active.splice(i, 1);
      }

      for (let other of active)
      {
        if (!((entry.inA && other.inB) || (entry.inB && other.inA))) continue;

        const otherBox = other.element.box;
        if (otherBox.max.y < box.min.y - margin ||
            otherBox.min.y > box.max.y + margin ||
            otherBox.max.z < box.min.z - margin ||
            otherBox.min.z > box.max.z + margin) continue;

        if (this.isOutOfZone(test, box, otherBox)) continue;

        // the order of the test and a combination of sets that is allowed
        const pair = test.orient(other.element, entry.element);
        if (pair === null) continue;
        if (this.isExcludedPair(pair[0], pair[1])) continue;
        pairs.push(pair);
      }
      active.push(entry);
    }
    return pairs;
  }

  isExcludedPair(ea, eb)
  {
    if (ea === eb) return true;

    // an element and its parts (aggregation)
    if (isAncestor(ea.object, eb.object) || isAncestor(eb.object, ea.object))
    {
      return true;
    }

    // a fitting and the segments it joins: same network (ducts with ducts,
    // pipes with pipes...) and the same system, when both tell it
    if (this.ignoreFittings)
    {
      const ca = ea.ifcClassName;
      const cb = eb.ifcClassName;
      if (((Disciplines.isFitting(ca) &&
           (Disciplines.isSegment(cb) || Disciplines.isFitting(cb))) ||
          (Disciplines.isFitting(cb) && Disciplines.isSegment(ca))) &&
          Disciplines.getNetwork(ca) === Disciplines.getNetwork(cb))
      {
        const systemA = ea.getProperty(SYSTEM_PROPERTY);
        const systemB = eb.getProperty(SYSTEM_PROPERTY);
        if (!systemA || !systemB || systemA === systemB) return true;
      }
    }
    return false;
  }

  /* hard clash: intersection with a penetration greater than tolerance */
  testHard(ea, eb, tolerance)
  {
    // local coordinates (see ClashElement.origin)
    const overlap = ea.localBox.clone().intersect(eb.localBox);
    if (overlap.isEmpty()) return null;

    const size = overlap.getSize(new THREE.Vector3());
    // the overlap of the boxes bounds the penetration
    if (Math.min(size.x, size.y, size.z) <= tolerance) return null;

    const bvhA = ea.bvh;
    const intersects = bvhA.intersectsGeometry(eb.geometry, _identity);

    let contained = false;
    if (!intersects)
    {
      // one element completely inside the other one
      contained = this.isAnyVertexInside(eb, ea) ||
        this.isAnyVertexInside(ea, eb);
      if (!contained) return null;
    }

    const penetrationA = this.estimatePenetration(ea, eb, overlap);
    const penetrationB = this.estimatePenetration(eb, ea, overlap);
    const deepest = penetrationA.depth >= penetrationB.depth ?
      penetrationA : penetrationB;

    let depth = deepest.depth;
    if (contained)
    {
      // inside: the penetration is at least the size of the inner element
      depth = Math.max(depth, Math.min(size.x, size.y, size.z));
    }
    if (depth <= tolerance) return null;

    const point = overlap.getCenter(new THREE.Vector3()).add(ea.origin);

    return {
      type : "hard",
      value : depth * this.unitsToMm, // mm
      point,
      box : overlap.translate(ea.origin),
      contained
    };
  }

  /* soft clash: free distance less than the clearance */
  testClearance(ea, eb, clearance)
  {
    const target1 = {};
    const target2 = {};
    const result = ea.bvh.closestPointToGeometry(eb.geometry, _identity,
      target1, target2, 0, clearance);
    if (!result) return null;

    const distance = result.distance;
    if (!(distance < clearance)) return null;

    const point = target1.point.clone().add(target2.point).multiplyScalar(0.5)
      .add(ea.origin);
    const box = new THREE.Box3().setFromPoints([target1.point, target2.point]);
    box.expandByScalar(Math.max(clearance, 0.05)).translate(ea.origin);

    return {
      type : "clearance",
      value : distance * this.unitsToMm, // mm
      point,
      box,
      contained : false
    };
  }

  /*
   * Samples the edges of the triangles of "inner" inside the overlap box and
   * returns the greatest distance from a sample inside "outer" to the
   * surface of "outer".
   */
  estimatePenetration(inner, outer, overlap)
  {
    const result = { depth : 0, point : null };
    const size = overlap.getSize(new THREE.Vector3());
    const minSize = Math.min(size.x, size.y, size.z);
    const step = THREE.MathUtils.clamp(minSize / 6, 0.002, 0.1);
    const region = overlap.clone().expandByScalar(step * 0.01);

    const samples = [];
    const segment = { start : new THREE.Vector3(), end : new THREE.Vector3() };

    inner.bvh.shapecast(
    {
      intersectsBounds : box => box.intersectsBox(region),
      intersectsTriangle : triangle =>
      {
        const vertices = [triangle.a, triangle.b, triangle.c];
        for (let i = 0; i < 3; i++)
        {
          segment.start.copy(vertices[i]);
          segment.end.copy(vertices[(i + 1) % 3]);
          if (!clipSegmentToBox(segment, region)) continue;

          const length = segment.start.distanceTo(segment.end);
          const n = Math.min(MAX_POINTS_PER_EDGE,
            Math.max(2, Math.ceil(length / step) + 1));
          for (let k = 0; k < n; k++)
          {
            const t = n === 1 ? 0.5 : k / (n - 1);
            samples.push(new THREE.Vector3().lerpVectors(
              segment.start, segment.end, t));
          }
        }
        return samples.length > MAX_SAMPLES_PER_SIDE * 4;
      }
    });

    // spread the samples when there are too many
    const stride = Math.max(1, Math.ceil(samples.length / MAX_SAMPLES_PER_SIDE));
    const outerBvh = outer.bvh;
    const hit = {};

    for (let i = 0; i < samples.length; i += stride)
    {
      const sample = samples[i];
      const closest = outerBvh.closestPointToPoint(sample, hit);
      if (!closest) continue;
      const distance = closest.distance;
      // only deeper samples need the inside test
      if (distance <= result.depth) continue;
      if (isInside(outerBvh, sample))
      {
        result.depth = distance;
        result.point = sample;
      }
    }
    return result;
  }

  /* true if some vertex of "inner" is inside "outer" */
  isAnyVertexInside(inner, outer)
  {
    const position = inner.geometry.attributes.position;
    const count = position.count;
    const stride = Math.max(1, Math.floor(count / 12));
    for (let i = 0; i < count; i += stride)
    {
      _point.fromBufferAttribute(position, i);
      if (outer.localBox.containsPoint(_point) && isInside(outer.bvh, _point))
      {
        return true;
      }
    }
    return false;
  }
}

/* point inside a closed mesh: parity of the hits of rays (majority of 3) */
function isInside(bvh, point)
{
  let votes = 0;
  for (let d = 0; d < RAY_DIRECTIONS.length; d++)
  {
    _ray.origin.copy(point);
    _ray.direction.copy(RAY_DIRECTIONS[d]);
    const hits = bvh.raycast(_ray, THREE.DoubleSide);
    // hits at the same distance (shared edges) count once
    const distances = hits.map(hit => hit.distance).sort((x, y) => x - y);
    let count = 0;
    let last = -Infinity;
    for (let distance of distances)
    {
      if (distance - last > 1e-7)
      {
        count++;
        last = distance;
      }
    }
    if (count % 2 === 1) votes++;
    if (votes >= 2) return true;
    if (d + 1 - votes >= 2) return false;
  }
  return votes >= 2;
}

/* clips the segment to the box (slabs), returns false if it is outside */
function clipSegmentToBox(segment, box)
{
  _a.copy(segment.start);
  _b.copy(segment.end);
  let t0 = 0;
  let t1 = 1;
  for (let axis of ["x", "y", "z"])
  {
    const p = _a[axis];
    const d = _b[axis] - p;
    const min = box.min[axis];
    const max = box.max[axis];
    if (Math.abs(d) < 1e-12)
    {
      if (p < min || p > max) return false;
    }
    else
    {
      let ta = (min - p) / d;
      let tb = (max - p) / d;
      if (ta > tb) [ta, tb] = [tb, ta];
      if (ta > t0) t0 = ta;
      if (tb < t1) t1 = tb;
      if (t0 > t1) return false;
    }
  }
  segment.start.lerpVectors(_a, _b, t0);
  segment.end.lerpVectors(_a, _b, t1);
  return true;
}

function isAncestor(ancestor, object)
{
  let parent = object.parent;
  while (parent)
  {
    if (parent === ancestor) return true;
    parent = parent.parent;
  }
  return false;
}

function nextSlice()
{
  return new Promise(resolve => setTimeout(resolve, 0));
}

export { ClashEngine };
