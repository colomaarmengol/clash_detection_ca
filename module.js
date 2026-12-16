/**
 * clash_detection_ca module
 *
 * Clash detection between disciplines for BIMROCKET (C+A). External module:
 * add the URL of this folder in Setup → Modules, or with the "modules"
 * parameter of app.html.
 *
 * It works with the core modules only, and it also takes part in the
 * interface of the UPC module when it is active (Tools of the left rail).
 *
 * @author Coloma+Armengol
 */

import { ClashDetectionTool } from "./tools/ClashDetectionTool.js";

import { BundleManager } from "platform/i18n/BundleManager.js";
import { IconManager } from "platform/ui/IconManager.js";
import { CSSManager } from "platform/ui/CSSManager.js";
import { I18N } from "platform/i18n/I18N.js";
import { Controls } from "platform/ui/Controls.js";

export function activate(application)
{
  BundleManager.setBundle("clash", "./i18n/clash", import.meta);
  IconManager.setSprite("clash", "./assets/icons/clash.svg", import.meta);
  CSSManager.setCSS("clash-detection", "./assets/css/clash-detection.css",
    import.meta);

  const clashTool = new ClashDetectionTool(application);

  // Analysis menu (or a menu of its own if there is no Analysis menu)
  const menuBar = application.menuBar;
  if (menuBar)
  {
    const analysisMenu = menuBar.getMenu("analysis|menu.analysis");
    if (analysisMenu) analysisMenu.addMenuItem(clashTool);
  }

  // toolbar of the core
  const toolBar = application.toolBar;
  if (toolBar)
  {
    toolBar.addToolButton(clashTool);
  }

  // Tools of the UPC rail, when the UPC module is active
  addToUPCTools(application, clashTool);
}

/*
 * Adds the tool to the Tools popover of the UPC rail, like the entries the
 * UPC sidebar creates (UPCSidebar.addToolEntry). The UPC module (priority
 * 100) is activated before this one (110), so its rail already exists.
 */
function addToUPCTools(application, tool)
{
  const sidebar = document.querySelector("nav.upc_sidebar");
  if (!sidebar) return;

  const toolsButton = sidebar.querySelector('button[name="tools"]');
  const list = [...document.querySelectorAll(
    ".upc_sidebar_popover_wide .upc_sidebar_popover_list")][0];
  if (!list || list.querySelector(".clash_upc_entry")) return;

  const entry = document.createElement("button");
  entry.type = "button";
  entry.className = "upc_sidebar_popover_entry clash_upc_entry";
  entry.setAttribute("role", "menuitem");
  I18N.set(entry, "title", tool.help);

  const tile = document.createElement("span");
  tile.className = "upc_sidebar_popover_tile";
  Controls.addIcon(tile, tool.getIconName(), "upc_sidebar_popover_icon");
  entry.appendChild(tile);

  const label = document.createElement("span");
  label.className = "upc_sidebar_popover_label";
  I18N.set(label, "textContent", tool.getLabel());
  entry.appendChild(label);

  entry.addEventListener("click", () =>
  {
    // the rail button closes its open popover
    toolsButton?.click();
    tool.perform();
  });

  list.appendChild(entry);
}
