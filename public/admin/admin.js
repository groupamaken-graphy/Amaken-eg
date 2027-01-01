const loginPanel = document.querySelector("#loginPanel");
const dashboardPanel = document.querySelector("#dashboardPanel");
const loginForm = document.querySelector("#loginForm");
const loginMessage = document.querySelector("#loginMessage");
const placesList = document.querySelector("#placesList");
const placesMessage = document.querySelector("#placesMessage");
const editorPanel = document.querySelector("#editorPanel");
const placeForm = document.querySelector("#placeForm");
const editorMessage = document.querySelector("#editorMessage");
const requestsList = document.querySelector("#requestsList");
const requestsMessage = document.querySelector("#requestsMessage");
const requestsBadge = document.querySelector("#requestsBadge");
const bookingsList = document.querySelector("#bookingsList");
const bookingsMessage = document.querySelector("#bookingsMessage");
const backupsMessage = document.querySelector("#backupsMessage");
const backupsList = document.querySelector("#backupsList");
const backupNowButton = document.querySelector("#backupNowButton");
const liveCheckMessage = document.querySelector("#liveCheckMessage");
const liveCheckList = document.querySelector("#liveCheckList");
const overviewLine = document.querySelector("#overviewLine");

/* سطر واحد فوق اللوحة بالأرقام الحقيقية: المنشور والمخفي، والحجوزات، والطلبات المستنية. */
async function loadOverview() {
  if (!overviewLine) return;
  try {
    const data = await api("/api/admin/overview");
    const parts = [
      "أماكن لايف " + arDigits(data.placesLive) + " · مخفية " + arDigits(data.placesHidden),
      "جلسات لايف " + arDigits(data.sessionsLive) + " · مخفية " + arDigits(data.sessionsHidden),
      "حجوزات الشهر " + arDigits(data.bookingsThisMonth),
      "طلبات مشاركة مستنية " + arDigits(data.requestsWaiting),
      "طلبات مساهمة مستنية " + arDigits(data.contributionsWaiting)
    ];
    if (data.sessionsFromPanel) parts.push("جلسات مضافة من اللوحة " + arDigits(data.sessionsFromPanel));
    overviewLine.textContent = parts.join("  ·  ");
  } catch (error) {
    overviewLine.textContent = "مش قادر أجيب أرقام الموقع: " + error.message;
  }
}
const liveCheckNowButton = document.querySelector("#liveCheckNowButton");
const bookingsBadge = document.querySelector("#bookingsBadge");
let bookings = [];
let placeContacts = {};
const hoursList = document.querySelector("#hoursList");
const calendarBusy = document.querySelector("#calendarBusy");
const calendarSync = document.querySelector("#calendarSync");
const hoursMessage = document.querySelector("#hoursMessage");
let hours = [];
let sessionHours = [];
let sessionPlans = [];
let placeFacts = {};
let places = [];
let submissions = [];
let backups = [];
let requestBusy = false;

/* رسالة واضحة جوه اللوحة لما حاجة تفشل تتحمّل، بدل قائمة فاضية من غير سبب. */
function panelNotice(text) {
  const box = document.querySelector("#panelNotice");
  if (!box) return;
  box.hidden = false;
  box.textContent = text;
}

/* أي قسم فشل يتحمّل بيقولها في أول اللوحة بكلام واضح، مش يسيب مكانه فاضي من غير سبب. */
function noteLoadFailure(name, error) {
  const raw = error && error.message ? String(error.message) : "";
  const arabic = /[\u0600-\u06FF]/.test(raw);
  panelNotice("تعذر تحميل " + name + ". " + (arabic ? raw : "حدّث الصفحة وحاول تاني."));
}

function showDashboard() {
  loginPanel.classList.add("hidden");
  dashboardPanel.classList.remove("hidden");
  showAdminNav(true);
  loadOverview();
}

function showLogin() {
  dashboardPanel.classList.add("hidden");
  loginPanel.classList.remove("hidden");
  showAdminNav(false);
}

/* قايمة الأقسام تخص اللوحة بس، فمش تظهر على شاشة الدخول. */
function showAdminNav(on) {
  const nav = document.getElementById("adminNav");
  if (!nav) return;
  nav.hidden = !on;
  document.body.classList.toggle("admin-on", !!on);
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    credentials: "same-origin",
    cache: "no-store",
    ...options,
    headers: {
      ...(options.body ? { "content-type": "application/json" } : {}),
      ...(options.headers || {})
    }
  });
  let data = {};
  try { data = await response.json(); } catch {}
  if (!response.ok) {
    if (response.status === 401) showLogin();
    throw new Error(data.error || "تعذر تنفيذ الطلب.");
  }
  return data;
}

function addText(parent, tag, className, value) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.textContent = value || "";
  parent.append(node);
  return node;
}

/* مفاتيح مميزات المكان — نفس المفاتيح اللي صفحة المكان بتقراها. */
const FEATURE_FIELDS = {
  naturalLight: "#placeFeatNaturalLight",
  indoor: "#placeFeatIndoor",
  outdoor: "#placeFeatOutdoor",
  dressing: "#placeFeatDressing",
  parking: "#placeFeatParking",
  ac: "#placeFeatAc"
};

function placeFeaturePayload() {
  /* تلات حالات: yes = فيه، no = مفيش، فاضي = مش متأكد (مش بيتحفظ ولا بيظهر للزائر). */
  const features = {};
  for (const [key, selector] of Object.entries(FEATURE_FIELDS)) {
    const value = String(document.querySelector(selector).value || "");
    if (value === "yes") features[key] = true;
    else if (value === "no") features[key] = false;
  }
  const capacity = document.querySelector("#placeCapacity").value.trim();
  if (capacity) features.capacity = capacity;
  return features;
}

function renderPlaces() {
  placesList.replaceChildren();
  if (!places.length) {
    addText(placesList, "p", "muted", "لا توجد أماكن مسجلة.");
    return;
  }
  for (const place of places) {
    const card = document.createElement("article");
    card.className = "place-row";
    const main = document.createElement("div");
    main.className = "place-row-main";
    addText(main, "h3", "", place.name);
    addText(main, "p", "place-address", place.area);
    addText(main, "small", "place-meta", place.category + " · " + place.kind);
    const status = addText(main, "span", place.published ? "place-state published" : "place-state draft",
      place.published ? "منشور على الموقع" : "مسودة / غير منشور");
    if (place.confirmed) addText(main, "span", "place-state verified", "مكان متأكد");
    if (place.verified) addText(main, "span", "place-state", "الدبوس متأكد");
    const actions = document.createElement("div");
    actions.className = "place-row-actions";
    const edit = document.createElement("button");
    edit.type = "button";
    edit.className = "small-button";
    edit.textContent = "تعديل";
    edit.addEventListener("click", () => openEditor(place));
    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "small-button secondary";
    toggle.textContent = place.published ? "إخفاء من الموقع" : "نشر";
    toggle.addEventListener("click", () => togglePublished(place));
    actions.append(edit, toggle);
    card.append(main, actions);
    placesList.append(card);
  }
}

async function loadPlaces() {
  placesMessage.textContent = "جارٍ تحميل الأماكن…";
  try {
    const data = await api("/api/admin/places");
    places = Array.isArray(data.places) ? data.places : [];
    renderPlaces();
    /* الأقسام بتتحسب من الأماكن، فلازم تترسم تاني بعد ما الأماكن توصل. */
    if (sections.length) renderSections();
    refreshSessionPlaceOptions();
    placesMessage.textContent = "تم تحميل " + places.length + " مكانًا.";
  } catch (error) {
    noteLoadFailure("الأماكن", error);
    placesMessage.textContent = error.message;
  }
}

function openEditor(place = null) {
  placeForm.reset();
  editorMessage.textContent = "";
  document.querySelector("#placeId").value = place?.id || "";
  document.querySelector("#placeName").value = place?.name || "";
  document.querySelector("#placeKind").value = place?.kind || "";
  populateSectionSelect(place?.sectionId || sectionIdForName(place?.category) || "");
  document.querySelector("#placeAddress").value = place?.area || "";
  document.querySelector("#placeDescription").value = place?.description || "";
  document.querySelector("#placeLandmark").value = place?.landmark || "";
  const features = place && place.features && typeof place.features === "object" ? place.features : {};
  for (const [key, selector] of Object.entries(FEATURE_FIELDS)) {
    document.querySelector(selector).value = features[key] === true ? "yes" : (features[key] === false ? "no" : "");
  }
  const faq = place && Array.isArray(place.faq) ? place.faq : [];
  for (let i = 1; i <= 3; i += 1) {
    document.querySelector("#placeFaqQ" + i).value = faq[i - 1]?.q || "";
    document.querySelector("#placeFaqA" + i).value = faq[i - 1]?.a || "";
  }
  document.querySelector("#placeCapacity").value = features.capacity || "";
  document.querySelector("#placeStyle").value = place && place.style ? place.style : "";
  const rules = place && place.rules && typeof place.rules === "object" ? place.rules : {};
  document.querySelector("#placeRuleAllowed").value = rules.allowed || "";
  document.querySelector("#placeRuleBanned").value = rules.banned || "";
  document.querySelector("#placeRuleConditions").value = rules.conditions || "";
  document.querySelector("#placeConfirmed").checked = place ? place.confirmed === true : false;
  document.querySelector("#placeVerified").checked = place ? place.verified === true : false;
  document.querySelector("#placeLatitude").value = place?.coordinates?.[0] ?? "";
  document.querySelector("#placeLongitude").value = place?.coordinates?.[1] ?? "";
  document.querySelector("#placePublished").checked = place ? Boolean(place.published) : false;
  document.querySelector("#editorTitle").textContent = place ? "تعديل: " + place.name : "إضافة مكان جديد";
  document.querySelector("#savePlaceButton").textContent = place ? "حفظ التعديلات" : "إضافة المكان";
  editorPanel.classList.remove("hidden");
  editorPanel.scrollIntoView({ behavior: "smooth", block: "start" });
}

function closeEditor() {
  editorPanel.classList.add("hidden");
  editorMessage.textContent = "";
}

function formPayload() {
  const value = id => document.getElementById(id).value.trim();
  return {
    name: value("placeName"),
    kind: value("placeKind"),
    sectionId: document.querySelector("#placeSection").value,
    area: value("placeAddress"),
    description: value("placeDescription"),
    landmark: value("placeLandmark"),
    features: placeFeaturePayload(),
    rules: {
      allowed: value("placeRuleAllowed"),
      banned: value("placeRuleBanned"),
      conditions: value("placeRuleConditions")
    },
    style: document.querySelector("#placeStyle").value,
    confirmed: document.querySelector("#placeConfirmed").checked,
    faq: [1, 2, 3].map(i => ({
      q: document.querySelector("#placeFaqQ" + i).value.trim(),
      a: document.querySelector("#placeFaqA" + i).value.trim()
    })).filter(item => item.q && item.a),
    verified: document.querySelector("#placeVerified").checked,
    latitude: value("placeLatitude"),
    longitude: value("placeLongitude"),
    published: document.querySelector("#placePublished").checked
  };
}

async function togglePublished(place) {
  /* كل الحقول بتتبعت مع تغيير النشر: النشر بيمر على نفس مسار الحفظ، وأي حقل ناقص بيتفضّى. */
  const updated = {
    name: place.name,
    kind: place.kind,
    sectionId: place.sectionId || "",
    area: place.area,
    description: place.description,
    landmark: place.landmark || "",
    features: place.features && typeof place.features === "object" ? place.features : {},
    rules: place.rules && typeof place.rules === "object" ? place.rules : {},
    verified: place.verified === true,
    confirmed: place.confirmed === true,
    faq: Array.isArray(place.faq) ? place.faq : [],
    latitude: place.coordinates?.[0] ?? null,
    longitude: place.coordinates?.[1] ?? null,
    published: !place.published
  };
  placesMessage.textContent = "جارٍ تحديث حالة النشر…";
  try {
    await api("/api/admin/places/" + encodeURIComponent(place.id), {
      method: "PUT",
      body: JSON.stringify(updated)
    });
    await loadPlaces();
  } catch (error) {
    placesMessage.textContent = error.message;
  }
}

loginForm.addEventListener("submit", async event => {
  event.preventDefault();
  const button = loginForm.querySelector("button");
  button.disabled = true;
  loginMessage.textContent = "جارٍ التحقق…";
  try {
    await api("/api/admin/login", {
      method: "POST",
      body: JSON.stringify({ password: loginForm.password.value })
    });
    loginForm.reset();
    loginMessage.textContent = "";
    showDashboard();
    await loadPanelData();
  } catch (error) {
    loginMessage.textContent = error.message;
  } finally {
    button.disabled = false;
  }
});

document.querySelector("#logoutButton").addEventListener("click", async () => {
  const button = document.querySelector("#logoutButton");
  button.disabled = true;
  try {
    await api("/api/admin/logout", { method: "POST" });
    showLogin();
    closeEditor();
    loginMessage.textContent = "";
    places = [];
    placesList.replaceChildren();
    submissions = [];
    requestsList.replaceChildren();
    sections = [];
    navItems = [];
    sectionsList?.replaceChildren();
    navList?.replaceChildren();
    requestsBadge.hidden = true;
  } catch (error) {
    placesMessage.textContent = error.message;
  } finally {
    button.disabled = false;
  }
});

document.querySelector("#addPlaceButton").addEventListener("click", () => openEditor());
document.querySelector("#cancelEditButton").addEventListener("click", closeEditor);

placeForm.addEventListener("submit", async event => {
  event.preventDefault();
  const button = document.querySelector("#savePlaceButton");
  const id = document.querySelector("#placeId").value;
  button.disabled = true;
  editorMessage.textContent = "جارٍ حفظ بيانات المكان…";
  try {
    await api(id ? "/api/admin/places/" + encodeURIComponent(id) : "/api/admin/places", {
      method: id ? "PUT" : "POST",
      body: JSON.stringify(formPayload())
    });
    closeEditor();
    await loadPlaces();
    placesMessage.textContent = "تم حفظ بيانات المكان بنجاح.";
  } catch (error) {
    editorMessage.textContent = error.message;
  } finally {
    button.disabled = false;
  }
});


/* ─────────── طلبات المشاركة ─────────── */
/* مسح نهائي لمرفوض — بيظهر على المرفوض بس، وبعد تأكيد. */
async function deleteRejectedRow(kind, item, button, after) {
  const label = kind === "contribution" ? "طلب المساهمة" : "طلب المشاركة";
  if (!window.confirm("تمسح " + label + " نهائيًا؟ الخطوة دي مش بترجع.")) return;
  if (button) button.disabled = true;
  try {
    await api("/api/admin/" + (kind === "contribution" ? "contributions/" : "submissions/") + encodeURIComponent(item.id), { method: "DELETE" });
    await after();
  } catch (error) {
    window.alert(error.message);
    if (button) button.disabled = false;
  }
}
const STATUS_LABELS = { pending: "قيد المراجعة", approved: "تمت الموافقة", rejected: "مرفوض" };

function safeHref(value) {
  try {
    const url = new URL(String(value));
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : "";
  } catch {
    return "";
  }
}

function whatsappHref(value) {
  const digits = String(value || "").replace(/[^0-9]/g, "");
  const international = digits.startsWith("0") ? "20" + digits.slice(1) : digits;
  return /^20[0-9]{10}$/.test(international) ? "https://wa.me/" + international : "";
}

function requestDate(value) {
  const date = new Date(String(value || "").replace(" ", "T") + "Z");
  if (Number.isNaN(date.getTime())) return String(value || "");
  try {
    return date.toLocaleString("ar-EG", { day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit" });
  } catch {
    return date.toISOString().slice(0, 16).replace("T", " ");
  }
}

function factRow(list, term, value, href, linkText) {
  const wrap = document.createElement("div");
  addText(wrap, "dt", "", term);
  const dd = document.createElement("dd");
  if (href) {
    const link = document.createElement("a");
    link.href = href;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = linkText || value;
    dd.append(link);
  } else {
    dd.textContent = value;
  }
  wrap.append(dd);
  list.append(wrap);
}

function renderRequests() {
  requestsList.replaceChildren();
  const pending = submissions.filter(item => item.status === "pending").length;
  requestsBadge.hidden = pending === 0;
  requestsBadge.textContent = pending ? pending + " طلب جديد" : "";
  if (!submissions.length) {
    addText(requestsList, "p", "muted", "لا توجد طلبات حتى الآن.");
    return;
  }
  for (const item of submissions) {
    const card = document.createElement("article");
    card.className = "request-row request-" + item.status;

    const main = document.createElement("div");
    main.className = "request-main";
    const top = document.createElement("div");
    top.className = "request-top";
    addText(top, "h3", "", item.placeName);
    addText(top, "span", "request-kind", item.kind === "place" ? "مكان" : (item.kind === "photographer" ? "مصور" : "جلسة"));
    addText(top, "span", "request-state " + item.status, STATUS_LABELS[item.status] || item.status);
    main.append(top);
    addText(main, "p", "request-address", item.address);

    const facts = document.createElement("dl");
    facts.className = "request-facts";
    const isPlace = item.kind === "place";
    const details = item.details && typeof item.details === "object" ? item.details : {};
    factRow(facts, isPlace ? "مسؤول المكان" : "المصور / المسؤول", item.personName);
    factRow(facts, "واتساب", item.whatsapp, whatsappHref(item.whatsapp), item.whatsapp);
    factRow(facts, "اللوكيشن", item.location, safeHref(item.location), /^https?:/i.test(item.location) ? "فتح اللوكيشن" : "");
    if (isPlace) {
      factRow(facts, "نوع المكان", details.category || "");
      factRow(facts, "الرسوم", details.fees || "");
      factRow(facts, "السعة", details.capacity || "");
      factRow(facts, "أوقات العمل", details.hours || "");
      factRow(facts, "داخلي / خارجي", details.indoor || "");
      factRow(facts, "حمام وغرفة تجهيز", details.bathroom || "");
      factRow(facts, "تكييف", details.ac || "");
      factRow(facts, "موقف", details.parking || "");
      factRow(facts, "مسموح في التصوير", details.allowed || "");
      factRow(facts, "ممنوع في التصوير", details.banned || "");
      factRow(facts, "الغرف / المساحات", details.rooms || "");
      factRow(facts, "عروض المكان", details.offers || "");
      factRow(facts, "تفاصيل تانية", details.notes || "");
      if (item.driveLink) factRow(facts, "لينك الصور", item.driveLink, safeHref(item.driveLink), "فتح الصور");
    } else {
      factRow(facts, "درايف الصور", item.driveLink, safeHref(item.driveLink), "فتح فولدر الصور");
    }
    main.append(facts);
    addText(main, "small", "request-date", requestDate(item.createdAt));

    const actions = document.createElement("div");
    actions.className = "request-actions";
    /* الطلبات بقت بتظهر لوحدها في «خطة النشر» تحت «مستني صور»، فمفيش زرار
       بتحطها في القايمة بالإيد. */
    if (item.status === "pending") {
      const approve = document.createElement("button");
      approve.type = "button";
      approve.className = "small-button";
      approve.textContent = "موافقة";
      approve.addEventListener("click", () => setRequestStatus(item, "approved", approve));
      const reject = document.createElement("button");
      reject.type = "button";
      reject.className = "small-button secondary";
      reject.textContent = "رفض";
      reject.addEventListener("click", () => setRequestStatus(item, "rejected", reject));
      actions.append(approve, reject);
    } else {
      const reset = document.createElement("button");
      reset.type = "button";
      reset.className = "small-button secondary";
      reset.textContent = "إرجاع لقيد المراجعة";
      reset.addEventListener("click", () => setRequestStatus(item, "pending", reset));
      actions.append(reset);
      if (item.status === "rejected") {
        const del = document.createElement("button");
        del.type = "button";
        del.className = "small-button danger";
        del.textContent = "مسح";
        del.addEventListener("click", () => deleteRejectedRow("submission", item, del, loadSubmissions));
        actions.append(del);
      }
    }

    card.append(main, actions);
    requestsList.append(card);
  }
}

async function loadSubmissions() {
  requestsMessage.textContent = "جارٍ تحميل الطلبات…";
  try {
    const data = await api("/api/admin/submissions");
    submissions = Array.isArray(data.submissions) ? data.submissions : [];
    renderRequests();
    requestsMessage.className = "message ok";
    requestsMessage.textContent = submissions.length ? "تم تحميل " + submissions.length + " طلبًا." : "";
  } catch (error) {
    noteLoadFailure("طلبات المشاركة", error);
    requestsMessage.className = "message";
    requestsMessage.textContent = error.message;
  }
}

async function setRequestStatus(item, status, button) {
  if (requestBusy) return;
  requestBusy = true;
  if (button) button.disabled = true;
  requestsMessage.textContent = "جارٍ حفظ القرار…";
  try {
    await api("/api/admin/submissions/" + encodeURIComponent(item.id), {
      method: "PUT",
      body: JSON.stringify({ status })
    });
    requestsMessage.className = "message ok";
    requestsMessage.textContent = status === "approved" ? "تمت الموافقة على الطلب." : status === "rejected" ? "تم رفض الطلب." : "الطلب رجع لقيد المراجعة.";
    await loadSubmissions();
  } catch (error) {
    requestsMessage.className = "message";
    requestsMessage.textContent = error.message;
  } finally {
    requestBusy = false;
    if (button) button.disabled = false;
  }
}

/* كل أقسام اللوحة بتتحمّل من نفس المكان، سواء دخلت من صفحة الدخول أو الصفحة اتحدّثت. */
/* كل قسم بيتحمّل لوحده: لو قسم فشل، الباقي بيفضل شغال وقائمة الجلسات مش بتختفي. */
/* ─────────── طلبات المساهمة ─────────── */
const contribList = document.querySelector("#contribList");
const contribMessage = document.querySelector("#contribMessage");
const contribBadge = document.querySelector("#contribBadge");
let contribItems = [];
let contribBusy = false;

const CONTRIB_KIND_LABEL = { info: "معلومة ناقصة", fix: "تصحيح", offer: "عرض جديد", photos: "صور جديدة", owner: "عرض أو صور" };

function renderContributions() {
  if (!contribList) return;
  contribList.replaceChildren();
  if (!contribItems.length) {
    addText(contribList, "p", "muted", "مفيش طلبات مساهمة لحد دلوقتي.");
    if (contribBadge) contribBadge.hidden = true;
    return;
  }
  const pending = contribItems.filter(item => item.status === "pending").length;
  if (contribBadge) {
    contribBadge.hidden = pending === 0;
    contribBadge.textContent = pending ? pending + " في الانتظار" : "";
  }
  contribItems.forEach(item => {
    const row = document.createElement("div");
    row.className = "request-row";
    const head = document.createElement("div");
    head.className = "request-head";
    const fromSuggest = item.pagePath === "/suggest/";
    const where = item.place || (fromSuggest ? "" : (item.pageTitle || item.pagePath));
    const ROLE_LABEL = { "place-owner": "مسؤول المكان", "photographer": "مصور", "past-experience": "تجربة سابقة" };
    const roleLabel = ROLE_LABEL[item.role] || "";
    addText(head, "b", "", (CONTRIB_KIND_LABEL[item.kind] || item.kind) + (where ? " — " + where : "") + (roleLabel ? " · " + roleLabel : ""));
    addText(head, "small", "row-count contrib-status", item.status === "pending" ? "في الانتظار" : item.status === "approved" ? "تمت الموافقة" : "مرفوض");
    const body = document.createElement("p");
    body.className = "request-body";
    body.textContent = item.body;
    const meta = document.createElement("p");
    meta.className = "row-count";
    const addPart = (label, value, ltr) => {
      if (!value) return;
      if (meta.childNodes.length) meta.append(" · ");
      if (label) meta.append(label);
      if (ltr) {
        const bdi = document.createElement("bdi");
        bdi.dir = "ltr";
        bdi.textContent = value;
        meta.append(bdi);
      } else {
        meta.append(value);
      }
    };
    addPart("السعر: ", item.price, false);
    addPart("الصور: ", item.driveLink, true);
    addPart("الاسم: ", item.name, false);
    addPart("التواصل: ", item.contact, true);
    if (!item.place) addPart("", item.pagePath, true);
    const actions = document.createElement("div");
    actions.className = "place-row-actions";
    [["approved", "موافقة"], ["rejected", "رفض"], ["pending", "رجّع للانتظار"]].forEach(([status, label]) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "small-button" + (status === "approved" ? "" : " secondary");
      btn.textContent = label;
      btn.disabled = item.status === status;
      btn.addEventListener("click", () => setContributionStatus(item, status, btn));
      actions.append(btn);
    });
    if (item.status === "rejected") {
      const del = document.createElement("button");
      del.type = "button";
      del.className = "small-button danger";
      del.textContent = "مسح";
      del.addEventListener("click", () => deleteRejectedRow("contribution", item, del, loadContributions));
      actions.append(del);
    }
    row.append(head, body, meta, actions);
    contribList.append(row);
  });
}

async function loadContributions() {
  try {
    const data = await api("/api/admin/contributions");
    contribItems = Array.isArray(data.contributions) ? data.contributions : [];
    renderContributions();
    setMessage(contribMessage, "");
  } catch (error) {
    noteLoadFailure("طلبات المساهمة", error);
    setMessage(contribMessage, error.message);
  }
}

async function setContributionStatus(item, status, button) {
  if (contribBusy) return;
  contribBusy = true;
  if (button) button.disabled = true;
  setMessage(contribMessage, "جارٍ حفظ القرار…");
  try {
    await api("/api/admin/contributions/" + encodeURIComponent(item.id), { method: "PUT", body: JSON.stringify({ status }) });
    setMessage(contribMessage, status === "approved" ? "تمت الموافقة." : status === "rejected" ? "تم رفض الطلب." : "الطلب رجع للانتظار.", true);
    await loadContributions();
  } catch (error) {
    setMessage(contribMessage, error.message);
  } finally {
    contribBusy = false;
    if (button) button.disabled = false;
  }
}

/* ─────────── خطة النشر ─────────── */
const planList = document.querySelector("#planList");
const planMessage = document.querySelector("#planMessage");
let planSchedule = null;
let planBusy = false;

const planAr = value => String(value).replace(/[0-9]/g, digit => "٠١٢٣٤٥٦٧٨٩"[Number(digit)]);
const PLAN_MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
const PLAN_DAYS = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
function planDayLabel(value) {
  const bits = String(value || "").split("-").map(Number);
  if (bits.length < 3 || !bits[0]) return "";
  const date = new Date(Date.UTC(bits[0], (bits[1] || 1) - 1, bits[2] || 1));
  return PLAN_DAYS[date.getUTCDay()] + " " + planAr(bits[2]) + " " + PLAN_MONTHS[(bits[1] || 1) - 1];
}
function planTimeLabel(value) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(String(value || ""));
  if (!match) return "";
  const hour = Number(match[1]);
  return planAr(hour % 12 || 12) + ":" + planAr(match[2]) + (hour < 12 ? " ص" : " م");
}

function planPostRow(post, done) {
  const row = document.createElement("div");
  row.className = "section-row";
  const main = document.createElement("div");
  main.className = "section-row-main";
  addText(main, "strong", "", post.name || "بند");
  const where = post.channel === "site" ? "الموقع" : (Array.isArray(post.channels) ? post.channels.join(" · ") : "الميديا");
  const sub = [
    post.kind === "session" ? post.photographer : "",
    post.place || "",
    post.date ? planDayLabel(post.date) : "",
    post.channel === "media" ? planTimeLabel(post.time) : "",
    where
  ].filter(Boolean).join(" · ");
  addText(main, "small", "row-count", sub);
  const button = document.createElement("button");
  button.type = "button";
  button.className = "small-button" + (done ? " secondary" : "");
  button.textContent = done ? "رجّعه للجدول" : "اتنشر";
  button.addEventListener("click", () => markPlan(post, !done, button));
  row.append(main, button);
  return row;
}

function renderPlan() {
  if (!planList) return;
  planList.replaceChildren();
  if (!planSchedule) {
    addText(planList, "p", "muted", "جارٍ تحميل الجدول…");
    return;
  }
  const counts = planSchedule.counts || {};
  const places = (planSchedule.plans && planSchedule.plans.places) || { posts: [], done: [] };
  const sessions = (planSchedule.plans && planSchedule.plans.sessions) || { posts: [], done: [] };
  addText(planList, "p", "row-count", "الجدول فيه " + planAr(counts.posts || 0) + " بوست على " + planAr(counts.weeks || 0) + " أسابيع، من " + planDayLabel(planSchedule.start) + " لـ" + planDayLabel(counts.last || planSchedule.start) + ".");

  const block = (title, group) => {
    const box = document.createElement("section");
    box.className = "plan-group";
    const head = document.createElement("div");
    head.className = "plan-group-head";
    addText(head, "h3", "", title);
    /* اللي اتنشر بييجي في posts معلّم published عشان الصفحة العامة، وهنا بيتعرض من done. */
    const coming = (group.posts || []).filter(post => !post.published);
    addText(head, "small", "row-count", coming.length + " جاي · " + (group.done || []).length + " اتنشر");
    box.append(head);
    if (!coming.length) addText(box, "p", "muted", "مفيش بوستات جاية في الجدول.");
    coming.forEach(post => box.append(planPostRow(post, false)));
    (group.done || []).forEach(post => box.append(planPostRow(post, true)));
    planList.append(box);
  };
  block("منشورات الأماكن", places);
  block("منشورات الجلسات", sessions);

  const waiting = planSchedule.waiting || {};
  const waitingCount = (waiting.sessions || []).length + (waiting.places || []).length + (waiting.requests || []).length;
  if (waitingCount) {
    const box = document.createElement("section");
    box.className = "plan-group";
    addText(box, "h3", "", "مستني صور — مش في الجدول");
    (waiting.sessions || []).forEach(item => addText(box, "p", "row-count", "جلسة: " + item.name + (item.photographer ? " · " + item.photographer : "")));
    (waiting.places || []).forEach(item => addText(box, "p", "row-count", "مكان: " + item.name + (item.area ? " · " + item.area : "")));
    (waiting.requests || []).forEach(item => addText(box, "p", "row-count", "طلب: " + (item.place || item.person || "مشاركة") + (item.person && item.place ? " · " + item.person : "")));
    planList.append(box);
  }
}

async function markPlan(post, done, button) {
  if (planBusy) return;
  planBusy = true;
  if (button) button.disabled = true;
  setMessage(planMessage, "جارٍ الحفظ…");
  try {
    const body = post.channel === "site" ? { key: post.item, site: done } : { key: post.item, media: done };
    const data = await api("/api/admin/plan-marks", { method: "PUT", body: JSON.stringify(body) });
    if (data && data.schedule) planSchedule = data.schedule;
    renderPlan();
    setMessage(planMessage, done ? "اتعلّم إنه نزل، واللي بعده اتقدّم." : "رجع للجدول.", true);
  } catch (error) {
    setMessage(planMessage, error.message);
  } finally {
    planBusy = false;
    if (button) button.disabled = false;
  }
}

async function loadPlan() {
  try {
    const data = await api("/api/admin/plan");
    planSchedule = data;
    renderPlan();
    const settings = data.settings || {};
    const put = (selector, value) => {
      const input = document.querySelector(selector);
      if (input) input.value = value;
    };
    put("#planSessionSite", settings.sessionSitePerWeek || 3);
    put("#planSessionMedia", settings.sessionMediaPerWeek || 3);
    put("#planPlaceSite", settings.placeSitePerDay || 1);
    put("#planPlaceMedia", settings.placeMediaPerDay || 1);
    put("#planStart", settings.planStart || "");
    put("#planMediaTime", settings.mediaTime || "21:00");
    const check = (selector, value) => {
      const input = document.querySelector(selector);
      if (input) input.checked = value !== false;
    };
    check("#planMediaPage", settings.mediaPage);
    check("#planMediaGroup", settings.mediaGroup);
    check("#planMediaInstagram", settings.mediaInstagram);
    /* اختيار أول جلسة في الجدول: بتيجي من الجلسات اللي في الخطة نفسها. */
    const pinSelect = document.querySelector("#planPinSession");
    if (pinSelect) {
      const seen = new Set();
      const options = [];
      const all = [...((data.plans && data.plans.sessions && data.plans.sessions.posts) || []), ...((data.plans && data.plans.sessions && data.plans.sessions.done) || [])];
      all.forEach(post => {
        const id = String(post.item || "").replace(/^session:/, "");
        if (!id || seen.has(id)) return;
        seen.add(id);
        options.push({ id, name: post.name || id });
      });
      pinSelect.replaceChildren();
      const none = document.createElement("option");
      none.value = "";
      none.textContent = "من غير تثبيت";
      pinSelect.append(none);
      options.forEach(option => {
        const el = document.createElement("option");
        el.value = option.id;
        el.textContent = option.name;
        pinSelect.append(el);
      });
      pinSelect.value = settings.pinSession || "";
    }
    const line = document.querySelector("#planQueueLine");
    const counts = data.counts || {};
    if (line) line.textContent = "على الموقع: " + planAr(counts.places || 0) + " بوست أماكن و" + planAr(counts.sessions || 0) + " بوست جلسات في الجدول الحالي.";
    setMessage(planMessage, "");
  } catch (error) {
    noteLoadFailure("خطة النشر", error);
    setMessage(planMessage, error.message);
  }
}

document.querySelector("#planSettingsForm")?.addEventListener("submit", async event => {
  event.preventDefault();
  const value = selector => document.querySelector(selector)?.value || "";
  const checked = selector => document.querySelector(selector)?.checked !== false;
  setMessage(planMessage, "جارٍ حفظ القواعد…");
  try {
    await api("/api/admin/plan-settings", {
      method: "PUT",
      body: JSON.stringify({
        sessionSitePerWeek: Number(value("#planSessionSite")),
        sessionMediaPerWeek: Number(value("#planSessionMedia")),
        placeSitePerDay: Number(value("#planPlaceSite")),
        placeMediaPerDay: Number(value("#planPlaceMedia")),
        planStart: value("#planStart"),
        mediaTime: value("#planMediaTime"),
        pinSession: value("#planPinSession"),
        mediaPage: checked("#planMediaPage"),
        mediaGroup: checked("#planMediaGroup"),
        mediaInstagram: checked("#planMediaInstagram")
      })
    });
    setMessage(planMessage, "اتحفظت القواعد، والجدول اتحسب من جديد.", true);
    await loadPlan();
  } catch (error) {
    setMessage(planMessage, error.message);
  }
});

const panelLoaders = [
  ["الجلسات", loadSessions],
  ["الأقسام", loadSections],
  ["القائمة العلوية", loadNav],
  ["الأماكن", loadPlaces],
  ["طلبات المشاركة", loadSubmissions],
  ["الإحصاءات", loadStats],
  ["تقرير الحجوزات", loadReport],
  ["خطة النشر", loadPlan],
  ["طلبات المساهمة", loadContributions],
  ["الحجوزات", loadBookings],
  ["النسخ الاحتياطية", loadBackups],
  ["فحص الموقع", loadLiveCheck],
  ["المواعيد", loadHours],
  ["الإغلاق", loadClosures],
  ["مزامنة التقويم", loadCalendarSync],
  ["التقويم", loadCalendar]
];

async function loadPanelData() {
  const notice = document.querySelector("#panelNotice");
  if (notice) { notice.hidden = true; notice.textContent = ""; }
  const results = await Promise.allSettled(panelLoaders.map(job => job[1]()));
  const failed = [];
  results.forEach((result, index) => {
    if (result.status === "rejected") failed.push(panelLoaders[index][0]);
  });
  if (failed.length) panelNotice("تعذر تحميل " + failed.join(" و") + ". حدّث الصفحة وحاول تاني.");
}

async function checkSession() {
  try {
    const response = await fetch("/api/admin/me", {
      credentials: "same-origin",
      cache: "no-store"
    });
    if (response.ok) {
      showDashboard();
      await loadPanelData();
    }
  } catch {}
}

checkSession();

/* ─────────── الأقسام ─────────── */
const sectionsList = document.querySelector("#sectionsList");
const sectionsMessage = document.querySelector("#sectionsMessage");
const navList = document.querySelector("#navList");
const navMessage = document.querySelector("#navMessage");
const addSectionForm = document.querySelector("#addSectionForm");
const addNavForm = document.querySelector("#addNavForm");
const newNavType = document.querySelector("#newNavType");
const newNavTarget = document.querySelector("#newNavTarget");
const newNavLabel = document.querySelector("#newNavLabel");
let sections = [];
let navItems = [];
let orderBusy = false;

const sectionIdForName = name => sections.find(section => section.name === name)?.id || "";

function setMessage(node, text, ok = false) {
  if (!node) return;
  node.className = ok ? "message ok" : "message";
  node.textContent = text || "";
}

function populateSectionSelect(selected) {
  const select = document.querySelector("#placeSection");
  if (!select) return;
  const wanted = selected || select.value;
  select.replaceChildren();
  for (const section of sections) {
    const option = document.createElement("option");
    option.value = section.id;
    option.textContent = section.name;
    select.append(option);
  }
  if (wanted && sections.some(section => section.id === wanted)) select.value = wanted;
  else if (sections.length) select.value = sections[0].id;
}

function orderButtons(index, total, move) {
  const wrap = document.createElement("div");
  wrap.className = "order-buttons";
  const up = document.createElement("button");
  up.type = "button";
  up.className = "icon-button";
  up.textContent = "↑";
  up.title = "تحريك لأعلى";
  up.setAttribute("aria-label", "تحريك لأعلى");
  up.disabled = index === 0;
  up.addEventListener("click", () => move(-1));
  const down = document.createElement("button");
  down.type = "button";
  down.className = "icon-button";
  down.textContent = "↓";
  down.title = "تحريك لأسفل";
  down.setAttribute("aria-label", "تحريك لأسفل");
  down.disabled = index === total - 1;
  down.addEventListener("click", () => move(1));
  wrap.append(up, down);
  return wrap;
}

function nameInput(value, label, onSave) {
  const input = document.createElement("input");
  input.className = "row-name-input";
  input.value = value;
  input.maxLength = 40;
  input.setAttribute("aria-label", label);
  input.addEventListener("change", () => onSave(input));
  input.addEventListener("keydown", event => {
    if (event.key === "Enter") {
      event.preventDefault();
      input.blur();
    }
  });
  return input;
}

function renderSections() {
  if (!sectionsList) return;
  sectionsList.replaceChildren();
  if (!sections.length) {
    addText(sectionsList, "p", "muted", "لا توجد أقسام.");
    return;
  }
  sections.forEach((section, index) => {
    const row = document.createElement("div");
    row.className = "section-row";
    const main = document.createElement("div");
    main.className = "section-row-main";
    main.append(nameInput(section.name, "اسم القسم", input => renameSection(section, input)));
    /* العدد الكلي مش هو اللي على الموقع. بنفصل المنشور عن المخفي عشان الرقم ما يضللش. */
    const inSection = places.filter(place => (place.sectionId || sectionIdForName(place.category)) === section.id);
    const liveInSection = inSection.filter(place => place.published).length;
    const countText = section.places
      ? section.places + " مكان في القسم — منشور على الموقع " + liveInSection + "، ومخفي " + (section.places - liveInSection)
      : "من غير أماكن";
    addText(main, "small", "row-count", countText);
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "small-button secondary";
    if (section.places > 0) {
      remove.disabled = true;
      remove.textContent = "فيه " + section.places + " أماكن";
      remove.title = "انقل أماكن القسم لقسم تاني الأول";
    } else {
      remove.textContent = "حذف";
      remove.addEventListener("click", () => deleteSection(section));
    }
    row.append(orderButtons(index, sections.length, delta => moveSection(section, delta)), main, remove);
    sectionsList.append(row);
  });
}

async function loadSections() {
  try {
    const data = await api("/api/admin/sections");
    sections = Array.isArray(data.sections) ? data.sections : [];
    renderSections();
    populateSectionSelect();
    setMessage(sectionsMessage, "");
  } catch (error) {
    noteLoadFailure("الأقسام", error);
    setMessage(sectionsMessage, error.message);
  }
}

async function renameSection(section, input) {
  const name = input.value.trim();
  if (name === section.name) return;
  if (name.length < 2) {
    setMessage(sectionsMessage, "اسم القسم لازم يكون حرفين على الأقل.");
    input.value = section.name;
    return;
  }
  setMessage(sectionsMessage, "جارٍ حفظ اسم القسم…");
  try {
    await api("/api/admin/sections/" + encodeURIComponent(section.id), {
      method: "PUT",
      body: JSON.stringify({ name })
    });
    await Promise.all([loadSections(), loadPlaces()]);
    setMessage(sectionsMessage, "تم حفظ اسم القسم: " + name, true);
  } catch (error) {
    setMessage(sectionsMessage, error.message);
    input.value = section.name;
  }
}

async function moveSection(section, delta) {
  if (orderBusy) return;
  const index = sections.findIndex(item => item.id === section.id);
  const target = index + delta;
  if (index < 0 || target < 0 || target >= sections.length) return;
  orderBusy = true;
  const ids = sections.map(item => item.id);
  [ids[index], ids[target]] = [ids[target], ids[index]];
  setMessage(sectionsMessage, "جارٍ حفظ الترتيب…");
  try {
    await api("/api/admin/sections/order", { method: "PUT", body: JSON.stringify({ ids }) });
    await loadSections();
    setMessage(sectionsMessage, "تم حفظ ترتيب الأقسام.", true);
  } catch (error) {
    setMessage(sectionsMessage, error.message);
  } finally {
    orderBusy = false;
  }
}

async function deleteSection(section) {
  const ok = window.confirm("حذف قسم «" + section.name + "»؟ القسم فاضي، فمش هيتأثر أي مكان.");
  if (!ok) return;
  setMessage(sectionsMessage, "جارٍ حذف القسم…");
  try {
    await api("/api/admin/sections/" + encodeURIComponent(section.id), { method: "DELETE" });
    await Promise.all([loadSections(), loadNav()]);
    setMessage(sectionsMessage, "تم حذف القسم «" + section.name + "».", true);
  } catch (error) {
    setMessage(sectionsMessage, error.message);
  }
}

addSectionForm?.addEventListener("submit", async event => {
  event.preventDefault();
  const input = document.querySelector("#newSectionName");
  const name = input.value.trim();
  if (name.length < 2) {
    setMessage(sectionsMessage, "اسم القسم لازم يكون حرفين على الأقل.");
    return;
  }
  const button = addSectionForm.querySelector("button");
  button.disabled = true;
  setMessage(sectionsMessage, "جارٍ إضافة القسم…");
  try {
    await api("/api/admin/sections", { method: "POST", body: JSON.stringify({ name }) });
    input.value = "";
    await loadSections();
    setMessage(sectionsMessage, "تمت إضافة قسم «" + name + "» في آخر القائمة.", true);
  } catch (error) {
    setMessage(sectionsMessage, error.message);
  } finally {
    button.disabled = false;
  }
});

/* ─────────── القائمة العلوية ─────────── */

function navTargetLabel(item) {
  if (item.targetType === "section") {
    const section = sections.find(entry => entry.id === item.targetId);
    return "قسم · " + (section ? section.name : "قسم محذوف");
  }
  if (item.targetType === "place") {
    const place = places.find(entry => entry.id === item.targetId);
    return "مكان · " + (place ? place.name : "مكان محذوف");
  }
  return "صفحة داخلية";
}

function renderNav() {
  if (!navList) return;
  navList.replaceChildren();
  if (!navItems.length) {
    addText(navList, "p", "muted", "لا توجد عناصر.");
    return;
  }
  navItems.forEach((item, index) => {
    const row = document.createElement("div");
    row.className = "nav-row" + (item.visible ? "" : " nav-row-hidden");
    const main = document.createElement("div");
    main.className = "nav-row-main";
    main.append(nameInput(item.label, "اسم العنصر في القائمة", input => renameNav(item, input)));
    addText(main, "small", "row-count", navTargetLabel(item) + (item.visible ? "" : " · مخفي"));
    const actions = document.createElement("div");
    actions.className = "row-actions";
    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = item.visible ? "small-button secondary" : "small-button";
    toggle.textContent = item.visible ? "إخفاء" : "إظهار";
    toggle.addEventListener("click", () => toggleNav(item));
    actions.append(toggle);
    if (!item.system) {
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "small-button secondary";
      remove.textContent = "حذف";
      remove.addEventListener("click", () => deleteNav(item));
      actions.append(remove);
    }
    row.append(orderButtons(index, navItems.length, delta => moveNav(item, delta)), main, actions);
    navList.append(row);
  });
}

function populateNavTargets() {
  if (!newNavTarget) return;
  const type = newNavType?.value === "place" ? "place" : "section";
  const options = type === "place"
    ? places.map(place => ({ id: place.id, label: place.name }))
    : sections.map(section => ({ id: section.id, label: section.name }));
  newNavTarget.replaceChildren();
  for (const option of options) {
    const node = document.createElement("option");
    node.value = option.id;
    node.textContent = option.label;
    newNavTarget.append(node);
  }
  if (newNavLabel && !newNavLabel.dataset.touched) newNavLabel.value = options[0]?.label || "";
}

async function loadNav() {
  try {
    const data = await api("/api/admin/nav");
    navItems = Array.isArray(data.items) ? data.items : [];
    renderNav();
    populateNavTargets();
    setMessage(navMessage, "");
  } catch (error) {
    noteLoadFailure("القائمة العلوية", error);
    setMessage(navMessage, error.message);
  }
}

async function renameNav(item, input) {
  const label = input.value.trim();
  if (label === item.label) return;
  if (label.length < 2) {
    setMessage(navMessage, "اسم العنصر لازم يكون حرفين على الأقل.");
    input.value = item.label;
    return;
  }
  setMessage(navMessage, "جارٍ حفظ اسم العنصر…");
  try {
    await api("/api/admin/nav/" + encodeURIComponent(item.id), {
      method: "PUT",
      body: JSON.stringify({ label })
    });
    await loadNav();
    setMessage(navMessage, "تم حفظ اسم العنصر: " + label, true);
  } catch (error) {
    setMessage(navMessage, error.message);
    input.value = item.label;
  }
}

async function toggleNav(item) {
  setMessage(navMessage, item.visible ? "جارٍ إخفاء العنصر…" : "جارٍ إظهار العنصر…");
  try {
    await api("/api/admin/nav/" + encodeURIComponent(item.id), {
      method: "PUT",
      body: JSON.stringify({ visible: !item.visible })
    });
    await loadNav();
    setMessage(navMessage, item.visible ? "العنصر اتخفي من القائمة، وبياناته محفوظة." : "العنصر رجع ظاهر في القائمة.", true);
  } catch (error) {
    setMessage(navMessage, error.message);
  }
}

async function moveNav(item, delta) {
  if (orderBusy) return;
  const index = navItems.findIndex(entry => entry.id === item.id);
  const target = index + delta;
  if (index < 0 || target < 0 || target >= navItems.length) return;
  orderBusy = true;
  const ids = navItems.map(entry => entry.id);
  [ids[index], ids[target]] = [ids[target], ids[index]];
  setMessage(navMessage, "جارٍ حفظ الترتيب…");
  try {
    await api("/api/admin/nav/order", { method: "PUT", body: JSON.stringify({ ids }) });
    await loadNav();
    setMessage(navMessage, "تم حفظ ترتيب القائمة.", true);
  } catch (error) {
    setMessage(navMessage, error.message);
  } finally {
    orderBusy = false;
  }
}

async function deleteNav(item) {
  const ok = window.confirm("حذف «" + item.label + "» من القائمة؟ الإخفاء بيسيب بياناته، الحذف لأ.");
  if (!ok) return;
  setMessage(navMessage, "جارٍ حذف العنصر…");
  try {
    await api("/api/admin/nav/" + encodeURIComponent(item.id), { method: "DELETE" });
    await loadNav();
    setMessage(navMessage, "تم حذف العنصر من القائمة.", true);
  } catch (error) {
    setMessage(navMessage, error.message);
  }
}

newNavType?.addEventListener("change", populateNavTargets);
newNavTarget?.addEventListener("change", () => {
  if (!newNavLabel || newNavLabel.dataset.touched) return;
  newNavLabel.value = newNavTarget.selectedOptions[0]?.textContent || "";
});
newNavLabel?.addEventListener("input", () => { newNavLabel.dataset.touched = "1"; });

addNavForm?.addEventListener("submit", async event => {
  event.preventDefault();
  const type = newNavType?.value === "place" ? "place" : "section";
  const targetId = newNavTarget?.value || "";
  const label = newNavLabel?.value.trim() || "";
  if (!targetId) {
    setMessage(navMessage, "اختار القسم أو المكان اللي العنصر هيوصل له.");
    return;
  }
  if (label.length < 2) {
    setMessage(navMessage, "اسم العنصر لازم يكون حرفين على الأقل.");
    return;
  }
  const button = addNavForm.querySelector("button");
  button.disabled = true;
  setMessage(navMessage, "جارٍ إضافة العنصر…");
  try {
    await api("/api/admin/nav", { method: "POST", body: JSON.stringify({ targetType: type, targetId, label }) });
    if (newNavLabel) {
      newNavLabel.value = "";
      delete newNavLabel.dataset.touched;
    }
    await loadNav();
    setMessage(navMessage, "تمت إضافة «" + label + "» في آخر القائمة.", true);
  } catch (error) {
    setMessage(navMessage, error.message);
  } finally {
    button.disabled = false;
  }
});

/* ─────────── الأرقام ─────────── */
let statsDays = 30;

function statBar(value, max) {
  const width = Math.max(2, Math.round((value / Math.max(1, max)) * 100));
  return '<span class="stat-bar" style="--w:' + width + '%"></span>';
}

function renderStats(data) {
  const grid = document.querySelector("#statsGrid");
  if (!grid) return;
  const max = Math.max(1, ...data.pages.map(page => page.n));
  const cards = '<div class="stat-cards">'
    + '<div class="stat-card"><small>زيارات في ' + data.days + ' يوم</small><b>' + data.total + '</b></div>'
    + '<div class="stat-card"><small>زيارات النهارده</small><b>' + data.today + '</b></div>'
    + '<div class="stat-card"><small>صفحات اتشافت</small><b>' + data.pages.length + '</b></div>'
    + '</div>';
  const pages = data.pages.length
    ? '<table class="stat-table"><thead><tr><th>الصفحة</th><th>زيارات</th></tr></thead><tbody>'
      + data.pages.map(page => '<tr><td>' + page.label + '</td><td class="stat-num">' + page.n + statBar(page.n, max) + '</td></tr>').join('')
      + '</tbody></table>'
    : '<p class="muted">لسه مفيش زيارات متسجلة في المدة دي.</p>';
  const events = data.events.length
    ? '<table class="stat-table"><thead><tr><th>الحدث</th><th>مرات</th></tr></thead><tbody>'
      + data.events.map(event => '<tr><td>' + event.label + ((event.detailLabel || event.detail) ? ' · ' + (event.detailLabel || event.detail) : '') + '</td><td class="stat-num">' + event.n + '</td></tr>').join('')
      + '</tbody></table>'
    : '<p class="muted">لسه مفيش ضغطات متسجلة.</p>';
  const counters = data.bookingCounters || { places: [], photographers: [] };
  const counterTable = (rows, firstHead, empty) => rows.length
    ? '<table class="stat-table"><thead><tr><th>' + firstHead + '</th><th>حجوزات</th><th>ضغطات الحجز</th></tr></thead><tbody>'
      + rows.map(row => '<tr><td>' + row.place + '</td><td class="stat-num">' + row.bookings + '</td><td class="stat-num">' + row.clicks + '</td></tr>').join('')
      + '</tbody></table>'
    : '<p class="muted">' + empty + '</p>';
  grid.innerHTML = cards
    + '<h3 class="stat-heading">أكتر الصفحات زيارة</h3>' + pages
    + '<h3 class="stat-heading">الحجز لكل مكان</h3>' + counterTable(counters.places, 'المكان', 'لسه مفيش حجوزات ولا ضغطات حجز في المدة دي.')
    + '<h3 class="stat-heading">الحجز لكل مصور</h3>' + counterTable(counters.photographers, 'المصور', 'لسه مفيش حجوزات مرتبطة بمصور في المدة دي.')
    + '<h3 class="stat-heading">الحجز والمشاركة</h3>' + events;
}

async function loadStats(days) {
  if (days) statsDays = days;
  const grid = document.querySelector("#statsGrid");
  const message = document.querySelector("#statsMessage");
  if (!grid) return;
  try {
    const response = await fetch("/api/admin/stats?days=" + encodeURIComponent(statsDays), {
      credentials: "same-origin",
      cache: "no-store"
    });
    if (!response.ok) throw new Error("تعذر تحميل الأرقام.");
    renderStats(await response.json());
    if (message) message.textContent = "";
  } catch (error) {
    noteLoadFailure("الإحصاءات", error);
    if (message) {
      message.className = "message";
      message.textContent = error.message;
    }
  }
}

document.addEventListener("click", event => {
  const button = event.target.closest("#statsRange [data-days]");
  if (!button) return;
  document.querySelectorAll("#statsRange [data-days]").forEach(other => other.classList.toggle("is-on", other === button));
  loadStats(Number(button.dataset.days) || 30);
});


/* ─────────── تقرير الحجوزات: لكل مكان ولكل مصور ─────────── */
let reportMonths = { current: "", previous: "" };

function reportName(value) {
  return String(value == null ? "" : value).replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
}

function reportList(title, rows, emptyText) {
  if (!rows || !rows.length) return '<h3 class="stat-heading">' + title + '</h3><p class="muted">' + emptyText + '</p>';
  const items = rows.map(row => {
    const parts = [];
    if (row.confirmed) parts.push('مؤكد ' + row.confirmed);
    if (row.pending) parts.push('مبدئي ' + row.pending);
    if (row.expired) parts.push('انتهى ' + row.expired);
    if (row.cancelled) parts.push('ملغي ' + row.cancelled);
    return '<div class="report-row">'
      + '<span class="rr-name">' + reportName(row.name) + '</span>'
      + '<span class="rr-total">' + row.all + '</span>'
      + '<span class="rr-break">' + (parts.length ? parts.join(' · ') : 'مفيش تفاصيل') + '</span>'
      + '</div>';
  }).join('');
  return '<h3 class="stat-heading">' + title + '</h3><div class="report-list">' + items + '</div>';
}

function renderReport(data) {
  const grid = document.querySelector("#reportGrid");
  if (!grid) return;
  reportMonths = { current: data.current || "", previous: data.previous || "" };
  const totals = data.totals || { all: 0, confirmed: 0, pending: 0, expired: 0, cancelled: 0 };
  const cards = '<div class="stat-cards">'
    + '<div class="stat-card"><small>حجوزات ' + reportName(data.label || "") + '</small><b>' + totals.all + '</b></div>'
    + '<div class="stat-card"><small>مؤكد</small><b>' + totals.confirmed + '</b></div>'
    + '<div class="stat-card"><small>مبدئي</small><b>' + totals.pending + '</b></div>'
    + '<div class="stat-card"><small>انتهى وقته</small><b>' + totals.expired + '</b></div>'
    + '</div>';
  const empty = 'مفيش حجوزات من الموقع في الشهر ده.';
  grid.innerHTML = cards
    + reportList("الأماكن", data.places, empty)
    + reportList("المصورون", data.photographers, empty)
    + '<p class="muted">' + reportName(data.counted || "") + '</p>';
}

async function loadReport(month) {
  const grid = document.querySelector("#reportGrid");
  const message = document.querySelector("#reportMessage");
  if (!grid) return;
  try {
    const query = month ? "?month=" + encodeURIComponent(month) : "";
    const response = await fetch("/api/admin/booking-report" + query, { credentials: "same-origin", cache: "no-store" });
    if (!response.ok) throw new Error("تعذر تحميل تقرير الحجوزات.");
    renderReport(await response.json());
    if (message) message.textContent = "";
  } catch (error) {
    noteLoadFailure("تقرير الحجوزات", error);
    if (message) {
      message.className = "message";
      message.textContent = error.message;
    }
  }
}

document.addEventListener("click", event => {
  const button = event.target.closest("#reportRange [data-month]");
  if (!button) return;
  document.querySelectorAll("#reportRange [data-month]").forEach(other => other.classList.toggle("is-on", other === button));
  const wanted = button.dataset.month === "previous" ? reportMonths.previous : reportMonths.current;
  loadReport(wanted);
});

/* ─────────── الحجوزات: مبدئي / مؤكد / ملغي ─────────── */
const BOOKING_STATUS_LABELS = {
  pending: "مبدئي — مستني تأكيد",
  confirmed: "مؤكد",
  cancelled: "ملغي",
  expired: "انتهى وقته"
};

function bookingClock(minutes) {
  const h = Math.floor(Number(minutes) / 60);
  const m = Number(minutes) % 60;
  return String(h).padStart(2, "0") + ":" + String(m).padStart(2, "0");
}

function bookingDay(value) {
  const parts = String(value || "").split("-");
  if (parts.length !== 3) return value || "";
  const date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  const days = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
  const ok = !Number.isNaN(date.getTime());
  return parts[2] + "/" + parts[1] + "/" + parts[0] + (ok ? " (" + days[date.getDay()] + ")" : "");
}

function renderBookings() {
  bookingsList.replaceChildren();
  const live = bookings.filter(item => item.status === "pending").length;
  bookingsBadge.hidden = live === 0;
  bookingsBadge.textContent = live ? live + " مستني تأكيد" : "";
  if (!bookings.length) {
    addText(bookingsList, "p", "muted", "لا توجد حجوزات حتى الآن.");
    return;
  }
  for (const item of bookings) {
    const card = document.createElement("article");
    card.className = "request-row request-" + (item.status === "confirmed" ? "approved" : item.status === "cancelled" || item.status === "expired" ? "rejected" : "pending");

    const main = document.createElement("div");
    main.className = "request-main";
    const top = document.createElement("div");
    top.className = "request-top";
    addText(top, "h3", "", bookingDay(item.date) + " · " + bookingClock(item.start_min) + "–" + bookingClock(item.end_min));
    addText(top, "span", "request-kind", item.photographer_name || item.photographer_key);
    addText(top, "span", "request-state " + (item.status === "confirmed" ? "approved" : item.status === "cancelled" || item.status === "expired" ? "rejected" : "pending"), BOOKING_STATUS_LABELS[item.status] || item.status);
    main.append(top);
    addText(main, "p", "request-address", (item.place || "") + (item.session_id ? " · " + item.session_id : ""));

    const facts = document.createElement("dl");
    facts.className = "request-facts";
    factRow(facts, "العميل", item.client_name);
    factRow(facts, "الموبايل", item.client_phone, "tel:" + item.client_phone, item.client_phone);
    if (item.package) factRow(facts, "الباقة", item.package);
    if (item.notes) factRow(facts, "ملاحظات", item.notes);
    factRow(facts, "رقم الحجز", item.id);
    if (item.status === "pending" && item.expires_at) factRow(facts, "الميعاد محفوظ لحد", item.expires_at + " UTC");
    factRow(facts, "التقويم", item.google_event_id ? "متسجل في التقويم" : item.calendar_error ? "مش متسجل: " + item.calendar_error : "لسه ما اتسجلش");
    main.append(facts);

    const actions = document.createElement("div");
    actions.className = "place-row-actions";
    const notifyVenue = venueNotifyButton(item);
    if (notifyVenue) actions.append(notifyVenue);
    if (item.status === "pending") {
      const confirmButton = document.createElement("button");
      confirmButton.type = "button";
      confirmButton.className = "small-button";
      confirmButton.textContent = "تأكيد الحجز";
      confirmButton.addEventListener("click", () => setBookingStatus(item.id, "confirmed"));
      actions.append(confirmButton);
    }
    if (item.status === "pending" || item.status === "confirmed") {
      const cancelButton = document.createElement("button");
      cancelButton.type = "button";
      cancelButton.className = "small-button secondary";
      cancelButton.textContent = "إلغاء وفك الميعاد";
      cancelButton.addEventListener("click", () => setBookingStatus(item.id, "cancelled"));
      actions.append(cancelButton);
    }
    if (item.status === "cancelled" || item.status === "expired") {
      const removeButton = document.createElement("button");
      removeButton.type = "button";
      removeButton.className = "small-button secondary";
      removeButton.textContent = "حذف";
      removeButton.addEventListener("click", () => deleteBooking(item));
      actions.append(removeButton);
    }
    card.append(main, actions);
    bookingsList.append(card);
  }
}

async function loadCalendarSync() {
  if (!calendarSync) return;
  try {
    const data = await api("/api/admin/calendar-blocks/state");
    const state = data.state || {};
    if (!state.at && !state.blocks) {
      calendarSync.textContent = "مزامنة التقويم لسه ما اشتغلتش. أول ما تبدأ، الفواصل اللي جاية من التقويم هتتقفل في المواعيد المتاحة.";
      return;
    }
    const when = String(state.at || "").replace("T", " ").replace("Z", "").slice(0, 16);
    calendarSync.textContent = "مزامنة التقويم شغالة: آخر مزامنة " + (when || "—") + " · " + (state.blocks || 0) + " فاصل مسجل" + (state.from && state.to ? " من " + state.from + " لـ " + state.to : "") + ".";
  } catch (error) {
    calendarSync.textContent = "تعذر قراءة حالة مزامنة التقويم.";
  }
}

async function loadLiveCheck() {
  if (!liveCheckList) return;
  try {
    const data = await api("/api/admin/live-check");
    renderLiveCheck(data.check);
    autoCheckAfterPublish(data.check).catch(() => {});
  } catch (error) {
    noteLoadFailure("فحص الموقع", error);
    if (liveCheckMessage) liveCheckMessage.textContent = error.message;
  }
}

function renderLiveCheck(check) {
  liveCheckList.replaceChildren();
  if (!check) {
    addText(liveCheckList, "p", "muted", "لسه مفيش فحص مسجل. اضغط «افحص دلوقتي».");
    return;
  }
  const card = document.createElement("article");
  card.className = "place-row";
  const main = document.createElement("div");
  main.className = "place-row-main";
  addText(main, "h3", "", check.ok ? "الفحص تمام" : "الفحص لقى مشاكل");
  addText(main, "span", check.ok ? "place-state published" : "place-state draft", check.ok ? "سليم" : check.problems.length + " مشكلة");
  addText(main, "small", "place-meta", backupStamp(check.ran_at) + " · " + check.pages + " صفحة · إصدار " + (check.tag || "غير معروف"));
  if (!check.ok && Array.isArray(check.problems) && check.problems.length) {
    const list = document.createElement("ul");
    list.className = "place-description";
    for (const problem of check.problems.slice(0, 8)) {
      const item = document.createElement("li");
      item.textContent = problem;
      list.append(item);
    }
    main.append(list);
  }
  card.append(main);
  liveCheckList.append(card);
}

const LIVE_CHECK_ROUTES = ["/", "/places/", "/sessions/", "/sessions/rehana/", "/sessions/flamingo/", "/sessions/mosheer/", "/photographers/ibrahim-matar/", "/about/", "/faq/", "/areas/"];
/* صفحات الجلسات اللي بيتأكد إن زرار الحجز فيها صح أو غلط — القرار بيتحسب من البيانات
   نفسها (باقة ظاهرة + مواعيد متاحة فعلًا)، مش من قايمة مكتوبة بإيد. */
const LIVE_CHECK_SESSIONS = ["/sessions/rehana/", "/sessions/flamingo/", "/sessions/mosheer/", "/sessions/porto/", "/sessions/villa/", "/sessions/qasr/", "/sessions/plaza/"];

async function liveCheckFetch(path) {
  const response = await fetch(path + (path.includes("?") ? "&" : "?") + "livecheck=" + Date.now(), { credentials: "same-origin", cache: "no-store" });
  const text = response.status === 200 ? await response.text() : "";
  return { status: response.status, text };
}

/* الفحص بيتم من المتصفح على نفس الموقع اللي الزائر بيشوفه، والنتيجة بتتسجل على السيرفر. */
async function performLiveCheck() {
  const problems = [];
  let tag = "";
  let pages = 0;
  for (const route of LIVE_CHECK_ROUTES) {
    try {
      const { status, text } = await liveCheckFetch(route);
      pages++;
      if (status !== 200) { problems.push(route + " رجّع " + status + " مش 200."); continue; }
      const found = (text.match(/site\d+-\d+/) || [""])[0];
      if (found) tag = found;
      if (!/<h1|<section|<main/.test(text)) problems.push(route + " صفحة فاضية.");
    } catch (error) {
      problems.push(route + " مش بيفتح.");
    }
  }
  /* زرار الحجز مسموح بس لما الصفحة تعرض باقة ومواعيدها قابلة للحجز فعلًا.
     الحالتين بيتقروا من الصفحة نفسها ومن واجهة المواعيد، فالفحص بيمشي مع الموقع. */
  for (const route of LIVE_CHECK_SESSIONS) {
    try {
      const { text } = await liveCheckFetch(route);
      const hasPackage = /class="s2-price"|class="s2-pkg-price"|class="package-price"/.test(text);
      const id = route.replace(/^\/sessions\//, "").replace(/\/$/, "");
      const probe = new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10);
      let hasHours = false;
      try {
        const response = await fetch("/api/bookings/availability?session=" + encodeURIComponent(id) + "&date=" + probe, { credentials: "same-origin", cache: "no-store" });
        const data = response.ok ? await response.json() : null;
        hasHours = Array.isArray(data?.slots) && data.slots.length > 0;
      } catch {}
      const wantsButton = hasPackage && hasHours;
      const hasButton = /data-book-session/.test(text);
      if (wantsButton && !hasButton) problems.push(route + " فيه باقة ومواعيد المفروض يبقى فيها زرار حجز ومفيش.");
      if (!wantsButton && hasButton) {
        problems.push(route + " فيه زرار حجز من غير " + (hasPackage ? "مواعيد متاحة" : "باقة معروضة") + ".");
      }
    } catch {}
  }
  /* ═══ فحص صفحات كريم/ديزرت روز (خمس تأكيدات) ═══════════════════════════
     ١) إنجليزي + صفر نص عربي. ٢) كل جلسة حيّة مربوطة من صفحة المكان وصفحة المصور.
     ٣) كل صفحة جلسة في الـsitemap بترجع 200. ٤) باقي صفحات الأماكن لسه عربي.
     ٥) مفيش لينك في الموقع بيروح على ٤٠٤. كل بند بيتعرض باسم الصفحة. */
  const KAREM_EN_PAGES = [
    "/places/desert-rose-place/",
    "/photographers/karem-ahmed/",
    "/photographers/karem-ahmed/showcase/",
    "/sessions/desert-rose-pink-dress/",
    "/sessions/desert-rose-couples/",
    "/sessions/desert-rose-mother-and-son/",
    "/sessions/desert-rose-family-sunset/"
  ];
  const KAREM_LIVE_SESSIONS = [
    "/sessions/desert-rose-pink-dress/",
    "/sessions/desert-rose-couples/",
    "/sessions/desert-rose-mother-and-son/",
    "/sessions/desert-rose-family-sunset/"
  ];
  const ARABIC_PLACE_PAGES = [
    "/places/rehana-place/",
    "/places/flamingo-location/",
    "/places/mosheer-place/",
    "/places/porto-session/",
    "/places/maadi-island-place/",
    "/places/loaloa-hotel-place/",
    "/places/villa-wazir-place/",
    "/places/madinaty-place/",
    "/places/qasr-place/",
    "/places/laura-place/",
    "/places/plaza-place/",
    "/places/villa-location/"
  ];
  const ARABIC_CHAR = /[\u0600-\u06FF]/;
  const stripShell = html => html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ");
  const arabicLeft = html => [...new Set(stripShell(html)
    .split(/<[^>]+>/)
    .map(part => part.replace(/\s+/g, " ").trim())
    .filter(part => part && ARABIC_CHAR.test(part)))];
  const fetchedKarem = {};
  for (const route of KAREM_EN_PAGES) {
    try {
      const { status, text } = await liveCheckFetch(route);
      fetchedKarem[route] = text;
      pages++;
      if (status !== 200) { problems.push(route + " رجّع " + status + " مش 200."); continue; }
      const htmlTag = (text.match(/<html[^>]*>/) || [""])[0];
      if (!/lang="en"/.test(htmlTag) || !/dir="ltr"/.test(htmlTag)) {
        problems.push(route + " مش إنجليزي: " + (htmlTag || "مفيش وسم html") + ".");
      }
      const left = arabicLeft(text);
      if (left.length) problems.push(route + " فيه نص عربي: «" + left.slice(0, 3).join("»، «") + "».");
    } catch (error) {
      problems.push(route + " مش بيفتح.");
    }
  }
  const sessionHrefs = html => new Set(((html || "").match(/href="\/sessions\/[a-z0-9-]+\/"/g) || []).map(href => href.slice(6, -1)));
  for (const page of ["/places/desert-rose-place/", "/photographers/karem-ahmed/"]) {
    const html = fetchedKarem[page];
    if (!html) continue;
    const found = sessionHrefs(html);
    const missing = KAREM_LIVE_SESSIONS.filter(route => !found.has(route));
    if (missing.length) problems.push(page + " ناقصه لينكات: " + missing.join("، ") + ".");
  }
  try {
    const { text: sitemap } = await liveCheckFetch("/sitemap.xml");
    const sessionRoutes = [...new Set((sitemap.match(/<loc>[^<]*\/sessions\/[^<]*<\/loc>/g) || [])
      .map(tag => tag.replace(/<[^>]+>/g, "").replace(/^https?:\/\/[^/]+/, "")))];
    for (const route of sessionRoutes) {
      const { status } = await liveCheckFetch(route);
      if (status !== 200) problems.push("صفحة في الـsitemap مش شغالة: " + route + " (" + status + ").");
    }
    /* كل صفحة جلسة في الـsitemap لازم تبقى ظاهرة كلينك في صفحة «كل الجلسات»،
       وإلا الجلسة موجودة وحدش بيوصلها من التصفح. */
    const { text: allSessions } = await liveCheckFetch("/sessions/");
    const listed = sessionHrefs(allSessions);
    const notListed = sessionRoutes.filter(route => route !== "/sessions/" && !listed.has(route));
    if (notListed.length) problems.push("جلسات في الـsitemap مش ظاهرة في /sessions/: " + notListed.slice(0, 8).join("، ") + (notListed.length > 8 ? " وغيرهم" : "") + ".");
  } catch {}
  for (const route of ARABIC_PLACE_PAGES) {
    try {
      const { status, text } = await liveCheckFetch(route);
      if (status !== 200) continue;
      const htmlTag = (text.match(/<html[^>]*>/) || [""])[0];
      if (!/lang="ar"/.test(htmlTag) || !/dir="rtl"/.test(htmlTag)) {
        problems.push(route + " المفروض يفضل عربي، وبقى: " + (htmlTag || "مفيش وسم html") + ".");
      }
    } catch {}
  }
  /* مفيش لينك جوّه الموقع بيروح على ٤٠٤: بنجمع لينكات الجلسات والأماكن من الصفحات
     اللي فحصناها ونجرب كل واحد منهم. */
  const internalLinks = new Set();
  const linkPages = { ...fetchedKarem };
  for (const route of ["/", "/places/", "/sessions/", "/photographers/"]) {
    try { const { text } = await liveCheckFetch(route); linkPages[route] = text; } catch {}
  }
  for (const html of Object.values(linkPages)) {
    for (const href of (html || "").match(/href="\/(sessions|places)\/[a-z0-9-]+\/"/g) || []) {
      internalLinks.add(href.slice(6, -1));
    }
  }
  for (const route of [...internalLinks]) {
    const { status } = await liveCheckFetch(route);
    if (status === 404) problems.push("لينك بيروح على ٤٠٤: " + route + ".");
  }

  try {
    const bogus = await fetch("/livecheck-not-a-page-" + Date.now(), { credentials: "same-origin", cache: "no-store" });
    if (bogus.status !== 404) problems.push("اللينك الغلط رجّع " + bogus.status + " بدل 404.");
  } catch {}
  return { tag, pages, problems };
}

async function runLiveCheckNow() {
  if (!liveCheckNowButton) return;
  liveCheckNowButton.disabled = true;
  liveCheckMessage.className = "message";
  liveCheckMessage.textContent = "بافحص الموقع…";
  try {
    const result = await performLiveCheck();
    const data = await api("/api/admin/live-check", { method: "POST", body: JSON.stringify(result) });
    renderLiveCheck(data.check);
    liveCheckMessage.className = "message ok";
    liveCheckMessage.textContent = data.check && data.check.ok ? "الفحص تمام." : "الفحص لقى مشاكل، شوف اللي تحت.";
  } catch (error) {
    liveCheckMessage.className = "message";
    liveCheckMessage.textContent = error.message;
  } finally {
    liveCheckNowButton.disabled = false;
  }
}

/* بعد كل نشر: أول ما اللوحة تتفتح على إصدار جديد، الفحص بيتعمل لوحده. */
async function autoCheckAfterPublish(last) {
  let tag = "";
  try {
    const response = await fetch("/?livechecktag=" + Date.now(), { credentials: "same-origin", cache: "no-store" });
    const html = await response.text();
    tag = (html.match(/site\d+-\d+/) || [""])[0];
  } catch {}
  if (!tag) return;
  if (last && last.tag === tag) return;
  if (liveCheckMessage) liveCheckMessage.textContent = "الإصدار جديد، بافحص الموقع لوحدي…";
  await runLiveCheckNow();
}

if (liveCheckNowButton) liveCheckNowButton.addEventListener("click", runLiveCheckNow);

async function loadBackups() {
  if (!backupsList) return;
  try {
    const data = await api("/api/admin/backups");
    backups = Array.isArray(data.backups) ? data.backups : [];
    renderBackups();
  } catch (error) {
    noteLoadFailure("النسخ الاحتياطية", error);
    if (backupsMessage) backupsMessage.textContent = error.message;
  }
}

function renderBackups() {
  backupsList.replaceChildren();
  if (!backups.length) {
    addText(backupsList, "p", "muted", "لسه مفيش نسخ. اضغط «خد نسخة دلوقتي».");
    return;
  }
  for (const item of backups) {
    const card = document.createElement("article");
    card.className = "place-row";
    const main = document.createElement("div");
    main.className = "place-row-main";
    addText(main, "h3", "", backupStamp(item.created_at));
    const counts = item.counts || {};
    const bits = [];
    if (counts.site_sessions) bits.push(counts.site_sessions + " جلسة");
    if (counts.bookings) bits.push(counts.bookings + " حجز");
    if (counts.submissions) bits.push(counts.submissions + " طلب");
    addText(main, "small", "place-meta", (item.kind === "manual" ? "نسخة يدوية" : "نسخة أسبوعية") + " · " + Math.round((item.bytes || 0) / 1024) + " كيلوبايت" + (bits.length ? " · " + bits.join(" · ") : ""));
    const actions = document.createElement("div");
    actions.className = "place-row-actions";
    const link = document.createElement("a");
    link.className = "small-button secondary";
    link.href = "/api/admin/backups/" + encodeURIComponent(item.id);
    link.textContent = "تنزيل";
    actions.append(link);
    card.append(main, actions);
    backupsList.append(card);
  }
}

function backupStamp(value) {
  /* كل الأوقات في اللوحة بتوقيت القاهرة. التواريخ الجاية من السيرفر UTC،
     فبنحوّلها قبل العرض بدل ما تظهر بفرق ساعتين. */
  if (!value) return "";
  const raw = String(value);
  const iso = /[zZ]|[+-]\d{2}:?\d{2}$/.test(raw) ? raw : raw.replace(" ", "T") + "Z";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return raw.slice(0, 16);
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hour12: false
  }).formatToParts(date).reduce((acc, part) => (acc[part.type] = part.value, acc), {});
  return parts.year + "-" + parts.month + "-" + parts.day + " " + parts.hour + ":" + parts.minute;
}

async function createBackupNow() {
  if (!backupNowButton) return;
  backupNowButton.disabled = true;
  backupsMessage.className = "message";
  backupsMessage.textContent = "باخد نسخة…";
  try {
    await api("/api/admin/backups", { method: "POST" });
    await loadBackups();
    backupsMessage.className = "message ok";
    backupsMessage.textContent = "النسخة جاهزة، تقدر تنزّلها.";
  } catch (error) {
    backupsMessage.className = "message";
    backupsMessage.textContent = error.message;
  } finally {
    backupNowButton.disabled = false;
  }
}

if (backupNowButton) backupNowButton.addEventListener("click", createBackupNow);

/* «مواعيد بكرة»: حجوزات اليوم اللي بعده، ومعاها زرار تذكير على واتساب.
   الرسالة بتتبني من بيانات الحجز نفسه، والرقم هو رقم العميل اللي كتبه في الفورم. */
function cairoTomorrowIso() {
  const now = new Date();
  const cairo = new Date(now.toLocaleString("en-US", { timeZone: "Africa/Cairo" }));
  cairo.setDate(cairo.getDate() + 1);
  return cairo.getFullYear() + "-" + String(cairo.getMonth() + 1).padStart(2, "0") + "-" + String(cairo.getDate()).padStart(2, "0");
}

/* الوقت في الرسالة بيتكتب بالكلام العادي (١:٣٠ ظهرًا) مش ١٣:٣٠، لأنه كلام بيتبعت للعميل. */
function reminderClock(minutes) {
  const total = Number(minutes);
  const h = Math.floor(total / 60);
  const m = total % 60;
  const suffix = h < 12 ? "صباحًا" : (h < 14 ? "ظهرًا" : (h < 17 ? "عصرًا" : "مساءً"));
  return (h % 12 || 12) + ":" + String(m).padStart(2, "0") + " " + suffix;
}

/* أرقام عربية في اللوحة، زي باقي الموقع. */
function arDigits(value) {
  return String(value ?? "").replace(/[0-9]/g, d => "٠١٢٣٤٥٦٧٨٩"[Number(d)]);
}

function reminderText(item) {
  const full = String(item.client_name || "").trim();
  const name = full.split(/\s+/)[0] || "";
  const place = String(item.place || "").trim();
  const time = reminderClock(item.start_min);
  const lines = [];
  lines.push("أهلاً" + (name ? " " + name : "") + "،");
  lines.push("تذكير بموعد جلسة التصوير بكرة" + (place ? " في " + place : "") + " الساعة " + time + ".");
  lines.push("لو فيه أي تعديل أو إلغاء، رد عليّا هنا.");
  lines.push("— أماكن");
  return lines.join("\n");
}

function reminderLink(item) {
  const phone = String(item.client_phone || "").replace(/[^0-9]/g, "");
  const local = phone.startsWith("20") ? phone : phone.replace(/^0+/, "20");
  return "https://wa.me/" + local + "?text=" + encodeURIComponent(reminderText(item));
}

function renderTomorrow() {
  const list = document.querySelector("#tomorrowList");
  const badge = document.querySelector("#tomorrowBadge");
  const message = document.querySelector("#tomorrowMessage");
  if (!list) return;
  const day = cairoTomorrowIso();
  const rows = bookings
    .filter(item => String(item.date || "") === day && item.status !== "cancelled" && item.status !== "expired")
    .sort((a, b) => Number(a.start_min) - Number(b.start_min));
  if (badge) { badge.hidden = rows.length === 0; badge.textContent = rows.length ? arDigits(rows.length) + " بكرة" : ""; }
  if (message) { message.className = "message"; message.textContent = ""; }
  list.replaceChildren();
  if (!rows.length) { addText(list, "p", "muted", "مفيش مواعيد بكرة."); return; }
  for (const item of rows) {
    const card = document.createElement("article");
    card.className = "request-row request-pending";
    const main = document.createElement("div");
    main.className = "request-main";
    const top = document.createElement("div");
    top.className = "request-top";
    addText(top, "h3", "", bookingClock(item.start_min) + "–" + bookingClock(item.end_min));
    addText(top, "span", "request-kind", item.place || "");
    addText(top, "span", "request-state " + (item.status === "confirmed" ? "approved" : "pending"), BOOKING_STATUS_LABELS[item.status] || item.status);
    main.append(top);
    const facts = document.createElement("dl");
    facts.className = "request-facts";
    factRow(facts, "العميل", item.client_name);
    factRow(facts, "الموبايل", item.client_phone, "tel:" + item.client_phone, item.client_phone);
    if (item.package) factRow(facts, "الباقة", item.package);
    main.append(facts);
    card.append(main);
    const actions = document.createElement("div");
    actions.className = "place-row-actions";
    const link = document.createElement("a");
    link.className = "small-button";
    link.href = reminderLink(item);
    link.target = "_blank";
    link.rel = "noopener";
    link.textContent = "ابعت تذكير";
    link.style.display = "inline-flex";
    link.style.alignItems = "center";
    link.style.justifyContent = "center";
    link.style.textDecoration = "none";
    actions.append(link);
    card.append(actions);
    list.append(card);
  }
}

function cairoTodayIso() {
  const now = new Date();
  const cairo = new Date(now.toLocaleString("en-US", { timeZone: "Africa/Cairo" }));
  return cairo.getFullYear() + "-" + String(cairo.getMonth() + 1).padStart(2, "0") + "-" + String(cairo.getDate()).padStart(2, "0");
}

/* رقم حجز المكان: بنجيب الحجز بالـsession id الأول، وبعدين بالـplace id. */
function venueContact(item) {
  if (!item) return null;
  return placeContacts[item.session_id] || placeContacts[item.place] || null;
}

/* رسالة تبليغ المكان: المكان نفسه لازم يعرف الميعاد ويسجله عنده، مش المصور بس. */
function venueNotifyText(item) {
  const lines = [];
  lines.push("حجز جديد على أماكن");
  if (item.place) lines.push("المكان: " + item.place);
  lines.push("التاريخ: " + bookingDay(item.date));
  lines.push("الميعاد: " + bookingClock(item.start_min) + "–" + bookingClock(item.end_min));
  if (item.client_name) lines.push("العميل: " + item.client_name);
  if (item.client_phone) lines.push("الموبايل: " + item.client_phone);
  if (item.package) lines.push("الباقة: " + item.package);
  if (item.notes) lines.push("ملاحظات: " + item.notes);
  lines.push("رقم الحجز: " + item.id);
  lines.push("محتاجين تسجيل الميعاد عندكم وتأكيده.");
  return lines.join("\n");
}

function venueNotifyLink(item) {
  const contact = venueContact(item);
  if (!contact || !contact.phone) return "";
  return "https://wa.me/" + String(contact.phone).replace(/[^0-9]/g, "") + "?text=" + encodeURIComponent(venueNotifyText(item));
}

function venueNotifyButton(item) {
  const href = venueNotifyLink(item);
  if (!href) return null;
  const link = document.createElement("a");
  link.className = "small-button";
  link.href = href;
  link.target = "_blank";
  link.rel = "noopener";
  link.textContent = "بلّغ المكان";
  link.style.display = "inline-flex";
  link.style.alignItems = "center";
  link.style.justifyContent = "center";
  link.style.textDecoration = "none";
  return link;
}

/* حجوزات اليوم: مكان/ميعاد/عميل، وجنب كل واحد زرار بلّغ المكان. */
function renderToday() {
  const list = document.querySelector("#todayList");
  const badge = document.querySelector("#todayBadge");
  const message = document.querySelector("#todayMessage");
  if (!list) return;
  const day = cairoTodayIso();
  const rows = bookings
    .filter(item => String(item.date || "") === day && item.status !== "cancelled" && item.status !== "expired")
    .sort((a, b) => Number(a.start_min) - Number(b.start_min));
  if (badge) { badge.hidden = rows.length === 0; badge.textContent = rows.length ? arDigits(rows.length) + " النهاردة" : ""; }
  if (message) { message.className = "message"; message.textContent = ""; }
  list.replaceChildren();
  if (!rows.length) { addText(list, "p", "muted", "مفيش حجوزات النهاردة."); return; }
  for (const item of rows) {
    const card = document.createElement("article");
    card.className = "request-row request-pending";
    const main = document.createElement("div");
    main.className = "request-main";
    const top = document.createElement("div");
    top.className = "request-top";
    addText(top, "h3", "", bookingClock(item.start_min) + "–" + bookingClock(item.end_min));
    addText(top, "span", "request-kind", item.place || "");
    addText(top, "span", "request-state " + (item.status === "confirmed" ? "approved" : "pending"), BOOKING_STATUS_LABELS[item.status] || item.status);
    main.append(top);
    const facts = document.createElement("dl");
    facts.className = "request-facts";
    factRow(facts, "العميل", item.client_name);
    factRow(facts, "الموبايل", item.client_phone, "tel:" + item.client_phone, item.client_phone);
    if (item.package) factRow(facts, "الباقة", item.package);
    const contact = venueContact(item);
    factRow(facts, "رقم حجز المكان", contact && contact.phone ? "+" + contact.phone : "مش مسجل في البيانات");
    main.append(facts);
    card.append(main);
    const actions = document.createElement("div");
    actions.className = "place-row-actions";
    const notify = venueNotifyButton(item);
    if (notify) actions.append(notify);
    card.append(actions);
    list.append(card);
  }
}

async function loadBookings() {
  bookingsMessage.textContent = "جارٍ تحميل الحجوزات…";
  try {
    const data = await api("/api/admin/bookings");
    bookings = Array.isArray(data.bookings) ? data.bookings : [];
    placeContacts = (data && data.contacts) || {};
    renderBookings();
    renderToday();
    renderTomorrow();
    const live = bookings.filter(item => item.status === "pending").length;
    bookingsMessage.className = "message ok";
    bookingsMessage.textContent = bookings.length ? "تم تحميل " + bookings.length + " حجز" + (live ? "، منهم " + live + " مستني تأكيد." : ".") : "";
  } catch (error) {
    noteLoadFailure("الحجوزات", error);
    bookingsMessage.className = "message";
    bookingsMessage.textContent = error.message;
  }
}

async function deleteBooking(item) {
  if (!confirm("تحذف حجز " + item.client_name + " يوم " + bookingDay(item.date) + "؟ الحذف للنهائي.")) return;
  bookingsMessage.className = "message";
  bookingsMessage.textContent = "جارٍ حذف الحجز…";
  try {
    await api("/api/admin/bookings/" + encodeURIComponent(item.id), { method: "DELETE" });
    await loadBookings();
    bookingsMessage.className = "message ok";
    bookingsMessage.textContent = "الحجز اتمسح.";
  } catch (error) {
    bookingsMessage.className = "message";
    bookingsMessage.textContent = error.message;
  }
}

async function setBookingStatus(id, status) {
  bookingsMessage.className = "message";
  bookingsMessage.textContent = status === "confirmed" ? "جارٍ تأكيد الحجز…" : "جارٍ إلغاء الحجز…";
  try {
    await api("/api/admin/bookings/" + id, { method: "PUT", body: JSON.stringify({ status }) });
    await loadBookings();
    bookingsMessage.className = "message ok";
    bookingsMessage.textContent = status === "confirmed" ? "الحجز اتأكد." : "الحجز اتلغى والميعاد اتفك.";
  } catch (error) {
    bookingsMessage.className = "message";
    bookingsMessage.textContent = error.message;
  }
}


/* ─────────── مواعيد الحجز لكل مكان ─────────── */
const WEEKDAY_LABELS = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];

function clockOptions(selected) {
  let html = "";
  for (let minutes = 6 * 60; minutes <= 23 * 60 + 30; minutes += 30) {
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    const value = String(h).padStart(2, "0") + ":" + String(m).padStart(2, "0");
    html += '<option value="' + minutes + '"' + (Number(selected) === minutes ? " selected" : "") + ">" + value + "</option>";
  }
  return html;
}

function minutesLabel(minutes) {
  const value = Number(minutes) || 0;
  return String(Math.floor(value / 60)).padStart(2, "0") + ":" + String(value % 60).padStart(2, "0");
}

function renderHours() {
  hoursList.replaceChildren();
  if (!hours.length) {
    addText(hoursList, "p", "muted", "لا توجد أماكن لها مواعيد بعد.");
    return;
  }
  for (const item of hours) {
    const days = String(item.days || "").split(",").map(v => v.trim()).filter(Boolean);
    const card = document.createElement("article");
    card.className = "request-row request-" + (item.enabled ? "approved" : "pending");
    const main = document.createElement("div");
    main.className = "request-main";
    const top = document.createElement("div");
    top.className = "request-top";
    addText(top, "h3", "", item.place || item.place_id);
    addText(top, "span", "request-kind", item.place_id);
    /* حالة الحجز بتتحسب من نفس المصدر اللي واجهة المواعيد بتقرأ منه:
       صف المكان المفعّل، أو خطة جلسة ليها باقة (زي بورتو والمشير).
       قبل كده كانت بتقرأ صف المكان بس، فكانت تقول «مقفول» على مكان بياخد حجز. */
    const plansHere = sessionPlans.filter(plan => plan.placeId === item.place_id);
    const plansBookable = plansHere.filter(plan => plan.packages > 0);
    const bookingLive = Boolean(item.enabled) || plansBookable.length > 0;
    addText(top, "span", "request-state " + (bookingLive ? "approved" : "pending"), bookingLive ? "الحجز شغال" : "مفيش حجز");
    if (!item.enabled) addText(top, "span", "request-kind", "صف المكان نفسه مش مفعّل");
    /* مكان مش منشور: يفضل قابل للتعديل، بس لازم يتقال إن صفحته مش على الموقع. */
    const placeRow = places.find(place => place.id === item.place_id);
    if (placeRow && !placeRow.published) addText(top, "span", "request-state pending", "مش منشور على الموقع");
    main.append(top);

    /* الحاجتين متفرقتين عشان مايبقوش متناقضين: اللي الزائر بيشوفه في صفحة المكان،
       واللي بيتحجز بيه فعلاً. */
    const display = placeFacts[item.place_id] || {};
    const displayText = display.hours
      ? display.hours + (display.days ? " — " + display.days : "")
      : "مش مكتوبة على صفحة المكان";
    addText(main, "p", "hours-label", "مواعيد المكان (اللي الزائر بيشوفها)");
    addText(main, "p", "muted", displayText);
    addText(main, "p", "hours-label", "مواعيد الحجز (اللي بيتحجز بيه)");
    if (!plansHere.length) {
      addText(main, "p", "muted", item.enabled ? "المواعيد تحت دي هي المستخدمة." : "مفيش جلسة ليها باقة هنا، فمفيش شبكة مواعيد.");
    }
    for (const plan of plansHere) {
      const planDays = String(plan.days || "").split(",").map(v => v.trim()).filter(Boolean)
        .map(day => WEEKDAY_LABELS[Number(day)] || day).join(" و ") || "كل يوم";
      addText(main, "p", "muted",
        "جلسة " + plan.sessionId + (plan.photographer ? " (" + plan.photographer + ")" : "") +
        ": " + planDays + "، من " + minutesLabel(plan.open_min) +
        (plan.close_min > plan.open_min ? " لـ " + minutesLabel(plan.close_min) : " لآخر ميعاد في المكان") +
        " — " + plan.duration_min + " دقيقة" +
        (plan.packages ? " — فيها " + plan.packages + " باقة" : " — من غير باقة (مش بتتعرض للحجز)") +
        (plan.note ? " — " + plan.note : ""));
    }

    // مواعيد جلسة بعينها بغلب مواعيد المكان (زي جلسة إبراهيم مطر في فلامنجو وريحانة).
    const overrides = sessionHours.filter(row => row.placeId === item.place_id && Number(row.enabled) === 1);
    for (const override of overrides) {
      const overrideDays = String(override.days || "").split(",").map(v => v.trim()).filter(Boolean)
        .map(day => WEEKDAY_LABELS[Number(day)] || day).join(" و ");
      addText(main, "p", "muted",
        "مواعيد جلسة " + (override.photographerName || "") + " هنا: " + overrideDays + " بس، الساعة " +
        minutesLabel(override.open_min) + " والساعة " + minutesLabel(Number(override.open_min) + Number(override.step_min)) +
        " — الجلسة " + Number(override.duration_min) + " دقيقة، وبعدها راحة " + Number(override.gap_min) + " دقيقة.");
    }

    const daysRow = document.createElement("div");
    daysRow.className = "hours-days";
    WEEKDAY_LABELS.forEach((label, index) => {
      const wrap = document.createElement("label");
      wrap.className = "hours-day";
      const box = document.createElement("input");
      box.type = "checkbox";
      box.checked = days.includes(String(index));
      box.dataset.day = String(index);
      wrap.append(box, document.createTextNode(label));
      daysRow.append(wrap);
    });
    main.append(daysRow);

    const times = document.createElement("div");
    times.className = "hours-times";
    const openSelect = document.createElement("select");
    openSelect.innerHTML = clockOptions(item.open_min);
    const closeSelect = document.createElement("select");
    closeSelect.innerHTML = clockOptions(item.close_min);
    const duration = document.createElement("input");
    duration.type = "number";
    duration.min = "30";
    duration.step = "15";
    duration.value = String(item.duration_min);
    duration.className = "hours-duration";
    const note = document.createElement("input");
    note.type = "text";
    note.value = item.note || "";
    note.placeholder = "ملاحظات (فرق الشتا والصيف)";
    note.className = "hours-note";
    const enabled = document.createElement("input");
    enabled.type = "checkbox";
    enabled.checked = Boolean(item.enabled);
    const enabledWrap = document.createElement("label");
    enabledWrap.className = "hours-enabled";
    enabledWrap.append(enabled, document.createTextNode("مفعّل"));

    const openWrap = document.createElement("label");
    openWrap.append(document.createTextNode("من "), openSelect);
    const closeWrap = document.createElement("label");
    closeWrap.append(document.createTextNode("لـ "), closeSelect);
    const durWrap = document.createElement("label");
    durWrap.append(document.createTextNode("مدة الجلسة (دقيقة) "), duration);
    const gap = document.createElement("input");
    gap.type = "number";
    gap.min = "0";
    gap.step = "15";
    gap.value = String(item.gap_min === undefined || item.gap_min === null ? 15 : item.gap_min);
    gap.className = "hours-duration";
    const gapWrap = document.createElement("label");
    gapWrap.append(document.createTextNode("راحة بعد الجلسة (دقيقة) "), gap);
    const step = document.createElement("input");
    step.type = "number";
    step.min = "30";
    step.step = "15";
    step.value = String(item.step_min === undefined || item.step_min === null ? 30 : item.step_min);
    step.className = "hours-duration";
    const stepWrap = document.createElement("label");
    stepWrap.append(document.createTextNode("ميعاد جديد كل (دقيقة) "), step);
    times.append(openWrap, closeWrap, durWrap, gapWrap, stepWrap, enabledWrap, note);
    main.append(times);

    const actions = document.createElement("div");
    actions.className = "place-row-actions";
    const save = document.createElement("button");
    save.type = "button";
    save.className = "small-button";
    save.textContent = "حفظ المواعيد";
    save.addEventListener("click", () => saveHours(item.place_id, {
      days: [...daysRow.querySelectorAll("input")].filter(box => box.checked).map(box => box.dataset.day),
      openMin: Number(openSelect.value),
      closeMin: Number(closeSelect.value),
      durationMin: Number(duration.value),
      gapMin: Number(gap.value),
      stepMin: Number(step.value),
      enabled: enabled.checked,
      note: note.value
    }));
    actions.append(save);
    card.append(main, actions);
    hoursList.append(card);
  }
}

async function loadHours() {
  hoursMessage.textContent = "جارٍ تحميل المواعيد…";
  try {
    const data = await api("/api/admin/hours");
    hours = Array.isArray(data.hours) ? data.hours : [];
    sessionHours = Array.isArray(data.sessionHours) ? data.sessionHours : [];
    sessionPlans = Array.isArray(data.sessionPlans) ? data.sessionPlans : [];
    placeFacts = data.placeFacts && typeof data.placeFacts === "object" ? data.placeFacts : {};
    renderHours();
    hoursMessage.className = "message ok";
    const liveCount = hours.filter(row => row.enabled).length;
    const sessionCount = sessionPlans.filter(plan => plan.packages > 0).length;
    hoursMessage.textContent = "تم تحميل " + hours.length + " مكان، منهم " + liveCount + " مواعيد مكانهم مفعّلة، و" + sessionCount + " جلسة ليها باقة بمواعيدها.";
  } catch (error) {
    noteLoadFailure("المواعيد", error);
    hoursMessage.className = "message";
    hoursMessage.textContent = error.message;
  }
}

async function saveHours(placeId, payload) {
  hoursMessage.className = "message";
  hoursMessage.textContent = "جارٍ الحفظ…";
  try {
    await api("/api/admin/hours/" + placeId, { method: "PUT", body: JSON.stringify(payload) });
    await loadHours();
    hoursMessage.className = "message ok";
    hoursMessage.textContent = "المواعيد اتحفظت. الشبكة بتتغير على الموقع على طول.";
  } catch (error) {
    hoursMessage.className = "message";
    hoursMessage.textContent = error.message;
  }
}


/* ─────────── تقويم الحجوزات (جسر Apps Script) ─────────── */
const calendarForm = document.querySelector("#calendarForm");
const calendarUrl = document.querySelector("#calendarUrl");
const calendarSecret = document.querySelector("#calendarSecret");
const calendarEnabled = document.querySelector("#calendarEnabled");
const calendarMessage = document.querySelector("#calendarMessage");
const calendarBadge = document.querySelector("#calendarBadge");

function renderCalendar(state) {
  if (!calendarForm) return;
  calendarUrl.value = state.url || "";
  calendarSecret.value = "";
  calendarSecret.placeholder = state.secretSet ? "السر محفوظ — سيبه فاضي لو مش عايز تغيّره" : "السر";
  calendarEnabled.checked = Boolean(state.enabled);
  const check = state.lastCheck || {};
  if (calendarBadge) {
    let label = "مش متظبط";
    if (state.enabled && state.url) {
      if (check.ok === true) label = "شغال";
      else if (check.ok === false) label = "مش شغال";
      else label = "لسه ما اتجربش";
    }
    calendarBadge.hidden = false;
    calendarBadge.textContent = label;
    calendarBadge.className = "pending-badge" + (label === "شغال" ? "" : " muted");
  }
  // قراءة مواعيد التقويم (حجوزات الواتساب): لازم تبقى شغالة عشان التعارض يتقفل.
  if (calendarBusy) {
    const busy = state.busyCheck || {};
    if (!state.enabled || !state.url) {
      calendarBusy.textContent = "";
    } else if (busy.ok === true) {
      calendarBusy.textContent = "قراءة مواعيد التقويم شغالة (آخر قراءة " + (busy.at || "—") + ").";
    } else if (busy.ok === false) {
      /* الجسر مش بيدعم قراءة التقويم، وده مش عطل: المزامنة هي اللي بتقفل الفواصل. */
      calendarBusy.textContent = "قراءة التقويم عن طريق الجسر مش مستخدمة. الفواصل بتتقرا من المزامنة (تحت).";
    } else {
      calendarBusy.textContent = "قراءة مواعيد التقويم لسه ما اتجربتش.";
    }
  }
}

async function loadCalendar() {
  if (!calendarForm) return;
  calendarMessage.textContent = "جارٍ تحميل إعدادات التقويم…";
  try {
    const state = await api("/api/admin/calendar");
    renderCalendar(state);
    calendarMessage.className = "message ok";
    const check = state.lastCheck || {};
    if (!state.enabled || !state.url) {
      calendarMessage.textContent = "التقويم مش متظبط لسه: الحجوزات بتتحفظ على الموقع، بس مش بتظهر في التقويم.";
    } else if (check.ok === true) {
      calendarMessage.textContent = "التقويم شغال — آخر اختبار نجح" + (check.at ? " (" + check.at + ")" : "") + ".";
    } else if (check.ok === false) {
      calendarMessage.className = "message";
      calendarMessage.textContent = "آخر اختبار فشل" + (check.at ? " (" + check.at + ")" : "") + ": " + (check.error || "السبب مش معروف") + " — الحجوزات بتتحفظ على الموقع، بس مش بتظهر في التقويم.";
    } else {
      calendarMessage.textContent = "التقويم متظبط، بس لسه ما اتجربش. دوس «اختبار الاتصال».";
    }
  } catch (error) {
    noteLoadFailure("التقويم", error);
    calendarMessage.className = "message";
    calendarMessage.textContent = error.message;
  }
}

if (calendarForm) {
  calendarForm.addEventListener("submit", async event => {
    event.preventDefault();
    calendarMessage.className = "message";
    calendarMessage.textContent = "جارٍ الحفظ…";
    const body = {
      url: calendarUrl.value.trim(),
      enabled: calendarEnabled.checked
    };
    if (calendarSecret.value.trim()) body.secret = calendarSecret.value.trim();
    try {
      const state = await api("/api/admin/calendar", { method: "PUT", body: JSON.stringify(body) });
      renderCalendar(state.calendar || {});
      calendarMessage.className = "message ok";
      calendarMessage.textContent = "الإعدادات اتحفظت.";
    } catch (error) {
      calendarMessage.className = "message";
      calendarMessage.textContent = error.message;
    }
  });

  const testButton = document.querySelector("#calendarTest");
  if (testButton) {
    testButton.addEventListener("click", async () => {
      calendarMessage.className = "message";
      calendarMessage.textContent = "بنجرب الاتصال بالجسر…";
      try {
        const data = await api("/api/admin/calendar/test", { method: "POST" });
        calendarMessage.className = "message ok";
        calendarMessage.textContent = "الجسر ردّ تمام" + (data.calendar ? " — التقويم: " + data.calendar : "") + ".";
      } catch (error) {
        calendarMessage.className = "message";
        calendarMessage.textContent = error.message;
      }
    });
  }
}

/* ─────────── الجلسات المضافة من اللوحة ─────────── */
const sessionsList = document.querySelector("#sessionsList");
const sessionsMessage = document.querySelector("#sessionsMessage");
const sessionForm = document.querySelector("#sessionForm");
const sessionEditor = document.querySelector("#sessionEditor");
const sessionEditorMessage = document.querySelector("#sessionEditorMessage");
const sessionChecklist = document.querySelector("#sessionChecklist");
const sessionPhotosBox = document.querySelector("#sessionPhotos");
const sessionPackagesBox = document.querySelector("#sessionPackages");
const sessionPreview = document.querySelector("#sessionPreview");
const publishSessionButton = document.querySelector("#publishSessionButton");

const PHOTOGRAPHERS = ["إبراهيم مطر", "محمود عادل", "كريم أحمد", "فريق بورتو سيشن", "فريق فلامنجو"];
const SESSION_KINDS = {
  "جلسة تصوير": "PHOTOGRAPHY SESSION",
  "جلسة فيلا": "VILLA SESSION",
  "عمارة وأناقة": "ARCHITECTURE & ELEGANCE",
  "عمارة": "ARCHITECTURE",
  "مكان كلاسيكي": "CLASSIC LOCATION",
  "مكان مناسبات": "EVENT VENUE",
  "معلم تاريخي": "HISTORIC LANDMARK",
  "فندق": "HOTEL LOCATION",
  "فيلا": "VILLA LOCATION",
  "فيلا فاخرة": "LUXURY VILLA",
  "مكان مفتوح": "OPEN AIR LOCATION",
  "قصر": "PALACE LOCATION",
  "مكان بانورامي": "PANORAMIC VENUE",
  "حديقة": "PARK LOCATION",
  "مكان تصوير": "PHOTOGRAPHY LOCATION",
  "على النيل": "RIVERSIDE LOCATION",
  "مكان حضري": "URBAN LOCATION",
  "منتجع": "RESORT LOCATION"
};

let siteSessions = [];
let photoFolders = {};
let sessionPhotos = [];
let sessionHero = "";

const placeName = id => places.find(place => place.id === id)?.name || "";

async function loadPhotoFolders() {
  if (Object.keys(photoFolders).length) return photoFolders;
  try {
    const response = await fetch("/assets/js/photo-folders.json", { cache: "no-store" });
    if (response.ok) photoFolders = await response.json();
  } catch {}
  return photoFolders;
}

let overviewCache = null;
async function codeSessionsLive() {
  try {
    if (!overviewCache) overviewCache = await api("/api/admin/overview");
    return Number(overviewCache.sessionsLive) || 0;
  } catch { return 0; }
}

/* جلسات الكود: عرض للقراءة فقط + تعديل «المناسبة» بس، محفوظة كـoverride في القاعدة. */
let codeOverrides = {};
async function renderCodeSessions() {
  const list = document.querySelector("#codeSessionsList");
  const msg = document.querySelector("#codeSessionsMessage");
  if (!list) return;
  const data = window.AMAKEN_DATA || {};
  const items = Array.isArray(data.sessions) ? data.sessions : [];
  const places = Array.isArray(data.placeDirectory) ? data.placeDirectory : [];
  const placeOf = id => places.find(place => place && place.id === id);
  try {
    const res = await api("/api/admin/session-overrides");
    codeOverrides = {};
    for (const row of res.overrides || []) codeOverrides[row.id] = row.occasion;
  } catch {
    codeOverrides = {};
  }
  list.replaceChildren();
  if (!items.length) {
    if (msg) msg.textContent = "تعذر تحميل جلسات الكود.";
    return;
  }
  if (msg) msg.textContent = "عدد جلسات الكود: " + items.length + " — التعديل من هنا للمناسبة بس.";
  for (const item of items) {
    const row = document.createElement("article");
    row.className = "place-row code-session-row";
    const main = document.createElement("div");
    main.className = "place-row-main";
    addText(main, "h3", "", item.name || item.id);
    const place = placeOf(item.placeId);
    addText(main, "p", "place-address", place ? place.name : (item.area || "بدون مكان"));
    addText(main, "small", "place-meta", "من الكود · المعرّف: " + item.id);
    const field = document.createElement("div");
    field.className = "code-session-occ";
    const label = document.createElement("label");
    label.htmlFor = "code-occ-" + item.id;
    label.textContent = "المناسبة";
    const input = document.createElement("input");
    input.id = "code-occ-" + item.id;
    input.maxLength = 40;
    input.placeholder = "فاضي = قيمة الكود";
    input.value = codeOverrides[item.id] || "";
    const save = document.createElement("button");
    save.type = "button";
    save.className = "small-button";
    save.textContent = "حفظ المناسبة";
    const state = document.createElement("span");
    state.className = "place-state" + (codeOverrides[item.id] ? " published" : "");
    state.textContent = codeOverrides[item.id] ? "فيه تعديل من اللوحة" : "زي الكود";
    save.addEventListener("click", async () => {
      save.disabled = true;
      try {
        const value = input.value.trim();
        const res = await api("/api/admin/session-overrides/" + encodeURIComponent(item.id), {
          method: "PUT",
          body: JSON.stringify({ occasion: value })
        });
        codeOverrides[item.id] = res.override?.occasion || "";
        input.value = codeOverrides[item.id];
        state.textContent = codeOverrides[item.id] ? "فيه تعديل من اللوحة" : "زي الكود";
        state.className = "place-state" + (codeOverrides[item.id] ? " published" : "");
      } catch (error) {
        alert(error.message);
      }
      save.disabled = false;
    });
    field.append(label, input, save, state);
    main.append(field);
    row.append(main);
    list.append(row);
  }
}

/* تذكيرات المناسبات: عرض التسجيلات وحالتها */
async function loadReminders() {
  const list = document.querySelector("#remindersList");
  const msg = document.querySelector("#remindersMessage");
  if (!list) return;
  let rows = [];
  try {
    const data = await api("/api/admin/reminders");
    rows = Array.isArray(data.reminders) ? data.reminders : [];
  } catch (error) {
    if (msg) msg.textContent = error.message;
    return;
  }
  list.replaceChildren();
  const pending = rows.filter(row => row.status === "pending").length;
  if (msg) msg.textContent = rows.length
    ? rows.length + " تسجيل · " + pending + " لسه مستني الإرسال"
    : "لسه مفيش تسجيلات.";
  const labels = { pending: "منتظر الإرسال", sent: "اتبعت", failed: "فشل", canceled: "ملغي" };
  for (const row of rows) {
    const card = document.createElement("article");
    card.className = "place-row";
    const main = document.createElement("div");
    main.className = "place-row-main";
    addText(main, "h3", "", row.email);
    addText(main, "p", "place-address", "المناسبة: " + row.occasion_date + " · الجلسة: " + row.session_id);
    addText(main, "small", "place-meta", "اتسجل: " + (row.created_at || "") + (row.sent_at ? " · اتبعت: " + row.sent_at : "") + (row.error ? " · " + row.error : ""));
    const state = document.createElement("span");
    state.className = "place-state" + (row.status === "sent" ? " published" : row.status === "failed" ? " draft" : "");
    state.textContent = labels[row.status] || row.status;
    main.append(state);
    card.append(main);
    list.append(card);
  }
}

async function loadSessions() {
  sessionsMessage.textContent = "جارٍ تحميل الجلسات…";
  try {
    const data = await api("/api/admin/sessions");
    siteSessions = Array.isArray(data.sessions) ? data.sessions : [];
    renderSessions();
    /* القسم ده بيعرض الجلسات المضافة من اللوحة بس. جلسات الموقع الأساسية
       (اللي في الكود) مش هنا، فلازم نقول ده بالنص عشان الصفر ما يبقاش مضلل. */
    await renderCodeSessions();
    await loadReminders();
    await loadGuestShots();
    const liveFromCode = await codeSessionsLive();
    sessionsMessage.textContent = (siteSessions.length
      ? "تم تحميل " + siteSessions.length + " جلسة مضافة من اللوحة."
      : "لسه مفيش جلسات مضافة من اللوحة.")
      + (liveFromCode ? " جلسات الموقع الأساسية (" + liveFromCode + ") بتتدار من الكود ومش بتظهر هنا." : "");
  } catch (error) {
    noteLoadFailure("الجلسات", error);
    sessionsMessage.textContent = error.message;
  }
}

function renderSessions() {
  sessionsList.replaceChildren();
  if (!siteSessions.length) {
    addText(sessionsList, "p", "muted", "لسه مفيش جلسات مضافة من اللوحة. اضغط «إضافة جلسة جديدة».");
    return;
  }
  for (const item of siteSessions) {
    const card = document.createElement("article");
    card.className = "place-row";
    const main = document.createElement("div");
    main.className = "place-row-main";
    addText(main, "h3", "", item.name);
    addText(main, "p", "place-address", placeName(item.placeId) || item.area || "بدون مكان");
    addText(main, "small", "place-meta",
      (item.photographer || "بدون مصوّر") + " · " + (item.photoFiles.length ? item.photoFiles.length + " صورة" : "بدون صور") +
      (item.bookingPhone ? " · فيه رقم حجز" : "") + (item.packages.length ? " · فيه باقات" : ""));
    addText(main, "span", item.status === "published" ? "place-state published" : "place-state draft",
      item.status === "published" ? "منشورة على الموقع" : "مسودة / غير منشورة");
    const actions = document.createElement("div");
    actions.className = "place-row-actions";
    const edit = document.createElement("button");
    edit.type = "button";
    edit.className = "small-button";
    edit.textContent = "تعديل";
    edit.addEventListener("click", () => openSessionEditor(item));
    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "small-button secondary";
    toggle.textContent = item.status === "published" ? "إخفاء من الموقع" : "نشر";
    toggle.addEventListener("click", () => toggleSessionStatus(item));
    const view = document.createElement("a");
    view.className = "small-button secondary";
    view.href = "/sessions/" + encodeURIComponent(item.id) + "/";
    view.target = "_blank";
    view.rel = "noopener";
    view.textContent = "معاينة";
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "small-button secondary";
    remove.textContent = "حذف";
    remove.addEventListener("click", () => deleteSession(item));
    actions.append(edit, toggle, view, remove);
    card.append(main, actions);
    sessionsList.append(card);
  }
}

function fillSessionSelects() {
  const placeSelect = document.querySelector("#sessionPlace");
  const current = placeSelect.value;
  placeSelect.replaceChildren();
  const blank = document.createElement("option");
  blank.value = "";
  blank.textContent = "اختار المكان…";
  placeSelect.append(blank);
  for (const place of places) {
    const option = document.createElement("option");
    option.value = place.id;
    option.textContent = place.name + (place.published ? "" : " (غير منشور)");
    option.disabled = !place.published;
    placeSelect.append(option);
  }
  if (current) placeSelect.value = current;

  const photographerSelect = document.querySelector("#sessionPhotographer");
  const who = photographerSelect.value;
  photographerSelect.replaceChildren();
  for (const name of PHOTOGRAPHERS) {
    const option = document.createElement("option");
    option.value = name;
    option.textContent = name;
    photographerSelect.append(option);
  }
  const other = document.createElement("option");
  other.value = "__other";
  other.textContent = "مصوّر آخر…";
  photographerSelect.append(other);
  if (who) photographerSelect.value = who;

  const kindSelect = document.querySelector("#sessionKind");
  const kind = kindSelect.value;
  kindSelect.replaceChildren();
  for (const [label, key] of Object.entries(SESSION_KINDS)) {
    const option = document.createElement("option");
    option.value = key;
    option.textContent = label;
    kindSelect.append(option);
  }
  kindSelect.value = kind || "PHOTOGRAPHY SESSION";
}

function refreshSessionPlaceOptions() {
  const editor = document.querySelector("#sessionEditor");
  if (!editor || editor.classList.contains("hidden")) return;
  const select = document.querySelector("#sessionPlace");
  const current = select.value;
  fillSessionSelects();
  select.value = current;
  updateSessionChecklist();
}

function fillFolderSelect(selected) {
  const select = document.querySelector("#sessionFolder");
  select.replaceChildren();
  const blank = document.createElement("option");
  blank.value = "";
  blank.textContent = "لسه مفيش صور على الموقع";
  select.append(blank);
  for (const folder of Object.keys(photoFolders).sort()) {
    const option = document.createElement("option");
    option.value = folder;
    option.textContent = folder + " (" + photoFolders[folder].length + " صورة)";
    select.append(option);
  }
  select.value = selected && photoFolders[selected] ? selected : "";
}

function renderSessionPhotos() {
  const folder = document.querySelector("#sessionFolder").value;
  sessionPhotos = folder && photoFolders[folder] ? photoFolders[folder].slice() : [];
  if (!sessionPhotos.includes(sessionHero)) sessionHero = sessionPhotos[0] || "";
  sessionPhotosBox.replaceChildren();
  if (!sessionPhotos.length) {
    sessionPhotosBox.hidden = true;
    return;
  }
  sessionPhotosBox.hidden = false;
  addText(sessionPhotosBox, "p", "session-photos-hint", "اضغط على الصورة اللي تظهر كغلاف للجلسة والكارت:");
  const strip = document.createElement("div");
  strip.className = "photo-pick-row";
  for (const file of sessionPhotos.slice(0, 14)) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "photo-pick" + (file === sessionHero ? " is-hero" : "");
    button.title = file;
    const image = document.createElement("img");
    image.loading = "lazy";
    image.alt = "";
    image.src = "/images/sessions/" + encodeURIComponent(folder) + "/" + encodeURIComponent(file);
    button.append(image);
    button.addEventListener("click", () => {
      sessionHero = file;
      renderSessionPhotos();
      updateSessionChecklist();
    });
    strip.append(button);
  }
  sessionPhotosBox.append(strip);
}

function sessionFormState() {
  const placeId = document.querySelector("#sessionPlace").value;
  const place = places.find(item => item.id === placeId);
  const photographerSelect = document.querySelector("#sessionPhotographer").value;
  const photographer = photographerSelect === "__other"
    ? document.querySelector("#sessionPhotographerOther").value.trim()
    : photographerSelect;
  const folder = document.querySelector("#sessionFolder").value;
  const phone = document.querySelector("#sessionPhone").value.replace(/[^0-9]/g, "");
  const showPackages = document.querySelector("#sessionPackagesToggle").checked;
  const couple = document.querySelector("#sessionCouple").checked;
  const packages = showPackages ? collectPackages() : [];
  return { place, placeId, photographer, folder, phone, showPackages, couple, packages };
}

function collectPackages() {
  return [...sessionPackagesBox.querySelectorAll(".package-edit-row")].map(row => ({
    name: row.querySelector(".package-edit-name").value.trim(),
    price: row.querySelector(".package-edit-price").value.replace(/[^0-9]/g, ""),
    features: row.querySelector(".package-edit-features").value.split("\n").map(line => line.trim()).filter(Boolean),
    note: row.querySelector(".package-edit-note").value.trim()
  })).filter(item => item.name && item.price);
}

function addPackageRow(item = {}) {
  const row = document.createElement("div");
  row.className = "package-edit-row";
  const name = document.createElement("input");
  name.className = "package-edit-name";
  name.placeholder = "اسم الباقة";
  name.maxLength = 40;
  name.value = item.name || "";
  const price = document.createElement("input");
  price.className = "package-edit-price";
  price.placeholder = "السعر بالجنيه";
  price.inputMode = "numeric";
  price.maxLength = 7;
  price.value = item.price || "";
  const note = document.createElement("input");
  note.className = "package-edit-note";
  note.placeholder = "ملاحظة قصيرة (اختياري)";
  note.maxLength = 80;
  note.value = item.note || "";
  const features = document.createElement("textarea");
  features.className = "package-edit-features";
  features.rows = 3;
  features.placeholder = "كل ميزة في سطر";
  features.value = (item.features || []).join("\n");
  const remove = document.createElement("button");
  remove.type = "button";
  remove.className = "small-button secondary";
  remove.textContent = "حذف الباقة";
  remove.addEventListener("click", () => { row.remove(); updateSessionChecklist(); });
  row.append(name, price, note, features, remove);
  sessionPackagesBox.append(row);
}

function updateSessionChecklist() {
  const state = sessionFormState();
  const items = [
    { ok: Boolean(state.place), text: state.place ? "المكان: " + state.place.name : "اختار المكان" },
    { ok: Boolean(state.place && state.place.published), text: "المكان منشور على الموقع (لو مش منشور، انشره من إدارة الأماكن الأول)" },
    { ok: Boolean(state.folder && sessionPhotos.length), text: state.folder ? "صور الجلسة مربوطة (" + sessionPhotos.length + " صورة)" : "اربط مجلد صور الجلسة" },
    { ok: state.couple, text: "تأكيد إن كل الصور لعروسين واحد" }
  ];
  const phoneOk = !state.phone || /^(01[0-9]{9}|201[0-9]{9}|1[0-9]{9})$/.test(state.phone);
  if (state.phone && !phoneOk) items.push({ ok: false, text: "رقم الواتساب مش مظبوط (مثال 01012345678)" });
  sessionChecklist.replaceChildren();
  for (const item of items) {
    const li = document.createElement("li");
    li.className = item.ok ? "is-ok" : "is-missing";
    li.textContent = (item.ok ? "✓ " : "• ") + item.text;
    sessionChecklist.append(li);
  }
  const ready = items.every(item => item.ok);
  publishSessionButton.disabled = !ready;
  publishSessionButton.textContent = ready ? "حفظ ونشر على الموقع" : "لسه ناقص: " + items.filter(item => !item.ok).length;
  return ready;
}

async function openSessionEditor(item = null) {
  /* مجلدات الصور لازم تكون متحمّلة قبل ما النموذج يتفتح، سواء بنضيف أو بنعدّل. */
  await loadPhotoFolders();
  sessionForm.reset();
  sessionEditorMessage.textContent = "";
  sessionPreview.hidden = true;
  sessionPreview.replaceChildren();
  fillSessionSelects();
  fillFolderSelect(item?.imageFolder || "");
  sessionHero = item?.heroPhoto || "";
  renderSessionPhotos();
  document.querySelector("#sessionId").value = item?.id || "";
  document.querySelector("#sessionStatus").value = item?.status || "draft";
  document.querySelector("#sessionName").value = item?.name || "";
  document.querySelector("#sessionPlace").value = item?.placeId || "";
  const who = item?.photographer || PHOTOGRAPHERS[0];
  const photographerSelect = document.querySelector("#sessionPhotographer");
  photographerSelect.value = PHOTOGRAPHERS.includes(who) ? who : "__other";
  document.querySelector("#sessionPhotographerOther").value = PHOTOGRAPHERS.includes(who) ? "" : who;
  document.querySelector("#sessionPhotographerField").classList.toggle("hidden", photographerSelect.value !== "__other");
  document.querySelector("#sessionKind").value = item?.kind || "PHOTOGRAPHY SESSION";
  document.querySelector("#sessionPhone").value = item?.bookingPhone || "";
  document.querySelector("#sessionDrive").value = item?.driveLink || "";
  document.querySelector("#sessionOccasion").value = item?.occasion || "";
  document.querySelector("#sessionCouple").checked = Boolean(item?.coupleConfirmed);
  const packages = item?.packages || [];
  document.querySelector("#sessionPackagesToggle").checked = packages.length > 0;
  sessionPackagesBox.replaceChildren();
  sessionPackagesBox.classList.toggle("hidden", !packages.length);
  for (const packageItem of packages) addPackageRow(packageItem);
  document.querySelector("#sessionEditorTitle").textContent = item ? "تعديل: " + item.name : "إضافة جلسة جديدة";
  sessionEditor.classList.remove("hidden");
  sessionEditor.scrollIntoView({ behavior: "smooth", block: "start" });
  updateSessionChecklist();
}

function sessionPayload(status) {
  const state = sessionFormState();
  return {
    id: document.querySelector("#sessionId").value || undefined,
    name: document.querySelector("#sessionName").value.trim(),
    placeId: state.placeId,
    photographer: state.photographer,
    kind: document.querySelector("#sessionKind").value,
    imageFolder: state.folder,
    photoFiles: state.folder ? sessionPhotos : [],
    heroPhoto: sessionHero,
    bookingPhone: state.phone,
    showPackages: state.showPackages,
    packages: state.packages,
    driveLink: document.querySelector("#sessionDrive").value.trim(),
    occasion: document.querySelector("#sessionOccasion").value.trim(),
    coupleConfirmed: state.couple,
    status
  };
}

async function saveSession(status) {
  const id = document.querySelector("#sessionId").value;
  sessionEditorMessage.className = "message";
  sessionEditorMessage.textContent = status === "published" ? "جارٍ النشر…" : "جارٍ الحفظ…";
  try {
    const data = await api(id ? "/api/admin/sessions/" + encodeURIComponent(id) : "/api/admin/sessions", {
      method: id ? "PUT" : "POST",
      body: JSON.stringify(sessionPayload(status))
    });
    document.querySelector("#sessionId").value = data.session.id;
    sessionEditorMessage.className = "message ok";
    sessionEditorMessage.textContent = status === "published"
      ? "اتنشرت. هتلاقيها على الموقع في خلال دقيقة."
      : "اتحفظت كمسودة، ومش ظاهرة على الموقع.";
    sessionPreview.hidden = false;
    sessionPreview.replaceChildren();
    const link = document.createElement("a");
    link.href = "/sessions/" + encodeURIComponent(data.session.id) + "/";
    link.target = "_blank";
    link.rel = "noopener";
    link.textContent = "افتح صفحة الجلسة: /sessions/" + data.session.id + "/";
    sessionPreview.append(link);
    await loadSessions();
  } catch (error) {
    sessionEditorMessage.className = "message";
    sessionEditorMessage.textContent = error.message;
  }
}

async function toggleSessionStatus(item) {
  sessionsMessage.textContent = "جارٍ تحديث حالة النشر…";
  try {
    await api("/api/admin/sessions/" + encodeURIComponent(item.id), {
      method: "PUT",
      body: JSON.stringify({
        name: item.name,
        placeId: item.placeId,
        photographer: item.photographer,
        kind: item.kind,
        imageFolder: item.imageFolder,
        photoFiles: item.photoFiles,
        heroPhoto: item.heroPhoto,
        bookingPhone: item.bookingPhone,
        showPackages: item.packages.length > 0,
        packages: item.packages,
        driveLink: item.driveLink,
        coupleConfirmed: item.coupleConfirmed,
        status: item.status === "published" ? "draft" : "published"
      })
    });
    await loadSessions();
    sessionsMessage.className = "message ok";
    sessionsMessage.textContent = item.status === "published" ? "اتخفت من الموقع." : "اتنشرت. هتلاقيها على الموقع في خلال دقيقة.";
  } catch (error) {
    sessionsMessage.className = "message";
    sessionsMessage.textContent = error.message;
  }
}

async function deleteSession(item) {
  if (!confirm("تحذف جلسة «" + item.name + "»؟ الصور نفسها مش بتتحذف، بس الجلسة بتشيل من الموقع.")) return;
  sessionsMessage.textContent = "جارٍ الحذف…";
  try {
    await api("/api/admin/sessions/" + encodeURIComponent(item.id), { method: "DELETE" });
    await loadSessions();
    sessionsMessage.textContent = "اتحذفت.";
  } catch (error) {
    sessionsMessage.textContent = error.message;
  }
}

document.querySelector("#addSessionButton").addEventListener("click", async () => {
  await loadPhotoFolders();
  openSessionEditor();
});
document.querySelector("#cancelSessionButton").addEventListener("click", () => {
  sessionEditor.classList.add("hidden");
  sessionEditorMessage.textContent = "";
});
document.querySelector("#sessionPhotographer").addEventListener("change", event => {
  document.querySelector("#sessionPhotographerField").classList.toggle("hidden", event.target.value !== "__other");
  updateSessionChecklist();
});
document.querySelector("#sessionPlace").addEventListener("change", updateSessionChecklist);
document.querySelector("#sessionCouple").addEventListener("change", updateSessionChecklist);
document.querySelector("#sessionPhone").addEventListener("input", updateSessionChecklist);
document.querySelector("#sessionFolder").addEventListener("change", () => {
  sessionHero = "";
  renderSessionPhotos();
  updateSessionChecklist();
});
document.querySelector("#sessionPackagesToggle").addEventListener("change", event => {
  sessionPackagesBox.classList.toggle("hidden", !event.target.checked);
  if (event.target.checked && !sessionPackagesBox.querySelector(".package-edit-row")) addPackageRow();
  updateSessionChecklist();
});
const addPackageButton = document.createElement("button");
addPackageButton.type = "button";
addPackageButton.className = "small-button secondary";
addPackageButton.textContent = "+ باقة";
addPackageButton.addEventListener("click", () => addPackageRow());
sessionPackagesBox.append(addPackageButton);
sessionPackagesBox.addEventListener("input", updateSessionChecklist);
sessionForm.addEventListener("submit", event => {
  event.preventDefault();
  saveSession("draft");
});
publishSessionButton.addEventListener("click", () => {
  if (updateSessionChecklist()) saveSession("published");
});


/* ===== إغلاق يوم أو فترة من اللوحة ===== */
const closuresList = document.querySelector("#closuresList");
const closuresMessage = document.querySelector("#closuresMessage");
const closureForm = document.querySelector("#closureForm");
const closureTargetType = document.querySelector("#closureTargetType");
const closureTarget = document.querySelector("#closureTarget");
const closureDate = document.querySelector("#closureDate");
const closureFrom = document.querySelector("#closureFrom");
const closureTo = document.querySelector("#closureTo");
const closureNote = document.querySelector("#closureNote");
const closureChoices = { places: [], photographers: [], blocks: [] };

function closureMinutes(value) {
  const parts = String(value || "").split(":");
  if (parts.length < 2) return null;
  const h = Number(parts[0]), m = Number(parts[1]);
  if (!Number.isInteger(h) || !Number.isInteger(m) || h < 0 || h > 24 || m < 0 || m > 59) return null;
  return h * 60 + m;
}
function closureClock(total) {
  const h = Math.floor(total / 60), m = total % 60;
  return String(h).padStart(2, "0") + ":" + String(m).padStart(2, "0");
}
function fillClosureTargets() {
  if (!closureTarget) return;
  const isShooter = closureTargetType && closureTargetType.value === "photographer";
  const list = (isShooter ? closureChoices.photographers : closureChoices.places) || [];
  closureTarget.replaceChildren();
  list.forEach(item => {
    const option = document.createElement("option");
    option.value = isShooter ? item.key : item.id;
    option.textContent = item.name;
    closureTarget.append(option);
  });
}
async function loadClosures() {
  if (!closuresList) return;
  try {
    const today = new Date().toISOString().slice(0, 10);
    const data = await api("/api/admin/calendar-blocks/manual?from=" + today);
    closureChoices.places = data.places || [];
    closureChoices.photographers = data.photographers || [];
    closureChoices.blocks = data.blocks || [];
    fillClosureTargets();
    closuresList.replaceChildren();
    if (!closureChoices.blocks.length) {
      addText(closuresList, "p", "muted", "مفيش أيام مقفولة جاية.");
      return;
    }
    closureChoices.blocks.forEach(row => {
      const card = document.createElement("div");
      card.className = "place-row";
      const place = closureChoices.places.find(item => item.id === row.place_id);
      const shooter = closureChoices.photographers.find(item => item.key === row.photographer_key);
      const target = place ? place.name : shooter ? shooter.name : "الكل";
      addText(card, "p", "place-row-title", row.date + " · " + closureClock(row.start_min) + "–" + closureClock(row.end_min) + " · " + target);
      if (row.summary) addText(card, "p", "muted", row.summary);
      const actions = document.createElement("div");
      actions.className = "place-row-actions";
      const open = document.createElement("button");
      open.type = "button";
      open.className = "small-button";
      open.textContent = "افتح الفترة";
      open.addEventListener("click", async () => {
        if (!window.confirm("أفتح الفترة دي تاني؟")) return;
        try {
          await api("/api/admin/calendar-blocks/manual?id=" + encodeURIComponent(row.id), { method: "DELETE" });
          await loadClosures();
        } catch (error) {
          if (closuresMessage) closuresMessage.textContent = "تعذر فتح الفترة: " + (error && error.message ? error.message : "");
        }
      });
      actions.append(open);
      card.append(actions);
      closuresList.append(card);
    });
  } catch (error) {
    noteLoadFailure("الإغلاق", error);
    if (closuresList) {
      closuresList.replaceChildren();
      addText(closuresList, "p", "muted", "تعذر تحميل الإغلاقات.");
    }
  }
}
if (closureTargetType) closureTargetType.addEventListener("change", fillClosureTargets);
if (closureForm) closureForm.addEventListener("submit", async event => {
  event.preventDefault();
  const start = closureMinutes(closureFrom && closureFrom.value);
  const end = closureMinutes(closureTo && closureTo.value);
  const day = closureDate && closureDate.value;
  if (!day) { if (closuresMessage) closuresMessage.textContent = "اختار اليوم."; return; }
  if (start === null || end === null || end <= start) { if (closuresMessage) closuresMessage.textContent = "النهاية لازم تكون بعد البداية."; return; }
  const isShooter = closureTargetType && closureTargetType.value === "photographer";
  const payload = { date: day, start, end, note: (closureNote && closureNote.value) || "" };
  if (isShooter) payload.photographerKey = closureTarget ? closureTarget.value : "";
  else payload.placeId = closureTarget ? closureTarget.value : "";
  if (!payload.placeId && !payload.photographerKey) { if (closuresMessage) closuresMessage.textContent = "اختار المكان أو المصور."; return; }
  try {
    const result = await api("/api/admin/calendar-blocks/manual", { method: "POST", body: JSON.stringify(payload) });
    if (closuresMessage) closuresMessage.textContent = result && result.bookings
      ? "اتقفلت. فيه " + result.bookings + " حجز في اليوم ده، والإغلاق مش بيلغيهم — الغيهم من قايمة الحجوزات لو لازم."
      : "اتقفلت الفترة.";
    if (closureNote) closureNote.value = "";
    await loadClosures();
  } catch (error) {
    if (closuresMessage) closuresMessage.textContent = "تعذر الإغلاق: " + (error && error.message ? error.message : "");
  }
});

/* فحص الموقع بعد النشر: بيقرا /api/site-check — الفحص بيشتغل من كرون الـworker نفسه.
   الأساسيات بتتفحص في أول دورة بعد كل نشر، والباقي بيكمّل على دورات. */
(function siteCheckPanel(){
  const latest=document.querySelector("#siteCheckLatest");
  const history=document.querySelector("#siteCheckHistory");
  if(!latest||!history)return;
  const when=iso=>{
    if(!iso)return "";
    const d=new Date(iso.replace(" ","T")+"Z");
    if(Number.isNaN(d.getTime()))return "";
    return d.toLocaleString("ar-EG",{dateStyle:"short",timeStyle:"short"});
  };
  const badge=ok=>ok?'<span class="check-ok">نجح</span>':'<span class="check-bad">فشل</span>';
  /* عدّاد اللغات: عدد الصفحات اللي اتفحصت لكل لغة، وعدد الصفحات الإنجليزية اللي فيها عربي. */
  const langRow=languages=>{
    if(!languages||(!languages.en&&!languages.ar))return '<span class="muted">لسه</span>';
    const arInEnglish=Number(languages.arInEnglish)||0;
    return 'إنجليزي '+(Number(languages.en)||0)+' · عربي '+(Number(languages.ar)||0)+' · عربي في إنجليزي '+(arInEnglish?'<span class="check-bad">'+arInEnglish+'</span>':'<span class="check-ok">٠</span>');
  };
  const overall=row=>{
    if(row.status==="running")return '<span class="check-ok">لسه شغال</span>';
    if(row.status==="failed")return '<span class="check-bad">فشل</span>';
    if(row.status==="stopped")return '<span class="check-bad">اتوقف</span>';
    return '<span class="check-ok">نجح</span>';
  };
  fetch("/api/site-check",{cache:"no-store"}).then(r=>r.ok?r.json():null).then(data=>{
    if(!data||!data.latest){latest.innerHTML='<p class="muted">مفيش فحص مسجل لسه. أول دورة بعد النشر هتشغّله لوحده.</p>';return;}
    const l=data.latest;
    const full=l.status==="running"
      ? '<span class="check-run">لسه شغال · '+l.pagesDone+' من '+l.pagesTotal+' صفحة</span>'
      : (l.status==="stopped"?'<span class="check-bad">اتوقف (الموقع بيرجع أخطاء سيرفر)</span>':(l.status==="failed"?'<span class="check-bad">خلص وفيه مشاكل</span>':'<span class="check-ok">خلص · '+l.pagesTotal+' صفحة</span>'));
    const rows=[
      ["النتيجة",overall(l)],
      ["الأساسيات",l.essentialOk===null?'<span class="muted">لسه</span>':badge(l.essentialOk)],
      ["اللغة",langRow(l.languages)],
      ["الفحص الكامل",full],
      ["آخر نشر",l.tag||"—"],
      ["وقت الفحص",when(l.at)]
    ];
    const failures=(l.failures||[]).length
      ? '<div class="check-failures"><h3>اللي فشل ('+l.failures.length+')</h3><ul>'+l.failures.map(f=>'<li><b>'+f.page+'</b> — '+f.reason+'</li>').join("")+'</ul></div>'
      : "";
    latest.innerHTML=rows.map(([k,v])=>'<div class="stat-card"><span class="stat-k">'+k+'</span><span class="stat-v">'+v+'</span></div>').join("")+failures;
    const list=(data.history||[]).slice(1);
    history.innerHTML=list.length
      ? '<h3>آخر ١٠ نتائج</h3><ul class="check-history">'+list.map(h=>'<li><b>'+(h.status==="running"?"لسه شغال":(h.status==="passed"?"نجح":(h.status==="stopped"?"اتوقف":"فشل")))+'</b> · '+(h.tag||"—")+' · '+when(h.at)+' · '+h.pagesDone+' من '+h.pagesTotal+' صفحة · '+((h.failures||[]).length)+' مشكلة</li>').join("")+'</ul>'
      : "";
  }).catch(()=>{latest.innerHTML='<p class="muted">مش قادرين نقرا نتيجة الفحص.</p>';});
})();

/* صور الزوار: كل صورة مستنية، معاينة بحجم كويس، وقرار نشر أو رفض. */
async function loadGuestShots() {
  const list = document.querySelector("#guestShotsAdminList");
  const msg = document.querySelector("#guestShotsMessage");
  if (!list) return;
  let shots = [];
  try {
    const data = await api("/api/admin/guest-shots?status=pending");
    shots = Array.isArray(data.shots) ? data.shots : [];
  } catch (error) {
    if (msg) msg.textContent = error.message;
    return;
  }
  if (msg) msg.textContent = shots.length ? shots.length + " صورة مستنية المراجعة" : "مفيش صور مستنية.";
  list.replaceChildren();
  for (const shot of shots) {
    const card = document.createElement("div");
    card.className = "guest-shot-row";
    const img = document.createElement("img");
    img.src = shot.image;
    img.alt = "صورة من " + shot.name;
    img.loading = "lazy";
    img.style.width = "160px";
    img.style.height = "160px";
    img.style.objectFit = "cover";
    img.style.borderRadius = "12px";
    const meta = document.createElement("div");
    meta.className = "guest-shot-meta";
    const title = document.createElement("b");
    title.textContent = shot.name;
    const place = document.createElement("span");
    place.textContent = shot.place + " · " + shot.phone;
    const when = document.createElement("small");
    when.textContent = new Date(shot.created_at).toLocaleString("ar-EG");
    meta.append(title, place, when);
    const actions = document.createElement("div");
    actions.className = "guest-shot-actions";
    const publish = document.createElement("button");
    publish.type = "button";
    publish.className = "btn";
    publish.textContent = "انشر";
    const reject = document.createElement("button");
    reject.type = "button";
    reject.className = "btn ghost";
    reject.textContent = "ارفض";
    const decide = async action => {
      publish.disabled = reject.disabled = true;
      try {
        await api("/api/admin/guest-shots/" + encodeURIComponent(shot.id), {
          method: "POST",
          body: JSON.stringify({ action })
        });
        card.remove();
      } catch (error) {
        if (msg) msg.textContent = error.message;
        publish.disabled = reject.disabled = false;
      }
    };
    publish.addEventListener("click", () => decide("publish"));
    reject.addEventListener("click", () => decide("reject"));
    actions.append(publish, reject);
    card.append(img, meta, actions);
    card.style.cssText = "display:flex;gap:14px;align-items:flex-start;padding:12px 0;border-bottom:1px solid #eee8db;flex-wrap:wrap";
    list.append(card);
  }
}

/* ── قايمة أقسام اللوحة ──
   اللوحة بقت قايمة جانبية (وعلى الموبايل شريط بيتزحلق فوق)، وقسم واحد ظاهر في المرة.
   كل الأقسام بتتحمّل زي الأول — اللي بيتغيّر هو الظاهر بس. */
const ADMIN_SECTIONS = [
  { id: "overview", label: "نظرة عامة" },
  { id: "requests", label: "الطلبات" },
  { id: "bookings", label: "الحجوزات" },
  { id: "places", label: "الأماكن" },
  { id: "sessions", label: "الجلسات" },
  { id: "reminders", label: "التذكيرات" },
  { id: "guests", label: "صور الزوار" },
  { id: "content", label: "المحتوى" },
  { id: "checks", label: "الفحص والنسخ" }
];
const ADMIN_SECTION_KEY = "amaken-admin-section";
function adminPanels() {
  return Array.from(document.querySelectorAll(".panel[data-sec]"));
}
function applyAdminSection(id) {
  const known = ADMIN_SECTIONS.some(section => section.id === id) ? id : "overview";
  adminPanels().forEach(panel => {
    panel.hidden = panel.dataset.sec !== known;
  });
  document.querySelectorAll("#adminNav [data-sec-link]").forEach(link => {
    const on = link.dataset.secLink === known;
    link.classList.toggle("is-on", on);
    if (on) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  /* محرر المكان بتاع قسم الأماكن، فلو الزائر خرج من القسم نقفله بدل ما يفضل مفتوح تحت قسم تاني. */
  if (known !== "places") {
    try { closeEditor(); } catch {}
  }
  /* على الموبايل الشريط بيتزحلق، فالقسم المفتوح لازم يبان في الشريط. */
  const nav = document.getElementById("adminNav");
  const active = nav ? nav.querySelector("[data-sec-link].is-on") : null;
  if (nav && active) {
    try { active.scrollIntoView({ block: "nearest", inline: "center" }); } catch {}
  }
  try { localStorage.setItem(ADMIN_SECTION_KEY, known); } catch {}
  /* الرجوع لأول القسم بعد التبديل، عشان الزائر ما يلاقيش نفسه في نص صفحة مخفية. */
  try { window.scrollTo({ top: 0, behavior: "auto" }); } catch {}
}
function buildAdminNav() {
  const nav = document.getElementById("adminNav");
  if (!nav) return;
  nav.hidden = true;
  nav.innerHTML = ADMIN_SECTIONS.map(section =>
    '<button type="button" class="admin-nav-link" data-sec-link="' + section.id + '">' + section.label + "</button>"
  ).join("");
  nav.addEventListener("click", event => {
    const button = event.target.closest("[data-sec-link]");
    if (!button) return;
    applyAdminSection(button.dataset.secLink);
  });
  let saved = "overview";
  try { saved = localStorage.getItem(ADMIN_SECTION_KEY) || "overview"; } catch {}
  applyAdminSection(saved);
}
buildAdminNav();
