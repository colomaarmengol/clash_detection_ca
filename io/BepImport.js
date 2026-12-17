/*
 * BepImport.js
 *
 * Makes a configuration of the clash detection from a BEP of the AMB
 * template (Guia de requisits BIM de l'AMB):
 *
 *   - sheet "6.3.2 Matriu": clash matrix of GuBIMclass codes. A filled cell
 *     tells the milestone(s) of the combination ("8", "7/12") and its fill
 *     colour, the tolerance (legend of the sheet "6.3": 1, 3 or 5 cm);
 *   - sheet "6.1.5 ...": the milestones (Fites), with their content and the
 *     dates of delivery of the model, of the review and of the start of the
 *     work.
 *
 * Every code of the matrix gives a set (elements with that classification
 * code) and every milestone a test with the combinations of its cells.
 *
 * @author Coloma+Armengol
 */

import { XlsxReader } from "./XlsxReader.js";
import { colorOfCode } from "../engine/Presets.js";

const CODE = /^\d{2}(\.\d{2,3}){0,4}$/;

/* tolerance (mm) of the colours of the template, when there is no legend */
const DEFAULT_TOLERANCES = { "#C00000" : 10, "#FFC000" : 30, "#92D050" : 50 };

class BepImport
{
  /**
   * @param {ArrayBuffer} buffer - the BEP (.xlsx)
   * @param {string} fileName
   * @returns {Promise<Object>} the configuration
   */
  static async read(buffer, fileName = "BEP.xlsx")
  {
    const xlsx = await XlsxReader.open(buffer);

    const matrixSheet = xlsx.findSheet(name => /^6\.3\.2/.test(name)) ||
      xlsx.findSheet(name => /matriu|matriz|matrix/i.test(name));
    if (!matrixSheet) throw new Error("bep.no_matrix");

    const legendSheet = xlsx.findSheet(name => /^6\.3(\s|$)/.test(name));
    const milestoneSheet = xlsx.findSheet(name => /^6\.1\.5/.test(name));

    const tolerances = { ...DEFAULT_TOLERANCES };
    if (legendSheet)
    {
      for (let cell of (await xlsx.readSheet(legendSheet)).values())
      {
        const match = /^(\d+(?:[.,]\d+)?)\s*(cm|mm)$/i.exec(String(cell.v ?? "").trim());
        if (match && cell.fill)
        {
          const value = Number(match[1].replace(",", "."));
          tolerances[cell.fill] = match[2].toLowerCase() === "cm" ?
            value * 10 : value;
        }
      }
    }

    const matrix = this.readMatrix(await xlsx.readSheet(matrixSheet));
    const milestones = milestoneSheet ?
      this.readMilestones(await xlsx.readSheet(milestoneSheet)) : new Map();

    return this.toConfig(matrix, milestones, tolerances, fileName);
  }

  /* codes of the rows and the columns, names and filled cells */
  static readMatrix(cells)
  {
    let maxRow = 0;
    let maxCol = 0;
    for (let key of cells.keys())
    {
      const [row, col] = key.split(",").map(Number);
      if (row > maxRow) maxRow = row;
      if (col > maxCol) maxCol = col;
    }
    const get = (row, col) => cells.get(row + "," + col);
    const text = (row, col) => String(get(row, col)?.v ?? "").trim();

    // the row of the codes of the columns: the one with more codes
    let headerRow = 0;
    let best = 0;
    for (let row = 1; row <= Math.min(30, maxRow); row++)
    {
      let n = 0;
      for (let col = 1; col <= maxCol; col++)
      {
        if (CODE.test(text(row, col))) n++;
      }
      if (n > best)
      {
        best = n;
        headerRow = row;
      }
    }
    if (headerRow === 0) throw new Error("bep.no_matrix");

    // the codes of the rows are on the left, before the first code column
    const columns = new Map();
    let firstCodeCol = maxCol + 1;
    for (let col = 1; col <= maxCol; col++)
    {
      const code = text(headerRow, col);
      if (CODE.test(code))
      {
        columns.set(col, code);
        firstCodeCol = Math.min(firstCodeCol, col);
      }
    }

    // the row under the codes of the columns has their names
    let namesRow = 0;
    let texts = 0;
    for (let col of columns.keys())
    {
      const value = text(headerRow + 1, col);
      if (value && !CODE.test(value)) texts++;
    }
    if (texts >= Math.min(5, columns.size)) namesRow = headerRow + 1;

    const names = new Map();
    const rows = new Map();
    for (let row = (namesRow || headerRow) + 1; row <= maxRow; row++)
    {
      let code = "";
      let codeCol = 0;
      for (let col = 1; col < firstCodeCol; col++)
      {
        const value = text(row, col);
        if (CODE.test(value) && value.length >= code.length)
        {
          code = value;
          codeCol = col;
        }
      }
      if (!code) continue;
      rows.set(row, code);
      for (let col = codeCol + 1; col < firstCodeCol; col++)
      {
        const value = text(row, col);
        if (value && !CODE.test(value))
        {
          names.set(code, value);
          break;
        }
      }
    }
    if (namesRow)
    {
      for (let [col, code] of columns)
      {
        const name = text(namesRow, col);
        if (name && !names.has(code) && !CODE.test(name)) names.set(code, name);
      }
    }

    const filled = [];
    for (let [row, rowCode] of rows)
    {
      for (let [col, colCode] of columns)
      {
        const cell = get(row, col);
        if (!cell || cell.v === null || String(cell.v).trim() === "") continue;
        const value = String(cell.v).trim();
        const numbered = /^\d+(\s*[/,;+]\s*\d+)*$/.test(value);
        // a mark without number (X, ●): a general test of the matrix
        if (!numbered && value.length > 3) continue;
        const ids = numbered ? value.split(/\s*[/,;+]\s*/) : ["M"];
        filled.push({ a : rowCode, b : colCode, ids, fill : cell.fill });
      }
    }
    return { names, filled };
  }

  /* the milestones (Fites) of the sheet 6.1.5, by their number */
  static readMilestones(cells)
  {
    const milestones = new Map();
    const text = (row, col) => String(cells.get(row + "," + col)?.v ?? "").trim();

    let headerRow = 0;
    const header = {};
    for (let row = 1; row <= 30 && headerRow === 0; row++)
    {
      for (let col = 1; col <= 40; col++)
      {
        if (/^ordre$/i.test(text(row, col)))
        {
          headerRow = row;
          break;
        }
      }
    }
    if (headerRow === 0) return milestones;

    for (let col = 1; col <= 60; col++)
    {
      const title = text(headerRow, col).toLowerCase();
      if (!title) continue;
      if (title === "ordre") header.id = col;
      else if (title.startsWith("contingut")) header.content = col;
      else if (title.startsWith("objectiu")) header.goal = col;
      else if (/^elem\.?\s*1/.test(title)) header.elem1 = col;
      else if (/^elem\.?\s*2/.test(title)) header.elem2 = col;
      else if (title.includes("lliurament model")) header.model = col;
      else if (title.includes("lliurament revisi")) header.review = col;
      else if (title.includes("inici")) header.start = col;
    }

    for (let row = headerRow + 1; row <= headerRow + 80; row++)
    {
      const id = text(row, header.id);
      if (!/^\d+$/.test(id)) continue;
      const date = col =>
      {
        const value = cells.get(row + "," + col)?.v;
        return typeof value === "number" ? excelDate(value) : null;
      };
      milestones.set(id, {
        id,
        description : (text(row, header.content) || text(row, header.goal))
          .replace(/^[-–•]\s*/, "").replace(/^Anàlisi\s+/i, ""),
        elem1 : text(row, header.elem1),
        elem2 : text(row, header.elem2),
        dates : {
          model : header.model ? date(header.model) : null,
          review : header.review ? date(header.review) : null,
          start : header.start ? date(header.start) : null
        }
      });
    }
    return milestones;
  }

  static toConfig(matrix, milestones, tolerances, fileName)
  {
    const { names, filled } = matrix;
    const baseName = fileName.replace(/\.xlsx$/i, "");

    // one set per code of the matrix
    const setIds = new Map();
    const sets = [];
    const codes = [...new Set(filled.flatMap(cell => [cell.a, cell.b]))]
      .sort((p, q) => p.localeCompare(q, undefined, { numeric : true }));
    for (let code of codes)
    {
      const level1 = code.substring(0, 2);
      const id = "c-" + code;
      setIds.set(code, id);
      sets.push({
        id,
        name : code + " " + (names.get(code) || ""),
        group : level1 + " " + (names.get(level1) || ""),
        color : colorOfCode(code),
        mode : "any",
        rules : [{ field : "code", op : "is", value : code }]
      });
    }

    // one test per milestone and tolerance
    const groups = new Map();
    for (let cell of filled)
    {
      const tolerance = tolerances[cell.fill] ?? 10;
      for (let id of cell.ids)
      {
        const key = id + "|" + tolerance;
        let group = groups.get(key);
        if (!group)
        {
          group = { id, tolerance, pairs : [] };
          groups.set(key, group);
        }
        group.pairs.push([setIds.get(cell.a), setIds.get(cell.b)]);
      }
    }

    const keys = [...groups.keys()].sort((p, q) =>
    {
      const [ip, tp] = p.split("|");
      const [iq, tq] = q.split("|");
      return (Number(ip) || 999) - (Number(iq) || 999) || Number(tp) - Number(tq);
    });
    const perMilestone = new Map();
    for (let key of keys)
    {
      const id = groups.get(key).id;
      perMilestone.set(id, (perMilestone.get(id) || 0) + 1);
    }

    const tests = keys.map(key =>
    {
      const group = groups.get(key);
      const milestone = milestones.get(group.id) || null;
      const a = [...new Set(group.pairs.map(pair => pair[0]))];
      const b = [...new Set(group.pairs.map(pair => pair[1]))];
      const full = a.length * b.length === new Set(group.pairs
        .map(pair => pair.join("|"))).size;
      const description = milestone?.description || "";
      const split = perMilestone.get(group.id) > 1;
      const label = group.id === "M" ? "Matriu" : "Fita " + group.id;
      return {
        id : "fita-" + group.id + (split ? "-" + group.tolerance : ""),
        name : label + (description ? " · " + description : "") +
          (split ? ` (${group.tolerance / 10} cm)` : ""),
        enabled : true,
        a,
        b,
        pairs : full ? undefined : group.pairs,
        type : "hard",
        tolerance : group.tolerance,
        clearance : 50,
        zone : /sota\s+rasant|bajo\s+rasante/i.test(description) ? "below" :
          /sobre\s+rasant|sobre\s+rasante/i.test(description) ? "above" : "all",
        milestone : milestone ? { id : milestone.id, description,
          elem1 : milestone.elem1, elem2 : milestone.elem2,
          dates : milestone.dates } : (group.id === "M" ? null :
          { id : group.id, description : "", dates : {} })
      };
    });

    return {
      version : 2,
      id : "bep-" + slug(baseName.replace(/[_\s-]*v?\d{6,8}[a-z]?$/i, "")),
      name : "BEP · " + baseName,
      source : fileName,
      imported : new Date().toISOString(),
      groundStorey : "",
      sets,
      tests
    };
  }
}

function excelDate(serial)
{
  const date = new Date(Date.UTC(1899, 11, 30) + Math.round(serial) * 86400000);
  return date.toISOString().substring(0, 10);
}

function slug(text)
{
  return text.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").substring(0, 60);
}

export { BepImport };
