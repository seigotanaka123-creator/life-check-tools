// Retain the caller-facing API while using the same model as the home and catalogue.
export function buildEarlyMonsterCharacter360(THREE,Characters,id,options={}){
 return Characters.buildEarlyMonsterCharacter360(id,options);
}

export function buildAnyMonsterCharacter360(THREE,Characters,id,options={}){
 const entry=Characters.MonsterNames.get(id);
 if(!entry)throw Error('Unknown monster ID: '+id);
 let model;
 if(entry.stage==='満開期')model=Characters.buildMatureStarCharacter360(entry.id,options);
 else if(entry.stage==='開花期')model=Characters.buildFloweringHeroCharacter360(entry.id,options);
 else model=buildEarlyMonsterCharacter360(THREE,Characters,entry.id,options);
 model.userData.characterId=entry.id;
 model.userData.characterName=entry.name;
 model.userData.growthStage=entry.stage;
 return model;
}
