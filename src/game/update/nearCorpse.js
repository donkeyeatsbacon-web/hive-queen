import { BreedMenu } from '../../swarm/breedMenu.js';

export function findNearCorpse(game, q) {
  // A nearby usable corpse claims the Space press (inject beats sting/harvest)
  let nearCorpse=null;
  if(!BreedMenu.active){
    for(const co of game.corpses){
      if(!co.alive||!co.interactable||co.draining||co.breeding)continue;
      if(Math.hypot((q.x+7)-(co.x+8),(q.y+7)-(co.y+8))<30){nearCorpse=co;break}
    }
  }
  return nearCorpse;
}
