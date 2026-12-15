# Inhaltsformat der Lern-App

Jeder Bereich liegt in einer eigenen Datei: `allgemein.json`, `koeln.json`, `bvb.json`.
Prüfen mit: `node tools/validate-content.mjs`

```jsonc
{
  "area": "koeln",                 // "allgemein" | "koeln" | "bvb"
  "title": "1. FC Köln",
  "stand": "2026-12-15",           // Datum, an dem die Inhalte recherchiert wurden
  "lessons": [ /* Lektion, siehe unten */ ],
  "smalltalk": {
    "terms":   [ { "id": "koeln-t-effzeh", "term": "Effzeh", "meaning": "Kurz für FC, Spitzname des 1. FC Köln", "example": "Bist du auch Effzeh-Fan?" } ],
    "phrases": [ { "id": "koeln-p-01", "situation": "Jemand erzählt, dass der FC verloren hat", "say": "Et hätt noch immer jot jejange – nächste Woche wird's besser.", "why": "Kölsches Grundgesetz, Artikel 3" } ],
    "donts":   [ { "id": "koeln-d-01", "dont": "Gladbach loben", "why": "Größter Rivale des FC" } ]
  }
}
```

## Lektion

```jsonc
{
  "id": "koeln-01",                // <area>-<2-stellige Nummer>, stabil, nie umnummerieren
  "tier": "muss",                  // "muss" | "sollte" | "kann"
  "title": "Gründung und Geißbock",
  "icon": "🐐",                    // ein Emoji
  "volatile": false,               // true = zeitabhängiger Inhalt (Kader, Trainer, Tabelle) → App zeigt „Stand: …“
  "story": [                       // 2–5 Story-Karten, erzählend, je max. 600 Zeichen
    { "h": "Überschrift", "t": "Text der Karte …" }
  ],
  "cards": [ /* 4–8 Abfragekarten, siehe unten */ ],
  "sources": ["https://…"]         // URLs, mit denen die Fakten geprüft wurden
}
```

## Abfragekarten

Alle Karten haben `id` (`<lesson-id>-<n>`, z. B. `koeln-01-1`), `type`, optional `explain`
(1–2 Sätze, wird nach der Antwort gezeigt; dringend empfohlen) und optional `volatile`.

| type   | Felder | Beispiel |
|--------|--------|----------|
| `mc`   | `q`, `options` (3–4 Strings), `answer` (Index ab 0) | „In welchem Jahr wurde der FC gegründet?“ |
| `tf`   | `q` (Aussage), `answer` (true/false) | „Der FC wurde 1948 gegründet.“ |
| `cloze`| `q` (enthält genau einmal `___`), `options` (3–4), `answer` (Index) | „Das Maskottchen heißt ___.“ |
| `order`| `q`, `items` (3–5 Strings in **richtiger** Reihenfolge) | „Bringe in die zeitliche Reihenfolge“ |
| `match`| `q`, `pairs` (3–4 Paare `[links, rechts]`) | Spieler ↔ Ära |
| `flash`| `q`, `a` (Antwort, Selbsteinschätzung) | „Wofür steht die ‚Gelbe Wand‘?“ |

Die App mischt die Antwortoptionen selbst; die richtige Antwort darf also immer an beliebiger Stelle stehen.
