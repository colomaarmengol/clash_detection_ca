/*
 * ClashToolPanel.js
 *
 * Panel of a tool docked on the left side with all the available height,
 * like the panels of the UPC tools (UPCToolPanel + PanelDocking), so that
 * both modules can be merged.
 *
 * @author Coloma+Armengol
 */

import { Panel } from "platform/ui/panel/Panel.js";

class ClashToolPanel extends Panel
{
  constructor(application, tool)
  {
    super(application);
    this.id = tool.name;
    this.title = tool.label;
    this.iconName = tool.getIconName();
    this.tool = tool;
    this.position = "left";
    this.minimumHeight = 260;
    // read by the UPC toolbar: its height does not follow its content
    this.fitContent = false;

    application.panelManager.addPanel(this);
  }

  get visible()
  {
    return super.visible;
  }

  set visible(visible)
  {
    const opening = visible && !this.activated;
    if (opening) this.position = "left";
    super.visible = visible;
    if (opening) this.expandHeight();
  }

  get activated()
  {
    return super.activated;
  }

  set activated(activated)
  {
    const opening = activated && !this.activated;
    if (opening) this.position = "left";
    super.activated = activated;
    if (opening) this.expandHeight();
  }

  /* all the height of the left column */
  expandHeight()
  {
    const panelManager = this.panelManager;
    if (!panelManager) return;
    this.position = "left";
    this.height = panelManager.container.clientHeight;
    panelManager.updateLayout();
  }
}

export { ClashToolPanel };
