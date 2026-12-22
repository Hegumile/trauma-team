// Short mono effects. Each strike has its own resonances and fresh filtered noise.
export const sampleRate = 24000;
const tau = Math.PI * 2;
const vary = () => .94 + Math.random() * .12;

export function medicalSound(event, {key, critical, urgent, firing, alarm, cycle = 0} = {}) {
  const data = new Float32Array(sampleRate * (event === "beat" ? .48 : 1.6));
  let end = 0;
  function layer(start, length, volume, attack, decay, wave) {
    const offset = Math.round(start * sampleRate);
    const count = Math.min(data.length-offset, Math.round(length*sampleRate));
    for (let i=0; i<count; i++) {
      const t = i/sampleRate;
      const envelope = Math.min(1,t/attack,(length-t)/.012) * Math.exp(-decay*t/length);
      data[offset+i] += volume * envelope * wave(t,t/length);
    }
    end = Math.max(end,offset+count);
  }
  function tone(start,length,hz,to,volume,decay=0,attack=.004) {
    layer(start,length,volume,attack,decay,(t,p)=>Math.sin(tau*t*(hz+(to-hz)*p/2)));
  }
  function air(start,length,low,high,volume,decay=2,attack=.003) {
    let a=0,b=0;
    const fast=1-Math.exp(-tau*high/sampleRate), slow=1-Math.exp(-tau*low/sampleRate);
    layer(start,length,volume,attack,decay,()=>{
      const noise=Math.random()*2-1;
      a+=fast*(noise-a);
      b+=slow*(noise-b);
      return a-b;
    });
  }
  function latch(t,force=1) {
    const f=780*vary();
    air(t,.043,700,7800,.33*force,6,.0004);
    for(const ratio of [.34,1,1.73,3.54]) tone(t,.078,f*ratio,f*ratio,.058*force,7,.0006);
    air(t+.018,.025,320,3500,.16*force,4);
  }
  function beep(t,hz,length=.11,gain=.058) {
    tone(t,length,hz,hz,gain);
    tone(t,length*.9,hz*2,hz*2,gain*.19,1);
    tone(t+.031,length,hz,hz,gain*.12,1);
  }
  if(event==="beat") {
    const gain=critical ? .23 : .18;
    for(const [t,hz,level] of [[0,96,gain],[.14*vary(),118,gain*.63]]) {
      tone(t,.14,hz*vary(),62,level,4,.012);
      air(t,.095,40,320,level*2.7,4,.007);
    }
    beep(.02,critical?695:alarm?825:910,.092,.04);
    if(urgent || (critical && cycle%3===0)) {
      beep(.146,1260,.077);
      beep(.245,urgent?1510:1170,.074);
    }
    if(alarm && cycle%4===1) {
      air(0,.44,120,840,.085,1,.13);
      tone(0,.44,85,72,.032,1,.08);
    }
  } else if(event==="alert") {
    const pattern = {
      hémorragie:[880,880,880], respiration:[755,755,755],
      choc:[1010,1010,760], fibrillation:[1040,1300,1040,1300,1040]
    }[key] ?? [880,660,880];
    latch(0,.5);
    pattern.forEach((hz,i)=>beep(i*.164+(i>=3?.09:0),hz,.124,.063));
  } else if(event==="device") {
    latch(0,.8);
    switch(key) {
      case "hémorragie":
        latch(.055,.65);
        if(firing) {
          tone(.06,.13,190,49,.24,4);
          air(.066,.37*vary(),1250,8900,.29,3);
          air(.08,.27,130,1000,.19,1);
          latch(.364,.72);
        } else {
          for(let i=0;i<5;i++) latch(.09+i*.034,.22+i*.045);
        }
        break;
      case "respiration":
        air(.023,.16,980,5900,.16,3);
        air(.035,.49,120,1800,.24,1,.105);
        tone(.03,.46,145,174,.031,1,.1);
        if(firing) {
          latch(.51,.4);
          air(.52,.72*vary(),260,3000,.18,2,.065);
          air(.57,.84,80,900,.17,2,.14);
          tone(.53,.57,320,185,.025,2,.068);
        }
        break;
      case "choc":
        for(let i=0;i<(firing?6:2);i++) {
          const t=.045+i*.109;
          const f=164*vary();
          tone(t,.104,f,f*1.08,.075,1);
          tone(t,.096,f*4,f*4.32,.024,1);
          latch(t+.074,i%2?.28:.49);
        }
        if(firing) for(const t of [.29,.74]) tone(t,.072,440*vary(),620,.028,4);
        break;
      case "fibrillation":
        if(firing) {
          air(.014,.092,300,9500,.48,5,.0005);
          tone(.015,.23,145,34,.29,4);
          air(.03,.38,45,550,.36,4);
          latch(.114);
          latch(.32,.44);
        } else {
          tone(.02,.69,750,2350,.043,.6,.055);
          tone(.02,.69,1505,4700,.014,1,.055);
          air(.02,.66,600,2300,.05,1);
        }
        break;
    }
  } else if(event==="success") {
    beep(.18,720,.076,.045);
    beep(.28,960,.13,.048);
  } else if(event==="failure") {
    for(const t of [.12,.34,.56]) {
      beep(t,495,.15,.067);
      tone(t,.15,522,478,.052);
    }
  }
  // Short, diffuse early reflections from the hard cabin surfaces.
  const tail = Math.min(data.length,end+2400);
  for (const [delay, gain] of [[349,.14],[571,-.11],[983,.084],[1531,.068],[2221,-.042]]) {
    for(let i=tail-1;i>=delay;i--) data[i]+=data[i-delay]*gain;
  }
  return data.subarray(0,tail);
}
// Offset and duration in seconds in navi-medical.wav.
export const clips = {
  "heart": [0, 0.71],
  "heart2": [0.71, 0.71],
  "ecg": [1.42, 0.35],
  "alarm": [1.77, 1.16],
  "warning": [2.93, 0.67],
  "vent": [3.6, 3.8],
  "valve": [7.4, 0.76],
  "pump": [8.16, 1.65],
  "motor": [9.81, 0.85],
  "charge": [10.66, 2.29],
  "shock": [12.95, 0.8],
  "click": [13.75, 0.29],
  "inject": [14.04, 0.66],
  "release": [14.7, 0.53]
};

export function medicalClips(event, {key, firing, critical, cycle, urgent, alarm} = {}) {
  switch(event) {
    case "beat": {
      const layers = [[cycle%2 ? "heart" : "heart2", critical ? .95 : .53, 0, critical ? 1.17 : 1],
        ["ecg", .66, .035, critical ? 1.38 : alarm ? 1.22 : 1.1]];
      if (urgent && cycle%3===0) layers.push(["warning",.75,.12]);
      return layers;
    }
    case "alert": return [[key==="fibrillation" || key==="choc" ? "alarm" : "warning",.87]];
    case "device":
      switch(key) {
        case "respiration": return [[firing ? "vent" : "valve",1]];
        case "choc": return firing ? [["click",.5],["pump",1,.06]] : [["motor",1]];
        case "hémorragie": return firing ? [["inject",1],["release",.7,.56]] : [["click",1]];
        case "fibrillation": return [[firing ? "shock" : "charge",1]];
      }
      break;
    case "success": return [["release",.45,.16],["ecg",.6,.38,1.14]];
    case "failure": return [["alarm",1,.2]];
  }
  return [];
}

