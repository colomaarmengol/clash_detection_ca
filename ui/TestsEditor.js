/*
 * TestsEditor.js
 *
 * Editor of the tests of the active configuration. Every test is a card:
 *
 *   [on] [Fita 8] name                                   ⌄  ×
 *   A 989 el. · B 2.011 el. · Hard 1 cm · below ground
 *   Model 20/02/2027 · Review 04/03/2027 · Work 11/03/2027
 *   ⚠ sets without elements in the models
 *
 * and, open, its sides A and B (sets), the matrix of the combinations that
 * are checked, the type, the tolerance or clearance and the zone.
 *
 * @author Coloma+Armengol
 */

import { ElementSets } from "../engine/ElementSets.js";
import { el, formatDate, codeOf } from "./dom.js";

const ZONES = ["all", "below", "above"];

class TestsEditor
{
  constructor(panel, container)
  {
    this.panel = panel;
    this.container = container;
    this.open = new Set();

    const tools = el("div", "clash_row_buttons clash_tests_tools", container);
    panel.addButton(tools, "tests.enable_all", () => this.enableAll(true),
      "clash_btn clash_btn_small");
    panel.addButton(tools, "tests.disable_all", () => this.enableAll(false),
      "clash_btn clash_btn_small clash_btn_quiet");

    this.listElem = el("div", "clash_tests", container);

    const buttons = el("div", "clash_row_buttons", container);
    panel.addButton(buttons, "tests.add", () => this.addTest(), "clash_btn");
    this.resetButton = panel.addButton(buttons, "tests.reset",
      () => panel.resetGeneric(), "clash_btn clash_btn_quiet");
  }

  get config()
  {
    return this.panel.config;
  }

  render()
  {
    const list = this.listElem;
    list.replaceChildren();
    this.resetButton.hidden = !this.config.builtIn;
    if (this.config.tests.length === 0)
    {
      const empty = el("p", "clash_empty", list);
      this.panel.setText(empty, "tests.empty");
      return;
    }
    for (let test of this.config.tests) this.renderTest(list, test);
  }

  /* number of elements of the sets of a side, without repeating them */
  countSide(ids)
  {
    const panel = this.panel;
    const indices = new Set((ids || []).map(id =>
      panel.config.sets.findIndex(set => set.id === id)).filter(i => i >= 0));
    let n = 0;
    for (let element of panel.elements)
    {
      if (element.sets.some(i => indices.has(i))) n++;
    }
    return n;
  }

  getSet(id)
  {
    return this.config.sets.find(set => set.id === id) || null;
  }

  setCount(id)
  {
    const index = this.config.sets.findIndex(set => set.id === id);
    return index >= 0 ? (this.panel.setCounts[index] || 0) : 0;
  }

  renderTest(list, test)
  {
    const panel = this.panel;
    const open = this.open.has(test.id);
    const card = el("div", "clash_test", list);
    card.classList.toggle("disabled", !test.enabled);
    card.classList.toggle("open", open);

    // header: switch, milestone, name, open and delete
    const head = el("div", "clash_test_head", card);
    const toggle = el("label", "clash_toggle clash_toggle_compact", head);
    panel.setTitle(toggle, "tests.enabled");
    const input = el("input", "clash_toggle_input", toggle);
    input.type = "checkbox";
    input.checked = test.enabled;
    const track = el("span", "clash_toggle_switch", toggle);
    el("span", "clash_toggle_thumb", track);
    input.addEventListener("change", () =>
    {
      test.enabled = input.checked;
      card.classList.toggle("disabled", !test.enabled);
      panel.onTestsChanged();
      panel.updateCounts();
    });

    if (test.milestone?.id)
    {
      const badge = el("span", "clash_milestone", head);
      badge.textContent = "F" + test.milestone.id;
      panel.setTitle(badge, "tests.milestone", test.milestone.id);
    }

    // the name: a text (two lines) that opens the test; editable when open
    const title = el("button", "clash_test_title", head);
    title.type = "button";
    title.textContent = test.name;
    title.title = test.name;
    title.addEventListener("click", () =>
    {
      if (this.open.has(test.id)) this.open.delete(test.id);
      else this.open.add(test.id);
      this.render();
    });

    const expand = el("button", "clash_icon_btn clash_expand", head);
    expand.type = "button";
    panel.setTitle(expand, open ? "tests.close" : "tests.open");
    el("span", "clash_chevron", expand);
    expand.addEventListener("click", () =>
    {
      if (this.open.has(test.id)) this.open.delete(test.id);
      else this.open.add(test.id);
      this.render();
    });

    const remove = panel.addIconButton(head, "tests.delete", "clash|delete",
      () =>
      {
        this.config.tests.splice(this.config.tests.indexOf(test), 1);
        panel.onTestsChanged();
        this.render();
        panel.updateCounts();
      });
    remove.classList.add("clash_icon_btn_danger");

    // summary
    const summary = el("div", "clash_test_summary", card);
    const hasModels = panel.elements.length > 0;
    summary.textContent = this.summaryText(test);

    const dates = test.milestone?.dates;
    if (dates && (dates.model || dates.review || dates.start))
    {
      const line = el("div", "clash_test_dates", card);
      const items = [];
      if (dates.model) items.push([panel.t("dates.model"), dates.model]);
      if (dates.review) items.push([panel.t("dates.review"), dates.review]);
      if (dates.start) items.push([panel.t("dates.start"), dates.start]);
      const today = new Date().toISOString().substring(0, 10);
      for (let [label, date] of items)
      {
        const item = el("span", "clash_date", line);
        item.classList.toggle("past", date < today);
        const b = el("b", null, item);
        b.textContent = label;
        item.append(" " + formatDate(date));
      }
    }

    // sets without elements in the models
    if (hasModels)
    {
      const empty = [...new Set([...(test.a || []), ...(test.b || [])])]
        .filter(id => this.setCount(id) === 0)
        .map(id => this.getSet(id)?.name).filter(Boolean);
      if (empty.length > 0)
      {
        const warn = el("div", "clash_test_warn", card);
        const shown = empty.slice(0, 3).join(" · ") +
          (empty.length > 3 ? " " + panel.t("tests.and_more", empty.length - 3) : "");
        warn.textContent = panel.t("tests.empty_sets", shown);
        warn.title = empty.join("\n");
      }
    }

    if (!open) return;

    const name = el("input", "clash_value clash_test_name", card);
    name.type = "text";
    name.value = test.name;
    panel.setTitle(name, "tests.name");
    name.addEventListener("change", () =>
    {
      test.name = name.value.trim() || panel.t("tests.new_name");
      name.value = test.name;
      title.textContent = test.name;
      title.title = test.name;
      panel.onTestsChanged();
      panel.updateTestFilter();
    });

    // sides A and B
    for (let side of ["a", "b"])
    {
      this.renderSide(card, test, side);
    }

    // combinations (matrix)
    this.renderMatrix(card, test);

    // type and value
    const typeRow = el("div", "clash_test_type", card);
    const typeChips = el("div", "clash_chips clash_chips_segmented", typeRow);
    const valueWrap = el("label", "clash_value_wrap", typeRow);
    const valueLabel = el("span", "clash_label", valueWrap);
    const valueInput = el("input", "clash_value", valueWrap);
    valueInput.type = "number";
    valueInput.min = "0";
    valueInput.step = "1";
    const unit = el("span", "clash_unit", valueWrap);
    unit.textContent = "mm";

    const updateType = () =>
    {
      const hard = test.type !== "clearance";
      panel.setText(valueLabel, hard ? "tests.tolerance" : "tests.clearance");
      valueInput.value = hard ? test.tolerance : test.clearance;
      panel.setText(help, hard ? "tests.help_hard" : "tests.help_clearance");
      for (let chip of typeChips.children)
      {
        chip.classList.toggle("selected", chip.dataset.value === (test.type || "hard"));
      }
    };
    for (let type of ["hard", "clearance"])
    {
      const chip = el("button", "clash_chip", typeChips);
      chip.type = "button";
      chip.dataset.value = type;
      panel.setText(chip, "type." + type);
      chip.addEventListener("click", () =>
      {
        test.type = type;
        updateType();
        panel.onTestsChanged();
        this.updateSummary(card, test);
      });
    }
    valueInput.addEventListener("change", () =>
    {
      const value = Math.max(0, Number(valueInput.value) || 0);
      if (test.type === "clearance") test.clearance = value;
      else test.tolerance = value;
      valueInput.value = value;
      panel.onTestsChanged();
      this.updateSummary(card, test);
    });

    // zone
    const zoneWrap = panel.addSelect(card, "tests.zone");
    zoneWrap.wrap.classList.add("clash_zone");
    for (let zone of ZONES)
    {
      const option = el("option", null, zoneWrap.select);
      option.value = zone;
      option.textContent = panel.t("zone." + zone);
    }
    zoneWrap.select.value = test.zone || "all";
    zoneWrap.select.addEventListener("change", () =>
    {
      test.zone = zoneWrap.select.value;
      panel.onTestsChanged();
      this.updateSummary(card, test);
    });

    const help = el("p", "clash_help clash_test_help", card);
    if (test.milestone?.elem1 || test.milestone?.elem2)
    {
      const bep = el("p", "clash_help", card);
      bep.textContent = panel.t("tests.bep_elements",
        test.milestone.elem1 || "–", test.milestone.elem2 || "–");
    }
    updateType();
  }

  renderSide(card, test, side)
  {
    const panel = this.panel;
    const row = el("div", "clash_test_side", card);
    const label = el("span", "clash_side_label clash_side_" + side, row);
    panel.setText(label, side === "a" ? "tests.side_a" : "tests.side_b");
    const chips = el("div", "clash_set_chips", row);
    test[side] = test[side] || [];

    for (let id of test[side])
    {
      const set = this.getSet(id);
      if (!set) continue;
      const chip = el("span", "clash_set_chip", chips);
      chip.style.setProperty("--clash-discipline", set.color || "#9aa0a6");
      chip.classList.toggle("empty", panel.elements.length > 0 &&
        this.setCount(id) === 0);
      const text = el("span", null, chip);
      text.textContent = codeOf(set.name) || set.name;
      chip.title = set.name + (panel.elements.length > 0 ?
        " · " + panel.t("models.count", panel.formatNumber(this.setCount(id))) : "");
      const remove = el("button", "clash_chip_remove", chip);
      remove.type = "button";
      remove.textContent = "×";
      panel.setTitle(remove, "tests.remove_set");
      remove.addEventListener("click", () =>
      {
        test[side] = test[side].filter(other => other !== id);
        if (test.pairs)
        {
          test.pairs = test.pairs.filter(pair => pair[side === "a" ? 0 : 1] !== id);
          if (test.pairs.length === 0) delete test.pairs;
        }
        panel.onTestsChanged();
        this.render();
        panel.updateCounts();
      });
    }

    // add a set
    const add = el("select", "clash_select clash_select_small clash_add_set",
      chips);
    const first = el("option", null, add);
    first.value = "";
    first.textContent = panel.t("tests.add_set");
    const groups = new Map();
    for (let set of this.config.sets)
    {
      if (test[side].includes(set.id)) continue;
      const key = set.group || "";
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(set);
    }
    for (let [group, sets] of groups)
    {
      const parent = group ? el("optgroup", null, add) : add;
      if (group) parent.label = group;
      for (let set of sets)
      {
        const option = el("option", null, parent);
        option.value = set.id;
        option.textContent = set.label ?
          panel.application.i18n.get(set.label) + " (" + set.name + ")" : set.name;
      }
    }
    add.addEventListener("change", () =>
    {
      if (!add.value) return;
      test[side].push(add.value);
      if (test.pairs)
      {
        // the new set is checked with all the sets of the other side
        const other = side === "a" ? test.b : test.a;
        for (let id of other)
        {
          test.pairs.push(side === "a" ? [add.value, id] : [id, add.value]);
        }
      }
      panel.onTestsChanged();
      this.render();
      panel.updateCounts();
    });
  }

  /* the combinations A × B that are checked: all, or a matrix */
  renderMatrix(card, test)
  {
    const panel = this.panel;
    const a = (test.a || []).filter(id => this.getSet(id));
    const b = (test.b || []).filter(id => this.getSet(id));
    if (a.length === 0 || b.length === 0) return;

    const box = el("div", "clash_matrix_box", card);
    const head = el("div", "clash_matrix_head", box);
    const label = el("span", "clash_label", head);
    panel.setText(label, "matrix.title");
    const chips = el("div", "clash_chips clash_chips_segmented", head);
    for (let mode of ["all", "some"])
    {
      const chip = el("button", "clash_chip", chips);
      chip.type = "button";
      panel.setText(chip, "matrix." + mode);
      chip.classList.toggle("selected", (mode === "some") === Boolean(test.pairs));
      chip.addEventListener("click", () =>
      {
        if (mode === "all") delete test.pairs;
        else if (!test.pairs) test.pairs = a.flatMap(ia => b.map(ib => [ia, ib]));
        panel.onTestsChanged();
        this.render();
      });
    }
    if (!test.pairs) return;

    const keys = new Set(test.pairs.map(pair => pair.join("|")));
    const scroll = el("div", "clash_matrix_scroll", box);
    const table = el("table", "clash_matrix", scroll);
    const header = el("tr", null, el("thead", null, table));
    el("th", "clash_matrix_corner", header).textContent = "A \\ B";
    for (let ib of b)
    {
      const set = this.getSet(ib);
      const th = el("th", "clash_matrix_col", header);
      const span = el("span", null, th);
      span.textContent = codeOf(set.name) || set.name;
      th.title = set.name;
    }
    const tbody = el("tbody", null, table);
    for (let ia of a)
    {
      const set = this.getSet(ia);
      const tr = el("tr", null, tbody);
      const th = el("th", "clash_matrix_row", tr);
      th.textContent = codeOf(set.name) || set.name;
      th.title = set.name;
      for (let ib of b)
      {
        const td = el("td", null, tr);
        const check = el("input", null, td);
        check.type = "checkbox";
        check.checked = keys.has(ia + "|" + ib);
        check.title = `${set.name}  ↔  ${this.getSet(ib).name}`;
        check.addEventListener("change", () =>
        {
          const key = ia + "|" + ib;
          if (check.checked) test.pairs.push([ia, ib]);
          else test.pairs = test.pairs.filter(pair => pair.join("|") !== key);
          panel.onTestsChanged();
          this.updateSummary(card, test);
        });
      }
    }
    const help = el("p", "clash_help", box);
    panel.setText(help, "matrix.help");
  }

  summaryText(test)
  {
    const panel = this.panel;
    const parts = [];
    if (panel.elements.length > 0)
    {
      parts.push(panel.t("tests.count_a", panel.formatNumber(this.countSide(test.a))));
      parts.push(panel.t("tests.count_b", panel.formatNumber(this.countSide(test.b))));
    }
    else
    {
      parts.push(panel.t("tests.sets_ab", (test.a || []).length,
        (test.b || []).length));
    }
    const value = test.type === "clearance" ? test.clearance : test.tolerance;
    parts.push(panel.t("type." + (test.type || "hard")) + " " + formatMm(value));
    if (test.pairs?.length) parts.push(panel.t("tests.pairs", test.pairs.length));
    if (test.zone && test.zone !== "all") parts.push(panel.t("zone." + test.zone));
    return parts.join(" · ");
  }

  updateSummary(card, test)
  {
    const summary = card.querySelector(".clash_test_summary");
    if (summary) summary.textContent = this.summaryText(test);
  }

  enableAll(enabled)
  {
    for (let test of this.config.tests) test.enabled = enabled;
    this.panel.onTestsChanged();
    this.render();
    this.panel.updateCounts();
  }

  addTest()
  {
    const panel = this.panel;
    const sets = this.config.sets;
    const test = {
      id : ElementSets.newId("t", this.config.tests),
      name : panel.t("tests.new_name"),
      enabled : true,
      a : sets[0] ? [sets[0].id] : [],
      b : sets[1] ? [sets[1].id] : [],
      type : "hard",
      tolerance : 10,
      clearance : 50,
      zone : "all"
    };
    this.config.tests.push(test);
    this.open.add(test.id);
    panel.onTestsChanged();
    this.render();
    this.listElem.lastElementChild?.scrollIntoView({ block : "nearest" });
  }
}

function formatMm(value)
{
  const mm = Number(value) || 0;
  return mm >= 10 && mm % 10 === 0 ? (mm / 10) + " cm" : mm + " mm";
}

export { TestsEditor };
