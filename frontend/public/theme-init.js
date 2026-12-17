// Applies the saved light/dark choice before the app renders, so the page
// doesn't flash the other theme. A separate file (not inline in index.html)
// so the Content-Security-Policy can forbid inline scripts.
(function () {
  try {
    var theme = localStorage.getItem("theme");
    if (theme === "light" || theme === "dark") {
      document.documentElement.setAttribute("data-theme", theme);
    }
  } catch (e) {}
})();
