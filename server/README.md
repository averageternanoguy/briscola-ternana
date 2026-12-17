# Server delle partite online

Cloudflare Worker con due Durable Objects:
- **Room**: un tavolo (privato col codice di 4 lettere, o pubblico dalla coda). Tiene mazzo e regole con `js/engine.js`, manda a ognuno solo le sue carte.
- **Lobby**: la coda pubblica (1 minuto di attesa al massimo).

Regole: 30 s per rientrare se cade la linea, poi sconfitta a tavolino; chi abbandona perde a tavolino; battute (8) con 5 s di attesa tra una e l'altra.

## Prova in locale
    npm install
    npm run dev                      # http://127.0.0.1:8787
    npm test                         # due giocatori finti (aggiungere --forfeit per provare i 30 s)
    node ../tools/online_ui_test.js  # due browser veri sul gioco

## Pubblicazione
    npx wrangler deploy
Serve un token API di Cloudflare (modello "Edit Cloudflare Workers") in `CLOUDFLARE_API_TOKEN` e l'ID account in `CLOUDFLARE_ACCOUNT_ID`.
L'indirizzo che esce (https://briscola-ternana.<sottodominio>.workers.dev) va messo in `DEFAULT_SERVER` dentro `js/online.js`.
Le pagine ammesse sono in `ALLOWED_ORIGINS` (wrangler.toml).
