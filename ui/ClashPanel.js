/*
 * ClashPanel.js
 *
 * Panel of the clash detection, in the style of the UPC tool panels:
 *
 *   1. Configuration: the active one (sets + tests), import of the BEP of
 *      the AMB (.xlsx: clash matrix 6.3.2 and milestones 6.1.5) or of a
 *      JSON, export, copy and delete.
 *   2. Models: the discipline of every loaded model and a check of what the
 *      tests will see (elements without classification code, elements out
 *      of every set).
 *   3. Element sets: groups of elements by conditions (classification code,
 *      IFC class, discipline, model, storey, name, any property), with the
 *      number of elements of the loaded models.
 *   4. Tests: set A ↔ set B, only some combinations (matrix), hard (with
 *      tolerance) or clearance, all the model or below / above ground; the
 *      milestones of the BEP with their dates.
 *   5. Options and the Detect button, with progress and stop.
 *   6. Results: filters, grouping, navigation, statuses (new, active,
 *      reviewed, approved, resolved), view modes and export to CSV and BCF.
 *
 * @author Coloma+Armengol
 */

import { I18N } from "platform/i18n/I18N.js";
import { Controls } from "platform/ui/Controls.js";
import { Toast } from "platform/ui/toast/Toast.js";
import { ClashToolPanel } from "./ClashToolPanel.js";
import { ClashView } from "./ClashView.js";
import { SetsEditor } from "./SetsEditor.js";
import { TestsEditor } from "./TestsEditor.js";
import { Disciplines } from "../engine/Disciplines.js";
import { ElementIndex } from "../engine/ElementIndex.js";
import { ElementSets } from "../engine/ElementSets.js";
import { ClashEngine } from "../engine/ClashEngine.js";
import { ClashStore } from "../engine/ClashStore.js";
import { ClashExport } from "../io/ClashExport.js";
import { BepImport } from "../io/BepImport.js";
import { el, formatDate } from "./dom.js";
import * as THREE from "three";

const UNITS_TO_MM =
  { m : 1000, cm : 10, mm : 1, km : 1000000, in : 25.4, ft : 304.8 };

const MAX_ROWS = 1500;

class ClashPanel extends ClashToolPanel
{
  constructor(application, tool)
  {
    super(application, tool);
    this.setClassName("panel-clash-detection");

    this.view = new ClashView(application);
    const { configs, activeId } = ClashStore.loadConfigs();
    this.configs = configs;
    this.config = configs.find(config => config.id === activeId);
    this.options = ClashStore.loadOptions();
    this.modelDisciplines = ClashStore.loadModelDisciplines();

    this.elements = [];
    this.setCounts = [];
    this.storeys = [];
    this.clashes = [];
    this.filtered = [];
    this.selected = null;
    this.signature = null;
    this.engine = null;
    this.running = false;
    this.exporting = false;
    this.stale = false;
    this.filter = { test : "all", status : "pending", group : "none" };

    this.buildUI();

    // closing (not minimizing) the panel restores the model
    this.onHide = () =>
    {
      if (!this.activated) this.view.clear();
    };
    this.onShow = () => this.refreshModels();

    application.addEventListener("scene", event =>
    {
      if (event.type === "added" || event.type === "removed" ||
          event.type === "structureChanged")
      {
        if (event.source === this.view) return;
        this.onModelsChanged();
      }
    });
  }

  /* ── helpers ─────────────────────────────────────────────────────── */

  t(key, ...args)
  {
    return this.application.i18n.get("clash|" + key, ...args);
  }

  setText(element, key, ...args)
  {
    I18N.set(element, "textContent", "clash|" + key, ...args);
    this.application.i18n.update(element);
    return element;
  }

  setTitle(element, key, ...args)
  {
    I18N.set(element, "title", "clash|" + key, ...args);
    this.application.i18n.update(element);
    return element;
  }

  get unitsToMm()
  {
    return UNITS_TO_MM[this.application.setup?.units] || 1000;
  }

  formatNumber(n)
  {
    return Number(n || 0).toLocaleString("ca-ES");
  }

  /* ── interface ───────────────────────────────────────────────────── */

  buildUI()
  {
    const body = this.bodyElem;
    body.classList.add("clash_body");

    const scroll = el("div", "clash_scroll", body);
    this.scrollElem = scroll;

    // configuration
    const config = this.addSection(scroll, "section.config", "config");
    this.configSection = config;
    const configRow = el("div", "clash_config_row", config.body);
    this.configSelect = el("select", "clash_select", configRow);
    this.configSelect.addEventListener("change", () =>
      this.activateConfig(this.configSelect.value));
    this.configBadge = el("span", "clash_section_badge", config.header);

    const configButtons = el("div", "clash_row_buttons clash_config_buttons",
      config.body);
    this.importButton = this.addButton(configButtons, "config.import",
      () => this.fileInput.click(), "clash_btn clash_btn_small");
    this.addButton(configButtons, "config.export", () => this.exportConfig(),
      "clash_btn clash_btn_small");
    this.addButton(configButtons, "config.duplicate",
      () => this.duplicateConfig(), "clash_btn clash_btn_small");
    this.deleteConfigButton = this.addButton(configButtons, "config.delete",
      () => this.deleteConfig(), "clash_btn clash_btn_small clash_btn_quiet");

    this.fileInput = el("input", null, config.body);
    this.fileInput.type = "file";
    this.fileInput.accept = ".xlsx,.json";
    this.fileInput.hidden = true;
    this.fileInput.addEventListener("change", () => this.importFile());

    this.configInfoElem = el("p", "clash_help", config.body);

    // models and disciplines
    const models = this.addSection(scroll, "section.models", "models", true);
    this.modelsSection = models;
    this.modelListElem = el("div", "clash_models", models.body);
    this.disciplineSummaryElem = el("div", "clash_discipline_summary",
      models.body);
    this.diagnosisElem = el("div", "clash_diagnosis", models.body);
    const modelsHelp = el("p", "clash_help", models.body);
    this.setText(modelsHelp, "models.help");

    // element sets
    const sets = this.addSection(scroll, "section.sets", "sets", true);
    this.setsSection = sets;
    this.setsBadge = el("span", "clash_section_badge", sets.header);
    this.setsEditor = new SetsEditor(this, sets.body);

    // tests
    const tests = this.addSection(scroll, "section.tests", "tests");
    this.testsSection = tests;
    this.testsBadge = el("span", "clash_section_badge", tests.header);
    this.testsEditor = new TestsEditor(this, tests.body);

    // options
    const options = this.addSection(scroll, "section.options", "options",
      true);
    this.optionsSection = options;
    this.addToggle(options.body, "options.visible_only", "visibleOnly");
    this.addToggle(options.body, "options.ignore_fittings", "ignoreFittings");
    this.addToggle(options.body, "options.include_spaces", "includeSpaces");
    const groundWrap = this.addSelect(options.body, "options.ground");
    groundWrap.wrap.classList.add("clash_ground");
    this.groundSelect = groundWrap.select;
    this.groundSelect.addEventListener("change", () =>
    {
      this.config.groundStorey = this.groundSelect.value;
      this.saveConfig();
    });
    const groundHelp = el("p", "clash_help", options.body);
    this.setText(groundHelp, "options.ground_help");

    // run
    const run = el("div", "clash_run", scroll);
    this.runButton = this.addButton(run, "run.button", () => this.run(),
      "clash_btn clash_btn_primary");
    Controls.addIcon(this.runButton, "clash|run", "clash_btn_icon");
    this.runButton.prepend(this.runButton.lastChild);

    this.progressElem = el("div", "clash_progress", run);
    this.progressElem.hidden = true;
    const progressTrack = el("div", "clash_progress_track", this.progressElem);
    this.progressBarElem = el("div", "clash_progress_bar", progressTrack);
    const progressRow = el("div", "clash_progress_row", this.progressElem);
    this.progressTextElem = el("span", "clash_progress_text", progressRow);
    this.addButton(progressRow, "run.cancel", () => this.cancel(),
      "clash_btn clash_btn_small");

    this.messageElem = el("div", "clash_message", run);
    this.messageElem.hidden = true;

    // results
    const results = this.addSection(scroll, "section.results", "results");
    this.resultsSection = results;
    this.resultsSummaryElem = el("span", "clash_section_badge",
      results.header);

    const filters = el("div", "clash_filters", results.body);

    const testWrap = this.addSelect(filters, "results.test");
    this.testFilterSelect = testWrap.select;
    this.testFilterSelect.addEventListener("change", () =>
    {
      this.filter.test = this.testFilterSelect.value;
      this.renderResults();
    });

    const statusWrap = this.addSelect(filters, "results.status");
    this.statusFilterSelect = statusWrap.select;
    this.statusFilterSelect.addEventListener("change", () =>
    {
      this.filter.status = this.statusFilterSelect.value;
      this.renderResults();
    });

    const chipsRow = el("div", "clash_chip_rows", results.body);
    this.groupChips = this.addChips(chipsRow, "results.group",
      [["none", "group.none"], ["test", "group.test"],
       ["element", "group.element"], ["storey", "group.storey"]],
      this.filter.group, value =>
      {
        this.filter.group = value;
        this.renderResults();
      });
    this.viewChips = this.addChips(chipsRow, "results.view",
      [["color", "view.color"], ["ghost", "view.ghost"],
       ["isolate", "view.isolate"]],
      this.view.mode, value => this.view.setMode(value));

    this.staleElem = el("div", "clash_message clash_message_warn",
      results.body);
    this.setText(this.staleElem, "results.stale");
    this.staleElem.hidden = true;

    this.listElem = el("ul", "clash_list", results.body);
    this.listElem.tabIndex = 0;
    this.listElem.addEventListener("keydown", event =>
    {
      if (event.target !== this.listElem) return;
      if (event.key === "ArrowDown") this.step(1);
      else if (event.key === "ArrowUp") this.step(-1);
      else return;
      event.preventDefault();
    });

    // navigator + footer
    const footer = el("div", "clash_footer", body);
    const nav = el("div", "clash_nav", footer);
    this.prevButton = this.addIconButton(nav, "nav.prev", "clash|prev",
      () => this.step(-1));
    this.positionElem = el("span", "clash_position", nav);
    this.nextButton = this.addIconButton(nav, "nav.next", "clash|next",
      () => this.step(1));
    this.selectButton = this.addIconButton(nav, "results.select",
      "clash|select", () => this.selectCurrent());

    const actions = el("div", "clash_footer_actions", footer);
    this.csvButton = this.addButton(actions, "footer.csv",
      () => this.exportCSV(), "clash_btn");
    this.bcfButton = this.addButton(actions, "footer.bcf",
      () => this.exportBCF(), "clash_btn");
    this.addButton(actions, "footer.clear", () => this.clearView(),
      "clash_btn clash_btn_quiet");

    this.renderConfig();
    this.renderResults();
  }

  addSection(parent, titleKey, name, collapsed = false)
  {
    const section = el("section", "clash_section clash_section_" + name,
      parent);
    const header = el("button", "clash_section_header", section);
    header.type = "button";
    const chevron = el("span", "clash_chevron", header);
    chevron.setAttribute("aria-hidden", "true");
    const title = el("span", "clash_section_title", header);
    this.setText(title, titleKey);
    const body = el("div", "clash_section_body", section);

    const setCollapsed = value =>
    {
      section.classList.toggle("collapsed", value);
      header.setAttribute("aria-expanded", String(!value));
    };
    setCollapsed(collapsed);
    header.addEventListener("click", event =>
    {
      if (event.target.closest("select, input")) return;
      setCollapsed(!section.classList.contains("collapsed"));
    });
    return { section, header, body, setCollapsed };
  }

  addButton(parent, labelKey, action, className = "clash_btn")
  {
    const button = el("button", className, parent);
    button.type = "button";
    const label = el("span", "clash_btn_label", button);
    this.setText(label, labelKey);
    button.addEventListener("click", action);
    return button;
  }

  addIconButton(parent, titleKey, iconName, action)
  {
    const button = el("button", "clash_icon_btn", parent);
    button.type = "button";
    this.setTitle(button, titleKey);
    I18N.set(button, "aria-label", "clash|" + titleKey);
    this.application.i18n.update(button);
    Controls.addIcon(button, iconName, "clash_icon");
    button.addEventListener("click", action);
    return button;
  }

  addSelect(parent, labelKey)
  {
    const wrap = el("label", "clash_select_wrap", parent);
    const label = el("span", "clash_label", wrap);
    this.setText(label, labelKey);
    const select = el("select", "clash_select", wrap);
    return { wrap, select };
  }

  addToggle(parent, labelKey, optionName)
  {
    const label = el("label", "clash_toggle", parent);
    const input = el("input", "clash_toggle_input", label);
    input.type = "checkbox";
    input.checked = Boolean(this.options[optionName]);
    const track = el("span", "clash_toggle_switch", label);
    el("span", "clash_toggle_thumb", track);
    const text = el("span", "clash_toggle_text", label);
    this.setText(text, labelKey);
    input.addEventListener("change", () =>
    {
      this.options[optionName] = input.checked;
      ClashStore.saveOptions(this.options);
      this.refreshModels();
    });
    return input;
  }

  addChips(parent, labelKey, values, selected, onChange)
  {
    const wrap = el("div", "clash_chip_group", parent);
    const label = el("span", "clash_label", wrap);
    this.setText(label, labelKey);
    const chips = el("div", "clash_chips", wrap);
    const buttons = [];
    for (let [value, key] of values)
    {
      const chip = el("button", "clash_chip", chips);
      chip.type = "button";
      chip.dataset.value = value;
      this.setText(chip, key);
      chip.classList.toggle("selected", value === selected);
      chip.addEventListener("click", () =>
      {
        buttons.forEach(b => b.classList.toggle("selected", b === chip));
        onChange(value);
      });
      buttons.push(chip);
    }
    return buttons;
  }

  /* ── configurations ──────────────────────────────────────────────── */

  renderConfig()
  {
    const select = this.configSelect;
    select.replaceChildren();
    for (let config of this.configs)
    {
      const option = el("option", null, select);
      option.value = config.id;
      option.textContent = config.name;
    }
    select.value = this.config.id;
    this.deleteConfigButton.disabled = Boolean(this.config.builtIn);

    const config = this.config;
    const info = [this.t("config.summary", config.sets.length,
      config.tests.length)];
    if (config.source)
    {
      info.push(this.t("config.source", config.source,
        formatDate(config.imported)));
    }
    else if (config.builtIn)
    {
      info.push(this.t("config.builtin_help"));
    }
    this.configInfoElem.textContent = info.join(" · ");
    this.configBadge.textContent = config.name;
    this.configBadge.title = config.name;

    this.setsEditor.render();
    this.testsEditor.render();
    this.updateCounts();
    this.updateGroundSelect();
  }

  activateConfig(id)
  {
    const config = this.configs.find(config => config.id === id);
    if (!config || config === this.config) return;
    this.config = config;
    ClashStore.saveActiveConfig(id);
    this.assignSets();
    this.renderConfig();
    if (this.clashes.length > 0) this.markStale();
  }

  saveConfig()
  {
    ClashStore.saveConfigs(this.configs);
  }

  /* the sets changed: elements of every set again */
  onSetsChanged(render = false)
  {
    this.saveConfig();
    clearTimeout(this._setsTimer);
    this._setsTimer = setTimeout(() =>
    {
      this.assignSets();
      if (render) this.setsEditor.render();
      this.updateCounts();
      this.testsEditor.render();
    }, 250);
  }

  onTestsChanged()
  {
    this.saveConfig();
    this.updateTestsBadge();
  }

  addConfig(config, select = true)
  {
    const index = this.configs.findIndex(other => other.id === config.id);
    if (index !== -1) this.configs[index] = config;
    else this.configs.push(config);
    this.saveConfig();
    if (select)
    {
      this.config = config;
      ClashStore.saveActiveConfig(config.id);
      this.assignSets();
      this.renderConfig();
    }
  }

  async importFile()
  {
    const file = this.fileInput.files?.[0];
    this.fileInput.value = "";
    if (!file) return;

    try
    {
      let config;
      if (/\.json$/i.test(file.name))
      {
        config = JSON.parse(await file.text());
        if (!config || !Array.isArray(config.sets) ||
            !Array.isArray(config.tests))
        {
          throw new Error(this.t("config.invalid"));
        }
        config.version = 2;
        config.id = config.id && config.id !== ClashStore.genericId ?
          config.id : "cfg-" + Date.now().toString(36);
        delete config.builtIn;
      }
      else
      {
        config = await BepImport.read(await file.arrayBuffer(), file.name);
      }
      const replaced = this.configs.some(other => other.id === config.id);
      this.addConfig(config);
      this.showMessage(replaced ? "config.replaced" : "config.imported", false,
        config.name, config.sets.length, config.tests.length);
      this.testsSection.setCollapsed(false);
    }
    catch (ex)
    {
      console.error(ex);
      const message = String(ex?.message || ex);
      this.showText(message.startsWith("bep.") ? this.t(message) : message,
        true);
    }
  }

  exportConfig()
  {
    const config = { ...this.config };
    delete config.builtIn;
    const blob = new Blob([JSON.stringify(config, null, 1)],
      { type : "application/json" });
    const name = (config.name || "config").replace(/[^\w\-. ]+/g, "_");
    ClashExport.download(blob, `colisions_config_${name}.json`);
  }

  duplicateConfig()
  {
    const copy = JSON.parse(JSON.stringify(this.config));
    delete copy.builtIn;
    copy.id = "cfg-" + Date.now().toString(36);
    copy.name = this.t("config.copy_of", this.config.name);
    this.addConfig(copy);
  }

  deleteConfig()
  {
    if (this.config.builtIn) return;
    if (!window.confirm(this.t("config.delete_confirm", this.config.name)))
    {
      return;
    }
    this.configs.splice(this.configs.indexOf(this.config), 1);
    this.config = this.configs.find(config => config.builtIn) ||
      this.configs[0];
    ClashStore.saveActiveConfig(this.config.id);
    this.saveConfig();
    this.assignSets();
    this.renderConfig();
  }

  /* the configuration of the module as it comes (sets and tests) */
  resetGeneric()
  {
    const index = this.configs.findIndex(config => config.builtIn);
    const generic = ClashStore.genericConfig();
    if (index !== -1) this.configs[index] = generic;
    else this.configs.unshift(generic);
    this.config = generic;
    ClashStore.saveActiveConfig(generic.id);
    this.saveConfig();
    this.assignSets();
    this.renderConfig();
  }

  /* ── models and disciplines ──────────────────────────────────────── */

  refreshModels()
  {
    if (!this.visible || this.running) return;

    const baseObject = this.application.baseObject;
    const models = ElementIndex.listModels(baseObject);
    const list = this.modelListElem;
    list.replaceChildren();
    this._modelCountElems = new Map();

    if (models.length === 0)
    {
      const empty = el("p", "clash_empty", list);
      this.setText(empty, "models.empty");
      this.disciplineSummaryElem.replaceChildren();
      this.diagnosisElem.replaceChildren();
      this.elements = [];
      this.assignSets();
      this.updateCounts();
      this.updateGroundSelect();
      return;
    }

    for (let model of models)
    {
      // a model seen for the first time takes the discipline of its name
      if (!this.modelDisciplines.has(model.name))
      {
        this.modelDisciplines.set(model.name, model.guess || "AUTO");
      }

      const row = el("div", "clash_model_row", list);
      const nameWrap = el("div", "clash_model_info", row);
      const name = el("span", "clash_model_name", nameWrap);
      name.textContent = model.name;
      name.title = model.name;
      this._modelCountElems.set(model.name, el("span", "clash_model_count",
        nameWrap));

      const select = el("select", "clash_select clash_select_small", row);
      const options = [["AUTO", this.t("models.auto")]];
      for (let discipline of Disciplines.list)
      {
        options.push([discipline.code,
          discipline.code + " · " + this.application.i18n.get(discipline.label)]);
      }
      for (let [value, text] of options)
      {
        const option = el("option", null, select);
        option.value = value;
        option.textContent = text;
      }
      select.value = this.modelDisciplines.get(model.name) || "AUTO";
      select.addEventListener("change", () =>
      {
        this.modelDisciplines.set(model.name, select.value);
        ClashStore.saveModelDisciplines(this.modelDisciplines);
        this.rebuildElements();
      });
    }
    ClashStore.saveModelDisciplines(this.modelDisciplines);
    this.rebuildElements();
  }

  /* the elements of the models, their disciplines and sets */
  rebuildElements()
  {
    this.elements = ElementIndex.build(this.application.baseObject,
      this.getIndexOptions());
    this.storeys = ElementIndex.listStoreys(this.application.baseObject);
    this.assignSets();
    this.updateDisciplineSummary();
    this.updateCounts();
    this.updateGroundSelect();
    this.testsEditor.render();
  }

  assignSets()
  {
    this.setCounts = ElementSets.assign(this.elements, this.config.sets);
  }

  updateDisciplineSummary()
  {
    const counts = new Map();
    const modelCounts = new Map();
    for (let element of this.elements)
    {
      counts.set(element.discipline, (counts.get(element.discipline) || 0) + 1);
      modelCounts.set(element.modelName,
        (modelCounts.get(element.modelName) || 0) + 1);
    }
    for (let [modelName, countElem] of this._modelCountElems || [])
    {
      this.setText(countElem, "models.count",
        this.formatNumber(modelCounts.get(modelName) || 0));
    }

    const summary = this.disciplineSummaryElem;
    summary.replaceChildren();
    for (let discipline of Disciplines.list)
    {
      const count = counts.get(discipline.code) || 0;
      if (count === 0) continue;
      const chip = el("span", "clash_discipline_chip", summary);
      chip.style.setProperty("--clash-discipline", discipline.color);
      chip.title = this.application.i18n.get(discipline.label);
      el("span", "clash_dot", chip);
      const code = el("b", null, chip);
      code.textContent = discipline.code;
      const n = el("span", null, chip);
      n.textContent = this.formatNumber(count);
    }

    // reference elements of the models with a discipline (not checked)
    const references = counts.get("REF") || 0;
    if (references > 0)
    {
      const chip = el("span", "clash_discipline_chip clash_reference_chip",
        summary);
      chip.style.setProperty("--clash-discipline", "#9aa0a6");
      this.setTitle(chip, "discipline.REF_help");
      const code = el("b", null, chip);
      this.setText(code, "discipline.REF");
      const n = el("span", null, chip);
      n.textContent = this.formatNumber(references);
    }
  }

  /* counts of the sets, of the tests and the check of the models */
  updateCounts()
  {
    this.setsEditor.updateCounts();
    this.updateTestsBadge();
    this.setsBadge.textContent = String(this.config.sets.length);

    const box = this.diagnosisElem;
    box.replaceChildren();
    if (this.elements.length === 0) return;

    const noCode = this.elements.filter(element => !element.code);
    const outside = this.elements.filter(element => element.sets.length === 0);
    const usedSets = new Set(this.config.tests.filter(test => test.enabled)
      .flatMap(test => [...(test.a || []), ...(test.b || [])]));
    const unchecked = this.elements.filter(element =>
      !element.sets.some(i => usedSets.has(this.config.sets[i]?.id)));

    const usesCodes = this.config.sets.some(set =>
      set.rules?.some(rule => rule.field === "code"));
    const items = [];
    if (usesCodes || noCode.length < this.elements.length)
    {
      items.push(["diagnosis.no_code", noCode, noCode.length > 0]);
    }
    items.push(["diagnosis.outside", outside, false]);
    items.push(["diagnosis.unchecked", unchecked, false]);
    const far = ElementIndex.findFarElements(this.elements);
    if (far.length > 0) items.push(["diagnosis.far", far, true]);

    const title = el("div", "clash_label", box);
    this.setText(title, "diagnosis.title");
    for (let [key, list, warn] of items)
    {
      const row = el("div", "clash_diagnosis_row", box);
      row.classList.toggle("warn", warn);
      const text = el("span", "clash_diagnosis_text", row);
      this.setText(text, key);
      const count = el("b", "clash_diagnosis_count", row);
      count.textContent = this.formatNumber(list.length);
      const button = this.addIconButton(row, "diagnosis.select",
        "clash|select", () => this.selectElements(list));
      button.disabled = list.length === 0;
    }
  }

  updateTestsBadge()
  {
    const tests = this.config.tests;
    this.testsBadge.textContent = this.t("tests.badge",
      tests.filter(test => test.enabled).length, tests.length);
  }

  selectElements(elements)
  {
    if (elements.length === 0) return;
    this.view.clear();
    this.application.selection.set(...elements.map(element => element.object));
    this.toast("diagnosis.selected", this.formatNumber(elements.length));
  }

  getIndexOptions()
  {
    return {
      visibleOnly : this.options.visibleOnly,
      includeSpaces : this.options.includeSpaces,
      modelDisciplines : this.modelDisciplines
    };
  }

  onModelsChanged()
  {
    if (this.clashes.length > 0 && !this.running) this.markStale();
    clearTimeout(this._refreshTimer);
    this._refreshTimer = setTimeout(() => this.refreshModels(), 400);
  }

  markStale()
  {
    this.stale = true;
    this.staleElem.hidden = false;
  }

  /* ── ground level (below / above ground tests) ───────────────────── */

  updateGroundSelect()
  {
    const select = this.groundSelect;
    select.replaceChildren();
    const auto = ElementIndex.findGroundStorey(this.storeys);
    const option = el("option", null, select);
    option.value = "";
    option.textContent = auto ?
      this.t("options.ground_auto", auto.name, auto.model, this.formatZ(auto.z)) :
      this.t("options.ground_none");
    for (let storey of this.storeys)
    {
      const item = el("option", null, select);
      item.value = storey.key;
      item.textContent = `${storey.name} · ${storey.model} (${this.formatZ(storey.z)})`;
    }
    const value = this.config.groundStorey || "";
    select.value = this.storeys.some(storey => storey.key === value) ? value : "";
  }

  formatZ(z)
  {
    const metres = z * this.unitsToMm / 1000;
    return (metres >= 0 ? "+" : "") + metres.toFixed(2).replace(".", ",") + " m";
  }

  /* height of the ground level, in model units (null: unknown) */
  getGroundZ()
  {
    const key = this.config.groundStorey;
    const storey = (key && this.storeys.find(storey => storey.key === key)) ||
      ElementIndex.findGroundStorey(this.storeys);
    return storey ? storey.z : null;
  }

  /* ── detection ───────────────────────────────────────────────────── */

  async run()
  {
    if (this.running || this.exporting) return;

    const enabled = this.config.tests.filter(test => test.enabled &&
      test.a?.length > 0 && test.b?.length > 0);
    if (enabled.length === 0)
    {
      this.showMessage("run.no_tests", true);
      return;
    }

    this.view.clear();
    this.running = true;
    this.updateRunState();
    this.showMessage(null);
    this.setProgress(0, "run.preparing");
    await nextFrame();

    const start = performance.now();
    let clashes = [];
    let cancelled = false;

    try
    {
      const elements = ElementIndex.build(this.application.baseObject,
        this.getIndexOptions());
      this.elements = elements;
      this.storeys = ElementIndex.listStoreys(this.application.baseObject);
      this.assignSets();
      this.updateCounts();
      if (elements.length === 0)
      {
        this.showMessage("run.no_elements", true);
        return;
      }

      const tests = enabled.map(test =>
        ElementSets.compileTest(test, this.config.sets));
      const groundZ = this.getGroundZ();
      if (groundZ === null && tests.some(test => test.zone !== "all"))
      {
        this.toast("run.no_ground");
      }

      this.engine = new ClashEngine(elements,
        { ignoreFittings : this.options.ignoreFittings,
          unitsToMm : this.unitsToMm,
          groundZ });

      clashes = await this.engine.run(tests, progress =>
      {
        const ratio = progress.total > 0 ? progress.done / progress.total : 1;
        this.setProgress(ratio, "run.progress",
          this.formatNumber(progress.done), this.formatNumber(progress.total),
          this.formatNumber(progress.clashes));
      });
      cancelled = this.engine.cancelled;

      // statuses kept between runs (only for a complete run)
      const modelNames = ElementIndex.listModels(this.application.baseObject)
        .map(model => model.name);
      this.signature = this.config.id + "#" +
        ClashStore.getSignature(modelNames);

      clashes.sort((p, q) =>
        (tests.indexOf(p.test) - tests.indexOf(q.test)) ||
        (p.type === "hard" ? q.value - p.value : p.value - q.value));

      let resolved = [];
      if (cancelled)
      {
        clashes.forEach(clash =>
        {
          clash.key = ClashStore.getClashKey(clash);
          clash.status = "new";
        });
      }
      else
      {
        resolved = ClashStore.mergeStatuses(this.signature, clashes, tests)
          .map(record => fromRecord(record, tests));
      }

      clashes.forEach((clash, i) => clash.number = i + 1);
      resolved.forEach((clash, i) => clash.number = clashes.length + i + 1);

      this.clashes = [...clashes, ...resolved];
      this.selected = null;
      this.stale = false;
      this.staleElem.hidden = true;

      this.configSection.setCollapsed(true);
      this.modelsSection.setCollapsed(true);
      this.setsSection.setCollapsed(true);
      this.testsSection.setCollapsed(true);
      this.optionsSection.setCollapsed(true);
      this.resultsSection.setCollapsed(false);

      const seconds = ((performance.now() - start) / 1000).toFixed(1);
      if (cancelled) this.showMessage("run.cancelled", true);
      else this.showMessage("run.done", false,
        this.formatNumber(clashes.length), seconds);
    }
    catch (ex)
    {
      console.error(ex);
      this.showText(String(ex?.message || ex), true);
    }
    finally
    {
      this.running = false;
      this.engine = null;
      this.progressElem.hidden = true;
      this.updateRunState();
      this.updateTestFilter();
      this.renderResults();
    }
  }

  cancel()
  {
    this.engine?.cancel();
    this._exportCancelled = true;
  }

  updateRunState()
  {
    this.runButton.disabled = this.running || this.exporting;
    this.csvButton.disabled = this.running || this.exporting;
    this.bcfButton.disabled = this.running || this.exporting;
    this.importButton.disabled = this.running || this.exporting;
  }

  setProgress(ratio, key, ...args)
  {
    this.progressElem.hidden = false;
    this.progressBarElem.style.width = Math.round(ratio * 100) + "%";
    this.setText(this.progressTextElem, key, ...args);
  }

  showMessage(key, warn = false, ...args)
  {
    if (!key)
    {
      this.messageElem.hidden = true;
      return;
    }
    this.messageElem.hidden = false;
    this.messageElem.className = "clash_message" +
      (warn ? " clash_message_warn" : " clash_message_ok");
    this.setText(this.messageElem, key, ...args);
  }

  showText(text, warn = false)
  {
    this.messageElem.hidden = false;
    this.messageElem.className = "clash_message" +
      (warn ? " clash_message_warn" : " clash_message_ok");
    if (this.messageElem.i18n) delete this.messageElem.i18n.textContent;
    this.messageElem.textContent = text;
  }

  /* ── results ─────────────────────────────────────────────────────── */

  updateTestFilter()
  {
    const select = this.testFilterSelect;
    if (!select) return;
    const value = this.filter.test;
    select.replaceChildren();
    const all = el("option", null, select);
    all.value = "all";
    all.textContent = this.t("results.all_tests");
    const ids = new Set();
    for (let clash of this.clashes)
    {
      const id = clash.test?.id || clash.testId;
      if (ids.has(id)) continue;
      ids.add(id);
      const option = el("option", null, select);
      option.value = id;
      option.textContent = clash.test?.name || clash.testName;
    }
    select.value = ids.has(value) ? value : "all";
    this.filter.test = select.value;
  }

  updateStatusFilter()
  {
    const select = this.statusFilterSelect;
    const value = this.filter.status;
    select.replaceChildren();
    const values = ["pending", "all", ...ClashStore.statuses];
    for (let status of values)
    {
      const option = el("option", null, select);
      option.value = status;
      const count = this.countStatus(status);
      option.textContent = this.t("status." + status) + " (" + count + ")";
    }
    select.value = values.includes(value) ? value : "pending";
  }

  countStatus(status)
  {
    return this.clashes.filter(clash => matchStatus(clash, status)).length;
  }

  renderResults()
  {
    this.updateStatusFilter();

    const total = this.clashes.length;
    const pending = this.countStatus("pending");
    if (total > 0)
    {
      this.setText(this.resultsSummaryElem, "results.summary",
        this.formatNumber(total), this.formatNumber(pending));
      this.resultsSummaryElem.hidden = false;
    }
    else
    {
      this.resultsSummaryElem.hidden = true;
    }

    const list = this.listElem;
    list.replaceChildren();

    if (total === 0)
    {
      const empty = el("li", "clash_empty", list);
      this.setText(empty, "results.empty");
      this.filtered = [];
      this.updateNavigation();
      return;
    }

    const filtered = this.clashes.filter(clash =>
      (this.filter.test === "all" ||
       (clash.test?.id || clash.testId) === this.filter.test) &&
      matchStatus(clash, this.filter.status));

    // grouped clashes are navigated in the order they are shown
    const groups = this.groupClashes(filtered);
    this.filtered = groups.flatMap(group => group.clashes);

    if (filtered.length === 0)
    {
      const empty = el("li", "clash_empty", list);
      this.setText(empty, "results.none");
      this.updateNavigation();
      return;
    }

    let rows = 0;
    for (let group of groups)
    {
      if (group.label !== null)
      {
        const header = el("li", "clash_group_header", list);
        const label = el("span", "clash_group_label", header);
        label.textContent = group.label;
        label.title = group.label;
        const count = el("span", "clash_group_count", header);
        count.textContent = String(group.clashes.length);
      }
      for (let clash of group.clashes)
      {
        if (rows++ >= MAX_ROWS) break;
        list.appendChild(this.createRow(clash));
      }
    }
    if (rows > MAX_ROWS)
    {
      const more = el("li", "clash_empty", list);
      this.setText(more, "results.more", MAX_ROWS);
    }
    this.updateNavigation();
  }

  groupClashes(clashes)
  {
    const mode = this.filter.group;
    if (mode === "none") return [{ label : null, clashes }];

    const map = new Map();
    for (let clash of clashes)
    {
      let key;
      if (mode === "test") key = clash.test?.name || clash.testName || "";
      else if (mode === "element")
      {
        key = `${setLabel(clash.setA, clash.a)} · ${clash.a.name}`;
      }
      else key = clash.a.storey || clash.b.storey || this.t("group.no_storey");

      let group = map.get(key);
      if (!group)
      {
        group = { label : key, clashes : [] };
        map.set(key, group);
      }
      group.clashes.push(clash);
    }
    const groups = [...map.values()];
    if (mode !== "test")
    {
      groups.sort((g1, g2) => g2.clashes.length - g1.clashes.length ||
        g1.label.localeCompare(g2.label));
    }
    return groups;
  }

  createRow(clash)
  {
    const row = document.createElement("li");
    row.className = "clash_item";
    row.classList.toggle("selected", clash === this.selected);
    row.classList.toggle("resolved", !clash.a?.object);
    row.style.setProperty("--clash-status", ClashStore.getStatusColor(clash.status));
    row._clash = clash;

    const number = el("span", "clash_number", row);
    number.textContent = String(clash.number);

    const main = el("div", "clash_item_main", row);
    for (let [side, element, set] of
         [["a", clash.a, clash.setA], ["b", clash.b, clash.setB]])
    {
      const line = el("div", "clash_item_line", main);
      const marker = el("span", "clash_side_marker clash_side_" + side, line);
      marker.textContent = side.toUpperCase();
      const tag = el("span", "clash_discipline_tag", line);
      tag.textContent = setLabel(set, element);
      tag.title = set?.name || element.set || element.discipline || "";
      tag.style.setProperty("--clash-discipline", set?.color ||
        Disciplines.getColor(element.discipline));
      const name = el("span", "clash_element_name", line);
      name.textContent = element.name;
      name.title = `${element.name}\n${element.ifcClassName}\n` +
        `${element.globalId}\n${element.modelName}` +
        (element.storey ? `\n${element.storey}` : "") +
        (element.code ? `\n${element.code}` : "");
      const className = el("span", "clash_element_class", line);
      className.textContent = (element.ifcClassName || "").replace(/^Ifc/, "");
    }

    const foot = el("div", "clash_item_foot", main);
    const meta = el("span", "clash_item_meta", foot);
    const value = Math.round(clash.value);
    const testName = clash.test?.milestone ?
      "Fita " + clash.test.milestone.id : (clash.test?.name || clash.testName);
    meta.textContent = [
      testName,
      `${value} mm ${this.t(clash.type === "hard" ? "value.depth" : "value.distance")}`,
      clash.a.storey || clash.b.storey || ""
    ].filter(Boolean).join(" · ");
    meta.title = clash.test?.name || clash.testName || "";

    const status = el("select", "clash_status", foot);
    for (let value of ClashStore.statuses)
    {
      const option = el("option", null, status);
      option.value = value;
      option.textContent = this.t("status." + value);
    }
    status.value = clash.status;
    status.addEventListener("click", event => event.stopPropagation());
    status.addEventListener("change", () =>
    {
      clash.status = status.value;
      row.style.setProperty("--clash-status",
        ClashStore.getStatusColor(clash.status));
      if (this.signature) ClashStore.updateStatus(this.signature, clash);
      this.updateStatusFilter();
      this.setText(this.resultsSummaryElem, "results.summary",
        this.formatNumber(this.clashes.length),
        this.formatNumber(this.countStatus("pending")));
    });

    row.addEventListener("click", () => this.selectClash(clash));
    return row;
  }

  selectClash(clash, scroll = false)
  {
    this.selected = clash;
    for (let row of this.listElem.children)
    {
      const selected = row._clash === clash;
      row.classList.toggle("selected", selected);
      if (selected && scroll) row.scrollIntoView({ block : "nearest" });
    }
    if (clash.a?.object)
    {
      this.view.show(clash);
    }
    else
    {
      this.view.clear();
    }
    this.updateNavigation();
  }

  step(delta)
  {
    const list = this.filtered;
    if (list.length === 0) return;
    let index = list.indexOf(this.selected);
    index = index === -1 ? (delta > 0 ? 0 : list.length - 1) :
      (index + delta + list.length) % list.length;
    this.selectClash(list[index], true);
  }

  updateNavigation()
  {
    const list = this.filtered;
    const index = list.indexOf(this.selected);
    const has = list.length > 0;
    this.prevButton.disabled = !has;
    this.nextButton.disabled = !has;
    this.selectButton.disabled = !(this.selected?.a?.object);
    if (has)
    {
      this.setText(this.positionElem, "results.position",
        index === -1 ? "–" : index + 1, list.length);
    }
    else
    {
      this.positionElem.textContent = "";
    }
  }

  selectCurrent()
  {
    const clash = this.selected;
    if (!clash?.a?.object) return;
    this.application.selection.set(clash.a.object, clash.b.object);
  }

  clearView()
  {
    this.view.clear();
    this.selected = null;
    for (let row of this.listElem.children) row.classList.remove("selected");
    this.updateNavigation();
  }

  /* ── export ──────────────────────────────────────────────────────── */

  exportCSV()
  {
    const clashes = this.filtered;
    if (clashes.length === 0)
    {
      this.toast("export.nothing");
      return;
    }
    const blob = ClashExport.toCSV(clashes, (key, ...args) => this.t(key, ...args));
    ClashExport.download(blob, `colisions_${ClashExport.fileStamp()}.csv`);
  }

  async exportBCF()
  {
    const clashes = this.filtered;
    if (clashes.length === 0)
    {
      this.toast("export.nothing");
      return;
    }
    if (this.running || this.exporting) return;

    this.exporting = true;
    this._exportCancelled = false;
    this.updateRunState();
    const previous = this.selected;

    try
    {
      const blob = await ClashExport.toBCF(clashes,
        (key, ...args) => this.t(key, ...args),
        clash => this.captureView(clash),
        (done, total) =>
          this.setProgress(done / total, "export.bcf_progress", done, total),
        () => this._exportCancelled);
      ClashExport.download(blob, `colisions_${ClashExport.fileStamp()}.bcfzip`);
      this.showMessage("export.bcf_done", false, clashes.length);
    }
    catch (ex)
    {
      console.error(ex);
      this.showText(String(ex?.message || ex), true);
    }
    finally
    {
      this.exporting = false;
      this.progressElem.hidden = true;
      this.updateRunState();
      if (previous) this.selectClash(previous);
      else this.view.clear();
    }
  }

  /* shows the clash and takes the camera and a snapshot of the viewer */
  async captureView(clash)
  {
    if (!clash.a?.object) return { camera : null, snapshot : null };

    const application = this.application;
    this.view.show(clash);
    await nextFrame();
    await nextFrame();
    await nextFrame();

    application.render();
    const canvas = application.renderer.domElement;
    const snapshot = dataUrlToBytes(canvas.toDataURL("image/png"));

    const camera = application.camera;
    camera.updateMatrixWorld(true);
    const position = camera.getWorldPosition(new THREE.Vector3());
    const direction = camera.getWorldDirection(new THREE.Vector3());
    const up = new THREE.Vector3(0, 1, 0)
      .applyQuaternion(camera.getWorldQuaternion(new THREE.Quaternion()));
    const orthographic = Boolean(camera.isOrthographicCamera);

    return {
      snapshot,
      camera : {
        position, direction, up, orthographic,
        fov : camera.fov || 60,
        scale : orthographic ? (camera.top - camera.bottom) / (camera.zoom || 1) : 1
      }
    };
  }

  toast(key, ...args)
  {
    Toast.create("clash|" + key, ...args)
      .setI18N(this.application.i18n).setSize(320, 32).show();
  }
}

/* status filter: "pending" = new and active */
function matchStatus(clash, status)
{
  if (status === "all") return true;
  if (status === "pending") return clash.status === "new" ||
    clash.status === "active";
  return clash.status === status;
}

/* short label of the set of an element: its code, or its name */
function setLabel(set, element)
{
  const name = set?.name || element?.set || "";
  if (name)
  {
    const code = /^\d{2}(\.\d{2,3})*/.exec(name);
    return code ? code[0] : name;
  }
  return element?.discipline || "";
}

/* a resolved clash of a previous run, from its record */
function fromRecord(record, tests)
{
  const test = tests.find(test => test.id === record.testId) || null;
  return {
    key : record.key,
    test,
    testId : record.testId,
    testName : record.testName,
    type : record.type,
    value : record.value,
    status : record.status,
    created : record.created,
    note : record.note || "",
    a : { ...record.a, set : record.setA },
    b : { ...record.b, set : record.setB },
    setA : null,
    setB : null,
    point : record.point ? new THREE.Vector3().fromArray(record.point) : null,
    box : null
  };
}

function nextFrame()
{
  return new Promise(resolve => requestAnimationFrame(() => resolve()));
}

function dataUrlToBytes(dataUrl)
{
  const base64 = dataUrl.substring(dataUrl.indexOf(",") + 1);
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export { ClashPanel };
