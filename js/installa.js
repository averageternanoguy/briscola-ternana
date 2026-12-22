/*
 * Briscola Ternana - invito "Aggiungi alla Home".
 * window.BriscolaInstalla.start({ store, save, openModal, closeModal, tap })
 * Android: apre la richiesta del telefono. iPhone e browser interni di Instagram/Facebook,
 * dove la richiesta non esiste: spiega i passaggi.
 * store.casa = timestamp prima del quale l'invito non ricompare.
 */
(function () {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const DAY = 864e5, SILENCE = 30, INSTALLED = 3650;
  const ua = navigator.userAgent;
  const inApp = /Instagram|FBAN|FBAV|FB_IAB|musical_ly|BytedanceWebview|Threads|Barcelona/i.test(ua);
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const STEPS = {
    inApp: ['Tocca i tre puntini in alto a destra.', 'Scegli ' + (ios ? '“Apri nel browser esterno”' : '“Apri in Chrome” o “Apri nel browser”') + '.', 'Quando la pagina si riapre, tocca di nuovo “Aggiungi”.'],
    ios: ['Tocca il tasto Condividi, il quadrato con la freccia in su. Se non lo vedi, prima tocca i tre puntini.', 'Scorri e scegli “Aggiungi alla schermata Home”.', 'Tocca “Aggiungi”.'],
    other: ['Apri il menu del browser, di solito i tre puntini.', 'Scegli “Aggiungi a schermata Home” o “Installa app”.', 'Conferma.']
  };

  function start({ store, save, openModal, closeModal, tap }) {
    if (installed()) return;
    let request = null;
    const banner = $('#aggiungi'), entry = $('#rules-aggiungi');
    entry.hidden = false;

    const snooze = (days) => { banner.hidden = true; store.casa = Date.now() + days * DAY; save(); };
    const invite = () => {
      if (!installed() && matchMedia('(pointer: coarse)').matches && Date.now() > (store.casa || 0)) banner.hidden = false;
    };
    const add = async () => {
      tap();
      if (request) {
        const r = request; request = null; // si può usare una volta sola
        r.prompt();
        const { outcome } = await r.userChoice;
        snooze(outcome === 'accepted' ? INSTALLED : SILENCE);
        return;
      }
      $('#passi').replaceChildren(...STEPS[inApp ? 'inApp' : ios ? 'ios' : 'other'].map((t) => {
        const li = document.createElement('li'); li.textContent = t; return li;
      }));
      closeModal('rules'); openModal('passi-home');
    };

    $('#aggiungi-si').addEventListener('click', add);
    entry.addEventListener('click', add);
    $('#aggiungi-no').addEventListener('click', () => { tap(); snooze(SILENCE); });
    $('#passi-close').addEventListener('click', () => closeModal('passi-home'));
    $('#passi-home').addEventListener('click', (e) => { if (e.target.id === 'passi-home') closeModal('passi-home'); });

    // Su Android la richiesta arriva solo se il gioco non è già installato: l'invito aspetta lei.
    window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); request = e; setTimeout(invite, 2500); });
    window.addEventListener('appinstalled', () => { snooze(INSTALLED); entry.hidden = true; });
    if (inApp || ios) setTimeout(invite, 4000);
  }

  window.BriscolaInstalla = { start };
}());
