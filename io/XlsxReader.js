/*
 * XlsxReader.js
 *
 * Minimal reader of Excel files (.xlsx) in the browser, without libraries:
 * the zip is read with DecompressionStream ("deflate-raw") and the sheets
 * with DOMParser. It gives the values of the cells and the colour of their
 * fill (the clash matrix of the BEP tells the tolerance with it).
 *
 * @author Coloma+Armengol
 */

const NS_REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";

class XlsxReader
{
  /**
   * @param {ArrayBuffer} buffer - the .xlsx file
   */
  static async open(buffer)
  {
    const reader = new XlsxReader();
    reader.entries = readZipEntries(buffer);
    await reader.init();
    return reader;
  }

  async init()
  {
    const workbook = await this.readXml("xl/workbook.xml");
    const rels = await this.readXml("xl/_rels/workbook.xml.rels");
    const targets = new Map();
    for (let rel of rels.getElementsByTagName("Relationship"))
    {
      let target = rel.getAttribute("Target");
      if (target.startsWith("/")) target = target.substring(1);
      else if (!target.startsWith("xl/")) target = "xl/" + target;
      targets.set(rel.getAttribute("Id"), target);
    }
    this.sheets = [...workbook.getElementsByTagName("sheet")].map(sheet => ({
      name : sheet.getAttribute("name"),
      path : targets.get(sheet.getAttributeNS(NS_REL, "id") ||
        sheet.getAttribute("r:id"))
    }));

    this.sharedStrings = [];
    if (this.entries.has("xl/sharedStrings.xml"))
    {
      const doc = await this.readXml("xl/sharedStrings.xml");
      for (let si of doc.getElementsByTagName("si"))
      {
        let text = "";
        for (let t of si.getElementsByTagName("t")) text += t.textContent;
        this.sharedStrings.push(text);
      }
    }

    // fill colour of every cell style
    this.styleFills = [];
    if (this.entries.has("xl/styles.xml"))
    {
      const doc = await this.readXml("xl/styles.xml");
      const fills = [...(doc.getElementsByTagName("fills")[0]
        ?.getElementsByTagName("fill") || [])].map(fill =>
      {
        const pattern = fill.getElementsByTagName("patternFill")[0];
        if (!pattern || pattern.getAttribute("patternType") === "none")
        {
          return null;
        }
        const color = pattern.getElementsByTagName("fgColor")[0];
        const rgb = color?.getAttribute("rgb");
        return rgb ? "#" + rgb.substring(rgb.length - 6).toUpperCase() : null;
      });
      const cellXfs = doc.getElementsByTagName("cellXfs")[0];
      for (let xf of cellXfs?.getElementsByTagName("xf") || [])
      {
        this.styleFills.push(fills[Number(xf.getAttribute("fillId"))] || null);
      }
    }
  }

  findSheet(test)
  {
    return this.sheets.find(sheet => test(sheet.name.trim())) || null;
  }

  /**
   * @returns {Promise<Map>} cells by "row,col" (1 based): { v, fill }
   */
  async readSheet(sheet)
  {
    const doc = await this.readXml(sheet.path);
    const cells = new Map();
    for (let c of doc.getElementsByTagName("c"))
    {
      const ref = c.getAttribute("r");
      const match = /^([A-Z]+)(\d+)$/.exec(ref);
      if (!match) continue;
      const col = columnIndex(match[1]);
      const row = Number(match[2]);
      const type = c.getAttribute("t");
      const style = Number(c.getAttribute("s") || 0);
      let value = null;
      if (type === "inlineStr")
      {
        value = [...c.getElementsByTagName("t")].map(t => t.textContent)
          .join("");
      }
      else
      {
        const v = c.getElementsByTagName("v")[0];
        if (v)
        {
          const text = v.textContent;
          if (type === "s") value = this.sharedStrings[Number(text)] ?? "";
          else if (type === "str" || type === "e") value = text;
          else if (type === "b") value = text === "1";
          else value = Number(text);
        }
      }
      const fill = this.styleFills[style] || null;
      if (value === null && fill === null) continue;
      cells.set(row + "," + col, { v : value, fill });
    }
    return cells;
  }

  async readText(path)
  {
    const entry = this.entries.get(path);
    if (!entry) throw new Error("No " + path);
    const bytes = await inflate(entry);
    return new TextDecoder("utf-8").decode(bytes);
  }

  async readXml(path)
  {
    const text = await this.readText(path);
    return new DOMParser().parseFromString(text, "application/xml");
  }
}

function columnIndex(letters)
{
  let n = 0;
  for (let i = 0; i < letters.length; i++)
  {
    n = n * 26 + (letters.charCodeAt(i) - 64);
  }
  return n;
}

/* entries of the central directory of a zip */
function readZipEntries(buffer)
{
  const view = new DataView(buffer);
  let end = -1;
  for (let i = buffer.byteLength - 22; i >= Math.max(0, buffer.byteLength - 65557); i--)
  {
    if (view.getUint32(i, true) === 0x06054b50)
    {
      end = i;
      break;
    }
  }
  if (end === -1) throw new Error("It is not an xlsx (zip) file");

  const count = view.getUint16(end + 10, true);
  let offset = view.getUint32(end + 16, true);
  const decoder = new TextDecoder("utf-8");
  const entries = new Map();

  for (let i = 0; i < count; i++)
  {
    if (view.getUint32(offset, true) !== 0x02014b50) break;
    const method = view.getUint16(offset + 10, true);
    const compressedSize = view.getUint32(offset + 20, true);
    const nameLength = view.getUint16(offset + 28, true);
    const extraLength = view.getUint16(offset + 30, true);
    const commentLength = view.getUint16(offset + 32, true);
    const localOffset = view.getUint32(offset + 42, true);
    const name = decoder.decode(new Uint8Array(buffer, offset + 46, nameLength));

    const localNameLength = view.getUint16(localOffset + 26, true);
    const localExtraLength = view.getUint16(localOffset + 28, true);
    const start = localOffset + 30 + localNameLength + localExtraLength;
    entries.set(name, { method,
      data : new Uint8Array(buffer, start, compressedSize) });

    offset += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}

async function inflate(entry)
{
  if (entry.method === 0) return entry.data;
  if (entry.method !== 8) throw new Error("Unsupported zip compression");
  const stream = new Blob([entry.data]).stream()
    .pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export { XlsxReader };
