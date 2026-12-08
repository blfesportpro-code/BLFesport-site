const CACHE_KEY = "social-stats:v1";
const ACCESS_TOKEN_KEY = "twitch:access_token";
const REFRESH_TOKEN_KEY = "twitch:refresh_token";
const OAUTH_STATE_PREFIX = "twitch:oauth_state:";
const CACHE_SECONDS = 300;

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers }
  });
}

function corsHeaders(request, env) {
  const origin = request.headers.get("Origin") || "";
  const allowed = env.ALLOWED_ORIGIN || "";
  return origin === allowed ? {
    "access-control-allow-origin": allowed,
    "access-control-allow-methods": "GET, OPTIONS",
    "access-control-allow-headers": "Content-Type",
    "vary": "Origin"
  } : {};
}

function randomState() {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return [...bytes].map(value => value.toString(16).padStart(2, "0")).join("");
}

async function twitchToken(env) {
  let accessToken = await env.SOCIAL_KV.get(ACCESS_TOKEN_KEY);
  if (accessToken) return accessToken;

  const refreshToken = await env.SOCIAL_KV.get(REFRESH_TOKEN_KEY) || env.TWITCH_REFRESH_TOKEN;
  if (!refreshToken) throw new Error("Twitch OAuth non configuré : autoriser le compte via /auth/start.");

  const body = new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: refreshToken,
    client_id: env.TWITCH_CLIENT_ID,
    client_secret: env.TWITCH_CLIENT_SECRET
  });

  const response = await fetch("https://id.twitch.tv/oauth2/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body
  });
  const data = await response.json();
  if (!response.ok || !data.access_token || !data.refresh_token) {
    await env.SOCIAL_KV.delete(ACCESS_TOKEN_KEY);
    throw new Error("Renouvellement du jeton Twitch impossible : " + (data.message || response.status));
  }

  await Promise.all([
    env.SOCIAL_KV.put(ACCESS_TOKEN_KEY, data.access_token, { expirationTtl: Math.max(60, Number(data.expires_in || 3600) - 120) }),
    env.SOCIAL_KV.put(REFRESH_TOKEN_KEY, data.refresh_token)
  ]);
  return data.access_token;
}

async function twitchFollowers(env) {
  const token = await twitchToken(env);
  const headers = {
    "Client-ID": env.TWITCH_CLIENT_ID,
    "Authorization": "Bearer " + token
  };

  const userResponse = await fetch("https://api.twitch.tv/helix/users?login=" + encodeURIComponent(env.TWITCH_LOGIN || "blfesport"), { headers });
  const userData = await userResponse.json();
  const broadcasterId = userData.data?.[0]?.id;
  if (!userResponse.ok || !broadcasterId) throw new Error("Chaîne Twitch introuvable.");

  const followersResponse = await fetch(
    "https://api.twitch.tv/helix/channels/followers?broadcaster_id=" + encodeURIComponent(broadcasterId) + "&first=1",
    { headers }
  );
  const followersData = await followersResponse.json();
  if (!followersResponse.ok || !Number.isFinite(Number(followersData.total))) {
    throw new Error("Lecture du nombre de followers Twitch impossible : " + (followersData.message || followersResponse.status));
  }
  return Number(followersData.total);
}

async function youtubeSubscribers(env) {
  const params = new URLSearchParams({
    part: "statistics",
    forHandle: (env.YOUTUBE_CHANNEL_HANDLE || "BLFesport").replace(/^@/, ""),
    key: env.YOUTUBE_API_KEY
  });
  const response = await fetch("https://www.googleapis.com/youtube/v3/channels?" + params);
  const data = await response.json();
  const count = data.items?.[0]?.statistics?.subscriberCount;
  if (!response.ok || count == null) {
    throw new Error("Lecture des abonnés YouTube impossible : " + (data.error?.message || response.status));
  }
  return Number(count);
}

async function getStats(env) {
  const cached = await env.SOCIAL_KV.get(CACHE_KEY, "json");
  if (cached && Date.now() - cached.updatedAt < CACHE_SECONDS * 1000) return cached;

  const [twitch, youtube] = await Promise.allSettled([
    twitchFollowers(env),
    youtubeSubscribers(env)
  ]);

  const stats = {};
  const errors = {};
  if (twitch.status === "fulfilled") stats.twitch = { followers: twitch.value };
  else errors.twitch = twitch.reason instanceof Error ? twitch.reason.message : String(twitch.reason);
  if (youtube.status === "fulfilled") stats.youtube = { followers: youtube.value };
  else errors.youtube = youtube.reason instanceof Error ? youtube.reason.message : String(youtube.reason);

  if (!Object.keys(stats).length) throw new Error("Aucun réseau n'a pu être actualisé. " + JSON.stringify(errors));

  const result = { stats, errors, updatedAt: Date.now() };
  await env.SOCIAL_KV.put(CACHE_KEY, JSON.stringify(result), { expirationTtl: CACHE_SECONDS });
  return result;
}

async function startTwitchAuth(request, env) {
  const url = new URL(request.url);
  const setupKey = url.searchParams.get("key") || "";
  if (!env.SETUP_KEY || setupKey !== env.SETUP_KEY) return new Response("Accès refusé.", { status: 403 });
  if (await env.SOCIAL_KV.get("twitch:setup_completed")) return new Response("Configuration Twitch déjà effectuée.", { status: 410 });

  const state = randomState();
  await env.SOCIAL_KV.put(OAUTH_STATE_PREFIX + state, "pending", { expirationTtl: 600 });
  const redirectUri = env.TWITCH_REDIRECT_URI;
  const authorize = new URL("https://id.twitch.tv/oauth2/authorize");
  authorize.search = new URLSearchParams({
    response_type: "code",
    client_id: env.TWITCH_CLIENT_ID,
    redirect_uri: redirectUri,
    scope: "moderator:read:followers",
    state,
    force_verify: "true"
  }).toString();
  return Response.redirect(authorize.toString(), 302);
}

async function finishTwitchAuth(request, env) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const stateKey = OAUTH_STATE_PREFIX + (state || "");
  if (!code || !state || !(await env.SOCIAL_KV.get(stateKey))) return new Response("Autorisation invalide ou expirée.", { status: 400 });
  await env.SOCIAL_KV.delete(stateKey);

  const body = new URLSearchParams({
    client_id: env.TWITCH_CLIENT_ID,
    client_secret: env.TWITCH_CLIENT_SECRET,
    code,
    grant_type: "authorization_code",
    redirect_uri: env.TWITCH_REDIRECT_URI
  });
  const response = await fetch("https://id.twitch.tv/oauth2/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body
  });
  const data = await response.json();
  if (!response.ok || !data.access_token || !data.refresh_token) {
    return new Response("Échange OAuth Twitch impossible : " + (data.message || response.status), { status: 502 });
  }

  await Promise.all([
    env.SOCIAL_KV.put(ACCESS_TOKEN_KEY, data.access_token, { expirationTtl: Math.max(60, Number(data.expires_in || 3600) - 120) }),
    env.SOCIAL_KV.put(REFRESH_TOKEN_KEY, data.refresh_token),
    env.SOCIAL_KV.put("twitch:setup_completed", "1")
  ]);
  return new Response("Twitch est connecté à BLFesport. Tu peux fermer cette page.", {
    headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" }
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/auth/start" && request.method === "GET") return startTwitchAuth(request, env);
    if (url.pathname === "/auth/callback" && request.method === "GET") return finishTwitchAuth(request, env);

    const cors = corsHeaders(request, env);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (url.pathname === "/health" && request.method === "GET") return json({ ok: true, service: "BLFesport social stats" }, 200, cors);
    if (url.pathname !== "/stats" || request.method !== "GET") return json({ error: "Not found" }, 404, cors);

    try {
      return json(await getStats(env), 200, cors);
    } catch (error) {
      console.error(JSON.stringify({ message: "social stats request failed", error: error instanceof Error ? error.message : String(error) }));
      return json({ error: "Statistiques momentanément indisponibles." }, 502, cors);
    }
  }
};
