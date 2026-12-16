/*
 * ClashStore.js
 *
 * What the clash detection keeps in the browser (localStorage):
 *
 *   - the tests (rules) of the user;
 *   - the discipline assigned to every model (by model name);
 *   - the options;
 *   - the status of every clash of a set of models, so that running the
 *     tests again keeps the statuses (like BIMcollab): a clash found again
 *     is "active", a new one "new" and the ones not found any more are
 *     "resolved".
 *
 * @author Coloma+Armengol
 */

const PREFIX = "clash_detection_ca.";

const STATUSES = ["new", "active", "reviewed", "approved", "resolved"];

const STATUS_COLORS =
{
  new : "#e5484d",
  active : "#f5a524",
  reviewed : "#3a9bea",
  approved : "#30a46c",
  resolved : "#9aa0a6"
};

const DEFAULT_OPTIONS =
{
  visibleOnly : true,
  ignoreFittings : true,
  includeSpaces : false
};

function defaultTests()
{
  const mep = ["CLI", "FON", "ELE", "INST"];
  return [
    { id : "t1", name : "EST ↔ INST", enabled : true, a : ["EST"], b : mep,
      type : "hard", tolerance : 10, clearance : 50 },
    { id : "t2", name : "ARQ ↔ INST", enabled : true, a : ["ARQ"], b : mep,
      type : "hard", tolerance : 10, clearance : 50 },
    { id : "t3", name : "INST ↔ INST", enabled : true, a : mep, b : mep,
      type : "hard", tolerance : 5, clearance : 50 },
    { id : "t4", name : "EST ↔ ARQ", enabled : false, a : ["EST"],
      b : ["ARQ"], type : "hard", tolerance : 20, clearance : 50 },
    { id : "t5", name : "INST · EST (50 mm)", enabled : false, a : mep,
      b : ["EST"], type : "clearance", tolerance : 10, clearance : 50 }
  ];
}

class ClashStore
{
  static get statuses()
  {
    return STATUSES;
  }

  static getStatusColor(status)
  {
    return STATUS_COLORS[status] || STATUS_COLORS.new;
  }

  static read(key, defaultValue)
  {
    try
    {
      const text = window.localStorage.getItem(PREFIX + key);
      return text === null ? defaultValue : JSON.parse(text);
    }
    catch (ex)
    {
      return defaultValue;
    }
  }

  static write(key, value)
  {
    try
    {
      window.localStorage.setItem(PREFIX + key, JSON.stringify(value));
    }
    catch (ex)
    {
      console.warn("Clash detection: can not save " + key, ex);
    }
  }

  /* tests */

  static loadTests()
  {
    const tests = this.read("tests", null);
    return Array.isArray(tests) && tests.length > 0 ? tests : defaultTests();
  }

  static saveTests(tests)
  {
    this.write("tests", tests);
  }

  static defaultTests()
  {
    return defaultTests();
  }

  static newTestId(tests)
  {
    let n = tests.length + 1;
    while (tests.some(test => test.id === "t" + n)) n++;
    return "t" + n;
  }

  /* options */

  static loadOptions()
  {
    return { ...DEFAULT_OPTIONS, ...this.read("options", {}) };
  }

  static saveOptions(options)
  {
    this.write("options", options);
  }

  /* disciplines of the models */

  static loadModelDisciplines()
  {
    return new Map(Object.entries(this.read("models", {})));
  }

  static saveModelDisciplines(map)
  {
    this.write("models", Object.fromEntries(map));
  }

  /* statuses of the clashes of a set of models */

  static getSignature(modelNames)
  {
    return [...modelNames].sort().join("|");
  }

  static loadRecords(signature)
  {
    return this.read("status." + hash(signature), {});
  }

  static saveRecords(signature, records)
  {
    this.write("status." + hash(signature), records);
  }

  static getClashKey(clash)
  {
    const ids = [clash.a.globalId, clash.b.globalId].sort();
    return clash.test.id + ":" + ids.join("|");
  }

  /**
   * Gives every clash found its status and key, and returns the clashes of
   * the previous runs that are not found any more (resolved).
   *
   * @param {string} signature - the models
   * @param {Object[]} clashes - clashes found now
   * @param {Object[]} tests - tests run now
   * @returns {Object[]} resolved records (not clashes any more)
   */
  static mergeStatuses(signature, clashes, tests)
  {
    const records = this.loadRecords(signature);
    const now = new Date().toISOString();
    const found = new Set();

    for (let clash of clashes)
    {
      const key = this.getClashKey(clash);
      clash.key = key;
      found.add(key);

      const record = records[key];
      if (record)
      {
        if (record.status === "new" || record.status === "resolved")
        {
          clash.status = "active";
        }
        else
        {
          clash.status = record.status;
        }
        clash.created = record.created || now;
        clash.note = record.note || "";
      }
      else
      {
        clash.status = "new";
        clash.created = now;
        clash.note = "";
      }
      records[key] = this.toRecord(clash);
    }

    const testIds = new Set(tests.map(test => test.id));
    const resolved = [];
    for (let [key, record] of Object.entries(records))
    {
      if (found.has(key) || !testIds.has(record.testId)) continue;
      if (record.status !== "resolved")
      {
        record.status = "resolved";
        record.resolved = now;
      }
      resolved.push({ ...record, key });
    }

    this.saveRecords(signature, records);
    return resolved;
  }

  static toRecord(clash)
  {
    return {
      testId : clash.test.id,
      testName : clash.test.name,
      type : clash.type,
      value : Math.round(clash.value),
      status : clash.status,
      created : clash.created,
      note : clash.note || "",
      a : summary(clash.a),
      b : summary(clash.b),
      point : clash.point ? clash.point.toArray().map(round3) : null
    };
  }

  static updateStatus(signature, clash)
  {
    const records = this.loadRecords(signature);
    const record = records[clash.key];
    if (record)
    {
      record.status = clash.status;
      record.note = clash.note || "";
    }
    else if (clash.a?.object)
    {
      records[clash.key] = this.toRecord(clash);
    }
    this.saveRecords(signature, records);
  }

  static clearRecords(signature)
  {
    try
    {
      window.localStorage.removeItem(PREFIX + "status." + hash(signature));
    }
    catch (ex)
    {
      // ignore
    }
  }
}

function summary(element)
{
  return {
    globalId : element.globalId,
    name : element.name,
    ifcClassName : element.ifcClassName,
    discipline : element.discipline,
    modelName : element.modelName,
    storey : element.storey
  };
}

function round3(value)
{
  return Math.round(value * 1000) / 1000;
}

/* short hash of a text (FNV-1a) for the storage keys */
function hash(text)
{
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++)
  {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16);
}

export { ClashStore };
