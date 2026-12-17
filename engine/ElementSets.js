/*
 * ElementSets.js
 *
 * Sets of elements (groups, "selectors" in BIMvision, "sets" in BIMcollab)
 * and the tests that compare them.
 *
 * A set is a list of conditions on the elements:
 *
 *   { id, name, group, color, mode : "any" | "all",
 *     rules : [{ field, op, value, prop, exclude }] }
 *
 *   - field: code (classification), class (IFC), discipline, model, storey,
 *     name (name and type) or property (any property, by its name "prop");
 *   - op: is, starts (starts with) or contains; value may list several
 *     values separated by ";" (any of them);
 *   - exclude: the elements that meet it are taken out of the set.
 *
 * An element is in the set when it meets any (mode "any") or all (mode
 * "all") the include conditions and none of the exclude ones.
 *
 * A test compares the sets of its side A with the sets of its side B:
 *
 *   { id, name, enabled, a : [setId], b : [setId], pairs : [[setIdA, setIdB]]
 *     (optional: only these combinations, like the cells of a clash matrix),
 *     type : "hard" | "clearance", tolerance, clearance (mm),
 *     zone : "all" | "below" | "above" (of the ground level),
 *     milestone : { id, description, dates } (optional) }
 *
 * @author Coloma+Armengol
 */

const FIELDS = ["code", "class", "discipline", "model", "storey", "name",
  "property"];

const OPS = ["is", "starts", "contains"];

const NORMALIZE_CLASS = /(standardcase|elementedcase)$/;

class ElementSets
{
  static get fields()
  {
    return FIELDS;
  }

  static get ops()
  {
    return OPS;
  }

  /* the value of a field of an element, as text */
  static getValue(element, field, prop)
  {
    switch (field)
    {
      case "code": return element.code || "";
      case "class": return element.ifcClassName || "";
      case "discipline": return element.discipline || "";
      case "model": return element.modelName || "";
      case "storey": return element.storey || "";
      case "name": return (element.name || "") + " " + (element.typeName || "");
      case "property": return prop ? (element.getProperty(prop) ?? "") : "";
      default: return "";
    }
  }

  static splitValues(value)
  {
    return String(value ?? "").split(";").map(v => v.trim())
      .filter(v => v !== "");
  }

  /* compiles a rule into a function (element) => boolean */
  static compileRule(rule)
  {
    const values = this.splitValues(rule.value).map(v => v.toLowerCase());
    const field = rule.field;
    const prop = rule.prop;
    const op = OPS.includes(rule.op) ? rule.op : "is";

    if (values.length === 0)
    {
      // "property exists" when only the property is given
      if (field === "property" && prop)
      {
        return element => (element.getProperty(prop) ?? "") !== "";
      }
      return () => false;
    }

    // IfcWall also takes IfcWallStandardCase
    const normalize = field === "class" ?
      text => text.toLowerCase().replace(NORMALIZE_CLASS, "") :
      text => text.toLowerCase();
    const targets = values.map(v => field === "class" ?
      v.replace(NORMALIZE_CLASS, "") : v);

    return element =>
    {
      const text = normalize(this.getValue(element, field, prop).trim());
      for (let target of targets)
      {
        if (op === "is" && text === target) return true;
        if (op === "starts" && text.startsWith(target)) return true;
        if (op === "contains" && text.includes(target)) return true;
      }
      return false;
    };
  }

  /* compiles a set into a function (element) => boolean */
  static compileSet(set)
  {
    const rules = Array.isArray(set.rules) ? set.rules : [];
    const includes = rules.filter(rule => !rule.exclude)
      .map(rule => this.compileRule(rule));
    const excludes = rules.filter(rule => rule.exclude)
      .map(rule => this.compileRule(rule));
    const all = set.mode === "all";

    return element =>
    {
      if (includes.length === 0) return false;
      const included = all ? includes.every(rule => rule(element)) :
        includes.some(rule => rule(element));
      return included && !excludes.some(rule => rule(element));
    };
  }

  /**
   * Gives every element the indices of the sets it belongs to.
   *
   * @returns {number[]} the number of elements of every set
   */
  static assign(elements, sets)
  {
    const matchers = sets.map(set => this.compileSet(set));
    const counts = new Array(sets.length).fill(0);
    for (let element of elements)
    {
      const indices = [];
      for (let i = 0; i < matchers.length; i++)
      {
        if (matchers[i](element))
        {
          indices.push(i);
          counts[i]++;
        }
      }
      element.sets = indices;
    }
    return counts;
  }

  /**
   * The runtime form of a test for the ClashEngine (after assign).
   *
   * @returns {Object} the test with inA(e), inB(e), orient(e1, e2) and
   *   setNames(ea, eb)
   */
  static compileTest(test, sets)
  {
    const index = new Map(sets.map((set, i) => [set.id, i]));
    const toIndices = ids => new Set((ids || []).map(id => index.get(id))
      .filter(i => i !== undefined));
    const setA = toIndices(test.a);
    const setB = toIndices(test.b);

    let pairs = null;
    if (Array.isArray(test.pairs) && test.pairs.length > 0)
    {
      pairs = new Set();
      for (let [a, b] of test.pairs)
      {
        const ia = index.get(a);
        const ib = index.get(b);
        if (ia !== undefined && ib !== undefined) pairs.add(ia + "|" + ib);
      }
    }

    const inA = element => element.sets.some(i => setA.has(i));
    const inB = element => element.sets.some(i => setB.has(i));

    /* the first combination of sets (A of ea, B of eb) that is allowed */
    const findPair = (ea, eb) =>
    {
      for (let i of ea.sets)
      {
        if (!setA.has(i)) continue;
        for (let j of eb.sets)
        {
          if (!setB.has(j)) continue;
          if (pairs === null || pairs.has(i + "|" + j)) return [i, j];
        }
      }
      return null;
    };

    return {
      id : test.id,
      name : test.name,
      type : test.type === "clearance" ? "clearance" : "hard",
      tolerance : Number(test.tolerance) || 0,
      clearance : Number(test.clearance) || 0,
      zone : test.zone || "all",
      milestone : test.milestone || null,
      source : test,
      empty : setA.size === 0 || setB.size === 0,
      inA,
      inB,
      /* [elementA, elementB] in the order of the test, or null */
      orient(e1, e2)
      {
        if (inA(e1) && inB(e2) && findPair(e1, e2)) return [e1, e2];
        if (inA(e2) && inB(e1) && findPair(e2, e1)) return [e2, e1];
        return null;
      },
      /* names of the sets of the clash */
      setNames(ea, eb)
      {
        const pair = findPair(ea, eb);
        return pair ? [sets[pair[0]], sets[pair[1]]] : [null, null];
      }
    };
  }

  /* distinct values of a field in the elements, the most frequent first */
  static distinctValues(elements, field, prop, limit = 400)
  {
    const counts = new Map();
    for (let element of elements)
    {
      const value = this.getValue(element, field, prop).trim();
      if (value === "") continue;
      counts.set(value, (counts.get(value) || 0) + 1);
    }
    const entries = [...counts.entries()];
    if (field === "code" || field === "storey" || field === "model")
    {
      entries.sort((p, q) => p[0].localeCompare(q[0], undefined,
        { numeric : true }));
    }
    else
    {
      entries.sort((p, q) => q[1] - p[1]);
    }
    return entries.slice(0, limit);
  }

  static newId(prefix, items)
  {
    let n = items.length + 1;
    while (items.some(item => item.id === prefix + n)) n++;
    return prefix + n;
  }
}

export { ElementSets };
