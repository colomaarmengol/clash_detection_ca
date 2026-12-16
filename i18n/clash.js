/**
 * clash.js
 *
 * C+A clash detection module translations (default: English)
 */

export const translations =
{
  "tool.clash_detection.label" : "Clashes",
  "tool.clash_detection.help" : "Clash detection between disciplines",

  "section.models" : "Models and disciplines",
  "section.tests" : "Tests",
  "section.options" : "Options",
  "section.results" : "Results",

  "models.empty" : "Load one or more IFC models in the viewer.",
  "models.auto" : "Automatic (IFC class)",
  "models.refresh" : "Refresh",
  "models.help" : "If every discipline is an IFC file, choose it for each model. Otherwise it is taken from the IFC class of each element.",
  "models.count" : (n) => `${n} elements`,

  "discipline.ARQ" : "Architecture",
  "discipline.EST" : "Structure",
  "discipline.CLI" : "HVAC",
  "discipline.FON" : "Plumbing and drainage",
  "discipline.ELE" : "Electrical",
  "discipline.INST" : "Other MEP",
  "discipline.ALT" : "Other",
  "discipline.REF" : "Reference",
  "discipline.REF_help" : "Elements of another family inside a model with a discipline (for example, walls copied in the MEP model): they are not checked.",

  "tests.add" : "Add test",
  "tests.reset" : "Default tests",
  "tests.new_name" : "New test",
  "tests.name" : "Test name",
  "tests.side_a" : "A",
  "tests.side_b" : "B",
  "tests.tolerance" : "Tolerance",
  "tests.clearance" : "Clearance",
  "tests.delete" : "Delete test",
  "tests.enabled" : "Enabled",
  "tests.help_hard" : "Penetrations up to the tolerance are ignored.",
  "tests.help_clearance" : "Elements closer than the clearance.",

  "type.hard" : "Hard",
  "type.clearance" : "Clearance",

  "options.visible_only" : "Visible elements only",
  "options.ignore_fittings" : "Ignore fittings against segments of the same discipline",
  "options.include_spaces" : "Include spaces (IfcSpace)",

  "run.button" : "Detect clashes",
  "run.cancel" : "Stop",
  "run.preparing" : "Preparing the elements…",
  "run.progress" : (done, total, clashes) =>
    `${done} of ${total} pairs · ${clashes} clashes`,
  "run.no_elements" : "There are no IFC elements to check.",
  "run.no_tests" : "Enable at least one test with disciplines in A and B.",
  "run.done" : (n, seconds) => `${n} clashes found in ${seconds} s`,
  "run.cancelled" : "Detection stopped: partial results.",

  "results.empty" : "No detection has been run yet.",
  "results.none" : "No clashes with these filters.",
  "results.test" : "Test",
  "results.all_tests" : "All tests",
  "results.status" : "Status",
  "results.group" : "Group",
  "results.view" : "View",
  "results.summary" : (total, pending) => `${total} clashes · ${pending} pending`,
  "results.position" : (index, total) => `${index} / ${total}`,
  "results.select" : "Select the elements",
  "results.stale" : "The models have changed: run the detection again.",

  "status.pending" : "Pending",
  "status.all" : "All",
  "status.new" : "New",
  "status.active" : "Active",
  "status.reviewed" : "Reviewed",
  "status.approved" : "Approved",
  "status.resolved" : "Resolved",

  "group.none" : "None",
  "group.test" : "Test",
  "group.element" : "Element",
  "group.storey" : "Storey",
  "group.no_storey" : "No storey",

  "view.color" : "Colour",
  "view.ghost" : "Ghosted",
  "view.isolate" : "Isolated",

  "value.depth" : "penetration",
  "value.distance" : "distance",

  "nav.prev" : "Previous",
  "nav.next" : "Next",

  "footer.csv" : "Export CSV",
  "footer.bcf" : "Export BCF",
  "footer.clear" : "Clear view",
  "export.nothing" : "There are no clashes to export.",
  "export.bcf_progress" : (done, total) => `Creating the BCF: ${done} of ${total}`,
  "export.bcf_done" : (n) => `BCF with ${n} topics exported.`,

  "csv.test" : "Test",
  "csv.type" : "Type",
  "csv.status" : "Status",
  "csv.value" : "Penetration / distance (mm)",
  "csv.element_a" : "Element A",
  "csv.class_a" : "Class A",
  "csv.guid_a" : "GlobalId A",
  "csv.discipline_a" : "Discipline A",
  "csv.model_a" : "Model A",
  "csv.storey_a" : "Storey A",
  "csv.element_b" : "Element B",
  "csv.class_b" : "Class B",
  "csv.guid_b" : "GlobalId B",
  "csv.discipline_b" : "Discipline B",
  "csv.model_b" : "Model B",
  "csv.storey_b" : "Storey B",
  "csv.note" : "Note",

  "bcf.title_prefix" : "Clash"
};
