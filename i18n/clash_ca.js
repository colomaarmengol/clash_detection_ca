/**
 * clash_ca.js
 *
 * Traduccions del mòdul de detecció de col·lisions C+A
 */

export const translations =
{
  "tool.clash_detection.label" : "Col·lisions",
  "tool.clash_detection.help" : "Detecció de col·lisions entre disciplines",

  "section.models" : "Models i disciplines",
  "section.tests" : "Proves",
  "section.options" : "Opcions",
  "section.results" : "Resultats",

  "models.empty" : "Carrega un o més models IFC al visor.",
  "models.auto" : "Automàtica (classe IFC)",
  "models.refresh" : "Actualitza",
  "models.help" : "Si cada disciplina és un IFC, tria-la per a cada model. Si no, es dedueix de la classe IFC de cada element.",
  "models.count" : (n) => `${n} elements`,

  "discipline.ARQ" : "Arquitectura",
  "discipline.EST" : "Estructura",
  "discipline.CLI" : "Climatització",
  "discipline.FON" : "Fontaneria i sanejament",
  "discipline.ELE" : "Electricitat",
  "discipline.INST" : "Altres instal·lacions",
  "discipline.ALT" : "Altres",
  "discipline.REF" : "Referència",
  "discipline.REF_help" : "Elements d'una altra família dins d'un model amb disciplina (per exemple, murs copiats al model d'instal·lacions): no es comproven.",

  "tests.add" : "Afegeix prova",
  "tests.reset" : "Proves per defecte",
  "tests.new_name" : "Prova nova",
  "tests.name" : "Nom de la prova",
  "tests.side_a" : "A",
  "tests.side_b" : "B",
  "tests.tolerance" : "Tolerància",
  "tests.clearance" : "Distància mínima",
  "tests.delete" : "Elimina la prova",
  "tests.enabled" : "Activa",
  "tests.help_hard" : "Es descarten les penetracions iguals o menors que la tolerància.",
  "tests.help_clearance" : "Elements que queden més a prop que la distància mínima.",

  "type.hard" : "Dura",
  "type.clearance" : "Distància",

  "options.visible_only" : "Només els elements visibles",
  "options.ignore_fittings" : "Ignora els accessoris amb els trams de la mateixa disciplina",
  "options.include_spaces" : "Inclou els espais (IfcSpace)",

  "run.button" : "Detecta col·lisions",
  "run.cancel" : "Atura",
  "run.preparing" : "Preparant els elements…",
  "run.progress" : (done, total, clashes) =>
    `${done} de ${total} parelles · ${clashes} col·lisions`,
  "run.no_elements" : "No hi ha cap element IFC per comprovar.",
  "run.no_tests" : "Activa com a mínim una prova amb disciplines a A i a B.",
  "run.done" : (n, seconds) => `${n} col·lisions trobades en ${seconds} s`,
  "run.cancelled" : "Detecció aturada: resultats parcials.",

  "results.empty" : "Encara no s'ha fet cap detecció.",
  "results.none" : "Cap col·lisió amb aquests filtres.",
  "results.test" : "Prova",
  "results.all_tests" : "Totes les proves",
  "results.status" : "Estat",
  "results.group" : "Agrupa",
  "results.view" : "Vista",
  "results.summary" : (total, pending) => `${total} col·lisions · ${pending} pendents`,
  "results.position" : (index, total) => `${index} / ${total}`,
  "results.select" : "Selecciona els elements",
  "results.stale" : "Els models han canviat: torna a fer la detecció.",

  "status.pending" : "Pendents",
  "status.all" : "Tots",
  "status.new" : "Nova",
  "status.active" : "Activa",
  "status.reviewed" : "Revisada",
  "status.approved" : "Aprovada",
  "status.resolved" : "Resolta",

  "group.none" : "Cap",
  "group.test" : "Prova",
  "group.element" : "Element",
  "group.storey" : "Planta",
  "group.no_storey" : "Sense planta",

  "view.color" : "Color",
  "view.ghost" : "Transparent",
  "view.isolate" : "Aïllat",

  "value.depth" : "penetració",
  "value.distance" : "distància",

  "nav.prev" : "Anterior",
  "nav.next" : "Següent",

  "footer.csv" : "Exporta CSV",
  "footer.bcf" : "Exporta BCF",
  "footer.clear" : "Neteja la vista",
  "export.nothing" : "No hi ha col·lisions per exportar.",
  "export.bcf_progress" : (done, total) => `Generant el BCF: ${done} de ${total}`,
  "export.bcf_done" : (n) => `BCF amb ${n} incidències exportat.`,

  "csv.test" : "Prova",
  "csv.type" : "Tipus",
  "csv.status" : "Estat",
  "csv.value" : "Penetració / distància (mm)",
  "csv.element_a" : "Element A",
  "csv.class_a" : "Classe A",
  "csv.guid_a" : "GlobalId A",
  "csv.discipline_a" : "Disciplina A",
  "csv.model_a" : "Model A",
  "csv.storey_a" : "Planta A",
  "csv.element_b" : "Element B",
  "csv.class_b" : "Classe B",
  "csv.guid_b" : "GlobalId B",
  "csv.discipline_b" : "Disciplina B",
  "csv.model_b" : "Model B",
  "csv.storey_b" : "Planta B",
  "csv.note" : "Nota",

  "bcf.title_prefix" : "Col·lisió"
};
