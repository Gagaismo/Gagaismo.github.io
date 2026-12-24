// Consume only the next locale navigation in this tab. Store control indices,
// never translated text, draft contents or user identifiers.
const handoffKey = 'valle:locale';
function takeHandoff() {
  try {
    const raw = sessionStorage.getItem(handoffKey);
    if (!raw) return;
    sessionStorage.removeItem(handoffKey);
    const state = JSON.parse(raw);
    if (state.locale === document.documentElement.lang &&
        state.expires > Date.now() && state.expires <= Date.now() + 30000) return state;
  } catch {
    // Storage is optional; ordinary links still load the static defaults.
  }
}
const saved = takeHandoff();
const validIndex = (value, length) => Number.isInteger(value) && value >= 0 && value < length;
if (saved?.quiet === true) document.documentElement.classList.add('quiet');

function previewLabel(preview){
  const item=preview.querySelector('.extra').textContent;
  const added=preview.classList.contains('added');
  const label=document.documentElement.lang==='en'
    ? (added?item+' in preview':'Add '+item+' to preview')
    : (added?item+' en la vista previa':'Agregar '+item+' a la vista previa');
  preview.querySelector('.folder-toggle').setAttribute('aria-label',label);
}

const scene=document.querySelector('.scene'), hour=document.querySelector('#hour');
function paint(){
  const h=hour.valueAsNumber;
  const time=String(h).padStart(2,'0')+':00';
  const light=Math.max(0,Math.sin((h-5)*Math.PI/15));
  const rain=h>=15&&h<18;
  scene.dataset.sky=rain?'rain':h<6||h>=20?'moon':'sun';
  const day=Math.min(1,Math.max(0,(h-6)/3),Math.max(0,(19-h)/2));
  const night=Math.min(1,Math.max(0,(6-h)/2,(h-19)/2));
  scene.style.setProperty('--day',day);
  scene.style.setProperty('--night',night);
  scene.style.setProperty('--scene',rain?'saturate(.52) brightness(.78)':'brightness('+(1-.08*light)+')');
  document.querySelector('output').value=time;
  hour.setAttribute('aria-valuetext',time);
}
if (validIndex(saved?.hour, 24)) hour.valueAsNumber = saved.hour;
hour.addEventListener('input',paint);
paint();
const still=matchMedia('(prefers-reduced-motion: reduce)');
const files = [...document.querySelectorAll('.file')];
files.forEach((file, index) => {
  const preview=file.querySelector('.preview');
  const summary=file.querySelector('summary');
  const plus=preview.querySelector('.folder-toggle');
  const papers=[...preview.querySelectorAll('.sheet')];
  let lifted=null;
  const folder = saved?.folders?.[index];
  const slots = folder?.slots;
  if (Array.isArray(slots) && slots.length === papers.length &&
      new Set(slots).size === papers.length && slots.every(slot => validIndex(slot, papers.length))) {
    papers.forEach((paper, i) => paper.dataset.slot = slots[i]);
    papers.sort((a, b) => a.dataset.slot - b.dataset.slot);
  }

  function addSheet() {
    preview.classList.add('added');
    plus.setAttribute('aria-disabled','true');
    previewLabel(preview);
  }
  if (folder?.added === true) addSheet();
  if (folder?.touch === true) preview.classList.add('touch');
  if (folder?.open === true) file.querySelector('details').open = true;

  // Keep the hit areas in place while crossing papers. Commit the top
  // paper to the rightmost visible slot only when leaving the stack.
  function lift(next){
    if(lifted===next)return;
    if(lifted){
      lifted.classList.remove('lift');
      if(!next){
        papers.splice(papers.indexOf(lifted),1);
        papers.splice(preview.classList.contains('added') ? 3 : 2,0,lifted);
        papers.forEach((item,i)=>item.dataset.slot=i);
      }
    }
    lifted=next;
    lifted?.classList.add('lift');
  }
  preview.onclick=e=>{
    if(!plus.contains(e.target)){
      summary.click();
      return;
    }
    if(preview.classList.contains('added'))return;
    lift(null);
    if(preview.classList.contains('touch'))plus.focus({preventScroll:true});
    addSheet();
  };
  preview.onpointerenter=e=>{
    const touch=e.pointerType==='touch';
    preview.classList.toggle('touch',touch);
    preview.classList.toggle('fanning',!touch);
  };
  preview.onpointermove=e=>{
    if(e.pointerType==='touch')return;
    lift(e.target.closest('.sheet'));
    if(still.matches)return;
    const box=preview.getBoundingClientRect();
    preview.style.setProperty('--yaw',((e.clientX-box.left)/box.width-.5)*6+'deg');
    preview.style.setProperty('--pitch',(.5-(e.clientY-box.top)/box.height)*4+'deg');
  };
  preview.onpointerleave=preview.onpointercancel=()=>{
    lift(null);
    preview.classList.remove('fanning');
    preview.style.removeProperty('--yaw');
    preview.style.removeProperty('--pitch');
  };
});
const notes=[...document.querySelectorAll('[data-note]')];
const points=[...document.querySelectorAll('[data-point]')];
function selectPoint(index){
  document.querySelector('.phone').style.setProperty('--row',points[index].style.top);
  document.querySelector('.caption-mobile').textContent=notes[index].nextElementSibling.textContent;
  notes.forEach((note,i)=>{
    note.setAttribute('aria-expanded',i===index);
    note.nextElementSibling.hidden=i!==index;
    points[i].setAttribute('aria-pressed',i===index);
  });
}
const initialPoint = validIndex(saved?.point, points.length) ? saved.point : 0;
selectPoint(initialPoint);
notes.forEach((note,i)=>{
  note.onclick=points[i].onclick=()=>selectPoint(i);
});
const photo=document.querySelector('#plan');
const reveal=document.querySelector('#unfold');
function turn(open){
  photo.setAttribute('aria-pressed',open);
  reveal.setAttribute('aria-expanded',open);
  reveal.textContent=open ? reveal.dataset.close : reveal.dataset.open;
  document.querySelector('#systems').hidden=!open;
}
if (saved?.flipped === true) turn(true);
let origin=null, dragged=false;
photo.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0)return;
  photo.setPointerCapture(e.pointerId);
  origin=e.clientX;
  dragged=false;
};
photo.onpointerup=e=>{
  if(origin===null||!e.isPrimary)return;
  dragged=Math.abs(e.clientX-origin)>32;
  if(dragged)turn(e.clientX<origin);
  origin=null;
};
photo.onpointercancel=()=>{origin=null;dragged=false};
photo.onclick=reveal.onclick=e=>{
  if(e.currentTarget!==photo||!dragged||e.detail===0)turn(photo.getAttribute('aria-pressed')!=='true');
  dragged=false;
};
const methods = [...document.querySelectorAll('.track details')];
if (saved?.method === -1 || validIndex(saved?.method, methods.length)) {
  methods.forEach((item, i) => item.open = i === saved.method);
}
const sentence=document.querySelector('.sentence');
const choices = [...sentence.querySelectorAll('select')];
choices.forEach((select, i) => {
  const index = saved?.choices?.[i];
  if (validIndex(index, select.options.length)) select.selectedIndex = index;
});

document.querySelector('.languages').addEventListener('click', event => {
  const link = event.target.closest('a[hreflang]');
  if (!link || event.defaultPrevented || event.button !== 0 ||
      event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
  const state = {
    locale: link.hreflang,
    expires: Date.now() + 30000,
    hour: hour.valueAsNumber,
    quiet: document.documentElement.classList.contains('quiet'),
    folders: files.map(file => ({
      added: !!file.querySelector('.preview.added'),
      touch: !!file.querySelector('.preview.touch'),
      open: file.querySelector('details').open,
      slots: [...file.querySelectorAll('.sheet')].map(sheet => Number(sheet.dataset.slot)),
    })),
    method: methods.findIndex(item => item.open),
    point: points.findIndex(pin => pin.getAttribute('aria-pressed') === 'true'),
    flipped: photo.getAttribute('aria-pressed') === 'true',
    choices: choices.map(select => select.selectedIndex),
  };
  try {
    sessionStorage.setItem(handoffKey, JSON.stringify(state));
  } catch {
    // No interception or URL parameters when storage is blocked.
  }
});
function draft(){
  const [place,tools,goal]=choices.map(s=>s.value);
  const en=document.documentElement.lang==='en';
  const message=en?'Hi Lautaro,\n\nAt '+place+' we use '+tools+' and we want to '+goal+'.':
    'Hola, Lautaro.\n\nEn '+place+' usamos '+tools+' y queremos '+goal+'.';
  const subject=(en?'Project inquiry: ':'Consulta: ')+goal;
  document.querySelector('#draft').href='mailto:contacto@lautaroguebel.tech?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(message);
}
sentence.addEventListener('change',draft);
draft();
const lake=document.querySelector('#lake');
if('IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches){
  lake.classList.add('wait');
  const observer=new IntersectionObserver(([entry])=>{
    if(!entry.isIntersecting)return;
    lake.classList.replace('wait','arrive');
    observer.disconnect();
  },{threshold:.25});
  observer.observe(lake);
}

(() => {
  const root = document.documentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const get = selector => document.querySelector(selector);
  const toggle = get('#motion-toggle');
  const enabled = () => !reduce.matches && !root.classList.contains('quiet');
  const active = new Map();
  const ease = 'cubic-bezier(.2,.78,.22,1)';

  function play(target, frames, duration, delay = 0) {
    if (!target || !target.animate || !enabled()) return;
    active.get(target)?.cancel();
    const animation = target.animate(frames, {duration, delay, easing:ease, fill:'backwards'});
    active.set(target, animation);
    animation.onfinish = () => {
      if (active.get(target) === animation) active.delete(target);
    };
  }
  function sync() {
    toggle.setAttribute('aria-pressed', String(enabled()));
    const label = root.lang === 'en' ? 'Page animations' : 'Animaciones de la página';
    toggle.setAttribute('aria-label', label);
    toggle.title = root.lang === 'en'
      ? (enabled() ? 'Pause animations' : 'Resume animations')
      : (enabled() ? 'Pausar animaciones' : 'Reanudar animaciones');
    if (!enabled()) {
      active.forEach(animation => animation.cancel());
      active.clear();
      // A media change can leave transitions that were already running alive.
      for (const animation of document.getAnimations?.() ?? []) {
        if (!animation.effect?.target?.closest('.files')) animation.cancel();
      }
    }
  }
  toggle.addEventListener('click', () => { root.classList.toggle('quiet'); sync(); });
  reduce.addEventListener('change', sync);
  sync();

  const appear = (el, delay = 0) => play(el, [
    {opacity:.8, translate:'0 17px'}, {opacity:1, translate:'0 0'}
  ], 520, delay);
  if (scrollY < 20 && !location.hash) {
    ['.signature','.eyebrow','h1','article p','.actions','.day-controls']
      .forEach((selector,i) => appear(get(selector),i*65));
    play(get('.hornero'), [
      {translate:'-76px -50px',rotate:'-10deg',opacity:0},
      {translate:'-25px -24px',rotate:'8deg',opacity:1,offset:.52},
      {translate:'0 0',rotate:'0deg',offset:.75},
      {translate:'0 -6px',rotate:'-7deg',offset:.88},
      {translate:'0 0',rotate:'0deg'}
    ], 830, 430);
  }
  let sky = get('.scene').dataset.sky;
  get('#hour').addEventListener('input', () => {
    const next = get('.scene').dataset.sky;
    if (next === sky) return;
    sky = next;
    play(get('.weather'), [{rotate:'-70deg',scale:.5},{rotate:'8deg',scale:1.1},{rotate:'0deg',scale:1}],420);
  });

  // Short, bounded trails on the artwork only. Never capture a scroll or tap.
  function interact(surface, layer, isLake) {
    const marks = Array.from({length:6}, () => {
      const mark = document.createElement('i');
      if (!isLake) mark.className = 'glint';
      else mark.style.animation = 'none';
      layer.append(mark);
      return mark;
    });
    let last = -Infinity, index = 0;
    function illuminate(event) {
      if (!enabled() || event.target.closest('a,button,label,header')) return;
      if (event.type === 'pointermove' && (event.pointerType !== 'mouse' || event.timeStamp-last < (isLake ? 220 : 96))) return;
      const bounds = layer.getBoundingClientRect();
      const x = (event.clientX-bounds.left)/bounds.width;
      const y = (event.clientY-bounds.top)/bounds.height;
      if (x < 0 || x > 1 || y < 0 || y > 1) return;
      if (!isLake && x < .56 && event.clientY < get('.actions').getBoundingClientRect().bottom + 18) return;
      last = event.timeStamp;
      const mark = marks[index++ % marks.length];
      mark.style.left = x*100+'%';
      mark.style.top = y*100+'%';
      play(mark, isLake ? [
        {translate:'-50% -50%',opacity:1,scale:.08},
        {translate:'-50% -50%',opacity:0,scale:1.45}
      ] : [
        {translate:'-50% -50%',opacity:1,scale:.45},
        {translate:'-50% -13px',opacity:1,scale:1,offset:.35},
        {translate:'-50% -36px',opacity:0,scale:.25}
      ], isLake ? 1280 : 680);
    }
    surface.addEventListener('pointermove', illuminate, {passive:true});
    surface.addEventListener('pointerdown', illuminate, {passive:true});
  }
  interact(get('.scene'),get('.sky-art'),false);
  interact(get('.water'),get('.ripples'),true);

  const pins = [...document.querySelectorAll('[data-point]')];
  const signal = get('.signal');
  let step = initialPoint;
  signal.style.setProperty('--flow', step / (pins.length - 1));
  function trace() {
    const index = pins.findIndex(pin => pin.getAttribute('aria-pressed') === 'true');
    if (index < 0) return;
    const fraction = i => i/(pins.length-1);
    signal.style.setProperty('--flow',fraction(index));
    play(get('.signal i'), [
      {translate:'0 '+signal.offsetHeight*fraction(step)+'px',opacity:1},
      {translate:'0 '+signal.offsetHeight*fraction(index)+'px',opacity:1}
    ], 340);
    play(pins[index], [{scale:.84},{scale:1.12},{scale:1}],390);
    appear(get('.caption-mobile'));
    step = index;
  }
  new MutationObserver(trace).observe(get('.phone'), {subtree:true,attributes:true,attributeFilter:['aria-pressed']});

  get('.track').addEventListener('toggle', event => {
    if (event.target.open) play(event.target.querySelector('.number'), [
      {scale:.76,rotate:'-12deg'}, {scale:1.12,rotate:'4deg'}, {scale:1,rotate:'0deg'}
    ], 400);
  }, true);

  get('.sentence').addEventListener('change', () => {
    play(get('.envelope'), [
      {translate:'0 0',rotate:'0deg'}, {translate:'4px -7px',rotate:'-12deg'}, {translate:'0 0',rotate:'0deg'}
    ], 490);
    play(get('.envelope .flap'), [{scale:'1 -1'},{scale:'1 1'}],340,90);
  });

  if ('IntersectionObserver' in window) {
    const once = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const el = entry.target;
        once.unobserve(el);
        if (el.matches('.seal')) {
          play(el,[{clipPath:'inset(0 100% 0 0)'},{clipPath:'inset(0 0% 0 0)'}],960,160);
        } else if (el.matches('.track')) {
          el.querySelectorAll('.number').forEach((n,i) => appear(n,i*80));
        } else if (el.matches('.field')) {
          play(el,[{clipPath:'inset(0 0 70% 0)'},{clipPath:'inset(0)'}],970);
        } else {
          appear(el, el.matches('h2') ? 75 : 0);
        }
      }
    }, {threshold:.08});
    document.querySelectorAll('.book .label,.book h2,.track,.field,.sentence,.seal').forEach(el => once.observe(el));

    const visibility = new IntersectionObserver(entries => {
      for (const entry of entries) entry.target.classList.toggle('away', !entry.isIntersecting);
    });
    visibility.observe(get('.scene'));
    visibility.observe(get('.water'));
  }
})();
