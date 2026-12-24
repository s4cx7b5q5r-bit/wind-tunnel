/* What the default car measures at each detail level (force per metre of width), from long offline runs. The page scales from these.
   f, r = front and rear wing downforce; fd, rd = their drag; fl = floor suction. */
const BASE = { 80: { f: 0.582, r: 1.095, fd: 0.193, rd: 0.245, fl: 1.25 }, 96: { f: 0.679, r: 1.204, fd: 0.196, rd: 0.237, fl: 1.03 }, 128: { f: 0.722, r: 1.111, fd: 0.192, rd: 0.252, fl: 0.86 } };
