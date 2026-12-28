// Consent page for Supabase OAuth server. No secrets here: the publishable key is public by design.
// All dynamic text goes through textContent, never innerHTML.
(function () {
  const SUPABASE_URL = "https://umgwtnfphljgtgvctvaj.supabase.co";
  const PUBLISHABLE_KEY = "sb_publishable_Xg0ZS7AWrPSvWZs6IOP7Nw_Tu4dEQfv";
  // Redirect hosts we expect. Anything else gets a loud warning.
  const EXPECTED_HOSTS = ["claude.ai", "chatgpt.com", "localhost", "127.0.0.1"];

  const $ = (id) => document.getElementById(id);
  const msg = (t) => { $("msg").textContent = t; };

  // Refuse to run inside a frame (clickjacking of the Approve button).
  if (window.top !== window.self) { document.body.textContent = "This page cannot be shown in a frame."; return; }

  const sb = supabase.createClient(SUPABASE_URL, PUBLISHABLE_KEY, {
    auth: { persistSession: true, detectSessionInUrl: true, flowType: "pkce" },
  });
  const authId = new URLSearchParams(location.search).get("authorization_id");

  async function show() {
    if (!authId) { msg("Nothing to approve. Start the connection from Claude or ChatGPT."); return; }
    const { data: s } = await sb.auth.getSession();
    if (!s.session) { msg(""); $("login").hidden = false; return; }
    $("who").textContent = "Signed in. ";
    const out = document.createElement("a"); out.href = "#"; out.textContent = "Sign out";
    out.onclick = async (e) => { e.preventDefault(); await sb.auth.signOut(); location.reload(); };
    $("who").appendChild(out);

    msg("Checking the request…");
    const { data, error } = await sb.auth.oauth.getAuthorizationDetails(authId);
    if (error || !data) { msg("This request is not valid or has expired. Start again from the app."); return; }
    if (!("authorization_id" in data)) { location.replace(data.redirect_url); return; } // already consented
    msg("");
    $("cname").textContent = (data.client && data.client.name) || "(unnamed)";
    let host = "";
    try { host = new URL(data.redirect_uri).hostname; } catch (_) {}
    $("curi").textContent = data.redirect_uri;
    $("cscope").textContent = data.scope || "(none)";
    if (!EXPECTED_HOSTS.includes(host)) {
      $("warn").hidden = false;
      $("warn").textContent = "Warning: this app will send you to an address you did not expect. Deny unless you know it.";
    }
    $("consent").hidden = false;
    const go = (fn) => async () => {
      $("approve").disabled = $("deny").disabled = true;
      const r = await fn(authId);
      if (r.error || !r.data) { msg("Something went wrong. Start again from the app."); return; }
      location.replace(r.data.redirect_url);
    };
    $("approve").onclick = go((id) => sb.auth.oauth.approveAuthorization(id, { skipBrowserRedirect: true }));
    $("deny").onclick = go((id) => sb.auth.oauth.denyAuthorization(id, { skipBrowserRedirect: true }));
  }

  $("login").addEventListener("submit", async (e) => {
    e.preventDefault();
    const { error } = await sb.auth.signInWithOtp({
      email: $("email").value.trim(),
      options: { shouldCreateUser: false, emailRedirectTo: location.origin + location.pathname + "?authorization_id=" + encodeURIComponent(authId) },
    });
    $("login").hidden = true;
    // Same answer either way so the page does not reveal whether an address has an account.
    msg(error && error.status === 429 ? "Too many tries. Wait a few minutes." : "If that address is allowed, a sign-in link is on its way. Open it on this device.");
  });

  sb.auth.onAuthStateChange((ev) => { if (ev === "SIGNED_IN" && $("login").hidden === false) show(); });
  show();
})();
