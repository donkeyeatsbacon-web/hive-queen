// ======================== DRONE STATS ========================
export const DroneStats = {
  droneHp: 1,      // drone hit points multiplier
  droneAtk: 1,     // drone damage multiplier
  droneDef: 1,     // drone damage reduction
  droneSpd: 1,     // drone movement speed
  queenAtk: 1,     // queen stinger damage multiplier
  queenDef: 1,     // queen damage reduction
  count: 1.2,      // breeding yield multiplier
  reset() { this.droneHp=1;this.droneAtk=1;this.droneDef=1;this.droneSpd=1;this.queenAtk=1;this.queenDef=1;this.count=1.2; }
};
