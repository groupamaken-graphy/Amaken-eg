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
const bookingsBadge = document.querySelector("#bookingsBadge");
let bookings = [];
const hoursList = document.querySelector("#hoursList");
const hoursMessage = document.querySelector("#hoursMessage");
let hours = [];
let places = [];
let submissions = [];
let requestBusy = false;

function showDashboard() {
  loginPanel.classList.add("hidden");
  dashboardPanel.classList.remove("hidden");
}

function showLogin() {
  dashboardPanel.classList.add("hidden");
  loginPanel.classList.remove("hidden");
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
    placesMessage.textContent = "تم تحميل " + places.length + " مكانًا.";
  } catch (error) {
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
    latitude: value("placeLatitude"),
    longitude: value("placeLongitude"),
    published: document.querySelector("#placePublished").checked
  };
}

async function togglePublished(place) {
  const updated = {
    name: place.name,
    kind: place.kind,
    sectionId: place.sectionId || "",
    area: place.area,
    description: place.description,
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
    await Promise.all([loadSections(), loadNav(), loadPlaces(), loadSubmissions(), loadStats(), loadBookings(), loadHours()]);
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
    addText(top, "span", "request-kind", item.kind === "place" ? "مكان" : "جلسة");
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

async function checkSession() {
  try {
    const response = await fetch("/api/admin/me", {
      credentials: "same-origin",
      cache: "no-store"
    });
    if (response.ok) {
      showDashboard();
      await Promise.all([loadSections(), loadNav(), loadPlaces(), loadSubmissions()]);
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
    addText(main, "small", "row-count", section.places ? section.places + " مكان في القسم" : "من غير أماكن");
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
      + data.events.map(event => '<tr><td>' + event.label + (event.detail ? ' · ' + event.detail : '') + '</td><td class="stat-num">' + event.n + '</td></tr>').join('')
      + '</tbody></table>'
    : '<p class="muted">لسه مفيش ضغطات متسجلة.</p>';
  grid.innerHTML = cards
    + '<h3 class="stat-heading">أكتر الصفحات زيارة</h3>' + pages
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
    main.append(facts);

    const actions = document.createElement("div");
    actions.className = "place-row-actions";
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
    card.append(main, actions);
    bookingsList.append(card);
  }
}

async function loadBookings() {
  bookingsMessage.textContent = "جارٍ تحميل الحجوزات…";
  try {
    const data = await api("/api/admin/bookings");
    bookings = Array.isArray(data.bookings) ? data.bookings : [];
    renderBookings();
    const live = bookings.filter(item => item.status === "pending").length;
    bookingsMessage.className = "message ok";
    bookingsMessage.textContent = "تم تحميل " + bookings.length + " حجزًا" + (live ? "، منهم " + live + " مستني تأكيد." : ".");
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
    addText(top, "h3", "", item.place || item.session_id);
    addText(top, "span", "request-kind", item.session_id);
    addText(top, "span", "request-state " + (item.enabled ? "approved" : "pending"), item.enabled ? "شغال" : "مقفول");
    main.append(top);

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
    times.append(openWrap, closeWrap, durWrap, enabledWrap, note);
    main.append(times);

    const actions = document.createElement("div");
    actions.className = "place-row-actions";
    const save = document.createElement("button");
    save.type = "button";
    save.className = "small-button";
    save.textContent = "حفظ المواعيد";
    save.addEventListener("click", () => saveHours(item.session_id, {
      days: [...daysRow.querySelectorAll("input")].filter(box => box.checked).map(box => box.dataset.day),
      openMin: Number(openSelect.value),
      closeMin: Number(closeSelect.value),
      durationMin: Number(duration.value),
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
    renderHours();
    hoursMessage.className = "message ok";
    hoursMessage.textContent = "تم تحميل مواعيد " + hours.length + " مكانًا.";
  } catch (error) {
    hoursMessage.className = "message";
    hoursMessage.textContent = error.message;
  }
}

async function saveHours(sessionId, payload) {
  hoursMessage.className = "message";
  hoursMessage.textContent = "جارٍ الحفظ…";
  try {
    await api("/api/admin/hours/" + sessionId, { method: "PUT", body: JSON.stringify(payload) });
    await loadHours();
    hoursMessage.className = "message ok";
    hoursMessage.textContent = "المواعيد اتحفظت. الشبكة بتتغير على الموقع على طول.";
  } catch (error) {
    hoursMessage.className = "message";
    hoursMessage.textContent = error.message;
  }
}
