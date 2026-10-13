// ======================== CONSTANTS ========================
export const C = {
  TILE: 16, ROOM_W: 22, ROOM_H: 15,
  get VIEW_W() { return this.ROOM_W * this.TILE },
  get VIEW_H() { return this.ROOM_H * this.TILE },
  MOVE_SPEED: 2.2, FRICTION: 0.82,
  INVINCIBLE_TIME: 50, KNOCKBACK: 3.5,
  DRONE_CAP: 100,
  OVERFLOW_BUFF: 2,      // each drone bred past the cap doubles a living drone of its caste
  OVERFLOW_BUFF_MAX: 8,  // a single drone can absorb at most this many-fold (3 doublings)
  COLORS: {
    queen: '#ddaa00', queenLight: '#ffee44', queenDark: '#aa7700',
    hive: '#8a6a20', hiveDark: '#5a4010', hiveLight: '#c09a30',
    honey: '#ffcc44', honeyDark: '#cc9922',
    invader: '#cc3333', invaderDark: '#882222',
    drone: '#eebb33', droneDark: '#aa8822',
    wax: '#d4b870', waxDark: '#a08840',
    bg: '#1a1408', bgLight: '#2a200e'
  }
};
