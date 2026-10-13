// Every hand-authored room, in definition order (World.rooms insertion
// order follows this list). buildRooms() decides which ones are on the path.
import * as queensChamber from './queensChamber.js';
import * as honeyStores from './honeyStores.js';
import * as broodChamber from './broodChamber.js';
import * as hiveEntrance from './hiveEntrance.js';
import * as deepComb from './deepComb.js';
import * as ancientHive from './ancientHive.js';
import * as skyTunnel from './skyTunnel.js';
import * as royalGardens from './royalGardens.js';
import * as outerTunnel from './outerTunnel.js';
import * as waspNest from './waspNest.js';
import * as pollenVaults from './pollenVaults.js';
import * as larvaPits from './larvaPits.js';
import * as crystalCombs from './crystalCombs.js';
import * as forgottenBrood from './forgottenBrood.js';
import * as underdeep from './underdeep.js';
import * as abandonedComb from './abandonedComb.js';
import * as floodedCell from './floodedCell.js';
import * as throneApproach from './throneApproach.js';

export const ROOMS = [
  // EXISTING ROOMS — each at least 2x larger than before
  queensChamber,
  honeyStores,
  broodChamber,
  hiveEntrance,
  deepComb,
  // 10 NEW ROOMS — extending the hive in all directions
  ancientHive,
  skyTunnel,
  royalGardens,
  outerTunnel,
  waspNest,
  pollenVaults,
  larvaPits,
  crystalCombs,
  forgottenBrood,
  underdeep,
  abandonedComb,
  floodedCell,
  throneApproach,
];
