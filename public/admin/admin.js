const loginPanel = document.querySelector("#loginPanel");
const dashboardPanel = document.querySelector("#dashboardPanel");
const loginForm = document.querySelector("#loginForm");
const loginMessage = document.querySelector("#loginMessage");
const placesList = document.querySelector("#placesList");
const placesMessage = document.querySelector("#placesMessage");
const editorPanel = document.querySelector("#editorPanel");
const placeForm = document.querySelector("#placeForm");
const editorMessage = document.querySelector("#editorMessage");
let places = [];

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
    await loadPlaces();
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

async function checkSession() {
  try {
    const response = await fetch("/api/admin/me", {
      credentials: "same-origin",
      cache: "no-store"
    });
    if (response.ok) {
      showDashboard();
      await loadPlaces();
    }
  } catch {}
}

checkSession();
