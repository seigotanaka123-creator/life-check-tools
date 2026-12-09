import * as THREE from './three.module.min.js';
import * as Characters from './imasora-character-360.js';
import {buildAnyMonsterCharacter360} from './imasora-character-early-360.mjs';

const playerFallback='white-michi-road-saber-ren';
// The IDs and colors are the home screen's existing companion settings.
const hand={standard:'#58bf72',leaf:'#6fcf7f',sky:'#6eb6ff',light:'#f0d37a',flower:'#e68a9b'};
const foot={standard:'#8b5a34',soil:'#7a5131',stone:'#71808e',navy:'#405a84',moss:'#5f7a43'};

export function buildSkyRacePlayer(save){
 if(save===undefined){
  try{save=JSON.parse(localStorage.getItem('lifeQuestWalkV1'));}catch{}
 }
 const entry=Characters.MonsterNames.get(Characters.MonsterNames.currentId(save?.monster));
 if(!entry)return Characters.buildMatureStarCharacter360(playerFallback);
 const colors=save.companionColors;
 const handColor=Object.hasOwn(hand,colors?.hand)?hand[colors.hand]:hand.standard;
 const footColor=Object.hasOwn(foot,colors?.foot)?foot[colors.foot]:foot.standard;
 return buildAnyMonsterCharacter360(THREE,Characters,entry.id,{handColor,footColor});
}
