/* U-FILMS Admin app: Supabase-backed dashboard */
(function () {
  const cfg = window.APP_CONFIG || {};
  const tables = cfg.tables || {};
  const categoryOptions = ["Awarded film", "Paintings", "Movie", "Series", "Documentary", "Other"];
  let supabase = null;
  let currentUser = null;
  let metricsBarChart = null;
  let categoryPieChart = null;
  let settingsChart = null;
  let state = { users: [], films: [], revenue: [], subscriptions: [], permissions: [], settings: [] };

  window.addEventListener("DOMContentLoaded", (event) => {
    if (window.__UFILMS_APP_BOOTED__) return;
    window.__UFILMS_APP_BOOTED__ = true;
    // Prevent later duplicated script blocks from also booting.
    event.stopImmediatePropagation();
    init();
  });

  async function init() {
    dedupeCorruptedDom();
    sanitizePageStructure();
    ensureHelpAndSupportLayout();
    wireStaticActions();
    if (!cfg.supabaseUrl || !cfg.supabaseAnonKey || cfg.supabaseAnonKey.includes("REPLACE")) return showGlobalError("Supabase config missing.");
    supabase = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);
    const { data } = await supabase.auth.getSession();
    if (!data.session) return setAuthMode(false);
    currentUser = data.session.user;
    setAuthMode(true);
    hydrateUserChip();
    await refreshAllData();
    showSection("analytics");
  }

  function dedupeCorruptedDom() {
    const uniqueIds = ["login-view","app-view","login-form","section-analytics","section-users","section-content","section-revenue","section-subscriptions","section-permissions","section-settings","latest-films-body","users-body","films-body","revenue-body","subscriptions-body","permissions-body","settings-body"];
    uniqueIds.forEach((id) => {
      const nodes = Array.from(document.querySelectorAll(`#${id}`));
      nodes.slice(1).forEach((node) => (node.closest("section.page-section, section#app-view, section#login-view") || node).remove());
    });
  }

  function wireStaticActions() {
    const loginForm = document.getElementById("login-form");
    if (loginForm) loginForm.addEventListener("submit", onLogin);

    const loginGoogleBtn = document.getElementById("login-google-btn");
    if (loginGoogleBtn && window.UFilmsOAuth) {
      loginGoogleBtn.addEventListener("click", async () => {
        const errorEl = document.getElementById("login-error");
        if (errorEl) {
          errorEl.classList.add("hidden");
          errorEl.textContent = "";
        }

        loginGoogleBtn.disabled = true;
        try {
          await window.UFilmsOAuth.signInWithGoogle(supabase);
        } catch (err) {
          if (errorEl) {
            errorEl.textContent = err?.message || "Google sign-in failed.";
            errorEl.classList.remove("hidden");
          }
          console.error("Google login error:", err);
        } finally {
          loginGoogleBtn.disabled = false;
        }
      });
    }

    const logoutBtn = document.getElementById("logout-btn");
    if (logoutBtn) logoutBtn.addEventListener("click", async (e) => { e.preventDefault(); await supabase.auth.signOut(); window.location.reload(); });
    document.querySelectorAll(".menu a[data-section]").forEach((link) => link.addEventListener("click", async (e) => { e.preventDefault(); showSection(link.dataset.section); await loadSection(link.dataset.section); }));
    ["analytics","users","content","revenue","subscriptions","permissions","settings","support"].forEach((x) => bindPrint(`${x}-print`, `section-${x}`));
    wireFilters();
    wireContentForms();
    wireSettingsForm();
    wireSettingsControls();
  }

  async function onLogin(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const errorEl = document.getElementById("login-error");
    errorEl.classList.add("hidden");
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email: form.email.value.trim().toLowerCase(), password: form.password.value || "" });
      if (error || !data.user) throw error || new Error("Invalid credentials");
      currentUser = data.user;
      setAuthMode(true);
      hydrateUserChip();
      await refreshAllData();
      showSection("analytics");
    } catch (err) {
      errorEl.textContent = err.message || "Sign in failed";
      errorEl.classList.remove("hidden");
    }
  }

  function setAuthMode(isAuthed) {
    const loginView = document.getElementById("login-view");
    const appView = document.getElementById("app-view");
    if (!loginView || !appView) return;
    document.body.classList.toggle("auth-only", !isAuthed);
    loginView.classList.toggle("hidden", isAuthed);
    appView.classList.toggle("hidden", !isAuthed);
  }

  function hydrateUserChip() {
    const email = currentUser?.email || "";
    const name = currentUser?.user_metadata?.full_name || currentUser?.user_metadata?.name || email || "Admin User";
    text("topbar-display-name", name);
    text("topbar-email", email);
    text("user-chip", name.split(" ")[0] || "Admin");
  }

  async function refreshAllData() {
    await Promise.all([fetchUsers(), fetchFilms(), fetchRevenue(), fetchSubscriptions(), fetchPermissions(), fetchSettings()]);
    renderAnalytics(); renderUsers(); renderFilms(); renderRevenue(); renderSubscriptions(); renderPermissions(); renderSettings();
    fillCategoryFilters(); fillFilmSelectors();
  }
  async function loadSection(section) { if (section === "analytics") renderAnalytics(); if (section === "users") renderUsers(); if (section === "content") renderFilms(); if (section === "revenue") renderRevenue(); if (section === "subscriptions") renderSubscriptions(); if (section === "permissions") renderPermissions(); if (section === "settings") renderSettings(); }
  async function loadSection(section) { if (section === "analytics") renderAnalytics(); if (section === "users") renderUsers(); if (section === "content") renderFilms(); if (section === "revenue") renderRevenue(); if (section === "subscriptions") renderSubscriptions(); if (section === "permissions") renderPermissions(); if (section === "settings") renderSettings(); if (section === "support") renderSupport(); }

  async function fetchUsers() {
    try {
      const { data, error } = await supabase.from(tables.userProfiles || "user_profiles").select("user_id,email,plan,created_at,updated_at").order("created_at", { ascending: false }).limit(2000);
      if (error) throw error; state.users = data || [];
    } catch {
      const { data } = await supabase.from(tables.profiles || "profiles").select("id,email,created_at").order("created_at", { ascending: false }).limit(2000);
      state.users = (data || []).map((x) => ({ user_id: x.id, email: x.email, plan: "", created_at: x.created_at, updated_at: x.created_at }));
    }
  }
  async function fetchFilms() {
    try {
      const { data, error } = await supabase.from(tables.films || "films").select("id,title,category,poster_url,video_url,total_views,created_at").order("created_at", { ascending: false }).limit(2000);
      if (error) throw error; state.films = data || [];
    } catch {
      const { data } = await supabase.from(tables.films || "films").select("id,title,category,poster_url,video_url,created_at").order("created_at", { ascending: false }).limit(2000);
      state.films = (data || []).map((x) => ({ ...x, total_views: 0 }));
    }
  }
  async function fetchRevenue() { try { const { data, error } = await supabase.from(tables.revenue || "revenue_records").select("id,user_id,amount,status,created_at").order("created_at", { ascending: false }).limit(2000); if (error) throw error; state.revenue = data || []; } catch { state.revenue = []; } }
  async function fetchSubscriptions() { try { const { data, error } = await supabase.from(tables.subscriptions || "subscriptions").select("id,user_id,plan,status,start_date,end_date").order("start_date", { ascending: false }).limit(2000); if (error) throw error; state.subscriptions = data || []; } catch { state.subscriptions = []; } }
  async function fetchPermissions() { try { const { data, error } = await supabase.from(tables.permissions || "admin_permissions").select("id,role,page,can_view,can_edit,created_at").order("created_at", { ascending: false }).limit(2000); if (error) throw error; state.permissions = data || []; } catch { state.permissions = []; } }
  async function fetchSettings() { try { const { data, error } = await supabase.from(tables.settings || "app_settings").select("setting_key,setting_value").order("setting_key", { ascending: true }); if (error) throw error; state.settings = data || []; } catch { state.settings = []; } }

  function wireContentForms() {
    document.getElementById("film-create-form")?.addEventListener("submit", onCreateFilm);
    document.getElementById("thumbnail-upload-form")?.addEventListener("submit", onUploadThumbnail);
    document.getElementById("video-upload-form")?.addEventListener("submit", onUploadVideo);
    document.querySelector('#thumbnail-upload-form input[name="thumbnail"]')?.addEventListener("change", onPreviewThumbnail);
  }
  function wireSettingsForm() { document.getElementById("settings-add-form")?.addEventListener("submit", onUpsertSetting); }
  function wireSupportActions() {
    const btn = document.getElementById("support-chat-send");
    const input = document.getElementById("support-chat-input");
    if (!btn || !input) return;
    btn.addEventListener("click", () => {
      const v = (input.value || "").trim();
      if (!v) return;
      appendSupportMessage("You", v);
      input.value = "";
      const reply = inferSupportReply(v);
      setTimeout(() => appendSupportMessage("AI Assistant", reply), 250);
    });
  }
  async function onCreateFilm(e) {
    e.preventDefault(); const f = e.currentTarget; text("film-status", "Creating film...");
    try { const { error } = await supabase.from(tables.films || "films").insert({ title: f.title.value.trim(), description: (f.description.value || "").trim(), category: f.category.value }); if (error) throw error; f.reset(); text("film-status", "Film created."); await fetchFilms(); renderFilms(); renderAnalytics(); fillFilmSelectors(); } catch (err) { text("film-status", "Create failed: " + (err.message || String(err))); }
  }
  async function onUploadThumbnail(e) {
    e.preventDefault(); const f = e.currentTarget; const file = f.thumbnail.files?.[0]; const filmId = f.film_id.value; if (!file || !filmId) return;
    text("thumbnail-status", "Uploading thumbnail...");
    try { const ext = file.name.split(".").pop() || "jpg"; const path = `${filmId}/${Date.now()}.${ext}`; const { error: upErr } = await supabase.storage.from(cfg.storage.thumbnailsBucket).upload(path, file, { upsert: true }); if (upErr) throw upErr; const { data: pub } = supabase.storage.from(cfg.storage.thumbnailsBucket).getPublicUrl(path); const { error: dbErr } = await supabase.from(tables.films || "films").update({ poster_url: pub.publicUrl }).eq("id", filmId); if (dbErr) throw dbErr; text("thumbnail-status", "Thumbnail uploaded."); await fetchFilms(); renderFilms(); renderAnalytics(); } catch (err) { text("thumbnail-status", "Thumbnail upload failed: " + (err.message || String(err))); }
  }
  async function onUploadVideo(e) {
    e.preventDefault(); const f = e.currentTarget; const file = f.video.files?.[0]; const filmId = f.film_id.value; if (!file || !filmId) return;
    setVideoProgress(0, true); text("video-status", "Uploading video...");
    try { const ext = file.name.split(".").pop() || "mp4"; const path = `${filmId}/${Date.now()}.${ext}`; const { error: upErr } = await supabase.storage.from(cfg.storage.videosBucket).upload(path, file, { upsert: true }); if (upErr) throw upErr; const { data: pub } = supabase.storage.from(cfg.storage.videosBucket).getPublicUrl(path); const { error: dbErr } = await supabase.from(tables.films || "films").update({ video_url: pub.publicUrl }).eq("id", filmId); if (dbErr) throw dbErr; setVideoProgress(100, false); text("video-status", "Video uploaded."); await fetchFilms(); renderFilms(); renderAnalytics(); } catch (err) { setVideoProgress(0, false); text("video-status", "Video upload failed: " + (err.message || String(err))); }
  }
  function onPreviewThumbnail(e) { const img = document.getElementById("thumbnail-preview"); const file = e.target.files?.[0]; if (!img || !file) return; img.src = URL.createObjectURL(file); img.classList.remove("hidden"); }
  async function onUpsertSetting(e) {
    e.preventDefault(); const f = e.currentTarget; const key = (f.setting_key.value || "").trim(); const value = (f.setting_value.value || "").trim(); if (!key) return;
    text("settings-form-status", "Saving...");
    try { const { error } = await supabase.from(tables.settings || "app_settings").upsert({ setting_key: key, setting_value: value }, { onConflict: "setting_key" }); if (error) throw error; text("settings-form-status", "Saved."); f.reset(); await fetchSettings(); renderSettings(); } catch (err) { text("settings-form-status", "Save failed: " + (err.message || String(err))); }
  }

  function renderAnalytics() { const users = state.users.length; const content = state.films.length; const monthlyRevenue = state.revenue.filter((x) => isThisMonth(x.created_at)).reduce((s, x) => s + Number(x.amount || 0), 0); const views = state.films.reduce((s, x) => s + Number(x.total_views || 0), 0); text("metric-users", users.toLocaleString()); text("metric-content", content.toLocaleString()); text("metric-revenue", "$" + monthlyRevenue.toLocaleString(undefined, { maximumFractionDigits: 2 })); text("metric-views", views.toLocaleString()); renderLatestFilms(); renderCharts({ users, content, monthlyRevenue, views }); }
  function renderLatestFilms() { const body = document.getElementById("latest-films-body"); if (!body) return; const q = val("analytics-film-search").toLowerCase(); const c = val("analytics-film-category"); const rows = state.films.filter((x) => !q || String(x.title || "").toLowerCase().includes(q)).filter((x) => !c || String(x.category || "") === c).slice(0, 20).map((x) => `<tr><td>${esc(x.title)}</td><td>${esc(x.category)}</td><td>${Number(x.total_views || 0).toLocaleString()}</td><td>${fmtDate(x.created_at)}</td></tr>`).join(""); body.innerHTML = rows || `<tr><td colspan="4" class="muted">No films found.</td></tr>`; }
  function renderUsers() { const body = document.getElementById("users-body"); if (!body) return; const q = val("users-search").toLowerCase(); const plan = val("users-filter-plan"); const rows = state.users.filter((x) => { const uid = String(x.user_id || x.id || "").toLowerCase(); const em = String(x.email || "").toLowerCase(); return !q || uid.includes(q) || em.includes(q); }).filter((x) => !plan || String(x.plan || "") === plan).map((x) => `<tr><td class="mono">${esc(x.user_id || x.id)}</td><td>${esc(x.email)}</td><td>${esc(x.plan || "-")}</td><td>${fmtDate(x.created_at)}</td><td>${fmtDate(x.updated_at)}</td></tr>`).join(""); body.innerHTML = rows || `<tr><td colspan="5" class="muted">No users found.</td></tr>`; const plans = Array.from(new Set(state.users.map((x) => String(x.plan || "")).filter(Boolean))); const sel = document.getElementById("users-filter-plan"); if (sel && sel.options.length <= 1) sel.innerHTML = `<option value="">All plans</option>` + plans.map((p) => `<option value="${esc(p)}">${esc(p)}</option>`).join(""); }
  function renderFilms() { const body = document.getElementById("films-body"); if (!body) return; const q = val("content-search").toLowerCase(); const c = val("content-filter-category"); const rows = state.films.filter((x) => !q || `${x.title || ""} ${x.category || ""}`.toLowerCase().includes(q)).filter((x) => !c || String(x.category || "") === c).map((x) => { const hasPoster = !!x.poster_url; const hasVideo = !!x.video_url; const media = hasPoster && hasVideo ? `<span class="badge badge-ok">Complete</span>` : `<span class="badge badge-warn">Missing media</span>`; return `<tr><td>${esc(x.title)}</td><td>${esc(x.category)}</td><td>${hasPoster ? "Yes" : "No"}</td><td>${hasVideo ? "Yes" : "No"}</td><td>${media}</td></tr>`; }).join(""); body.innerHTML = rows || `<tr><td colspan="5" class="muted">No films found.</td></tr>`; }
  function renderRevenue() { const body = document.getElementById("revenue-body"); if (!body) return; const q = val("revenue-search").toLowerCase(); const rows = state.revenue.filter((x) => `${x.id || ""} ${x.user_id || ""} ${x.status || ""}`.toLowerCase().includes(q) || !q).map((x) => `<tr><td class="mono">${esc(x.id)}</td><td class="mono">${esc(x.user_id || "-")}</td><td>$${Number(x.amount || 0).toLocaleString()}</td><td>${esc(x.status || "-")}</td><td>${fmtDate(x.created_at)}</td></tr>`).join(""); body.innerHTML = rows || `<tr><td colspan="5" class="muted">No revenue records found.</td></tr>`; }
  function renderSubscriptions() { const body = document.getElementById("subscriptions-body"); if (!body) return; const q = val("subscriptions-search").toLowerCase(); const rows = state.subscriptions.filter((x) => `${x.id || ""} ${x.user_id || ""} ${x.plan || ""} ${x.status || ""}`.toLowerCase().includes(q) || !q).map((x) => `<tr><td class="mono">${esc(x.id)}</td><td class="mono">${esc(x.user_id || "-")}</td><td>${esc(x.plan || "-")}</td><td>${esc(x.status || "-")}</td><td>${fmtDate(x.start_date)}</td><td>${fmtDate(x.end_date)}</td></tr>`).join(""); body.innerHTML = rows || `<tr><td colspan="6" class="muted">No subscriptions found.</td></tr>`; }
  function renderPermissions() { const body = document.getElementById("permissions-body"); if (!body) return; const q = val("permissions-search").toLowerCase(); const rows = state.permissions.filter((x) => `${x.role || ""} ${x.page || ""}`.toLowerCase().includes(q) || !q).map((x) => `<tr><td>${esc(x.role || "-")}</td><td>${esc(x.page || "-")}</td><td>${x.can_view ? "Yes" : "No"}</td><td>${x.can_edit ? "Yes" : "No"}</td></tr>`).join(""); body.innerHTML = rows || `<tr><td colspan="4" class="muted">No permissions found.</td></tr>`; }
  function renderSettings() { const body = document.getElementById("settings-body"); if (!body) return; const q = val("settings-search").toLowerCase(); const rows = state.settings.filter((x) => String(x.setting_key || "").toLowerCase().includes(q) || !q).map((x) => `<tr><td>${esc(x.setting_key)}</td><td>${esc(String(x.setting_value ?? ""))}</td></tr>`).join(""); body.innerHTML = rows || `<tr><td colspan="2" class="muted">No settings found.</td></tr>`; }
  function renderSupport() {
    text("support-admin-name", currentUser?.user_metadata?.full_name || currentUser?.email || "Admin");
    text("support-admin-email", currentUser?.email || "-");
    const phone = state.settings.find((x) => String(x.setting_key).toLowerCase() === "support_phone")?.setting_value || "+63 912 000 0000";
    const landline = state.settings.find((x) => String(x.setting_key).toLowerCase() === "support_landline")?.setting_value || "(02) 8000 0000";
    text("support-phone", phone);
    text("support-landline", landline);
  }

  function renderCharts({ users, content, monthlyRevenue, views }) {
    if (!window.Chart) return;
    const bar = document.getElementById("chart-metrics-bar");
    const pie = document.getElementById("chart-category-pie");
    if (!bar || !pie) return;
    if (metricsBarChart) metricsBarChart.destroy();
    metricsBarChart = new Chart(bar, { type: "bar", data: { labels: ["Users", "Content", "Revenue (K)", "Views (K)"], datasets: [{ data: [users, content, monthlyRevenue / 1000, views / 1000], backgroundColor: "#6d70ff", borderRadius: 10 }] }, options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } } });
    const counts = categoryOptions.map((cat) => state.films.filter((x) => x.category === cat).length);
    if (categoryPieChart) categoryPieChart.destroy();
    categoryPieChart = new Chart(pie, { type: "doughnut", data: { labels: categoryOptions, datasets: [{ data: counts.some((x) => x > 0) ? counts : [1,1,1,1,1,1], backgroundColor: ["#7c7fff","#14b88f","#f4b233","#ef5350","#5c9cff","#b985ff"] }] }, options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: "bottom" } } } });
  }

  function fillCategoryFilters() { const html = `<option value="">All categories</option>` + categoryOptions.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join(""); ["analytics-film-category","content-filter-category"].forEach((id) => { const s = document.getElementById(id); if (s) s.innerHTML = html; }); }
  function fillFilmSelectors() { const html = state.films.map((f) => `<option value="${esc(f.id)}">${esc(f.title || f.id)}</option>`).join(""); ["thumbnail-film-id","video-film-id"].forEach((id) => { const s = document.getElementById(id); if (s) s.innerHTML = html; }); }
  function wireFilters() { ["analytics-film-search","analytics-film-category","users-search","users-filter-plan","content-search","content-filter-category","revenue-search","subscriptions-search","permissions-search","settings-search"].forEach((id) => { const el = document.getElementById(id); if (!el) return; el.addEventListener("input", rerenderByFilter); el.addEventListener("change", rerenderByFilter); }); }
  function rerenderByFilter() { renderLatestFilms(); renderUsers(); renderFilms(); renderRevenue(); renderSubscriptions(); renderPermissions(); renderSettings(); }
  function showSection(section) { document.querySelectorAll(".page-section").forEach((s) => s.classList.add("hidden")); document.getElementById(`section-${section}`)?.classList.remove("hidden"); document.querySelectorAll(".menu a[data-section]").forEach((a) => a.classList.remove("active")); document.querySelector(`.menu a[data-section="${section}"]`)?.classList.add("active"); }
  function bindPrint(buttonId, sectionId) { const b = document.getElementById(buttonId); if (!b) return; b.addEventListener("click", () => { document.querySelectorAll(".page-section").forEach((s) => s.classList.remove("print-active")); document.getElementById(sectionId)?.classList.add("print-active"); document.body.classList.add("print-single"); window.print(); document.body.classList.remove("print-single"); document.getElementById(sectionId)?.classList.remove("print-active"); }); }
  function setVideoProgress(p, show) { const wrap = document.getElementById("video-progress-wrap"), bar = document.getElementById("video-progress-bar"), txt = document.getElementById("video-progress-text"); if (!wrap || !bar || !txt) return; if (show) wrap.classList.remove("hidden"); else if (p >= 100 || p === 0) wrap.classList.add("hidden"); bar.style.width = `${Math.max(0, Math.min(100, p))}%`; txt.textContent = `${Math.round(p)}%`; }
  function sanitizePageStructure() {
    const bodyChildren = Array.from(document.body.children);
    let loginKept = false;
    let appKept = false;
    bodyChildren.forEach((el) => {
      if (el.tagName === "SCRIPT") return;
      if (el.id === "login-view" && !loginKept) { loginKept = true; return; }
      if (el.id === "app-view" && !appKept) { appKept = true; return; }
      if (el.id === "access-toast") return;
      el.remove();
    });
  }
  function ensureHelpAndSupportLayout() {
    const appView = document.getElementById("app-view");
    if (!appView) return;
    const menu = appView.querySelector(".menu");
    const main = appView.querySelector(".content-area");
    if (!menu || !main) return;

    // Move settings + permissions into HELP and add support.
    const permissionsLink = menu.querySelector('a[data-section="permissions"]');
    const settingsLink = menu.querySelector('a[data-section="settings"]');
    let helpGroup = menu.querySelector(".menu-help-group");
    if (!helpGroup) {
      helpGroup = document.createElement("div");
      helpGroup.className = "menu-help-group";
      helpGroup.innerHTML = `<p class="menu-help-title">HELP</p>`;
      menu.appendChild(helpGroup);
    }
    if (permissionsLink) helpGroup.appendChild(permissionsLink);
    if (settingsLink) helpGroup.appendChild(settingsLink);
    if (!menu.querySelector('a[data-section="support"]')) {
      const supportLink = document.createElement("a");
      supportLink.href = "#";
      supportLink.dataset.section = "support";
      supportLink.textContent = "Support";
      helpGroup.appendChild(supportLink);
      supportLink.addEventListener("click", async (e) => {
        e.preventDefault();
        showSection("support");
        renderSupport();
      });
    }

    // Upgrade settings area with admin-style controls.
    const settingsSection = document.getElementById("section-settings");
    if (settingsSection && !settingsSection.querySelector(".settings-admin-grid")) {
      const settingsPanel = document.createElement("section");
      settingsPanel.className = "card mt-14 settings-admin-grid";
      settingsPanel.innerHTML = `
        <h2>Admin Controls</h2>
        <div class="settings-cards">
          <button type="button" class="settings-tile">General Settings</button>
          <button type="button" class="settings-tile">Promotion Banners</button>
          <button type="button" class="settings-tile">Alert Notifications</button>
          <button type="button" class="settings-tile">Support Settings</button>
          <button type="button" class="settings-tile">Payment Settings</button>
          <button type="button" class="settings-tile">Map Settings</button>
        </div>
      `;
      settingsSection.appendChild(settingsPanel);
    }

    // Create support section if missing.
    if (!document.getElementById("section-support")) {
      const support = document.createElement("section");
      support.id = "section-support";
      support.className = "page-section hidden print-area";
      support.innerHTML = `
        <div class="page-head">
          <h1 class="page-title">Support</h1>
          <p class="page-desc muted">Admin profile, contacts, and AI assistant.</p>
          <div class="toolbar no-print"><button type="button" id="support-print" class="btn-secondary">Print</button></div>
        </div>
        <section class="card">
          <h2>Current Admin Profile</h2>
          <p><strong>Name:</strong> <span id="support-admin-name">-</span></p>
          <p><strong>Email:</strong> <span id="support-admin-email">-</span></p>
          <p><strong>Mobile:</strong> <span id="support-phone">-</span></p>
          <p><strong>Landline:</strong> <span id="support-landline">-</span></p>
        </section>
        <section class="card mt-14">
          <h2>AI Chatbot</h2>
          <div id="support-chat-log" class="support-chat-log"><p class="muted">AI Assistant: Hello! Ask me about admin settings, users, subscriptions, or support contacts.</p></div>
          <div class="support-chat-compose">
            <input id="support-chat-input" type="text" class="toolbar-input" placeholder="Type your support question...">
            <button type="button" id="support-chat-send">Send</button>
          </div>
        </section>
      `;
      main.appendChild(support);
    }

    wireSupportActions();
  }
  function appendSupportMessage(sender, message) {
    const log = document.getElementById("support-chat-log");
    if (!log) return;
    const p = document.createElement("p");
    p.innerHTML = `<strong>${esc(sender)}:</strong> ${esc(message)}`;
    log.appendChild(p);
    log.scrollTop = log.scrollHeight;
  }
  function inferSupportReply(message) {
    const q = message.toLowerCase();
    if (q.includes("settings")) return "Open HELP -> Settings to update app behavior and admin preferences.";
    if (q.includes("permissions")) return "Open HELP -> Permissions to review access by role and page.";
    if (q.includes("user")) return "Use Users page search/filter to find accounts quickly.";
    if (q.includes("revenue")) return "Revenue page shows live records from revenue_records with print support.";
    return "I can help with settings, permissions, users, subscriptions, content uploads, and contact info.";
  }
  function showGlobalError(msg) { const e = document.getElementById("global-error"); if (!e) return; e.textContent = msg; e.classList.remove("hidden"); }
  function text(id, value) { const e = document.getElementById(id); if (e) e.textContent = value; }
  function val(id) { const e = document.getElementById(id); return e ? (e.value || "") : ""; }
  function fmtDate(v) { if (!v) return "-"; const d = new Date(v); return Number.isNaN(d.getTime()) ? "-" : d.toLocaleString(); }
  function isThisMonth(v) { if (!v) return false; const d = new Date(v), n = new Date(); return d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth(); }
  function esc(v) { return String(v ?? "").replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m])); }
})();
    const loginForm = document.getElementById("login-form");
    if (loginForm) loginForm.addEventListener("submit", onLogin);

    const logoutBtn = document.getElementById("logout-btn");
    if (logoutBtn) {
      logoutBtn.addEventListener("click", async (e) => {
        e.preventDefault();
        await supabase.auth.signOut();
        window.location.reload();
      });
    }

    document.querySelectorAll(".menu a[data-section]").forEach((link) => {
      link.addEventListener("click", async (e) => {
        e.preventDefault();
        const section = link.dataset.section;
        showSection(section);
        await loadSection(section);
      });
    });

    bindPrint("analytics-print", "section-analytics");
    bindPrint("users-print", "section-users");
    bindPrint("content-print", "section-content");
    bindPrint("revenue-print", "section-revenue");
    bindPrint("subscriptions-print", "section-subscriptions");
    bindPrint("permissions-print", "section-permissions");
    bindPrint("settings-print", "section-settings");

    wireFilters();
    wireContentForms();
    wireSettingsForm();
  }

  async function onLogin(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const errorEl = document.getElementById("login-error");
    errorEl.classList.add("hidden");

    const email = (form.email.value || "").trim().toLowerCase();
    const password = form.password.value || "";
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error || !data.user) throw error || new Error("Invalid credentials");
      currentUser = data.user;
      setAuthMode(true);
      hydrateUserChip();
      await refreshAllData();
      showSection("analytics");
    } catch (err) {
      errorEl.textContent = err.message || "Sign in failed";
      errorEl.classList.remove("hidden");
    }
  }

  function setAuthMode(isAuthed) {
    const loginView = document.getElementById("login-view");
    const appView = document.getElementById("app-view");
    if (!loginView || !appView) return;
    if (isAuthed) {
      document.body.classList.remove("auth-only");
      loginView.classList.add("hidden");
      appView.classList.remove("hidden");
    } else {
      document.body.classList.add("auth-only");
      loginView.classList.remove("hidden");
      appView.classList.add("hidden");
    }
  }

  function hydrateUserChip() {
    const email = currentUser?.email || "";
    const name = currentUser?.user_metadata?.full_name || currentUser?.user_metadata?.name || email;
    const chip = (name || email || "Admin").split(" ")[0];

    text("topbar-display-name", name || "Admin User");
    text("topbar-email", email);
    text("user-chip", chip);
  }

  async function refreshAllData() {
    await Promise.all([
      fetchUsers(),
      fetchFilms(),
      fetchRevenue(),
      fetchSubscriptions(),
      fetchPermissions(),
      fetchSettings()
    ]);
    renderAnalytics();
    renderUsers();
    renderFilms();
    renderRevenue();
    renderSubscriptions();
    renderPermissions();
    renderSettings();
    fillCategoryFilters();
    fillFilmSelectors();
  }

  function wireContentForms() {
    const createForm = document.getElementById("film-create-form");
    const thumbForm = document.getElementById("thumbnail-upload-form");
    const videoForm = document.getElementById("video-upload-form");
    const thumbInput = thumbForm?.querySelector('input[name="thumbnail"]');

    if (createForm) createForm.addEventListener("submit", onCreateFilm);
    if (thumbForm) thumbForm.addEventListener("submit", onUploadThumbnail);
    if (videoForm) videoForm.addEventListener("submit", onUploadVideo);
    if (thumbInput) thumbInput.addEventListener("change", onPreviewThumbnail);
  }

  function wireSettingsForm() {
    const form = document.getElementById("settings-add-form");
    if (form) form.addEventListener("submit", onUpsertSetting);
  }

  async function loadSection(section) {
    if (section === "analytics") renderAnalytics();
    if (section === "users") renderUsers();
    if (section === "content") renderFilms();
    if (section === "revenue") renderRevenue();
    if (section === "subscriptions") renderSubscriptions();
    if (section === "permissions") renderPermissions();
    if (section === "settings") renderSettings();
  }

  async function fetchUsers() {
    state.users = [];
    try {
      const table = tables.userProfiles || "user_profiles";
      const { data, error } = await supabase
        .from(table)
        .select("user_id,email,plan,created_at,updated_at")
        .order("created_at", { ascending: false })
        .limit(2000);
      if (error) throw error;
      state.users = data || [];
    } catch (_err) {
      // fallback for older schema
      try {
        const { data } = await supabase
          .from(tables.profiles || "profiles")
          .select("id,email,created_at")
          .order("created_at", { ascending: false })
          .limit(2000);
        state.users = (data || []).map((x) => ({
          user_id: x.id,
          email: x.email,
          plan: "",
          created_at: x.created_at,
          updated_at: x.created_at
        }));
      } catch (e2) {
        console.error(e2);
      }
    }
  }

  async function fetchFilms() {
    state.films = [];
    try {
      const { data, error } = await supabase
        .from(tables.films || "films")
        .select("id,title,category,poster_url,video_url,total_views,created_at")
        .order("created_at", { ascending: false })
        .limit(2000);
      if (error) throw error;
      state.films = data || [];
    } catch (_err) {
      const { data } = await supabase
        .from(tables.films || "films")
        .select("id,title,category,poster_url,video_url,created_at")
        .order("created_at", { ascending: false })
        .limit(2000);
      state.films = (data || []).map((x) => ({ ...x, total_views: 0 }));
    }
  }

  async function fetchRevenue() {
    state.revenue = [];
    try {
      const { data, error } = await supabase
        .from(tables.revenue || "revenue_records")
        .select("id,user_id,amount,status,created_at")
        .order("created_at", { ascending: false })
        .limit(2000);
      if (error) throw error;
      state.revenue = data || [];
    } catch (err) {
      console.error(err);
    }
  }

  async function fetchSubscriptions() {
    state.subscriptions = [];
    try {
      const { data, error } = await supabase
        .from(tables.subscriptions || "subscriptions")
        .select("id,user_id,plan,status,start_date,end_date")
        .order("start_date", { ascending: false })
        .limit(2000);
      if (error) throw error;
      state.subscriptions = data || [];
    } catch (err) {
      console.error(err);
    }
  }

  async function fetchPermissions() {
    state.permissions = [];
    try {
      const { data, error } = await supabase
        .from(tables.permissions || "admin_permissions")
        .select("id,role,page,can_view,can_edit,created_at")
        .order("created_at", { ascending: false })
        .limit(2000);
      if (error) throw error;
      state.permissions = data || [];
    } catch (err) {
      console.error(err);
    }
  }

  async function fetchSettings() {
    state.settings = [];
    try {
      const { data, error } = await supabase
        .from(tables.settings || "app_settings")
        .select("setting_key,setting_value")
        .order("setting_key", { ascending: true });
      if (error) throw error;
      state.settings = data || [];
    } catch (err) {
      console.error(err);
    }
  }

  async function onCreateFilm(e) {
    e.preventDefault();
    const form = e.currentTarget;
    text("film-status", "Creating film...");
    try {
      const payload = {
        title: form.title.value.trim(),
        description: (form.description.value || "").trim(),
        category: form.category.value
      };
      const { error } = await supabase.from(tables.films || "films").insert(payload);
      if (error) throw error;
      form.reset();
      text("film-status", "Film created.");
      await fetchFilms();
      renderFilms();
      renderAnalytics();
      fillFilmSelectors();
    } catch (err) {
      text("film-status", "Create failed: " + (err.message || String(err)));
    }
  }

  async function onUploadThumbnail(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const file = form.thumbnail.files?.[0];
    const filmId = form.film_id.value;
    if (!file || !filmId) return;
    text("thumbnail-status", "Uploading thumbnail...");
    try {
      const ext = file.name.split(".").pop() || "jpg";
      const path = `${filmId}/${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage.from(cfg.storage.thumbnailsBucket).upload(path, file, { upsert: true });
      if (upErr) throw upErr;
      const { data: pub } = supabase.storage.from(cfg.storage.thumbnailsBucket).getPublicUrl(path);
      const { error: dbErr } = await supabase.from(tables.films || "films").update({ poster_url: pub.publicUrl }).eq("id", filmId);
      if (dbErr) throw dbErr;
      text("thumbnail-status", "Thumbnail uploaded.");
      await fetchFilms();
      renderFilms();
      renderAnalytics();
    } catch (err) {
      text("thumbnail-status", "Thumbnail upload failed: " + (err.message || String(err)));
    }
  }

  async function onUploadVideo(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const file = form.video.files?.[0];
    const filmId = form.film_id.value;
    if (!file || !filmId) return;
    text("video-status", "Uploading video...");
    setVideoProgress(0, true);
    try {
      const ext = file.name.split(".").pop() || "mp4";
      const path = `${filmId}/${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage.from(cfg.storage.videosBucket).upload(path, file, { upsert: true });
      if (upErr) throw upErr;
      const { data: pub } = supabase.storage.from(cfg.storage.videosBucket).getPublicUrl(path);
      const { error: dbErr } = await supabase.from(tables.films || "films").update({ video_url: pub.publicUrl }).eq("id", filmId);
      if (dbErr) throw dbErr;
      setVideoProgress(100, false);
      text("video-status", "Video uploaded.");
      await fetchFilms();
      renderFilms();
      renderAnalytics();
    } catch (err) {
      setVideoProgress(0, false);
      text("video-status", "Video upload failed: " + (err.message || String(err)));
    }
  }

  function onPreviewThumbnail(e) {
    const file = e.target.files?.[0];
    const img = document.getElementById("thumbnail-preview");
    if (!img || !file) return;
    img.src = URL.createObjectURL(file);
    img.classList.remove("hidden");
  }

  async function onUpsertSetting(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const key = (form.setting_key.value || "").trim();
    const value = (form.setting_value.value || "").trim();
    if (!key) return;
    text("settings-form-status", "Saving...");
    try {
      const { error } = await supabase
        .from(tables.settings || "app_settings")
        .upsert({ setting_key: key, setting_value: value }, { onConflict: "setting_key" });
      if (error) throw error;
      text("settings-form-status", "Saved.");
      form.reset();
      await fetchSettings();
      renderSettings();
    } catch (err) {
      text("settings-form-status", "Save failed: " + (err.message || String(err)));
    }
  }

  function renderAnalytics() {
    const users = state.users.length;
    const content = state.films.length;
    const monthlyRevenue = state.revenue
      .filter((x) => isThisMonth(x.created_at))
      .reduce((sum, x) => sum + Number(x.amount || 0), 0);
    const views = state.films.reduce((sum, x) => sum + Number(x.total_views || 0), 0);

    text("metric-users", users.toLocaleString());
    text("metric-content", content.toLocaleString());
    text("metric-revenue", "$" + monthlyRevenue.toLocaleString(undefined, { maximumFractionDigits: 2 }));
    text("metric-views", views.toLocaleString());

    renderLatestFilms();
    renderCharts({ users, content, monthlyRevenue, views });
  }

  function renderLatestFilms() {
    const body = document.getElementById("latest-films-body");
    if (!body) return;
    const query = val("analytics-film-search").toLowerCase();
    const category = val("analytics-film-category");
    const rows = state.films
      .filter((x) => (!query || String(x.title || "").toLowerCase().includes(query)))
      .filter((x) => (!category || String(x.category || "") === category))
      .slice(0, 20)
      .map((x) => `<tr><td>${esc(x.title)}</td><td>${esc(x.category)}</td><td>${num(x.total_views)}</td><td>${fmtDate(x.created_at)}</td></tr>`)
      .join("");
    body.innerHTML = rows || `<tr><td colspan="4" class="muted">No films found.</td></tr>`;
  }

  function renderUsers() {
    const body = document.getElementById("users-body");
    if (!body) return;
    const q = val("users-search").toLowerCase();
    const plan = val("users-filter-plan");
    const rows = state.users
      .filter((x) => {
        const uid = String(x.user_id || x.id || "").toLowerCase();
        const em = String(x.email || "").toLowerCase();
        return !q || uid.includes(q) || em.includes(q);
      })
      .filter((x) => !plan || String(x.plan || "") === plan)
      .map((x) => `<tr><td class="mono">${esc(x.user_id || x.id)}</td><td>${esc(x.email)}</td><td>${esc(x.plan || "-")}</td><td>${fmtDate(x.created_at)}</td><td>${fmtDate(x.updated_at)}</td></tr>`)
      .join("");
    body.innerHTML = rows || `<tr><td colspan="5" class="muted">No users found.</td></tr>`;

    const plans = Array.from(new Set(state.users.map((x) => String(x.plan || "")).filter(Boolean)));
    const sel = document.getElementById("users-filter-plan");
    if (sel && sel.options.length <= 1) {
      sel.innerHTML = `<option value="">All plans</option>` + plans.map((p) => `<option value="${esc(p)}">${esc(p)}</option>`).join("");
    }
  }

  function renderFilms() {
    const body = document.getElementById("films-body");
    if (!body) return;
    const q = val("content-search").toLowerCase();
    const cat = val("content-filter-category");
    const rows = state.films
      .filter((x) => {
        const title = String(x.title || "").toLowerCase();
        const c = String(x.category || "").toLowerCase();
        return !q || title.includes(q) || c.includes(q);
      })
      .filter((x) => !cat || String(x.category || "") === cat)
      .map((x) => {
        const hasPoster = !!x.poster_url;
        const hasVideo = !!x.video_url;
        const media = hasPoster && hasVideo ? `<span class="badge badge-ok">Complete</span>` : `<span class="badge badge-warn">Missing media</span>`;
        return `<tr><td>${esc(x.title)}</td><td>${esc(x.category)}</td><td>${hasPoster ? "Yes" : "No"}</td><td>${hasVideo ? "Yes" : "No"}</td><td>${media}</td></tr>`;
      })
      .join("");
    body.innerHTML = rows || `<tr><td colspan="5" class="muted">No films found.</td></tr>`;
  }

  function renderRevenue() {
    const body = document.getElementById("revenue-body");
    if (!body) return;
    const q = val("revenue-search").toLowerCase();
    const rows = state.revenue
      .filter((x) => {
        const hay = `${x.id || ""} ${x.user_id || ""} ${x.status || ""}`.toLowerCase();
        return !q || hay.includes(q);
      })
      .map((x) => `<tr><td class="mono">${esc(x.id)}</td><td class="mono">${esc(x.user_id || "-")}</td><td>$${Number(x.amount || 0).toLocaleString()}</td><td>${esc(x.status || "-")}</td><td>${fmtDate(x.created_at)}</td></tr>`)
      .join("");
    body.innerHTML = rows || `<tr><td colspan="5" class="muted">No revenue records found.</td></tr>`;
  }

  function renderSubscriptions() {
    const body = document.getElementById("subscriptions-body");
    if (!body) return;
    const q = val("subscriptions-search").toLowerCase();
    const rows = state.subscriptions
      .filter((x) => {
        const hay = `${x.id || ""} ${x.user_id || ""} ${x.plan || ""} ${x.status || ""}`.toLowerCase();
        return !q || hay.includes(q);
      })
      .map((x) => `<tr><td class="mono">${esc(x.id)}</td><td class="mono">${esc(x.user_id || "-")}</td><td>${esc(x.plan || "-")}</td><td>${esc(x.status || "-")}</td><td>${fmtDate(x.start_date)}</td><td>${fmtDate(x.end_date)}</td></tr>`)
      .join("");
    body.innerHTML = rows || `<tr><td colspan="6" class="muted">No subscriptions found.</td></tr>`;
  }

  function renderPermissions() {
    const body = document.getElementById("permissions-body");
    if (!body) return;
    const q = val("permissions-search").toLowerCase();
    const rows = state.permissions
      .filter((x) => {
        const hay = `${x.role || ""} ${x.page || ""}`.toLowerCase();
        return !q || hay.includes(q);
      })
      .map((x) => `<tr><td>${esc(x.role || "-")}</td><td>${esc(x.page || "-")}</td><td>${x.can_view ? "Yes" : "No"}</td><td>${x.can_edit ? "Yes" : "No"}</td></tr>`)
      .join("");
    body.innerHTML = rows || `<tr><td colspan="4" class="muted">No permissions found.</td></tr>`;
  }

  function renderSettings() {
    const body = document.getElementById("settings-body");
    if (!body) return;
    const q = val("settings-search").toLowerCase();
    const rows = state.settings
      .filter((x) => {
        const key = String(x.setting_key || "").toLowerCase();
        return !q || key.includes(q);
      })
      .map((x) => `<tr><td>${esc(x.setting_key)}</td><td>${esc(String(x.setting_value ?? ""))}</td></tr>`)
      .join("");
    body.innerHTML = rows || `<tr><td colspan="2" class="muted">No settings found.</td></tr>`;
    renderSettingsChart();
  }

  function renderSettingsChart() {
    const canvas = document.getElementById("settings-chart-canvas");
    if (!canvas || !window.Chart) return;
    const total = state.settings.length;
    const filled = state.settings.filter((x) => String(x.setting_value || "").trim().length > 0).length;
    const empty = total - filled;
    const data = [total, filled, empty];
    if (settingsChart) settingsChart.destroy();
    settingsChart = new Chart(canvas, {
      type: "bar",
      data: {
        labels: ["Total", "With Value", "Empty"],
        datasets: [{ data, backgroundColor: ["#7c7fff", "#10b981", "#f59e0b"] }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          y: { beginAtZero: true, ticks: { color: "#cbd5e1" }, grid: { color: "rgba(203, 213, 225, 0.12)" } },
          x: { ticks: { color: "#cbd5e1" }, grid: { display: false } }
        }
      }
    });
  }

  function renderCharts({ users, content, monthlyRevenue, views }) {
    const barCanvas = document.getElementById("chart-metrics-bar");
    const pieCanvas = document.getElementById("chart-category-pie");
    if (!barCanvas || !pieCanvas || !window.Chart) return;

    const barData = [users, content, monthlyRevenue / 1000, views / 1000];
    if (metricsBarChart) metricsBarChart.destroy();
    metricsBarChart = new Chart(barCanvas, {
      type: "bar",
      data: {
        labels: ["Users", "Content", "Revenue (K)", "Views (K)"],
        datasets: [{ data: barData, backgroundColor: "#6d70ff", borderRadius: 10 }]
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } }
    });

    const categoryCounts = categoryOptions.map((cat) => state.films.filter((x) => x.category === cat).length);
    const pieData = categoryCounts.some((x) => x > 0) ? categoryCounts : [1, 1, 1, 1, 1, 1];
    if (categoryPieChart) categoryPieChart.destroy();
    categoryPieChart = new Chart(pieCanvas, {
      type: "doughnut",
      data: {
        labels: categoryOptions,
        datasets: [{
          data: pieData,
          backgroundColor: ["#7c7fff", "#14b88f", "#f4b233", "#ef5350", "#5c9cff", "#b985ff"]
        }]
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: "bottom" } } }
    });
  }

  function fillCategoryFilters() {
    const html = `<option value="">All categories</option>` + categoryOptions.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join("");
    ["analytics-film-category", "content-filter-category"].forEach((id) => {
      const sel = document.getElementById(id);
      if (sel) sel.innerHTML = html;
    });
  }

  function fillFilmSelectors() {
    const html = state.films
      .map((f) => `<option value="${esc(f.id)}">${esc(f.title || f.id)}</option>`)
      .join("");
    ["thumbnail-film-id", "video-film-id"].forEach((id) => {
      const sel = document.getElementById(id);
      if (sel) sel.innerHTML = html;
    });
  }

  function wireFilters() {
    const ids = [
      "analytics-film-search", "analytics-film-category",
      "users-search", "users-filter-plan",
      "content-search", "content-filter-category",
      "revenue-search", "subscriptions-search", "permissions-search", "settings-search"
    ];
    ids.forEach((id) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener("input", rerenderByFilter);
      el.addEventListener("change", rerenderByFilter);
    });
  }

  function wireSettingsControls() {
    const pleaseBtn = document.getElementById("settings-pleaseee-btn");
    if (pleaseBtn) {
      pleaseBtn.addEventListener("click", () => {
        alert("Pleaseee clicked! Settings are aligned and the graph is ready.");
      });
    }
  }

  function rerenderByFilter() {
    renderLatestFilms();
    renderUsers();
    renderFilms();
    renderRevenue();
    renderSubscriptions();
    renderPermissions();
    renderSettings();
  }

  function showSection(section) {
    document.querySelectorAll(".page-section").forEach((s) => s.classList.add("hidden"));
    const target = document.getElementById(`section-${section}`);
    if (target) target.classList.remove("hidden");
    document.querySelectorAll(".menu a[data-section]").forEach((a) => a.classList.remove("active"));
    const active = document.querySelector(`.menu a[data-section="${section}"]`);
    if (active) active.classList.add("active");
  }

  function bindPrint(buttonId, sectionId) {
    const btn = document.getElementById(buttonId);
    if (!btn) return;
    btn.addEventListener("click", () => {
      document.querySelectorAll(".page-section").forEach((s) => s.classList.remove("print-active"));
      const section = document.getElementById(sectionId);
      if (section) section.classList.add("print-active");
      document.body.classList.add("print-single");
      window.print();
      document.body.classList.remove("print-single");
      if (section) section.classList.remove("print-active");
    });
  }

  function setVideoProgress(percent, show) {
    const wrap = document.getElementById("video-progress-wrap");
    const bar = document.getElementById("video-progress-bar");
    const textEl = document.getElementById("video-progress-text");
    if (!wrap || !bar || !textEl) return;
    if (show) wrap.classList.remove("hidden");
    else if (percent >= 100 || percent === 0) wrap.classList.add("hidden");
    bar.style.width = `${Math.max(0, Math.min(100, percent))}%`;
    textEl.textContent = `${Math.round(percent)}%`;
  }

  function showGlobalError(msg) {
    const el = document.getElementById("global-error");
    if (!el) return;
    el.textContent = msg;
    el.classList.remove("hidden");
  }

  function text(id, value) {
    const el = document.getElementById(id);
    if (el) el.textContent = value;
  }
  function val(id) {
    const el = document.getElementById(id);
    return el ? (el.value || "") : "";
  }
  function fmtDate(v) {
    if (!v) return "-";
    const d = new Date(v);
    if (Number.isNaN(d.getTime())) return "-";
    return d.toLocaleString();
  }
  function num(v) {
    return Number(v || 0).toLocaleString();
  }
  function isThisMonth(v) {
    if (!v) return false;
    const d = new Date(v);
    const now = new Date();
    return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
  }
  function esc(v) {
    return String(v ?? "").replace(/[&<>"']/g, (m) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[m]));
  }
})();
/**
 * U-FILMS Admin Dashboard - Main Application
 * Handles dashboard logic, data management, and UI interactions
 */

let supabaseClient = null;
let currentUser = null;
let currentSection = 'analytics';

// Configuration
const CATEGORY_OPTIONS = ['Awarded film', 'Paintings', 'Movie', 'Series', 'Documentary', 'Other'];

// Dashboard data cache
let cachedData = {
  users: [],
  films: [],
  revenue: [],
  subscriptions: [],
  permissions: []
};

// Initialize on DOM load
if (typeof window !== 'undefined') {
  window.addEventListener('DOMContentLoaded', (event) => {
    if (window.__UFILMS_APP_BOOTED__) return;
    initApp();
  });
}

async function initApp() {
  dedupeCorruptedDom();

  // Initialize Supabase
  const cfg = window.APP_CONFIG;
  if (!cfg || !cfg.supabaseUrl || !cfg.supabaseAnonKey || cfg.supabaseAnonKey.includes('REPLACE')) {
    console.error('Invalid Supabase configuration');
    if (typeof showGlobalError === 'function') {
      showGlobalError('Supabase config missing or invalid. Copy static/config.example.js to static/config.js and update the keys.');
    }
    return;
  }

  supabaseClient = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);

  // Check authentication
  const { data: { session } } = await supabaseClient.auth.getSession();
  
  if (!session) {
    // Show login view
    document.body.classList.add('auth-only');
    document.getElementById('login-view').classList.remove('hidden');
    document.getElementById('app-view').classList.add('hidden');
    setupLoginForm();
  } else {
    // Show app view
    document.body.classList.remove('auth-only');
    currentUser = session.user;
    document.getElementById('login-view').classList.add('hidden');
    document.getElementById('app-view').classList.remove('hidden');
    loadUserData();
    setupAppEvents();
    loadDashboardData();
  }
}

function dedupeCorruptedDom() {
  const criticalIds = ['login-view', 'app-view', 'login-form'];
  criticalIds.forEach((id) => {
    const matches = document.querySelectorAll(`#${id}`);
    matches.forEach((node, idx) => {
      if (idx === 0) return;
      const removable = node.closest('section') || node;
      removable.remove();
    });
  });
}

/**
 * Setup login form
 */
function setupLoginForm() {
  const form = document.getElementById('login-form');
  if (form) {
    form.addEventListener('submit', handleLogin);
  }

  const googleBtn = document.getElementById('login-google-btn');
  if (googleBtn && window.UFilmsOAuth) {
    googleBtn.addEventListener('click', async () => {
      const errorEl = document.getElementById('login-error');
      if (errorEl) {
        errorEl.classList.add('hidden');
        errorEl.textContent = '';
      }

      googleBtn.disabled = true;
      try {
        await window.UFilmsOAuth.signInWithGoogle(supabaseClient);
      } catch (err) {
        if (errorEl) {
          errorEl.textContent = err?.message || 'Google sign-in failed.';
          errorEl.classList.remove('hidden');
        }
        console.error('Google login error:', err);
      } finally {
        googleBtn.disabled = false;
      }
    });
  }
}

/**
 * Handle login
 */
async function handleLogin(e) {
  e.preventDefault();

  const email = document.getElementById('email').value.trim().toLowerCase();
  const password = document.getElementById('password').value;
  const errorEl = document.getElementById('login-error');

  errorEl.classList.add('hidden');

  try {
    const { data, error } = await supabaseClient.auth.signInWithPassword({
      email,
      password
    });

    if (error || !data.user) {
      throw error || new Error('Invalid credentials');
    }

    currentUser = data.user;
    document.getElementById('login-view').classList.add('hidden');
    document.getElementById('app-view').classList.remove('hidden');
    loadUserData();
    setupAppEvents();
    loadDashboardData();
  } catch (err) {
    errorEl.textContent = err.message || 'Login failed';
    errorEl.classList.remove('hidden');
  }
}

/**
 * Load user data into UI
 */
function loadUserData() {
  if (!currentUser) return;

  const metadata = currentUser.user_metadata || {};
  const name = metadata.name || currentUser.email;
  const chip = name.split(' ')[0];

  document.getElementById('topbar-display-name').textContent = name;
  document.getElementById('topbar-email').textContent = currentUser.email;
  document.getElementById('user-chip').textContent = chip;
}

/**
 * Setup app event listeners
 */
function setupAppEvents() {
  // Menu navigation
  document.querySelectorAll('.menu a[data-section]').forEach(link => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      navigateToSection(link.dataset.section);
    });
  });

  // Logout
  document.getElementById('logout-btn').addEventListener('click', async (e) => {
    e.preventDefault();
    if (supabaseClient) {
      await supabaseClient.auth.signOut();
    }
    window.location.reload();
  });

  // Search and filters
  setupSearchAndFilters();

  // Print buttons
  setupPrintButtons();
}

/**
 * Navigate to section
 */
function navigateToSection(section) {
  const sectionMap = {
    'analytics': 'analytics',
    'users': 'users',
    'content': 'content-mgmt',
    'content-mgmt': 'content-mgmt',
    'monetization': 'monetization',
    'video-list': 'video-list',
    'comments': 'comments',
    'settings': 'settings',
    'support': 'support'
  };
  const resolvedSection = sectionMap[section] || section;
  currentSection = resolvedSection;

  // Update active menu
  document.querySelectorAll('.menu a').forEach(a => a.classList.remove('active'));
  const activeLink = document.querySelector(`[data-section="${section}"]`) || document.querySelector(`[data-section="${resolvedSection}"]`);
  if (activeLink) activeLink.classList.add('active');

  // Hide all sections
  document.querySelectorAll('.page-section').forEach(s => s.classList.add('hidden'));

  // Show selected section
  const sectionEl = document.getElementById(`section-${resolvedSection}`);
  if (sectionEl) {
    sectionEl.classList.remove('hidden');
  }

  // Load section-specific data
  switch (resolvedSection) {
    case 'analytics':
      loadAnalyticsData();
      break;
    case 'users':
      loadUsersData();
      break;
    case 'content-mgmt':
    case 'video-list':
      loadContentData();
      break;
    case 'monetization':
      loadRevenueData();
      break;
    default:
      break;
  }
}

/**
 * Setup search and filters
 */
function setupSearchAndFilters() {
  const searchInputs = document.querySelectorAll('.toolbar-input[id$="-search"]');
  searchInputs.forEach(input => {
    input.addEventListener('input', () => {
      const section = input.id.match(/^(\w+)-/)[1];
      filterSectionData(section);
    });
  });

  const selects = document.querySelectorAll('.toolbar-select');
  selects.forEach(select => {
    select.addEventListener('change', () => {
      const section = select.id.match(/^(\w+)-/)[1];
      if (section) {
        fillCategorySelects();
        filterSectionData(section);
      }
    });
  });
}

/**
 * Setup print buttons
 */
function setupPrintButtons() {
  document.querySelectorAll('[id$="-print"]').forEach(btn => {
    btn.addEventListener('click', () => {
      const section = btn.id.match(/^(\w+)-/)[1];
      printSection(section);
    });
  });
}

/**
 * Load dashboard data
 */
async function loadDashboardData() {
  try {
    // Load initial analytics
    await loadAnalyticsData();
    fillCategorySelects();
  } catch (err) {
    console.error('Error loading dashboard data:', err);
    showGlobalError('Failed to load dashboard data');
  }
}

/**
 * Load analytics data
 */
async function loadAnalyticsData() {
  try {
    // Mock data - replace with actual Supabase queries
    const stats = {
      totalUsers: 1234,
      totalContent: 56,
      monthlyRevenue: 15750,
      totalViews: 98765
    };

    document.getElementById('metric-users').textContent = stats.totalUsers.toLocaleString();
    document.getElementById('metric-content').textContent = stats.totalContent;
    document.getElementById('metric-revenue').textContent = `$${stats.monthlyRevenue.toLocaleString()}`;
    document.getElementById('metric-views').textContent = stats.totalViews.toLocaleString();

    renderCharts();
  } catch (err) {
    console.error('Error loading analytics:', err);
  }
}

/**
 * Render charts
 */
function renderCharts() {
  // Metrics bar chart
  const barCtx = document.getElementById('chart-metrics-bar');
  if (barCtx && !window.chartMetricsBar) {
    window.chartMetricsBar = new Chart(barCtx, {
      type: 'bar',
      data: {
        labels: ['Users', 'Content', 'Revenue (K)', 'Views (K)'],
        datasets: [{
          label: 'Metrics',
          data: [1.2, 56, 15.7, 98.7],
          backgroundColor: '#6366f1',
          borderRadius: 8
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          y: { beginAtZero: true, grid: { color: 'rgba(255,255,255,0.1)' } },
          x: { grid: { display: false } }
        }
      }
    });
  }

  // Category pie chart
  const pieCtx = document.getElementById('chart-category-pie');
  if (pieCtx && !window.chartCategoryPie) {
    window.chartCategoryPie = new Chart(pieCtx, {
      type: 'doughnut',
      data: {
        labels: CATEGORY_OPTIONS,
        datasets: [{
          data: [15, 12, 8, 20, 10, 5],
          backgroundColor: ['#6366f1', '#10b981', '#f59e0b', '#ef4444', '#3b82f6', '#8b5cf6']
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { position: 'bottom' } }
      }
    });
  }
}

/**
 * Load users data
 */
async function loadUsersData() {
  try {
    // Mock data
    const rows = `
      <tr><td>John Smith</td><td>john@example.com</td><td>Premium</td><td><span style="color: var(--secondary);">Active</span></td><td>2024-01-15</td></tr>
      <tr><td>Jane Doe</td><td>jane@example.com</td><td>Free</td><td><span style="color: var(--warning);">Pending</span></td><td>2024-02-20</td></tr>
    `;
    document.getElementById('users-table').innerHTML = rows;
  } catch (err) {
    console.error('Error loading users:', err);
  }
}

/**
 * Load content data
 */
async function loadContentData() {
  try {
    // Mock data
    const rows = `
      <tr><td>Amazing Documentary</td><td>Documentary</td><td><span style="color: var(--secondary);">Published</span></td><td>15,234</td><td>2024-01-20</td></tr>
      <tr><td>Film Collection</td><td>Movie</td><td><span style="color: var(--warning);">Draft</span></td><td>2,102</td><td>2024-02-01</td></tr>
    `;
    document.getElementById('content-table').innerHTML = rows;
  } catch (err) {
    console.error('Error loading content:', err);
  }
}

/**
 * Load revenue data
 */
async function loadRevenueData() {
  try {
    document.getElementById('revenue-total').textContent = '$48,750';
    document.getElementById('revenue-month').textContent = '$15,750';
    document.getElementById('revenue-count').textContent = '234';
    document.getElementById('revenue-avg').textContent = '$67.50';

    const rows = `
      <tr><td>John Smith</td><td>$99.99</td><td>Subscription</td><td>2024-02-15</td></tr>
      <tr><td>Jane Doe</td><td>$49.99</td><td>One-time</td><td>2024-02-14</td></tr>
    `;
    document.getElementById('revenue-table').innerHTML = rows;
  } catch (err) {
    console.error('Error loading revenue:', err);
  }
}

/**
 * Load subscriptions data
 */
async function loadSubscriptionsData() {
  try {
    const rows = `
      <tr><td>John Smith</td><td>Premium</td><td><span style="color: var(--secondary);">Active</span></td><td>2024-01-15</td><td>2024-04-15</td></tr>
      <tr><td>Jane Doe</td><td>Free</td><td><span style="color: var(--gray-400);">Inactive</span></td><td>2023-12-01</td><td>N/A</td></tr>
    `;
    document.getElementById('subscriptions-table').innerHTML = rows;
  } catch (err) {
    console.error('Error loading subscriptions:', err);
  }
}

/**
 * Load permissions data
 */
async function loadPermissionsData() {
  try {
    const rows = `
      <tr><td>John Smith</td><td>Head</td><td>All permissions</td><td>2024-01-15</td></tr>
      <tr><td>Jane Doe</td><td>Developer</td><td>Content management</td><td>2024-02-01</td></tr>
    `;
    document.getElementById('permissions-table').innerHTML = rows;
  } catch (err) {
    console.error('Error loading permissions:', err);
  }
}

/**
 * Fill category select dropdowns
 */
function fillCategorySelects() {
  const selects = document.querySelectorAll('[id$="-category"]');
  const options = `<option value="">All Categories</option>` +
    CATEGORY_OPTIONS.map(c => `<option value="${c}">${c}</option>`).join('');
  
  selects.forEach(select => {
    select.innerHTML = options;
  });
}

/**
 * Filter section data
 */
function filterSectionData(section) {
  // Implement filtering logic based on search and filters
  console.log(`Filtering ${section} data`);
}

/**
 * Print section
 */
function printSection(section) {
  document.body.classList.add('print-mode');
  window.print();
  document.body.classList.remove('print-mode');
}

/**
 * Show global error
 */
function showGlobalError(message) {
  const errorEl = document.getElementById('global-error');
  errorEl.textContent = message;
  errorEl.classList.remove('hidden');
}
