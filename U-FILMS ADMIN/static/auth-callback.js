(function () {
  const cfg = window.APP_CONFIG;
  const statusEl = document.getElementById("callback-status");

  function setStatus(msg) {
    if (statusEl) statusEl.textContent = msg;
  }

  if (!cfg || !cfg.supabaseUrl || !cfg.supabaseAnonKey || cfg.supabaseAnonKey.includes("REPLACE")) {
    setStatus("Configuration missing. Check static/config.js.");
    return;
  }

  const supabase = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);

  (async function () {
    try {
      const { data: { session }, error } = await supabase.auth.getSession();
      if (error) throw error;
      if (!session) {
        setStatus("No session yet. Redirecting…");
        setTimeout(() => {
          window.location.href = "login.html";
        }, 1200);
        return;
      }

      const pendingRole = sessionStorage.getItem("ufilms_oauth_role");
      if (pendingRole) {
        try {
          await supabase.auth.updateUser({
            data: {
              member_role: pendingRole,
              full_name:
                session.user.user_metadata?.full_name ||
                session.user.user_metadata?.name ||
                session.user.email?.split("@")[0],
            },
          });
        } catch (e) {
          console.warn("Could not attach role metadata:", e);
        }
        sessionStorage.removeItem("ufilms_oauth_role");
      }

      setStatus("Signed in. Opening dashboard…");
      window.location.replace("index.html");
    } catch (err) {
      console.error(err);
      setStatus(err.message || "Sign-in failed.");
      setTimeout(() => {
        window.location.href = "login.html";
      }, 2800);
    }
  })();
})();
