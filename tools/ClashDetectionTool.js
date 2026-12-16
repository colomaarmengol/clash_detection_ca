/*
 * ClashDetectionTool.js
 *
 * Tool that opens and closes the Clash detection panel.
 *
 * @author Coloma+Armengol
 */

import { Tool } from "platform/ui/Tool.js";
import { ClashPanel } from "../ui/ClashPanel.js";

class ClashDetectionTool extends Tool
{
  constructor(application, options)
  {
    super(application);
    this.name = "clash_detection_ca";
    this.label = "clash|tool.clash_detection.label";
    this.help = "clash|tool.clash_detection.help";
    this.className = "clash_detection_ca";
    this.iconName = "clash|clash";
    this.setOptions(options);
    application.addTool(this);
    this.immediate = true;

    this.panel = new ClashPanel(application, this);

    this.panel.onClose = () =>
    {
      this.panel.visible = false;
    };
  }

  execute()
  {
    if (this.panel.visible)
    {
      this.panel.visible = false;
    }
    else
    {
      this.panel.visible = true;
      this.panel.minimized = false;
    }
  }
}

export { ClashDetectionTool };
