/**
 * clash_es.js
 *
 * Traducciones del módulo de detección de colisiones C+A
 */

export const translations =
{
  "tool.clash_detection.label" : "Colisiones",
  "tool.clash_detection.help" : "Detección de colisiones entre disciplinas",

  "section.models" : "Modelos y disciplinas",
  "section.tests" : "Pruebas",
  "section.options" : "Opciones",
  "section.results" : "Resultados",

  "models.empty" : "Carga uno o más modelos IFC en el visor.",
  "models.auto" : "Automática (clase IFC)",
  "models.refresh" : "Actualizar",
  "models.help" : "Si cada disciplina es un IFC, elígela para cada modelo. Si no, se deduce de la clase IFC de cada elemento.",
  "models.count" : (n) => `${n} elementos`,

  "discipline.ARQ" : "Arquitectura",
  "discipline.EST" : "Estructura",
  "discipline.CLI" : "Climatización",
  "discipline.FON" : "Fontanería y saneamiento",
  "discipline.ELE" : "Electricidad",
  "discipline.INST" : "Otras instalaciones",
  "discipline.ALT" : "Otros",
  "discipline.REF" : "Referencia",
  "discipline.REF_help" : "Elementos de otra familia dentro de un modelo con disciplina (por ejemplo, muros copiados en el modelo de instalaciones): no se comprueban.",

  "tests.add" : "Añadir prueba",
  "tests.reset" : "Pruebas por defecto",
  "tests.new_name" : "Prueba nueva",
  "tests.name" : "Nombre de la prueba",
  "tests.side_a" : "A",
  "tests.side_b" : "B",
  "tests.tolerance" : "Tolerancia",
  "tests.clearance" : "Distancia mínima",
  "tests.delete" : "Eliminar la prueba",
  "tests.enabled" : "Activa",
  "tests.help_hard" : "Se descartan las penetraciones iguales o menores que la tolerancia.",
  "tests.help_clearance" : "Elementos más cerca que la distancia mínima.",

  "type.hard" : "Dura",
  "type.clearance" : "Distancia",

  "options.visible_only" : "Solo los elementos visibles",
  "options.ignore_fittings" : "Ignorar los accesorios con los tramos de la misma disciplina",
  "options.include_spaces" : "Incluir los espacios (IfcSpace)",

  "run.button" : "Detectar colisiones",
  "run.cancel" : "Detener",
  "run.preparing" : "Preparando los elementos…",
  "run.progress" : (done, total, clashes) =>
    `${done} de ${total} parejas · ${clashes} colisiones`,
  "run.no_elements" : "No hay ningún elemento IFC que comprobar.",
  "run.no_tests" : "Activa al menos una prueba con disciplinas en A y en B.",
  "run.done" : (n, seconds) => `${n} colisiones encontradas en ${seconds} s`,
  "run.cancelled" : "Detección detenida: resultados parciales.",

  "results.empty" : "Aún no se ha hecho ninguna detección.",
  "results.none" : "Ninguna colisión con estos filtros.",
  "results.test" : "Prueba",
  "results.all_tests" : "Todas las pruebas",
  "results.status" : "Estado",
  "results.group" : "Agrupar",
  "results.view" : "Vista",
  "results.summary" : (total, pending) => `${total} colisiones · ${pending} pendientes`,
  "results.position" : (index, total) => `${index} / ${total}`,
  "results.select" : "Seleccionar los elementos",
  "results.stale" : "Los modelos han cambiado: vuelve a hacer la detección.",

  "status.pending" : "Pendientes",
  "status.all" : "Todos",
  "status.new" : "Nueva",
  "status.active" : "Activa",
  "status.reviewed" : "Revisada",
  "status.approved" : "Aprobada",
  "status.resolved" : "Resuelta",

  "group.none" : "Ninguno",
  "group.test" : "Prueba",
  "group.element" : "Elemento",
  "group.storey" : "Planta",
  "group.no_storey" : "Sin planta",

  "view.color" : "Color",
  "view.ghost" : "Transparente",
  "view.isolate" : "Aislado",

  "value.depth" : "penetración",
  "value.distance" : "distancia",

  "nav.prev" : "Anterior",
  "nav.next" : "Siguiente",

  "footer.csv" : "Exportar CSV",
  "footer.bcf" : "Exportar BCF",
  "footer.clear" : "Limpiar la vista",
  "export.nothing" : "No hay colisiones que exportar.",
  "export.bcf_progress" : (done, total) => `Generando el BCF: ${done} de ${total}`,
  "export.bcf_done" : (n) => `BCF con ${n} incidencias exportado.`,

  "csv.test" : "Prueba",
  "csv.type" : "Tipo",
  "csv.status" : "Estado",
  "csv.value" : "Penetración / distancia (mm)",
  "csv.element_a" : "Elemento A",
  "csv.class_a" : "Clase A",
  "csv.guid_a" : "GlobalId A",
  "csv.discipline_a" : "Disciplina A",
  "csv.model_a" : "Modelo A",
  "csv.storey_a" : "Planta A",
  "csv.element_b" : "Elemento B",
  "csv.class_b" : "Clase B",
  "csv.guid_b" : "GlobalId B",
  "csv.discipline_b" : "Disciplina B",
  "csv.model_b" : "Modelo B",
  "csv.storey_b" : "Planta B",
  "csv.note" : "Nota",

  "bcf.title_prefix" : "Colisión"
};
