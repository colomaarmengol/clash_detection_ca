/*
 * ClashExport.js
 *
 * Exports the clashes:
 *
 *   - CSV (Excel): one row per clash, ";" separated with BOM.
 *   - BCF 2.1 (.bcfzip): one topic per clash, of type "Colisió" like the
 *     Notes panel, with its viewpoint (camera, both elements selected and
 *     coloured red and green) and a snapshot. It can be opened in BIMcollab,
 *     Solibri, Revit (BCF Manager) and the BCF panels of BIMROCKET.
 *
 * @author Coloma+Armengol
 */

import { ZipWriter } from "./ZipWriter.js";
import { ClashView } from "../ui/ClashView.js";

const BCF_STATUS =
{
  new : "Obert",
  active : "Obert",
  reviewed : "En progés",
  approved : "Tancat",
  resolved : "Tancat"
};

class ClashExport
{
  /**
   * @param {Object[]} clashes
   * @param {function} t - translation (key without bundle, args)
   * @returns {Blob}
   */
  static toCSV(clashes, t)
  {
    const header = [
      "#", t("csv.test"), t("csv.type"), t("csv.status"), t("csv.value"),
      t("csv.set_a"), t("csv.element_a"), t("csv.class_a"), t("csv.code_a"),
      t("csv.guid_a"), t("csv.discipline_a"), t("csv.model_a"), t("csv.storey_a"),
      t("csv.set_b"), t("csv.element_b"), t("csv.class_b"), t("csv.code_b"),
      t("csv.guid_b"), t("csv.discipline_b"), t("csv.model_b"), t("csv.storey_b"),
      "X", "Y", "Z", t("csv.note")
    ];

    const rows = [header];
    clashes.forEach((clash, i) =>
    {
      const a = elementInfo(clash.a, clash.setA);
      const b = elementInfo(clash.b, clash.setB);
      const point = clash.point ? toArray(clash.point) : ["", "", ""];
      rows.push([
        clash.number || i + 1,
        clash.test?.name || clash.testName || "",
        t("type." + clash.type),
        t("status." + clash.status),
        formatNumber(clash.value),
        a.set, a.name, a.ifcClassName, a.code, a.globalId, a.discipline,
        a.modelName, a.storey,
        b.set, b.name, b.ifcClassName, b.code, b.globalId, b.discipline,
        b.modelName, b.storey,
        ...point.map(formatNumber),
        clash.note || ""
      ]);
    });

    const text = rows.map(row => row.map(csvCell).join(";")).join("\r\n");
    return new Blob(["﻿" + text], { type : "text/csv;charset=utf-8" });
  }

  /**
   * @param {Object[]} clashes
   * @param {function} t - translation
   * @param {function} capture - async (clash) => { camera, snapshot }
   * @param {function} onProgress - (done, total)
   * @param {function} isCancelled - () => boolean
   * @returns {Promise<Blob>}
   */
  static async toBCF(clashes, t, capture, onProgress = () => {},
    isCancelled = () => false)
  {
    const zip = new ZipWriter();

    zip.add("bcf.version",
      '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<Version VersionId="2.1" ' +
      'xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">\n' +
      '  <DetailedVersion>2.1</DetailedVersion>\n</Version>\n');

    const now = new Date().toISOString();
    let done = 0;

    for (let clash of clashes)
    {
      if (isCancelled()) break;

      const topicGuid = uuid();
      const viewpointGuid = uuid();
      const view = await capture(clash);
      const a = elementInfo(clash.a, clash.setA);
      const b = elementInfo(clash.b, clash.setB);

      const title = `${t("bcf.title_prefix")} ${clash.number || done + 1}: ` +
        `${a.short} ${a.name} ↔ ${b.short} ${b.name}`;

      const description = [
        `${t("csv.test")}: ${clash.test?.name || clash.testName || ""}`,
        `${t("csv.type")}: ${t("type." + clash.type)} · ` +
          `${formatNumber(clash.value)} mm`,
        `A: ${a.set ? a.set + " · " : ""}${a.ifcClassName} · ${a.name} · ` +
          `${a.globalId} · ${a.modelName}` + (a.storey ? ` · ${a.storey}` : ""),
        `B: ${b.set ? b.set + " · " : ""}${b.ifcClassName} · ${b.name} · ` +
          `${b.globalId} · ${b.modelName}` + (b.storey ? ` · ${b.storey}` : ""),
        clash.note ? `${t("csv.note")}: ${clash.note}` : ""
      ].filter(Boolean).join("\n");

      const milestone = clash.test?.milestone?.id ?
        "Fita " + clash.test.milestone.id : null;
      const labels = [...new Set([milestone, a.short, b.short].filter(Boolean))]
        .map(label => `    <Labels>${xml(label)}</Labels>\n`).join("");

      const markup =
        '<?xml version="1.0" encoding="UTF-8"?>\n' +
        '<Markup xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">\n' +
        `  <Topic Guid="${topicGuid}" TopicType="Colisió" ` +
        `TopicStatus="${xml(BCF_STATUS[clash.status] || "Obert")}">\n` +
        `    <Title>${xml(title)}</Title>\n` +
        `    <Priority>Mitja</Priority>\n` +
        labels +
        `    <CreationDate>${now}</CreationDate>\n` +
        `    <CreationAuthor>Clash Detection C+A</CreationAuthor>\n` +
        `    <Description>${xml(description)}</Description>\n` +
        '  </Topic>\n' +
        `  <Viewpoints Guid="${viewpointGuid}">\n` +
        '    <Viewpoint>viewpoint.bcfv</Viewpoint>\n' +
        (view?.snapshot ? '    <Snapshot>snapshot.png</Snapshot>\n' : "") +
        '  </Viewpoints>\n' +
        '</Markup>\n';

      zip.add(`${topicGuid}/markup.bcf`, markup);
      zip.add(`${topicGuid}/viewpoint.bcfv`,
        viewpointXml(viewpointGuid, clash, view?.camera));
      if (view?.snapshot) zip.add(`${topicGuid}/snapshot.png`, view.snapshot);

      done++;
      onProgress(done, clashes.length);
    }
    return zip.toBlob("application/octet-stream");
  }

  static download(blob, filename)
  {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }

  static fileStamp()
  {
    const d = new Date();
    const pad = n => String(n).padStart(2, "0");
    return `${String(d.getFullYear()).substring(2)}${pad(d.getMonth() + 1)}` +
      `${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}`;
  }
}

function viewpointXml(guid, clash, camera)
{
  const guids = [clash.a?.globalId, clash.b?.globalId].filter(Boolean);
  const selection = guids.map(id =>
    `      <Component IfcGuid="${xml(id)}" />\n`).join("");
  const colorA = "FF" + ClashView.colorA.substring(1).toUpperCase();
  const colorB = "FF" + ClashView.colorB.substring(1).toUpperCase();

  let cameraXml = "";
  if (camera)
  {
    const vector = (tag, v) =>
      `    <${tag}>\n      <X>${num(v.x)}</X>\n      <Y>${num(v.y)}</Y>\n` +
      `      <Z>${num(v.z)}</Z>\n    </${tag}>\n`;

    const body = vector("CameraViewPoint", camera.position) +
      vector("CameraDirection", camera.direction) +
      vector("CameraUpVector", camera.up);

    cameraXml = camera.orthographic ?
      `  <OrthogonalCamera>\n${body}    <ViewToWorldScale>` +
        `${num(camera.scale)}</ViewToWorldScale>\n  </OrthogonalCamera>\n` :
      `  <PerspectiveCamera>\n${body}    <FieldOfView>` +
        `${num(camera.fov)}</FieldOfView>\n  </PerspectiveCamera>\n`;
  }

  return '<?xml version="1.0" encoding="UTF-8"?>\n' +
    `<VisualizationInfo Guid="${guid}" ` +
    'xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">\n' +
    '  <Components>\n' +
    `    <Selection>\n${selection}    </Selection>\n` +
    '    <Visibility DefaultVisibility="true" />\n' +
    '    <Coloring>\n' +
    (clash.a?.globalId ? `      <Color Color="${colorA}">\n` +
      `        <Component IfcGuid="${xml(clash.a.globalId)}" />\n` +
      '      </Color>\n' : "") +
    (clash.b?.globalId ? `      <Color Color="${colorB}">\n` +
      `        <Component IfcGuid="${xml(clash.b.globalId)}" />\n` +
      '      </Color>\n' : "") +
    '    </Coloring>\n' +
    '  </Components>\n' +
    cameraXml +
    '</VisualizationInfo>\n';
}

function elementInfo(element, set)
{
  const setName = set?.name || element?.set || "";
  const code = /^\d{2}(\.\d{2,3})*/.exec(setName);
  return {
    set : setName,
    short : code ? code[0] : (setName || element?.discipline || ""),
    code : element?.code || "",
    name : element?.name || "",
    ifcClassName : element?.ifcClassName || "",
    globalId : element?.globalId || "",
    discipline : element?.discipline || "",
    modelName : element?.modelName || "",
    storey : element?.storey || ""
  };
}

function toArray(point)
{
  return Array.isArray(point) ? point : [point.x, point.y, point.z];
}

function formatNumber(value)
{
  if (value === "" || value === null || value === undefined) return "";
  const number = Number(value);
  if (!isFinite(number)) return "";
  // decimal comma for the Excel of the office
  return (Math.round(number * 1000) / 1000).toString().replace(".", ",");
}

function csvCell(value)
{
  const text = String(value ?? "");
  return /[;"\r\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
}

function xml(text)
{
  return String(text ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;")
    .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function num(value)
{
  return Number.isFinite(value) ? String(Math.round(value * 1e6) / 1e6) : "0";
}

function uuid()
{
  if (window.crypto?.randomUUID) return window.crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, c =>
  {
    const r = Math.random() * 16 | 0;
    return (c === "x" ? r : (r & 0x3 | 0x8)).toString(16);
  });
}

export { ClashExport };
