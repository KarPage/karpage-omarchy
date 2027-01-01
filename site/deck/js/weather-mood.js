// Weather mood v2: visual only. Normal weather adds no elements and changes no styles.
import { WX_TEXT } from './wx.js';

export const WEATHER_MOODS = {
  rain:          { label:'RAIN',          rgb:'62,145,205' },
  storm:         { label:'HEAVY RAIN',    rgb:'76,105,190' },
  snow:          { label:'SNOW',          rgb:'177,211,226' },
  fog:           { label:'FOG',           rgb:'157,181,171' },
  wind:          { label:'STRONG WIND',   rgb:'85,184,166' },
  heat:          { label:'EXTREME HEAT',  rgb:'238,111,48' },
  cold:          { label:'EXTREME COLD',  rgb:'112,181,235' }
};

export function weatherMood(w) {
  if (!w || w.temp == null || !Number.isFinite(+w.temp)) return null;
  const c = w.code == null ? -1 : +w.code;
  const t = +w.temp;
  let id = null;
  if ([65,67,82,95,96,99].includes(c)) id = 'storm';
  else if ((c >= 71 && c <= 77) || c === 85 || c === 86) id = 'snow';
  else if ((c >= 51 && c <= 67) || c === 80 || c === 81) id = 'rain';
  else if (Number.isFinite(w.wind) && w.wind >= 40) id = 'wind';
  else if (t >= 35) id = 'heat';
  else if (t <= -5) id = 'cold';
  else if (c === 45 || c === 48) id = 'fog';
  if (!id) return null;
  const label = ['wind','heat','cold'].includes(id) ? WEATHER_MOODS[id].label : (WX_TEXT[c] || WEATHER_MOODS[id].label);
  let intensity = 'medium';
  if (id === 'rain' && ((c >= 51 && c <= 57) || c === 61 || c === 66 || c === 80)) intensity = 'light';
  else if (id === 'snow' && (c === 71 || c === 77 || c === 85)) intensity = 'light';
  else if (id === 'storm' || (id === 'snow' && (c === 75 || c === 86))) intensity = 'heavy';
  return { id, label, thunder:c >= 95, intensity };
}

const root = document.documentElement;
function readOverride() {
  let v = new URLSearchParams(location.search).get('weatherMood');
  if (v == null) { try { v = localStorage.getItem('okd.weatherMood'); } catch {} }
  if (v === 'clear' || v === 'none') return 'none';
  if (v === 'thunderstorm' || v === 'drizzle' || v === 'light-snow' || v === 'heavy-snow') return v;
  return v && Object.hasOwn(WEATHER_MOODS,v) ? v : null;
}
let override = readOverride();
const hosts = new Map();

function node(tag, cls) {
  const e = document.createElement(tag);
  e.className = cls;
  e.setAttribute('aria-hidden','true');
  return e;
}
function resolve(w) {
  if (override === 'none') return null;
  if (override === 'thunderstorm') return { id:'storm', label:'THUNDERSTORM', thunder:true, intensity:'heavy' };
  if (override === 'drizzle') return { id:'rain', label:'DRIZZLE', thunder:false, intensity:'light' };
  if (override === 'light-snow') return { id:'snow', label:'SNOW', thunder:false, intensity:'light' };
  if (override === 'heavy-snow') return { id:'snow', label:'HEAVY SNOW', thunder:false, intensity:'heavy' };
  if (override) return { id:override, label:WEATHER_MOODS[override].label, thunder:false, intensity:override === 'storm' ? 'heavy' : 'medium' };
  return weatherMood(w);
}

// Pre-rendered rain: a static image drawn only when the weather or clock size changes.
const RAIN = {
  drizzle:{ step:48, len:8,  width:1,   opacity:.55 },
  light:  { step:35, len:12, width:1.1, opacity:.68 },
  medium: { step:27, len:16, width:1.2, opacity:.76 },
  heavy:  { step:19, len:22, width:1.35,opacity:.85 }
};
let rainObserver = null;
const observedRain = new Map();

function rainSvg(W,H,sx,sy,sw,level,scale,top=H*.17,labelTop=Math.max(0,sy-12*scale)) {
  const c=RAIN[level] || RAIN.medium;
  let seed=173;
  const rnd=()=>{seed=(seed*16807)%2147483647;return (seed-1)/2147483646;};
  const paths=new Map();
  const slope=.446;
  if(level!=='heavy') {
    // Lighter rain spreads across the visible top band and fades before the digit display.
    const end=Math.min(H,Math.max(top,sy+8*scale));
    const addTop=(x,y,len,alpha)=>{
      const dx=-slope*len;
      if(x+dx<2 || x>W-2 || y<1 || y>=end-1)return;
      len=Math.min(len,end-y);
      if(len<3*scale)return;
      const x2=x-slope*len;
      // Keep the weather label itself clear; streaks emerge beside and below it.
      if(y<sy && y+len>labelTop && x>sx-sw/2-3*scale && x2<sx+sw/2+3*scale)return;
      const a=Math.max(.05,Math.round(alpha*20)/20);
      if(!paths.has(a))paths.set(a,[]);
      paths.get(a).push('M'+x.toFixed(1)+' '+y.toFixed(1)+'l'+(-slope*len).toFixed(1)+' '+len.toFixed(1));
    };
    const starts={drizzle:1,light:2,medium:3}[level] || 2;
    for(let i=0;i<starts;i++) {
      const x=sx+sw*((i+.5)/starts-.5)*.85;
      addTop(x,sy+scale,c.len*scale*.75,c.opacity+.08);
    }
    // Spread lighter rain evenly across the top, including the date and weather-label row.
    const band=Math.max(1,end-2*scale);
    const rows=band>110*scale ? 5 : 3;
    const counts={drizzle:20,light:40,medium:58};
    const total=(counts[level]||counts.medium)*Math.max(.65,Math.min(1.3,W/1100));
    const weights=Array.from({length:rows},(_,row)=>1-.35*Math.pow(row/(rows-1),1.5));
    const weight=weights.reduce((sum,v)=>sum+v,0);
    for(let row=0;row<rows;row++) {
      const down=row/(rows-1);
      const fade=1-.5*Math.pow(down,1.3);
      const cols=Math.max(1,Math.round(total*weights[row]/weight));
      for(let col=0;col<cols;col++) {
        // Denser toward the label on the right, while still covering the left side.
        const t=(col+.3+rnd()*.55)/cols;
        const x=6*scale+W*t-6*scale;
        const len=c.len*scale*(.8+rnd()*.25)*(.8+.2*fade);
        let y=2*scale+(row+.05+rnd()*.6)*band/rows;
        if(rows>3 && row===rows-1)y=labelTop+(rnd()*.6-.2)*Math.max(8*scale,sy-labelTop);
        y=Math.max(2*scale,Math.min(y,end-len-1));
        if(rnd()>.94-.12*Math.max(0,Math.min(1,(sx-x)/Math.max(1,sx))))continue;
        addTop(x,y,len,Math.min(.9,c.opacity+.1)*(.85+.15*t)*fade);
      }
    }
  } else {
    // Heavy rain covers the entire card with a uniform, static distribution.
    const put=(x,y,len,alpha)=>{
      const a=Math.round(alpha*20)/20;
      if(!paths.has(a))paths.set(a,[]);
      paths.get(a).push('M'+x.toFixed(1)+' '+y.toFixed(1)+'l'+(-slope*len).toFixed(1)+' '+len.toFixed(1));
    };
    const step=28*scale;
    const cols=Math.max(1,Math.round(W/step));
    const rows=Math.max(1,Math.round(H/(step*.95)));
    const cw=W/cols,ch=H/rows;
    for(let row=0;row<rows;row++) {
      for(let col=0;col<cols;col++) {
        const len=Math.min(H-4,c.len*scale*(.7+rnd()*.35));
        const shift=slope*len;
        let cx=(col+.15+rnd()*.7)*cw;
        let cy=(row+.15+rnd()*.7)*ch;
        let x=Math.max(2+shift,Math.min(W-2,cx+shift/2));
        let y=Math.max(2,Math.min(H-2-len,cy-len/2));
        // Keep the weather label readable, moving intersecting streaks to just below it.
        if(y<sy && y+len>labelTop && x>sx-sw/2-3*scale && x-shift<sx+sw/2+3*scale) {
          y=Math.min(sy+scale,H-2-len);
        }
        put(x,y,len,c.opacity*(.76+rnd()*.14));
      }
    }
    // A few streaks directly beneath the label show where the rain comes from.
    for(let i=0;i<3;i++) {
      const len=Math.min(c.len*scale*.75,Math.max(0,H-sy-3));
      const x=sx+sw*((i+.5)/3-.5)*.8;
      if(len>=3 && x<=W-2 && x-slope*len>=2)put(x,sy+scale,len,c.opacity);
    }
  }
  let body='';
  for(const [a,d] of paths)body+="<path d='"+d.join(' ')+"' stroke-opacity='"+a+"'/>";
  return "<svg xmlns='http://www.w3.org/2000/svg' width='"+W+"' height='"+H+"' viewBox='0 0 "+W+" "+H+"'><g fill='none' stroke='#b4def7' stroke-width='"+(c.width*scale).toFixed(2)+"' stroke-linecap='round'>"+body+"</g></svg>";
}

export function syncWeatherRain(host) {
  const rec=hosts.get(host);
  if(!rec || !rec.rain || !host.isConnected)return;
  const r=rec.rain,b=r.layer.getBoundingClientRect();
  if(!b.width || !b.height)return;
  const label=host.querySelector('.dateline > .wm-selected');
  const l=label?.getBoundingClientRect();
  const W=Math.round(b.width),H=Math.round(b.height);
  const sx=l && l.width ? l.left+l.width/2-b.left : W*.91;
  const sy=l && l.width ? l.bottom-b.top+1 : H*.04;
  const sw=l && l.width ? l.width : W*.12;
  const lcd=host.querySelector('.lcd');
  const top=lcd ? lcd.getBoundingClientRect().top-b.top : H*.17;
  const labelTop=l && l.width ? l.top-b.top : Math.max(0,sy-12);
  const scale=Math.max(.75,Math.min(1.8,(parseFloat(getComputedStyle(root).fontSize)||16)/15));
  const key=[W,H,Math.round(sx),Math.round(sy),Math.round(sw),scale.toFixed(2),Math.round(top),Math.round(labelTop)].join('|');
  if(label && r.label!==label) {
    if(r.label)unobserveRain(r.label,rec);
    r.label=label;
    observeRain(label,rec);
  }
  if(r.key===key)return;
  r.key=key;
  r.art.style.backgroundImage='url("data:image/svg+xml,'+encodeURIComponent(rainSvg(W,H,sx,sy,sw,r.level,scale,top,labelTop))+'")';
}
function observeRain(e,rec) {
  if(!rainObserver)rainObserver=new ResizeObserver(entries=>{
    const seen=new Set();
    for(const en of entries)for(const rec of observedRain.get(en.target)||[])seen.add(rec);
    for(const rec of seen)syncWeatherRain(rec.host);
  });
  let set=observedRain.get(e);
  if(!set){set=new Set();observedRain.set(e,set);rainObserver.observe(e);}
  set.add(rec);
}
function unobserveRain(e,rec) {
  const set=observedRain.get(e);
  if(!set)return;
  set.delete(rec);
  if(!set.size){observedRain.delete(e);rainObserver?.unobserve(e);}
}
function removeRain(rec) {
  const r=rec.rain;
  if(!r)return;
  unobserveRain(r.target,rec);
  if(r.label)unobserveRain(r.label,rec);
  rec.rain=null;
}

// One static micro layer per notable city; hero rain is a single static background image.
export function paintWeatherMood(host, w, kind) {
  let rec = hosts.get(host);
  if (!rec) { rec = { w, kind, key:null, layers:[] }; hosts.set(host,rec); }
  rec.w = w;
  const enabled = root.dataset.pro === '1' && root.dataset.layout === 'standard';
  const m = enabled ? resolve(w) : null;
  const key = m ? [kind,m.id,m.label,m.thunder,m.intensity].join('|') : '';
  if (rec.key === key) return m;
  rec.key = key;
  removeRain(rec);
  for (const e of rec.layers) e.remove();
  rec.layers = [];
  host.classList.remove('wm-active');
  delete host.dataset.weatherMood;
  if (!m) return null;

  host.dataset.weatherMood = m.id;
  host.classList.add('wm-active');
  const make = (target,extra) => {
    const layer = node('div','wm-layer wm-' + kind + (extra ? ' ' + extra : ''));
    layer.dataset.mood = m.id;
    layer.dataset.intensity = m.intensity;
    layer.style.setProperty('--wm',WEATHER_MOODS[m.id].rgb);
    if (kind === 'hero') {
      if (!extra && (m.id === 'rain' || m.id === 'storm')) {
        const art=node('i','wm-rain');
        const level=m.label.includes('DRIZZLE') ? 'drizzle' : m.intensity;
        art.dataset.level=level;
        layer.append(art);
        rec.host=host;
        rec.rain={layer,art,target,level,key:null,label:null};
        observeRain(target,rec);
        requestAnimationFrame(()=>{ if(rec.rain?.layer===layer)syncWeatherRain(host); });
      } else layer.append(node('i','wm-pattern'));
      if (m.thunder && !extra) layer.append(node('i','wm-flash'));
    }
    target.prepend(layer);
    rec.layers.push(layer);
  };
  if (kind === 'hero') {
    // Tint covers only the outer panel; the opaque clock display stays untinted.
    const body = host.querySelector(':scope > .body');
    make(body || host,'');
    const lcd = host.querySelector('.lcd');
    if (lcd && m.id !== 'rain' && m.id !== 'storm') make(lcd,'wm-inner');
  } else {
    // Faint static tint and cue outside the world clock's opaque digit display.
    make(host,'');
  }
  return m;
}

export function clearWeatherMoodHosts(container) {
  for (const [host,rec] of hosts) if (host === container || container.contains(host)) { removeRain(rec); hosts.delete(host); }
}

const refresh = () => {
  override = readOverride();
  for (const [host,rec] of hosts) {
    if (!host.isConnected) continue;
    paintWeatherMood(host,rec.w,rec.kind);
  }
  window.dispatchEvent(new Event('weather-mood:labels'));
};
addEventListener('storage',e => { if (e.key === 'okd.weatherMood' || e.key === null) refresh(); });
// Same-tab testing: dispatch a "weather-mood:override" event with detail set to a preset, or null.
addEventListener('weather-mood:override',e => {
  if (e.detail == null) localStorage.removeItem('okd.weatherMood');
  else localStorage.setItem('okd.weatherMood',String(e.detail));
  refresh();
});
new MutationObserver(refresh).observe(root,{attributes:true,attributeFilter:['data-pro','data-layout']});

const syncVisibility = () => root.classList.toggle('wm-hidden',document.hidden);
document.addEventListener('visibilitychange',syncVisibility);
syncVisibility();
