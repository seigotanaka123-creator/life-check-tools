export function rockTop(rock,x,z) {
  const alongZ=rock.axis==='z';
  const distance=alongZ?z-rock.z0:x-rock.x0;
  const run=alongZ?rock.z1-rock.z0:rock.x1-rock.x0;
  const fraction=Math.max(0,Math.min(1,distance/run));
  return rock.start+fraction*(rock.end-rock.start);
}

export function rockCrossSection(rock,x,z,radius=0) {
  if(x+radius<=rock.x0||x-radius>=rock.x1||z+radius<=rock.z0||z-radius>=rock.z1)return undefined;
  const offset=rock.end>=rock.start?radius:-radius;
  return rock.axis==='z'?rockTop(rock,x,z+offset):rockTop(rock,x+offset,z);
}

export function rockBlocks(workFloor,x,y,z,radius=0,halfHeight=0) {
  return workFloor.some(rock=>y+halfHeight>rock.bottom
    && y-halfHeight<rockCrossSection(rock,x,z,radius)-.00001);
}
