/* بحث عربي بيفهم طريقة كتابة المصريين:
   - بيوحّد الحروف: أ إ آ ٱ ← ا، ى ← ي، ة ← ه، ويشيل التشكيل والتطويل.
   - بيعتبر «ال» في أول الكلمة زيادة، فـ«القلعة» و«قلعة» واحد.
   - وبيعرف المرادفات: فيلا/فيلا، قصر/قاعة، حديقة/بارك/جاردن، مسجد/جامع، فندق/هوتيل/منتجع… إلخ.
   الملف ده مستقل عن app.js عشان يتحمّل قبله ويتختبر لوحده. */
(function(){
 const AR_DIACRITICS=/[\u064B-\u065F\u0670\u0640]/g;
 const normalize=value=>String(value||"")
   .normalize("NFKD")
   .replace(AR_DIACRITICS,"")
   .replace(/[أإآٱ]/g,"ا")
   .replace(/ى/g,"ي")
   .replace(/ة/g,"ه")
   .toLocaleLowerCase("ar")
   .replace(/[^\p{L}\p{N}]+/gu," ")
   .trim()
   .replace(/\s+/g," ");

 /* كل سطر: كلمة أساسية وبعدها اللي بيتكتب مكانها في البحث */
 const SYNONYM_ROWS=[
   ["فيلا","villa"],
   ["قصر","palace"],
   ["قاعه","hall","صاله","افراح","زفاف","فرح","wedding"],
   ["حديقه","بارك","جاردن","park","جنينه"],
   ["مسجد","جامع","mosque"],
   ["فندق","هوتيل","hotel","منتجع","ريزورت","resort"],
   ["لوكيشن","مكان","موقع","location","venue"],
   ["جلسه","سيشن","session","تصوير","photo"],
   ["نيل","كورنيش","النيل","nile","نهر"],
   ["بحر","شاطئ","ساحل","sea","beach"],
   ["متحف","museum"],
   ["قلعه","citadel","حصن"],
   ["ساحه","ميدان","plaza","square"],
   ["مزرعه","farm","ريف"],
   ["شاليه","chalet","شاليهات"],
   ["قريه","village","منطقه"],
   ["استوديو","studio","استديو"],
   ["داخلي","اندر","indoor"],
   ["خارجي","اوتدور","outdoor","مفتوح"],
   ["فوتوسيشن","فوتوغرافي","photography","فوتوغرافيا"]
 ];

 const synonymOf=new Map();
 for(const row of SYNONYM_ROWS){
   const canonical=normalize(row[0]);
   for(const word of row){
     for(const form of [word,word.replace(/^ال/,"")]){
       const key=normalize(form);
       if(key&&!synonymOf.has(key))synonymOf.set(key,canonical);
     }
   }
 }

 /* «ال» و«و» في أول الكلمة مش بتغيّر معناها: الوزير = وزير، وحدايق = حدايق */
 const stripAl=word=>{
   let w=word;
   if(w.length>3&&w.startsWith("وال"))w=w.slice(3);
   else if(w.length>3&&w.startsWith("بال"))w=w.slice(3);
   else if(w.length>3&&w.startsWith("ال"))w=w.slice(2);
   else if(w.length>3&&w.startsWith("و"))w=w.slice(1);
   return w;
 };

 /* كل الصور اللي ممكن الكلمة تتكتب بيها */
 const variants=term=>{
   const base=normalize(term);
   if(!base)return [];
   const out=new Set([base]);
   const bare=stripAl(base);
   out.add(bare);
   const syn=synonymOf.get(base)||synonymOf.get(bare);
   if(syn){
     out.add(syn);
     out.add(stripAl(syn));
     for(const row of SYNONYM_ROWS) if(normalize(row[0])===syn) for(const w of row) out.add(normalize(w)), out.add(stripAl(normalize(w)));
   }
   return [...out].filter(Boolean);
 };

 const tokenize=value=>normalize(value).split(" ").filter(Boolean);

 /* المطابقة: الكلمة نفسها ممكن تكون جزء من كلمة أطول («ريحان» ← «ريحانة»)،
    لكن المرادف لازم يطابق كلمة كاملة أو بداية كلمة، عشان «وحدايق» ما تجيبش كل حاجة. */
 const matchesSearch=(query,values)=>{
   const terms=tokenize(query);
   if(!terms.length)return true;
   const haystack=normalize(values.filter(Boolean).join(" "));
   const tokens=haystack.split(" ").filter(Boolean);
   const expanded=new Set();
   for(const word of tokens){
     expanded.add(word);
     const bare=stripAl(word);
     expanded.add(bare);
     const syn=synonymOf.get(word)||synonymOf.get(bare);
     if(syn){expanded.add(syn);expanded.add(stripAl(syn));}
   }
   const list=[...expanded];
   /* البحث بيبدأ من أول حرف: «م» لوحدها بتدوّر في أي جزء من الاسم،
      وكل حرف زيادة بيضيّق النتايج. */
   return terms.every(term=>{
     const bare=stripAl(normalize(term));
     if(bare&&haystack.includes(bare))return true;
     return variants(term).some(variant=>variant&&(list.includes(variant)||list.some(word=>word.startsWith(variant))));
   });
 };

 /* المدينة والمحافظة لكل مكان (من amaken-data.js) بيدخلوا في البحث
   مع الاسم والعنوان والمنطقة، عشان البحث بـ«الجيزة» يلاقي مكان عنوانه مش مكتوب فيه المحافظة. */
 const geoValues=id=>{
   const geo=(window.AMAKEN_DATA&&window.AMAKEN_DATA.placeGeo)||{};
   const g=geo[id]||{};
   return [g.city,g.gov].filter(Boolean);
 };

 window.AMAKEN_SEARCH={normalize,matchesSearch,variants,stripAl,SYNONYM_ROWS,geoValues};
})();
