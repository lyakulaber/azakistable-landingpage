# Azakï's Table – Landingpage

Öffentliche Landingpage, auf der sich Besucher:innen für den Newsletter anmelden.
Reines HTML/CSS/JS, kein Build-Schritt, gehostet mit GitHub Pages.

## Newsletter-Anbindung

In `config.js` die Adresse des Anmelde-Dienstes eintragen (z. B. Formspree oder ein Google-Apps-Script).
Solange `endpoint` leer ist, nimmt das Formular keine Anmeldungen an.

## Lokal starten

```bash
ruby -run -e httpd . -p 8766
```

Dann http://localhost:8766 öffnen.

## Anmeldungen ins Management-Tool

Anmeldungen landen in einem Google Sheet (Code: `google-apps-script.gs`, Anleitung oben in der Datei).
Das Management-Tool holt sie unter **Community → Anmeldungen abrufen** ab (Verbindung unter Daten & Backup).
