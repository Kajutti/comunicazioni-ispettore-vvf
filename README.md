# Comunicazioni Ispettore VVF

App web (PWA) per le comunicazioni riservate tra Ispettore, Vice Ispettore e Comandanti. Pubblicata con GitHub Pages dal ramo `main`.

- `assets/chat.js`: schermata delle chat. `assets/settings.js`: impostazioni e PIN. `assets/app.js`: accesso, comunicazioni ufficiali, documenti, gestione.
- `assets/theme.css`: colori, caratteri e sfondi. Caratteri Barlow, licenza OFL in `assets/fonts`.
- `demo/`: anteprima con dati finti. `python3 demo/build.py anteprima.html`

## Database
Il riferimento e' il progetto Supabase: **i file SQL in questa cartella non bastano a ricostruirlo**. La cronologia completa, compresa `nuova_chat_fase1`, e' in Supabase, Database, Migrations (si scarica con `supabase db pull`). Anche la funzione `admin-update-personnel` e' solo su Supabase.

## Sicurezza
I permessi sono applicati dal database (RLS): ognuno legge solo le chat di cui fa parte, Ispettore compreso. Mai inserire la chiave `service_role` in questi file.
