// Registra il service worker (app installabile e utilizzabile offline).
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch((e) => console.warn('Service worker non registrato:', e));
  });
}

// Pulsante "Installa" nel menu del master, quando il browser lo permette.
let richiesta = null;
addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  richiesta = e;
  const b = document.getElementById('mnuInstalla');
  if (!b) return;
  b.hidden = false;
  b.onclick = async () => {
    b.hidden = true;
    richiesta.prompt();
    await richiesta.userChoice.catch(() => {});
    richiesta = null;
  };
});
addEventListener('appinstalled', () => {
  const b = document.getElementById('mnuInstalla');
  if (b) b.hidden = true;
});
