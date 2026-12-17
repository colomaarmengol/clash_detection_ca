/*
 * Disciplines.js
 *
 * Disciplines of the clash tests and the rules that give one to every
 * element of the model:
 *
 *   1. the discipline assigned to its model (one IFC file per discipline,
 *      like a federated model), when the user has assigned one;
 *   2. otherwise, its IFC class (a wall or slab that is load bearing goes to
 *      the structure).
 *
 * @author Coloma+Armengol
 */

const DISCIPLINES = [
  { code : "ARQ", label : "clash|discipline.ARQ", color : "#d9a441" },
  { code : "EST", label : "clash|discipline.EST", color : "#3a9bea" },
  { code : "CLI", label : "clash|discipline.CLI", color : "#2bb3a3" },
  { code : "FON", label : "clash|discipline.FON", color : "#5b6ee1" },
  { code : "ELE", label : "clash|discipline.ELE", color : "#e2b93b" },
  { code : "INST", label : "clash|discipline.INST", color : "#9b6bd3" },
  { code : "ALT", label : "clash|discipline.ALT", color : "#9aa0a6" }
];

const MEP_CODES = ["CLI", "FON", "ELE", "INST"];

/* IFC classes (IFC2x3 and IFC4) by discipline */
const CLASS_RULES =
{
  EST : [
    "IfcBeam", "IfcBeamStandardCase", "IfcColumn", "IfcColumnStandardCase",
    "IfcFooting", "IfcPile", "IfcMember", "IfcMemberStandardCase",
    "IfcReinforcingBar", "IfcReinforcingMesh", "IfcTendon",
    "IfcTendonAnchor", "IfcStructuralItem", "IfcBearing", "IfcCaissonFoundation",
    "IfcDeepFoundation"
  ],
  ARQ : [
    "IfcWall", "IfcWallStandardCase", "IfcWallElementedCase",
    "IfcCurtainWall", "IfcDoor", "IfcDoorStandardCase", "IfcWindow",
    "IfcWindowStandardCase", "IfcCovering", "IfcRailing", "IfcStair",
    "IfcStairFlight", "IfcRamp", "IfcRampFlight", "IfcRoof", "IfcPlate",
    "IfcPlateStandardCase", "IfcSlab", "IfcSlabStandardCase",
    "IfcSlabElementedCase", "IfcFurnishingElement", "IfcFurniture",
    "IfcSystemFurnitureElement", "IfcChimney", "IfcShadingDevice",
    "IfcBuildingElementPart", "IfcSpace"
  ],
  CLI : [
    "IfcDuctSegment", "IfcDuctFitting", "IfcDuctSilencer", "IfcAirTerminal",
    "IfcAirTerminalBox", "IfcAirToAirHeatRecovery", "IfcDamper", "IfcFan",
    "IfcUnitaryEquipment", "IfcCoil", "IfcChiller", "IfcBoiler",
    "IfcCoolingTower", "IfcCondenser", "IfcEvaporator", "IfcHumidifier",
    "IfcSpaceHeater", "IfcFilter", "IfcHeatExchanger", "IfcEvaporativeCooler",
    "IfcBurner", "IfcEngine", "IfcMedicalDevice"
  ],
  FON : [
    "IfcPipeSegment", "IfcPipeFitting", "IfcValve", "IfcPump",
    "IfcSanitaryTerminal", "IfcWasteTerminal", "IfcTank",
    "IfcInterceptor", "IfcFireSuppressionTerminal", "IfcStackTerminal",
    "IfcFlowMeter"
  ],
  ELE : [
    "IfcCableCarrierSegment", "IfcCableCarrierFitting", "IfcCableSegment",
    "IfcCableFitting", "IfcLightFixture", "IfcLamp", "IfcOutlet",
    "IfcElectricDistributionBoard", "IfcSwitchingDevice",
    "IfcElectricAppliance", "IfcElectricGenerator", "IfcElectricMotor",
    "IfcJunctionBox", "IfcProtectiveDevice", "IfcTransformer",
    "IfcCommunicationsAppliance", "IfcAudioVisualAppliance", "IfcAlarm",
    "IfcSensor", "IfcActuator", "IfcController", "IfcUnitaryControlElement",
    "IfcSolarDevice", "IfcElectricFlowStorageDevice", "IfcMotorConnection"
  ],
  INST : [
    "IfcFlowSegment", "IfcFlowFitting", "IfcFlowTerminal",
    "IfcFlowController", "IfcFlowMovingDevice", "IfcFlowStorageDevice",
    "IfcFlowTreatmentDevice", "IfcEnergyConversionDevice",
    "IfcDistributionElement", "IfcDistributionFlowElement",
    "IfcDistributionControlElement", "IfcDistributionChamberElement"
  ]
};

const CLASS_MAP = new Map();
for (let [code, classes] of Object.entries(CLASS_RULES))
{
  for (let className of classes) CLASS_MAP.set(className, code);
}

/* walls and slabs that are load bearing belong to the structure */
const LOAD_BEARING_CLASSES = new Set([
  "IfcWall", "IfcWallStandardCase", "IfcWallElementedCase", "IfcSlab",
  "IfcSlabStandardCase", "IfcSlabElementedCase"
]);

/* fittings: a fitting and the segments it joins always overlap a little */
const FITTING_CLASSES = new Set([
  "IfcDuctFitting", "IfcPipeFitting", "IfcCableCarrierFitting",
  "IfcCableFitting", "IfcFlowFitting"
]);

const SEGMENT_CLASSES = new Set([
  "IfcDuctSegment", "IfcPipeSegment", "IfcCableCarrierSegment",
  "IfcCableSegment", "IfcFlowSegment"
]);

/* words of a model (file) name that tell its discipline */
const NAME_RULES = [
  [/(^|[^A-Z])(EST|STR|ESTR|STRUCT|ESTRUC)([^A-Z]|$)/i, "EST"],
  [/(^|[^A-Z])(ARQ|ARC|ARCH|ARQUI)([^A-Z]|$)/i, "ARQ"],
  [/(^|[^A-Z])(CLI|CLIM|HVAC|MEC|MECH|CLIMA|VENT)([^A-Z]|$)/i, "CLI"],
  [/(^|[^A-Z])(FON|FONT|SANEJ|SANIT|PLU|PLUMB|AIG|AGUA)([^A-Z]|$)/i, "FON"],
  [/(^|[^A-Z])(ELE|ELEC|ELEK|ENL|ILU)([^A-Z]|$)/i, "ELE"],
  [/(^|[^A-Z])(MEP|INST|INS|PCI)([^A-Z]|$)/i, "INST"]
];

class Disciplines
{
  static get list()
  {
    return DISCIPLINES;
  }

  static get codes()
  {
    return DISCIPLINES.map(discipline => discipline.code);
  }

  static get mepCodes()
  {
    return MEP_CODES;
  }

  static get(code)
  {
    return DISCIPLINES.find(discipline => discipline.code === code) ||
      DISCIPLINES[DISCIPLINES.length - 1];
  }

  static getColor(code)
  {
    return this.get(code).color;
  }

  /**
   * @param {string} name - name of the model (IFC file)
   * @returns {string|null} the discipline told by the name, if any
   */
  static guessFromName(name)
  {
    if (!name) return null;
    const codes = new Set();
    for (let [regex, code] of NAME_RULES)
    {
      if (regex.test(name)) codes.add(code);
    }
    // a model of several disciplines (ARQ_EST): by the class of each element
    return codes.size === 1 ? [...codes][0] : null;
  }

  /**
   * @param {THREE.Object3D} object - an IFC product
   * @returns {string} the discipline of the object by its IFC class
   */
  static fromClass(object)
  {
    const className = object.userData.IFC?.ifcClassName;
    if (!className) return "ALT";

    if (LOAD_BEARING_CLASSES.has(className) && this.isLoadBearing(object))
    {
      return "EST";
    }
    return CLASS_MAP.get(className) || "ALT";
  }

  /* LoadBearing of the common property set (Pset_WallCommon...) */
  static isLoadBearing(object)
  {
    const userData = object.userData;
    for (let key in userData)
    {
      if (!key.endsWith("Common")) continue;
      const pset = userData[key];
      if (pset && typeof pset === "object")
      {
        const value = pset.LoadBearing;
        if (value === true || value === "T" || value === ".T." ||
            value === "true" || value === "TRUE")
        {
          return true;
        }
      }
    }
    return false;
  }

  /* "B" building (ARQ, EST), "M" MEP, null other */
  static getFamily(code)
  {
    if (code === "ARQ" || code === "EST") return "B";
    if (MEP_CODES.includes(code)) return "M";
    return null;
  }

  /**
   * Discipline of an element of a model with an assigned discipline. The
   * elements of the other family (the walls and slabs copied in a MEP
   * model, the lights of an architecture model) are reference elements
   * (REF): they are not checked, so they do not repeat the clashes of their
   * own model.
   *
   * @returns {string} the discipline or "REF"
   */
  static fromModel(object, modelDiscipline)
  {
    const byClass = this.fromClass(object);
    const modelFamily = this.getFamily(modelDiscipline);
    const classFamily = this.getFamily(byClass);
    if (modelFamily && classFamily && modelFamily !== classFamily)
    {
      return "REF";
    }
    return modelDiscipline;
  }

  static isFitting(className)
  {
    return FITTING_CLASSES.has(className);
  }

  static isSegment(className)
  {
    return SEGMENT_CLASSES.has(className);
  }

  /* network of a segment or fitting: duct, pipe, cable carrier, cable */
  static getNetwork(className)
  {
    const match = /^Ifc(Duct|Pipe|CableCarrier|Cable|Flow)(Segment|Fitting)/
      .exec(className || "");
    return match ? match[1] : null;
  }
}

export { Disciplines };
