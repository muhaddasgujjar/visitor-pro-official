/** Runs while the page is parsed, so a saved dark theme shows from the first paint. First child of #vp-root. */
export function ThemeScript() {
  const code = `try{if(localStorage.getItem('vp-theme')==='dark')document.getElementById('vp-root').classList.add('vp-theme-dark')}catch(e){}`;
  return <script dangerouslySetInnerHTML={{ __html: code }} />;
}
