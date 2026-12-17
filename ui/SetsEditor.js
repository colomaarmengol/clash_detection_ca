/*
 * SetsEditor.js
 *
 * Editor of the element sets of the active configuration: a list grouped
 * by the "group" of every set (the first level of the classification),
 * with the number of elements of the loaded models, a search box and, for
 * every set, its conditions:
 *
 *   [+/−] [field] [property] [operator] [value(s)]   ×
 *
 * The values offer the ones found in the models (datalist).
 *
 * @author Coloma+Armengol
 */

import { ElementSets } from "../engine/ElementSets.js";
import { ClashElement } from "../engine/ElementIndex.js";
import { el } from "./dom.js";

let datalistCount = 0;

class SetsEditor
{
  constructor(panel, container)
  {
    this.panel = panel;
    this.container = container;
    this.open = new Set(); // ids of the sets being edited
    this.closedGroups = new Set();
    this.query = "";
    this.countElems = new Map();

    const tools = el("div", "clash_sets_tools", container);
    this.searchInput = el("input", "clash_value clash_search", tools);
    this.searchInput.type = "search";
    panel.setTitle(this.searchInput, "sets.search");
    this.searchInput.placeholder = panel.t("sets.search");
    this.searchInput.addEventListener("input", () =>
    {
      this.query = this.searchInput.value.trim().toLowerCase();
      this.render();
    });
    this.listElem = el("div", "clash_sets", container);

    const buttons = el("div", "clash_row_buttons", container);
    panel.addButton(buttons, "sets.add", () => this.addSet(), "clash_btn");
    const help = el("p", "clash_help", container);
    panel.setText(help, "sets.help");
  }

  get config()
  {
    return this.panel.config;
  }

  render()
  {
    const panel = this.panel;
    const list = this.listElem;
    list.replaceChildren();
    this.countElems.clear();

    const sets = this.config.sets;
    const groups = new Map();
    sets.forEach((set, index) =>
    {
      if (this.query && !(set.name || "").toLowerCase().includes(this.query) &&
          !(set.group || "").toLowerCase().includes(this.query)) return;
      const key = set.group || "";
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push({ set, index });
    });

    if (groups.size === 0)
    {
      const empty = el("p", "clash_empty", list);
      panel.setText(empty, sets.length === 0 ? "sets.empty" : "sets.none");
      return;
    }

    for (let [group, items] of groups)
    {
      let container = list;
      if (group)
      {
        const closed = this.closedGroups.has(group) && !this.query;
        const header = el("button", "clash_set_group", list);
        header.type = "button";
        header.classList.toggle("collapsed", closed);
        el("span", "clash_chevron", header);
        const label = el("span", "clash_set_group_label", header);
        label.textContent = group;
        label.title = group;
        const count = el("span", "clash_group_count", header);
        count.textContent = String(items.length);
        header.addEventListener("click", () =>
        {
          if (this.closedGroups.has(group)) this.closedGroups.delete(group);
          else this.closedGroups.add(group);
          this.render();
        });
        container = el("div", "clash_set_group_body", list);
        container.hidden = closed;
      }
      for (let { set, index } of items)
      {
        this.renderSet(container, set, index);
      }
    }
    this.updateCounts();
  }

  renderSet(parent, set, index)
  {
    const panel = this.panel;
    const editing = this.open.has(set.id);
    const card = el("div", "clash_set", parent);
    card.classList.toggle("editing", editing);
    card.style.setProperty("--clash-discipline", set.color || "#9aa0a6");

    const head = el("div", "clash_set_head", card);
    el("span", "clash_dot", head);
    const name = el("button", "clash_set_name", head);
    name.type = "button";
    name.textContent = set.label ? panel.application.i18n.get(set.label) +
      " (" + set.name + ")" : set.name;
    name.title = set.name;
    name.addEventListener("click", () => this.toggle(set));

    const count = el("span", "clash_set_count", head);
    this.countElems.set(set.id, { count, card, index });

    const select = panel.addIconButton(head, "sets.select", "clash|select",
      () => panel.selectElements(panel.elements.filter(element =>
        element.sets.includes(this.config.sets.indexOf(set)))));
    select.classList.add("clash_icon_btn_small");

    if (!editing) return;

    const body = el("div", "clash_set_body", card);

    const nameRow = el("div", "clash_set_row", body);
    const nameInput = el("input", "clash_value clash_set_name_input", nameRow);
    nameInput.type = "text";
    nameInput.value = set.name;
    panel.setTitle(nameInput, "sets.name");
    nameInput.addEventListener("change", () =>
    {
      set.name = nameInput.value.trim() || panel.t("sets.new_name");
      delete set.label;
      panel.onSetsChanged(true);
    });
    const color = el("input", "clash_color", nameRow);
    color.type = "color";
    color.value = set.color || "#9aa0a6";
    panel.setTitle(color, "sets.color");
    color.addEventListener("change", () =>
    {
      set.color = color.value;
      card.style.setProperty("--clash-discipline", set.color);
      panel.onSetsChanged();
    });

    const modeRow = el("div", "clash_set_row", body);
    const modeLabel = el("span", "clash_label", modeRow);
    panel.setText(modeLabel, "sets.mode");
    const modeChips = el("div", "clash_chips clash_chips_segmented", modeRow);
    for (let mode of ["any", "all"])
    {
      const chip = el("button", "clash_chip", modeChips);
      chip.type = "button";
      panel.setText(chip, "sets.mode_" + mode);
      chip.classList.toggle("selected", (set.mode || "any") === mode);
      chip.addEventListener("click", () =>
      {
        set.mode = mode;
        for (let other of modeChips.children)
        {
          other.classList.toggle("selected", other === chip);
        }
        panel.onSetsChanged();
      });
    }

    const rules = el("div", "clash_rules", body);
    set.rules = Array.isArray(set.rules) ? set.rules : [];
    for (let rule of set.rules) this.renderRule(rules, set, rule);

    const buttons = el("div", "clash_set_buttons", body);
    panel.addButton(buttons, "sets.add_rule", () =>
    {
      set.rules.push({ field : "code", op : "is", value : "" });
      this.render();
      panel.onSetsChanged();
    }, "clash_btn clash_btn_small");
    panel.addButton(buttons, "sets.duplicate", () =>
    {
      const copy = JSON.parse(JSON.stringify(set));
      copy.id = ElementSets.newId("s", this.config.sets);
      copy.name = panel.t("config.copy_of", set.name);
      delete copy.label;
      this.config.sets.splice(index + 1, 0, copy);
      this.open.add(copy.id);
      panel.onSetsChanged(true);
    }, "clash_btn clash_btn_small clash_btn_quiet");
    const remove = panel.addButton(buttons, "sets.delete", () =>
      this.deleteSet(set), "clash_btn clash_btn_small clash_btn_quiet");
    remove.classList.add("clash_btn_danger");
  }

  renderRule(parent, set, rule)
  {
    const panel = this.panel;
    const row = el("div", "clash_rule", parent);
    row.classList.toggle("exclude", Boolean(rule.exclude));

    const sign = el("button", "clash_rule_sign", row);
    sign.type = "button";
    const updateSign = () =>
    {
      sign.textContent = rule.exclude ? "−" : "+";
      panel.setTitle(sign, rule.exclude ? "sets.exclude" : "sets.include");
      row.classList.toggle("exclude", Boolean(rule.exclude));
    };
    updateSign();
    sign.addEventListener("click", () =>
    {
      rule.exclude = !rule.exclude;
      updateSign();
      panel.onSetsChanged();
    });

    const field = el("select", "clash_select clash_select_small clash_rule_field",
      row);
    for (let value of ElementSets.fields)
    {
      const option = el("option", null, field);
      option.value = value;
      option.textContent = panel.t("field." + value);
    }
    field.value = rule.field || "code";

    const prop = el("input", "clash_value clash_rule_prop", row);
    prop.type = "text";
    prop.value = rule.prop || "";
    prop.placeholder = panel.t("sets.property");
    const propList = el("datalist", null, row);
    propList.id = "clash_props_" + (++datalistCount);
    prop.setAttribute("list", propList.id);

    const op = el("select", "clash_select clash_select_small clash_rule_op", row);
    for (let value of ElementSets.ops)
    {
      const option = el("option", null, op);
      option.value = value;
      option.textContent = panel.t("op." + value);
    }
    op.value = rule.op || "is";

    const value = el("input", "clash_value clash_rule_value", row);
    value.type = "text";
    value.value = rule.value ?? "";
    panel.setTitle(value, "sets.value_help");
    const valueList = el("datalist", null, row);
    valueList.id = "clash_values_" + (++datalistCount);
    value.setAttribute("list", valueList.id);

    const remove = panel.addIconButton(row, "sets.delete_rule", "clash|delete",
      () =>
      {
        set.rules.splice(set.rules.indexOf(rule), 1);
        row.remove();
        panel.onSetsChanged();
      });
    remove.classList.add("clash_icon_btn_danger", "clash_icon_btn_small");

    const fillValues = () =>
    {
      valueList.replaceChildren();
      const values = ElementSets.distinctValues(panel.elements, rule.field,
        rule.prop);
      for (let [text, count] of values)
      {
        const option = el("option", null, valueList);
        option.value = text;
        option.label = `${text} (${count})`;
      }
    };
    const fillProps = () =>
    {
      if (propList.childElementCount > 0) return;
      const names = new Set();
      for (let element of panel.elements.slice(0, 3000))
      {
        ClashElement.listPropertyNames(element.object, names);
        if (names.size > 600) break;
      }
      for (let name of [...names].sort())
      {
        const option = el("option", null, propList);
        option.value = name;
      }
    };
    const updateField = () =>
    {
      prop.hidden = rule.field !== "property";
      row.classList.toggle("with_prop", rule.field === "property");
    };
    updateField();

    field.addEventListener("change", () =>
    {
      rule.field = field.value;
      if (rule.field === "class" && rule.op === "is" && rule.value &&
          !/^ifc/i.test(rule.value)) rule.value = "";
      updateField();
      panel.onSetsChanged();
    });
    prop.addEventListener("focus", fillProps, { once : true });
    prop.addEventListener("change", () =>
    {
      rule.prop = prop.value.trim();
      panel.onSetsChanged();
    });
    op.addEventListener("change", () =>
    {
      rule.op = op.value;
      panel.onSetsChanged();
    });
    value.addEventListener("focus", fillValues);
    value.addEventListener("input", () =>
    {
      rule.value = value.value;
      panel.onSetsChanged();
    });
  }

  toggle(set)
  {
    if (this.open.has(set.id)) this.open.delete(set.id);
    else this.open.add(set.id);
    this.render();
  }

  addSet()
  {
    const panel = this.panel;
    const set = {
      id : ElementSets.newId("s", this.config.sets),
      name : panel.t("sets.new_name"),
      group : "",
      color : "#3a9bea",
      mode : "any",
      rules : [{ field : "code", op : "starts", value : "" }]
    };
    this.config.sets.push(set);
    this.open.add(set.id);
    this.query = "";
    this.searchInput.value = "";
    panel.onSetsChanged(true);
    this.render();
    this.listElem.lastElementChild?.scrollIntoView({ block : "nearest" });
  }

  deleteSet(set)
  {
    const panel = this.panel;
    const used = this.config.tests.filter(test =>
      test.a?.includes(set.id) || test.b?.includes(set.id));
    if (used.length > 0 && !window.confirm(panel.t("sets.delete_used",
      set.name, used.length))) return;
    this.config.sets.splice(this.config.sets.indexOf(set), 1);
    for (let test of this.config.tests)
    {
      test.a = (test.a || []).filter(id => id !== set.id);
      test.b = (test.b || []).filter(id => id !== set.id);
      if (test.pairs)
      {
        test.pairs = test.pairs.filter(([a, b]) => a !== set.id && b !== set.id);
      }
    }
    this.open.delete(set.id);
    panel.onSetsChanged(true);
    panel.testsEditor.render();
  }

  /* number of elements of every set (after ElementSets.assign) */
  updateCounts()
  {
    const panel = this.panel;
    const counts = panel.setCounts || [];
    const hasModels = panel.elements.length > 0;
    for (let [id, item] of this.countElems)
    {
      const index = panel.config.sets.findIndex(set => set.id === id);
      const n = counts[index] || 0;
      item.count.textContent = hasModels ? panel.formatNumber(n) : "";
      item.card.classList.toggle("empty", hasModels && n === 0);
    }
  }
}

export { SetsEditor };
