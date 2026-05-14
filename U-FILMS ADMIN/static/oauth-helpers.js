/**
 * OAuth helpers for Supabase (Google). Ensure auth-callback.html is listed in
 * Supabase Dashboard → Authentication → URL Configuration → Redirect URLs.
 */
(function (global) {
  function getAuthCallbackUrl() {
    try {
      return new URL("auth-callback.html", window.location.href).href;
    } catch (_) {
      return String(window.location.origin || "").replace(/\/$/, "") + "/auth-callback.html";
    }
  }

  async function signInWithGoogle(supabase) {
    if (!supabase) throw new Error("Supabase client not ready");
    const redirectTo = getAuthCallbackUrl();
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo,
        queryParams: { access_type: "offline", prompt: "consent" },
      },
    });
    if (error) throw error;
    return data;
  }

  global.UFilmsOAuth = { getAuthCallbackUrl, signInWithGoogle };
})(typeof window !== "undefined" ? window : globalThis);
