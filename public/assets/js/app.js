const sessions=[
{id:"mosheer",name:"مسجد المشير طنطاوي",area:"محور المشير طنطاوي · التجمع الخامس، القاهرة",map:"https://www.google.com/maps/search/?api=1&query=مسجد+المشير+طنطاوي+محور+المشير+التجمع+الخامس",category:"قاعات ومعمار",kind:"ARCHITECTURE & ELEGANCE"},
{id:"rehana",name:"فيلا ريحانا",area:"العنوان قيد التحديد — يرجى التأكيد قبل الزيارة",map:"https://www.google.com/maps/search/?api=1&query=فيلا+ريحانا+مصر",category:"فيلات وحدائق",kind:"VILLA SESSION"},
{id:"laura",name:"قاعة لورا",area:"داخل حديقة روكيت (حديقة المدفعية سابقًا)، شارع الصاعقة، أمام كوبري الجيش المصري، مدخل مساكن شيراتون، الماظة/النزهة، القاهرة.",map:"https://www.google.com/maps/search/?api=1&query=قاعة+لورا+حديقة+روكيت+الماظة+القاهرة",category:"قاعات ومعمار",kind:"EVENT VENUE"},
{id:"panorama",name:"قاعة بانوراما نادي المقاولين العرب",area:"مدينة نصر · القاهرة (اسم القاعة مؤكد، المدخل الدقيق يحتاج مراجعة)",map:"https://www.google.com/maps/search/?api=1&query=قاعة+بانوراما+داخل+نادي+المقاولين+العرب+مدينة+نصر",category:"قاعات ومعمار",kind:"PANORAMIC VENUE"},
{id:"plaza",name:"بلازا لوكيشن",area:"العنوان قيد التحديد",map:"https://www.google.com/maps/search/?api=1&query=بلازا+لوكيشن+مصر",category:"أماكن مفتوحة",kind:"URBAN LOCATION"},
{id:"qasr",name:"لوكيشن القصر",area:"شارع سعد سليم، المظلات، داخل نادي اسكو، القاهرة. ملاحظة: دبوس الخرائط المنشور يعرض عنوانًا مختلفًا في منية السراج/الساحل؛ يُرجى التأكد قبل الزيارة.",map:"https://www.google.com/maps/search/?api=1&query=لوكيشن+القصر+شبرا+القاهرة",category:"قاعات ومعمار",kind:"CLASSIC LOCATION"},
{id:"villa",name:"فيلا لوكيشن",area:"الهرم · الجيزة (العنوان الدقيق غير مؤكد)",map:"https://www.google.com/maps/search/?api=1&query=فيلا+لوكيشن+الهرم+الجيزة",category:"فيلات وحدائق",kind:"PRIVATE VILLA"},
{id:"madinaty",name:"مدينتي",area:"مدينتي، القاهرة الجديدة، محافظة القاهرة، مصر. نقطة التصوير داخل المدينة غير محددة بعد.",map:"https://maps.google.com/maps/search/madinaty/data=!4m2!3m1!1s0x14581e0197d20347:0x77e815673cfde03b",category:"أماكن مفتوحة",kind:"OPEN AIR"},
{id:"maadi-island",name:"جزيرة المعادي",area:"كورنيش النيل، كورنيش المعادي، أمام المجمع الطبي للقوات المسلحة بالمعادي، القاهرة، مصر.",map:"https://www.google.com/maps/search/?api=1&query=29.965615%2C31.239607",category:"أماكن مفتوحة",kind:"RIVERSIDE LOCATION"},
{id:"wazir",name:"فيلا الوزير",area:"العنوان قيد التحديد",map:"https://www.google.com/maps/search/?api=1&query=فيلا+الوزير+مصر",category:"فيلات وحدائق",kind:"LUXURY VILLA",imageFolder:"villa-wazir"}
];
const base="/photographers/ibrahim-matar";
const heroFiles={rehana:"11.webp",wazir:"01.webp"};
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
filterButtons.forEach(b=>b.addEventListener("click",()=>{activePlaceFilter=b.dataset.placeFilter;filterButtons.forEach(x=>{x.classList.toggle("active",x===b);x.setAttribute("aria-pressed",String(x===b))});renderPlaces()}));
searchInput?.addEventListener("input",renderPlaces);
renderPlaces();
const path=location.pathname;
if(path===base+"/"||path===base){document.title="إبراهيم مطر | Amaken";document.querySelector("main").innerHTML=`<section class="profile-hero"><p class="eyebrow">AMAKEN PHOTOGRAPHER · 01</p><h1>إبراهيم مطر</h1><p>جلسات تصوير تختار المكان بعناية، وتحوّل تفاصيله إلى جزء من الحكاية. اكتشف الأماكن والجلسات المتاحة.</p></section><section class="section-wrap"><div class="section-heading" style="padding-top:45px"><div><p class="eyebrow">THE PORTFOLIO</p><h2>جلسات التصوير</h2></div><span class="muted-note">${sessions.filter(hasLocalGallery).length} أماكن</span></div><div class="vertical-list">${sessions.filter(hasLocalGallery).map(s=>card(s,true)).join("")}</div></section>`;}
const match=path.match(/^\/sessions\/([^/]+)\/?$/);
if(match){const s=sessions.find(x=>x.id===match[1]);if(s){document.title=s.name+" | إبراهيم مطر — Amaken";const photoCount={rehana:36,laura:28,"maadi-island":17,madinaty:23,qasr:24,panorama:28,plaza:28,villa:48,wazir:51}[s.id]||0;const folder=imageFolder(s);const availablePhotos=photoCount?Array.from({length:photoCount},(_,i)=>String(i+1).padStart(2,"0")+".webp"):["cover.webp"];document.querySelector("main").innerHTML=`<section class="detail-hero" style="--session-hero:url('${img(s)}')"><p class="eyebrow">IBRAHIM MATAR · PHOTOGRAPHY SESSION</p><h1>${s.name}</h1><p>${s.area}</p></section><section class="gallery" aria-label="معرض صور الجلسة">${availablePhotos.map((file,i)=>`<figure><img src="/images/sessions/${folder}/${file}" alt="${s.name} — صورة ${i+1}" loading="lazy" decoding="async" onerror="this.closest('figure').classList.add('image-missing')"><span class="photo-placeholder">A</span></figure>`).join("")}</section><div class="lightbox" id="photoLightbox" role="dialog" aria-modal="true" aria-label="عارض صور الألبوم"><button class="lightbox-close" type="button" aria-label="إغلاق">×</button><button class="lightbox-nav lightbox-prev" type="button" aria-label="الصورة السابقة">‹</button><img class="lightbox-image" alt=""><button class="lightbox-nav lightbox-next" type="button" aria-label="الصورة التالية">›</button><div class="lightbox-count" aria-live="polite"></div><p class="lightbox-hint">اسحب يمينًا أو يسارًا للتنقل بين الصور</p></div><p class="gallery-note">${photoCount?"معرض الصور — "+photoCount+" صورة.":"سيتم إضافة صور هذه الجلسة قريبًا."}</p><section class="detail-actions"><button class="primary-link" id="bookNow">حجز موعد 📅</button><a class="map-link" href="${s.map}" target="_blank" rel="noopener">عرض الموقع على الخريطة ↗</a><a class="map-link" href="${base}/">العودة إلى صفحة المصور</a></section><div class="booking-modal" id="bookingModal"><form class="booking-box" id="bookingForm"><button type="button" class="close-modal" aria-label="إغلاق">×</button><p class="eyebrow">BOOK YOUR SESSION</p><h2>حجز موعد تصوير</h2><p>أدخل بياناتك وسنرسل طلب الحجز مباشرة إلى المصور إبراهيم مطر عبر واتساب.</p><label for="clientName">الاسم</label><input id="clientName" name="name" required autocomplete="name" placeholder="اسمك بالكامل"><label for="eventDate">تاريخ المناسبة</label><input id="eventDate" name="date" type="date" required><label for="eventTime">الساعة</label><input id="eventTime" name="time" type="time" required><button class="primary-link" type="submit">تأكيد الحجز عبر واتساب ↗</button></form></div>`;
const modal=document.querySelector("#bookingModal");document.querySelector("#bookNow").onclick=()=>modal.classList.add("open");document.querySelector(".close-modal").onclick=()=>modal.classList.remove("open");modal.addEventListener("click",e=>{if(e.target===modal)modal.classList.remove("open")});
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
document.querySelector("#bookingForm").addEventListener("submit",e=>{e.preventDefault();const f=new FormData(e.currentTarget);const msg=["طلب حجز جلسة تصوير — Amaken","المصور: إبراهيم مطر","الجلسة: "+s.name,"المكان: "+s.area,"اسم العميل: "+f.get("name"),"تاريخ المناسبة: "+f.get("date"),"الساعة: "+f.get("time")].join("\n");window.open("https://wa.me/201069216204?text="+encodeURIComponent(msg),"_blank","noopener");});}}
