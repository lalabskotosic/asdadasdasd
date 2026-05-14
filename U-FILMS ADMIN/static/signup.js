(function () {
  const cfg = window.APP_CONFIG;
  const statusEl = document.getElementById("signup-status");
  const form = document.getElementById("signup-form");
  const googleBtn = document.getElementById("signup-google-btn");
  const roleSelect = document.getElementById("member_role");

  if (!statusEl || !form) return;

  if (!cfg || !cfg.supabaseUrl || !cfg.supabaseAnonKey || cfg.supabaseAnonKey.includes("REPLACE")) {
    statusEl.classList.remove("hidden");
    statusEl.classList.add("status-error");
    statusEl.textContent = "Set Supabase credentials in static/config.js first.";
    return;
  }

  const supabase = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);

  function showStatus(msg, isError) {
    statusEl.classList.remove("hidden", "status-error", "status-success");
    statusEl.classList.add(isError ? "status-error" : "status-success");
    statusEl.textContent = msg;
  }

  if (googleBtn && window.UFilmsOAuth) {
    googleBtn.addEventListener("click", async () => {
      const memberRole = roleSelect?.value;
      if (!memberRole) {
        showStatus("Choose a role before continuing with Google.", true);
        return;
      }
      sessionStorage.setItem("ufilms_oauth_role", memberRole);
      statusEl.classList.remove("hidden");
      statusEl.textContent = "Redirecting to Google…";
      try {
        await window.UFilmsOAuth.signInWithGoogle(supabase);
      } catch (err) {
        sessionStorage.removeItem("ufilms_oauth_role");
        showStatus(err.message || "Google sign-up failed.", true);
      }
    });
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fullName = form.full_name.value.trim();
    const email = form.email.value.trim().toLowerCase();
    const password = form.password.value;
    const memberRole = form.member_role.value;
    if (!memberRole) {
      showStatus("Select a member role.", true);
      return;
    }

    const roleCacheKey = `pending_member_role:${email}`;
    localStorage.setItem(roleCacheKey, memberRole);

    statusEl.classList.remove("hidden");
    statusEl.textContent = "Creating account…";

    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            full_name: fullName,
            member_role: memberRole,
          },
        },
      });

      if (error) throw error;
      if (!data.user) throw new Error("Could not create user.");

      if (!data.session) {
        statusEl.classList.remove("status-error");
        statusEl.classList.add("status-success");
        statusEl.innerHTML =
          "Account created. Check your email for confirmation before signing in. " +
          "If no email arrives, configure SMTP in Supabase or disable email confirmation under Authentication.";
      } else {
        showStatus("Account created. You can open the dashboard.", false);
      }

      form.reset();
      if (roleSelect) roleSelect.selectedIndex = 0;
    } catch (err) {
      showStatus(`Create account failed: ${err.message || String(err)}`, true);
    }
  });
})();
