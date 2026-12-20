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
  document.querySelector("#placeCategory").value = place?.category || "فيلات وحدائق";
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
    category: value("placeCategory"),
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
    category: place.category,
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
    await Promise.all([loadPlaces(), loadSubmissions()]);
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
    addText(top, "span", "request-state " + item.status, STATUS_LABELS[item.status] || item.status);
    main.append(top);
    addText(main, "p", "request-address", item.address);

    const facts = document.createElement("dl");
    facts.className = "request-facts";
    factRow(facts, "المصور / المسؤول", item.personName);
    factRow(facts, "واتساب", item.whatsapp, whatsappHref(item.whatsapp), item.whatsapp);
    factRow(facts, "اللوكيشن", item.location, safeHref(item.location), /^https?:/i.test(item.location) ? "فتح اللوكيشن" : "");
    factRow(facts, "درايف الصور", item.driveLink, safeHref(item.driveLink), "فتح فولدر الصور");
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
      await Promise.all([loadPlaces(), loadSubmissions()]);
    }
  } catch {}
}

checkSession();
