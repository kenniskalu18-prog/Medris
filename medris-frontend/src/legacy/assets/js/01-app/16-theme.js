// ---------- THEME ----------
function syncSystemBarColorForTheme(theme) {
  const metas = document.querySelectorAll('meta[name="theme-color"]');
  const apple = document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');
  const rootStyles = getComputedStyle(document.documentElement);
  const liveBg = (rootStyles.getPropertyValue("--bg") || "").trim();
  const fallback = { light: "#f5f7fa", dark: "#1b1f23", black: "#000000" };
  // both tags (the light-phone one and the dark-phone one) follow the app's own theme, so the top of the phone always matches the app
  metas.forEach((m) => m.setAttribute("content", theme === "black" ? "#000000" : (liveBg || fallback[theme] || fallback.light)));
  // always see-through: the page (carousel) draws under the clock; "default" painted a solid white bar on the installed iPhone app
  if (apple) apple.setAttribute("content", "black-translucent");
}

// The phone's own setting (dark or light), used until the person picks a theme in Settings.
function lvSystemTheme() {
  // Levromart's default look is light mode for everybody until they pick something else in Settings (the phone's setting is no longer followed).
  return "light";
}
// "picked" = the person chose a theme themselves. Dark or deep black saved from before this change also counts as
// a choice (the old default was always light, so those were picked on purpose); "medris-theme-auto" marks a theme
// the app saved only because it was following the phone.
function lvThemePicked() {
  try { const t = localStorage.getItem("medris-theme"); return !!localStorage.getItem("medris-theme-picked") || ((t === "dark" || t === "black") && !localStorage.getItem("medris-theme-auto")); } catch (_) { return false; }
}
// auto = true when the app sets the theme by itself (start-up, the phone switching); a tap in Settings leaves it out
function setTheme(theme, auto) {
  document.documentElement.setAttribute("data-theme", theme === "light" ? "" : theme);
  try { document.documentElement.setAttribute("data-splash", (theme === "dark" || theme === "black") ? "dark" : ((theme === "light" && localStorage.getItem("medris-theme")) ? "light" : "auto")); } catch (_) {}
  localStorage.setItem("medris-theme", theme);
  try {
    if (auto) localStorage.setItem("medris-theme-auto", "1");
    else { localStorage.setItem("medris-theme-picked", "1"); localStorage.removeItem("medris-theme-auto"); }
  } catch (_) {}
  syncSystemBarColorForTheme(theme);
  document.querySelectorAll("#settingsPanel .theme-option").forEach((el) => {
    el.classList.toggle("active", el.dataset.themeChoice === theme);
  });
  // The real, currently-rendered settings page uses .settings-choice, not
  // .theme-option (that selector above matches an older/unused panel) -
  // without this, the checkmark only caught up the next time the settings
  // page happened to re-render, not immediately when tapped.
  document.querySelectorAll("#settings-page .settings-choice").forEach((el) => {
    const on = el.dataset.themeChoice === theme;
    el.classList.toggle("active", on);
    el.dataset.active = String(on);
  });
  applyAccent(currentAccentIndex);
}
function initTheme() {
  // Until the person picks a theme in Settings, the app uses light mode.
  let saved = lvSystemTheme();
  try {
    localStorage.setItem("medris-theme-v5", "1");
    if (lvThemePicked()) saved = localStorage.getItem("medris-theme") || saved;
  } catch (_) {}
  setTheme(saved, true);
  // and keeps following it if the phone switches (e.g. automatic dark mode at night)
  if (!initTheme.__watch) {
    initTheme.__watch = true;
    try {
      const mq = window.matchMedia("(prefers-color-scheme: dark)");
      const follow = () => { if (!lvThemePicked()) setTheme(lvSystemTheme(), true); };
      if (mq.addEventListener) mq.addEventListener("change", follow); else if (mq.addListener) mq.addListener(follow);
    } catch (_) {}
  }
}
