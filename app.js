const $ = s => document.querySelector(s);
const fileInput=$("#fileInput"), chooseBtn=$("#chooseBtn"), dropZone=$("#dropZone");
const placesPanel=$("#placesPanel"), placesList=$("#placesList"), searchInput=$("#searchInput"), filterSelect=$("#filterSelect");
const selectAll=$("#selectAll"), stats=$("#stats"), summary=$("#summary"), exportBtn=$("#exportBtn");
const modal=$("#previewModal"), previewTitle=$("#previewTitle"), previewAddress=$("#previewAddress"), previewCoords=$("#previewCoords");
const previewStatus=$("#previewStatus"), renameInput=$("#renameInput"), mapArea=$("#mapArea"), openApple=$("#openApple"), openGoogle=$("#openGoogle");
const manualRecovery=$("#manualRecovery"), recoveryInput=$("#recoveryInput"), recoveryMessage=$("#recoveryMessage");
const manualPicker=$("#manualPicker"), pickerMapEl=$("#pickerMap"), pickedCoords=$("#pickedCoords"), confirmPicked=$("#confirmPicked");
let leafletPromise=null, pickerMap=null, pickerMarker=null, pendingPicked=null, approximateCenter=null;
let places=[], activeId=null, draftPlace=null;

chooseBtn.onclick=()=>fileInput.click();
fileInput.onchange=e=>e.target.files[0]&&loadFile(e.target.files[0]);
["dragenter","dragover"].forEach(ev=>dropZone.addEventListener(ev,e=>{e.preventDefault();dropZone.classList.add("drag")}));
["dragleave","drop"].forEach(ev=>dropZone.addEventListener(ev,e=>{e.preventDefault();dropZone.classList.remove("drag")}));
dropZone.addEventListener("drop",e=>e.dataTransfer.files[0]&&loadFile(e.dataTransfer.files[0]));

function parseLatLonFromGoogleUrl(url){
  if(!url) return null;
  try{
    const u=new URL(url);
    const q=u.searchParams.get("q");
    if(!q) return null;
    const decoded=decodeURIComponent(q.replace(/\+/g," ")).trim();
    const m=decoded.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
    if(!m) return null;
    const lat=Number(m[1]), lon=Number(m[2]);
    if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180) return null;
    return {lat,lon};
  }catch{return null}
}

function extractQueryLabel(url){
  if(!url) return "";
  try{
    const u=new URL(url);
    const q=u.searchParams.get("q");
    if(!q) return "";
    const txt=decodeURIComponent(q.replace(/\+/g," ")).trim();
    if(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/.test(txt)) return "";
    return txt;
  }catch{return ""}
}


function analyzeCoordinatesFromAnyInput(text){
  if(!text) return {kind:"none"};
  const raw=String(text).trim();

  // 1) Direct coordinates typed by the user = explicit/confirmed.
  let m=raw.match(/^\s*(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)\s*$/);
  if(m){
    const lat=Number(m[1]), lon=Number(m[2]);
    if(Math.abs(lat)<=90&&Math.abs(lon)<=180) return {kind:"confirmed",lat,lon,source:"direct"};
  }

  // 2) Google place coordinates: !3dLAT!4dLON = selected place.
  m=raw.match(/!3d(-?\d{1,2}(?:\.\d+)?)!4d(-?\d{1,3}(?:\.\d+)?)/);
  if(m){
    const lat=Number(m[1]), lon=Number(m[2]);
    if(Math.abs(lat)<=90&&Math.abs(lon)<=180) return {kind:"confirmed",lat,lon,source:"google_place"};
  }

  // 3) Query parameters that explicitly contain coordinates.
  try{
    const u=new URL(raw);
    for(const key of ["q","query","ll"]){
      const value=u.searchParams.get(key);
      if(!value) continue;
      const d=decodeURIComponent(value.replace(/\+/g," "));
      const mm=d.match(/^\s*(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)\s*$/);
      if(mm){
        const lat=Number(mm[1]), lon=Number(mm[2]);
        if(Math.abs(lat)<=90&&Math.abs(lon)<=180) return {kind:"confirmed",lat,lon,source:"query"};
      }
    }
  }catch{}

  // 4) @lat,lon can be only the viewport center.
  // Never auto-confirm it. Use it only to center the manual picker.
  m=raw.match(/@(-?\d{1,2}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)/);
  if(m){
    const lat=Number(m[1]), lon=Number(m[2]);
    if(Math.abs(lat)<=90&&Math.abs(lon)<=180) return {kind:"approximate",lat,lon,source:"viewport"};
  }

  return {kind:"none"};
}

function parseLatLonFromGoogleUrl(url){
  const result=analyzeCoordinatesFromAnyInput(url);
  return result.kind==="confirmed" ? {lat:result.lat,lon:result.lon} : null;
}


async function loadFile(file){
  $("#fileName").textContent=file.name;
  try{
    const data=JSON.parse(await file.text());
    const features=Array.isArray(data.features)?data.features:[];
    places=features.map((feature,i)=>{
      const p=feature.properties||{}, loc=p.location||{}, g=feature.geometry||{};
      const c=Array.isArray(g.coordinates)?g.coordinates:[];
      let lon=Number(c[0]), lat=Number(c[1]), source="geometry";
      const geomValid=Number.isFinite(lat)&&Number.isFinite(lon)&&!(lat===0&&lon===0)&&Math.abs(lat)<=90&&Math.abs(lon)<=180;
      if(!geomValid){
        const recovered=parseLatLonFromGoogleUrl(p.google_maps_url||"");
        if(recovered){lat=recovered.lat;lon=recovered.lon;source="google_url"}
        else{lat=null;lon=null;source="unresolved"}
      }
      const locationName=String(loc.name||"").trim();
      const queryLabel=extractQueryLabel(p.google_maps_url||"");
      const name=locationName || queryLabel || "موقع بدون اسم";
      const address=String(loc.address||"").trim();
      const resolved=Number.isFinite(lat)&&Number.isFinite(lon);
      return {
        id:i,name,address,lat,lon,source,resolved,
        originalUrl:p.google_maps_url||"",
        date:p.date||"",
        selected:resolved,
        excluded:false,
        hasOfficialName:Boolean(locationName)
      };
    });
    if(!places.length) throw new Error("لم أجد عناصر داخل features.");
    placesPanel.classList.remove("hidden");
    updateMetrics(); render();
    placesPanel.scrollIntoView({behavior:"smooth",block:"start"});
  }catch(err){alert("تعذر قراءة الملف:\n"+err.message)}
}

function updateMetrics(){
  $("#totalCount").textContent=places.length;
  $("#namedCount").textContent=places.filter(p=>p.hasOfficialName).length;
  $("#recoveredCount").textContent=places.filter(p=>p.source==="google_url").length;
  $("#unresolvedCount").textContent=places.filter(p=>!p.resolved).length;
}

function filteredPlaces(){
  const q=searchInput.value.trim().toLowerCase(), f=filterSelect.value;
  return places.filter(p=>{
    const hay=(p.name+" "+p.address).toLowerCase();
    if(q&&!hay.includes(q)) return false;
    if(f==="named"&&!p.hasOfficialName) return false;
    if(f==="unnamed"&&p.name!=="موقع بدون اسم") return false;
    if(f==="unresolved"&&p.resolved) return false;
    return true;
  });
}

function render(){
  placesList.innerHTML="";
  filteredPlaces().forEach(p=>{
    const row=document.createElement("div");row.className="place"+(!p.resolved?" unresolved":"")+(p.excluded?" excluded":"");
    const check=document.createElement("input");check.type="checkbox";check.className="place-check";check.checked=p.selected&&!p.excluded;check.disabled=!p.resolved||p.excluded;
    check.onchange=()=>{p.selected=check.checked;updateStats()};
    const main=document.createElement("div");main.className="place-main";
    const name=document.createElement("div");name.className="place-name";name.textContent=p.name;
    if(p.source==="google_url"){const b=document.createElement("span");b.className="badge";b.textContent="تم استرجاع الإحداثيات";name.appendChild(b)}
    if(!p.resolved){const b=document.createElement("span");b.className="badge warn";b.textContent="تحتاج مراجعة";name.appendChild(b)}
    if(p.excluded){const b=document.createElement("span");b.className="badge excluded";b.textContent="مستبعد";name.appendChild(b)}
    const address=document.createElement("div");address.className="place-address";address.textContent=p.address||(!p.resolved?"لا توجد إحداثيات قابلة للاستخراج تلقائيًا":"");
    const coords=document.createElement("div");coords.className="place-coords";coords.textContent=p.resolved?`${p.lat.toFixed(6)}, ${p.lon.toFixed(6)}`:"—";
    main.append(name,address,coords);
    const preview=document.createElement("button");preview.className="preview-btn";preview.textContent="📍 معاينة";preview.onclick=()=>showPreview(p.id);
    row.append(check,main,preview);placesList.append(row);
  });
  updateStats();
}

function updateStats(){
  const convertible=places.filter(p=>p.resolved&&!p.excluded), chosen=convertible.filter(p=>p.selected).length;
  stats.textContent=`${chosen} من ${convertible.length} محدد`;
  const unresolved=places.filter(p=>!p.resolved&&!p.excluded).length;
  const excluded=places.filter(p=>p.excluded).length;
  summary.textContent=`سيتم تصدير ${chosen} موقع`+(unresolved?` — ${unresolved} تحتاج مراجعة`:"")+(excluded?` — ${excluded} مستبعد`:"");
  selectAll.checked=chosen===convertible.length&&convertible.length>0;
  selectAll.indeterminate=chosen>0&&chosen<convertible.length;
  exportBtn.disabled=chosen===0;
}

selectAll.onchange=()=>{places.forEach(p=>{if(p.resolved&&!p.excluded)p.selected=selectAll.checked});render()};
searchInput.oninput=render; filterSelect.onchange=render;

function appleUrl(p){
  const q=encodeURIComponent(p.name==="موقع بدون اسم"?"":p.name);
  return `https://maps.apple.com/?q=${q}&ll=${encodeURIComponent(p.lat+","+p.lon)}`;
}
function osmEmbedUrl(p){
  const delta=.006;
  const left=p.lon-delta,right=p.lon+delta,bottom=p.lat-delta,top=p.lat+delta;
  return `https://www.openstreetmap.org/export/embed.html?bbox=${left}%2C${bottom}%2C${right}%2C${top}&layer=mapnik&marker=${p.lat}%2C${p.lon}`;
}


function loadLeaflet(){
  if(window.L) return Promise.resolve(window.L);
  if(leafletPromise) return leafletPromise;

  leafletPromise=new Promise((resolve,reject)=>{
    if(!document.querySelector('link[data-leaflet]')){
      const css=document.createElement("link");
      css.rel="stylesheet";
      css.href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
      css.integrity="sha256-p4NxAoJBhIINfQ3yn5af+fQZOS8Kxy7BEhGxQz5Y4I=";
      css.crossOrigin="";
      css.dataset.leaflet="1";
      document.head.appendChild(css);
    }

    const script=document.createElement("script");
    script.src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
    script.integrity="sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=";
    script.crossOrigin="";
    script.onload=()=>resolve(window.L);
    script.onerror=()=>reject(new Error("تعذر تحميل مكتبة الخريطة. تأكد من اتصال الإنترنت."));
    document.head.appendChild(script);
  });
  return leafletPromise;
}

function resetManualPicker(){
  pendingPicked=null;
  approximateCenter=null;
  pickedCoords.textContent="لم يتم اختيار نقطة بعد";
  confirmPicked.disabled=true;
  manualPicker.classList.add("hidden");

  if(pickerMap){
    pickerMap.remove();
    pickerMap=null;
    pickerMarker=null;
  }
  pickerMapEl.innerHTML="";
}

async function openManualPicker(center){
  approximateCenter=center;
  manualPicker.classList.remove("hidden");
  pickerMapEl.innerHTML='<div class="manual-map-loading">جارٍ تحميل الخريطة…<br><small>المركز الظاهر تقريبي فقط، ولن يتم اعتماده تلقائيًا.</small></div>';

  try{
    const L=await loadLeaflet();

    if(pickerMap){
      pickerMap.remove();
      pickerMap=null;
      pickerMarker=null;
    }
    pickerMapEl.innerHTML="";

    pickerMap=L.map(pickerMapEl).setView([center.lat,center.lon], 16);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",{
      maxZoom:19,
      attribution:'&copy; OpenStreetMap contributors'
    }).addTo(pickerMap);

    pickerMap.on("click",e=>{
      pendingPicked={lat:e.latlng.lat,lon:e.latlng.lng};
      if(pickerMarker) pickerMarker.setLatLng(e.latlng);
      else pickerMarker=L.marker(e.latlng).addTo(pickerMap);

      pickedCoords.textContent=`${pendingPicked.lat.toFixed(7)}, ${pendingPicked.lon.toFixed(7)}`;
      confirmPicked.disabled=false;
    });

    setTimeout(()=>pickerMap.invalidateSize(),100);
  }catch(err){
    pickerMapEl.innerHTML=`<div class="manual-map-loading">⚠️ ${err.message}</div>`;
  }
}

function applyRecoveredCoordinates(coords,sourceLabel){
  if(!draftPlace)return;

  draftPlace.lat=coords.lat;
  draftPlace.lon=coords.lon;
  draftPlace.resolved=true;
  draftPlace.source="manual";
  draftPlace.selected=true;

  previewCoords.textContent=`${draftPlace.lat}, ${draftPlace.lon}`;
  previewStatus.textContent=sourceLabel;
  openApple.href=appleUrl(draftPlace);
  openApple.classList.remove("hidden");

  mapArea.innerHTML=`<div class="map-placeholder"><div><strong>📍 تم استعادة الموقع مؤقتًا</strong><p>يمكنك معاينته الآن. لن يتغير الموقع الأصلي حتى تضغط «حفظ التعديلات».</p><button class="secondary" id="loadMapBtn">تحميل المعاينة على الخريطة</button></div></div>`;
  $("#loadMapBtn").onclick=()=>{mapArea.innerHTML=`<iframe class="map-frame" src="${osmEmbedUrl(draftPlace)}" loading="lazy" referrerpolicy="no-referrer"></iframe>`};
}

function showPreview(id){
  const original=places.find(x=>x.id===id);if(!original)return;

  activeId=id;
  draftPlace={...original};

  previewTitle.textContent=draftPlace.name;
  previewAddress.textContent=draftPlace.address||"";
  previewCoords.textContent=draftPlace.resolved?`${draftPlace.lat}, ${draftPlace.lon}`:"لا توجد إحداثيات مستخرجة";

  if(draftPlace.excluded){
    previewStatus.textContent="مستبعد";
  }else if(draftPlace.resolved){
    previewStatus.textContent=draftPlace.source==="google_url"
      ?"إحداثيات مستخرجة من رابط Google"
      :draftPlace.source==="manual"
        ?"تمت الاستعادة يدويًا"
        :"إحداثيات أصلية";
  }else{
    previewStatus.textContent="تحتاج مراجعة";
  }

  renameInput.value=draftPlace.name==="موقع بدون اسم"?"":draftPlace.name;
  openGoogle.href=draftPlace.originalUrl||"#";
  openGoogle.classList.toggle("hidden",!draftPlace.originalUrl);

  if(draftPlace.resolved){
    openApple.href=appleUrl(draftPlace);
    openApple.classList.remove("hidden");
    mapArea.innerHTML=`<div class="map-placeholder"><div><strong>📍 الموقع جاهز للمعاينة</strong><p>للحفاظ على الخصوصية، لن يتم الاتصال بخدمة خرائط خارجية حتى تضغط الزر.</p><button class="secondary" id="loadMapBtn">تحميل المعاينة على الخريطة</button></div></div>`;
    $("#loadMapBtn").onclick=()=>{mapArea.innerHTML=`<iframe class="map-frame" src="${osmEmbedUrl(draftPlace)}" loading="lazy" referrerpolicy="no-referrer"></iframe>`};
  }else{
    openApple.classList.add("hidden");
    mapArea.innerHTML=`<div class="unresolved-box"><h3>⚠️ هذا الموقع يحتاج مراجعة</h3><p>يمكنك استعادته من رابط Google أو استبعاده. لن يُحفظ أي تغيير إلا بعد الضغط على «حفظ التعديلات».</p></div>`;
  }

  manualRecovery.classList.toggle("hidden",draftPlace.resolved||draftPlace.excluded);
  recoveryInput.value="";
  recoveryMessage.textContent="";
  recoveryMessage.className="recovery-message";
  resetManualPicker();

  const excludeBtn=$("#excludePlace");
  excludeBtn.textContent=draftPlace.excluded?"إلغاء استبعاد الموقع":"استبعاد هذا الموقع";
  excludeBtn.classList.toggle("active",draftPlace.excluded);

  modal.classList.remove("hidden");
}

$("#recoverBtn").onclick=async()=>{
  if(!draftPlace)return;
  const result=analyzeCoordinatesFromAnyInput(recoveryInput.value);

  recoveryMessage.className="recovery-message";

  if(result.kind==="confirmed"){
    recoveryMessage.textContent="✓ تم العثور على إحداثيات مؤكدة. اضغط «حفظ التعديلات» لاعتمادها.";
    recoveryMessage.className="recovery-message ok";
    resetManualPicker();
    applyRecoveredCoordinates(
      {lat:result.lat,lon:result.lon},
      "استعادة جاهزة للحفظ"
    );
    return;
  }

  if(result.kind==="approximate"){
    recoveryMessage.textContent="وجدت مركز عرض الخريطة فقط. لن أعتمده كموقع. حدّد النقطة الصحيحة بنفسك على الخريطة.";
    await openManualPicker({lat:result.lat,lon:result.lon});
    return;
  }

  recoveryMessage.textContent="لم أجد إحداثيات مؤكدة أو مركز خريطة في الرابط. جرّب نسخ الرابط كاملًا من شريط العنوان في Google Maps.";
  recoveryMessage.className="recovery-message err";
  resetManualPicker();
};

confirmPicked.onclick=()=>{
  if(!draftPlace||!pendingPicked)return;

  applyRecoveredCoordinates(
    {lat:pendingPicked.lat,lon:pendingPicked.lon},
    "تحديد يدوي جاهز للحفظ"
  );

  recoveryMessage.textContent="✓ تم اختيار النقطة مؤقتًا. اضغط «حفظ التعديلات» لاعتمادها.";
  recoveryMessage.className="recovery-message ok";
  resetManualPicker();
};

function closeModal(){resetManualPicker();draftPlace=null;modal.classList.add("hidden");activeId=null}
$("#closeModal").onclick=closeModal;
$("#excludePlace").onclick=()=>{
  if(!draftPlace)return;

  draftPlace.excluded=!draftPlace.excluded;
  if(draftPlace.excluded){
    draftPlace.selected=false;
    previewStatus.textContent="مستبعد — بانتظار الحفظ";
  }else{
    if(draftPlace.resolved) draftPlace.selected=true;
    previewStatus.textContent=draftPlace.resolved?"إلغاء الاستبعاد — بانتظار الحفظ":"تحتاج مراجعة";
  }

  manualRecovery.classList.toggle("hidden",draftPlace.resolved||draftPlace.excluded);

  const btn=$("#excludePlace");
  btn.textContent=draftPlace.excluded?"إلغاء استبعاد الموقع":"استبعاد هذا الموقع";
  btn.classList.toggle("active",draftPlace.excluded);
};

$("#saveName").onclick=()=>{
  if(!draftPlace||activeId===null)return;
  const original=places.find(x=>x.id===activeId);if(!original)return;

  const v=renameInput.value.trim();
  if(v) draftPlace.name=v;

  Object.assign(original,draftPlace);

  updateMetrics();
  render();
  closeModal();
};

function esc(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[c]))}

exportBtn.onclick=()=>{
  const chosen=places.filter(p=>p.resolved&&p.selected&&!p.excluded);if(!chosen.length)return;
  const cards=chosen.map(p=>`<article class="card"><div><strong>${esc(p.name)}</strong>${p.address?`<span>${esc(p.address)}</span>`:""}<small>${p.lat.toFixed(6)}, ${p.lon.toFixed(6)}</small></div><a href="${appleUrl(p)}" target="_blank" rel="noopener">فتح في خرائط Apple</a></article>`).join("");
  const out=`<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>مواقعي في خرائط Apple</title><style>body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;background:#f5f5f7;margin:0;color:#1d1d1f}.wrap{max-width:800px;margin:auto;padding:24px}h1{font-size:26px}p{color:#666}.card{background:#fff;border:1px solid #e5e5e8;border-radius:16px;padding:14px;margin:10px 0;display:flex;justify-content:space-between;align-items:center;gap:12px}.card div{min-width:0}.card strong{display:block}.card span{display:block;color:#666;font-size:13px;margin-top:4px}.card small{display:block;color:#888;direction:ltr;text-align:right;margin-top:5px}.card a{background:#007aff;color:#fff;text-decoration:none;padding:9px 12px;border-radius:10px;white-space:nowrap}@media(max-width:520px){.card{align-items:stretch;flex-direction:column}.card a{text-align:center}}</style></head><body><main class="wrap"><h1>📍 مواقعي في خرائط Apple</h1><p>${chosen.length} موقع</p>${cards}</main></body></html>`;
  const blob=new Blob([out],{type:"text/html;charset=utf-8"});
  const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="my_apple_maps.html";a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),1000);
};


// v8 — Google Takeout help dialog.
// It opens from the fixed bottom button and closes only from ×.
const takeoutHelpBtn=document.querySelector("#takeoutHelpBtn");
const takeoutHelpModal=document.querySelector("#takeoutHelpModal");
const closeTakeoutHelp=document.querySelector("#closeTakeoutHelp");
if(takeoutHelpBtn&&takeoutHelpModal&&closeTakeoutHelp){
  takeoutHelpBtn.addEventListener("click",()=>takeoutHelpModal.classList.remove("hidden"));
  closeTakeoutHelp.addEventListener("click",()=>takeoutHelpModal.classList.add("hidden"));
}
