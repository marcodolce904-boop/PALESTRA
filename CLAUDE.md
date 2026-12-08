# Istruzioni per Claude: app "Palestra"

Web app statica (HTML, CSS e JavaScript senza framework, nessun build, nessun npm), pubblicata con GitHub Pages dal branch `main`, cartella `/` (root).
Indirizzo: https://marcodolce904-boop.github.io/PALESTRA/ (il percorso distingue maiuscole e minuscole).

## Il repository è pubblico

- Nessun dato personale o di salute nel repository: niente nomi, diagnosi, referti, misure del corpo.
- Le schede parlano di "schiena" solo in modo generico.
- Lo storico degli allenamenti resta sul telefono (`localStorage`, chiave `palestra-v1`) e non va mai nel repository. Se l'utente incolla il "Riepilogo per Claude", usalo per ragionare ma non salvarlo in nessun file.

## Cambiare le schede

Si modifica **solo `data/schede.json`**, poi si aggiorna `aggiornato` alla data del giorno (`AAAA-MM-GG`): l'app mostra l'avviso "Schede aggiornate".

Formato:

```json
{
  "versione": 1,
  "aggiornato": "2026-12-08",
  "nota": "testo mostrato in fondo all'app",
  "schede": [
    {
      "id": "parte-alta",
      "day": "Martedì",
      "title": "Parte alta",
      "subtitle": "descrizione breve",
      "warmup": "testo del riscaldamento",
      "boxes": [ { "title": "Come partire", "items": ["regola 1", "regola 2"] } ],
      "levels": [
        {
          "name": "Livello 1",
          "sub": "Settimane 1-4 ...",
          "test": ["condizione per passare al livello dopo"],
          "exercises": [
            {
              "group": "Petto",
              "name": "Chest press (macchina, piana)",
              "img": "img/alta/01.jpg",
              "sets": 4,
              "sets13": 3,
              "reps": "8-12",
              "rest": "2 min",
              "how": ["istruzione 1", "istruzione 2"],
              "warn": "avvertenza",
              "weight": true,
              "alts": [ { "text": "alternativa", "img": "img/alta/alt-1.jpg" } ]
            }
          ]
        }
      ]
    }
  ]
}
```

Regole:
- `group`, `sets13`, `sub`, `test`, `alts` e le `img` delle alternative sono facoltativi (`null` o assenti).
- `sets13` = serie per le settimane 1-3, se diverse da `sets`.
- `weight: true` mostra il campo "Carico kg" e "La volta scorsa".
- `rest` è testo libero: il timer usa il primo numero con la sua unità (`"2-3 min"` → 2 minuti, `"90 sec - 2 min"` → 90 secondi). Scrivi sempre l'unità (`sec` o `min`).
- Una scheda con un solo livello non mostra i pulsanti dei livelli. Il nome del livello unico finora è `"Scheda"`.
- Nei testi è ammesso un HTML minimo (`<b>`), niente altro.
- **Non rinominare senza motivo** `id` delle schede, `name` dei livelli e `name` degli esercizi: lo storico sul telefono usa la chiave `id scheda|nome livello|nome esercizio`. Se rinomini, "La volta scorsa" riparte da zero per quell'esercizio: avvisa l'utente.
- I test spuntati dei livelli sono salvati per posizione (`id|livello|indice`): se riordini i test, avvisa.

## Foto

- Vanno in `img/<cartella della scheda>/` (`alta`, `gambe`, `giorno3`, oppure una cartella nuova per una scheda nuova).
- JPEG, lato lungo 900 px, qualità 80. Per esempio:
  `python3 -c "from PIL import Image; im=Image.open('in.png').convert('RGB'); im.thumbnail((900,900)); im.save('img/alta/16.jpg', quality=80, optimize=True)"`
- Usa un **nome nuovo** per una foto nuova. Se sostituisci un file esistente con lo stesso nome, aumenta `VERSIONE` in `sw.js`, altrimenti il telefono continua a mostrare la vecchia.
- Una foto mancante non rompe niente: l'app semplicemente non la mostra.

## Vincoli dell'atleta

- Principiante.
- Schiena delicata: niente bilanciere, niente carichi sulla colonna, niente slanci. Per ogni esercizio c'è sempre una versione a macchina o a terra.
- Nel repository nessun dettaglio medico: è pubblico.

## Codice dell'app

- `index.html`, `app.css`, `app.js`: l'app (una pagina, routing con `#/`).
- `sw.js`: offline. `data/schede.json` prima dalla rete, tutto il resto prima dalla cache.
- **Se cambi `index.html`, `app.css`, `app.js`, `manifest.webmanifest`, le icone o una foto esistente, aumenta `VERSIONE` in `sw.js`.** Per cambiare solo `schede.json` non serve.
- Usa sempre percorsi relativi (il sito sta in `/PALESTRA/`, non nella radice del dominio).

## Dopo ogni modifica

1. Controlla che il JSON sia valido: `python3 -m json.tool data/schede.json > /dev/null && echo ok`
2. Controlla che tutte le foto citate esistano:
   `jq -r '.. | objects | .img? // empty' data/schede.json | while read f; do [ -f "$f" ] || echo "manca $f"; done`
3. Commit con un messaggio chiaro, in italiano (per esempio "Parte alta: leg press 4x10, nuova alternativa al pulldown").
4. Push su `main`. Il sito si aggiorna in 1-2 minuti; sul telefono basta riaprire l'app con la connessione.
