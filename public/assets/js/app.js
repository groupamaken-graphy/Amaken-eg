/* عنوان التاب وكارت المشاركة من نفس مصدر الـSEO (share-titles.js)، عشان
   اللي بيتبعت على واتساب يبقى هو نفسه اللي في التاب وكارت اللينك. */
function shareMeta(routePath){
 const all=window.AMAKEN_SHARE||{};
 return all[routePath]||null;
}
function setPageTitle(routePath,fallback){
 const meta=shareMeta(routePath);
 document.title=(meta&&meta.t)||fallback;
}
const {sessions,heroFiles,V2,placeDirectory,placePhotoCount,placeSearchAliases,SESSION_OWN_FOLDER,FOLDER_PICKS,PHOTOGRAPHER_PAGES,FOLDER_FILES}=window.AMAKEN_DATA;
/* مصدر الأماكن واحد: اللوحة بتحقن نسختها في الصفحة (AMAKEN_DB_PLACES)، ودي اللي بتظهر للزائر.
   الاسم والمنطقة والوصف والتصنيف والإحداثيات بتتحدّث من اللوحة، والنشر بيتشال من اللوحة كمان.
   اللي مش في اللوحة بيفضل على بياناته في الملف، ومفيش مكان بيضيع في الاتجاهين. */
(function applyPanelPlaces(){
 const rows=Array.isArray(window.AMAKEN_DB_PLACES)?window.AMAKEN_DB_PLACES:[];
 if(!rows.length)return;
 const byId=new Map((placeDirectory||[]).map(place=>[place.id,place]));
 for(const row of rows){
  const place=byId.get(row.id);
  if(!place)continue;
  if(row.name)place.name=row.name;
  if(row.area)place.area=row.area;
  if(row.description)place.description=row.description;
  if(row.category)place.category=row.category;
  if(row.kind)place.kind=row.kind;
  /* مميزات المكان وقواعده وشارة «مكان متأكد» بتيجي من اللوحة بس. */
  if(row.features&&typeof row.features==="object")place.features=row.features;
  if(row.rules&&typeof row.rules==="object")place.rules=row.rules;
  if(row.verified===true)place.verified=true;
  if(Array.isArray(row.coordinates)&&row.coordinates.length===2&&row.coordinates.every(Number.isFinite))place.coordinates=row.coordinates;
  /* النشر: اللوحة تقدر تخفي مكان، لكن ما بتظهرش مكان مخفي في الملف ومالوش صور. */
  if(row.published===false)place.published=false;
 }
})();
/* الجلسات المضافة من لوحة الإدارة بتيجي من قاعدة البيانات قبل الملف ده، وبتتقرأ زي أي جلسة تانية. */
if(Array.isArray(window.AMAKEN_DB_SESSIONS)&&window.AMAKEN_DB_SESSIONS.length){
 for(const added of window.AMAKEN_DB_SESSIONS){
  if(!added||!added.id||sessions.some(s=>s.id===added.id))continue;
  sessions.push(added);
 }
}
/* المناسبة اللي بتتعدل من اللوحة على جلسات الكود: القيمة دي تغلب قيمة الكود،
   ولو مفيش تعديل الجلسة بتفضل زي ما هي بالظبط. */
(function(){
 const overrides=window.AMAKEN_SESSION_OVERRIDES||{};
 for(const id in overrides){
  const value=String(overrides[id]||"").trim();
  if(!value)continue;
  const target=sessions.find(item=>item&&item.id===id);
  if(target)target.occasion=value;
 }
})();
;
const base="/photographers/ibrahim-matar";
// Places the owner asked to keep off the live site until their map pins are confirmed exactly.
// Unpublishing is this list only: no record, photo or folder is removed, so restoring one is deleting its id here.
const hiddenPlaceIds=["panorama-place","el-makan","hawa-palace","salahdin-citadel","al-azhar-park-place"];
const isHiddenPlace=id=>hiddenPlaceIds.includes(String(id||""));
const isLiveSession=s=>!isHiddenPlace(s.placeId)&&s.published!==false;
const photographerPageFor=name=>name==="Karem Ahmed"?"/photographers/karem-ahmed/":name==="محمود عادل"?"/photographers/mahmoud-adel/":name==="فريق بورتو سيشن"?"/photographers/porto-session/":name==="فريق فلامنجو"?"/photographers/flamingo-team/":name==="إبراهيم مطر"?base+"/":null;
;
const imageFolder=s=>s.imageFolder||s.id;
const cleanAddress=value=>String(value||"").replace(/\s+\d{5,7}(?=[.،,]?$)/,"").replace(/[.،,]\s*$/,"").replace(/سعد سليم،\s*سعد سليم/,"سعد سليم");
// Strip display-only digits without changing venue records, coordinates, search, or booking destinations.
const publicCopy=value=>String(value??"").replace(/مدخل\s+[1١۱](?!\p{Nd})/gu,"المدخل الأول").replace(/\p{Nd}+(?:[.,]\p{Nd}+)*/gu,"").replace(/\s{2,}/g," ").replace(/^\s*[,،.:؛–-]+\s*|\s*[,،.:؛–-]+\s*$/g,"").trim();
const publicAddress=value=>publicCopy(cleanAddress(value));
const normalizeSearchText=value=>window.AMAKEN_SEARCH.normalize(value);
const matchesSearch=(query,values)=>window.AMAKEN_SEARCH.matchesSearch(query,values);
const hasVerifiedCoordinates=record=>Array.isArray(record.coordinates)&&record.coordinates.length===2&&record.coordinates.every(Number.isFinite)&&!/(قيد التأكيد|قيد المراجعة|غير مؤكد)/.test(String(record.area||""));
const hasLocalGallery=s=>s.id!=="mosheer"||Boolean(s.photoFiles?.length);
const img=s=>`/images/sessions/${imageFolder(s)}/${s.photoFiles?.[0]||heroFiles[s.id]||"cover.webp"}`;
const sessionCardFiles={"porto":"card.webp"};
const placeNameForCard=s=>publicCopy((getSessionPlace(s)||{}).name||s.name);
const cardImg=s=>`/images/sessions/${imageFolder(s)}/${sessionCardFiles[imageFolder(s)]||s.photoFiles?.[0]||heroFiles[s.id]||"cover.webp"}`;
/* تسميات عربية لأنواع الأماكن والجلسات — كانت إنجليزي في الكروت */
const KIND_AR={"ARCHITECTURE & ELEGANCE":"عمارة وأناقة","ARCHITECTURE":"عمارة","CLASSIC LOCATION":"مكان كلاسيكي","EVENT VENUE":"مكان مناسبات","HISTORIC LANDMARK":"معلم تاريخي","HOTEL LOCATION":"فندق","LUXURY VILLA":"فيلا فاخرة","OPEN AIR LOCATION":"مكان مفتوح","OPEN AIR":"مكان مفتوح","PALACE LOCATION":"قصر","PANORAMIC VENUE":"مكان بانورامي","PARK LOCATION":"حديقة","PHOTOGRAPHY LOCATION":"مكان تصوير","PHOTOGRAPHY SESSION":"جلسة تصوير","PRIVATE VILLA":"فيلا خاصة","RESORT LOCATION":"منتجع","RIVERSIDE LOCATION":"على النيل","URBAN LOCATION":"مكان حضري","VILLA LOCATION":"فيلا","VILLA SESSION":"جلسة فيلا"};
/* أقصر اسم للمنطقة: areaShort لو موجود، وإلا آخر جزء من العنوان من غير رقم.
   بيستخدم في كارت المكان وتحت اسم المكان. */
function placeKindLabel(place){
 return kindAr(place&&place.kind||"").replace(/^جلسة\s+/,"");
}
/* وسم النوع بيتشال لو اسم المكان نفسه فيه كلمة النوع («فيلا ريحانة» مش محتاجة وسم «فيلا»)،
   وبيفضل لما النوع يضيف معلومة جديدة («بلازا لوكيشن» + «مكان حضري»). */
function placeTypeTag(place){
 const label=placeKindLabel(place);
 if(!label)return "";
 /* الأنواع العامة مش معلومة: «مكان تصوير» أو «مكان» مش بتقول حاجة للزائر */
 if(/^(مكان تصوير|مكان|جلسة|غير محدد)$/.test(label))return "";
 const name=String(place&&place.name||"");
 const words=label.split(/\s+/).filter(w=>w.length>2);
 if(!words.length)return label;
 return words.some(w=>name.includes(w))?"":label;
}
function placeShortArea(place){
 const direct=String(place&&place.areaShort||"").trim();
 const parts=String(place&&place.area||"").split("،").map(x=>x.replace(/\s*\d{5,7}\s*$/,"").trim()).filter(Boolean);
 const district=parts.filter(x=>!/^محافظة/.test(x)).pop()||"";
 const short=direct||district.replace(/^قسم\s+/,"");
 if(!short)return "";
 /* لو اللي طلع عنوان أو رقم مش اسم منطقة، نرجع للمحافظة */
 if(short.length>24||/شارع|طريق|—|\d/.test(short)){
  const region=placeRegionOf(place);
  if(region&&region!=="غير محدد")return region;
 }
 return short;
}
const kindAr=value=>KIND_AR[String(value||"").trim().toUpperCase()]||publicCopy(value);
/* مقاسات الصور: الأصل بيفضل زي ما هو، وجنبه نسختين أصغر (480 و960) بيتولّدوا
   بـ scripts/sizes.mjs. الموبايل بينزّل الأصغر، والديسكتوب بيفضل على 960 أو الأصل. */
const IMG_SIZES=window.IMAGE_SIZES||{};
/* مفاتيح المقاسات متخزنة بالشكل المشفّر (%20)، والمسارات بتيجي أحيانًا بمسافة عادية،
   فبنقفل الاتنين على نفس الصورة عشان الصور اللي في اسمها مسافة متضيعش نسختها الصغيرة. */
const imgSize=src=>{
 if(!src)return 0;
 let hit=IMG_SIZES[src]||IMG_SIZES[src.replace(/ /g,"%20")]||IMG_SIZES[encodeURI(src)];
 if(!hit){try{hit=IMG_SIZES[decodeURIComponent(src)]||0;}catch{hit=0;}}
 return hit||0;
};
const respAttrs=(src,phoneVw,deskVw,onlySmall,midVw)=>{
 const w=imgSize(src);
 if(!w)return "";
 const base=src.replace(/\.webp$/i,"");
 /* المسافة في اسم الملف بتقطع الـ srcset، فلازم تتحول %20 */
 /* المسار ممكن ييجي مشفّر (%20) أو بمسافة عادية؛ لازم نفكّه الأول قبل ما نشفّره،
    وإلا % بتبقى %25 والنسخة الصغيرة بتطلب عنوان مش موجود. */
 const enc=u=>{let v=u;try{v=decodeURIComponent(u);}catch{}return encodeURI(v).replace(/#/g,"%23");};
 const cand=enc(base)+'.400.webp 400w, '+enc(base)+'.480.webp 480w, '+enc(base)+'.960.webp 960w'+(onlySmall?'':', '+enc(src)+' '+w+'w');
 const sizes=midVw?'(max-width:720px) '+phoneVw+'vw, (max-width:1100px) '+midVw+'vw, '+deskVw+'vw':'(max-width:720px) '+phoneVw+'vw, '+deskVw+'vw';
 return ' srcset="'+cand+'" sizes="'+sizes+'"';
};
const fullAttr=src=>imgSize(src)?' data-full="'+src+'"':"";
/* مسارات الصور: المسافة في اسم الملف لازم تتحول %20 في src كمان، مش في srcset بس. */
const encPath=u=>{let v=String(u||"");try{v=decodeURIComponent(v);}catch{}return encodeURI(v).replace(/#/g,"%23");};
/* جمع عربي صح: ١، ٢، ٣–١٠، ١١+. */
const arCount=(n,one,two,many,single)=>n===1?one:n===2?two:(n>=3&&n<=10?n+" "+many:n+" "+single);
/* «من كذا جنيه»: أقل سعر باقة للجلسة أو للمكان (أقل سعر بين باقاته وباقات جلساته).
   مفيش باقات = مفيش سطر خالص. الأرقام نفسها ما بتتغيرش، بنعرض أقل واحد بس. */
const packagePrices=entity=>{
  const own=(entity&&entity.packages)||[];
  return own.map(pk=>Number(String((pk&&pk.price)||"").replace(/[^\d.]/g,""))).filter(n=>n>0);
};
const minPackagePrice=entity=>{
  const prices=packagePrices(entity);
  if(!prices.length)return 0;
  return Math.min.apply(null,prices);
};
const minPriceOfPlace=place=>{
  const own=packagePrices(place);
  const fromSessions=((typeof sessions!=="undefined"&&sessions)||[]).filter(x=>x.placeId===(place&&place.id)&&!x.hidden).flatMap(x=>packagePrices(x));
  const all=own.concat(fromSessions);
  return all.length?Math.min.apply(null,all):0;
};
/* «من ٨٠٠ جنيه» — الأرقام بفواصل زي باقي الموقع. */
const priceFromLabel=n=>"من "+String(n)+" جنيه";
/* ترتيب المكان بعدد الجلسات المصورة فيه: الأول «الأكتر تصويرًا»، والتاني والتالت رقم.
   مفيش رقم بيتألف: الترتيب محسوب من عدد الجلسات المنشورة فعلًا. */
let placeShotRankMap=null;
const placeShotRank=id=>{
  if(!placeShotRankMap){
    const all=(typeof placeDirectory!=="undefined"&&placeDirectory)||[];
    const liveSessions=(typeof sessions!=="undefined"&&sessions)||[];
    const list=all.filter(x=>isPublishedPlace(x)).map(x=>({id:x.id,n:liveSessions.filter(s=>s.placeId===x.id&&isLiveSession(s)&&!s.hidden).length}))
      .filter(x=>x.n>0).sort((a,b)=>b.n-a.n||String(a.id).localeCompare(String(b.id)));
    const map={};
    list.forEach((x,i)=>{map[x.id]={pos:i+1,total:list.length,n:x.n};});
    placeShotRankMap=map;
  }
  return placeShotRankMap[id]||null;
};
const placeRankBadge=id=>{
  const r=placeShotRank(id);
  if(!r||r.total<3)return "";
  if(r.pos===1)return '<span class="place-rank place-rank-top">الأكتر تصويرًا</span>';
  if(r.pos<=3)return '<span class="place-rank">#'+arDigits(r.pos)+' من '+arDigits(r.total)+'</span>';
  return "";
};
const card=(s,vertical=false)=>`<a id="session-card-${s.id}${vertical?"-profile":""}" class="${vertical?"vertical-card":"session-card"}" href="/sessions/${s.id}/"><div class="card-photo"><img src="${encPath(cardImg(s))}"${respAttrs(cardImg(s),42,20)}${fullAttr(cardImg(s))} alt="${s.name} | جلسة تصوير ${s.photographer||"إبراهيم مطر"}" loading="lazy" decoding="async" onerror="this.remove()"><span class="photo-placeholder">A</span><span class="card-photo-tag">جلسة تصوير</span>${newSessionIds.includes(s.id)?'<span class="new-badge">جديد</span>':''}</div><div class="card-meta"><small>${kindAr(s.kind)}</small><h3>${publicCopy(s.name)}</h3><p>${publicAddress(s.area)}</p>${minPackagePrice(s)?'<span class="card-from">'+priceFromLabel(minPackagePrice(s))+'</span>':""}<div class="card-open"><span>شاهد تفاصيل الجلسة</span><span>←</span></div></div></a>`;
const enCard=s=>`<a class="vertical-card" href="/sessions/${s.id}/"><div class="card-photo"><img src="${cardImg(s)}" alt="${escapePlaceHtml(s.name)}" loading="lazy" decoding="async" onerror="this.remove()"><span class="photo-placeholder">A</span><span class="card-photo-tag">AMAKEN · SESSION</span></div><div class="card-meta"><small>${escapePlaceHtml(s.kind)}</small><h3>${escapePlaceHtml(s.name)}</h3><p>${escapePlaceHtml(s.area)}</p><div class="card-open"><span>View session</span><span>→</span></div></div></a>`;
/* ===== v2 design (approved 21 Dec 2026): photo-first card + full-width cover ===== */
;
const V2PIN='<svg class="pin" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M12 21s7-6.1 7-11a7 7 0 1 0-14 0c0 4.9 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/></svg>';
const SC_PIN='<svg class="sc-pin" viewBox="5 3 14 18" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><path d="M12 21s7-6.1 7-11a7 7 0 1 0-14 0c0 4.9 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/></svg>';
/* رقم المكان نفسه (فريق المكان) من بيانات الموقع — مش رقم المصور الافتراضي.
   لو فريق المكان مش متسجل برقم واحد واضح، بنرجع فاضي ومبنخترعش رقم. */
const DEFAULT_PHOTOGRAPHER_PHONE="201069216204";
function venuePhoneFor(place){
 const teams=sessions.filter(x=>x.placeId===place.id&&/^فريق /.test(String(sessionPhotographer(x)||""))).map(x=>String((x.booking&&x.booking.phone)||x.phone||"").replace(/[^0-9]/g,"")).filter(v=>/^20[0-9]{10}$/.test(v));
 if(!teams.length)return "";
 const own=teams.filter(v=>v!==DEFAULT_PHOTOGRAPHER_PHONE);
 const pick=own.length?own[0]:teams[0];
 return /^20[0-9]{10}$/.test(pick)?pick:"";
}
/* كل الطلبات بقت فورم + إيميل: مفيش لينك واتساب بيتبني في الموقع خالص. */
/* لينك واتساب بيتبني من رقم الجلسة أو المكان نفسه — الزائر بيدوس عليه بنفسه،
   فمفيش نافذة بتتقفل من مانع النوافذ. */
/* على الموبايل بنفتح تطبيق واتساب نفسه بمخطط whatsapp:// — لينك wa.me بيفتح صفحة
   بين الموقع والتطبيق («فتح التطبيق / التنزيل») والزائر بيدوس تاني. على الكمبيوتر
   بيفضل wa.me. الرسالة مقصوصة عند حد آمن عشان اللينك مايتقطعش. */
const waIsMobile=(()=>{try{return /Android|iPhone|iPad|iPod|Mobile|Windows Phone|Opera Mini/i.test(navigator.userAgent||"");}catch{return false;}})();
const WA_MAX_ENCODED=1500;
function waText(text){
 const lines=String(text||"").split("\n");
 let out=lines.join("\n");
 if(encodeURIComponent(out).length<=WA_MAX_ENCODED)return out;
 /* لو الرسالة طويلة: نشيل الملاحظات الأول، وبعدها نقصر السطور الطويلة. */
 const trimmed=lines.filter(line=>!line.startsWith("ملاحظات")).map(line=>line.length>120?line.slice(0,120):line);
 out=trimmed.join("\n");
 while(encodeURIComponent(out).length>WA_MAX_ENCODED&&out.length>200)out=out.slice(0,out.length-40);
 return out;
}
function waLink(phone,text){
 const num=String(phone||"").replace(/[^0-9]/g,"");
 const body=encodeURIComponent(waText(text));
 return waIsMobile?("whatsapp://send?phone="+num+"&text="+body):("https://wa.me/"+num+"?text="+body);
}
/* شاشة النهاية: الطلب اتسجل واتبعت إيميل، والزائر بيدوس زرار واحد يبعت التفاصيل على واتساب. */
/* اسم اللي الزائر بيكلمه على واتساب — المصور أو فريق المكان — عشان يعرف بيكلم مين
   قبل ما يدوس. لو الاسم مش موجود، بنقول «المصور أو فريق المكان» زي الأول. */
function bookingWhoName(){
 const who=String((typeof bookingState!=="undefined"&&bookingState&&bookingState.photographer)||"").trim();
 return who;
}
function bookingWhoTo(){
 const who=bookingWhoName();
 return who?("ل"+who):"للمصور أو فريق المكان";
}
function bookingShowDone(modal,opts){
 const form=modal.querySelector("#bookingForm");
 const done=modal.querySelector("#bookingDone");
 if(!form||!done)return;
 form.classList.add("booking-success");
 done.hidden=false;
 const waPhone=String((opts.wa&&opts.wa.phone)||"").replace(/[^0-9]/g,"");
 const waBtn=/^20[0-9]{10}$/.test(waPhone)
  ?'<div class="request-done-wa"><a class="tile tile-primary" href="'+waLink(waPhone,opts.wa.text)+'" target="_blank" rel="noopener"><span class="tile-ico">'+TILE.chat+'<span class="tile-lbl">ابعت التفاصيل '+bookingWhoTo()+' على واتساب</span></span></a></div>'
  :'';
 done.innerHTML='<p class="request-done-title">'+escapePlaceHtml(opts.title||"وصلنا طلبك")+'</p>'
  +(opts.note?'<p class="request-done-line">'+opts.note+'</p>':'')
  +waBtn
  +(opts.manageUrl?'<p class="request-done-line"><a class="request-done-link" href="'+opts.manageUrl+'" target="_blank" rel="noopener">مشاهدة حجزي</a></p>':'');
 done.scrollIntoView({block:"center",behavior:"smooth"});
}
async function postRequest(payload){
 const response=await fetch("/api/requests",{method:"POST",credentials:"same-origin",headers:{"content-type":"application/json"},body:JSON.stringify(payload)});
 const data=await response.json().catch(()=>({}));
 if(!response.ok)throw new Error(data.error||"مقدرناش نسجل الطلب. جرّب تاني.");
 return data;
}
/* جلسة من غير باقات: السعر بالاتفاق مع المصور، وزرار واتساب على رقم الجلسة نفسه. */
/* قاعدة ٢٨ ديسمبر ٢٠٢٦ (بموافقة مسعد): زرار الحجز والباقة على الصفحات اللي بعت
   باقتها هو بس — ريحانة، فلامنجو (إبراهيم مطر)، بورتو. الباقي صفحات معلومات:
   الحجز والسعر بيتخفوا وقت التشغيل، والبيانات في الملف زي ما هي وترجع بأمر واحد. */
const BOOKING_SESSIONS=new Set(["rehana","flamingo","porto","flamingo-adel","mosheer","mosheer-2","mosheer-3","mosheer-4","loaloa-hotel","al-azhar-park","maadi-island","plaza","villa","laura","madinaty","qasr","wazir","villa-wazir-2","happiness"]);
const bookingAllowed=s=>BOOKING_SESSIONS.has(String((s&&s.id)||""));
(function hideBookingOutsideAllowed(){
 for(const s of sessions){
  if(bookingAllowed(s))continue;
  s.booking=null;s.phone=null;s.phoneDisplay=null;s.offer=null;
  s.packages=[];s.packagesLead=null;s.packagesNote=null;s.packagesFoot=null;
  s.heroBookBar=false;s.heroBook=false;
 }
 /* المكان بيفضل شايل باقته لو فيه جلسة مسموح لها بالحجز (زي بورتو). */
 const allowedPlaces=new Set(sessions.filter(bookingAllowed).map(s=>s.placeId).filter(Boolean));
 for(const p of placeDirectory||[]){
  if(allowedPlaces.has(p.id))continue;
  p.packages=[];p.booking=null;
  if(p.fees&&p.fees.book)p.fees.book=null;
 }
})();

/* الجلسة بتعرض باقات؟ باقاتها أو باقات المكان اللي بتتوارث. لو آه، مفيش سطر اتفاق:
   صفحة واحدة ميكونش فيها مسارين للسعر. */
function sessionHasPackages(s){
 if(!s)return false;
 if(Array.isArray(s.packages)&&s.packages.length)return true;
 const place=(placeDirectory||[]).find(p=>p&&p.id===s.placeId);
 return Boolean(place&&Array.isArray(place.packages)&&place.packages.length);
}
function sessionAgreeMarkup(s){
 const line='<p class="agree-line">السعر بالاتفاق مع المصور</p>';
 const btn='<div class="agree-row"><button type="button" class="agree-wa" data-book-session="'+escapePlaceHtml(s.id)+'" data-book-plan="agree"><span class="agree-ico">'+TILE.chat+'</span><span>اتفق مع المصور</span></button></div>';
 return '<section class="section-wrap session-agree">'+line+btn+'</section>';
}
/* صفحة المكان: زرار اتفاق مع المكان بس لو رقم المكان موجود في البيانات. */
/* صفحة المكان: مفيش أي كلام عن أسعار المكان دلوقتي — لا سطر ولا زرار.
   المسار موجود زي ما هو: أي مكان بيتفعّل له السطر والزرار لما يبقى في بياناته
   agreeBooking: true، يعني لما حجز المكان لوحده يبقى جاهز وتبعت تفاصيل الأماكن. */
function placeAgreeButtonOn(p){return Boolean(p&&p.agreeBooking===true);}
function placeAgreeMarkup(p){
 if(!placeAgreeButtonOn(p))return "";
 const line='<p class="agree-line">الأسعار بالاتفاق مع المكان</p>';
 const btn='<div class="agree-row"><button type="button" class="agree-wa" data-request-place="'+escapePlaceHtml(p.id)+'"><span class="agree-ico">'+TILE.chat+'</span><span>اتفق مع المكان</span></button></div>';
 return '<section class="section-wrap place-agree">'+line+btn+'</section>';
}
const v2Card=(s,eager,title,sizes)=>{const load=eager?'loading="eager" fetchpriority="high"':'loading="lazy"';
 const cfg=V2[s.id]||{};
 const photo=cfg.card||cardImg(s);
 const place=getSessionPlace(s);
 const placeName=publicCopy(place?placeDisplayName(place.name):s.name);
 const who=sessionPhotographer(s);
 /* كل كارت يبان باسمه: اسم الجلسة لو مختلف عن اسم المكان (٤ جلسات المشير كانت كلها «مسجد المشير»). */
 const cardName=title?publicCopy(title):((s.name&&place&&s.name!==place.name)?publicCopy(s.name):placeName);
 /* «مناسب لـ»: من بيانات المكان نفسه (المناسبات)، وأول تلاتة بس عشان الكارت يفضل هادي */
 const occ=(s&&s.occasion?[s.occasion]:occasionsOf(place)).slice(0,3);
 return '<a class="card-v2" href="/sessions/'+s.id+'/"><div class="c2-photo"><img src="'+photo+'"'+respAttrs(photo,(sizes&&sizes[0])||48,(sizes&&sizes[1])||32)+fullAttr(photo)+' alt="'+escapePlaceHtml(cardName)+'" '+load+' onerror="this.remove()"><span class="c2-veil"></span><div class="c2-copy"><div class="c2-place">'+V2PIN+'<h3>'+escapePlaceHtml(cardName)+'</h3></div><p class="c2-by">'+escapePlaceHtml(who)+'</p>'+(minPackagePrice(s)?'<p class="c2-from">'+priceFromLabel(minPackagePrice(s))+'</p>':"")+(occ.length?'<p class="c2-fit"><span class="c2-fit-k">مناسب لـ</span>'+occ.map(o=>'<span class="c2-fit-t">'+escapePlaceHtml(o)+'</span>').join("")+'</p>':"")+'</div></div></a>';
};
const TILE={
 grid:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>',
 calendar:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4M16 3v4M3 10h18"/></svg>',
 chat:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M21 12a8 8 0 0 1-8 8H7l-4 3v-5.5A8 8 0 1 1 21 12Z"/></svg>',
 pin:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11Z"/><circle cx="12" cy="10" r="2.6"/></svg>',
 back:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
 camera:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M3 8.5A2.5 2.5 0 0 1 5.5 6h1.9l1.2-2h6.8l1.2 2h1.9A2.5 2.5 0 0 1 21 8.5v9A2.5 2.5 0 0 1 18.5 20h-13A2.5 2.5 0 0 1 3 17.5v-9Z"/><circle cx="12" cy="13" r="3.4"/></svg>',
 leaf:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M20 4c0 9-5.5 14-11 14H5c0-8 5-13 11-13 1.5 0 3-.3 4-1Z"/><path d="M4 21c1.5-6 4.5-9.5 9-12"/></svg>',
 arch:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M4 21V9.5A5.5 5.5 0 0 1 12 4a5.5 5.5 0 0 1 8 5.5V21"/><path d="M9 21v-6a3 3 0 0 1 6 0v6"/></svg>'
};
TILE.heart='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M12 20s-7.5-4.6-7.5-9.6A4.4 4.4 0 0 1 12 7.4a4.4 4.4 0 0 1 7.5 3c0 5-7.5 9.6-7.5 9.6Z"/></svg>';
TILE.copy='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M15 5.5A1.5 1.5 0 0 0 13.5 4H6a2 2 0 0 0-2 2v7.5A1.5 1.5 0 0 0 5.5 15"/></svg>';
TILE.share='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="18" cy="5" r="2.6"/><circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="19" r="2.6"/><path d="M8.3 10.8 15.7 6.4M8.3 13.2l7.4 4.4"/></svg>';
TILE.fb='<svg viewBox="0 0 24 24"><path fill="currentColor" d="M13.5 21v-7h2.6l.4-3h-3V9.3c0-.9.3-1.3 1.4-1.3h1.7V5.2C16.2 5.1 15.3 5 14.3 5c-2.3 0-3.8 1.4-3.8 3.9V11H8v3h2.5v7h3Z"/></svg>';
TILE.people='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="9" cy="8" r="3.2"/><path d="M3.6 20c0-3 2.4-5.2 5.4-5.2s5.4 2.2 5.4 5.2"/><circle cx="17.2" cy="9" r="2.6"/><path d="M15.8 15.2c2.7.3 4.7 2.4 4.7 4.8"/></svg>';
TILE.addSession='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M2 9.2A2.5 2.5 0 0 1 4.5 6.7h1.7l1.1-1.9h5.4l1.1 1.9h1.7A2.5 2.5 0 0 1 18 9.2v7.6a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 2 16.8V9.2Z"/><circle cx="10" cy="13" r="3"/><path d="M20 2.6v5M17.5 5.1h5"/></svg>';
TILE.addPlace='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M11 21s7-6.1 7-11a7 7 0 1 0-14 0c0 4.9 7 11 7 11z"/><path d="M11 6.6v6M8 9.6h6"/></svg>';
/* كل الأزرار في الموقع بنفس الشكل: مربع، أيقونة، واسم قصير تحتها. */
const actionTile=opts=>{
 const cls="tile"+(opts.primary?" tile-primary":"")+(opts.extra?" "+opts.extra:"");
 const inner='<span class="tile-ico">'+opts.icon+'<span class="tile-lbl">'+escapePlaceHtml(opts.label)+'</span></span>';
 const attrs=opts.attrs||"";
 return opts.href?'<a class="'+cls+'" href="'+opts.href+'"'+attrs+'>'+inner+'</a>':'<button type="button" class="'+cls+'"'+attrs+'>'+inner+'</button>';
};
/* «شوف جلسة كاملة»: لينك تحت كل باقة يفتح جلسة حقيقية منشورة على الموقع.
   مدة الباقة من البيانات (durationMin) أو من اسمها، ومدة الجلسة من قاعدة الموقع
   (جلسات الفرق ٦٠ دقيقة والباقي ٩٠). لو فيه جلسة بنفس المدة بنختارها، ولو مفيش
   بنختار أقرب مدة حقيقية واللينك بيقول المدة الحقيقية بتاعتها — مفيش رقم بيتألف. */
const sessionDurationMin=s=>/^(porto|flamingo-team|flamingo-team-2)$/.test(String((s&&s.id)||""))?60:90;
const packageDurationMin=pk=>{
 const own=Number(pk&&pk.durationMin);
 if(own>=30)return own;
 const text=String((pk&&pk.name)||"")+" "+String((pk&&pk.note)||"");
 if(/ساعتين/.test(text))return 120;
 if(/ساعة ونص|ساعة ونصف/.test(text))return 90;
 if(/ساعة/.test(text))return 60;
 return null;
};
/* لافتة «مدة الجلسة:» في ملاحظة الباقة بتتشال من العرض: خانة المدة للمدة بس،
   والباقي بيفضل في مميزات الباقة زي ما مسعد كتبها. */
const pkgNoteText=note=>String(note||"").replace(/^\s*مدة\s*الجلسة\s*[:：]\s*/,"").trim();
const minutesLabel=m=>m===60?"ساعة":(m===90?"ساعة ونص":(m===120?"ساعتين":arDigits(Math.round(m/60))+" ساعات"));
const fullSessionFor=(entity,pk)=>{
 const wanted=packageDurationMin(pk);
 if(!wanted)return null;
 const pool=sessions.filter(x=>isLiveSession(x)&&!x.hidden&&(placePhotoCount[imageFolder(x)]||0)>0);
 if(!pool.length)return null;
 const exact=pool.filter(x=>sessionDurationMin(x)===wanted);
 const samePlace=x=>x.placeId===(entity.placeId||entity.id);
 const sameShooter=x=>sessionPhotographer(x)===sessionPhotographer(entity);
 /* مدة مطابقة بالظبط بس. مفيش «أقرب مدة»: لينك تحت «باقة الساعتين» بيقول
    «ساعة ونص» بيوهم إن الباقة ٩٠ دقيقة. مفيش مطابقة = مفيش لينك. */
 const pick=exact.find(samePlace)||exact.find(sameShooter)||exact[0];
 return pick?{session:pick,exact:true}:null;
};
const packagesSection=(entity,opts)=>{
 opts=opts||{};
 if(!entity||!entity.packages||!entity.packages.length)return "";
 const bookAttr=opts.bookAttr||(' data-book-place="'+escapePlaceHtml(entity.id)+'"');
 const payNote=opts.payNote||"";
 const lead=opts.lead?'<p class="package-lead">'+escapePlaceHtml(opts.lead)+'</p>':"";
 const bar=opts.noCta?"":opts.bar?'<div class="book-bar-wrap"><button type="button" class="book-bar book-bar-session"'+bookAttr+'>'+TILE.calendar+'<span>'+escapePlaceHtml(opts.bookLabel||"احجز")+'</span></button></div>'+bookTrustLine():'<div class="package-cta"><div class="tile-row">'+actionTile({icon:TILE.calendar,label:opts.bookLabel||"احجز موعد",primary:true,attrs:bookAttr})+'</div>'+bookTrustLine()+'</div>';
 return '<section class="section-wrap place-packages'+(opts.inline?" place-packages-inline":"")+'"><div class="section-heading"><div><h2>الباقات والأسعار</h2></div><span class="muted-note">زفاف وخطوبة</span></div>'+lead+'<div class="package-block"><div class="package-grid'+(opts.slider?" package-slider":"")+(opts.slider&&entity.packages.length===1?" package-slider-single":"")+'">'+entity.packages.map(pk=>'<article class="package-card'+(pk.highlight?" highlight":"")+'"><p class="package-name">'+escapePlaceHtml(pk.name)+'</p><p class="package-price"><b>'+escapePlaceHtml(pk.price)+'</b><span>جنيه</span></p>'+(pkgNoteText(pk.note)?'<p class="package-note">'+escapePlaceHtml(pkgNoteText(pk.note))+'</p>':'')+'<ul class="package-features">'+pk.features.map(f=>'<li>'+escapePlaceHtml(f)+'</li>').join("")+'</ul>'+(()=>{const full=fullSessionFor(entity,pk);if(!full)return "";const mins=sessionDurationMin(full.session);return '<a class="package-see" href="/sessions/'+encodeURIComponent(full.session.id)+'/">شوف جلسة كاملة<span class="package-see-min">'+minutesLabel(mins)+'</span></a>';})()+'</article>').join("")+'</div>'+(opts.foot?'<p class="package-foot package-addon">'+escapePlaceHtml(opts.foot)+'</p>':'')+'</div>'+(payNote?'<p class="package-pay-note">'+escapePlaceHtml(payNote)+'</p>':'')+bar+'</section>';
};

/* سطر ثقة تحت زرار الحجز: من نفس كلام شيت الحجز نفسه (مفيش دفع على الموقع، الميعاد باسمك،
   والتأكيد على واتساب) — مش وعد جديد ولا رقم تليفون. */
const bookTrustLine=(cls)=>'<p class="book-trust'+(cls?" "+cls:"")+'"><span>من غير دفع على الموقع</span><span class="book-trust-dot" aria-hidden="true">·</span><span>الميعاد بيتحجز باسمك</span><span class="book-trust-dot" aria-hidden="true">·</span><span>الحجز بيوصل للمصور أو فريق المكان</span></p>';
const actionStrip=(items,extra,opts)=>items&&items.length?'<section class="action-strip'+(extra?" "+extra:"")+'" aria-label="اجراءات الصفحة"><div class="tile-row">'+items.map(it=>{
 // زرار بصورة صغيرة بدل الأيقونة: نفس المربع، بس الوش صورة من المكان أو الجلسة.
 const below=opts&&opts.labelsBelow;
 const media=it.photo
  ?'<img src="'+escapePlaceHtml(encodeURI(it.photo))+'" alt="'+escapePlaceHtml(it.label||"")+'" loading="lazy" decoding="async" onerror="this.remove()">'
  :(it.icon||"");
 const inner=below
  ?'<span class="tile-ico'+(it.photo?" tile-photo":"")+'">'+media+'</span><span class="tile-lbl">'+escapePlaceHtml(it.label)+'</span>'
  :(it.photo
   ?'<span class="tile-ico tile-photo"><img src="'+escapePlaceHtml(encodeURI(it.photo))+'" alt="'+escapePlaceHtml(it.label||"")+'" loading="lazy" decoding="async" onerror="this.remove()"><span class="tile-lbl">'+escapePlaceHtml(it.label)+'</span></span>'
   :'<span class="tile-ico">'+it.icon+'<span class="tile-lbl">'+escapePlaceHtml(it.label)+'</span></span>');
 if(it.nativeShare)return '<button type="button" class="tile" data-native-share="'+escapePlaceHtml(it.nativeShare.url)+'" data-share-title="'+escapePlaceHtml(it.nativeShare.title)+'">'+inner+'</button>';
 if(it.tag==="button")return '<button type="button" class="tile'+(it.primary?" tile-primary":"")+'" data-book-session="'+escapePlaceHtml(it.data)+'">'+inner+'</button>';
 return '<a class="tile" href="'+it.href+'"'+(it.blank?' target="_blank" rel="noopener"':'')+(it.share?' data-share="'+escapePlaceHtml(it.share)+'"':'')+'>'+inner+'</a>';
}).join('')+'</div></section>':"";
/* بلاسهولدر مكتوب في الـHTML (data URI) للصور اللي فوق الشاشة — مش مستني ملف. */
const lqipStyle=u=>{const ph=(window.IMAGE_LQIP||{})[u];if(ph)return ' style="background-image:url(\''+ph+'\');background-size:cover;background-position:center" onerror="var p=this.parentNode;p.style.backgroundImage=this.style.backgroundImage;p.style.backgroundSize=this.style.backgroundSize;p.style.backgroundPosition=this.style.backgroundPosition;this.remove()"';const c=(window.IMAGE_COLORS||{})[u];return c?' style="background-color:'+c+'"':'';};
const coverV2=o=>{
 const pos=o.pos?' style="--cv-pos:'+o.pos+'"':'';
 const cls='cover-v2'+(o.labelTop?' cv-lt':'');
 let cta='';
 if(o.cta){
  const c=o.cta;
  const attrs=c.tag==='a'?(' href="'+c.href+'"'+(c.blank?' target="_blank" rel="noopener"':'')):(' type="button"'+(c.data?' data-book-session="'+escapePlaceHtml(c.data)+'"':''));
  cta='<'+c.tag+attrs+' class="cv-cta cv-cta-'+c.variant+'">'+escapePlaceHtml(c.label)+'</'+c.tag+'>';
 }
 const eyebrow=o.minimal?'':'<p class="eyebrow">'+escapePlaceHtml(o.eyebrow||"أماكن · مكان تصوير")+'</p>';
  const tagLine=o.tag?'<p class="cv-tag">'+escapePlaceHtml(o.tag)+'</p>':"";
  const sub=tagLine+(o.minimal?'':(o.by?'<p class="cv-by">'+escapePlaceHtml(o.by)+'</p>':''))+(o.minimal?'':(o.area?'<p class="'+(o.areaShort?'cv-area cv-area-f':'cv-area')+'">'+escapePlaceHtml(o.area)+'</p>':''))+(o.minimal?'':(o.areaShort?'<p class="cv-area cv-area-s">'+escapePlaceHtml(o.areaShort)+'</p>':''))+(o.minimal?'':(o.status||''))+(o.byLine?'<p class="cv-by cv-by-line">'+escapePlaceHtml(o.byLine)+'</p>':'');
 return '<section class="'+cls+'"'+pos+'><img class="cv-img" src="'+o.img+'"'+lqipStyle(o.img)+respAttrs(o.img,100,100)+fullAttr(o.img)+' alt="'+escapePlaceHtml(o.alt||o.name)+'" loading="eager" fetchpriority="high"><span class="cv-veil"></span><div class="cv-copy"><div class="cv-text">'+eyebrow+'<div class="cv-place">'+V2PIN+'<h1>'+escapePlaceHtml(o.name)+'</h1></div>'+sub+'</div>'+cta+'</div></section>';
};
function fitCardNames(){
 const els=document.querySelectorAll(".c2-place h3");
 for(const h of els){
  h.style.fontSize="";
  let size=parseFloat(getComputedStyle(h).fontSize)||16;
  const floor=Math.max(8,size*0.55);
  let guard=0;
  while(h.scrollWidth>h.clientWidth+1&&size>floor&&guard<40){size-=0.5;h.style.fontSize=size+"px";guard++;}
 }
}
let fitQueued=false;
function queueFit(){if(fitQueued)return;fitQueued=true;requestAnimationFrame(()=>{fitQueued=false;fitCardNames();});}
document.addEventListener("DOMContentLoaded",()=>{
 const m=document.querySelector("main");
 if(m)new MutationObserver(queueFit).observe(m,{childList:true,subtree:true});
 queueFit();
});
if(document.fonts&&document.fonts.ready)document.fonts.ready.then(queueFit);
window.addEventListener("resize",queueFit);
const rail=document.querySelector("#homeSessions");
// Home sessions rail: Ibrahim Matar's sessions only. Mahmoud Adel has his own block below.
const sessionPhotographer=s=>s.photographer||"إبراهيم مطر";
if(rail)rail.innerHTML=sessions.filter(s=>isLiveSession(s)&&hasLocalGallery(s)&&sessionPhotographer(s)==="إبراهيم مطر").map(s=>card(s)).join("");
document.querySelectorAll("[data-scroll]").forEach(b=>b.addEventListener("click",()=>rail?.scrollBy({left:(b.dataset.scroll==="next"?1:-1)*310,behavior:"smooth"})));
const siteHeader=document.querySelector(".site-header"), menuToggle=siteHeader?.querySelector(".menu-toggle"), siteNav=siteHeader?.querySelector("nav");
function setMenu(open){siteHeader?.classList.toggle("menu-open",open);menuToggle?.setAttribute("aria-expanded",String(open));}
menuToggle?.addEventListener("click",()=>setMenu(!siteHeader.classList.contains("menu-open")));
siteNav?.addEventListener("click",e=>{if(e.target.closest("a"))setMenu(false);});
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&siteHeader?.classList.contains("menu-open")){setMenu(false);menuToggle.focus();}});
// الصفحة الرئيسية ليها شكلها الخاص، والكلاس ده بيخلي الستايل يخصها لوحدها.
if(/^\/?$/.test(location.pathname))document.body.classList.add("home");
const placeGrid=document.querySelector("#placesGrid");
const placeRails=document.querySelector("#placeRails");
const placePills=document.querySelector("#placePills");
/* الصفحة بتوصل ومعاها كروت الأماكن جاهزة من السيرفر. إعادة كتابة نفس المحتوى
   بتفضّي المكان لحظة وترجّعه، وده كان بيعمل قفزة في الصفحة وقت التحميل، فبنكتب
   بس لما المحتوى الجديد يختلف فعلاً. */
function setPillsHTML(html){
 const next=String(html);
 if(placePills&&placePills.innerHTML===next)return;
 placePills.innerHTML=next;
}
/* صف الفلاتر بيتكتب بس لما الأزرار اللي فيه تتغير فعلاً: نفس الأزرار بنفس الترتيب
   ونفس المحدد منها معناها إن مفيش حاجة اتغيرت، وإعادة الكتابة بتعمل قفزة في الصفحة. */
function filterRowKey(root){
 return [...root.querySelectorAll("button")].map(b=>[
  b.getAttribute("data-place-filter")??"",
  b.getAttribute("data-occasion")??"",
  b.hasAttribute("data-nearme")?"near":"",
  b.hasAttribute("data-saved")?"saved":"",
  b.classList.contains("active")?"1":"0",
  (b.textContent||"").trim()
 ].join("~")).join(";");
}
function setFiltersHTML(html){
 const next=String(html);
 if(!placeFiltersBox)return;
 if(placeFiltersBox.innerHTML===next)return;
 const probe=document.createElement("div");
 probe.innerHTML=next;
 if(filterRowKey(probe)===filterRowKey(placeFiltersBox))return;
 placeFiltersBox.innerHTML=next;
}
const searchInput=document.querySelector("#placeSearch");
const placeFiltersBox=document.querySelector("#placeFilters")||(()=>{
 const host=document.querySelector("#places");
 if(!host)return null;
 const box=document.createElement("div");
 box.id="placeFilters";
 host.insertBefore(box,host.querySelector("#placeRails")||host.firstChild);
 return box;
})();
const allPlacesToggle=document.querySelector("#allPlacesToggle");
// الأقسام بقت بيانات: بتتجاب من /api/sections وبترتيبها وأسمائها. الافتراضي هنا هو أقسام الموقع
// الحالية بنفس الترتيب، فمفيش أي حركة على الصفحة قبل ما الـ API يرد أو لو وقع.
const LEGACY_SECTIONS=[{id:"villas-gardens",name:"فيلات وحدائق"},{id:"halls-architecture",name:"قاعات ومعمار"},{id:"open-air",name:"أماكن مفتوحة"}];
let placeSections=LEGACY_SECTIONS.map((section,index)=>({id:section.id,name:section.name,position:index}));
const sectionNameById=id=>placeSections.find(section=>section.id===id)?.name||"";
const sectionIdByName=name=>placeSections.find(section=>section.name===name)?.id||"";
// الأماكن الجاية من قاعدة البيانات بتحمل sectionId. الأماكن الثابتة في الكود (مش في القاعدة) بتتعرف
// بقسمها القديم، فأي إعادة تسمية بتوصلها هي كمان.
const sectionNameFor=place=>{
 if(place?.sectionId){const name=sectionNameById(place.sectionId);if(name)return name;}
 const legacy=LEGACY_SECTIONS.find(section=>section.name===place?.category);
 if(legacy){const name=sectionNameById(legacy.id);if(name)return name;}
 return place?.category||"";
};
/* طابع المكان: قايمة مقفولة، والقيمة بتيجي من اللوحة، ولو فاضية بنستخدم التصنيف المكتوب هنا.
   كل تصنيف هنا مبني على كلام المكان نفسه (الوصف أو النوع) — والأماكن اللي ملهاش دليل واضح
   سايبينها من غير طابع. */
const PLACE_STYLES=[{id:"green",label:"خضرة"},{id:"heritage",label:"أثري"},{id:"river",label:"نهري"},{id:"indoor",label:"داخلي"},{id:"classic",label:"كلاسيكي"}];
const PLACE_STYLE={
 "porto-session":"river","maadi-island-place":"river","loaloa-hotel-place":"river","villa-wazir-place":"river","happiness-place":"river",
 "plaza-place":"green","qasr-place":"classic","laura-place":"green","mosheer-place":"indoor"
};
const placeStyleOf=place=>{const v=String((place&&place.style)||"").trim();return PLACE_STYLES.some(x=>x.id===v)?v:(PLACE_STYLE[place&&place.id]||"");};
/* الطوابع والمناسبات اتشالوا من الفلاتر، فمفيش قيمة بتتقري من اللينك ليهم. */
let activeStyle="";
/* مواءم الأماكن في /places/: تلات خطوات بالترتيب (مناسبة ← منطقة ← طابع).
   null يعني الزائر لسه ما اختارش في الخطوة دي، و"" يعني اختار «كل …».
   الاختيار بيتحفظ في اللينك (?occasion=&area=&style=) وبيرجع بعد الريلود. */
let matchOccasion=null,matchArea=null,matchStyle=null;
try{
 const pmParams=new URLSearchParams(location.search);
 if(pmParams.has("occasion"))matchOccasion=pmParams.get("occasion")||"";
 if(pmParams.has("area"))matchArea=pmParams.get("area")||"";
 if(pmParams.has("style"))matchStyle=pmParams.get("style")||"";
 /* لينك قديم فيه طابع لوحده يفضل شغال: الخطوات اللي قبله بتتحسب «كل …». */
 if(matchStyle!==null&&matchArea===null)matchArea="";
 if(matchArea!==null&&matchOccasion===null)matchOccasion="";
}catch(e){}
/* اللينك بيحفظ المنطقة بس. ?occasion= و?style= من نسخ قديمة بتتقري وتتجاهل
   بهدوء، وبتتشال من العنوان أول ما الزائر يلمس الفلتر. */
function syncMatchUrl(){
 try{
  const url=new URL(location.href);
  url.searchParams.delete("occasion");
  url.searchParams.delete("style");
  if(matchArea===null)url.searchParams.delete("area");else url.searchParams.set("area",matchArea);
  history.replaceState(null,"",url.toString());
 }catch(e){}
}
/* منطقة المكان بنفس تعريف صفحات /areas/ (الأخص الأول). */
const placeAreaSlug=place=>{
 const hit=AREA_PAGES.find(a=>a.match.test(String(place&&place.area||''))||a.match.test(String(place&&place.name||'')));
 return hit?hit.slug:"";
};
const placeInFilter=(place,filter)=>(filter==="all"||sectionNameFor(place)===sectionNameById(filter))&&(!activeOccasion||occasionsOf(place).includes(activeOccasion))&&(!activeStyle||placeStyleOf(place)===activeStyle);
const sessionInFilter=(session,filter)=>(filter==="all"||sectionNameFor(getSessionPlace(session)||{category:session?.category})===sectionNameById(filter))&&(!activeOccasion||occasionsOf(getSessionPlace(session)||{}).includes(activeOccasion));
let activePlaceFilter="all";
let activeOccasion="";
let showAllPlaces=false;
// المناسبة: التصنيف بيتقرا من بيانات ثابتة لكل مكان، والفلاتر بتظهر بس اللي لها أماكن فعلية.
const placeOccasions=window.AMAKEN_DATA&&window.AMAKEN_DATA.placeOccasions||{};
const occasionsOf=place=>place&&Array.isArray(placeOccasions[place.id])?placeOccasions[place.id]:[];
const CATEGORY_COVERS={
 all:"/images/hero/flamingo-hero.webp",
 "villas-gardens":"/images/sessions/flamingo/45.webp",
 "halls-architecture":"/images/sessions/qasr/cover.webp",
 "open-air":"/images/sessions/al-azhar-park/7E7EE9F7-B02C-4218-9634-C60F3CFE3C35.webp"
};
// «قريب مني»: المسافة بتتحسب في المتصفح من موقع الزائر، من غير أي خدمة مدفوعة.
let nearMe=null;
/* «قريب مني» بتفضل شغالة بين صفحات نفس الزيارة: لو الزاير داسها في الرئيسية،
   صفحة المكان بتعرض المسافة على طول من غير ما تطلب منه إذن تاني. مفيش طلب موقع
   عند التحميل — بس نتيجة اختيار هو عمله بنفسه. */
try{const kept=JSON.parse(sessionStorage.getItem("amakenNear")||"null");if(kept&&Number.isFinite(kept.lat)&&Number.isFinite(kept.lng))nearMe=kept;}catch(e){}
/* «المفضلة»: الكروت اللي الزائر داس عليها قلب على الجهاز ده. مفيش حسابات، فالجهاز هو الهوية. */
let savedOnly=false;
const arDigits=n=>String(Math.round(n)).replace(/[0-9]/g,d=>"٠١٢٣٤٥٦٧٨٩"[+d]);

/* مرحلة ٢: أحسن وقت للتصوير في كل مكان.
   اللي مسعد قاله بنفسه عن مواعيد المكان بيتكتب هنا كأرقام (فتح وقفل)، والباقي
   بيتحسب من الشمس. اللي مش معروف ما بنخترعوش: مفيش اتجاه واجهات مسجّل. */
const PLACE_LIGHT={
 "flamingo-location":{open:12,close:20},
 "rehana-place":{open:12,close:17},
 "loaloa-hotel-place":{note:"صور المكان كلها بالليل: واجهة مضيئة، وفسقية بانعكاس النور، وفناء بنور معلق. الأنسب بعد الغروب."},
 "porto-session":{note:"فيه لقطات ليل: برج الساعة بينوّر بعد الغروب، والنيل وراه."},
 "mosheer-place":{note:"الجلسات جوه القاعة، فالنور الطبيعي مش شرط، والوقت متاح طول ما المكان فاتح."}
};

/* شمس المكان: الشروق بنفس معادلة الغروب اللي فوق، بس بالسالب على زاوية الساعة. */
function sunriseUtc(date,lat,lon){
  const rad=Math.PI/180;
  const startOfYear=Date.UTC(date.getFullYear(),0,1);
  const doy=Math.floor((Date.UTC(date.getFullYear(),date.getMonth(),date.getDate())-startOfYear)/86400000)+1;
  const g=2*Math.PI/365*(doy-1+0.5);
  const eq=229.18*(0.000075+0.001868*Math.cos(g)-0.032077*Math.sin(g)-0.014615*Math.cos(2*g)-0.040849*Math.sin(2*g));
  const decl=0.006918-0.399912*Math.cos(g)+0.070257*Math.sin(g)-0.006758*Math.cos(2*g)+0.000907*Math.sin(2*g)-0.002697*Math.cos(3*g)+0.00148*Math.sin(3*g);
  const cosHa=Math.cos(90.833*rad)/(Math.cos(lat*rad)*Math.cos(decl))-Math.tan(lat*rad)*Math.tan(decl);
  if(!(cosHa>=-1&&cosHa<=1))return null;
  const ha=Math.acos(cosHa)/rad;
  const minutes=720-4*(lon+ha)-eq;
  const t=new Date(Date.UTC(date.getFullYear(),date.getMonth(),date.getDate())+minutes*60000);
  return isNaN(t.getTime())?null:t;
}
/* دقايق اليوم بتوقيت القاهرة، عشان نقارن مواعيد المكان بالشمس. */
function lightCairoMinutes(value){
  try{
    const parts=new Intl.DateTimeFormat("en-GB",{timeZone:"Africa/Cairo",hour:"2-digit",minute:"2-digit",hour12:false}).formatToParts(value);
    const hour=Number((parts.find(p=>p.type==="hour")||{}).value)%24;
    const minute=Number((parts.find(p=>p.type==="minute")||{}).value);
    return hour*60+minute;
  }catch{return NaN;}
}
const lightDigits=value=>String(value).replace(/[0-9]/g,d=>"٠١٢٣٤٥٦٧٨٩"[+d]);
function lightPeriod(minutes){
  const hour=Math.floor(Math.round(minutes)/60)%24;
  return hour<12?"صباحًا":(hour<14?"ظهرًا":(hour<17?"عصرًا":"مساءً"));
}
/* الساعة بالعربي: نفس اللاحقة للنافذة كلها، و«١٢ الضهر» من غير دقايق لما تكون صفر. */
function lightClockLabel(minutes,period,dropZeroMinutes){
  const total=Math.round(minutes);
  const hour=Math.floor(total/60)%24,minute=total%60;
  const suffix=period||lightPeriod(total);
  const clock=(dropZeroMinutes&&minute===0)?String(hour%12||12):((hour%12||12)+":"+String(minute).padStart(2,"0"));
  /* الأرقام معزولة LTR، وإلا النقطتين بتقلب الساعة في السطر العربي (٥:٠٢ تطلع ٠٢:٥). */
  return "\u2066"+lightDigits(clock)+"\u2069"+" "+suffix;
}
/* الكارت اللي بيقول للزائر أحسن ساعة يصوّر فيها النهاردة، وإمتى الضوء بيخلص. */
function placeLightMarkup(place){
  const coords=place&&Array.isArray(place.coordinates)?place.coordinates:null;
  if(!coords||coords.length!==2)return "";
  const lat=Number(coords[0]),lon=Number(coords[1]);
  if(!Number.isFinite(lat)||!Number.isFinite(lon))return "";
  const today=new Date();
  const rise=sunriseUtc(today,lat,lon),set=sunsetUtc(today,lat,lon);
  if(!rise||!set)return "";
  const riseMin=lightCairoMinutes(rise),setMin=lightCairoMinutes(set);
  if(!Number.isFinite(riseMin)||!Number.isFinite(setMin)||setMin-riseMin<60)return "";
  const cfg=PLACE_LIGHT[String(place.id)]||{};
  let windows=[{key:"الصبح",start:riseMin,end:riseMin+60},{key:"قبل الغروب",start:setMin-60,end:setMin}];
  const notes=[];
  if(Number.isFinite(cfg.open)&&Number.isFinite(cfg.close)){
    const openMin=cfg.open*60,closeMin=cfg.close*60;
    const openText=lightClockLabel(openMin,null,true),closeText=lightClockLabel(closeMin,null,true);
    windows=windows.map(w=>{
      const start=Math.max(w.start,openMin),end=Math.min(w.end,closeMin);
      if(end-start<20){
        notes.push(w.key==="الصبح"?"المكان بيفتح "+openText+"، فضوء الصبح مش متاح.":"المكان بيقفل "+closeText+"، فمفيش ضوء قبل الغروب جوه مواعيده.");
        return null;
      }
      return {key:w.key,start,end};
    }).filter(Boolean);
  }
  const pct=minutes=>Math.max(0,Math.min(100,((minutes-riseMin)/(setMin-riseMin))*100));
  const segments=windows.map(w=>'<span class="lb-gold" style="inset-inline-start:'+pct(w.start).toFixed(2)+'%;width:'+Math.max(1.6,pct(w.end)-pct(w.start)).toFixed(2)+'%"></span>').join("");
  const nowMin=lightCairoMinutes(new Date());
  const nowMark=(Number.isFinite(nowMin)&&nowMin>riseMin&&nowMin<setMin)?'<span class="lb-now" style="inset-inline-start:'+pct(nowMin).toFixed(2)+'%"></span>':"";
  const rows=windows.map(w=>{
    const period=lightPeriod(w.end);
    return '<li><span class="ll-k">أحسن ضوء '+(w.key==="الصبح"?"الصبح":"قبل الغروب")+'</span><span class="ll-v">من '+lightClockLabel(w.start,period)+" لـ "+lightClockLabel(w.end,period)+'</span></li>';
  }).join("");
  if(!windows.length)notes.unshift("النهاردة مفيش ضوء طبيعي جوه مواعيد المكان.");
  if(cfg.note)notes.push(cfg.note);
  notes.push("محسوبة لمكان التصوير النهاردة، وبتتغير مع الفصول.");
  return '<section class="section-wrap place-light" aria-label="أحسن وقت للتصوير"><div class="light-card"><p class="eyebrow">أحسن وقت للتصوير</p>'
   +'<div class="light-bar" role="img" aria-label="نافذة الضوء الحلو من '+lightClockLabel(riseMin)+' لـ '+lightClockLabel(setMin)+'">'+segments+nowMark+'</div>'
   +'<div class="light-axis"><span>الشروق <b>'+lightClockLabel(riseMin)+'</b></span><span>الغروب <b>'+lightClockLabel(setMin)+'</b></span></div>'
   +'<ul class="light-list">'+rows+'<li class="ll-last"><span class="ll-k">آخر ضوء طبيعي</span><span class="ll-v">'+lightClockLabel(setMin)+'</span></li></ul>'
   +notes.map(note=>'<p class="light-note">'+escapePlaceHtml(note)+'</p>').join("")
   +'</div></section>';
}

const placeCoords=place=>{
 const c=place&&place.coordinates;
 if(Array.isArray(c)&&c.length>=2){
  const lat=Number(c[0]),lng=Number(c[1]);
  return Number.isFinite(lat)&&Number.isFinite(lng)?{lat,lng}:null;
 }
 const o=c||{};
 const lat=Number(o.lat!==undefined?o.lat:place.latitude);
 const lng=Number(o.lng!==undefined?o.lng:place.longitude);
 return Number.isFinite(lat)&&Number.isFinite(lng)?{lat,lng}:null;
};
const kmBetween=(a,b)=>{
 const rad=x=>x*Math.PI/180;
 const dLat=rad(b.lat-a.lat),dLng=rad(b.lng-a.lng);
 const h=Math.sin(dLat/2)**2+Math.cos(rad(a.lat))*Math.cos(rad(b.lat))*Math.sin(dLng/2)**2;
 return 2*6371*Math.asin(Math.sqrt(h));
};
const distanceLabel=km=>km<1?"أقل من ١ كم منك":arDigits(km)+" كم منك";
/* شارة المسافة على الكارت: مبتظهرش خالص غير لما «قريب مني» تكون شغالة والمسافة معروفة. */
const distanceChip=p=>{
 const km=placeDistance(p);
 return km===null?"":'<span class="place-dist" data-dist-place="'+escapePlaceHtml(p.id)+'">'+distanceLabel(km)+'</span>';
};
const refreshDistanceChips=()=>{
 const paint=(el,id)=>{
  const place=placeDirectory.find(x=>x.id===id)||{};
  const km=placeDistance(place);
  if(el.classList.contains("place-fact-dist")){
   const v=el.querySelector(".place-fact-v");
   if(v)v.textContent=km===null?"":distanceLabel(km);
   el.hidden=km===null;
   return;
  }
  if(km===null){el.hidden=true;el.textContent="";return;}
  el.hidden=false;el.textContent=distanceLabel(km);
 };
 document.querySelectorAll("[data-dist-place]").forEach(el=>paint(el,el.dataset.distPlace));
 document.querySelectorAll("[data-dist-fact]").forEach(el=>paint(el,el.dataset.distFact));
};
/* زرار «قريب مني» في صفحة المكان: نفس إذن الرئيسية، ومفيش طلب موقع غير لما يدوس. */
document.addEventListener("click",event=>{
 const btn=event.target.closest("[data-near-place]");
 if(!btn)return;
 if(!navigator.geolocation){btn.remove();return;}
 btn.disabled=true;
 navigator.geolocation.getCurrentPosition(position=>{
  nearMe={lat:position.coords.latitude,lng:position.coords.longitude};
  try{sessionStorage.setItem("amakenNear",JSON.stringify(nearMe));}catch(e){}
  document.querySelectorAll("[data-near-place]").forEach(b=>b.remove());
  refreshDistanceChips();
 },()=>{btn.remove();},{enableHighAccuracy:false,timeout:8000,maximumAge:600000});
});
const placeDistance=place=>{
 const c=placeCoords(place);
 return nearMe&&c?kmBetween(nearMe,c):null;
};
// المناسبات اللي لها أماكن فعلية، بترتيب ثابت: فرح، خطوبة، عائلي، بورتريه، مواليد.
const OCCASION_ORDER=["فرح","خطوبة","عقد قران","تخرج","عائلي","بورتريه","مواليد"];
const occasionList=()=>{
 const live=placeDirectory.filter(p=>isPublishedPlace(p)&&occasionsOf(p).length);
 const present=new Set(live.flatMap(p=>occasionsOf(p)));
 const known=OCCASION_ORDER.filter(name=>present.has(name));
 const extra=[...present].filter(name=>!OCCASION_ORDER.includes(name));
 return known.concat(extra);
};
function renderPlaceFilters(){
 if(!placeFiltersBox)return;
 if(activePlaceFilter!=="all"&&!sectionNameById(activePlaceFilter))activePlaceFilter="all";
 const iconFor=value=>value==="open-air"?TILE.pin:value==="villas-gardens"?TILE.leaf:value==="halls-architecture"?TILE.arch:TILE.grid;
 const tile=(value,label)=>'<button class="tile'+(activePlaceFilter===value?" active":"")+'" type="button" data-place-filter="'+escapePlaceHtml(value)+'" aria-pressed="'+(activePlaceFilter===value)+'"><span class="tile-ico">'+iconFor(value)+'<span class="tile-lbl">'+escapePlaceHtml(label)+'</span></span></button>';
 placeFiltersBox.className="action-strip home-tiles places-tiles";
 const occasionRow=()=>{
  const available=occasionList();
  if(!available.length)return "";
  if(activeOccasion&&!available.includes(activeOccasion))activeOccasion="";
  const chip=value=>{
   const on=activeOccasion===value;
   const label=value||"كل المناسبات";
   return '<button class="tile'+(on?" active":"")+'" type="button" data-occasion="'+escapePlaceHtml(value)+'" aria-pressed="'+on+'"><span class="tile-ico">'+TILE.heart+'<span class="tile-lbl">'+escapePlaceHtml(label)+'</span></span></button>';
  };
  return '<div class="tile-row occasion-row">'+chip("")+available.map(chip).join("")+'</div>';
 };
 const nearTile='<button class="tile'+(nearMe?" active":"")+'" type="button" data-nearme aria-pressed="'+(!!nearMe)+'"><span class="tile-ico">'+TILE.pin+'<span class="tile-lbl">قريب مني</span></span></button>';
  /* صف واحد بيتزحلق بدل تلات صفوف: «الكل» الأول، وبعده قريب مني والأقسام والمناسبات،
     فأول كروت الأماكن تبدأ أعلى بكتير على الموبايل. */
  const available=occasionList();
  if(activeOccasion&&!available.includes(activeOccasion))activeOccasion="";
  const occasionChip=value=>{
   const on=activeOccasion===value;
   const label=value||"كل المناسبات";
   return '<button class="tile'+(on?" active":"")+'" type="button" data-occasion="'+escapePlaceHtml(value)+'" aria-pressed="'+on+'"><span class="tile-ico">'+TILE.heart+'<span class="tile-lbl">'+escapePlaceHtml(label)+'</span></span></button>';
  };
  const occasionChips=available.length?available.map(occasionChip).join(""):"";
  const savedTile='<button class="tile'+(savedOnly?" active":"")+'" type="button" data-saved aria-pressed="'+(!!savedOnly)+'"><span class="tile-ico">'+TILE.heart+'<span class="tile-lbl">المفضلة</span></span></button>';
  /* شيبس الطوابع والمناسبات اتشالت بقرار مسعد (١ يناير) — الصف فيه «الكل»
     و«قريب مني» و«المفضلة» بس، والفلترة بقت على المنطقة في /places/. */
  setFiltersHTML('<div class="tile-row filters-row">'+tile("all","الكل")+nearTile+savedTile+'</div>');
}
function setActivePlaceFilter(value){
 activePlaceFilter=value;
 placeFiltersBox?.querySelectorAll("[data-place-filter]").forEach(b=>{const on=b.dataset.placeFilter===value;b.classList.toggle("active",on);b.setAttribute("aria-pressed",String(on));});
}
placeFiltersBox?.addEventListener("click",event=>{
 const savedButton=event.target.closest("[data-saved]");
 if(savedButton){
  savedOnly=!savedOnly;
  renderPlaceFilters();renderPlacePills();
  return;
 }
 const nearButton=event.target.closest("[data-nearme]");
 if(nearButton){
  if(nearMe){nearMe=null;renderPlaceFilters();renderPlacesSection();renderPlacePills();renderPlacesMap();return;}
  if(!navigator.geolocation){nearNotice("المتصفح مش بيدعم تحديد الموقع.");return;}
  nearNotice("بنجيب موقعك…");
  navigator.geolocation.getCurrentPosition(
   position=>{nearMe={lat:position.coords.latitude,lng:position.coords.longitude};showAllPlaces=true;nearNotice("");renderPlaceFilters();renderPlacesSection();renderPlacePills();renderPlacesMap();},
   ()=>{nearNotice("محتاجين إذن الموقع عشان نرتب الأماكن بالأقرب.");},
   {enableHighAccuracy:false,timeout:8000,maximumAge:600000}
  );
  return;
 }
 const occasion=event.target.closest("[data-occasion]");
 if(occasion){
  activeOccasion=occasion.dataset.occasion||"";
  renderPlaceFilters();renderPlacesSection();renderPlacePills();renderPlacesMap();
  return;
 }
 const styleButton=event.target.closest("[data-style]");
 if(styleButton){
  activeStyle=styleButton.dataset.style||"";
  renderPlaceFilters();renderPlacesSection();renderPlacePills();renderPlacesMap();
  return;
 }
 const button=event.target.closest("[data-place-filter]");
 if(!button)return;
 setActivePlaceFilter(button.dataset.placeFilter);
 renderPlacesSection();renderPlacePills();renderPlacesMap();
});
// Home places section: category rails by default, full results grid while searching or browsing all places.
function renderPlacesSection(){
 const searching=Boolean((searchInput?.value||"").trim());
 const resultsMode=searching||showAllPlaces;
 if(placeRails)placeRails.hidden=resultsMode;
 if(placeGrid)placeGrid.hidden=!resultsMode;
 if(allPlacesToggle){
  const label=allPlacesToggle.querySelector(".tile-lbl");
  if(label)label.textContent=showAllPlaces?"الأقسام":"كل الأماكن";
  allPlacesToggle.classList.toggle("tile-primary",showAllPlaces);
  allPlacesToggle.setAttribute("aria-expanded",String(showAllPlaces));
 }
 if(document.body.classList.contains("home")){
  /* الرئيسية فيها قائمة واحدة بس: كروت الأماكن تحت البحث، والريلز القديمة اتشالت. */
  if(placeRails){placeRails.innerHTML="";placeRails.hidden=true;}
  if(placeGrid)placeGrid.hidden=true;
  renderPlacePills();
  return;
 }
 if(resultsMode)renderPlaceDirectory();else renderPlaceRails();
}
searchInput?.addEventListener("input",()=>{showAllPlaces=false;renderPlacesSection();renderPlacePills();renderPlacesMap()});

/* على الموبايل: لما الكيبورد يفتح، مربع البحث بيطلع لأول الشاشة
   عشان نتايج البحث تبان تحته في المساحة اللي فوق الكيبورد. */
(function(){
 const box=document.querySelector(".place-search");
 if(!box||!searchInput)return;
 const narrow=()=>window.matchMedia("(max-width:720px)").matches;
 const align=()=>{
  if(!narrow()||document.activeElement!==searchInput)return;
  const header=document.querySelector(".site-header");
  const headerH=header&&getComputedStyle(header).position!=="static"?header.getBoundingClientRect().height:0;
  const target=Math.max(0,box.getBoundingClientRect().top+window.scrollY-headerH-10);
  if(Math.abs(window.scrollY-target)>6)window.scrollTo({top:target,behavior:"auto"});
 };
 let raf=0;
 const alignSoon=()=>{cancelAnimationFrame(raf);raf=requestAnimationFrame(align);};
 searchInput.addEventListener("focus",()=>{alignSoon();setTimeout(alignSoon,90);setTimeout(alignSoon,260);});
 if(window.visualViewport){
  window.visualViewport.addEventListener("resize",alignSoon);
 }
 searchInput.addEventListener("blur",()=>cancelAnimationFrame(raf));
})();
allPlacesToggle?.addEventListener("click",e=>{
 e.preventDefault();
 showAllPlaces=!showAllPlaces;
 if(showAllPlaces){if(searchInput)searchInput.value="";setActivePlaceFilter("all");}
 renderPlacesSection();renderPlacePills();renderPlacesMap();
 if(!showAllPlaces)document.querySelector("#places")?.scrollIntoView({behavior:"smooth",block:"start"});
});
document.querySelectorAll("[data-footer-category]").forEach(link=>link.addEventListener("click",e=>{
 e.preventDefault();
 if(searchInput)searchInput.value="";
 showAllPlaces=false;
 setActivePlaceFilter(sectionIdByName(link.dataset.footerCategory)||"all");
 renderPlacesSection();renderPlacePills();renderPlacesMap();
 document.querySelector("#places")?.scrollIntoView({behavior:"smooth",block:"start"});
}));
let pillDrag=false,pillStartX=0,pillStartLeft=0,pillMoved=false;
placePills?.addEventListener("pointerdown",e=>{
 if(e.pointerType!=="mouse")return;
 pillDrag=true;pillMoved=false;pillStartX=e.clientX;pillStartLeft=placePills.scrollLeft;placePills.classList.add("dragging");
});
window.addEventListener("pointermove",e=>{
 if(!pillDrag)return;
 if(Math.abs(e.clientX-pillStartX)>6)pillMoved=true;
 placePills.scrollLeft=pillStartLeft-(e.clientX-pillStartX);
});
window.addEventListener("pointerup",()=>{if(!pillDrag)return;pillDrag=false;placePills.classList.remove("dragging")});
placePills?.addEventListener("click",e=>{
 if(pillMoved){e.preventDefault();pillMoved=false;return;}
 const all=e.target.closest("[data-place-pill='all']");
 if(!all)return;
 e.preventDefault();
 if(searchInput)searchInput.value="";
 showAllPlaces=false;
 setActivePlaceFilter("all");
 renderPlacesSection();renderPlacePills();renderPlacesMap();
 document.querySelector("#places")?.scrollIntoView({behavior:"smooth",block:"start"});
},true);
const path=location.pathname;
/* صفحات الجلسات والأماكن والمصورين بتستبدل محتوى الرئيسية كلها، فمش بنرسم أقسام الرئيسية عليها. */
const nonHomeRoute=/^\/(sessions|places|photographers|share|add-place)(\/|$)/.test(path);
/* Place profiles — independent of photographer profiles */
;
;
;
placeSearchAliases["desert-rose-place"]=["ديزرت روز","دزرت روز","ديزرت","الغردقة","الغردقه","البحر الاحمر","البحر الأحمر","فندق","hurghada","desert rose","red sea"];
Object.assign(placePhotoCount,{"desert-rose":4});

const escapePlaceHtml=value=>String(value??"").replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
/* فقرات تعريفية لصفحات الأماكن — النصوص دي من مسعد (٢٧ ديسمبر) ووافق عليها بنفسه:
   كل فقرة بتتحط فوق بلوك «عن المكان» في صفحة المكان بتاعها، ومالهاش أي علاقة
   بالوصف القديم اللي جوّه البلوك. ممنوع تتكتب فقرة من عندنا أو تتعدّل كلمة. */
const PLACE_INTROS={
 "al-azhar-park-place":"حديقة فيها نجيلة وشجر ونخل، ومبنى حجري أحمر بأقواس، وبحيرة. الجلسات بتتصور على النجيلة قدام المبنى، أو على سلم خشب بين الشجر، وفيه صور وقت المغرب.",
 "flamingo-location":"مكان تصوير في شبرا. جواه كابينة خشبية بسلم وباب وشبابيك خشب، وقوس أبيض بنجفة معلقة.",
 "laura-place":"لوكيشن أوبن إير جوه حديقة روكيت في ألماظة، على شارع الصاعقة من طريق شيراتون المطار، جنب فندق حرس الحدود. مساحة خارجية بإضاءة وديكورات طبيعية، فيها ممشى ونخيل وأزهار، وعريشة متزينة بالورد، وخلفية ورد بتتصور عليها الجلسات.",
 "loaloa-hotel-place":"فندق على كورنيش النيل في المعادي. صوره كلها بالليل: واجهة الفندق المضيئة، والفسقية بانعكاس النور، وفناء فيه نخيل ونور معلق، وقوس ورد مضيء.",
 "maadi-island-place":"مكان على كورنيش المعادي. الجلسة بتتصور على الحشيش والنيل وأبراج المدينة في الخلفية.",
 "madinaty-place":"مكان مفتوح في مدينتي عند المدخل الأول. فيه ممشى بحدائق ونخيل، والسماء بتطلع صافية في الصور.",
 "mosheer-place":"المسجد على محور المشير طنطاوي في مدينة نصر، والجلسات جوه القاعة. القاعة فيها باب خشبي عالي منقوش، وباب مقوس، وقاعدة زرقا.",
 "plaza-place":"مكان داخل حديقة في الحي السابع بمدينة نصر. مدخل القاعة بأعمدة كلاسيكية وإضاءة دافئة.",
 "porto-session":"مكان على كورنيش النيل في المعادي. فيه قوس ورد مدهب، وعريشة خشبية زرقا، وسور أبيض، وبرج ساعة بينوّر بالليل، والنيل ورا كل ده.",
 "qasr-place":"مكان تصوير في شارع سعد سليم في المظلات بشبرا، جوه نادي اسكو. جواه ديكورات بطابع ملكي وكلاسيكي: شارع بطابع أوروبي قديم فيه لافتات ومحلات، وعرش ورد أصفر، وستارة حمرا، وسلم فيلا بيضاء.",
 "rehana-place":"فيلا في الحرانية على طريق سقارة في الجيزة. جواها قاعة بجدران حمرا، وبيانو، وأقواس حجرية، وشبابيك ملونة، وصور معلقة على الحيطة.",
 "villa-location":"فيلا في أبو رواش في كرداسة. فيها مدخل أحمر مقوس، وجدار بالقرميد ونباتات متدلية، وحديقة بشجر وكرسي أبيض.",
 "villa-wazir-place":"فيلا على كورنيش النيل في سقيل. مدخلها أبيض، وجواها سلم رخام، والفيلا بتبان كاملة في لقطة واسعة في النهار.",
};
const placeIntroFor=id=>PLACE_INTROS[String(id||"")]||"";
/* حقائق المكان العملية (مرحلة ١ من دراسة المواقع المرجعية). بنكتب هنا اللي متأكد
   منه بس، واللي مش متأكد منه ما بيتكتبش خالص بدل ما يتخمّن. مواعيد المكان من
   كلام مسعد نفسه عن المكان (٢٤ ديسمبر ٢٠٢٦). */
/* «أقرب علامة»: بنكتبها بس للأماكن اللي العنوان نفسه بيسمّي علامة صريحة.
   اللي عنوانه مايدعمش علامة مؤكدة ما بياخدش سطر خالص — مفيش تخمين ولا «قريب من». */
const PLACE_LANDMARK={
 /* «كورنيش النيل، معادي الخبيري» */
 "loaloa-hotel-place":"كورنيش النيل",
 /* «كورنيش النيل المعادي، أمام أكاديمية طيبة، أسفل كوبرى السلام، بجوار مسجد الحق» */
 "porto-session":"كوبري السلام",
 /* «شارع سعد سليم أمام نادي اسكو – المظلات» */
 "flamingo-location":"نادي اسكو",
 /* «كورنيش النيل، سقيل، مركز أوسيم» */
 "villa-wazir-place":"كورنيش النيل",
 /* «كورنيش المعادي أمام مستشفى المعادي للقوات المسلحة» */
 "maadi-island-place":"مستشفى المعادي للقوات المسلحة",
 /* «محور المشير طنطاوي، الحي العاشر، مدينة نصر» */
 "mosheer-place":"محور المشير طنطاوي",
 /* «ممرات داخل الهيئة العربية، شيراتون المطار» */
 "laura-place":"فندق حرس الحدود",
 /* «شارع سعد سليم المظلات شبرا داخل نادي اسكو» (أكده مسعد، ١ يناير) */
 "qasr-place":"نادي اسكو"
};
const PLACE_FACTS={
 /* مواعيد المكان لكل الأماكن اللي مسعد أكّدها ٢٩ ديسمبر: ١٢ الضهر لـ ١٠ بالليل،
    ما عدا اللي عنده مواعيد خاصة (فلامنجو، ريحانة، المشير). ده للعرض بس ومش
    بيفتح حجز: الحجز لسه بس للأماكن اللي ليها مواعيد فعلية في booking_place_hours. */
 "loaloa-hotel-place":{photo:"واجهة فندق كبيرة ببرج مركزي وحوض ميه قدامها، بتتصور أحسن بعد المغرب لما الأنوار تشتغل وتنعكس على الميه. وفي جاردن ترّاس فيه تعريشة ورد وأنوار معلقة — مناسب لصور المساء القريبة.",hours:"من ١٢ الضهر لـ ١٠ بالليل",closeMin:1320,type:"فندق على كورنيش النيل، وجواه لوكيشن تصوير"},
 "porto-session":{photo:"كورنيش النيل من جوه المكان: الميه والخضرة في الخلفية، وديكورات دهبي وأنوار بتعمل بوكيه دافي. الغروب أحسن وقت — الضوء جانبي والنيل بيبان دهبي.",},
 "maadi-island-place":{photo:"كورنيش النيل وأفق المدينة في الخلفية مع عمود نور كلاسيكي — كادر نهري واسع. ونجيلة ونخل جوّه الجزيرة، والضوء الطري بعد العصر أنسب.",},
 "villa-wazir-place":{photo:"طرقة على النيل مباشرة بمياه هادية ومراكب — مناسب لصور النهار والضوء الطبيعي. وجوّه إضاءة دافية بتدي صور قريبة ناعمة.",},
 "villa-location":{photo:"قوس أحمر متسلق عليه زرع في نص جاردن — كادر مميز بلون واحد قوي. الإضاءة الطبيعية من فوق، وأحسن وقت قبل الغروب.",hours:"من ١١ الصبح لـ ٧:٣٠ بالليل",closeMin:1170,type:"لوكيشن تصوير: فيلا بحدائق"},
 "qasr-place":{photo:"واجهة كلاسيكية بأعمدة وشبابيك بستائر حمرا وخشب غامق — طابع أوروبي قديم. الإضاءة الطبيعية من بره أنسب، والكادر الطولي بيبان فيه الفستان كامل.",type:"لوكيشن تصوير بطابع ملكي وكلاسيكي"},
 "plaza-place":{photo:"قاعات داخلية بأقواس بيضا وحمرا وأبواب خشب — طابع داخلي دافي. الأنوار المعلقة بتدي إضاءة صناعية ناعمة، ومناسب في أي وقت في النهار.",},
 "laura-place":{photo:"حديقة جوه المكان بخضرة وكثافة شجر — مناسب للصور الخارجية بإضاءة ناعمة. الإضاءة المسائية الدافية بتدي بوكيه هادي ورا العروسين.",type:"لوكيشن تصوير أوبن إير جوه حديقة روكيت"},
 "madinaty-place":{photo:"مسجد أبيض بمأذنتين على ميدان حجر واسع — كادر نضيف والسما الزرقا خلفية قوية. أحسن وقت الصبح بدري أو قبل الغروب، والضوء المباشر بيدي ظلال حادة على الحجر.",},
 "desert-rose-place":{typeEn:"Beachfront resort on the Red Sea",photoEn:"Lagoon, sand and palms on the Red Sea. The best frame is at sunset, when the sky colours and the water turns into a mirror; the cabana over the water gives a calm backdrop for couple portraits.",photo:"لاجون ورمال ونخل على البحر — أحسن كادر وقت الغروب لما السما بتتلون والميه تبان مرايا. والكابينة على الميه بتدي خلفية هادية لصور العروسين.",hours:"من ١٢ الضهر لـ ١٠ بالليل",closeMin:1320,type:"منتجع فندقي على ساحل البحر الأحمر"},
 "flamingo-location":{photo:"سلّم رخام أبيض بدرابزين كلاسيكي وتحته قبة مشغولة بالدهبي — كادر ليلي قوي بالأنوار. وجوّه ممر سجاد أحمر وسقف خشب محفور بنجمة — مناسب للصور الرسمية الكلاسيكية.",hours:"من ١٢ الضهر لـ ٨ بالليل",closeMin:1200,type:"مجمع لوكيشنات تصوير: قباب وأروقة وخلفيات"},
 "rehana-place":{photo:"حيطة حجر ومدخل مقوّس عليه مدليات حجر مستديرة — كادر كلاسيكي دافي. وجوّه إضاءة خفيفة دافية للصور القريبة.",hours:"من ١٢ الضهر لـ ٥ العصر",closeMin:1020,type:"فيلا فيها مكان داخلي وجاردن",parts:"both"},
 /* مسجد المشير: جلسات إبراهيم مطر خميس وجمعة بس، والمواعيد ١٢ لـ ٥ في الشتا
   (كلام مسعد، ٢٤ و٢٧ ديسمبر). */
 "mosheer-place":{photo:"تلات أقواس حجرية متداخلة على ميدان واسع — كادر معماري كبير، والفستان الطويل بيبان في النص. أفضل وقت بعد العصر لما الضوء يبقى مايل على الحجر.",hours:"من ١٢ الضهر لـ ٥ العصر",closeMin:1020,days:"الخميس والجمعة",type:"مسجد ومعلم معماري",parts:"both"},
 "happiness-place":{photo:"مبنى حجر بمداخل مقوّسة وزرع متسلق على الواجهة، وقدامه نجيلة واسعة. أحسن وقت قبل الغروب بساعة، والنجيلة بتدي مساحة للفستان والذيل."},
};
/* القاعدة الافتراضية لمواعيد المكان (مسعد، ١ يناير ٢٠٢٧): معظم الأماكن ١٢ الضهر لـ ١٠
   بالليل. الأماكن اللي ليها مواعيد خاصة مكتوبة في PLACE_FACTS بتغلب القاعدة دي. */
const PLACE_HOURS_DEFAULT={openMin:720,closeMin:1320,ar:"من ١٢ الضهر لـ ١٠ بالليل",en:"12:00 pm – 10:00 pm"};
/* مفيش صفحات معلّقة دلوقتي: القصر ولورا اتنشروا بعد ما الـagent التاني خلّص. */
const PLACE_PHOTO_HOLD=new Set();
const placeFactsFor=id=>PLACE_FACTS[String(id||"")]||{};
/* «أفضل وقت للتصوير»: قاعدة مسعد (١ يناير) — ساعتين قبل المغرب لكل الأماكن.
   المكان اللي بيقفل قبل الوقت ده (نحسبها على أطول يوم في السنة، يونيو) بنكتب له
   آخر ساعة قبل القفل بدل قاعدة مش منطقية مع مواعيده. المكان اللي مواعيده مش
   معروفة بياخد القاعدة العامة بس. المغرب بيتحسب من إحداثيات المكان، مش رقم ثابت. */
const PLACE_BEST_TIME_GENERAL={ar:"ساعتين قبل المغرب",en:"Two hours before sunset"};
const PLACE_BEST_TIME_LATE={ar:"آخر ساعة قبل القفل",en:"The last hour before closing"};
function placeBestTime(p){
 const close=Number((PLACE_FACTS[String(p&&p.id||"")]||{}).closeMin)||PLACE_HOURS_DEFAULT.closeMin;
 const coords=p&&p.coordinates;
 if(!Array.isArray(coords)||coords.length!==2||!coords.every(Number.isFinite))return PLACE_BEST_TIME_GENERAL;
 try{
  const sun=sunsetUtc(new Date(new Date().getFullYear(),5,21),Number(coords[0]),Number(coords[1]));
  if(!sun)return PLACE_BEST_TIME_GENERAL;
  const setMin=lightCairoMinutes(sun);
  if(!Number.isFinite(setMin))return PLACE_BEST_TIME_GENERAL;
  return close<=setMin-120?PLACE_BEST_TIME_LATE:PLACE_BEST_TIME_GENERAL;
 }catch(e){return PLACE_BEST_TIME_GENERAL;}
}
const isPublishedPlace=p=>p?.published===true;
const placeHeroFiles={"porto-session":"09.webp","rehana-place":"03.webp"};const placeCardFiles={"porto-session":"cover.webp"};placeHeroFiles["desert-rose-place"]="02.webp";const placeMapStills={"porto-session":"/images/places/porto-session/map.jpg"};function placeCover(p){if(p.id==="mosheer-place")return "/images/sessions/moshir-tantawy/EMP_3383%20copy.webp";if(p.id==="loaloa-hotel-place")return "/images/sessions/loaloa-hotel/IMG_0295.webp";if(p.id==="al-azhar-park-place")return "/images/sessions/al-azhar-park/IMG-20220511-WA0027.webp";if(!p.folder)return "";const linked=sessions.find(s=>s.placeId===p.id);const firstFile=placeHeroFiles[p.id]||(linked&&linked.photoFiles&&linked.photoFiles.length?linked.photoFiles[0]:"01.webp");return "/images/sessions/"+p.folder+"/"+firstFile;}function placeCardCover(p){if(p.folder&&placeCardFiles[p.id])return "/images/sessions/"+p.folder+"/"+placeCardFiles[p.id];return placeCover(p);}
/* Rollout (owner said "عممه", 21 Dec 2026): every place and every session with photos gets the v2 cover + card.
   Five sessions used to borrow another place's photo list; each now reads its own folder. */
;
for(const s of sessions){if(SESSION_OWN_FOLDER[s.id]){s.imageFolder=SESSION_OWN_FOLDER[s.id];delete s.photoFiles;}}
/* Cover + card photo per folder, picked from each photo set. */
;
const v2Entry=folder=>{const p=FOLDER_PICKS[folder]||{cover:"cover.webp",card:"cover.webp",pos:"center 45%"};return{cover:"/images/sessions/"+folder+"/"+p.cover,pos:p.pos,card:"/images/sessions/"+folder+"/"+p.card};};
(function rolloutV2(){
 for(const s of sessions){if(V2[s.id]&&V2[s.id].cover)continue;const folder=imageFolder(s);if((placePhotoCount[folder]||0)>0)V2[s.id]=v2Entry(folder);}
 for(const p of placeDirectory){if(V2[p.id]&&V2[p.id].cover)continue;const linked=sessions.find(s=>s.placeId===p.id&&(placePhotoCount[imageFolder(s)]||0)>0);const folder=p.folder||(linked&&(linked.imageFolder||linked.id));if(!folder||!(placePhotoCount[folder]||0))continue;const entry=v2Entry(folder);const own=placeCover(p);V2[p.id]={cover:own||entry.cover,pos:entry.pos,card:entry.card};}
})();
function placeCard(p){
 const image=placeCardCover(p);
 const photoCount=p.folder?(placePhotoCount[p.folder]||0):0;
 const photoStatus=photoCount?'<small class="place-photo-count">صور متاحة</small>':'<small class="place-photo-count pending">صور المكان قيد التجهيز</small>';
 const addressStatus=p.area.includes("قيد التأكيد")?'<small class="place-address-status pending">العنوان التفصيلي قيد المراجعة</small>':'<small class="place-address-status">العنوان متاح</small>';
 const id=escapePlaceHtml(p.id),name=escapePlaceHtml(publicCopy(placeDisplayName(p.name))),kind=escapePlaceHtml(kindAr(p.kind)),area=escapePlaceHtml(publicAddress(p.area));
 const cardConfirmed=p.confirmed===true?'<span class="place-verified place-verified-card" title="'+eb("Place details confirmed with its owner","بيانات المكان اتأكدت مع صاحبه")+'">'+eb("Verified place","مكان متأكد")+'</span>':"";
 /* سطر وصف واحد من «عن المكان» الموجود أصلًا، عشان مكانين في نفس المنطقة ميبانوش زي بعض. */
 const descOne=(()=>{const raw=String(publicCopy(p.description||"")).trim();if(!raw)return "";const first=raw.split(/[.!؟\n]/)[0].trim();if(!first)return "";if(first.length<=92)return first;const cut=first.slice(0,92);const at=cut.lastIndexOf(" ");return (at>40?cut.slice(0,at):cut).trim()+"…";})();
 const descLine=descOne?'<p class="place-card-line">'+escapePlaceHtml(descOne)+'</p>':"";
 return '<a class="vertical-card place-profile-card" href="/places/'+id+'/"><div class="card-photo">'+(image?'<img src="'+escapePlaceHtml(image)+'"'+respAttrs(image,50,100)+fullAttr(image)+' alt="'+name+'" loading="lazy" decoding="async" onerror="this.remove()">':'<span class="place-initial">'+name.slice(0,1)+'</span>')+'<span class="card-photo-tag">مكان تصوير</span>'+(placeHasNew(p)?'<span class="new-badge">جديد</span>':'')+'</div><div class="card-meta"><small>'+kind+'</small><h3>'+name+cardConfirmed+'</h3>'+descLine+(area&&name.indexOf(String(area).split('،')[0].trim())>=0?'':'<p>'+area+'</p>')+distanceChip(p)+'<div class="card-open"><span>اكتشف المكان والجلسات</span><span>←</span></div></div></a>';
}
// Home rails: one swipeable rail per category, only places that have a cover photo.
function railPlaceCard(p){
 const image=placeCardCover(p);
 const id=escapePlaceHtml(p.id),name=escapePlaceHtml(publicCopy(placeDisplayName(p.name)));
 /* A home card stands for the session shot at that place: it opens the session, not the place. */
 const sess=sessions.find(x=>x.id===p.session)||sessions.find(x=>x.placeId===p.id);
 const live=sess&&isLiveSession(sess)&&hasLocalGallery(sess)?sess:null;
 const href=live?'/sessions/'+encodeURIComponent(live.id)+'/':'/places/'+id+'/';
 const by=live?'<p class="c2-by">'+escapePlaceHtml(sessionPhotographer(live))+'</p>':'';
 return '<a class="card-v2" href="'+href+'"><div class="c2-photo"><img src="'+escapePlaceHtml(image)+'"'+respAttrs(image,50,100)+fullAttr(image)+' alt="'+name+'" loading="lazy" decoding="async" onerror="this.remove()"><span class="c2-veil"></span><div class="c2-copy"><div class="c2-place">'+V2PIN+'<h3>'+name+'</h3></div>'+by+'</div></div></a>';
}
function renderPlaceRails(){
 /* الأقسام اتشالت من الموقع بقراره (٢٦ ديسمبر): مفيش صفوف أقسام فوق الكروت،
    الفلاتر بقت «الكل» و«قريب مني» والمناسبات بس. */
 if(placeRails){placeRails.innerHTML="";placeRails.hidden=true;}
 return;
 if(!placeRails)return;
 const rails=placeSections.map(section=>{
  if(activePlaceFilter!=="all"&&activePlaceFilter!==section.id)return "";
  const places=placeDirectory.filter(p=>isPublishedPlace(p)&&sectionNameFor(p)===section.name&&Boolean(placeCover(p))&&(!activeOccasion||occasionsOf(p).includes(activeOccasion)));
  if(!places.length)return "";
  return '<div class="place-rail-block'+(section.id==="open-air"?" is-open-air":"")+'"><div class="rail-head"><h3>'+escapePlaceHtml(section.name)+'</h3></div><div class="place-rail" aria-label="'+escapePlaceHtml(section.name)+'">'+places.map(p=>railPlaceCard(p)).join("")+'</div></div>';
 }).join("");
 placeRails.innerHTML=rails||'<p class="places-empty">لا توجد أماكن متاحة في هذا القسم الآن.</p>';
 placeRails.setAttribute("aria-live","polite");
}
// رسالة قصيرة تحت الفلتر لو المتصفح سأل عن الإذن أو رفضه.
function nearNotice(text){
 const box=placeFiltersBox;
 if(!box)return;
 let note=box.querySelector(".near-notice");
 if(!text){note&&note.remove();return;}
 if(!note){note=document.createElement("p");note.className="near-notice";box.appendChild(note);}
 note.textContent=text;
}
// بعد الرسم: المسافة بتتحط جنب كل مكان، والترتيب بيبقى من الأقرب.
function annotateDistances(){
 if(!nearMe||!placeGrid)return;
 placeGrid.querySelectorAll('a[href^="/places/"]').forEach(card=>{
  const id=decodeURIComponent((card.getAttribute("href")||"").replace(/^\/places\//,"").replace(/\/$/,""));
  const place=placeDirectory.find(p=>p.id===id);
  const km=place?placeDistance(place):null;
  if(km===null)return;
  const meta=card.querySelector(".card-meta");
  if(!meta||meta.querySelector(".near-note"))return;
  const note=document.createElement("small");
  note.className="near-note";
  note.textContent=distanceLabel(km);
  meta.appendChild(note);
 });
}
function renderPlaceDirectory(){
 if(!placeGrid)return;
 const q=searchInput?.value||"";
 const visiblePlaces=placeDirectory.filter(p=>isPublishedPlace(p)&&placeInFilter(p,activePlaceFilter)&&matchesSearch(q,[p.name,p.area,p.category,p.kind,p.id,sessions.find(s=>s.placeId===p.id)?.name,...(placeSearchAliases[p.id]||[])]));
 const visibleSessions=q?sessions.filter(s=>{
  if(!hasLocalGallery(s))return false;
  const linkedPlace=placeDirectory.find(p=>p.id===s.placeId);
  const isPublic=linkedPlace?isPublishedPlace(linkedPlace):s.published===true;
  const parent=isPublic?linkedPlace:null;
  return isPublic&&sessionInFilter(s,activePlaceFilter)&&matchesSearch(q,[s.name,s.area,s.category,s.kind,s.id,parent?.name,parent?.area,...(placeSearchAliases[parent?.id]||[])]);
 }):[];
 if(nearMe)visiblePlaces.sort((a,b)=>{
  const da=placeDistance(a),db=placeDistance(b);
  return (da===null?Infinity:da)-(db===null?Infinity:db);
 });
 const results=[...visiblePlaces.map(placeCard),...visibleSessions.map(s=>card(s,true))];
 placeGrid.innerHTML=results.length?results.join(""):'<p class="places-empty">لا توجد أماكن أو جلسات تطابق بحثك. جرّب كلمة أخرى.</p>';
 placeGrid.setAttribute("aria-live","polite");
 annotateDistances();
}
let placesMap=null,placesMarkers=null;
function visiblePlacesForChooser(){
 const q=searchInput?.value||"";
 return placeDirectory.filter(p=>isPublishedPlace(p)&&placeInFilter(p,activePlaceFilter)&&matchesSearch(q,[p.name,p.area,p.category,p.kind,p.id,sessions.find(s=>s.placeId===p.id)?.name,...(placeSearchAliases[p.id]||[])]));
}
/* كل اللي ممكن العميل يكتبه ويلاقي الجلسة: اسم الجلسة، المكان، المنطقة، المصور، النوع، وأي اسم متسجل */
function sessionSearchValues(s){
 const place=getSessionPlace(s)||{};
 return [s.name,place.name,s.area,place.area,s.photographer,sessionPhotographer(s),
  ...(placeSearchAliases[place.id]||[]),...(placeSearchAliases[s.id]||[])];
}
/* الترتيب: اللي اسمه بيبدأ بالحرف الأول، وبعده اللي اسمه فيه الحرف، وبعده المصور، وبعده المنطقة.
   عشان أول حرف ما يرجّعش نفس الكروت بترتيب عشوائي. */
function sessionSearchScore(s,q){
 const terms=normalizeSearchText(q).split(" ").filter(Boolean);
 if(!terms.length)return 0;
 const place=getSessionPlace(s)||{};
 const groups=[
  [normalizeSearchText(s.name),normalizeSearchText(place.name)],
  [normalizeSearchText(sessionPhotographer(s))],
  [normalizeSearchText(s.area),normalizeSearchText(place.area)],
  [normalizeSearchText((placeSearchAliases[place.id]||[]).join(" ")),normalizeSearchText((placeSearchAliases[s.id]||[]).join(" "))]
 ];
 let score=0;
 for(const term of terms){
  let best=Infinity;
  groups.forEach((values,index)=>{
   for(const value of values){
    if(!value)continue;
    if(value.split(" ").some(word=>word.startsWith(term)))best=Math.min(best,index*2);
    else if(value.includes(term))best=Math.min(best,index*2+1);
   }
  });
  score+=best===Infinity?99:best;
 }
 return score;
}
/* أول حرف ممكن يطابق جلسات كتير، فبنحدد عدد الكروت بدل ما نحمّل صور كتير على الموبايل */
function searchCardLimit(q){
 const n=q.replace(/\s+/g,"").length;
 if(n<=1)return 8;
 if(n===2)return 12;
 return Infinity;
}
/* آخر صف في شبكة كروت الأماكن: بنوزّع كروته على عرض الصف كله بدل ما يسيب فراغ على الجنب. */
function fillLastRow(grid){
 if(!grid)return;
 const kids=[...grid.children].filter(el=>el.nodeType===1);
 if(!kids.length)return;
 kids.forEach(el=>{el.style.gridColumn="";});
 const cols=getComputedStyle(grid).gridTemplateColumns.split(" ").filter(Boolean).length;
 if(cols<2||kids.length<cols)return;
 const rest=kids.length%cols;
 if(rest===0)return;
 const span=Math.floor(cols/rest);
 if(span<2)return;
 kids.slice(-rest).forEach(el=>{el.style.gridColumn="span "+span;});
}
window.addEventListener("resize",()=>{
 const grid=document.querySelector("#placePills");
 if(grid&&grid.children.length)fillLastRow(grid);
});
/* عدّاد نتائج البحث: سطر صغير فوق الكروت، وبيختفي لما البحث يفضى. */
function setSearchStatus(query,count){
 const box=document.getElementById("searchStatus");
 if(!box)return;
 const q=String(query||"").trim();
 if(!q){box.hidden=true;box.innerHTML="";return;}
 /* صفر نتائج: الرسالة بتتكتب مرة واحدة بس في بلوك «مفيش نتائج» تحت، فالسطر ده بيختفي. */
 if(!count){box.hidden=true;box.innerHTML="";return;}
 const word=count===1?"نتيجة واحدة":count===2?"نتيجتين":count>=3&&count<=10?count+" نتائج":count+" نتيجة";
 box.innerHTML='<span>'+escapePlaceHtml(word)+' لـ«'+escapePlaceHtml(q)+'»</span><button type="button" class="search-clear" data-clear-search>امسح البحث</button>';
 box.hidden=false;
}
document.addEventListener("click",event=>{
 const btn=event.target.closest("[data-clear-search]");
 if(!btn||!searchInput)return;
 searchInput.value="";
 searchInput.focus();
 showAllPlaces=false;
 renderPlacesSection();renderPlacePills();renderPlacesMap();
});
function renderPlacePills(){
 if(!placePills)return;
 const q=((searchInput&&searchInput.value)||"").trim();
 /* نتايج البحث بقت كروت جلسات: صورة الكارت الجاهزة، وتفتح صفحة الجلسة نفسها */
 if(q){
  const hits=sessions.filter(s=>isLiveSession(s)&&matchesSearch(q,sessionSearchValues(s)))
   .map((s,index)=>({s,index,score:sessionSearchScore(s,q)}))
   .sort((a,b)=>a.score-b.score||a.index-b.index)
   .slice(0,searchCardLimit(q))
   .map(item=>item.s);
  /* عدّاد النتائج فوق الكروت، وحالة واضحة لما مفيش نتائج خالص. */
  setSearchStatus(q,hits.length);
  const mapBox=document.querySelector("#placesMap");
  if(mapBox)mapBox.hidden=false;
  if(!hits.length){
   placePills.classList.remove("search-cards");
   setPillsHTML('<div class="search-empty"><p>مفيش نتائج لـ«'+escapePlaceHtml(q)+'». جرّب اسم مكان أو منطقة تانية، أو امسح البحث وشوف كل الأماكن.</p><button type="button" class="search-clear" data-clear-search>امسح البحث</button></div>');
   placePills.hidden=false;
   /* خريطة كل الأماكن تحت نتيجة فاضية بتلخبط: بنخفيها لحد ما البحث يرجع نتايج. */
   const map=document.querySelector("#placesMap");
   if(map)map.hidden=true;
   return;
  }
  if(hits.length){
   placePills.classList.add("search-cards");
   setPillsHTML(hits.map(s=>{
    const placeRef=(getSessionPlace(s)||{}).name||'';
    /* اسم الجلسة لو مختلف عن اسم المكان، عشان ٤ جلسات في نفس المكان ما يبقوش ٤ كروت بنفس الاسم. */
    const place=publicCopy(s.name&&placeRef&&s.name!==placeRef?s.name:placeDisplayName(placeRef||s.name));
    const who=publicCopy(sessionPhotographer(s));
    if(s.addedFromPanel){
     const photo=img(s)||("/images/cards/"+encodeURIComponent(s.id)+".270.jpg");
     return '<a class="search-card search-card-live" href="/sessions/'+encodeURIComponent(s.id)+'/" aria-label="'+escapePlaceHtml(place+' — '+who)+'"><img src="'+photo+'" alt="'+escapePlaceHtml(place+' — '+who)+'" loading="lazy" decoding="async" onerror="this.remove()"><span class="sc-veil"></span><span class="sc-copy"><span class="sc-line">'+SC_PIN+'<b class="sc-name">'+escapePlaceHtml(place)+'</b></span><i class="sc-by">'+escapePlaceHtml(who)+'</i></span></a>';
    }
    const cardBase="/images/cards/"+encodeURIComponent(s.id);
    /* بعض الجلسات مالهاش كارت جاهز في /images/cards، فبنرجع لصورة الجلسة نفسها
       بدل ما الكارت يطلع بمربع مكسور. */
    const fallback=img(s);
    /* نفس كارت النتائج الغني للكل: اسم المكان/الجلسة والمصور ظاهرين، مش صورة لوحدها. */
    return '<a class="search-card search-card-live" href="/sessions/'+encodeURIComponent(s.id)+'/" aria-label="'+escapePlaceHtml(place+' — '+who)+'"><img src="'+cardBase+'.270.jpg" srcset="'+cardBase+'.270.jpg 270w, '+cardBase+'.jpg 540w" sizes="(max-width:720px) 128px, 148px" alt="'+escapePlaceHtml(place+' — '+who)+'" loading="lazy" decoding="async" onerror="this.onerror=null;this.srcset=\'\';this.src=\''+escapePlaceHtml(fallback)+'\';this.onerror=function(){this.remove();}"><span class="sc-veil"></span><span class="sc-copy"><span class="sc-line">'+SC_PIN+'<b class="sc-name">'+escapePlaceHtml(place)+'</b></span><i class="sc-by">'+escapePlaceHtml(who)+'</i></span></a>';
   }).join(""));
   return;
  }
 }
 setSearchStatus("",0);
 /* الصفحة الرئيسية: كروت الأماكن المربعة بتظهر على طول تحت البحث، مش بس وقت البحث. */
 if(!q&&document.body.classList.contains("home")&&placePills){
  let homes=placeDirectory.filter(p=>isPublishedPlace(p)&&placeCover(p)&&placeInFilter(p,activePlaceFilter));
  if(savedOnly){
   const saved=new Set(window.amakenHearts?window.amakenHearts.keys():[]);
   homes=homes.filter(p=>saved.has("p:"+p.id));
  }
  if(nearMe)homes=homes.slice().sort((a,b)=>{const da=placeDistance(a),db=placeDistance(b);return (da===null?Infinity:da)-(db===null?Infinity:db);});
  /* ترتيب الرئيسية الافتراضي: فيلا ريحانة، مسجد المشير، فيلا الوزير، جزيرة المعادي
     في أول صفين. ده ترتيب مبدئي بس - أي فلتر أو «قريب مني» بيرتّب براحته. */
  const HOME_PLACE_PINNED=["rehana-place","mosheer-place","villa-wazir-place","maadi-island-place"];
  if(activePlaceFilter==="all"&&!nearMe){
   const pinnedPlaces=HOME_PLACE_PINNED.map(id=>homes.find(p=>p.id===id)).filter(Boolean);
   if(pinnedPlaces.length)homes=pinnedPlaces.concat(homes.filter(p=>!HOME_PLACE_PINNED.includes(p.id)));
  }
  /* ١٢ مكان في العرض الافتراضي: صفوف كاملة على ٦ و٤ و٢ عمود، فمفيش صف ناقص بيسيب فراغ.
     باقي الأماكن بتوصل من «كل الأماكن» اللي في نفس الصفحة وفي باند الفوتر. */
  if(activePlaceFilter==="all"&&!nearMe&&!savedOnly)homes=homes.slice(0,12);
  if(!homes.length){
   placePills.classList.remove("search-cards");
   setPillsHTML('<p class="places-empty">'+(savedOnly?"لسه مفيش حاجة في المفضلة. دوس القلب على أي كارت، وهتلاقيه هنا.":"لا توجد أماكن في هذا القسم الآن.")+'</p>');
   return;
  }
  if(homes.length){
   placePills.classList.remove("search-cards");
   /* الكروت اللي جاية من السيرفر بتتحط زي ما هي طالما نفس الأماكن بنفس الترتيب:
      إعادة بنائها بتفضّي المكان لحظة وترجّعه، وده كان بيعمل قفزة في الصفحة. */
   const shown=[...placePills.querySelectorAll('a[href^="/places/"]')];
   if(shown.length===homes.length&&homes.every((p,i)=>shown[i].getAttribute("href")==="/places/"+p.id+"/")){fillLastRow(placePills);return;}
   setPillsHTML(homes.map(p=>{
    const name=escapePlaceHtml(publicCopy(placeDisplayName(p.name)));
    const cover=escapePlaceHtml(placeCover(p));
    const area=escapePlaceHtml(String(publicAddress(p.area)||"").split("،")[0].slice(0,26));
    return '<a class="place-square" href="/places/'+escapePlaceHtml(p.id)+'/"><span class="ps-shot"><img src="'+cover+'"'+respAttrs(cover,46,15)+fullAttr(cover)+' alt="'+name+'" loading="lazy" decoding="async" fetchpriority="low" onerror="this.remove()"></span><span class="ps-name">'+name+'</span><span class="ps-area">'+area+'</span>'+distanceChip(p)+'</a>';
   }).join(""));
   fillLastRow(placePills);
   return;
  }
 }
 /* شريط أيقونات الأماكن فوق الخريطة اتشال: البحث بيعرض كروت جلسات بس،
    و«كل الأماكن» لسه متاحة من زرارها في الصفحة ومن القائمة. */
 placePills.classList.remove("search-cards");
 setPillsHTML("");
}
/* ── الخريطة: فلتر بالفئة، تجميع الدبابيس، وشيت المكان جوه الموقع ── */
function openPlaceSheet(p){
 if(!p)return;
 let sheet=document.getElementById("mapSheet");
 if(!sheet){
  sheet=document.createElement("div");
  sheet.id="mapSheet";
  sheet.className="map-sheet";
  sheet.setAttribute("role","dialog");
  sheet.setAttribute("aria-modal","true");
  document.body.appendChild(sheet);
 }
 const cover=placeCardCover(p)||placeCover(p);
 const name=escapePlaceHtml(publicCopy(placeDisplayName(p.name)));
 const area=escapePlaceHtml(publicAddress(p.areaShort||p.area||""));
 sheet.innerHTML='<div class="map-sheet-backdrop" data-sheet-close></div><div class="map-sheet-card"><button type="button" class="map-sheet-close" data-sheet-close aria-label="إغلاق">×</button>'+(cover?'<img class="map-sheet-img" src="'+cover+'"'+respAttrs(cover,90,40)+' alt="'+name+'" loading="eager" decoding="async" onerror="this.remove()">':'')+'<div class="map-sheet-body"><h2>'+name+'</h2>'+(area?'<p class="map-sheet-area">'+area+'</p>':'')+'<a class="map-sheet-btn" href="/places/'+encodeURIComponent(p.id)+'/">افتح المكان</a></div></div>';
 sheet.classList.add("is-open");
 document.body.classList.add("map-sheet-open");
}
function closePlaceSheet(){
 const sheet=document.getElementById("mapSheet");
 if(!sheet)return;
 sheet.classList.remove("is-open");
 document.body.classList.remove("map-sheet-open");
}
/* دبابيس على نفس المكان: فلامنجو وريحانة بينهم ٢٧٤ متر، فبيتراكبوا على خريطة القاهرة.
   الحل إزاحة صغيرة للدبابيس المتقاربة على دايرة حوالين نقطتهم الحقيقية — من غير
   أرقام تجميع ومن غير فلتر، وكل دبوس بيفضل زرار بيفتح المكان بتاعه.
   الإزاحة بتتحسب على الشاشة (بالبكسل) عشان تشتغل على أي زوم. */
function spreadMapPins(pinList, map) {
  if (!map || !pinList.length) return;
  const zoom = map.getZoom();
  const pts = pinList.map(item => ({ marker: item.marker, ll: item.ll, pt: map.project(item.ll, zoom) }));
  /* كل دبوس بيرجع لمكانه الحقيقي الأول، وبعدين بنعيد التجميع من الأول. */
  pts.forEach(item => item.marker.setLatLng(item.ll));
  const taken = new Set();
  for (let i = 0; i < pts.length; i += 1) {
    if (taken.has(i)) continue;
    const group = [i];
    for (let j = i + 1; j < pts.length; j += 1) {
      if (taken.has(j)) continue;
      if (pts[i].pt.distanceTo(pts[j].pt) < 44) group.push(j);
    }
    if (group.length < 2) continue;
    group.forEach(index => taken.add(index));
    const cx = group.reduce((sum, index) => sum + pts[index].pt.x, 0) / group.length;
    const cy = group.reduce((sum, index) => sum + pts[index].pt.y, 0) / group.length;
    /* نصف قطر يكفي إن دبوسين (٤٠ بكسل) ما يتراكبوش. */
    const radius = group.length === 2 ? 26 : 28;
    group.forEach((index, order) => {
      const angle = (2 * Math.PI * order) / group.length - Math.PI / 2;
      const point = L.point(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius);
      pts[index].marker.setLatLng(map.unproject(point, zoom));
    });
  }
}

function renderPlacesMap(){
 const el=document.getElementById("placesMap");
 if(!el||!window.L)return;
 if(!placesMap){
  placesMap=L.map(el,{scrollWheelZoom:false}).setView([30.04,31.27],10);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:"© OpenStreetMap"}).addTo(placesMap);
  placesMarkers=L.layerGroup().addTo(placesMap);
 }
 placesMarkers.clearLayers();
 const q=searchInput?.value||"";
 const visible=placeDirectory.filter(p=>isPublishedPlace(p)&&hasVerifiedCoordinates(p)&&placeInFilter(p,activePlaceFilter)&&matchesSearch(q,[p.name,p.area,p.category,p.kind,p.id,sessions.find(s=>s.placeId===p.id)?.name,...(placeSearchAliases[p.id]||[])]));
 const pinList=[];
 visible.forEach(p=>{
    const pinName=publicCopy(placeDisplayName(p.name));
  /* الدبوس زرار على الخريطة، فلازم يكون ليه اسم يتقرا */
  const marker=L.marker(p.coordinates,{icon:L.divIcon({className:"map-pin",html:"<span></span>",iconSize:[40,40],iconAnchor:[20,40]}),title:pinName,alt:pinName});
  marker.on("add",()=>{const icon=marker.getElement();if(icon){icon.setAttribute("aria-label",pinName);icon.setAttribute("title",pinName);}});
  marker.on("click",()=>openPlaceSheet(p));
  marker.addTo(placesMarkers);
  pinList.push({marker,ll:L.latLng(p.coordinates[0],p.coordinates[1])});
 });
 /* الدبابيس المتقاربة تتفرّق شوية، وبتترتب تاني كل مرة الزوم يتغير. */
 placesMap._pinList=pinList;
 spreadMapPins(placesMap._pinList,placesMap);
 /* الإزاحة بتتحسب على الشاشة، فأي تغيير في الزوم أو حركة الخريطة بيعيد ترتيبها،
   وكمان مرة متأخرة بعد ما الخريطة تاخد مقاسها الحقيقي. */
 if(!placesMap._pinSpread){
  placesMap._pinSpread=true;
  const reapply=()=>spreadMapPins(placesMap._pinList||[],placesMap);
  placesMap.on("zoomend",reapply);
  placesMap.on("moveend",reapply);
  setTimeout(reapply,300);
  setTimeout(reapply,1200);
 }
}
function initInlineMaps(){
 if(!window.L)return;
 document.querySelectorAll(".venue-map[data-lat]").forEach(el=>{
  if(el.dataset.ready==="1")return;
  el.dataset.ready="1";
  const lat=parseFloat(el.dataset.lat),lng=parseFloat(el.dataset.lng);
  if(!isFinite(lat)||!isFinite(lng))return;
  const map=L.map(el,{scrollWheelZoom:false}).setView([lat,lng],15);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:"© OpenStreetMap"}).addTo(map);
  const pinLabel=((document.querySelector("h1")||{}).textContent||"").trim()||"مكان التصوير";
  const marker=L.marker([lat,lng],{title:pinLabel,alt:pinLabel,icon:L.divIcon({className:"map-pin",html:"<span></span>",iconSize:[40,40],iconAnchor:[20,40]})}).addTo(map);
  const pid=el.dataset.placeId;
  const dir=el.dataset.dir;
  if(dir){
   el.classList.add("venue-map-tap");
   let last=0;
   const go=()=>{const t=Date.now();if(t-last<700)return;last=t;window.open(dir,"_blank","noopener");};
   map.on("click",go);
   marker.on("click",go);
   el.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();go();}});
  }else if(pid)marker.on("click",()=>{const place=placeDirectory.find(p=>p.id===pid);if(place)openPlaceSheet(place);});
  setTimeout(()=>map.invalidateSize(),150);
 });
}
const getSessionPlace=session=>placeDirectory.find(place=>place.id===session.placeId);
function venueMap(record,stillId,openByDefault=false,dirOnTap=false){
 const name=escapePlaceHtml(publicCopy(record.name));
 const precise=hasVerifiedCoordinates(record);
 const query=encodeURIComponent(precise?record.coordinates.join(","):[record.name,record.area,"مصر"].filter(Boolean).join("، "));
 const dir="https://www.google.com/maps/search/?api=1&query="+query;
 const dirTile=actionTile({icon:TILE.pin,label:"الاتجاهات",href:dir,attrs:' target="_blank" rel="noopener"'});
 if(!precise){
  return '<figure class="place-map-figure"><p class="place-description">الدبوس الدقيق للمكان لسه قيد التأكيد، وتقدر توصله بالاتجاهات.</p><div class="tile-row">'+dirTile+'</div></figure>';
 }
 const mapId="venueMap-"+(stillId||record.id||"place");
 const tapAttrs=dirOnTap?' data-dir="'+dir+'" tabindex="0"':"";
 const ariaLabel=dirOnTap?('خريطة موقع '+name+'، اضغط للاتجاهات'):('خريطة موقع '+name);
 const caption=dirOnTap?'':'<figcaption><div class="tile-row">'+dirTile+'</div></figcaption>';
 const hint=dirOnTap?'<span class="venue-map-hint" aria-hidden="true">'+TILE.pin+'الاتجاهات</span>':"";
 return '<figure class="place-map-figure"><div class="place-map-wrap"><div class="place-map venue-map" id="'+mapId+'" data-lat="'+record.coordinates[0]+'" data-lng="'+record.coordinates[1]+'" data-name="'+name+'" data-place-id="'+escapePlaceHtml(record.id||"")+'"'+tapAttrs+' role="application" aria-label="'+ariaLabel+'"></div>'+hint+'</div>'+caption+'</figure>';
}
const sessionBooking=s=>Boolean(s&&s.booking&&/^20[0-9]{10}$/.test(String(s.booking.phone||"")));
const photographerWhatsapp=name=>{const hit=sessions.find(x=>isLiveSession(x)&&sessionPhotographer(x)===name&&x.booking&&/^20[0-9]{10}$/.test(String(x.booking.phone||"")));return hit?String(hit.booking.phone):"";};
const sessionCoverSessions=["flamingo-adel","loaloa-hotel","porto","flamingo-team"];
const newSessionIds=["flamingo-adel","mosheer-2","mosheer-3","mosheer-4"];
const heroImg=s=>sessionCoverSessions.includes(s.id)?`/images/sessions/${imageFolder(s)}/cover.webp`:img(s);
const sessionPhotos=s=>{
 if(s.photoFiles&&s.photoFiles.length)return s.photoFiles.map(f=>`/images/sessions/${imageFolder(s)}/${f}`);
 const n=placePhotoCount[imageFolder(s)]||0;
 return Array.from({length:n},(_,i)=>`/images/sessions/${imageFolder(s)}/${String(i+1).padStart(2,"0")}.webp`);
};
const placeHasNew=p=>sessions.some(s=>s.placeId===p.id&&newSessionIds.includes(s.id));
const placeDisplayName=raw=>{
 const t=String(raw||"");
 const m=t.match(/^(.+?)\s*[\u2013\u2014-]\s*([A-Za-z].*)$/);
 if(m&&/[\u0600-\u06FF]/.test(m[1]))return m[1].trim();
 return t;
};
function sessionIntro(session){
 const place=getSessionPlace(session);
 const placeName=escapePlaceHtml(publicCopy(place?.name||session.name));
 const photographer=sessionPhotographer(session);
 const isV2=Boolean(V2[session.id]&&V2[session.id].cover);
 const mapRecord=hasVerifiedCoordinates(place||{})?place:session;
 const canBook=session.id==="porto"||sessionBooking(session);

 const booking=canBook?actionTile({icon:TILE.calendar,label:"احجز الجلسة",primary:true,attrs:' id="bookNow" data-book-session="'+escapePlaceHtml(session.id)+'"'}):legacyBookingPhone(session)?actionTile({icon:TILE.calendar,label:"احجز الجلسة",primary:true,attrs:' id="bookNow"'}):"";
 const sticky=isV2?"":canBook?`<button type="button" class="sticky-book" data-book-session="${session.id}">${TILE.calendar}<span>احجز موعد</span></button>`:legacyBookingPhone(session)?`<button type="button" class="sticky-book" data-sticky-book>${TILE.calendar}<span>احجز موعد</span></button>`:"";
 const navTiles=(session.placeId?actionTile({icon:TILE.pin,label:publicCopy(placeName),href:"/places/"+encodeURIComponent(session.placeId)+"/"}):"")
  +(photographerPageFor(photographer)?actionTile({icon:TILE.camera,label:"المصور",href:photographerPageFor(photographer)}):"")
  +(isV2?"":booking);
const navHtml=`<nav class="session-nav session-nav-tiles" aria-label="روابط الجلسة"><div class="tile-row">${navTiles}</div></nav>`;
 return `<section class="section-wrap session-location" aria-label="مكان الجلسة والتنقل">${isV2?"":navHtml}<div class="session-map"><h2>موقع المكان</h2>${venueMap(mapRecord,place?.id,true,true)}</div></section>${sticky}`;
}

// الأقسام والقائمة العلوية: بنقرأهم من قاعدة البيانات. لو الطلب فشل، الافتراضي الثابت فوق بيفضل شغال.
async function loadSections(){
 try{
  const response=await fetch("/api/sections",{cache:"no-store"});
  if(!response.ok)return;
  const data=await response.json();
  const list=(Array.isArray(data.sections)?data.sections:[]).filter(section=>section&&section.id&&section.name);
  if(!list.length)return;
  placeSections=list.map((section,index)=>({id:String(section.id),name:String(section.name),position:Number.isFinite(Number(section.position))?Number(section.position):index}));
 }catch{}
}
async function loadSiteNav(){
 try{
  const response=await fetch("/api/nav",{cache:"no-store"});
  if(!response.ok)return;
  const data=await response.json();
  const items=(Array.isArray(data.items)?data.items:[]).filter(item=>item&&item.label&&item.href);
  const nav=document.querySelector("#site-nav");
  if(!items.length||!nav)return;
  nav.innerHTML=items.map(item=>'<a href="'+escapePlaceHtml(item.href)+'">'+escapePlaceHtml(item.label)+'</a>').join("");
 }catch{}
}
// لينك قسم من القائمة العلوية بيوصل هنا في صورة ?section=<id>، فبنفتح المكان على القسم ده.
function applySectionFromUrl(){
 try{
  const id=new URLSearchParams(location.search).get("section");
  if(id&&sectionNameById(id))activePlaceFilter=id;
 }catch{}
}

// أسماء الأماكن المعدّلة بقرار المستخدم (21 ديسمبر 2026). القاعدة هي المصدر، فالتعديل بيتطبق
// بعد الدمج مع /api/places وبيوقف لوحده لو الاسم في القاعدة اتغيّر بعد كده من لوحة التحكم.
const PLACE_RENAMES={
 "madinaty-place":{from:"مدينتي – مدخل 1",to:"مدينتي"},
 "mosheer-place":{from:"مسجد المشير طنطاوي",to:"مسجد المشير"}
};
function applyPlaceRenames(){
 for(const id in PLACE_RENAMES){
  const rule=PLACE_RENAMES[id];
  const place=placeDirectory.find(p=>p.id===id);
  if(place&&String(place.name||"").trim()===rule.from)place.name=rule.to;
  sessions.filter(s=>s.placeId===id).forEach(s=>{if(String(s.name||"").trim()===rule.from)s.name=rule.to;});
 }
}
async function initializePlaceViews() {
  await loadSections();
  try {
    const response = await fetch("/api/places", { cache: "no-store" });
    if (response.ok) {
      const data = await response.json();
      for (const place of placeDirectory) if (!["loaloa-hotel-place","al-azhar-park-place","porto-session","desert-rose-place"].includes(place.id)) place.published = false;
      for (const record of (Array.isArray(data.places) ? data.places : [])) {
        const existing = placeDirectory.find(place => place.id === record.id);
        const coordinates = Array.isArray(record.coordinates) && record.coordinates.length === 2
          ? record.coordinates.map(Number)
          : null;
        if (existing) {
          Object.assign(existing, {
            name: record.name,
            kind: record.kind,
            category: record.category,
            area: record.area,
            description: record.description,
            landmark: record.landmark || "",
            features: record.features && typeof record.features === "object" ? record.features : {},
            rules: record.rules && typeof record.rules === "object" ? record.rules : {},
            verified: record.verified === true,
            confirmed: record.confirmed === true,
            faq: Array.isArray(record.faq) ? record.faq : [],
            /* قيمة فاضية في اللوحة ما بتمسحش إحداثيات معروفة من بيانات الموقع —
               ده اللي خلّى الخريطة تفقد ٩ دبابيس قبل كده. */
            ...(coordinates ? { coordinates } : {}),
            sectionId: record.sectionId || null,
            published: record.published === true
          });
        } else {
          placeDirectory.push({
            id: record.id,
            name: record.name,
            kind: record.kind,
            category: record.category,
            area: record.area,
            description: record.description,
            landmark: record.landmark || "",
            features: record.features && typeof record.features === "object" ? record.features : {},
            rules: record.rules && typeof record.rules === "object" ? record.rules : {},
            verified: record.verified === true,
            confirmed: record.confirmed === true,
            faq: Array.isArray(record.faq) ? record.faq : [],
            coordinates,
            sectionId: record.sectionId || null,
            published: record.published === true,
            folder: null,
            session: null
          });
        }
      }
    }
  } catch {
    // Keep the existing static directory available if the public API is temporarily unavailable.
  }
  applyPlaceRenames();
  for (const place of placeDirectory) if (isHiddenPlace(place.id)) place.published = false;
  applySectionFromUrl();
  if (!nonHomeRoute) {
    renderPlaceFilters();
    renderPlacesSection();
    renderPlacePills();
    renderPlacesMap();
  }
  if (/^\/places\/?$/.test(path)) renderAllPlacesPage();
  renderBandAreas();
  const placeMatch=location.pathname.match(/^\/places\/([^/]+)\/?$/);
if(placeMatch){
 const p=placeDirectory.find(x=>x.id===placeMatch[1]&&isPublishedPlace(x));
 if(p){
  const rawPlaceName=publicCopy(placeDisplayName(p.name)),rawPlaceArea=publicAddress(p.area);
  const safePlaceName=escapePlaceHtml(rawPlaceName);
  const safePlaceArea=escapePlaceHtml(rawPlaceArea);
  const safePlaceDescription=(p.description&&!p.hideDescription)?escapePlaceHtml(publicCopy(p.description)):"";
  setPageTitle("/places/"+p.id+"/",placeDisplayName(p.name)+" | مكان تصوير");
  /* الجلسات المعروضة على صفحة المكان = الجلسات الحيّة بس. جلسة مخفية أو مش منشورة
     ما بتظهرش هنا، عشان ما يفضلش لينك على صفحة ٤٠٤. */
  const linkedSessions=sessions.filter(s=>s.placeId===p.id&&isLiveSession(s)&&(placePhotoCount[imageFolder(s)]||0)>0);
  const v2Cover=(V2[p.id]&&V2[p.id].cover)||"";
  /* صفحة ديزرت روز تفضل إنجليزي زي ما هي — بقية صفحات الأماكن عربي */
  const EN_PLACE=p.folder==="desert-rose";const eb=(en,ar)=>EN_PLACE?en:ar;
  const karemPlaceShowcase=(()=>{
   const sc=window.KAREM_SHOWCASE||{};const n=Array.isArray(sc.photos)?sc.photos.length:0;
   if(p.folder!=="desert-rose"||!n)return "";
   return '<section class="section-wrap place-linked-session ks-place-section"><div class="section-heading"><div><p class="eyebrow">PHOTOGRAPHY SHOWCASE</p><h2>بورتفوليو <em>كريم أحمد</em> في ديزرت روز</h2></div></div><div class="place-session-list"><a class="vertical-card place-session-card" href="/photographers/karem-ahmed/showcase/"><div class="card-photo"><img src="/images/showcase/karem-ahmed/cover.webp" alt="The Desert Rose Portfolio — Karem Ahmed" loading="eager" decoding="async" onerror="this.remove()"><span class="card-photo-tag">AMAKEN · SHOWCASE</span></div><div class="card-meta"><small>كريم أحمد · '+n+' صورة</small><h3>The Desert Rose Portfolio</h3><div class="card-open"><span>عرض البورتفوليو</span><span>←</span></div></div></a></div><p class="ks-place-note"><a class="text-link" href="/photographers/karem-ahmed/">صفحة المصور كريم أحمد <span>←</span></a></p></section>';
  })();
  const hero=placeCover(p);
  const mapMarkup=venueMap(p,p.id,true,true);
  const sessionMarkup=linkedSessions.length?'<section class="section-wrap place-linked-session"><div class="section-heading"><div><h2>جلسات التصوير في <em>'+safePlaceName+'</em></h2></div></div><div class="place-session-list">'+linkedSessions.map(linked=>'<a class="vertical-card place-session-card" href="/sessions/'+linked.id+'/"><div class="card-photo"><img src="'+cardImg(linked)+'" alt="غلاف جلسة '+escapePlaceHtml(publicCopy(linked.name))+'" loading="eager" decoding="async" onerror="this.remove()"><span class="card-photo-tag">'+eb("AMAKEN · SESSION","جلسة تصوير")+'</span></div><div class="card-meta"><small>'+escapePlaceHtml(publicCopy(sessionPhotographer(linked)))+' · '+(placePhotoCount[imageFolder(linked)]||(linked.photoFiles||[]).length)+' صورة</small><h3>'+escapePlaceHtml(publicCopy(linked.name))+'</h3><div class="card-open"><span>عرض صفحة الجلسة</span><span>←</span></div></div></a>').join('')+'</div></section>':'';
  const sessionMarkupV2=v2Cover?(linkedSessions.length?'<section class="section-wrap place-linked-session" id="sessions"><div class="section-heading"><div><h2>جلسات التصوير في <em>'+safePlaceName+'</em></h2></div></div><div class="sessions-grid place-session-grid">'+linkedSessions.map((s,i)=>v2Card(s,i<3,linkedSessions.length>1?s.name:"",[100,50])).join("")+'</div></section>':''):sessionMarkup;
  /* معرض صور المكان: كل صورة منسوبة للمصور صاحب الجلسة اللي جاية منها.
     لو الجلسة مالهاش مصور معروف، الصورة بتظهر من غير اسم — مفيش نسبة لحد بالغلط. */
  const placeGalleryItems=[];
  const seenPhotos=new Set();
  for(const ls of linkedSessions){
   const by=String(ls.photographer||"").trim();
   const byPage=photographerPageFor(by);
   const files=(ls.photoFiles&&ls.photoFiles.length?ls.photoFiles:[]);
   for(const src of sessionPhotos(ls)){
    if(placeGalleryItems.length>=12)break;
    if(/cover\.webp$/i.test(src)||seenPhotos.has(src))continue;
    seenPhotos.add(src);
    const file=src.split("/").pop();
    const alt=(ls.photoAlts&&ls.photoAlts[file])||"";
    placeGalleryItems.push({src,alt,by,byPage:byPage||"",sessionId:ls.id});
   }
  }
  const placeGalleryMarkup=placeGalleryItems.length>=3?'<section class="section-wrap place-gallery-sec" aria-label="صور من المكان"><div class="section-heading"><div><h2>صور من <em>'+safePlaceName+'</em></h2><p class="section-description">صور من جلسات حقيقية في المكان — دوس على أي صورة تكبّرها.</p></div></div><div class="plg-grid">'+placeGalleryItems.map((it,i)=>'<button class="plg-cell" type="button" data-plg="'+i+'" aria-label="كبّر الصورة '+(i+1)+' من '+placeGalleryItems.length+'"><img src="'+it.src+'"'+respAttrs(it.src,46,24)+fullAttr(it.src)+' alt="'+escapePlaceHtml(it.alt||("صورة من "+safePlaceName))+(it.by?" — تصوير "+escapePlaceHtml(it.by):"")+'" loading="lazy" decoding="async" onerror="this.closest(\'button\').remove()"></button>').join('')+'</div></section>':'';
  const placeGalleryLb=placeGalleryItems.length>=3?'<div class="dec-lb" id="pgLb" role="dialog" aria-modal="true" aria-label="صور من '+escapePlaceHtml(safePlaceName)+'" tabindex="-1"><button class="dec-lb-close" type="button" aria-label="إغلاق">×</button><button class="dec-lb-nav dec-lb-prev" type="button" aria-label="الصورة السابقة">‹</button><img alt=""><button class="dec-lb-nav dec-lb-next" type="button" aria-label="الصورة التالية">›</button><span class="dec-lb-count" dir="ltr"></span><p class="plg-cap" aria-live="polite"></p></div>':"";
  const stripMarkup=placeGalleryMarkup;
  const bookableHere=sessions.filter(s=>s.placeId===p.id&&isLiveSession(s)&&(s.id==="porto"||sessionBooking(s)));
  const bookTargets=bookableHere.length?bookableHere:linkedSessions;
  const bookMarkup=bookableHere.length===1?'<section class="section-wrap place-book"><div class="tile-row">'+actionTile({icon:TILE.calendar,label:"احجز موعد",primary:true,attrs:' data-book-session="'+escapePlaceHtml(bookableHere[0].id)+'"'})+'</div>'+bookTrustLine()+'</section>':bookableHere.length>1?'':bookTargets.length?'<section class="section-wrap place-book">'+(bookTargets.length>1?'<p class="place-book-label">احجز الجلسة المناسبة لك</p>':'')+'<div class="tile-row place-book-row">'+bookTargets.map(s=>bookableHere.length?actionTile({icon:TILE.calendar,label:publicCopy(s.name),primary:true,attrs:' data-book-session="'+escapePlaceHtml(s.id)+'"'}):actionTile({icon:TILE.calendar,label:"احجز موعد",primary:true,href:"/sessions/"+escapePlaceHtml(s.id)+"/"})).join('')+'</div></section>':'';
  const packagesMarkup=packagesSection(p,{payNote:p.packagesNote});
  const addressPending=/(قيد التأكيد|قيد المراجعة|غير مؤكد)/.test(p.area);
  const heroVisual=hero?'<img class="place-detail-cover" src="'+hero+'"'+respAttrs(hero,100,100)+fullAttr(hero)+' alt="صورة المكان '+safePlaceName+'" loading="eager" fetchpriority="high" decoding="async" onerror="this.remove()">':'';
  const addressBadge=addressPending?'<span class="place-hero-status pending">الموقع قيد التأكيد</span>':'<span class="place-hero-status">موقع التصوير</span>';
  /* هيرو المكان: صورة أكبر على الموبايل، والاسم والمنطقة تحته، وزرار واحد يودّي على الجلسات */
  /* زرار واحد لكل وظيفة: قسم الجلسات تحته بيعرض الجلسات، فمفيش زرار تاني لنفس الحاجة. */
  const heroCta=null;
  /* مميزات المكان وقواعده: من اللوحة بس. اللي مش متأكد منه ما بيتكتبش، والمكان اللي
     مفيهوش بيانات مبيظهرش له القسم خالص — مفيش تخمين ومفيش سطور فاضية. */
  const PLACE_FEATURE_LABELS={naturalLight:eb("Natural light","نور طبيعي"),indoor:eb("Indoor","داخلي"),outdoor:eb("Outdoor","خارجي"),dressing:eb("Dressing room","غرفة تجهيز"),parking:eb("Parking","باركينج"),ac:eb("Air conditioning","تكييف")};
  const PLACE_RULE_LABELS={allowed:eb("Allowed","مسموح"),banned:eb("Not allowed","ممنوع"),conditions:eb("Shooting rules","شروط التصوير")};
  const placeFeatures=p.features&&typeof p.features==="object"?p.features:{};
  const placeRules=p.rules&&typeof p.rules==="object"?p.rules:{};
  /* مميزات المكان: بنكتب اللي متأكد منه بس — فيه أو مفيش. «مش متأكد» مش بتظهر خالص. */
  const FEATURE_TEXT={
    naturalLight:[eb("Natural light","فيه نور طبيعي"),eb("No natural light","مفيش نور طبيعي")],
    indoor:[eb("Indoor","المكان داخلي"),eb("No indoor space","مفيش مكان داخلي")],
    outdoor:[eb("Outdoor","المكان خارجي"),eb("No outdoor space","مفيش مكان خارجي")],
    dressing:[eb("Dressing room","فيه غرفة تجهيز"),eb("No dressing room","مفيش غرفة تجهيز")],
    parking:[eb("Parking","فيه باركينج"),eb("No parking","مفيش باركينج")],
    ac:[eb("Air conditioning","فيه تكييف"),eb("No air conditioning","مفيش تكييف")]
  };
  const featureList=Object.keys(FEATURE_TEXT).filter(key=>placeFeatures[key]===true||placeFeatures[key]===false)
    .map(key=>placeFeatures[key]===true?FEATURE_TEXT[key][0]:FEATURE_TEXT[key][1]);
  /* السعة اتشالت من صفحات الأماكن (قرار مسعد ١ يناير): رقم قاعة مناسبات، مش معلومة تصوير. */
  const capacityLine="";
  const ruleLines=Object.keys(PLACE_RULE_LABELS).filter(key=>String(placeRules[key]||"").trim()).map(key=>[PLACE_RULE_LABELS[key],String(placeRules[key]).trim()]);
  /* البلوك كله بيختفي لو مفيش ولا معلومة مؤكدة: مفيش أسطر «غير متاح» ولا بلوك فاضي.
     معلومة أو اتنين = سطر صغير. البلوك بعنوان بيظهر من ٣ معلومات، أو معلومتين + تصريح تصوير. */
  const factCount=featureList.length+(capacityLine?1:0)+ruleLines.length;
  const showBlock=factCount>=3||(factCount>=2&&ruleLines.length>0);
  const lineParts=featureList.slice();
  if(capacityLine)lineParts.push(eb("Capacity","السعة")+": "+capacityLine);
  ruleLines.forEach(rule=>lineParts.push(rule[0]+": "+rule[1]));
  const placeMoreMarkup=showBlock
   ?'<div class="place-more"><div class="place-more-block"><h3>'+eb("Place features","مميزات المكان وقواعده")+'</h3>'+
      (featureList.length?'<ul class="place-chips">'+featureList.map(item=>'<li>'+escapePlaceHtml(item)+'</li>').join("")+'</ul>':"")+
      (capacityLine?'<p class="place-more-cap">'+eb("Capacity","السعة")+': <b>'+escapePlaceHtml(capacityLine)+'</b></p>':"")+
      (ruleLines.length?'<dl class="place-permits">'+
        ruleLines.map(rule=>'<div class="place-permit"><dt>'+escapePlaceHtml(rule[0])+'</dt><dd>'+escapePlaceHtml(rule[1])+'</dd></div>').join("")+
        '</dl>':"")+
      '</div></div>'
   :(lineParts.length?'<p class="place-more-line">'+escapePlaceHtml(lineParts.join(" · "))+'</p>':"");

  /* أسئلة المكان: سؤال واحد = سطر، ٢–٣ = بلوك. ولو مفيش سؤال وجواب كاملين مفيش حاجة خالص. */
  const faqItems=(Array.isArray(p.faq)?p.faq:[]).filter(item=>item&&String(item.q||"").trim()&&String(item.a||"").trim()).slice(0,3);
  const faqMarkup=faqItems.length>=2
    ?'<section class="place-faq" aria-label="أسئلة المكان"><h2>'+eb("Place questions","أسئلة المكان")+'</h2><dl class="place-faq-list">'+
      faqItems.map(item=>'<div class="place-faq-item"><dt>'+escapePlaceHtml(item.q)+'</dt><dd>'+escapePlaceHtml(item.a)+'</dd></div>').join("")+
      '</dl></section>'
    :(faqItems.length===1
      ?'<p class="place-faq-line"><b>'+escapePlaceHtml(faqItems[0].q)+'</b> '+escapePlaceHtml(faqItems[0].a)+'</p>'
      :"");
  /* شارة «مكان متأكد»: مفتاح في اللوحة (confirmed)، مقفول افتراضيًا لكل مكان.
     حقل verified بقى للدبوس بس ومش بيظهر للزائر. */
  const verifiedBadge=p.confirmed===true?'<span class="place-verified" title="'+eb("Place details confirmed with its owner","بيانات المكان اتأكدت مع صاحبه")+'">'+eb("Verified place","مكان متأكد")+'</span>':"";
  const verifiedNote=p.confirmed===true?'<p class="place-verified-note">'+eb("Verified place: the address and rules were confirmed with the owner.","مكان متأكد: العنوان والقواعد اتأكدوا مع صاحب المكان.")+'</p>':"";
  const heroBlock=v2Cover?coverV2({img:v2Cover,pos:V2[p.id].pos,name:rawPlaceName,tag:placeTypeTag(p),area:placeShortArea(p),cta:heroCta,status:verifiedBadge}):(hero?'<section class="place-detail-hero">'+heroVisual+'<div class="place-detail-shade"></div><div class="place-detail-copy"><p class="eyebrow">'+eb("AMAKEN · PHOTOGRAPHY PLACE","مكان تصوير")+'</p><h1>'+safePlaceName+'</h1>'+verifiedBadge+addressBadge+'<p>'+safePlaceArea+'</p></div></section>':'<section class="section-wrap place-plain-head"><p class="eyebrow">'+eb("AMAKEN · PHOTOGRAPHY PLACE","مكان تصوير")+'</p><h1>'+safePlaceName+'</h1>'+verifiedBadge+addressBadge+'<p>'+safePlaceArea+'</p></section>');
  /* حقائق المكان: حاجات من بياناتنا نفسها، مش كلام تسويقي. */
  const placeFactsMarkup=(()=>{
    const facts=[];
    const kindLabel=kindAr(p.kind||"");
    /* قيمة اللوحة بتغلب المكتوبة في الكود؛ فاضي = مفيش سطر خالص. */
    const landmark=(p.landmark||PLACE_LANDMARK[p.id]||"").trim();
    if(landmark)facts.push(["أقرب علامة",landmark]);
    const extra=placeFactsFor(p.id);
    /* النوع: الوصف المؤكد من جدول بيانات الأماكن بيغلب التصنيف القصير. */
    const typeText=String(extra.type||"").trim()||kindLabel;
    if(typeText)facts.push([eb("Place type","نوع المكان"),eb(String(extra.typeEn||"").trim()||typeText,typeText)]);
    const hoursText=extra.hours||eb(PLACE_HOURS_DEFAULT.en,PLACE_HOURS_DEFAULT.ar);
    if(hoursText)facts.push([eb("Opening hours","مواعيد المكان"),hoursText]);
    /* أفضل وقت للتصوير: قاعدة عامة، والاستثناء للأماكن اللي بتقفل قبل الوقت ده.
       المكان اللي فيه جزء داخلي وجزء خارجي بياخد سطرين: الداخلي أي وقت، والخارجي القاعدة. */
    if(extra.parts==="both"){
      const outdoor=placeBestTime(p);
      facts.push([eb("Best time indoors","أفضل وقت للتصوير (داخلي)"),eb("Any time","أي وقت")]);
      facts.push([eb("Best time outdoors","أفضل وقت للتصوير (خارجي)"),eb(outdoor.en,outdoor.ar)]);
    }else{
      const bestTime=placeBestTime(p);
      facts.push([eb("Best time to shoot","أفضل وقت للتصوير"),eb(bestTime.en,bestTime.ar)]);
    }
    /* مميزات المكان للتصوير: مكتوبة من صور المكان نفسه، مش كلام عام.
       القصر ولورا معلّقين لحد ما يتقال (agent تاني كان شغال عليهم). */
    if(extra.photo&&!PLACE_PHOTO_HOLD.has(String(p.id)))facts.push([eb("What it looks like for photos","مميزات المكان للتصوير"),eb(extra.photoEn||extra.photo,extra.photo)]);
    /* مدة الجلسة في المكان: من مدة الباقة نفسها اللي مسعد حاططها لنفس المكان.
       مفيش باقة أو مدة معروفة = مفيش سطر خالص، ومش بنحط محتوى باقة مكان المدة. */
    /* المدة من الباقة نفسها: durationMin، أو من اسمها/ملاحظتها، أو من سطر
       «مدة الجلسة …» جوه مميزات الباقة. مفيش مدة = مفيش سطر. */
    const pkgMinutes=pk=>{
      const own=packageDurationMin(pk);
      if(own)return own;
      const feats=(pk.features||[]).join(" ");
      if(/مدة الجلسة\s*ساعتين/.test(feats))return 120;
      if(/مدة الجلسة\s*ساعة (ونص|ونصف)/.test(feats))return 90;
      if(/مدة الجلسة\s*ساعة/.test(feats))return 60;
      return null;
    };
    const placeDurations=[...new Set(sessions.filter(x=>x.placeId===p.id&&!x.hidden).flatMap(x=>(x.packages||[]).map(pkgMinutes)).filter(m=>m>=30))].sort((a,b)=>a-b);
    const durationText=placeDurations.length
      ? (placeDurations.length===1?minutesLabel(placeDurations[0]):minutesLabel(placeDurations[0])+" – "+minutesLabel(placeDurations[placeDurations.length-1]))
      : "";
    if(durationText)facts.push([eb("Session duration","مدة الجلسة"),durationText]);
    if(extra.days)facts.push(["أيام التصوير",extra.days]);
    if(extra.bathroom)facts.push(["حمام وغرفة تجهيز",extra.bathroom]);
    if(extra.ac)facts.push(["تكييف",extra.ac]);
    if(extra.parking)facts.push(["موقف",extra.parking]);
    if(extra.indoor)facts.push(["داخلي ولا خارجي",extra.indoor]);
    const parts=String(p.area||"").split("،").map(x=>x.replace(/\s*\d{5,7}\s*$/,"").trim()).filter(Boolean);
    const district=parts.filter(x=>!/^محافظة/.test(x)).pop()||"";
    const region=district.replace(/^قسم\s+/,"");
    if(region)facts.push(["المنطقة",region]);
    /* طابع المكان: لينك حقيقي لصفحة الطابع، وبيتحط في حقائق المكان عشان يبقى في الـHTML المسلّم. */
    const styleId=placeStyleOf(p);
    if(styleId){const styleHit=PLACE_STYLES.find(x=>x.id===styleId);if(styleHit)facts.push(["طابع المكان",styleHit.label]);}
    const linked=placeDirectory.length?sessions.filter(x=>x.placeId===p.id&&isLiveSession(x)&&!x.hidden):[];
    /* سطر «الحجز: متاح من الموقع» بيظهر بس للأماكن اللي ليها مواعيد فعلية على الموقع
       (جدول booking_place_hours). باقي الأماكن مبيقولش حاجة عن الحجز. */
    const bookingRow='<div class="place-fact" data-book-fact="'+escapePlaceHtml(p.id)+'" hidden><span class="place-fact-k">الحجز</span><span class="place-fact-v">متاح من الموقع</span></div>';
    if(linked.length)facts.push(["جلسات مصورة هنا",arCount(linked.length,"جلسة واحدة","جلستين","جلسات","جلسة")]);
    const who=[...new Set(linked.map(x=>sessionPhotographer(x)).filter(Boolean))];
    if(who.length)facts.push(["مصورون صوروا هنا",who.slice(0,2).join(" و")+(who.length>2?" وغيرهم":"")]);
    /* «فيه حاجة غلط؟» جنب بيانات المكان نفسها، مش في الفوتر — عشان اللي بيقرا
       المواعيد أو أفضل وقت يلاقي التصحيح في مكانه. */
    const suggestRow='<p class="place-suggest"><button type="button" class="place-suggest-link" data-contrib-open="visitor">فيه حاجة غلط؟ اقترح تعديل</button></p>';
    if(!facts.length)return '<div class="place-facts-col">'+verifiedNote+suggestRow+placeMoreMarkup+'</div>'+faqMarkup;
    /* المسافة منك: سطر بيظهر بس بعد ما الزاير يدوس «قريب مني». لو رفض الإذن
       مفيش أي سطر ومفيش أي بديل فاضي. */
    const km=placeDistance(p);
    const distRow='<div class="place-fact place-fact-dist" data-dist-fact="'+escapePlaceHtml(p.id)+'"'+(km===null?" hidden":"")+'><span class="place-fact-k">المسافة منك</span><span class="place-fact-v">'+(km===null?"":distanceLabel(km))+'</span></div>';
    const nearBtn=km===null?'<button type="button" class="place-near-btn" data-near-place="'+escapePlaceHtml(p.id)+'">قريب مني</button>':"";
    /* كل حاجة عن المكان في عمود واحد (حقائق + مميزات وقواعد + سطر الشارة) عشان
       شبكة الصفحة على الديسكتوب تفضل زي ما هي: العمود ده يمين، والخريطة شمال. */
    return '<div class="place-facts-col">'+verifiedNote+'<div class="place-facts" aria-label="حقائق المكان">'+bookingRow+facts.map(f=>'<div class="place-fact"><span class="place-fact-k">'+escapePlaceHtml(f[0])+'</span><span class="place-fact-v">'+escapePlaceHtml(f[1])+'</span></div>').join("")+distRow+'</div>'+suggestRow+placeMoreMarkup+'</div>'+faqMarkup+nearBtn;
  })();
  /* زرار واحد واضح في آخر الصفحة: احجز لو المكان فيه حجز، وإلا ودّيه على الجلسات، ومعاه اتجاهات على الخريطة */
  const placeActionMarkup=(()=>{
    if(packagesMarkup)return "";
    const bookPhone=(p.fees&&p.fees.book&&p.fees.book.phone)||(p.booking&&p.booking.phone)||"";
    let btn="";
    if(bookPhone)btn=actionTile({icon:TILE.calendar,label:"احجز في المكان",primary:true,attrs:' data-book-place="'+escapePlaceHtml(p.id)+'"'});
    else if(linkedSessions.length){
      /* آخر الصفحة ميكررش الزرار اللي في أولها: الأول بيوديك على الجلسات اللي فوق،
         وده بيوديك على باقي شغل المصور بره المكان ده. لو المكان فيه أكتر من مصور، يوديك على صفحة المصورين. */
      /* زرار «شوف باقي جلسات المصور» اتشال من صفحة المكان بقراره (٢٦ ديسمبر):
         الصفحة بتوديك على جلسات المكان نفسه، ومش محتاجة توديك على شغل المصور بره المكان.
         فضل زرار فريق المصورين بس لما المكان فيه أكتر من مصور. */
      const shooters=[...new Set(linkedSessions.map(x=>sessionPhotographer(x)).filter(Boolean))];
      if(shooters.length>1)btn=actionTile({icon:TILE.people,label:"شوف فريق تصوير اماكن",primary:true,href:"/photographers/"});
    }
    return btn?'<div class="tile-row place-actions">'+btn+'</div>':"";
  })();
  const placeIntro=placeIntroFor(p.id);
  const placeIntroMarkup=placeIntro?'<section class="section-wrap place-intro" aria-label="عن المكان باختصار"><p class="place-description">'+escapePlaceHtml(placeIntro)+'</p></section>':"";
  const aboutMarkup='<section class="section-wrap place-about"><h2>عن المكان</h2>'+placeFactsMarkup+(safePlaceDescription?'<p class="place-description">'+safePlaceDescription+'</p>':'')+placeActionMarkup+mapMarkup+'</section>';
  /* صفحات الديكورات: كارت واحد بصورة قوية واسم وسطر صغير، بيفتح الصفحة. مفيش تواصل ولا سعر ولا حجز. */
  /* ألبوم الديكورات: جوه صفحة المكان، بيتفتح على الشاشة الكاملة. مفيش تواصل ولا سعر ولا حجز. */
  const decorAlbum=(window.AMAKEN_DECOR_ALBUM&&window.AMAKEN_DECOR_ALBUM.place===String(p.id||""))?window.AMAKEN_DECOR_ALBUM:null;
  const decorCardMarkup=decorAlbum?'<section class="section-wrap place-decor" aria-label="ديكورات المكان"><button class="decor-card" type="button" data-decor-open="1"><img class="decor-card-img" src="'+decorAlbum.cover+'" alt="'+escapePlaceHtml(decorAlbum.title)+'" loading="lazy" decoding="async"><span class="decor-card-body"><b class="decor-card-title">'+escapePlaceHtml(decorAlbum.title)+'</b><span class="decor-card-line">'+escapePlaceHtml(decorAlbum.line)+'</span></span></button></section>':"";
  const decorAlbumMarkup=decorAlbum?'<div class="dec-lb" id="decLb" role="dialog" aria-modal="true" aria-label="'+escapePlaceHtml(decorAlbum.title)+'" tabindex="-1"><button class="dec-lb-close" type="button" aria-label="إغلاق">×</button><button class="dec-lb-nav dec-lb-prev" type="button" aria-label="الصورة السابقة">‹</button><img alt=""><button class="dec-lb-nav dec-lb-next" type="button" aria-label="الصورة التالية">›</button><span class="dec-lb-count" dir="ltr"></span></div>':"";
  const placeTiles="";
  const placeShareUrl=location.origin+"/places/"+encodeURIComponent(p.id)+"/";
  const placeShareText=(shareMeta("/places/"+p.id+"/")||{}).d||(publicCopy(rawPlaceName)+" | مكان تصوير");
  const placeShareEsc=escapePlaceHtml(p.id);
  /* شريط المربعات اتشال بقراره (٢٦ ديسمبر). المشاركة بقت لينك نصّي في شريط
     اللينكات فوق الفوتر، بنفس اللينك القصير /p/<id>، ولينك المكان موجود هناك. */
  window.__amakenShare={url:location.origin+"/p/"+encodeURIComponent(p.id),title:placeShareText,
   links:[{href:"/places/"+encodeURIComponent(p.id)+"/",label:publicCopy(rawPlaceName)}]};
  const placeFooterStrip="";
  /* شريط أقرب ميعاد فاضي: بيتحمّل مع نزول الزاير ليه بس (مش مع فتح الصفحة). */
  const placeDaysMarkup='<div class="place-days-sentinel" id="placeDaysSentinel" aria-hidden="true"></div><section class="section-wrap place-days" id="placeDays" hidden><h2>أقرب ميعاد فاضي</h2><div class="day-strip" id="placeDayStrip" aria-label="أيام فيها مواعيد فاضية"></div><a class="place-days-cta" id="placeDaysCta" href="/sessions/"><span class="pdc-label">أقرب ميعاد فاضي</span><span class="pdc-value"></span></a></section>';
  
/* «أماكن قريبة»: ٣ أماكن مرتبة بالمسافة من إحداثيات المكان نفسه — مفيش موقع
     زاير ولا خدمة مدفوعة، ولو المكان مالوش إحداثيات القسم ما يظهرش خالص. */
  /* «أماكن تانية في نفس المنطقة»: نفس تعريف المناطق اللي صفحات المناطق مبنية عليه.
     لو المنطقة فيها مكانين تانيين على الأقل بنعرضهم، و«أماكن قريبة» بتكمّل من بره
     المنطقة — عشان مفيش نفس اللينك مرتين في الصفحة. */
  const placeAreaGroup=place=>{
    const text=String(place&&place.area||"");
    const hit=AREA_GROUPS.find(group=>group.match.test(text));
    return hit?hit.name:"";
  };
  const sameAreaList=(()=>{
    if(KAREM_EN_ROUTE.test(location.pathname))return [];
    const group=placeAreaGroup(p);
    if(!group)return [];
    const list=placeDirectory
      .filter(x=>x.id!==p.id&&isPublishedPlace(x)&&placeCover(x)&&placeAreaGroup(x)===group)
      .slice(0,3);
    return list.length>=2?list:[];
  })();
  const sameAreaIds=new Set(sameAreaList.map(x=>x.id));
  const nearbyList=(()=>{
    if(KAREM_EN_ROUTE.test(location.pathname))return [];
    const here=placeCoords(p);
    if(!here)return [];
    return placeDirectory
      .filter(x=>x.id!==p.id&&!sameAreaIds.has(x.id)&&isPublishedPlace(x)&&placeCover(x))
      .map(x=>{const c=placeCoords(x);return c?{x,km:kmBetween(here,c)}:null;})
      .filter(Boolean)
      .sort((a,b)=>a.km-b.km)
      .slice(0,3);
  })();
  const nearbyMarkup=(()=>{
    /* صفحة المكان الإنجليزي (ديزرت روز): مفيش «أماكن قريبة» — المكان في الغردقة
       واللي حواليه على ٤٠٠ كم، فالقسم ده غلط أصلاً مش بس عربي. */
    const near=nearbyList;
    if(!near.length)return "";
    const kmLabel=km=>km<1?"أقل من ١ كم من هنا":arDigits(km)+" كم من هنا";
    return '<section class="section-wrap nearby-places"><h2>أماكن قريبة</h2><div class="nearby-grid">'
      +near.map(o=>'<a class="nearby-card" href="/places/'+escapePlaceHtml(o.x.id)+'/"><span class="nc-shot"><img src="'+escapePlaceHtml(placeCover(o.x))+'" alt="'+escapePlaceHtml(publicCopy(placeDisplayName(o.x.name)))+'" loading="lazy" decoding="async" onerror="this.remove()"></span><span class="nc-name">'+escapePlaceHtml(publicCopy(placeDisplayName(o.x.name)))+'</span><span class="nc-km">'+kmLabel(o.km)+'</span></a>').join("")
      +'</div></section>';
  })();
  const sameAreaMarkup=(()=>{
    if(!sameAreaList.length)return "";
    const group=placeAreaGroup(p);
    return '<section class="section-wrap same-area" style="padding-top:4px;padding-bottom:28px"><h2>أماكن تانية في '+escapePlaceHtml(group)+'</h2><p class="same-area-line">'
      +sameAreaList.map(x=>'<a href="/places/'+escapePlaceHtml(x.id)+'/">'+escapePlaceHtml(publicCopy(placeDisplayName(x.name)))+'</a>').join('<span class="sa-dot" aria-hidden="true">·</span>')
      +'</p></section>';
  })();
  const placeBack=v2Cover?'':'<section class="section-wrap place-back"><div class="tile-row">${actionTile({icon:TILE.back,label:"كل الأماكن",href:"/#places"})}</div></section>';
  document.querySelector("main").innerHTML=heroBlock+placeLightMarkup(p)+placeTiles+sessionMarkupV2+placeDaysMarkup+packagesMarkup+placeAgreeMarkup(p)+karemPlaceShowcase+((v2Cover||p.fees)?'':bookMarkup)+placeIntroMarkup+aboutMarkup+decorCardMarkup+nearbyMarkup+sameAreaMarkup+stripMarkup+placeBack+decorAlbumMarkup+placeGalleryLb;
  initInlineMaps();
  if(decorAlbum)initDecorAlbum(decorAlbum);
  if(placeGalleryItems.length>=3)initPlaceGallery(placeGalleryItems);
  initPlaceDays(p);
 }else{
  document.title="المكان غير متاح | Amaken";
  document.querySelector("main").innerHTML=`<section class="section-wrap place-about"><h1>هذا المكان غير متاح حاليًا</h1><p class="place-description">هذا المكان غير مدرج ضمن الأماكن المعتمدة حاليًا.</p><div class="tile-row">${actionTile({icon:TILE.back,label:"كل الأماكن",href:"/#places"})}</div></section>`;
 }
}
}

/* معرض صور المكان: عارض واحد، وكل صورة بوصفها واسم مصورها (من جلستها). */
function initPlaceGallery(items){
  const lb=document.getElementById("pgLb");
  if(!lb||!items.length)return;
  const img=lb.querySelector("img"), cnt=lb.querySelector(".dec-lb-count"), cap=lb.querySelector(".plg-cap");
  const cells=[].slice.call(document.querySelectorAll("[data-plg]"));
  let i=0, y0=0, x0=null;
  const show=n=>{
    i=(n+items.length)%items.length;
    const it=items[i];
    img.src=it.src.replace(/\.webp$/i,"")+".960.webp";
    img.alt=it.alt||"صورة من المكان";
    cnt.textContent=(i+1)+" / "+items.length;
    const who=it.by?(document.documentElement.lang==="en"?("Photography by "+it.by):("تصوير "+it.by)):"";
    const desc=String(it.alt||"").trim();
    cap.textContent=[desc,who].filter(Boolean).join(" · ");
    cap.hidden=!cap.textContent;
  };
  const open=n=>{show(n);y0=window.scrollY;lb.classList.add("open");lb.focus();document.body.style.overflow="hidden";};
  const close=()=>{lb.classList.remove("open");document.body.style.overflow="";window.scrollTo(0,y0);};
  cells.forEach(c=>c.addEventListener("click",()=>open(Number(c.getAttribute("data-plg"))||0)));
  lb.querySelector(".dec-lb-close").addEventListener("click",close);
  lb.querySelector(".dec-lb-prev").addEventListener("click",e=>{e.stopPropagation();show(i-1);});
  lb.querySelector(".dec-lb-next").addEventListener("click",e=>{e.stopPropagation();show(i+1);});
  lb.addEventListener("click",e=>{if(e.target===lb)close();});
  document.addEventListener("keydown",e=>{
    if(!lb.classList.contains("open"))return;
    if(e.key==="Escape")close();
    else if(e.key==="ArrowLeft")show(i+1);
    else if(e.key==="ArrowRight")show(i-1);
  });
  lb.addEventListener("touchstart",e=>{x0=e.touches[0].clientX;},{passive:true});
  lb.addEventListener("touchend",e=>{if(x0===null)return;const dx=e.changedTouches[0].clientX-x0;if(Math.abs(dx)>40)show(dx>0?i-1:i+1);x0=null;},{passive:true});
}

/* عارض ألبوم الديكورات: شاشة كاملة، أسهم على الكمبيوتر، سحب على الموبايل، والعدّاد «1 / 21». */
function initDecorAlbum(data){
  const lb=document.getElementById("decLb");
  if(!lb)return;
  const photos=[];
  data.sections.forEach(sec=>sec.photos.forEach(ph=>photos.push(ph)));
  const card=document.querySelector("[data-decor-open]");
  const img=lb.querySelector("img"), cnt=lb.querySelector(".dec-lb-count");
  let i=0, y0=0, x0=null;
  const show=n=>{i=(n+photos.length)%photos.length;const ph=photos[i];img.src=ph.src;img.alt=ph.alt;cnt.textContent=(i+1)+" / "+photos.length;};
  const open=n=>{show(n);y0=window.scrollY;lb.classList.add("open");lb.focus();document.body.style.overflow="hidden";};
  const close=()=>{lb.classList.remove("open");document.body.style.overflow="";window.scrollTo(0,y0);};
  if(card)card.addEventListener("click",()=>open(0));
  lb.querySelector(".dec-lb-close").addEventListener("click",close);
  lb.querySelector(".dec-lb-prev").addEventListener("click",e=>{e.stopPropagation();show(i-1);});
  lb.querySelector(".dec-lb-next").addEventListener("click",e=>{e.stopPropagation();show(i+1);});
  lb.addEventListener("click",e=>{if(e.target===lb)close();});
  document.addEventListener("keydown",e=>{
    if(!lb.classList.contains("open"))return;
    if(e.key==="Escape")close();
    else if(e.key==="ArrowLeft")show(i+1);
    else if(e.key==="ArrowRight")show(i-1);
  });
  lb.addEventListener("touchstart",e=>{x0=e.touches[0].clientX;},{passive:true});
  lb.addEventListener("touchend",e=>{if(x0===null)return;const dx=e.changedTouches[0].clientX-x0;if(Math.abs(dx)>40)show(dx>0?i-1:i+1);x0=null;},{passive:true});
}

/* نبذة المصور: من كلامه اللي وافق عليه مسعد (٢٦ ديسمبر)، والأرقام بتتحسب من البيانات
   نفسها عشان ما تبقاش قديمة لما تتضاف جلسات جديدة. */
const arSessions = n => n === 1 ? "جلسة واحدة منشورة" : n === 2 ? "جلستين منشورتين" : (n >= 3 && n <= 10 ? arDigits(n) + " جلسات منشورة" : arDigits(n) + " جلسة منشورة");
const arPlaces = n => n === 1 ? "مكان واحد" : n === 2 ? "مكانين" : (n >= 3 && n <= 10 ? arDigits(n) + " أماكن" : arDigits(n) + " مكان");
const joinAr = list => list.filter(Boolean).join(" و");
function photographerBio(slug, info) {
  const sessions = Number(info.sessions || 0);
  const places = Number(info.places || 0);
  const names = Array.isArray(info.placeNames) ? info.placeNames : [];
  if (String(slug).indexOf("ibrahim") === 0) {
    const picks = ["مسجد المشير", "حديقة الأزهر", "فيلا ريحانة", "قاعة لورا", "فلامنجو لوكيشن"].filter(name => names.indexOf(name) !== -1);
    return "مصور جلسات تصوير في القاهرة. عنده " + arSessions(sessions) + " على " + arPlaces(places) + (picks.length ? "، منهم " + joinAr(picks) : "") + ".";
  }
  if (String(slug).indexOf("mahmoud") === 0) {
    return "مصور جلسات تصوير في القاهرة. عنده " + arSessions(sessions) + " على " + arPlaces(places) + (names.length ? ": " + joinAr(names) : "") + ".";
  }
  if (String(slug).indexOf("porto") === 0) {
    return "فريق التصوير بتاع بورتو سيشن على كورنيش النيل في المعادي. ليهم " + arSessions(sessions) + " على الموقع، والحجز فيها بباقات.";
  }
  if (String(slug).indexOf("flamingo") === 0) {
    return "فريق التصوير بتاع فلامنجو لوكيشن في المظلات. ليهم " + arSessions(sessions) + " على الموقع.";
  }
  return "";
}
/* Photographer pages (v2 rollout): banner + tiles + portfolio row. Karem Ahmed keeps his own showcase below. */
;
(function photographerPage(){
 const m=path.match(/^\/photographers\/([^/]+)\/?$/);if(!m)return;
 const pg=PHOTOGRAPHER_PAGES[m[1]];if(!pg||pg.showcase)return;
 const items=sessions.filter(s=>isLiveSession(s)&&sessionPhotographer(s)===pg.name&&(placePhotoCount[imageFolder(s)]||0)>0);
 setPageTitle("/photographers/"+m[1]+"/",pg.name+" | جلسات التصوير");
 const sessionHref=s=>"/sessions/"+encodeURIComponent(s.id)+"/";
 const placeNameOf=s=>publicCopy((getSessionPlace(s)||{}).name||s.name);
 const sectionOf=s=>sectionNameFor(getSessionPlace(s)||{category:s.category});
 const placesCount=new Set(items.map(session=>session.placeId||session.id)).size;
 const heroStats=items.length?(items.length+" جلسة منشورة · "+placesCount+" "+(placesCount>=3&&placesCount<=10?"أماكن":"مكان")):"";
 let head;
 if(pg.slider&&items.length>1){
  /* هيرو متحرك: أغلفة ٥ جلسات للمصور، بنفس حركة السلايدر الرئيسي */
  const picks=items.slice(0,5);
  head='<section class="hero hero-slider" aria-label="جلسات '+escapePlaceHtml(pg.name)+'"><div class="hs-slides">'
   +picks.map((s,i)=>{/* اسم المكان لو الجلسة مالهاش اسم مختلف، وإلا اسم الجلسة نفسه —
      أربع جلسات لنفس المكان ما يطلعوش بنفس الكابشن. */
     const capName=(()=>{const n=String(publicCopy(s.name)||"").trim();const pn=String(placeNameOf(s)||"").trim();return n&&n!==pn?n:pn;})();
     return '<a class="hs-slide'+(i===0?" is-on":"")+'" href="'+sessionHref(s)+'"><img class="hs-img" src="'+heroImg(s)+'"'+respAttrs(heroImg(s),100,100)+' alt="'+escapePlaceHtml(capName+" | جلسة تصوير")+'" loading="eager"><span class="hs-copy"><span class="hs-place">'+V2PIN+escapePlaceHtml(capName)+'</span><span class="hs-ph">جلسة تصوير</span></span></a>';}).join("")
   +'</div><div class="hs-dots">'+picks.map((s,i)=>'<button class="hs-dot'+(i===0?" is-on":"")+'" type="button" aria-label="'+escapePlaceHtml(placeNameOf(s))+'"></button>').join("")+'</div></section>';
 }else{
  head=coverV2({img:pg.cover,pos:pg.pos,name:pg.name,eyebrow:"أماكن · مصور",area:heroStats});
 }
 /* صفحة المصور: رأس واحد فيه الاسم والدور والأرقام، وبعده شبكة جلسات واحدة -
    مفيش تقسيم بالأقسام زي الأول. */
 const pageBio=photographerBio(m[1],{sessions:items.length,places:placesCount,placeNames:[...new Set(items.map(session=>placeNameOf(session)))]});
 /* الاسم بقى جوه الغلاف (هيرو الصفحة) زي صفحات الأماكن والجلسات، فالرأس هنا
    بيعرض الأرقام والنبذة بس. صفحات السلايدر (إبراهيم) سايبة الاسم هنا لأن الغلاف
    بتاعها بيعرض أغلفة الجلسات. */
 const sliderHero=pg.slider&&items.length>1;
 const profile='<section class="section-wrap profile-block">'
  +(sliderHero?'<h1 class="profile-name">'+escapePlaceHtml(pg.name)+'</h1>':'')
  +(pageBio?'':'<p class="profile-role">مصور جلسات تصوير على أماكن</p>')
  +(items.length?'<p class="profile-stats"><span><b>'+items.length+'</b> جلسة منشورة</span><span class="dot">·</span><span><b>'+placesCount+'</b> مكان</span></p>':'')
  +(pageBio?'<p class="profile-bio">'+escapePlaceHtml(pageBio)+'</p>':'')
  +'</section>';
 /* قسم «جلسات التصوير» اتشال بقراره (٢٦ ديسمبر): كان بيعرض نفس الجلسات اللي
    تحت «أماكن بيصور فيها»، فالصفحة بقت هيرو + رأس المصور + أماكنه. */
 const body="";
 /* أماكن بيصور فيها: كل مكان له جلسة منشورة معاه، بصورته، وبيفتح الجلسة نفسها. */
 const shooterPlaces=(()=>{
  const seen=new Set();
  const list=[];
  items.forEach(session=>{
   const placeId=session.placeId||"";
   if(!placeId||seen.has(placeId))return;
   seen.add(placeId);
   list.push({name:placeNameOf(session),href:sessionHref(session),img:heroImg(session),session});
  });
  if(!list.length)return "";
  return '<section class="section-wrap photographer-places" id="photographer-places"><div class="section-heading"><div><h2>أماكن بيصور فيها</h2></div></div>'
   +'<div class="row-v2">'+list.map((place,i)=>v2Card(place.session,i<3)).join("")+'</div></section>';
 })();
 const shooterCount="";
 const topTiles="";
 /* صفحة المصور بالسلايدر: شريط الأيقونات اللي تحت الفوتر فيه نفس اللينكات، فمفيش شريط تاني هنا */
 const bottomTiles="";
 document.querySelector("main").innerHTML=head+profile+body+bottomTiles
  +shooterCount+shooterPlaces;
})();

/* Karem Ahmed - Desert Rose showcase.
   One curated set on his page, one gallery page. The photo list lives in
   /assets/js/karem-showcase.js so more photographs can be added without touching this file. */
const karemShowcase=window.KAREM_SHOWCASE||{photos:[]};
const karemPhotos=Array.isArray(karemShowcase.photos)?karemShowcase.photos:[];
const karemPhotoCount=karemPhotos.length;
const karemShowcasePath="/photographers/karem-ahmed/showcase/";
/* الحجز مع كريم بقى طلب من الموقع: الزائر بيكتب بياناته والطلب بيتبعت على واتساب كريم. */
const karemImg=p=>"/images/showcase/karem-ahmed/"+p.src;
const karemBookMarkup=()=>`<section class="ks-book section-wrap"><div><p class="eyebrow">BOOK A SESSION</p><h2>Shoot with Karem in Hurghada</h2><p class="ks-book-line">Send your details and we will get back to you to arrange the session. Desert Rose Resort, Hurghada, Red Sea.</p></div><div class="ks-book-actions">${actionTile({icon:TILE.chat,label:"Request a session",primary:true,tag:"button",attrs:' data-request-place="desert-rose-place" data-request-phone="'+(karemShowcase.booking||"201030730924")+'"'})}<a class="text-link" href="/places/desert-rose-place/">See the location <span>→</span></a></div></section>`;
const karemShowcaseCard=()=>`<a class="ks-card" href="${karemShowcasePath}"><div class="ks-card-media"><img src="/images/showcase/karem-ahmed/cover.webp" alt="The Desert Rose Portfolio — Karem Ahmed" loading="eager" fetchpriority="high" decoding="async"><span class="ks-card-count" dir="ltr">${karemPhotoCount} photographs</span></div><div class="ks-card-body"><p class="eyebrow">CURATED SHOWCASE</p><h2>${escapePlaceHtml(karemShowcase.title||"The Desert Rose Portfolio")}</h2><p class="ks-card-line">${escapePlaceHtml(karemShowcase.lede||"")}</p><div class="ks-card-meta"><span>${escapePlaceHtml(karemShowcase.place||"Desert Rose Resort, Hurghada")}</span><span class="ks-card-cta">Open the showcase <span aria-hidden="true">→</span></span></div></div></a>`;
const karemFigure=(p,i)=>`<figure class="ks-fig${i===0?" ks-fig-open":""}" data-index="${i}" style="--ks-ar:${p.w}/${p.h}"><img${respAttrs(karemImg(p),100,33,true)} src="${karemImg(p)}" alt="${escapePlaceHtml(p.caption||"")}" loading="${i<3?"eager":"lazy"}" ${i===0?'fetchpriority="high" ':" "}decoding="async"><figcaption><span>${escapePlaceHtml(p.spot||"Desert Rose")}</span><span>${escapePlaceHtml(p.caption||"")}</span></figcaption></figure>`;
function karemLightbox(){
 const box=document.querySelector("#ksLightbox");if(!box)return;
 const img=box.querySelector(".ks-lb-img");
 const counter=box.querySelector(".ks-lb-count");
 const caption=box.querySelector(".ks-lb-caption");
 let at=0;
 const show=i=>{if(!karemPhotos.length)return;at=(i+karemPhotos.length)%karemPhotos.length;const p=karemPhotos[at];img.src=karemImg(p);img.alt=p.caption||"";counter.textContent=String(at+1).padStart(2,"0")+" / "+String(karemPhotos.length).padStart(2,"0");caption.textContent=(p.caption||"")+(p.spot?" — "+p.spot:"");};
 const open=i=>{show(i);box.classList.add("open");box.setAttribute("aria-hidden","false");document.body.style.overflow="hidden";box.querySelector(".ks-lb-next").focus({preventScroll:true});};
 const close=()=>{box.classList.remove("open");box.setAttribute("aria-hidden","true");document.body.style.overflow="";};
 document.querySelectorAll(".ks-fig").forEach(fig=>fig.addEventListener("click",()=>open(Number(fig.dataset.index)||0)));
 box.querySelector(".ks-lb-close").addEventListener("click",close);
 box.querySelector(".ks-lb-next").addEventListener("click",e=>{e.stopPropagation();show(at+1);});
 box.querySelector(".ks-lb-prev").addEventListener("click",e=>{e.stopPropagation();show(at-1);});
 box.addEventListener("click",e=>{if(e.target===box)close();});
 document.addEventListener("keydown",e=>{if(!box.classList.contains("open"))return;if(e.key==="Escape")close();if(e.key==="ArrowRight")show(at+1);if(e.key==="ArrowLeft")show(at-1);});
 let startX=null;
 box.addEventListener("touchstart",e=>{startX=e.touches[0].clientX;},{passive:true});
 box.addEventListener("touchend",e=>{if(startX===null)return;const dx=e.changedTouches[0].clientX-startX;if(Math.abs(dx)>40)show(at+(dx<0?1:-1));startX=null;},{passive:true});
}
const karemSessionCards=()=>sessions
 .filter(x=>sessionPhotographer(x)==="Karem Ahmed"&&isLiveSession(x)&&(placePhotoCount[imageFolder(x)]||0)>0)
 .map((x,i)=>v2Card(x,i<3)).join("");
if(path==="/photographers/karem-ahmed/"||path==="/photographers/karem-ahmed"){
 setPageTitle("/photographers/karem-ahmed/","Karem Ahmed | جلسات التصوير");
 document.querySelector("main").setAttribute("dir","ltr");
 document.querySelector("main").innerHTML=`<section class="cover-v2" dir="ltr" style="--cv-pos:center 45%"><img class="cv-img" src="/images/showcase/karem-ahmed/01.webp" srcset="/images/showcase/karem-ahmed/01.480.webp 480w, /images/showcase/karem-ahmed/01.960.webp 960w, /images/showcase/karem-ahmed/01.webp 1800w" sizes="100vw" alt="Karem Ahmed" loading="eager" fetchpriority="high"><span class="cv-veil"></span><div class="cv-copy"><div class="cv-text"><p class="eyebrow">AMAKEN · PHOTOGRAPHER</p><div class="cv-place"><h1>Karem Ahmed</h1></div><p class="cv-area">Photographer · Desert Rose Resort showcase · ${karemPhotoCount} photographs</p></div></div></section><section class="ks-section section-wrap ks-sessions"><p class="eyebrow">SESSIONS AT DESERT ROSE</p><h2 class="ks-sessions-h">Photographs made on sessions at the resort</h2><div class="row-v2">${karemSessionCards()}</div><p class="ks-sessions-note"><a class="text-link" href="/places/desert-rose-place/">Desert Rose Resort, Hurghada <span>→</span></a></p></section><section class="ks-section section-wrap">${karemShowcaseCard()}</section><section class="ks-section section-wrap ks-bts-section"><p class="eyebrow">BEHIND THE SCENES</p><figure class="ks-bts"><img src="/images/photographers/karem-ahmed/behind-the-scenes.webp" srcset="/images/photographers/karem-ahmed/behind-the-scenes.480.webp 480w, /images/photographers/karem-ahmed/behind-the-scenes.960.webp 960w, /images/photographers/karem-ahmed/behind-the-scenes.webp 1440w" sizes="(max-width:700px) 92vw, 640px" alt="Karem Ahmed at work during a photo session at Desert Rose Resort" loading="lazy" decoding="async"><figcaption>Karem Ahmed at work on a session at Desert Rose Resort, Hurghada.</figcaption></figure></section>${karemBookMarkup()}`;
}
if(path===karemShowcasePath||path===karemShowcasePath.slice(0,-1)){
 setPageTitle(karemShowcasePath,(karemShowcase.title||"The Desert Rose Portfolio")+" | Karem Ahmed");
 document.querySelector("main").setAttribute("dir","ltr");
 document.querySelector("main").innerHTML=`<header class="ks-head"><p class="eyebrow">AMAKEN · SHOWCASE</p><h1>${escapePlaceHtml(karemShowcase.title||"The Desert Rose Portfolio")}</h1><p class="ks-lede">${escapePlaceHtml(karemShowcase.lede||"")}</p><div class="ks-meta"><span>${karemPhotoCount} photographs</span><span>${escapePlaceHtml(karemShowcase.place||"Desert Rose Resort, Hurghada")}</span><span>Photographs by Karem Ahmed</span></div></header><section class="ks-gallery">${karemPhotos.map(karemFigure).join("")}</section><div class="ks-lightbox" id="ksLightbox" role="dialog" aria-modal="true" aria-label="The Desert Rose Portfolio" aria-hidden="true"><button class="ks-lb-close" type="button" aria-label="Close">×</button><button class="ks-lb-nav ks-lb-prev" type="button" aria-label="Previous photograph">‹</button><img class="ks-lb-img" alt=""><button class="ks-lb-nav ks-lb-next" type="button" aria-label="Next photograph">›</button><div class="ks-lb-bar"><span class="ks-lb-count">01 / ${karemPhotoCount}</span><span class="ks-lb-caption"></span></div></div>${karemBookMarkup()}<p class="ks-back section-wrap"><a class="text-link" href="/photographers/karem-ahmed/">← Back to Karem Ahmed</a></p>`;
 karemLightbox();
}
if(path==="/photographers/"||path==="/photographers"){
 const photographerProfiles=[
  {name:"Karem Ahmed",title:"Karem Ahmed",slug:"karem",page:"/photographers/karem-ahmed/"},
  {name:"محمود عادل",title:"المصور محمود عادل",slug:"mahmoud",page:"/photographers/mahmoud-adel/"},
  {name:"إبراهيم مطر",title:"المصور إبراهيم مطر",slug:"ibrahim",page:"/photographers/ibrahim-matar/"},
  {name:"فريق بورتو سيشن",title:"فريق تصوير بورتو",slug:"porto",page:"/photographers/porto-session/"},
  {name:"فريق فلامنجو",title:"فريق فلامنجو",slug:"flamingo",page:"/photographers/flamingo-team/"}
 ];
 const groups=photographerProfiles.map(profile=>({...profile,items:sessions.filter(s=>isLiveSession(s)&&hasLocalGallery(s)&&sessionPhotographer(s)===profile.name)}));
 const venues=[...new Map(groups.flatMap(group=>group.items).map(s=>[s.placeId||s.id,s])).values()];
const links=(label,items,rail)=>`<nav class="browse-strip${rail?" browse-strip-rail":""}" aria-label="${label}"><strong>${label}</strong><div${rail?' class="browse-strip-scroll" id="photographerStrip"':''}>${items.join("")}</div>${rail?'<div class="browse-strip-arrows" hidden><button class="round-control" type="button" data-strip-dir="prev" aria-label="المصور السابق">‹</button><button class="round-control" type="button" data-strip-dir="next" aria-label="المصور التالي">›</button></div>':''}</nav>`;
 const photographerRail=({items,slug,title,page})=>{
  if(!items.length)return "";
  const railId=slug+"-sessions-rail";
  return `<section class="section-wrap photographers-block" id="${slug}-sessions"><div class="section-heading"><h2>${title}</h2><a class="text-link" href="${page}">صفحة المصور <span>←</span></a></div>${items.length>1?`<div class="horizontal-controls"><span>اسحب الشريط لاستكشاف بقية الجلسات</span><div><button class="round-control" type="button" data-rail-scroll="${railId}" data-rail-dir="prev" aria-label="الجلسات السابقة">‹</button><button class="round-control" type="button" data-rail-scroll="${railId}" data-rail-dir="next" aria-label="الجلسات التالية">›</button></div></div>`:""}<div class="row-v2" id="${railId}" aria-label="${title}">${items.map((s,i)=>v2Card(s,i<3)).join("")}</div></section>`;
 };
 setPageTitle("/photographers/","فريق تصوير أماكن | المصورين");
 const phCover=id=>PHOTOGRAPHER_PAGES[id]?.cover||"/images/sessions/qasr/01.webp";
 document.querySelector("main").innerHTML=
  /* غلاف الصفحة تصميم براند مش صورة عرايس (طلب مسعد ٣١ ديسمبر): العميل داخل يشوف مين بيصوّر.
     كل صور الموقع فيها عرايس، فمفيش صورة تليق هنا — خلفية هادية واسم الفريق. */
  `<section class="cover-v2 cover-brand" aria-label="فريق تصوير اماكن"><span class="cv-veil"></span><div class="cv-copy"><div class="cv-text"><p class="eyebrow">أماكن · مصورون</p><div class="cv-place"><h1>فريق تصوير اماكن</h1></div><p class="cv-area">${groups.length} مصورين وفرق تصوير بيصوّروا على أماكن.</p></div></div></section>`
  +actionStrip([{icon:TILE.grid,href:"/sessions/",label:"اكتشف الجلسات"}])
  +`<section class="section-wrap team-block" id="photographers"><div class="section-heading"><div><h2>المصورون</h2><p class="team-lede">${groups.length} مصورين وفرق تصوير بيصوّروا على أماكن.</p></div></div><div class="team-grid">${groups.map(g=>{
  const cover=phCover(g.page.split("/")[2]);
  const places=new Set(g.items.map(x=>x.placeId||x.id)).size;
  const count=g.items.length?(arCount(g.items.length,"جلسة واحدة","جلستين","جلسات","جلسة")+" · "+arCount(places,"مكان واحد","مكانين","أماكن","مكان")):(g.slug==="karem"?(karemPhotoCount+" photographs · Desert Rose"):"لسه مفيش جلسات منشورة");
  /* تلات صور صغيرة من شغله تحت الاسم: الزائر يشوف أسلوبه قبل ما يفتح صفحته. */
  /* شريط شغله: تلات صور من جلساته المنشورة. كريم ملهوش جلسات على الموقع،
     فشريطه من صور البورتفوليو بتاعه عشان كارت مش يفضل من غير شغل. */
  const shotList=g.items.length
   ?g.items.slice(0,3).map(session=>({photo:cardImg(session),alt:placeNameForCard(session)+" — "+g.name}))
   :(g.slug==="karem"?karemPhotos.slice(0,3).map(p=>{const src="/images/showcase/karem-ahmed/"+p.src;return {photo:src,alt:(p.caption||"Desert Rose")+" — Karem Ahmed"};}):[]);
  /* صورة صغيرة واحدة بالحجم الثابت: نفس الشكل على الموبايل والديسكتوب،
     ولو النسخة الصغيرة ناقصة بترجع للأصل بدل ما تختفي. */
  const shots=shotList.map(o=>{const thumb=o.photo.replace(/\.webp$/i,".480.webp");return '<img src="'+escapePlaceHtml(thumb)+'" data-full="'+escapePlaceHtml(o.photo)+'" width="120" height="120" alt="'+escapePlaceHtml(o.alt)+'" loading="lazy" decoding="async" onerror="if(this.dataset.full){this.src=this.dataset.full;this.dataset.full=\'\'}else{this.remove()}">';}).join("");
  return `<a class="team-card" href="${g.page}"><span class="team-photo"><img src="${cover}"${respAttrs(cover,45,30)} alt="${escapePlaceHtml(g.name)}" loading="lazy" decoding="async"></span><span class="team-body"><b>${escapePlaceHtml(g.name)}</b><i${g.slug==="karem"?' dir="ltr" style="text-align:right"':""}>${count}</i></span>${shots?'<span class="team-shots">'+shots+'</span>':""}</a>`;
 }).join("")}<a class="team-join" href="/share/?join=1"><span class="team-join-copy"><b>انضم لفريق أماكن كشريك</b><i>ابعت شغلك، وبنراجعه قبل النشر</i></span><span class="team-join-btn">ابعت طلبك<span class="tj-arrow" aria-hidden="true">←</span></span></a></div></section>`
  ;
 document.querySelectorAll("[data-rail-scroll]").forEach(b=>{const target=document.getElementById(b.dataset.railScroll);b.addEventListener("click",()=>{if(!target)return;const step=Math.round(target.clientWidth*0.8);target.scrollBy({left:(b.dataset.railDir==="next"?-1:1)*step,behavior:"smooth"});});}); const photographerStrip=document.getElementById("photographerStrip");const stripArrows=document.querySelector(".browse-strip-arrows");const syncStripArrows=()=>{if(!photographerStrip||!stripArrows)return;stripArrows.hidden=photographerStrip.scrollWidth-photographerStrip.clientWidth<=4;};syncStripArrows();window.addEventListener("resize",syncStripArrows);document.querySelectorAll("[data-strip-dir]").forEach(b=>b.addEventListener("click",()=>{if(!photographerStrip)return;const step=Math.round(photographerStrip.clientWidth*0.8);photographerStrip.scrollBy({left:(b.dataset.stripDir==="next"?-1:1)*step,behavior:"smooth"});}));let stripDrag=false,stripStartX=0,stripStartLeft=0;photographerStrip?.addEventListener("pointerdown",e=>{if(e.pointerType!=="mouse")return;stripDrag=true;stripStartX=e.clientX;stripStartLeft=photographerStrip.scrollLeft;photographerStrip.classList.add("dragging");});window.addEventListener("pointermove",e=>{if(!stripDrag)return;photographerStrip.scrollLeft=stripStartLeft+(e.clientX-stripStartX);});window.addEventListener("pointerup",()=>{if(!stripDrag)return;stripDrag=false;photographerStrip.classList.remove("dragging");});
}
const portoTeamPath="/photographers/porto-session/";

// الحجز بقى صريح: جلسة ليها booking.phone في بياناتها، أو phone قديم. مفيش قايمة أسماء مستخبية.
// (قاعدته: مفيش زرار حجز على أي صفحة إلا لما يبعت الباقة ويقول ضيف ميعاد حجز — ٢٤ ديسمبر ٢٠٢٦)
function legacyBookingPhone(s){const phone=s.phone||"";return /^20[0-9]{10}$/.test(phone)?phone:"";}
/* Real file names per photo folder, so a gallery never shows a gap where a photo is missing. */
;
/* عرض الجلسة: باقة واحدة بسعر إجمالي واضح — مش اختيار بين باقات. */
const sessionOfferMarkup=(session,offer)=>{
 const deposit=escapePlaceHtml(offer.deposit||"").split("%PCT%").join('<span dir="ltr" class="offer-pct">'+escapePlaceHtml(offer.percent||"")+'</span>');
 const includes=(offer.includes||[]).map(item=>'<li>'+escapePlaceHtml(item)+'</li>').join("");
 return '<section class="section-wrap session-offer" aria-label="باقة الجلسة"><div class="offer-card">'
  +'<div class="offer-main">'
  +'<p class="offer-eyebrow">الباقة</p>'
  +'<h2 class="offer-title">'+escapePlaceHtml(offer.name)+'</h2>'
  +'<p class="offer-price"><b>'+escapePlaceHtml(offer.price)+'</b><span>جنيه</span>'+(offer.priceNote?'<small>'+escapePlaceHtml(offer.priceNote)+'</small>':'')+'</p>'
  +(deposit?'<p class="offer-deposit">'+deposit+'</p>':'')
  +'<div class="offer-actions"><button type="button" class="offer-cta" data-book-session="'+escapePlaceHtml(session.id)+'">'+TILE.calendar+'<span>احجز موعد</span></button></div>'
  +'</div>'
  +'<div class="offer-side">'
  +'<ul class="offer-includes">'+includes+'</ul>'

  +'</div>'
  +'</div></section>';
};
const match=path.match(/^\/sessions\/([^/]+)\/?$/);
if(match){const s=sessions.find(x=>x.id===match[1]);if(s&&!isLiveSession(s)){document.title="الجلسة غير متاحة | Amaken";document.querySelector("main").innerHTML='<section class="section-wrap place-about"><h1>هذه الجلسة غير متاحة حاليًا</h1><p class="place-description">هذه الجلسة غير منشورة حاليًا. يمكنك تصفح بقية الجلسات من صفحة المصور أو من قسم الأماكن.</p><p><a class="text-link" href="/#places">تصفح أماكن التصوير <span>←</span></a></p></section>';}else if(s){setPageTitle("/sessions/"+s.id+"/",s.name+" | جلسة تصوير "+(s.photographer||"إبراهيم مطر"));const availablePhotos=(FOLDER_FILES[imageFolder(s)]&&FOLDER_FILES[imageFolder(s)].length)?FOLDER_FILES[imageFolder(s)]:(s.photoFiles||["cover.webp"]);const photoCount=availablePhotos.length;const folder=imageFolder(s);
 const stripList=(s.photoStrip||[]).filter(f=>availablePhotos.indexOf(f)>=0);
 const stripFiles=stripList.length?stripList:(s.photoFirst?availablePhotos.slice(0,6):[]);
 const galleryFiles=stripFiles.length?availablePhotos.filter(f=>stripFiles.indexOf(f)<0):availablePhotos;
 const photoStripMarkup=stripFiles.length?'<section class="session-photo-strip" aria-label="احسن صور الجلسة"><div class="photo-strip">'+stripFiles.map(f=>{const u="/images/sessions/"+folder+"/"+f;return '<img'+respAttrs(u,25,20,true)+' src="'+u+'"'+fullAttr(u)+' alt="'+escapePlaceHtml(publicCopy(s.name))+'" loading="eager" decoding="async">';}).join('')+'</div></section>':'';
 const v2s=(V2[s.id]&&V2[s.id].cover)||"";
 const coverAltText=s.coverAlt?publicCopy(s.coverAlt):"";
 const sessionHeroMarkup=v2s?coverV2({img:v2s,pos:V2[s.id].pos,name:publicCopy(s.name),minimal:true,byLine:s.heroBy,alt:coverAltText||undefined}):`<section class="detail-hero" style="--session-hero:url('${heroImg(s)}')"><p class="eyebrow">${s.photographer||"إبراهيم مطر"} · جلسة تصوير</p><h1>${escapePlaceHtml(publicCopy(s.name))}</h1><p>${escapePlaceHtml(publicAddress(s.area))}</p></section>`;
 const relatedRows=(()=>{
 if(!v2s||s.hideRelatedRows)return "";
 const others=sessions.filter(x=>x.id!==s.id&&isLiveSession(x)&&(placePhotoCount[imageFolder(x)]||0)>0);
 const samePlace=others.filter(x=>x.placeId&&x.placeId===s.placeId);
 const samePhotographer=others.filter(x=>sessionPhotographer(x)===sessionPhotographer(s)&&!samePlace.includes(x));
 const rowOf=(items,eyebrow,title)=>items.length?'<section class="section-wrap place-linked-session"><div class="section-heading"><div><p class="eyebrow">'+eyebrow+'</p><h2>'+title+'</h2></div></div><div class="row-v2">'+items.map((x,i)=>v2Card(x,i<3)).join("")+'</div></section>':"";
 const here=getSessionPlace(s);
 const placeTitle=here?'جلسات تانية في <em>'+escapePlaceHtml(publicCopy(placeDisplayName(here.name)))+'</em>':"جلسات تانية";
 return rowOf(samePlace,"جلسات في نفس المكان",placeTitle)
  +(s.hidePhotographerRow?"":rowOf(samePhotographer,"جلسات لنفس المصور","جلسات المصور <em>"+escapePlaceHtml(publicCopy(sessionPhotographer(s)))+"</em>"));
})();

/* رسالة المشاركة: بتتبني من بيانات الجلسة نفسها، عشان اللي يستقبل اللينك
   يعرف المكان والمصور من غير ما يفتح. */
function sessionShareMessage(placeLabel,photographerLabel,url,routePath){
 const meta=shareMeta(routePath||location.pathname);
 if(meta&&meta.d)return meta.d+"\n"+url;
 const place=String(placeLabel||"").trim();
 const who=String(photographerLabel||"").trim();
 let head="جلسة تصوير";
 if(place)head+=" في "+place;
 if(who)head+=" مع "+who;
 return head+"\n"+url;
}

/* مشاركة الجلسة: واتساب وفيسبوك ونسخ الرابط. المعاينة بتطلع بصورة المكان واسمه
   لأن كل صفحة ليها وسوم مشاركة خاصة بيها. */
/* ختام صفحة الجلسة: زرار واحد واضح بدل ما الصفحة تخلص على الخريطة.
   الجلسات اللي ليها حجز أو باقة أو شريط حجز عندها زرايرها، فمبتاخدش الزرار ده. */
const sessionCloseMarkup=(()=>{
 if(s.heroBookBar||s.offer||s.id==="porto")return "";
 // جلسة من غير باقة: زرار واحد «اتفق مع المصور» بيفتح فورم الحجز بمواعيد المسار الافتراضي.
 /* جلسة من غير باقة: السطر والزرار بقوا في sessionAgreeMarkup (واتساب مباشر)،
    فمفيش زرار تاني هنا بيعمل نفس الشغل. */
 if(false){
  const hasOwnNumber=Boolean((s.booking&&/^20[0-9]{10}$/.test(String(s.booking.phone||"")))||/^20[0-9]{10}$/.test(String(s.phone||"")));
  /* جلسات فرق الأماكن (فريق فلامنجو، فريق بورتو سيشن) مش مصور مستقل، فبنقول «المكان». */
  const venueTeam=/^\s*فريق/.test(String(sessionPhotographer(s)||""));
  const agreeLabel=venueTeam?"اتفق مع المكان":"اتفق مع المصور";
  /* سطر الثقة تحت زرار الحجز: من غير ذكر واتساب، والحجز بيوصل للمصور نفسه. */
  const agreeNote="الحجز بيوصل للمصور نفسه، من غير وسيط.";
  return '<section class="section-wrap session-close"><div class="session-close-card"><p class="session-close-eyebrow">عايز جلسة زي دي؟</p><div class="tile-row">'+actionTile({icon:TILE.calendar,label:agreeLabel,primary:true,attrs:' data-book-session="'+escapePlaceHtml(s.id)+'" data-book-plan="agree"'})+'</div><p class="session-close-note">'+agreeNote+'</p></div></section>';
 }
 if(sessionBooking(s)||legacyBookingPhone(s))return "";
 const here=getSessionPlace(s)||{};
 const placeName=publicCopy(placeDisplayName(here.name||s.name));
 const who=publicCopy(sessionPhotographer(s));
 const placeHasBooking=bookingAllowed(s)&&Boolean((here.fees&&here.fees.book&&here.fees.book.phone)||(here.booking&&here.booking.phone));
 const shooterPage=photographerPageFor(sessionPhotographer(s));
 let href="",label="";
 if(here.id&&placeHasBooking){href="/places/"+encodeURIComponent(here.id)+"/";label="احجز في "+placeName;}
 else if(shooterPage){href=shooterPage;label="شوف باقي جلسات "+who;}
 else if(here.id){href="/places/"+encodeURIComponent(here.id)+"/";label="شوف "+placeName;}
 if(!href||!label)return "";
 return '<section class="section-wrap session-close"><div class="session-close-card"><p class="session-close-eyebrow">عايز جلسة زي دي؟</p><div class="tile-row">'+actionTile({icon:TILE.calendar,label,primary:true,href})+'</div></div></section>';
})();
const sessionFooterStrip=(()=>{
 /* المشاركة بتستخدم اللينك القصير /s/<id> — أقصر وأوضح في واتساب، والصفحة نفسها
    بتحوّل على اللينك الطويل، فالجوجل بيشوف كانونيكال واحد. */
 const shareUrl=location.origin+"/s/"+s.id;
 const footerPlace=getSessionPlace(s);
 const placeLabel=publicCopy(placeDisplayName((footerPlace||{}).name||s.name));
 const photographerLabel=publicCopy(sessionPhotographer(s));
 const shareText=sessionShareMessage(placeLabel,photographerLabel,shareUrl,"/sessions/"+s.id+"/");
 /* شريط المربعات اتشال بقراره (٢٦ ديسمبر): مفيش صف مربعات آخر الصفحة.
    اللي كان فيه بقى لينكات نصّية في شريط اللينكات فوق الفوتر، والمشاركة لينك نصّي
    بنفس اللينك القصير /s/<id>. */
 const shooterPage=photographerPageFor(sessionPhotographer(s));
 const links=[];
 if(s.placeId)links.push({href:"/places/"+encodeURIComponent(s.placeId)+"/",label:placeLabel});
 if(shooterPage)links.push({href:shooterPage,label:photographerLabel});
 window.__amakenShare={url:shareUrl,title:shareText,links};
 return "";
})();const sessionPlace=getSessionPlace(s);
 const sessionTiles=(v2s&&s.heroBook!==false)?actionStrip([
  ...((s.id==="porto"||((sessionBooking(s)||legacyBookingPhone(s))&&Array.isArray(s.packages)&&s.packages.length))?[{icon:TILE.calendar,tag:"button",data:s.id,label:(/^\s*فريق/.test(String(sessionPhotographer(s)||""))?"احجز مع المكان":"احجز الجلسة"),primary:true}]:[]),

 ]):"";
 const sessionSlotsMarkup='<section class="section-wrap session-slots" id="sessionSlots" data-session="'+escapePlaceHtml(s.id)+'" hidden><h2>أقرب مواعيد فاضية</h2><div class="slot-chips" id="sessionSlotChips"><p class="muted">بنجيب المواعيد…</p></div><p class="slots-note">المواعيد دي فاضية دلوقتي. الميعاد بيتحجز باسمك لحد ما يتأكد، ولو حد خده قبلك مش هتقدر تكمّل.</p></section>';
 /* تلات خطوات تحت زرار الحجز: الزائر الجديد بيسأل «أعمل إيه دلوقتي» قبل ما يدوس. */
 const bookStepsMarkup=s=>(s.heroBookBar||legacyBookingPhone(s))?'<section class="section-wrap book-steps" aria-label="إزاي تحجز"><h2>إزاي تحجز</h2><ol><li><span>١</span>اختار اليوم والميعاد من التقويم</li><li><span>٢</span>اكتب اسمك ورقم تليفونك</li><li><span>٣</span>التفاصيل بتوصل للمصور على واتساب، وتتفقوا على العربون</li></ol></section>':"";
 const heroBookMarkup=s.heroBookBar?'<div class="book-bar-wrap book-bar-hero"><button type="button" class="book-bar book-bar-session" data-book-session="'+escapePlaceHtml(s.id)+'">'+TILE.calendar+'<span>احجز جلستك الآن</span></button></div>':"";
 /* عدّاد حجوزات حقيقي: سطر صغير جنب زرار الحجز، وبيختفي خالص لو مفيش ولا حجز. */
 const bookedLineMarkup='<p class="session-booked" id="sessionBooked" data-session="'+escapePlaceHtml(s.id)+'" hidden></p>';
 const photoFigure=(file,i)=>{const full="/images/sessions/"+folder+"/"+file;const shape=(window.IMAGE_SHAPE&&window.IMAGE_SHAPE[full])||"portrait";return `<figure class="ph-${shape}"><img${respAttrs(full,47,33,true)} src="${full}"${fullAttr(full)} alt="${(s.photoAlts&&s.photoAlts[file])||(i===0&&coverAltText?coverAltText:s.name+' — جلسة تصوير '+publicCopy(sessionPhotographer(s))+' — صورة '+(i+1))}" loading="${i<6?"eager":"lazy"}" ${i===0?'fetchpriority="high" ':i<6?'fetchpriority="low" ':""}decoding="async" onerror="this.closest('figure').classList.add('image-missing')"><span class="photo-placeholder">A</span></figure>`;};
 const galleryMarkup=(()=>{
  const groups=(s.galleryGroups||[]).map(g=>({label:g.label,files:(g.files||[]).filter(f=>availablePhotos.indexOf(f)>=0&&stripFiles.indexOf(f)<0)})).filter(g=>g.files.length);
  if(!groups.length)return `<section class="gallery" aria-label="معرض صور الجلسة">${galleryFiles.map(photoFigure).join("")}</section>`;
  let n=0;
  return groups.map(g=>`<section class="gallery-group" aria-label="${escapePlaceHtml(g.label||"معرض صور الجلسة")}">${g.label?`<p class="gallery-label">${escapePlaceHtml(g.label)}</p>`:""}<section class="gallery">${g.files.map(f=>photoFigure(f,n++)).join("")}</section></section>`).join("");
 })();
 const heroLineMarkup=s.heroLine?'<p class="session-hero-line">'+escapePlaceHtml(s.heroLine)+'</p>':"";
 /* سطر تعريفي تحت هيرو الجلسات البسيطة: المكان (بلينك) + المصور + عدد الصور.
    الجلسات اللي ليها byLine أو شريط حجز (ريحانة/فلامنجو) مبتتغيرش. */
 const sessionMetaMarkup=(()=>{
  if(s.heroBy||s.heroBookBar||!v2s)return "";
  const herePlace=getSessionPlace(s)||{};
  const placeLabel=publicCopy(placeDisplayName(herePlace.name||s.name));
  const who=publicCopy(sessionPhotographer(s));
  const bits=[];
  if(s.placeId&&placeLabel)bits.push('<a class="session-meta-place" href="/places/'+encodeURIComponent(s.placeId)+'/">'+V2PIN+'<span>'+escapePlaceHtml(placeLabel)+'</span></a>');
  if(who)bits.push('<span class="session-meta-who">تصوير '+escapePlaceHtml(who)+'</span>');
  if(photoCount)bits.push('<span class="session-meta-count">'+galleryFiles.length+' صورة</span>');
  return bits.length?'<div class="session-meta">'+bits.join('<span class="session-meta-dot" aria-hidden="true">·</span>')+'</div>':"";
 })();
 const s2place=getSessionPlace(s)||{};const s2who=sessionPhotographer(s);
 const s2ctx={escapePlaceHtml,publicCopy,publicAddress,sessionPhotographer,getSessionPlace,placeDisplayName,placeIntroFor,photographerPageFor,respAttrs,fullAttr,folder,availablePhotos,photoCount,place:s2place,packages:(s.packages&&s.packages.length)?s.packages:((s2place.packages)||[]),photographerCount:sessions.filter(x=>isLiveSession(x)&&sessionPhotographer(x)===s2who).length};
 /* التصميم الجديد لصفحة الجلسة: بيشتغل على الجلسة اللي في S2_SESSIONS بس، وأي جلسة تانية بتكمل على التصميم القديم. */
 const v2Html=(window.AmakenSessionV2&&window.AmakenSessionV2.covers(s))?window.AmakenSessionV2.markup(s,s2ctx):null;
 /* جلسة من غير حجز: كارت الباقة والزرار بيتشالوا من الماركب النهائي — الصفحة تفضل معلومات. */
 document.querySelector("main").innerHTML=v2Html||`${sessionHeroMarkup}${sessionMetaMarkup}${heroBookMarkup}${bookedLineMarkup}${bookStepsMarkup(s)}${heroLineMarkup}${photoStripMarkup}${s.offer?sessionOfferMarkup(s,s.offer):sessionTiles}${(bookingAllowed(s)&&!s.offer&&!sessionHasPackages(s))?sessionAgreeMarkup(s):''}${packagesSection(s,{bookAttr:' data-book-session="'+escapePlaceHtml(s.id)+'"',bookLabel:"احجز جلسة التصوير مع إبراهيم مطر",lead:s.packagesLead,payNote:s.packagesNote,foot:s.packagesFoot,inline:true,bar:true,noCta:!!s.heroBookBar,slider:!!s.packagesSlider})}${s.heroBookBar?sessionSlotsMarkup:""}${galleryMarkup}<div class="lightbox" id="photoLightbox" role="dialog" aria-modal="true" aria-label="عارض صور الألبوم"><button class="lightbox-close" type="button" aria-label="إغلاق">×</button><span class="lightbox-counter" aria-live="polite" aria-atomic="true"></span><button class="lightbox-nav lightbox-prev" type="button" aria-label="الصورة السابقة">‹</button><img class="lightbox-image" alt="صورة من الجلسة"><button class="lightbox-nav lightbox-next" type="button" aria-label="الصورة التالية">›</button><p class="lightbox-cap" aria-live="polite"></p><p class="lightbox-hint">اسحب يمينًا أو يسارًا للتنقل بين الصور</p></div>${s.hideGalleryNote?"":`<p class="gallery-note">${photoCount?"معرض الصور":"سيتم إضافة صور هذه الجلسة قريبًا."}</p>`}${relatedRows}${s.notes&&s.notes.length?`<section class="section-wrap place-about session-notes"><p class="eyebrow">صورك</p><h2>استلام الصور</h2>${s.notes.map(n=>`<p class="place-description">${escapePlaceHtml(n)}</p>`).join("")}</section>`:""}${v2s?sessionIntro(s):`<section class="section-wrap session-location"><div class="session-map"><h2>موقع المكان</h2>${venueMap(hasVerifiedCoordinates(sessionPlace||{})?sessionPlace:s,sessionPlace?.id,true,true)}</div></section>`}${sessionFooterStrip}${sessionCloseMarkup}`;
 /* ملاحظة شرط الحجز: التصوير جوّه فيلا الوزير مش متاح إلا لو القاعة نفسها محجوزة.
   بتتحط قبل أول زرار حجز في الصفحة، وبتشتغل على التصميمين (القديم والجديد) لأنها بتتحقن بعد الرسم. */
(function wazirHallNotice(){
  const path=location.pathname.replace(/\/+$/,"")+"/";
  const isSession=/^\/sessions\/(wazir|villa-wazir-2)\/$/.test(path);
  const isPlace=/^\/places\/villa-wazir-place\/$/.test(path);
  if(!isSession&&!isPlace)return;
  const text="التصوير جوّه فيلا الوزير مش متاح إلا لو حجزت القاعة اللي جوّه الفيلا. وحجز القاعة بيتم مع المكان مباشرة، مش من خلال أماكن.";
  const insert=()=>{
    const main=document.querySelector("main");
    if(!main||main.querySelector(".booking-notice"))return false;
    const notice=document.createElement("p");
    notice.className="booking-notice";
    notice.textContent=text;
    /* المكان الثابت: تحت الغلاف على طول، فوق كل أزرار الحجز (الشريط الثابت تحت مش مكانه). */
    const hero=main.querySelector(".s2-hero,.session-hero,.place-hero,.hero-v2")||main.querySelector("section");
    if(hero&&hero.parentElement)hero.parentElement.insertBefore(notice,hero.nextSibling);
    else main.insertBefore(notice,main.firstChild);
    return true;
  };
  if(insert())return;
  /* الصفحة ممكن تترسم بعد كده أو تترسم من جديد (التصميم الجديد) — بنراقب المحتوى
     ونحط الملاحظة أول ما يختفي مكانها، وبنسيب المراقبة بعد ما تثبت. */
  let tries=0;
  const tick=()=>{if(insert()||++tries>60)return;setTimeout(tick,120);};
  setTimeout(tick,120);
  const main=document.querySelector("main");
  if(main&&typeof MutationObserver!=="undefined"){
    const seen=new MutationObserver(()=>{insert();});
    seen.observe(main,{childList:true,subtree:false});
    setTimeout(()=>seen.disconnect(),8000);
  }
})();

/* جلسة من غير حجز: كارت الباقة والزرار الثابت بيتشالوا بعد الرسم — الصفحة تفضل معلومات. */
 if(v2Html&&!bookingAllowed(s)){document.querySelectorAll("main .s2-book,main .s2-bar").forEach(el=>el.remove());}
 /* مرحلة ٢: كارت أحسن وقت للتصوير على صفحة الجلسة كمان. بيتحط بعد الغلاف
    من بره ماركب التصميم بتاع الجلسة، فمفيش أي تعديل جواه. */
 (function sessionLightCard(){
  const here=getSessionPlace(s);
  const block=here?placeLightMarkup(here):"";
  const hero=document.querySelector("main .s2-hero")||document.querySelector("main .cover-v2")||document.querySelector("main .detail-hero");
  if(block&&hero)hero.insertAdjacentHTML("afterend",block);
  /* «أقرب مواعيد فاضية» بيتحط تحت بلوك أحسن وقت للتصوير مباشرة (أو تحت الغلاف لو مفيش بلوك). */
  if(!bookingAllowed(s))return;
  const slotsHtml='<section class="section-wrap s2-slots" id="sessionSlots" data-session="'+escapePlaceHtml(s.id)+'" hidden>'+
    '<p class="s2-slots-title">أقرب مواعيد فاضية</p>'+
    '<div class="slot-chips" id="sessionSlotChips"><p class="muted">بنجيب المواعيد…</p></div>'+
  '</section>';
  const anchor=document.querySelector("main .place-light")||hero;
  if(anchor)anchor.insertAdjacentHTML("afterend",slotsHtml);
 })();
 /* زرار واحد ظاهر في أي لحظة: زرار الكارت باين والشريط الثابت مختفي،
    ولما زرار الكارت يطلع بره الشاشة الشريط يظهر. (قرار مسعد ٢٩ ديسمبر.) */
 (function oneBookingButton(){
  const bar=document.querySelector("main .s2-bar");
  const card=document.querySelector("main .s2-book .s2-cta");
  if(!bar||!card||!("IntersectionObserver" in window))return;
  const io=new IntersectionObserver(entries=>{
    entries.forEach(entry=>bar.classList.toggle("is-hidden",entry.isIntersecting));
  },{threshold:0.2});
  io.observe(card);
 })();
 {const slotSection=document.querySelector("#sessionSlots");if(slotSection)loadSessionSlots(slotSection);}
 /* عدّاد الحجوزات: بيقرا من السيرفر، ولو مفيش حجوزات السطر بيفضل مخفي (مفيش مكان فاضي ولا وعد كداب). */
 (function bookedLine(){
  const el=document.querySelector("#sessionBooked");
  if(!el)return;
  const relative=iso=>{
   const then=new Date(String(iso||"").replace(" ","T")+"Z").getTime();
   if(!Number.isFinite(then))return "";
   const days=Math.floor((Date.now()-then)/86400000);
   if(days<=0)return "النهاردة";
   if(days===1)return "امبارح";
   if(days===2)return "من يومين";
   if(days<11)return "من "+days+" أيام";
   return "من "+days+" يوم";
  };
  fetch("/api/bookings/count?session="+encodeURIComponent(el.dataset.session))
   .then(r=>r.json()).then(data=>{
     const count=Number(data&&data.count)||0;
     if(!count)return;
     el.textContent=count===1?"آخر حجز: "+relative(data.lastAt):arDigits(count)+" حجوزات في آخر ٣٠ يوم";
     el.hidden=false;
   }).catch(()=>{});
 })();
 /* شريط حجز ثابت على الموبايل: بيظهر لما زرار الحجز اللي في أول الصفحة يغيب عن الشاشة،
    وبيختفي تاني أول ما يرجع — فمفيش زرارين لنفس الغرض في نفس الوقت. */
 (function mobileBookBar(){
  document.querySelectorAll(".mobile-book-bar").forEach(el=>el.remove());
  document.body.classList.remove("show-mobile-book");
  const heroButton=document.querySelector(".book-bar-hero [data-book-session]");
  if(!heroButton)return;
  const label=((heroButton.querySelector("span")||{}).textContent||"احجز جلستك").trim();
  const bar=document.createElement("div");
  bar.className="mobile-book-bar";
  bar.innerHTML='<button type="button" class="book-bar book-bar-session" data-book-session="'+escapePlaceHtml(heroButton.dataset.bookSession||"")+'">'+TILE.calendar+'<span>'+escapePlaceHtml(label)+'</span></button>';
  document.body.appendChild(bar);
  if(typeof IntersectionObserver!=="function")return;
  const observer=new IntersectionObserver(entries=>{
   entries.forEach(entry=>{document.body.classList.toggle("show-mobile-book",!entry.isIntersecting);});
  },{rootMargin:"-56px 0px 0px 0px"});
  observer.observe(heroButton);
 })();
 initInlineMaps();

const lightbox=document.querySelector("#photoLightbox");
const lightboxImage=lightbox.querySelector(".lightbox-image");
const galleries=[...document.querySelectorAll(".gallery")];
const galleryFigures=galleries.flatMap(g=>[...g.querySelectorAll("figure")]).filter(fig=>!fig.classList.contains("image-missing"));
let photoIndex=0,touchStartX=0,touchStartY=0;
function showPhoto(i){
 if(!galleryFigures.length)return;
 photoIndex=(i+galleryFigures.length)%galleryFigures.length;
 const source=galleryFigures[photoIndex].querySelector("img");
 lightboxImage.src=source.dataset.full||source.src;
 lightboxImage.alt=source.alt||"صورة من ألبوم "+s.name;
 /* عدّاد العارض: مكان الصورة من إجمالي صور الجلسة */
 const counter=lightbox.querySelector(".lightbox-counter");
 if(counter)counter.textContent=(photoIndex+1)+" / "+galleryFigures.length;
 /* سطر واحد تحت الصورة: وصفها + اسم المصور. الاسم مش بيتكرر تحت كل صورة في الشبكة. */
 const cap=lightbox.querySelector(".lightbox-cap");
 if(cap){
  const desc=String(source.alt||"").trim();
  const hasDesc=desc && !/^صورة من (ألبوم|الجلسة)/.test(desc);
  const who=sessionPhotographer(s);
  const whoLine=document.documentElement.lang==="en"?("Photography by "+who):("تصوير "+who);
  cap.textContent=hasDesc?(desc+" · "+whoLine):whoLine;
 }

}
function openLightbox(i){
 showPhoto(i);
 lightbox.classList.add("open");
 lightbox.setAttribute("aria-hidden","false");
 document.body.classList.add("lightbox-open");
}
function closeLightbox(){
 lightbox.classList.remove("open");
 lightbox.setAttribute("aria-hidden","true");
 document.body.classList.remove("lightbox-open");
}
galleries.forEach(gallery=>gallery.addEventListener("click",e=>{
 const figure=e.target.closest("figure");
 if(!figure||!gallery.contains(figure)||figure.classList.contains("image-missing"))return;
 e.preventDefault();
 openLightbox(galleryFigures.indexOf(figure));
}));
galleryFigures.forEach((figure,i)=>{
 figure.setAttribute("role","button");
 figure.setAttribute("tabindex","0");
 figure.setAttribute("aria-label","افتح الصورة "+(i+1)+" من "+galleryFigures.length);
 figure.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();openLightbox(i);}});
});
/* زرار «شوف الجلسة» على الهيرو: بيفتح نفس العارض على أول صورة. */
document.addEventListener("click",e=>{
 const trigger=e.target&&e.target.closest?e.target.closest("[data-open-gallery]"):null;
 if(!trigger)return;
 e.preventDefault();
 openLightbox(0);
});
lightbox.querySelector(".lightbox-close").addEventListener("click",closeLightbox);
lightbox.querySelector(".lightbox-prev").addEventListener("click",()=>showPhoto(photoIndex-1));
lightbox.querySelector(".lightbox-next").addEventListener("click",()=>showPhoto(photoIndex+1));
lightbox.addEventListener("touchstart",e=>{
 touchStartX=e.changedTouches[0].clientX;
 touchStartY=e.changedTouches[0].clientY;
},{passive:true});
lightbox.addEventListener("touchend",e=>{
 const dx=e.changedTouches[0].clientX-touchStartX;
 const dy=e.changedTouches[0].clientY-touchStartY;
 if(Math.abs(dx)>45&&Math.abs(dx)>Math.abs(dy))showPhoto(photoIndex+(dx<0?1:-1));
},{passive:true});
document.addEventListener("keydown",e=>{
 if(!lightbox.classList.contains("open"))return;
 if(e.key==="Escape")closeLightbox();
 if(e.key==="ArrowLeft")showPhoto(photoIndex+1);
 if(e.key==="ArrowRight")showPhoto(photoIndex-1);
});
}}

/* ─────────── «فكّرني قبل المناسبة» ───────────
   البلوك بيبعت التسجيل لـ /api/reminders، والتذكير نفسه بيتبعت من بريد الموقع قبل المناسبة بأسبوعين. */
document.addEventListener("submit", async event => {
 const form = event.target && event.target.closest ? event.target.closest("[data-remind-session]") : null;
 if (!form) return;
 event.preventDefault();
 const msg = form.parentElement.querySelector(".s2-remind-msg");
 const button = form.querySelector("button[type=submit]");
 const email = String(form.querySelector("input[name=email]")?.value || "").trim();
 const date = String(form.querySelector("input[name=date]")?.value || "").trim();
 const session = form.getAttribute("data-remind-session") || "";
 const setMsg = (text, isError) => { if (msg) { msg.textContent = text; msg.classList.toggle("is-error", Boolean(isError)); } };
 if (!email || !date) { setMsg("اكتب الإيميل وتاريخ المناسبة.", true); return; }
 if (button) button.disabled = true;
 try {
  const response = await fetch("/api/contributions?reminder=1", {
   method: "POST",
   headers: { "content-type": "application/json" },
   body: JSON.stringify({ email, date, session, lang: document.documentElement.lang === "en" ? "en" : "ar", place: (sessions.find(s => s.id === session) || {}).placeId || "" })
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) { setMsg(data.error || "تعذر حفظ التسجيل. حاول تاني.", true); return; }
  form.reset();
  setMsg(data.already ? "إنت مسجل عندنا بالفعل بالتاريخ ده — هنفكرك قبل المناسبة." : "تم — هنبعتلك تذكير قبل المناسبة بأسبوعين.");
 } catch {
  setMsg("تعذر حفظ التسجيل. حاول تاني.", true);
 } finally {
  if (button) button.disabled = false;
 }
});

/* ─────────── تحميل تدريجي للصور ───────────
   بلاسهولدر صغير (٨ بكسل) للصور اللي بتظهر الأول، من image-lqip.js، والصورة الحقيقية
   بتظهر فوقه بفيد ناعم. الصور اللي تحت الشاشة بتحجز مساحتها من CSS وبس، من غير بايتات زيادة. */
function paintPlaceholders(root){
 const map=window.IMAGE_LQIP||{};
 if(!map||!root)return;
 const imgs=root.querySelectorAll?root.querySelectorAll("img"):[];
 imgs.forEach(img=>{
  if(img.dataset.lqipDone)return;
  img.dataset.lqipDone="1";
  const key=img.getAttribute("src")||"";
  const ph=map[key];
  if(!ph)return;
  if(img.complete&&img.naturalWidth){img.classList.add("is-loaded");return;}
  img.style.backgroundImage="url('"+ph+"')";
  img.style.backgroundSize="cover";
  img.style.backgroundPosition="center";
  img.style.backgroundRepeat="no-repeat";
  img.classList.add("lqip");
  img.addEventListener("load",()=>img.classList.add("is-loaded"),{once:true});
  img.addEventListener("error",()=>{img.classList.remove("lqip");},{once:true});
 });
}
if(window.IMAGE_LQIP){
 paintPlaceholders(document);
 new MutationObserver(list=>{
  for(const change of list)for(const node of change.addedNodes){
   if(node.nodeType!==1)continue;
   if(node.tagName==="IMG")paintPlaceholders(node.parentNode||document);
   else paintPlaceholders(node);
  }
 }).observe(document.body,{childList:true,subtree:true});
}

/* الرئيسية بتوصل ومعاها كروت الأماكن جاهزة، فأول رسم بيستنى دمج /api/places
   (اللي بيتم في initializePlaceViews) علشان الصفحة ما تتغيرش مرتين. */
if(!nonHomeRoute&&!document.body.classList.contains("home"))renderPlacesSection();
loadSiteNav();
initializePlaceViews();

/* ─────────── حجز موعد: one booking form for the whole site ─────────── */
const bookingState={place:null,session:null,sessionId:null,packages:[],phone:null,preselected:null,offer:null,payNote:null,slot:null,slotsMode:false,duration:0,coords:null};
const bookingDigits=v=>String(v||"").replace(/[^0-9]/g,"");
/* الأرقام بتتكتب بأشكال مختلفة على الموبايل: 0106 029 4444 أو +20 106 029 4444 أو 0020… */
function bookingPhone(value){
  let d=bookingDigits(value);
  if(d.startsWith("0020"))d=d.slice(4);
  else if(d.startsWith("20")&&d.length>=12)d=d.slice(2);
  if(d.length===10&&d.startsWith("1"))d="0"+d;
  return d;
}
/* كريم أحمد بيصور في الغردقة، والإنجليزي هو اللغة الأولى هناك، ففورم الحجز على صفحاته
   إنجليزي. باقي الموقع كله عربي زي ما هو. */
const BOOKING_EN=/^\/photographers\/karem-ahmed(\/|$)/.test(path);
const bx=(ar,en)=>BOOKING_EN?en:ar;
const bookingWeekdays=BOOKING_EN?["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"]:["الأحد","الاثنين","الثلاثاء","الأربعاء","الخميس","الجمعة","السبت"];
const bookingMonths=BOOKING_EN?["January","February","March","April","May","June","July","August","September","October","November","December"]:["يناير","فبراير","مارس","أبريل","مايو","يونيو","يوليو","أغسطس","سبتمبر","أكتوبر","نوفمبر","ديسمبر"];
function bookingToday(){const n=new Date();return new Date(n.getFullYear(),n.getMonth(),n.getDate());}
function bookingTimeLabel(value){
  const parts=String(value||"").split(":");
  if(parts.length<2)return String(value||"");
  if(BOOKING_EN){
    const h0=Number(parts[0]),m0=Number(parts[1]);
    const suffix=h0<12?"AM":"PM";
    return (h0%12||12)+":"+String(m0).padStart(2,"0")+" "+suffix;
  }
  const hours=Number(parts[0]),minutes=Number(parts[1]);
  // ١٢ و١ ظهرًا، ٢ ل٤ العصر، من ٥ مساءً. «٣:٣٠ ظهرًا» غلط في الكلام العادي.
  const suffix=hours<12?"صباحًا":(hours<14?"ظهرًا":(hours<17?"عصرًا":"مساءً"));
  return (hours%12||12)+":"+String(minutes).padStart(2,"0")+" "+suffix;
}
/* وقت الغروب: بيتحسب من إحداثيات المكان محليًا (معادلة NOAA)، مفيش خدمة مدفوعة ولا طلب سيرفر.
   بيقول للزائر آخر ضوء طبيعي في اليوم اللي اختاره، لأن التصوير بعد الغروب بيحتاج إضاءة. */
function sunsetUtc(date,lat,lon){
  const rad=Math.PI/180;
  const startOfYear=Date.UTC(date.getFullYear(),0,1);
  const doy=Math.floor((Date.UTC(date.getFullYear(),date.getMonth(),date.getDate())-startOfYear)/86400000)+1;
  const g=2*Math.PI/365*(doy-1+0.5);
  const eq=229.18*(0.000075+0.001868*Math.cos(g)-0.032077*Math.sin(g)-0.014615*Math.cos(2*g)-0.040849*Math.sin(2*g));
  const decl=0.006918-0.399912*Math.cos(g)+0.070257*Math.sin(g)-0.006758*Math.cos(2*g)+0.000907*Math.sin(2*g)-0.002697*Math.cos(3*g)+0.00148*Math.sin(3*g);
  const cosHa=Math.cos(90.833*rad)/(Math.cos(lat*rad)*Math.cos(decl))-Math.tan(lat*rad)*Math.tan(decl);
  if(!(cosHa>=-1&&cosHa<=1))return null;
  const ha=Math.acos(cosHa)/rad;
  const minutes=720-4*(lon-ha)-eq;
  const t=new Date(Date.UTC(date.getFullYear(),date.getMonth(),date.getDate())+minutes*60000);
  return isNaN(t.getTime())?null:t;
}
function bookingSunsetTime(value){
  try{
    return new Intl.DateTimeFormat(BOOKING_EN?"en-GB":"ar-EG-u-nu-latn",{hour:"numeric",minute:"2-digit",timeZone:"Africa/Cairo"}).format(value);
  }catch{return "";}
}
function renderBookingSunset(modal){
  const box=modal&&modal.querySelector("#bookingSunset");
  if(!box)return;
  const coords=bookingState.coords;
  if(!Array.isArray(coords)||coords.length!==2||!coords.every(Number.isFinite)){box.hidden=true;box.innerHTML="";return;}
  const iso=bookingChosenIsoDate(modal);
  let date=bookingToday(),label=bx("النهاردة","today");
  if(iso){
    const [y,m,d]=iso.split("-").map(Number);
    const picked=new Date(y,m-1,d);
    if(!isNaN(picked.getTime())&&picked.getDate()===d&&picked.getMonth()===m-1){date=picked;label=bx("يوم "+d+" "+bookingMonths[m-1],bookingMonths[m-1]+" "+d);}
  }
  const sun=sunsetUtc(date,Number(coords[0]),Number(coords[1]));
  const time=sun?bookingSunsetTime(sun):"";
  if(!time){box.hidden=true;box.innerHTML="";return;}
  box.innerHTML=BOOKING_EN
    ?'<b>Sunset '+escapePlaceHtml(label)+': '+escapePlaceHtml(time)+'</b><span>Last natural light at this place. After that you need lighting.</span>'
    :'<b>الغروب '+escapePlaceHtml(label)+': '+escapePlaceHtml(time)+'</b><span>آخر ضوء طبيعي في المكان ده، وده اللي بعده بيحتاج إضاءة.</span>';
  box.hidden=false;
}
function bookingFillDateSelects(modal){
  const day=modal.querySelector("#bkDay"),month=modal.querySelector("#bkMonth"),year=modal.querySelector("#bkYear");
  if(!day||day.dataset.ready)return;
  day.innerHTML='<option value="">'+bx("يوم","Day")+'</option>'+Array.from({length:31},(_,i)=>'<option value="'+(i+1)+'">'+(i+1)+'</option>').join("");
  month.innerHTML='<option value="">'+bx("شهر","Month")+'</option>'+bookingMonths.map((name,index)=>'<option value="'+(index+1)+'">'+name+'</option>').join("");
  const thisYear=new Date().getFullYear();
  year.innerHTML='<option value="">'+bx("سنة","Year")+'</option>'+[0,1,2,3].map(offset=>'<option value="'+(thisYear+offset)+'">'+(thisYear+offset)+'</option>').join("");
  day.dataset.ready="1";
}
/* تقويم الحجز: شهر بشهر، وفيه بس الأيام اللي فيها ميعاد فاضي.
   الأيام المقفولة مش بتظهر خالص، والشهر الفاضي بيقول كلام صريح بدل شبكة فاضية. */
const bookingMonthNames=BOOKING_EN?["January","February","March","April","May","June","July","August","September","October","November","December"]:["يناير","فبراير","مارس","أبريل","مايو","يونيو","يوليو","أغسطس","سبتمبر","أكتوبر","نوفمبر","ديسمبر"];
const bookingCalWeekdays=BOOKING_EN?["S","M","T","W","T","F","S"]:["س","ح","ن","ث","ر","خ","ج"];
const BOOKING_LAST_MONTH="2027-12";
const bookingMonthKey=(date)=>date.getFullYear()+"-"+String(date.getMonth()+1).padStart(2,"0");
function bookingCalendarRender(modal,monthKey,state){
  const box=modal.querySelector("#bookingCalendar");
  if(!box)return;
  const [year,month]=monthKey.split("-").map(Number);
  const available=new Set(state.dates||[]);
  const canPrev=monthKey>bookingMonthKey(new Date());
  const canNext=monthKey<BOOKING_LAST_MONTH;
  const todayIso=cairoDayIso(0);
  /* كل أيام الشهر بتظهر: اللي فات واللي مش فيه مواعيد بيتعلّموا معطّلين
     بدل ما يختفوا ويسيبوا فراغ — الزائر يشوف الشهر كامل ويعرف ليه مش قادر يدوس. */
  const cellsFor=key=>{
    const [y,m]=key.split("-").map(Number);
    const first=new Date(y,m-1,1);
    const pad=(first.getDay()+1)%7; // الأسبوع عندنا يبدأ بالسبت
    const total=new Date(y,m,0).getDate();
    let out="";
    for(let i=0;i<pad;i++)out+='<span class="cal-blank" aria-hidden="true"></span>';
    for(let day=1;day<=total;day++){
      const iso=key+"-"+String(day).padStart(2,"0");
      const on=state.selected===iso;
      if(iso<todayIso)out+='<span class="cal-blank" aria-hidden="true"></span>';
      else if(!available.has(iso))out+='<button type="button" class="cal-day is-off" disabled aria-disabled="true"><span class="cal-day-num">'+day+'</span></button>';
      else out+='<button type="button" class="cal-day'+(on?" is-on":"")+'" data-cal-date="'+iso+'" aria-pressed="'+on+'"><span class="cal-day-num">'+day+'</span></button>';
    }
    return out;
  };
  const thisMonthKey=bookingMonthKey(new Date());
  const daysLeft=monthKey===thisMonthKey?new Date(year,month,0).getDate()-new Date().getDate()+1:99;
  const nextKey=(()=>{const [y,m]=monthKey.split("-").map(Number);return bookingMonthKey(new Date(y,m,1));})();
  const extraMonth=(daysLeft<=8)?('<div class="cal-month-head">'+bookingMonthNames[Number(nextKey.split("-")[1])-1]+" "+nextKey.split("-")[0]+'</div><div class="cal-grid">'+cellsFor(nextKey)+'</div>'):"";
  const empty=!available.size&&!state.loading;
  box.innerHTML='<div class="cal-head"><button type="button" class="cal-nav" data-cal-step="-1"'+(canPrev?"":" disabled")+' aria-label="'+bx("الشهر السابق","Previous month")+'">‹</button>'
   +'<b class="cal-title">'+bookingMonthNames[month-1]+" "+year+'</b>'
   +'<button type="button" class="cal-nav" data-cal-step="1"'+(canNext?"":" disabled")+' aria-label="'+bx("الشهر التالي","Next month")+'">›</button></div>'
   +'<div class="cal-full"><div class="cal-week">'+bookingCalWeekdays.map(d=>'<span class="cal-wd">'+d+'</span>').join("")+'</div><div class="cal-grid">'+cellsFor(monthKey)+'</div>'+extraMonth+'</div>'
   +(empty?'<p class="cal-empty">'+bx('مفيش مواعيد فاضية في ','No open dates in ')+bookingMonthNames[month-1]+' '+year+bx('. جرّب الشهر اللي بعده.','. Try the next month.')+'</p>':"")
   +(state.loading?'<p class="cal-loading">'+bx('بنجيب الأيام المتاحة…','Loading open dates…')+'</p>':"");
}
/* اليوم المختار مصدره واحد: bookingState.selectedDate.
   الشريط والتقويم بيعرضوا نفس الاختيار، ومفيش أي تمييز تاني يشبهه. */
function bookingWeekSync(modal){
  const iso=bookingState.selectedDate||"";
  const cal=modal.querySelector("#bookingCalendar");
  if(cal&&!cal.hidden&&iso){
    cal.querySelectorAll("[data-cal-date]").forEach(node=>{
      const on=node.dataset.calDate===iso;
      node.classList.toggle("is-on",on);
      node.setAttribute("aria-pressed",String(on));
    });
  }
}

/* شريط أقرب أسبوع: أول ٧ أيام فيها ميعاد فاضي، من نفس واجهة المواعيد.
   الفورم بيفتح على الشريط ده، والشهر كله بيبقى اختياري لو الزائر عايز يوم أبعد. */
async function bookingMonthDates(monthKey){
  bookingState.monthCache=bookingState.monthCache||{};
  bookingState.monthInFlight=bookingState.monthInFlight||{};
  const cacheKey=bookingState.sessionId+"|"+monthKey;
  const hit=bookingState.monthCache[cacheKey];
  if(hit&&Date.now()-hit.at<60000)return hit.dates||[];
  if(!bookingState.monthInFlight[cacheKey]){
    bookingState.monthInFlight[cacheKey]=fetch("/api/bookings/calendar?session="+encodeURIComponent(bookingState.sessionId)+"&month="+encodeURIComponent(monthKey))
      .then(async response=>{const data=await response.json().catch(()=>null);return response.ok&&data?data:null;})
      .catch(()=>null)
      .finally(()=>{delete bookingState.monthInFlight[cacheKey];});
  }
  const data=await bookingState.monthInFlight[cacheKey];
  if(!data||data.blocking===false){bookingState.monthCache[cacheKey]={at:Date.now(),dates:[]};return [];}
  bookingState.monthCache[cacheKey]={at:Date.now(),dates:data.dates||[]};
  return data.dates||[];
}
async function bookingCalendarLoad(modal,monthKey,selected){
  const box=modal.querySelector("#bookingCalendar");
  if(!box||!bookingState.sessionId)return;
  const chosen=selected!==undefined?selected:(bookingState.selectedDate||"");
  bookingState.calMonth=monthKey;
  box.hidden=false;
  modal.querySelector(".booking-date")?.classList.add("is-hidden");
  box.closest(".booking-date-field")?.classList.add("has-calendar");
  bookingCalendarRender(modal,monthKey,{dates:[],selected:chosen,loading:true});
  /* الشهر اللي مفيهوش ولا يوم متاح مايتعرضش خالص: بننط على أول شهر فيه مواعيد. */
  let key=monthKey,dates=await bookingMonthDates(key);
  for(let hop=0;!dates.length&&hop<4;hop+=1){
    const [y,m]=key.split("-").map(Number);
    key=bookingMonthKey(new Date(y,m,1));
    if(key>BOOKING_LAST_MONTH)break;
    dates=await bookingMonthDates(key);
  }
  if(bookingState.calMonth!==monthKey)return;
  if(!dates.length){bookingCalendarRender(modal,monthKey,{dates:[],selected:chosen,loading:false});return;}
  bookingState.calMonth=key;
  const [yy,mm]=key.split("-").map(Number);
  const nextKey=bookingMonthKey(new Date(yy,mm,1));
  const left=key===bookingMonthKey(new Date())?(new Date(yy,mm,0).getDate()-new Date().getDate()+1):99;
  const extra=left<=8?await bookingMonthDates(nextKey):[];
  if(bookingState.calMonth!==key)return;
  bookingCalendarRender(modal,key,{dates:dates.concat(extra),selected:bookingState.selectedDate||chosen});
}
function bookingCalendarStart(modal){
  const box=modal.querySelector("#bookingCalendar");
  if(!box||box.dataset.wired)return;
  box.dataset.wired="1";
  box.addEventListener("click",event=>{
    const step=event.target.closest("[data-cal-step]");
    if(step&&!step.disabled){
      const [y,m]=bookingState.calMonth.split("-").map(Number);
      const next=new Date(y,m-1+Number(step.dataset.calStep),1);
      const key=bookingMonthKey(next);
      if(key<bookingMonthKey(new Date())||key>BOOKING_LAST_MONTH)return;
      bookingCalendarLoad(modal,key,"");
      return;
    }
    const dayButton=event.target.closest("[data-cal-date]");
    if(!dayButton)return;
    const iso=dayButton.dataset.calDate;
    const [y,m,d]=iso.split("-").map(Number);
    const dayField=modal.querySelector("#bkDay"),monthField=modal.querySelector("#bkMonth"),yearField=modal.querySelector("#bkYear");
    if(!dayField||!monthField||!yearField)return;
    bookingFillDateSelects(modal);
    dayField.value=String(d);monthField.value=String(m);yearField.value=String(y);
    bookingState.suppressSlots=true;
    ["#bkDay","#bkMonth","#bkYear"].forEach(sel=>{const el=modal.querySelector(sel);if(el)el.dispatchEvent(new Event("change",{bubbles:true}));});
    bookingState.suppressSlots=false;
    /* اليوم المختار بيتثبت على طول: الشبكة تفضل مفتوحة، والشريحة المختارة تظهر،
       والمواعيد بتتحدّث في نفس اللحظة. */
    const monthDates=[...modal.querySelectorAll("[data-cal-date]")].map(b=>b.dataset.calDate);
    if(monthDates.indexOf(iso)===-1)monthDates.push(iso);
    bookingState.selectedDate=iso;
    bookingCalendarRender(modal,bookingState.calMonth,{dates:monthDates,selected:iso});
    bookingWeekSync(modal);
    bookingState.slot=null;
    const timeInput=modal.querySelector("#bkTime");
    if(timeInput)timeInput.value="";
    bookingLoadSlots(modal);
  });
}
/* طلب واحد لصفحة الجلسة: أول المواعيد الفاضية + هل الحجز شغال أصلًا.
   الشريط والفورم بيشاركوا نفس الطلب، فالزائر بيدفع رحلة واحدة للسيرفر. */
function sessionWindow(id){
 // الكاش جوه الدالة نفسها، عشان الدالة بتترفع قبل أي استخدام ومفيش اعتماد على ترتيب الملف.
 sessionWindow.cache=sessionWindow.cache||{};
 if(!sessionWindow.cache[id]){
  sessionWindow.cache[id]=fetch("/api/bookings/calendar?session="+encodeURIComponent(id)+"&window=15")
   .then(res=>res.ok?res.json().catch(()=>null):null)
   .catch(()=>null);
 }
 return sessionWindow.cache[id];
}
/* ─────────── مواعيد الحجز: الميعاد بيتقفل على السيرفر ─────────── */
function bookingIsoDate(day,month,year){
  return String(year).padStart(4,"0")+"-"+String(month).padStart(2,"0")+"-"+String(day).padStart(2,"0");
}
function bookingChosenIsoDate(root){
  const day=root.querySelector("#bkDay"),month=root.querySelector("#bkMonth"),year=root.querySelector("#bkYear");
  if(!day||!month||!year||!day.value||!month.value||!year.value)return "";
  return bookingIsoDate(day.value,month.value,year.value);
}
function bookingSetSlotsMode(modal,on){
  const box=modal.querySelector("#bookingSlots");
  const input=modal.querySelector("#bkTime");
  if(box)box.hidden=!on;
  if(input){input.hidden=on;input.required=!on;if(on)input.removeAttribute("required");else input.setAttribute("required","");}
  /* في وضع المواعيد التقويم هو اللي بيحدد اليوم، فقوائم اليوم/الشهر/السنة الزيادة بتتشال
     عشان الفورم يبقى شاشة واحدة. */
  const dateField=modal.querySelector(".booking-date-field");
  const selects=modal.querySelector(".booking-date");
  if(selects)selects.hidden=!!on;
  if(dateField)dateField.classList.toggle("slots-mode",!!on);
}
function bookingSyncSubmit(root){
 const form=(root&&root.querySelector)?root.querySelector("#bookingForm"):document.querySelector("#bookingForm");
 if(!form)return;
 const button=form.querySelector(".booking-submit");
 if(!button)return;
 const label=button.querySelector(".tile-lbl");
 const needSlot=bookingState.slotsMode;
 const slot=bookingState.slot;
 const base=needSlot?"إتمام الحجز":"ابعت الطلب";
 button.disabled=needSlot&&!slot;
 button.setAttribute("aria-disabled",button.disabled?"true":"false");
 /* الزرار الثابت بيقول اليوم والتاريخ كمان، مش الوقت لوحده: «إتمام الحجز — السبت ٢ يناير، ٣:٣٠ عصرًا». */
 const dateIso=needSlot?bookingChosenIsoDate(form):"";
 const dayTxt=dateIso?(BOOKING_EN?new Intl.DateTimeFormat("en-GB",{weekday:"long",day:"numeric",month:"long",timeZone:"UTC"}).format(new Date(dateIso+"T12:00:00Z")):cairoDayLabel(dateIso)):"";
 const when=[dayTxt,slot?bookingTimeLabel(slot):""].filter(Boolean).join("، ");
 if(label)label.textContent=(needSlot&&slot)?base+(when?" — "+when:""):base;
}
function bookingApplySlots(root,slots){
  const box=root.querySelector("#bookingSlots");
  if(!box)return;
  const list=Array.isArray(slots)?slots:[];
  if(!list.length){box.innerHTML='<p class="booking-slots-hint">'+bx('مفيش مواعيد متاحة في اليوم ده. جرّب يوم تاني.','No open times that day. Try another day.')+'</p>';return;}
  const reason=bookingState.dayBlockedMessage?'<p class="booking-slots-hint">'+escapePlaceHtml(bookingState.dayBlockedMessage)+'</p>':"";
  box.innerHTML=reason+list.map(slot=>{
    const time=escapePlaceHtml(slot.time);
    const best=slot.available&&bookingState.preferred&&slot.time===bookingState.preferred;
    const warn=slot.available&&!best&&bookingState.discouraged&&slot.time===bookingState.discouraged;
    const mark=slot.available?(best?'<small class="slot-best">'+bx("أفضل وقت","Best time")+'</small>':(warn?'<small class="slot-warn">'+bx("غير منصوح به","Not recommended")+'</small>':"")):'<small class="slot-taken-label">'+bx(slot.elsewhere?'المصور محجوز':'محجوز',slot.elsewhere?'Photographer booked':'Booked')+'</small>';
    return '<button type="button" class="booking-slot'+(slot.available?"":" taken")+'" data-slot="'+time+'"'+(slot.available?"":' disabled aria-disabled="true"')+'><span>'+escapePlaceHtml(bookingTimeLabel(slot.time))+'</span>'+mark+'</button>';
  }).join("");
  box.querySelectorAll(".booking-slot").forEach(button=>{
    if(button.disabled)return;
    button.addEventListener("click",()=>{
      box.querySelectorAll(".booking-slot").forEach(node=>node.classList.remove("selected"));
      button.classList.add("selected");
      bookingState.slot=button.dataset.slot;
      if(window.amakenTrack)window.amakenTrack("book_slot",bookingState.sessionId||bookingState.placeId||"");
      const input=root.querySelector("#bkTime");
      if(input){input.value=button.dataset.slot;input.classList.remove("field-invalid");}
      box.classList.remove("field-invalid");
      const error=root.querySelector("#bookingError");
      if(error)error.hidden=true;
      bookingSyncSubmit(root);
    });
  });
  bookingSyncSubmit(root);
}
function bookingMarkMine(root,time){
  const box=root.querySelector("#bookingSlots");
  if(!box)return;
  box.querySelectorAll(".booking-slot").forEach(node=>{
    if(node.dataset.slot!==time)return;
    node.classList.add("taken","selected");
    node.disabled=true;
    if(!node.querySelector("small")){const small=document.createElement("small");small.textContent="محجوز باسمك";node.appendChild(small);}
  });
}
/* أقرب مواعيد فاضية على صفحة الجلسة: بنقرا من نفس مصدر الحجز، أول ٣ مواعيد في أسبوعين. */
function cairoIsoDate(offsetDays){
 const base=new Date(Date.now()+offsetDays*86400000);
 try{
  const parts=new Intl.DateTimeFormat("en-CA",{timeZone:"Africa/Cairo",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(base);
  const get=t=>parts.find(p=>p.type===t).value;
  return get("year")+"-"+get("month")+"-"+get("day");
 }catch{return base.toISOString().slice(0,10);}
}
function cairoDayLabel(iso){
 try{
  const [y,m,d]=iso.split("-").map(Number);
  return new Intl.DateTimeFormat("ar-EG",{weekday:"long",day:"numeric",month:"long"}).format(new Date(Date.UTC(y,m-1,d,12)));
 }catch{return iso;}
}
async function loadSessionSlots(section){
 const id=section.dataset.session;
 if(!id)return;
 try{
  const chips=[];
  // طلب واحد بيرجّع أول المواعيد الفاضية في الأسبوعين، وبيخدم الفورم كمان.
  try{
   const data=await sessionWindow(id);
   if(data&&data.blocking===false)return;
   if(data&&Array.isArray(data.days)){
    for(const day of data.days){
     if(chips.length>=3)break;
     if(day&&day.date&&day.time)chips.push({date:day.date,time:day.time});
    }
   }
  }catch{}
  const box=section.querySelector("#sessionSlotChips");
  if(!box)return;
  if(!chips.length){
   box.innerHTML='<p class="muted">مفيش مواعيد فاضية في الأسبوعين اللي جايين.</p>';
   section.hidden=false;
   return;
  }
  /* شريحة زي الرئيسية: اليوم والتاريخ كامل فوق، والساعة تحت. */
  const shortSlot=c=>{
   const d=new Date(c.date+"T12:00:00");
   if(Number.isNaN(d.getTime()))return {day:c.date,time:c.time};
   const wd=bookingWeekdays[d.getDay()];
   const mon=bookingMonthNames[d.getMonth()];
   const [hh,mm]=String(c.time).split(":").map(Number);
   const h12=hh%12||12;
   const arNum=t=>String(t).replace(/[0-9]/g,d=>"٠١٢٣٤٥٦٧٨٩"[+d]);
   return {day:wd+" "+arDigits(d.getDate())+" "+mon,time:"الساعة "+arNum(bookingTimeLabel(c.time))};
  };
  box.className="next-slots-row";
  box.innerHTML=chips.map(c=>{const v=shortSlot(c);return '<button type="button" class="next-slot-chip" data-book-session="'+escapePlaceHtml(id)+'" data-slot-date="'+c.date+'" data-slot-time="'+c.time+'" aria-label="'+escapePlaceHtml(cairoDayLabel(c.date)+" "+bookingTimeLabel(c.time))+'"><b>'+escapePlaceHtml(v.day)+'</b><span>'+escapePlaceHtml(v.time)+'</span></button>';}).join("");
  section.hidden=false;
 }catch{}
}
function bookingPreselectSlot(date,time){
 const [y,m,d]=String(date||"").split("-");
 if(!y||!m||!d)return;
 let tries=0;
 const wait=()=>{
  const modal=document.querySelector("#bookingModal");
  const day=modal&&modal.querySelector("#bkDay");
  if(!modal||modal.hidden||!day||!day.dataset.ready){
   if(tries++<40)return setTimeout(wait,150);
   return;
  }
  day.value=String(Number(d));
  modal.querySelector("#bkMonth").value=String(Number(m));
  modal.querySelector("#bkYear").value=String(y);
  bookingState.suppressSlots=true;
  ["#bkDay","#bkMonth","#bkYear"].forEach(sel=>{const el=modal.querySelector(sel);if(el)el.dispatchEvent(new Event("change",{bubbles:true}));});
  bookingState.suppressSlots=false;
  bookingLoadSlots(modal);
  const pick=()=>{
   const chip=modal.querySelector('.booking-slot[data-slot="'+time+'"]');
   if(chip&&!chip.disabled){chip.click();return;}
   if(tries++<60)return setTimeout(pick,200);
  };
  setTimeout(pick,700);
 };
 setTimeout(wait,150);
}

async function bookingLoadSlots(modal){
  const box=modal.querySelector("#bookingSlots");
  if(!box||!bookingState.slotsMode||!bookingState.sessionId)return;
  const date=bookingChosenIsoDate(modal);
  if(!date){box.innerHTML='<p class="booking-slots-hint">اختار التاريخ الأول عشان نشوف المواعيد المتاحة.</p>';return;}
  /* طلب واحد لليوم: لو نفس اليوم بيتطلب وهو في الطريق، بنستنى نفس الطلب بدل ما نكرره. */
  const reqKey=bookingState.sessionId+"|"+date;
  if(bookingState.slotsInFlight===reqKey)return;
  bookingState.slotsInFlight=reqKey;
  box.innerHTML='<p class="booking-slots-hint">بنجيب المواعيد المتاحة…</p>';
  try{
    const response=await fetch("/api/bookings/availability?session="+encodeURIComponent(bookingState.sessionId)+"&date="+encodeURIComponent(date));
    const data=await response.json().catch(()=>null);
    if(data&&data.blocking===false){bookingState.slotsMode=false;bookingSetSlotsMode(modal,false);return;}
    if(!response.ok||!data){box.innerHTML='<p class="booking-slots-hint">تعذر قراءة المواعيد. جرّب تاني.</p>';return;}
    bookingState.dayBlockedMessage=(data&&data.dayBlocked&&data.message)||"";
    if(data.message&&(!data.slots||!data.slots.length)){box.innerHTML='<p class="booking-slots-hint">'+escapePlaceHtml(data.message)+'</p>';return;}
    if(data&&data.duration)bookingState.duration=Number(data.duration)||0;
    renderBookingSummary(modal);
    bookingState.preferred=(data&&data.preferred)||"";
    bookingState.discouraged=(data&&data.discouraged)||"";
    bookingApplySlots(modal,data.slots);
  }catch{
    box.innerHTML='<p class="booking-slots-hint">تعذر قراءة المواعيد المتاحة. جرّب تاني.</p>';
  }finally{
    if(bookingState.slotsInFlight===reqKey)bookingState.slotsInFlight=null;
  }
}
async function bookingDetectSlots(modal){
  if(!bookingState.sessionId)return;
  try{
    const data=await sessionWindow(bookingState.sessionId);
    if(!data||!data.blocking)return;
    if(data.duration)bookingState.duration=Number(data.duration)||0;
    renderBookingSummary(modal);
    bookingState.slotsMode=true;

    bookingSetSlotsMode(modal,true);
    bookingSyncSubmit(modal);
    bookingCalendarStart(modal);
    bookingCalendarLoad(modal,bookingState.calMonth||bookingMonthKey(new Date()),bookingState.selectedDate||"");
    const hint=modal.querySelector(".booking-intro");
    if(hint)hint.textContent="اختار اليوم والميعاد، وبعدها اسمك ورقمك.";
    bookingLoadSlots(modal);
  }catch{}
}
function bookingModalEl(){
  let modal=document.querySelector("#bookingModal");
  if(modal)return modal;
  modal=document.createElement("div");
  modal.className="booking-modal";
  modal.id="bookingModal";
  modal.hidden=true;
  modal.setAttribute("aria-hidden","true");
  modal.innerHTML=`<form class="booking-box booking-box-wide" id="bookingForm"${BOOKING_EN?' dir="ltr" lang="en"':''} novalidate>
<button type="button" class="close-modal" aria-label="إغلاق">×</button>
<p class="eyebrow">${bx("احجز جلستك","BOOK A SESSION")}</p>
<h2>${bx("حجز موعد","Book a session")}</h2>
<p class="booking-intro">اختار اليوم والميعاد، وبعدها اسمك ورقمك.</p>
<p class="booking-hold">${bx("الميعاد بيتحفظ باسمك ٢٤ ساعة، ولو التأكيد ما تمش بيرجع للناس.","Your slot is held for 24 hours, then it goes back to others.")}</p>
<div class="booking-done" id="bookingDone" hidden></div>
<p class="booking-summary" id="bookingSummary" hidden></p>
<div class="booking-grid">
<label class="booking-date-field bk-s1"><span class="bk-lbl">${bx("تاريخ المناسبة","Date")}</span><span class="booking-date"><select id="bkDay" name="day" required aria-label="${bx("اليوم","Day")}"></select><select id="bkMonth" name="month" required aria-label="${bx("الشهر","Month")}"></select><select id="bkYear" name="year" required aria-label="${bx("السنة","Year")}"></select></span><div class="booking-calendar" id="bookingCalendar" hidden></div></label>
<label class="booking-time wide bk-s1"><span class="bk-lbl">${bx("الوقت","Time")}</span><span class="booking-slots" id="bookingSlots" hidden></span><input id="bkTime" name="time" type="time" required></label>
<div class="booking-packages bk-s2" id="bookingPackages" role="radiogroup" aria-label="${bx("الباقة","Package")}"></div>
<label class="bk-s2">${bx("الاسم","Name")}<input id="bkName" name="name" required autocomplete="name" placeholder="${bx("اسمك بالكامل","Your full name")}"></label>
<label class="bk-s2">${bx("رقم الموبايل","Phone")}<input id="bkPhone" name="phone" type="tel" inputmode="tel" required placeholder="${bx("رقم للتواصل","Your phone number")}"></label>
<label class="booking-extra bk-s2">${bx("عدد الأفراد الإضافيين","Extra guests")}<input id="bkExtra" name="extra" type="number" min="0" step="1" value="0" inputmode="numeric"></label>
<p class="booking-addnote bk-s2"><button type="button" id="bookingAddNote">${bx("+ إضافة ملاحظة","+ Add a note")}</button></p>
<label class="wide bk-s2" id="bookingNotesField" hidden>${bx("ملاحظات (اختياري)","Notes (optional)")}<input id="bkNotes" name="notes" placeholder="${bx("أي تفاصيل تحب تضيفها","Anything we should know")}"></label>
</div>
<p class="booking-error" id="bookingError" hidden>${bx("راجع الاسم ورقم الموبايل والتاريخ والوقت والباقة.","Please check the name, phone, date, time and package.")}</p>

<div class="tile-row booking-submit-row"><button class="tile tile-primary booking-submit" type="submit"><span class="tile-ico">${TILE.calendar}<span class="tile-lbl">${bx("ابعت الطلب","Send request")}</span></span></button></div>
</form>`;
  document.body.appendChild(modal);
  /* زرار «إضافة ملاحظة»: الحقل مخفي لحد ما الزائر يطلبه، فما بيطوّلش الفورم على الفاضي. */
  (function addNoteToggle(){
    const btn=modal.querySelector("#bookingAddNote");
    const field=modal.querySelector("#bookingNotesField");
    if(!btn||!field)return;
    btn.addEventListener("click",()=>{
      field.hidden=false;
      btn.hidden=true;
      const input=field.querySelector("input");
      if(input)input.focus();
    });
  })();

  const close=event=>{
    if(event){event.preventDefault();event.stopPropagation();}
    modal.classList.remove("open");
    modal.hidden=true;
    modal.setAttribute("aria-hidden","true");
    document.body.classList.remove("booking-open");
  };
  modal.querySelector(".close-modal").addEventListener("click",close);
  let backdropPointerStarted=false;
  modal.addEventListener("pointerdown",e=>{backdropPointerStarted=e.target===modal;},true);
  modal.addEventListener("click",e=>{
    const dismiss=e.target===modal&&backdropPointerStarted;
    backdropPointerStarted=false;
    if(dismiss)close(e);
  });
  modal.querySelector("form").addEventListener("click",e=>e.stopPropagation());
  modal.querySelectorAll("input,select").forEach(input=>{
    input.addEventListener("pointerdown",()=>{backdropPointerStarted=false;},true);
    input.addEventListener("click",e=>e.stopPropagation());
    input.addEventListener("input",()=>input.classList.remove("field-invalid"));
    input.addEventListener("change",()=>input.classList.remove("field-invalid"));
  });
  document.addEventListener("keydown",e=>{
    if(e.key==="Escape"&&modal.classList.contains("open"))close(e);
  });
  ["#bkDay","#bkMonth","#bkYear"].forEach(selector=>{
    const field=modal.querySelector(selector);
    if(!field)return;
    field.addEventListener("change",()=>{
      if(bookingState.suppressSlots)return;
      bookingState.slot=null;
      const input=modal.querySelector("#bkTime");
      if(input)input.value="";
      bookingLoadSlots(modal);
    });
  });
  ["#bkDay","#bkMonth","#bkYear"].forEach(selector=>{
    const field=modal.querySelector(selector);
    if(field)field.addEventListener("change",()=>renderBookingSunset(modal));
  });
  modal.querySelector("#bookingForm").addEventListener("submit",async e=>{
    e.preventDefault();
    const form=e.currentTarget;
    const f=new FormData(form);
    const name=String(f.get("name")||"").trim();
    const phone=bookingPhone(f.get("phone"));
    const day=String(f.get("day")||""),month=String(f.get("month")||""),year=String(f.get("year")||"");
    const chosenDate=(day&&month&&year)?new Date(Number(year),Number(month)-1,Number(day)):null;
    const dateOk=Boolean(chosenDate)&&chosenDate.getDate()===Number(day)&&chosenDate.getMonth()===Number(month)-1&&chosenDate>=bookingToday();
    const dateLabel=dateOk?String(day).padStart(2,"0")+"/"+String(month).padStart(2,"0")+"/"+year+" ("+bookingWeekdays[chosenDate.getDay()]+")":"";
    const isoDate=dateOk?bookingIsoDate(day,month,year):"";
    const time=String(f.get("time")||"");
    const packagePrice=String(f.get("package")||"");
    const chosen=bookingState.packages.find(pk=>String(pk.price)===packagePrice);
    const error=form.querySelector("#bookingError");
    const fail=(el,message)=>{
      if(error){error.textContent=message;error.hidden=false;}
      form.querySelectorAll(".field-invalid").forEach(node=>node.classList.remove("field-invalid"));
      if(el){el.classList.add("field-invalid");el.focus({preventScroll:true});}
      if(error)error.scrollIntoView({block:"center",behavior:"smooth"});
    };
    /* كل محاولة تأكيد بتتسجل بسببها: ok لو المشي عدّى، أو اسم الحقل اللي وقف عنده. */
    const trackTry=reason=>{if(window.amakenTrack)window.amakenTrack("book_try",(bookingState.sessionId||bookingState.placeId||"")+"-"+reason);};
    if(name.length<3){trackTry("name");return fail(form.querySelector("#bkName"),bx("اكتب اسمك بالكامل.","Please write your full name."));}
    if(!/^01[0-9]{9}$/.test(phone)){trackTry("phone");return fail(form.querySelector("#bkPhone"),bx("رقم الموبايل لازم يبدأ بـ 01 ويكون 11 رقم.","The phone number must be 11 digits and start with 01."));}
    if(!dateOk){trackTry("date");return fail(form.querySelector("#bkDay"),bx("اختار تاريخ المناسبة، من النهارده وطالع.","Choose the session date, today or later."));}
    if(!time){trackTry("time");return fail(bookingState.slotsMode?form.querySelector("#bookingSlots"):form.querySelector("#bkTime"),bookingState.slotsMode?"اختار ميعاد من المواعيد المتاحة.":"اختار وقت المناسبة.");}
    if(bookingState.packages.length&&!chosen){trackTry("package");return fail(form.querySelector("#bookingPackages"),bx("اختار الباقة الأول.","Choose a package first."));}
    if(error)error.hidden=true;
    const lines=[bx("طلب حجز موعد — Amaken","Booking request — Amaken")];
    if(bookingState.place)lines.push(bx("المكان: ","Place: ")+bookingState.place);
    if(bookingState.session&&bookingState.session!==bookingState.place)lines.push(bx("الجلسة: ","Session: ")+bookingState.session);
    if(chosen)lines.push(bx("الباقة: ","Package: ")+chosen.name+" — "+chosen.price+bx(" جنيه"," EGP"));
    if(bookingState.offer&&!chosen)lines.push("الباقة: "+bookingState.offer.name+" — "+bookingState.offer.price+" جنيه (السعر الإجمالي)");
    lines.push(bx("الاسم: ","Name: ")+name,bx("الموبايل: ","Phone: ")+phone,bx("تاريخ المناسبة: ","Date: ")+dateLabel,bx("الوقت: ","Time: ")+bookingTimeLabel(time));
    const extra=String(f.get("extra")||"").trim();
    if(extra&&extra!=="0")lines.push(bx("عدد الأفراد الإضافيين: ","Extra guests: ")+extra);
    const notes=String(f.get("notes")||"").trim();
    if(notes)lines.push(bx("ملاحظات: ","Notes: ")+notes);
    const note=form.querySelector(".booking-note");
    const submitButton=form.querySelector(".booking-submit");
    /* واتساب المصور أو المكان بيفتح من نفس دوسة الزائر، قبل أي انتظار، لكل الفورمات.
       الحفظ والقفل بيحصلوا بعده في الخلفية، والإيميل لصاحب المكان مشروط بحاجة منهم. */
    const waPhone=String(bookingState.phone||"").replace(/[^0-9]/g,"");
    if(bookingState.slotsMode&&!bookingState.slot)return fail(form.querySelector("#bookingSlots"),"اختار ميعاد من المواعيد المتاحة.");
    const refId=(bookingState.slotsMode?"bk-":"rq-")+Array.from(crypto.getRandomValues(new Uint8Array(12)),b=>b.toString(16).padStart(2,"0")).join("");
    lines.push((bookingState.slotsMode?bx("رقم الحجز: ","Booking number: "):bx("رقم الطلب: ","Request number: "))+refId);
    const waHref=/^20[0-9]{10}$/.test(waPhone)?waLink(waPhone,lines.join("\n")):"";
    /* نافذة جديدة جوه الدوسة. لو المتصفح رفضها، في الفورم اللي مش محتاج رد من السيرفر
       بننتقل بنفسنا (نفس الدوسة) عشان التطبيق يفتح برضه. في فورم المواعيد بنسيب
       الصفحة مكانها عشان الزائر يشوف نتيجة الحجز، والزرار في شاشة التأكيد هو البديل. */
    /* فورم المواعيد: نافذة جديدة جوه الدوسة والصفحة تفضل مكانها عشان تبان النتيجة.
       فورم الطلب: نفس الحفظ بيتبعت keepalive وبعدها بننتقل بنفسنا على الموبايل
       (المتصفح بيمنع مخطط whatsapp من نافذة جديدة)، وعلى الكمبيوتر نافذة wa.me. */
    const openWhatsApp=()=>{
      if(!waHref)return;
      if(waIsMobile){try{location.href=waHref;return;}catch{}}
      try{window.open(waHref,"_blank");}catch{}
    };
    if(bookingState.slotsMode&&waIsMobile&&waHref){
      /* نفس طريقة فورم الطلب على الموبايل: الحجز بيتبعت keepalive، والانتقال لواتساب
         بيحصل جوه الدوسة، والنتيجة بتظهر لما الزائر يرجع للصفحة. */
      if(error)error.hidden=true;
      try{
        sessionStorage.setItem("amakenPendingBooking",JSON.stringify({id:refId,session:bookingState.sessionId,place:bookingState.place||"",date:dateLabel,time:time?bookingTimeLabel(time):""}));
      }catch{}
      try{
        fetch("/api/bookings",{method:"POST",credentials:"same-origin",keepalive:true,headers:{"content-type":"application/json"},body:JSON.stringify({
          id:refId,session:bookingState.sessionId,date:isoDate,time:bookingState.slot,name:name,phone:phone,
          place:bookingState.place||"",
          package:chosen?(chosen.name+" — "+chosen.price):(bookingState.offer?(bookingState.offer.name+" — "+bookingState.offer.price):""),
          packageName:chosen?chosen.name:(bookingState.offer?bookingState.offer.name:""),
          sessionLabel:bookingState.session||"",extra:extra&&extra!=="0"?extra:"",notes:notes
        })}).catch(()=>{});
      }catch{}
      openWhatsApp();
      return;
    }
    if(bookingState.slotsMode)openWhatsApp();
    if(!bookingState.slotsMode){
      if(error)error.hidden=true;
      const payload={
        id:refId,
        kind:bookingState.requestKind,
        name:name,
        phone:phone,
        placeId:bookingState.placeId||"",
        placeLabel:bookingState.place||"",
        sessionId:bookingState.sessionId||"",
        sessionLabel:bookingState.session||"",
        photographer:bookingState.photographer||"",
        day:dateOk?dateLabel:"",
        timeLabel:time?bookingTimeLabel(time):"",
        package:chosen?(chosen.name+" — "+chosen.price):(bookingState.offer?(bookingState.offer.name+" — "+bookingState.offer.price):""),
        extra:extra&&extra!=="0"?extra:"",
        notes:notes
      };
      /* keepalive عشان الطلب يكمّل حتى لو الزائر ساب الصفحة لواتساب. */
      try{
        fetch("/api/requests",{method:"POST",credentials:"same-origin",keepalive:true,headers:{"content-type":"application/json"},body:JSON.stringify(payload)}).catch(()=>{});
      }catch{}
      bookingShowDone(modal,{
        title:bx("وصلنا طلبك","We have your request"),
        note:bx("الطلب اتسجل، والتفاصيل بتروح ","Your request is saved and the details go to ")+bookingWhoTo()+bx(" على واتساب. رقم الطلب: "," on WhatsApp. Request number: ")+escapePlaceHtml(refId)+bx("<br>لو واتساب مافتحش، اضغط الزرار ده وابعت نفس التفاصيل.","<br>If WhatsApp did not open, tap the button below and send the same details."),
        wa:{phone:waPhone,text:lines.join("\n")}
      });
      openWhatsApp();
      return;
    }
    // الميعاد بيتقفل على السيرفر الأول. لو اتحجز في نفس اللحظة، مفيش طلب بيتسجل.
    if(!bookingState.slot)return fail(form.querySelector("#bookingSlots"),"اختار ميعاد من المواعيد المتاحة.");
    if(submitButton)submitButton.disabled=true;
    try{
      const response=await fetch("/api/bookings",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({
        id:refId,
        session:bookingState.sessionId,
        date:isoDate,
        time:bookingState.slot,
        name:name,
        phone:phone,
        place:bookingState.place||"",
        package:chosen?(chosen.name+" — "+chosen.price):(bookingState.offer?(bookingState.offer.name+" — "+bookingState.offer.price):""),
        packageName:chosen?chosen.name:(bookingState.offer?bookingState.offer.name:""),
        notes:notes
      })});
      const data=await response.json().catch(()=>({}));
      if(response.status===409){
        const taken=bookingState.slot;
        bookingState.slot=null;
        const input=form.querySelector("#bkTime");
        if(input)input.value="";
        bookingApplySlots(form,data.slots);
        bookingSyncSubmit(form);
        return fail(form.querySelector("#bookingSlots"),"الميعاد ده اتحجز للتو. اختار ميعاد تاني من المتاح. لو اتفتح واتساب، اتجاهل الرسالة — الميعاد ده مش ليك.");
      }
      if(!response.ok){
        /* سبب رفض السيرفر (ميعاد محجوز، مصور مشغول، قاعدة ٢٤ ساعة…) بيتسجل بالكود. */
        const code=response.status===409?(data.code==="photographer_elsewhere"?"elsewhere":"taken"):(data.code==="too_soon"?"too_soon":"srv"+response.status);
        if(window.amakenTrack)window.amakenTrack("book_try",(bookingState.sessionId||bookingState.placeId||"")+"-"+code);
        return fail(null,data.error||"تعذر تأكيد الميعاد. جرّب تاني.");
      }
      if(window.amakenTrack)window.amakenTrack("book_try",(bookingState.sessionId||bookingState.placeId||"")+"-saved");
      const mineUrl=location.origin+"/booking/?id="+data.booking.id;
      lines.push("رقم الحجز: "+data.booking.id,"الميعاد محفوظ لحد ما يتأكد العربون","متابعة الحجز أو إلغائه من هنا: "+mineUrl);
      bookingShowDone(modal,{
        title:"تم حجز الميعاد باسمك",
        note:(bookingState.payNote?escapePlaceHtml(bookingState.payNote):"الميعاد محفوظ باسمك ٢٤ ساعة (حجز مبدئي)، وهنكلمك على رقمك لتأكيد العربون.")+"<br>التفاصيل بتروح "+bookingWhoTo()+" على واتساب."+"<br>رقم الحجز: "+escapePlaceHtml(String(data.booking.id))+"<br>لو واتساب مافتحش، اضغط الزرار ده وابعت نفس التفاصيل.",
        wa:{phone:bookingState.phone,text:lines.join("\n")},
        manageUrl:mineUrl
      });
      bookingMarkMine(form,data.booking.time);
      bookingState.slot=null;
      bookingSyncSubmit(form);
      const input=form.querySelector("#bkTime");
      if(input)input.value="";
      return;
    }catch{
      return fail(null,"تعذر الاتصال. جرّب تاني.");
    }finally{
      if(submitButton)submitButton.disabled=false;
    }
  });
  return modal;
}
/* ملخص الجلسة فوق الفورم: المدة والسعر وإيه اللي جواها، كله من بيانات الجلسة نفسها. */
function bookingDurationLabel(minutes){
 const m=Number(minutes)||0;
 if(!m)return "";
 if(m===30)return "نص ساعة";
 if(m===90)return "ساعة ونص";
 if(m%60===0){const h=m/60;return h===1?"ساعة":h===2?"ساعتين":h+" ساعات";}
 const h=Math.floor(m/60),rest=m%60;
 return (h?h+" ساعة و":"")+rest+" دقيقة";
}
function renderBookingSummary(modal){
 const box=modal&&modal.querySelector("#bookingSummary");
 if(!box)return;
 /* في وضع المواعيد السعر ظاهر في الشريط الثابت، فملخص السعر جوه الفورم تكرار بيطوّل الصفحة. */
 if(bookingState.slotsMode){box.hidden=true;box.innerHTML="";return;}
 const packages=bookingState.packages||[];
 const chosen=packages.find(pk=>String(pk.price)===String(bookingState.preselected))||packages[0]||null;
 const offer=bookingState.offer||null;
 const price=chosen?chosen.price:(offer?offer.price:"");
 const includes=((chosen&&chosen.features)||(offer&&offer.includes)||[]).slice(0,2);
 const parts=[];
 /* الباقة نفسها بتحمل المدة في اسمها («باقة الساعة» / «باقة الساعتين»)، فبنكتب اسمها
    بدل ما نكتب مدة الميعاد ونعمل تناقض مع الباقة اللي الزائر شايفها تحتها. */
 if(chosen&&chosen.name)parts.push(escapePlaceHtml(chosen.name));
 else{const duration=bookingDurationLabel(bookingState.duration);if(duration)parts.push("جلسة "+duration);}
 if(price)parts.push(escapePlaceHtml(String(price))+" "+bx("جنيه","EGP"));
 if(includes.length)parts.push(bx("جواها: ","Includes: ")+includes.map(item=>escapePlaceHtml(item)).join(" · "));
 if(!parts.length){box.hidden=true;box.innerHTML="";return;}
 box.innerHTML='<b>'+bx("ملخص الجلسة","Session summary")+'</b><span>'+parts.join(" · ")+'</span>';
 box.hidden=false;
}
/* الشريط الثابت بياخد سعر الباقة المختارة — مستمع واحد على المستند،
   عشان يشتغل مع أي نسخة من الفورم (بعض الصفحات بتعمل أكتر من نسخة). */
document.addEventListener("change",event=>{
  const radio=event.target;
  if(!radio||radio.name!=="package")return;
  if(!radio.checked)return;
  bookingState.preselected=radio.value;
  const chosen=(bookingState.packages||[]).find(pk=>String(pk.price)===String(radio.value));
  if(!chosen)return;
  const note=chosen.note?chosen.note:"";
  document.querySelectorAll(".s2-bar-price").forEach(bar=>{
    bar.innerHTML='<b>'+escapePlaceHtml(chosen.price)+'</b><span>'+bx("جنيه","EGP")+'</span>'+(note?'<i>'+escapePlaceHtml(note)+'</i>':'');
  });
},true);
/* بعض المتصفحات بتغيّر اختيار الباقة من غير ما تطلق change (الراديو مخفي)،
   فبنمسك الضغطة على الصف نفسه ونحدّث الشريط من هنا. */
document.addEventListener("click",event=>{
  const label=event.target&&event.target.closest?event.target.closest(".booking-package"):null;
  if(!label)return;
  const radio=label.querySelector('input[name="package"]');
  if(!radio)return;
  radio.checked=true;
  bookingState.preselected=radio.value;
  const chosen=(bookingState.packages||[]).find(pk=>String(pk.price)===String(radio.value));
  if(!chosen)return;
  const note=chosen.note?chosen.note:"";
  document.querySelectorAll(".s2-bar-price").forEach(bar=>{
    bar.innerHTML='<b>'+escapePlaceHtml(chosen.price)+'</b><span>'+bx("جنيه","EGP")+'</span>'+(note?'<i>'+escapePlaceHtml(note)+'</i>':'');
  });
  document.querySelectorAll(".booking-package").forEach(el=>el.classList.toggle("selected",el===label));
},true);
function renderBookingPackages(){
  const box=document.querySelector("#bookingPackages");
  if(!box)return;
  const packages=bookingState.packages||[];
  /* السعر ظاهر في الشريط الثابت طول الوقت، فما نكررش بلوك سعر جوه الفورم.
     لو المكان فيه أكتر من باقة، بنسيب اختيار الباقة بس (سطر لكل باقة) — من غير تكرار السعر الكبير. */
  if(packages.length<2){box.hidden=true;box.innerHTML="";return;}
  box.hidden=false;
  box.innerHTML=packages.map(pk=>{
    const selected=String(bookingState.preselected)===String(pk.price);
    return '<label class="booking-package'+(selected?" selected":"")+'"><input type="radio" name="package" value="'+escapePlaceHtml(pk.price)+'"'+(selected?" checked":"")+'><span class="booking-package-name">'+escapePlaceHtml(pk.name)+'</span><span class="booking-package-price">'+escapePlaceHtml(pk.price)+' <small>'+bx("جنيه","EGP")+'</small></span>'+(pkgNoteText(pk.note)?'<span class="booking-package-note">'+escapePlaceHtml(pkgNoteText(pk.note))+'</span>':'')+'</label>';
  }).join("");
  box.querySelectorAll('input[name="package"]').forEach(radio=>{
    radio.addEventListener("change",()=>{
      box.querySelectorAll(".booking-package").forEach(label=>label.classList.toggle("selected",label.querySelector("input").checked));
      if(radio.checked)bookingState.preselected=radio.value;
      renderBookingSummary(document.querySelector("#bookingModal"));
      /* الشريط الثابت بيعرض سعر الباقة المختارة، مش «من كذا» بس. */
      const chosen=(bookingState.packages||[]).find(pk=>String(pk.price)===String(bookingState.preselected));
      if(chosen){
        const note=chosen.note?chosen.note:"";
        document.querySelectorAll(".s2-bar-price").forEach(bar=>{
          bar.innerHTML='<b>'+escapePlaceHtml(chosen.price)+'</b><span>'+bx("جنيه","EGP")+'</span>'+(note?'<i>'+escapePlaceHtml(note)+'</i>':'');
        });
      }
    });
  });
}
function openBooking(config){
  const modal=bookingModalEl();
  const formEl=modal.querySelector("#bookingForm");
  const doneEl=modal.querySelector("#bookingDone");
  if(formEl)formEl.classList.remove("booking-success");
  if(doneEl){doneEl.hidden=true;doneEl.innerHTML="";}
  const packages=(config&&config.packages)||[];
  /* أول خطوة في القمع: الفورم اتفتح. */
  if(window.amakenTrack)window.amakenTrack("book_open",(config&&(config.sessionId||config.placeId))||"");
  bookingState.place=(config&&config.place)||null;
  bookingState.session=(config&&config.session)||null;
  bookingState.sessionId=(config&&config.sessionId)||null;
  bookingState.duration=0;
  bookingState.slot=null;
  bookingState.selectedDate="";
  bookingState.slotsMode=false;
  bookingState.packages=packages;
  bookingState.phone=bookingDigits(config&&config.phone);
  bookingState.offer=(config&&config.offer)||null;
  bookingState.payNote=(config&&config.payNote)||null;
  bookingState.coords=(config&&config.coords)||null;
  bookingState.requestKind=(config&&config.requestKind)||"session";
  bookingState.placeId=(config&&config.placeId)||null;
  bookingState.photographer=(config&&config.photographer)||null;
  /* عدد الأفراد الإضافيين مالوش لازمة غير في الأماكن اللي بتزوّد سعر للفرد (بورتو) */
  const extraField=modal.querySelector("#bkExtra");
  if(extraField){
    const extraWrap=extraField.closest("label");
    const perPerson=Boolean(config&&config.perPersonExtra);
    if(extraWrap){extraWrap.style.display=perPerson?"":"none";if(!perPerson)extraField.value="0";}
  }
  const highlight=packages.find(pk=>pk.highlight);
  bookingState.preselected=(config&&config.packagePrice)||(highlight?highlight.price:(packages[0]?packages[0].price:null));
  /* باقة واحدة = السعر ظاهر في الشريط الثابت، فما نكررش بلوك السعر جوه الفورم. */
  const pkgBox=modal.querySelector("#bookingPackages");
  if(pkgBox)pkgBox.hidden=packages.length<2;
  renderBookingPackages();
  renderBookingSummary(modal);
  bookingFillDateSelects(modal);
  renderBookingSunset(modal);
  /* التقويم ظاهر من أول لحظة، وبيعرض أول شهر فيه مواعيد فعلية. */
  bookingCalendarStart(modal);
  bookingCalendarLoad(modal,bookingState.calMonth||bookingMonthKey(new Date()),bookingState.selectedDate||"");
  const error=modal.querySelector("#bookingError");
  if(error)error.hidden=true;
  const note=modal.querySelector(".booking-note");
  if(note)note.textContent=(config&&config.payNote)||bx("مفيش دفع على الموقع. الميعاد محفوظ باسمك، والتفاصيل بتوصل "+bookingWhoTo()+" على واتساب، وهو بيكلمك على الرقم اللي كتبته.","No payment on the site. The slot is held in your name, your details go to the photographer, and he will contact you on the number you wrote.");
  const intro=modal.querySelector(".booking-intro");
  if(intro){
    const offer=bookingState.offer;
    intro.textContent=BOOKING_EN
      ?(config&&config.packages&&config.packages.length?"Pick a package and send your details. Your slot is held in your name, your details go to the photographer, and he will contact you on the number you wrote.":offer?(offer.name+" — "+offer.price+" EGP in total, nothing else to pay. Send your details and your slot is held in your name."):"Send your details. Your slot is held in your name, your details go to the photographer, and he will contact you on the number you wrote.")
      :((config&&config.packages&&config.packages.length)?("اختار الباقة واكتب بياناتك. الميعاد بيتحجز باسمك، والتفاصيل بتوصل "+bookingWhoTo()+" على واتساب، وهو بيكلمك على الرقم اللي كتبته."):offer?(offer.name+" — "+offer.price+" جنيه إجمالي، مفيش أي مبلغ تاني. اكتب بياناتك، والميعاد بيتحجز باسمك، والتفاصيل بتوصل "+bookingWhoTo()+" على واتساب."):("اكتب بياناتك. الميعاد بيتحجز باسمك، والتفاصيل بتوصل "+bookingWhoTo()+" على واتساب، وهو بيكلمك على الرقم اللي كتبته."));
  }
  modal.hidden=false;
  modal.setAttribute("aria-hidden","false");
  modal.classList.add("open");
  document.body.classList.add("booking-open");
  const nameInput=modal.querySelector("#bkName");
  if(nameInput&&!nameInput.value)nameInput.focus({preventScroll:true});
  const timeInput=modal.querySelector("#bkTime");
  if(timeInput)timeInput.value="";
  bookingSetSlotsMode(modal,false);
  const slotsBox=modal.querySelector("#bookingSlots");
  if(slotsBox)slotsBox.innerHTML="";
  bookingDetectSlots(modal);
}
/* إحداثيات المكان اللي بيتحجز فيه، وبعدها إحداثيات الجلسة لو المكان مالوش إحداثيات. */
function bookingCoordsFor(place,session){
  const ok=value=>Array.isArray(value)&&value.length===2&&value.every(Number.isFinite);
  if(place&&ok(place.coordinates))return place.coordinates;
  if(session&&ok(session.coordinates))return session.coordinates;
  return null;
}
function bookingConfigForPlace(id){
 const place=placeDirectory.find(p=>p.id===id);
 if(!place||!isPublishedPlace(place))return null;
 if(place.id==="porto-session")return {place:place.name,phone:place.phone||(place.booking&&place.booking.phone),packages:place.packages||[],perPersonExtra:true,coords:Array.isArray(place.coordinates)?place.coordinates:null,photographer:(sessions.filter(x=>x.placeId===place.id&&isLiveSession(x)).map(sessionPhotographer)[0])||null};
 const bookable=sessions.filter(s=>s.placeId===place.id&&isLiveSession(s)&&(s.id==="porto"||sessionBooking(s)));
 if(bookable.length!==1)return null;
 return bookingConfigForSession(bookable[0].id);
}
/* مسار «اتفق مع المصور»: جلسة من غير باقة. مفيش أرقام للمصورين في البيانات،
   فالطلب بيروح على واتساب الموقع (نفس رقم صفحتي «شارك بجلساتك» و«إضافة مكان»)
   وهو اللي بيرتّب مع المصور. الرقم عمره ما بيظهر على الصفحة. */
function bookingConfigForSessionAgree(id){
  const session=sessions.find(x=>x.id===id);
  if(!session||!isLiveSession(session))return null;
  const place=placeDirectory.find(p=>p.id===session.placeId);
  const phone=(session.booking&&session.booking.phone)||session.phone||legacyBookingPhone(session)||(place&&place.phone)||(place&&place.booking&&place.booking.phone)||"201065234640";
  const packages=(session.packages&&session.packages.length)?session.packages:((place&&place.packages)||[]);
  return {place:place?place.name:session.area,placeId:place?place.id:null,session:session.name,sessionId:session.id,phone:phone,packages:packages,offer:null,payNote:session.packagesNote||null,perPersonExtra:false,coords:bookingCoordsFor(place,session),requestKind:"session",photographer:sessionPhotographer(session)};
}
/* «اتفق مع المكان»: فورم طلب للمكان نفسه. مفيش رقم بيتفتح ولا واتساب —
   الطلب بيتسجل على الموقع وبيتبعت للمصور أو فريق المكان على واتساب. */
function requestConfigForPlace(id,phone){
 const place=placeDirectory.find(p=>p.id===id);
 if(!place||!isPublishedPlace(place))return null;
 return {place:publicCopy(placeDisplayName(place.name)),placeId:place.id,requestKind:"place",phone:phone||venuePhoneFor(place),packages:[],offer:null,payNote:null,perPersonExtra:false,coords:bookingCoordsFor(place,null)};
}
function bookingConfigForSession(id){
  const session=sessions.find(x=>x.id===id);
  if(!session||!isLiveSession(session))return null;
  if(session.id!=="porto"&&!sessionBooking(session)&&!legacyBookingPhone(session))return null;
  const place=placeDirectory.find(p=>p.id===session.placeId);
  const phone=(session.booking&&session.booking.phone)||session.phone||legacyBookingPhone(session)||(place&&place.phone);
  if(!phone)return null;
  const packages=(session.packages&&session.packages.length)?session.packages:((place&&place.packages)||[]);
  return {place:place?place.name:session.area,session:session.name,sessionId:session.id,phone:phone,packages:packages,offer:session.offer||null,payNote:(session.packagesNote)||(place&&place.payNote)||null,perPersonExtra:session.id==="porto"||/الفرد الإضافي/.test(String(session.packagesFoot||"")),coords:bookingCoordsFor(place,session),photographer:sessionPhotographer(session)};
}
document.addEventListener("click",e=>{
  const sticky=e.target.closest("[data-sticky-book]");
  if(sticky){e.preventDefault();const b=document.querySelector("#bookNow");if(b)b.click();return;}
  const placeButton=e.target.closest("[data-book-place]");
  if(placeButton){
    e.preventDefault();
    const config=bookingConfigForPlace(placeButton.dataset.bookPlace);
    if(config)openBooking(config);
    return;
  }
  const requestPlace=e.target.closest("[data-request-place]");
  if(requestPlace){
    e.preventDefault();
    const config=requestConfigForPlace(requestPlace.dataset.requestPlace,requestPlace.dataset.requestPhone);
    if(config)openBooking(config);
    return;
  }
  const sessionButton=e.target.closest("[data-book-session]");
  if(sessionButton){
    e.preventDefault();
    const agree=sessionButton.dataset.bookPlan==="agree";
    const config=agree?bookingConfigForSessionAgree(sessionButton.dataset.bookSession):bookingConfigForSession(sessionButton.dataset.bookSession);
    if(config)openBooking(config);
    if(sessionButton.dataset.slotDate)bookingPreselectSlot(sessionButton.dataset.slotDate,sessionButton.dataset.slotTime);
  }
});
document.addEventListener("click",e=>{
  if(e.target.closest("[data-sheet-close]")){e.preventDefault();closePlaceSheet();}
});
document.addEventListener("keydown",e=>{if(e.key==="Escape")closePlaceSheet();});

/* بعد ما الزائر يرجع من واتساب: بنقرأ نتيجة الحجز اللي اتبعت في الخلفية ونعرضها. */
(function resumePendingBooking(){
  let pending=null;
  try{pending=JSON.parse(sessionStorage.getItem("amakenPendingBooking")||"null");}catch{}
  if(!pending||!pending.id)return;
  try{sessionStorage.removeItem("amakenPendingBooking");}catch{}
  const openResult=(title,note,manageUrl,waText)=>{
    const modal=bookingModalEl();
    modal.hidden=false;modal.setAttribute("aria-hidden","false");
    modal.classList.add("open");document.body.classList.add("booking-open");
    bookingShowDone(modal,{title:title,note:note,manageUrl:manageUrl,wa:null});
  };
  let tries=0;
  const poll=async()=>{
    tries++;
    try{
      const response=await fetch("/api/bookings/mine?id="+encodeURIComponent(pending.id));
      if(response.ok){
        const data=await response.json().catch(()=>null);
        if(data&&data.booking){
          const b=data.booking;
          return openResult("تم حجز الميعاد باسمك","الميعاد محفوظ باسمك ٢٤ ساعة. لو العربون ما اتحولش خلال ٢٤ ساعة، الحجز بيتلغي لوحده والميعاد بيرجع للناس.<br>رقم الحجز: "+escapePlaceHtml(String(b.id||pending.id)),location.origin+"/booking/?id="+encodeURIComponent(b.id||pending.id));
        }
      }
      if(response.status===404&&tries>=6){
        return openResult("الميعاد ده اتحجز للتو","مقدرناش نحفظ الميعاد لأنه اتحجز في نفس اللحظة. افتح الجلسة واختار ميعاد تاني من المتاح.",location.origin+(pending.session?"/sessions/"+encodeURIComponent(pending.session)+"/":"/sessions/"));
      }
    }catch{}
    if(tries<12)return setTimeout(poll,1200);
    openResult("الميعاد ده اتحجز للتو","مقدرناش نحفظ الميعاد لأنه اتحجز في نفس اللحظة. افتح الجلسة واختار ميعاد تاني من المتاح.",location.origin+(pending.session?"/sessions/"+encodeURIComponent(pending.session)+"/":"/sessions/"));
  };
  setTimeout(poll,1200);
})();

/* واتساب الطلبات: الرقم بيتكتب هنا مرة واحدة، بصيغة دولية من غير + ومن غير صفر.
   فاضي = مفيش واتساب بيتفتح، والطلب بيتسجل في اللوحة عادي والرسالة بتقول كده. */
const SUBMIT_WHATSAPP="201065234640";
function submitWaLink(lines){
  if(!SUBMIT_WHATSAPP)return "";
  const text=lines.filter(Boolean).join("\n");
  return "https://wa.me/"+SUBMIT_WHATSAPP+"?text="+encodeURIComponent(text);
}

/* ─────────── شيت المشاركة: «اقترح تعديل» و«صاحب المكان؟» — نفس نمط شيت الخريطة ─────────── */
(function contributionSheet(){
  let lastTrigger=null;
  const ensure=()=>{
    let el=document.getElementById("contribSheet");
    if(el)return el;
    el=document.createElement("div");
    el.id="contribSheet";
    el.className="map-sheet contrib-sheet";
    el.setAttribute("role","dialog");
    el.setAttribute("aria-modal","true");
    el.setAttribute("aria-label","شارك معلومة عن المكان");
    el.innerHTML='<div class="map-sheet-backdrop" data-contrib-close></div>'+
      '<div class="map-sheet-card contrib-sheet-card">'+
      '<button type="button" class="map-sheet-close" data-contrib-close aria-label="إغلاق">×</button>'+
      '<div class="map-sheet-body contrib-sheet-body" id="contribSheetBody"></div></div>';
    document.body.appendChild(el);
    el.addEventListener("click",e=>{ if(e.target.closest("[data-contrib-close]")){ e.preventDefault(); close(); } });
    return el;
  };
  const close=()=>{
    const el=document.getElementById("contribSheet");
    if(!el)return;
    el.classList.remove("is-open");
    document.body.classList.remove("map-sheet-open");
    if(lastTrigger&&document.contains(lastTrigger))lastTrigger.focus();
  };
  const open=(mode,trigger)=>{
    const el=ensure();
    const body=el.querySelector("#contribSheetBody");
    lastTrigger=trigger||null;
    mountContribution(body,{
      path:location.pathname,
      title:document.title,
      sheet:true,
      initialOwner:mode==="owner",
      owner:true,
      placeName:(document.querySelector(".cv-copy h1")||{}).textContent||document.title
    });
    el.classList.add("is-open");
    document.body.classList.add("map-sheet-open");
    const first=el.querySelector(".contrib-sheet-body input,.contrib-sheet-body textarea");
    if(first&&first.focus)first.focus({preventScroll:true});
  };
  document.addEventListener("click",e=>{
    const btn=e.target.closest("[data-contrib-open]");
    if(!btn)return;
    e.preventDefault();
    open(btn.getAttribute("data-contrib-open")||"visitor",btn);
  });
  document.addEventListener("keydown",e=>{
    if(e.key!=="Escape")return;
    const el=document.getElementById("contribSheet");
    if(el&&el.classList.contains("is-open")){ e.preventDefault(); close(); }
  });
})();

/* ─────────── «عندك معلومة عن المكان؟»: صفحة مستقلة لمكان مش على الموقع ─────────── */
const suggestRoute=path.replace(/\/+$/,"");
if(suggestRoute==="/suggest"){
  setPageTitle("/suggest/","عندك معلومة عن المكان؟ | Amaken");
  document.querySelector("main").innerHTML='<section class="share-hero"><h1>عندك <em>معلومة عن المكان؟</em></h1><p>لو انت صاحب مكان أو مسؤول عنه، أو عندك معلومة عن مكان لسه مش على أماكن — اكتبها هنا. بنراجع كل حاجة قبل النشر، ومفيش حاجة بتتنشر لوحدها.</p></section><div id="suggestMount"></div>';
  mountContribution(document.querySelector("#suggestMount"),{path:"/suggest/",title:"عندك معلومة عن المكان؟",askPlace:true,noHeading:true,owner:false,lead:"اكتب اسم المكان وتفاصيل المعلومة أو التصحيح. لو المكان لسه مش على أماكن، بنراجعه ونضيفه لو مناسب."});
}






/* ─────────── «شارك بجلساتك»: submission form ─────────── */
const shareRoute=path.replace(/\/+$/,"");
if(shareRoute==="/share"){
  /* الطلبات بتروح لصاحب أماكن على الإيميل — مفيش رقم بيتفتح ولا واتساب. */
  /* الصفحة دي بتخدم حالتين: مشاركة جلسة، والانضمام لفريق أماكن (?join=1).
     نفس الصفحة ونفس الفورم — الحقول بتتغيّر بس. */
  /* الصفحة دي بتخدم حالتين: مشاركة جلسة، والانضمام لفريق أماكن (?join=1).
     نفس الصفحة ونفس الفورم — الحقول بتتغيّر بس. النصوص قصيرة عن قصد (٣١ ديسمبر). */
  const shareJoin=/[?&]join=1/.test(location.search)||location.hash==="#join";
  setPageTitle("/share/",(shareJoin?"انضم لفريق أماكن":"شارك بجلساتك")+" | Amaken");
  const shareHead=shareJoin
   ?'<section class="share-hero"><h1>انضم <em>لفريق أماكن</em></h1><p>ابعت شغلك، وإحنا نراجعه قبل النشر. الانضمام شراكة بينك وبين الفريق، والشروط بنتفق عليها مع بعض.</p></section>'
   :'<section class="share-hero"><h1>شارك <em>شغلك مع أماكن</em></h1><p>لو انت مصور وعندك جلسة عايزها تظهر على أماكن، ابعت بياناتك من هنا. لو انت صاحب مكان أو مسؤول عنه، استخدم صفحة «إضافة مكان».</p></section>';
  const shareNeeds='<section class="section-wrap pick-criteria" aria-label="محتاجين إيه"><h2>محتاجين إيه</h2><ul class="pick-list"><li>صور أصلية من الجلسة، مش مضغوطة.</li><li>جلسة مصورة في مكان حقيقي.</li><li>اسم المكان والمصور، وبيانات صحيحة.</li><li>موافقتك على النشر على أماكن وفيسبوك وانستجرام.</li></ul></section>';
  const shareSteps='<section class="section-wrap place-how" aria-label="إزاي بتمشي"><h2>إزاي بتمشي</h2><ol class="place-how-steps"><li>تبعت من الفورم تحت.</li><li>نراجع شغلك ونتأكد منه.</li><li>شغلك ينزل على الموقع، وبنبلّغك باللينك.</li></ol><p class="place-how-line">بنراجع كل طلب قبل النشر.</p></section>';
  const shareMonth='<section class="section-wrap share-month" aria-label="جلسة الشهر"><h2>جلسة الشهر</h2><p class="share-month-lead">كل شهر بنختار جلسة منشورة على الموقع — ٨ صور على الأقل، كل صورة ليها وصف ونص بديل، والمكان والمصور مؤكدين، ومن غير سعر أو عرض في أي صورة — وتنزل في مقدمة صفحة «لقطات». مفيش مقابل مادي، ومفيش وعد بنشر.</p></section>';
  document.querySelector("main").innerHTML=shareHead+shareNeeds+shareSteps+`
<section class="section-wrap share-section">
<form class="share-form" id="shareForm" novalidate>
<div class="share-grid">
${shareJoin?"":'<div class="share-field"><label for="shPlace">اسم المكان <span>*</span></label><input id="shPlace" name="placeName" maxlength="120" placeholder="مثال: فلامنجو لوكيشن" autocomplete="organization"></div>'}
<div class="share-field"><label for="shPerson">${shareJoin?"الاسم":"اسم المصور أو مسؤول المكان"} <span>*</span></label><input id="shPerson" name="personName" maxlength="120" required placeholder="اسمك بالكامل" autocomplete="name"></div>
<div class="share-field"><label for="shWhatsapp">رقم الواتساب <span>*</span></label><input id="shWhatsapp" name="whatsapp" inputmode="tel" dir="ltr" maxlength="20" required placeholder="01xxxxxxxxx"><small>الرقم بيوصل لصاحب الموقع بس، ومش بيتنشر على الموقع، وبنكلمك عليه.</small></div>
${shareJoin?"":'<div class="share-field share-field-wide"><label for="shAddress">العنوان <span>*</span></label><input id="shAddress" name="address" maxlength="300" placeholder="الشارع والمنطقة والمحافظة"></div>'}
<div class="share-field share-field-wide"><label for="shLocation">${shareJoin?"المناطق اللي بتصور فيها":"اللوكيشن الدقيق"} <span>*</span></label><input id="shLocation" name="location" maxlength="500"${shareJoin?"":" dir=\"ltr\""} required placeholder="${shareJoin?"مثال: المعادي، مدينة نصر، التجمع":"https://maps.app.goo.gl/..."}"><small>${shareJoin?"اكتب المناطق أو المحافظات اللي بتشتغل فيها.":"الصق لينك المكان من جوجل مابس، أو اكتب وصف تفصيلي للوصول."}</small></div>
<div class="share-field"><label for="shDrive">لينك فولدر الصور على جوجل درايف <span>*</span></label><input id="shDrive" name="driveLink" dir="ltr" maxlength="500" required placeholder="https://drive.google.com/drive/folders/..."><small>${shareJoin?"الفولدر لازم يكون متاح للعرض باللينك.":"الفولدر لازم يكون متاح للعرض باللينك، وفيه من ٥ لـ١٠ صور أصلية للجلسة."}</small></div>
<div class="share-field share-field-wide share-agree"><label class="share-check"><input type="checkbox" id="shAgree" name="agree" required><span>الصور بتاعتي، وموافق على نشرها على موقع أماكن وصفحات أماكن على فيسبوك وانستجرام.</span></label></div>
</div>
<div class="share-hp" aria-hidden="true"><label for="shWebsite">موقعك</label><input id="shWebsite" name="website" tabindex="-1" autocomplete="off"></div>
<div class="share-actions"><div class="tile-row"><button class="tile tile-primary share-submit" type="submit"><span class="tile-ico">${TILE.chat}<span class="tile-lbl">ابعت الطلب</span></span></button></div><p class="share-note">مفيش حسابات ولا تسجيل.</p></div>
<p class="share-message" id="shareMessage" role="alert" aria-live="polite" hidden></p>
</form>
</section>`+shareMonth;

  const shareForm=document.querySelector("#shareForm");
  const shareMessage=document.querySelector("#shareMessage");
  const shareFields={
    placeName:"#shPlace",personName:"#shPerson",address:"#shAddress",
    location:"#shLocation",whatsapp:"#shWhatsapp",driveLink:"#shDrive"
  };
  const shareValue=id=>String(document.querySelector(shareFields[id])?.value||"").trim();
  const shareDigits=value=>String(value||"").replace(/[^0-9]/g,"");
  function shareSay(text,tone){
    shareMessage.hidden=false;
    shareMessage.textContent=text;
    shareMessage.className="share-message"+(tone?" "+tone:"");
  }
  function shareCheck(){
    if(!shareJoin&&shareValue("placeName").length<2)return "اكتب اسم المكان.";
    if(shareValue("personName").length<2)return shareJoin?"اكتب اسمك.":"اكتب اسم المصور أو مسؤول المكان.";
    if(!shareJoin&&shareValue("address").length<3)return "اكتب عنوان المكان.";
    if(shareValue("location").length<3)return shareJoin?"اكتب المناطق اللي بتصور فيها.":"اكتب اللوكيشن أو الصق لينك جوجل مابس.";
    const phone=shareDigits(shareValue("whatsapp"));
    if(!/^(20)?0?1[0-9]{9}$/.test(phone))return "رقم الواتساب غير صحيح. اكتبه بالشكل 01xxxxxxxxx.";
    const drive=shareValue("driveLink");
    if(!/^https?:\/\/(drive|docs)\.google\.com\//i.test(drive))return "لينك الصور لازم يكون لينك جوجل درايف.";
    if(!(document.querySelector("#shAgree")||{}).checked)return "لازم توافق على نشر الصور.";
    return "";
  }
  shareForm.addEventListener("submit",async event=>{
    event.preventDefault();
    const problem=shareCheck();
    if(problem){shareSay(problem,"error");return;}
    const button=shareForm.querySelector(".share-submit");
    button.disabled=true;
    shareSay("بنبعت طلبك…","pending");
    const payload={
      kind:shareJoin?"photographer":"",
      placeName:shareJoin?"":shareValue("placeName"),
      personName:shareValue("personName"),
      address:shareJoin?"":shareValue("address"),
      location:shareValue("location"),
      whatsapp:shareValue("whatsapp"),
      driveLink:shareValue("driveLink"),
      website:String(document.querySelector("#shWebsite")?.value||""),
      agree:Boolean((document.querySelector("#shAgree")||{}).checked),
      ...(shareJoin?{ details:"طلب انضمام لفريق أماكن — وافق على نشر الصور على موقع أماكن وفيسبوك وانستجرام" }:{}),
    };
    let data={};
    let ok=false;
    try{
      const response=await fetch("/api/submissions",{
        method:"POST",
        credentials:"same-origin",
        headers:{"content-type":"application/json"},
        body:JSON.stringify(payload)
      });
      try{data=await response.json();}catch{}
      ok=response.ok;
      if(!response.ok)shareSay(data.error||"مقدرناش نسجل الطلب. جرّب تاني.","error");
    }catch{
      shareSay("النت قطع والطلب مجابش. جرّب تاني.","error");
    }finally{
      button.disabled=false;
    }
    if(!ok)return;
    /* الرسالة اللي بتفتح في واتساب: ملخص مقروء للطلب، ومش JSON. */
    const waLines=shareJoin
      ?["طلب انضمام لفريق أماكن","الاسم: "+payload.personName,"بيصور في: "+payload.location,"لينك الصور: "+payload.driveLink]
      :["طلب مشاركة على أماكن","المكان: "+payload.placeName,"اللي بيبعت: "+payload.personName,"لينك الصور: "+payload.driveLink];
    const waLink=submitWaLink(waLines);
    if(waLink){
      try{window.open(waLink,"_blank","noopener");}catch{}
    }
    shareSay(shareJoin?"وصلنا طلبك. فريق أماكن هيراجع شغلك قبل النشر.":"وصلنا طلبك واتسجل. فريق أماكن هيراجع الطلب قبل النشر.","success");
  });
}

/* ─────────── «إضافة مكان»: form for whoever runs a photo location ─────────── */
const placeAddRoute=path.replace(/\/+$/,"");
if(placeAddRoute==="/add-place"){
  /* طلبات الأماكن بتروح لصاحب أماكن على الإيميل — مفيش رقم بيتفتح ولا واتساب. */
  setPageTitle("/add-place/","إضافة مكان | Amaken");
  document.querySelector("main").innerHTML=`<section class="share-hero"><h1>إضافة <em>مكان</em></h1><p>لو انت صاحب أو مسؤول عن مكان تصوير — فيلا أو قاعة أو لوكيشن أو فندق — ابعت بياناته من هنا. بنراجع كل طلب قبل النشر.</p></section>
<section class="section-wrap pick-criteria" aria-label="محتاجين إيه"><h2>محتاجين إيه</h2><ul class="pick-list"><li>صور أصلية من المكان نفسه.</li><li>المكان متاح للتصوير، ومواعيده معروفة.</li><li>بيانات مؤكدة: العنوان والسعة والرسوم.</li><li>قواعد المكان: مسموح إيه وممنوع إيه.</li></ul></section>
<section class="section-wrap place-how" aria-label="إزاي بتمشي"><h2>إزاي بتمشي</h2><ol class="place-how-steps"><li>تبعت من الفورم تحت.</li><li>نراجع ونتأكد من الصور والبيانات.</li><li>صفحة المكان تنزل، وبنبلّغك بلينكها.</li></ol><p class="place-how-line">بنراجع كل طلب قبل النشر.</p></section>
<section class="section-wrap share-section">
<form class="share-form" id="placeForm" novalidate>
<div class="share-grid">
<div class="share-field"><label for="plName">اسم المكان <span>*</span></label><input id="plName" name="placeName" maxlength="120" required placeholder="مثال: فيلا ريحانة" autocomplete="organization"></div>
<div class="share-field"><label for="plCategory">نوع المكان <span>*</span></label><select id="plCategory" name="category" required><option value="">اختار النوع</option><option>فيلا</option><option>قاعة أو استوديو</option><option>لوكيشن مفتوح</option><option>فندق أو منتجع</option><option>أخرى</option></select></div>
<div class="share-field"><label for="plPerson">اسم مسؤول المكان <span>*</span></label><input id="plPerson" name="personName" maxlength="120" required placeholder="اسمك بالكامل" autocomplete="name"></div>
<div class="share-field"><label for="plWhatsapp">رقم التليفون أو واتساب <span>*</span></label><input id="plWhatsapp" name="whatsapp" inputmode="tel" dir="ltr" maxlength="20" required placeholder="01xxxxxxxxx"><small>الرقم بيوصل لصاحب الموقع بس، ومش بيتنشر على الموقع.</small></div>
<div class="share-field share-field-wide"><label for="plAddress">العنوان <span>*</span></label><input id="plAddress" name="address" maxlength="300" required placeholder="الشارع والمنطقة والمحافظة"></div>
<div class="share-field share-field-wide"><label for="plLocation">اللوكيشن على جوجل ماب <span>*</span></label><input id="plLocation" name="location" maxlength="500" dir="ltr" required placeholder="https://maps.app.goo.gl/..."><small>الصق لينك المكان من جوجل مابس، أو اكتب وصف تفصيلي للوصول.</small></div>
<div class="share-field"><label for="plFees">الرسوم <span>*</span></label><input id="plFees" name="fees" maxlength="120" required placeholder="مثال: 1500 جنيه للجلسة"><small>لو الرسوم بتختلف حسب اليوم أو عدد الساعات، اكتبها في العروض تحت.</small></div>
<div class="share-field"><label for="plCapacity">السعة التقريبية <small>اختياري</small></label><input id="plCapacity" name="capacity" maxlength="120" placeholder="مثال: 20 فرد"></div>
<div class="share-field share-field-wide share-facts">
<label class="share-facts-title">حقائق المكان <small>بتساعد الزوار يقرروا من غير ما يسألوا</small></label>
<div class="share-chip-row" role="radiogroup" aria-label="داخلي ولا خارجي"><span class="share-chip-q">داخلي ولا خارجي؟</span>
<label class="share-chip"><input type="radio" name="indoor" value="داخلي"><span>داخلي</span></label>
<label class="share-chip"><input type="radio" name="indoor" value="خارجي"><span>خارجي</span></label>
<label class="share-chip"><input type="radio" name="indoor" value="داخلي وخارجي"><span>الاتنين</span></label>
</div>
<div class="share-chip-row" role="radiogroup" aria-label="حمام وغرفة تجهيز"><span class="share-chip-q">فيه حمام وغرفة تجهيز؟</span>
<label class="share-chip"><input type="radio" name="bathroom" value="فيه"><span>فيه</span></label>
<label class="share-chip"><input type="radio" name="bathroom" value="مفيش"><span>مفيش</span></label>
<label class="share-chip"><input type="radio" name="bathroom" value="مش متأكد"><span>مش متأكد</span></label>
</div>
<div class="share-chip-row" role="radiogroup" aria-label="تكييف"><span class="share-chip-q">فيه تكييف؟</span>
<label class="share-chip"><input type="radio" name="ac" value="فيه"><span>فيه</span></label>
<label class="share-chip"><input type="radio" name="ac" value="مفيش"><span>مفيش</span></label>
<label class="share-chip"><input type="radio" name="ac" value="مش متأكد"><span>مش متأكد</span></label>
</div>
<div class="share-chip-row" role="radiogroup" aria-label="موقف"><span class="share-chip-q">فيه موقف عربيات؟</span>
<label class="share-chip"><input type="radio" name="parking" value="فيه"><span>فيه</span></label>
<label class="share-chip"><input type="radio" name="parking" value="مفيش"><span>مفيش</span></label>
<label class="share-chip"><input type="radio" name="parking" value="مش متأكد"><span>مش متأكد</span></label>
</div>
<div class="share-rules"><div class="share-field"><label for="plAllowed">مسموح في التصوير <small>اختياري</small></label><input id="plAllowed" name="allowed" maxlength="200" placeholder="مثال: تصوير جوه القاعات، إضاءة صناعية"></div><div class="share-field"><label for="plBanned">ممنوع في التصوير <small>اختياري</small></label><input id="plBanned" name="banned" maxlength="200" placeholder="مثال: ممنوع الكونفيتي، ممنوع الشوز جوه"></div></div>
</div>
<div class="share-field"><label for="plHours">أوقات العمل والمتاح</label><input id="plHours" name="hours" maxlength="200" placeholder="مثال: كل يوم من 10ص لـ 8م، أو حسب الحجز"></div>
<div class="share-field"><label for="plPhotos">لينك صور المكان</label><input id="plPhotos" name="photos" dir="ltr" maxlength="500" placeholder="https://drive.google.com/..."><small>فولدر درايف أو لينك صور. لو مفيش، سيبها فاضية وفريق أماكن يطلبها منك.</small></div>
<div class="share-field share-field-wide"><label for="plRooms">تفاصيل الغرف أو المساحات</label><textarea id="plRooms" name="rooms" maxlength="800" placeholder="مثال: 3 غرف، صالة كبيرة، حديقة، حمام للعرايس..."></textarea></div>
<div class="share-field share-field-wide"><label for="plOffers">عروض أو باقات المكان</label><textarea id="plOffers" name="offers" maxlength="1200" placeholder="اكتب كل العروض اللي عندك: باقة ساعتين، خصم أيام الأسبوع، سعر الساعة الزيادة..."></textarea></div>
<div class="share-field share-field-wide"><label for="plNotes">أي تفاصيل تانية</label><textarea id="plNotes" name="notes" maxlength="800" placeholder="حاجات مهمة: موقف، مدخل، كهربا، تجهيزات، مسؤول التصوير..."></textarea></div>
</div>
<div class="share-hp" aria-hidden="true"><label for="plWebsite">موقعك</label><input id="plWebsite" name="website" tabindex="-1" autocomplete="off"></div>
<div class="share-actions"><div class="tile-row"><button class="tile tile-primary share-submit" type="submit"><span class="tile-ico">${TILE.pin}<span class="tile-lbl">ابعت الطلب</span></span></button></div><p class="share-note">مفيش حسابات ولا تسجيل.</p></div>
<p class="share-message" id="placeMessage" role="alert" aria-live="polite" hidden></p>
</form>
</section>`;

  const placeForm=document.querySelector("#placeForm");
  const placeMessage=document.querySelector("#placeMessage");
  const placeValue=selector=>String(document.querySelector(selector)?.value||"").trim();
  const placeDigits=value=>String(value||"").replace(/[^0-9]/g,"");
  function placeSay(text,tone){
    placeMessage.hidden=false;
    placeMessage.textContent=text;
    placeMessage.className="share-message"+(tone?" "+tone:"");
  }
  function placeCheck(){
    if(placeValue("#plName").length<2)return "اكتب اسم المكان.";
    if(!placeValue("#plCategory"))return "اختار نوع المكان.";
    if(placeValue("#plPerson").length<2)return "اكتب اسم مسؤول المكان.";
    if(placeValue("#plAddress").length<3)return "اكتب عنوان المكان.";
    if(placeValue("#plLocation").length<3)return "اكتب اللوكيشن أو الصق لينك جوجل مابس.";
    const phone=placeDigits(placeValue("#plWhatsapp"));
    if(!/^(20)?0?1[0-9]{9}$/.test(phone))return "رقم الواتساب غير صحيح. اكتبه بالشكل 01xxxxxxxxx.";
    if(!placeValue("#plFees"))return "اكتب الرسوم أو السعر التقريبي للجلسة.";
    const photos=placeValue("#plPhotos");
    if(photos&&!/^https?:\/\//i.test(photos))return "لينك الصور لازم يبدأ بـ https://.";
    return "";
  }
  placeForm.addEventListener("submit",async event=>{
    event.preventDefault();
    const problem=placeCheck();
    if(problem){placeSay(problem,"error");return;}
    const button=placeForm.querySelector(".share-submit");
    button.disabled=true;
    placeSay("بنبعت طلبك…","pending");
    const payload={
      kind:"place",
      placeName:placeValue("#plName"),
      category:placeValue("#plCategory"),
      personName:placeValue("#plPerson"),
      whatsapp:placeValue("#plWhatsapp"),
      address:placeValue("#plAddress"),
      location:placeValue("#plLocation"),
      fees:placeValue("#plFees"),
      capacity:placeValue("#plCapacity"),
      allowed:placeValue("#plAllowed"),
      banned:placeValue("#plBanned"),
      hours:placeValue("#plHours"),
      indoor:document.querySelector('input[name="indoor"]:checked')?.value||"",
      bathroom:document.querySelector('input[name="bathroom"]:checked')?.value||"",
      ac:document.querySelector('input[name="ac"]:checked')?.value||"",
      parking:document.querySelector('input[name="parking"]:checked')?.value||"",
      photos:placeValue("#plPhotos"),
      rooms:placeValue("#plRooms"),
      offers:placeValue("#plOffers"),
      notes:placeValue("#plNotes"),
      website:String(document.querySelector("#plWebsite")?.value||"")
    };
    let data={};
    let ok=false;
    try{
      const response=await fetch("/api/submissions",{
        method:"POST",
        credentials:"same-origin",
        headers:{"content-type":"application/json"},
        body:JSON.stringify(payload)
      });
      try{data=await response.json();}catch{}
      ok=response.ok;
      if(!response.ok)placeSay(data.error||"مقدرناش نسجل الطلب. جرّب تاني.","error");
    }catch{
      placeSay("النت قطع والطلب مجابش. جرّب تاني.","error");
    }finally{
      button.disabled=false;
    }
    if(!ok)return;
    const waLines=["طلب إضافة مكان على أماكن","المكان: "+payload.placeName,"النوع: "+payload.category,"المسؤول: "+payload.personName,"العنوان: "+payload.address,"لينك المكان: "+payload.location,"لينك الصور: "+payload.photos];
    const waLink=submitWaLink(waLines);
    if(waLink){
      try{window.open(waLink,"_blank","noopener");}catch{}
    }
    placeSay("وصلنا طلبك واتسجل. فريق أماكن هيراجع الطلب قبل النشر.");
    placeForm.reset();
  });
}

/* Home hero slider: five featured sessions, one at a time, tap a slide to open its session. */
(function heroSlider(){
 const root=document.querySelector(".hero-slider");
 if(!root)return;
 const slides=Array.prototype.slice.call(root.querySelectorAll(".hs-slide"));
 const dots=Array.prototype.slice.call(root.querySelectorAll(".hs-dot"));
 if(slides.length<2)return;
 let i=0,timer=null;
 /* صور السلايدر بتتحمّل وقت الحاجة: الصورة الظاهرة واللي بعدها بس، بدل الخمسة كلهم. */
 const paint=s=>{const img=s&&s.querySelector("img.hs-img");if(!img||img.getAttribute("src"))return;const u=img.getAttribute("data-src");if(!u)return;const set=img.getAttribute("data-srcset");if(set)img.setAttribute("srcset",set);img.setAttribute("src",u);};
 const show=n=>{
  if(!root.isConnected)return;
  i=(n+slides.length)%slides.length;
  slides.forEach((s,k)=>s.classList.toggle("is-on",k===i));
  dots.forEach((d,k)=>d.classList.toggle("is-on",k===i));
  paint(slides[i]);paint(slides[(i+1)%slides.length]);
 };
 const play=()=>{if(timer)clearInterval(timer);timer=setInterval(()=>{if(!root.isConnected){clearInterval(timer);timer=null;return;}show(i+1);},5200);};
 dots.forEach((d,k)=>d.addEventListener("click",e=>{e.preventDefault();e.stopPropagation();show(k);play();}));
 let x0=null;
 root.addEventListener("touchstart",e=>{if(e.touches.length===1)x0=e.touches[0].clientX;},{passive:true});
 root.addEventListener("touchend",e=>{
  if(x0===null)return;
  const dx=e.changedTouches[0].clientX-x0;
  if(Math.abs(dx)>40){show(i+(dx>0?-1:1));play();}
  x0=null;
 },{passive:true});
 document.addEventListener("visibilitychange",()=>{if(document.hidden&&timer){clearInterval(timer);timer=null;}else if(!document.hidden&&!timer)play();});
 /* أول ما الصفحة تفتح بنجهّز الصورة الظاهرة واللي بعدها، عشان أول تبديل ميجيش وصورته لسه بتتحمّل */
 show(0);
 play();
})();

/* نسخ رابط الجلسة */
document.addEventListener("click",async event=>{
 const button=event.target.closest("[data-copy]");
 if(!button)return;
 const text=button.getAttribute("data-copy")||location.href;
 try{await navigator.clipboard.writeText(text);}catch{
  const box=document.createElement("textarea");box.value=text;box.setAttribute("readonly","");document.body.appendChild(box);box.select();
  try{document.execCommand("copy");}catch{}
  box.remove();
 }
 const label=button.textContent;
 button.textContent="اتنسخ الرابط ✓";
 button.classList.add("is-done");
 setTimeout(()=>{button.textContent=label;button.classList.remove("is-done");},1800);
});

/* الأرقام: بلّغ عدّاد الموقع نفسه لما حد يدوس «احجز الجلسة» أو واتساب.
   من غير كوكيز ومن غير أي بيانات شخصية — بس اسم الجلسة والزرار. */
(function trackClicks(){
 const send=(name,detail)=>{
  const body=JSON.stringify({name,detail:String(detail||"")});
  try{
   if(navigator.sendBeacon){navigator.sendBeacon("/api/hit",new Blob([body],{type:"application/json"}));return;}
  }catch{}
  fetch("/api/hit",{method:"POST",body,headers:{"content-type":"application/json"},keepalive:true}).catch(()=>{});
 };
 /* عدّادات فورم الحجز: فتح، اختيار ميعاد، محاولة تأكيد (والسبب لو فشلت).
    نفس المسار ونفس القاعدة: من غير أي بيانات شخصية. */
 window.amakenTrack=(name,detail)=>{try{send(name,detail);}catch{}};
 document.addEventListener("click",event=>{
  const target=event.target.closest("[data-share],[data-book-session],[data-book-place],a[href*='wa.me'],a[href*='api.whatsapp.com']");
  if(!target)return;
  const shared=target.getAttribute("data-share");
  const detail=shared||target.getAttribute("data-book-session")||target.getAttribute("data-book-place")||location.pathname;
  const whatsapp=!shared&&target.matches("a[href*='wa.me'],a[href*='api.whatsapp.com']");
  send(shared?"share":whatsapp?"whatsapp":"book",detail);
 },true);
})();

/* كارت «شارك» في آخر الصفحة الرئيسية: اللينك بيتبني من عنوان الموقع نفسه. */
/* ── أقرب ميعاد فاضي في صفحة المكان ────────────────────────────────────────
   لكل جلسة في المكان، بنسأل واجهة المواعيد الحقيقية عن الشهور اللي في المدى
   (١٤ يوم). مفيش ولا رقم بيتألف: اللي مش راجع من السيرفر مش بيتعرض. الطلبات
   مبتتبعتش غير لما الشريط يبان في الشاشة أو الزاير يدوس، عشان الصفحة تفضل سريعة. */
const WEEKDAY_AR=["الأحد","الاثنين","الثلاثاء","الأربعاء","الخميس","الجمعة","السبت"];
function cairoDayIso(offset){
 const stamp=Date.now()+offset*86400000;
 const parts=new Intl.DateTimeFormat("en-CA",{timeZone:"Africa/Cairo",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(stamp));
 return parts;
}
function dayLabelAr(iso,firstIso,secondIso){
 /* أقرب ميعاد ممكن بقى بكرة (٢٤ ساعة حد أدنى)، فمفيش «النهاردة» في الشريط. */
 if(iso===firstIso)return "بكرة";
 if(iso===secondIso)return WEEKDAY_AR[new Date(iso+"T12:00:00").getDay()]||"";
 const d=new Date(iso+"T12:00:00");
 return WEEKDAY_AR[d.getDay()]||"";
}
function initPlaceDays(p){
 const box=document.getElementById("placeDays");
 if(!box||box.dataset.ready==="1")return;
 const list=sessions.filter(x=>x.placeId===p.id&&!x.hidden&&sessionBooking(x));
 if(!list.length)return;
 const days=[];for(let i=1;i<=14;i++)days.push(cairoDayIso(i));
 const months=[...new Set(days.map(d=>d.slice(0,7)))];
 let started=false;
 const load=async()=>{
  if(started)return;started=true;box.dataset.ready="1";
  const map=new Map();
  await Promise.all(list.map(async item=>{
   for(const month of months){
    try{
     const response=await fetch("/api/bookings/calendar?session="+encodeURIComponent(item.id)+"&month="+month);
     if(!response.ok)continue;
     const data=await response.json().catch(()=>null);
     (data&&Array.isArray(data.dates)?data.dates:[]).forEach(date=>{
      if(days.indexOf(date)>=0&&!map.has(date))map.set(date,item);
     });
    }catch(e){}
   }
  }));
  const free=days.filter(d=>map.has(d));
  if(!free.length){box.hidden=true;return;}
  const strip=box.querySelector("#placeDayStrip");
  if(strip)strip.innerHTML=free.map(d=>{
   const dt=new Date(d+"T12:00:00");
   return '<span class="day-chip is-free"><span class="day-name">'+dayLabelAr(d,days[0],days[1])+'</span><span class="day-num">'+dt.getDate()+'</span></span>';
  }).join("");
  const first=free[0], chosen=map.get(first);
  let time="";
  try{
   const response=await fetch("/api/bookings/availability?session="+encodeURIComponent(chosen.id)+"&date="+encodeURIComponent(first));
   const data=await response.json().catch(()=>null);
   /* الميعاد المفضل للمصور لو فاضي، وإلا أول ميعاد فاضي. */
   const list=data&&Array.isArray(data.slots)?data.slots:[];
   const wanted=data&&data.preferred?list.find(x=>x.available&&x.time===data.preferred):null;
   const slot=wanted||list.find(x=>x.available);
   if(slot)time=typeof bookingTimeLabel==="function"?bookingTimeLabel(slot.time):String(slot.time||"");
  }catch(e){}
  const cta=box.querySelector("#placeDaysCta");
  if(cta){
   cta.href="/sessions/"+encodeURIComponent(chosen.id)+"/";
   const value=cta.querySelector(".pdc-value");
   if(value)value.textContent=dayLabelAr(first,days[0],days[1])+(time?" · "+time:"");
  }
  box.hidden=false;
 };
 /* بنراقب علامة ظاهرة في الصفحة، مش القسم نفسه — القسم مخفي لحد ما تيجي بيانات،
    والعنصر المخفي مش بيتقاطع مع الشاشة أبدًا فالمراقب ما كانش بيشتغل. */
 const watch=document.getElementById("placeDaysSentinel")||box;
 if("IntersectionObserver" in window){
  const io=new IntersectionObserver(entries=>{
   entries.forEach(entry=>{if(entry.isIntersecting){io.disconnect();load();}});
  },{rootMargin:"250px"});
  io.observe(watch);
 }else{
  load();
 }
}

/* لينك «مشاركة الصفحة» في شريط اللينكات فوق الفوتر — مشاركة واحدة بس في الصفحة.
   بيشارك الصفحة اللي الزائر واقف عليها: اللينك القصير /s/<id> أو /p/<id> لو موجود،
   وإلا اللينك القانوني (canonical)، والعنوان بيسمّي الجلسة أو المكان. الرئيسية بس
   هي اللي بتشارك الموقع نفسه. الصفحات بتترسم بعد تحميل السكربت، فبنعيد التطبيق
   كام مرة في أول ثانيتين ونص لحد ما المحتوى يستقر. */
const applyBandShare=()=>{
 const bandShare=document.querySelector("[data-share-home]");
 if(!bandShare)return;
 const ctx=window.__amakenShare||null;
 const canon=(document.querySelector("link[rel=canonical]")||{}).href||"";
 const here=(document.querySelector("h1")||{}).textContent.trim();
 const isHome=location.pathname==="/"||location.pathname==="";
 let url="",title="";
 if(ctx&&ctx.url){url=ctx.url;title=ctx.title||"";}
 else if(!isHome&&canon){url=canon;title=(shareMeta(location.pathname)||{}).t||here||"أماكن";}
 else {url=location.origin+"/";title=(shareMeta("/")||{}).t||"أماكن";}
 bandShare.dataset.nativeShare=url;
 bandShare.dataset.shareTitle=title;
 const bandRow=document.querySelector(".audience-band .ab-links:not(.ab-areas)");
 if(bandRow&&ctx&&Array.isArray(ctx.links)){
  const have=new Set([...bandRow.querySelectorAll("a")].map(a=>a.getAttribute("href")));
  ctx.links.forEach(link=>{
   if(!link||!link.href||have.has(link.href))return;
   const a=document.createElement("a");
   a.href=link.href;
   a.textContent=link.label;
   bandRow.insertBefore(a,bandRow.firstChild);
   have.add(link.href);
  });
 }
 /* الشريط بيوري طرق تانية، مش الصفحة اللي الزائر واقف عليها: بنشيل أي لينك
    بيوّدي على نفس المسار (زي اسم المكان في صفحة المكان نفسه). */
 [...bandRow?bandRow.querySelectorAll("a"):[]].forEach(a=>{
  try{ if(new URL(a.getAttribute("href"),location.href).pathname===location.pathname) a.remove(); }catch(e){}
 });
};
applyBandShare();
[60,200,500,1000,1800,2800].forEach(ms=>setTimeout(applyBandShare,ms));

/* كارت «شارك»: بيفتح شيت المشاركة بتاع الموبايل. على الكمبيوتر بينسخ اللينك ويقول للزائر. */
document.addEventListener("click",async event=>{
 const btn=event.target.closest("[data-native-share]");
 if(!btn)return;
 event.preventDefault();
 const url=btn.dataset.nativeShare;
 const title=btn.dataset.shareTitle||document.title;
 const cardMeta=shareMeta(location.pathname);
 const text=(cardMeta&&cardMeta.d)||title;
 const label=btn.querySelector(".tile-lbl");
 const say=text=>{if(!label)return;const was=label.textContent;label.textContent=text;setTimeout(()=>{label.textContent=was;},2200);};
 if(navigator.share){
  try{await navigator.share({title,text,url});return;}
  catch(e){if(e&&e.name==="AbortError")return;}
 }
 if(navigator.clipboard&&navigator.clipboard.writeText){
  try{await navigator.clipboard.writeText(title&&title.indexOf(url)>-1?title:url);say("اتنسخت الرسالة");return;}catch(e){}
 }
 window.prompt("انسخ لينك الصفحة:",url);
});

/* باند الفوتر: المناطق بتتحسب من الأماكن المنشورة، أعلى خمسة بس، والباقي بيروح على «كل المناطق».
   لو ظهرت منطقة سادسة بتزاحم على الخمسة بعدد أماكنها، ومابتضيفش سطر جديد للباند. */
/* الترتيب مهم: الأخص الأول، و«القاهرة» آخر واحدة عشان تلم اللي مالقاش منطقة أخص. */
const AREA_PAGES=[
 {slug:"maadi",label:"المعادي",match:/المعادي/},
 {slug:"nasr-city",label:"مدينة نصر",match:/مدينة نصر/},
 {slug:"new-cairo",label:"القاهرة الجديدة",match:/القاهرة الجديدة/},
 {slug:"helwan",label:"حلوان",match:/حلوان/},
 {slug:"hurghada",label:"الغردقة",match:/الغردقة|البحر الأحمر/},
 {slug:"giza",label:"الجيزة وأوسيم",match:/الجيزة/},
 {slug:"cairo",label:"القاهرة",match:/القاهرة/}
];
function bandTopAreas(){
 const list=AREA_PAGES.map(a=>({slug:a.slug,label:a.label,n:0}));
 const all=typeof placeDirectory!=="undefined"&&Array.isArray(placeDirectory)?placeDirectory:[];
 all.forEach(place=>{
  if(typeof isPublishedPlace==="function"&&!isPublishedPlace(place))return;
  const text=String(place&&place.area||"");
  const hit=AREA_PAGES.find(a=>a.match.test(text));
  if(hit)list.find(x=>x.slug===hit.slug).n++;
 });
 /* الأكبر عددًا الأول، وبعدين أبجديًا لو اتساووا — ترتيب منطقي للزائر. */
 return list.filter(a=>a.n>0).sort((a,b)=>b.n-a.n||a.label.localeCompare(b.label,'ar')).slice(0,5);
}
function renderBandAreas(){
 const line=document.querySelector(".audience-band .ab-areas");
 if(!line)return;
 /* في صفحة كل الأماكن فلتر المنطقة شغال جوه الصفحة نفسها، فبلوك لينكات المناطق
    بيكرر نفس الأسماء كأداة تانية — بنشيله هناك وبس. */
 if(document.querySelector(".pm-chip")){line.style.display="none";return;}
 const top=bandTopAreas();
 if(!top.length)return;
 const dot='<span class="ab-dot" aria-hidden="true">·</span>';
 line.innerHTML='<h3 class="ab-kicker">أماكن حسب المنطقة</h3><p class="ab-line">'
  +top.map(a=>'<a href="/areas/'+a.slug+'/">'+a.label+'</a>').join(dot)+dot+'<a href="/areas/">كل المناطق</a></p>';
}
window.amakenBandTopAreas=bandTopAreas;

/* تعريف المناطق نفسه اللي صفحات المناطق مبنية عليه (scripts/area-pages.mjs). */
const AREA_GROUPS=[
 {name:"المعادي",match:/المعادي|معادي/},
 {name:"مدينة نصر",match:/مدينة نصر/},
 {name:"الجيزة وأوسيم",match:/الجيزة|أوسيم|الحرانية/}
];
function placeRegionOf(place){
 const text=String(place&&place.area||"");
 if(/البحر الأحمر|الغردقة/.test(text))return "البحر الأحمر";
 if(/الجيزة/.test(text))return "الجيزة";
 if(/القاهرة|المعادي|مدينة نصر|حلوان|التجمع|مصر الجديدة/.test(text))return "القاهرة";
 return "غير محدد";
}
/* صفحة كل الأماكن: عرض بصري لكل الأماكن المنشورة، من غير فلاتر ولا أقسام.
   حيطة صور: شبكة ١٢ عمود، كل صف ليه إيقاعه (عريض / مربع / طويل)، والاسم والمنطقة على الصورة. */
/* مواءم الأماكن: خطوة المنطقة بس. الضغط على نفس المنطقة تاني بيلغي الفلتر. */
document.addEventListener("click",event=>{
 const chip=event.target.closest&&event.target.closest("[data-pm]");
 const clear=event.target.closest&&event.target.closest("[data-pm-clear]");
 if(!chip&&!clear)return;
 if(!/^\/places\/?$/.test(location.pathname))return;
 event.preventDefault();
 if(clear){
  matchArea=null;
  syncMatchUrl();renderAllPlacesPage();
  return;
 }
 const kind=chip.dataset.pm,value=chip.dataset.value||"";
 if(kind!=="area")return;
 /* نفس المنطقة تاني = إلغاء الفلتر. */
 matchArea=(matchArea===value)?null:value;
 syncMatchUrl();
 renderAllPlacesPage();
});
function renderAllPlacesPage(){
 const main=document.querySelector("main");
 if(!main)return;
 /* ترتيب «كل الأماكن» بالأكثر تفاعل الأول، زي كروت الجلسات: بنرتّب قبل ما الخطة
    تتوزّع على الشبكة، لأن مواضع الكروت مثبتة بـ grid-column، فالترتيب بعد الرسم مابيبانش. */
 const heartCount=id=>{const api=window.amakenHearts;return api&&api.count?api.count("p:"+id):0;};
 const allPlaces=placeDirectory.filter(p=>isPublishedPlace(p));
 /* فلتر المنطقة بس. المكان اللي مالوش منطقة مطابقة ما يظهرش تحت منطقة محددة،
    وبيظهر في «كل المناطق». */
 const items=allPlaces.filter(p=>!matchArea||placeAreaSlug(p)===matchArea)
  .slice().sort((a,b)=>heartCount(b.id)-heartCount(a.id));
 /* مواءم الأماكن: خطوة واحدة — المنطقة. المناسبة والطابع اتشالوا بقرار مسعد
    (١ يناير) لحد ما عدد الأماكن والجلسات يكتر. */
 const pmChip=(kind,value,label,on)=>'<button type="button" class="pm-chip'+(on?" is-on":"")+'" data-pm="'+kind+'" data-value="'+escapePlaceHtml(value)+'" aria-pressed="'+on+'">'+escapePlaceHtml(label)+'</button>';
 const wizard='<div class="pg-match" role="group" aria-label="مواءم الأماكن">'
  +'<div class="pm-step"><p class="pm-head"><span class="pm-num">١</span>المنطقة</p><div class="pm-chips">'
  +pmChip('area','','كل المناطق',matchArea==='')
  +AREA_PAGES.map(a=>pmChip('area',a.slug,a.label,matchArea===a.slug)).join('')
  +'</div></div>'
  +'<p class="pm-book-note">الحجز على أماكن جلسة تصوير كاملة بسعر واحد: المصور والمكان مع بعض — مش حجز مكان لوحده.</p>'
  +'</div>';
 if(!allPlaces.length){main.innerHTML='<section class="section-wrap sessions-empty"><p>مفيش أماكن منشورة دلوقتي.</p></section>';return;}
 if(!items.length){
  const areaName=(AREA_PAGES.find(a=>a.slug===matchArea)||{}).label||"";
  main.innerHTML='<section class="pg-wrap">'+wizard
   +'<div class="pg-empty"><p class="pg-empty-line">مفيش أماكن بالوصف ده.</p>'
   +'<button type="button" class="pm-clear" data-pm-clear>امسح الاختيار</button>'
   +(areaName?'<a class="pg-empty-area" href="/areas/'+escapePlaceHtml(matchArea)+'/">شوف كل الأماكن في '+escapePlaceHtml(areaName)+'</a>':'')
   +'</div></section>';
  return;
 }
 const regionCount={};
 items.forEach(p=>{const r=placeRegionOf(p);regionCount[r]=(regionCount[r]||0)+1;});
 /* عدد المناطق = نفس تقسيم صفحات /areas/ (كل مكان لمنطقة واحدة، الأخص الأول). */
 const areaSlugs=new Set();
 items.forEach(p=>{const hit=AREA_PAGES.find(a=>a.match.test(String(p.area||''))||a.match.test(String(p.name||'')));if(hit)areaSlugs.add(hit.slug);});
 const regionTotal=areaSlugs.size;
 const thumbOf=url=>{const m=String(url||"").match(/\/images\/sessions\/(.+)$/);if(!m)return "";let rel=m[1];try{rel=decodeURIComponent(rel);}catch(e){}return "/images/thumbs/"+rel.replace(/[\/ ]/g,"_");};
 const SHELVES=[[3,4,5],[4,4,4],[6,6]];
 const TAIL={1:[12],2:[6,6],3:[4,4,4],4:[3,3,3,3],5:[3,4,5]};
 const plan=[]; let i=0, s=0;
 /* أول صف: كارت العنوان (٣ أعمدة فوق بعض) + كارت صغير تحته + صورة عريضة + صورة مربعة */
 [[1,3,3,2],[4,1,6,4],[10,1,3,4]].forEach(([col,row,cols,rows])=>{if(items[i])plan.push({place:items[i++],cols,rows,col,row});});
 while(i<items.length){
  const shelf=SHELVES[s%SHELVES.length]; s++;
  const left=items.length-i;
  if(left<shelf.length){ /* آخر صف: نقفل الصفحة على خط واحد بدل ما نسيب فراغ */
   const tail=TAIL[left]||[12];
   tail.forEach(w=>plan.push({place:items[i++],cols:w,rows:4}));
   break;
  }
  shelf.forEach(w=>plan.push({place:items[i++],cols:w,rows:4}));
 }
 const card=(entry,index)=>{
  const p=entry.place, cols=entry.cols;
  const image=placeCardCover(p), thumb=thumbOf(image);
  const name=escapePlaceHtml(publicCopy(placeDisplayName(p.name)));
  const region=escapePlaceHtml([placeTypeTag(p),placeShortArea(p)].filter(Boolean).join(" · "));
  const pos=cols<=3?"center 36%":"center 42%";
  /* سطر وصف واحد من «عن المكان»، عشان مكانين في نفس المنطقة ميبانوش زي بعض. */
  const descRaw=String(publicCopy(p.description||"")).trim();
  const descFirst=descRaw?descRaw.split(/[.!؟\n]/)[0].trim():"";
  const descLine=descFirst?'<span class="pg-line">'+escapePlaceHtml(descFirst.length<=96?descFirst:(descFirst.slice(0,96).replace(/\s+\S*$/,"")+"…"))+'</span>':"";
  /* الصور الصغيرة والمتوسطة بتاخد النسخة المصغّرة، والكارت الافتتاحي بس بياخد الأصل */
  const src=index===0?(image||thumb):(thumb||image);
  const cls="pg-card"+(cols>=6?" pg-wide":"")+(cols<=3?" pg-tall":"")+(index===0?" pg-hero":"");
  return '<a class="'+cls+'" href="/places/'+encodeURIComponent(p.id)+'/" style="grid-column:'+(entry.col?entry.col+' / span '+cols:'span '+cols)+';grid-row:'+(entry.row?entry.row+' / span '+entry.rows:'span '+entry.rows)+'">'
   +'<img src="'+escapePlaceHtml(String(src).replace(/ /g,"%20"))+'" alt="'+name+'" '+(index===0?'fetchpriority="high"':'loading="lazy"')+' decoding="async" style="object-position:'+pos+'" onerror="this.onerror=null;this.src=this.getAttribute(\'data-fallback\')||this.src" data-fallback="'+escapePlaceHtml(String(image||"").replace(/ /g,"%20"))+'">'
   +'<span class="pg-shade"></span>'
   +'<span class="pg-meta">'+(placeRankBadge(p.id)?placeRankBadge(p.id):"")+'<span class="pg-name">'+name+'</span>'+(region&&name.indexOf(String(region).split('،')[0].trim())>=0?'':'<span class="pg-region">'+region+'</span>')+descLine+(minPriceOfPlace(p)?'<span class="pg-from">'+priceFromLabel(minPriceOfPlace(p))+'</span>':"")+'</span></a>';
 };
 const countLine=matchArea===null
  ? items.length+' مكان'+(regionTotal?' في '+regionTotal+' مناطق':'')+'.'
  : items.length+' '+(items.length===1?'مكان':'أماكن');
 main.innerHTML='<section class="pg-wrap">'+wizard+'<div class="pg-grid">'
  +'<div class="pg-lead"><h1>كل الأماكن</h1><p class="pg-count">'+countLine+'</p></div>'
  +plan.map(card).join("")
  +'</div></section>'
  +'<section class="section-wrap area-links"><h2 class="filter-heading">أماكن التصوير حسب المنطقة</h2><div class="area-list">'
  +bandTopAreas().map(a=>'<a href="/areas/'+a.slug+'/">'+a.label+'</a>').join('')
  +'<a href="/areas/">كل المناطق</a></div></section>';
 /* الاختيار المختار لازم يبان في صفه حتى لو الصف بيتزحلق. */
 main.querySelectorAll(".pm-chips").forEach(row=>{
  const on=row.querySelector(".pm-chip.is-on");
  if(on){try{on.scrollIntoView({block:"nearest",inline:"center"});}catch(e){}}
 });
}

/* صفحة كل الجلسات: كل جلسة منشورة في مكان واحد، بفلترة بالمصور والمحافظة.
   الفلتر بيتحفظ في عنوان الصفحة عشان اللينك يفضل شغال لو اتبعت لحد. */
/* أقرب ميعاد فاضي على كارت الجلسة: طلب واحد لكل الكروت اللي على الشاشة،
   والرد بيتكاش ٤٥ ثانية على السيرفر. */
async function paintNextSlots(root,list){
 const cards=[...root.querySelectorAll('.sessions-grid a[href^="/sessions/"]')];
 if(!cards.length)return;
 const ids=cards.map(card=>decodeURIComponent((card.getAttribute("href")||"").replace(/^\/sessions\//,"").replace(/\/$/,""))).filter(Boolean);
 if(!ids.length)return;
 try{
  const response=await fetch("/api/bookings/calendar?sessions="+encodeURIComponent(ids.join(",")));
  const data=response.ok?await response.json().catch(()=>null):null;
  if(!data||!Array.isArray(data.items))return;
  data.items.forEach(item=>{
   if(!item||!item.date)return;
   const card=root.querySelector('.sessions-grid a[href="/sessions/'+encodeURIComponent(item.id)+'/"]');
   if(!card||card.querySelector(".next-slot"))return;
   const raw=typeof cairoDayLabel==="function"?cairoDayLabel(item.date):item.date;
   /* الكارت ضيق: بنسيب اليوم من العنوان ونكتب التاريخ والميعاد في سطر تحته،
      عشان السطر ميتقطعش في نص التاريخ على الموبايل. */
   const parts=String(raw).split("،");
   const label=(parts.length>1?parts.slice(1).join("،"):String(raw)).trim();
   const clock=item.time&&typeof bookingTimeLabel==="function"?" · "+bookingTimeLabel(item.time):"";
   const line=document.createElement("small");
   line.className="next-slot";
   line.innerHTML='<b>أقرب ميعاد</b><span class="next-slot-time">'+escapePlaceHtml(label+clock)+'</span>';
   const meta=card.querySelector(".card-meta")||card;
   meta.appendChild(line);
  });
 }catch{}
}
/* يوم محدد في «كل الجلسات»: طلب واحد لليوم ده لكل الجلسات، والكروت اللي مالهاش ميعاد بتتشال. */
async function applyDayFilter(root,date){
 const cards=[...root.querySelectorAll('.sessions-grid a[href^="/sessions/"]')];
 if(!cards.length)return;
 const idOf=card=>decodeURIComponent((card.getAttribute("href")||"").replace(/^\/sessions\//,"").replace(/\/$/,""));
 const ids=cards.map(idOf).filter(Boolean);
 if(!ids.length)return;
 try{
  const response=await fetch("/api/bookings/calendar?sessions="+encodeURIComponent(ids.join(","))+"&date="+encodeURIComponent(date));
  const data=response.ok?await response.json().catch(()=>null):null;
  if(!data||!Array.isArray(data.items))return;
  const times=new Map(data.items.map(item=>[item.id,item.time||""]));
  let shown=0;
  cards.forEach(card=>{
   const time=times.get(idOf(card))||"";
   if(!time){card.hidden=true;return;}
   card.hidden=false;shown++;
   const meta=card.querySelector(".card-meta")||card;
   let line=meta.querySelector(".next-slot");
   if(!line){line=document.createElement("small");line.className="next-slot";meta.appendChild(line);}
   line.innerHTML='<b>ميعاد متاح</b><span class="next-slot-time">'+escapePlaceHtml((typeof bookingTimeLabel==="function"?bookingTimeLabel(time):time))+'</span>';
  });
  const old=root.querySelector(".day-empty");
  if(!shown){
   /* اليوم فاضي: بدل صفحة فاضية، بنقترح أقرب ٣ أيام فيها مواعيد فعلية — من نفس
      طلب الأقرب مواعيد اللي بيستخدمه الكارت (مش طلب لكل يوم). */
   if(!old){
    const box=document.createElement("div");
    box.className="places-empty day-empty";
    box.innerHTML='<p class="day-empty-line">مفيش جلسات فيها ميعاد فاضي في اليوم ده. أقرب أيام فيها مواعيد:</p><div class="day-suggest" id="daySuggest"></div>';
    const grid=root.querySelector(".sessions-grid");if(grid)grid.after(box);
   }
   const suggest=root.querySelector("#daySuggest");
   if(suggest&&!suggest.dataset.done){
    suggest.dataset.done="1";
    try{
     /* بنجرّب الأيام اللي بعد اليوم المختار (٤ أيام، بالتوازي) وبناخد اللي فيها
        مواعيد فعلًا — نفس واجهة اليوم اللي الفلتر بيستخدمها، مش تخمين. */
     const addDays=(iso,n)=>{const d=new Date(iso+"T12:00:00");d.setDate(d.getDate()+n);return d.toISOString().slice(0,10);};
     const probes=[1,2,3,4].map(n=>addDays(date,n));
     const results=await Promise.all(probes.map(async day=>{
      try{
       const response=await fetch("/api/bookings/calendar?sessions="+encodeURIComponent(ids.join(","))+"&date="+encodeURIComponent(day));
       const data=response.ok?await response.json().catch(()=>null):null;
       const items=(data&&data.items)||[];
       const withTime=items.filter(item=>item&&item.time).length;
       return {day,count:withTime};
      }catch{return {day,count:0};}
     }));
     const days=results.filter(item=>item.count>0).map(item=>[item.day,item.count]).slice(0,3);
     if(!days.length){suggest.remove();}
     else{
      suggest.innerHTML=days.map(([day,count])=>{
       const label=typeof cairoDayLabel==="function"?cairoDayLabel(day):day;
       const n=arDigits(count);
       return '<a class="day-suggest-chip" href="/sessions/?day='+escapePlaceHtml(day)+'"><span class="dsc-day">'+escapePlaceHtml(label)+'</span><small class="dsc-count">'+n+(count===1?" جلسة":" جلسات")+'</small></a>';
      }).join("");
     }
    }catch{}
   }
  }else if(old){old.remove();}
 }catch{}
}
(function allSessionsPage(){
 if(!/^\/sessions\/?$/.test(location.pathname))return;
 const main=document.querySelector("main");
 if(!main)return;
 /* مفتاح فلتر المصورين والمحافظات على صفحة كل الجلسات.
    مخفي دلوقتي عشان الصفحة تبدأ بالجلسات على طول. عشان ترجّعه: خلي القيمة true. */
 const ALL_SESSIONS_FILTERS=false;
 const regionOf=record=>{
  const text=String(record&&record.area||"");
  const clean=value=>String(value||"").replace(/[0-9\u0660-\u0669]+\s*$/,"").trim();
  const hit=text.match(/محافظة\s+([^،,]+)/);
  if(hit)return clean(hit[1]);
  if(/الغردقة|البحر الأحمر/.test(text))return "البحر الأحمر";
  if(/الجيزة|سقارة|أوسيم|كرداسة|الحرانية/.test(text))return "الجيزة";
  if(/القاهرة|المعادي|مدينة نصر|حلوان/.test(text))return "القاهرة";
  return "غير محدد";
 };
 const items=sessions.filter(s=>isLiveSession(s)&&(placePhotoCount[imageFolder(s)]||0)>0).map(s=>{
  const place=getSessionPlace(s)||{};
  return {s,photographer:sessionPhotographer(s),region:regionOf(place),placeName:publicCopy(placeDisplayName(place.name||s.name))};
 });
 const photographers=[...new Set(items.map(i=>i.photographer))].sort((a,b)=>a.localeCompare(b,"ar"));
 const regions=[...new Set(items.map(i=>i.region))].sort((a,b)=>a.localeCompare(b,"ar"));
 const params=new URLSearchParams(location.search);
 const state=ALL_SESSIONS_FILTERS?{photographer:params.get("photographer")||"",region:params.get("region")||"",day:"",mode:""}:{photographer:"",region:"",day:"",mode:""};
 /* اليوم المختار بيتحفظ في اللينك (?day=YYYY-MM-DD) عشان ينفع يتبعت لحد ويفتح على نفس الفلتر.
    لينك فيه يوم قديم أو صيغة غلط بيتجاهل، والصفحة تفتح على كل الأيام. */
 const urlDay=String(params.get("day")||"").trim();
 if(/^\d{4}-\d{2}-\d{2}$/.test(urlDay)&&urlDay>=cairoIsoDate(0)){state.day=urlDay;state.mode="day";}
 /* عنوان الصفحة والوصف بيتكلموا عن اليوم المختار لما اللينك فيه ?day=، وبيرجعوا للعنوان
    العام لما الفلتر يتشال — نفس فكرة اللينك، بس العنوان كمان بيقول اليوم. */
 const baseTitle=document.title;
 const descEl=document.querySelector('meta[name="description"]');
 const baseDesc=descEl?descEl.getAttribute("content"):"";
 const dayMeta=iso=>{
  if(!iso){document.title=baseTitle;if(descEl&&baseDesc)descEl.setAttribute("content",baseDesc);return;}
  let label=iso;
  try{label=new Intl.DateTimeFormat("ar-EG",{weekday:"long",day:"numeric",month:"long",year:"numeric"}).format(new Date(iso+"T12:00:00"));}catch{}
  document.title="جلسات التصوير يوم "+label+" | أماكن";
  if(descEl)descEl.setAttribute("content","جلسات تصوير ليها ميعاد فاضي يوم "+label+" — اختار المكان والميعاد واحجز من الموقع. أماكن، دليل أماكن التصوير في مصر.");
 };
 const tile=(key,value,label,icon)=>{
  const on=state[key]===value;
  return '<button class="tile'+(on?" tile-primary":"")+'" type="button" data-filter="'+key+'" data-value="'+escapePlaceHtml(value)+'" aria-pressed="'+on+'">'
   +'<span class="tile-ico">'+icon+'<span class="tile-lbl">'+escapePlaceHtml(label)+'</span></span></button>';
 };
 const strip=(heading,list,key,allLabel,icon)=>'<section class="section-wrap filter-block"><h2 class="filter-heading">'+heading+'</h2>'
  +'<div class="action-strip filter-strip"><div class="tile-row">'
  +tile(key,"",allLabel,TILE.grid)
  +list.map(v=>tile(key,v,v,icon)).join("")
  +'</div></div></section>';
 /* شريط الأيام: الزائر يختار يوم، والصفحة تعرض الجلسات اللي ليها ميعاد فاضي فيه بس. */
 const WEEKDAYS=["الأحد","الاثنين","الثلاثاء","الأربعاء","الخميس","الجمعة","السبت"];
 /* فلتر سريع: النهاردة / بكرة / الأسبوع ده — قبل ما الزائر يدوّر في شريط الأيام. */
 const quickMarkup=()=>{
  const btn=(mode,label)=>{const on=state.mode===mode;return '<button type="button" class="quick-day'+(on?" is-on":"")+'" data-quick="'+mode+'" aria-pressed="'+on+'">'+label+'</button>';};
  return '<div class="quick-days" aria-label="فلتر بالميعاد">'+btn("tomorrow","بكرة")+btn("week","الأسبوع ده")+'</div>';
 };
 const dayStripMarkup=()=>{
  const days=[];
  for(let offset=1;offset<=14;offset++){
   const iso=cairoIsoDate(offset);
   const d=new Date(iso+"T12:00:00");
   const label=WEEKDAYS[d.getDay()]||"";
   const on=state.mode==="day"&&state.day===iso;
   days.push('<button type="button" class="day-chip'+(on?" is-on":"")+'" data-day="'+iso+'" aria-pressed="'+on+'"><span class="day-name">'+(offset===1?"بكرة":label)+'</span><span class="day-num">'+d.getDate()+'</span></button>');
  }
  return '<div class="day-strip" id="dayStrip" aria-label="اختار يوم"><button type="button" class="day-chip day-chip-all'+(state.mode?"":" is-on")+'" data-day="" aria-pressed="'+(!state.mode)+'">كل الأيام</button>'+days.join("")+'</div>';
 };
 const paint=()=>{
  const shown=items.filter(i=>(!state.photographer||i.photographer===state.photographer)&&(!state.region||i.region===state.region));
  {
   const query=new URLSearchParams();
   if(ALL_SESSIONS_FILTERS){
    if(state.photographer)query.set("photographer",state.photographer);
    if(state.region)query.set("region",state.region);
   }
   if(state.mode==="day"&&state.day)query.set("day",state.day);
   const search=query.toString();
   history.replaceState(null,"","/sessions/"+(search?"?"+search:""));
   dayMeta(state.mode==="day"&&state.day?state.day:"");
  }
  main.innerHTML='<section class="section-wrap all-sessions-head"><h1>كل الجلسات</h1>'
   +'<p class="sessions-count">'+items.length+' جلسة في '+new Set(items.map(i=>i.placeName)).size+' مكان، من تصوير '+photographers.length+' مصورين.</p>'
   +quickMarkup()
   +dayStripMarkup()
   +'</section>'
   +(ALL_SESSIONS_FILTERS?strip("المصورين",photographers,"photographer","كل المصورين",TILE.camera)
     +strip("المحافظات",regions,"region","كل المحافظات",TILE.pin):"")
   +(shown.length
     ?'<section class="section-wrap"><h2 class="sr-only">الجلسات المنشورة</h2><div class="sessions-grid" aria-label="كل الجلسات">'+shown.map((i,index)=>v2Card(i.s,index<3)).join("")+'</div></section>'
     :'<section class="section-wrap sessions-empty"><p>مفيش جلسات بالفلتر ده. جرّب مصور تاني أو محافظة تانية.</p></section>');
  /* الشريط بيتزحلق لوحده لليوم المختار، عشان اللينك اللي فيه ?day= يفتح واليوم ظاهر
     مش مخفي على جنب الشريط. */
  const activeChip=main.querySelector('.day-chip.is-on[data-day]');
  const stripEl=main.querySelector('.day-strip');
  if(activeChip&&activeChip.dataset.day&&stripEl){
   try{stripEl.scrollLeft=activeChip.offsetLeft-(stripEl.clientWidth-activeChip.offsetWidth)/2;}catch{}
  }
  /* يوم مختار: بنسأل عن اليوم ده بس (طلب واحد) بدل ما نجيب أقرب ميعاد لكل جلسة. */
  if(state.mode==="week")applyWeekFilter(main);
  else if(state.mode&&state.day)applyDayFilter(main,state.day);
  else paintNextSlots(main,shown);
  /* حالة واحدة بس شغالة: يوم من الشريط، أو واحد من التلات أزرار، أو الكل. */
  main.querySelectorAll("[data-day]").forEach(chip=>chip.addEventListener("click",()=>{
   const day=chip.dataset.day||"";
   state.day=day;
   state.mode=day?"day":"";
   paint();
  }));
  main.querySelectorAll("[data-quick]").forEach(button=>button.addEventListener("click",()=>{
   const mode=button.dataset.quick||"";
   if(state.mode===mode){state.mode="";state.day="";paint();return;}
   state.mode=mode;
   state.day=mode==="today"?cairoIsoDate(0):mode==="tomorrow"?cairoIsoDate(1):"";
   paint();
  }));
  main.querySelectorAll("[data-filter]").forEach(chip=>chip.addEventListener("click",()=>{
   state[chip.dataset.filter]=chip.dataset.value||"";
   paint();
   window.scrollTo({top:0,behavior:"smooth"});
  }));
 };
 paint();
})();
/* «الأسبوع ده»: أقرب ميعاد لكل جلسة، ونعرض اللي ليه ميعاد في السبع أيام الجاية بس. */
async function applyWeekFilter(root){
 const cards=[...root.querySelectorAll('.sessions-grid a[href^="/sessions/"]')];
 if(!cards.length)return;
 const idOf=card=>decodeURIComponent((card.getAttribute("href")||"").replace(/^\/sessions\//,"").replace(/\/$/,""));
 const ids=cards.map(idOf).filter(Boolean);
 if(!ids.length)return;
 try{
  const response=await fetch("/api/bookings/calendar?sessions="+encodeURIComponent(ids.join(",")));
  const data=response.ok?await response.json().catch(()=>null):null;
  if(!data||!Array.isArray(data.items))return;
  const limit=(()=>{const d=new Date(cairoIsoDate(0)+"T12:00:00");d.setDate(d.getDate()+6);return d.toISOString().slice(0,10);})();
  const today=cairoIsoDate(0);
  const found=new Map(data.items.filter(item=>item&&item.date&&item.time&&item.date>=today&&item.date<=limit).map(item=>[item.id,item]));
  let shown=0;
  cards.forEach(card=>{
   const item=found.get(idOf(card));
   if(!item){card.hidden=true;return;}
   card.hidden=false;shown++;
   const meta=card.querySelector(".card-meta")||card;
   let line=meta.querySelector(".next-slot");
   if(!line){line=document.createElement("small");line.className="next-slot";meta.appendChild(line);}
   const raw=typeof cairoDayLabel==="function"?cairoDayLabel(item.date):item.date;
   const parts=String(raw).split("،");
   const day=(parts.length>1?parts.slice(1).join("،"):String(raw)).trim();
   const clock=typeof bookingTimeLabel==="function"?bookingTimeLabel(item.time):item.time;
   line.innerHTML='<b>ميعاد الأسبوع</b><span class="next-slot-time">'+escapePlaceHtml(day+" · "+clock)+'</span>';
  });
  const old=root.querySelector(".day-empty");
  if(!shown){
   if(!old){const p=document.createElement("p");p.className="places-empty day-empty";p.textContent="مفيش جلسات فيها ميعاد فاضي الأسبوع ده. جرّب يوم تاني من الشريط.";const grid=root.querySelector(".sessions-grid");if(grid)grid.after(p);}
  }else if(old){old.remove();}
 }catch{}
}

/* ===== القلب: الزائر بيدوس قلب على الكارت، والعداد بيعرض كام واحد دسه =====
   القلب بيتحفظ في قاعدة الموقع (D1) مش في المتصفح، فالأرقام واحدة لكل الزوار.
   مفيش حسابات على الموقع، فالصوت مربوط بجهاز: المتصفح بيولّد معرّف عشوائي بيقعد في
   localStorage، والسيرفر بيحفظ صف واحد لكل (كارت + جهاز) - يعني نفس الموبايل يقدر
   يشيل قلبه ويرجّعه ومش يقدر يزوّد أكتر من صوت. الترتيب في كل صفحة بيطلع الكروت
   اللي عليها قلوب الأول، والباقي بيفضل بترتيبه الحالي. */
(function cardHearts(){
 const DEVICE_KEY="amk-device";
 const CARD_SELECTOR="main .card-v2,main .place-square,main .vertical-card,main .session-card,main .pg-card";
 const HEART_ICO='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.3s-7.6-4.7-7.6-9.8A4.5 4.5 0 0 1 12 7.5a4.5 4.5 0 0 1 7.6 3c0 5.1-7.6 9.8-7.6 9.8Z" fill="currentColor"/></svg>';
 let items={},mine={},device="",loaded=false,busy={},observer=null;

 function ensureDevice(){
  if(device)return device;
  try{
   let d=localStorage.getItem(DEVICE_KEY);
   if(!d||!/^[A-Za-z0-9_-]{8,64}$/.test(d)){
    const raw=(window.crypto&&crypto.randomUUID)?crypto.randomUUID():String(Date.now())+Math.random().toString(16).slice(2);
    d=raw.replace(/-/g,"").slice(0,40);
    localStorage.setItem(DEVICE_KEY,d);
   }
   device=d;
  }catch(e){device="";}
  return device;
 }
 function keyOf(el){
  const href=el&&el.getAttribute?el.getAttribute("href"):"";
  if(!href)return "";
  const m=href.match(/^\/(sessions|places)\/([^/?#]+)/);
  if(!m)return "";
  let id="";
  try{id=decodeURIComponent(m[2]);}catch(e){id=m[2];}
  if(!id)return "";
  return (m[1]==="sessions"?"s:":"p:")+id;
 }
 function heartsOf(key){const st=items[key];return st?Number(st.h||0):0;}
 function cardHost(el){
  return el.querySelector(".ps-shot")||el.querySelector(".c2-photo")||el.querySelector(".card-photo")||el;
 }
 function paintBox(box){
  const key=box.getAttribute("data-rate-key")||"";
  const n=heartsOf(key);
  const isMine=!!(mine[key]&&mine[key].heart);
  box.classList.toggle("is-mine",isMine);
  /* العداد بيظهر لما يكون فيه قلوب فعلًا، عشان الكروت الجديدة متبقاش كلها «٠» */
  box.innerHTML=HEART_ICO+(n?'<b class="rate-count">'+n+'</b>':'');
  box.classList.toggle('is-zero',!n);
  box.setAttribute("aria-label",(isMine?"شيل القلب من ":"ضيف قلب لـ")+(box.getAttribute("data-name")||"الكارت")+(n?"، "+n+" واحد دسه":""));
  box.setAttribute("aria-pressed",isMine?"true":"false");
 }
 function makeBox(key,name){
  const box=document.createElement("span");
  box.className="rate-heart";
  box.setAttribute("role","button");
  box.setAttribute("tabindex","0");
  box.setAttribute("data-rate-key",key);
  box.setAttribute("data-name",name||"");
  return box;
 }
 function decorate(){
  if(!loaded)return;
  document.querySelectorAll(CARD_SELECTOR).forEach(el=>{
   const key=keyOf(el);
   if(!key)return;
   const host=cardHost(el);
   let box=el.querySelector(".rate-heart");
   if(!box){
    const name=((el.querySelector(".ps-name")||el.querySelector("h3")||{}).textContent||"").trim();
    box=makeBox(key,name);
    host.appendChild(box);
   }
   paintBox(box);
  });
 }
 function sortAll(){
  if(!loaded)return;
  const groups=new Map();
  document.querySelectorAll(CARD_SELECTOR).forEach(el=>{
   const key=keyOf(el);
   if(!key)return;
   const parent=el.parentElement;
   if(!parent)return;
   if(!groups.has(parent))groups.set(parent,[]);
   groups.get(parent).push(el);
  });
  groups.forEach((cards,parent)=>{
   if(cards.length<2)return;
   const kids=Array.prototype.slice.call(parent.children);
   const slots=[];
   kids.forEach((el,i)=>{if(cards.indexOf(el)>=0)slots.push(i);});
   if(slots.length<2)return;
   /* مفيش كروت مثبتة (قراره ٢٦ ديسمبر ٦:٠٧): القلب هو اللي بيرتب في كل الصفحات،
      والأربعة اللي كانوا مثبتين بقوا زي أي كارت. ترتيب الصفحة الأصلي بيفضل الفاصل. */
   const order=cards.map((el,i)=>({el,i,h:heartsOf(keyOf(el))})).sort((a,b)=>b.h-a.h||a.i-b.i).map(x=>x.el);
   let same=true;
   for(let i=0;i<order.length;i++){if(order[i]!==cards[i]){same=false;break;}}
   if(same)return;
   const scroll=parent.scrollLeft;
   const marker=document.createComment("heart-order");
   parent.insertBefore(marker,kids[slots[0]]);
   order.forEach(el=>parent.insertBefore(el,marker));
   marker.remove();
   /* إعادة الترتيب بتخلي المتصفح يزحّق الشريط (scroll anchoring) فبنرجّعه مكانه */
   if(typeof scroll==="number")parent.scrollLeft=scroll;
  });
 }
 function refresh(){
  /* «كل الأماكن»: إعادة رسم عشان الترتيب يتبع القلوب بعد أي قلب جديد. */
  if(location.pathname.replace(/\/$/,"")==="/places"&&typeof renderAllPlacesPage==="function")renderAllPlacesPage();
  document.querySelectorAll(".rate-heart").forEach(paintBox);
  decorate();
  sortAll();
  /* لو الزائر واقف على «المفضلة»، الكروت لازم تتغير مع كل قلب جديد أو متشال. */
  if(typeof savedOnly!=="undefined"&&savedOnly&&typeof renderPlacePills==="function")renderPlacePills();
 }
 /* الواجهة بتسأل هنا: إيه المحفوظ على الجهاز ده، عشان فلتر «المفضلة». */
 window.amakenHearts={
  isSaved:key=>!!(mine[key]&&mine[key].heart),
  count:key=>heartsOf(key),
  keys:()=>Object.keys(mine).filter(key=>mine[key]&&mine[key].heart),
  refresh:()=>refresh()
 };
 async function send(key,heart){
  if(!ensureDevice()||busy[key])return false;
  busy[key]=true;
  try{
   const res=await fetch("/api/ratings",{method:"POST",headers:{"content-type":"application/json","x-amk-device":device},body:JSON.stringify({key,heart})});
   const out=await res.json().catch(()=>null);
   if(!out||!out.ok)return false;
   items[key]=out.item;
   mine[key]=out.mine;
   refresh();
   return true;
  }catch(e){return false;}
  finally{busy[key]=false;}
 }
 function tap(node){
  const box=node&&node.closest?node.closest(".rate-heart"):null;
  if(!box)return;
  const key=box.getAttribute("data-rate-key")||"";
  if(!key)return;
  const isMine=!!(mine[key]&&mine[key].heart);
  send(key,isMine?0:1);
 }
 document.addEventListener("click",event=>{
  const box=event.target.closest?event.target.closest(".rate-heart"):null;
  if(!box)return;
  event.preventDefault();
  event.stopPropagation();
  tap(box);
 },true);
 document.addEventListener("keydown",event=>{
  if(event.key!=="Enter"&&event.key!==" "&&event.key!=="Spacebar")return;
  const box=event.target.closest?event.target.closest(".rate-heart"):null;
  if(!box)return;
  event.preventDefault();
  tap(box);
 });
 function watch(){
  if(observer||!document.body)return;
  let timer=null;
  observer=new MutationObserver(()=>{
   clearTimeout(timer);
   timer=setTimeout(()=>{decorate();sortAll();},180);
  });
  observer.observe(document.body,{childList:true,subtree:true});
 }
 async function boot(){
  ensureDevice();
  try{
   const res=await fetch("/api/ratings",{headers:device?{"x-amk-device":device}:{}});
   const out=await res.json().catch(()=>null);
   if(out&&out.ok){
    items=out.items||{};
    mine=out.mine||{};
    loaded=true;
   }
  }catch(e){}
  if(!loaded)return;
  /* «كل الأماكن»: الرسم الأول بيحصل قبل وصول القلوب، فبنعيد رسمه بالترتيب الصح. */
  if(location.pathname.replace(/\/$/,"")==="/places"&&typeof renderAllPlacesPage==="function")renderAllPlacesPage();
  decorate();
  sortAll();
  watch();
 }
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",boot);
 else boot();
})();
/* أقرب مواعيد فاضية في الرئيسية: طلب واحد للجلسات اللي فيها حجز، وأول ٥ مواعيد فاضية.
   اللي جاي من إعلان بيدور على «إمتى» قبل «فين»، والشريط ده بيوصّله للحجز في دوسة. */
(function homeNextSlots(){
 const box=document.querySelector("#homeNextSlots");
 if(!box)return;
 const row=box.querySelector(".next-slots-row");
 if(!row)return;
 /* السطر بيفضل مكانه لو مفيش مواعيد، بدل ما القسم يختفي ويحرّك الصفحة كلها */
 const NEXT_SLOTS_EMPTY='<p class="next-slots-loading">مفيش مواعيد فاضية معلنة دلوقتي. شوف كل الجلسات.</p>';
 const bookable=sessions.filter(s=>isLiveSession(s)&&(s.heroBookBar||legacyBookingPhone(s))).map(s=>s.id);
 if(!bookable.length){box.hidden=true;return;}
 const sessionOf=item=>sessions.find(s=>s.id===item.id)||{};
 const placeOf=item=>{const s=sessionOf(item);const p=getSessionPlace(s)||{};return p.name||s.name||item.id;};
 const timeKey=item=>item.date+"|"+item.time;
 const byTime=(x,y)=>(x.date+" "+String(x.time).padStart(5,"0")).localeCompare(y.date+" "+String(y.time).padStart(5,"0"));
 fetch("/api/bookings/calendar?sessions="+encodeURIComponent(bookable.join(",")))
  .then(r=>r.ok?r.json():null)
  .then(async data=>{
   if(!data||!Array.isArray(data.items)){row.innerHTML=NEXT_SLOTS_EMPTY;return;}
   const sorted=data.items.filter(item=>item&&item.date&&item.time).sort(byTime);
   if(!sorted.length){row.innerHTML=NEXT_SLOTS_EMPTY;return;}
   /* الرد المجمّع بيدي ميعاد واحد لكل جلسة (الميعاد المفضل للمصور)، مش كل الأوقات الفاضية.
      عشان كده بنسأل أول ست جلسات (مكان مختلف لكل واحدة) عن يومها كامل، ونبني القايمة
      من الأوقات الفاضية الحقيقية بس — مفيش ميعاد بيتألف. */
   const seenPlace=new Set();
   const candidates=[];
   sorted.forEach(item=>{const p=placeOf(item);if(seenPlace.has(p))return;seenPlace.add(p);if(candidates.length<8)candidates.push(item);});
   /* سقف زمن لكل طلب: لو مكانش رد في ثانيتين بنستخدم الميعاد اللي جاي من الرد المجمّع،
      والشريط ما يعلّقش عشان مكان بطيء. */
   const withTimeout=(promise,ms)=>Promise.race([promise,new Promise(resolve=>setTimeout(()=>resolve(null),ms))]);
   const fallback=item=>[{id:item.id,date:item.date,time:item.time}];
   const detailed=await Promise.all(candidates.map(item=>
    withTimeout(
     fetch("/api/bookings/availability?session="+encodeURIComponent(item.id)+"&date="+encodeURIComponent(item.date))
      .then(r=>r.ok?r.json():null)
      .then(day=>{
       const list=day&&Array.isArray(day.slots)?day.slots.filter(slot=>slot&&slot.available&&slot.time):[];
       if(!list.length)return fallback(item);
       return list.map(slot=>({id:item.id,date:item.date,time:slot.time}));
      })
      .catch(()=>fallback(item)),
     2000
    ).then(value=>value||fallback(item))
   ));
   const pool=[].concat.apply([],detailed).sort(byTime);
   /* ميعاد مختلف في كل كارت، ومكان مختلف الأول؛ وبعدين نكمّل بمواعيد تانية لنفس الأماكن. */
   const picks=[];
   const usedTime=new Set();
   const usedPlace=new Set();
   pool.forEach(item=>{
    if(picks.length>=5)return;
    const t=timeKey(item),place=placeOf(item);
    if(usedTime.has(t)||usedPlace.has(place))return;
    usedTime.add(t);usedPlace.add(place);picks.push(item);
   });
   pool.forEach(item=>{
    if(picks.length>=5)return;
    const t=timeKey(item);
    if(usedTime.has(t))return;
    usedTime.add(t);picks.push(item);
   });
   const rows=picks.sort(byTime);
   if(!rows.length){row.innerHTML=NEXT_SLOTS_EMPTY;return;}
   /* كارتين أو واحد مايتقروش كشريط مقطوع: بيتوسّطوا بعرض كارت مريح. */
   row.classList.toggle("is-few",rows.length<3);
   row.innerHTML=rows.map(item=>{
    const session=sessionOf(item);
    const place=placeOf(item)||session.name||"";
    const day=typeof cairoDayLabel==="function"?cairoDayLabel(item.date):item.date;
    const clock=typeof bookingTimeLabel==="function"?bookingTimeLabel(item.time):item.time;
    return '<a class="next-slot-chip" href="/sessions/'+encodeURIComponent(item.id)+'/"><b>'+escapePlaceHtml(place)+'</b><span>'+escapePlaceHtml(day)+' · '+escapePlaceHtml(clock)+'</span></a>';
   }).join("");
   box.hidden=false;
  })
  .catch(()=>{row.innerHTML=NEXT_SLOTS_EMPTY;});
})();

/* سطر «الحجز» في صفحة المكان: بيتفتح بس لو المكان ليه مواعيد مفعّلة على السيرفر.
   الصفحة بترسم محتواها بعد تحميل السكربت، فبنحاول أكتر من مرة بدل مرة واحدة. */
(function showBookablePlaces(){
 let places=null;
 const apply=()=>{
  const rows=Array.prototype.slice.call(document.querySelectorAll("[data-book-fact]"));
  if(!rows.length||!places)return;
  rows.forEach(row=>{if(places.has(row.getAttribute("data-book-fact")))row.hidden=false;});
 };
 const load=()=>fetch("/api/bookings/places").then(r=>r.ok?r.json():null).then(data=>{
  places=new Set((data&&data.places)||[]);
  apply();
 }).catch(()=>{});
 load();
 [300,1200,2500].forEach(ms=>setTimeout(apply,ms));
})();

/* ─────────── «عندك معلومة عن المكان؟»: فورم مساهمة في آخر صفحات الأماكن ───────────
   الصفحة اللي الفورم فيها هي اللي بتتبعت مع الطلب. كل حاجة بتوصل للوحة وبتتراجع،
   ومفيش حاجة بتتنشر لوحدها. */
function mountContribution(root, opts){
  if(!root)return;
  const o=opts||{};
  const OWNER_LINE="مسؤول المكان؟ ابعتلنا عرض أو صور";
  const OWNER_BACK="رجوع لمعلومة عن المكان";
  const inner=
    (o.lead?'<p class="contrib-lead">'+o.lead+'</p>':'')+
    (o.owner===false?'':'<p class="contrib-owner"><button type="button" class="contrib-owner-btn" id="contribOwner">'+OWNER_LINE+'</button></p>')+
    '<form class="share-form" id="contribForm" novalidate>'+
    (o.askPlace?'<div class="share-field share-field-wide"><label for="cnPlace">اسم المكان <span>*</span></label><input id="cnPlace" maxlength="120" placeholder="اسم المكان اللي بتتكلم عنه"></div>':'')+
    '<fieldset class="share-field share-field-wide contrib-role"><legend>صفتك <span>*</span></legend>'+
    '<div class="contrib-role-row">'+
    '<label class="contrib-role-opt"><input type="radio" name="cnRole" value="place-owner"><span>مسؤول المكان</span></label>'+
    '<label class="contrib-role-opt"><input type="radio" name="cnRole" value="photographer"><span>مصور</span></label>'+
    '<label class="contrib-role-opt"><input type="radio" name="cnRole" value="past-experience"><span>تجربة سابقة</span></label>'+
    '</div><p class="field-error" id="cnRoleError" role="alert" hidden></p></fieldset>'+
    '<div class="share-field share-field-wide"><label for="cnBody">التفاصيل <span>*</span></label><textarea id="cnBody" maxlength="800" rows="4" placeholder="اكتب المعلومة أو التصحيح بالتفصيل"></textarea></div>'+
    '<div class="share-field"><label for="cnName">اسمك <span>*</span></label><input id="cnName" maxlength="60" autocomplete="name"><p class="field-error" id="cnNameError" role="alert" hidden></p></div>'+
    '<div class="share-field"><label for="cnContact">رقم التليفون <span>*</span></label><input id="cnContact" type="tel" inputmode="tel" dir="ltr" maxlength="20" placeholder="01xxxxxxxxx" autocomplete="tel"><p class="field-error" id="cnContactError" role="alert" hidden></p></div>'+
    '<div id="contribOwnerFields" hidden>'+
    '<div class="share-field"><label for="cnPrice">سعر العرض (اختياري)</label><input id="cnPrice" maxlength="40" placeholder="مثال: 1500 جنيه للجلسة"></div>'+
    '<div class="share-field share-field-wide"><label for="cnPhotos">لينك الصور على درايف (اختياري)</label><input id="cnPhotos" dir="ltr" maxlength="300" placeholder="https://drive.google.com/..."></div>'+
    '<p class="contrib-owner-hint">اكتب سعر العرض أو لينك الصور — واحد منهم على الأقل.</p>'+
    '</div>'+
    '<div class="share-actions"><div class="tile-row"><button class="tile tile-primary share-submit" type="submit"><span class="tile-ico">'+(typeof TILE!=="undefined"?TILE.chat:"")+'<span class="tile-lbl">ابعت المشاركة</span></span></button></div><p class="share-note">الاسم ووسيلة التواصل بيوصلوا للإدارة بس، ومش بيتنشروا على الموقع.</p></div>'+
    '<p class="share-message" id="contribMessage" role="alert" aria-live="polite" hidden></p></form>';
  root.innerHTML='<section class="section-wrap contrib-section'+(o.sheet?" contrib-section-sheet":"")+'" id="contribSection">'+inner+'</section>';
  const form=root.querySelector("#contribForm");
  const message=root.querySelector("#contribMessage");
  const say=(text,tone)=>{ message.hidden=false; message.className="share-message"+(tone?" "+tone:""); message.textContent=text; };
  const ownerBtn=root.querySelector("#contribOwner");
  const ownerFields=root.querySelector("#contribOwnerFields");
  let ownerMode=!!o.initialOwner;
  const setOwner=(on)=>{
    ownerMode=on;
    if(ownerFields)ownerFields.hidden=!on;
    if(ownerBtn)ownerBtn.textContent=on?OWNER_BACK:OWNER_LINE;
  };
  if(ownerBtn)ownerBtn.addEventListener("click",()=>setOwner(!ownerMode));
  root.querySelectorAll('input[name="cnRole"]').forEach(radio=>radio.addEventListener("change",()=>{
    const err=root.querySelector("#cnRoleError"); if(err){err.hidden=true;err.textContent="";}
  }));
  ["#cnName","#cnContact"].forEach(sel=>{
    const field=root.querySelector(sel);
    const err=root.querySelector(sel+"Error");
    if(field&&err)field.addEventListener("input",()=>{err.hidden=true;err.textContent="";});
  });
  setOwner(ownerMode);
  form.addEventListener("submit",async event=>{
    event.preventDefault();
    const body=String(root.querySelector("#cnBody").value||"").trim();
    const place=o.askPlace?String(root.querySelector("#cnPlace").value||"").trim():"";
    const price=ownerMode?String(root.querySelector("#cnPrice").value||"").trim():"";
    const photos=ownerMode?String(root.querySelector("#cnPhotos").value||"").trim():"";
    if(o.askPlace&&place.length<2)return say("اكتب اسم المكان.","error");
    const nameValue=String(root.querySelector("#cnName").value||"").trim();
    const phoneValue=String(root.querySelector("#cnContact").value||"").trim();
    const nameError=root.querySelector("#cnNameError");
    const phoneError=root.querySelector("#cnContactError");
    const showFieldError=(el,text)=>{
      if(!el)return;
      el.hidden=!text; el.textContent=text||"";
      const field=el.previousElementSibling;
      if(field&&field.tagName==="INPUT")field.setAttribute("aria-invalid",text?"true":"false");
    };
    const phoneDigits=phoneValue.replace(/[\s\-()]/g,"");
    const phoneOk=/^01\d{9}$/.test(phoneDigits)||/^\+20\d{10}$/.test(phoneDigits)||/^0020\d{10}$/.test(phoneDigits);
    const roleInput=root.querySelector('input[name="cnRole"]:checked');
    const roleValue=roleInput?roleInput.value:"";
    const roleError=root.querySelector("#cnRoleError");
    showFieldError(roleError,roleValue?"":"اختار صفتك: مسؤول المكان، مصور، أو تجربة سابقة.");
    showFieldError(nameError,nameValue.length<2?"اكتب اسمك (حرفين على الأقل).":"");
    showFieldError(phoneError,phoneOk?"":"اكتب رقم تليفون مصري صحيح زي 01012345678.");
    if(!roleValue||nameValue.length<2||!phoneOk){
      const firstBad=!roleValue?root.querySelector('input[name="cnRole"]'):(nameValue.length<2?root.querySelector("#cnName"):root.querySelector("#cnContact"));
      if(firstBad&&firstBad.focus)firstBad.focus({preventScroll:true});
      return;
    }
    if(body.length<10)return say("اكتب التفاصيل (١٠ حروف على الأقل).","error");
    if(ownerMode&&!price&&!photos)return say("اكتب سعر العرض أو لينك الصور — واحد منهم على الأقل.","error");
    if(ownerMode&&photos&&!/^https:\/\/(drive|docs)\.google\.com\//i.test(photos))return say("لينك الصور لازم يكون لينك جوجل درايف يبدأ بـ https://.","error");
    const button=form.querySelector("button[type=submit]");
    if(button)button.disabled=true;
    say("جارٍ إرسال المشاركة…");
    try{
      const response=await fetch("/api/contributions",{method:"POST",credentials:"same-origin",headers:{"content-type":"application/json"},body:JSON.stringify({
        pagePath:o.path||location.pathname,
        pageTitle:o.title||document.title,
        kind:ownerMode?"owner":"info",
        role:roleValue,
        place:o.askPlace?place:String(o.placeName||"").trim(),
        body,
        price,
        driveLink:photos,
        name:nameValue,
        contact:phoneValue
      })});
      let data={};
      try{ data=await response.json(); }catch{}
      if(!response.ok)return say(data.error||"مقدرناش نسجل المشاركة. جرّب تاني.","error");
      form.reset();
      setOwner(!!o.initialOwner);
      /* المشاركة بتتسجل في اللوحة زي ما هي، وبعدها بنفتح واتساب بوت أماكن برسالة قصيرة
         فيها اسم المكان — عشان اللي بعت ياخد رد فوري بدل السكوت. */
      const roleLabel={ "place-owner":"مسؤول المكان", "photographer":"مصور", "past-experience":"تجربة سابقة" }[roleValue]||"";
      const placeName=String(o.placeName||"").trim();
      const waText="اقتراح تعديل على "+(placeName||"مكان على أماكن")+(roleLabel?" — "+roleLabel:"");
      const waUrl="https://wa.me/201065234640?text="+encodeURIComponent(waText);
      say("وصلتنا مشاركتك، وفريق أماكن هيراجعها قبل ما تتنشر.","success");
      const link=document.createElement("a");
      link.className="contrib-wa-link";
      link.href=waUrl;
      link.target="_blank";
      link.rel="noopener";
      link.textContent="كمّل على واتساب";
      message.append(" ");
      message.append(link);
      try{ window.open(waUrl,"_blank","noopener"); }catch{}
    }catch{
      say("النت قطع والمشاركة مجابتش. جرّب تاني.","error");
    }finally{
      if(button)button.disabled=false;
    }
  });
}

/* ── كل ما يخص كريم بالإنجليزية (قرار مسعد، ٢٩ ديسمبر) ───────────────────────
   صفحات كريم بس — الخمس جلسات وصفحته وصفحة البورتفوليو — بيتحوّل إطارها لإنجليزي
   كامل: اللغة والاتجاه، القوايم، الفوتر، الشرائط، وكل ليبل عربي جوه الصفحة.
   أي صفحة تانية على الموقع بتفضل عربي زي ما هي، من غير أي لمس. */
const KAREM_EN_ROUTE=/^\/(sessions\/desert-rose-(pink-dress|couples|mother-and-son|family-sunset|family)|places\/desert-rose-place|photographers\/karem-ahmed)(\/|$)/;
const KAREM_EN_TEXT=[
 ["أماكن وحكايات","Places & stories"],
 ["أماكن التصوير","Places"],
 ["كل الأماكن","All places"],
 ["عن المشروع","About"],
 ["أسئلة شائعة","FAQ"],
 ["أماكن حسب المنطقة","Places by area"],
 ["المعادي","Maadi"],
 ["مدينة نصر","Nasr City"],
 ["الجيزة","Giza"],
 ["كل المناطق","All areas"],
 ["اكتشف","Discover"],
 ["شارك","Share"],
 ["إضافة مكان","Add a place"],
 ["فريق التصوير","Photographers"],
 ["انضم لفريق التصوير","Join the team"],
 ["كل الجلسات","All sessions"],
 ["خطة النشر","Publishing plan"],
 ["اقتراح تعديل","Suggest an edit"],
 ["أماكن تستحق أن تُحكى.","Places worth telling."],
 ["أماكن · جلسة تصوير","AMAKEN · PHOTO SESSION"],
 ["أحسن وقت للتصوير","Best time to shoot"],
 ["الشروق","Sunrise"],
 ["الغروب","Sunset"],
 ["أحسن ضوء الصبح","Best morning light"],
 ["أحسن ضوء قبل الغروب","Best light before sunset"],
 ["آخر ضوء طبيعي","Last natural light"],
 ["محسوبة لمكان التصوير النهاردة، وبتتغير مع الفصول.","Calculated for this location today, and it shifts with the seasons."],
 ["صور من الجلسة","Photographs from the session"],
 ["المكان","The place"],
 ["المصور","The photographer"],
 ["الاتجاهات على خرائط جوجل","Directions on Google Maps"],
 ["صفحة المكان","The place page"],
 ["اسحب يمينًا أو يسارًا للتنقل بين الصور","Swipe left or right to move between photos"],
 ["طريق القرى (فيلدج رود)، الغردقة، محافظة البحر الأحمر","Desert Rose Resort, Village Road, Hurghada, Red Sea"],
 ["لقطات","Shots"],
 ["التنقل الرئيسي","Main navigation"],
 ["قائمة التنقل","Menu"],
 ["المكان والمصور","The place and the photographer"],
 ["روابط الموقع","Site links"],
 ["عارض صور الألبوم","Photo viewer"],
 ["إغلاق","Close"],
 ["الصورة السابقة","Previous photo"],
 ["الصورة التالية","Next photo"],
 ["عن المكان","About the place"],
 ["حقائق المكان","Place facts"],
 ["نوع المكان","Type of place"],
 ["مواعيد المكان","Opening hours"],
 ["من ١٢ الضهر لـ ١٠ بالليل","12:00 – 22:00"],
 ["المنطقة","Area"],
 ["جلسات مصورة هنا","Sessions shot here"],
 ["مصورون صوروا هنا","Photographers who shot here"],
 ["الحجز","Booking"],
 ["متاح من الموقع","Available on the site"],
 ["اقتراح تعديل عن المكان","Suggest an edit for this place"],
 ["قريب مني","Near me"],
 ["جلسات التصوير في","Photo sessions at"],
 ["صور من","Photographs from"],
 ["موقع المكان","Where it is"],
 ["مكان تصوير","Photography place"],
 ["الموقع قيد التأكيد","Location being confirmed"],
 ["احجز موعد","Book a session"],
 ["شوف الجلسات","See the sessions"],
 ["عن الجلسة","About the session"],
 ["تفاصيل الجلسة","Session details"],
 ["صور المكان","Photographs of the place"],
 ["أماكن · مكان تصوير","AMAKEN · PHOTOGRAPHY PLACE"],
 ["منتجع","Resort"],
 ["الغردقة","Hurghada"],
 ["أقرب ميعاد فاضي","Next free slot"],
 ["بورتفوليو","Portfolio"],
 ["كريم أحمد","Karem Ahmed"],
 ["في ديزرت روز","at Desert Rose"],
 ["عرض البورتفوليو","Open the portfolio"],
 ["صفحة المصور كريم أحمد","Karem Ahmed's page"],
 ["المسافة منك","Distance from you"],
 ["الاتجاهات","Directions"],
 ["أماكن قريبة","Nearby places"],
 ["منتجع ديزرت روز على ساحل البحر الأحمر في الغردقة. الصور المعروضة من جلسات المصور Karem Ahmed","Desert Rose Resort on the Red Sea coast in Hurghada. The photographs here are from Karem Ahmed's sessions."],
["شوف الجلسة","See the photos"],["افتح صور الجلسة","Open the session photos"],["إزاي الحجز بيمشي","How booking works"],["إغلاق","Close"],["الصورة التالية","Next photo"],["الصورة السابقة","Previous photo"],["المكان والمصور","The place and the photographer"],["عارض صور الألبوم","Photo viewer"],["أيام فيها مواعيد فاضية","Days with free times"],["إزاي تحجز","How to book"],["الميعاد محفوظ ليك","Your time is held for you"],
 ["فكّرني قبل المناسبة","Remind me before the date"],
 ["اكتب التاريخ: يوم / شهر / سنة","Date: day / month / year"],
 ["صورة من الجلسة","Photo from the session"],
 ["القاهرة","Cairo"],
 ["الجيزة وأوسيم","Giza and Ausim"],
 ["الإيميل","Email"],
 ["تاريخ المناسبة","Event date"],
 ["فكّرني","Remind me"],
 ["اكتب إيميلك وتاريخ مناسبك، ونبعتلك تذكير قبلها بأسبوعين.","Leave your email and the date, and we will remind you two weeks before."],
 ["الإيميل للتذكير بس، ومش بنستخدمه في أي حاجة تانية. ولو غيرت رأيك، رد على الرسالة بكلمة «إلغاء».","We only use the email for this reminder. Changed your mind? Reply with \"stop\"."]
];
const karemEnMap=new Map(KAREM_EN_TEXT);
const karemClean=value=>String(value??"").replace(/[\u2066-\u2069\u200e\u200f]/g,"").replace(/\s+/g," ").trim();
const karemDigits=value=>String(value).replace(/[\u0660-\u0669]/g,d=>String(d.charCodeAt(0)-0x0660));
function karemEnglish(value){
 const raw=String(value??"");
 const t=karemClean(raw);
 if(!t||!/[\u0600-\u06FF]/.test(t))return null;
 if(karemEnMap.has(t))return karemEnMap.get(t);
 let m;
 if((m=t.match(/^(\d+)\s*صورة$/)))return m[1]+" photographs";
 if((m=t.match(/^(\d+)\s*صور$/)))return m[1]+" photographs";
 if((m=t.match(/^تصوير\s+(.+)$/)))return "Photographed by "+m[1];
 if((m=t.match(/^(\d+)\s*جلسات لـ\s*(.+?)\s*على أماكن$/)))return m[1]+" sessions by "+m[2]+" on Amaken";
 if((m=t.match(/^كل جلسات\s+(.+)$/)))return "All of "+m[1]+"'s sessions";
 if((m=t.match(/^من\s+(.+?)\s+لـ\s+(.+)$/)))return "From "+karemClock(m[1])+" to "+karemClock(m[2]);
 if((m=t.match(/^نافذة الضوء الحلو من\s+(.+?)\s+لـ\s+(.+)$/)))return "Golden light window from "+karemClock(m[1])+" to "+karemClock(m[2]);
 if((m=t.match(/^افتح الصورة\s+(\d+)\s+من\s+(\d+)$/)))return "Open photo "+m[1]+" of "+m[2];
 if((m=t.match(/^جلسات\s+(.+)$/)))return m[1]+"'s sessions";
 if((m=t.match(/^شوف الجلسات\s*\((\d+)\)$/)))return "See the sessions ("+m[1]+")";
 if((m=t.match(/^كريم أحمد · (\d+) صورة$/)))return "Karem Ahmed · "+m[1]+" photographs";
 if((m=t.match(/^(\d+)\s*جلسات$/)))return m[1]+" sessions";
 if((m=t.match(/^([\u0660-\u0669\d]+) كم من هنا$/)))return karemDigits(m[1])+" km away";
 /* aria-labels اللي بتتبني ببادئة عربية: زرار القلب وخريطة المكان. */
 if((m=t.match(/^ضيف قلب لـ(.+)$/)))return "Rate "+m[1];
 if((m=t.match(/^شيل القلب من (.+)$/)))return "Remove rating for "+m[1];
 if((m=t.match(/^خريطة موقع (.+?)، اضغط للاتجاهات$/)))return "Map of "+m[1]+", tap for directions";
 if((m=t.match(/^خريطة موقع (.+)$/)))return "Map of "+m[1];
 if(/^[\u0660-\u0669\d]{1,2}:[\u0660-\u0669\d]{2}\s*(صباحًا|عصرًا|مساءً|ظهرًا)$/.test(t))return karemClock(t);
 return null;
}
function karemClock(value){
 const t=karemClean(value);
 const m=t.match(/^([\u0660-\u0669\d]{1,2}):([\u0660-\u0669\d]{2})\s*(صباحًا|عصرًا|مساءً|ظهرًا)?$/);
 if(!m)return t;
 let hour=Number(karemDigits(m[1]));
 const min=m[2].replace(/[\u0660-\u0669]/g,d=>String(d.charCodeAt(0)-0x0660));
 let suffix="";
 if(m[3]==="عصرًا"||m[3]==="مساءً")suffix="PM";
 else if(m[3]==="صباحًا")suffix="AM";
 else if(m[3]==="ظهرًا")suffix="PM";
 if(suffix==="PM"&&hour>12)hour-=12;
 if(suffix==="AM"&&hour===12)hour=12;
 return hour+":"+min+(suffix?" "+suffix:"");
}
function translateKaremPage(){
 if(!KAREM_EN_ROUTE.test(location.pathname))return;
 document.documentElement.lang="en";
 document.documentElement.dir="ltr";
 const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
 const nodes=[];
 let node;
 while((node=walker.nextNode()))nodes.push(node);
 for(const textNode of nodes){
   const done=karemEnglish(textNode.textContent);
   if(done!==null)textNode.textContent=done;
 }
 document.querySelectorAll("[aria-label]").forEach(el=>{
   const done=karemEnglish(el.getAttribute("aria-label"));
   if(done!==null)el.setAttribute("aria-label",done);
 });
 /* الصور وحقول التاريخ كمان: alt إنجليزي، وlang إنجليزي على input التاريخ. */
 document.querySelectorAll("img[alt]").forEach(el=>{
   const done=karemEnglish(el.getAttribute("alt"));
   if(done!==null)el.setAttribute("alt",done);
 });
 document.querySelectorAll('input[type="date"]').forEach(el=>{
   el.setAttribute("lang","en-GB");
   el.removeAttribute("aria-describedby");
 });
 /* عنوان التاب إنجليزي كمان: setPageTitle بيرجّعه عربي بعد التحميل. */
 const karemTitle=(()=>{
  const m=location.pathname.match(/^\/sessions\/(desert-rose-[a-z-]+)\/?$/);
  if(m){const s=sessions.find(x=>x.id===m[1]);return s?(publicCopy(s.name)+" | Karem Ahmed | Amaken"):null;}
  if(/^\/places\/desert-rose-place\/?$/.test(location.pathname))return "Desert Rose Resort, Hurghada | Amaken";
  if(/^\/photographers\/karem-ahmed\/showcase\/?$/.test(location.pathname))return "The Desert Rose Portfolio | Karem Ahmed | Amaken";
  if(/^\/photographers\/karem-ahmed\/?$/.test(location.pathname))return "Karem Ahmed | Photographer | Amaken";
  return null;
 })();
 if(karemTitle&&document.title!==karemTitle)document.title=karemTitle;
}
translateKaremPage();
setTimeout(translateKaremPage,400);
setTimeout(translateKaremPage,1500);
/* القوايم وسطر المناطق في الفوتر بيترسموا تاني بعد التحميل (وقت التمرير أو تغيير
   المقاس)، فبنعيد الترجمة كل ما حاجة في الصفحة تتغير. الترجمة مش بتلمس النص
   الإنجليزي، فالحلقة بتقف لوحدها. */
if(KAREM_EN_ROUTE.test(location.pathname)){
 let karemTimer=0;
 new MutationObserver(()=>{
  clearTimeout(karemTimer);
  karemTimer=setTimeout(translateKaremPage,60);
 }).observe(document.body,{childList:true,subtree:true,characterData:true});
}


/* شرط حجز القاعة على صفحة المكان (فيلا الوزير): صفحة المكان مش بتعدّي على ماركب الجلسة،
   فالملاحظة بتتحقن هنا لوحدها بعد ما الصفحة تترسم. نفس كلام صفحتي الجلسة. */
(function wazirHallNoticePlace(){
  const path=location.pathname.replace(/\/+$/,"")+"/";
  if(!/^\/places\/villa-wazir-place\/$/.test(path))return;
  const text="التصوير جوّه فيلا الوزير مش متاح إلا لو حجزت القاعة اللي جوّه الفيلا. وحجز القاعة بيتم مع المكان مباشرة، مش من خلال أماكن.";
  const insert=()=>{
    const main=document.querySelector("main");
    if(!main||main.querySelector(".booking-notice"))return false;
    const notice=document.createElement("p");
    notice.className="booking-notice";
    notice.textContent=text;
    /* ماينفعش نحطها في main فاضي: الصفحة بترسم بعده والرسم بيمسحها. لازم الغلاف يكون موجود. */
    const hero=main.querySelector(".cover-v2,.place-hero,.hero-v2,.s2-hero,.session-hero")||main.querySelector("section");
    if(!hero||!hero.parentElement)return false;
    hero.parentElement.insertBefore(notice,hero.nextSibling);
    return true;
  };
  insert();
  let tries=0;
  const tick=()=>{if(insert()||++tries>120)return;setTimeout(tick,120);};
  tick();
  if(typeof MutationObserver!=="undefined"){
    const seen=new MutationObserver(()=>{insert();});
    seen.observe(document.body,{childList:true,subtree:true});
    setTimeout(()=>seen.disconnect(),20000);
  }
})();

/* حماية الصور (طلب مسعد، ١ يناير): كليك يمين وسحب مقفولين على الصور بس.
   مش بنلمس تحديد النص ولا السكرول ولا اللايتبوكس ولا السحب بين الصور. */
(function(){
  var isImg = function(t){ return !!(t && t.tagName === "IMG"); };
  document.addEventListener("contextmenu", function(e){ if(isImg(e.target)) e.preventDefault(); }, true);
  document.addEventListener("dragstart", function(e){ if(isImg(e.target)) e.preventDefault(); }, true);
  var harden = function(img){ if(img && img.tagName === "IMG" && !img.hasAttribute("draggable")) img.setAttribute("draggable", "false"); };
  document.addEventListener("DOMContentLoaded", function(){
    [].forEach.call(document.images, harden);
    if(window.MutationObserver){
      new MutationObserver(function(muts){
        muts.forEach(function(m){ [].forEach.call(m.addedNodes || [], function(n){
          if(n && n.nodeType === 1){ if(n.tagName === "IMG") harden(n); else if(n.querySelectorAll) [].forEach.call(n.querySelectorAll("img"), harden); }
        }); });
      }).observe(document.documentElement, {childList:true, subtree:true});
    }
  });
})();
