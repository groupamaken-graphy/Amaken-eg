const sessions=[
{id:"mosheer",coordinates:[30.0175171,31.3825366],name:"مسجد المشير طنطاوي",area:"محور المشير طنطاوي · التجمع الخامس، القاهرة",map:"https://www.google.com/maps/search/?api=1&query=30.0175171%2C31.3825366",category:"قاعات ومعمار",kind:"ARCHITECTURE & ELEGANCE"},
{id:"flamingo",coordinates:[30.1022778,31.2466544],name:"فلامنجو لوكيشن",area:"القاهرة · العنوان التفصيلي قيد التأكيد",map:"https://www.google.com/maps/search/?api=1&query=30.1022778%2C31.2466544",category:"فيلات وحدائق",kind:"PHOTOGRAPHY LOCATION"},
{id:"rehana",coordinates:[29.9598171,31.1775049],name:"فيلا ريحانة",area:"حرّانية سقارة، قسم الجيزة، محافظة الجيزة",map:"https://www.google.com/maps/search/?api=1&query=29.9598171%2C31.1775049",category:"فيلات وحدائق",kind:"VILLA SESSION"},
{id:"laura",coordinates:[30.0817658,31.3806253],name:"قاعة لورا",area:"داخل حديقة روكيت (حديقة المدفعية سابقًا)، شارع الصاعقة، أمام كوبري الجيش المصري، مدخل مساكن شيراتون، الماظة/النزهة، القاهرة.",map:"https://www.google.com/maps/search/?api=1&query=30.0817658%2C31.3806253",category:"قاعات ومعمار",kind:"EVENT VENUE"},
{id:"panorama",coordinates:[30.0527055,31.3010154],name:"قاعة بانوراما نادي السكة الحديد",area:"نادي السكة الحديد، الحي الثاني، مدينة نصر، القاهرة · الرمز الجغرافي 3832+3CJ",map:"https://www.google.com/maps/search/?api=1&query=30.0527055%2C31.3010154",category:"قاعات ومعمار",kind:"PANORAMIC VENUE"},
{id:"plaza",coordinates:[30.0520596,31.3270784],name:"بلازا لوكيشن",area:"الحي السابع، مدينة نصر، القاهرة",map:"https://www.google.com/maps/search/?api=1&query=30.0520596%2C31.3270784",category:"أماكن مفتوحة",kind:"URBAN LOCATION"},
{id:"qasr",coordinates:[30.0583698,31.1656417],name:"لوكيشن القصر",area:"شارع سعد سليم، المظلات، داخل نادي اسكو، القاهرة. ملاحظة: دبوس الخرائط المنشور يعرض عنوانًا مختلفًا في منية السراج/الساحل؛ يُرجى التأكد قبل الزيارة.",map:"https://www.google.com/maps/search/?api=1&query=30.0583698%2C31.1656417",category:"قاعات ومعمار",kind:"CLASSIC LOCATION"},
{id:"villa",coordinates:[30.0598013,31.0972785],name:"فيلا لوكيشن",area:"أبو رواش، كرداسة، محافظة الجيزة · الرمز الجغرافي 335W+8P2",map:"https://www.google.com/maps/search/?api=1&query=30.0598013%2C31.0972785",category:"فيلات وحدائق",kind:"PRIVATE VILLA"},
{id:"madinaty",coordinates:[30.1018607,31.6113755],name:"مدينتي – مدخل 1",area:"البوابة الرئيسية لمدينتي (مدخل 1)، القاهرة الجديدة، محافظة القاهرة",map:"https://www.google.com/maps/search/?api=1&query=30.1018607%2C31.6113755",category:"أماكن مفتوحة",kind:"OPEN AIR"},
{id:"maadi-island",coordinates:[29.9657957,31.2393105],name:"جزيرة المعادي",area:"كورنيش النيل، كورنيش المعادي، أمام المجمع الطبي للقوات المسلحة بالمعادي، القاهرة، مصر.",map:"https://www.google.com/maps/search/?api=1&query=29.9657957%2C31.2393105",category:"أماكن مفتوحة",kind:"RIVERSIDE LOCATION"},
{id:"wazir",coordinates:[30.1314817,31.1769569],name:"فيلا الوزير",area:"كورنيش النيل، سقيل، مركز أوسيم، الجيزة · الرمز الجغرافي 45JG+HQW",map:"https://www.google.com/maps/search/?api=1&query=30.1314817%2C31.1769569",category:"فيلات وحدائق",kind:"LUXURY VILLA",imageFolder:"villa-wazir"}
];
const base="/photographers/ibrahim-matar";
const heroFiles={rehana:"11.webp",wazir:"01.webp",flamingo:"01.webp"};
const imageFolder=s=>s.imageFolder||s.id;
const hasLocalGallery=s=>s.id!=="mosheer";
const img=s=>`/images/sessions/${imageFolder(s)}/${heroFiles[s.id]||"cover.webp"}`;
const card=(s,vertical=false)=>`<a class="${vertical?"vertical-card":"session-card"}" href="/sessions/${s.id}/"><div class="card-photo"><img src="${img(s)}" alt="${s.name}" loading="lazy" decoding="async" onerror="this.remove()"><span class="photo-placeholder">A</span><span class="card-photo-tag">AMAKEN · SESSION</span></div><div class="card-meta"><small>${s.kind}</small><h3>${s.name}</h3><p>${s.area}</p><div class="card-open"><span>شاهد تفاصيل الجلسة</span><span>←</span></div></div></a>`;
const rail=document.querySelector("#homeSessions");
if(rail)rail.innerHTML=sessions.filter(hasLocalGallery).map(s=>card(s)).join("");
document.querySelectorAll("[data-scroll]").forEach(b=>b.addEventListener("click",()=>rail?.scrollBy({left:(b.dataset.scroll==="next"?1:-1)*310,behavior:"smooth"})));
document.querySelector("#year")?.replaceChildren(String(new Date().getFullYear()));
document.querySelector(".menu-toggle")?.addEventListener("click",()=>document.querySelector(".site-header").classList.toggle("menu-open"));
const placeGrid=document.querySelector("#placesGrid");
const searchInput=document.querySelector("#placeSearch");
const filterButtons=[...document.querySelectorAll("[data-place-filter]")];
let activePlaceFilter="all";
function renderPlaces(){
 if(!placeGrid)return;
 const q=(searchInput?.value||"").trim().toLocaleLowerCase("ar");
 const visible=sessions.filter(hasLocalGallery).filter(s=>(activePlaceFilter==="all"||s.category===activePlaceFilter)&&(!q||[s.name,s.area,s.category].join(" ").toLocaleLowerCase("ar").includes(q)));
 placeGrid.innerHTML=visible.length?visible.map(s=>card(s,true)).join(""):`<p class="places-empty">لا توجد أماكن تطابق بحثك. جرّب كلمة أخرى.</p>`;
 placeGrid.setAttribute("aria-live","polite");
}
filterButtons.forEach(b=>b.addEventListener("click",()=>{activePlaceFilter=b.dataset.placeFilter;filterButtons.forEach(x=>{x.classList.toggle("active",x===b);x.setAttribute("aria-pressed",String(x===b))});renderPlaceDirectory();renderPlacesMap()}));
searchInput?.addEventListener("input",()=>{renderPlaceDirectory();renderPlacesMap()});
renderPlaces();
const path=location.pathname;
if(path===base+"/"||path===base){document.title="إبراهيم مطر | Amaken";document.querySelector("main").innerHTML=`<section class="profile-hero"><p class="eyebrow">AMAKEN PHOTOGRAPHER · 01</p><h1>إبراهيم مطر</h1><p>جلسات تصوير تختار المكان بعناية، وتحوّل تفاصيله إلى جزء من الحكاية. اكتشف الأماكن والجلسات المتاحة.</p></section><section class="section-wrap"><div class="section-heading" style="padding-top:45px"><div><p class="eyebrow">THE PORTFOLIO</p><h2>جلسات التصوير</h2></div><span class="muted-note">${sessions.filter(hasLocalGallery).length} أماكن</span></div><div class="vertical-list">${sessions.filter(hasLocalGallery).map(s=>card(s,true)).join("")}</div></section>`;}
const match=path.match(/^\/sessions\/([^/]+)\/?$/);
if(match){const s=sessions.find(x=>x.id===match[1]);if(s){document.title=s.name+" | إبراهيم مطر — Amaken";const photoCount={rehana:36,flamingo:45,laura:28,"maadi-island":17,madinaty:23,qasr:24,panorama:28,plaza:28,villa:48,wazir:51}[s.id]||0;const folder=imageFolder(s);const availablePhotos=photoCount?Array.from({length:photoCount},(_,i)=>String(i+1).padStart(2,"0")+".webp"):["cover.webp"];document.querySelector("main").innerHTML=`<section class="detail-hero" style="--session-hero:url('${img(s)}')"><p class="eyebrow">IBRAHIM MATAR · PHOTOGRAPHY SESSION</p><h1>${s.name}</h1><p>${s.area}</p></section><section class="gallery" aria-label="معرض صور الجلسة">${availablePhotos.map((file,i)=>`<figure><img src="/images/sessions/${folder}/${file}" alt="${s.name} — صورة ${i+1}" loading="lazy" decoding="async" onerror="this.closest('figure').classList.add('image-missing')"><span class="photo-placeholder">A</span></figure>`).join("")}</section><div class="lightbox" id="photoLightbox" role="dialog" aria-modal="true" aria-label="عارض صور الألبوم"><button class="lightbox-close" type="button" aria-label="إغلاق">×</button><button class="lightbox-nav lightbox-prev" type="button" aria-label="الصورة السابقة">‹</button><img class="lightbox-image" alt=""><button class="lightbox-nav lightbox-next" type="button" aria-label="الصورة التالية">›</button><div class="lightbox-count" aria-live="polite"></div><p class="lightbox-hint">اسحب يمينًا أو يسارًا للتنقل بين الصور</p></div><p class="gallery-note">${photoCount?"معرض الصور — "+photoCount+" صورة.":"سيتم إضافة صور هذه الجلسة قريبًا."}</p><section class="detail-actions"><button class="primary-link" id="bookNow">حجز موعد 📅</button><a class="map-link" href="${s.map}" target="_blank" rel="noopener">عرض الموقع على الخريطة ↗</a><a class="map-link" href="${base}/">العودة إلى صفحة المصور</a></section><div class="booking-modal" id="bookingModal"><form class="booking-box" id="bookingForm"><button type="button" class="close-modal" aria-label="إغلاق">×</button><p class="eyebrow">BOOK YOUR SESSION</p><h2>حجز موعد تصوير</h2><p>أدخل بياناتك وسنرسل طلب الحجز مباشرة إلى المصور إبراهيم مطر عبر واتساب.</p><label for="clientName">الاسم</label><input id="clientName" name="name" required autocomplete="name" placeholder="اسمك بالكامل"><label for="eventDate">تاريخ المناسبة</label><input id="eventDate" name="date" type="date" required><label for="eventTime">الساعة</label><input id="eventTime" name="time" type="time" required><button class="primary-link" type="submit">تأكيد الحجز عبر واتساب ↗</button></form></div>`;
const modal=document.querySelector("#bookingModal");const bookButton=document.querySelector("#bookNow");const closeBooking=()=>{modal.classList.remove("open");bookButton.focus()};bookButton.onclick=()=>{modal.classList.add("open");document.querySelector("#clientName").focus()};document.querySelector(".close-modal").onclick=closeBooking;modal.addEventListener("click",e=>{if(e.target===modal)closeBooking()});document.addEventListener("keydown",e=>{if(e.key==="Escape"&&modal.classList.contains("open"))closeBooking()});
const lightbox=document.querySelector("#photoLightbox");
const lightboxImage=lightbox.querySelector(".lightbox-image");
const lightboxCount=lightbox.querySelector(".lightbox-count");
const gallery=document.querySelector(".gallery");
const galleryFigures=[...gallery.querySelectorAll("figure")].filter(fig=>!fig.classList.contains("image-missing"));
let photoIndex=0,touchStartX=0,touchStartY=0;
function showPhoto(i){
 if(!galleryFigures.length)return;
 photoIndex=(i+galleryFigures.length)%galleryFigures.length;
 const source=galleryFigures[photoIndex].querySelector("img");
 lightboxImage.src=source.currentSrc||source.src;
 lightboxImage.alt=source.alt||"صورة من ألبوم "+s.name;
 lightboxCount.textContent=(photoIndex+1)+" / "+galleryFigures.length;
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
gallery.addEventListener("click",e=>{
 const figure=e.target.closest("figure");
 if(!figure||!gallery.contains(figure)||figure.classList.contains("image-missing"))return;
 e.preventDefault();
 openLightbox(galleryFigures.indexOf(figure));
});
galleryFigures.forEach((figure,i)=>{
 figure.setAttribute("role","button");
 figure.setAttribute("tabindex","0");
 figure.setAttribute("aria-label","افتح الصورة "+(i+1)+" من "+galleryFigures.length);
 figure.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();openLightbox(i);}});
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
const eventDateInput=document.querySelector("#eventDate");const today=new Date();const localToday=[today.getFullYear(),String(today.getMonth()+1).padStart(2,"0"),String(today.getDate()).padStart(2,"0")].join("-");eventDateInput.min=localToday;
document.querySelector("#bookingForm").addEventListener("submit",e=>{e.preventDefault();if(!e.currentTarget.reportValidity())return;if(eventDateInput.value<localToday){eventDateInput.setCustomValidity("يرجى اختيار تاريخ اليوم أو تاريخ لاحق.");eventDateInput.reportValidity();eventDateInput.setCustomValidity("");return;}const f=new FormData(e.currentTarget);const msg=["طلب حجز جلسة تصوير — Amaken","المصور: إبراهيم مطر","الجلسة: "+s.name,"المكان: "+s.area,"اسم العميل: "+f.get("name"),"تاريخ المناسبة: "+f.get("date"),"الساعة: "+f.get("time")].join("\n");window.open("https://wa.me/201069216204?text="+encodeURIComponent(msg),"_blank","noopener");});}}


/* Place profiles — independent of photographer profiles */
const placeDirectory=[
{id:"el-makan",coordinates:[29.957548,31.1786054],name:"المكان",kind:"PHOTOGRAPHY LOCATION",category:"فيلات وحدائق",area:"العنوان التفصيلي قيد التأكيد",folder:null,session:null,description:"مساحة تصوير ضمن قائمة Group amaken. ستُستكمل تفاصيل المكان وصوره بعد مراجعة بياناته."},
{id:"porto-session",coordinates:[29.980815,31.231438],name:"Porto Session",kind:"RIVERSIDE LOCATION",category:"أماكن مفتوحة",area:"القاهرة · العنوان التفصيلي قيد التأكيد",folder:null,session:null,description:"مكان مدرج في قائمة Group amaken. نحتاج تثبيت العنوان والصور الخاصة به قبل نشر تفاصيل إضافية."},
{id:"golf-session",coordinates:null,name:"Golf Session – جولف سيشن",kind:"PHOTOGRAPHY LOCATION",category:"أماكن مفتوحة",area:"حديقة الجولف، بجوار كلية البنات، مدينة نصر، القاهرة",folder:null,session:null,description:"مكان تصوير مستقل وفق بيانات الدليل المتاحة. لم تُحدد إحداثيات دقيقة أو تُرفق صور بعد؛ ستُستكمل بياناته عند توفرها."},
{id:"flamingo-location",coordinates:[30.1022778,31.2466544],name:"فلامنجو لوكيشن",kind:"PHOTOGRAPHY LOCATION",category:"فيلات وحدائق",area:"القاهرة · العنوان التفصيلي قيد التأكيد",folder:"flamingo",session:"flamingo",description:"فلامنجو لوكيشن — تتوفر جلسة تصوير تضم 45 صورة مرتبطة بهذا المكان."},
{id:"villa-wazir-place",coordinates:[30.1314817,31.1769569],name:"فيلا الوزير",kind:"VILLA LOCATION",category:"فيلات وحدائق",area:"كورنيش النيل، سقيل، مركز أوسيم، محافظة الجيزة · الرمز الجغرافي 45JG+HQW",folder:"villa-wazir",session:"wazir",description:"فيلا الوزير من أماكن التصوير المدرجة في دليل Amaken. تتوفر في المستودع صور جلسة مرتبطة بهذا المكان."},
{id:"panorama-place",coordinates:[30.0527055,31.3010154],name:"قاعة بانوراما",kind:"EVENT VENUE",category:"قاعات ومعمار",area:"نادي السكة الحديد، الحي الثاني، مدينة نصر، القاهرة · الرمز الجغرافي 3832+3CJ",folder:"panorama",session:"panorama",description:"قاعة بانوراما داخل نادي السكة الحديد بمدينة نصر. تتوفر صور جلسة في مجلد المكان بالموقع."},
{id:"rehana-place",coordinates:[29.9598171,31.1775049],name:"فيلا ريحانة",kind:"VILLA SESSION",category:"فيلات وحدائق",area:"حرّانية سقارة، قسم الجيزة، محافظة الجيزة",folder:"rehana",session:"rehana",description:"فيلا ريحانا في منطقة حرّانية سقارة بالجيزة. الإحداثيات معتمدة من صاحب المشروع، وتُستخدم في خريطة المكان ورابط الاتجاهات."},
{id:"madinaty-place",coordinates:[30.1018607,31.6113755],name:"مدينتي – مدخل 1",kind:"OPEN AIR LOCATION",category:"أماكن مفتوحة",area:"البوابة الرئيسية لمدينتي (مدخل 1)، القاهرة الجديدة، محافظة القاهرة",folder:"madinaty",session:"madinaty",description:"نقطة التجمع المعتمدة لجلسة مدينتي هي مدخل 1 عند البوابة الرئيسية. تم تثبيت دبوس الخريطة ورابط الاتجاهات على الإحداثيات التي زوّدنا بها صاحب المشروع."},
{id:"maadi-island-place",coordinates:[29.9657957,31.2393105],name:"جزيرة المعادي",kind:"RIVERSIDE LOCATION",category:"أماكن مفتوحة",area:"كورنيش النيل، كورنيش المعادي، القاهرة",folder:"maadi-island",session:"maadi-island",description:"جزيرة المعادي من المواقع المفتوحة المطلة على النيل، وتتوفر صور جلسة مرتبطة بالمكان."},
{id:"qasr-place",coordinates:[30.0583698,31.1656417],name:"لوكيشن القصر",kind:"CLASSIC LOCATION",category:"قاعات ومعمار",area:"شارع سعد سليم، المظلات، داخل نادي اسكو، القاهرة · يُرجى التأكد من العنوان قبل الزيارة",folder:"qasr",session:"qasr",description:"لوكيشن القصر كما اعتمد صاحب المشروع إحداثياته. تُستخدم هذه الإحداثيات مرجعًا للخريطة ورابط الاتجاهات."},
{id:"mosheer-place",coordinates:[30.0175171,31.3825366],name:"مسجد المشير طنطاوي",kind:"ARCHITECTURE",category:"قاعات ومعمار",area:"محور المشير طنطاوي، التجمع الخامس، القاهرة",folder:null,session:null,description:"موقع معماري مدرج ضمن قائمة أماكن التصوير. تفاصيل التصوير والمعرض الخاص بالمكان ستُضاف عند توفر مواد موثقة."},
{id:"laura-place",coordinates:[30.0817658,31.3806253],name:"قاعة لورا",kind:"EVENT VENUE",category:"قاعات ومعمار",area:"داخل حديقة روكيت (حديقة المدفعية سابقًا)، شارع الصاعقة، الماظة، القاهرة",folder:"laura",session:"laura",description:"قاعة لورا داخل حديقة روكيت بمنطقة الماظة. تتوفر صور جلسة مرتبطة بالمكان."},
{id:"plaza-place",coordinates:[30.0520596,31.3270784],name:"بلازا لوكيشن",kind:"URBAN LOCATION",category:"أماكن مفتوحة",area:"الحي السابع، مدينة نصر، القاهرة",folder:"plaza",session:"plaza",description:"بلازا لوكيشن في مدينة نصر. تم تثبيت موقعه على الخريطة باستخدام الإحداثيات المعتمدة."},
{id:"hawa-palace",coordinates:[30.1447401,31.1594511],name:"قصر حواء – Hawa Palace",kind:"PALACE LOCATION",category:"قاعات ومعمار",area:"القاهرة · العنوان التفصيلي قيد التأكيد",folder:null,session:null,description:"قصر حواء كما يظهر في قائمة Group amaken. نحتاج مراجعة العنوان والصور التفصيلية قبل استكمال بطاقة المكان."},
{id:"salahdin-citadel",coordinates:[30.0287457,31.2597144],name:"قلعة صلاح الدين",kind:"HISTORIC LANDMARK",category:"قاعات ومعمار",area:"حي الخليفة، القاهرة · يُرجى تأكيد نقطة الدخول المناسبة للزيارة",folder:null,session:null,description:"معلم تاريخي مدرج في قائمة Group amaken. لم تُربط به جلسة تصوير محددة في بيانات المستودع الحالية."}
 ,
{id:"villa-location",coordinates:[30.0598013,31.0972785],name:"لوكيشن الفيلا",kind:"VILLA LOCATION",category:"فيلات وحدائق",area:"أبو رواش، كرداسة، محافظة الجيزة · الرمز الجغرافي 335W+8P2",folder:"villa",session:"villa",description:"لوكيشن الفيلا ضمن قائمة أماكن التصوير المعتمدة في Amaken."}
];
const placePhotoCount={flamingo:45,laura:28,"maadi-island":17,madinaty:23,panorama:28,plaza:28,qasr:24,rehana:36,villa:48,"villa-wazir":51};
function placeCover(p){return p.folder?"/images/sessions/"+p.folder+"/01.webp":"";}
function placeCard(p){
 const image=placeCover(p);
 const photoCount=p.folder?(placePhotoCount[p.folder]||0):0;
 const photoStatus=photoCount?'<small class="place-photo-count">'+photoCount+' صورة متاحة</small>':'<small class="place-photo-count pending">صور المكان قيد التجهيز</small>';
 const addressStatus=p.area.includes("قيد التأكيد")?'<small class="place-address-status pending">العنوان التفصيلي قيد المراجعة</small>':'<small class="place-address-status">العنوان متاح</small>';
 return '<a class="vertical-card place-profile-card" href="/places/'+p.id+'/"><div class="card-photo">'+(image?'<img src="'+image+'" alt="'+p.name+'" loading="lazy" decoding="async" onerror="this.remove()">':'<span class="place-initial">'+p.name.slice(0,1)+'</span>')+'<span class="card-photo-tag">AMAKEN · PLACE</span></div><div class="card-meta"><small>'+p.kind+'</small><h3>'+p.name+'</h3><p>'+p.area+'</p><div class="place-card-status">'+addressStatus+photoStatus+'</div><div class="card-open"><span>اكتشف المكان والجلسات</span><span>←</span></div></div></a>';
}
function renderPlaceDirectory(){
 if(!placeGrid)return;
 const q=(searchInput?.value||"").trim().toLocaleLowerCase("ar");
 const visible=placeDirectory.filter(p=>(activePlaceFilter==="all"||p.category===activePlaceFilter)&&(!q||[p.name,p.area,p.category].join(" ").toLocaleLowerCase("ar").includes(q)));
 placeGrid.innerHTML=visible.length?visible.map(placeCard).join(""):'<p class="places-empty">لا توجد أماكن تطابق بحثك. جرّب كلمة أخرى.</p>';
 placeGrid.setAttribute("aria-live","polite");
}
renderPlaceDirectory();
let placesMap=null,placesMarkers=null;
function renderPlacesMap(){
 const el=document.getElementById("placesMap");
 if(!el||!window.L)return;
 if(!placesMap){
  placesMap=L.map(el,{scrollWheelZoom:false}).setView([30.04,31.27],10);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:"© OpenStreetMap"}).addTo(placesMap);
  placesMarkers=L.layerGroup().addTo(placesMap);
 }
 placesMarkers.clearLayers();
 const q=(searchInput?.value||"").trim().toLocaleLowerCase("ar");
 const visible=placeDirectory.filter(p=>p.coordinates&&(activePlaceFilter==="all"||p.category===activePlaceFilter)&&(!q||[p.name,p.area,p.category].join(" ").toLocaleLowerCase("ar").includes(q)));
 visible.forEach(p=>{
  const marker=L.marker(p.coordinates).addTo(placesMarkers);
  marker.bindPopup('<strong>'+p.name+'</strong><br><a href="/places/'+p.id+'/">تفاصيل المكان</a>');
 });
}
renderPlacesMap();
const placeMatch=location.pathname.match(/^\/places\/([^/]+)\/?$/);
if(placeMatch){
 const p=placeDirectory.find(x=>x.id===placeMatch[1]);
 if(p){
  document.title=p.name+" | أماكن التصوير — Amaken";
  const linked=p.session?sessions.find(s=>s.id===p.session):null;
  const hero=placeCover(p);
  const mapQuery=p.coordinates?p.coordinates.join(","):encodeURIComponent((p.name+"، "+p.area+"، مصر").replace(/·/g,","));
  const mapEmbed="https://maps.google.com/maps?q="+mapQuery+"&output=embed";
  const mapLink="https://www.google.com/maps/search/?api=1&query="+mapQuery;
  const mapMarkup=p.coordinates?'<div class="place-map-wrap"><iframe class="place-map" title="خريطة تفاعلية لموقع '+p.name+'" src="'+mapEmbed+'" loading="lazy" referrerpolicy="no-referrer-when-downgrade" allowfullscreen></iframe></div><a class="map-link" href="'+mapLink+'" target="_blank" rel="noopener">فتح الموقع في خرائط Google ↗</a>':'<div class="place-map-pending"><p>لم يتم تثبيت دبوس دقيق لهذا المكان بعد. نعرض وصف المنطقة فقط إلى حين تأكيد الموقع.</p><a class="map-link" href="'+mapLink+'" target="_blank" rel="noopener">البحث عن المكان في خرائط Google ↗</a></div>';
  const sessionMarkup=linked?'<section class="section-wrap place-linked-session"><div class="section-heading"><div><p class="eyebrow">PHOTOGRAPHY SESSION</p><h2>جلسة تصوير في <em>'+p.name+'</em></h2></div></div><a class="vertical-card place-session-card" href="/sessions/'+linked.id+'/"><div class="card-photo"><img src="'+img(linked)+'" alt="غلاف جلسة '+linked.name+'" loading="lazy" decoding="async" onerror="this.remove()"><span class="card-photo-tag">AMAKEN · SESSION</span></div><div class="card-meta"><small>جلسة تصوير مرتبطة بهذا المكان</small><h3>'+linked.name+'</h3><p>اضغط لاستكشاف صفحة الجلسة ومعرض صورها الكامل.</p><div class="card-open"><span>عرض صفحة الجلسة</span><span>←</span></div></div></a></section>':'';
  const addressPending=p.area.includes("قيد التأكيد");
  const heroVisual=hero?'<img class="place-detail-cover" src="'+hero+'" alt="صورة المكان '+p.name+'" loading="eager" fetchpriority="high" decoding="async" onerror="this.remove()">':'<div class="place-detail-placeholder" aria-hidden="true"><span>'+p.name.slice(0,1)+'</span></div>';
  const addressBadge=addressPending?'<span class="place-hero-status pending">العنوان التفصيلي قيد التأكيد</span>':'<span class="place-hero-status">عنوان المكان</span>';
  document.querySelector("main").innerHTML='<section class="place-detail-hero">'+heroVisual+'<div class="place-detail-shade"></div><div class="place-detail-copy"><p class="eyebrow">AMAKEN · PHOTOGRAPHY PLACE</p><h1>'+p.name+'</h1>'+addressBadge+'<p>'+p.area+'</p></div></section><section class="section-wrap place-about"><p class="eyebrow">LOCATION DETAILS</p><h2>عنوان <em>'+p.name+'</em></h2><p class="place-address-line">'+p.area+'</p><p class="place-description">'+p.description+'</p>'+mapMarkup+'</section>'+sessionMarkup+'<section class="section-wrap place-back"><a class="primary-link" href="/#places">العودة إلى جميع الأماكن ←</a></section>';
 }
}