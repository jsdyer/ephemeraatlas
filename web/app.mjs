import {decodeCatalogue,selectRecords,timeline,sourceUrl,imageUrl,dateLabel,receipt,csv,readBounded,fetchBounded} from './model.mjs';
const $=id=>document.getElementById(id),el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
let data,config,filtered=[],page=0,selected=[];
const dateTrail = [];
const number=n=>n.toLocaleString('en-CA'),date=s=>new Date(s).toLocaleDateString('en-CA',{year:'numeric',month:'short',day:'numeric',timeZone:'UTC'});
function save(content,name,type='application/json'){const a=el('a');a.href=URL.createObjectURL(new Blob([content],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);}
function link(label,url,cls){const a=el('a',label,cls);a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a;}
function options(id,entries){for(const [value,label] of entries){const o=el('option',label);o.value=value;$(id).append(o);}}
function filters(){return {query:$('query').value,genre:$('genre').value,place:$('place').value,collection:$('collection').value,from:$('from').value,to:$('to').value,undated:$('undated').checked,earliestOnly:$('earliest').checked,sort:$('sort').value};}
function change() {
  if (!data) return;
  const current = filters();
  try {
    filtered = selectRecords(data.records, current);
    if (location.hash.startsWith('#years=') &&
        (location.hash !== `#years=${current.from}-${current.to}${current.earliestOnly ? '&match=earliest' : ''}` || current.undated ||
         current.query || current.genre || current.place || current.collection || current.sort !== 'oldest')) {
      history.replaceState(null, '', location.pathname + location.search + '#explore');
    }
    page = 0;
    $('status').textContent = `Search stays in this tab. Metadata snapshot: ${data.sourceEdition}; downloaded ${date(data.capturedAt)} (UTC).`;
    render();
    drawTimeline();
  } catch (error) {
    $('status').textContent = error.message + ' Previous results are unchanged.';
  }
}
function drawTimeline() {
  const root = $('timeline');
  const bins = timeline(filtered, $('from').value, $('to').value);
  root.replaceChildren();
  const plotted = bins.reduce((sum, bin) => sum + bin.count, 0);
  const undated = filtered.filter(record => record.start === null).length;
  const earlier = filtered.length - plotted - undated;
  const notes = [];
  if (undated) notes.push(`${number(undated)} undated`);
  if (earlier) notes.push(`${number(earlier)} starting before the selected range`);
  $('timeline-note').textContent = notes.length ? 'Outside the chart: ' + notes.join(' · ') + '.' : '';
  $('back-period').hidden = dateTrail.length === 0;
  if (!bins.length) {
    root.append(el('p', filtered.length ? 'No earliest years in this range.' : 'No matching records to chart.'));
    return;
  }
  if (bins.length === 1 && bins[0].year === bins[0].end) {
    const bin = bins[0];
    root.append(el('p', `${bin.year} · ${number(bin.count)} ${bin.count === 1 ? 'item starts' : 'items start'} in this year.`));
    return;
  }
  const largest = Math.max(...bins.map(bin => bin.count));
  for (const bin of bins) {
    const single = bin.year === bin.end;
    const period = single ? String(bin.year) : `${bin.year}–${bin.end}`;
    const title = `${period}: ${number(bin.count)} ${bin.count === 1 ? 'item' : 'items'} by earliest year`;
    const item = el(bin.count ? 'button' : 'div', undefined, single ? 'period' : 'period wide');
    item.title = title;
    const bar = el('span', undefined, 'period-bar');
    bar.style.height = `${bin.count ? Math.max(2, Math.round(bin.count / largest * 76)) : 0}px`;
    item.append(el('span', number(bin.count), 'period-count'), bar, el('span', period, 'period-label'));
    if (bin.count) {
      item.type = 'button';
      item.setAttribute('aria-label', title + '. Show these items');
      item.addEventListener('click', () => {
        dateTrail.push({from: $('from').value, to: $('to').value, undated: $('undated').checked, earliest: $('earliest').checked});
        $('from').value = bin.year;
        $('to').value = bin.end;
        $('undated').checked = false;
        $('earliest').checked = true;
        change();
        $('timeline-heading').focus({preventScroll: true});
      });
    }
    root.append(item);
  }
}

function render(){const size=config.pageSize,first=page*size,items=filtered.slice(first,first+size);$('cards').replaceChildren();for(const r of items)$('cards').append(card(r));$('empty').hidden=filtered.length!==0;$('count').textContent=`${number(filtered.length)} matching ${filtered.length===1?'item':'items'} of ${number(data.records.length)}`;$('page-label').textContent=filtered.length?`${number(first+1)}–${number(Math.min(first+size,filtered.length))} of ${number(filtered.length)}`:'No results';$('prev').disabled=page===0;$('next').disabled=first+size>=filtered.length;$('export').disabled=filtered.length===0;renderComparison();}
function card(r){const article=el('article',undefined,'card');if($('images').checked&&imageUrl(r)){const img=el('img',undefined,'scan');img.alt=`First scan of ${r.title}`;img.src=imageUrl(r);img.loading='lazy';img.referrerPolicy='no-referrer';img.addEventListener('error',()=>img.replaceWith(el('p','Scan preview unavailable. Open the source record to inspect it.','image-error')),{once:true});article.append(img);}const top=el('div',undefined,'card-top');top.append(el('time',dateLabel(r)),el('span',r.genres[0]||'Paper record','kind'));const body=el('div',undefined,'card-body'),title=el('h3'),button=el('button',r.title,'record-title');button.addEventListener('click',()=>open(r));title.append(button);body.append(title,el('p',r.places.length?r.places.slice(0,2).join(' · '):r.collectionTitle,'card-meta'));const bottom=el('div',undefined,'card-bottom'),pin=el('button',selected.includes(r.id)?'Selected':'Compare','pin');pin.setAttribute('aria-label',`${selected.includes(r.id)?'Remove from':'Add to'} comparison: ${r.title}`);pin.setAttribute('aria-pressed',String(selected.includes(r.id)));pin.addEventListener('click',()=>{if(selected.includes(r.id))selected=selected.filter(x=>x!==r.id);else if(selected.length<2)selected.push(r.id);else{$('status').textContent='Two items are already selected. Remove one or clear the comparison to choose another.';return;}render();});bottom.append(link('NYPL record',sourceUrl(r)),pin);body.append(bottom);article.append(top,body);return article;}
function open(r){const root=$('detail-body');root.replaceChildren();root.append(el('h2',r.title),el('p',`${r.genres.join(' · ')||'Paper record'} · ${dateLabel(r)}`,'card-meta'));const dl=el('dl');for(const [label,value] of [['Collection',r.collectionTitle],['Recorded dates',r.dates.join(' / ')||'Not recorded'],['Year range',r.start===null?'Not recorded':`${r.start}${r.end&&r.end!==r.start?'–'+r.end:''}`],['Places',r.places.join(' · ')||'Not recorded'],['Subjects',r.subjects.join(' · ')||'Not recorded'],['Contributors',r.contributors.join(' · ')||'Not recorded'],['Publisher',r.publisher.join(' · ')||'Not recorded'],['Scans',String(r.pages)],['Item ID',r.id]])dl.append(el('dt',label),el('dd',value));root.append(dl);if(r.notes)root.append(el('h3','Source notes'),el('p',r.notes,'detail-description'));root.append(el('p',data.rights,'rights'),el('p',`Source metadata dated ${data.sourceEdition}; downloaded ${date(data.capturedAt)} (UTC). Dates and descriptions retain the source’s wording.`,'detail-capture'));const actions=el('div',undefined,'detail-links'),saveButton=el('button','Save record JSON','secondary');saveButton.addEventListener('click',()=>save(JSON.stringify(receipt(r,data),null,2),`ephemera-${r.id}.json`));actions.append(link('Open original NYPL record',sourceUrl(r),'primary inline'),saveButton);root.append(actions);$('detail').showModal();}
function renderComparison(){const root=$('comparison');root.replaceChildren();$('compare').hidden=!selected.length;for(const id of selected){const r=data.records.find(r=>r.id===id);if(!r)continue;const item=el('article',undefined,'comparison-item');item.append(el('h3',r.title));for(const [label,value] of [['Date',dateLabel(r)],['Kind',r.genres.join(' · ')],['Places',r.places.join(' · ')||'Not recorded'],['Collection',r.collectionTitle],['Subjects',r.subjects.join(' · ')||'Not recorded']]){const p=el('p');p.append(el('strong',label+': '),document.createTextNode(value));item.append(p);}item.append(link('Open NYPL record',sourceUrl(r)));root.append(item);}if(selected.length===1)root.append(el('p','Choose Compare on a second record to place it beside this one.','comparison-item'));}
function clearControls() {
  dateTrail.length = 0;
  for (const id of ['query', 'genre', 'collection', 'place', 'from', 'to']) $(id).value = '';
  $('sort').value = 'oldest';
  $('undated').checked = true;
  $('earliest').checked = false;
}

function reset() {
  clearControls();
  change();
}

function openYearRange() {
  const match = /^#years=([1-2][0-9]{3})-([1-2][0-9]{3})(&match=earliest)?$/.exec(location.hash);
  if (!data || !match || match[1] > match[2]) return false;
  clearControls();
  $('from').value = match[1];
  $('to').value = match[2];
  $('earliest').checked = Boolean(match[3]);
  $('undated').checked = false;
  change();
  $('explore').scrollIntoView({block:'start', behavior:'instant'});
  return true;
}
window.addEventListener('hashchange', openYearRange);
$('nineties').addEventListener('click', event => {
  if (location.hash === event.currentTarget.hash) {
    event.preventDefault();
    openYearRange();
  }
});
$('filters').addEventListener('submit',e=>e.preventDefault());for (const id of ['query', 'place']) $(id).addEventListener('input', change);
for (const id of ['genre', 'collection', 'sort']) $(id).addEventListener('change', change);
for (const id of ['from', 'to', 'earliest', 'undated']) {
  $(id).addEventListener(id === 'from' || id === 'to' ? 'input' : 'change', () => { dateTrail.length = 0; change(); });
}
$('back-period').addEventListener('click', () => {
  const previous = dateTrail.pop();
  if (!previous) return;
  $('from').value = previous.from;
  $('to').value = previous.to;
  $('undated').checked = previous.undated;
  $('earliest').checked = previous.earliest;
  change();
  $('timeline-heading').focus({preventScroll: true});
});
$('images').addEventListener('change',()=>{if(data)render();});$('reset').addEventListener('click',reset);$('empty-reset').addEventListener('click',reset);$('prev').addEventListener('click',()=>{page--;render();$('count').scrollIntoView({block:'start'});});$('next').addEventListener('click',()=>{page++;render();$('count').scrollIntoView({block:'start'});});$('close-detail').addEventListener('click',()=>$('detail').close());$('clear-compare').addEventListener('click',()=>{selected=[];render();});$('export').addEventListener('click',()=>save(csv(filtered),'ephemera-atlas-results.csv','text/csv;charset=utf-8'));
try{const responses=await Promise.all([fetchBounded('./config.json',256*1024,15000),fetchBounded('./data/status.json',256*1024,15000)]);const [cfg,status]=responses.map(bytes=>JSON.parse(new TextDecoder().decode(bytes)));config=cfg;config.pageSize=Math.min(60,Math.max(1,Number(config.pageSize)||12));if(!globalThis.DecompressionStream)throw Error('This browser cannot open the compressed archive. Use a current browser or download the .json.gz file under Sources & method.');if(!Number.isInteger(status.expandedBytes)||status.expandedBytes>60*1024*1024)throw Error('Invalid collection size.');$('status').textContent='Opening the archived collection…';const bytes=await fetchBounded('./data/catalogue.json.gz',15*1024*1024,30000);const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');if(hash!==status.sha256)throw Error('Collection update is incomplete. Reload in a moment.');const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));const raw=await readBounded(stream,Math.min(60*1024*1024,status.expandedBytes+1));if(raw.length!==status.expandedBytes)throw Error('The collection is incomplete.');data=decodeCatalogue(JSON.parse(new TextDecoder().decode(raw)));if(data.records.length!==status.recordCount)throw Error('The collection count does not match its provenance.');$('total').textContent=number(data.records.length);$('collections-count').textContent=number(Object.keys(data.collections).length);$('retrieved').textContent=date(data.capturedAt);options('genre',[...new Set(data.records.flatMap(r=>r.genres))].sort().map(x=>[x,x]));options('collection',Object.entries(data.collections).sort((a,b)=>a[1].localeCompare(b[1])));for(const p of config.presets||[]){if(typeof p.label!=='string'||typeof p.query!=='string')continue;const button=el('button',p.label,'preset');button.addEventListener('click',()=>{clearControls();$('query').value=p.query;$('genre').value=p.genre||'';change();});$('presets').append(button);}if(!openYearRange())change();}catch(e){$('status').textContent=`Collection could not load: ${e.message}`;$('retrieved').textContent='Unavailable';}
