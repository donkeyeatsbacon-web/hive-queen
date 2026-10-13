// ======================== PHEROMONE STANCES ========================
// Tab cycles the swarm's posture. Nurses ignore stances entirely.
export const STANCES = {
  defend:  {label:'DEFEND',  desc:'the swarm shields the queen',            orbitMul:0.8,  rangeMul:1},
  hunt:    {label:'HUNT',    desc:'the swarm ranges far and strikes first', orbitMul:1.15, rangeMul:2.5},
  harvest: {label:'HARVEST', desc:'the swarm gathers what it can',          orbitMul:1,    rangeMul:0.5, gather:true}
};
