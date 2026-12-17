/*
 * Presets.js
 *
 * The configuration that comes with the module: one set per discipline and
 * the usual tests between them. The configurations of a project (the clash
 * matrix and the milestones of its BEP) are imported from the BEP (.xlsx)
 * or from a JSON file, and they are kept in the browser.
 *
 * @author Coloma+Armengol
 */

import { Disciplines } from "./Disciplines.js";

const GENERIC_ID = "generic";

function disciplineSet(code)
{
  return {
    id : "d-" + code,
    name : code,
    label : "clash|discipline." + code,
    group : "",
    color : Disciplines.getColor(code),
    mode : "any",
    rules : [{ field : "discipline", op : "is", value : code }]
  };
}

function genericConfig()
{
  const mep = ["d-CLI", "d-FON", "d-ELE", "d-INST"];
  return {
    version : 2,
    id : GENERIC_ID,
    name : "Disciplines (C+A)",
    builtIn : true,
    groundStorey : "",
    sets : ["ARQ", "EST", "CLI", "FON", "ELE", "INST", "ALT"]
      .map(disciplineSet),
    tests : [
      { id : "t1", name : "EST ↔ INST", enabled : true, a : ["d-EST"], b : mep,
        type : "hard", tolerance : 10, clearance : 50, zone : "all" },
      { id : "t2", name : "ARQ ↔ INST", enabled : true, a : ["d-ARQ"], b : mep,
        type : "hard", tolerance : 10, clearance : 50, zone : "all" },
      { id : "t3", name : "INST ↔ INST", enabled : true, a : mep, b : mep,
        type : "hard", tolerance : 5, clearance : 50, zone : "all" },
      { id : "t4", name : "EST ↔ ARQ", enabled : false, a : ["d-EST"],
        b : ["d-ARQ"], type : "hard", tolerance : 20, clearance : 50,
        zone : "all" },
      { id : "t5", name : "INST · EST (50 mm)", enabled : false, a : mep,
        b : ["d-EST"], type : "clearance", tolerance : 10, clearance : 50,
        zone : "all" }
    ]
  };
}

/* the tests of the first version (sides as lists of disciplines) */
function fromVersion1Tests(tests)
{
  const config = genericConfig();
  config.tests = tests.map(test => ({
    id : test.id,
    name : test.name,
    enabled : test.enabled !== false,
    a : (test.a || []).map(code => "d-" + code),
    b : (test.b || []).map(code => "d-" + code),
    type : test.type || "hard",
    tolerance : test.tolerance ?? 10,
    clearance : test.clearance ?? 50,
    zone : "all"
  }));
  return config;
}

/* colours of the sets of a classification, by its first level */
const GROUP_COLORS =
{
  "00" : "#9aa0a6", "10" : "#a1887f", "20" : "#3a9bea", "30" : "#d9a441",
  "40" : "#e07b39", "50" : "#9b6bd3", "60" : "#2bb3a3", "70" : "#5b6ee1",
  "80" : "#6d8f3a", "90" : "#9aa0a6"
};

function colorOfCode(code)
{
  return GROUP_COLORS[String(code).substring(0, 2)] || "#9aa0a6";
}

export { genericConfig, fromVersion1Tests, colorOfCode, GENERIC_ID };
