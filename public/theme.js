try {
  var dark = localStorage.getItem('civictrack.theme') === 'dark'
  if (dark) document.documentElement.classList.add('dark')
  document.documentElement.style.colorScheme = dark ? 'dark' : 'light'
} catch {
  // Storage can be blocked; the light theme is used.
}
