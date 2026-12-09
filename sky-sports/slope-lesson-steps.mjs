// A step is one short, repeatable demonstration. Times are fractions of that step.
const step=(title,motion,buttons,how,effect)=>({title,motion,buttons,how,effect});
const button=(key,label,...windows)=>({key,label,windows});
const forward=()=>button('W','加速',[.10,.81]);
const tucked=()=>button('K','かがむ',[.12,.79]);
const grab=(key)=>button(key,key==='I'?'右手グラブ':'左手グラブ',[.29,.64]);
export const lessons={
  launch:[
    step('助走をつける','push',[forward()],
      '前に入力して加速し、滑り出したら指を離します。',
      '板をこいで助走をつけます。指を離しても勢いが残るので、そのまま坂へ滑り込めます。'),
    step('坂の手前で曲がる','steer',[forward(),button('D','右ターン',[.32,.67])],
      '加速しながら右に入力し、狙った向きで右の入力を離します。',
      '板の進む向きが変わり、ジャンプ台のどこから坂に入るかを狙えます。'),
    step('自分で踏み切る','jump',[button('J','跳ぶ',[.21,.31])],
      '坂を上がって、飛びたい位置で「跳ぶ」を１回押します。',
      '自分で踏み切るタイミングを決められます。助走の勢いは空中でも続きます。')
  ],
  tuck:[
    step('腰を落とす','crouch',[tucked()],
      '助走中に「かがむ」を長押しし、腰が下がる様子を見てください。',
      '地上では滑る抵抗が小さくなり、助走の速さを保ちやすくなります。空中では、かがんだまま回ると回転の後半まで勢いが残ります。'),
    step('横に半回転を足す','extendYaw',[button('D','右回転',[.24,.38]),button('K','横回転＋180°',[.12,.40],[.54,.78])],
      '空中でかがんで横に回り始めたら、「かがむ」を一度離して押し直します。',
      '着地まで余裕があると、同じ向きにあと半回転（180°）できます。'),
    step('前回転をもう１回','extendFlip',[button('W','前を保つ',[.24,.77]),button('K','前回転＋1回',[.12,.40],[.54,.79])],
      '３台目で前回転に入ります。前への入力を保ったまま、「かがむ」だけを離して押し直します。',
      '高さと残りの滞空時間が足りれば、前回転をもう１回つなげられます。')
  ],
  rotations:[
    step('左に半回転','left',[button('A','左回転',[.24,.44])],
      '踏み切ったあと、左に入力して指を離します。',
      '左向きに半回転すると、飛ぶ前とは板の前後が入れ替わります。指を離しても回転は続きます。'),
    step('右に半回転','right',[button('D','右回転',[.24,.44])],
      '踏み切ったあと、右に入力して指を離します。',
      '右向きに半回転すると、飛ぶ前とは板の前後が入れ替わります。指を離しても回転は続きます。'),
    step('３台目で前回転','front',[tucked(),button('W','前回転',[.24,.43])],
      '３台目で高く飛び、かがんだまま前に入力します。',
      '頭が板の先の方へ回り込みます。１回転すると板の底が再び雲を向きます。'),
    step('３台目で後ろ回転','back',[tucked(),button('S','後ろ回転',[.24,.43])],
      '３台目で高く飛び、かがんだまま後ろに入力します。',
      '頭が板の後ろの方へ回り込みます。１回転すると板の底が再び雲を向きます。'),
    step('横と縦を重ねる','compound',[tucked(),button('D','右回転',[.24,.45]),button('W','前回転',[.24,.45])],
      '高く踏み切り、かがんだまま前と右を一緒に入力します。',
      '板を横に回しながら体が前にも回ります。さらに空中で板をつかむと、グラブを重ねた大技を狙えます。')
  ],
  grabs:[
    step('右手でつかむ・放す','grabRight',[grab('I')],
      '空中で「右手グラブ」を長押しし、着地する前に離します。',
      '右手で板の後ろ寄りをつかむ小技です。回転に重ねることもできます。'),
    step('左手でつかむ・放す','grabLeft',[grab('O')],
      '空中で「左手グラブ」を長押しし、着地する前に離します。',
      '左手で板の先寄りをつかむ小技です。回転に重ねることもできます。')
  ],
  shifty:[step('板をひねる・戻す','shifty',[button('L','シフティ',[.29,.39])],
      '空中で両手が空いているときに「シフティ」を１回押します。',
      '胸の向きを残して板を横にひねり、元へ戻す小技です。板をひねった動きが技の得点に入ります。')],
  landing:[
    step('体を開いて着地','open',[button('D','右回転',[.24,.37]),button('K','かがむ',[.14,.51])],
      'かがんで横回転に入り、着地に近づいたら「かがむ」を離します。',
      '体が開くと回転の後半の勢いが弱まり、回りすぎを抑えて板を斜面に合わせやすくなります。'),
    step('板の先を上げる','nose',[button('K','かがむ',[.14,.57]),button('W','前回転',[.24,.39]),button('O','左手グラブ',[.62,.79])],
      '前回転して下りてくる途中、板が水平に近づいたら「左手グラブ」を長押しします。',
      '板の先が少し持ち上がります。先端から雲に刺さりそうなときに、板の底で着地するための微調整ができます。'),
    step('板の後ろを上げる','tail',[button('K','かがむ',[.14,.57]),button('S','後ろ回転',[.24,.39]),button('I','右手グラブ',[.62,.79])],
      '後ろ回転して下りてくる途中、板が水平に近づいたら「右手グラブ」を長押しします。',
      '板の後ろが少し持ち上がります。後端から雲に刺さりそうなときに、板の底で着地するための微調整ができます。')
  ],
  scoring:[
    step('グラブは技の点','credit',[grab('I')],
      '空中で「右手グラブ」を押し、板をつかんでから手を放します。',
      '板をつかんだ動きはセハルネの技の得点に入ります。タイミング点は、二人が回り始めた時刻の差で決まります。'),
    step('回り始めを合わせる','sync',[button('D','右回転',[.32,.46])],
      '左にいる相棒が腰を落とすのを見て構え、相棒が回り始める瞬間に合わせて横回転に入ります。',
      '二人が回り始めた時刻が近いほどタイミング点が高くなります。この見本の開始差は0.24秒です。')
  ]
};
const smooth=(t,a,b)=>{const p=Math.max(0,Math.min(1,(t-a)/(b-a)));return p*p*(3-2*p);};
const pulse=(t,a,b,c,d)=>smooth(t,a,b)*(1-smooth(t,c,d));
const circle=Math.PI*2;
export const stepSeconds=4.8;

export function lessonFrame(step,t){
  const m=step.motion, buttons=step.buttons.map(b=>{
    const win=b.windows.find(([start,end])=>t>=start&&t<end);
    return {...b,down:!!win,held:win?Math.min(1,(t-win[0])/.2):0};
  });
  const r={height:0,z:0,x:0,crouch:0,heading:0,yaw:0,flip:0,trim:0,grip:0,side:1,twist:0,kick:10};
  const mate={...r};
  const ground=['push','steer','crouch'].includes(m);
  if(ground){
    if(m==='crouch'){r.crouch=pulse(t,.12,.24,.79,.91);r.z=2.4-4.8*t;}
    else {const travel=smooth(t,.10,.95);r.z=2.6-5.2*travel;r.kick=(t-.10)*stepSeconds;
      if(m==='steer'){r.heading=.55*smooth(t,.32,.67);r.x=1.6*smooth(t,.35,.96);}

    }
  }else{
    const flight=Math.max(0,Math.min(1,(t-.22)/.60));
    r.height=4*flight*(1-flight)*3.1;
    r.z=1.2-2.4*smooth(t,.12,.95);
    const turned=smooth(t,.24,.78);
    const k=step.buttons.find(b=>b.key==='K');
    if(k)r.crouch=Math.max(...k.windows.map(([a,b])=>pulse(t,a,a+.075,b,b+.09)));

    if(['right','left','front','back','compound'].includes(m)){
      if(['right','left','compound'].includes(m))r.yaw=(m==='left'?1:-1)*(m==='compound'?circle:Math.PI)*turned;
      if(['front','back','compound'].includes(m))r.flip=(m==='back'?1:-1)*circle*turned;

    }
    if(m==='extendYaw'||m==='extendFlip'){
      const angle=circle*smooth(t,.24,.64)+
        circle*(m==='extendFlip'?1:0.5)*smooth(t,.54,.81);
      if(m==='extendYaw')r.yaw=-angle;else r.flip=-angle;

    }
    if(['grabRight','grabLeft','credit'].includes(m)){
      r.side=m==='grabLeft'?-1:1;r.grip=pulse(t,.29,.43,.64,.76);

    }
    if(m==='shifty'){
      r.twist=pulse(t,.29,.42,.48,.67);

    }
    if(['open','nose','tail'].includes(m)){
      if(m==='open')r.yaw=-Math.PI*(.82*smooth(t,.24,.56)+.18*smooth(t,.51,.80));
      else{const tail=m==='tail';r.side=tail?1:-1;r.grip=pulse(t,.62,.70,.79,.85);
        r.flip=(tail?1:-1)*circle*turned;
        r.trim=(tail?-1:1)*.25*pulse(t,.62,.72,.78,.84);}

    }
    if(m==='sync'){
      Object.assign(mate,r);mate.x=-2.8;r.x=2.8;mate.yaw=-Math.PI*smooth(t,.27,.72);r.yaw=-Math.PI*smooth(t,.32,.77);

    }
  }
  return {r,mate,buttons,pair:m==='sync',ground};
}

