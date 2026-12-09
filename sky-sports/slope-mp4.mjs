// ISO base media file with one contiguous chunk per track. Both encoders use
// a fixed clock; baseline AVC in realtime mode produces samples in display order.
const data=(...values)=>Uint8Array.from(values);
const zeros=n=>new Uint8Array(n);
const str=s=>Uint8Array.from(s,c=>c.charCodeAt(0));
const u16=n=>data(n>>>8,n);
const u32=n=>data(n>>>24,n>>>16,n>>>8,n);
function join(...parts){
  const out=new Uint8Array(parts.reduce((sum,p)=>sum+p.length,0));
  let offset=0;
  for(const part of parts){out.set(part,offset);offset+=part.length;}
  return out;
}
const box=(name,...parts)=>join(u32(8+parts.reduce((n,p)=>n+p.length,0)),str(name),...parts);
const full=(name,flags,...parts)=>box(name,u32(flags),...parts);
const matrix=join(u32(65536),u32(0),u32(0),u32(0),u32(65536),u32(0),u32(0),u32(0),u32(0x40000000));
const desc=(tag,payload)=>join(data(tag,payload.length),payload);
function description(track){
  const common=join(zeros(6),u16(1));
  if(track.video)return box('avc1',common,zeros(16),u16(track.width),u16(track.height),
    u32(0x00480000),u32(0x00480000),u32(0),u16(1),zeros(32),u16(24),u16(65535),box('avcC',track.config));
  const decoder=desc(4,join(data(0x40,0x15,0,0,0),u32(96000),u32(96000),desc(5,track.config)));
  const es=desc(3,join(u16(2),data(0),decoder,desc(6,data(2))));
  return box('mp4a',common,zeros(8),u16(1),u16(16),u32(0),u32(track.scale*65536),full('esds',0,es));
}
function buildTrack(track,index,offset,movieDuration){
  const {samples,scale,delta,video,width=0,height=0}=track, count=samples.length;
  const trackHeader=full('tkhd',7,u32(0),u32(0),u32(index),u32(0),u32(movieDuration),
    zeros(8),u16(0),u16(0),u16(video?0:256),u16(0),matrix,u32(width*65536),u32(height*65536));
  const mediaHeader=full('mdhd',0,u32(0),u32(0),u32(scale),u32(count*delta),u16(0x55c4),u16(0));
  const handler=full('hdlr',0,u32(0),str(video?'vide':'soun'),zeros(12),str(video?'Video':'Audio'),data(0));
  const visual=video?full('vmhd',1,zeros(8)):full('smhd',0,u32(0));
  const references=box('dinf',full('dref',0,u32(1),full('url ',1)));
  const entries=[full('stsd',0,u32(1),description(track)),full('stts',0,u32(1),u32(count),u32(delta)),
    full('stsc',0,u32(1),u32(1),u32(count),u32(1)),
    full('stsz',0,u32(0),u32(count),...samples.map(s=>u32(s.bytes.length))),full('stco',0,u32(1),u32(offset))];
  if(video){
    const keys=samples.flatMap((s,i)=>s.key?[u32(i+1)]:[]);
    entries.push(full('stss',0,u32(keys.length),...keys));
  }
  return box('trak',trackHeader,box('mdia',mediaHeader,handler,box('minf',visual,references,box('stbl',...entries))));
}
function makeMovie(video,audio){
  const tracks=[video,audio], duration=Math.round(video.samples.length*1000/video.scale);
  const ftyp=box('ftyp',str('isom'),u32(512),str('isomiso2avc1mp41'));
  const header=full('mvhd',0,u32(0),u32(0),u32(1000),u32(duration),u32(65536),u16(256),zeros(10),matrix,zeros(24),u32(3));
  const sizes=tracks.map(t=>t.samples.reduce((n,s)=>n+s.bytes.length,0));
  const moov=first=>box('moov',header,...tracks.map((t,i)=>buildTrack(t,i+1,first+(i?sizes[0]:0),duration)));
  const metadata=moov(ftyp.length+moov(0).length+8);
  return new Blob([ftyp,metadata,u32(sizes[0]+sizes[1]+8),str('mdat'),
    ...tracks.flatMap(t=>t.samples.map(s=>s.bytes))],{type:'video/mp4'});
}

export async function createFixedMovie({portrait,seconds,sound,landings,paint}){
  const width=portrait?720:1280,height=portrait?1280:720,fps=24,rate=48000;
  const vcfg={codec:'avc1.42001f',width,height,framerate:fps,bitrate:3600000,latencyMode:'realtime',avc:{format:'avc'}};
  const acfg={codec:'mp4a.40.2',sampleRate:rate,numberOfChannels:1,bitrate:96000};
  if(!globalThis.VideoEncoder || !globalThis.AudioEncoder || !globalThis.OfflineAudioContext ||
    !(await VideoEncoder.isConfigSupported(vcfg)).supported || !(await AudioEncoder.isConfigSupported(acfg)).supported)return null;
  const video={video:true,width,height,scale:fps,delta:1,samples:[]};
  const audio={scale:rate,delta:1024,samples:[],config:data(0x11,0x88)};
  let error,closed=false,frames=0;
  const count=Math.max(1,Math.ceil(seconds*fps));
  const store=track=>(chunk,metadata)=>{
    if(closed)return;
    if(metadata?.decoderConfig?.description)track.config=new Uint8Array(metadata.decoderConfig.description).slice();
    const bytes=new Uint8Array(chunk.byteLength);chunk.copyTo(bytes);
    track.samples.push({bytes,key:chunk.type==='key',timestamp:chunk.timestamp});
  };
  const problem=e=>{error=e;};
  const ve=new VideoEncoder({output:store(video),error:problem}),ae=new AudioEncoder({output:store(audio),error:problem});
  const target=document.createElement('canvas');target.width=width;target.height=height;
  const ctx=target.getContext('2d',{alpha:false});
  function close(){closed=true;if(ve.state!=='closed')ve.close();if(ae.state!=='closed')ae.close();}
  try{ve.configure(vcfg);ae.configure(acfg);}catch{close();return null;}
  return {
    get ready(){if(error)throw error;return ve.encodeQueueSize<6;},
    get time(){return frames/fps;},
    get done(){return frames>=count;},
    frame(canvas){
      ctx.drawImage(canvas,0,0,width,height);paint(ctx,width,height);
      const ts=Math.round(frames*1e6/fps),dur=Math.round((frames+1)*1e6/fps)-ts;
      const frame=new VideoFrame(target,{timestamp:ts,duration:dur});
      try{ve.encode(frame,{keyFrame:frames%(fps*2)===0});}finally{frame.close();}
      frames++;
    },
    async finish(){
      try{
        const samples=await sound.mix(landings,count/fps,rate);
        if(closed)return null;
        for(let at=0;at<samples.length;at+=1024){
          const slice=new Float32Array(1024);slice.set(samples.subarray(at,at+1024));
          const chunk=new AudioData({format:'f32',sampleRate:rate,numberOfFrames:1024,numberOfChannels:1,
            timestamp:Math.round(at*1e6/rate),data:slice});
          try{ae.encode(chunk);}finally{chunk.close();}
          while(!closed && !error && ae.encodeQueueSize>=32)await new Promise(resolve=>setTimeout(resolve,0));
          if(error)throw error;
          if(closed)return null;
        }
        await Promise.all([ve.flush(),ae.flush()]);
        if(error || !video.config || !audio.samples.length || video.samples.length!==count)throw error||Error('Incomplete movie');
        if(video.samples.some((s,i)=>i && s.timestamp<=video.samples[i-1].timestamp))throw Error('Unexpected frame order');
        return makeMovie(video,audio);
      }finally{close();}
    },cancel:close
  };
}
