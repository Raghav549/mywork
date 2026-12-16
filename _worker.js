/**
 * MileyMusic — Programmatic Audio Matrix
 * Single-file Cloudflare Worker (ES module). Deploy: `wrangler deploy`
 *
 * - Edge router: /robots.txt, /sitemap.xml, /llms.txt, /ads.txt, /favicon.svg, wildcard /*
 * - Slug parser -> title / h1 / meta / OG / JSON-LD / button labels / DSP presets
 * - Client DSP: decodeAudioData -> OfflineAudioContext -> zero-dependency 16-bit PCM WAV
 * - Monetization: AdSense slots + opt-in sponsored SmartLink (user-initiated only)
 */

const CONFIG = {
  DOMAIN: "mileymusic.space",
  SITE_NAME: "MileyMusic",
  DIRECT_SMARTLINK_URL: "https://www.profitablecpmrate.com/https://uplcm.com/4/12508332",
  ADSENSE_CLIENT_ID: "ca-pub-XXXXXXXXXXXXXXXX",
  ADSENSE_SLOT_HEADER: "1234567890",
  ADSENSE_SLOT_FOOTER: "0987654321",
  CONTACT_EMAIL: "hello@mileymusic.space",
  TAGLINE: "Private by design. Limitless by browser.",
  ROOT_TITLE: "Universal Audio Processor & Mastering Suite",
};

/* ------------------------------------------------------------------ */
/* Slug vocabulary                                                     */
/* ------------------------------------------------------------------ */

const NOISE = new Set(["a", "an", "the", "of", "html", "htm", "php", "aspx", "index", "page", "www", "com"]);

const CASE_MAP = {
  mp3: "MP3", mp4: "MP4", wav: "WAV", flac: "FLAC", aac: "AAC", ogg: "OGG", m4a: "M4A",
  webm: "WebM", tiktok: "TikTok", ios18: "iOS 18", "8d": "8D", "320kbps": "320kbps",
  "256kbps": "256kbps", "128kbps": "128kbps", youtube: "YouTube", dsp: "DSP",
};

const SITEMAP_OPS = [
  "boost-bass", "extract-audio", "make-8d-audio", "convert-to-mp3", "isolate-vocals",
  "volume-booster", "slowed-reverb-maker", "remove-vocals", "nightcore-maker",
  "karaoke-maker", "mp3-to-wav", "mp4-to-mp3",
];
const SITEMAP_MODS = [
  "high-quality", "320kbps", "lossless", "for-reels", "for-tiktok", "for-discord",
  "online-free", "ios18", "no-upload", "for-youtube-shorts",
];

const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
};

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const jsonSafe = (o) => JSON.stringify(o).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026");

const adsEnabled = () => /^ca-pub-\d{10,20}$/.test(CONFIG.ADSENSE_CLIENT_ID);
const smartlinkEnabled = () =>
  /^https:\/\//.test(CONFIG.DIRECT_SMARTLINK_URL) && !/your-smartlink-id/.test(CONFIG.DIRECT_SMARTLINK_URL);

function titleCase(tokens) {
  return tokens
    .map((t) => CASE_MAP[t] || t.charAt(0).toUpperCase() + t.slice(1))
    .join(" ");
}

function parseSlug(pathname) {
  const raw = pathname.replace(/^\/+|\/+$/g, "");
  if (!raw) return { root: true, tokens: [], slug: "" };
  let dec = raw;
  try { dec = decodeURIComponent(raw); } catch (_) {}
  const seen = new Set();
  const tokens = dec
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .split("-")
    .filter(Boolean)
    .filter((t) => !NOISE.has(t) && t.length <= 24)
    .filter((t) => (seen.has(t) ? false : seen.add(t)))
    .slice(0, 12);
  if (!tokens.length) return { root: true, tokens: [], slug: "" };
  return { root: false, tokens, slug: tokens.join("-") };
}

function derive(tokens) {
  const has = (re) => tokens.some((t) => re.test(t));
  const preset = { bass: 0, speed: 1, pan8d: false, period: 8, reverb: 0, gain: 0, vocal: "off", limiter: true };
  let recognized = false;
  const notes = [];

  if (has(/^bass/)) { preset.bass = 12; recognized = true; }
  if (has(/^8d$/)) { preset.pan8d = true; recognized = true; }
  if (has(/^slowed$/)) { preset.speed = 0.85; recognized = true; }
  if (has(/^reverb$/)) { preset.reverb = 0.35; recognized = true; }
  if (has(/^(nightcore|sped|speed)$/)) { preset.speed = 1.25; recognized = true; }
  if (has(/^(volume|louder|loud|booster|amplify)$/)) { preset.gain = 6; recognized = true; }
  if (has(/^(remove|karaoke|instrumental)$/)) { preset.vocal = "remove"; recognized = true; }
  else if (has(/^(isolate|acapella|vocal|vocals)$/)) { preset.vocal = "isolate"; recognized = true; }
  if (has(/^(extract|convert|mp3|wav|flac|aac|ogg|m4a|mp4|webm|audio)$/)) recognized = true;

  if (has(/^(mp3|320kbps|256kbps|128kbps|kbps)$/)) {
    notes.push(
      "This tool renders a lossless 16-bit PCM WAV. It does not encode lossy MP3 files, and a WAV is never lower quality than a 320kbps MP3."
    );
  }
  if (preset.vocal !== "off") {
    notes.push(
      "Vocal modes use center-channel phase math (mid/side), not AI stem separation. Results depend on how the track was mixed, and the output is mono."
    );
  }
  return { preset, recognized, notes };
}

/* ------------------------------------------------------------------ */
/* Worker entry                                                        */
/* ------------------------------------------------------------------ */

export default {
  async fetch(request) {
    const url = new URL(request.url);
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Method Not Allowed", { status: 405, headers: { Allow: "GET, HEAD" } });
    }
    const p = url.pathname;

    if (p === "/robots.txt") return robots();
    if (p === "/sitemap.xml") return sitemap();
    if (p === "/llms.txt") return llmsTxt();
    if (p === "/ads.txt") return adsTxt();
    if (p === "/favicon.svg" || p === "/favicon.ico") return favicon();

    // Block scanner noise / file-like paths
    if (/\.[a-z0-9]{2,5}$/i.test(p)) return new Response("Not found", { status: 404, headers: { "Cache-Control": "public, max-age=3600" } });

    const parsed = parseSlug(p);
    const canonicalPath = parsed.root ? "/" : "/" + parsed.slug;
    if (p !== canonicalPath) {
      return new Response(null, {
        status: 301,
        headers: { Location: "https://" + CONFIG.DOMAIN + canonicalPath, "Cache-Control": "public, max-age=86400" },
      });
    }

    const html = renderPage(parsed);
    return new Response(html.body, {
      status: 200,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "public, max-age=3600, s-maxage=86400",
        ...SECURITY_HEADERS,
      },
    });
  },
};

/* ------------------------------------------------------------------ */
/* Utility routes                                                      */
/* ------------------------------------------------------------------ */

function robots() {
  const ai = ["GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot", "PerplexityBot", "Google-Extended", "Applebot-Extended"];
  const body =
    "User-agent: *\nAllow: /\n\n" +
    ai.map((a) => "User-agent: " + a + "\nAllow: /\n").join("\n") +
    "\nSitemap: https://" + CONFIG.DOMAIN + "/sitemap.xml\n";
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=86400" } });
}

function sitemap() {
  const today = new Date().toISOString().slice(0, 10);
  const slugs = [""];
  for (const op of SITEMAP_OPS) {
    slugs.push(op);
    for (const m of SITEMAP_MODS) slugs.push(op + "-" + m);
  }
  const urls = slugs
    .map((s) => {
      const loc = "https://" + CONFIG.DOMAIN + "/" + s;
      const pr = s === "" ? "1.0" : SITEMAP_OPS.includes(s) ? "0.8" : "0.6";
      return "  <url><loc>" + esc(loc) + "</loc><lastmod>" + today + "</lastmod><changefreq>weekly</changefreq><priority>" + pr + "</priority></url>";
    })
    .join("\n");
  const xml = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + urls + "\n</urlset>\n";
  return new Response(xml, { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=3600, s-maxage=86400" } });
}

function llmsTxt() {
  const body =
    "# " + CONFIG.SITE_NAME + "\n\n" +
    "> " + CONFIG.SITE_NAME + " (https://" + CONFIG.DOMAIN + ") is a free browser-based audio processor. " +
    "All decoding, DSP and WAV export run locally via the Web Audio API; files are never uploaded.\n\n" +
    "## Capabilities\n" +
    "- Bass boost: low-shelf BiquadFilter at 200 Hz, 0 to +24 dB\n" +
    "- Speed/pitch: 0.5x to 2.0x via AudioBufferSourceNode.playbackRate\n" +
    "- 8D audio: StereoPannerNode driven by a sine LFO\n" +
    "- Reverb, gain with safety limiter, approximate mid/side vocal isolate or removal\n" +
    "- Export: 16-bit PCM WAV (lossless). No MP3 encoding.\n" +
    "- Input: MP3, WAV, FLAC, AAC, OGG, M4A, MP4, WebM (browser codec support applies)\n\n" +
    "## Pages\n- https://" + CONFIG.DOMAIN + "/sitemap.xml\n";
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=86400" } });
}

function adsTxt() {
  if (!adsEnabled()) return new Response("# ads.txt not configured\n", { headers: { "Content-Type": "text/plain" } });
  const pub = CONFIG.ADSENSE_CLIENT_ID.replace("ca-", "");
  return new Response("google.com, " + pub + ", DIRECT, f08c47fec0942fa0\n", {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=86400" },
  });
}

function logoSvg(size, id) {
  const g = "lg" + id;
  return (
    '<svg width="' + size + '" height="' + Math.round(size * 0.83) + '" viewBox="0 0 48 40" fill="none" aria-hidden="true">' +
    '<defs><linearGradient id="' + g + '" x1="4" y1="4" x2="44" y2="36" gradientUnits="userSpaceOnUse">' +
    '<stop offset="0" stop-color="#3fd0ff"/><stop offset=".55" stop-color="#5b8cff"/><stop offset="1" stop-color="#a77bf7"/></linearGradient></defs>' +
    '<path d="M5 35 L16 8 Q17.5 5 19.5 8 L27 25" stroke="url(#' + g + ')" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/>' +
    '<path d="M21 28 L30 8 Q31.5 5 33.5 8 L43 35" stroke="url(#' + g + ')" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/>' +
    '<path d="M27 25 C29.5 32 36 33.5 40.5 29.5" stroke="url(#' + g + ')" stroke-width="3" stroke-linecap="round" opacity=".85"/>' +
    "</svg>"
  );
}

function favicon() {
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><rect width="48" height="48" rx="11" fill="#04060e"/><g transform="translate(0 5)">' +
    logoSvg(48, "f").replace(/<svg[^>]*>/, "").replace("</svg>", "") +
    "</g></svg>";
  return new Response(svg, { headers: { "Content-Type": "image/svg+xml", "Cache-Control": "public, max-age=604800" } });
}

/* ------------------------------------------------------------------ */
/* Page renderer                                                       */
/* ------------------------------------------------------------------ */

function renderPage(parsed) {
  const { root, tokens, slug } = parsed;
  const d = derive(tokens);
  const h1 = root ? CONFIG.ROOT_TITLE : titleCase(tokens);
  const pageTitle = h1 + " | " + CONFIG.SITE_NAME;
  const desc = root
    ? "Free in-browser audio processor: bass boost, speed, 8D audio, reverb, vocal isolation and lossless WAV export. Files never leave your device."
    : h1 + " online, free, with no upload. " + CONFIG.SITE_NAME + " runs real Web Audio DSP in your browser and exports a lossless 16-bit WAV.";
  const canonical = "https://" + CONFIG.DOMAIN + (root ? "/" : "/" + slug);
  const robotsMeta = root || d.recognized
    ? "index,follow,max-snippet:-1,max-image-preview:large"
    : "noindex,follow";
  const actionLabel = root ? "Execute Master Process" : "Execute " + h1;
  const subject = root ? "audio processing" : h1;

  const faqs = [
    ["Is my file uploaded to a server?", "No. " + CONFIG.SITE_NAME + " decodes, processes and exports your file entirely inside your browser using the Web Audio API. There is no upload step and no server-side storage."],
    ["What does " + subject + " do here?", "It runs a real signal chain in an OfflineAudioContext: optional vocal stage, a 200 Hz low-shelf bass filter (0 to +24 dB), speed scaling (0.5x to 2.0x), optional 8D panning, optional reverb, gain and a safety limiter. The result is rendered faster than real time."],
    ["Which input formats work?", "MP3, WAV, FLAC, AAC, OGG, M4A, MP4 and WebM. Support depends on the codecs your browser can decode. Video files work if their audio track is decodable."],
    ["What is the output format?", "A lossless 16-bit PCM WAV file written by a dependency-free JavaScript encoder. The tool does not encode MP3."],
    ["Is vocal isolation AI-based?", "No. It uses center-channel mid/side math with a band-pass filter. It is an approximation and works best on stereo mixes with a centered vocal."],
    ["How large a file can I process?", "The limit is your device memory. Decoded audio is stored as 32-bit float PCM, so a long multi-channel file can need several GB of RAM."],
  ];

  const boot = { preset: d.preset, slug: root ? "master" : slug, notes: d.notes, smartlink: smartlinkEnabled() ? CONFIG.DIRECT_SMARTLINK_URL : "" };

  const ld = [
    {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: h1 + " — " + CONFIG.SITE_NAME,
      url: canonical,
      description: desc,
      applicationCategory: "MultimediaApplication",
      operatingSystem: "Any (modern web browser)",
      browserRequirements: "Requires Web Audio API (OfflineAudioContext) support",
      isAccessibleForFree: true,
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      featureList: [
        "Parametric low-shelf bass boost (200 Hz, up to +24 dB)",
        "Speed scaling 0.5x to 2.0x",
        "8D audio LFO panning",
        "Reverb and gain with safety limiter",
        "Approximate mid/side vocal isolate or remove",
        "Lossless 16-bit PCM WAV export",
        "100% client-side processing, no upload",
      ],
      publisher: { "@type": "Organization", name: CONFIG.SITE_NAME, url: "https://" + CONFIG.DOMAIN + "/" },
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: faqs.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
    },
    {
      "@context": "https://schema.org",
      "@type": "HowTo",
      name: "How to use " + subject + " in your browser",
      step: [
        { "@type": "HowToStep", name: "Load a file", text: "Drop an audio or video file onto the drop zone. It is decoded locally." },
        { "@type": "HowToStep", name: "Tune the DSP", text: "Adjust bass, speed, 8D, reverb, gain and vocal mode. Presets for this page are preloaded." },
        { "@type": "HowToStep", name: "Render and download", text: "Run the offline render and download the lossless WAV." },
      ],
    },
  ];
  if (!root) {
    ld.push({
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: "https://" + CONFIG.DOMAIN + "/" },
        { "@type": "ListItem", position: 2, name: h1, item: canonical },
      ],
    });
  }

  const adBlock = (slot) =>
    adsEnabled() && /^\d{6,}$/.test(slot)
      ? '<aside class="ad" aria-label="Advertisement"><span class="ad-label">Advertisement</span>' +
        '<ins class="adsbygoogle" style="display:block" data-ad-client="' + esc(CONFIG.ADSENSE_CLIENT_ID) + '" data-ad-slot="' + esc(slot) +
        '" data-ad-format="auto" data-full-width-responsive="true"></ins>' +
        "<script>(adsbygoogle=window.adsbygoogle||[]).push({});</script></aside>"
      : "";

  const adsScript = adsEnabled()
    ? '<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + esc(CONFIG.ADSENSE_CLIENT_ID) + '" crossorigin="anonymous"></script>'
    : "";

  const body =
    "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\">" +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    "<title>" + esc(pageTitle) + "</title>" +
    '<meta name="description" content="' + esc(desc) + '">' +
    '<meta name="robots" content="' + robotsMeta + '">' +
    '<link rel="canonical" href="' + esc(canonical) + '">' +
    '<meta name="theme-color" content="#04060e">' +
    '<link rel="icon" href="/favicon.svg" type="image/svg+xml">' +
    '<meta property="og:type" content="website"><meta property="og:site_name" content="' + esc(CONFIG.SITE_NAME) + '">' +
    '<meta property="og:title" content="' + esc(pageTitle) + '"><meta property="og:description" content="' + esc(desc) + '">' +
    '<meta property="og:url" content="' + esc(canonical) + '">' +
    '<meta name="twitter:card" content="summary"><meta name="twitter:title" content="' + esc(pageTitle) + '">' +
    '<meta name="twitter:description" content="' + esc(desc) + '">' +
    "<style>" + CSS + "</style>" +
    '<script type="application/ld+json">' + jsonSafe(ld) + "</script>" +
    adsScript +
    "</head><body>" +
    '<div class="bg" aria-hidden="true"><i class="blob b1"></i><i class="blob b2"></i><i class="blob b3"></i><i class="blob b4"></i></div>' +
    '<div class="shell" id="top">' +
    // header
    '<header class="hdr"><a class="brand" href="/" aria-label="' + esc(CONFIG.SITE_NAME) + ' home">' + logoSvg(40, "h") +
    '<span class="wordmark"><span class="wm-a">Miley</span><span class="wm-b">Music</span></span></a>' +
    '<nav id="nav" class="nav" aria-label="Primary"><a href="/">Home</a><a href="#about">About Us</a><a href="#tool">Services</a><a href="#contact">Contact Us</a></nav>' +
    '<button class="burger" id="burger" aria-label="Toggle menu" aria-expanded="false" aria-controls="nav"><span></span><span></span><span></span></button></header>' +
    // hero
    '<section class="hero"><svg class="curves" viewBox="0 0 600 360" fill="none" aria-hidden="true" preserveAspectRatio="xMidYMid slice">' +
    '<path d="M-20 120 C80 20 160 40 190 140 S120 300 260 300 S420 160 600 220" stroke="rgba(255,255,255,.28)"/>' +
    '<path d="M280 60 C380 -10 500 40 470 150 S330 220 400 320" stroke="rgba(255,255,255,.18)"/></svg>' +
    '<div class="hero-in"><div class="badges"><span class="badge">100% client-side</span><span class="badge">No upload</span>' +
    (root ? "" : '<span class="badge badge-hot">' + esc(h1) + "</span>") + "</div>" +
    "<h1>" + esc(h1) + "</h1>" +
    '<p class="sub">Lossless in-browser DSP · Zero server storage</p>' +
    '<p class="lead"><strong>' + esc(h1) + ":</strong> drop a file, tune the signal chain and download a 16-bit WAV. " +
    "Decoding, processing and export all happen in your device's memory using the Web Audio API, so nothing is uploaded and nothing is stored on our servers.</p>" +
    '<a class="btn btn-primary" href="#tool">Get Started <span aria-hidden="true">›</span></a></div></section>' +
    adBlock(CONFIG.ADSENSE_SLOT_HEADER) +
    // tool
    '<main><section id="tool" class="card tool" aria-labelledby="tool-h"><h2 id="tool-h" class="h2">Audio workstation</h2>' +
    '<div id="drop" class="drop" tabindex="0" role="button" aria-label="Choose or drop an audio or video file">' +
    '<svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 16V4m0 0L7 9m5-5 5 5"/><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/></svg>' +
    '<strong>Drop audio or video here, or click to browse</strong><span>MP3 · WAV · FLAC · AAC · OGG · M4A · MP4 · WebM</span>' +
    '<input id="file" type="file" accept="audio/*,video/*,.mp3,.wav,.flac,.aac,.ogg,.m4a,.mp4,.webm" hidden></div>' +
    '<div id="status" class="status" role="status" aria-live="polite"></div>' +
    '<dl id="metrics" class="metrics" hidden>' +
    '<div><dt>File name</dt><dd id="m-name">—</dd></div><div><dt>Size</dt><dd id="m-size">—</dd></div>' +
    '<div><dt>Sample rate</dt><dd id="m-rate">—</dd></div><div><dt>Channels</dt><dd id="m-ch">—</dd></div>' +
    '<div><dt>Duration</dt><dd id="m-dur">—</dd></div></dl>' +
    '<canvas id="wave" class="wave" height="120" aria-label="Waveform of the loaded audio" role="img"></canvas>' +
    // controls
    '<div class="tabs" role="tablist" aria-label="DSP controls">' +
    '<button role="tab" class="tab on" data-tab="tone" aria-selected="true">Tone</button>' +
    '<button role="tab" class="tab" data-tab="time" aria-selected="false">Speed</button>' +
    '<button role="tab" class="tab" data-tab="space" aria-selected="false">Space</button>' +
    '<button role="tab" class="tab" data-tab="out" aria-selected="false">Output</button></div>' +
    '<div class="panel on" data-panel="tone">' +
    slider("bass", "Bass boost (low-shelf 200 Hz)", 0, 24, 0.5, " dB") +
    '<label class="row"><span>Vocal mode</span><select id="vocal"><option value="off">Off</option><option value="isolate">Isolate vocals (approx.)</option><option value="remove">Remove vocals (approx.)</option></select></label></div>' +
    '<div class="panel" data-panel="time">' + slider("speed", "Speed & pitch (playback rate)", 0.5, 2, 0.01, "x") + "</div>" +
    '<div class="panel" data-panel="space">' +
    '<label class="row chk"><input id="pan8d" type="checkbox"><span>8D auto-pan (LFO −1.0 ⇄ +1.0)</span></label>' +
    slider("period", "8D rotation period", 2, 20, 0.5, " s") + slider("reverb", "Reverb mix", 0, 100, 1, " %") + "</div>" +
    '<div class="panel" data-panel="out">' + slider("gain", "Output gain", 0, 12, 0.5, " dB") +
    '<label class="row chk"><input id="limiter" type="checkbox" checked><span>Safety limiter (prevents clipping)</span></label></div>' +
    (d.notes.length ? '<ul class="notes">' + d.notes.map((n) => "<li>" + esc(n) + "</li>").join("") + "</ul>" : "") +
    '<button id="run" class="btn btn-primary btn-wide" disabled>' + esc(actionLabel) + " <span aria-hidden=\"true\">›</span></button>" +
    '<div id="prog" class="prog" hidden><div class="prog-bar"><i id="progbar"></i></div><span id="progtxt">0%</span></div>' +
    '<div id="result" class="result" hidden><h3>Render complete</h3><audio id="player" controls preload="metadata"></audio>' +
    '<div class="result-actions"><a id="dl" class="btn btn-primary" href="#" download>Download WAV</a>' +
    (smartlinkEnabled()
      ? '<a id="support" class="btn btn-ghost" href="' + esc(CONFIG.DIRECT_SMARTLINK_URL) + '" target="_blank" rel="noopener noreferrer sponsored">Support us: visit a sponsor ↗</a>'
      : "") +
    '</div><p id="rinfo" class="muted"></p>' +
    (smartlinkEnabled() ? '<p class="muted small">The sponsor link is optional, opens in a new tab only when you click it, and never blocks your download.</p>' : "") +
    "</div></section>" +
    // about
    '<section id="about" class="card"><h2 class="h2">What is ' + esc(h1) + "?</h2>" +
    "<p><strong>" + esc(h1) + "</strong> on " + esc(CONFIG.SITE_NAME) + " is a browser-native audio tool. Your file is decoded to an in-memory <code>AudioBuffer</code>, " +
    "passed through an <code>OfflineAudioContext</code> graph and written to a standards-compliant RIFF/WAVE file by JavaScript running on your device.</p>" +
    '<dl class="facts"><div><dt>Processing location</dt><dd>Your browser (client-side)</dd></div>' +
    "<div><dt>Upload required</dt><dd>No</dd></div><div><dt>Output</dt><dd>16-bit PCM WAV, lossless</dd></div>" +
    "<div><dt>Bass filter</dt><dd>Low-shelf, 200 Hz, 0 to +24 dB</dd></div><div><dt>Speed range</dt><dd>0.5x to 2.0x</dd></div>" +
    "<div><dt>Cost</dt><dd>Free</dd></div></dl></section>" +
    // faq
    '<section id="faq" class="card"><h2 class="h2">Frequently asked questions</h2>' +
    faqs.map(([q, a]) => "<details><summary>" + esc(q) + "</summary><p>" + esc(a) + "</p></details>").join("") +
    "</section></main>" +
    adBlock(CONFIG.ADSENSE_SLOT_FOOTER) +
    // footer
    '<footer id="contact" class="ftr"><div class="tag"><i></i><span>' + esc(CONFIG.TAGLINE) + "</span><i></i></div>" +
    '<p class="muted">Contact: <a href="mailto:' + esc(CONFIG.CONTACT_EMAIL) + '">' + esc(CONFIG.CONTACT_EMAIL) + "</a></p>" +
    '<p class="muted small">Your audio never leaves your device. Third-party ad providers may set cookies where ads are shown. ' +
    "© " + new Date().getUTCFullYear() + " " + esc(CONFIG.SITE_NAME) + ".</p></footer></div>" +
    '<script id="mm-boot" type="application/json">' + jsonSafe(boot) + "</script>" +
    "<script>" + CLIENT_JS + "</script></body></html>";

  return { body };
}

function slider(id, label, min, max, step, unit) {
  return (
    '<label class="row"><span>' + esc(label) + '</span><span class="rng"><input id="' + id + '" type="range" min="' + min + '" max="' + max +
    '" step="' + step + '" value="' + min + '" data-unit="' + esc(unit) + '"><output id="o-' + id + '">' + min + esc(unit) + "</output></span></label>"
  );
}

/* ------------------------------------------------------------------ */
/* CSS (palette approximated from the two reference images)            */
/* ------------------------------------------------------------------ */

const CSS = String.raw`
:root{
  --bg-base:#04060e; --bg-elevated:#0a0e1a;
  --surface-card:rgba(13,18,33,.72); --surface-hover:rgba(26,35,62,.85);
  --border-color:rgba(140,170,255,.16);
  --text-main:#f2f5ff; --text-muted:#a3aecb;
  --accent-primary:#4da3ff; --accent-secondary:#8b7cf6;
  --accent-pink:#d112c4; --accent-violet:#8f2ff0; --accent-green:#19dc62; --accent-teal:#12dcb6;
  --grad-brand:linear-gradient(135deg,#3fd0ff,#5b8cff 55%,#a77bf7);
  --grad-cta:linear-gradient(90deg,#d112c4,#8f2ff0);
  --radius:18px; --font:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;
}
*{box-sizing:border-box}
html{scroll-behavior:smooth}
body{margin:0;background:var(--bg-base);color:var(--text-main);font-family:var(--font);line-height:1.6;-webkit-font-smoothing:antialiased;min-height:100vh;overflow-x:hidden}
a{color:var(--accent-primary)}
code{background:rgba(255,255,255,.08);padding:1px 6px;border-radius:6px;font-size:.9em}
.bg{position:fixed;inset:0;z-index:-1;overflow:hidden;background:radial-gradient(1200px 700px at 50% -10%,#0d1530,transparent),var(--bg-base)}
.blob{position:absolute;border-radius:50%;filter:blur(90px);animation:drift 26s ease-in-out infinite alternate}
.b1{width:44vmax;height:44vmax;left:-14vmax;top:-12vmax;background:var(--accent-green);opacity:.2}
.b2{width:46vmax;height:46vmax;right:-16vmax;bottom:-14vmax;background:#f21fe0;opacity:.26;animation-delay:-8s}
.b3{width:40vmax;height:40vmax;right:-8vmax;top:8vmax;background:#2f7bff;opacity:.28;animation-delay:-14s}
.b4{width:34vmax;height:34vmax;left:-8vmax;bottom:-8vmax;background:var(--accent-teal);opacity:.17;animation-delay:-4s}
@keyframes drift{to{transform:translate3d(4vmax,3vmax,0) scale(1.08)}}
@media (prefers-reduced-motion:reduce){.blob{animation:none}*{transition:none!important;scroll-behavior:auto!important}}
.shell{max-width:1180px;margin:clamp(10px,3vw,40px) auto;border-radius:22px;border:1px solid var(--border-color);background:rgba(6,9,19,.62);backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px);box-shadow:0 30px 80px rgba(0,0,0,.55);overflow:hidden}
@media (min-width:1800px){.shell{max-width:1400px}}
.hdr{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:18px clamp(16px,3vw,34px);position:relative;z-index:3}
.brand{display:flex;align-items:center;gap:10px;text-decoration:none;color:inherit}
.wordmark{font-size:1.45rem;font-weight:700;letter-spacing:-.02em}
.wm-a{background:linear-gradient(180deg,#fff,#b9c3dc);-webkit-background-clip:text;background-clip:text;color:transparent}
.wm-b{background:var(--grad-brand);-webkit-background-clip:text;background-clip:text;color:transparent}
.nav{display:flex;gap:26px}
.nav a{color:var(--text-main);text-decoration:none;font-size:.88rem;font-weight:600;transition:color .15s ease}
.nav a:hover{color:var(--accent-primary)}
.burger{display:none;background:none;border:0;padding:8px;cursor:pointer}
.burger span{display:block;width:22px;height:2px;background:var(--text-main);margin:5px 0;border-radius:2px;transition:transform .18s ease,opacity .18s ease}
.hero{position:relative;padding:clamp(28px,6vw,80px) clamp(16px,3vw,34px) clamp(34px,6vw,76px)}
.curves{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.curves path{stroke-width:1.2}
.hero-in{position:relative;max-width:620px}
.badges{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:16px}
.badge{font-size:.72rem;font-weight:600;letter-spacing:.04em;text-transform:uppercase;padding:5px 11px;border-radius:999px;border:1px solid var(--border-color);background:rgba(255,255,255,.05);color:var(--text-muted)}
.badge-hot{color:#fff;border-color:transparent;background:var(--grad-cta)}
h1{font-size:clamp(2rem,5.2vw,3.5rem);line-height:1.08;letter-spacing:-.03em;margin:0 0 8px;font-weight:800;overflow-wrap:anywhere}
.sub{font-size:1.05rem;font-weight:600;margin:0 0 14px}
.lead{color:var(--text-muted);margin:0 0 24px;font-size:.96rem}
.lead strong{color:var(--text-main)}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;border:0;border-radius:999px;padding:12px 26px;font:700 .95rem var(--font);color:#fff;text-decoration:none;cursor:pointer;transition:transform .15s ease,box-shadow .15s ease,filter .15s ease,background .15s ease}
.btn-primary{background:var(--grad-cta);box-shadow:0 8px 26px rgba(209,18,196,.35)}
.btn-primary:hover:not(:disabled){transform:translateY(-1px);filter:brightness(1.1);box-shadow:0 12px 32px rgba(209,18,196,.45)}
.btn-ghost{background:transparent;border:1px solid var(--border-color);color:var(--text-main)}
.btn-ghost:hover{background:var(--surface-hover)}
.btn:disabled{opacity:.45;cursor:not-allowed;box-shadow:none}
.btn-wide{width:100%;margin-top:18px;padding:15px 26px;font-size:1rem}
:focus-visible{outline:2px solid var(--accent-primary);outline-offset:3px}
main{padding:0 clamp(12px,3vw,34px) 12px;display:grid;gap:20px}
.card{background:var(--surface-card);border:1px solid var(--border-color);border-radius:var(--radius);padding:clamp(18px,3vw,30px);box-shadow:0 10px 40px rgba(0,0,0,.3)}
.h2{margin:0 0 16px;font-size:1.3rem;letter-spacing:-.01em}
.drop{display:flex;flex-direction:column;align-items:center;gap:6px;text-align:center;padding:34px 18px;border:2px dashed rgba(140,170,255,.3);border-radius:var(--radius);background:rgba(255,255,255,.02);color:var(--text-muted);cursor:pointer;transition:border-color .18s ease,background .18s ease,transform .18s ease}
.drop strong{color:var(--text-main)}
.drop span{font-size:.82rem}
.drop:hover,.drop.over{border-color:var(--accent-primary);background:rgba(77,163,255,.08)}
.drop.over{transform:scale(1.01)}
.status{min-height:1.4em;margin:12px 0 0;font-size:.88rem;color:var(--text-muted)}
.status.err{color:#ff8fa3}.status.ok{color:var(--accent-green)}
.metrics{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px;margin:14px 0}
.metrics[hidden]{display:none}
.metrics div{background:rgba(255,255,255,.04);border:1px solid var(--border-color);border-radius:12px;padding:10px 12px;min-width:0}
.metrics dt{font-size:.68rem;text-transform:uppercase;letter-spacing:.08em;color:var(--text-muted)}
.metrics dd{margin:2px 0 0;font-weight:700;font-size:.92rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.wave{display:block;width:100%;height:120px;border-radius:14px;background:rgba(0,0,0,.28);border:1px solid var(--border-color);margin:10px 0 18px}
.tabs{display:flex;gap:6px;flex-wrap:wrap;border-bottom:1px solid var(--border-color);margin-bottom:14px}
.tab{background:none;border:0;border-bottom:2px solid transparent;color:var(--text-muted);padding:10px 16px;font:600 .9rem var(--font);cursor:pointer;transition:color .15s ease,border-color .15s ease,background .15s ease;border-radius:10px 10px 0 0}
.tab:hover{color:var(--text-main);background:rgba(255,255,255,.04)}
.tab.on{color:var(--text-main);border-bottom-color:var(--accent-primary)}
.panel{display:none;gap:14px}.panel.on{display:grid}
.row{display:flex;align-items:center;justify-content:space-between;gap:16px;font-size:.92rem}
.row>span:first-child{flex:1 1 40%}
.rng{display:flex;align-items:center;gap:12px;flex:1 1 60%}
.rng output{min-width:64px;text-align:right;font-variant-numeric:tabular-nums;color:var(--accent-primary);font-weight:700}
.chk{justify-content:flex-start;gap:10px}
.chk input{width:18px;height:18px;accent-color:var(--accent-pink)}
select{background:var(--bg-elevated);color:var(--text-main);border:1px solid var(--border-color);border-radius:10px;padding:9px 12px;font:inherit;transition:border-color .15s ease}
select:hover{border-color:var(--accent-primary)}
input[type=range]{-webkit-appearance:none;appearance:none;width:100%;height:6px;border-radius:999px;background:rgba(255,255,255,.14);outline-offset:6px;cursor:pointer}
input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:18px;height:18px;border-radius:50%;background:var(--grad-brand);border:2px solid #fff;transition:transform .15s ease}
input[type=range]::-webkit-slider-thumb:hover{transform:scale(1.18)}
input[type=range]::-moz-range-thumb{width:16px;height:16px;border-radius:50%;background:#6a8cff;border:2px solid #fff}
.notes{margin:16px 0 0;padding:12px 16px 12px 30px;border-radius:12px;background:rgba(77,163,255,.08);border:1px solid var(--border-color);color:var(--text-muted);font-size:.84rem}
.prog{display:flex;align-items:center;gap:12px;margin-top:14px}.prog[hidden],.result[hidden]{display:none}
.prog-bar{flex:1;height:8px;border-radius:999px;background:rgba(255,255,255,.1);overflow:hidden}
.prog-bar i{display:block;height:100%;width:0;background:var(--grad-brand);transition:width .15s ease}
#progtxt{font-variant-numeric:tabular-nums;font-size:.85rem;min-width:44px;text-align:right}
.result{margin-top:18px;padding:18px;border-radius:14px;border:1px solid var(--border-color);background:rgba(255,255,255,.03)}
.result h3{margin:0 0 10px}.result audio{width:100%}
.result-actions{display:flex;flex-wrap:wrap;gap:10px;margin:14px 0 6px}
.muted{color:var(--text-muted)}.small{font-size:.8rem}
.facts{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px;margin:16px 0 0}
.facts div{padding:12px 14px;border-radius:12px;border:1px solid var(--border-color);background:rgba(255,255,255,.03)}
.facts dt{font-size:.7rem;text-transform:uppercase;letter-spacing:.08em;color:var(--text-muted)}.facts dd{margin:2px 0 0;font-weight:600}
details{border:1px solid var(--border-color);border-radius:12px;margin-bottom:10px;background:rgba(255,255,255,.03);transition:background .15s ease}
details:hover{background:var(--surface-hover)}
summary{cursor:pointer;padding:14px 16px;font-weight:600}
details p{margin:0;padding:0 16px 16px;color:var(--text-muted)}
.ad{margin:20px clamp(12px,3vw,34px);text-align:center;min-height:90px}
.ad-label{display:block;font-size:.65rem;letter-spacing:.1em;text-transform:uppercase;color:var(--text-muted);margin-bottom:4px}
.ftr{text-align:center;padding:34px clamp(16px,3vw,34px) 40px}
.tag{display:flex;align-items:center;gap:14px;justify-content:center;font-size:.72rem;letter-spacing:.22em;text-transform:uppercase;color:var(--text-muted);margin-bottom:14px}
.tag i{flex:0 1 80px;height:1px;background:linear-gradient(90deg,transparent,rgba(255,255,255,.35),transparent)}
@media (max-width:760px){
  .burger{display:block}
  .nav{position:absolute;top:100%;left:12px;right:12px;flex-direction:column;gap:0;background:var(--bg-elevated);border:1px solid var(--border-color);border-radius:14px;padding:6px;display:none}
  .nav.open{display:flex}.nav a{padding:12px 14px;border-radius:10px}.nav a:hover{background:var(--surface-hover)}
  .row{flex-direction:column;align-items:stretch;gap:8px}.rng{flex-basis:auto}
  .tag{letter-spacing:.12em}
}
`;

/* ------------------------------------------------------------------ */
/* Client-side DSP engine (no template literals inside on purpose)     */
/* ------------------------------------------------------------------ */

const CLIENT_JS = String.raw`
(function(){
'use strict';
var boot = JSON.parse(document.getElementById('mm-boot').textContent);
var P = boot.preset;
function $(id){return document.getElementById(id);}
var state = {buffer:null, file:null, url:null, busy:false, peaks:null};

/* ---------- nav + tabs ---------- */
var burger=$('burger'), nav=$('nav');
burger.addEventListener('click',function(){var o=nav.classList.toggle('open');burger.setAttribute('aria-expanded',o?'true':'false');});
nav.addEventListener('click',function(e){if(e.target.tagName==='A'){nav.classList.remove('open');burger.setAttribute('aria-expanded','false');}});
var tabs=document.querySelectorAll('.tab'), panels=document.querySelectorAll('.panel');
tabs.forEach(function(t){t.addEventListener('click',function(){
  tabs.forEach(function(x){x.classList.remove('on');x.setAttribute('aria-selected','false');});
  panels.forEach(function(p){p.classList.toggle('on',p.getAttribute('data-panel')===t.getAttribute('data-tab'));});
  t.classList.add('on');t.setAttribute('aria-selected','true');
});});

/* ---------- controls ---------- */
function bindRange(id,val){var el=$(id),out=$('o-'+id);el.value=val;
  function upd(){out.textContent=el.value+el.getAttribute('data-unit');}
  el.addEventListener('input',upd);upd();}
bindRange('bass',P.bass);
bindRange('speed',P.speed);
bindRange('period',P.period);
bindRange('reverb',Math.round(P.reverb*100));
bindRange('gain',P.gain);
$('pan8d').checked=!!P.pan8d;
$('vocal').value=P.vocal;
$('limiter').checked=!!P.limiter;

function readOpts(){return{
  bass:parseFloat($('bass').value),
  speed:parseFloat($('speed').value),
  period:parseFloat($('period').value),
  reverb:parseFloat($('reverb').value)/100,
  gain:parseFloat($('gain').value),
  pan8d:$('pan8d').checked,
  vocal:$('vocal').value,
  limiter:$('limiter').checked
};}

/* ---------- status helpers ---------- */
function setStatus(msg,kind){var s=$('status');s.textContent=msg||'';s.className='status'+(kind?' '+kind:'');}
function pad(n){return n<10?'0'+n:''+n;}
function fmtTime(sec){var m=Math.floor(sec/60),s=Math.floor(sec%60);return pad(m)+':'+pad(s);}
function setProgress(f){var p=Math.max(0,Math.min(1,f));$('progbar').style.width=(p*100).toFixed(1)+'%';$('progtxt').textContent=Math.round(p*100)+'%';}

/* ---------- ingestion ---------- */
var drop=$('drop'), fileInput=$('file');
drop.addEventListener('click',function(){fileInput.click();});
drop.addEventListener('keydown',function(e){if(e.key==='Enter'||e.key===' '){e.preventDefault();fileInput.click();}});
['dragenter','dragover'].forEach(function(ev){drop.addEventListener(ev,function(e){e.preventDefault();drop.classList.add('over');});});
['dragleave','drop'].forEach(function(ev){drop.addEventListener(ev,function(e){e.preventDefault();drop.classList.remove('over');});});
drop.addEventListener('drop',function(e){var f=e.dataTransfer&&e.dataTransfer.files&&e.dataTransfer.files[0];if(f)handleFile(f);});
fileInput.addEventListener('change',function(){if(fileInput.files[0])handleFile(fileInput.files[0]);});

function decode(ctx,ab){return new Promise(function(res,rej){ctx.decodeAudioData(ab,res,rej);});}

async function handleFile(file){
  if(state.busy)return;
  state.busy=true;$('run').disabled=true;$('result').hidden=true;
  setStatus('Reading and decoding "'+file.name+'" locally…');
  var ctx=null;
  try{
    var ab=await file.arrayBuffer();
    var AC=window.AudioContext||window.webkitAudioContext;
    ctx=new AC();
    var buf=await decode(ctx,ab);
    ab=null;
    state.buffer=buf;state.file=file;
    showMetrics(file,buf);
    computePeaks(buf);drawWave();
    if(buf.numberOfChannels<2){$('vocal').value='off';$('vocal').disabled=true;}else{$('vocal').disabled=false;}
    $('run').disabled=false;
    setStatus('Decoded. Adjust the controls and run the render.','ok');
  }catch(err){
    state.buffer=null;
    setStatus('Could not decode this file. Your browser may not support its codec. ('+(err&&err.message?err.message:'decode error')+')','err');
  }finally{
    if(ctx&&ctx.close){try{ctx.close();}catch(e){}}
    state.busy=false;
  }
}

function showMetrics(file,buf){
  $('metrics').hidden=false;
  $('m-name').textContent=file.name;$('m-name').title=file.name;
  $('m-size').textContent=(file.size/1048576).toFixed(2)+' MB';
  $('m-rate').textContent=buf.sampleRate.toLocaleString()+' Hz';
  var c=buf.numberOfChannels;
  $('m-ch').textContent=c===1?'Mono':c===2?'Stereo':c+' channels';
  $('m-dur').textContent=fmtTime(buf.duration);
}

/* ---------- waveform ---------- */
function computePeaks(buf){
  var c=$('wave'),w=Math.max(60,c.clientWidth),barW=3,gap=2,n=Math.floor(w/(barW+gap));
  var len=buf.length,chunk=Math.max(1,Math.floor(len/n)),chans=[],ch;
  for(ch=0;ch<buf.numberOfChannels;ch++)chans.push(buf.getChannelData(ch));
  var peaks=new Float32Array(n),rms=new Float32Array(n);
  for(var i=0;i<n;i++){
    var s=i*chunk,e=Math.min(len,s+chunk),step=Math.max(1,Math.floor((e-s)/2000)),pk=0,sum=0,cnt=0;
    for(var j=s;j<e;j+=step){for(ch=0;ch<chans.length;ch++){var v=chans[ch][j];var a=v<0?-v:v;if(a>pk)pk=a;sum+=v*v;cnt++;}}
    peaks[i]=pk;rms[i]=cnt?Math.sqrt(sum/cnt):0;
  }
  state.peaks={peaks:peaks,rms:rms,n:n};
}
function drawWave(){
  if(!state.buffer)return;
  var c=$('wave'),dpr=window.devicePixelRatio||1,w=c.clientWidth,h=c.clientHeight;
  c.width=Math.floor(w*dpr);c.height=Math.floor(h*dpr);
  var g=c.getContext('2d');g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,w,h);
  var pk=state.peaks,barW=3,gap=2,mid=h/2;
  if(!pk||pk.n!==Math.floor(Math.max(60,w)/(barW+gap))){computePeaks(state.buffer);pk=state.peaks;}
  var grad=g.createLinearGradient(0,0,w,0);grad.addColorStop(0,'#3fd0ff');grad.addColorStop(.55,'#5b8cff');grad.addColorStop(1,'#a77bf7');
  for(var i=0;i<pk.n;i++){
    var x=i*(barW+gap),ph=Math.max(2,pk.peaks[i]*(h-8)),rh=Math.max(2,pk.rms[i]*(h-8)*1.6);
    g.fillStyle='rgba(120,150,255,.25)';g.fillRect(x,mid-ph/2,barW,ph);
    g.fillStyle=grad;g.fillRect(x,mid-Math.min(rh,ph)/2,barW,Math.min(rh,ph));
  }
}
var rz;window.addEventListener('resize',function(){clearTimeout(rz);rz=setTimeout(drawWave,150);});

/* ---------- DSP graph ---------- */
function makeImpulse(ctx,sr,sec){
  var n=Math.floor(sr*sec),b=ctx.createBuffer(2,n,sr);
  for(var c=0;c<2;c++){var d=b.getChannelData(c);for(var i=0;i<n;i++){d[i]=(Math.random()*2-1)*Math.pow(1-i/n,3);}}
  return b;
}

async function render(){
  if(!state.buffer||state.busy)return;
  state.busy=true;$('run').disabled=true;$('result').hidden=true;$('prog').hidden=false;setProgress(0);
  var t0=performance.now();
  try{
    var buf=state.buffer,o=readOpts(),sr=buf.sampleRate,inCh=buf.numberOfChannels;
    var outCh=(o.pan8d&&inCh<2)?2:inCh;
    var tail=o.reverb>0?Math.ceil(2.5*sr):0;
    var length=Math.ceil(buf.length/o.speed)+tail;
    setStatus('Rendering '+outCh+'-channel audio at '+sr+' Hz in an OfflineAudioContext…');
    var OAC=window.OfflineAudioContext||window.webkitOfflineAudioContext;
    var ctx=new OAC(outCh,length,sr);

    var src=ctx.createBufferSource();src.buffer=buf;src.playbackRate.value=o.speed;
    var node=src;

    // vocal stage (mid/side math)
    if(o.vocal!=='off'&&inCh>=2){
      var split=ctx.createChannelSplitter(2);src.connect(split);
      var sum=ctx.createGain();
      var gl=ctx.createGain(),gr=ctx.createGain();gl.gain.value=0.5;
      gr.gain.value=(o.vocal==='isolate')?0.5:-0.5;
      split.connect(gl,0);split.connect(gr,1);gl.connect(sum);gr.connect(sum);
      node=sum;
      if(o.vocal==='isolate'){
        var hp=ctx.createBiquadFilter();hp.type='highpass';hp.frequency.value=200;
        var lp=ctx.createBiquadFilter();lp.type='lowpass';lp.frequency.value=4500;
        node.connect(hp);hp.connect(lp);node=lp;
      }
    }else if(node!==src){node=src;}

    // parametric bass: low-shelf @ 200 Hz
    var bass=ctx.createBiquadFilter();bass.type='lowshelf';bass.frequency.value=200;bass.gain.value=o.bass;
    node.connect(bass);node=bass;

    // 8D panning: sine LFO -> StereoPanner.pan
    if(o.pan8d){
      var pan=ctx.createStereoPanner();pan.pan.value=0;
      var lfo=ctx.createOscillator();lfo.type='sine';lfo.frequency.value=1/o.period;
      lfo.connect(pan.pan);lfo.start(0);
      node.connect(pan);node=pan;
    }

    var master=ctx.createGain();master.gain.value=Math.pow(10,o.gain/20);
    if(o.reverb>0){
      var dry=ctx.createGain();dry.gain.value=1-0.4*o.reverb;
      var wet=ctx.createGain();wet.gain.value=o.reverb*0.9;
      var conv=ctx.createConvolver();conv.buffer=makeImpulse(ctx,sr,2.2);
      node.connect(dry);dry.connect(master);
      node.connect(conv);conv.connect(wet);wet.connect(master);
    }else{node.connect(master);}

    var last=master;
    if(o.limiter){
      var lim=ctx.createDynamicsCompressor();
      lim.threshold.value=-1;lim.knee.value=0;lim.ratio.value=20;lim.attack.value=0.003;lim.release.value=0.1;
      master.connect(lim);last=lim;
    }
    last.connect(ctx.destination);
    src.start(0);

    // real progress via scheduled suspends
    var steps=20,seen={};
    for(var i=1;i<steps;i++){
      var t=Math.floor(length*i/steps/128)*128/sr;
      if(t<=0||seen[t])continue;seen[t]=1;
      (function(i,t){ctx.suspend(t).then(function(){setProgress(i/steps*0.9);ctx.resume();}).catch(function(){});})(i,t);
    }

    var out=await ctx.startRendering();
    setProgress(0.9);
    setStatus('Encoding 16-bit PCM WAV…');
    var blob=await encodeWav(out,function(f){setProgress(0.9+f*0.1);});
    setProgress(1);

    if(state.url)URL.revokeObjectURL(state.url);
    state.url=URL.createObjectURL(blob);
    var base=(state.file.name||'audio').replace(/\.[^.]+$/,'');
    $('player').src=state.url;
    var dl=$('dl');dl.href=state.url;dl.download=base+'-'+boot.slug+'.wav';
    $('rinfo').textContent=fmtTime(out.duration)+' · '+out.numberOfChannels+' ch · '+out.sampleRate+' Hz · '+(blob.size/1048576).toFixed(2)+' MB · rendered in '+((performance.now()-t0)/1000).toFixed(1)+' s';
    $('result').hidden=false;
    setStatus('Done. Your file never left this device.','ok');
  }catch(err){
    setStatus('Render failed: '+(err&&err.message?err.message:err)+'. Very long files can exceed browser memory limits; try a shorter clip.','err');
  }finally{
    state.busy=false;$('run').disabled=false;
    setTimeout(function(){$('prog').hidden=true;},600);
  }
}
$('run').addEventListener('click',render);

/* ---------- zero-dependency 16-bit PCM WAV encoder ---------- */
function wstr(v,o,s){for(var i=0;i<s.length;i++)v.setUint8(o+i,s.charCodeAt(i));}
async function encodeWav(buf,onProg){
  var ch=buf.numberOfChannels,len=buf.length,sr=buf.sampleRate,blockAlign=ch*2,dataSize=len*blockAlign;
  if(dataSize+36>4294967295)throw new Error('Output exceeds the 4 GB WAV limit');
  var ab=new ArrayBuffer(44+dataSize),v=new DataView(ab);
  wstr(v,0,'RIFF');v.setUint32(4,36+dataSize,true);wstr(v,8,'WAVE');
  wstr(v,12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,ch,true);
  v.setUint32(24,sr,true);v.setUint32(28,sr*blockAlign,true);v.setUint16(32,blockAlign,true);v.setUint16(34,16,true);
  wstr(v,36,'data');v.setUint32(40,dataSize,true);
  var data=[],c;for(c=0;c<ch;c++)data.push(buf.getChannelData(c));
  var off=44,CH=524288;
  for(var s=0;s<len;s+=CH){
    var e=Math.min(len,s+CH);
    for(var i=s;i<e;i++){
      for(c=0;c<ch;c++){
        var x=data[c][i];x=x>1?1:(x<-1?-1:x);
        v.setInt16(off,Math.round(x<0?x*32768:x*32767),true);off+=2;
      }
    }
    if(onProg)onProg(e/len);
    await new Promise(function(r){setTimeout(r,0);});
  }
  return new Blob([ab],{type:'audio/wav'});
}
})();
`;
