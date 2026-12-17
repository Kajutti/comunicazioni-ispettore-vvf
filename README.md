# Comunicazioni Ispettore VVF

App web (PWA) per le comunicazioni riservate tra Ispettore, Vice Ispettore e Comandanti. Pubblicata con GitHub Pages dal ramo `main`.

- `assets/chat.js`: schermata delle chat. `assets/settings.js`: impostazioni e PIN. `assets/app.js`: accesso, comunicazioni ufficiali, documenti, gestione.
- `assets/theme.css`: colori, caratteri e sfondi. Caratteri Barlow, licenza OFL in `assets/fonts`.
- `demo/`: anteprima con dati finti. `python3 demo/build.py anteprima.html`

## Database
Il riferimento e' il progetto Supabase: **i file SQL in questa cartella non bastano a ricostruirlo**. La cronologia completa, compresa `nuova_chat_fase1`, e' in Supabase, Database, Migrations (si scarica con `supabase db pull`). Il codice in uso di `admin-users` (gestione account) e `push-send` (notifiche) e' su Supabase, Edge Functions. Le copie in `supabase/functions` di `admin-create-user`, `admin-delete-user` e `push-send` sono superate.

## Ruoli
Ispettore, Vice Ispettore, Comandante e Amministratore tecnico. L'Amministratore gestisce persone, Corpi e gruppi, ma nell'app non legge le chat altrui e non pubblica comunicazioni ufficiali. L'Ispettore puo' revocarlo.

## Sicurezza
I permessi sono applicati dal database (RLS): ognuno legge solo le chat di cui fa parte, Ispettore compreso. Mai inserire la chiave `service_role` in questi file.

## Moduli PDF
`assets/forms.js`: preparazione dei campi, compilazione, firma a mano e copia nel bucket privato `moduli`. Librerie in `assets/vendor/` (pdf-lib, pdf.js) caricate solo quando servono.

## Uso senza rete
`assets/store.js` (IndexedDB) tiene documenti scaricati, elenco e moduli in attesa; `sw.js` tiene app e librerie. Se si aggiorna una libreria in `assets/vendor`, aumentare il numero di `LIB` in `sw.js`.

`assets/anteprime/`: versione PDF dei Word ed Excel della Federazione, mostrata nell'app al posto dell'originale. I .docx caricati dagli utenti si leggono con docx-preview.
