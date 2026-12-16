const loginPanel = document.querySelector("#loginPanel");
const dashboardPanel = document.querySelector("#dashboardPanel");
const loginForm = document.querySelector("#loginForm");
const loginMessage = document.querySelector("#loginMessage");

function showDashboard() {
  loginPanel.classList.add("hidden");
  dashboardPanel.classList.remove("hidden");
}

async function checkSession() {
  try {
    const response = await fetch("/api/admin/me", {
      credentials: "same-origin",
      cache: "no-store"
    });
    if (response.ok) showDashboard();
  } catch {}
}

loginForm.addEventListener("submit", async event => {
  event.preventDefault();
  const button = loginForm.querySelector("button");
  button.disabled = true;
  loginMessage.textContent = "جارٍ التحقق...";
  try {
    const response = await fetch("/api/admin/login", {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ password: loginForm.password.value })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "تعذر تسجيل الدخول.");
    loginForm.reset();
    loginMessage.textContent = "";
    showDashboard();
  } catch (error) {
    loginMessage.textContent = error.message || "حدث خطأ. حاول مرة أخرى.";
  } finally {
    button.disabled = false;
  }
});

document.querySelector("#logoutButton").addEventListener("click", async () => {
  const button = document.querySelector("#logoutButton");
  button.disabled = true;
  try {
    const response = await fetch("/api/admin/logout", {
      method: "POST",
      credentials: "same-origin"
    });
    if (!response.ok) throw new Error("تعذر إنهاء الجلسة على الخادم.");
    dashboardPanel.classList.add("hidden");
    loginPanel.classList.remove("hidden");
    loginMessage.textContent = "";
  } catch (error) {
    loginMessage.textContent = error.message || "تعذر تسجيل الخروج. حاول مرة أخرى.";
  } finally {
    button.disabled = false;
  }
});

checkSession();
