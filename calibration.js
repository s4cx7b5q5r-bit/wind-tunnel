/* From flat slices to a whole car. AERO: what the default car should make (coefficient x area in square metres; f = front wing, fl = floor, r = rear wing, ...d = its drag).
   BASE: what the default car's slices measure at each detail level, in force per metre of width, from long offline runs. Every setup is scaled in plain proportion between the two.
   flat...: both wings with their flaps lying flat, from one run of the default car. */
const AERO = { f: 0.75, fl: 1.35, r: 0.9, fd: 0.22, fld: 0.106, rd: 0.17, body: 0.4, flatF: 0.432, flatR: 0.538, flatDrag: 0.108 };
const BASE = { 48: { f: 0.647, fl: 4.247, r: 1.478, fd: 0.211, fld: 0.312, rd: 0.288 }, 64: { f: 0.679, fl: 4.429, r: 1.619, fd: 0.201, fld: 0.313, rd: 0.307 }, 80: { f: 0.712, fl: 4.4, r: 1.642, fd: 0.195, fld: 0.301, rd: 0.325 } };
if (typeof module !== 'undefined') module.exports = { AERO, BASE };
