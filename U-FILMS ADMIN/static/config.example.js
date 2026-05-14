// Google OAuth (optional):
// 1) Supabase Dashboard → Authentication → Providers → Google: enable and add OAuth client ID/secret.
// 2) Authentication → URL Configuration:
//    - Site URL: e.g. https://your-domain.com/ or http://localhost:8080/
//    - Redirect URLs: include the full URL to auth-callback.html, e.g.
//      https://your-domain.com/auth-callback.html
//      http://127.0.0.1:5500/auth-callback.html
//    (Supabase also uses https://<project-ref>.supabase.co/auth/v1/callback internally.)

window.APP_CONFIG = {
  supabaseUrl: "https://wtfrvnrikjmbmiyljtec.supabase.co",
  supabaseAnonKey: "REPLACE_WITH_YOUR_ANON_KEY",
  tables: {
    profiles: "profiles",
    userProfiles: "user_profiles",
    emailLeads: "email_leads",
    films: "films",
    revenue: "revenue_records",
    subscriptions: "subscriptions",
    permissions: "admin_permissions",
    settings: "app_settings",
    filmComments: "film_comments"
  },
  storage: {
    thumbnailsBucket: "film-thumbnails",
    videosBucket: "film-videos"
  }
};
