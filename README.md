# Palestra

Web app personale con le schede di allenamento, da usare dal telefono in palestra.

**Indirizzo:** https://marcodolce904-boop.github.io/PALESTRA/

## Installarla sull'iPhone

1. Apri l'indirizzo in Safari.
2. Condividi → "Aggiungi alla schermata Home".
3. Da quel momento si apre come un'app e funziona anche senza segnale.

## Cosa fa

- Le schede, con foto, istruzioni, avvertenze e alternative.
- Una casella per ogni serie, il carico in kg con "La volta scorsa", le note.
- Timer di recupero: tocca il badge del riposo (⏱).
- "Allenamento finito" salva la seduta nello storico.
- **Riepilogo per Claude**: le ultime 4 settimane in un testo da copiare in chat.
- **Backup**: esporta e importa un file con tutti i dati del telefono.

## Dove stanno i dati

- Le schede sono in `data/schede.json`, nel repository. Per cambiarle, chiedi a Claude: modifica il file e fa il push.
- Spunte, carichi, note e storico restano **solo sul telefono**, in Safari. Non finiscono mai nel repository. Ogni tanto fai un backup: se cancelli i dati di Safari o cambi telefono, si perdono.

## Struttura

```
index.html  app.css  app.js     l'app
sw.js                           offline (service worker)
manifest.webmanifest  icons/    installazione
data/schede.json                le schede
img/                            le foto
CLAUDE.md                       istruzioni per Claude
```

Niente build e niente dipendenze: i file si pubblicano così come sono.
